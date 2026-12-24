/**
 * Browser-safe pure core engine for the interactive `gcal-mass-deleter` portfolio sandbox.
 * Mirrors the invariants of `gcal-mass-deleter/src/core/` (filters, UTC-normalized duplicate
 * fingerprinting, mandatory dry-run snapshots, schemaVersion-1 JSON backup, and restore sanitization).
 */

export interface SandboxCalendarEvent {
  id: string;
  status: 'confirmed' | 'tentative' | 'cancelled';
  summary: string;
  description?: string;
  location?: string;
  start: { date?: string; dateTime?: string };
  end: { date?: string; dateTime?: string };
  created: string;
  updated: string;
  etag?: string;
  htmlLink?: string;
  iCalUID?: string;
  recurrence?: string[];
  recurringEventId?: string;
}

export type EventKindFilter = 'all' | 'all-day' | 'timed';
export type RecurrenceFilter = 'all' | 'recurring' | 'non-recurring';

export interface SandboxFilter {
  titleQuery: string;
  useRegex: boolean;
  startDate?: string;
  endDate?: string;
  eventKind: EventKindFilter;
  recurrence: RecurrenceFilter;
  duplicatesOnly: boolean;
}

export interface DuplicateGroup {
  key: string;
  kept: SandboxCalendarEvent;
  duplicatesToDelete: SandboxCalendarEvent[];
}

export interface DryRunSampleRow {
  id: string;
  summary: string;
  startDisplay: string;
  isAllDay: boolean;
  isRecurring: boolean;
  isDuplicate: boolean;
  reason: string;
}

export interface DryRunSnapshot {
  snapshotId: string;
  createdAt: string;
  filters: SandboxFilter;
  totalScanned: number;
  matchedByFilters: number;
  duplicateGroupCount: number;
  keptCount: number;
  toDeleteCount: number;
  allDayCount: number;
  timedCount: number;
  recurringCount: number;
  sample: DryRunSampleRow[];
  targetedEvents: SandboxCalendarEvent[];
}

export interface BackupDocumentV1 {
  schemaVersion: 1;
  exportedAt: string;
  extensionVersion: string;
  calendar: { id: string; summary: string; timeZone: string };
  filters: SandboxFilter;
  eventCount: number;
  events: SandboxCalendarEvent[];
}

const KEY_SEP = '\u001f';

export function isAllDayEvent(ev: SandboxCalendarEvent): boolean {
  return Boolean(ev.start.date && !ev.start.dateTime);
}

export function isRecurringEvent(ev: SandboxCalendarEvent): boolean {
  return Boolean((ev.recurrence && ev.recurrence.length > 0) || ev.recurringEventId);
}

