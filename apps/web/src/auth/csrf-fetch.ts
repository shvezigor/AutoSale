export async function mutatingFetch(path: string, init: RequestInit & { onUploadProgress?: (percent: number) => void }): Promise<Response> {
  const csrfResponse = await fetch('/api/auth/csrf', {
    method: 'POST',
    ...(init.onUploadProgress ? { signal: AbortSignal.timeout(30_000) } : {}),
  });
  if (!csrfResponse.ok) return csrfResponse;
  const { token } = await csrfResponse.json() as { token: string };
  const headers = new Headers(init.headers);
  headers.set('x-csrf-token', token);
  if (init.onUploadProgress && init.body instanceof FormData && (init.method === 'POST' || init.method === 'PATCH')) {
    return uploadForm(path, init.method, init.body, headers, init.onUploadProgress);
  }
  return fetch(path, { ...init, headers: Object.fromEntries(headers.entries()) });
}

// Browser fetch has no upload progress events. Retain the same CSRF boundary for uploads.
function uploadForm(path: string, method: 'POST' | 'PATCH', body: FormData, headers: Headers, report: (percent: number) => void) {
  return new Promise<Response>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let idle: number;
    const watch = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(() => xhr.abort(), 90_000);
    };
    xhr.upload.onprogress = event => {
      watch();
      if (event.lengthComputable && event.total) report(Math.floor(100 * event.loaded / event.total));
    };
    xhr.upload.onload = () => { watch(); report(100); };
    xhr.onloadend = () => window.clearTimeout(idle);
    xhr.onerror = () => reject(new TypeError('Upload failed'));
    xhr.onabort = xhr.ontimeout = () => reject(new DOMException('Upload timed out', 'TimeoutError'));
    xhr.onload = () => {
      if (!xhr.status) return reject(new TypeError('Upload failed'));
      resolve(new Response(xhr.status === 204 ? null : xhr.responseText, {
        status: xhr.status, headers: { 'content-type': xhr.getResponseHeader('content-type') ?? '' },
      }));
    };
    xhr.open(method, path);
    xhr.timeout = 600_000;
    headers.forEach((value, name) => xhr.setRequestHeader(name, value));
    xhr.send(body);
    watch();
  });
}
