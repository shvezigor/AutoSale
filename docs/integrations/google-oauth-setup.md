# Google OAuth and Picker setup

Sales AITO uses one Google Cloud project per environment. Production tenants authorize the Sales AITO OAuth web client and explicitly select spreadsheets through Google Picker. Customers never receive or upload OAuth secrets.

## APIs

Enable Google Sheets API, Google Drive API, and Google Picker API in the project.

## OAuth web client

Configure Google Auth Platform for an external audience and create a Web application client.

- Production JavaScript origin: `https://sales-aito.com`
- Production redirect URI: `https://sales-aito.com/api/integrations/google/callback`
- Scope requested by Sales AITO: `https://www.googleapis.com/auth/drive.file`

Use separate development and production clients. Development may use `http://localhost/api/integrations/google/callback`; production callbacks must use HTTPS.

Configure the Sales AITO name, support email, homepage, privacy policy, terms, authorized domain, and current developer contacts before requesting verification.

## Public customer access

The Google Auth Platform audience must be **External** and the publishing status must be **In production**. In **Testing**, only explicitly listed test users can authorize the Drive connection; Google returns `403 access_denied` to other customers even when the redirect URI and application code are correct. Do not use the test-user list as the customer onboarding path.

In the production Google Cloud project, keep the consent screen's Data Access list aligned with the application's actual requests: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` for Google Sign-In, and `https://www.googleapis.com/auth/drive.file` for the separate Sheets connection. `drive.file` is the narrow, non-sensitive per-file scope. Do not replace it with broad Drive scopes, which have different review requirements. Confirm the production OAuth client's JavaScript origin and both callbacks (`/api/integrations/google/callback` and `/api/auth/google/callback`), then publish the app on **Audience**. Check **Verification Center** and complete branding verification when prompted so the displayed name is Sales AITO rather than just the domain.

On 1 December 2026, the production project's audience was changed from **Testing** to **In production**. The four scopes above were registered as non-sensitive, and the Sales AITO branding was verified and published. Google Cloud reported that data-access verification was not required for these scopes. The specific customer who reported `403 access_denied` still needs to retry the connection; a successful external-account OAuth callback, Picker selection, and spreadsheet access have not yet been observed. If the error recurs, first recheck Audience and the client ID used by the deployed service, then capture the new provider error code without recording an authorization code or token.

## Picker key

Create a separate browser API key for Picker. Restrict it to the Google Picker API and the exact production web origin. The key identifies the project but does not authorize spreadsheet access.

## Runtime secrets

- `GOOGLE_OAUTH_CLIENT_ID`: server OAuth client ID.
- `GOOGLE_OAUTH_CLIENT_SECRET`: server-only secret.
- `GOOGLE_OAUTH_REDIRECT_URI`: exact registered callback.
- `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID`: browser client identifier used by Picker.
- `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY`: origin/API-restricted Picker key.

Store server secrets in deployment secret storage or `.env` outside Git. Never put a refresh token, client secret, authorization code, or spreadsheet contents in logs, images, CI artifacts, or browser storage.

## Staging verification

Use a private test spreadsheet. The owner must authorize Google, select that file through Picker, list its tabs, import a catalogue, and export one order. Then revoke the grant and confirm AutoSale requests reconnection without losing internal products or orders.

Run the ordinary browser smoke test with `pnpm test:e2e`. The real provider flow is opt-in:

```sh
E2E_GOOGLE_LIVE=1 E2E_GOOGLE_SPREADSHEET_NAME="AutoSale staging" pnpm test:e2e -- google-oauth-sheets.spec.ts
```

Provide the staging owner credentials through `E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD`. Do not place them in the repository or CI logs. Complete the Google login and consent interactively when Google requires it; do not automate CAPTCHA or MFA.

Acceptance must verify: catalogue mapping review before mutation, one stable `order_id` row after retry/worker restart, preserved internal data after revoked access, reconnect recovery, deleted tab/file errors, and bounded handling of quota responses.
