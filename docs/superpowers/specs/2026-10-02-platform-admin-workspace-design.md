# Platform administration workspace

**Status:** approved for implementation

**Actor:** Sales AITO platform administrator

**Capability id:** `platform-admin-workspace`

## Objective

Replace the current platform-admin card list with a dedicated, responsive administration workspace that lets an operator answer two questions quickly:

1. Which Sales AITO customer organization needs attention?
2. Are the platform and its background queues operating normally?

In this capability, a **client** means a Sales AITO tenant organization. It never means that tenant's Instagram customer. Success means a platform administrator can identify a degraded queue and open the affected organization's safe summary within two navigation actions without gaining access to tenant business content.

## Responsive review, 21 December 2026

The overview places the six platform counts together, followed by a list of background queues. Unavailable queues and those requiring attention precede other queues. Missing queue data uses an unavailable label and dashes for its counters. Monitoring retains the individual queue counts, including separate waiting and delayed values. The status takes both overview and operations data into account.

A drawer replaces the navigation rail through 1024 CSS pixels. It closes when returning to the permanent navigation. Through 900 CSS pixels the organization table offers a sort field and a direction button. They share state with the column headings. Detail links keep native keyboard handling, while focused rows still support Enter and Space. No permissions, data fetches or confirmation requirements change.

## Scope

### Included

- A separate admin shell with persistent desktop navigation and a mobile drawer.
- An overview dashboard with privacy-safe platform KPIs and operational health.
- A client table with sequential numbering, search, status filtering, sorting and a clickable row plus an explicit **View** action.
- A client-detail page with organization identity, owner email, member/order aggregates, status, creation date, block/unblock control and the existing data-lifecycle controls.
- An operations page with API/database reachability and BullMQ queue counts, worker presence, backlog age and safe status labels.
- An integrations page for privacy-safe global provider availability and runtime controls, specified separately in the social-channel runtime-control design.
- Ukrainian and English interface copy selected from the signed-in administrator's locale.
- Responsive, keyboard-accessible states and shared Sales AITO button variants.

### Not included

- Tenant impersonation or links into a tenant workspace.
- Conversations, customer contacts, addresses, attachments, order rows, product data, payment facts or raw logs.
- Arbitrary SQL, raw Prometheus output, job payloads, job retry/removal controls or infrastructure secrets.
- Billing, subscription enforcement, individual tenant-user administration or a new authorization role.
- Third-party incident management or long-term metrics storage.

## Information architecture

| Route | Navigation label | Responsibility |
|---|---|---|
| `/admin` | Overview | KPI cards, platform state and queue-attention summary |
| `/admin/tenants` | Clients | Searchable, sortable organization table |
| `/admin/tenants/:tenantId` | — | Privacy-safe organization detail and existing administrative actions |
| `/admin/operations` | Operations | Service and background queue diagnostics |
| `/admin/integrations` | Integrations | Global Facebook and TikTok availability and runtime controls |
| `/admin/leads` | Demo requests | Separate, audited platform-operator queue; see the [demo lead operations design](2026-10-20-demo-lead-operations-and-private-conversion-design.md). This is not a tenant-client detail page. |

The shell header identifies the platform-administrator context and offers logout. The admin navigation is separate from tenant navigation and does not expose workspace search or tenant notifications.

The later demo-lead queue adds a deliberately separate navigation item. Its list has masked contacts; opening a lead is an audited, platform-admin-only access to that lead's full contact and note. This exception does not change the aggregate-only contract of the overview, clients and operations pages.

## Data contracts

The existing `AdminTenantSummary` remains the only organization record exposed to the browser:

```ts
type AdminTenantSummary = {
  tenantId: string;
  tenantName: string;
  status: 'ACTIVE' | 'BLOCKED';
  ownerEmail: string | null;
  userCount: number;
  orderCount: number;
  createdAt: string;
};
```

The overview adds only aggregates derived from those summaries. Operations expose queue names and numeric state only:

