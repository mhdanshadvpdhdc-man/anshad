import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRtlText,
  filterConversations,
  generateConversationTitle,
  groupConversationsByDate,
  sanitizeAttachmentNames,
  sanitizeMessagePreview,
  sanitizeSafeUrl,
  sanitizeSourceLinks,
  truncateText,
} from './conversation';
import type { Conversation } from '../types/app';

const baseConv = (overrides: Partial<Conversation>): Conversation => ({
  id: 'c1',
  ownerId: 'u1',
  title: 'Sample Chat',
  mode: 'normal',
  language: 'en',
  pinned: false,
  messageCount: 2,
  lastMessagePreview: 'Hello world',
  createdAtMs: 0,
  updatedAtMs: 0,
  ...overrides,
});

test('generateConversationTitle trims and caps long prompts', () => {
  assert.equal(generateConversationTitle('   '), 'New Conversation');
  assert.equal(generateConversationTitle('Explain Surah Al-Fatihah'), 'Explain Surah Al-Fatihah');
  const long = generateConversationTitle(
    'Please provide a complete step by step derivation of the quadratic formula and verify with examples',
  );
  assert.ok(long.length <= 55);
  assert.ok(long.endsWith('…'));
});

test('sanitizeSafeUrl permits only http and https protocols', () => {
  assert.equal(sanitizeSafeUrl('https://quran.com/2/255'), 'https://quran.com/2/255');
  assert.equal(sanitizeSafeUrl('http://example.com'), 'http://example.com/');
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeSafeUrl('not a url'), null);
});

test('sanitizeSourceLinks deduplicates and filters unsafe URLs', () => {
  const result = sanitizeSourceLinks([
    { title: 'Valid', url: 'https://example.com/a' },
    { title: 'Duplicate', url: 'https://example.com/a' },
    { title: 'Unsafe', url: 'javascript:void(0)' },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].title, 'Valid');
});

test('sanitizeAttachmentNames caps list at 5 entries', () => {
  const names = sanitizeAttachmentNames(['a.pdf', 'b.png', 'c.txt', 'd.jpg', 'e.csv', 'f.doc', '']);
  assert.equal(names.length, 5);
  assert.equal(names[4], 'e.csv');
});

test('sanitizeMessagePreview strips code fences and markdown characters', () => {
  const preview = sanitizeMessagePreview('## Title\nHere is ```const x = 1;``` **done**');
  assert.equal(preview, 'Title Here is [code] done');
});

test('groupConversationsByDate sorts pinned, today, yesterday, week, and older', () => {
  const now = new Date('2026-12-24T12:00:00Z').getTime();
  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const list: Conversation[] = [
    baseConv({ id: 'older', updatedAtMs: now - 14 * day }),
    baseConv({ id: 'week', updatedAtMs: now - 3 * day }),
    baseConv({ id: 'yesterday', updatedAtMs: now - day }),
    baseConv({ id: 'today', updatedAtMs: now - 1 * hour }),
    baseConv({ id: 'pinned', pinned: true, updatedAtMs: now - 20 * day }),
  ];
  const groups = groupConversationsByDate(list, now);
  assert.deepEqual(
    groups.map((g) => g.label),
    ['Pinned', 'Today', 'Yesterday', 'Previous 7 Days', 'Older'],
  );
  assert.equal(groups[0].items[0].id, 'pinned');
});

test('filterConversations matches title, preview, and mode', () => {
  const items = [
    baseConv({ id: '1', title: 'Kerala Monsoon', mode: 'geography', lastMessagePreview: 'Rain patterns' }),
    baseConv({ id: '2', title: 'Quadratic Equation', mode: 'math', lastMessagePreview: 'Discriminant b^2 - 4ac' }),
  ];
  assert.equal(filterConversations(items, 'monsoon').length, 1);
  assert.equal(filterConversations(items, 'discriminant')[0].id, '2');
  assert.equal(filterConversations(items, 'geography')[0].id, '1');
  assert.equal(filterConversations(items, '').length, 2);
});

test('detectRtlText accurately identifies Arabic and Urdu text', () => {
  assert.equal(detectRtlText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'), true);
  assert.equal(detectRtlText('السلام علیکم آپ کیسے ہیں؟'), true);
  assert.equal(detectRtlText('Explain photosynthesis in Malayalam'), false);
  assert.equal(detectRtlText('മലയാളത്തിൽ വിശദീകരിക്കുക'), false);
});

test('truncateText preserves short text and trims long text', () => {
  assert.equal(truncateText('hello', 10), 'hello');
  assert.equal(truncateText('abcdefghij', 6), 'abcde…');
});
