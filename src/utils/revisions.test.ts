import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRevisionLabel,
  createRevisionRecord,
  pruneRevisions,
  validateBackupBundle,
} from './revisions';
import type { ChatMessage, ConversationRevision } from '../types/app';

const sampleMessage: ChatMessage = {
  id: 'm1',
  ownerId: 'local',
  conversationId: 'c1',
  role: 'assistant',
  content: 'Photosynthesis converts **light energy** into chemical energy.',
  mode: 'science',
  language: 'en',
  reasoningDepth: 'medium',
  webSearchUsed: false,
  attachmentNames: ['notes.txt'],
  sourceLinks: [{ title: 'Source', url: 'https://example.com' }],
  imagePrompt: '',
  createdAtMs: 1000,
};

test('buildRevisionLabel returns custom label or sensible default per reason', () => {
  assert.equal(buildRevisionLabel('manual', 'Draft v1'), 'Draft v1');
  assert.equal(buildRevisionLabel('edit'), 'Before editing message');
  assert.equal(buildRevisionLabel('regenerate'), 'Before regenerating answer');
  assert.equal(buildRevisionLabel('before_restore'), 'Backup before restore');
  assert.equal(buildRevisionLabel('auto'), 'Automatic revision');
});

test('createRevisionRecord deep-clones messages and drops streaming flags', () => {
  const rev = createRevisionRecord({
    id: 'rev1',
    conversation: { id: 'c1', title: 'Biology Notes', mode: 'science', language: 'en' },
    messages: [
      sampleMessage,
      { ...sampleMessage, id: 'm2', isStreaming: true, content: 'Partial...' },
    ],
    reason: 'edit',
    createdAtMs: 2000,
  });

  assert.equal(rev.messageCount, 1);
  assert.equal(rev.label, 'Before editing message');
  assert.equal(rev.messages[0].content.includes('Photosynthesis'), true);
  rev.messages[0].attachmentNames.push('mutated.txt');
  assert.deepEqual(sampleMessage.attachmentNames, ['notes.txt']);
});

test('pruneRevisions enforces per-conversation and total limits keeping newest', () => {
  const makeRev = (id: string, conv: string, ts: number): ConversationRevision => ({
    id,
    conversationId: conv,
    conversationTitle: conv,
    mode: 'normal',
    language: 'en',
    reason: 'manual',
    label: id,
    messageCount: 1,
    preview: id,
    messages: [sampleMessage],
    createdAtMs: ts,
  });

  const list = [
    makeRev('r1', 'c1', 100),
    makeRev('r2', 'c1', 300),
    makeRev('r3', 'c1', 200),
    makeRev('r4', 'c2', 250),
  ];

  const pruned = pruneRevisions(list, 2, 3);
  assert.deepEqual(
    pruned.map((r) => r.id),
    ['r2', 'r4', 'r3'],
  );
});

test('validateBackupBundle rejects invalid input and accepts structured backups', () => {
  assert.equal(validateBackupBundle(null), null);
  assert.equal(validateBackupBundle({ foo: 'bar' }), null);

  const valid = validateBackupBundle({
    version: 1,
    exportedAtMs: 5000,
    profile: null,
    conversations: [
      {
        id: 'c1',
        ownerId: 'local',
        title: 'Test',
        mode: 'normal',
        language: 'en',
        pinned: false,
        messageCount: 1,
        lastMessagePreview: 'Hi',
        createdAtMs: 100,
        updatedAtMs: 200,
      },
    ],
    messages: [sampleMessage],
    revisions: [],
  });
  assert.ok(valid);
  assert.equal(valid.conversations.length, 1);
  assert.equal(valid.messages.length, 1);
});
