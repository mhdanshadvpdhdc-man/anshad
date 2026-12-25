import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  Database,
  Download,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AiModeId,
  LanguageCode,
  ResponseStyle,
  StorageStats,
  ThemePreference,
  TtsVoice,
  UserProfile,
} from '../types/app';
import type { DriveBackupFile } from '../services/driveBackup';
import { exportLocalBackup } from '../services/localStore';
import { AI_MODES, LANGUAGE_OPTIONS, RESPONSE_STYLES, TTS_VOICES } from '../utils/modes';
import { TeraBoxSection } from './TeraBoxSection';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface SettingsModalProps {
  open: boolean;
  userEmail: string;
  profile: UserProfile | null;
  storageStats: StorageStats | null;
  driveConnected: boolean;
  driveBackups: DriveBackupFile[];
  driveBusy: boolean;
  driveStatus: string | null;
  driveError: string | null;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    defaultMode: AiModeId;
    defaultLanguage: LanguageCode;
    theme: ThemePreference;
    ttsVoice: TtsVoice;
    responseStyle: ResponseStyle;
  }) => Promise<void>;
  onConnectDrive: () => Promise<void>;
  onRefreshDrive: () => Promise<void>;
  onUploadDriveBackup: () => Promise<void>;
  onRestoreDriveBackup: (file: DriveBackupFile) => Promise<void>;
  onDeleteDriveBackup: (file: DriveBackupFile) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
  onClearAllHistory: () => Promise<void>;
  onSignOut: () => void;
}

