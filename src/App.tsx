import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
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

function HikmahApp() {
  const [shareId, setShareId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('share');
  });

  const [bootReady, setBootReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isDark, setIsDark] = useState<boolean>(resolveInitialDark);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => window.innerWidth >= 1024);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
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

  // Load local IndexedDB workspace immediately — zero login required
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [prof, convs, allRevs, stats] = await Promise.all([
          getLocalProfile(),
          listLocalConversations(),
          listRevisions(),
          getStorageStats(),
        ]);
        if (!active) return;
        const userTier = normalizeProTier(prof.proTier);
        setProfile({ ...prof, proTier: userTier });
        setActiveTier(userTier);
        setConversations(convs);
        setRevisions(allRevs);
        setStorageStats(stats);
        if (prof.theme === 'dark') setIsDark(true);
        else if (prof.theme === 'light') setIsDark(false);
      } catch (err) {
        console.error('Failed to load local workspace:', err);
      } finally {
        if (active) {
          setLoadingConversations(false);
          setBootReady(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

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
    const nextTheme: ThemePreference = nextDark ? 'dark' : 'light';
    setProfile((prev) => (prev ? { ...prev, theme: nextTheme } : prev));
    void updateLocalProfile({ theme: nextTheme }).catch(() => undefined);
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
    setProfile(next);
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
    setProfile(prof);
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

  if (!bootReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300">
        <Loader2 className="w-5 h-5 animate-spin text-teal-700 dark:text-teal-400 mr-2.5" />
        <span className="text-sm font-medium">Opening Hikmah AI…</span>
      </div>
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
        profile={profile}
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
        }}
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
        onClose={() => setRevisionsOpen(false)}
        onSaveSnapshot={handleSaveSnapshot}
        onRestoreRevision={handleRestoreRevision}
        onDeleteRevision={handleDeleteRevision}
      />

      <SettingsModal
        open={settingsOpen}
        profile={profile}
        storageStats={storageStats}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClearAllHistory={handleClearAllHistory}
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
