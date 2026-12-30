export interface MetaInstagramClientConfig {
  appId: string;
  appSecret: string;
  graphVersion: string;
  fetch?: typeof fetch;
}

export interface MetaInstagramAuthorizationInput {
  state: string;
  redirectUri: string;
}

export interface MetaInstagramCodeExchangeInput {
  code: string;
  redirectUri: string;
}

export interface MetaInstagramToken {
  accessToken: string;
  expiresIn: number;
  grantedScopes: string[];
}

export interface MetaInstagramIdentity {
  accountId: string;
  username: string | null;
}

export interface MetaInstagramUserProfile {
  name: string | null;
  username: string | null;
  profilePictureUrl: string | null;
}

export interface MetaInstagramSendResult {
  recipientId: string;
  messageId: string;
}

export type MetaInstagramReplyMode = 'STANDARD' | 'HUMAN_AGENT' | 'EXPIRED';
export type MetaInstagramProviderReason = 'CLIENT_SECRET' | 'REDIRECT_URI' | 'ACCESS_RESTRICTED' | 'AUTHORIZATION_CODE' | 'ACCESS_TOKEN';

const STANDARD_REPLY_WINDOW_MS = 24 * 60 * 60 * 1_000;
const HUMAN_AGENT_REPLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1_000;

export function metaInstagramReplyMode(
  lastInboundAt: Date | null,
  now: Date,
): MetaInstagramReplyMode {
  if (!lastInboundAt) return 'EXPIRED';
  const ageMs = Math.max(0, now.getTime() - lastInboundAt.getTime());
  if (ageMs <= STANDARD_REPLY_WINDOW_MS) return 'STANDARD';
  if (ageMs <= HUMAN_AGENT_REPLY_WINDOW_MS) return 'HUMAN_AGENT';
  return 'EXPIRED';
}

export class MetaInstagramError extends Error {
  constructor(
    readonly status: number | null,
    readonly providerCode: number | string | null,
    readonly isTransient: boolean | null = null,
    readonly errorSubcode: number | null = null,
    readonly responseStage: 'SHORT_LIVED_TOKEN_REQUEST' | 'LONG_LIVED_TOKEN_REQUEST' | 'SHORT_LIVED_TOKEN' | 'LONG_LIVED_TOKEN' | 'IDENTITY' | 'PROFILE' | 'SEND' | null = null,
    readonly responseShape: string | null = null,
    readonly providerReason: MetaInstagramProviderReason | null = null,
  ) {
    super('Meta Instagram API request failed');
    this.name = 'MetaInstagramError';
  }
}

export class MetaInstagramClient {
  private readonly fetchFn: typeof fetch;
  private readonly graphBaseUrl: URL;

  constructor(private readonly config: MetaInstagramClientConfig) {
    this.fetchFn = config.fetch ?? fetch;
    this.graphBaseUrl = new URL(`https://graph.instagram.com/${config.graphVersion.replace(/^\/+|\/+$/g, '')}/`);
  }

  getAuthorizationUrl(input: MetaInstagramAuthorizationInput): string {
    const url = new URL('https://www.instagram.com/oauth/authorize');
    url.search = new URLSearchParams({
      enable_fb_login: '0',
      force_authentication: '1',
      client_id: this.config.appId,
      redirect_uri: input.redirectUri,
      response_type: 'code',
      scope: 'instagram_business_basic,instagram_business_manage_messages',
      state: input.state,
    }).toString();
    return url.toString();
  }

