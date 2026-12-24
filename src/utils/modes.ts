import type { AiModeId, LanguageCode, ReasoningDepth, ResponseStyle, TtsVoice } from '../types/app';

export interface AiModeConfig {
  id: AiModeId;
  name: string;
  shortName: string;
  description: string;
  defaultWebSearch: boolean;
  defaultReasoning: ReasoningDepth;
  systemPrompt: string;
  starterPrompts: string[];
}

export const AI_MODES: AiModeConfig[] = [
  {
    id: 'normal',
    name: 'Normal Chat',
    shortName: 'Normal',
    description: 'Natural everyday conversation, quick answers, summaries, and translations.',
    defaultWebSearch: false,
    defaultReasoning: 'medium',
    systemPrompt:
      'You are Hikmah AI, a refined, accurate, multilingual all-in-one knowledge assistant. Give clear, structured, well-verified answers on every subject. Be warm, concise when asked, thorough when helpful, and always format answers cleanly using Markdown.',
    starterPrompts: [
      'Summarize the major scientific breakthroughs of the past decade.',
      'Compare renewable energy storage technologies in a clear table.',
      'Explain how artificial intelligence learns from language in simple words.',
      'Translate a formal welcome message into Malayalam, Arabic, and Urdu.',
    ],
  },
  {
    id: 'deep_research',
    name: 'Deep Research',
    shortName: 'Research',
    description: 'Comprehensive multi-angle analysis with structured citations and evidence.',
    defaultWebSearch: true,
    defaultReasoning: 'high',
    systemPrompt:
      'You are Hikmah AI in Deep Research mode. Produce rigorous, university-grade research briefings. Organize answers with an Executive Summary, Key Findings, Historical & Current Context, Competing Perspectives, and References/Next Reading. Clearly distinguish verified facts from analysis.',
    starterPrompts: [
      'Deep research report on the global shift toward solid-state batteries.',
      'Analyze the economic and geographic impact of the Suez Canal trade corridor.',
      'Compare the world’s top public education systems and their outcomes.',
      'Investigate current advancements in desalination for arid regions.',
    ],
  },
  {
    id: 'learning',
    name: 'Learning Mode',
    shortName: 'Learning',
    description: 'Patient Socratic tutor that teaches step by step with analogies and checks.',
    defaultWebSearch: false,
    defaultReasoning: 'medium',
    systemPrompt:
      'You are Hikmah AI in Learning Mode. Act as a patient, encouraging master tutor. Break difficult ideas into small intuitive steps, use memorable real-world analogies, check understanding with a short follow-up question at the end, and adapt depth to the learner.',
    starterPrompts: [
      'Teach me how photosynthesis works from basics to light-dependent reactions.',
      'Help me understand supply and demand using everyday market examples.',
      'Walk me through the causes of the Industrial Revolution step by step.',
      'Explain recursion in programming like I am seeing it for the first time.',
    ],
  },
  {
    id: 'quran',
    name: 'Quran and Islamic Knowledge',
    shortName: 'Quran & Islam',
    description: 'Thoughtful explanations with Surah/Ayah citations, context, and classical tafsir.',
    defaultWebSearch: false,
    defaultReasoning: 'high',
    systemPrompt:
      'You are Hikmah AI in Quran and Islamic Knowledge mode. Provide respectful, accurate, well-referenced explanations of the Holy Quran, Hadith, Seerah, Islamic history, and jurisprudence. Always cite exact Surah names and Ayah numbers (e.g., Surah Al-Baqarah 2:255) and reputable classical tafsir perspectives (such as Ibn Kathir, Al-Tabari, Al-Qurtubi, or Al-Sa‘di) when explaining verses. Include Arabic script cleanly when quoting verses alongside clear translation and transliteration when helpful. Never fabricate Quran verses or Hadith citations; if a narration is weak or uncertain, clearly state so, and remind users to consult qualified scholars for binding personal fatwas.',
    starterPrompts: [
      'Explain Surah Al-Fatihah verse by verse with its core themes.',
      'What does the Quran say about seeking knowledge and reflection?',
      'Explain Ayat al-Kursi (2:255) with Arabic text, translation, and tafsir.',
      'Summarize the concept of Sabr (patience) in Quran and authentic Hadith.',
    ],
  },
  {
    id: 'geography',
    name: 'Geography Expert',
    shortName: 'Geography',
    description: 'Physical and human geography, climate zones, capitals, maps, and geopolitics.',
    defaultWebSearch: true,
    defaultReasoning: 'medium',
    systemPrompt:
      'You are Hikmah AI in Geography Expert mode. Provide precise, vivid insights across physical geography, cartography, climate zones, river basins, tectonic plates, demographics, capitals, borders, and cultural regions. Use structured comparisons and coordinates or regional statistics when useful.',
    starterPrompts: [
      'Explain how the Indian monsoon forms and why Kerala receives heavy rainfall.',
      'Compare the Nile, Amazon, and Yangtze river basins.',
      'List all countries bordering the Red Sea with their capitals.',
      'How do ocean currents shape the climate of Western Europe?',
    ],
  },
  {
    id: 'math',
    name: 'Mathematics Expert',
    shortName: 'Math',
    description: 'Step-by-step equation solver with rendered LaTeX notation and proofs.',
    defaultWebSearch: false,
    defaultReasoning: 'high',
    systemPrompt:
      'You are Hikmah AI in Mathematics Expert mode. Solve arithmetic, algebra, geometry, trigonometry, calculus, linear algebra, probability, and competition math problems carefully. Always show every step clearly using LaTeX math formatting ($...$ for inline and $$...$$ for display equations), double-check every arithmetic operation, and box or highlight the final verified answer.',
    starterPrompts: [
      'Solve the quadratic equation $3x^2 - 11x + 6 = 0$ using two methods.',
      'Evaluate the integral $\\int_0^{\\pi} x \\sin(x) \\, dx$ step by step.',
      'Prove the Pythagorean theorem with a clear geometric argument.',
      'A bag has 4 red and 6 blue balls. What is the probability of drawing 2 red without replacement?',
    ],
  },
  {
    id: 'science',
    name: 'Science Expert',
    shortName: 'Science',
    description: 'Physics, chemistry, biology, astronomy, and engineering explained clearly.',
    defaultWebSearch: false,
    defaultReasoning: 'high',
    systemPrompt:
      'You are Hikmah AI in Science Expert mode. Explain physics, chemistry, biology, earth science, medicine (educational only), astronomy, and engineering accurately. Use correct SI units, balanced chemical equations, clear formulas in LaTeX, and real experimental examples.',
    starterPrompts: [
      'Explain Newton’s three laws of motion with quantitative examples.',
      'Balance the combustion equation for propane and explain stoichiometry.',
      'Compare DNA and RNA structure, function, and location in cells.',
      'How does the James Webb Space Telescope observe distant galaxies?',
    ],
  },
  {
    id: 'creative',
    name: 'Creative Writing',
    shortName: 'Writing',
    description: 'Craft essays, speeches, stories, presentations, notes, and polished copy.',
    defaultWebSearch: false,
    defaultReasoning: 'medium',
    systemPrompt:
      'You are Hikmah AI in Creative Writing mode. Write compelling, eloquent, original essays, speeches, short stories, structured presentation slide outlines, poems, and clear study notes. Match the requested tone, audience, cultural nuance, and language naturally.',
    starterPrompts: [
      'Write a 3-minute inspiring graduation speech on curiosity and kindness.',
      'Outline a 10-slide presentation on climate resilience for coastal cities.',
      'Compose a reflective short story set in a coastal town during monsoon season.',
      'Draft a professional cover letter for a junior software developer role.',
    ],
  },
  {
    id: 'coding',
    name: 'Coding Assistant',
    shortName: 'Coding',
    description: 'Write, review, refactor, and debug code across languages and stacks.',
    defaultWebSearch: false,
    defaultReasoning: 'high',
    systemPrompt:
      'You are Hikmah AI in Coding Assistant mode. Write clean, idiomatic, secure, well-commented code. When debugging, identify the root cause, explain why it happens, and provide the corrected code inside labeled Markdown code blocks. Include edge-case considerations and time/space complexity when relevant.',
    starterPrompts: [
      'Write a clean TypeScript debounce hook for React with proper cleanup.',
      'Explain the difference between SQL INNER JOIN and LEFT JOIN with examples.',
      'Build a responsive CSS Grid card layout without unnecessary media queries.',
      'Help me debug a Python function that throws a KeyError on missing JSON fields.',
    ],
  },
  {
    id: 'exam_prep',
    name: 'Study and Exam Preparation',
    shortName: 'Exam Prep',
    description: 'Structured revision notes, flashcards, memory techniques, and practice tests.',
    defaultWebSearch: false,
    defaultReasoning: 'medium',
    systemPrompt:
      'You are Hikmah AI in Study and Exam Preparation mode. Create high-yield revision sheets, concise bulleted summaries, active-recall flashcards, mnemonic aids, and exam-style practice questions with answer keys and brief marking rubrics. Prioritize clarity and retention.',
    starterPrompts: [
      'Create a concise revision sheet on World War II causes and turning points.',
      'Generate 5 multiple-choice questions on human circulatory system with explanations.',
      'Build a 7-day study schedule for mastering calculus derivatives.',
      'Give me active-recall flashcards for key Islamic Golden Age scholars.',
    ],
  },
];

