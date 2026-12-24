import { useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import { generateAiImage } from '../services/aiClient';

interface ImageStudioModalProps {
  open: boolean;
  onClose: () => void;
  onAddToChat: (prompt: string, imageUrl: string) => void;
}

const RATIOS: Array<'1:1' | '4:3' | '16:9' | '3:4' | '9:16'> = ['1:1', '4:3', '16:9', '3:4', '9:16'];

export function ImageStudioModal({ open, onClose, onAddToChat }: ImageStudioModalProps) {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '4:3' | '16:9' | '3:4' | '9:16'>('16:9');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setGeneratedUrl(null);
    try {
      const res = await generateAiImage({ prompt: prompt.trim(), aspectRatio });
      setGeneratedUrl(res.imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate image.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI Image Studio"
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Image Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate educational diagrams, illustrations, and visual concepts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image studio"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label htmlFor="img-prompt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Image description
              </label>
              <textarea
                id="img-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Clean architectural diagram of the solar system with soft daylight lighting"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40 resize-none"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Aspect ratio</p>
              <div className="flex flex-wrap gap-2">
                {RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                      aspectRatio === ratio
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Generating image…' : 'Generate Image'}</span>
            </button>
          </form>

          {error && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
              {error}
            </div>
          )}

          {generatedUrl && (
            <div className="space-y-3 pt-2">
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                <img
                  src={generatedUrl}
                  alt={prompt}
                  className="w-full max-h-[360px] object-contain mx-auto"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={generatedUrl}
                  download={`hikmah-ai-${Date.now()}.png`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => {
                    onAddToChat(prompt.trim(), generatedUrl);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium cursor-pointer"
                >
                  Insert into Chat
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
