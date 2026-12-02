export const FREE_MAX_MEETINGS = 120;
export const PRO_MAX_MEETINGS = 5000;

export type ActionStatus = 'done' | 'overdue' | 'due-soon' | 'open';
export type ActionPriority = 'high' | 'medium' | 'low';

export interface MeetingNoteInput {
	path: string;
	title: string;
	folder: string;
	tags: string[];
	properties: Record<string, unknown>;
	body: string;
}

export interface ExtractedDecision {
	meetingPath: string;
	meetingTitle: string;
	dateIso: string;
	project: string;
	owner: string;
	statement: string;
}

export interface ExtractedActionItem {
	id: string;
	meetingPath: string;
	meetingTitle: string;
	meetingDateIso: string;
	project: string;
	owner: string;
	task: string;
	dueDateIso: string;
	completed: boolean;
	status: ActionStatus;
	daysUntilDue: number | null;
	priority: ActionPriority;
}

export interface ParsedMeetingNote {
	path: string;
	title: string;
	dateIso: string;
	isoWeek: string;
	project: string;
	attendees: string[];
	decisions: ExtractedDecision[];
	actions: ExtractedActionItem[];
	openQuestions: string[];
}

export interface OwnerWorkloadRow {
	owner: string;
	totalActions: number;
	openActions: number;
	overdueActions: number;
	dueSoonActions: number;
	completedActions: number;
	completionRatePct: number;
}

export interface WeeklyDigestRow {
	isoWeek: string;
	meetingCount: number;
	decisionCount: number;
	totalActions: number;
	completedActions: number;
	overdueActions: number;
	completionRatePct: number;
	meetingTitles: string[];
}

export interface MeetingMinutesOptions {
	records: MeetingNoteInput[];
	scopeFolder?: string;
	scopeTag?: string;
	defaultOwner?: string;
	dueSoonDays?: number;
	referenceDateIso?: string;
	maxMeetings?: number;
	isPro?: boolean;
}

export interface MeetingMinutesReport {
	referenceDateIso: string;
	totalMatchingMeetings: number;
	scannedMeetings: number;
	truncatedByFreeCap: boolean;
	totalDecisions: number;
	totalActions: number;
	openActions: number;
	overdueActions: number;
	dueSoonActions: number;
	completedActions: number;
	completionRatePct: number;
	meetings: ParsedMeetingNote[];
	decisions: ExtractedDecision[];
	actions: ExtractedActionItem[];
	ownerWorkloads: OwnerWorkloadRow[];
	weeklyDigests: WeeklyDigestRow[];
	basesFollowUpYaml: string;
	markdownSummary: string;
	weeklyDigestMarkdown: string;
	actionsCsvContent: string;
}

function asText(raw: unknown, fallback = ''): string {
	if (typeof raw === 'string') return raw;
	if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
	return fallback;
}

export function normalizeIsoDate(raw: unknown): string {
	if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
		return raw.toISOString().slice(0, 10);
	}
	if (typeof raw !== 'string') return '';
	const match = raw.trim().match(/(\d{4})-(\d{2})-(\d{2})/);
	if (!match?.[1] || !match[2] || !match[3]) return '';
	const y = Number(match[1]);
	const m = Number(match[2]);
	const d = Number(match[3]);
	if (m < 1 || m > 12 || d < 1 || d > 31) return '';
	const dt = new Date(Date.UTC(y, m - 1, d));
	if (
		dt.getUTCFullYear() !== y ||
		dt.getUTCMonth() !== m - 1 ||
		dt.getUTCDate() !== d
	) {
		return '';
	}
	return `${match[1]}-${match[2]}-${match[3]}`;
}

export function diffIsoDays(fromIso: string, toIso: string): number {
	const a = Date.parse(`${fromIso}T00:00:00Z`);
	const b = Date.parse(`${toIso}T00:00:00Z`);
	if (Number.isNaN(a) || Number.isNaN(b)) return 0;
	return Math.round((b - a) / 86_400_000);
}