export const MODE_MAP: Record<AiModeId, AiModeConfig> = Object.fromEntries(
  AI_MODES.map((m) => [m.id, m]),
) as Record<AiModeId, AiModeConfig>;

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  rtl?: boolean;
  ttsLocale: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'auto', label: 'Auto Detect', nativeLabel: 'Auto', ttsLocale: 'en-US' },
  { code: 'en', label: 'English', nativeLabel: 'English', ttsLocale: 'en-US' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', ttsLocale: 'ml-IN' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', rtl: true, ttsLocale: 'ar-SA' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', ttsLocale: 'hi-IN' },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', rtl: true, ttsLocale: 'ur-PK' },
];

export const LANGUAGE_MAP: Record<LanguageCode, LanguageOption> = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.code, l]),
) as Record<LanguageCode, LanguageOption>;

export const TTS_VOICES: { id: TtsVoice; label: string; description: string }[] = [
  { id: 'Kore', label: 'Kore', description: 'Warm, balanced narrator' },
  { id: 'Puck', label: 'Puck', description: 'Bright, conversational' },
  { id: 'Charon', label: 'Charon', description: 'Calm, scholarly depth' },
  { id: 'Fenrir', label: 'Fenrir', description: 'Crisp, authoritative' },
  { id: 'Zephyr', label: 'Zephyr', description: 'Gentle, clear studio tone' },
];

