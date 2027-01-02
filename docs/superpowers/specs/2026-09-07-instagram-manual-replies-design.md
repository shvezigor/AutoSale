# Instagram manual replies — design

**Date:** 7 September 2026  
**Status:** Approved

## Goal

Allow an AutoSale owner or manager to send text replies from an Instagram conversation. A reply must appear immediately in the dialogue, survive process restarts, expose a clear delivery state, and never be duplicated by a repeated browser request, worker retry, or Meta echo webhook.

The first version supports text messages only. Attachments, templates, automated replies, and WebSocket delivery are outside this scope.

## User experience

The existing disabled composer becomes an accessible text form. It accepts non-empty text up to 1,000 characters and disables submission while the request is being accepted. After submission, the outgoing bubble appears immediately with `Надсилається…`.

While a message is `PENDING`, `SENDING`, or newly `UNKNOWN`, the conversation client polls only that conversation about every two seconds. Polling stops when no transient message remains or after a 60-second bound. A successful message shows `Надіслано`. A terminal failure that is safe to retry shows `Не вдалося надіслати` and a `Повторити` action. A network timeout or ambiguous Meta `5xx` result shows `Статус доставки невідомий` without automatic retry, because Meta does not document a client idempotency key for the Send API. AutoSale waits within that polling window for a matching echo that can still reconcile this state to `SENT`.

If the tenant has no active Instagram connection, or its credential is expired or revoked, the composer is disabled. The page explains the reason and links an owner to the Instagram settings flow. A manager sees the same safe status without access to credentials or owner-only configuration.

Meta's standard reply window is 24 hours after the latest inbound customer message. A manager-authored reply between 24 hours and 7 days uses the `HUMAN_AGENT` tag; this exception is never used for automated or AI-authored messages. After 7 days the composer is disabled and explains that the customer must send a new message. If Meta has not granted the application the Human Agent capability, the attempted manual reply receives a dedicated safe error instead of a reconnect prompt or a generic failure.

## Conversation-focus presentation (2 December 2026)

The approved inbox redesign keeps the light workspace and violet actions. Conversation names occupy one truncated line, previews remain readable, channel labels are quiet metadata, avatars are circular, and the status tabs use a thin active underline. Triage actions keep their shared button variants, 44px targets and keyboard access; only their visual chrome is reduced.

Following the owner's typography feedback on 2 December, the desktop inbox uses a smaller text scale and tighter row/bubble/editor spacing. Relative font units honor browser text preferences; mobile textareas retain a 1rem floor to avoid focus-driven iOS zoom. Touch/keyboard action targets, explicit confirmation and collapse state are unchanged. Exact sizes remain in CSS.

