# Workspace UI design system

This is the canonical workspace UI contract and UI development workflow. New UI work must use the shared variants and must not fall back to browser-default buttons. The root [DESIGN.md](../../DESIGN.md) routes agents here; it does not duplicate tokens.

## Product context and visual ownership

The workspace serves owners and managers repeatedly reviewing conversations, products and orders. Preserve the existing light surfaces, violet action accent, compact navigation and readable operational hierarchy. Exact colors, spacing, radii and typography rules live in [globals.css](../../apps/web/app/globals.css); font loading lives in [layout.tsx](../../apps/web/app/layout.tsx). Reuse the nearest existing component before adding a new abstraction or isolated style.

The public site has its own approved [Autonomous Command design](../superpowers/specs/2026-09-17-sales-aito-marketing-site-design.md), scoped `--m-*` tokens and marketing components. Its expressive graphics do not define the workspace layout. The Sales AITO mark and wordmark are shared across marketing, sign-in, tenant navigation and admin navigation: render the same `/icon.svg` mark with the display font for the wordmark, while workspace actions retain their violet accent. Public capability claims must follow the feature index. Check Ukrainian text and glyph rendering as well as English wherever both locales are supported.

Existing token values describe the current implementation; they are not proof that every combination meets accessibility requirements. Measure the actual foreground/background and interaction states affected by a change.

## Operational hierarchy

Use Manrope for both Ukrainian and English interface text and Space Grotesk for the common wordmark. The sales links precede workspace administration. Group captions disappear in the collapsed rail, where each link retains its accessible name. A solid edge marks the current destination and selected conversation independently of the surface tint. Use a quiet header, table column bands, tabular quantities and local table overflow.

The dashboard header pairs the update time with the reporting interval. When action is needed, a dark queue row uses the message-to-order symbol and lime action to connect the workspace to the public demonstration. The review and AI error destinations remain independent and respect the actual counts. With no work waiting, omit this row. Keep the four measures together in one divided ledger, four across on wide displays and two across on phones. Rate changes use percentage points, while relative changes in order count and duration use percentages. Preserve unavailable values and the textual chart alternative.

### 20 December 2026 browser check

Compared the c252c26 web image with the production build of this change on loopback using Chromium and fictional owner data. On 390 × 844, the old single-column stack ended at y=1142 and the new metric group at y=644–645. A horizontal queue with actions kept all indicators in view. The alternative of preserving a large queue beside separate cards still required stacking on phones. The first-load font payload on the Ukrainian home and dashboard went from 88,288 to 61,124 encoded bytes each. These are local observations, not field timing estimates.

At 320, 390, 768, 1024 and 1440 CSS px, verified document width on the home, login, dashboard, orders, catalogue, conversations and settings. A hidden chart tooltip stretched the first candidate by 3 px on the smallest screen. Anchor tooltips inward and show a subset of dates with both endpoints. Checked the focused first and last days for 7, 30 and 90 days at all five widths. Keyboard and route checks included English navigation, sidebar persistence, both queue links, period changes, order detail and search return, mobile drawer, list errors and recovery, login validation and motion controls. Checked a long product name, an empty chart and no queue. Local screenshots are under the ignored artifacts/design-refresh folder in the main checkout (before390dashboard.png, after390dashboard.png, after1440dashboard.png, after1440uk.png, chart30.png). No external artwork or gallery dependency. A real signed-in tenant, physical devices, screen reader and browser zoom were outside this fixture check.

## Profile and platform administration

