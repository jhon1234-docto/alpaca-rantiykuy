(function () {
  function getToken() {
    return localStorage.getItem('token') || null;
  }

  function clearAuthStorage() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('userRole');
  }

  function clearAuthAndRedirect(msg) {
    clearAuthStorage();

    if (msg) {
      try {
        alert(msg);
      } catch (e) {
        // ignore
      }
    }

    const isAlreadyOnLogin = window.location.pathname === '/login.html';
    if (!isAlreadyOnLogin) {
      window.location.href = '/login.html';
    }
  }

  function getTokenPayload(token) {
    if (!token) return null;

    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;

      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = payload.length % 4;
      const padded = payload + (pad ? '='.repeat(4 - pad) : '');
      const decoded = atob(padded);

      return JSON.parse(decoded);
    } catch (err) {
      return null;
    }
  }

  function isTokenExpired(token = getToken()) {
    const payload = getTokenPayload(token);

    if (!payload || !payload.exp) return true;

    const now = Math.floor(Date.now() / 1000);
    return payload.exp <= now;
  }

  async function parseResponse(res) {
    const contentType = res.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      return await res.json();
    }

    return await res.text();
  }

  async function apiFetch(url, opts = {}) {
    const token = getToken();
    const isAuthRoute = String(url).startsWith('/api/auth/');

    if (!isAuthRoute && token && isTokenExpired(token)) {
      clearAuthAndRedirect('Tu sesión ha expirado. Por favor, inicia sesión de nuevo.');
      throw new Error('Token expirado');
    }

    const method = (opts.method || 'GET').toUpperCase();
    const headers = { ...(opts.headers || {}) };
    let body = opts.body;

    if (body && typeof body === 'object' && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    if (token && !isAuthRoute) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      method,
      headers,
      body
    });

    const payload = await parseResponse(res);

    if (res.status === 401) {
      if (isAuthRoute) {
        const err = new Error(
          payload?.error || payload?.message || 'Credenciales inválidas'
        );
        err.status = 401;
        err.payload = payload;
        throw err;
      }

      clearAuthAndRedirect('Tu sesión ya no es válida. Inicia sesión nuevamente.');
      throw new Error('No autorizado');
    }

    if (res.status === 403) {
      const err = new Error(
        payload?.error || payload?.message || 'Acceso denegado'
      );
      err.status = 403;
      err.payload = payload;
      throw err;
    }

    if (!res.ok) {
      const err = new Error(
        payload?.error || payload?.message || `HTTP ${res.status}`
      );
      err.status = res.status;
      err.payload = payload;
      throw err;
    }

    return payload;
  }

  window.apiFetch = apiFetch;
  window.getToken = getToken;
  window.getTokenPayload = getTokenPayload;
  window.isTokenExpired = isTokenExpired;
  window.clearAuthAndRedirect = clearAuthAndRedirect;
  window.clearAuthStorage = clearAuthStorage;
})();