import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Inbox,
  Loader2,
  Mic,
  MicOff,
  Moon,
  PanelLeft,
  Paperclip,
  Pencil,
  RotateCcw,
  Send,
  Share2,
  Square,
  Sun,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AiModeId,
  AttachmentPayload,
  ChatMessage,
  Conversation,
  LanguageCode,
  ProTier,
  ReasoningDepth,
  UserProfile,
} from '../types/app';
import { AI_MODES, getModeConfig, LANGUAGE_MAP, LANGUAGE_OPTIONS } from '../utils/modes';
import { getProTierConfig } from '../utils/proTiers';
import { generateConversationTitle, sanitizeSafeUrl } from '../utils/conversation';
import {
  createConversation,
  createSharedSnapshot,
  saveMessageAndUpdateConversation,
  updateConversationMeta,
} from '../services/firestoreService';
import { streamChatResponse, synthesizeSpeech, transcribeVoice } from '../services/aiClient';
import { ModeIcon } from './ModeIcon';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  user: User;
  profile: UserProfile | null;
  activeTier: ProTier;
  isAdmin: boolean;
  pendingAdminCount: number;
  incomingNotice?: string | null;
  activeConversation: Conversation | null;
  messages: ChatMessage[];
  loadingMessages: boolean;
  sidebarOpen: boolean;
  isDark: boolean;
  onToggleSidebar: () => void;
  onToggleTheme: () => void;
  onOpenProMode: () => void;
  onOpenAdminPanel: () => void;
  onDismissIncomingNotice?: () => void;
  onConversationCreated: (conv: Conversation) => void;
  onConversationUpdated: (id: string, patch: Partial<Conversation>) => void;
  onMessagesChange: (updater: (prev: ChatMessage[]) => ChatMessage[]) => void;
}

