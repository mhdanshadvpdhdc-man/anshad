import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  ExternalLink,
  HardDrive,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { LocalBackupBundle } from '../types/app';
import {
  deleteTeraBoxBackupClient,
  disconnectTeraBox,
  getTeraBoxAuthUrl,
  getTeraBoxStatus,
  isTrustedOAuthOrigin,
  listTeraBoxBackupsClient,
  uploadTeraBoxBackupClient,
  type TeraBoxBackupFile,
  type TeraBoxStatus,
} from '../services/teraboxClient';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface TeraBoxSectionProps {
  active: boolean;
  buildBackupBundle: () => Promise<LocalBackupBundle>;
}

export function TeraBoxSection({ active, buildBackupBundle }: TeraBoxSectionProps) {
  const [status, setStatus] = useState<TeraBoxStatus | null>(null);
  const [backups, setBackups] = useState<TeraBoxBackupFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);
  const [copiedCb, setCopiedCb] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadStatusAndBackups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const nextStatus = await getTeraBoxStatus();
      setStatus(nextStatus);
      if (nextStatus.connected) {
        const list = await listTeraBoxBackupsClient();
        setBackups(list);
      } else {
        setBackups([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach TeraBox service.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) {
      void loadStatusAndBackups();
    }
  }, [active, loadStatusAndBackups]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.provider !== 'terabox') return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setNotice('TeraBox connected.');
        setTimeout(() => setNotice(null), 2500);
        void loadStatusAndBackups();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setError(event.data?.error || 'TeraBox authorization failed.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [loadStatusAndBackups, stopPolling]);

  const handleConnect = async () => {
    setError(null);
    setNotice(null);
    setConnecting(true);
    try {
      const url = await getTeraBoxAuthUrl();
      const popup = window.open(url, 'terabox_oauth_popup', 'width=600,height=700');
      if (!popup) {
        setConnecting(false);
        setError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await loadStatusAndBackups();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Unable to start TeraBox sign-in.');
    }
  };

  const handleBackup = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const bundle = await buildBackupBundle();
      const uploaded = await uploadTeraBoxBackupClient(bundle);
      setBackups((prev) => [uploaded, ...prev.filter((b) => b.path !== uploaded.path)]);
      setNotice(`Saved "${uploaded.name}" to TeraBox (/Hikmah AI Backups).`);
      setTimeout(() => setNotice(null), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to back up to TeraBox.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (file: TeraBoxBackupFile) => {
    setLoading(true);
    setError(null);
    setConfirmDeletePath(null);
    try {
      await deleteTeraBoxBackupClient(file.path);
      setBackups((prev) => prev.filter((b) => b.path !== file.path));
      setNotice(`Deleted "${file.name}" from TeraBox.`);
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete TeraBox backup.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    setError(null);
    try {
      await disconnectTeraBox();
      setStatus((prev) => (prev ? { ...prev, connected: false } : prev));
      setBackups([]);
      setNotice('TeraBox disconnected.');
      setTimeout(() => setNotice(null), 2500);
    } finally {
      setLoading(false);
    }
  };

  const displayCallbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : status?.callbackUrl || '';

  const handleCopyCallback = async () => {
    try {
      await navigator.clipboard.writeText(displayCallbackUrl);
      setCopiedCb(true);
      setTimeout(() => setCopiedCb(false), 2000);
    } catch {
      setCopiedCb(false);
    }
  };

  return (
    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <HardDrive className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>TeraBox Cloud Storage</span>
        </div>
        {status?.connected && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadStatusAndBackups()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleDisconnect()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 hover:text-red-600 cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3 h-3" />
              <span>Disconnect</span>
            </button>
          </div>
        )}
      </div>

      {!status ? (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Checking TeraBox configuration…</span>
        </div>
      ) : !status.configured ? (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <p className="leading-relaxed">
            Connect TeraBox using your approved Open Platform app credentials in <strong>Settings &gt; Secrets</strong>:
            {' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">TERABOX_CLIENT_ID</code>,
            {' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">TERABOX_CLIENT_SECRET</code>,
            {' '}and{' '}
            <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">TERABOX_PRIVATE_SECRET</code>.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <code className="text-[11px] px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 truncate max-w-full">
              {displayCallbackUrl}
            </code>
            <button
              type="button"
              onClick={() => void handleCopyCallback()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:border-teal-600 cursor-pointer"
            >
              {copiedCb ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedCb ? 'Copied' : 'Copy callback'}</span>
            </button>
            <a
              href="https://www.terabox.com/integrations/docs?lang=en"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              <span>TeraBox Docs</span>
            </a>
          </div>
        </div>
      ) : !status.connected ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Store encrypted-in-transit JSON backups of your chats and up to 200 revisions per chat inside your TeraBox <strong>/Hikmah AI Backups</strong> folder.
          </p>
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDrive className="w-3.5 h-3.5" />}
            <span>{connecting ? 'Connecting TeraBox…' : 'Connect TeraBox'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleBackup()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
            <span>Back up to TeraBox</span>
          </button>

          {backups.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No backups saved to TeraBox yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-0.5">
              {backups.map((file) => {
                const confirming = confirmDeletePath === file.path;
                return (
                  <div
                    key={file.path}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(file.modifiedTime).toLocaleString()} · {formatBytes(file.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => setConfirmDeletePath(file.path)}
                        aria-label={`Delete TeraBox backup ${file.name}`}
                        className="p-1 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {confirming && (
                      <div className="rounded-md border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-900 dark:text-amber-200">
                          Delete &quot;{file.name}&quot; from TeraBox?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDelete(file)}
                            className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-medium cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePath(null)}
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

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-xs font-medium text-teal-700 dark:text-teal-400">
          {notice}
        </p>
      )}
    </div>
  );
}
