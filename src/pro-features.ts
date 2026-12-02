import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'large-vault-scans',
		line: 'Scan up to 5,000 meeting notes across your vault instead of the 120-meeting free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.plugin.settings.maxMeetings > FREE_MAX_MEETINGS && !isPro()) { proNotice(LARGE_MEETING_SCAN_PRO_LEAD); }',
		},
	},
	{
		id: 'weekly-digest-rollup',
		line: 'Group meetings, decisions, completed tasks, and overdue actions into batch ISO-week digests.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showWeeklyDigest && !isPro()) { proNotice(WEEKLY_DIGEST_PRO_LEAD); }',
		},
	},
	{
		id: 'vault-digest-export',
		line: 'Write batch weekly Markdown digests, RFC-4180 action CSV logs, and .base follow-up queues into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(DIGEST_EXPORT_PRO_LEAD); return; }',
		},
	},
];