Use the common dark heading and light action area. A saved identity strip precedes the profile forms, with a clear separation between contact changes, credentials, language and account facts. Admin uses a separate navigation rail, the same current-item cue, and a drawer on tablets and phones. Keep a list of platform counters together above the queue list to make degraded processing visible earlier on mobile. The [responsive table guidance](https://github.com/GoogleChrome/modern-web-guidance) informed the labeled, stacked cells. Keep keyboard access to sort and detail controls when columns no longer fit. See the [platform contract](../superpowers/specs/2026-10-02-platform-admin-workspace-design.md) and the [profile contract](../superpowers/specs/2026-09-14-user-profile-localization-table-sorting-design.md).

### Profile and administration verification, 21 December 2026

Browser checks used the production web build with fictional data, simulated writes and no provider calls. The 390px profile places the contact form directly below the photo instead of filling the screen with introductory text. On the admin overview, the queue needing attention is visible before scrolling at 390 × 844. Checked the profile and eight admin views at 17 widths from 320 to 1920 CSS pixels. An initial 14px overflow at 901px with a long name was corrected in the workspace header. Chromium and WebKit covered profile validation, retry, reloaded state, photo and password controls, Google-only accounts, navigation, sorting, detail links, cancellation and date validation. No production access or credential changes. Screenshots are under the main checkout's ignored artifacts/design-refresh directory (pa-final390profile.png, pa-final390admin.png, pa-final390admin-tenants.png and their 1440px counterparts). No physical handset or screen reader was used.

## Team and onboarding

Use the workspace title strip above a light action area. Team shows the member count and an invitation form with a seven-day expiry hint. Keep each email readable at narrow widths by wrapping it above the role, access status and action. Confirm blocking and revocation in the shared dialog with the affected address. Use the existing pending and feedback controls.

In onboarding the lime segments show required readiness. Pair them with the translated count. Mark the next required step with both a visual cue and programmatic state. A check and text identify completed steps. Keep the primary action above the two lists when they stack. See the [guided setup contract](../superpowers/specs/2026-10-02-guided-onboarding-design.md).

### Verification on 21 December 2026

Checked the production build against a local API fixture in Chromium and WebKit. The checks covered invalid addresses, retry after an interrupted invitation, cancelling and confirming a block, revoking an invitation, refreshed state after reload, a failed order settings request and setup at zero, one and three completed steps. Checked the jump to social settings and orders, keyboard focus return, all seven links and document width from 320 through 1920 CSS pixels. Mobile viewports were simulated. No live invitations, access changes or physical phone tests. Screenshots are under the main checkout's ignored artifacts/design-refresh directory (nt-final390team.png, nt-final390onboarding.png and their 1440px counterparts).

## Orders and product catalogue

The dark title strip and lime badge identify the section and the total returned by the current server query, including filters. Keep browse actions on the light toolbar. The native table and sortable column headings serve wide windows. At 1200 CSS pixels and below, use the existing card alternative with visible labels and a separate sort control. Only one representation is visible at a time. Both retain the same server query, page numbers, translated text and access rules. The table wrapper is a named, keyboard-scrollable region when more space is required.

The [Modern Web Guidance responsive table guide](https://github.com/GoogleChrome/modern-web-guidance) informed the column relationships and narrow layout. Keep the real card labels instead of generating content from CSS. Use native inputs, selects, disclosure and focus behavior. The order detail rail yields to the full review panel through 1120 CSS pixels, with a link back to the original list query.

### Fixed table headings, 22 December 2026

Above 1200 CSS px, the orders and catalogue lists reserve the available workspace height for a column of controls, a keyboard-scrollable region and the pager. Only the records scroll vertically inside the region. Keep the native headings sticky, opaque and in the same table so horizontal movement stays aligned with the columns. A changed search, filter, sort or page starts at the first record without resetting horizontal position. Editing without changing the query preserves scroll. With catalogue import review open, bound the table separately so the wizard stays reachable. Very short windows may also scroll the page to reach controls. Above 900px admin tables share the sticky header in a bounded region. Preserve each surface's existing narrow card layout.

Local Next.js acceptance for ad67bf2 used fictional data. At 1366 × 768 in Chromium, Page Down moved rows 360px while both headings stayed at y=223 and window scroll stayed at zero. Checked opening filters, sorting and switching pages. Also verified table scrolling at 1201 and 1920 in Chromium and 1440 in WebKit. Verified cards at 1200, 768 and 390. The admin table was exercised using representative markup and real CSS in `tests/e2e/orders-mobile-layout.spec.ts`. No signed-in production data or live admin operations were used. Session evidence is in `chat-v2/verified-*-1366-scroll.png` and `chat-v2/tables2.log`. See the [production check](../acceptance/inbox-redesign-2026-12-02.md#production-check-22-december-2026) for orders, catalogue and chat.

### List acceptance on 20 December 2026

The production web image was checked against isolated, fictional API responses in Chromium at 320, 390, 720 (landscape), 768, 1024 and 1440 CSS pixels and touch-emulated WebKit at 375 and 430. Checked English and Ukrainian, long product names, keyboard filters, search, sorting, pagination, detail return, field errors, editor focus restoration, cancelling the owner confirmation, read-only manager access and catalogue error recovery. A simulated edit survived reload with a local fixture. No production writes were tested. On the same 390 × 844 sample, order and product results start at 273 px (previously 377 and 329 respectively). Private screenshots are in artifacts/design-refresh/oc-final*.png. Physical device behavior and signed-in live tenant workflows remain unverified.

## Workspace settings tabs

The selected settings tab owns its server requests. The page checks membership and resolves legacy links before it loads any panel. Only owners can request orders, supplier settings, a Facebook page selection or catalogue configurations. Manager Data is explanatory and has no integration dependency. The server reads independent endpoints concurrently and never shares a customer's result across requests. A broken carrier integration must leave social and data settings usable.

Use the tab controls in `apps/web/src/components/settings-tabs.tsx` to request the next panel through the router. Preserve arrow, Home and End navigation, horizontal visibility on small screens, query and hash aliases, and Google picker actions. The active panel stays selected until the new response arrives and exposes its pending state. At 1050 CSS px and below show a labeled native section picker populated from the same role-filtered tabs. Use the current URL selection, expose the pending transition and keep the selected panel until the next server result arrives. At larger sizes use the icon tabs, with the selected tab in dark ink and a lime symbol. Keep the tab descriptions available for assistive technology. A dark connection summary and large, labeled accordion rows separate connection status from the controls that modify it. A tab switch now costs a route request. The API request matrix is covered by `apps/web/app/(workspace)/settings/page.spec.tsx`.

## Workspace navigation loading contract

The persistent sidebar does not prefetch every destination when it enters the viewport. `PrimaryNavigation` disables automatic `Link` prefetch and asks Next.js to prefetch a destination once when the user hovers or keyboard-focuses that link. A click still navigates normally, including on touch devices without hover. The active destination is not prefetched again. Order-list detail links likewise avoid automatic prefetch for every visible row; their click behavior is unchanged. This prevents a full page load from multiplying authenticated server requests across unrelated pages while preserving intent-based preparation for pointer and keyboard navigation. Keep this contract in the component tests when adding sidebar destinations or dense lists.

Orders and Catalogue keep the previous screen visible during list navigation. Their sidebar links use Next link status to announce the destination after 320 ms. The mobile drawer stays open for these transitions until the pathname changes. Avoid a second loading boundary on these lists. Display the result count beside the page heading and switch both lists to a responsive card grid at 1024 px and below. The order number is the keyboard-accessible detail link in the desktop table. Table overflow is local to the wrapper. On the workspace and catalogue error screens, use `RouteRetryButton` to request fresh server data and reset the boundary in the same transition. Reset alone can replay a cached failure.

Other workspace route fallbacks use `RouteSkeleton` with a real section heading and a localized, visible description of what is loading. The Team placeholder resembles a toolbar and rows. Settings, Conversations, order detail and Dashboard use their own structural silhouettes. Placeholder shapes contain no invented values or interactive controls. A 320 ms visual reveal delay avoids flashing a skeleton on fast navigation; after three seconds, the status text honestly says that loading is taking longer, without a fake percentage or speculative cause. The status remains available to assistive technology, while decorative shapes are hidden from it. Respect reduced-motion preferences. A real failure exits the loading boundary to the existing localized error/retry screen; the fallback itself must not invent an error. Keep these contracts in `route-skeleton.spec.tsx` and the affected route-loading tests.

The Dashboard/Orders navigation-timing probe is invisible to ordinary users and does not replace loading feedback. It is enabled only per test tab through `?navTiming=1`, reports a fixed route label and click-to-painted-content duration to that tab's console, and can be cleared with `?navTiming=0`. Its privacy and interpretation limits live in the [observability runbook](../operations/observability.md); performance conclusions require paired browser and proxy evidence, not the probe alone.

## Selecting design assistance

Start with the repository contract. Load one relevant design skill at a time, plus a focused implementation or browser-testing skill when needed; do not combine competing theme generators by default.

| Work | Guidance | Boundary |
|---|---|---|
| Workspace forms, tables, inbox and responsive interactions | `ui-ux-pro-max`, when available, for targeted UX/accessibility guidance | Preserve existing tokens and business workflows; skip palette generation for routine fixes. |
| Public landing page composition or an explicitly requested visual redesign | `design-taste-frontend`, when available | Apply the approved marketing direction; its landing-page guidance is not a dashboard specification. |
| Existing UI quality review | Follow the audit and acceptance sequence below | Aesthetic suggestions require a concrete usability or visual-consistency reason. |
| New motion or a third-party visual component | Evaluate against a named interaction and measured cost | Prefer existing CSS for simple feedback. Assess bundle cost, framework compatibility, licensing and reduced-motion behavior before adoption. |

Skills installed in one developer's environment are optional aids, not repository dependencies. If absent, follow this document and the affected feature's acceptance record. Do not install a new design stack just to perform a review. Never remove a product color or component solely because a generic skill calls it an AI design pattern.

## Automatic table paging

Orders and Catalogue start at the URL page and retain numbered jumps, filters, sorting and page size. The summary shows the range from the starting page through the last loaded page. An appended order links back to the starting URL so the back link and browser Back restore the same list. Desktop observes the final row inside the scroll region. The responsive card view observes its final card against the viewport. Both start fetching within 960 CSS px of the end, with a single active request per list. No fetching while hidden. A failed page preserves the visible rows and offers an explicit retry. Use numbered controls if IntersectionObserver is unavailable.

The shared hook is `apps/web/src/components/use-table-pages.ts`. A changed query or new server result cancels stale requests. Without a matching bookmark it also discards appended pages.

On a normal order click, the orders layout retains the list projection and selected row position in memory for one return, scoped by user, tenant and role. Modified link clicks leave it alone. A successful product edit uses the same mechanism locally for the following refresh. Cancelling leaves the list mounted. Restore the row slot at the original viewport offset and the horizontal table scroll, using the visible layout. Do not follow a renamed or re-sorted product across the catalogue. Display the saved window immediately while refreshing through the last loaded page. If a request fails, retain the displayed rows and retry from the failed page. A different applied query, leaving the order routes or a full document reload discards the bookmark. Keep this state out of persistent browser storage. Use stable IDs to suppress overlapping results. The existing API uses offset pagination, so concurrent insertions or deletions can shift page boundaries. A refresh obtains a fresh result. Catalogue reads the existing authenticated endpoint. Orders uses `app/(workspace)/orders/rows/route.ts` to apply the same private, uncached list projection as the initial server render. Keep detail-only data out of the table response. Tests live in `use-table-pages.spec.tsx`, `orders/rows/route.spec.ts` and both table specs.

## Modern web platform guidance

For a web UI change, use [GoogleChrome Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) as a focused reference for browser-native layout, forms, accessibility and performance. Search for the affected interaction, retrieve the relevant guide, and check its browser support and fallback advice before coding. The repository's design, validation, privacy and browser acceptance contracts still determine the final implementation. Do not enable Origin Trial or volatile feature guidance for production work without a specific compatibility review.

The CLI can be run without adding a runtime dependency. In PowerShell, use `DISABLE_TELEMETRY=1` for repository-related queries so search terms and guide IDs are not reported externally. For example: `$env:DISABLE_TELEMETRY='1'; npx --yes modern-web-guidance@latest search 'accessible form validation'`, then `retrieve <guide-id>`. Run `legacy-scan apps/web --json` when auditing a relevant surface; its deterministic rules cover only part of the catalog, so a clean scan is not proof of full accessibility or performance. Review findings against the actual flow and existing tests before changing code. Do not pass customer data, credentials or private URLs to CLI search terms.

The 2026-11-12 baseline scan of `apps/web` reported two password-autofill findings in platform-admin demo export forms. Both fields now use `autoComplete="current-password"`; this is a browser hint for the existing reauthentication flow, with no change to step-up authorization or export permissions. Other guides are adopted only for scoped work after checking compatibility and the affected acceptance matrix.

The [site audit](../acceptance/modern-web-guidance-audit-2026-11-12.md) records the next scoped adoption: native modality for global search, ordinary link/button semantics for the profile disclosure, and deferred off-screen conversation avatars. It also records browser evidence and remaining release gates. Do not replace existing accessible overlays or navigation solely to use a newer API.

## UI implementation and review sequence

1. **Establish the task.** Name the surface, user, primary action and affected screens. Find its component, CSS, localization, contract and acceptance tests through the feature index. For a material visual change, inspect the current page and capture a baseline using fictional or authorized data.
2. **Audit the affected scope.** Record concrete findings: location, user impact, severity and proposed correction. Review hierarchy, text readability, keyboard interaction, focus, mobile layout and real loading/empty/error/success states. An aesthetic score alone is not evidence.
3. **Implement the smallest coherent correction.** Reuse tokens, shared controls and field validation. Preserve entered data, selection and scroll context where the interaction requires them. Keep essential content in semantic HTML; motion must not be required to read or operate the flow.
4. **Verify behavior and visuals.** Run the relevant automated tests and the browser acceptance matrix below. Check the final result against the baseline and resolve regressions. A passing source contract or screenshot alone is insufficient for changed user behavior.
5. **Record evidence.** Update the affected canonical feature and its acceptance record. State environment, commit, viewport/locale, scenario, result and screenshot location when visuals matter. Record blocked steps explicitly; do not mark a live gate complete from a local fixture.

### Browser acceptance matrix for affected UI

- Check 320, 768, 1024 and 1440 px widths, plus any breakpoint implicated by the change. Text and actions must remain reachable; long product names, amounts and localized errors must wrap or have an intentional accessible overflow treatment. Horizontal scrolling may be local to a data table, not accidental document overflow.
- Operate the complete flow with a keyboard, including opening and closing overlays, visible focus and focus return. Inspect accessible names, labels and errors. Check 200% zoom and touch interactions without relying on hover.
- Exercise applicable loading, empty, validation, permission/provider failure and success states. Verify saved state after reload and the result on downstream screens. Use fictional fixtures for failure injection; do not induce production outages or send customer messages without authorization.
- Check supported locales on the changed surface. For motion changes, test `prefers-reduced-motion`, cleanup on navigation and layout stability. For new assets or dependencies, compare route payload and browser performance with the baseline and record the result.
- Capture the final browser state for material visual changes. Follow the repository's post-deployment acceptance rule in the target environment; blocked credentials or accounts remain explicit gaps.

### Existing verification entry points

| Concern | Existing coverage |
|---|---|
| Shared actions | `apps/web/src/components/button-style-contract.spec.ts` |
| Field validation inventory and behavior | `apps/web/src/components/form-validation-contract.spec.ts`, `tests/e2e/field-validation-accessibility.spec.ts` |
| Inbox scroll ownership | `apps/web/src/components/conversation-viewport-contract.spec.ts`, `tests/e2e/conversation-inbox.spec.ts` |
| Responsive header and orders | `tests/e2e/app-header-responsive.spec.ts`, `tests/e2e/orders-mobile-layout.spec.ts` |
| Public site and demo form | `tests/e2e/marketing-site.spec.ts`, `apps/web/src/marketing/components/demo-form.spec.tsx` |

These are entry points, not a claim that the entire matrix is already automated or verified. Extend the relevant existing test when behavior changes; do not create duplicate acceptance suites solely to mirror this checklist.

## Public routes and account entry

Use the graphite and lime tokens in `app/styles/marketing/tokens.css` for the public site and shared AuthFrame. Keep the form on a light surface with a visible label, a 16px input and the shared primary action. At 780px and below prioritize the form by hiding the decorative story. Preserve the workspace action colors inside the product.

Ukrainian privacy, terms and data request pages share PublicDocument with a readable left-aligned column and the public navigation. Only offer a language switch where a translated route exists. The mobile menu must close after navigation and on Escape, and the last link must remain reachable in short landscape viewports. Verify both languages on missing routes. A direct visit to the data request page shows instructions. A formatted Meta reference can be displayed without asserting a verified operation.

## Action variants

The public home page uses the shared `primary-button` / `secondary-button` classes with the existing `marketing-button` skin, scoped by `.marketing-home` in `home.css`. Dark hero actions keep lime/graphite contrast; light pricing actions use dark text; the lime final CTA reverses the primary action to graphite and uses a dark focus outline. Both hero actions retain a 48 px minimum height. These surface-specific colors do not change workspace variants. Keep the home skin checks in `button-style-contract.spec.ts`.

The animated home artwork uses a shared `icon-button` for pause/play, with a scoped graphite surface, muted text and minimum 44 × 44 px target in `.marketing-home .hero-art__control.icon-button`. Its localized accessible label changes with the paused state, `aria-pressed` records an explicit pause, and keyboard focus uses the marketing ring. Hide this unnecessary control in reduced-motion mode, where every decorative animation is disabled. The button contract covers the skin and shared variant.

- `primary-button` — the main action in a section (create, save, calculate, confirm).
- `secondary-button` — a reversible or supporting action (edit, cancel, retry).
- `danger-button` — destructive actions that need an explicit warning.
- `text-button` and `icon-button` — low-emphasis navigation or compact controls.
- A contextual variant is allowed only when its selector and purpose are documented next to the component.

All variants use the shared height, radius, typography, focus ring, hover and disabled states from `apps/web/app/globals.css`. Do not use `button-primary`, `button-secondary`, `secondary`, or an unstyled native `<button>` for an action.
The global `.icon-button` rule supplies the visual base, hover, focus and disabled states. Conversation triage keeps its menu trigger at least 44 × 44 px through `.conversation-status-control .icon-button` so the row action remains usable on touch screens; existing dialog-specific dimensions remain scoped to those dialogs.

## Async actions

Use `LoadingButton` for mutations and other network actions. It defaults to `primary-button`; pass `className="secondary-button"` or `className="danger-button"` when the action is not primary. Pending state must disable the control and expose its busy state.

## Responsive and accessible behavior

Controls must remain keyboard reachable, show a visible `:focus-visible` ring, and remain usable at the mobile breakpoint. Keep labels meaningful; do not communicate state by color alone. Every new variant or exception requires an update to this document and the button contract test.

The contract is checked by `apps/web/src/components/button-style-contract.spec.ts`.

## Form validation

Use `FormField` and `FieldError` from `apps/web/src/components/form-field.tsx` for user-editable controls. The field owns its stable label, hint, error id, `aria-invalid`, and `aria-describedby` relationship. Shared lifecycle helpers live in `form-validation.ts`.

- Do not show an error before the first submit attempt.
- After an invalid submit, show every known field error and focus the first invalid editable control.
- Clear only the changed field's error while preserving all other errors and entered values.
- Translate browser constraints through the application dictionaries; do not expose browser, provider, Zod, or database prose.
- Keep network, permission, conflict, provider availability, and unknown failures at form level.
- Field messages must wrap without horizontal overflow on mobile and must not rely on color alone.

The repository form contract inventories production TSX forms. Catalogue and order search forms are explicit `data-validation-context="non-field"` exceptions: their free-text queries have no independently invalid value. Google Picker settings are not native form controls; they select real provider files/tabs and report picker or access failures at integration level.

## Conversation-focus editor

The inbox uses a restrained `icon-button` skin for triage: transparent border/background, existing hover/focus behavior and unchanged 44px targets. Its Collapse/Expand action uses `text-button` with a transparent border/background and no shadow, a 44px minimum height and the shared focus ring. The manual-reply supporting action uses the same quiet `text-button` skin in `.reply-start-manual`. These are contextual skins, not new variants. Keep them scoped to `.conversation-status-control` and `.reply-editor-toggle`; the button contract checks both.

The [manual reply design](../superpowers/specs/2026-09-07-instagram-manual-replies-design.md#conversation-focus-presentation-2-december-2026) owns the full-width reading lane, truthful date separators, collapse state, focus, draft preservation and responsive behavior. The textarea uses `FormField`/`FieldError` and `focusFirstInvalid`. Only the editor body is hidden when collapsed; its React state and DOM remain mounted. The old draft-source and provider-error controls remain available after expansion. [Acceptance evidence](../acceptance/inbox-redesign-2026-12-02.md).

This uses ordinary HTML `hidden`, buttons and synchronized ARIA disclosure states after reviewing [Modern Web Guidance HTML disclosures and focus](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/html/html.md). No experimental browser APIs, new icon library or runtime dependency is required.

The owner's 2 December typography refinement scopes a compact relative-unit scale to conversation names, headers, messages, the editor and its existing shared action skins; no global root font size is reduced. Row/bubble/editor spacing is reduced with it. The reply action skin uses medium weight rather than the heavier global emphasis. Mobile textareas keep 1rem to avoid iOS auto-zoom; manual zoom and text reflow remain supported. Guidance reviewed: [Modern Web Guidance typography](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/visual-design/typography.md). This does not introduce new variants or smaller triage/collapse targets.

### Compact conversation controls, 21 December 2026

Within the inbox, the expanded editor uses a chevron on the existing text-button and a paper plane on the primary LoadingButton. Keep localized accessible names and titles, a visible focus ring, a pending spinner and 44px targets. The compact full-width editor uses a 34px visible send circle inside the 44px target. The collapsed editor shows the Expand label. The copy-only button retains its visible text. The input starts at one row with a 1rem font. Scope the mobile header replacement to an open conversation and restore navigation on return to the list. See the [browser evidence](../acceptance/inbox-redesign-2026-12-02.md#compact-conversation-check-21-december-2026).

## Public home portrait

Only the public homepage uses Golos Text 800 for its heading and a portrait behind its sticky header. Keep the Space Grotesk wordmark and Manrope body. Scope the top offset, photo contrast and responsive crop to the home. The hero skins the shared primary and secondary links as a lime pill and a text action with an outlined mobile treatment. Keep the circular pause/play control on the shared icon-button, hide it for reduced motion and leave the notification visible. Phosphor icons use per-icon imports. Verify home button skins with button-style-contract.spec.ts and the responsive and keyboard tests in marketing-site.spec.ts.

## Public pricing and registration

Use the shared primary and secondary button variants with the existing marketing skin on pricing cards. Keep the featured action lime and the secondary outline legible on white. Use the light focus token (#5143C5) on light marketing sections and auth cards, lime on dark marketing sections and #7B8296 for resting demo and auth input borders. Leave space between a focused FAQ summary and its expanded answer. The registration offer uses a wrapping soft green row for the optional plan and a localized change link. Keep trial terms above the first input. See the button style contract tests.

## Activity feedback and catalogue photos (29 December 2026)

Show short operations inline. A longer foreground operation shows a compact text status after 320 ms with an indeterminate bar, without a full-screen blur or rotating ring. Keep a stable text label for the most recent remaining operation. Use a static track and dots under reduced motion. Buttons reserve space for their pending labels. Background import status belongs inside the source panel and links to the catalogue or the review step. Never imply a completion percentage.

The desktop name cell and mobile card show the first private product photo beside its name. The shared icon-button is 48px square in the table and 64px in cards. A count marks additional items. Only visible covers near the viewport request a thumbnail. Open a native modal dialog with the product name, SKU and a contained image. Use 44px icon buttons for closing and navigation, a live position, arrow keys and horizontal swipes. Single photos have no navigation. Leave external entries as explicit no-referrer links. Verify the catalogue and gallery at 375, 768 and 1440px and in landscape.

## Workspace record editors

The product editor shows photos between basic details and pricing. The multi-file picker accepts repeated selections, previews local files and authenticated catalogue images, and leaves external photos as links. Keep the photo list in actual gallery order. A filled star identifies the first eligible image. Choosing another moves it to the front. External links are reorderable but cannot be covers. Use a dedicated grip with pointer capture and edge scrolling, plus shared 44px icon buttons for moving up or down and removing photos. Leave scrolling enabled outside the grip. Use a text-button for the star with its pressed state and localize the announced change. Protect unsaved reordering on dismissal. Give each remove button a numbered accessible name. Keep additions and removals local until save, warn on discard, and show transfer progress on the submit button. Verify the picker, saved thumbnails, cancel and removal after reload at 375, 768 and 1440 CSS pixels.

Use `RecordEditor` when a list or a summary owns an add/edit action. Manual catalogue editing used to displace the table, especially when starting from a lower row. Account and payment fields also competed with the records being reviewed. Keep these forms in a right-side native dialog on desktop and a full-screen dialog on phones. Use the compact variant for the single email invitation. Keep dedicated detail pages, single-field reversals and configuration sections in context.

The dialog heading and localized actions remain visible while the body scrolls. Bind the shared LoadingButton to the unique inner form ID. On dismissal after input, offer to keep editing or discard. During submission block duplicate actions and dismissal. Errors retain values, focus the first invalid field, or display a localized form error. Successful saves dismiss the editor and refresh the owning view. Respect existing role restrictions and payment idempotency. Use explicit currency codes on order totals and payments so browser and server formatting agree.

Checked against Modern Web Guidance `dialog`. Coverage lives in the catalogue-table, product-editor, commercial-settings-hub, order-payments-card, order-review-panel and team-management component suites.

Acceptance on 2026-12-30 used the release web image with a fictional API for catalogue, team, payments settings and order detail. Chromium at 768 and 1440 px and WebKit at 375 px covered adding and updating products, entity/account edits, invitations, recording cash, validation, retry, discard, focus return, keyboard shortcuts and refresh. Evidence is stored locally under `artifacts/design-refresh/editor-qa/{width}-{add,edit,more,entity,account,team,payment}.png`. No live payment, email or customer write was performed.

### Instagram catalogue picker

In the reply editor use a 44 px icon-button for catalogue photos. When a current AI draft has linked products with local photos, the leading thumbnail and AI label open the same picker. Use a modal dialog with an explicit recipient, scrollable results and anchored actions. Product rows use text-button, image choices use secondary-button with aria-pressed and a check mark, and sending uses LoadingButton. Keep the text composer untouched. Photo-only bubbles fit their media without the text background.
