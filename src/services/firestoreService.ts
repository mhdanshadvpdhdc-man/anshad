import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AiModeId,
  ChatMessage,
  Conversation,
  LanguageCode,
  ProRequest,
  ProRequestStatus,
  ProTier,
  ReasoningDepth,
  ResponseStyle,
  SharedSnapshot,
  SourceLink,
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
import { normalizeProTier } from '../utils/proTiers';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return {
        ...data,
        proTier: normalizeProTier(data.proTier),
      };
    }

    const displayName = truncateText(user.displayName || user.email?.split('@')[0] || 'Scholar', 100);
    const email = truncateText(user.email || 'user@example.com', 160);
    const profile: UserProfile = {
      uid: user.uid,
      displayName,
      email,
      ...(user.photoURL ? { photoURL: truncateText(user.photoURL, 500) } : {}),
      proTier: 'simple',
      defaultMode: 'normal',
      defaultLanguage: 'auto',
      theme: 'light',
      ttsVoice: 'Kore',
      responseStyle: 'balanced',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserSettings(
  uid: string,
  updates: Partial<{
    displayName: string;
    defaultMode: AiModeId;
    defaultLanguage: LanguageCode;
    theme: ThemePreference;
    ttsVoice: TtsVoice;
    responseStyle: ResponseStyle;
  }>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      ...updates,
      ...(updates.displayName ? { displayName: truncateText(updates.displayName, 100) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listConversations(uid: string): Promise<Conversation[]> {
  const path = 'conversations';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(80),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        title: String(data.title || 'New Conversation'),
        mode: (data.mode as AiModeId) || 'normal',
        language: (data.language as LanguageCode) || 'auto',
        pinned: Boolean(data.pinned),
        messageCount: Number(data.messageCount || 0),
        lastMessagePreview: String(data.lastMessagePreview || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createConversation(
  uid: string,
  params: { title: string; mode: AiModeId; language: LanguageCode },
): Promise<Conversation> {
  const id = makeDocId('conv');
  const path = `conversations/${id}`;
  try {
    const title = truncateText(params.title || 'New Conversation', 140);
    await setDoc(doc(db, 'conversations', id), {
      ownerId: uid,
      title,
      mode: params.mode,
      language: params.language,
      pinned: false,
      messageCount: 0,
      lastMessagePreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id,
      ownerId: uid,
      title,
      mode: params.mode,
      language: params.language,
      pinned: false,
      messageCount: 0,
      lastMessagePreview: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateConversationMeta(
  id: string,
  updates: Partial<{
    title: string;
    mode: AiModeId;
    language: LanguageCode;
    pinned: boolean;
    messageCount: number;
    lastMessagePreview: string;
  }>,
): Promise<void> {
  const path = `conversations/${id}`;
  try {
    await updateDoc(doc(db, 'conversations', id), {
      ...updates,
      ...(updates.title !== undefined ? { title: truncateText(updates.title || 'Untitled', 140) } : {}),
      ...(updates.lastMessagePreview !== undefined
        ? { lastMessagePreview: truncateText(updates.lastMessagePreview, 220) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteConversationWithMessages(conversationId: string, uid: string): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    const messagesRef = collection(db, 'conversations', conversationId, 'messages');
    const q = query(messagesRef, where('ownerId', '==', uid), limit(200));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'conversations', conversationId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listMessages(conversationId: string, uid: string): Promise<ChatMessage[]> {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(150),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        conversationId: String(data.conversationId || conversationId),
        role: data.role === 'user' ? 'user' : 'assistant',
        content: String(data.content || ''),
        mode: (data.mode as AiModeId) || 'normal',
        language: (data.language as LanguageCode) || 'auto',
        reasoningDepth: (data.reasoningDepth as ReasoningDepth) || 'medium',
        webSearchUsed: Boolean(data.webSearchUsed),
        attachmentNames: Array.isArray(data.attachmentNames) ? data.attachmentNames : [],
        sourceLinks: Array.isArray(data.sourceLinks) ? data.sourceLinks : [],
        imagePrompt: String(data.imagePrompt || ''),
        createdAtMs: toMillis(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMessageAndUpdateConversation(
  uid: string,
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
  },
  nextMessageCount: number,
): Promise<ChatMessage> {
  const msgId = msg.id || makeDocId('msg');
  const path = `conversations/${conversationId}/messages/${msgId}`;
  const cleanContent = msg.content.slice(0, 29_500);
  const cleanAttachments = sanitizeAttachmentNames(msg.attachmentNames || []);
  const cleanSources = sanitizeSourceLinks(msg.sourceLinks || []);
  const cleanImagePrompt = truncateText(msg.imagePrompt || '', 500);

  try {
    await setDoc(doc(db, 'conversations', conversationId, 'messages', msgId), {
      ownerId: uid,
      conversationId,
      role: msg.role,
      content: cleanContent,
      mode: msg.mode,
      language: msg.language,
      reasoningDepth: msg.reasoningDepth,
      webSearchUsed: Boolean(msg.webSearchUsed),
      attachmentNames: cleanAttachments,
      sourceLinks: cleanSources,
      imagePrompt: cleanImagePrompt,
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'conversations', conversationId), {
      messageCount: Math.min(5000, Math.max(0, nextMessageCount)),
      lastMessagePreview: sanitizeMessagePreview(cleanContent || cleanImagePrompt || 'Attachment'),
      updatedAt: serverTimestamp(),
    });

    return {
      id: msgId,
      ownerId: uid,
      conversationId,
      role: msg.role,
      content: cleanContent,
      mode: msg.mode,
      language: msg.language,
      reasoningDepth: msg.reasoningDepth,
      webSearchUsed: Boolean(msg.webSearchUsed),
      attachmentNames: cleanAttachments,
      sourceLinks: cleanSources,
      imagePrompt: cleanImagePrompt,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createSharedSnapshot(
  uid: string,
  params: { title: string; question: string; answer: string; mode: AiModeId },
): Promise<string> {
  const shareId = makeDocId('share');
  const path = `sharedSnapshots/${shareId}`;
  try {
    await setDoc(doc(db, 'sharedSnapshots', shareId), {
      ownerId: uid,
      title: truncateText(params.title || 'Shared Answer', 140),
      question: truncateText(params.question || 'Question', 4900),
      answer: truncateText(params.answer || 'Answer', 29500),
      mode: params.mode,
      createdAt: serverTimestamp(),
    });
    return shareId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function getSharedSnapshot(shareId: string): Promise<SharedSnapshot | null> {
  const path = `sharedSnapshots/${shareId}`;
  try {
    const snap = await getDoc(doc(db, 'sharedSnapshots', shareId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ownerId: String(data.ownerId || ''),
      title: String(data.title || 'Shared Answer'),
      question: String(data.question || ''),
      answer: String(data.answer || ''),
      mode: (data.mode as AiModeId) || 'normal',
      createdAtMs: toMillis(data.createdAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function deleteAllUserConversations(uid: string): Promise<void> {
  const convs = await listConversations(uid);
  for (const conv of convs) {
    await deleteConversationWithMessages(conv.id, uid);
  }
}

export async function deleteSharedSnapshotById(shareId: string): Promise<void> {
  const path = `sharedSnapshots/${shareId}`;
  try {
    await deleteDoc(doc(db, 'sharedSnapshots', shareId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Pro Mode Requests & Admin Promotion Management ---

function mapProRequest(id: string, data: Record<string, unknown>): ProRequest {
  return {
    id,
    userId: String(data.userId || ''),
    userEmail: String(data.userEmail || ''),
    userName: String(data.userName || ''),
    requestedTier: normalizeProTier(data.requestedTier),
    note: String(data.note || ''),
    status: (data.status === 'approved' || data.status === 'declined' ? data.status : 'pending') as ProRequestStatus,
    adminNote: String(data.adminNote || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function submitProRequest(
  user: User,
  requestedTier: ProTier,
  note: string,
): Promise<ProRequest> {
  const id = makeDocId('pro');
  const path = `proRequests/${id}`;
  const cleanName = truncateText(user.displayName || user.email?.split('@')[0] || 'Scholar', 100);
  const cleanEmail = truncateText(user.email || '', 160);
  const cleanNote = truncateText(note, 500);
  try {
    await setDoc(doc(db, 'proRequests', id), {
      userId: user.uid,
      userEmail: cleanEmail,
      userName: cleanName,
      requestedTier,
      note: cleanNote,
      status: 'pending',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id,
      userId: user.uid,
      userEmail: cleanEmail,
      userName: cleanName,
      requestedTier,
      note: cleanNote,
      status: 'pending',
      adminNote: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listUserProRequests(uid: string): Promise<ProRequest[]> {
  const path = 'proRequests';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProRequest(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listAllProRequests(): Promise<ProRequest[]> {
  const path = 'proRequests';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapProRequest(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeAllProRequests(
  onData: (requests: ProRequest[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = 'proRequests';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => mapProRequest(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (formatted) {
        onError?.(formatted);
      }
    },
  );
}

export async function listAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as UserProfile;
      return {
        ...data,
        uid: data.uid || d.id,
        proTier: normalizeProTier(data.proTier),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminSetUserProTier(targetUserId: string, proTier: ProTier): Promise<void> {
  const path = `users/${targetUserId}`;
  try {
    await updateDoc(doc(db, 'users', targetUserId), {
      proTier,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function reviewProRequest(
  requestId: string,
  targetUserId: string,
  requestedTier: ProTier,
  decision: 'approved' | 'declined',
  adminNote: string,
): Promise<void> {
  const path = `proRequests/${requestId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'proRequests', requestId), {
      status: decision,
      adminNote: truncateText(adminNote, 300),
      updatedAt: serverTimestamp(),
    });
    if (decision === 'approved') {
      batch.update(doc(db, 'users', targetUserId), {
        proTier: requestedTier,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
