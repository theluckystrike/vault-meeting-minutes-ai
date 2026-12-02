import { Modal, Notice, type App } from 'obsidian';
import { FREE_MAX_MEETINGS, type MeetingMinutesReport } from './engine';
import type VaultMeetingMinutesAiPlugin from './main';
import {
	isPro,
	LARGE_MEETING_SCAN_PRO_LEAD,
	proNotice,
	WEEKLY_DIGEST_PRO_LEAD,
} from './pro';

export interface MeetingTrackerCallbacks {
	onOpenNote?: (path: string) => void;
}

export function renderMeetingMinutesReport(
	parent: HTMLElement,
	report: MeetingMinutesReport,
	callbacks?: MeetingTrackerCallbacks,
	showWeeklyDigest = false,
): void {
	const kpiGrid = parent.createDiv({ cls: 'vmm-kpi-grid' });
	const kpis: Array<[string, string]> = [
		['Meetings', String(report.scannedMeetings)],
		['Decisions', String(report.totalDecisions)],
		['Open actions', String(report.openActions)],
		['Overdue', String(report.overdueActions)],
		['Due soon', String(report.dueSoonActions)],
		['Completion', `${report.completionRatePct.toFixed(1)}%`],
	];
	for (const [label, value] of kpis) {
		const card = kpiGrid.createDiv({ cls: 'vmm-kpi-card' });
		card.createDiv({ text: label, cls: 'vmm-kpi-label' });
		card.createDiv({ text: value, cls: 'vmm-kpi-value' });
	}

	if (report.truncatedByFreeCap) {
		parent.createDiv({
			text: `Showing ${report.scannedMeetings} of ${report.totalMatchingMeetings} matching meetings (Free cap ${FREE_MAX_MEETINGS}).`,
			cls: 'vmm-banner',
		});
	}

	parent.createEl('h4', { text: 'Owner action table', cls: 'vmm-section-title' });
	const actionList = parent.createDiv({ cls: 'vmm-list' });
	if (report.actions.length === 0) {
		actionList.createDiv({ text: 'No action items found in current scope.', cls: 'vmm-empty' });
	} else {
		for (const item of report.actions.slice(0, 20)) {
			const row = actionList.createDiv({ cls: 'vmm-row' });
			const left = row.createDiv({ cls: 'vmm-row-main' });
			const taskEl = left.createDiv({ text: item.task, cls: 'vmm-row-title' });
			if (callbacks?.onOpenNote) {
				taskEl.addEventListener('click', () => callbacks.onOpenNote?.(item.meetingPath));
			}
			left.createDiv({
				text: `${item.meetingTitle} | ${item.project}`,
				cls: 'vmm-row-meta',
			});
			const badges = row.createDiv({ cls: 'vmm-badges' });
			badges.createSpan({ text: item.owner, cls: 'vmm-badge' });
			badges.createSpan({
				text: item.dueDateIso || 'No due date',
				cls: `vmm-badge vmm-status-${item.status}`,
			});
			badges.createSpan({ text: item.priority, cls: 'vmm-badge' });
		}
	}

	if (report.decisions.length > 0) {
		parent.createEl('h4', { text: 'Decisions register', cls: 'vmm-section-title' });
		const decList = parent.createDiv({ cls: 'vmm-list' });
		for (const dec of report.decisions.slice(0, 12)) {
			const row = decList.createDiv({ cls: 'vmm-row' });
			const left = row.createDiv({ cls: 'vmm-row-main' });
			const stmtEl = left.createDiv({ text: dec.statement, cls: 'vmm-row-title' });
			if (callbacks?.onOpenNote) {
				stmtEl.addEventListener('click', () => callbacks.onOpenNote?.(dec.meetingPath));
			}
			left.createDiv({ text: `${dec.meetingTitle} (${dec.dateIso})`, cls: 'vmm-row-meta' });
			row.createSpan({ text: dec.owner, cls: 'vmm-badge' });
		}
	}

	if (report.ownerWorkloads.length > 0) {
		parent.createEl('h4', { text: 'Owner workload summary', cls: 'vmm-section-title' });
		const ownerStrip = parent.createDiv({ cls: 'vmm-owner-strip' });
		for (const o of report.ownerWorkloads) {
			const pill = ownerStrip.createDiv({ cls: 'vmm-owner-pill' });
			pill.createSpan({ text: o.owner, cls: 'vmm-owner-name' });
			pill.createSpan({
				text: `${o.openActions} open, ${o.overdueActions} overdue (${o.completionRatePct.toFixed(0)}% done)`,
				cls: 'vmm-owner-meta',
			});
		}
	}

	if (showWeeklyDigest && report.weeklyDigests.length > 0) {
		parent.createEl('h4', { text: 'Batch weekly digest (Pro)', cls: 'vmm-section-title' });
		const digestList = parent.createDiv({ cls: 'vmm-list' });
		for (const w of report.weeklyDigests) {
			const row = digestList.createDiv({ cls: 'vmm-row' });
			row.createSpan({ text: w.isoWeek, cls: 'vmm-owner-name' });
			row.createSpan({
				text: `${w.meetingCount} meetings | ${w.decisionCount} decisions | ${w.completedActions}/${w.totalActions} done | ${w.overdueActions} overdue`,
				cls: 'vmm-row-meta',
			});
		}
	}
}

export class VaultMeetingMinutesModal extends Modal {
	private plugin: VaultMeetingMinutesAiPlugin;
	private showWeeklyDigest = false;

	constructor(app: App, plugin: VaultMeetingMinutesAiPlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		void this.render();
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}

	private async render(): Promise<void> {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('vmm-modal');

		if (this.plugin.settings.maxMeetings > FREE_MAX_MEETINGS && !isPro()) {
			proNotice(LARGE_MEETING_SCAN_PRO_LEAD);
		}
		if (this.showWeeklyDigest && !isPro()) {
			proNotice(WEEKLY_DIGEST_PRO_LEAD);
		}

		const header = contentEl.createDiv({ cls: 'vmm-header' });
		header.createEl('h3', { text: 'Vault Meeting Minutes AI' });

		const actions = header.createDiv({ cls: 'vmm-actions' });
		const digestBtn = actions.createEl('button', {
			text: this.showWeeklyDigest ? 'Hide weekly digest' : 'Weekly digest (Pro)',
		});
		digestBtn.addEventListener('click', () => {
			if (!this.showWeeklyDigest && !isPro()) {
				proNotice(WEEKLY_DIGEST_PRO_LEAD);
				return;
			}
			this.showWeeklyDigest = !this.showWeeklyDigest;
			void this.render();
		});

		const baseBtn = actions.createEl('button', { text: 'Copy Bases queue' });
		baseBtn.addEventListener('click', () => {
			void this.plugin.copyBasesFollowUpQueue();
		});

		const exportBtn = actions.createEl('button', { text: 'Export weekly digest (Pro)' });
		exportBtn.addEventListener('click', () => {
			void this.plugin.runAndExportWeeklyDigest();
		});

		const report = await this.plugin.evaluateCurrentVault();
		renderMeetingMinutesReport(
			contentEl,
			report,
			{
				onOpenNote: (path) => {
					const file = this.app.vault.getAbstractFileByPath(path);
					if (file) {
						void this.app.workspace.openLinkText(path, '', false);
						this.close();
					} else {
						new Notice(`Could not find note at ${path}`);
					}
				},
			},
			this.showWeeklyDigest && isPro(),
		);
	}
}
