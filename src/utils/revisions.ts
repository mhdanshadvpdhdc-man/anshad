import type {
  ChatMessage,
  Conversation,
  ConversationRevision,
  LocalBackupBundle,
  RevisionReason,
} from '../types/app';
import { sanitizeMessagePreview, truncateText } from './conversation';

export const MAX_REVISIONS_PER_CONVERSATION = 200;
export const MAX_TOTAL_REVISIONS = 1000;

export function buildRevisionLabel(reason: RevisionReason, customLabel?: string): string {
  const clean = (customLabel || '').trim();
  if (clean) return truncateText(clean, 80);
  switch (reason) {
    case 'manual':
      return 'Saved snapshot';
    case 'edit':
      return 'Before editing message';
    case 'regenerate':
      return 'Before regenerating answer';
    case 'before_restore':
      return 'Backup before restore';
    case 'auto':
      return 'Automatic revision';
  }
}

export function createRevisionRecord(params: {
  id: string;
  conversation: Pick<Conversation, 'id' | 'title' | 'mode' | 'language'>;
  messages: ChatMessage[];
  reason: RevisionReason;
  label?: string;
  createdAtMs?: number;
}): ConversationRevision {
  const now = params.createdAtMs ?? Date.now();
  const snapshotMessages: ChatMessage[] = params.messages
    .filter((m) => !m.isStreaming)
    .map((m) => ({
      ...m,
      attachmentNames: [...(m.attachmentNames || [])],
      sourceLinks: (m.sourceLinks || []).map((s) => ({ ...s })),
      isStreaming: false,
    }));

  const lastMsg = snapshotMessages[snapshotMessages.length - 1];
  const preview = lastMsg
    ? sanitizeMessagePreview(lastMsg.content || lastMsg.imagePrompt || 'Attachment')
    : 'Empty conversation';

  return {
    id: params.id,
    conversationId: params.conversation.id,
    conversationTitle: truncateText(params.conversation.title || 'New Conversation', 140),
    mode: params.conversation.mode,
    language: params.conversation.language,
    reason: params.reason,
    label: buildRevisionLabel(params.reason, params.label),
    messageCount: snapshotMessages.length,
    preview: truncateText(preview, 220),
    messages: snapshotMessages,
    createdAtMs: now,
  };
}

export function pruneRevisions(
  revisions: ConversationRevision[],
  maxPerConversation = MAX_REVISIONS_PER_CONVERSATION,
  maxTotal = MAX_TOTAL_REVISIONS,
): ConversationRevision[] {
  const sorted = [...revisions].sort((a, b) => b.createdAtMs - a.createdAtMs);
  const perConvCount = new Map<string, number>();
  const kept: ConversationRevision[] = [];

  for (const rev of sorted) {
    if (kept.length >= maxTotal) break;
    const count = perConvCount.get(rev.conversationId) || 0;
    if (count >= maxPerConversation) continue;
    perConvCount.set(rev.conversationId, count + 1);
    kept.push(rev);
  }
  return kept;
}

export function validateBackupBundle(input: unknown): LocalBackupBundle | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.conversations) || !Array.isArray(raw.messages)) {
    return null;
  }

  const conversations = raw.conversations.filter(
    (c): c is Conversation =>
      Boolean(c) &&
      typeof c === 'object' &&
      typeof (c as Conversation).id === 'string' &&
      typeof (c as Conversation).title === 'string',
  );

  const messages = raw.messages.filter(
    (m): m is ChatMessage =>
      Boolean(m) &&
      typeof m === 'object' &&
      typeof (m as ChatMessage).id === 'string' &&
      typeof (m as ChatMessage).conversationId === 'string' &&
      typeof (m as ChatMessage).content === 'string',
  );

  const revisions = Array.isArray(raw.revisions)
    ? raw.revisions.filter(
        (r): r is ConversationRevision =>
          Boolean(r) &&
          typeof r === 'object' &&
          typeof (r as ConversationRevision).id === 'string' &&
          typeof (r as ConversationRevision).conversationId === 'string' &&
          Array.isArray((r as ConversationRevision).messages),
      )
    : [];

  return {
    version: 1,
    exportedAtMs: typeof raw.exportedAtMs === 'number' ? raw.exportedAtMs : Date.now(),
    profile: raw.profile && typeof raw.profile === 'object' ? (raw.profile as LocalBackupBundle['profile']) : null,
    conversations: conversations.slice(0, 2000),
    messages: messages.slice(0, 50000),
    revisions: pruneRevisions(revisions),
  };
}
