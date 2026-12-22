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

Follow-up focused regression checks passed: 45 tests across five files, plus 12 button/viewport checks after updating the contextual typography skin. UI commit `f2df2b4` was merged/pushed to master and built through the production Dockerfile; every workspace package and Next TypeScript check passed. Only web was recreated. Runtime image: `sha256:d19cfa547e9d2185ad085df95321af22f5161288e2baa104b70fc55d301e6ba6`; public health returned 200. Inspection of the running image's compiled CSS confirms `.message-bubble p` uses `.8125rem` / line-height 1.5 and that the mobile 1rem input floor is present.

Pre-release local backup `20261202T101814Z` completed; checksums and MinIO archive listing passed. No database migration or provider messages were triggered.

Browser verification remains blocked before and after deployment: Windows CUA initialization returns `GetCursorPos failed: Access is denied (0x80070005)`, including after reset. No new screenshot or successful visual comparison is claimed. Required remaining checks: actual rendered typography and reflow at 320/768/1024/1440px and 200% zoom, expanded/collapsed text retention, validation focus/error layout and downstream order-rail visibility. Earlier browser acceptance above applies to the previous type scale only.

## Compact conversation check, 21 December 2026

Compared master 053a554 to 4bb70ab on the local Next.js conversation route with the workspace shell, real order panel and isolated fictional API responses based on the inbox fixture. At 390 × 664 the old fixed panel repeated the 72px workspace offset and the idle reply area occupied 178px. These high-impact layout issues left 278px of message history. The selected thread now has 532px of history and a 70px idle reply area. At 1440 × 860 the history increased from 464px to 610px. Inline channel links and grouped messages reduce repeated borders and timestamps.

Chromium covered widths 320, 390, 720, 768, 1024, 1366, 1440 and 1920. WebKit covered 375 with emulated touch. Checks included Ukrainian and English, horizontal overflow, 2× pinch scale and a separate 720 × 450 reflow check, reduced viewport height, multiline growth, validation, keyboard collapse/expand and focus, retained text, manual history position, order dialog, triage menu dismissal, back navigation, disabled reply window, copy-only draft controls and provider error. A simulated failed send preserved text. One local retry created one sent message, visible after reload. All 603 web unit tests and web type checking passed.

Private evidence in the session visualization folder under `chat/` includes `before-390.png`, `before-1440.png`, `state-390-2.png`, `state-1440-2.png`, `attachment-390.png`, `short.png`, `sent.png` and `final.log`. The authenticated webhook E2E case was extended and was not run against a connected account. Live provider delivery, production tenant acceptance and a physical mobile keyboard remain unverified. No deployment for this change.

## Full-width chat check, 22 December 2026

In ad67bf2 the composer on a 1920px viewport expanded from 760px to 1012px within a 1038px chat panel. A single-line desktop bubble shrank from about 40px to 30px. The idle reply area shrank from 76px to 61px on desktop and from 70px to 59px at 390px. The preceding version wasted horizontal space on wide screens and reserved a separate line for each visible time.

Local Next.js with fictional API responses covered Chromium at 320, 390, 720, 768, 1024, 1366, 1440 and 1920px and touch-emulated WebKit at 375px. Verified English and Ukrainian, order dialog and triage menu dismissal, keyboard collapse and draft retention, validation, multiline input, copy-only and disabled states, a provider failure, and a failed send followed by one successful local retry and reload. Type checking and 606 web tests passed. The session evidence folder `chat-v2/` contains `before-1920.png`, `chat-1920.png`, `state-1366-2.png`, `state-390-2.png`, `sent.png` and `final2.log`. Physical keyboard behavior on phones and production delivery were outside this local check.

On sales-aito.com the initial web rollout of eb9a17d0028104bf2cc73ba4796fdf42de86d190 at 09:09 UTC exposed a 570px gap after late media in a long thread. A local fixture with 277 fictional messages reproduced that gap by growing the last row before the queued scroll event. After the correction Chromium at 1366 and 390 and touch-emulated WebKit at 375 opened with a 0px gap, held the reader's position after scrolling up 700px and resumed following on return to the end. Component coverage exercises the same event order.

## Production check, 22 December 2026

The sales-aito.com web container started at 09:20:31 UTC from master 30a5f05a782ddface94c39516ca7162f6aa235a1 (image 59ea2f122782). Only web changed. The API, worker and data services stayed running. No migrations were required. Local backup 20261222T090436Z passed checksum and archive listing checks. An off-host restore was not tested. The previous web images are tagged autosale-web:rollback-before-chat-media-20261222 and autosale-web:rollback-before-chat-20261222. All 59 paired samples of /uk and /health/live across both updates returned HTTP 200. The new container was healthy with zero restarts.

TypeScript and 607 web tests passed locally. GitHub Actions was blocked by billing. The workspace production dependency audit reported six high and one critical finding outside the web package. Dependency remediation was outside this release.

Signed-in Chrome checked the live chat at 375, 390, 768, 1366 and 1920 CSS px. Late media no longer left a gap at the end. Page Up kept older messages visible and End returned to the latest message. At 390 × 844 the history measured 723px high and the editor measured 374 × 46px. At 1920 × 1080 the editor measured 1012 × 46px. At 1366 × 768 the catalogue and orders headers both stayed at y=223 after Page Down moved records by 360px. Window scroll remained zero. Their 390px card views fit without horizontal overflow.

Evidence is stored outside Git in the session folder live-inbox-eb9a17d. Browser checks were read-only. No live customer messages, order mutations, real-device keyboard checks or provider delivery tests were performed.