export function getIsoWeekKey(dateIso: string): string {
	const norm = normalizeIsoDate(dateIso);
	if (!norm) return 'Unscheduled';
	const [yStr, mStr, dStr] = norm.split('-');
	const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1, Number(dStr)));
	const dayNum = dt.getUTCDay() || 7;
	dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
	const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
	const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
	return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function escapeCsvCell(value: string | number | boolean): string {
	const str = String(value);
	if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

function extractOwner(text: string, defaultOwner: string): { owner: string; cleaned: string } {
	let cleaned = text;
	const ownerField = cleaned.match(/\bowner\s*::?\s*(@?[\w.-]+|\[\[[^\]]+\]\])/i);
	if (ownerField?.[1]) {
		const rawOwner = ownerField[1].replace(/^\[\[|\]\]$/g, '').replace(/^@/, '').trim();
		cleaned = cleaned.replace(ownerField[0], '').trim();
		return { owner: rawOwner || defaultOwner, cleaned };
	}
	const atMention = cleaned.match(/(?:^|\s)@([A-Za-z][A-Za-z0-9._-]*)/);
	if (atMention?.[1]) {
		cleaned = cleaned.replace(atMention[0], ' ').trim();
		return { owner: atMention[1], cleaned };
	}
	const wikiPerson = cleaned.match(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/);
	if (wikiPerson?.[1]) {
		return { owner: wikiPerson[1].trim(), cleaned };
	}
	return { owner: defaultOwner, cleaned };
}

function extractDueDate(text: string): { dueDateIso: string; cleaned: string } {
	let cleaned = text;
	const dueMatch = cleaned.match(/\b(?:due|by)\s*::?\s*(\d{4}-\d{2}-\d{2})/i);
	if (dueMatch?.[1]) {
		const iso = normalizeIsoDate(dueMatch[1]);
		if (iso) {
			cleaned = cleaned.replace(dueMatch[0], '').trim();
			return { dueDateIso: iso, cleaned };
		}
	}
	const emojiDue = cleaned.match(/📅\s*(\d{4}-\d{2}-\d{2})/);
	if (emojiDue?.[1]) {
		const iso = normalizeIsoDate(emojiDue[1]);
		if (iso) {
			cleaned = cleaned.replace(emojiDue[0], '').trim();
			return { dueDateIso: iso, cleaned };
		}
	}
	return { dueDateIso: '', cleaned };
}

function extractPriority(text: string): { priority: ActionPriority; cleaned: string } {
	let cleaned = text;
	if (/\b(?:P0|P1|HIGH|URGENT)\b/i.test(cleaned)) {
		cleaned = cleaned.replace(/\b(?:P0|P1|HIGH|URGENT)\b/gi, '').trim();
		return { priority: 'high', cleaned };
	}
	if (/\b(?:P3|LOW)\b/i.test(cleaned)) {
		cleaned = cleaned.replace(/\b(?:P3|LOW)\b/gi, '').trim();
		return { priority: 'low', cleaned };
	}
	if (/\b(?:P2|MEDIUM)\b/i.test(cleaned)) {
		cleaned = cleaned.replace(/\b(?:P2|MEDIUM)\b/gi, '').trim();
		return { priority: 'medium', cleaned };
	}
	return { priority: 'medium', cleaned };
}

function normalizeWhitespace(s: string): string {
	return s.replace(/\s{2,}/g, ' ').replace(/^[-–—:|\s]+|[-–—:|\s]+$/g, '').trim();
}

function stripFrontmatter(body: string): string {
	if (!body.startsWith('---')) return body;
	const endIdx = body.indexOf('\n---', 3);
	if (endIdx < 0) return body;
	return body.slice(endIdx + 4);
}

export function classifyActionStatus(
	completed: boolean,
	dueDateIso: string,
	referenceDateIso: string,
	dueSoonDays: number,
): { status: ActionStatus; daysUntilDue: number | null } {
	if (completed) {
		return {
			status: 'done',
			daysUntilDue: dueDateIso ? diffIsoDays(referenceDateIso, dueDateIso) : null,
		};
	}
	if (!dueDateIso) {
		return { status: 'open', daysUntilDue: null };
	}
	const delta = diffIsoDays(referenceDateIso, dueDateIso);
	if (delta < 0) return { status: 'overdue', daysUntilDue: delta };
	if (delta <= dueSoonDays) return { status: 'due-soon', daysUntilDue: delta };
	return { status: 'open', daysUntilDue: delta };
}