```ts
type AdminQueueSummary = {
  queue: 'instagram' | 'catalogue' | 'delivery' | 'telegram' | 'tenant-lifecycle';
  status: 'HEALTHY' | 'IDLE' | 'ATTENTION';
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  completed: number;
  workerCount: number;
  oldestPendingAt: string | null;
  available: boolean;
};
```

The operations summary reports PostgreSQL as `HEALTHY` only after a live `SELECT 1` probe. Probe errors are reduced to `ATTENTION`; exception text and connection details are never returned.

No job id, payload, error message, tenant id or customer identifier may be returned by the operations endpoint. A queue is `ATTENTION` when it has failed jobs or pending work without a worker. No worker and no pending work is `IDLE`, not an incident. The platform summary is degraded when at least one queue needs attention.

## Security and privacy invariants

- Every admin endpoint remains protected by `PLATFORM_ADMIN`; middleware still redirects tenant users away from `/admin`.
- Organization aggregates continue to come from the existing restricted `platform_tenant_directory()` and `platform_order_counts()` functions.
- Client detail is resolved from the same aggregate result, not by bypassing RLS on business tables.
- Queue monitoring reads counts and worker metadata only. Job bodies, return values and failure reasons never cross the API boundary.
- Blocking remains a deliberate mutation with confirmation, session revocation and `LoadingButton` feedback.
- Existing step-up and idempotency requirements for lifecycle export/deletion remain unchanged.

## Failure handling

- If the overview cannot load, the route fails closed and displays the existing safe application error boundary; it must not substitute fabricated healthy data.
- A queue inspection failure returns that queue as `ATTENTION` with zeroed counters and a safe availability flag; it does not expose the provider exception.
- An unknown tenant detail returns the normal 404 page.
- Block/unblock preserves the current state when the API fails and shows a localized, non-sensitive form-level error.

## Tech stack and project structure

- Next.js 16 / React 19 server routes for data loading.
- Client components only for shell navigation, table interaction and mutations.
- NestJS 11 admin controller/service for platform data.
- BullMQ 5 queue inspection through narrow injectable monitor interfaces.
- Zod contracts in `packages/contracts/src/auth.ts`.
- Vitest and Testing Library colocated tests; Playwright for the final browser path.

Primary locations:

- `apps/web/app/admin/**` — admin routes and layout.
- `apps/web/src/components/admin-*.tsx` — shell, dashboard, tables and detail UI.
- `apps/api/src/admin/**` — aggregate and operations endpoints.
- `packages/contracts/src/auth.ts` — response schemas and inferred types.
- `docs/features/README.md` — capability index.

## Code style

Use explicit privacy-safe view models and exhaustive statuses:

```ts
const status: AdminQueueSummary['status'] = failed > 0 || (pending > 0 && workerCount === 0)
  ? 'ATTENTION'
  : workerCount === 0
    ? 'IDLE'
    : 'HEALTHY';
```

Use shared `primary-button`, `secondary-button`, `danger-button`, `text-button` and `icon-button` classes. Async mutations use `LoadingButton`. No browser-default or legacy button tokens are permitted.

## Commands

- Focused API tests: `pnpm --filter @autosale/api test -- src/admin/admin.service.spec.ts src/admin/admin.controller.spec.ts`
- Focused web tests: `pnpm --filter @autosale/web test -- src/components/admin-dashboard.spec.tsx src/components/admin-tenants-table.spec.tsx src/components/admin-shell.spec.tsx`
- Contracts tests: `pnpm --filter @autosale/contracts test`
- Typecheck: `pnpm typecheck`
- Production build: `pnpm build`
- Full tests: `pnpm test`

## Testing strategy

- Contract tests reject extra or sensitive queue fields.
- Service tests prove aggregate calculations, queue-state classification and safe degradation when queue inspection fails.
- Controller tests prove platform-admin authorization remains the only access path.
- Component tests prove privacy exclusions, navigation, table search/filter/sort, keyboard row activation, status rendering and mutation feedback.
- Browser acceptance covers desktop and mobile shell navigation, client-detail navigation and an operations view without horizontal overflow.
- Existing RLS and lifecycle suites remain regression gates.

## Release evidence

