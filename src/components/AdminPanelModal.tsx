import { useEffect, useState } from 'react';
import { BellOff, Check, Inbox, Loader2, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import type { ProRequest, ProTier, UserProfile } from '../types/app';
import {
  adminSetUserProTier,
  listAllProRequests,
  listAllUsers,
  reviewProRequest,
} from '../services/firestoreService';
import { formatRelativeTime } from '../utils/conversation';
import { ADMIN_EMAIL } from '../utils/proTiers';

interface AdminPanelModalProps {
  open: boolean;
  liveRequests: ProRequest[];
  receiveRequestsEnabled: boolean;
  onToggleReceiveRequests: () => void;
  onClose: () => void;
  onDataUpdated: () => void;
}

const TIER_CHOICES: ProTier[] = ['simple', 'difficult', 'extra'];

export function AdminPanelModal({
  open,
  liveRequests,
  receiveRequestsEnabled,
  onToggleReceiveRequests,
  onClose,
  onDataUpdated,
}: AdminPanelModalProps) {
  const [tab, setTab] = useState<'requests' | 'users'>('requests');
  const [requests, setRequests] = useState<ProRequest[]>(liveRequests);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  const loadAll = async (forceRequests = false) => {
    setLoading(true);
    setError(null);
    try {
      if (!receiveRequestsEnabled || forceRequests) {
        const [reqs, allUsers] = await Promise.all([listAllProRequests(), listAllUsers()]);
        setRequests(reqs);
        setUsers(allUsers);
      } else {
        const allUsers = await listAllUsers();
        setUsers(allUsers);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (receiveRequestsEnabled) {
      setRequests(liveRequests);
    }
  }, [liveRequests, receiveRequestsEnabled]);

  useEffect(() => {
    if (open) void loadAll(false);
  }, [open]);

  if (!open) return null;

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  const handleReview = async (req: ProRequest, decision: 'approved' | 'declined') => {
    setBusyId(req.id);
    setError(null);
    try {
      const note = adminNotes[req.id] || '';
      await reviewProRequest(req.id, req.userId, req.requestedTier, decision, note);
      setRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: decision, adminNote: note } : r)),
      );
      if (decision === 'approved') {
        setUsers((prev) =>
          prev.map((u) => (u.uid === req.userId ? { ...u, proTier: req.requestedTier } : u)),
        );
      }
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSetTier = async (userId: string, tier: ProTier) => {
    setBusyId(userId);
    setError(null);
    try {
      await adminSetUserProTier(userId, tier);
      setUsers((prev) => prev.map((u) => (u.uid === userId ? { ...u, proTier: tier } : u)));
      onDataUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update tier.');
    } finally {
      setBusyId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.email.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Admin Pro Promotion Panel"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
                Admin Pro Management
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Signed in as {ADMIN_EMAIL} · Promote accounts directly or review requests
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll(true)}
              aria-label="Refresh admin list"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar + Receive Requests Toggle */}
        <div className="px-6 pt-4 pb-3 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setTab('requests')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === 'requests'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              Promotion Requests ({pendingCount} pending)
            </button>
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                tab === 'users'
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              All Signed-In Users ({users.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleReceiveRequests}
            aria-pressed={receiveRequestsEnabled}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              receiveRequestsEnabled
                ? 'border-teal-600/50 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100/70 dark:hover:bg-teal-950/60'
                : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            {receiveRequestsEnabled ? (
              <Inbox className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <BellOff className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Receive Requests: {receiveRequestsEnabled ? 'On' : 'Paused'}</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Loading records…
            </div>
          ) : tab === 'requests' ? (
            requests.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-10">
                No promotion requests yet.
              </p>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => {
                  const isPending = req.status === 'pending';
                  const isBusy = busyId === req.id;

                  return (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {req.userName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {req.userEmail} · {formatRelativeTime(req.createdAtMs)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 capitalize">
                            Requests: {req.requestedTier === 'extra' ? 'Extra Pro' : req.requestedTier}
                          </p>
                          <p
                            className={`text-[11px] font-medium capitalize ${
                              req.status === 'approved'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : req.status === 'declined'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {req.status}
                          </p>
                        </div>
                      </div>

                      {req.note && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 rounded-lg px-3 py-2">
                          {req.note}
                        </p>
                      )}

                      {isPending ? (
                        <div className="space-y-2 pt-1">
                          <input
                            type="text"
                            maxLength={300}
                            value={adminNotes[req.id] || ''}
                            onChange={(e) =>
                              setAdminNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                            }
                            placeholder="Optional reply note for this user…"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReview(req, 'approved')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
                            >
                              {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleReview(req, 'declined')}
                              className="px-3.5 py-1.5 rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60 cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ) : (
                        req.adminNote && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Reply: {req.adminNote}
                          </p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search user email or name…"
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                {filteredUsers.map((u) => {
                  const isBusy = busyId === u.uid;
                  return (
                    <div
                      key={u.uid}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {u.displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {u.email}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {TIER_CHOICES.map((tier) => {
                          const active = u.proTier === tier;
                          return (
                            <button
                              key={tier}
                              type="button"
                              disabled={isBusy || active}
                              onClick={() => void handleSetTier(u.uid, tier)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer disabled:cursor-default ${
                                active
                                  ? 'bg-teal-700 text-white'
                                  : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:border-teal-600'
                              }`}
                            >
                              {tier === 'extra' ? 'Extra' : tier}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <p className="text-xs text-slate-500 text-center py-6">No matching users found.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
