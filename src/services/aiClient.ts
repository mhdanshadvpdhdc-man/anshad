import { auth } from '../firebase';
import type {
  AiModeId,
  AttachmentPayload,
  GeneratedQuiz,
  LanguageCode,
  ProTier,
  ReasoningDepth,
  ResponseStyle,
  SourceLink,
  TtsVoice,
} from '../types/app';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to continue.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export interface StreamChatParams {
  prompt: string;
  mode: AiModeId;
  language: LanguageCode;
  responseStyle: ResponseStyle;
  reasoningDepth: ReasoningDepth;
  proTier: ProTier;
  webSearch: boolean;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments: AttachmentPayload[];
  signal?: AbortSignal;
  onDelta: (text: string) => void;
  onThought?: (text: string) => void;
  onSources?: (sources: SourceLink[]) => void;
}

export async function streamChatResponse(params: StreamChatParams): Promise<{
  text: string;
  sources: SourceLink[];
  thoughtSummary: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      prompt: params.prompt,
      mode: params.mode,
      language: params.language,
      responseStyle: params.responseStyle,
      reasoningDepth: params.reasoningDepth,
      proTier: params.proTier,
      webSearch: params.webSearch,
      history: params.history,
      attachments: params.attachments.map((a) => ({
        name: a.name,
        mimeType: a.mimeType,
        kind: a.kind,
        base64Data: a.kind === 'text' ? undefined : a.base64Data,
        textPreview: a.kind === 'text' ? a.textPreview : undefined,
      })),
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(errBody.error || 'Failed to reach AI service.');
  }

  if (!res.body) {
    throw new Error('Streaming response unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let thoughtSummary = '';
  let sources: SourceLink[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() || '';

    for (const part of parts) {
      const lines = part.split('\n');
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        let evt: { type?: string; text?: string; message?: string; sources?: SourceLink[] };
        try {
          evt = JSON.parse(raw);
        } catch {
          continue;
        }
        if (evt.type === 'delta' && evt.text) {
          fullText += evt.text;
          params.onDelta(evt.text);
        } else if (evt.type === 'thought' && evt.text) {
          thoughtSummary += evt.text;
          params.onThought?.(evt.text);
        } else if (evt.type === 'sources' && Array.isArray(evt.sources)) {
          sources = evt.sources;
          params.onSources?.(evt.sources);
        } else if (evt.type === 'error') {
          throw new Error(evt.message || 'AI response error.');
        }
      }
    }
  }

  return { text: fullText, sources, thoughtSummary };
}

export async function synthesizeSpeech(
  text: string,
  voice: TtsVoice,
  language: string,
): Promise<{ audioBase64: string; mimeType: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/tts', {
    method: 'POST',
    headers,
    body: JSON.stringify({ text, voice, language }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Voice playback failed.');
  }
  return data;
}

export async function transcribeVoice(
  base64Audio: string,
  mimeType: string,
): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/transcribe', {
    method: 'POST',
    headers,
    body: JSON.stringify({ base64Audio, mimeType }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Voice transcription failed.');
  }
  return data.text || '';
}

export async function generateQuiz(params: {
  topic: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  count: number;
  language: LanguageCode;
}): Promise<GeneratedQuiz> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/quiz', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Quiz generation failed.');
  }
  return data as GeneratedQuiz;
}

export async function generateAiImage(params: {
  prompt: string;
  aspectRatio: '1:1' | '4:3' | '16:9' | '3:4' | '9:16';
}): Promise<{ imageUrl: string; mimeType: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/image', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Image generation failed.');
  }
  return data;
}
