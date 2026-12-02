import { describe, expect, it } from 'vitest';
import {
	buildMeetingMinutesReport,
	classifyActionStatus,
	diffIsoDays,
	escapeCsvCell,
	formatStructuredMinutesMarkdown,
	FREE_MAX_MEETINGS,
	generateBasesFollowUpQueueYaml,
	getIsoWeekKey,
	normalizeIsoDate,
	parseMeetingNote,
	type MeetingNoteInput,
} from '../src/engine';

function makeMeeting(
	id: string,
	body: string,
	props: Record<string, unknown> = {},
	folder = 'Meetings',
	tags: string[] = ['meeting'],
): MeetingNoteInput {
	return {
		path: `${folder}/${id}.md`,
		title: id,
		folder,
		tags,
		properties: props,
		body,
	};
}

describe('Vault Meeting Minutes AI golden spec vectors', () => {
	it('Golden Vector 1: extracts decisions, owner actions, due dates, priorities, and overdue alerts', () => {
		const rec = makeMeeting(
			'2026-12-01-Core-Sync',
			`---
date: 2026-12-01
project: Core
attendees:
  - Alice
  - Bob
---
# Product Sync

DECISION: Keep meeting parsing 100% local @Alice
- [ ] Ship release notes @Bob due: 2026-11-30 P1
- [ ] Prepare QA matrix @Alice due: 2026-12-04 P2
- [x] Verify CI checks @Bob due: 2026-12-01
QUESTION: Should weekly digests include archived folders?
`,
			{ date: '2026-12-01', project: 'Core', attendees: ['Alice', 'Bob'] },
		);
		const report = buildMeetingMinutesReport({
			records: [rec],
			referenceDateIso: '2026-12-02',
			dueSoonDays: 3,
		});
		expect(report.totalDecisions).toBe(1);
		expect(report.totalActions).toBe(3);
		expect(report.openActions).toBe(2);
		expect(report.overdueActions).toBe(1);
		expect(report.dueSoonActions).toBe(1);
		expect(report.completedActions).toBe(1);
		expect(report.actions[0].status).toBe('overdue');
		expect(report.actions[0].priority).toBe('high');
		expect(report.meetings[0].openQuestions).toHaveLength(1);
	});

	it('Golden Vector 2: section-based extraction under Decisions and Action Items headings', () => {
		const rec = makeMeeting(
			'2026-12-02-Design-Review',
			`## Decisions
- Adopt dark-first contrast tokens @Clara

## Action Items
- Update modal spacing @Dan due: 2026-12-05
- Review icon alignment owner::Eve due: 2026-12-10 P3

## Open Questions
- Do we support mobile drawer sheets?
`,
			{ date: '2026-12-02', project: 'Design' },
		);
		const parsed = parseMeetingNote(rec, '2026-12-02', 3, 'Unassigned');
		expect(parsed.decisions).toHaveLength(1);
		expect(parsed.decisions[0].owner).toBe('Clara');
		expect(parsed.actions).toHaveLength(2);
		expect(parsed.actions[0].owner).toBe('Dan');
		expect(parsed.actions[0].status).toBe('due-soon');
		expect(parsed.actions[1].owner).toBe('Eve');
		expect(parsed.actions[1].priority).toBe('low');
		expect(parsed.openQuestions).toEqual(['Do we support mobile drawer sheets?']);
	});

	it('Golden Vector 3: Obsidian Bases follow-up queue YAML generation and folder/tag scoping', () => {
		const yaml = generateBasesFollowUpQueueYaml('Team/Meetings', 'standup');
		expect(yaml).toContain('file.inFolder("Team/Meetings")');
		expect(yaml).toContain('file.hasTag("standup")');
		expect(yaml).toContain('name: Open Follow-Up Queue');
		expect(yaml).toContain('property: next_due');
	});

	it('Golden Vector 4: Free 120-meeting cap vs Pro 5,000-meeting scan', () => {
		const records: MeetingNoteInput[] = Array.from({ length: 135 }, (_, i) =>
			makeMeeting(
				`2026-12-01-Sync-${i + 1}`,
				'- [ ] Follow up @Alice due: 2026-12-05',
				{ date: '2026-12-01', project: 'Ops' },
			),
		);
		const freeReport = buildMeetingMinutesReport({
			records,
			referenceDateIso: '2026-12-02',
			isPro: false,
		});
		const proReport = buildMeetingMinutesReport({
			records,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		expect(freeReport.scannedMeetings).toBe(FREE_MAX_MEETINGS);
		expect(freeReport.totalMatchingMeetings).toBe(135);
		expect(freeReport.truncatedByFreeCap).toBe(true);
		expect(proReport.scannedMeetings).toBe(135);
		expect(proReport.truncatedByFreeCap).toBe(false);
	});

	it('Golden Vector 5: Pro ISO-week batch digest rollup and RFC-4180 CSV escaping', () => {
		const records: MeetingNoteInput[] = [
			makeMeeting(
				'2026-11-24-Planning',
				'DECISION: Freeze API schema @Alice\n- [x] Document "v1", endpoints @Alice due: 2026-11-26',
				{ date: '2026-11-24', project: 'API' },
			),
			makeMeeting(
				'2026-12-01-Launch',
				'DECISION: Open beta @Bob\n- [ ] Publish blog, press kit @Bob due: 2026-11-30',
				{ date: '2026-12-01', project: 'Launch' },
			),
		];
		const report = buildMeetingMinutesReport({
			records,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		expect(report.weeklyDigests.map((w) => w.isoWeek)).toEqual(['2026-W49', '2026-W48']);
		expect(report.weeklyDigests[0].overdueActions).toBe(1);
		expect(report.weeklyDigests[1].completedActions).toBe(1);
		expect(report.actionsCsvContent).toContain('"Document ""v1"", endpoints"');
		expect(report.actionsCsvContent).toContain('"Publish blog, press kit"');
		expect(report.weeklyDigestMarkdown).toContain('| 2026-W49 |');
	});
});

describe('Vault Meeting Minutes AI unit tests', () => {
	it('normalizes ISO dates embedded in strings and rejects invalid dates', () => {
		expect(normalizeIsoDate('2026-12-02-Standup')).toBe('2026-12-02');
		expect(normalizeIsoDate('2026-02-30')).toBe('');
		expect(normalizeIsoDate(null)).toBe('');
		expect(normalizeIsoDate(new Date('2026-07-04T00:00:00Z'))).toBe('2026-07-04');
	});

	it('computes ISO week keys accurately', () => {
		expect(getIsoWeekKey('2026-12-01')).toBe('2026-W49');
		expect(getIsoWeekKey('2026-01-01')).toBe('2026-W01');
		expect(getIsoWeekKey('invalid')).toBe('Unscheduled');
	});

	it('computes signed day deltas between dates', () => {
		expect(diffIsoDays('2026-12-02', '2026-12-05')).toBe(3);
		expect(diffIsoDays('2026-12-02', '2026-11-29')).toBe(-3);
	});

	it('classifies done, overdue, due-soon, and open action statuses', () => {
		expect(classifyActionStatus(true, '2026-11-01', '2026-12-02', 3).status).toBe('done');
		expect(classifyActionStatus(false, '2026-12-01', '2026-12-02', 3).status).toBe('overdue');
		expect(classifyActionStatus(false, '2026-12-05', '2026-12-02', 3).status).toBe('due-soon');
		expect(classifyActionStatus(false, '2026-12-12', '2026-12-02', 3).status).toBe('open');
		expect(classifyActionStatus(false, '', '2026-12-02', 3).status).toBe('open');
	});

	it('extracts owners from wikilinks and emoji due dates', () => {
		const rec = makeMeeting(
			'2026-12-02-Retro',
			'- [ ] Send recap to [[Sarah]] 📅 2026-12-04',
			{ date: '2026-12-02' },
		);
		const parsed = parseMeetingNote(rec, '2026-12-02', 3);
		expect(parsed.actions[0].owner).toBe('Sarah');
		expect(parsed.actions[0].dueDateIso).toBe('2026-12-04');
		expect(parsed.actions[0].status).toBe('due-soon');
	});

	it('assigns default owner when no mention is present', () => {
		const rec = makeMeeting('2026-12-02-Note', 'ACTION: Audit logs by: 2026-12-10');
		const parsed = parseMeetingNote(rec, '2026-12-02', 3, 'Team');
		expect(parsed.actions[0].owner).toBe('Team');
		expect(parsed.actions[0].dueDateIso).toBe('2026-12-10');
	});

	it('parses attendees from inline Attendees line and frontmatter string', () => {
		const rec = makeMeeting(
			'2026-12-02-Kickoff',
			'Attendees: @Alice, [[Bob]], Clara\n- [ ] Setup repo @Alice',
			{ attendees: 'Dan, Eve' },
		);
		const parsed = parseMeetingNote(rec, '2026-12-02');
		expect(parsed.attendees).toEqual(['Alice', 'Bob', 'Clara', 'Dan', 'Eve']);
	});

	it('recognizes AGREED and RESOLVED prefixes as decisions', () => {
		const rec = makeMeeting(
			'2026-12-02-Arch',
			'AGREED: Use SQLite locally @Alice\nRESOLVED: Drop legacy sync @Bob',
		);
		const parsed = parseMeetingNote(rec, '2026-12-02');
		expect(parsed.decisions).toHaveLength(2);
		expect(parsed.decisions[0].statement).toBe('Use SQLite locally');
		expect(parsed.decisions[1].owner).toBe('Bob');
	});

	it('recognizes TODO and FOLLOW-UP prefixes as action items', () => {
		const rec = makeMeeting(
			'2026-12-02-Sales',
			'TODO: Send quote @Alice URGENT\nFOLLOW-UP: Check contract @Bob due: 2026-12-09',
		);
		const parsed = parseMeetingNote(rec, '2026-12-02');
		expect(parsed.actions).toHaveLength(2);
		expect(parsed.actions[0].priority).toBe('high');
		expect(parsed.actions[1].dueDateIso).toBe('2026-12-09');
	});

	it('formats structured minutes Markdown with decisions and action tables', () => {
		const rec = makeMeeting(
			'2026-12-02-Sync',
			'DECISION: Ship Friday @Alice\n- [ ] Tag v1.0.0 @Bob due: 2026-12-04\nRISK: Flaky runner',
			{ date: '2026-12-02', project: 'Release' },
		);
		const parsed = parseMeetingNote(rec, '2026-12-02');
		const md = formatStructuredMinutesMarkdown(parsed);
		expect(md).toContain('## Structured minutes (2026-12-02)');
		expect(md).toContain('| Ship Friday | Alice | 2026-12-02 |');
		expect(md).toContain('| Bob | Tag v1.0.0 | 2026-12-04 | medium | due-soon |');
		expect(md).toContain('- Flaky runner');
	});

	it('filters meetings by scopeFolder and scopeTag', () => {
		const records = [
			makeMeeting('M1', '- [ ] Task A @Alice', {}, 'Work/Meetings', ['meeting']),
			makeMeeting('M2', '- [ ] Task B @Bob', {}, 'Personal/Journal', ['meeting']),
			makeMeeting('M3', '- [ ] Task C @Clara', {}, 'Work/Meetings', ['notes']),
		];
		const report = buildMeetingMinutesReport({
			records,
			scopeFolder: 'Work/Meetings',
			scopeTag: 'meeting',
			referenceDateIso: '2026-12-02',
		});
		expect(report.scannedMeetings).toBe(1);
		expect(report.actions[0].task).toBe('Task A');
	});

	it('ranks owner workloads by overdue then open actions', () => {
		const rec = makeMeeting(
			'2026-12-02-AllHands',
			[
				'- [ ] Overdue task @Bob due: 2026-11-28',
				'- [ ] Future task @Alice due: 2026-12-20',
				'- [x] Done task @Alice due: 2026-12-01',
			].join('\n'),
		);
		const report = buildMeetingMinutesReport({
			records: [rec],
			referenceDateIso: '2026-12-02',
		});
		expect(report.ownerWorkloads[0].owner).toBe('Bob');
		expect(report.ownerWorkloads[0].overdueActions).toBe(1);
		expect(report.ownerWorkloads[1].owner).toBe('Alice');
		expect(report.ownerWorkloads[1].completionRatePct).toBe(50);
	});

	it('escapes RFC-4180 CSV special characters cleanly', () => {
		expect(escapeCsvCell('ok')).toBe('ok');
		expect(escapeCsvCell('a, b')).toBe('"a, b"');
		expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
	});

	it('handles an empty vault gracefully with zero counts', () => {
		const report = buildMeetingMinutesReport({
			records: [],
			referenceDateIso: '2026-12-02',
		});
		expect(report.scannedMeetings).toBe(0);
		expect(report.totalDecisions).toBe(0);
		expect(report.totalActions).toBe(0);
		expect(report.completionRatePct).toBe(0);
	});

	it('generates fallback Bases YAML when folder and tag are blank', () => {
		const yaml = generateBasesFollowUpQueueYaml('', '');
		expect(yaml).toContain('file.hasTag("meeting")');
	});

	it('extracts date from note title when frontmatter date is missing', () => {
		const rec = makeMeeting('2026-11-19-Client-Call', 'DECISION: Renew contract @Alice');
		const parsed = parseMeetingNote(rec, '2026-12-02');
		expect(parsed.dateIso).toBe('2026-11-19');
		expect(parsed.isoWeek).toBe('2026-W47');
	});
});
