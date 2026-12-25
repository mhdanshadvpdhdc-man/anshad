import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import {
  buildLanguageInstruction,
  buildStyleInstruction,
  getModeConfig,
} from './src/utils/modes';
import { getProTierConfig } from './src/utils/proTiers';
import type { AiModeId, LanguageCode, ProTier, ReasoningDepth, ResponseStyle, SourceLink } from './src/types/app';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteTeraBoxSession,
  getRedirectUri,
  getTeraBoxSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveTeraBoxSession,
} from './server/oauthHelpers';
import {
  buildTeraBoxAuthorizeUrl,
  deleteTeraBoxBackup,
  exchangeTeraBoxCode,
  getTeraBoxConfig,
  listTeraBoxBackups,
  uploadTeraBoxBackup,
} from './server/terabox';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read Firebase projectId strictly from firebase-applet-config.json for ID token verification
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (parsed?.projectId && typeof parsed.projectId === 'string') {
      firebaseProjectId = parsed.projectId;
    }
  }
} catch {
  // Keep env fallback
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface AuthedRequest extends express.Request {
  userId?: string;
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to use Hikmah AI.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !firebaseProjectId) {
    res.status(401).json({ error: 'Authentication could not be verified.' });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
    });
    if (!payload.sub) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    req.userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 45;

function rateLimitAi(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const ip = (req.ip || req.socket.remoteAddress || 'local').slice(0, 64);
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) {
      if (now >= v.resetAt) rateBuckets.delete(k);
    }
  }
  if (bucket.count > RATE_LIMIT_MAX_REQUESTS) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }
  next();
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'API access was denied. Please check your Gemini API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Rate limit or quota reached. If using a paid feature like image generation, select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The requested AI model endpoint was not found. Please retry shortly.',
    };
  }
  return {
    status: 500,
    message: raw.length > 260 ? `${raw.slice(0, 260)}…` : raw || 'Unexpected AI service error.',
  };
}

const MODE_ENUM = z.enum([
  'normal',
  'deep_research',
  'learning',
  'quran',
  'geography',
  'math',
  'science',
  'creative',
  'coding',
  'exam_prep',
]);

const LANG_ENUM = z.enum(['auto', 'en', 'ml', 'ar', 'hi', 'ur']);
const STYLE_ENUM = z.enum(['concise', 'balanced', 'detailed']);
const DEPTH_ENUM = z.enum(['low', 'medium', 'high', 'xhigh']);
const PRO_TIER_ENUM = z.enum(['simple', 'difficult', 'extra']);

const attachmentSchema = z.object({
  name: z.string().min(1).max(180),
  mimeType: z.string().min(3).max(120),
  kind: z.enum(['image', 'pdf', 'text']),
  base64Data: z.string().max(14_000_000).optional(),
  textPreview: z.string().max(120_000).optional(),
});

const chatRequestSchema = z.object({
  prompt: z.string().min(1).max(20_000),
  mode: MODE_ENUM.default('normal'),
  language: LANG_ENUM.default('auto'),
  responseStyle: STYLE_ENUM.default('balanced'),
  reasoningDepth: DEPTH_ENUM.default('medium'),
  proTier: PRO_TIER_ENUM.default('simple'),
  webSearch: z.boolean().default(false),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(20_000),
      }),
    )
    .max(24)
    .default([]),
  attachments: z.array(attachmentSchema).max(4).default([]),
});

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_AUDIO_MIMES = new Set(['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/m4a']);

function resolveThinkingLevel(depth: ReasoningDepth, proTier: ProTier): 'low' | 'medium' | 'high' {
  if (proTier === 'extra') return 'high';
  if (proTier === 'difficult') return depth === 'low' ? 'medium' : 'high';
  if (depth === 'high' || depth === 'xhigh') return 'medium';
  return 'low';
}

