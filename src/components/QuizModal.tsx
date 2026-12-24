import { useState } from 'react';
import { CheckCircle2, Loader2, RotateCcw, X, XCircle } from 'lucide-react';
import { generateQuiz } from '../services/aiClient';
import type { GeneratedQuiz, LanguageCode } from '../types/app';
import { LANGUAGE_OPTIONS } from '../utils/modes';

interface QuizModalProps {
  open: boolean;
  defaultLanguage: LanguageCode;
  onClose: () => void;
  onInsertToChat: (markdown: string) => void;
}

export function QuizModal({ open, defaultLanguage, onClose, onInsertToChat }: QuizModalProps) {
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [count, setCount] = useState(5);
  const [language, setLanguage] = useState<LanguageCode>(defaultLanguage === 'auto' ? 'en' : defaultLanguage);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<GeneratedQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setLoading(true);
    setError(null);
    setQuiz(null);
    setAnswers({});
    setSubmitted(false);
    try {
      const result = await generateQuiz({ topic: topic.trim(), difficulty, count, language });
      setQuiz(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate quiz.');
    } finally {
      setLoading(false);
    }
  };

  const score = quiz
    ? quiz.questions.reduce((acc, q, idx) => acc + (answers[idx] === q.correctIndex ? 1 : 0), 0)
    : 0;

  const handleSaveToChat = () => {
    if (!quiz) return;
    const lines = [
      `### ${quiz.title}`,
      `Topic: ${quiz.topic} · Score: ${submitted ? `${score}/${quiz.questions.length}` : 'Practice Quiz'}`,
      '',
      ...quiz.questions.map((q, i) =>
        [
          `**${i + 1}. ${q.question}**`,
          ...q.options.map((opt, oi) => `- ${oi === q.correctIndex ? '**[Correct]** ' : ''}${opt}`),
          `Explanation: ${q.explanation}`,
          '',
        ].join('\n'),
      ),
    ];
    onInsertToChat(lines.join('\n'));
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quiz and Test Generator"
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Quiz &amp; Exam Lab
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate interactive multiple-choice tests on any subject or language.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quiz generator"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label htmlFor="quiz-topic" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Subject or Topic
              </label>
              <input
                id="quiz-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Surah Al-Mulk themes, Indian monsoon, Newton's Laws, Quadratic Equations"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="quiz-diff" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Difficulty
                </label>
                <select
                  id="quiz-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'beginner' | 'intermediate' | 'advanced')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label htmlFor="quiz-count" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Questions
                </label>
                <select
                  id="quiz-count"
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100 tabular-nums"
                >
                  <option value={3}>3 questions</option>
                  <option value={5}>5 questions</option>
                  <option value={8}>8 questions</option>
                  <option value={10}>10 questions</option>
                </select>
              </div>
              <div>
                <label htmlFor="quiz-lang" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Language
                </label>
                <select
                  id="quiz-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] text-sm text-slate-900 dark:text-slate-100"
                >
                  {LANGUAGE_OPTIONS.filter((l) => l.code !== 'auto').map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.nativeLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !topic.trim()}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{loading ? 'Generating Quiz…' : 'Generate Quiz'}</span>
            </button>
          </form>

          {error && (
            <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {quiz && (
            <div className="space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {quiz.title}
                </h3>
                {submitted && (
                  <span className="text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                    Score: {score} / {quiz.questions.length}
                  </span>
                )}
              </div>

              {quiz.questions.map((q, qi) => {
                const picked = answers[qi];
                return (
                  <div
                    key={qi}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] space-y-3"
                  >
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-xs text-slate-400 mr-2">{qi + 1}.</span>
                      {q.question}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, oi) => {
                        const isSelected = picked === oi;
                        const isCorrect = q.correctIndex === oi;
                        let style =
                          'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-teal-600/50 text-slate-800 dark:text-slate-200';
                        if (submitted) {
                          if (isCorrect) {
                            style = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                          } else if (isSelected && !isCorrect) {
                            style = 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                          }
                        } else if (isSelected) {
                          style = 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-100';
                        }

                        return (
                          <button
                            key={oi}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qi]: oi }))}
                            className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${style}`}
                          >
                            <span>{opt}</span>
                            {submitted && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                            {submitted && isSelected && !isCorrect && <XCircle className="w-4 h-4 text-red-500 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                    {submitted && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {!submitted ? (
                  <button
                    type="button"
                    onClick={() => setSubmitted(true)}
                    disabled={Object.keys(answers).length === 0}
                    className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium disabled:opacity-50 cursor-pointer"
                  >
                    Check Answers
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAnswers({});
                      setSubmitted(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry Quiz
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveToChat}
                  className="px-4 py-2.5 rounded-xl border border-teal-700/40 text-teal-800 dark:text-teal-300 text-sm font-medium hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                >
                  Save Result to Chat
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
