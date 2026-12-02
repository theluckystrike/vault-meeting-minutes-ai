import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import { FREE_MAX_MEETINGS, PRO_MAX_MEETINGS } from './engine';
import type VaultMeetingMinutesAiPlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface VaultMeetingMinutesSettings {
	scopeFolder: string;
	scopeTag: string;
	defaultOwner: string;
	dueSoonDays: number;
	maxMeetings: number;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: VaultMeetingMinutesSettings = {
	scopeFolder: '',
	scopeTag: 'meeting',
	defaultOwner: 'Unassigned',
	dueSoonDays: 3,
	maxMeetings: FREE_MAX_MEETINGS,
	exportFolder: 'Meeting-Digests',
};

export function normalizeSettings(
	raw: Partial<VaultMeetingMinutesSettings> | null | undefined,
): VaultMeetingMinutesSettings {
	const rawDue = Number(raw?.dueSoonDays);
	const dueSoonDays = Number.isFinite(rawDue)
		? Math.max(1, Math.min(30, Math.round(rawDue)))
		: DEFAULT_SETTINGS.dueSoonDays;
	const rawMax = Number(raw?.maxMeetings);
	const maxMeetings = Number.isFinite(rawMax)
		? Math.max(10, Math.min(PRO_MAX_MEETINGS, Math.round(rawMax)))
		: DEFAULT_SETTINGS.maxMeetings;

	return {
		scopeFolder: (raw?.scopeFolder ?? DEFAULT_SETTINGS.scopeFolder).trim(),
		scopeTag: (raw?.scopeTag ?? DEFAULT_SETTINGS.scopeTag).trim().replace(/^#/, ''),
		defaultOwner: (raw?.defaultOwner ?? DEFAULT_SETTINGS.defaultOwner).trim() || DEFAULT_SETTINGS.defaultOwner,
		dueSoonDays,
		maxMeetings,
		exportFolder: (raw?.exportFolder ?? DEFAULT_SETTINGS.exportFolder).trim() || DEFAULT_SETTINGS.exportFolder,
	};
}

export class VaultMeetingMinutesSettingTab extends PluginSettingTab {
	private plugin: VaultMeetingMinutesAiPlugin;

	constructor(app: App, plugin: VaultMeetingMinutesAiPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				type: 'group',
				name: 'Meeting scope and action rules',
				items: [
					{
						name: 'Scope folder',
						desc: 'Optional vault folder prefix limiting scanned meeting notes.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Meetings' },
					},
					{
						name: 'Scope tag',
						desc: 'Tag without leading hash used to identify meeting notes.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'meeting' },
					},
					{
						name: 'Default owner label',
						desc: 'Fallback owner assigned when an action item has no @owner mention.',
						control: { type: 'text', key: 'defaultOwner', placeholder: 'Unassigned' },
					},
					{
						name: 'Due-soon alert window (days)',
						desc: 'Days ahead to flag upcoming action deadlines.',
						control: { type: 'text', key: 'dueSoonDays', placeholder: '3' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes batch weekly digests, CSVs, and Bases queues.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'Meeting-Digests' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (key === 'dueSoonDays' || key === 'maxMeetings') {
			return typeof val === 'number' ? String(val) : '';
		}
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (typeof value === 'string') {
			if (key === 'scopeFolder') this.plugin.settings.scopeFolder = value;
			else if (key === 'scopeTag') this.plugin.settings.scopeTag = value;
			else if (key === 'defaultOwner') this.plugin.settings.defaultOwner = value;
			else if (key === 'exportFolder') this.plugin.settings.exportFolder = value;
			else if (key === 'dueSoonDays') this.plugin.settings.dueSoonDays = Number(value);
		}
		this.plugin.settings = normalizeSettings(this.plugin.settings);
		await this.plugin.saveSettings();
	}
}