export function SettingsModal({
  open,
  userEmail,
  profile,
  storageStats,
  driveConnected,
  driveBackups,
  driveBusy,
  driveStatus,
  driveError,
  onClose,
  onSave,
  onConnectDrive,
  onRefreshDrive,
  onUploadDriveBackup,
  onRestoreDriveBackup,
  onDeleteDriveBackup,
  onExportBackup,
  onImportBackup,
  onClearAllHistory,
  onSignOut,
}: SettingsModalProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [defaultMode, setDefaultMode] = useState<AiModeId>(profile?.defaultMode || 'normal');
  const [defaultLanguage, setDefaultLanguage] = useState<LanguageCode>(profile?.defaultLanguage || 'auto');
  const [theme, setTheme] = useState<ThemePreference>(profile?.theme || 'light');
  const [ttsVoice, setTtsVoice] = useState<TtsVoice>(profile?.ttsVoice || 'Kore');
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>(profile?.responseStyle || 'balanced');
  const [saving, setSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDriveAction, setConfirmDriveAction] = useState<{
    type: 'restore' | 'delete';
    file: DriveBackupFile;
  } | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open && profile) {
      setDisplayName(profile.displayName);
      setDefaultMode(profile.defaultMode);
      setDefaultLanguage(profile.defaultLanguage);
      setTheme(profile.theme);
      setTtsVoice(profile.ttsVoice);
      setResponseStyle(profile.responseStyle);
      setConfirmClear(false);
      setConfirmDriveAction(null);
      setSavedMsg(null);
      setErrorMsg(null);
    }
  }, [open, profile]);

  if (!open || !profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await onSave({
        displayName: displayName.trim() || profile.displayName,
        defaultMode,
        defaultLanguage,
        theme,
        ttsVoice,
        responseStyle,
      });
      setSavedMsg('Settings saved locally.');
      setTimeout(() => setSavedMsg(null), 2200);
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await onImportBackup(file);
      setSavedMsg('Backup imported successfully.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to import backup file.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Workspace settings and local storage"
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Workspace Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {userEmail} · Revisions stored locally
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <label htmlFor="pref-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Workspace name
            </label>
            <input
              id="pref-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pref-mode" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default AI mode
              </label>
              <select
                id="pref-mode"
                value={defaultMode}
                onChange={(e) => setDefaultMode(e.target.value as AiModeId)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
              >
                {AI_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pref-lang" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default language
              </label>
              <select
                id="pref-lang"
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as LanguageCode)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pref-theme" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Appearance
              </label>
              <select
                id="pref-theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemePreference)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="light">Light mode</option>
                <option value="dark">Dark mode</option>
                <option value="system">System default</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-voice" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Read-aloud voice
              </label>
              <select
                id="pref-voice"
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value as TtsVoice)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
              >
                {TTS_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.description}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Response style
            </p>
            <div className="grid grid-cols-3 gap-2">
              {RESPONSE_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setResponseStyle(st.id)}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                    responseStyle === st.id
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Storage, Revisions & Google Drive Backup */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] p-4 space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Database className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>Local Storage &amp; Revision Backup</span>
              </div>

              {storageStats && (
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {storageStats.conversations} chats · {storageStats.messages} messages · {storageStats.revisions} saved revisions
                  {' · '}
                  {storageStats.engine === 'indexeddb' ? 'IndexedDB' : 'Temporary memory'}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onExportBackup()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export JSON</span>
                </button>

                <input
                  ref={importRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={(e) => void handleImportFile(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import JSON</span>
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Cloud className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>Google Drive Cloud Backup</span>
                </div>
                {driveConnected && (
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => void onRefreshDrive()}
                    aria-label="Refresh Google Drive backups"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${driveBusy ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                )}
              </div>

              {!driveConnected ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Save and restore all chats and up to 200 revisions per chat inside a dedicated <strong>Hikmah AI Backups</strong> folder in your Google Drive.
                  </p>
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => void onConnectDrive()}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
                  >
                    {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
                    <span>Connect Google Drive</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={driveBusy}
                    onClick={() => void onUploadDriveBackup()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
                  >
                    {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                    <span>Back up to Google Drive</span>
                  </button>

                  {driveBackups.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No backups saved to Google Drive yet.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
                      {driveBackups.map((file) => {
                        const isConfirming = confirmDriveAction?.file.id === file.id;
                        return (
                          <div
                            key={file.id}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-2.5 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {file.name}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {new Date(file.modifiedTime).toLocaleString()} · {formatBytes(file.sizeBytes)}
                                  {file.conversationsCount !== undefined ? ` · ${file.conversationsCount} chats` : ''}
                                  {file.revisionsCount !== undefined ? ` · ${file.revisionsCount} rev` : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={driveBusy}
                                  onClick={() => setConfirmDriveAction({ type: 'restore', file })}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-teal-600 cursor-pointer disabled:opacity-60"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Restore</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={driveBusy}
                                  onClick={() => setConfirmDriveAction({ type: 'delete', file })}
                                  aria-label={`Delete backup ${file.name}`}
                                  className="p-1 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-60"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {isConfirming && (
                              <div className="rounded-md border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="text-amber-900 dark:text-amber-200">
                                  {confirmDriveAction.type === 'restore'
                                    ? `Restore "${file.name}" into this workspace? Matching local items will be updated.`
                                    : `Permanently delete "${file.name}" from Google Drive?`}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={driveBusy}
                                    onClick={async () => {
                                      const action = confirmDriveAction;
                                      setConfirmDriveAction(null);
                                      if (action.type === 'restore') {
                                        await onRestoreDriveBackup(action.file);
                                      } else {
                                        await onDeleteDriveBackup(action.file);
                                      }
                                    }}
                                    className={`px-2.5 py-1 rounded text-white font-medium cursor-pointer disabled:opacity-60 ${
                                      confirmDriveAction.type === 'delete'
                                        ? 'bg-red-600 hover:bg-red-700'
                                        : 'bg-teal-700 hover:bg-teal-800'
                                    }`}
                                  >
                                    {confirmDriveAction.type === 'restore' ? 'Confirm restore' : 'Confirm delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDriveAction(null)}
                                    className="px-2 py-1 text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {driveError && (
                <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
                  {driveError}
                </p>
              )}
              {driveStatus && (
                <p role="status" className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {driveStatus}
                </p>
              )}
            </div>

            <TeraBoxSection active={open} buildBackupBundle={exportLocalBackup} />
          </div>

          {errorMsg && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>}
          {savedMsg && <p role="status" className="text-xs font-medium text-teal-700 dark:text-teal-400">{savedMsg}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[42px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving…' : 'Save Preferences'}
          </button>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete all conversations &amp; revisions
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAllHistory();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium cursor-pointer"
                >
                  Confirm Delete All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-xs text-slate-500 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
