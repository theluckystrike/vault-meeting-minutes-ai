import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildMeetingMinutesReport, type MeetingNoteInput } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_MEETINGS: MeetingNoteInput[] = [
	{
		path: 'Meetings/2026-12-01-Product-Sync.md',
		title: '2026-12-01 Product Sync',
		folder: 'Meetings',
		tags: ['meeting'],
		properties: { date: '2026-12-01', project: 'Core', attendees: ['Alice', 'Bob'] },
		body: [
			'DECISION: Ship v1.0.0 with local-only parsing @Alice',
			'- [ ] Publish release notes @Bob due: 2026-12-03 P1',
			'- [x] Finalize QA checklist @Alice due: 2026-12-01',
		].join('\n'),
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'large-vault-scans': (el) => {
		demoText(
			el,
			'Index multi-year meeting archives across teams and projects.',
			'Free limit: 120 meetings | Pro limit: 5,000 meetings',
		);
	},
	'weekly-digest-rollup': (el) => {
		const report = buildMeetingMinutesReport({
			records: SAMPLE_MEETINGS,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		const lines = report.weeklyDigests.map(
			(w) =>
				`${w.isoWeek}: meetings=${w.meetingCount} decisions=${w.decisionCount} done=${w.completedActions}/${w.totalActions} (${w.completionRatePct}%)`,
		);
		demoText(el, 'ISO-week batch digest rollup.', lines.join('\n'));
	},
	'vault-digest-export': (el) => {
		const report = buildMeetingMinutesReport({
			records: SAMPLE_MEETINGS,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		demoText(el, 'RFC-4180 action-item CSV ready for vault export.', report.actionsCsvContent);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
