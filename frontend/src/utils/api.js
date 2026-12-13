const API_BASE = import.meta.env.VITE_API_URL || '/api';
const BACKEND_ORIGIN = import.meta.env.VITE_SOCKET_URL || '';

export function getToken() {
  return localStorage.getItem('kord_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('kord_token', token);
  } else {
    localStorage.removeItem('kord_token');
  }
}

export function resolveAssetUrl(url) {
  if (!url) return '';
  if (url.startsWith('http') || url.startsWith('data:') || url.startsWith('blob:')) return url;
  if (BACKEND_ORIGIN && url.startsWith('/uploads')) {
    return `${BACKEND_ORIGIN}${url}`;
  }
  return url;
}

/**
 * Download an attachment. Files with a server id go through the authenticated endpoint
 * with a bearer header, so the session token never appears in a URL.
 */
export async function downloadAttachment(attachment) {
  const name = attachment?.originalName || attachment?.filename || 'download';

  const save = (href) => {
    const link = document.createElement('a');
    link.href = href;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  if (!attachment?.id) {
    save(resolveAssetUrl(attachment?.url));
    return;
  }

  const token = getToken();
  const res = await fetch(`${API_BASE}/files/${attachment.id}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || 'Download failed');
  }

  const blobUrl = URL.createObjectURL(await res.blob());
  save(blobUrl);
  URL.revokeObjectURL(blobUrl);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {}),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message = typeof data === 'object' && data?.error ? data.error : 'Request failed';
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  get: (path) => request(path, { method: 'GET' }),
  post: (path, body) =>
    request(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body || {}),
    }),
  patch: (path, body) =>
    request(path, {
      method: 'PATCH',
      body: JSON.stringify(body || {}),
    }),
  delete: (path) => request(path, { method: 'DELETE' }),

  /**
   * Upload files via XHR to report real-time upload progress percentage.
   */
  uploadFiles: (fileList, onProgress, meta) =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      Array.from(fileList).forEach((file) => formData.append('files', file));
      if (meta && typeof meta === 'object') {
        Object.entries(meta).forEach(([key, value]) => {
          if (value === undefined || value === null) return;
          formData.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
        });
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/files/upload`);
      const token = getToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && typeof onProgress === 'function') {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(json);
          } else {
            reject(new Error(json.error || 'Upload failed'));
          }
        } catch {
          reject(new Error('Invalid server response during upload'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading file'));
      xhr.send(formData);
    }),
};
