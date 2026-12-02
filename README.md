# Vault Meeting Minutes AI

Vault Meeting Minutes AI turns raw Markdown meeting notes into structured decisions, owner action tables, and Obsidian Bases follow-up queues inside your vault. Everything parses deterministically on your machine with zero cloud LLM calls and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/vault-meeting-minutes-ai/HEAD/docs/vault-meeting-minutes-ai.gif" alt="Vault Meeting Minutes AI workbench showing owner action tables, decisions register, and weekly digest rollups" width="720">

## Features

### Structured decisions and owner action tables from raw notes

<img src="https://raw.githubusercontent.com/theluckystrike/vault-meeting-minutes-ai/HEAD/docs/minutes-workbench.png" alt="Vault Meeting Minutes AI workbench showing open actions, overdue highlights, and owner workload pills" width="720">

Fast-moving team syncs leave decisions and follow-ups buried inside long bullet dumps. Two weeks later nobody remembers who owned the API change or why the group picked one option over another.

Vault Meeting Minutes AI scans your meeting notes for `DECISION:`, `AGREED:`, `ACTION:`, `TODO:`, checkboxes, `@owner` mentions, `[[Person]]` links, priority tags (`P1`, `P2`, `P3`), and `due: YYYY-MM-DD` dates. Run one command to append a clean summary block with a decisions table and an owner action table right inside the active note.

The Free MIT core covers deterministic local parsing, structured note formatting, owner workload rollups, overdue and due-soon action tracking, Obsidian Bases `.base` follow-up queue generation, `meeting-minutes` code block embeds, and up to 120 meetings per scan.

### Obsidian Bases follow-up queues and owner accountability

<img src="https://raw.githubusercontent.com/theluckystrike/vault-meeting-minutes-ai/HEAD/docs/minutes-bases-queue.png" alt="Vault Meeting Minutes AI generating an Obsidian Bases follow-up queue and tracking per-owner completion rates" width="720">

Checking twenty separate meeting files every Monday morning wastes time and lets overdue items slip quietly.

The tracker pulls every open action across your meeting folder into one prioritized queue sorted by urgency and due date. You can also copy a ready-to-save Obsidian Bases `.base` follow-up queue definition with one click, keeping your meeting follow-ups visible alongside your existing Bases views.

### Batch weekly digests and vault CSV export

<img src="https://raw.githubusercontent.com/theluckystrike/vault-meeting-minutes-ai/HEAD/docs/minutes-weekly-digest.png" alt="Vault Meeting Minutes AI Pro batch ISO-week digest rollup and RFC-4180 CSV export" width="720">

Preparing a Friday team recap or quarterly audit across dozens of project meetings takes manual counting when notes live in separate folders.

NoteMods Pro adds batch ISO-week digests that roll up meeting counts, decision totals, completed actions, overdue counts, and completion rates week by week. Pro also raises the local scan limit from 120 meetings to 5,000 meetings and exports weekly Markdown digests, RFC-4180 action CSV logs, and `.base` follow-up queue files directly into your vault export folder.

## Install

Open Settings in Obsidian, choose Community plugins, select Browse, search for Vault Meeting Minutes AI, and enable it.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release. Copy those files into `<vault>/.obsidian/plugins/vault-meeting-minutes-ai/` and enable the plugin in Settings.

## Usage

Open the command palette and run `Open meeting minutes tracker`, or click the clipboard icon in the left ribbon. To format the note you are editing right now, run `Append structured minutes to active note`.

Write natural meeting notes with simple markers.

```markdown
---
date: 2026-12-01
project: Core
attendees:
  - Alice
  - Bob
tags:
  - meeting
---
# Product Sync

DECISION: Keep meeting parsing 100% local @Alice
- [ ] Ship release notes @Bob due: 2026-12-03 P1
- [x] Finalize QA checklist @Alice due: 2026-12-01
QUESTION: Should weekly digests include archived folders?
```

Embed a live action tracker inside any project or weekly note with a `meeting-minutes` code block.

```meeting-minutes
folder: Meetings
tag: meeting
```

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| Scope folder | Empty | Optional vault folder prefix limiting scanned meeting notes |
| Scope tag | `meeting` | Tag without `#` used to identify meeting notes |
| Default owner label | `Unassigned` | Fallback owner when an action item has no `@owner` mention |
| Due-soon alert window (days) | `3` | Days ahead to flag upcoming action deadlines |
| Export folder | `Meeting-Digests` | Vault folder for Pro weekly digests, CSVs, and `.base` queues |

## FAQ

### Does Vault Meeting Minutes AI send my meeting notes to an external AI API

No. Every decision, action item, owner, due date, and weekly digest is extracted locally using deterministic parsing rules. Your meeting notes never leave your device.

### What owner and due-date formats are supported

You can assign owners with `@Alice`, `owner::Alice`, or `[[Alice]]`. You can set due dates with `due: 2026-12-05`, `by: 2026-12-05`, or `📅 2026-12-05`.

### Does the plugin overwrite my raw meeting notes

No. Running `Append structured minutes to active note` appends a structured summary section at the bottom of the note while keeping your original bullets intact.

### How does the Obsidian Bases follow-up queue work

Run `Copy Obsidian Bases follow-up queue YAML` (or export it with Pro) to create a `.base` file configured with your meeting folder, tag filter, and ascending `next_due` sort.

## NoteMods Pro

One sponsorship activates Pro in this plugin and across every NoteMods plugin. After 150 licenses sold, the $15 founding tier is closed. The current Tier 2 price is $29 once on [GitHub Sponsors one-time tier](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565), before the next tier moves to $49 and the final tier reaches $79. You can also choose the [$9 a month tier](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564).

| Plan | Price | Included |
| --- | --- | --- |
| Free | $0 | Local decision and action extraction, structured note formatting, owner workloads, Bases follow-up YAML, `meeting-minutes` embeds, and 120 meetings |
| NoteMods Pro | $29 once (Tier 2, next $49, final $79) or $9 a month | 5,000-meeting scans, batch ISO-week digests, vault Markdown, CSV, and `.base` export, and all NoteMods plugins |

Explore the [NoteMods starter vault](https://notemods.com/starter-vault/) or follow the [quick install guide](https://notemods.com/install-now/) to try more local-first tools.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=vault-meeting-minutes-ai&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Vault Meeting Minutes AI makes no network requests. Sign in uses the GitHub device flow. Vault Meeting Minutes AI sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Vault Meeting Minutes AI sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request features in the GitHub issues tab at https://github.com/theluckystrike/vault-meeting-minutes-ai/issues. Documentation and guides live at https://notemods.com/docs/vault-meeting-minutes-ai/.
