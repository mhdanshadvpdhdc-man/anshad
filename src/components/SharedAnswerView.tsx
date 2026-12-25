import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { getLocalSharedSnapshot } from '../services/localStore';
import type { SharedSnapshot } from '../types/app';
import { getModeConfig } from '../utils/modes';
import { MarkdownRenderer } from './MarkdownRenderer';

export function SharedAnswerView({ shareId, onBack }: { shareId: string; onBack: () => void }) {
  const [snapshot, setSnapshot] = useState<SharedSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getLocalSharedSnapshot(shareId)
      .then((res) => {
        if (!active) return;
        if (!res) setError('This shared answer was not found in this browser’s local storage.');
        else setSnapshot(res);
      })
      .catch(() => {
        if (active) setError('Unable to load shared answer.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623]">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <span className="font-display text-lg font-bold">Hikmah AI</span>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Open Hikmah AI
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
            Loading shared answer…
          </div>
        ) : error || !snapshot ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 text-center">
            <p className="text-slate-600 dark:text-slate-400">{error || 'Snapshot unavailable.'}</p>
          </div>
        ) : (
          <article className="space-y-8">
            <div>
              <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                Shared answer · {getModeConfig(snapshot.mode).name}
              </p>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-slate-950 dark:text-white">
                {snapshot.title}
              </h1>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Question</p>
              <p className="text-base text-slate-900 dark:text-slate-100 whitespace-pre-wrap">{snapshot.question}</p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">Response</p>
              <MarkdownRenderer content={snapshot.answer} />
            </div>
          </article>
        )}
      </main>
    </div>
  );
}
