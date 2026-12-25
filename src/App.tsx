import { useCallback, useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import {
  auth,
  captureDriveAccessToken,
  clearDriveAccessToken,
  getDriveAccessToken,
  googleProvider,
} from './firebase';
import {
  deleteDriveBackup,
  downloadDriveBackup,
  DriveAuthError,
  listDriveBackups,
  uploadDriveBackup,
  type DriveBackupFile,
} from './services/driveBackup';
import {
  clearAllLocalData,
  createLocalConversation,
  deleteLocalConversation,
  deleteRevision,
  exportLocalBackup,
  getLocalProfile,
  getStorageStats,
  importLocalBackup,
  listLocalConversations,
  listLocalMessages,
  listRevisions,
  replaceConversationMessages,
  saveConversationRevision,
  saveLocalMessage,
  setActiveStorageUser,
  updateLocalConversation,
  updateLocalProfile,
} from './services/localStore';
import type {
  AiModeId,
  ChatMessage,
  Conversation,
  ConversationRevision,
  LanguageCode,
  ProTier,
  ResponseStyle,
  StorageStats,
  ThemePreference,
  TtsVoice,
  UserProfile,
} from './types/app';
import { normalizeProTier } from './utils/proTiers';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingGate } from './components/LandingGate';
import { Sidebar } from './components/Sidebar';
import { ChatWorkspace } from './components/ChatWorkspace';
import { QuizModal } from './components/QuizModal';
import { ImageStudioModal } from './components/ImageStudioModal';
import { SettingsModal } from './components/SettingsModal';
import { ProModeModal } from './components/ProModeModal';
import { RevisionsModal } from './components/RevisionsModal';
import { SharedAnswerView } from './components/SharedAnswerView';