- `pnpm test`: 301 test files and 1,744 tests passed on 2 October 2026.
- `pnpm typecheck` and `pnpm build`: all workspace packages passed; the production build includes the overview, clients, client detail and operations routes.
- `pnpm audit --audit-level high`: no known vulnerabilities after updating Next.js to 16.3.6 and constraining the test-only gRPC dependency to 1.14.5.
- Browser acceptance against the rebuilt Docker stack covered the desktop overview, client sorting and detail navigation, operations monitoring, the 390 × 844 client layout and mobile drawer. The browser console reported no errors.
- Authorization acceptance temporarily promoted the designated test account, then restored its `USER` role; a final `/admin` request redirected it back to `/dashboard`.
- 2026-10-23 route-boundary regression: web tests cover tenant-user redirects for direct admin, lead-queue and client-detail paths even with RSC prefetch headers; a failed session lookup redirects to login; the server admin layout returns no shell or children for anonymous or tenant sessions. The API's existing HTTP security tests independently return 401/403 for unauthenticated/tenant requests. In an isolated production Chromium context, `/admin` and `/admin/leads` redirected to login without rendering the admin shell. A later separate in-app browser with an active tenant-owner session sent direct requests to both routes and resolved to `/dashboard` with no admin heading/navigation in the resulting DOM and no site warning/error. This completes the targeted signed-in repeat-navigation check; the one-time historical shell-flash observation was not reproduced, but there is no frame-by-frame trace or claim of a full security audit.

## Boundaries

### Always

- Preserve tenant isolation and aggregate-only platform administration.
- Keep all dates locale-aware and all statuses human-readable.
- Use shared design-system buttons and accessible table/navigation semantics.
- Update this document and the feature index when behavior changes.

### Ask first

- Adding a new platform role, schema migration, third-party monitoring dependency or mutation over queue jobs.
- Exposing any tenant integration identifier or user-level listing.

### Never

- Expose business data, job payloads, raw errors, credentials or object-storage addresses.
- Add impersonation or a tenant-workspace deep link.
- Report a fabricated healthy state after a monitoring failure.

## Success criteria

1. `/admin` has a responsive sidebar and shows total/active/blocked clients, users, orders, newly created clients and operational state.
2. `/admin/tenants` renders a real table with number, organization, owner, users, orders, status, date and action; search, filter and sorting are covered by tests.
3. Clicking or keyboard-activating a row opens `/admin/tenants/:tenantId`; the explicit **View** action does the same.
4. The detail route shows only the approved aggregate fields and retains block/unblock plus lifecycle administration.
5. `/admin/operations` lists all configured queues with numeric counts, worker presence, oldest pending age and a safe status.
6. No page contains tenant conversations, contacts, addresses, attachments, order contents, raw job information or tenant-workspace links.
7. Desktop and 390 px mobile layouts have no unintended horizontal overflow and preserve keyboard navigation.
8. `/admin/integrations` follows the separate runtime-control design and never exposes provider credentials or tenant integration data.
9. Focused tests, full typecheck, production build and relevant browser acceptance pass.

## Open questions

None block this vertical slice. Historical charts, alert delivery, queue mutations and external incident tooling remain separate future capabilities.

### Client activity (29 December 2026)

- Deploy the additive platform_tenant_activity migration before the API. Its restricted function groups by tenant, grants only the API runtime access and returns timestamp aggregates from existing data. It adds no tracking events. Session records with a null tenant never count. Past sessions still count until removed by retention.
- Last sign-in means most recent tenant session creation. Workspace request means its latest recorded session use, including background requests, with a 15-minute write throttle. Neither indicates live presence. Last activity is the maximum of those times, successful user profile changes and service connections, and user-attributed catalogue source creation. A source does not imply a successful import. Exclude failures, automated cleanup, and sync updates. Do not expose event bodies, member identities or session identifiers.
- Client detail displays the latest timestamp per category, not a full history. Missing timestamps remain unknown. The list initially sorts by descending activity, unknown last. Both pages display Kyiv time and revalidate each minute while visible and on return. Verify desktop and compact sorting, details and denied anonymous access.
