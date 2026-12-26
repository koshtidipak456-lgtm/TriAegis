/* VendorShield — Real-Time REST API & WebSocket Client */
(function () {
  const TOKEN_KEY = 'vs_session_token';

  function getToken() {
    try {
      return window.sessionStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  }

  function setToken(tok) {
    try {
      if (tok) window.sessionStorage.setItem(TOKEN_KEY, tok);
      else window.sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore storage restrictions
    }
  }

  async function apiFetch(path, opts = {}) {
    const headers = Object.assign({}, opts.headers || {});
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (opts.body && typeof opts.body !== 'string') {
      headers['Content-Type'] = 'application/json';
      opts = Object.assign({}, opts, { body: JSON.stringify(opts.body) });
    }
    const res = await fetch(path, Object.assign({}, opts, { headers }));
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = new Error((data && data.detail) || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function connectEvents(token, handlers) {
    const isSecure = window.location.protocol === 'https:';
    const proto = isSecure ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/events?token=${encodeURIComponent(token)}`;
    let ws = null;
    let closedByUser = false;
    let pollTimer = null;
    let pingTimer = null;

    function startPollingFallback() {
      if (pollTimer) return;
      if (handlers.onStatus) handlers.onStatus('polling');
      pollTimer = window.setInterval(() => {
        if (handlers.onPoll) handlers.onPoll();
      }, 3000);
    }

    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        if (handlers.onStatus) handlers.onStatus('live');
        if (pollTimer) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) ws.send('ping');
        }, 25000);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'pong') return;
          if (handlers.onEvent) handlers.onEvent(msg);
        } catch {
          // ignore malformed frame
        }
      };
      ws.onerror = () => {
        if (!closedByUser) startPollingFallback();
      };
      ws.onclose = () => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!closedByUser) startPollingFallback();
      };
    } catch {
      startPollingFallback();
    }

    return () => {
      closedByUser = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (pollTimer) window.clearInterval(pollTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }

  window.VS_API = {
    getToken,
    setToken,
    apiFetch,
    connectEvents,
  };
})();
