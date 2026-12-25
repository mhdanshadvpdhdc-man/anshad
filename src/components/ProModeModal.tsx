import { Check, X, Zap } from 'lucide-react';
import type { ProTier } from '../types/app';
import { PRO_TIERS } from '../utils/proTiers';

interface ProModeModalProps {
  open: boolean;
  activeTier: ProTier;
  onClose: () => void;
  onSelectTier: (tier: ProTier) => void;
}

export function ProModeModal({
  open,
  activeTier,
  onClose,
  onSelectTier,
}: ProModeModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pro Mode tiers"
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Pro Mode Tiers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              All tiers are unlocked in your local workspace. Choose your preferred speed and reasoning depth anytime.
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

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid md:grid-cols-3 gap-4">
            {PRO_TIERS.map((tier) => {
              const isSelected = activeTier === tier.id;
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
                    ) : (
                      <Check className={`w-4 h-4 ${isSelected ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'}`} />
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
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTier(tier.id);
                        onClose();
                      }}
                      className={`w-full min-h-[40px] rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 text-white'
                          : isExtra
                            ? 'bg-slate-900 hover:bg-slate-800 dark:bg-teal-700 dark:hover:bg-teal-600 text-white'
                            : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 hover:border-teal-600'
                      }`}
                    >
                      {isSelected ? 'Currently Active' : `Switch to ${tier.name}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