const MAX_FILE_BYTES = 7 * 1024 * 1024; // 7 MB

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function ChatWorkspace({
  user,
  profile,
  activeTier,
  isAdmin,
  pendingAdminCount,
  incomingNotice,
  activeConversation,
  messages,
  loadingMessages,
  sidebarOpen,
  isDark,
  onToggleSidebar,
  onToggleTheme,
  onOpenProMode,
  onOpenAdminPanel,
  onDismissIncomingNotice,
  onConversationCreated,
  onConversationUpdated,
  onMessagesChange,
}: ChatWorkspaceProps) {
  const [mode, setMode] = useState<AiModeId>(activeConversation?.mode || profile?.defaultMode || 'normal');
  const [language, setLanguage] = useState<LanguageCode>(
    activeConversation?.language || profile?.defaultLanguage || 'auto',
  );
  const [webSearch, setWebSearch] = useState(getModeConfig(mode).defaultWebSearch);
  const [reasoningDepth, setReasoningDepth] = useState<ReasoningDepth>(getModeConfig(mode).defaultReasoning);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentPayload[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});

  // Voice recording & TTS
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync mode/language when switching conversations
  useEffect(() => {
    if (activeConversation) {
      setMode(activeConversation.mode);
      setLanguage(activeConversation.language);
      const cfg = getModeConfig(activeConversation.mode);
      setWebSearch(cfg.defaultWebSearch);
      setReasoningDepth(cfg.defaultReasoning);
    } else if (profile) {
      setMode(profile.defaultMode);
      setLanguage(profile.defaultLanguage);
      const cfg = getModeConfig(profile.defaultMode);
      setWebSearch(cfg.defaultWebSearch);
      setReasoningDepth(cfg.defaultReasoning);
    }
    setErrorBanner(null);
  }, [activeConversation?.id]);

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const handleModeChange = (nextMode: AiModeId) => {
    setMode(nextMode);
    const cfg = getModeConfig(nextMode);
    setWebSearch(cfg.defaultWebSearch);
    setReasoningDepth(cfg.defaultReasoning);
    if (activeConversation) {
      onConversationUpdated(activeConversation.id, { mode: nextMode });
      void updateConversationMeta(activeConversation.id, { mode: nextMode }).catch(() => undefined);
    }
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    if (activeConversation) {
      onConversationUpdated(activeConversation.id, { language: nextLang });
      void updateConversationMeta(activeConversation.id, { language: nextLang }).catch(() => undefined);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const next: AttachmentPayload[] = [...attachments];
    for (const file of files) {
      if (next.length >= 4) {
        setErrorBanner('You can attach up to 4 files per message.');
        break;
      }
      if (file.size > MAX_FILE_BYTES) {
        setErrorBanner(`${file.name} exceeds the 7 MB limit.`);
        continue;
      }

      if (file.type.startsWith('image/')) {
        const b64 = await fileToBase64(file);
        next.push({ name: file.name, mimeType: file.type, size: file.size, base64Data: b64, kind: 'image' });
      } else if (file.type === 'application/pdf') {
        const b64 = await fileToBase64(file);
        next.push({ name: file.name, mimeType: 'application/pdf', size: file.size, base64Data: b64, kind: 'pdf' });
      } else {
        const text = await file.text();
        next.push({
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          base64Data: '',
          kind: 'text',
          textPreview: text.slice(0, 60_000),
        });
      }
    }
    setAttachments(next);
  };

  const stopAudio = () => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    setSpeakingMsgId(null);
  };

  const handleToggleVoiceRecord = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    setErrorBanner(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorBanner('Microphone access is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;

        setTranscribing(true);
        try {
          const reader = new FileReader();
          const base64 = await new Promise<string>((resolve, reject) => {
            reader.onload = () => {
              const str = String(reader.result || '');
              const idx = str.indexOf(',');
              resolve(idx >= 0 ? str.slice(idx + 1) : str);
            };
            reader.onerror = () => reject(new Error('Failed to read audio.'));
            reader.readAsDataURL(blob);
          });
          const transcript = await transcribeVoice(base64, blob.type || 'audio/webm');
          if (transcript) {
            setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
          } else {
            setErrorBanner('No speech detected. Please try again.');
          }
        } catch (err) {
          setErrorBanner(err instanceof Error ? err.message : 'Transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorBanner('Microphone permission was denied.');
    }
  };

  const handleSpeakMessage = async (msg: ChatMessage) => {
    if (speakingMsgId === msg.id) {
      stopAudio();
      return;
    }
    stopAudio();
    setLoadingTtsId(msg.id);
    setErrorBanner(null);

    try {
      const locale = LANGUAGE_MAP[msg.language]?.ttsLocale || 'en-US';
      const voice = profile?.ttsVoice || 'Kore';
      const { audioBase64, mimeType } = await synthesizeSpeech(msg.content, voice, locale);
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      audioElRef.current = audio;
      setSpeakingMsgId(msg.id);
      audio.onended = () => setSpeakingMsgId(null);
      audio.onerror = () => {
        setSpeakingMsgId(null);
        setErrorBanner('Audio playback failed.');
      };
      await audio.play();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not play voice response.');
    } finally {
      setLoadingTtsId(null);
    }
  };

  const runPrompt = async (
    promptText: string,
    opts?: {
      historyOverride?: ChatMessage[];
      attachmentsOverride?: AttachmentPayload[];
      skipUserMessageAppend?: boolean;
    },
  ) => {
    const cleanPrompt = promptText.trim();
    if (!cleanPrompt || streaming) return;

    setErrorBanner(null);
    setStreaming(true);

    const usedAttachments = opts?.attachmentsOverride ?? attachments;
    const baseHistory = opts?.historyOverride ?? messages;
    let conv = activeConversation;

    try {
      if (!conv) {
        const title = generateConversationTitle(cleanPrompt);
        conv = await createConversation(user.uid, { title, mode, language });
        onConversationCreated(conv);
      }

      const tempUserId = `temp_user_${Date.now()}`;
      const tempAsstId = `temp_asst_${Date.now() + 1}`;
      const nextCountBase = baseHistory.length;

      let userMsgLocal: ChatMessage | null = null;
      if (!opts?.skipUserMessageAppend) {
        userMsgLocal = {
          id: tempUserId,
          ownerId: user.uid,
          conversationId: conv.id,
          role: 'user',
          content: cleanPrompt,
          mode,
          language,
          reasoningDepth,
          webSearchUsed: webSearch,
          attachmentNames: usedAttachments.map((a) => a.name),
          sourceLinks: [],
          imagePrompt: '',
          createdAtMs: Date.now(),
        };
      }

      const asstMsgPlaceholder: ChatMessage = {
        id: tempAsstId,
        ownerId: user.uid,
        conversationId: conv.id,
        role: 'assistant',
        content: '',
        mode,
        language,
        reasoningDepth,
        webSearchUsed: webSearch,
        attachmentNames: [],
        sourceLinks: [],
        imagePrompt: '',
        thoughtSummary: '',
        createdAtMs: Date.now() + 1,
        isStreaming: true,
      };

      onMessagesChange((prev) => {
        const start = opts?.historyOverride ? [...opts.historyOverride] : [...prev];
        if (userMsgLocal) start.push(userMsgLocal);
        start.push(asstMsgPlaceholder);
        return start;
      });

      if (!opts?.skipUserMessageAppend) {
        setInput('');
        setAttachments([]);
      }

      // Persist user message to Firestore first
      if (userMsgLocal) {
        const savedUser = await saveMessageAndUpdateConversation(
          user.uid,
          conv.id,
          {
            role: 'user',
            content: cleanPrompt,
            mode,
            language,
            reasoningDepth,
            webSearchUsed: webSearch,
            attachmentNames: usedAttachments.map((a) => a.name),
          },
          nextCountBase + 1,
        );
        onMessagesChange((prev) => prev.map((m) => (m.id === tempUserId ? savedUser : m)));
        onConversationUpdated(conv.id, {
          messageCount: nextCountBase + 1,
          lastMessagePreview: cleanPrompt.slice(0, 180),
          updatedAtMs: Date.now(),
        });
      }

      const historyPayload = baseHistory
        .filter((m) => !m.isError && m.content.trim())
        .slice(-16)
        .map((m) => ({ role: m.role, content: m.content }));

      const controller = new AbortController();
      abortRef.current = controller;

      const result = await streamChatResponse({
        prompt: cleanPrompt,
        mode,
        language,
        responseStyle: profile?.responseStyle || 'balanced',
        reasoningDepth,
        proTier: activeTier,
        webSearch,
        history: historyPayload,
        attachments: usedAttachments,
        signal: controller.signal,
        onDelta: (delta) => {
          onMessagesChange((prev) =>
            prev.map((m) => (m.id === tempAsstId ? { ...m, content: m.content + delta } : m)),
          );
        },
        onThought: (thought) => {
          onMessagesChange((prev) =>
            prev.map((m) =>
              m.id === tempAsstId ? { ...m, thoughtSummary: (m.thoughtSummary || '') + thought } : m,
            ),
          );
        },
        onSources: (sources) => {
          onMessagesChange((prev) =>
            prev.map((m) => (m.id === tempAsstId ? { ...m, sourceLinks: sources } : m)),
          );
        },
      });

      const finalText = result.text.trim() || 'No response received. Please try rephrasing your question.';
      const savedAsst = await saveMessageAndUpdateConversation(
        user.uid,
        conv.id,
        {
          role: 'assistant',
          content: finalText,
          mode,
          language,
          reasoningDepth,
          webSearchUsed: webSearch,
          sourceLinks: result.sources,
        },
        nextCountBase + (userMsgLocal ? 2 : 1),
      );

      onMessagesChange((prev) =>
        prev.map((m) =>
          m.id === tempAsstId
            ? { ...savedAsst, thoughtSummary: result.thoughtSummary, isStreaming: false }
            : m,
        ),
      );

      onConversationUpdated(conv.id, {
        messageCount: nextCountBase + (userMsgLocal ? 2 : 1),
        lastMessagePreview: finalText.slice(0, 180),
        updatedAtMs: Date.now(),
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        onMessagesChange((prev) =>
          prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
        );
      } else {
        const message = err instanceof Error ? err.message : 'Unable to complete response.';
        setErrorBanner(message);
        onMessagesChange((prev) =>
          prev.map((m) =>
            m.isStreaming ? { ...m, content: message, isStreaming: false, isError: true } : m,
          ),
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
  };

  const handleRegenerate = (asstIndex: number) => {
    if (streaming) return;
    const prevUserIdx = asstIndex - 1;
    if (prevUserIdx < 0 || messages[prevUserIdx].role !== 'user') return;
    const prompt = messages[prevUserIdx].content;
    const priorHistory = messages.slice(0, asstIndex);
    void runPrompt(prompt, {
      historyOverride: priorHistory,
      attachmentsOverride: [],
      skipUserMessageAppend: true,
    });
  };

  const handleCommitEdit = (msgIndex: number) => {
    const clean = editingText.trim();
    if (!clean || streaming) return;
    setEditingMsgId(null);
    const prior = messages.slice(0, msgIndex);
    void runPrompt(clean, { historyOverride: prior, attachmentsOverride: [] });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1800);
    } catch {
      showToast('Copy unavailable in this browser.');
    }
  };

  const handleShare = async (asstIndex: number) => {
    const answerMsg = messages[asstIndex];
    const questionMsg = asstIndex > 0 ? messages[asstIndex - 1] : null;
    try {
      const shareId = await createSharedSnapshot(user.uid, {
        title: activeConversation?.title || generateConversationTitle(questionMsg?.content || 'Shared Answer'),
        question: questionMsg?.content || 'Question',
        answer: answerMsg.content,
        mode: answerMsg.mode,
      });
      const url = `${window.location.origin}/?share=${encodeURIComponent(shareId)}`;
      await navigator.clipboard.writeText(url).catch(() => undefined);
      showToast('Share link copied to clipboard.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to create share link.');
    }
  };

  const modeCfg = getModeConfig(mode);

  return (
    <div className="flex-1 flex flex-col min-w-0 h-screen bg-slate-50 dark:bg-[#0B0F17]">
      {/* Workspace Header */}
      <header className="h-14 shrink-0 px-3 sm:px-5 border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-[#0F1623]/85 backdrop-blur-md flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? 'Collapse sidebar' : 'Open sidebar'}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <label htmlFor="workspace-mode" className="sr-only">
            AI Mode
          </label>
          <select
            id="workspace-mode"
            value={mode}
            onChange={(e) => handleModeChange(e.target.value as AiModeId)}
            className="max-w-[210px] sm:max-w-[260px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
          >
            {AI_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              aria-label={`Receive Requests${pendingAdminCount > 0 ? `: ${pendingAdminCount} pending` : ''}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300/80 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/35 text-xs font-medium text-amber-900 dark:text-amber-200 hover:border-amber-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Inbox className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Receive Requests</span>
              {pendingAdminCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-semibold">
                  ({pendingAdminCount})
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProMode}
            aria-label={`Pro Mode: ${getProTierConfig(activeTier).shortLabel}`}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTier === 'extra'
                ? 'border-teal-600/60 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-teal-600/50'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span className="hidden sm:inline">{getProTierConfig(activeTier).shortLabel}</span>
          </button>

          <label htmlFor="workspace-lang" className="sr-only">
            Response language
          </label>
          <select
            id="workspace-lang"
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {isAdmin && incomingNotice && (
        <div
          role="status"
          className="shrink-0 px-4 sm:px-6 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900/70 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Inbox className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-medium">{incomingNotice}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAdminPanel}
              className="px-2.5 py-1 rounded-md bg-amber-800 hover:bg-amber-900 dark:bg-amber-700 dark:hover:bg-amber-600 text-white font-medium cursor-pointer"
            >
              Review
            </button>
            {onDismissIncomingNotice && (
              <button
                type="button"
                onClick={onDismissIncomingNotice}
                aria-label="Dismiss incoming request notice"
                className="p-1 text-amber-800 dark:text-amber-200 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Message Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-3xl mx-auto">
          {loadingMessages ? (
            <div className="flex items-center justify-center py-20 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading conversation…
            </div>
          ) : messages.length === 0 ? (
            <div className="py-8 sm:py-14 space-y-8">
              <div className="text-center max-w-xl mx-auto">
                <div className="w-11 h-11 mx-auto rounded-2xl bg-teal-700/10 dark:bg-teal-400/10 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-4">
                  <ModeIcon mode={mode} className="w-5 h-5" />
                </div>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  {modeCfg.name}
                </h1>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {modeCfg.description}
                </p>
              </div>

              {/* Quick Mode Switcher */}
              <div className="flex flex-wrap justify-center gap-2">
                {AI_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleModeChange(m.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                      mode === m.id
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:border-teal-600/50'
                    }`}
                  >
                    <ModeIcon mode={m.id} className="w-3.5 h-3.5" />
                    <span>{m.shortName}</span>
                  </button>
                ))}
              </div>

              {/* Starter Prompts */}
              <div className="grid sm:grid-cols-2 gap-3">
                {modeCfg.starterPrompts.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => void runPrompt(starter)}
                    className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-teal-600/60 transition-colors cursor-pointer"
                  >
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                      {starter}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isEditing = editingMsgId === msg.id;
                const thoughtOpen = Boolean(expandedThoughts[msg.id]);

                return (
                  <article key={msg.id} className={isUser ? 'flex justify-end' : 'flex justify-start'}>
                    <div
                      className={`max-w-[92%] sm:max-w-[86%] ${
                        isUser
                          ? 'rounded-2xl rounded-tr-sm bg-slate-900 text-white dark:bg-teal-900/60 dark:border dark:border-teal-700/40 px-4 py-3'
                          : 'w-full'
                      }`}
                    >
                      {isUser ? (
                        <div>
                          {msg.attachmentNames.length > 0 && (
                            <div className="mb-2 flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                              {msg.attachmentNames.map((name, i) => (
                                <span
                                  key={`${name}-${i}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10"
                                >
                                  <Paperclip className="w-3 h-3" />
                                  {name}
                                </span>
                              ))}
                            </div>
                          )}

                          {isEditing ? (
                            <div className="space-y-2 min-w-[240px]">
                              <textarea
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                rows={3}
                                className="w-full rounded-lg bg-white/10 border border-white/25 p-2 text-sm text-white focus:outline-none"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingMsgId(null)}
                                  className="px-2.5 py-1 text-xs rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCommitEdit(idx)}
                                  className="px-3 py-1 text-xs rounded bg-teal-600 hover:bg-teal-500 font-medium cursor-pointer"
                                >
                                  Save &amp; Send
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                          )}

                          {!isEditing && !streaming && (
                            <div className="mt-1.5 flex justify-end gap-2 text-[11px] text-slate-400">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingText(msg.content);
                                }}
                                aria-label="Edit message"
                                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopy(msg.id, msg.content)}
                                aria-label="Copy message"
                                className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                              >
                                {copiedId === msg.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                {copiedId === msg.id ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <ModeIcon mode={msg.mode} className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                            <span className="font-medium text-slate-700 dark:text-slate-300">
                              Hikmah AI
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{getModeConfig(msg.mode).shortName}</span>
                            {msg.webSearchUsed && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Web search</span>
                              </>
                            )}
                          </div>

                          {msg.thoughtSummary && (
                            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedThoughts((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                                }
                                aria-expanded={thoughtOpen}
                                className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                              >
                                {thoughtOpen ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                <span>Reasoning summary</span>
                              </button>
                              {thoughtOpen && (
                                <div className="px-3.5 pb-3 text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap border-t border-slate-200/70 dark:border-slate-800 pt-2">
                                  {msg.thoughtSummary}
                                </div>
                              )}
                            </div>
                          )}

                          {msg.generatedImageUrl && (
                            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                              <img
                                src={msg.generatedImageUrl}
                                alt={msg.imagePrompt || 'Generated image'}
                                className="w-full max-h-[420px] object-contain"
                              />
                              <div className="px-4 py-2.5 flex items-center justify-between text-xs text-slate-500 border-t border-slate-200 dark:border-slate-800">
                                <span className="truncate">{msg.imagePrompt}</span>
                                <a
                                  href={msg.generatedImageUrl}
                                  download={`hikmah-ai-${msg.id}.png`}
                                  className="text-teal-700 dark:text-teal-400 font-medium shrink-0 ml-3 hover:underline"
                                >
                                  Download
                                </a>
                              </div>
                            </div>
                          )}

                          <div
                            className={`rounded-2xl border px-5 py-4 ${
                              msg.isError
                                ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]'
                            }`}
                          >
                            {msg.isStreaming && !msg.content ? (
                              <div className="flex items-center gap-2 text-sm text-slate-500 py-1">
                                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                                <span>Thinking…</span>
                              </div>
                            ) : (
                              <MarkdownRenderer content={msg.content} />
                            )}
                          </div>

                          {msg.sourceLinks.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Sources
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {msg.sourceLinks.map((src, si) => {
                                  const safe = sanitizeSafeUrl(src.url);
                                  if (!safe) return null;
                                  return (
                                    <a
                                      key={`${safe}-${si}`}
                                      href={safe}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs text-slate-700 dark:text-slate-300 hover:border-teal-600/50 transition-colors max-w-[240px]"
                                    >
                                      <ExternalLink className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
                                      <span className="truncate">{src.title}</span>
                                    </a>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {!msg.isStreaming && !msg.isError && msg.content && (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <button
                                type="button"
                                onClick={() => void handleCopy(msg.id, msg.content)}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleSpeakMessage(msg)}
                                disabled={loadingTtsId === msg.id}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer disabled:opacity-60"
                              >
                                {loadingTtsId === msg.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : speakingMsgId === msg.id ? (
                                  <VolumeX className="w-3.5 h-3.5 text-teal-600" />
                                ) : (
                                  <Volume2 className="w-3.5 h-3.5" />
                                )}
                                <span>{speakingMsgId === msg.id ? 'Stop' : 'Read aloud'}</span>
                              </button>

                              {!streaming && idx > 0 && messages[idx - 1].role === 'user' && (
                                <button
                                  type="button"
                                  onClick={() => handleRegenerate(idx)}
                                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Regenerate</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => void handleShare(idx)}
                                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                                <span>Share</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer Area */}
      <div className="shrink-0 px-4 sm:px-6 pb-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70 bg-slate-50 dark:bg-[#0B0F17]">
        <div className="max-w-3xl mx-auto space-y-2">
          {errorBanner && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error"
                className="shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className="text-center text-xs font-medium text-teal-700 dark:text-teal-400"
            >
              {toast}
            </div>
          )}

          <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] shadow-xs focus-within:ring-2 focus-within:ring-teal-600/35 focus-within:border-teal-600 transition-shadow">
            {attachments.length > 0 && (
              <div className="px-3.5 pt-3 flex flex-wrap gap-2">
                {attachments.map((att, i) => (
                  <div
                    key={`${att.name}-${i}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-700 dark:text-slate-200"
                  >
                    {att.kind === 'image' ? (
                      <ImageIcon className="w-3.5 h-3.5 text-teal-600" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-teal-600" />
                    )}
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label={`Remove ${att.name}`}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void runPrompt(input);
                }
              }}
              placeholder={`Ask ${modeCfg.name} anything (English, മലയാളം, العربية, हिन्दी, اردو)…`}
              aria-label="Message prompt"
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-sm sm:text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none max-h-[180px]"
            />

            <div className="px-3 pb-2.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.py,.html,.css"
                  onChange={(e) => void handleFileSelect(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach image, PDF, or document"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Attach</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWebSearch((w) => !w)}
                  aria-pressed={webSearch}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    webSearch
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-600/40'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Web Search</span>
                </button>

                <label htmlFor="reasoning-depth" className="sr-only">
                  Reasoning depth
                </label>
                <select
                  id="reasoning-depth"
                  value={reasoningDepth}
                  onChange={(e) => setReasoningDepth(e.target.value as ReasoningDepth)}
                  className="px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="low">Fast</option>
                  <option value="medium">Balanced</option>
                  <option value="high">Deep</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleToggleVoiceRecord()}
                  disabled={transcribing}
                  aria-label={recording ? 'Stop voice recording' : 'Start voice input'}
                  className={`p-2 rounded-xl transition-colors cursor-pointer disabled:opacity-60 ${
                    recording
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {transcribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : recording ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4" />
                  )}
                </button>

                {streaming ? (
                  <button
                    type="button"
                    onClick={handleStopStream}
                    aria-label="Stop generating"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runPrompt(input)}
                    disabled={!input.trim() && attachments.length === 0}
                    aria-label="Send message"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
            Verify important religious, scientific, medical, or legal references with authoritative sources.
          </p>
        </div>
      </div>
    </div>
  );
}
