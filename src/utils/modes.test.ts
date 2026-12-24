import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_MODES,
  buildLanguageInstruction,
  buildStyleInstruction,
  getModeConfig,
  LANGUAGE_OPTIONS,
} from './modes';

test('all 10 requested AI modes exist with starter prompts and system instructions', () => {
  assert.equal(AI_MODES.length, 10);
  const ids = new Set(AI_MODES.map((m) => m.id));
  for (const required of [
    'normal',
    'deep_research',
    'learning',
    'quran',
    'geography',
    'math',
    'science',
    'creative',
    'coding',
    'exam_prep',
  ]) {
    assert.ok(ids.has(required as (typeof AI_MODES)[number]['id']), `Missing mode ${required}`);
  }
  for (const mode of AI_MODES) {
    assert.ok(mode.systemPrompt.length > 40);
    assert.equal(mode.starterPrompts.length, 4);
  }
});

test('getModeConfig returns Quran expert guidance with citation instructions', () => {
  const quran = getModeConfig('quran');
  assert.match(quran.systemPrompt, /Surah/);
  assert.match(quran.systemPrompt, /Ayah/);
  assert.match(quran.systemPrompt, /tafsir/i);
});

test('multilingual language instructions cover Malayalam, Arabic, Hindi, Urdu, and English', () => {
  const codes = LANGUAGE_OPTIONS.map((l) => l.code);
  for (const code of ['auto', 'en', 'ml', 'ar', 'hi', 'ur'] as const) {
    assert.ok(codes.includes(code));
    assert.ok(buildLanguageInstruction(code).length > 15);
  }
  assert.match(buildLanguageInstruction('ml'), /Malayalam/);
  assert.match(buildLanguageInstruction('ar'), /Arabic/);
  assert.match(buildLanguageInstruction('hi'), /Hindi/);
  assert.match(buildLanguageInstruction('ur'), /Urdu/);
});

test('style instructions cover concise, balanced, and detailed', () => {
  assert.ok(buildStyleInstruction('concise').length > 10);
  assert.ok(buildStyleInstruction('balanced').length > 10);
  assert.ok(buildStyleInstruction('detailed').length > 10);
});
