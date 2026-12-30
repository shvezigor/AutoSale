import { afterEach, describe, expect, it, vi } from 'vitest';

import { mutatingFetch } from './csrf-fetch';

afterEach(() => vi.unstubAllGlobals());

describe('mutatingFetch', () => {
  it('binds a CSRF token to authenticated mutations', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ token: 'csrf-token' }) })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    await mutatingFetch('/api/orders/id/approve', { method: 'POST' });

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/orders/id/approve', expect.objectContaining({ headers: expect.objectContaining({ 'x-csrf-token': 'csrf-token' }) }));
  });
});

it('keeps CSRF protection and aborts a stalled upload after the last progress event', async () => {
  vi.useFakeTimers();
  try {
    const xhr = {
      upload: {} as { onprogress: (event: object) => void },
      open: vi.fn(), send: vi.fn(), setRequestHeader: vi.fn(),
      onabort: () => {}, abort: vi.fn(() => xhr.onabort()),
    };
    vi.stubGlobal('XMLHttpRequest', class { constructor() { return xhr; } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ token: 'fixture' }) }));
    const onUploadProgress = vi.fn();
    const result = mutatingFetch('/api/catalogue/imports/upload', { method: 'POST', body: new FormData(), onUploadProgress });
    const rejection = expect(result).rejects.toMatchObject({ name: 'TimeoutError' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(xhr.setRequestHeader).toHaveBeenCalledWith('x-csrf-token', 'fixture');
    xhr.upload.onprogress({ lengthComputable: true, loaded: 6, total: 10 });
    expect(onUploadProgress).toHaveBeenCalledWith(60);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(xhr.abort).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    await rejection;
  } finally { vi.useRealTimers(); }
});
