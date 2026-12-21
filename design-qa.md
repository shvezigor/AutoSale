# Sales AITO public home · 21 December 2026

final result: passed

## Visual evidence

- Source under the local Codex home is generated_images/01a29a11-ae9e-7453-bfd7-7f42e8423d13/exec-4094bcf9-61ab-48b8-802c-9e3a8f971923.png. The 1858 × 846 board contains a 1468 × 846 desktop view and a 379 × 846 phone view with an 11 px gutter.
- Screenshots under the same home are in visualizations/2026/12/21/01a29a11-ae9e-7453-bfd7-7f42e8423d13/redesign/. The browser displayed the start of /uk on the local standalone server, menu closed, reduced motion active, anonymous state. The production baseline uses the prior public /uk.
- At 1468 × 846 and 379 × 846 CSS px the in-app browser exported 1453 × 837 and 364 × 813 JPEGs respectively, including scrollbar scaling. No density override was applied. The comparison fits each capture proportionally into the corresponding panel at about 1.01× and 1.04×. See final-1468.jpg, final-379.jpg and final-check.png with reference above and implementation below.
- Each compare-W.jpg puts before-W.jpg on the left of after-W.jpg. For CSS widths 375, 390, 768, 1366 and 1920 the source and resulting screenshots within each pair are 360 × 780, 375 × 812, 753 × 1004, 1351 × 760 and 1905 × 1072 respectively.

## Comparison history

1. In draft-check.png the heavy, tightly tracked headline broke to four lines on mobile (P2). The opaque header cut off the portrait, the mobile crop was too wide and the caption touched the button (P2). Reduced the weight to 800, relaxed tracking and adjusted the responsive type scale, top overlay, mobile crop and caption specificity.
2. In v2-check.png the three lines and spacing match the selected layout. Refined the Ukrainian conjunction wrap, compact notification padding, desktop letter spacing and tablet sizing.
3. The final full-view comparison and focused native-size checks of the logo, caption, notification, portrait and actions show no remaining P0–P2 issues. The generated portrait and tumbler differ slightly from the concept. The reduced-motion view omits the pause button by design. Automated normal-motion tests cover pause, play and off-screen behavior.

## Acceptance

Both languages passed responsive tests. The in-app browser showed no warnings, errors or framework overlays during home, menu, demo, login, pricing and registration checks. See the marketing acceptance record for backend and physical device coverage limits.

---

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
