import type {
  AiModeId,
  ChatMessage,
  Conversation,
  ConversationRevision,
  LanguageCode,
  LocalBackupBundle,
  ProTier,
  ReasoningDepth,
  ResponseStyle,
  RevisionReason,
  SharedSnapshot,
  SourceLink,
  StorageStats,
  ThemePreference,
  TtsVoice,
  UserProfile,
} from '../types/app';
import {
  sanitizeAttachmentNames,
  sanitizeMessagePreview,
  sanitizeSourceLinks,
  truncateText,
} from '../utils/conversation';
import {
  createRevisionRecord,
  MAX_REVISIONS_PER_CONVERSATION,
  MAX_TOTAL_REVISIONS,
  pruneRevisions,
  validateBackupBundle,
} from '../utils/revisions';
import { normalizeProTier } from '../utils/proTiers';

const DEFAULT_DB_NAME = 'hikmah-ai-db';
const DB_VERSION = 1;
const STORE_META = 'meta';
const STORE_CONVERSATIONS = 'conversations';
const STORE_MESSAGES = 'messages';
const STORE_REVISIONS = 'revisions';
const STORE_SHARES = 'sharedSnapshots';
const PROFILE_KEY = 'workspace-profile';

export const LOCAL_OWNER_ID = 'local-workspace';

