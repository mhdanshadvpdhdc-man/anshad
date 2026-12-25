import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Globe2,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AI_MODES, LANGUAGE_OPTIONS } from '../utils/modes';
import { ModeIcon } from './ModeIcon';
import firebaseConfig from '../../firebase-applet-config.json';

interface LandingGateProps {
  onSignIn: () => Promise<void>;
  onRedirectSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  authErrorKind: 'popup-blocked' | 'unauthorized-domain' | 'other' | null;
  isDark: boolean;
  onToggleTheme: () => void;
}

const SHOWCASE_CARDS = [
  {
    image: '/src/assets/images/showcase_quran_knowledge_1798127540872.jpg',
    alt: 'Open bound manuscript on a carved wooden stand bathed in morning lattice light',
    kicker: 'Quran and Islamic Studies',
    title: 'Authentic references and tafsir context',
    description:
      'Explore Surah and Ayah explanations with Arabic script, translation, and classical scholarship perspectives across every question.',
  },
  {
    image: '/src/assets/images/showcase_science_math_1798127541586.jpg',
    alt: 'Optical glass prism refracting light beside brass drafting dividers and slate solids',
    kicker: 'Mathematics and Science',
    title: 'Step-by-step equations and proofs',
    description:
      'Solve algebra, calculus, physics, and chemistry problems with cleanly typeset LaTeX notation and verified reasoning steps.',
  },
  {
    image: '/src/assets/images/showcase_global_research_1798127539514.jpg',
    alt: 'Ceramic geographic globe and research journal on a dark minimalist desk',
    kicker: 'Geography and Live Research',
    title: 'Current affairs backed by web sources',
    description:
      'Examine climates, capitals, history, and breaking developments with grounded search citations and structured summaries.',
  },
];

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.1c.94-2.84 3.59-4.95 6.71-4.95Z"
      />
    </svg>
  );
}