  async exchangeCode(input: MetaInstagramCodeExchangeInput): Promise<MetaInstagramToken> {
    const body = new URLSearchParams({
      client_id: this.config.appId,
      client_secret: this.config.appSecret,
      grant_type: 'authorization_code',
      redirect_uri: input.redirectUri,
      code: input.code,
    });
    const payload = await this.tokenRequestJson('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    }, 'SHORT_LIVED_TOKEN_REQUEST');

    const shortLived = parseShortLivedToken(payload);
    const longLivedUrl = new URL('https://graph.instagram.com/access_token');
    longLivedUrl.search = new URLSearchParams({
      grant_type: 'ig_exchange_token',
      client_secret: this.config.appSecret,
      access_token: shortLived.accessToken,
    }).toString();
    const longLivedPayload = await this.tokenRequestJson(longLivedUrl, { method: 'GET' }, 'LONG_LIVED_TOKEN_REQUEST');

    if (!isRecord(longLivedPayload) || typeof longLivedPayload.access_token !== 'string' || typeof longLivedPayload.expires_in !== 'number' || !Number.isFinite(longLivedPayload.expires_in) || longLivedPayload.expires_in <= 0) throw new MetaInstagramError(200, null, null, null, 'LONG_LIVED_TOKEN');
    return {
      accessToken: longLivedPayload.access_token,
      expiresIn: longLivedPayload.expires_in,
      grantedScopes: shortLived.grantedScopes,
    };
  }

  async getIdentity(accessToken: string): Promise<MetaInstagramIdentity> {
    const url = this.graphUrl('me');
    url.searchParams.set('fields', 'user_id,username');
    const payload = await this.requestJson(url, this.authorized(accessToken));

    const entry = isRecord(payload) && Array.isArray(payload.data) ? payload.data[0] : payload;
    if (!isRecord(entry) || typeof entry.user_id !== 'string' || (entry.username !== undefined && entry.username !== null && typeof entry.username !== 'string')) {
      throw new MetaInstagramError(200, null, null, null, 'IDENTITY');
    }
    return { accountId: entry.user_id, username: typeof entry.username === 'string' ? entry.username : null };
  }

  async getUserProfile(
    participantId: string,
    accessToken: string,
  ): Promise<MetaInstagramUserProfile> {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(participantId)) {
      throw new Error('Invalid Instagram participant id');
    }

    const url = this.graphUrl(participantId);
    url.searchParams.set('fields', 'name,username,profile_pic');
    const payload = await this.requestJson(url, this.authorized(accessToken));
    if (
      !isRecord(payload) ||
      !isOptionalNullableString(payload.name) ||
      !isOptionalNullableString(payload.username) ||
      !isOptionalNullableString(payload.profile_pic)
    ) {
      throw new MetaInstagramError(200, null, null, null, 'PROFILE');
    }

    return {
      name: typeof payload.name === 'string' ? payload.name : null,
      username: typeof payload.username === 'string' ? payload.username : null,
      profilePictureUrl: typeof payload.profile_pic === 'string' ? payload.profile_pic : null,
    };
  }

  async sendText(
    accountId: string,
    recipientId: string,
    text: string,
    accessToken: string,
    options: { humanAgent?: boolean } = {},
  ): Promise<MetaInstagramSendResult> {
    if (text.trim().length === 0 || text.length > 1_000) {
      throw new Error('Invalid Instagram message text');
    }
    return this.sendMessage(accountId, recipientId, { text }, accessToken, options.humanAgent);
  }

  async sendImage(accountId: string, recipientId: string, url: string, accessToken: string) {
    if (new URL(url).protocol !== 'https:') throw new Error('Instagram requires HTTPS media');
    return this.sendMessage(accountId, recipientId, { attachment: { type: 'image', payload: { url } } }, accessToken);
  }

