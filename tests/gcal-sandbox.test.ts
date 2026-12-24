import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildSandboxDryRun,
  createSandboxBackup,
  createSeedCalendarEvents,
  sanitizeEventForRestore,
  selectDuplicateEventsToDelete,
  type SandboxFilter,
} from '../src/lib/gcal-sandbox.ts';

test('GCal sandbox: UTC-normalized duplicate detection groups -07:00 and Z twins and keeps earliest created', () => {
  const seed = createSeedCalendarEvents();
  const res = selectDuplicateEventsToDelete(seed);

  // 3 duplicate groups in seed: CS 35L Lab 4 (4 copies -> 3 del), MATH 142 HW 3 (3 -> 2 del), CS 180 Quiz (3 -> 2 del)
  assert.equal(res.groups.length, 3);
  assert.equal(res.kept.length, 3);
  assert.equal(res.toDelete.length, 7);

  const keptIds = new Set(res.kept.map((e) => e.id));
  assert.ok(keptIds.has('evt-cs35l-lab4-01'));
  assert.ok(keptIds.has('evt-math142-hw3-01'));
  assert.ok(keptIds.has('evt-cs180-quiz-01'));

  for (const del of res.toDelete) {
    assert.ok(!keptIds.has(del.id), `Keeper ${del.id} must never appear in toDelete`);
  }
});

test('GCal sandbox: Dry-run filters, backup schema v1, and restore sanitization preserve invariants', () => {
  const seed = createSeedCalendarEvents();
  const filter: SandboxFilter = {
    titleQuery: 'CS 35L|MATH 142',
    useRegex: true,
    startDate: '2026-10-14',
    endDate: '2026-10-31',
    eventKind: 'timed',
    recurrence: 'non-recurring',
    duplicatesOnly: true,
  };

  const snap = buildSandboxDryRun(seed, filter);
  assert.equal(snap.duplicateGroupCount, 2);
  assert.equal(snap.keptCount, 2);
  assert.equal(snap.toDeleteCount, 5); // 3 from CS 35L Lab 4 + 2 from MATH 142 HW 3
  assert.equal(snap.recurringCount, 0);

  const backup = createSandboxBackup(snap.targetedEvents, filter);
  assert.equal(backup.schemaVersion, 1);
  assert.equal(backup.eventCount, 5);

  const restoredPayload = sanitizeEventForRestore(backup.events[0]);
  assert.equal(restoredPayload.summary, backup.events[0].summary);
  assert.equal('etag' in restoredPayload, false);
  assert.equal('iCalUID' in restoredPayload, false);
  assert.equal('created' in restoredPayload, false);
});
