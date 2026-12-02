import { describe, expect, it } from 'vitest';
import { App } from 'obsidian';
import VaultMeetingMinutesAiPlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL } from '../src/pro';
import manifest from '../manifest.json';

describe('VaultMeetingMinutesAiPlugin lifecycle', () => {
	it('normalizes settings safely within bounds', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		const normalized = normalizeSettings({
			scopeFolder: '  Team/Meetings  ',
			scopeTag: '#standup',
			defaultOwner: '  Ops  ',
			dueSoonDays: 45,
			maxMeetings: 99999,
			exportFolder: '  Digests/Weekly  ',
		});
		expect(normalized.scopeFolder).toBe('Team/Meetings');
		expect(normalized.scopeTag).toBe('standup');
		expect(normalized.defaultOwner).toBe('Ops');
		expect(normalized.dueSoonDays).toBe(30);
		expect(normalized.maxMeetings).toBe(5000);
		expect(normalized.exportFolder).toBe('Digests/Weekly');
	});

	it('loads and unloads cleanly with Free Pro state', async () => {
		const app = new App();
		const plugin = new VaultMeetingMinutesAiPlugin(app, manifest);
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		expect(isPro()).toBe(false);
		expect(plugin.settings.scopeTag).toBe('meeting');
		plugin.onunload();
		expect(plugin.pro).toBeNull();
		expect(plugin.openModals.size).toBe(0);
	});

	it('evaluates an empty vault without throwing', async () => {
		const app = new App();
		const plugin = new VaultMeetingMinutesAiPlugin(app, manifest);
		await plugin.onload();
		const report = await plugin.evaluateCurrentVault();
		expect(report.scannedMeetings).toBe(0);
		expect(report.totalActions).toBe(0);
		plugin.onunload();
	});

	it('exposes the live GitHub Sponsors native tier URLs', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
	});
});