export function parseMeetingNote(
	input: MeetingNoteInput,
	referenceDateIso: string,
	dueSoonDays = 3,
	defaultOwner = 'Unassigned',
): ParsedMeetingNote {
	const dateIso =
		normalizeIsoDate(input.properties.date) ||
		normalizeIsoDate(input.title) ||
		referenceDateIso;
	const isoWeek = getIsoWeekKey(dateIso);
	const project = asText(input.properties.project, 'General').trim() || 'General';

	const attendeesSet = new Set<string>();
	const fmAttendees = input.properties.attendees;
	if (Array.isArray(fmAttendees)) {
		for (const a of fmAttendees) {
			const clean = asText(a).replace(/^\[\[|\]\]$/g, '').replace(/^@/, '').trim();
			if (clean) attendeesSet.add(clean);
		}
	} else if (typeof fmAttendees === 'string') {
		for (const a of fmAttendees.split(',')) {
			const clean = a.trim().replace(/^\[\[|\]\]$/g, '').replace(/^@/, '').trim();
			if (clean) attendeesSet.add(clean);
		}
	}

	const decisions: ExtractedDecision[] = [];
	const actions: ExtractedActionItem[] = [];
	const openQuestions: string[] = [];

	const content = stripFrontmatter(input.body);
	let currentSection: 'general' | 'decisions' | 'actions' | 'questions' = 'general';
	let actionSeq = 0;

	for (const rawLine of content.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;

		const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
		if (headingMatch?.[1]) {
			const h = headingMatch[1].toLowerCase();
			if (h.includes('decision')) currentSection = 'decisions';
			else if (h.includes('action') || h.includes('follow-up') || h.includes('next step') || h.includes('todo')) {
				currentSection = 'actions';
			} else if (h.includes('question') || h.includes('risk') || h.includes('open issue')) {
				currentSection = 'questions';
			} else {
				currentSection = 'general';
			}
			continue;
		}

		const attendeesLine = line.match(/^attendees?\s*:\s*(.+)$/i);
		if (attendeesLine?.[1]) {
			for (const part of attendeesLine[1].split(/[,;]/)) {
				const clean = part.trim().replace(/^\[\[|\]\]$/g, '').replace(/^@/, '').trim();
				if (clean) attendeesSet.add(clean);
			}
			continue;
		}

		const decisionPrefix = line.match(/^(?:[-*]\s+)?(?:DECISION|AGREED|RESOLVED)\s*[:|-]\s*(.+)$/i);
		if (decisionPrefix?.[1]) {
			const { owner, cleaned } = extractOwner(decisionPrefix[1], defaultOwner);
			const statement = normalizeWhitespace(cleaned);
			if (statement) {
				decisions.push({
					meetingPath: input.path,
					meetingTitle: input.title,
					dateIso,
					project,
					owner,
					statement,
				});
			}
			continue;
		}

		const checkboxMatch = line.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
		const actionPrefix = line.match(/^(?:[-*]\s+)?(?:ACTION|TODO|FOLLOW-UP)\s*[:|-]\s*(.+)$/i);
		if (checkboxMatch?.[2] || actionPrefix?.[1]) {
			const completed = checkboxMatch ? checkboxMatch[1]?.toLowerCase() === 'x' : false;
			const rawTask = checkboxMatch?.[2] ?? actionPrefix?.[1] ?? '';
			const { dueDateIso, cleaned: c1 } = extractDueDate(rawTask);
			const { priority, cleaned: c2 } = extractPriority(c1);
			const { owner, cleaned: c3 } = extractOwner(c2, defaultOwner);
			const task = normalizeWhitespace(c3);
			if (task) {
				actionSeq += 1;
				const { status, daysUntilDue } = classifyActionStatus(
					completed,
					dueDateIso,
					referenceDateIso,
					dueSoonDays,
				);
				if (owner !== defaultOwner) attendeesSet.add(owner);
				actions.push({
					id: `${input.title}#A${actionSeq}`,
					meetingPath: input.path,
					meetingTitle: input.title,
					meetingDateIso: dateIso,
					project,
					owner,
					task,
					dueDateIso,
					completed,
					status,
					daysUntilDue,
					priority,
				});
			}
			continue;
		}

		const questionPrefix = line.match(/^(?:[-*]\s+)?(?:QUESTION|RISK|OPEN)\s*[:|-]\s*(.+)$/i);
		if (questionPrefix?.[1]) {
			const q = normalizeWhitespace(questionPrefix[1]);
			if (q) openQuestions.push(q);
			continue;
		}

		const bulletMatch = line.match(/^[-*]\s+(.+)$/);
		if (bulletMatch?.[1]) {
			const itemText = bulletMatch[1].trim();
			if (currentSection === 'decisions') {
				const { owner, cleaned } = extractOwner(itemText, defaultOwner);
				const statement = normalizeWhitespace(cleaned);
				if (statement) {
					decisions.push({
						meetingPath: input.path,
						meetingTitle: input.title,
						dateIso,
						project,
						owner,
						statement,
					});
				}
			} else if (currentSection === 'actions') {
				const { dueDateIso, cleaned: c1 } = extractDueDate(itemText);
				const { priority, cleaned: c2 } = extractPriority(c1);
				const { owner, cleaned: c3 } = extractOwner(c2, defaultOwner);
				const task = normalizeWhitespace(c3);
				if (task) {
					actionSeq += 1;
					const { status, daysUntilDue } = classifyActionStatus(
						false,
						dueDateIso,
						referenceDateIso,
						dueSoonDays,
					);
					if (owner !== defaultOwner) attendeesSet.add(owner);
					actions.push({
						id: `${input.title}#A${actionSeq}`,
						meetingPath: input.path,
						meetingTitle: input.title,
						meetingDateIso: dateIso,
						project,
						owner,
						task,
						dueDateIso,
						completed: false,
						status,
						daysUntilDue,
						priority,
					});
				}
			} else if (currentSection === 'questions') {
				openQuestions.push(normalizeWhitespace(itemText));
			}
		}
	}

	return {
		path: input.path,
		title: input.title,
		dateIso,
		isoWeek,
		project,
		attendees: [...attendeesSet].sort(),
		decisions,
		actions,
		openQuestions,
	};
}

