'use client';

import { useEffect, useRef, useState } from 'react';
import { mutatingFetch } from '../auth/csrf-fetch';
import { useI18n } from '../i18n/i18n-provider';
import { localizeApiError } from '../i18n/error-message';

export type GooglePickerSelection = { fileId: string; name: string; excel?: boolean };
export type GooglePickerLauncher = () => Promise<GooglePickerSelection | null>;

export function GooglePickerButton({
  label,
  connected = true,
  intent = 'catalogue',
  navigate = (url) => window.location.assign(url),
  autoOpen = false,
  disabled = false,
  onSelected,
  pickerLauncher,
}: {
  label?: string;
  connected?: boolean;
  intent?: 'catalogue' | 'orders';
  navigate?: (url: string) => void;
  autoOpen?: boolean;
  disabled?: boolean;
  onSelected: (selection: GooglePickerSelection) => void;
  pickerLauncher?: GooglePickerLauncher;
}) {
  const { t } = useI18n();
  const buttonLabel = label ?? t('googlePicker.choose');
  const [pending, setPending] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const autoOpened = useRef(false);

  useEffect(() => {
    if (!autoOpen || autoOpened.current || disabled) return;
    autoOpened.current = true;
    void choose();
  }, [autoOpen, disabled]);

  async function choose() {
    setPending(true);
    setError(null);
    try {
      if (!connected) {
        const response = await mutatingFetch('/api/integrations/google/connect', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ returnPath: `/settings?tab=data&action=pick-${intent}` }),
        });
        const body = await response.json() as { authorizationUrl?: string; message?: string; code?: string };
        if (!response.ok || !body.authorizationUrl) throw body;
        navigate(body.authorizationUrl);
        return;
      }
      const selection = await (pickerLauncher ?? (() => openGooglePicker(t('googlePicker.defaultSheetName'), intent === 'orders')))();
      if (selection) {
        setSelectedName(selection.name);
        onSelected(selection);
      }
    } catch (reason) {
      setError(pickerLauncher ? t('googlePicker.openFailed') : localizeApiError(reason, t));
    } finally {
      setPending(false);
    }
  }

  return <div className="google-picker-control">
    <button type="button" className="secondary-button settings-control settings-control-secondary" disabled={disabled || pending} onClick={() => void choose()}>
      {pending ? t('googlePicker.opening') : buttonLabel}
    </button>
    {selectedName && <span className="save-success">{t('googlePicker.selected', { name: selectedName })}</span>}
    {error && <span className="save-error" role="alert">{error}</span>}
  </div>;
}

let pickerScriptPromise: Promise<void> | null = null;

async function openGooglePicker(defaultSheetName: string, allowExcel: boolean): Promise<GooglePickerSelection | null> {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY;
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID;
  if (!apiKey || !clientId) throw new Error('Google Picker is not configured');

  const tokenResponse = await fetch('/api/integrations/google/access-token', { cache: 'no-store' });
  if (!tokenResponse.ok) throw new Error('Google access token unavailable');
  const tokenBody = await tokenResponse.json() as { accessToken?: unknown };
  if (typeof tokenBody.accessToken !== 'string') throw new Error('Google access token invalid');

  await loadPickerScript();
  return await buildPicker(tokenBody.accessToken, apiKey, clientId.split('-')[0] ?? '', defaultSheetName, allowExcel);
}

function loadPickerScript(): Promise<void> {
  if (pickerScriptPromise) return pickerScriptPromise;
  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-autosale-google-picker]');
    const script = existing ?? document.createElement('script');
    if (!existing) {
      script.src = 'https://apis.google.com/js/api.js';
      script.async = true;
      script.dataset.autosaleGooglePicker = 'true';
      document.head.appendChild(script);
    }
    const loadModule = () => window.gapi.load('picker', { callback: () => resolve(), onerror: reject });
    if (window.gapi) loadModule();
    else {
      script.addEventListener('load', loadModule, { once: true });
      script.addEventListener('error', reject, { once: true });
    }
  }).catch((error) => {
    pickerScriptPromise = null;
    throw error;
  });
  pickerScriptPromise = promise;
  return promise;
}

function buildPicker(accessToken: string, apiKey: string, appId: string, defaultSheetName: string, allowExcel: boolean): Promise<GooglePickerSelection | null> {
  return new Promise((resolve) => {
    const view = new window.google.picker.DocsView()
      .setMimeTypes('application/vnd.google-apps.spreadsheet' + (allowExcel ? ',application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : ''))
      .setSelectFolderEnabled(false);
    const builder = new window.google.picker.PickerBuilder()
      .setOAuthToken(accessToken)
      .setDeveloperKey(apiKey)
      .addView(view)
      .setCallback((data) => {
        if (data.action === window.google.picker.Action.PICKED) {
          const document = data.docs?.[0];
          resolve(document && typeof document.id === 'string'
            ? { fileId: document.id, ...(allowExcel && (document.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              || (!document.mimeType && /\.xlsx$/i.test(String(document.name)))) ? { excel: true } : {}), name: typeof document.name === 'string' ? document.name : defaultSheetName }
            : null);
        } else if (data.action === window.google.picker.Action.CANCEL) resolve(null);
      });
    if (appId) builder.setAppId(appId);
    builder.build().setVisible(true);
  });
}

declare global {
  interface Window {
    gapi: { load: (module: string, options: { callback: () => void; onerror: (error?: unknown) => void }) => void };
    google: {
      picker: {
        Action: { PICKED: string; CANCEL: string };
        DocsView: new () => GooglePickerDocsView;
        PickerBuilder: new () => GooglePickerBuilder;
      };
    };
  }
}

type GooglePickerBuilder = {
  setOAuthToken(value: string): GooglePickerBuilder;
  setDeveloperKey(value: string): GooglePickerBuilder;
  setAppId(value: string): GooglePickerBuilder;
  addView(value: unknown): GooglePickerBuilder;
  setCallback(value: (data: { action?: string; docs?: Array<{ id?: unknown; name?: unknown; mimeType?: unknown }> }) => void): GooglePickerBuilder;
  build(): { setVisible(value: boolean): void };
};

type GooglePickerDocsView = {
  setMimeTypes(value: string): GooglePickerDocsView;
  setSelectFolderEnabled(value: boolean): GooglePickerDocsView;
};
