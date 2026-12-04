import { Modal, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	buildMeetingMinutesReport,
	formatStructuredMinutesMarkdown,
	parseMeetingNote,
	type MeetingMinutesReport,
	type MeetingNoteInput,
} from './engine';
import { renderMeetingMinutesReport, VaultMeetingMinutesModal } from './modal';
import {
	bindPro,
	bindWhatPro,
	DIGEST_EXPORT_PRO_LEAD,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	DEFAULT_SETTINGS,
	normalizeSettings,
	VaultMeetingMinutesSettingTab,
	type VaultMeetingMinutesSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class VaultMeetingMinutesAiPlugin extends Plugin {
	settings: VaultMeetingMinutesSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: VaultMeetingMinutesSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new VaultMeetingMinutesSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('clipboard-list', 'Open meeting minutes tracker', () => {
			this.openTrackerModal();
		});

		this.addCommand({
			id: 'open-meeting-minutes-tracker',
			name: 'Open meeting minutes tracker',
			callback: () => {
				this.openTrackerModal();
			},
		});

		this.addCommand({
			id: 'structure-active-meeting-note',
			name: 'Append structured minutes to active note',
			callback: () => {
				void this.appendStructuredMinutesToActiveNote();
			},
		});

		this.addCommand({
			id: 'copy-bases-followup-queue',
			name: 'Copy Obsidian Bases follow-up queue YAML',
			callback: () => {
				void this.copyBasesFollowUpQueue();
			},
		});

		this.addCommand({
			id: 'export-weekly-meeting-digest',
			name: 'Export batch weekly digest and action CSV to vault',
			callback: () => {
				void this.runAndExportWeeklyDigest();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('meeting-minutes', async (source, el) => {
			const folderMatch = source.match(/^\s*folder\s*:\s*(.+)$/m);
			const tagMatch = source.match(/^\s*tag\s*:\s*(.+)$/m);
			const report = await this.evaluateCurrentVault(
				folderMatch?.[1]?.trim(),
				tagMatch?.[1]?.trim(),
			);
			renderMeetingMinutesReport(el, report);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
	}

	openTrackerModal(): void {
		const modal = new VaultMeetingMinutesModal(this.app, this);
		modal.open();
	}

	async collectMeetingRecords(): Promise<MeetingNoteInput[]> {
		const files = this.app.vault.getMarkdownFiles();
		const records: MeetingNoteInput[] = [];
		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			const rawTags = cache?.tags?.map((t) => t.tag.replace(/^#/, '')) ?? [];
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			const body = await this.app.vault.cachedRead(file);
			records.push({
				path: file.path,
				title: file.basename,
				folder: file.parent?.path ?? '',
				tags: [...new Set([...rawTags, ...fmTags])],
				properties: fm,
				body,
			});
		}
		return records;
	}

	async evaluateCurrentVault(
		folderOverride?: string,
		tagOverride?: string,
	): Promise<MeetingMinutesReport> {
		const records = await this.collectMeetingRecords();
		return buildMeetingMinutesReport({
			records,
			scopeFolder: folderOverride ?? this.settings.scopeFolder,
			scopeTag: tagOverride ?? this.settings.scopeTag,
			defaultOwner: this.settings.defaultOwner,
			dueSoonDays: this.settings.dueSoonDays,
			maxMeetings: this.settings.maxMeetings,
			isPro: isPro(),
		});
	}

	async appendStructuredMinutesToActiveNote(): Promise<void> {
		const active = this.app.workspace.getActiveFile();
		if (!(active instanceof TFile)) {
			new Notice('Open a meeting note first.');
			return;
		}
		const cache = this.app.metadataCache.getFileCache(active);
		const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
		const body = await this.app.vault.read(active);
		const parsed = parseMeetingNote(
			{
				path: active.path,
				title: active.basename,
				folder: active.parent?.path ?? '',
				tags: [],
				properties: fm,
				body,
			},
			new Date().toISOString().slice(0, 10),
			this.settings.dueSoonDays,
			this.settings.defaultOwner,
		);
		const summary = formatStructuredMinutesMarkdown(parsed);
		await this.app.vault.modify(active, `${body.trimEnd()}\n\n${summary}\n`);
		new Notice(
			`Structured ${parsed.decisions.length} decisions and ${parsed.actions.length} actions in ${active.basename}.`,
		);
	}

	async copyBasesFollowUpQueue(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		await navigator.clipboard.writeText(report.basesFollowUpYaml);
		new Notice('Copied Obsidian Bases follow-up queue YAML.');
	}

	async runAndExportWeeklyDigest(): Promise<void> {
		if (!isPro()) {
			proNotice(DIGEST_EXPORT_PRO_LEAD);
			return;
		}
		const report = await this.evaluateCurrentVault();
		const folder = normalizePath(this.settings.exportFolder || 'Meeting-Digests');
		await this.ensureFolder(folder);
		const stamp = report.referenceDateIso;
		const mdPath = normalizePath(`${folder}/weekly-digest-${stamp}.md`);
		const csvPath = normalizePath(`${folder}/meeting-actions-${stamp}.csv`);
		const basePath = normalizePath(`${folder}/Meeting-Follow-Up-Queue.base`);
		await this.writeOrUpdateVaultFile(mdPath, report.weeklyDigestMarkdown);
		await this.writeOrUpdateVaultFile(csvPath, report.actionsCsvContent);
		await this.writeOrUpdateVaultFile(basePath, report.basesFollowUpYaml);
		new Notice(`Exported ${mdPath}, ${csvPath}, and ${basePath}`);
	}

	private async ensureFolder(folderPath: string): Promise<void> {
		const normalized = normalizePath(folderPath);
		if (!normalized) return;
		if (!this.app.vault.getAbstractFileByPath(normalized)) {
			await this.app.vault.createFolder(normalized);
		}
	}

	private async writeOrUpdateVaultFile(path: string, content: string): Promise<void> {
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFile) {
			await this.app.vault.modify(existing, content);
		} else {
			await this.app.vault.create(path, content);
		}
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<VaultMeetingMinutesSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