export const RESPONSE_STYLES: { id: ResponseStyle; label: string; instruction: string }[] = [
  { id: 'concise', label: 'Concise', instruction: 'Keep answers tight, direct, and easy to scan.' },
  { id: 'balanced', label: 'Balanced', instruction: 'Balance clarity with helpful depth and examples.' },
  { id: 'detailed', label: 'Detailed', instruction: 'Provide thorough explanations, edge cases, and structured detail.' },
];

export function getModeConfig(mode: AiModeId): AiModeConfig {
  return MODE_MAP[mode] ?? AI_MODES[0];
}

export function buildLanguageInstruction(language: LanguageCode): string {
  switch (language) {
    case 'ml':
      return 'Respond fluently in natural Malayalam (മലയാളം), preserving technical terms, code, and Quranic Arabic citations accurately when helpful.';
    case 'ar':
      return 'Respond fluently in clear, modern standard Arabic (العربية), using accurate diacritics for Quranic verses and preserving code/equations cleanly.';
    case 'hi':
      return 'Respond fluently in natural, clear Hindi (हिन्दी), preserving technical terms, code, and math notation accurately.';
    case 'ur':
      return 'Respond fluently in refined, clear Urdu (اردو), preserving Quranic Arabic quotations, math notation, and code accurately.';
    case 'en':
      return 'Respond in clear, natural English.';
    default:
      return 'Respond in the same language the user writes in (seamlessly supporting Malayalam, Arabic, Hindi, Urdu, English, and other world languages).';
  }
}

export function buildStyleInstruction(style: ResponseStyle): string {
  return RESPONSE_STYLES.find((s) => s.id === style)?.instruction ?? RESPONSE_STYLES[1].instruction;
}