export function formatStructuredMinutesMarkdown(parsed: ParsedMeetingNote): string {
	const openCount = parsed.actions.filter((a) => !a.completed).length;
	const lines: string[] = [
		`## Structured minutes (${parsed.dateIso})`,
		'',
		`- Project: ${parsed.project}`,
		`- Week: ${parsed.isoWeek}`,
		`- Attendees: ${parsed.attendees.length > 0 ? parsed.attendees.join(', ') : 'Not listed'}`,
		`- Decisions logged: ${parsed.decisions.length}`,
		`- Open actions: ${openCount} of ${parsed.actions.length}`,
		'',
		'### Key decisions',
		'',
	];

	if (parsed.decisions.length === 0) {
		lines.push('No decisions recorded.');
	} else {
		lines.push('| Decision | Owner | Date |');
		lines.push('| --- | --- | --- |');
		for (const d of parsed.decisions) {
			lines.push(`| ${d.statement} | ${d.owner} | ${d.dateIso} |`);
		}
	}

	lines.push('', '### Owner action table', '');
	if (parsed.actions.length === 0) {
		lines.push('No action items recorded.');
	} else {
		lines.push('| Owner | Action | Due | Priority | Status |');
		lines.push('| --- | --- | --- | --- | --- |');
		for (const a of parsed.actions) {
			lines.push(
				`| ${a.owner} | ${a.task} | ${a.dueDateIso || 'TBD'} | ${a.priority} | ${a.status} |`,
			);
		}
	}

	if (parsed.openQuestions.length > 0) {
		lines.push('', '### Open questions and risks', '');
		for (const q of parsed.openQuestions) {
			lines.push(`- ${q}`);
		}
	}

	return lines.join('\n');
}

export function generateBasesFollowUpQueueYaml(scopeFolder = 'Meetings', scopeTag = 'meeting'): string {
	const folderClause = scopeFolder.trim()
		? `    - file.inFolder("${scopeFolder.trim().replace(/^\/+|\/+$/g, '')}")`
		: null;
	const tagClause = scopeTag.trim()
		? `    - file.hasTag("${scopeTag.trim().replace(/^#/, '')}")`
		: null;
	const filters = [folderClause, tagClause].filter((x): x is string => x !== null);
	if (filters.length === 0) {
		filters.push('    - file.hasTag("meeting")');
	}
	return [
		'filters:',
		'  and:',
		...filters,
		'properties:',
		'  date:',
		'    displayName: Meeting Date',
		'  project:',
		'    displayName: Project',
		'  action_owner:',
		'    displayName: Owner',
		'  next_due:',
		'    displayName: Next Due',
		'  open_actions:',
		'    displayName: Open Actions',
		'views:',
		'  - type: table',
		'    name: Open Follow-Up Queue',
		'    order:',
		'      - file.name',
		'      - project',
		'      - action_owner',
		'      - next_due',
		'      - open_actions',
		'    sort:',
		'      - property: next_due',
		'        direction: ASC',
		'',
	].join('\n');
}

