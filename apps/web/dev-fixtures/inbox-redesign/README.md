# Fictional inbox redesign acceptance

Run `pnpm exec vite --config apps/web/dev-fixtures/inbox-redesign/vite.config.mjs` from the repository root and open `http://127.0.0.1:4178/`.

This local-only page mounts the production InboxShell, list, triage controls, MessageThread and SocialReplyComposer with production CSS. All names, identifiers and messages are fictional. It has no production credentials, database or provider access. The notice replaces the persistent workspace header; the unchanged order rail is hidden in this focused preview. The system font fallback stands in for the Next-loaded font.

Conversations exercise: Стелі Простір — post-24h AI copy-only; Олена — manually authored local send; Ігор — provider unavailable/retry failure; Катерина — Facebook copy-only; Андрій — disabled reply window. Remaining rows exercise list layout. Status changes and the one allowed local send are held in process memory and survive browser reload, not server restart. Every other send is rejected. `GET /api/__fixture/stats` exposes only the local send counter.

Check keyboard collapse/expand, focus, text/error/draft retention, copying, validation, local send/reload, date groups, provider failure/retry, disabled capability, triage menus/empty filters and 320/768/1024/1440px widths. This fixture is not evidence of actual provider delivery or a production account acceptance.
