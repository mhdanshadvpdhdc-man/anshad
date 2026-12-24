import { useState } from 'react';
import {
  Check,
  ImagePlus,
  ListChecks,
  LogOut,
  Pencil,
  Pin,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Conversation, ProTier } from '../types/app';
import { filterConversations, groupConversationsByDate } from '../utils/conversation';
import { getProTierConfig } from '../utils/proTiers';
import { ModeIcon } from './ModeIcon';

interface SidebarProps {
  open: boolean;
  onCloseMobile: () => void;
  user: User;
  activeTier: ProTier;
  isAdmin: boolean;
  pendingAdminCount: number;
  conversations: Conversation[];
  activeConversationId: string | null;
  loadingList: boolean;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, nextTitle: string) => Promise<void>;
  onTogglePin: (id: string, pinned: boolean) => Promise<void>;
  onDeleteConversation: (id: string) => Promise<void>;
  onOpenQuiz: () => void;
  onOpenImageStudio: () => void;
  onOpenProMode: () => void;
  onOpenAdminPanel: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  open,
  onCloseMobile,
  user,
  activeTier,
  isAdmin,
  pendingAdminCount,
  conversations,
  activeConversationId,
  loadingList,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onTogglePin,
  onDeleteConversation,
  onOpenQuiz,
  onOpenImageStudio,
  onOpenProMode,
  onOpenAdminPanel,
  onOpenSettings,
  onSignOut,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filtered = filterConversations(conversations, searchQuery);
  const groups = groupConversationsByDate(filtered);

  const startRename = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitRename = async (id: string) => {
    const clean = draftTitle.trim();
    setEditingId(null);
    if (!clean) return;
    await onRenameConversation(id, clean);
  };

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[280px] shrink-0 flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] transition-transform duration-200 ${
          open ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
        aria-label="Conversation history and tools"
      >
        {/* Sidebar Top Brand & New Chat */}
        <div className="p-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80">
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Hikmah AI
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onCloseMobile();
            }}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Chat</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onOpenQuiz();
                onCloseMobile();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600/50 transition-colors cursor-pointer"
            >
              <ListChecks className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Quiz Lab</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenImageStudio();
                onCloseMobile();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600/50 transition-colors cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Image Studio</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onOpenProMode();
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              activeTier === 'extra'
                ? 'border-teal-600/60 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:border-teal-600/50'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Pro Mode</span>
            </span>
            <span className="text-[11px] text-teal-700 dark:text-teal-400">
              {getProTierConfig(activeTier).shortLabel}
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onOpenAdminPanel();
                onCloseMobile();
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs font-medium hover:border-amber-500 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </span>
              {pendingAdminCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums">{pendingAdminCount} pending</span>
              )}
            </button>
          )}

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recents…"
              aria-label="Search recent conversations"
              className="w-full pl-8 pr-7 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Recents History */}
        <div className="flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-2 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Recents
          </p>

          {loadingList ? (
            <div className="space-y-2 px-1 mt-1">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                />
              ))}
            </div>
          ) : groups.length === 0 ? (
            <p className="px-2 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
              {searchQuery ? 'No matching conversations found.' : 'Your recent conversations will appear here.'}
            </p>
          ) : (
            <div className="space-y-4">
              {groups.map((group) => (
                <div key={group.label}>
                  <p className="px-2 mb-1 text-[11px] text-slate-400 dark:text-slate-500">
                    {group.label}
                  </p>
                  <div className="space-y-0.5">
                    {group.items.map((conv) => {
                      const active = conv.id === activeConversationId;
                      const isEditing = editingId === conv.id;

                      return (
                        <div
                          key={conv.id}
                          className={`group flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition-colors ${
                            active
                              ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <ModeIcon
                            mode={conv.mode}
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
                            }`}
                          />

                          {isEditing ? (
                            <div className="flex-1 flex items-center gap-1 min-w-0">
                              <input
                                autoFocus
                                value={draftTitle}
                                onChange={(e) => setDraftTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') void commitRename(conv.id);
                                  if (e.key === 'Escape') setEditingId(null);
                                }}
                                aria-label="Rename conversation"
                                className="flex-1 min-w-0 px-1.5 py-0.5 text-xs rounded border border-teal-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void commitRename(conv.id)}
                                aria-label="Save title"
                                className="p-1 text-teal-700 dark:text-teal-400 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectConversation(conv.id);
                                  onCloseMobile();
                                }}
                                className="flex-1 min-w-0 text-left text-xs font-medium truncate py-1 cursor-pointer"
                              >
                                {conv.title}
                              </button>

                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void onTogglePin(conv.id, !conv.pinned)}
                                  aria-label={conv.pinned ? `Unpin ${conv.title}` : `Pin ${conv.title}`}
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
                                >
                                  <Pin className={`w-3 h-3 ${conv.pinned ? 'fill-current text-teal-600' : ''}`} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startRename(conv)}
                                  aria-label={`Rename ${conv.title}`}
                                  className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void onDeleteConversation(conv.id)}
                                  aria-label={`Delete ${conv.title}`}
                                  className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-950/60 text-slate-500 hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Account Footer */}
        <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 dark:bg-[#111827]">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User avatar'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-teal-700 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
