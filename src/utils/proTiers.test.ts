import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  canUseTier,
  getProTierConfig,
  isAdminEmail,
  normalizeProTier,
  PRO_TIERS,
} from './proTiers';

test('defines Simple, Difficult, and Extra tiers with Extra fastest and deepest', () => {
  assert.deepEqual(
    PRO_TIERS.map((t) => t.id),
    ['simple', 'difficult', 'extra'],
  );
  const simple = getProTierConfig('simple');
  const difficult = getProTierConfig('difficult');
  const extra = getProTierConfig('extra');

  assert.equal(extra.streamDelayMs, 0);
  assert.ok(difficult.streamDelayMs > extra.streamDelayMs);
  assert.ok(simple.streamDelayMs > difficult.streamDelayMs);
  assert.equal(extra.thinkingLevel, 'high');
  assert.equal(difficult.thinkingLevel, 'medium');
  assert.equal(simple.thinkingLevel, 'low');
});

test('isAdminEmail grants access only to verified mhdanshadvpdhdc@gmail.com', () => {
  assert.equal(ADMIN_EMAIL, 'mhdanshadvpdhdc@gmail.com');
  assert.equal(isAdminEmail('mhdanshadvpdhdc@gmail.com', true), true);
  assert.equal(isAdminEmail('MHDANSHADVPDHDC@GMAIL.COM', true), true);
  assert.equal(isAdminEmail('mhdanshadvpdhdc@gmail.com', false), false);
  assert.equal(isAdminEmail('mhdc@gmail.com', true), false);
  assert.equal(isAdminEmail('other@gmail.com', true), false);
  assert.equal(isAdminEmail(null, true), false);
});

test('canUseTier enforces hierarchical access from Simple to Extra', () => {
  assert.equal(canUseTier('simple', 'simple'), true);
  assert.equal(canUseTier('simple', 'difficult'), false);
  assert.equal(canUseTier('simple', 'extra'), false);

  assert.equal(canUseTier('difficult', 'simple'), true);
  assert.equal(canUseTier('difficult', 'difficult'), true);
  assert.equal(canUseTier('difficult', 'extra'), false);

  assert.equal(canUseTier('extra', 'simple'), true);
  assert.equal(canUseTier('extra', 'difficult'), true);
  assert.equal(canUseTier('extra', 'extra'), true);
});

test('normalizeProTier safely defaults missing or unknown tiers to simple', () => {
  assert.equal(normalizeProTier(undefined), 'simple');
  assert.equal(normalizeProTier('vip'), 'simple');
  assert.equal(normalizeProTier('difficult'), 'difficult');
  assert.equal(normalizeProTier('extra'), 'extra');
});