function resolveInitialDark(): boolean {
  try {
    const saved = localStorage.getItem('hikmah-theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage errors
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function isInsideIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function HikmahApp() {
  const [shareId, setShareId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('share');
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorKind, setAuthErrorKind] = useState<'popup-blocked' | 'unauthorized-domain' | 'other' | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDark, setIsDark] = useState<boolean>(resolveInitialDark);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => window.innerWidth >= 1024);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [revisions, setRevisions] = useState<ConversationRevision[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);

  const [quizOpen, setQuizOpen] = useState(false);
  const [imageStudioOpen, setImageStudioOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [revisionsOpen, setRevisionsOpen] = useState(false);

  const [activeTier, setActiveTier] = useState<ProTier>('simple');

  const [driveConnected, setDriveConnected] = useState(false);
  const [driveBackups, setDriveBackups] = useState<DriveBackupFile[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveStatus, setDriveStatus] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  // Sync Tailwind v4 class-based dark mode
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('hikmah-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [isDark]);

  const refreshRevisions = useCallback(async () => {
    setLoadingRevisions(true);
    try {
      const [allRevs, stats] = await Promise.all([listRevisions(), getStorageStats()]);
      setRevisions(allRevs);
      setStorageStats(stats);
    } finally {
      setLoadingRevisions(false);
    }
  }, []);

  // Require Google Sign-In before entering workspace; load isolated IndexedDB per user UID
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        clearDriveAccessToken();
        setDriveConnected(false);
        setDriveBackups([]);
        setDriveStatus(null);
        setDriveError(null);
        setActiveStorageUser(null);
        setProfile(null);
        setConversations([]);
        setRevisions([]);
        setStorageStats(null);
        setActiveConversationId(null);
        setMessages([]);
        setActiveTier('simple');
        return;
      }

      setActiveStorageUser(nextUser.uid);
      setLoadingConversations(true);
      try {
        const [prof, convs, allRevs, stats] = await Promise.all([
          getLocalProfile(),
          listLocalConversations(),
          listRevisions(),
          getStorageStats(),
        ]);
        const seededProfile: UserProfile = {
          ...prof,
          uid: nextUser.uid,
          displayName: prof.displayName === 'Scholar' ? (nextUser.displayName || nextUser.email?.split('@')[0] || 'Scholar') : prof.displayName,
          email: nextUser.email || prof.email,
          proTier: normalizeProTier(prof.proTier),
        };
        setProfile(seededProfile);
        setActiveTier(seededProfile.proTier);
        setConversations(convs);
        setRevisions(allRevs);
        setStorageStats(stats);
        if (seededProfile.theme === 'dark') setIsDark(true);
        else if (seededProfile.theme === 'light') setIsDark(false);
      } catch (err) {
        console.error('Failed to load workspace storage:', err);
      } finally {
        setLoadingConversations(false);
      }
    });
    return unsub;
  }, []);

  // Resolve Google Sign-In redirect results when returning to the app
  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then((result) => {
        if (!active || !result) return;
        const token = captureDriveAccessToken(result);
        if (token) setDriveConnected(true);
      })
      .catch((err) => {
        if (!active) return;
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/unauthorized-domain') {
          setAuthErrorKind('unauthorized-domain');
          setAuthError(
            `This domain (${window.location.hostname}) is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`,
          );
        } else if (code && code !== 'auth/null-user') {
          setAuthErrorKind('other');
          setAuthError(
            'Redirect sign-in could not finish in this browser. Open Hikmah AI in a new tab and try Continue with Google again.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRedirectSignIn = async () => {
    const redirectPromise = signInWithRedirect(auth, googleProvider);
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorKind(null);
    try {
      await redirectPromise;
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        setAuthErrorKind('unauthorized-domain');
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else {
        setAuthErrorKind('popup-blocked');
        setAuthError(
          'Redirect sign-in could not open inside this view. Open Hikmah AI in a new tab to sign in with Google.',
        );
      }
      setSigningIn(false);
    }
  };

  const handleSignIn = async () => {
    // Call signInWithPopup synchronously before state updates so browsers preserve the click gesture
    const popupPromise = signInWithPopup(auth, googleProvider);
    setSigningIn(true);
    setAuthError(null);
    setAuthErrorKind(null);
    try {
      const result = await popupPromise;
      const token = captureDriveAccessToken(result);
      if (token) {
        setDriveConnected(true);
        setDriveError(null);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-closed-by-user') {
        setAuthErrorKind('other');
        setAuthError('Sign-in was cancelled. Click Continue with Google to try again.');
      } else if (code === 'auth/popup-blocked') {
        if (!isInsideIframe()) {
          try {
            await signInWithRedirect(auth, googleProvider);
            return;
          } catch {
            // Fall through to helpful recovery instructions
          }
        }
        setAuthErrorKind('popup-blocked');
        setAuthError(
          'Pop-up was blocked by your browser. Allow pop-ups for this site and retry, or open Hikmah AI directly in a new tab to sign in.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthErrorKind('unauthorized-domain');
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthErrorKind('other');
        setAuthError('Network error while connecting to Google Sign-In. Check your connection and try again.');
      } else {
        setAuthErrorKind('popup-blocked');
        setAuthError(
          'Google sign-in could not be completed in this window. Try opening Hikmah AI in a new tab or using redirect sign-in.',
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    clearDriveAccessToken();
    setDriveConnected(false);
    setDriveBackups([]);
    setDriveStatus(null);
    setDriveError(null);
    await signOut(auth);
    setSettingsOpen(false);
  };

  const handleSelectConversation = async (id: string) => {
    setActiveConversationId(id);
    setLoadingMessages(true);
    try {
      const list = await listLocalMessages(id);
      setMessages(list);
    } catch (err) {
      console.error('Failed to load messages:', err);
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
  };

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (user) {
      const nextTheme: ThemePreference = nextDark ? 'dark' : 'light';
      setProfile((prev) => (prev ? { ...prev, theme: nextTheme } : prev));
      void updateLocalProfile({ theme: nextTheme }).catch(() => undefined);
    }
  };

  const handleConversationCreated = (conv: Conversation) => {
    setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
    setActiveConversationId(conv.id);
    void refreshRevisions();
  };

  const handleConversationUpdated = (id: string, patch: Partial<Conversation>) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c)).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    );
  };

  const handleRenameConversation = async (id: string, nextTitle: string) => {
    handleConversationUpdated(id, { title: nextTitle });
    await updateLocalConversation(id, { title: nextTitle });
  };

  const handleTogglePin = async (id: string, pinned: boolean) => {
    handleConversationUpdated(id, { pinned });
    await updateLocalConversation(id, { pinned });
  };

  const handleDeleteConversation = async (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
      setMessages([]);
    }
    await deleteLocalConversation(id);
    void refreshRevisions();
  };

  const handleInsertQuizToChat = async (markdown: string) => {
    let convId = activeConversationId;
    if (!convId) {
      const conv = await createLocalConversation({
        title: 'Practice Quiz',
        mode: 'exam_prep',
        language: profile?.defaultLanguage || 'en',
      });
      handleConversationCreated(conv);
      convId = conv.id;
    }
    const saved = await saveLocalMessage(
      convId,
      {
        role: 'assistant',
        content: markdown,
        mode: 'exam_prep',
        language: profile?.defaultLanguage || 'en',
        reasoningDepth: 'medium',
        webSearchUsed: false,
      },
      messages.length + 1,
    );
    setMessages((prev) => [...prev, saved]);
  };

  const handleInsertImageToChat = async (prompt: string, imageUrl: string) => {
    let convId = activeConversationId;
    if (!convId) {
      const conv = await createLocalConversation({
        title: `Image: ${prompt.slice(0, 40)}`,
        mode: 'creative',
        language: profile?.defaultLanguage || 'en',
      });
      handleConversationCreated(conv);
      convId = conv.id;
    }
    const saved = await saveLocalMessage(
      convId,
      {
        role: 'assistant',
        content: `Generated illustration for: **${prompt}**`,
        mode: 'creative',
        language: profile?.defaultLanguage || 'en',
        reasoningDepth: 'medium',
        webSearchUsed: false,
        imagePrompt: prompt,
        generatedImageUrl: imageUrl,
      },
      messages.length + 1,
    );
    setMessages((prev) => [...prev, saved]);
  };

  const handleSaveSettings = async (updates: {
    displayName: string;
    defaultMode: AiModeId;
    defaultLanguage: LanguageCode;
    theme: ThemePreference;
    ttsVoice: TtsVoice;
    responseStyle: ResponseStyle;
  }) => {
    const next = await updateLocalProfile(updates);
    setProfile({ ...next, email: user?.email || next.email });
    if (updates.theme === 'dark') setIsDark(true);
    else if (updates.theme === 'light') setIsDark(false);
    else {
      setIsDark(window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
    }
  };

  const handleSelectTier = (tier: ProTier) => {
    setActiveTier(tier);
    setProfile((prev) => (prev ? { ...prev, proTier: tier } : prev));
    void updateLocalProfile({ proTier: tier }).catch(() => undefined);
  };

  const handleSaveSnapshot = async (label: string) => {
    const activeConv = conversations.find((c) => c.id === activeConversationId);
    if (!activeConv || messages.length === 0) return;
    await saveConversationRevision({
      conversation: activeConv,
      messages,
      reason: 'manual',
      label,
    });
    await refreshRevisions();
  };

  const handleRestoreRevision = async (rev: ConversationRevision) => {
    let targetConv = conversations.find((c) => c.id === rev.conversationId) || null;
    if (targetConv && activeConversationId === targetConv.id && messages.length > 0) {
      await saveConversationRevision({
        conversation: targetConv,
        messages,
        reason: 'before_restore',
      });
    } else if (!targetConv) {
      targetConv = await createLocalConversation({
        title: rev.conversationTitle,
        mode: rev.mode,
        language: rev.language,
      });
      setConversations((prev) => [targetConv!, ...prev]);
    }

    const restoredMessages = await replaceConversationMessages(targetConv.id, rev.messages);
    await updateLocalConversation(targetConv.id, {
      title: rev.conversationTitle,
      mode: rev.mode,
      language: rev.language,
    });

    setActiveConversationId(targetConv.id);
    setMessages(restoredMessages);
    handleConversationUpdated(targetConv.id, {
      title: rev.conversationTitle,
      mode: rev.mode,
      language: rev.language,
      messageCount: restoredMessages.length,
      updatedAtMs: Date.now(),
    });
    await refreshRevisions();
  };

  const handleDeleteRevision = async (revisionId: string) => {
    await deleteRevision(revisionId);
    await refreshRevisions();
  };

  const handleExportBackup = async () => {
    const bundle = await exportLocalBackup();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hikmah-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text);
    await importLocalBackup(parsed);
    const [prof, convs, allRevs, stats] = await Promise.all([
      getLocalProfile(),
      listLocalConversations(),
      listRevisions(),
      getStorageStats(),
    ]);
    setProfile({ ...prof, email: user?.email || prof.email });
    setActiveTier(normalizeProTier(prof.proTier));
    setConversations(convs);
    setRevisions(allRevs);
    setStorageStats(stats);
    setActiveConversationId(null);
    setMessages([]);
  };

  const handleClearAllHistory = async () => {
    await clearAllLocalData();
    setConversations([]);
    setRevisions([]);
    setActiveConversationId(null);
    setMessages([]);
    const stats = await getStorageStats();
    setStorageStats(stats);
  };

  const handleRefreshDrive = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride || getDriveAccessToken();
    if (!token) {
      setDriveConnected(false);
      return;
    }
    setDriveBusy(true);
    setDriveError(null);
    try {
      const files = await listDriveBackups(token);
      setDriveBackups(files);
      setDriveConnected(true);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveError(err instanceof Error ? err.message : 'Unable to load Google Drive backups.');
    } finally {
      setDriveBusy(false);
    }
  }, []);

  const ensureDriveToken = async (): Promise<string> => {
    const existing = getDriveAccessToken();
    if (existing) return existing;
    if (!auth.currentUser) {
      throw new Error('Please sign in with Google first.');
    }
    const result = await reauthenticateWithPopup(auth.currentUser, googleProvider);
    const token = captureDriveAccessToken(result);
    if (!token) {
      throw new Error('Google Drive permission was not granted. Please try again.');
    }
    setDriveConnected(true);
    return token;
  };

  const handleConnectDrive = async () => {
    setDriveBusy(true);
    setDriveError(null);
    setDriveStatus(null);
    try {
      const token = await ensureDriveToken();
      const files = await listDriveBackups(token);
      setDriveBackups(files);
      setDriveStatus('Google Drive connected.');
      setTimeout(() => setDriveStatus(null), 2500);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        setDriveError('Pop-up was blocked by your browser. Allow pop-ups and try Connect Google Drive again.');
      } else if (code === 'auth/popup-closed-by-user') {
        setDriveError('Google Drive connection was cancelled.');
      } else {
        setDriveError(err instanceof Error ? err.message : 'Could not connect Google Drive.');
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUploadDriveBackup = async () => {
    setDriveBusy(true);
    setDriveError(null);
    setDriveStatus(null);
    try {
      const token = await ensureDriveToken();
      const bundle = await exportLocalBackup();
      const uploaded = await uploadDriveBackup(token, bundle);
      setDriveBackups((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
      setDriveStatus(`Saved "${uploaded.name}" to Google Drive.`);
      setTimeout(() => setDriveStatus(null), 3500);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      const message = err instanceof Error ? err.message : 'Could not upload backup to Google Drive.';
      setDriveError(message);
      throw err;
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreDriveBackup = async (file: DriveBackupFile) => {
    setDriveBusy(true);
    setDriveError(null);
    setDriveStatus(null);
    try {
      const token = await ensureDriveToken();
      const rawJson = await downloadDriveBackup(token, file.id);
      await importLocalBackup(rawJson);
      const [prof, convs, allRevs, stats] = await Promise.all([
        getLocalProfile(),
        listLocalConversations(),
        listRevisions(),
        getStorageStats(),
      ]);
      setProfile({ ...prof, email: user?.email || prof.email });
      setActiveTier(normalizeProTier(prof.proTier));
      setConversations(convs);
      setRevisions(allRevs);
      setStorageStats(stats);
      setActiveConversationId(null);
      setMessages([]);
      setDriveStatus(`Restored "${file.name}" from Google Drive.`);
      setTimeout(() => setDriveStatus(null), 3500);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveError(err instanceof Error ? err.message : 'Could not restore backup from Google Drive.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDeleteDriveBackup = async (file: DriveBackupFile) => {
    setDriveBusy(true);
    setDriveError(null);
    setDriveStatus(null);
    try {
      const token = await ensureDriveToken();
      await deleteDriveBackup(token, file.id);
      setDriveBackups((prev) => prev.filter((f) => f.id !== file.id));
      setDriveStatus(`Deleted "${file.name}" from Google Drive.`);
      setTimeout(() => setDriveStatus(null), 3000);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearDriveAccessToken();
        setDriveConnected(false);
      }
      setDriveError(err instanceof Error ? err.message : 'Could not delete backup from Google Drive.');
    } finally {
      setDriveBusy(false);
    }
  };

  // Public shared snapshot route
  if (shareId) {
    return (
      <SharedAnswerView
        shareId={shareId}
        onBack={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setShareId(null);
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-teal-700 dark:text-teal-400 mr-2.5" />
        <span className="text-sm font-medium">Loading Hikmah AI…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingGate
        onSignIn={handleSignIn}
        onRedirectSignIn={handleRedirectSignIn}
        signingIn={signingIn}
        authError={authError}
        authErrorKind={authErrorKind}
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const currentRevisionCount = activeConversation
    ? revisions.filter((r) => r.conversationId === activeConversation.id).length
    : 0;

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-[#0B0F17]">
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        user={user}
        activeTier={activeTier}
        revisionCount={revisions.length}
        conversations={conversations}
        activeConversationId={activeConversationId}
        loadingList={loadingConversations}
        onNewChat={handleNewChat}
        onSelectConversation={(id) => void handleSelectConversation(id)}
        onRenameConversation={handleRenameConversation}
        onTogglePin={handleTogglePin}
        onDeleteConversation={handleDeleteConversation}
        onOpenQuiz={() => setQuizOpen(true)}
        onOpenImageStudio={() => setImageStudioOpen(true)}
        onOpenProMode={() => setProModalOpen(true)}
        onOpenRevisions={() => {
          setRevisionsOpen(true);
          void refreshRevisions();
        }}
        onOpenSettings={() => {
          setSettingsOpen(true);
          void refreshRevisions();
          if (getDriveAccessToken()) {
            void handleRefreshDrive();
          }
        }}
        onSignOut={() => void handleSignOut()}
      />

      <ChatWorkspace
        profile={profile}
        activeTier={activeTier}
        currentRevisionCount={currentRevisionCount}
        activeConversation={activeConversation}
        messages={messages}
        loadingMessages={loadingMessages}
        sidebarOpen={sidebarOpen}
        isDark={isDark}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onToggleTheme={handleToggleTheme}
        onOpenProMode={() => setProModalOpen(true)}
        onOpenRevisions={() => {
          setRevisionsOpen(true);
          void refreshRevisions();
        }}
        onRevisionSaved={() => void refreshRevisions()}
        onConversationCreated={handleConversationCreated}
        onConversationUpdated={handleConversationUpdated}
        onMessagesChange={setMessages}
      />

      <QuizModal
        open={quizOpen}
        defaultLanguage={profile?.defaultLanguage || 'en'}
        onClose={() => setQuizOpen(false)}
        onInsertToChat={(md) => void handleInsertQuizToChat(md)}
      />

      <ImageStudioModal
        open={imageStudioOpen}
        onClose={() => setImageStudioOpen(false)}
        onAddToChat={(prompt, url) => void handleInsertImageToChat(prompt, url)}
      />

      <ProModeModal
        open={proModalOpen}
        activeTier={activeTier}
        onClose={() => setProModalOpen(false)}
        onSelectTier={handleSelectTier}
      />

      <RevisionsModal
        open={revisionsOpen}
        activeConversation={activeConversation}
        hasMessages={messages.length > 0}
        revisions={revisions}
        loading={loadingRevisions}
        driveConnected={driveConnected}
        driveBusy={driveBusy}
        onClose={() => setRevisionsOpen(false)}
        onSaveSnapshot={handleSaveSnapshot}
        onBackupToDrive={async () => {
          await handleUploadDriveBackup();
        }}
        onRestoreRevision={handleRestoreRevision}
        onDeleteRevision={handleDeleteRevision}
      />

      <SettingsModal
        open={settingsOpen}
        userEmail={user.email || 'Google Account'}
        profile={profile}
        storageStats={storageStats}
        driveConnected={driveConnected}
        driveBackups={driveBackups}
        driveBusy={driveBusy}
        driveStatus={driveStatus}
        driveError={driveError}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onConnectDrive={handleConnectDrive}
        onRefreshDrive={async () => {
          await handleRefreshDrive();
        }}
        onUploadDriveBackup={async () => {
          await handleUploadDriveBackup().catch(() => undefined);
        }}
        onRestoreDriveBackup={handleRestoreDriveBackup}
        onDeleteDriveBackup={handleDeleteDriveBackup}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClearAllHistory={handleClearAllHistory}
        onSignOut={() => void handleSignOut()}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HikmahApp />
    </ErrorBoundary>
  );
}