function buildSystemInstruction(
  mode: AiModeId,
  language: LanguageCode,
  responseStyle: ResponseStyle,
  webSearch: boolean,
  proTier: ProTier,
): string {
  const modeCfg = getModeConfig(mode);
  const tierCfg = getProTierConfig(proTier);
  const parts = [
    modeCfg.systemPrompt,
    tierCfg.systemDirective,
    buildLanguageInstruction(language),
    buildStyleInstruction(responseStyle),
    'Always present Quranic verses or scientific/mathematical equations accurately. Use LaTeX ($...$ / $$...$$) for mathematics and clean Markdown tables/headings when helpful.',
  ];
  if (webSearch) {
    parts.push('When web search results are available, ground your latest facts in them and summarize clearly.');
  }
  return parts.join('\n\n');
}

function extractSourcesFromStep(step: unknown, outMap: Map<string, SourceLink>): void {
  if (!step || typeof step !== 'object') return;
  const s = step as {
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string; name?: string }>;
    }>;
  };
  if (s.type !== 'model_output' || !Array.isArray(s.content)) return;
  for (const block of s.content) {
    if (block?.type === 'text' && Array.isArray(block.annotations)) {
      for (const ann of block.annotations) {
        if ((ann.type === 'url_citation' || ann.type === 'place_citation') && ann.url) {
          try {
            const parsed = new URL(ann.url);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
              if (!outMap.has(parsed.toString()) && outMap.size < 15) {
                outMap.set(parsed.toString(), {
                  title: (ann.title || ann.name || parsed.hostname).slice(0, 180),
                  url: parsed.toString().slice(0, 580),
                });
              }
            }
          } catch {
            // Skip invalid URL
          }
        }
      }
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '20mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'hikmah-ai' });
  });

  // --- TeraBox Open Platform OAuth & Storage Routes ---
  const TERABOX_SESSION_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
  };
  const TERABOX_STATE_COOKIE_BASE = {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/auth/callback',
  };

  app.get('/api/terabox/status', (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    res.json({
      configured: Boolean(getTeraBoxConfig()),
      connected: Boolean(getTeraBoxSession(sid)),
      callbackUrl: getRedirectUri('/auth/callback'),
    });
  });

  app.get('/api/terabox/auth/url', (_req, res) => {
    const cfg = getTeraBoxConfig();
    if (!cfg) {
      res.status(500).json({
        error: 'TeraBox credentials are not configured yet. Set TERABOX_CLIENT_ID, TERABOX_CLIENT_SECRET, and TERABOX_PRIVATE_SECRET in Settings > Secrets.',
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...TERABOX_STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });
    const url = buildTeraBoxAuthorizeUrl(cfg, getRedirectUri('/auth/callback'), state);
    res.json({ url });
  });

  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, TERABOX_STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'));
      return;
    }

    const cfg = getTeraBoxConfig();
    if (!cfg) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'TeraBox credentials are not configured'));
      return;
    }

    try {
      const sessionData = await exchangeTeraBoxCode(cfg, code, getRedirectUri('/auth/callback'));
      const sessionId = crypto.randomBytes(32).toString('hex');
      saveTeraBoxSession(sessionId, sessionData);
      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...TERABOX_SESSION_COOKIE_BASE,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('TeraBox OAuth callback error:', err);
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            err instanceof Error ? err.message : 'TeraBox token exchange failed',
          ),
        );
    }
  });

  app.post('/api/terabox/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteTeraBoxSession(sid);
    res.clearCookie(SESSION_COOKIE_NAME, TERABOX_SESSION_COOKIE_BASE);
    res.json({ ok: true });
  });

  app.get('/api/terabox/backups', async (req, res) => {
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getTeraBoxSession(sid);
    if (!session) {
      res.status(401).json({ error: 'Please connect your TeraBox account first.' });
      return;
    }
    try {
      const backups = await listTeraBoxBackups(session);
      res.json({ backups });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not load TeraBox backups.',
      });
    }
  });

  app.post('/api/terabox/backups', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getTeraBoxSession(sid);
    if (!session) {
      res.status(401).json({ error: 'Please connect your TeraBox account first.' });
      return;
    }
    const bundle = (req.body as { bundle?: unknown })?.bundle;
    if (!bundle || typeof bundle !== 'object') {
      res.status(400).json({ error: 'Invalid backup bundle payload.' });
      return;
    }
    try {
      const backup = await uploadTeraBoxBackup(session, JSON.stringify(bundle));
      res.json({ backup });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not upload backup to TeraBox.',
      });
    }
  });

  app.delete('/api/terabox/backups', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin' });
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getTeraBoxSession(sid);
    if (!session) {
      res.status(401).json({ error: 'Please connect your TeraBox account first.' });
      return;
    }
    const remotePath = (req.body as { path?: unknown })?.path;
    if (typeof remotePath !== 'string' || !remotePath.startsWith('/Hikmah AI Backups/')) {
      res.status(400).json({ error: 'Invalid TeraBox backup file path.' });
      return;
    }
    try {
      await deleteTeraBoxBackup(session, remotePath);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not delete TeraBox backup.',
      });
    }
  });

  // --- Streaming Chat Endpoint ---
  app.post('/api/ai/chat', requireFirebaseAuth, rateLimitAi, async (req: AuthedRequest, res) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat request payload.' });
      return;
    }

    const {
      prompt,
      mode,
      language,
      responseStyle,
      reasoningDepth,
      proTier,
      webSearch,
      history,
      attachments,
    } = parsed.data;
    const tierCfg = getProTierConfig(proTier);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const contentBlocks: Array<Record<string, unknown>> = [];

      for (const att of attachments) {
        if (att.kind === 'image' && att.base64Data && ALLOWED_IMAGE_MIMES.has(att.mimeType)) {
          contentBlocks.push({
            type: 'image',
            mime_type: att.mimeType,
            data: att.base64Data,
          });
        } else if (att.kind === 'pdf' && att.base64Data && att.mimeType === 'application/pdf') {
          contentBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: att.base64Data,
          });
        } else if (att.kind === 'text' && att.textPreview) {
          contentBlocks.push({
            type: 'text',
            text: `Attached document (${att.name}):\n\`\`\`\n${att.textPreview.slice(0, 60_000)}\n\`\`\``,
          });
        }
      }

      contentBlocks.push({ type: 'text', text: prompt });

      const inputTurns: Array<Record<string, unknown>> = [];
      for (const item of history.slice(-16)) {
        if (!item.content.trim()) continue;
        if (item.role === 'user') {
          inputTurns.push({
            type: 'user_input',
            content: [{ type: 'text', text: item.content }],
          });
        } else {
          inputTurns.push({
            type: 'model_output',
            content: [{ type: 'text', text: item.content }],
          });
        }
      }
      inputTurns.push({
        type: 'user_input',
        content: contentBlocks,
      });

      const interactionParams: Record<string, unknown> = {
        model: 'gemini-helium',
        input: inputTurns,
        system_instruction: buildSystemInstruction(mode, language, responseStyle, webSearch, proTier),
        generation_config: {
          thinking_level: resolveThinkingLevel(reasoningDepth, proTier),
        },
        stream: true,
        store: false,
      };

      if (webSearch) {
        interactionParams.tools = [{ type: 'google_search' }];
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const stream = await ai.interactions.create(interactionParams as any);

      const sourcesMap = new Map<string, SourceLink>();
      let fullText = '';

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for await (const event of stream as unknown as AsyncIterable<any>) {
        if (event?.event_type === 'step.delta') {
          if (event.delta?.type === 'text' && event.delta.text) {
            fullText += event.delta.text;
            sendEvent({ type: 'delta', text: event.delta.text });
            if (tierCfg.streamDelayMs > 0) {
              await new Promise((r) => setTimeout(r, tierCfg.streamDelayMs));
            }
          } else if (event.delta?.type === 'thought_summary' && event.delta.content?.text) {
            sendEvent({ type: 'thought', text: event.delta.content.text });
          }
        } else if (event?.event_type === 'step.stop' && event.step) {
          extractSourcesFromStep(event.step, sourcesMap);
        } else if (event?.event_type === 'interaction.completed' && Array.isArray(event.interaction?.steps)) {
          for (const st of event.interaction.steps) {
            extractSourcesFromStep(st, sourcesMap);
          }
        }
      }

      if (sourcesMap.size > 0) {
        sendEvent({ type: 'sources', sources: Array.from(sourcesMap.values()) });
      }
      sendEvent({ type: 'done', totalChars: fullText.length });
      res.end();
    } catch (err) {
      const formatted = formatGeminiError(err);
      sendEvent({ type: 'error', message: formatted.message, status: formatted.status });
      res.end();
    }
  });

  // --- Text-to-Speech (Gemini 3.8 Flash Lite TTS) ---
  const ttsSchema = z.object({
    text: z.string().min(1).max(3500),
    voice: z.enum(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']).default('Kore'),
    language: z.string().max(16).default('en-US'),
  });

  app.post('/api/ai/tts', requireFirebaseAuth, rateLimitAi, async (req: AuthedRequest, res) => {
    const parsed = ttsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid TTS request.' });
      return;
    }

    const plainText = parsed.data.text
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/[#>*_`~]+/g, '')
      .replace(/\$+/g, '')
      .trim()
      .slice(0, 2600);

    if (!plainText) {
      res.status(400).json({ error: 'No readable text provided.' });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: plainText,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Clear, calm, articulate educator',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: parsed.data.language,
              voice: parsed.data.voice,
            },
          ],
        },
        store: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio was generated for this response.' });
        return;
      }
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // --- Audio Transcription (Gemini 3.5 Transcribe) ---
  const transcribeSchema = z.object({
    base64Audio: z.string().min(10).max(12_000_000),
    mimeType: z.string().min(3).max(80),
  });

  app.post('/api/ai/transcribe', requireFirebaseAuth, rateLimitAi, async (req: AuthedRequest, res) => {
    const parsed = transcribeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }
    const baseMime = parsed.data.mimeType.split(';')[0].trim().toLowerCase();
    const safeMime = ALLOWED_AUDIO_MIMES.has(baseMime) ? (baseMime === 'audio/mp3' ? 'audio/mpeg' : baseMime) : 'audio/webm';

    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: parsed.data.base64Audio,
            mime_type: safeMime,
          },
          {
            type: 'text',
            text: 'Transcribe the spoken audio accurately in its original language (such as English, Malayalam, Arabic, Hindi, or Urdu). Return only the transcription text.',
          },
        ],
        store: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);

      res.json({ text: (interaction.output_text || '').trim() });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // --- Quiz Generator (Structured JSON) ---
  const quizSchema = z.object({
    topic: z.string().min(2).max(300),
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']).default('intermediate'),
    count: z.number().int().min(3).max(10).default(5),
    language: LANG_ENUM.default('en'),
  });

  app.post('/api/ai/quiz', requireFirebaseAuth, rateLimitAi, async (req: AuthedRequest, res) => {
    const parsed = quizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid quiz topic.' });
      return;
    }

    const { topic, difficulty, count, language } = parsed.data;
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Create a ${difficulty}-level educational multiple-choice quiz with exactly ${count} questions about: "${topic}". ${buildLanguageInstruction(language)} Every question must have exactly 4 distinct options, a 0-based correctIndex, and a concise accurate explanation.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              topic: { type: 'string' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    options: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                  },
                  required: ['question', 'options', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['title', 'topic', 'questions'],
          },
        },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);

      const rawJson = (interaction.output_text || '{}').trim();
      const quiz = JSON.parse(rawJson);
      res.json(quiz);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // --- AI Image Generation ---
  const imageSchema = z.object({
    prompt: z.string().min(3).max(800),
    aspectRatio: z.enum(['1:1', '4:3', '16:9', '3:4', '9:16']).default('1:1'),
  });

  app.post('/api/ai/image', requireFirebaseAuth, rateLimitAi, async (req: AuthedRequest, res) => {
    const parsed = imageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid image description.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.1-flash-lite-image',
        input: parsed.data.prompt,
        response_format: {
          type: 'image',
          aspect_ratio: parsed.data.aspectRatio,
        },
        store: false,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);

      const img = interaction.output_image;
      if (!img?.data) {
        res.status(502).json({ error: 'Image generation returned no image. Try refining your prompt.' });
        return;
      }
      const mimeType = img.mime_type || 'image/png';
      res.json({
        imageUrl: `data:${mimeType};base64,${img.data}`,
        mimeType,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // --- Vite dev middleware / static prod serving ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Hikmah AI server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Hikmah AI server:', err);
  process.exit(1);
});
