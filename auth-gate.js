(() => {
  const API_BASE = 'https://api.erbaseng.com';
  const PORTAL_URL = 'https://erbaseng.com';
  const CANONICAL_URL = 'https://coldbend.erbaseng.com';
  const APP_KEY = 'coldbend';
  const AUTH_TIMEOUT_MS = 8000;

  const host = (window.location.hostname || '').toLowerCase();
  if (host.endsWith('.pages.dev')) {
    window.location.replace(CANONICAL_URL + window.location.pathname + window.location.search);
    return;
  }

  const enforce = /^(?:[a-z0-9-]+\.)?erbaseng\.com$/i.test(host);
  if (!enforce) return;

  document.documentElement.style.visibility = 'hidden';

  function showStatusScreen({ title, message, borderColor, titleColor, showRetry, showLogout }) {
    document.documentElement.style.visibility = 'visible';
    const render = () => {
      document.body.textContent = '';

      const wrap = document.createElement('div');
      wrap.style.cssText =
        'min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f3f5f8;padding:1rem;';

      const card = document.createElement('div');
      card.style.cssText =
        'max-width:440px;background:#fff;border:1px solid ' +
        borderColor +
        ';border-radius:12px;padding:1.5rem;';

      const h1 = document.createElement('h1');
      h1.style.cssText = 'margin:0 0 0.5rem;font-size:1.2rem;color:' + titleColor + ';';
      h1.textContent = title;
      card.appendChild(h1);

      const p = document.createElement('p');
      p.style.cssText = 'margin:0 0 1rem;color:#475569;font-size:0.94rem;';
      p.textContent = message;
      card.appendChild(p);

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:0.6rem;flex-wrap:wrap;';

      if (showRetry) {
        const retryBtn = document.createElement('button');
        retryBtn.id = 'erbas-retry-auth';
        retryBtn.type = 'button';
        retryBtn.style.cssText =
          'padding:0.5rem 0.9rem;border-radius:8px;border:none;background:#0f4c81;color:#fff;cursor:pointer;font-weight:600;';
        retryBtn.textContent = 'Tekrar Dene';
        retryBtn.addEventListener('click', () => window.location.reload());
        actions.appendChild(retryBtn);
      }

      const portalLink = document.createElement('a');
      portalLink.href = PORTAL_URL;
      portalLink.style.cssText = showRetry
        ? 'padding:0.5rem 0.9rem;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;text-decoration:none;font-weight:600;'
        : 'padding:0.5rem 0.9rem;border-radius:8px;background:#0f4c81;color:#fff;text-decoration:none;font-weight:600;';
      portalLink.textContent = 'Portala Dön';
      actions.appendChild(portalLink);

      if (showLogout) {
        const logoutBtn = document.createElement('button');
        logoutBtn.id = 'erbas-forbidden-logout';
        logoutBtn.type = 'button';
        logoutBtn.style.cssText =
          'padding:0.5rem 0.9rem;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;font-weight:600;';
        logoutBtn.textContent = 'Çıkış Yap';
        logoutBtn.addEventListener('click', logout);
        actions.appendChild(logoutBtn);
      }

      card.appendChild(actions);
      wrap.appendChild(card);
      document.body.appendChild(wrap);
    };
    if (document.body) render();
    else document.addEventListener('DOMContentLoaded', render);
  }

  function showForbidden() {
    showStatusScreen({
      title: 'Erişim Yetkiniz Yok',
      message: 'Bu uygulamayı kullanmak için hesabınıza yetki tanımlanmamış.',
      borderColor: '#fecaca',
      titleColor: '#b91c1c',
      showRetry: false,
      showLogout: true,
    });
  }

  function showNetworkError(message) {
    showStatusScreen({
      title: 'Bağlantı Kurulamadı',
      message,
      borderColor: '#fed7aa',
      titleColor: '#c2410c',
      showRetry: true,
      showLogout: false,
    });
  }

  function logout() {
    fetch(API_BASE + '/api/auth/logout', { method: 'POST', credentials: 'include' })
      .catch(() => {})
      .finally(() => window.location.replace(PORTAL_URL + '/login'));
  }

  function injectBar(data) {
    const user = data && data.user;
    if (!user) return;
    const mount = () => {
      if (document.getElementById('erbas-auth-bar')) return;
      const style = document.createElement('style');
      style.textContent = '@media print { #erbas-auth-bar { display: none !important; } }';
      document.head.appendChild(style);

      const bar = document.createElement('div');
      bar.id = 'erbas-auth-bar';
      bar.style.cssText =
        'background:#0b1f33;color:#f8fafc;padding:0.42rem 1rem;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0.5rem;font-size:0.84rem;font-family:system-ui,sans-serif;position:relative;z-index:9999;';

      const left = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = user.fullName || user.email || 'Kullanıcı';
      left.appendChild(strong);
      const company = user.settings && typeof user.settings.companyName === 'string' ? user.settings.companyName : '';
      if (company) {
        const span = document.createElement('span');
        span.style.opacity = '0.85';
        span.textContent = ' · ' + company;
        left.appendChild(span);
      }

      const right = document.createElement('div');
      right.style.cssText = 'display:flex;gap:0.55rem;align-items:center;';

      const portalLink = document.createElement('a');
      portalLink.href = PORTAL_URL;
      portalLink.textContent = 'Portal';
      portalLink.style.cssText = 'color:#93c5fd;text-decoration:none;font-weight:600;';
      right.appendChild(portalLink);

      if (user.role === 'admin') {
        const adminLink = document.createElement('a');
        adminLink.href = PORTAL_URL + '/admin';
        adminLink.textContent = 'Admin';
        adminLink.style.cssText = 'color:#93c5fd;text-decoration:none;font-weight:600;';
        right.appendChild(adminLink);
      }

      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.textContent = 'Çıkış';
      logoutBtn.style.cssText =
        'background:rgba(255,255,255,0.14);color:#fff;border:1px solid rgba(255,255,255,0.25);border-radius:6px;padding:0.2rem 0.6rem;cursor:pointer;font-size:0.8rem;';
      logoutBtn.addEventListener('click', logout);
      right.appendChild(logoutBtn);

      bar.appendChild(left);
      bar.appendChild(right);
      document.body.insertBefore(bar, document.body.firstChild);
    };
    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount);
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timerId = controller ? setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS) : null;

  fetch(API_BASE + '/api/me?app=' + encodeURIComponent(APP_KEY), {
    credentials: 'include',
    cache: 'no-store',
    signal: controller ? controller.signal : undefined,
  })
    .then(async (res) => {
      if (res.status === 401) {
        window.location.replace(PORTAL_URL + '/login?next=' + encodeURIComponent(window.location.href));
        return;
      }
      if (res.status === 403) {
        showForbidden();
        return;
      }
      if (!res.ok) {
        showNetworkError('Yetkilendirme sunucusu geçici olarak yanıt vermiyor (HTTP ' + res.status + ').');
        return;
      }
      const data = await res.json();
      if (!data || typeof data !== 'object' || !data.user || typeof data.user !== 'object') {
        showNetworkError('Sunucudan geçersiz oturum yanıtı alındı. Lütfen tekrar deneyin.');
        return;
      }
      window.__ERBAS_USER__ = data;
      document.documentElement.style.visibility = 'visible';
      injectBar(data);
    })
    .catch((err) => {
      if (err && err.name === 'AbortError') {
        showNetworkError('Yetkilendirme isteği zaman aşımına uğradı. İnternet bağlantınızı kontrol edip tekrar deneyin.');
      } else {
        showNetworkError('Yetkilendirme sunucusuna ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.');
      }
    })
    .finally(() => {
      if (timerId) clearTimeout(timerId);
    });
})();