The message history and composer use the available panel width with narrow side padding. Individual bubbles follow their content and wrap within the conversation. History remains internally scrollable and bottom-aligned when short. On first opening a conversation, keep the newest message visible as media loads. When switching back to a conversation, preserve its [reading position](2026-10-25-conversation-triage-design.md#thread-reading-position) within the same browser tab, including a reload or a visit to another workspace section. A delayed scroll event after layout growth must preserve this behavior. Scrolling back at least 96px pauses automatic following until the reader returns near the bottom. Day separators reflect the actual message date in Europe/Kyiv, including midnight boundaries; only today's group is labeled Today. The existing order rail remains available at its established desktop breakpoint.

The editor has explicit localized Collapse/Expand controls with synchronized `aria-expanded` and `aria-controls`. Collapsing hides, rather than unmounts, the editor, validation and draft-source controls. Text, selected draft, idempotency state, validation errors and in-progress requests remain intact. The collapsed bar previews the current text without claiming unsent edits were saved to the server. Collapse retains focus on the trigger; expansion focuses the editable textarea, or retains trigger focus when replying is disabled. New automatic drafts do not steal focus while collapsed. Switching conversations and reloading open the editor; unsent manual edits are not newly persisted by this change. Scrolling remains pinned only when the reader was already near the latest message.

Provider eligibility, copy-only Facebook and post-24-hour AI rules, stale-draft checks, field validation, delivery status and explicit manager confirmation are unchanged. An expired AI draft can remain editable/copyable even when transport is disabled; starting a separate manual reply still uses the existing capability checks.

### Compact conversation view, 21 December 2026

At widths up to 920 CSS px, the selected thread fills the available viewport. Back returns to the filtered inbox and its workspace navigation. The order dialog and triage actions stay in the thread header. Dynamic viewport height and a visual viewport adjustment accommodate on-screen keyboards at normal scale. Resizing follows the latest message only for readers already near the bottom.

Group adjacent messages from the same sender and direction within five minutes on the same Kyiv calendar day. Display an incoming avatar at the end of each group. Retain each timestamp in the DOM and on the bubble title, showing the group time alongside the bubble. Delivery and retry details can wrap onto a separate line. Channel links keep their localized accessible label and destination.

The reply field opens at one line and grows up to the CSS limit, then scrolls. Copy-only actions remain labeled and reachable below independently scrolling draft content. The manager still explicitly chooses send or copy. The mobile collapsed bar shows the action and reply type, with a text preview at larger widths.

Verification and remaining live gates: [inbox redesign acceptance](../../acceptance/inbox-redesign-2026-12-02.md).

## Architecture

The durable PostgreSQL message record is the outbox. `Conversation` and `Message` use forced row-level security; the API and delivery worker load and mutate them only inside the authenticated or validated job tenant's transaction-local context. The request flow is:

1. The client creates a random idempotency key and submits the message text.
2. The NestJS API authorizes the tenant membership, verifies the tenant-bound conversation and active Instagram connection, and creates one `OUTBOUND` message with status `PENDING`.
3. A BullMQ dispatch wakes the worker. If Redis dispatch fails after the database commit, the worker's periodic outbox scan still discovers the pending record through a bounded security-definer function that returns only tenant/message IDs. That function is unavailable to the API and never returns message text or customer data.
4. The worker claims the record atomically as `SENDING`, rechecks the latest inbound timestamp, decrypts the tenant credential server-side, and calls the Meta Instagram Send API with the standard request or the manual-only `HUMAN_AGENT` tag.
5. The worker records `SENT` plus the provider message ID and evaluates the existing confirmed-order trigger once, or records a sanitized failure and retry metadata.
6. The client polling response updates the existing bubble without remounting the workspace page.
7. A later Meta echo webhook reconciles with the local outbound message and does not create a second message.

Only the API and worker can access encrypted Instagram credentials. Access tokens, provider response bodies, and customer message text are excluded from structured logs.

## Data model

Add an outbound delivery state with these values:

- `PENDING`: durably accepted and waiting for a worker;
- `SENDING`: leased by a worker;
- `SENT`: Meta accepted the message;
- `FAILED`: Meta explicitly rejected the attempt and a controlled retry can be offered;
- `UNKNOWN`: the request may have reached Meta, so automatic retry is prohibited until an echo resolves it.

Message records gain nullable outbound-only fields:

- `clientIdempotencyKey` — unique inside the tenant;
- `sentByUserId` — the tenant member who initiated the message;
- `providerMessageId` — Meta's message identifier when accepted;
- `deliveryStatus`;
- `deliveryAttempts`;
- `deliveryLeaseId` and `deliveryLeaseExpiresAt`;
- `nextDeliveryAttemptAt`;
- `lastDeliveryAttemptAt`;
- `deliveryErrorCode` — a controlled internal code, never raw provider text.

Inbound messages retain no artificial delivery status. Database uniqueness covers the existing external message identity and the new tenant/client idempotency key. The conversation's `lastMessageAt` is updated when the outgoing message is accepted locally.

## API contract

`POST /api/conversations/:conversationId/messages`

- membership: owner or manager in the current tenant;
- CSRF required;
- body: `{ text, idempotencyKey }`;
- validates trimmed text length `1..1000`;
- returns the existing message when the same tenant and idempotency key are replayed;
- returns the created message with `PENDING` status otherwise;
- does not accept tenant IDs, credentials, sender IDs, or provider IDs from the browser.

`POST /api/conversations/:conversationId/messages/:messageId/retry`

- membership and CSRF requirements match message creation;
- permits only a tenant-bound outbound message in `FAILED` with a safe retry code and an active connection;
- resets controlled retry fields and returns `PENDING`;
- repeated retry clicks are idempotent and cannot create a new row.

The existing conversation detail response includes outbound delivery status, retry availability, and a safe localized error code. It never returns credential data or raw Meta failures.

## Meta adapter

Extend the existing `MetaInstagramClient` with a narrow text-send method. It sends a bearer token in the authorization header and the recipient participant ID plus text in the documented request body. The adapter validates the response and exposes only normalized success metadata or a sanitized `MetaInstagramError`.

Explicit rate-limit responses that confirm rejection may be retried with bounded exponential backoff. Network timeouts and ambiguous Meta `5xx` responses become `UNKNOWN` and are never retried automatically. Only an invalid credential marks the tenant connection as requiring reconnection. Human Agent rejection is terminal for that message, keeps the valid connection active, and reports that the extended manual-reply capability is unavailable. Other explicit permanent request failures become `FAILED` without deleting the local conversation or message.

## Echo reconciliation and order triggers

Meta echo webhooks continue through the verified webhook ingestion pipeline. Reconciliation first uses the provider message ID. Where Meta does not return a usable correlation identifier, it uses a narrowly bounded tenant, conversation, direction, normalized text, and timestamp match. A matched echo updates the local message instead of inserting another one.

The existing confirmed-order phrase detector runs once against the canonical outbound message. A confirmation reply sent from AutoSale can therefore start order recognition, while the later echo replay is deduplicated by the same event/message constraints.

## Recovery and concurrency

Workers acquire a database lease before sending. An expired lease is recoverable after a worker crash. A periodic outbox scan queues eligible `PENDING` records and expired `SENDING` records, so PostgreSQL remains the source of truth and a Redis outage cannot strand accepted messages.

Retry attempts update the same row. The client idempotency key protects browser retries; provider and webhook uniqueness protect callback replay. It cannot provide provider-side idempotency, so an ambiguous delivery is held in `UNKNOWN` until a matching echo arrives and is never retried automatically.

## Security and privacy

- Every read and mutation is constrained by the authenticated principal's tenant.
- CSRF protection is mandatory for send and retry mutations.
- The browser never supplies or receives Instagram access tokens.
- Logs contain request/message IDs, state transitions, latency, and controlled error codes, but not message text, tokens, or raw provider payloads.
- The existing connection cipher decrypts credentials only at the worker call boundary.
- Rate limiting applies per tenant and user to prevent accidental or abusive message bursts.

## Testing and acceptance

Automated tests cover:

- shared request and response contracts;
- controller membership, CSRF, validation, and tenant isolation;
- service idempotency and inactive-connection rejection;
- Meta adapter request shape and sanitized errors;
- worker claiming, standard and Human Agent send modes, 7-day expiry, unavailable Human Agent capability, explicit safe retry, ambiguous delivery, terminal failure, expired lease recovery, and duplicate-job safety;
- webhook echo reconciliation and exactly-once trigger behavior;
- composer validation, optimistic bubble, polling, sent/failed states, retry, and inactive-connection UX;
- production builds and database migration safety.

Browser acceptance uses a fixture connection first. Real Meta acceptance is completed after the Meta application grants the required messaging role and permissions: send one reply from AutoSale, observe it once in Instagram and once in AutoSale, then send the configured confirmation phrase and verify one order-recognition run.

### Participant avatars

The list, thread and header use ConversationAvatar. Missing images and loading errors show the participant's initials. A new versioned URL gets a new load attempt. The authenticated, tenant-scoped endpoint is /api/media/participants/:id/avatar. Existing /api/media/instagram-profiles/:id/avatar links retain identical access controls and private cache headers.

## Catalogue photos

The Instagram composer offers a separate, explicit photo action in the standard 24-hour window. The manager selects one active product and up to five photos. Sending keeps the text draft intact. Each photo has its own message, status and idempotency key. Numbers indicate selection order. Deselecting closes the gap and reselecting appends to the end. The API stores strictly increasing source timestamps within each batch. Only the oldest pending or sending local Instagram photo in the conversation can claim delivery. Later photos wait for reconciliation without consuming attempts, including during rate limit backoff. Terminal results release the next photo. This orders requests to Meta, which controls final display in Direct. No HUMAN_AGENT fallback, automatic sends, or order trigger for image delivery.

- GET /api/conversations/:id/photo-products supports search and paging or a draftId. Suggestions come from the latest inbound message's READY draft, preserving its source ordering and requiring exact product revision matches. The model receives no new image data or credentials. A suggestion never selects a photo for sending.
- POST /api/conversations/:id/photos accepts the product ID and revision, latest inbound ID and selected local paths with UUID keys. Both endpoints require manager access. The API resolves only locally stored uploads and linked workbook pictures, never remote URLs. The API checks the conversation, tenant lifecycle, connection, window, limit and active product links before rendering and before committing the batch. Replay with the same keys returns the existing messages.
- The API stores private JPEG snapshots under the tenant Instagram prefix. Conversation history uses authenticated /api/media/:id. The worker issues an encrypted five-minute ticket scoped to one tenant and attachment, for GET /api/media/instagram-reply/photo.jpg. The ticket endpoint only serves an outbound Instagram JPEG in an eligible delivery state. Keep APP_PUBLIC_URL publicly reachable over HTTPS and INTEGRATION_ENCRYPTION_KEY identical on API and worker. Do not record ticket query strings.
- One selected photo produces one local message. When the Instagram echo matches its provider ID, acknowledge delivery but do not copy the returned media again or start order recognition. Older messages with both a catalogue snapshot and its echo show only the snapshot. Ordinary Instagram attachments remain unchanged.
- A photo request supersedes an earlier stock question. A single exact product reference in a photo-only automatic request gets a follow-up about photo details without claiming a file has been sent. Explicit stock, price and shipping-date checks still apply. The text draft and the manager's photo action remain independent.
- A controlled live Direct test confirmed the exact SKU suggestion and one image on the recipient side. The test exposed duplicate previews and unrelated availability text. Regression coverage lives in instagram.processor.spec.ts, conversations.service.spec.ts and reply-draft.processor.spec.ts.
- Live follow-up with a temporary SKU and two distinct illustrations confirmed the automatic photo clarification, correct suggestion, one upload selection, two delivered Direct images and two single-attachment messages after reload. Before serialization Direct displayed the pair in reverse order.
- Ordered follow-up: the isolated production picker component sent [2, 1] to a local test endpoint after a deselection and reselection. Verified badges at 375, 768 and 1440 px. The active browser session was a platform administrator, so the production send used ConversationsService with the same order in the authorized test conversation. Two SENT rows, one attempt and one copied attachment each, matching webhook order and matching Direct display after reload. The signed-in merchant click-through was not exercised in this run.
- Roll out worker before API and web. No schema change. Test with an inbound message from an authorized Instagram account and confirm receipt separately from the API response. Never message a real customer for acceptance.
