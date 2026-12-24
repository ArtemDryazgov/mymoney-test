'use strict';
window.EarningsCloud = (() => {
  const config = window.EarningsCloudConfig || {};
  let session = null;
  const isReady = () => /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(config.url || '') &&
     /^sb_publishable_[a-zA-Z0-9_-]+$/.test(config.publishableKey || '');
  async function request(path, body, useSession = false) {
    if (!isReady()) throw Error('Облачная база ещё не подключена.');
    const token = session?.access_token;
    if (useSession && !token) throw Error('Сначала войди в приложение.');
    let response;
    try {
      response = await fetch(config.url.replace(/\/$/, '') + path, {
        method: 'POST', cache: 'no-store', redirect: 'error', credentials: 'omit',
        headers: { apikey: config.publishableKey, 'Content-Type': 'application/json',
          ...(token && useSession ? { Authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(body), signal: AbortSignal.timeout(20000)
      });
    } catch {
      throw Error('Нет связи с облаком. Проверь интернет и обнови данные перед повторным сохранением.');
    }
    if (response.status === 204) return null;
    let result;
    try { result = await response.json(); } catch { throw Error('Не удалось прочитать ответ облака.'); }
    if (!response.ok) {
      if (result?.code === '40001') {
        const err = Error('Записи уже изменились на другом устройстве. Скопируй введённые значения, закрой форму, обнови данные и повтори правку.');
        err.conflict = true;
        throw err;
      }
      if (useSession && response.status === 401) {
        session = null;
        const err = Error('Сеанс завершён. Войди заново.');
        err.loginRequired = true;
        throw err;
      }
      if (result?.code === '42501' || response.status === 403) throw Error('У этой учётной записи нет права на такое действие.');
      if (!useSession) throw Error('Войти не удалось. Проверь почту и пароль.');
      throw Error('Облако не подтвердило изменения. Обнови данные перед повторной попыткой.');
    }
    return result;
  }
  function setSession(result) {
    if (!result?.access_token || !result?.refresh_token) throw Error('Войти не удалось.');
    session = { ...result, expires_at: result.expires_at ?? (Date.now()/1000 + Number(result.expires_in || 0)) };
  }
  async function refresh() {
    if (!session?.refresh_token || session.expires_at * 1000 - Date.now() > 60000) return;
    try {
      const result = await request('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      setSession(result);
    } catch {
      session = null;
      const err = Error('Сеанс завершён. Войди заново.');
      err.loginRequired = true;
      throw err;
    }
  }
  async function rpc(name, body) { await refresh(); return request('/rest/v1/rpc/' + name, body, true); }
  return Object.freeze({
    isReady,
    async login(email, password) {
      session = null;
      const result = await request('/auth/v1/token?grant_type=password', { email, password });
      setSession(result);
    },
    async logout() {
      try { if (session) await request('/auth/v1/logout?scope=local', {}, true); }
      finally { session = null; }
    },
    read: () => rpc('earnings_read', {}),
    save: (expected, supplied) => rpc('earnings_save', { expected, supplied })
  });
})();