export function buildMeetingMinutesReport(options: MeetingMinutesOptions): MeetingMinutesReport {
	const referenceDateIso =
		normalizeIsoDate(options.referenceDateIso) || new Date().toISOString().slice(0, 10);
	const dueSoonDays = Math.max(1, Math.min(30, Math.round(options.dueSoonDays ?? 3)));
	const defaultOwner = (options.defaultOwner ?? 'Unassigned').trim() || 'Unassigned';
	const isPro = Boolean(options.isPro);
	const requestedMax = Math.max(
		1,
		Math.min(
			PRO_MAX_MEETINGS,
			Math.round(options.maxMeetings ?? (isPro ? PRO_MAX_MEETINGS : FREE_MAX_MEETINGS)),
		),
	);
	const effectiveLimit = isPro ? requestedMax : Math.min(requestedMax, FREE_MAX_MEETINGS);

	const folderFilter = (options.scopeFolder ?? '').trim().replace(/^\/+|\/+$/g, '');
	const tagFilter = (options.scopeTag ?? '').trim().replace(/^#/, '').toLowerCase();

	const matching: MeetingNoteInput[] = [];
	for (const rec of options.records) {
		if (folderFilter) {
			const normFolder = rec.folder.replace(/^\/+|\/+$/g, '');
			if (normFolder !== folderFilter && !normFolder.startsWith(`${folderFilter}/`)) {
				continue;
			}
		}
		if (tagFilter) {
			const hasTag = rec.tags.some((t) => t.replace(/^#/, '').toLowerCase() === tagFilter);
			if (!hasTag) continue;
		}
		matching.push(rec);
	}

	const totalMatchingMeetings = matching.length;
	const truncatedByFreeCap = !isPro && totalMatchingMeetings > effectiveLimit;
	const sliced = matching.slice(0, effectiveLimit);

	const meetings = sliced
		.map((rec) => parseMeetingNote(rec, referenceDateIso, dueSoonDays, defaultOwner))
		.sort((a, b) => b.dateIso.localeCompare(a.dateIso) || a.title.localeCompare(b.title));

	const decisions: ExtractedDecision[] = [];
	const actions: ExtractedActionItem[] = [];
	const ownerMap = new Map<
		string,
		{ total: number; open: number; overdue: number; dueSoon: number; completed: number }
	>();
	const weekMap = new Map<
		string,
		{ meetings: number; decisions: number; total: number; completed: number; overdue: number; titles: string[] }
	>();

	for (const m of meetings) {
		decisions.push(...m.decisions);
		actions.push(...m.actions);

		const w = weekMap.get(m.isoWeek) ?? {
			meetings: 0,
			decisions: 0,
			total: 0,
			completed: 0,
			overdue: 0,
			titles: [],
		};
		w.meetings += 1;
		w.decisions += m.decisions.length;
		w.titles.push(m.title);

		for (const a of m.actions) {
			w.total += 1;
			if (a.completed) w.completed += 1;
			if (a.status === 'overdue') w.overdue += 1;

			const o = ownerMap.get(a.owner) ?? {
				total: 0,
				open: 0,
				overdue: 0,
				dueSoon: 0,
				completed: 0,
			};
			o.total += 1;
			if (a.completed) {
				o.completed += 1;
			} else {
				o.open += 1;
				if (a.status === 'overdue') o.overdue += 1;
				if (a.status === 'due-soon') o.dueSoon += 1;
			}
			ownerMap.set(a.owner, o);
		}
		weekMap.set(m.isoWeek, w);
	}

	const statusRank: Record<ActionStatus, number> = {
		overdue: 0,
		'due-soon': 1,
		open: 2,
		done: 3,
	};
	actions.sort(
		(a, b) =>
			statusRank[a.status] - statusRank[b.status] ||
			(a.dueDateIso || '9999-99-99').localeCompare(b.dueDateIso || '9999-99-99') ||
			a.owner.localeCompare(b.owner),
	);

	const ownerWorkloads: OwnerWorkloadRow[] = [...ownerMap.entries()]
		.map(([owner, o]) => ({
			owner,
			totalActions: o.total,
			openActions: o.open,
			overdueActions: o.overdue,
			dueSoonActions: o.dueSoon,
			completedActions: o.completed,
			completionRatePct: o.total > 0 ? Math.round((o.completed / o.total) * 1000) / 10 : 0,
		}))
		.sort(
			(a, b) =>
				b.overdueActions - a.overdueActions ||
				b.openActions - a.openActions ||
				a.owner.localeCompare(b.owner),
		);

	const weeklyDigests: WeeklyDigestRow[] = [...weekMap.entries()]
		.map(([isoWeek, w]) => ({
			isoWeek,
			meetingCount: w.meetings,
			decisionCount: w.decisions,
			totalActions: w.total,
			completedActions: w.completed,
			overdueActions: w.overdue,
			completionRatePct: w.total > 0 ? Math.round((w.completed / w.total) * 1000) / 10 : 0,
			meetingTitles: w.titles,
		}))
		.sort((a, b) => b.isoWeek.localeCompare(a.isoWeek));

	const totalActions = actions.length;
	const completedActions = actions.filter((a) => a.completed).length;
	const openActions = totalActions - completedActions;
	const overdueActions = actions.filter((a) => a.status === 'overdue').length;
	const dueSoonActions = actions.filter((a) => a.status === 'due-soon').length;
	const completionRatePct =
		totalActions > 0 ? Math.round((completedActions / totalActions) * 1000) / 10 : 0;

	const basesFollowUpYaml = generateBasesFollowUpQueueYaml(
		options.scopeFolder || 'Meetings',
		options.scopeTag || 'meeting',
	);

	const mdLines: string[] = [
		`# Meeting minutes and action tracker (${referenceDateIso})`,
		'',
		`- Meetings scanned: ${meetings.length}`,
		`- Decisions logged: ${decisions.length}`,
		`- Open actions: ${openActions} (${overdueActions} overdue, ${dueSoonActions} due soon)`,
		`- Completion rate: ${completionRatePct.toFixed(1)}%`,
		'',
		'## Owner action table',
		'',
		'| Owner | Task | Meeting | Due | Priority | Status |',
		'| --- | --- | --- | --- | --- | --- |',
	];
	for (const a of actions) {
		mdLines.push(
			`| ${a.owner} | ${a.task} | ${a.meetingTitle} | ${a.dueDateIso || 'TBD'} | ${a.priority} | ${a.status} |`,
		);
	}

	const digestLines: string[] = [
		`# Batch weekly meeting digest (${referenceDateIso})`,
		'',
		'| Week | Meetings | Decisions | Total Actions | Completed | Overdue | Completion |',
		'| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
	];
	for (const w of weeklyDigests) {
		digestLines.push(
			`| ${w.isoWeek} | ${w.meetingCount} | ${w.decisionCount} | ${w.totalActions} | ${w.completedActions} | ${w.overdueActions} | ${w.completionRatePct.toFixed(1)}% |`,
		);
	}

	const csvHeader = [
		'id',
		'meeting_date',
		'meeting_title',
		'project',
		'owner',
		'task',
		'due_date',
		'priority',
		'status',
		'completed',
		'path',
	].join(',');
	const csvRows = actions.map((a) =>
		[
			escapeCsvCell(a.id),
			escapeCsvCell(a.meetingDateIso),
			escapeCsvCell(a.meetingTitle),
			escapeCsvCell(a.project),
			escapeCsvCell(a.owner),
			escapeCsvCell(a.task),
			escapeCsvCell(a.dueDateIso),
			escapeCsvCell(a.priority),
			escapeCsvCell(a.status),
			escapeCsvCell(a.completed ? 'yes' : 'no'),
			escapeCsvCell(a.meetingPath),
		].join(','),
	);

	return {
		referenceDateIso,
		totalMatchingMeetings,
		scannedMeetings: meetings.length,
		truncatedByFreeCap,
		totalDecisions: decisions.length,
		totalActions,
		openActions,
		overdueActions,
		dueSoonActions,
		completedActions,
		completionRatePct,
		meetings,
		decisions,
		actions,
		ownerWorkloads,
		weeklyDigests,
		basesFollowUpYaml,
		markdownSummary: mdLines.join('\n'),
		weeklyDigestMarkdown: digestLines.join('\n'),
		actionsCsvContent: [csvHeader, ...csvRows].join('\n'),
	};
}
