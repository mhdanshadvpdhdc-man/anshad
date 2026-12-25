import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CloudUpload,
  History,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation, ConversationRevision } from '../types/app';
import { formatRelativeTime } from '../utils/conversation';
import { getModeConfig } from '../utils/modes';
import { MarkdownRenderer } from './MarkdownRenderer';

interface RevisionsModalProps {
  open: boolean;
  activeConversation: Conversation | null;
  hasMessages: boolean;
  revisions: ConversationRevision[];
  loading: boolean;
  driveConnected: boolean;
  driveBusy: boolean;
  onClose: () => void;
  onSaveSnapshot: (label: string) => Promise<void>;
  onBackupToDrive: () => Promise<void>;
  onRestoreRevision: (revision: ConversationRevision) => Promise<void>;
  onDeleteRevision: (revisionId: string) => Promise<void>;
}

export function RevisionsModal({
  open,
  activeConversation,
  hasMessages,
  revisions,
  loading,
  driveConnected,
  driveBusy,
  onClose,
  onSaveSnapshot,
  onBackupToDrive,
  onRestoreRevision,
  onDeleteRevision,
}: RevisionsModalProps) {
  const [tab, setTab] = useState<'current' | 'all'>(activeConversation ? 'current' : 'all');
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(activeConversation ? 'current' : 'all');
      setExpandedId(null);
      setFeedback(null);
      setLabel('');
    }
  }, [open, activeConversation?.id]);

  if (!open) return null;

  const currentRevisions = activeConversation
    ? revisions.filter((r) => r.conversationId === activeConversation.id)
    : [];
  const visibleRevisions = tab === 'current' ? currentRevisions : revisions;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !hasMessages) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveSnapshot(label.trim());
      setLabel('');
      setFeedback('Snapshot saved to local revisions.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (rev: ConversationRevision) => {
    setBusyId(rev.id);
    setFeedback(null);
    try {
      await onRestoreRevision(rev);
      setFeedback(`Restored "${rev.label}". Your previous state was backed up as a new revision.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteRevision(id);
      if (expandedId === id) setExpandedId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDriveBackup = async () => {
    setFeedback(null);
    try {
      await onBackupToDrive();
      setFeedback('Backup saved to your Google Drive folder "Hikmah AI Backups".');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to back up to Google Drive.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Conversation revision history"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <History className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
                Revision History
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Up to 200 versions per chat · Local IndexedDB with Google Drive backup
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={driveBusy}
              onClick={() => void handleDriveBackup()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />}
              <span className="hidden sm:inline">{driveConnected ? 'Back up to Drive' : 'Connect Drive'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close revisions"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Save Snapshot + Tabs */}
        <div className="px-6 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800/80 space-y-3">
          {activeConversation && hasMessages && (
            <form onSubmit={handleSave} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Snapshot label (optional, e.g. Before final edit)…"
                aria-label="Snapshot label"
                className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save snapshot</span>
              </button>
            </form>
          )}

          <div className="flex items-center gap-2">
            {activeConversation && (
              <button
                type="button"
                onClick={() => setTab('current')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  tab === 'current'
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                This chat ({currentRevisions.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === 'all'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All chats ({revisions.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {feedback && (
            <div
              role="status"
              className="rounded-xl border border-teal-300 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-200"
            >
              {feedback}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading revisions…
            </div>
          ) : visibleRevisions.length === 0 ? (
            <div className="py-12 text-center space-y-1.5">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No revisions saved yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revisions are captured automatically whenever you edit a message, regenerate an answer, or save a snapshot.
              </p>
            </div>
          ) : (
            visibleRevisions.map((rev) => {
              const isOpen = expandedId === rev.id;
              const isBusy = busyId === rev.id;
              return (
                <div
                  key={rev.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] overflow-hidden"
                >
                  <div className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {rev.label}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatRelativeTime(rev.createdAtMs)}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">·</span>
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {rev.messageCount} {rev.messageCount === 1 ? 'message' : 'messages'}
                        </span>
                      </div>

                      {tab === 'all' && (
                        <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400 truncate">
                          {rev.conversationTitle} · {getModeConfig(rev.mode).shortName}
                        </p>
                      )}

                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {rev.preview}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : rev.id)}
                        aria-expanded={isOpen}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600/50 cursor-pointer"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <span>Preview</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRestore(rev)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>Restore</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(rev.id)}
                        aria-label={`Delete revision ${rev.label}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3 max-h-[320px] overflow-y-auto">
                      {rev.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-lg px-3.5 py-2.5 text-xs ${
                            m.role === 'user'
                              ? 'bg-slate-100 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100'
                              : 'border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 mb-1">
                            {m.role === 'user' ? 'You' : `Hikmah AI · ${getModeConfig(m.mode).shortName}`}
                          </p>
                          <MarkdownRenderer content={m.content} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
