/* ==========================================
   auth.js — Autenticação via Supabase Auth
   ========================================== */
const Auth = (() => {

  /* Qual usuário o app já está rodando. O onAuthStateChange do Supabase não
     dispara uma vez só: ele dispara em INITIAL_SESSION, em SIGNED_IN, a cada
     TOKEN_REFRESHED (de hora em hora, enquanto a aba fica aberta) e quando o
     usuário é atualizado. O código antigo olhava só "tem sessão?" e religava
     o app inteiro em todos eles.

     Religar empilhava, a cada hora: mais um setInterval de notificação, mais
     um de status de rede, mais um ouvinte de teclado, mais um clique em cada
     link do menu e mais um canal de realtime por entidade. O sintoma que
     aparecia para o usuário era a notificação repetida, mas o mesmo defeito
     também fazia cada alteração no banco re-renderizar a tela várias vezes e
     cada tecla de atalho disparar em dobro.

     Guardando o id do usuário, trocar de conta continua religando (o logout
     limpa isto), e o refresh de token não religa nada. */
  let _bootedFor = null;

  /* ---- Inicialização ---- */
  let _registrado = false;

  function init() {
    /* Uma assinatura de auth por carregamento. Duas assinaturas significam
       dois callbacks para cada evento do Supabase. */
    if (_registrado) return;
    _registrado = true;
    let _authFired = false;

    // Fallback agressivo: se em 8s o onAuthStateChange não disparou, exibe login direto
    const fallbackTimeout = setTimeout(() => {
      if (!_authFired) {
        console.warn('[Auth] onAuthStateChange não disparou em 8s — exibindo login');
        _hideLoading();
        _showLogin();
      }
    }, 8000);

    // Safety timeout extra: se em 15s ainda houver loading overlay, mostra botão de recarregar
    const loadingTimeout = setTimeout(() => {
      const overlay = document.getElementById('loadingOverlay');
      if (overlay && overlay.style.display !== 'none') {
        const textEl = document.getElementById('loadingText');
        if (textEl) {
          textEl.innerHTML = 'Tempo de carregamento excedido.<br><button onclick="location.reload()" style="margin-top:12px;padding:8px 20px;background:#2563eb;color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:14px">🔄 Recarregar</button>';
        }
      }
    }, 15000);

    // Listener de estado de auth — dispara imediatamente com sessão atual
    try {
      _supabase.auth.onAuthStateChange((event, session) => {
        _authFired = true;
        clearTimeout(fallbackTimeout);
        clearTimeout(loadingTimeout);
        if (session) {
          _currentEmail = session.user?.email?.toLowerCase() || '';
          const uid = session.user?.id || _currentEmail;
          /* Já rodando para este usuário: é renovação de token, não login. */
          if (_bootedFor === uid) return;
          _bootedFor = uid;
          _bootApp();
        } else {
          _currentEmail = '';
          _bootedFor = null;
          if (typeof DB !== 'undefined' && DB.unsubscribeRealtime) DB.unsubscribeRealtime();
          _hideLoading();
          _showLogin();
        }
      });
    } catch (e) {
      console.error('[Auth] Erro ao registrar onAuthStateChange:', e);
      clearTimeout(fallbackTimeout);
      clearTimeout(loadingTimeout);
      _hideLoading();
      _showLogin();
    }
  }

  /* ---- Login ---- */
  async function login() {
    const emailEl = document.getElementById('loginEmail');
    const passEl  = document.getElementById('loginPassword');
    const btnEl   = document.getElementById('loginBtn');
    const errEl   = document.getElementById('loginError');

    const email    = (emailEl?.value || '').trim();
    const password = passEl?.value || '';

    if (!email || !password) {
      _setError('Preencha e-mail e senha.');
      return;
    }

    btnEl.disabled    = true;
    btnEl.textContent = 'Entrando…';
    errEl.style.display = 'none';

    const { error } = await _supabase.auth.signInWithPassword({ email, password });

    if (error) {
      _setError(error.message || 'E-mail ou senha incorretos.');
      console.error('[Auth] Erro login:', error);
      btnEl.disabled    = false;
      btnEl.textContent = 'Entrar';
    }
    // Em caso de sucesso, onAuthStateChange dispara automaticamente
  }

  /* ---- Logout ---- */
  async function logout() {
    await _supabase.auth.signOut();
    // onAuthStateChange vai exibir a tela de login
  }

  /* ---- Resetar senha ---- */
  async function resetPassword() {
    const email = (document.getElementById('loginEmail')?.value || '').trim();
    if (!email) { _setError('Digite seu e-mail para redefinir a senha.'); return; }

    const { error } = await _supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname,
    });
    if (error) {
      _setError('Erro ao enviar e-mail de redefinição.');
    } else {
      _setError('E-mail de redefinição enviado! Verifique sua caixa de entrada.', 'success');
    }
  }

  // Cache síncrono do email logado
  let _currentEmail = '';

  /* ---- Obter usuário atual ---- */
  function getUser() {
    return _supabase.auth.getUser ? _supabase.auth.getUser() : null;
  }

  /* ---- Obter e-mail do usuário atual (síncrono) ---- */
  function getCurrentEmail() {
    return _currentEmail;
  }

  /* ---- Boot da aplicação após login ---- */
  async function _bootApp() {
    _hideLogin();
    _showLoading('Carregando dados…');

    try {
      // Timeout de 20s para o loadAll — se demorar mais, continua com dados locais
      const loadTimeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('loadAll timeout')), 20000)
      );
      await Promise.race([DB.loadAll(), loadTimeout]);
    } catch (e) {
      console.warn('[Auth] loadAll falhou ou demorou demais — usando dados locais:', e.message);
      // Continua mesmo assim com dados do cache/localStorage
    }

    try {
      await DB.initSampleData();
      DB.subscribeRealtime();
    } catch (e) {
      console.warn('[Auth] Erro em initSampleData/subscribeRealtime:', e);
    }

    _hideLoading();

    try {
      if (typeof App !== 'undefined') App.init();
    } catch (e) {
      console.error('[Auth] Erro ao iniciar App:', e);
      // Último recurso: mostrar conteúdo mesmo assim
      const overlay = document.getElementById('loadingOverlay');
      if (overlay) overlay.style.display = 'none';
      const appLayout = document.getElementById('appLayout');
      if (appLayout) appLayout.style.display = '';
    }

    if (typeof Notifications !== 'undefined') {
      try { Notifications.init(); } catch (e) { /* silencioso */ }
    }
  }

  /* ---- UI helpers ---- */
  function _showLogin() {
    const overlay = document.getElementById('loginOverlay');
    const app     = document.getElementById('appLayout');
    if (overlay) overlay.style.display = 'flex';
    if (app)     app.style.display     = 'none';
  }

  function _hideLogin() {
    const overlay = document.getElementById('loginOverlay');
    const app     = document.getElementById('appLayout');
    if (overlay) overlay.style.display = 'none';
    if (app)     app.style.display     = '';
  }

  function _showLoading(msg = 'Carregando…') {
    const overlay = document.getElementById('loadingOverlay');
    const text    = document.getElementById('loadingText');
    if (overlay) overlay.style.display = 'flex';
    if (text)    text.textContent      = msg;
  }

  function _hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) overlay.style.display = 'none';
  }

  function _setError(msg, type = 'error') {
    const el = document.getElementById('loginError');
    if (!el) return;
    el.textContent   = msg;
    el.style.display = 'block';
    el.style.color   = type === 'success' ? 'var(--success)' : 'var(--danger)';
  }

  /* ---- Enter no formulário ---- */
  function handleKeydown(e) {
    if (e.key === 'Enter') login();
  }

  return { init, login, logout, resetPassword, getUser, getCurrentEmail, handleKeydown };
})();
