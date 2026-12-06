window.PulseAPI = {
  async request(endpoint, options = {}) {
    const { data } = await window.supabaseClient.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) {
      window.location.href = '/index.html';
      return;
    }

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(window.AppState?.workspaceId ? { 'x-workspace-id': window.AppState.workspaceId } : {}),
      ...(options.headers || {})
    };

    const res = await fetch(`${window.PULSEDESK_CONFIG.API_BASE}${endpoint}`, {
      ...options,
      headers
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      window.showToast(json.error || 'Request failed', 'danger');
      throw new Error(json.error || 'Request failed');
    }
    return json;
  },

  get(url) { return this.request(url, { method: 'GET' }); },
  post(url, body) { return this.request(url, { method: 'POST', body: JSON.stringify(body) }); },
  put(url, body) { return this.request(url, { method: 'PUT', body: JSON.stringify(body) }); },
  patch(url, body) { return this.request(url, { method: 'PATCH', body: JSON.stringify(body) }); },
  delete(url) { return this.request(url, { method: 'DELETE' }); }
};

window.showToast = function (message, variant = 'primary') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = `toast align-items-center text-bg-${variant} border-0 show mb-2`;
  el.innerHTML = `<div class="d-flex"><div class="toast-body small fw-medium">${escapeHtml(message)}</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>`;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3800);
};

window.escapeHtml = function (str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
};
