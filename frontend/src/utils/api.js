const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getStoredToken() {
  return localStorage.getItem('hajirflow_token') || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('hajirflow_token', token);
  } else {
    localStorage.removeItem('hajirflow_token');
  }
}

export class ApiError extends Error {
  constructor(message, status, errors = null, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.data = data;
  }
}

/**
 * Clean fetch wrapper with Bearer JWT authentication and JSON error parsing.
 */
async function request(endpoint, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  let payload = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const message = payload?.message || `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, payload?.errors || null, payload?.data || null);
  }

  return payload;
}

export const api = {
  get: (endpoint) => request(endpoint, { method: 'GET' }),
  post: (endpoint, body) =>
    request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body || {}),
    }),
  put: (endpoint, body) =>
    request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body || {}),
    }),
  delete: (endpoint) => request(endpoint, { method: 'DELETE' }),

  /**
   * Downloads a file (e.g., CSV export) using the Authorization header.
   */
  downloadFile: async (endpoint, fallbackFilename = 'export.csv') => {
    const token = getStoredToken();
    const response = await fetch(`${API_BASE}${endpoint}`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      throw new ApiError('Failed to download file.', response.status);
    }

    const disposition = response.headers.get('Content-Disposition') || '';
    const match = /filename="?([^"]+)"?/i.exec(disposition);
    const filename = match ? match[1] : fallbackFilename;

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