export function normalizeEventTitle(summary: string | undefined): string {
  return (summary ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function canonicalizeEventWindow(ev: SandboxCalendarEvent): string | null {
  if (isAllDayEvent(ev)) {
    const s = ev.start.date!;
    const e = ev.end.date ?? s;
    return `all-day:${s}..${e}`;
  }
  if (ev.start.dateTime) {
    const startMs = Date.parse(ev.start.dateTime);
    if (Number.isNaN(startMs)) return null;
    const endMs = ev.end.dateTime ? Date.parse(ev.end.dateTime) : startMs;
    if (Number.isNaN(endMs)) return null;
    return `timed:${startMs}..${endMs}`;
  }
  return null;
}

export function buildDuplicateKey(ev: SandboxCalendarEvent): string | null {
  if (ev.status === 'cancelled') return null;
  const win = canonicalizeEventWindow(ev);
  if (!win) return null;
  return `${normalizeEventTitle(ev.summary)}${KEY_SEP}${win}`;
}

function eventStartDateISO(ev: SandboxCalendarEvent): string {
  if (ev.start.date) return ev.start.date;
  if (ev.start.dateTime) return ev.start.dateTime.slice(0, 10);
  return '';
}

function eventInclusiveEndDateISO(ev: SandboxCalendarEvent): string {
  if (ev.end.date) {
    // Google Calendar all-day end.date is exclusive; subtract 1 UTC day for inclusive comparison
    const dt = new Date(`${ev.end.date}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() - 1);
    return dt.toISOString().slice(0, 10);
  }
  if (ev.end.dateTime) return ev.end.dateTime.slice(0, 10);
  return eventStartDateISO(ev);
}

export function filterSandboxEvents(
  events: readonly SandboxCalendarEvent[],
  filter: SandboxFilter
): SandboxCalendarEvent[] {
  const query = filter.titleQuery.trim();
  let regex: RegExp | null = null;
  if (query && filter.useRegex) {
    if (query.length > 120) {
      throw new Error('Regex pattern exceeds 120-character safety limit.');
    }
    regex = new RegExp(query, 'i');
  }

  return events.filter((ev) => {
    if (ev.status === 'cancelled') return false;

    if (query) {
      const title = ev.summary ?? '';
      if (regex) {
        if (!regex.test(title)) return false;
      } else if (!title.toLowerCase().includes(query.toLowerCase())) {
        return false;
      }
    }

    if (filter.eventKind === 'all-day' && !isAllDayEvent(ev)) return false;
    if (filter.eventKind === 'timed' && isAllDayEvent(ev)) return false;

    if (filter.recurrence === 'recurring' && !isRecurringEvent(ev)) return false;
    if (filter.recurrence === 'non-recurring' && isRecurringEvent(ev)) return false;

    const evStart = eventStartDateISO(ev);
    const evEnd = eventInclusiveEndDateISO(ev);
    if (filter.startDate && evEnd < filter.startDate) return false;
    if (filter.endDate && evStart > filter.endDate) return false;

    return true;
  });
}

function compareKeeper(a: SandboxCalendarEvent, b: SandboxCalendarEvent): number {
  const createdDiff = Date.parse(a.created) - Date.parse(b.created);
  if (!Number.isNaN(createdDiff) && createdDiff !== 0) return createdDiff;
  const updatedDiff = Date.parse(a.updated) - Date.parse(b.updated);
  if (!Number.isNaN(updatedDiff) && updatedDiff !== 0) return updatedDiff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function selectDuplicateEventsToDelete(events: readonly SandboxCalendarEvent[]): {
  groups: DuplicateGroup[];
  kept: SandboxCalendarEvent[];
  toDelete: SandboxCalendarEvent[];
} {
  const buckets = new Map<string, SandboxCalendarEvent[]>();
  for (const ev of events) {
    const key = buildDuplicateKey(ev);
    if (!key) continue;
    const list = buckets.get(key) ?? [];
    list.push(ev);
    buckets.set(key, list);
  }

  const groups: DuplicateGroup[] = [];
  const kept: SandboxCalendarEvent[] = [];
  const toDelete: SandboxCalendarEvent[] = [];

  for (const [key, list] of buckets.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(compareKeeper);
    const keeper = sorted[0];
    const excess = sorted.slice(1);
    groups.push({ key, kept: keeper, duplicatesToDelete: excess });
    kept.push(keeper);
    toDelete.push(...excess);
  }

  return { groups, kept, toDelete };
}

export function buildSandboxDryRun(
  events: readonly SandboxCalendarEvent[],
  filters: SandboxFilter
): DryRunSnapshot {
  const activeEvents = events.filter((e) => e.status !== 'cancelled');
  const matched = filterSandboxEvents(activeEvents, filters);

  let targeted: SandboxCalendarEvent[];
  let duplicateGroupCount = 0;
  let keptCount = 0;
  const reasonById = new Map<string, string>();
  const dupIds = new Set<string>();

  if (filters.duplicatesOnly) {
    const res = selectDuplicateEventsToDelete(matched);
    duplicateGroupCount = res.groups.length;
    keptCount = res.kept.length;
    targeted = res.toDelete;

    for (const grp of res.groups) {
      const total = grp.duplicatesToDelete.length + 1;
      grp.duplicatesToDelete.forEach((ev, idx) => {
        dupIds.add(ev.id);
        reasonById.set(
          ev.id,
          `Duplicate #${idx + 2} of ${total} (keeping earliest ${grp.kept.id})`
        );
      });
    }
  } else {
    targeted = matched;
  }

  let allDayCount = 0;
  let timedCount = 0;
  let recurringCount = 0;
  for (const ev of targeted) {
    if (isAllDayEvent(ev)) allDayCount += 1;
    else timedCount += 1;
    if (isRecurringEvent(ev)) recurringCount += 1;
  }

  const sample: DryRunSampleRow[] = targeted.map((ev) => ({
    id: ev.id,
    summary: ev.summary,
    startDisplay: ev.start.dateTime ?? ev.start.date ?? 'Unknown',
    isAllDay: isAllDayEvent(ev),
    isRecurring: isRecurringEvent(ev),
    isDuplicate: dupIds.has(ev.id),
    reason: reasonById.get(ev.id) ?? 'Matches active filters',
  }));

  return {
    snapshotId: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    filters: structuredClone(filters),
    totalScanned: activeEvents.length,
    matchedByFilters: matched.length,
    duplicateGroupCount,
    keptCount,
    toDeleteCount: targeted.length,
    allDayCount,
    timedCount,
    recurringCount,
    sample,
    targetedEvents: structuredClone(targeted),
  };
}