let activeOwnerId = LOCAL_OWNER_ID;
let activeDbName = DEFAULT_DB_NAME;

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function defaultProfile(): UserProfile {
  return {
    uid: activeOwnerId,
    displayName: 'Scholar',
    email: 'Saved locally · Revisions enabled',
    proTier: 'simple',
    defaultMode: 'normal',
    defaultLanguage: 'auto',
    theme: 'light',
    ttsVoice: 'Kore',
    responseStyle: 'balanced',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

// In-memory fallback if IndexedDB is blocked in strict private mode
const memory = {
  profile: defaultProfile(),
  conversations: new Map<string, Conversation>(),
  messages: new Map<string, ChatMessage>(),
  revisions: new Map<string, ConversationRevision>(),
  shares: new Map<string, SharedSnapshot>(),
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function setActiveStorageUser(uid: string | null): void {
  const safeUid = uid ? uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 96) : '';
  const nextOwner = safeUid || LOCAL_OWNER_ID;
  const nextDbName = safeUid ? `${DEFAULT_DB_NAME}-${safeUid}` : DEFAULT_DB_NAME;
  if (nextDbName === activeDbName && nextOwner === activeOwnerId) return;

  activeOwnerId = nextOwner;
  activeDbName = nextDbName;
  dbPromise = null;
  memory.profile = defaultProfile();
  memory.conversations.clear();
  memory.messages.clear();
  memory.revisions.clear();
  memory.shares.clear();
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  const targetName = activeDbName;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(targetName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
        if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
          const convStore = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
          convStore.createIndex('updatedAtMs', 'updatedAtMs', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
          const msgStore = db.createObjectStore(STORE_MESSAGES, { keyPath: 'id' });
          msgStore.createIndex('conversationId', 'conversationId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_REVISIONS)) {
          const revStore = db.createObjectStore(STORE_REVISIONS, { keyPath: 'id' });
          revStore.createIndex('conversationId', 'conversationId', { unique: false });
          revStore.createIndex('createdAtMs', 'createdAtMs', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SHARES)) {
          db.createObjectStore(STORE_SHARES, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

// --- Profile & Settings ---

export async function getLocalProfile(): Promise<UserProfile> {
  const db = await openDb();
  if (!db) return { ...memory.profile };
  const tx = db.transaction(STORE_META, 'readwrite');
  const store = tx.objectStore(STORE_META);
  const existing = (await idbReq(store.get(PROFILE_KEY))) as UserProfile | undefined;
  if (existing && typeof existing === 'object') {
    await txDone(tx);
    return {
      ...defaultProfile(),
      ...existing,
      proTier: normalizeProTier(existing.proTier),
    };
  }
  const fresh = defaultProfile();
  store.put(fresh, PROFILE_KEY);
  await txDone(tx);
  return fresh;
}

export async function updateLocalProfile(
  updates: Partial<{
    displayName: string;
    defaultMode: AiModeId;
    defaultLanguage: LanguageCode;
    theme: ThemePreference;
    ttsVoice: TtsVoice;
    responseStyle: ResponseStyle;
    proTier: ProTier;
  }>,
): Promise<UserProfile> {
  const current = await getLocalProfile();
  const next: UserProfile = {
    ...current,
    ...updates,
    ...(updates.displayName !== undefined
      ? { displayName: truncateText(updates.displayName || 'Local Workspace', 100) }
      : {}),
    ...(updates.proTier !== undefined ? { proTier: normalizeProTier(updates.proTier) } : {}),
    updatedAt: Date.now(),
  };

  const db = await openDb();
  if (!db) {
    memory.profile = next;
    return next;
  }
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put(next, PROFILE_KEY);
  await txDone(tx);
  return next;
}

// --- Conversations ---

export async function listLocalConversations(): Promise<Conversation[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(memory.conversations.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }
  const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
  const all = ((await idbReq(tx.objectStore(STORE_CONVERSATIONS).getAll())) || []) as Conversation[];
  await txDone(tx);
  return all.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function createLocalConversation(params: {
  title: string;
  mode: AiModeId;
  language: LanguageCode;
}): Promise<Conversation> {
  const now = Date.now();
  const conv: Conversation = {
    id: makeDocId('conv'),
    ownerId: LOCAL_OWNER_ID,
    title: truncateText(params.title || 'New Conversation', 140),
    mode: params.mode,
    language: params.language,
    pinned: false,
    messageCount: 0,
    lastMessagePreview: '',
    createdAtMs: now,
    updatedAtMs: now,
  };

  const db = await openDb();
  if (!db) {
    memory.conversations.set(conv.id, conv);
    return conv;
  }
  const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
  tx.objectStore(STORE_CONVERSATIONS).put(conv);
  await txDone(tx);
  return conv;
}

export async function updateLocalConversation(
  id: string,
  updates: Partial<{
    title: string;
    mode: AiModeId;
    language: LanguageCode;
    pinned: boolean;
    messageCount: number;
    lastMessagePreview: string;
    updatedAtMs: number;
  }>,
): Promise<void> {
  const db = await openDb();
  if (!db) {
    const existing = memory.conversations.get(id);
    if (!existing) return;
    memory.conversations.set(id, {
      ...existing,
      ...updates,
      ...(updates.title !== undefined ? { title: truncateText(updates.title || 'Untitled', 140) } : {}),
      ...(updates.lastMessagePreview !== undefined
        ? { lastMessagePreview: truncateText(updates.lastMessagePreview, 220) }
        : {}),
      updatedAtMs: updates.updatedAtMs ?? Date.now(),
    });
    return;
  }

  const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
  const store = tx.objectStore(STORE_CONVERSATIONS);
  const existing = (await idbReq(store.get(id))) as Conversation | undefined;
  if (existing) {
    store.put({
      ...existing,
      ...updates,
      ...(updates.title !== undefined ? { title: truncateText(updates.title || 'Untitled', 140) } : {}),
      ...(updates.lastMessagePreview !== undefined
        ? { lastMessagePreview: truncateText(updates.lastMessagePreview, 220) }
        : {}),
      updatedAtMs: updates.updatedAtMs ?? Date.now(),
    });
  }
  await txDone(tx);
}

export async function deleteLocalConversation(id: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory.conversations.delete(id);
    for (const [mid, msg] of memory.messages) {
      if (msg.conversationId === id) memory.messages.delete(mid);
    }
    for (const [rid, rev] of memory.revisions) {
      if (rev.conversationId === id) memory.revisions.delete(rid);
    }
    return;
  }

  const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES, STORE_REVISIONS], 'readwrite');
  tx.objectStore(STORE_CONVERSATIONS).delete(id);

  const msgStore = tx.objectStore(STORE_MESSAGES);
  const msgs = ((await idbReq(msgStore.index('conversationId').getAllKeys(id))) || []) as IDBValidKey[];
  for (const key of msgs) msgStore.delete(key);

  const revStore = tx.objectStore(STORE_REVISIONS);
  const revs = ((await idbReq(revStore.index('conversationId').getAllKeys(id))) || []) as IDBValidKey[];
  for (const key of revs) revStore.delete(key);

  await txDone(tx);
}

export async function clearAllLocalData(): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory.conversations.clear();
    memory.messages.clear();
    memory.revisions.clear();
    memory.shares.clear();
    return;
  }
  const tx = db.transaction(
    [STORE_CONVERSATIONS, STORE_MESSAGES, STORE_REVISIONS, STORE_SHARES],
    'readwrite',
  );
  tx.objectStore(STORE_CONVERSATIONS).clear();
  tx.objectStore(STORE_MESSAGES).clear();
  tx.objectStore(STORE_REVISIONS).clear();
  tx.objectStore(STORE_SHARES).clear();
  await txDone(tx);
}

// --- Messages ---

export async function listLocalMessages(conversationId: string): Promise<ChatMessage[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(memory.messages.values())
      .filter((m) => m.conversationId === conversationId)
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }
  const tx = db.transaction(STORE_MESSAGES, 'readonly');
  const msgs = ((await idbReq(
    tx.objectStore(STORE_MESSAGES).index('conversationId').getAll(conversationId),
  )) || []) as ChatMessage[];
  await txDone(tx);
  return msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export async function saveLocalMessage(
  conversationId: string,
  msg: {
    id?: string;
    role: 'user' | 'assistant';
    content: string;
    mode: AiModeId;
    language: LanguageCode;
    reasoningDepth: ReasoningDepth;
    webSearchUsed: boolean;
    attachmentNames?: string[];
    sourceLinks?: SourceLink[];
    imagePrompt?: string;
    generatedImageUrl?: string;
    thoughtSummary?: string;
    createdAtMs?: number;
  },
  nextMessageCount: number,
): Promise<ChatMessage> {
  const record: ChatMessage = {
    id: msg.id || makeDocId('msg'),
    ownerId: LOCAL_OWNER_ID,
    conversationId,
    role: msg.role,
    content: msg.content.slice(0, 120_000),
    mode: msg.mode,
    language: msg.language,
    reasoningDepth: msg.reasoningDepth,
    webSearchUsed: Boolean(msg.webSearchUsed),
    attachmentNames: sanitizeAttachmentNames(msg.attachmentNames || []),
    sourceLinks: sanitizeSourceLinks(msg.sourceLinks || []),
    imagePrompt: truncateText(msg.imagePrompt || '', 500),
    ...(msg.generatedImageUrl ? { generatedImageUrl: msg.generatedImageUrl } : {}),
    ...(msg.thoughtSummary ? { thoughtSummary: msg.thoughtSummary.slice(0, 20_000) } : {}),
    createdAtMs: msg.createdAtMs ?? Date.now(),
  };

  const preview = sanitizeMessagePreview(record.content || record.imagePrompt || 'Attachment');

  const db = await openDb();
  if (!db) {
    memory.messages.set(record.id, record);
    await updateLocalConversation(conversationId, {
      messageCount: Math.max(0, nextMessageCount),
      lastMessagePreview: preview,
      updatedAtMs: Date.now(),
    });
    return record;
  }

  const tx = db.transaction([STORE_MESSAGES, STORE_CONVERSATIONS], 'readwrite');
  tx.objectStore(STORE_MESSAGES).put(record);
  const convStore = tx.objectStore(STORE_CONVERSATIONS);
  const conv = (await idbReq(convStore.get(conversationId))) as Conversation | undefined;
  if (conv) {
    convStore.put({
      ...conv,
      messageCount: Math.max(0, nextMessageCount),
      lastMessagePreview: preview,
      updatedAtMs: Date.now(),
    });
  }
  await txDone(tx);
  return record;
}

export async function replaceConversationMessages(
  conversationId: string,
  nextMessages: ChatMessage[],
): Promise<ChatMessage[]> {
  const normalized = nextMessages.map((m, idx) => ({
    ...m,
    id: m.id || makeDocId(`msg_${idx}`),
    ownerId: LOCAL_OWNER_ID,
    conversationId,
    isStreaming: false,
  }));

  const last = normalized[normalized.length - 1];
  const preview = last
    ? sanitizeMessagePreview(last.content || last.imagePrompt || 'Attachment')
    : '';

  const db = await openDb();
  if (!db) {
    for (const [mid, msg] of memory.messages) {
      if (msg.conversationId === conversationId) memory.messages.delete(mid);
    }
    for (const m of normalized) memory.messages.set(m.id, m);
    await updateLocalConversation(conversationId, {
      messageCount: normalized.length,
      lastMessagePreview: preview,
      updatedAtMs: Date.now(),
    });
    return normalized;
  }

  const tx = db.transaction([STORE_MESSAGES, STORE_CONVERSATIONS], 'readwrite');
  const msgStore = tx.objectStore(STORE_MESSAGES);
  const oldKeys = ((await idbReq(msgStore.index('conversationId').getAllKeys(conversationId))) || []) as IDBValidKey[];
  for (const key of oldKeys) msgStore.delete(key);
  for (const m of normalized) msgStore.put(m);

  const convStore = tx.objectStore(STORE_CONVERSATIONS);
  const conv = (await idbReq(convStore.get(conversationId))) as Conversation | undefined;
  if (conv) {
    convStore.put({
      ...conv,
      messageCount: normalized.length,
      lastMessagePreview: preview,
      updatedAtMs: Date.now(),
    });
  }
  await txDone(tx);
  return normalized;
}

// --- Revisions (rich version history per conversation) ---

export async function saveConversationRevision(params: {
  conversation: Conversation;
  messages: ChatMessage[];
  reason: RevisionReason;
  label?: string;
}): Promise<ConversationRevision> {
  const record = createRevisionRecord({
    id: makeDocId('rev'),
    conversation: params.conversation,
    messages: params.messages,
    reason: params.reason,
    label: params.label,
  });

  const db = await openDb();
  if (!db) {
    memory.revisions.set(record.id, record);
    const pruned = pruneRevisions(
      Array.from(memory.revisions.values()),
      MAX_REVISIONS_PER_CONVERSATION,
      MAX_TOTAL_REVISIONS,
    );
    const keepIds = new Set(pruned.map((r) => r.id));
    for (const key of memory.revisions.keys()) {
      if (!keepIds.has(key)) memory.revisions.delete(key);
    }
    return record;
  }

  const tx = db.transaction(STORE_REVISIONS, 'readwrite');
  const store = tx.objectStore(STORE_REVISIONS);
  store.put(record);
  const all = ((await idbReq(store.getAll())) || []) as ConversationRevision[];
  const kept = pruneRevisions(all, MAX_REVISIONS_PER_CONVERSATION, MAX_TOTAL_REVISIONS);
  const keepIds = new Set(kept.map((r) => r.id));
  for (const item of all) {
    if (!keepIds.has(item.id)) store.delete(item.id);
  }
  await txDone(tx);
  return record;
}

export async function listRevisions(conversationId?: string): Promise<ConversationRevision[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(memory.revisions.values())
      .filter((r) => !conversationId || r.conversationId === conversationId)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }
  const tx = db.transaction(STORE_REVISIONS, 'readonly');
  const store = tx.objectStore(STORE_REVISIONS);
  const items = conversationId
    ? (((await idbReq(store.index('conversationId').getAll(conversationId))) || []) as ConversationRevision[])
    : (((await idbReq(store.getAll())) || []) as ConversationRevision[]);
  await txDone(tx);
  return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export async function deleteRevision(revisionId: string): Promise<void> {
  const db = await openDb();
  if (!db) {
    memory.revisions.delete(revisionId);
    return;
  }
  const tx = db.transaction(STORE_REVISIONS, 'readwrite');
  tx.objectStore(STORE_REVISIONS).delete(revisionId);
  await txDone(tx);
}

// --- Shared Answer Snapshots ---

export async function createLocalSharedSnapshot(params: {
  title: string;
  question: string;
  answer: string;
  mode: AiModeId;
}): Promise<SharedSnapshot> {
  const snap: SharedSnapshot = {
    id: makeDocId('share'),
    ownerId: LOCAL_OWNER_ID,
    title: truncateText(params.title || 'Shared Answer', 140),
    question: truncateText(params.question || 'Question', 10_000),
    answer: truncateText(params.answer || 'Answer', 60_000),
    mode: params.mode,
    createdAtMs: Date.now(),
  };

  const db = await openDb();
  if (!db) {
    memory.shares.set(snap.id, snap);
    return snap;
  }
  const tx = db.transaction(STORE_SHARES, 'readwrite');
  tx.objectStore(STORE_SHARES).put(snap);
  await txDone(tx);
  return snap;
}

export async function getLocalSharedSnapshot(shareId: string): Promise<SharedSnapshot | null> {
  const db = await openDb();
  if (!db) return memory.shares.get(shareId) || null;
  const tx = db.transaction(STORE_SHARES, 'readonly');
  const found = (await idbReq(tx.objectStore(STORE_SHARES).get(shareId))) as SharedSnapshot | undefined;
  await txDone(tx);
  return found || null;
}

// --- Backup Export / Import & Stats ---

export async function getStorageStats(): Promise<StorageStats> {
  const db = await openDb();
  if (!db) {
    return {
      engine: 'memory',
      conversations: memory.conversations.size,
      messages: memory.messages.size,
      revisions: memory.revisions.size,
    };
  }
  const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES, STORE_REVISIONS], 'readonly');
  const [conversations, messages, revisions] = await Promise.all([
    idbReq(tx.objectStore(STORE_CONVERSATIONS).count()),
    idbReq(tx.objectStore(STORE_MESSAGES).count()),
    idbReq(tx.objectStore(STORE_REVISIONS).count()),
  ]);
  await txDone(tx);
  return { engine: 'indexeddb', conversations, messages, revisions };
}

export async function exportLocalBackup(): Promise<LocalBackupBundle> {
  const profile = await getLocalProfile();
  const db = await openDb();
  if (!db) {
    return {
      version: 1,
      exportedAtMs: Date.now(),
      profile,
      conversations: Array.from(memory.conversations.values()),
      messages: Array.from(memory.messages.values()),
      revisions: Array.from(memory.revisions.values()),
    };
  }
  const tx = db.transaction([STORE_CONVERSATIONS, STORE_MESSAGES, STORE_REVISIONS], 'readonly');
  const [conversations, messages, revisions] = await Promise.all([
    idbReq(tx.objectStore(STORE_CONVERSATIONS).getAll()) as Promise<Conversation[]>,
    idbReq(tx.objectStore(STORE_MESSAGES).getAll()) as Promise<ChatMessage[]>,
    idbReq(tx.objectStore(STORE_REVISIONS).getAll()) as Promise<ConversationRevision[]>,
  ]);
  await txDone(tx);
  return {
    version: 1,
    exportedAtMs: Date.now(),
    profile,
    conversations: conversations || [],
    messages: messages || [],
    revisions: revisions || [],
  };
}

export async function importLocalBackup(rawJson: unknown): Promise<{
  conversations: number;
  messages: number;
  revisions: number;
}> {
  const bundle = validateBackupBundle(rawJson);
  if (!bundle) {
    throw new Error('Invalid backup file format. Please choose a Hikmah AI backup JSON file.');
  }

  const db = await openDb();
  if (!db) {
    if (bundle.profile) memory.profile = { ...defaultProfile(), ...bundle.profile };
    for (const c of bundle.conversations) memory.conversations.set(c.id, c);
    for (const m of bundle.messages) memory.messages.set(m.id, m);
    for (const r of bundle.revisions) memory.revisions.set(r.id, r);
    return {
      conversations: bundle.conversations.length,
      messages: bundle.messages.length,
      revisions: bundle.revisions.length,
    };
  }

  const tx = db.transaction(
    [STORE_META, STORE_CONVERSATIONS, STORE_MESSAGES, STORE_REVISIONS],
    'readwrite',
  );
  if (bundle.profile) {
    tx.objectStore(STORE_META).put(
      { ...defaultProfile(), ...bundle.profile, proTier: normalizeProTier(bundle.profile.proTier) },
      PROFILE_KEY,
    );
  }
  const convStore = tx.objectStore(STORE_CONVERSATIONS);
  for (const c of bundle.conversations) convStore.put(c);

  const msgStore = tx.objectStore(STORE_MESSAGES);
  for (const m of bundle.messages) msgStore.put(m);

  const revStore = tx.objectStore(STORE_REVISIONS);
  for (const r of bundle.revisions) revStore.put(r);

  await txDone(tx);
  return {
    conversations: bundle.conversations.length,
    messages: bundle.messages.length,
    revisions: bundle.revisions.length,
  };
}