  private async sendMessage(
    accountId: string, recipientId: string,
    message: { text: string } | { attachment: { type: 'image'; payload: { url: string } } },
    accessToken: string, humanAgent = false,
  ): Promise<MetaInstagramSendResult> {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(accountId)) {
      throw new Error('Invalid Instagram account id');
    }
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(recipientId)) {
      throw new Error('Invalid Instagram participant id');
    }

    let payload: unknown;
    try {
      payload = await this.requestJson(this.graphUrl(`${accountId}/messages`), {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message,
          ...(humanAgent ? { tag: 'HUMAN_AGENT' } : {}),
        }),
      });
    } catch (error) {
      if (error instanceof MetaInstagramError) {
        throw new MetaInstagramError(
          error.status,
          error.providerCode,
          error.isTransient,
          error.errorSubcode,
          'SEND',
        );
      }
      throw error;
    }

    if (
      !isRecord(payload) ||
      typeof payload.recipient_id !== 'string' ||
      payload.recipient_id.length === 0 ||
      typeof payload.message_id !== 'string' ||
      payload.message_id.length === 0
    ) {
      throw new MetaInstagramError(200, null, null, null, 'SEND');
    }

    return {
      recipientId: payload.recipient_id,
      messageId: payload.message_id,
    };
  }


  async subscribe(accessToken: string): Promise<void> {
    await this.requestVoid(this.graphUrl('me/subscribed_apps'), {
      ...this.authorized(accessToken),
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ subscribed_fields: 'messages' }),
    });
  }

  async unsubscribe(accessToken: string): Promise<void> {
    await this.requestVoid(this.graphUrl('me/subscribed_apps'), { ...this.authorized(accessToken), method: 'DELETE' });
  }

  async revoke(_accessToken: string): Promise<void> {
    // Instagram Login does not expose the Facebook Graph permissions edge.
    // Disconnect is completed by unsubscribing webhooks and deleting local access.
  }

  private graphUrl(path: string): URL {
    return new URL(path, this.graphBaseUrl);
  }

  private authorized(accessToken: string): RequestInit {
    return { headers: { authorization: `Bearer ${accessToken}` } };
  }

  private async requestJson(url: URL | string, init: RequestInit): Promise<unknown> {
    const response = await this.request(url, init);
    try {
      return await response.json();
    } catch {
      throw new MetaInstagramError(response.status, null);
    }
  }

  private async tokenRequestJson(
    url: URL | string,
    init: RequestInit,
    stage: 'SHORT_LIVED_TOKEN_REQUEST' | 'LONG_LIVED_TOKEN_REQUEST',
  ): Promise<unknown> {
    try {
      return await this.requestJson(url, init);
    } catch (error) {
      if (!(error instanceof MetaInstagramError)) throw error;
      throw new MetaInstagramError(
        error.status,
        error.providerCode,
        error.isTransient,
        error.errorSubcode,
        stage,
        error.responseShape,
        error.providerReason,
      );
    }
  }

  private async requestVoid(url: URL | string, init: RequestInit): Promise<void> {
    const response = await this.request(url, init);
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new MetaInstagramError(response.status, null);
    }
    if (!isRecord(payload) || payload.success !== true) {
      throw new MetaInstagramError(response.status, null);
    }
  }

  private async request(url: URL | string, init: RequestInit): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchFn(url, { ...init, signal: AbortSignal.timeout(10_000) });
    } catch {
      throw new MetaInstagramError(null, null);
    }

    if (response.ok) return response;
    throw await this.providerError(response);
  }

  private async providerError(response: Response): Promise<MetaInstagramError> {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    return new MetaInstagramError(
      response.status,
      providerCode(payload),
      providerIsTransient(payload),
      providerErrorSubcode(payload),
      null,
      null,
      providerReason(payload),
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isOptionalNullableString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'string';
}

function providerCode(payload: unknown): number | string | null {
  if (!isRecord(payload)) return null;
  const { code } = isRecord(payload.error) ? payload.error : payload;
  return typeof code === 'number' || typeof code === 'string' ? code : null;
}

function providerReason(payload: unknown): MetaInstagramProviderReason | null {
  if (!isRecord(payload)) return null;
  const error = isRecord(payload.error) ? payload.error : payload;
  const message = typeof error.message === 'string'
    ? error.message.toLowerCase()
    : typeof error.error_message === 'string'
      ? error.error_message.toLowerCase()
      : '';
  if (/client[_ ]secret|app[_ ]secret|secret key/.test(message)) return 'CLIENT_SECRET';
  if (/redirect[_ ]uri|redirect url/.test(message)) return 'REDIRECT_URI';
  if (/advanced access|not approved|not authorized|not permitted|permission/.test(message)) return 'ACCESS_RESTRICTED';
  if (/authorization code|verification code/.test(message)) return 'AUTHORIZATION_CODE';
  if (/access token/.test(message)) return 'ACCESS_TOKEN';
  return null;
}

function providerIsTransient(payload: unknown): boolean | null {
  if (!isRecord(payload) || !isRecord(payload.error)) return null;
  return typeof payload.error.is_transient === 'boolean' ? payload.error.is_transient : null;
}

function providerErrorSubcode(payload: unknown): number | null {
  if (!isRecord(payload) || !isRecord(payload.error)) return null;
  const { error_subcode: errorSubcode } = payload.error;
  return typeof errorSubcode === 'number' && Number.isInteger(errorSubcode) ? errorSubcode : null;
}

function parseShortLivedToken(payload: unknown): { accessToken: string; grantedScopes: string[] } {
  const entry = isRecord(payload) && Array.isArray(payload.data) ? payload.data[0] : payload;
  const permissions = isRecord(entry) && typeof entry.permissions === 'string'
    ? entry.permissions.split(',')
    : isRecord(entry) && Array.isArray(entry.permissions) && entry.permissions.every((scope) => typeof scope === 'string')
      ? entry.permissions
      : null;
  if (
    !isRecord(entry) ||
    typeof entry.access_token !== 'string' ||
    (typeof entry.user_id !== 'string' && typeof entry.user_id !== 'number') ||
    permissions === null
  ) {
    throw new MetaInstagramError(200, null, null, null, 'SHORT_LIVED_TOKEN', safeResponseShape(payload));
  }
  return {
    accessToken: entry.access_token,
    grantedScopes: [...new Set(permissions.map((scope) => scope.trim()).filter(Boolean))].sort(),
  };
}

function safeResponseShape(payload: unknown): string {
  const topKeys = isRecord(payload) ? Object.keys(payload).sort().join(',') : '-';
  const data = isRecord(payload) ? payload.data : undefined;
  const entry = Array.isArray(data) ? data[0] : undefined;
  const entryKeys = isRecord(entry) ? Object.keys(entry).sort().join(',') : '-';
  const kind = (value: unknown): string => Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value;
  return [
    `topKeys:${topKeys}`,
    `data:${kind(data)}`,
    `entryKeys:${entryKeys}`,
    `access_token:${kind(isRecord(entry) ? entry.access_token : undefined)}`,
    `user_id:${kind(isRecord(entry) ? entry.user_id : undefined)}`,
    `permissions:${kind(isRecord(entry) ? entry.permissions : undefined)}`,
  ].join(';');
}
