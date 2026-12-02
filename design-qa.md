# Inbox redesign visual QA — 2 December 2026

## Findings and iterations

- Initial P2: the standalone fixture lacked Next's font variable and rendered serif fallback. Fixed the fixture font fallback; production keeps its existing Next-loaded workspace font.
- Initial P2: editor and history differed by half the reserved scrollbar gutter; warning/action placement drifted from the approved expanded state. Fixed gutter alignment, moved the AI copy-only notice below the text and placed the quiet manual action on the left. A fresh combined comparison after these fixes shows both content lanes starting at x=490.81 at 1440px.
- Initial P2: selected-row muted preview/time contrast measured 4.22/4.07:1 on lavender. Scoped selected metadata to darker slate (#59647b), which exceeds 5:1 on that surface. White-surface body metadata is 4.90:1 and primary action text 5.63:1.
- No remaining P0/P1/P2 visual findings in the focused fixture. Final expanded/collapsed captures were taken after transition opacity reached 1.

## Comparison evidence

Source: approved expanded ImageGen revision `exec-c5acc842-9c18-4696-9ddf-a9530b2cc749.png` and collapsed revision `exec-911de808-b01b-4747-8bee-43ea3c594dfc.png` under the chat's generated-images directory. Implementation: production React/CSS in the fictional inbox fixture at 1440x864. Combined contact sheet and final expanded/collapsed/mobile captures are in the primary checkout's ignored `artifacts/inbox-redesign/`. Both source and implementation were opened and reviewed in the same comparison image.

- Typography: production font contract retained; readable 14px list names and 15px message/editor text. Fixture uses Segoe UI fallback instead of Next font loading.
- Layout: centered 760px maximum lane, bottom-aligned short history, matching history/editor alignment, circular avatars, quiet tabs/menus, compact collapse bar. Existing workspace header, outer containers and order rail are intentional product constraints absent from the isolated design image.
- Tokens/contrast: existing violet, ink, light surfaces and shared action variants retained; body/preview text uses darker muted slate. Visible focus rings and 44px collapse/triage controls remain.
- Assets: existing profile images/initial fallbacks remain live data-driven; the mock's initials are UI text, not generated artwork. No new raster assets, custom decorative graphics, icons or dependencies were needed.
- Copy/state: actual channel rules, sources, delivery states, validation and full localized policy guidance remain, rather than reproducing abbreviated mock copy. Collapse keeps state and excludes hidden editor controls from interaction.
- Responsive: 320/768/1024/1440 widths and effective 200% viewport checked without horizontal document overflow. Local send/reload, copy-only, disabled and provider-error states exercised with fictional data.

## Follow-up polish

P3: generated reference avatars use several pastel colors; the application retains its existing violet avatar token. Full provider/pilot acceptance is outside this visual review.

final result: passed

## Typography follow-up

The owner requested smaller fonts after the approved layout release. The compact type/spacing revision is covered by focused automated regressions, but its new browser capture/comparison is blocked: Windows CUA initialization repeatedly returns `GetCursorPos failed: Access is denied (0x80070005)`, including after session reset. The earlier passed result above applies to the original redesign, not this follow-up. Remaining check: visually compare the deployed compact type at desktop/mobile widths, 200% zoom, expanded/collapsed editor and validation states; capture a fresh screenshot.

Follow-up visual result: blocked.