export function createSandboxBackup(
  events: readonly SandboxCalendarEvent[],
  filters: SandboxFilter
): BackupDocumentV1 {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    extensionVersion: '0.1.0-wip',
    calendar: {
      id: 'ucla-assignments@group.calendar.google.com',
      summary: 'UCLA Assignments (Gradescope Sync)',
      timeZone: 'America/Los_Angeles',
    },
    filters: structuredClone(filters),
    eventCount: events.length,
    events: structuredClone([...events]),
  };
}

export function sanitizeEventForRestore(ev: SandboxCalendarEvent): Partial<SandboxCalendarEvent> {
  const clean: Partial<SandboxCalendarEvent> = {
    summary: ev.summary,
    start: structuredClone(ev.start),
    end: structuredClone(ev.end),
  };
  if (ev.description !== undefined) clean.description = ev.description;
  if (ev.location !== undefined) clean.location = ev.location;
  if (ev.recurrence && ev.recurrence.length > 0) clean.recurrence = [...ev.recurrence];
  // Intentionally strips etag, htmlLink, iCalUID, created, updated to prevent 409 collisions
  return clean;
}

export function createSeedCalendarEvents(): SandboxCalendarEvent[] {
  return [
    // Duplicate Storm #1: 4 copies of CS 35L Lab 4 (including mixed -07:00 and UTC Z!)
    {
      id: 'evt-cs35l-lab4-01',
      status: 'confirmed',
      summary: 'CS 35L: Lab 4 Submission (Gradescope)',
      description: 'Original Gradescope sync entry.',
      start: { dateTime: '2026-10-15T23:59:00-07:00' },
      end: { dateTime: '2026-10-16T00:00:00-07:00' },
      created: '2026-10-01T14:00:00Z',
      updated: '2026-10-01T14:00:00Z',
      etag: '"etag-101"',
      iCalUID: 'gs-lab4-1@gradescope',
    },
    {
      id: 'evt-cs35l-lab4-02',
      status: 'confirmed',
      summary: '  CS 35L:  Lab 4 Submission (Gradescope) ',
      description: 'Re-synced duplicate with extra whitespace.',
      start: { dateTime: '2026-10-16T06:59:00Z' },
      end: { dateTime: '2026-10-16T07:00:00Z' },
      created: '2026-10-03T09:12:00Z',
      updated: '2026-10-03T09:12:00Z',
      etag: '"etag-102"',
      iCalUID: 'gs-lab4-2@gradescope',
    },
    {
      id: 'evt-cs35l-lab4-03',
      status: 'confirmed',
      summary: 'CS 35L: Lab 4 Submission (Gradescope)',
      description: 'Re-synced duplicate #3.',
      start: { dateTime: '2026-10-15T23:59:00-07:00' },
      end: { dateTime: '2026-10-16T00:00:00-07:00' },
      created: '2026-10-05T18:30:00Z',
      updated: '2026-10-05T18:30:00Z',
      etag: '"etag-103"',
      iCalUID: 'gs-lab4-3@gradescope',
    },
    {
      id: 'evt-cs35l-lab4-04',
      status: 'confirmed',
      summary: 'cs 35l: lab 4 submission (gradescope)',
      description: 'Case-variant sync duplicate #4.',
      start: { dateTime: '2026-10-16T06:59:00Z' },
      end: { dateTime: '2026-10-16T07:00:00Z' },
      created: '2026-10-08T11:45:00Z',
      updated: '2026-10-08T11:45:00Z',
      etag: '"etag-104"',
      iCalUID: 'gs-lab4-4@gradescope',
    },

    // Duplicate Storm #2: 3 copies of MATH 142 HW 3
    {
      id: 'evt-math142-hw3-01',
      status: 'confirmed',
      summary: 'MATH 142: HW 3 — Dimensional Analysis (Gradescope)',
      start: { dateTime: '2026-10-18T22:00:00-07:00' },
      end: { dateTime: '2026-10-18T22:30:00-07:00' },
      created: '2026-10-02T10:00:00Z',
      updated: '2026-10-02T10:00:00Z',
      etag: '"etag-201"',
    },
    {
      id: 'evt-math142-hw3-02',
      status: 'confirmed',
      summary: 'MATH 142: HW 3 — Dimensional Analysis (Gradescope)',
      start: { dateTime: '2026-10-19T05:00:00Z' },
      end: { dateTime: '2026-10-19T05:30:00Z' },
      created: '2026-10-04T12:15:00Z',
      updated: '2026-10-04T12:15:00Z',
      etag: '"etag-202"',
    },
    {
      id: 'evt-math142-hw3-03',
      status: 'confirmed',
      summary: 'MATH 142: HW 3 — Dimensional Analysis (Gradescope)',
      start: { dateTime: '2026-10-18T22:00:00-07:00' },
      end: { dateTime: '2026-10-18T22:30:00-07:00' },
      created: '2026-10-07T08:05:00Z',
      updated: '2026-10-07T08:05:00Z',
      etag: '"etag-203"',
    },

    // Duplicate Storm #3: 3 copies of All-Day Quiz Reminder
    {
      id: 'evt-cs180-quiz-01',
      status: 'confirmed',
      summary: 'CS 180: Greedy Proofs Quiz Due',
      start: { date: '2026-10-20' },
      end: { date: '2026-10-21' },
      created: '2026-10-01T08:00:00Z',
      updated: '2026-10-01T08:00:00Z',
      etag: '"etag-301"',
    },
    {
      id: 'evt-cs180-quiz-02',
      status: 'confirmed',
      summary: 'CS 180: Greedy Proofs Quiz Due',
      start: { date: '2026-10-20' },
      end: { date: '2026-10-21' },
      created: '2026-10-06T08:00:00Z',
      updated: '2026-10-06T08:00:00Z',
      etag: '"etag-302"',
    },
    {
      id: 'evt-cs180-quiz-03',
      status: 'confirmed',
      summary: 'CS 180: Greedy Proofs Quiz Due',
      start: { date: '2026-10-20' },
      end: { date: '2026-10-21' },
      created: '2026-10-09T08:00:00Z',
      updated: '2026-10-09T08:00:00Z',
      etag: '"etag-303"',
    },

    // Recurring events (excluded by default in Week-view lasso / non-recurring mode)
    {
      id: 'evt-cs35l-lec',
      status: 'confirmed',
      summary: 'CS 35L Lecture — Software Construction',
      location: 'Boelter Hall 3400',
      start: { dateTime: '2026-10-14T10:00:00-07:00' },
      end: { dateTime: '2026-10-14T11:50:00-07:00' },
      created: '2026-09-20T09:00:00Z',
      updated: '2026-09-20T09:00:00Z',
      recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=10'],
    },
    {
      id: 'evt-math142-disc',
      status: 'confirmed',
      summary: 'MATH 142 Discussion Section',
      location: 'MS 5117',
      start: { dateTime: '2026-10-15T13:00:00-07:00' },
      end: { dateTime: '2026-10-15T13:50:00-07:00' },
      created: '2026-09-20T09:05:00Z',
      updated: '2026-09-20T09:05:00Z',
      recurringEventId: 'evt-math142-disc-master',
    },

    // Legitimate unique non-duplicate events (must be spared by Duplicates-Only!)
    {
      id: 'evt-midterm-week',
      status: 'confirmed',
      summary: 'Fall Quarter Midterm Exam Window',
      start: { date: '2026-10-26' },
      end: { date: '2026-10-31' },
      created: '2026-09-15T00:00:00Z',
      updated: '2026-09-15T00:00:00Z',
    },
    {
      id: 'evt-dragonboat',
      status: 'confirmed',
      summary: 'UCLA Dragon Boat Water Practice',
      location: 'Mother’s Beach, Marina del Rey',
      start: { dateTime: '2026-10-17T07:30:00-07:00' },
      end: { dateTime: '2026-10-17T10:00:00-07:00' },
      created: '2026-09-25T16:00:00Z',
      updated: '2026-09-25T16:00:00Z',
    },
    {
      id: 'evt-office-hours',
      status: 'confirmed',
      summary: 'Office Hours — CS 35L Project Review',
      location: 'Eng VI 289',
      start: { dateTime: '2026-10-16T14:00:00-07:00' },
      end: { dateTime: '2026-10-16T15:00:00-07:00' },
      created: '2026-10-01T12:00:00Z',
      updated: '2026-10-01T12:00:00Z',
    },
  ];
}
