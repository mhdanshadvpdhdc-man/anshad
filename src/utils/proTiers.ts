import type { ProTier } from '../types/app';

export const ADMIN_EMAIL = 'mhdanshadvpdhdc@gmail.com';

export interface ProTierConfig {
  id: ProTier;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  speedLabel: string;
  thinkingLabel: string;
  rank: number;
  thinkingLevel: 'low' | 'medium' | 'high';
  /** Measured chunk pacing in ms (0 = instant priority answers in Extra mode). */
  streamDelayMs: number;
  systemDirective: string;
  highlights: string[];
}

export const PRO_TIERS: ProTierConfig[] = [
  {
    id: 'simple',
    name: 'Simple',
    shortLabel: 'Simple',
    tagline: 'Essential everyday assistance',
    description: 'Clear, helpful answers for daily questions, quick summaries, and basic study tasks with measured response pacing.',
    speedLabel: 'Measured speed',
    thinkingLabel: 'Standard reasoning',
    rank: 0,
    thinkingLevel: 'low',
    streamDelayMs: 42,
    systemDirective:
      'You are operating on the Simple tier. Provide clear, straightforward, easy-to-read answers focused on essentials.',
    highlights: [
      'Everyday Q&A and summaries',
      'All 10 subject modes included',
      'Multilingual chat support',
    ],
  },
  {
    id: 'difficult',
    name: 'Difficult',
    shortLabel: 'Difficult',
    tagline: 'Deeper analysis for hard topics',
    description: 'Structured step-by-step reasoning for tougher math, science, Quranic context, and coding questions with steady response delivery.',
    speedLabel: 'Steady speed',
    thinkingLabel: 'Analytical reasoning',
    rank: 1,
    thinkingLevel: 'medium',
    streamDelayMs: 22,
    systemDirective:
      'You are operating on the Difficult tier. Think carefully through multi-step problems, show clear intermediate steps, explain nuances, and compare perspectives accurately.',
    highlights: [
      'Multi-step problem breakdown',
      'Stronger math, coding & research depth',
      'Balanced, steady response speed',
    ],
  },
  {
    id: 'extra',
    name: 'Extra',
    shortLabel: 'Extra Pro',
    tagline: 'Instant, deep-thinking Pro mode',
    description: 'Priority immediate answers with maximum deep thinking, comprehensive detail, edge-case coverage, and fast streaming delivery.',
    speedLabel: 'Instant priority',
    thinkingLabel: 'Maximum deep thinking',
    rank: 2,
    thinkingLevel: 'high',
    streamDelayMs: 0,
    systemDirective:
      'You are operating on the Extra Pro tier. Deliver immediate, comprehensive, deeply reasoned expert answers tailored closely to what the user needs. Think rigorously, verify every step, anticipate helpful follow-up needs, and structure the answer cleanly with zero filler.',
    highlights: [
      'Instant priority streaming with no delay',
      'Maximum deep thinking & verification',
      'Full tailored answers with rich detail',
    ],
  },
];

export const PRO_TIER_MAP: Record<ProTier, ProTierConfig> = Object.fromEntries(
  PRO_TIERS.map((t) => [t.id, t]),
) as Record<ProTier, ProTierConfig>;

export function getProTierConfig(tier: ProTier | undefined | null): ProTierConfig {
  if (tier === 'extra') return PRO_TIER_MAP.extra;
  if (tier === 'difficult') return PRO_TIER_MAP.difficult;
  return PRO_TIER_MAP.simple;
}

export function isAdminEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!email) return false;
  if (emailVerified === false) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function canUseTier(assignedTier: ProTier | undefined | null, requestedTier: ProTier): boolean {
  const assigned = getProTierConfig(assignedTier).rank;
  const target = getProTierConfig(requestedTier).rank;
  return target <= assigned;
}

export function normalizeProTier(value: unknown): ProTier {
  if (value === 'extra' || value === 'difficult' || value === 'simple') return value;
  return 'simple';
}
