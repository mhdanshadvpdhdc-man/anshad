import { useState } from 'react';
import { Check, Clock, Lock, Loader2, Mail, Shield, X, Zap } from 'lucide-react';
import type { ProRequest, ProTier } from '../types/app';
import { ADMIN_EMAIL, canUseTier, PRO_TIERS } from '../utils/proTiers';
import { formatRelativeTime } from '../utils/conversation';

interface ProModeModalProps {
  open: boolean;
  userEmail?: string;
  assignedTier: ProTier;
  activeTier: ProTier;
  userRequests: ProRequest[];
  loadingRequests: boolean;
  onClose: () => void;
  onSelectTier: (tier: ProTier) => void;
  onSubmitRequest: (tier: ProTier, note: string) => Promise<void>;
}

export function ProModeModal({
  open,
  userEmail,
  assignedTier,
  activeTier,
  userRequests,
  loadingRequests,
  onClose,
  onSelectTier,
  onSubmitRequest,
}: ProModeModalProps) {
  const [applyingTier, setApplyingTier] = useState<ProTier | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [lastSubmitted, setLastSubmitted] = useState<{ tier: ProTier; note: string } | null>(null);

  if (!open) return null;

  const hasPendingForTier = (tier: ProTier) =>
    userRequests.some((r) => r.requestedTier === tier && r.status === 'pending');

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingTier) return;
    setSubmitting(true);
    setFeedback(null);
    const trimmedNote = note.trim();
    const tierRequested = applyingTier;
    try {
      await onSubmitRequest(tierRequested, trimmedNote);
      setLastSubmitted({ tier: tierRequested, note: trimmedNote });
      setNote('');
      setApplyingTier(null);
      setFeedback({
        kind: 'ok',
        text: `Request sent to admin (${ADMIN_EMAIL}) inside Hikmah AI. You will unlock this tier once approved.`,
      });
    } catch (err) {
      setLastSubmitted(null);
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to send request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const buildMailtoHref = (req: { tier: ProTier; note: string }) => {
    const tierLabel = req.tier === 'extra' ? 'Extra Pro' : req.tier === 'difficult' ? 'Difficult' : 'Simple';
    const subject = `Hikmah AI Pro Request: ${tierLabel}`;
    const lines = [
      `Hello Admin,`,
      ``,
      `I have requested an upgrade to the ${tierLabel} tier in Hikmah AI.`,
      ...(userEmail ? [`Account email: ${userEmail}`] : []),
      ...(req.note ? [`Note: ${req.note}`] : []),
      ``,
      `Please review this request in the Receive Requests panel.`,
    ];
    return `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pro Mode tiers"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Pro Mode Tiers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose your response speed and thinking depth. Promotions are approved by admin {ADMIN_EMAIL}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pro Mode"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              role={feedback.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-xl border px-4 py-3 text-sm space-y-2 ${
                feedback.kind === 'ok'
                  ? 'border-teal-300 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200'
                  : 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              }`}
            >
              <p>{feedback.text}</p>
              {feedback.kind === 'ok' && lastSubmitted && (
                <a
                  href={buildMailtoHref(lastSubmitted)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:underline"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>Send email copy to {ADMIN_EMAIL}</span>
                </a>
              )}
            </div>
          )}

          {/* 3 Tier Cards */}
          <div className="grid md:grid-cols-3 gap-4">
            {PRO_TIERS.map((tier) => {
              const unlocked = canUseTier(assignedTier, tier.id);
              const isSelected = activeTier === tier.id;
              const pending = hasPendingForTier(tier.id);
              const isExtra = tier.id === 'extra';

              return (
                <div
                  key={tier.id}
                  className={`flex flex-col rounded-2xl border p-5 transition-colors ${
                    isSelected
                      ? 'border-teal-700 bg-teal-50/50 dark:bg-teal-950/25'
                      : isExtra
                        ? 'border-slate-300 dark:border-teal-800/70 bg-slate-50 dark:bg-[#0B0F17]'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                      {tier.name}
                    </h3>
                    {isExtra ? (
                      <Zap className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    ) : unlocked ? (
                      <Check className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-400" />
                    )}
                  </div>

                  <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                    {tier.tagline}
                  </p>

                  <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{tier.speedLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{tier.thinkingLabel}</span>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tier.description}
                  </p>

                  <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300 flex-1">
                    {tier.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800">
                    {unlocked ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTier(tier.id);
                          onClose();
                        }}
                        className={`w-full min-h-[40px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 hover:border-teal-600'
                        }`}
                      >
                        {isSelected ? 'Currently Active' : `Switch to ${tier.name}`}
                      </button>
                    ) : pending ? (
                      <div className="w-full min-h-[40px] rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-xs font-medium flex items-center justify-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Pending Approval</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setApplyingTier(tier.id);
                          setFeedback(null);
                        }}
                        className={`w-full min-h-[40px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                          isExtra
                            ? 'bg-teal-700 hover:bg-teal-800 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900'
                        }`}
                      >
                        Apply for {tier.name}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Request Application Form */}
          {applyingTier && (
            <form
              onSubmit={handleApply}
              className="rounded-2xl border border-teal-700/30 bg-teal-50/40 dark:bg-teal-950/20 p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Request upgrade to {applyingTier === 'extra' ? 'Extra Pro' : 'Difficult'}
                </p>
                <button
                  type="button"
                  onClick={() => setApplyingTier(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <label htmlFor="pro-req-note" className="block text-xs text-slate-600 dark:text-slate-300">
                Optional message for admin ({ADMIN_EMAIL})
              </label>
              <textarea
                id="pro-req-note"
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Tell the admin why you need this tier (study, research, work)…"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium disabled:opacity-60 cursor-pointer"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? 'Sending request…' : 'Send Request to Admin'}</span>
              </button>
            </form>
          )}

          {/* User Request History */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 mb-3">
              <Shield className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>Your promotion requests</span>
            </div>

            {loadingRequests ? (
              <p className="text-xs text-slate-500">Loading requests…</p>
            ) : userRequests.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No promotion requests submitted yet. Current plan: <strong className="capitalize">{assignedTier}</strong>.
              </p>
            ) : (
              <div className="space-y-2">
                {userRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white capitalize">
                        {req.requestedTier === 'extra' ? 'Extra Pro' : req.requestedTier}
                        <span className="font-normal text-slate-500 dark:text-slate-400 ml-2">
                          · {formatRelativeTime(req.createdAtMs)}
                        </span>
                      </p>
                      {req.note && (
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5 truncate">{req.note}</p>
                      )}
                      {req.adminNote && (
                        <p className="text-teal-700 dark:text-teal-400 mt-0.5">
                          Admin note: {req.adminNote}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 font-medium capitalize ${
                        req.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : req.status === 'declined'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
