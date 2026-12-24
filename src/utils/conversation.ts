import type { Conversation, SourceLink } from '../types/app';

export interface ConversationGroup {
  label: string;
  items: Conversation[];
}

export function generateConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'New Conversation';
  const withoutMarkdown = cleaned.replace(/[#>*_`~]+/g, '').trim();
  if (!withoutMarkdown) return 'New Conversation';
  if (withoutMarkdown.length <= 54) return withoutMarkdown;
  const sliced = withoutMarkdown.slice(0, 54);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > 24 ? sliced.slice(0, lastSpace) : sliced;
  return `${base.trim()}…`;
}

export function truncateText(input: string, maxLen: number): string {
  const text = input.trim();
  if (text.length <= maxLen) return text;
  return text.slice(0, Math.max(0, maxLen - 1)).trimEnd() + '…';
}

export function sanitizeMessagePreview(content: string): string {
  const plain = content
    .replace(/```[\s\S]*?```/g, ' \u0000CODEBLOCK\u0000 ')
    .replace(/[#>*_`~[\]]+/g, '')
    .replace(/\u0000CODEBLOCK\u0000/g, '[code]')
    .replace(/\s+/g, ' ')
    .trim();
  return truncateText(plain, 200);
}

export function sanitizeSafeUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeSourceLinks(links: SourceLink[]): SourceLink[] {
  const seen = new Set<string>();
  const safe: SourceLink[] = [];
  for (const item of links) {
    if (!item || typeof item.url !== 'string') continue;
    const validUrl = sanitizeSafeUrl(item.url);
    if (!validUrl || seen.has(validUrl)) continue;
    seen.add(validUrl);
    const title = truncateText(typeof item.title === 'string' && item.title.trim() ? item.title : validUrl, 180);
    safe.push({ title, url: truncateText(validUrl, 580) });
    if (safe.length >= 15) break;
  }
  return safe;
}

export function sanitizeAttachmentNames(names: string[]): string[] {
  return names
    .map((n) => truncateText(String(n || '').replace(/[\r\n]+/g, ' ').trim(), 180))
    .filter(Boolean)
    .slice(0, 5);
}

export function filterConversations(conversations: Conversation[], query: string): Conversation[] {
  const q = query.trim().toLowerCase();
  if (!q) return conversations;
  return conversations.filter(
    (c) =>
      c.title.toLowerCase().includes(q) ||
      c.lastMessagePreview.toLowerCase().includes(q) ||
      c.mode.toLowerCase().includes(q),
  );
}

export function groupConversationsByDate(
  conversations: Conversation[],
  nowMs: number = Date.now(),
): ConversationGroup[] {
  const pinned: Conversation[] = [];
  const today: Conversation[] = [];
  const yesterday: Conversation[] = [];
  const previousWeek: Conversation[] = [];
  const older: Conversation[] = [];

  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const todayStartMs = startOfToday.getTime();
  const yesterdayStartMs = todayStartMs - 24 * 60 * 60 * 1000;
  const weekStartMs = todayStartMs - 7 * 24 * 60 * 60 * 1000;

  const sorted = [...conversations].sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  for (const conv of sorted) {
    if (conv.pinned) {
      pinned.push(conv);
    } else if (conv.updatedAtMs >= todayStartMs) {
      today.push(conv);
    } else if (conv.updatedAtMs >= yesterdayStartMs) {
      yesterday.push(conv);
    } else if (conv.updatedAtMs >= weekStartMs) {
      previousWeek.push(conv);
    } else {
      older.push(conv);
    }
  }

  const groups: ConversationGroup[] = [];
  if (pinned.length > 0) groups.push({ label: 'Pinned', items: pinned });
  if (today.length > 0) groups.push({ label: 'Today', items: today });
  if (yesterday.length > 0) groups.push({ label: 'Yesterday', items: yesterday });
  if (previousWeek.length > 0) groups.push({ label: 'Previous 7 Days', items: previousWeek });
  if (older.length > 0) groups.push({ label: 'Older', items: older });
  return groups;
}

export function detectRtlText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const arabicUrduMatches = trimmed.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) || [];
  const latinMatches = trimmed.match(/[a-zA-Z]/g) || [];
  return arabicUrduMatches.length > 0 && arabicUrduMatches.length >= latinMatches.length * 0.4;
}

export function formatRelativeTime(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestampMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
