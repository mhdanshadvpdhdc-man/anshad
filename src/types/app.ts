export type ProTier = 'simple' | 'difficult' | 'extra';

export type ProRequestStatus = 'pending' | 'approved' | 'declined';

export type AiModeId =
  | 'normal'
  | 'deep_research'
  | 'learning'
  | 'quran'
  | 'geography'
  | 'math'
  | 'science'
  | 'creative'
  | 'coding'
  | 'exam_prep';

export type LanguageCode = 'auto' | 'en' | 'ml' | 'ar' | 'hi' | 'ur';

export type ThemePreference = 'light' | 'dark' | 'system';

export type TtsVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type ResponseStyle = 'concise' | 'balanced' | 'detailed';

export type ReasoningDepth = 'low' | 'medium' | 'high' | 'xhigh';

export interface SourceLink {
  title: string;
  url: string;
}

export interface AttachmentPayload {
  name: string;
  mimeType: string;
  size: number;
  base64Data: string;
  kind: 'image' | 'pdf' | 'text';
  textPreview?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  proTier: ProTier;
  defaultMode: AiModeId;
  defaultLanguage: LanguageCode;
  theme: ThemePreference;
  ttsVoice: TtsVoice;
  responseStyle: ResponseStyle;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProRequest {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  requestedTier: ProTier;
  note: string;
  status: ProRequestStatus;
  adminNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  mode: AiModeId;
  language: LanguageCode;
  pinned: boolean;
  messageCount: number;
  lastMessagePreview: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  mode: AiModeId;
  language: LanguageCode;
  reasoningDepth: ReasoningDepth;
  webSearchUsed: boolean;
  attachmentNames: string[];
  sourceLinks: SourceLink[];
  imagePrompt: string;
  generatedImageUrl?: string;
  thoughtSummary?: string;
  createdAtMs: number;
  isStreaming?: boolean;
  isError?: boolean;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedQuiz {
  title: string;
  topic: string;
  questions: QuizQuestion[];
}

export interface SharedSnapshot {
  id: string;
  ownerId: string;
  title: string;
  question: string;
  answer: string;
  mode: AiModeId;
  createdAtMs: number;
}

export type RevisionReason =
  | 'manual'
  | 'edit'
  | 'regenerate'
  | 'before_restore'
  | 'auto';

export interface ConversationRevision {
  id: string;
  conversationId: string;
  conversationTitle: string;
  mode: AiModeId;
  language: LanguageCode;
  reason: RevisionReason;
  label: string;
  messageCount: number;
  preview: string;
  messages: ChatMessage[];
  createdAtMs: number;
}

export interface StorageStats {
  engine: 'indexeddb' | 'memory';
  conversations: number;
  messages: number;
  revisions: number;
}

export interface LocalBackupBundle {
  version: 1;
  exportedAtMs: number;
  profile: UserProfile | null;
  conversations: Conversation[];
  messages: ChatMessage[];
  revisions: ConversationRevision[];
}