function ResilientImage({ src, alt, className }: { src: string; alt: string; className: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-slate-200 via-teal-50 to-slate-100 dark:from-slate-900 dark:via-teal-950/40 dark:to-slate-900 text-slate-600 dark:text-slate-400`}
      >
        <BookOpen className="w-8 h-8 mb-2 opacity-60" />
        <span className="text-xs px-4 text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function AuthErrorBox({
  authError,
  authErrorKind,
  signingIn,
  onRedirectSignIn,
}: {
  authError: string;
  authErrorKind: 'popup-blocked' | 'unauthorized-domain' | 'other' | null;
  signingIn: boolean;
  onRedirectSignIn: () => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
  const showPopupRecovery = authErrorKind === 'popup-blocked';
  const showDomainRecovery = authErrorKind === 'unauthorized-domain';

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="alert"
      className="mt-5 max-w-xl rounded-xl border border-red-300 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 text-sm text-red-800 dark:text-red-200 space-y-3"
    >
      <p className="leading-relaxed">{authError}</p>

      {showDomainRecovery && (
        <div className="space-y-2 pt-0.5">
          <ol className="list-decimal list-inside text-xs space-y-1 text-red-800/90 dark:text-red-200/90">
            <li>Open Firebase Authentication Settings using the button below.</li>
            <li>Scroll to <strong>Authorized domains</strong> and click <strong>Add domain</strong>.</li>
            <li>Paste <strong>{currentHost || 'your domain'}</strong>, save, and refresh this page.</li>
          </ol>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={firebaseAuthSettingsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Open Firebase Auth Settings</span>
            </a>
            {currentHost && (
              <button
                type="button"
                onClick={() => void handleCopy(currentHost)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 hover:border-teal-600 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                <span>{copied ? 'Domain copied' : 'Copy domain'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {showPopupRecovery && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Open in new tab</span>
          </a>

          <button
            type="button"
            onClick={() => void onRedirectSignIn()}
            disabled={signingIn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 hover:border-teal-600 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <span>Try redirect sign-in</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopy(currentUrl)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300/80 dark:border-red-800/80 text-red-800 dark:text-red-200 hover:bg-red-100/70 dark:hover:bg-red-900/40 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
            <span>{copied ? 'Link copied' : 'Copy link'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function LandingGate({
  onSignIn,
  onRedirectSignIn,
  signingIn,
  authError,
  authErrorKind,
  isDark,
  onToggleTheme,
}: LandingGateProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100 transition-colors">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#0B0F17]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Hikmah AI
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a href="#showcase" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Subjects
            </a>
            <a href="#modes" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Modes
            </a>
            <a href="#languages" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Languages
            </a>
            <a href="#security" className="hover:text-teal-700 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0">
              Security
            </a>
          </nav>

          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-medium hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <GoogleMark />
            <span>{signingIn ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-4">
                Multilingual research, study, and reasoning workspace
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold leading-[1.08] tracking-tight text-slate-950 dark:text-white text-balance">
                Every subject, answered with clarity and sources.
              </h1>
              <p className="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Ask about the Holy Quran, mathematics, science, geography, history, coding, and current affairs in English, Malayalam, Arabic, Hindi, or Urdu. Sign in with your Google account to save every conversation privately.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-3 min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm sm:text-base font-medium shadow-sm disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <GoogleMark />
                  <span>{signingIn ? 'Connecting Google account…' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
                </button>
              </div>

              {authError && (
                <AuthErrorBox
                  authError={authError}
                  authErrorKind={authErrorKind}
                  signingIn={signingIn}
                  onRedirectSignIn={onRedirectSignIn}
                />
              )}

              <div className="mt-8 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="whitespace-nowrap">10 specialized modes</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="whitespace-nowrap">Live web search</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="whitespace-nowrap">Image &amp; PDF analysis</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="whitespace-nowrap">Voice input &amp; read aloud</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] lg:min-h-[440px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                <ResilientImage
                  src="/src/assets/images/hero_ai_workspace_1798127540813.jpg"
                  alt="Sunlit modern study desk with minimalist laptop and architectural notebooks"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 text-white">
                  <p className="text-xs font-medium text-teal-200">Personal Knowledge Studio</p>
                  <p className="mt-1.5 font-display text-xl sm:text-2xl font-medium leading-snug max-w-md">
                    Separate conversations for every topic, synced securely under your Google account.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Visual Subject Showcase */}
        <section id="showcase" className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0F1623]">
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950 dark:text-white text-balance">
                Built for depth across every field of study
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                Move effortlessly between reflective reading, rigorous mathematics, live web research, document review, and exam preparation in one focused interface.
              </p>
            </div>

            <div className="mt-12 grid md:grid-cols-3 gap-8">
              {SHOWCASE_CARDS.map((card) => (
                <article
                  key={card.title}
                  className="flex flex-col rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <ResilientImage
                      src={card.image}
                      alt={card.alt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex flex-col flex-1">
                    <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{card.kicker}</p>
                    <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
                      {card.title}
                    </h3>
                    <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 10 Specialized Modes Directory */}
        <section id="modes" className="border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  Ten dedicated assistant modes
                </h2>
                <p className="mt-3 text-slate-600 dark:text-slate-300">
                  Switch modes inside any conversation to tailor reasoning depth, references, and teaching style.
                </p>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                10 expert modes included
              </p>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {AI_MODES.map((mode, idx) => (
                <div
                  key={mode.id}
                  className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col"
                >
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <ModeIcon mode={mode.id} className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    <span className="text-xs font-mono tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                  </div>
                  <h3 className="mt-4 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {mode.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {mode.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Languages & Security */}
        <section
          id="languages"
          className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0F1623]"
        >
          <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid lg:grid-cols-2 gap-12">
            <div>
              <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-sm font-medium">
                <Globe2 className="w-4 h-4" />
                <span>Multilingual Intelligence</span>
              </div>
              <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
                Speak and read naturally in your language
              </h2>
              <p className="mt-3 text-slate-600 dark:text-slate-300 leading-relaxed">
                Ask questions by typing or voice in English, Malayalam, Arabic, Hindi, or Urdu. Right-to-left scripts and Quranic Arabic typography are formatted cleanly.
              </p>
              <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {LANGUAGE_OPTIONS.filter((l) => l.code !== 'auto').map((lang) => (
                  <div
                    key={lang.code}
                    className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827]"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{lang.nativeLabel}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{lang.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div
              id="security"
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111827] p-8 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-sm font-medium">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Account Security &amp; Privacy</span>
                </div>
                <h2 className="mt-3 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">
                  Protected by Google Sign-In
                </h2>
                <ul className="mt-6 space-y-4 text-sm text-slate-600 dark:text-slate-300">
                  <li className="flex items-start gap-3">
                    <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 mt-0.5 shrink-0" />
                    <span>Every chat conversation and recent history item is strictly tied to your verified Google account.</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 mt-0.5 shrink-0" />
                    <span>All AI requests run through authenticated server endpoints without exposing keys in your browser.</span>
                  </li>
                </ul>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-3 min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <GoogleMark />
                  <span>{signingIn ? 'Opening Google Sign-In…' : 'Sign in with Google to enter Hikmah AI'}</span>
                </button>
                {authError && (
                  <AuthErrorBox
                    authError={authError}
                    authErrorKind={authErrorKind}
                    signingIn={signingIn}
                    onRedirectSignIn={onRedirectSignIn}
                  />
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-display font-semibold text-slate-700 dark:text-slate-300">Hikmah AI</span>
          <span>Google Sign-In required · Conversations synced privately</span>
        </div>
      </footer>
    </div>
  );
}
