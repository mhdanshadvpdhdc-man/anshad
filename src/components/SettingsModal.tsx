import { useEffect, useState } from 'react';
import { LogOut, Trash2, X } from 'lucide-react';
import type {
  AiModeId,
  LanguageCode,
  ResponseStyle,
  ThemePreference,
  TtsVoice,
  UserProfile,
} from '../types/app';
import { AI_MODES, LANGUAGE_OPTIONS, RESPONSE_STYLES, TTS_VOICES } from '../utils/modes';

interface SettingsModalProps {
  open: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    defaultMode: AiModeId;
    defaultLanguage: LanguageCode;
    theme: ThemePreference;
    ttsVoice: TtsVoice;
    responseStyle: ResponseStyle;
  }) => Promise<void>;
  onClearAllHistory: () => Promise<void>;
  onSignOut: () => void;
}

export function SettingsModal({
  open,
  profile,
  onClose,
  onSave,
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
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && profile) {
      setDisplayName(profile.displayName);
      setDefaultMode(profile.defaultMode);
      setDefaultLanguage(profile.defaultLanguage);
      setTheme(profile.theme);
      setTtsVoice(profile.ttsVoice);
      setResponseStyle(profile.responseStyle);
      setConfirmClear(false);
      setSavedMsg(null);
    }
  }, [open, profile]);

  if (!open || !profile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSave({
        displayName: displayName.trim() || profile.displayName,
        defaultMode,
        defaultLanguage,
        theme,
        ttsVoice,
        responseStyle,
      });
      setSavedMsg('Settings saved.');
      setTimeout(() => setSavedMsg(null), 2200);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account and personal settings"
        className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Personal Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{profile.email}</p>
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
              Display name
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

          {savedMsg && <p className="text-xs font-medium text-teal-700 dark:text-teal-400">{savedMsg}</p>}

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
                Delete all conversations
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
