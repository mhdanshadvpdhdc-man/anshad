import { useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import {
  createConversation,
  deleteAllUserConversations,
  deleteConversationWithMessages,
  ensureUserProfile,
  listAllProRequests,
  listConversations,
  listMessages,
  listUserProRequests,
  saveMessageAndUpdateConversation,
  submitProRequest,
  subscribeAllProRequests,
  updateConversationMeta,
  updateUserSettings,
} from './services/firestoreService';
import type {
  AiModeId,
  ChatMessage,
  Conversation,
  LanguageCode,
  ProRequest,
  ProTier,
  ResponseStyle,
  ThemePreference,
  TtsVoice,
  UserProfile,
} from './types/app';
import { canUseTier, isAdminEmail, normalizeProTier } from './utils/proTiers';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingGate } from './components/LandingGate';
import { Sidebar } from './components/Sidebar';
import { ChatWorkspace } from './components/ChatWorkspace';
import { QuizModal } from './components/QuizModal';
import { ImageStudioModal } from './components/ImageStudioModal';
import { SettingsModal } from './components/SettingsModal';
import { ProModeModal } from './components/ProModeModal';
import { AdminPanelModal } from './components/AdminPanelModal';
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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorKind, setAuthErrorKind] = useState<'popup-blocked' | 'unauthorized-domain' | 'other' | null>(null);

  const [isDark, setIsDark] = useState<boolean>(resolveInitialDark);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => window.innerWidth >= 1024);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [quizOpen, setQuizOpen] = useState(false);
  const [imageStudioOpen, setImageStudioOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const [activeTier, setActiveTier] = useState<ProTier>('simple');
  const [userRequests, setUserRequests] = useState<ProRequest[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [adminRequests, setAdminRequests] = useState<ProRequest[]>([]);
  const [pendingAdminCount, setPendingAdminCount] = useState(0);
  const [receiveRequestsEnabled, setReceiveRequestsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hikmah-receive-requests') !== 'false';
    } catch {
      return true;
    }
  });
  const [incomingNotice, setIncomingNotice] = useState<string | null>(null);
  const seenPendingIdsRef = useRef<Set<string> | null>(null);

  const isAdmin = isAdminEmail(user?.email, user?.emailVerified);
  const assignedTier = normalizeProTier(profile?.proTier);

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

  // Listen to Firebase auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setConversations([]);
        setActiveConversationId(null);
        setMessages([]);
        setUserRequests([]);
        setAdminRequests([]);
        setPendingAdminCount(0);
        setIncomingNotice(null);
        seenPendingIdsRef.current = null;
        setActiveTier('simple');
        return;
      }

      setLoadingConversations(true);
      try {
        const [prof, convs] = await Promise.all([
          ensureUserProfile(nextUser),
          listConversations(nextUser.uid),
        ]);
        const userTier = normalizeProTier(prof.proTier);
        setProfile({ ...prof, proTier: userTier });
        setActiveTier(userTier);
        setConversations(convs);
        if (prof.theme === 'dark') setIsDark(true);
        else if (prof.theme === 'light') setIsDark(false);
      } catch (err) {
        console.error('Failed to load user workspace:', err);
      } finally {
        setLoadingConversations(false);
      }
    });
    return unsub;
  }, []);

  // Resolve Google Sign-In redirect results when returning to the app
  useEffect(() => {
    let active = true;
    getRedirectResult(auth).catch((err) => {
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

  // Persist admin receive-requests preference
  useEffect(() => {
    try {
      localStorage.setItem('hikmah-receive-requests', receiveRequestsEnabled ? 'true' : 'false');
    } catch {
      // Ignore storage errors
    }
  }, [receiveRequestsEnabled]);

  // Real-time Receive Requests inbox for verified admin account
  useEffect(() => {
    if (!authReady || !user || !isAdmin || !receiveRequestsEnabled) {
      if (!user || !isAdmin) {
        setAdminRequests([]);
        setPendingAdminCount(0);
        seenPendingIdsRef.current = null;
      }
      setIncomingNotice(null);
      return;
    }

    const unsubscribe = subscribeAllProRequests(
      (all) => {
        setAdminRequests(all);
        const pending = all.filter((r) => r.status === 'pending');
        setPendingAdminCount(pending.length);

        const nextPendingIds = new Set(pending.map((r) => r.id));
        if (seenPendingIdsRef.current !== null) {
          const newest = pending.find((r) => !seenPendingIdsRef.current!.has(r.id));
          if (newest) {
            const tierLabel = newest.requestedTier === 'extra' ? 'Extra Pro' : newest.requestedTier === 'difficult' ? 'Difficult' : 'Simple';
            setIncomingNotice(`New ${tierLabel} request from ${newest.userEmail || newest.userName}`);
          }
        }
        seenPendingIdsRef.current = nextPendingIds;
      },
      () => {
        // Structured error already logged inside subscribeAllProRequests
      },
    );

    return unsubscribe;
  }, [authReady, user, isAdmin, receiveRequestsEnabled]);

  // Load messages when active conversation changes
  const handleSelectConversation = async (id: string) => {
    if (!user) return;
    setActiveConversationId(id);
    setLoadingMessages(true);
    try {
      const list = await listMessages(id, user.uid);
      setMessages(list);
    } catch (err) {
      console.error('Failed to load messages:', err);
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  };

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
      await popupPromise;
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
    await signOut(auth);
    setSettingsOpen(false);
  };

  const handleNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
  };

  const handleToggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (user && profile) {
      const nextTheme: ThemePreference = nextDark ? 'dark' : 'light';
      setProfile({ ...profile, theme: nextTheme });
      void updateUserSettings(user.uid, { theme: nextTheme }).catch(() => undefined);
    }
  };

  const handleConversationCreated = (conv: Conversation) => {
    setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
    setActiveConversationId(conv.id);
  };

  const handleConversationUpdated = (id: string, patch: Partial<Conversation>) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c)).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    );
  };

  const handleRenameConversation = async (id: string, nextTitle: string) => {
    handleConversationUpdated(id, { title: nextTitle });
    await updateConversationMeta(id, { title: nextTitle });
  };

  const handleTogglePin = async (id: string, pinned: boolean) => {
    handleConversationUpdated(id, { pinned });
    await updateConversationMeta(id, { pinned });
  };

  const handleDeleteConversation = async (id: string) => {
    if (!user) return;
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConversationId === id) {
      setActiveConversationId(null);
      setMessages([]);
    }
    await deleteConversationWithMessages(id, user.uid);
  };

  const handleInsertQuizToChat = async (markdown: string) => {
    if (!user) return;
    let convId = activeConversationId;
    if (!convId) {
      const conv = await createConversation(user.uid, {
        title: 'Practice Quiz',
        mode: 'exam_prep',
        language: profile?.defaultLanguage || 'en',
      });
      handleConversationCreated(conv);
      convId = conv.id;
    }
    const saved = await saveMessageAndUpdateConversation(
      user.uid,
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
    if (!user) return;
    let convId = activeConversationId;
    if (!convId) {
      const conv = await createConversation(user.uid, {
        title: `Image: ${prompt.slice(0, 40)}`,
        mode: 'creative',
        language: profile?.defaultLanguage || 'en',
      });
      handleConversationCreated(conv);
      convId = conv.id;
    }
    const saved = await saveMessageAndUpdateConversation(
      user.uid,
      convId,
      {
        role: 'assistant',
        content: `Generated illustration for: **${prompt}**`,
        mode: 'creative',
        language: profile?.defaultLanguage || 'en',
        reasoningDepth: 'medium',
        webSearchUsed: false,
        imagePrompt: prompt,
      },
      messages.length + 1,
    );
    setMessages((prev) => [...prev, { ...saved, generatedImageUrl: imageUrl }]);
  };

  const handleSaveSettings = async (updates: {
    displayName: string;
    defaultMode: AiModeId;
    defaultLanguage: LanguageCode;
    theme: ThemePreference;
    ttsVoice: TtsVoice;
    responseStyle: ResponseStyle;
  }) => {
    if (!user || !profile) return;
    await updateUserSettings(user.uid, updates);
    setProfile({ ...profile, ...updates });
    if (updates.theme === 'dark') setIsDark(true);
    else if (updates.theme === 'light') setIsDark(false);
    else {
      setIsDark(window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
    }
  };

  const handleClearAllHistory = async () => {
    if (!user) return;
    await deleteAllUserConversations(user.uid);
    setConversations([]);
    setActiveConversationId(null);
    setMessages([]);
  };

  const refreshProState = async () => {
    if (!user) return;
    setLoadingRequests(true);
    try {
      const [prof, reqs] = await Promise.all([
        ensureUserProfile(user),
        listUserProRequests(user.uid),
      ]);
      const tier = normalizeProTier(prof.proTier);
      setProfile({ ...prof, proTier: tier });
      if (!canUseTier(tier, activeTier)) {
        setActiveTier(tier);
      }
      setUserRequests(reqs);
      if (isAdminEmail(user.email, user.emailVerified) && !receiveRequestsEnabled) {
        const all = await listAllProRequests();
        setAdminRequests(all);
        setPendingAdminCount(all.filter((r) => r.status === 'pending').length);
      }
    } catch (err) {
      console.error('Failed to refresh Pro state:', err);
    } finally {
      setLoadingRequests(false);
    }
  };

  const handleOpenProMode = () => {
    setProModalOpen(true);
    void refreshProState();
  };

  const handleOpenAdminPanel = () => {
    setIncomingNotice(null);
    setAdminModalOpen(true);
  };

  const handleSubmitProRequest = async (tier: ProTier, note: string) => {
    if (!user) return;
    const created = await submitProRequest(user, tier, note);
    setUserRequests((prev) => [created, ...prev]);
    if (isAdmin && !receiveRequestsEnabled) {
      setPendingAdminCount((c) => c + 1);
    }
  };

  const handleSelectActiveTier = (tier: ProTier) => {
    if (canUseTier(assignedTier, tier)) {
      setActiveTier(tier);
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

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-[#0B0F17]">
      <Sidebar
        open={sidebarOpen}
        onCloseMobile={() => {
          if (window.innerWidth < 1024) setSidebarOpen(false);
        }}
        user={user}
        activeTier={activeTier}
        isAdmin={isAdmin}
        pendingAdminCount={pendingAdminCount}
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
        onOpenProMode={handleOpenProMode}
        onOpenAdminPanel={handleOpenAdminPanel}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      <ChatWorkspace
        user={user}
        profile={profile}
        activeTier={activeTier}
        isAdmin={isAdmin}
        pendingAdminCount={pendingAdminCount}
        incomingNotice={incomingNotice}
        activeConversation={activeConversation}
        messages={messages}
        loadingMessages={loadingMessages}
        sidebarOpen={sidebarOpen}
        isDark={isDark}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onToggleTheme={handleToggleTheme}
        onOpenProMode={handleOpenProMode}
        onOpenAdminPanel={handleOpenAdminPanel}
        onDismissIncomingNotice={() => setIncomingNotice(null)}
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
        userEmail={user.email || undefined}
        assignedTier={assignedTier}
        activeTier={activeTier}
        userRequests={userRequests}
        loadingRequests={loadingRequests}
        onClose={() => setProModalOpen(false)}
        onSelectTier={handleSelectActiveTier}
        onSubmitRequest={handleSubmitProRequest}
      />

      {isAdmin && (
        <AdminPanelModal
          open={adminModalOpen}
          liveRequests={adminRequests}
          receiveRequestsEnabled={receiveRequestsEnabled}
          onToggleReceiveRequests={() => setReceiveRequestsEnabled((v) => !v)}
          onClose={() => setAdminModalOpen(false)}
          onDataUpdated={() => void refreshProState()}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        profile={profile}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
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
