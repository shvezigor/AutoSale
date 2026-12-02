# Inbox redesign acceptance — 2 December 2026

## Scope and target

Approved Conversation Focus revision: lighter conversation rows/status tabs, a centered history/editor lane and expanded/collapsed editor states. Canonical behavior: [manual replies](../superpowers/specs/2026-09-07-instagram-manual-replies-design.md#conversation-focus-presentation-2-december-2026). No backend, schema, provider, permission or outbound-policy changes.

## Automated verification

- Baseline: 28 focused tests passed before edits.
- Full web suite: 112 files / 562 tests passed. Final scoped checks after visual refinements: 33 tests passed; typecheck passed. Production Next build passed after its security reminder.
- Added regressions cover Ukrainian/English collapse/expand, text/error/focus preservation, AI binding/copy-only behavior, Kyiv midnight date grouping and scoped action skins.
- Existing provider failure, stale-source, delivery, triage, form and viewport contracts remain required.

## Real browser — isolated fictional fixture

Environment: local Vite fixture, production React components/CSS, in-app Chromium browser. No external messages or real customer mutations. All data fictional.

Passed: keyboard collapse/expand and focus return; edited text survives collapse; invalid empty reply shows inline error, marks/focuses field and clears after edit; post-24h AI draft copy succeeds with exact clipboard text and no send action; one allowed local manual send displays Sent and remains after reload; AI draft restores after reload; disabled reply window; provider failure survives reload and explicit retry shows a localized inline error; English collapse/expand; keyboard triage menu opening/Escape/focus return and empty inactive filter; responsive 320/768/1024/1440px no horizontal document overflow; 720x432 effective high-zoom layout preserves message space when collapsed. Evidence under ignored `artifacts/inbox-redesign/` in the primary checkout: expanded.jpg, collapsed.jpg, mobile-320.jpg. Visual QA: [design-qa.md](../../design-qa.md), final result passed after a combined reference/implementation comparison. System font fallback in fixture; actual Next font and workspace/order-rail composition require live verification.

## Release and live acceptance

Pending until the tested master web image is deployed and checked in the existing authorized browser session. Do not infer actual Meta delivery from fixture success. Existing provider/pilot gates remain open. Never send a real customer reply during visual acceptance.

Dependency audit on the unchanged lockfile reported 16 advisories (1 critical, 2 high, 12 moderate, 1 low), including cross-spawn/effect/ws; Next build separately warns about the existing 16.4.1 version. A second ordinary build continued after its reminder. No dependency or security upgrade is included in this UI release; remediation remains separate.
