# Inbox redesign acceptance — 2 December 2026

## Scope and target

Approved Conversation Focus revision: lighter conversation rows/status tabs, a centered history/editor lane and expanded/collapsed editor states. Canonical behavior: [manual replies](../superpowers/specs/2026-09-07-instagram-manual-replies-design.md#conversation-focus-presentation-2-december-2026). No backend, schema, provider, permission or outbound-policy changes.

## Automated verification

- Baseline: 28 focused tests passed before edits.
- Full web suite: 112 files / 562 tests passed. Final scoped checks after visual refinements: 33 tests passed; selected-row contrast refinement: 19 tests passed; typecheck passed. Production Next build passed after its security reminder.
- Added regressions cover Ukrainian/English collapse/expand, text/error/focus preservation, AI binding/copy-only behavior, Kyiv midnight date grouping and scoped action skins.
- Existing provider failure, stale-source, delivery, triage, form and viewport contracts remain required.

## Real browser — isolated fictional fixture

Environment: local Vite fixture, production React components/CSS, in-app Chromium browser. No external messages or real customer mutations. All data fictional.

Passed: keyboard collapse/expand and focus return; edited text survives collapse; invalid empty reply shows inline error, marks/focuses field and clears after edit; post-24h AI draft copy succeeds with exact clipboard text and no send action; one allowed local manual send displays Sent and remains after reload; AI draft restores after reload; disabled reply window; provider failure survives reload and explicit retry shows a localized inline error; English collapse/expand; keyboard triage menu opening/Escape/focus return and empty inactive filter; responsive 320/768/1024/1440px no horizontal document overflow; 720x432 effective high-zoom layout preserves message space when collapsed. Evidence under ignored `artifacts/inbox-redesign/` in the primary checkout: expanded.jpg, collapsed.jpg, mobile-320.jpg. Visual QA: [design-qa.md](../../design-qa.md), final result passed after a combined reference/implementation comparison. System font fallback in fixture; actual Next font and workspace/order-rail composition require live verification.

## Release and live acceptance

Deployed UI commit `449ebe1` from clean `master` on 2 December 2026 to the existing Windows Docker host with `docker compose ... build web` and `up -d --no-deps web`. All workspace packages built successfully in the image. Runtime image: `sha256:e059dc4d750cabc1b8f1585f490afe0e1859e31c8222220c9c6a4fcd7e5ca472`. API/worker were not recreated; no database migration or provider side effect was needed.

Pre-release backup `20261202T094651Z`: PostgreSQL dump and MinIO archive created, SHA-256 checks passed for dump/archive/Compose/Caddy, MinIO archive listing passed. This is local integrity evidence, not an off-host disaster-recovery test. GitHub variable inspection returned HTTP 404, so no claim is made that hosted CI or auto-deploy ran; deployment was manual.

Post-deployment public `/health/live` returned 200. In the existing authorized Chrome session, the actual workspace font loaded and the new controls were visible. On the conversation identified in the owner's source screenshot, collapse grew the history from 344px to 587px, retained focus on its trigger, and expansion preserved the existing AI text. Copy-only remained visible and Send absent. The server draft was unchanged after reload. The existing order rail was visible at the ordinary desktop width. Production 320/768/1024/1440px checks found no horizontal document overflow; editor/history remained reachable. Final editor-only evidence: ignored `artifacts/inbox-redesign/live-editor.jpg` in the primary checkout. No real customer messages, status changes or draft edits were submitted.

Actual provider delivery and induced provider failure were intentionally not exercised against customer conversations; those states were checked with the fictional fixture and existing tests. Existing Meta/pilot live gates remain open. This release closes visual/editor acceptance, not those provider gates.

Dependency audit on the unchanged lockfile reported 16 advisories (1 critical, 2 high, 12 moderate, 1 low), including cross-spawn/effect/ws; Next build separately warns about the existing 16.4.1 version. A second ordinary build continued after its reminder. No dependency or security upgrade is included in this UI release; remediation remains separate.

## Typography follow-up — 2 December 2026

Owner feedback: message/editor text still felt too large. Desktop message/editor text changes from 15 to 13px at the default browser root, participant heading from 17 to 15px and list names from 14 to 13px. Inbox title, avatar sizes, rows, bubble padding and composer spacing become more compact; reply actions use 12px medium text. Main sizes use rem, without reducing the global browser root. Mobile textarea remains 1rem to avoid focus-induced iOS zoom. No forms, draft state or delivery behavior changes.

Follow-up automated checks and release/browser results are recorded after verification. Initial browser attempt was blocked by Windows `GetCursorPos: Access denied`; this is not a successful visual verification.
