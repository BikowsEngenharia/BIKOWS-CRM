/* ==========================================
   APP.js — Roteador e controlador principal
   ========================================== */
const App = (() => {

  const PAGES = {
    hoje:       { title: 'Hoje',            module: Hoje,        addLabel: null },
    dashboard:  { title: 'Resumo',          module: Dashboard,   addLabel: null },
    pipeline:   { title: 'Pipeline CRM',    module: Pipeline,    addLabel: '+ Novo Lead' },
    clientes:   { title: 'Clientes',        module: Clientes,    addLabel: '+ Novo Cliente' },
    contatos:   { title: 'Contatos',        module: Contatos,    addLabel: '+ Novo Contato' },
    projetos:   { title: 'Projetos',        module: Projetos,    addLabel: '+ Novo Projeto' },
    atividades: { title: 'Atividades',      module: Atividades,  addLabel: '+ Nova Atividade' },
    visitas:    { title: 'Visitas Técnicas', module: Visitas,    addLabel: '+ Nova Visita' },
    equipamentos: { title: 'Equipamentos & Inspeções', module: Equipamentos, addLabel: '+ Novo Equipamento' },
    orcamento:  { title: 'Orçamento Rápido', mod: 'Orcamento',  addLabel: '+ Novo Serviço' },
    propostas:  { title: 'Propostas',       module: Propostas,   addLabel: '+ Nova Proposta' },
    contratos:  { title: 'Contratos',       module: Contratos,   addLabel: '+ Novo Contrato' },
    financeiro: { title: 'Financeiro',      module: Financeiro,  addLabel: '+ Novo Recebível' },
    pessoal:    { title: 'Meu Financeiro',  module: Pessoal,     addLabel: '+ Despesa Pessoal' },
    agenda:     { title: 'Agenda Pessoal',  mod: 'Agenda',      addLabel: '+ Novo Bloco' },
    rh:         { title: 'RH / Folha',      module: Folha,       addLabel: '+ Novo Funcionário' },
    calendario:  { title: 'Calendário',      module: Calendario,   addLabel: '+ Nova Atividade' },
    licitacoes:  { title: 'Licitações',      module: Licitacoes,   addLabel: '+ Nova Licitação' },
    relatorios:  { title: 'Relatórios',      mod: 'Relatorios',   addLabel: null },
    documentos:  { title: 'Documentos',      mod: 'Documentos',   addLabel: '+ Novo Documento' },
    metas:      { title: 'Metas da empresa', mod: 'Metas',       addLabel: '+ Nova Meta' },
    plano:      { title: 'Plano de Negócios', mod: 'Plano',     addLabel: '+ Nova Ação' },
    marketing:  { title: 'Marketing',       mod: 'Marketing',   addLabel: '+ Novo Conteúdo' },
    trafego:    { title: 'Tráfego Pago',    mod: 'Trafego',     addLabel: '+ Nova Campanha' },
    config:     { title: 'Configurações',   module: Config,      addLabel: null },
    prospeccao: { title: 'Prospecção',      mod: 'Prospeccao',  addLabel: null },
    validades:  { title: 'Validades e renovações', module: Validades, addLabel: null },
    faxina:     { title: 'Faxina do sistema', module: Faxina,    addLabel: null },
    capacidade: { title: 'Capacidade',        mod: 'Capacidade', addLabel: null },
  };

  /* O módulo da tela: os leves já estão na memória desde o início; os
     pesados que nenhum outro chama só entram quando a tela abre, e aí
     vêm pelo Carregador. Quem usa não precisa saber a diferença. */
  function _moduloDe(cfg) {
    if (!cfg) return null;
    if (cfg.module) return cfg.module;
    if (!cfg.mod) return null;
    return (typeof Carregador !== 'undefined') ? Carregador.modulo(cfg.mod) : undefined;
  }

  /* ================================================
     GRUPOS DE NAVEGAÇÃO
     O menu passou de 26 itens para 11. Cada item de grupo abre a primeira
     tela do grupo e mostra as irmãs numa faixa de submenu logo abaixo do
     título. Nenhum módulo precisou ser alterado: cada um continua
     desenhando em #pageContent como sempre, e o submenu vive fora dele.
     ================================================ */
  const GRUPOS = {
    relacionamento: {
      titulo: 'Clientes',
      itens: [
        { page: 'clientes', label: '🏢 Clientes' },
        { page: 'contatos', label: '📇 Contatos' },
      ],
    },
    vendas: {
      titulo: 'Vendas',
      itens: [
        { page: 'pipeline',   label: '🎯 Funil' },
        { page: 'propostas',  label: '📄 Propostas' },
        { page: 'orcamento',  label: '⚡ Nova proposta' },
        { page: 'licitacoes', label: '🏛 Licitações' },
        { page: 'prospeccao', label: '🔍 Prospecção' },
      ],
    },
    execucao: {
      titulo: 'Projetos',
      itens: [
        { page: 'projetos',     label: '🏗 Projetos' },
        { page: 'capacidade',   label: '⏱ Capacidade' },
        { page: 'contratos',    label: '📋 Contratos' },
        { page: 'equipamentos', label: '⚙️ Equipamentos' },
        { page: 'validades',    label: '📅 Validades' },
        { page: 'visitas',      label: '🚐 Visitas' },
        { page: 'documentos',   label: '📁 Documentos' },
      ],
    },
    compromissos: {
      titulo: 'Agenda',
      itens: [
        { page: 'calendario', label: '📅 Calendário' },
        { page: 'atividades', label: '✅ Atividades' },
      ],
    },
    dinheiro: {
      titulo: 'Financeiro',
      itens: [
        { page: 'financeiro', label: '💰 Caixa e resultado' },
        { page: 'rh',         label: '👥 Equipe e folha' },
      ],
    },
    mkt: {
      titulo: 'Marketing',
      itens: [
        { page: 'marketing', label: '📣 Conteúdo e campanhas' },
        { page: 'trafego',   label: '🎯 Tráfego pago' },
      ],
    },
    planejamento: {
      titulo: 'Planejamento',
      itens: [
        { page: 'relatorios', label: '📊 Relatórios' },
        { page: 'metas',      label: '📈 Metas da empresa' },
        { page: 'plano',      label: '📘 Plano de negócios' },
      ],
    },
    meu_espaco: {
      titulo: 'Meu espaço',
      itens: [
        { page: 'pessoal', label: '💳 Financeiro pessoal' },
        { page: 'agenda',  label: '🕐 Agenda pessoal' },
      ],
    },
  };

  /* ===== Permissão de acesso =====
     Uma função só, consultada pelo roteador, pelo menu lateral e pelo
     submenu. Antes a regra existia em dois lugares e o submenu não
     consultava nenhum, então ele oferecia tela que o roteador barrava. */
  function _paginasPermitidas() {
    try {
      const emailLogado = typeof Auth !== 'undefined' ? (Auth.getCurrentEmail?.() || '') : '';
      const perfil = (DB.getConfig().usuariosPerfis || [])
        .find(u => u.email?.toLowerCase() === emailLogado);
      const role = perfil?.role || 'admin'; // sem perfil configurado: acesso total
      const rolePages = typeof Config !== 'undefined' ? Config.getRolePages?.() : null;
      return rolePages ? (rolePages[role] ?? null) : null; // null = tudo
    } catch (e) {
      console.warn('[App] _paginasPermitidas:', e);
      return null; // na dúvida não tranca o usuário para fora do sistema
    }
  }

  function _podeVer(page) {
    const permitidas = _paginasPermitidas();
    return !permitidas || permitidas.includes(page);
  }

  /* A primeira tela do grupo que este perfil alcança, ou null se nenhuma.
     É o que o link do menu passa a abrir: sem isso, esconder a primeira tela
     do grupo derrubava o grupo inteiro junto, levando telas permitidas. */
  function _primeiraDoGrupo(grupo) {
    const g = GRUPOS[grupo];
    if (!g) return null;
    const achou = g.itens.find(i => _podeVer(i.page));
    return achou ? achou.page : null;
  }

  /* A qual grupo esta página pertence (ou null, se é tela solta). */
  function _grupoDe(page) {
    return Object.keys(GRUPOS).find(g => GRUPOS[g].itens.some(i => i.page === page)) || null;
  }

  /* ================================================
     TELA VAZIA NAO OCUPA MENU
     ================================================
     Equipamentos, Visitas, Contatos e Documentos existem prontos e nunca
     foram usados. Deixa-los sempre visiveis com zero registro ensina a
     pessoa a ignorar o submenu inteiro; esconde-los para sempre faz com
     que ninguem descubra que existem. O meio termo: ficam escondidos
     enquanto estao vazios, aparecem sozinhos no primeiro registro, e o
     botao ao lado revela os escondidos sem configuracao nenhuma. A tela
     aberta nunca some, mesmo vazia. */
  const _PAGINA_ENTIDADE = {
    equipamentos: 'equipamentos',
    visitas:      'visitas',
    documentos:   'documentos',
    contatos:     'contatos',
  };

  let _mostrarVazias = localStorage.getItem('crm_subnav_vazias') === '1';

  function _telaVazia(page) {
    const ent = _PAGINA_ENTIDADE[page];
    if (!ent) return false;
    try { return (DB.getAll(ent) || []).length === 0; } catch (e) { return false; }
  }

  function toggleTelasVazias() {
    _mostrarVazias = !_mostrarVazias;
    localStorage.setItem('crm_subnav_vazias', _mostrarVazias ? '1' : '0');
    _renderSubnav(_grupoDe(_currentPage), _currentPage);
  }

  function _renderSubnav(grupo, page) {
    const el = document.getElementById('subNav');
    if (!el) return;
    if (!grupo) { el.style.display = 'none'; el.innerHTML = ''; return; }
    el.style.display = '';
    /* O submenu só oferece tela que este perfil alcança: antes ele listava
       todas e o clique caía no bloqueio do roteador. */
    const itens = GRUPOS[grupo].itens.filter(i => _podeVer(i.page));
    if (!itens.length) { el.style.display = 'none'; el.innerHTML = ''; return; }
    const vazias = itens.filter(i => i.page !== page && _telaVazia(i.page));
    const visiveis = _mostrarVazias ? itens : itens.filter(i => !vazias.includes(i));
    const botoes = visiveis.map(i => `
      <button class="subnav-btn${i.page === page ? ' ativo' : ''}" onclick="App.navigate('${i.page}')">
        ${i.label}
      </button>`).join('');
    const alternar = vazias.length
      ? `<button class="subnav-btn" style="opacity:.62" onclick="App.toggleTelasVazias()"
           title="${_mostrarVazias ? 'Esconder as telas que ainda não têm nenhum registro' : 'Mostrar também as telas que ainda não têm registro'}"
           >${_mostrarVazias ? '− esconder vazias' : '+ ' + vazias.length + ' sem registro'}</button>`
      : '';
    el.innerHTML = botoes + alternar;
  }

  let _currentPage = 'dashboard';
  let _sidebarCollapsed = false;
  let _searchResultActions = [];
  let _searchSelectedIdx = -1;

  // Mapa de entidade → página para refresh por Realtime
  const _ENTITY_PAGE = {
    clientes: 'clientes', contatos: 'contatos', leads: 'pipeline',
    projetos: 'projetos', atividades: 'atividades', propostas: 'propostas',
    contratos: 'contratos',
    recebiveis: 'financeiro', funcionarios: 'rh', lancamentos: 'financeiro',
    contaspagar: 'financeiro', folha: 'rh', licitacoes: 'licitacoes',
    pessoal_lancamentos: 'pessoal', plano_acoes: 'plano', agenda_pessoal: 'agenda',
    metas: 'metas',
    marketing_posts: 'marketing', marketing_campanhas: 'marketing',
    marketing_ideias: 'marketing', marketing_kpis: 'marketing',
    trafego_campanhas: 'trafego', trafego_metas: 'trafego',
    documentos: 'documentos',
    visitas: 'visitas', equipamentos: 'equipamentos', catalogo_servicos: 'orcamento',
    // anexos nao tem pagina propria: aparece dentro da ficha de cada registro
  };

  function refreshIfNeeded(entity) {
    const page = _ENTITY_PAGE[entity];
    // Dashboard e Relatórios agregam TODAS as entidades — precisam recarregar
    // com qualquer mudança, não só com a da "própria" entidade. Sem isto, um
    // negócio fechado em outra aba/dispositivo não refletia no Dashboard.
    if (_currentPage === 'hoje' || _currentPage === 'dashboard' || _currentPage === 'relatorios') {
      try { _moduloDe(PAGES[_currentPage])?.render?.(); } catch (e) { /* silencioso */ }
    } else if (page && page === _currentPage) {
      try { _moduloDe(PAGES[page])?.render?.(); } catch (e) { /* silencioso */ }
    }
    updateNotifBadge();
  }

  /* O App também se protege: mesmo que alguém chame init() duas vezes, os
     ouvintes de evento e os timers são registrados uma vez só. Reentrar só
     redesenha a tela atual. */
  let _iniciado = false;

  function init() {
    if (_iniciado) { navigate(_currentPage || _paginaInicial()); return; }
    _iniciado = true;
    _applyDark();
    updateBrand();
    updateUserInfo();
    // Init Google Calendar integration if configured
    if (typeof GoogleCal !== 'undefined') GoogleCal.init();

    // Navigation
    document.querySelectorAll('.nav-link[data-page]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(link.dataset.page);
      });
    });

    navigate(_paginaInicial());
    updateNotifBadge();

    // Arrastar arquivo do computador direto para a linha da lista.
    // Fica ligado uma vez no documento: as telas redesenham o HTML a
    // cada render e um ouvinte preso na linha morreria junto.
    if (typeof Anexos !== 'undefined' && Anexos.ligarSoltura) Anexos.ligarSoltura();

    // Estado da rede: checa na abertura, nas mudanças do navegador e a cada
    // 10s (a fila esvazia em segundo plano, sem evento próprio)
    atualizarStatusRede();
    window.addEventListener('online', () => { atualizarStatusRede(); DB.flushSync?.(); });
    window.addEventListener('offline', atualizarStatusRede);
    setInterval(atualizarStatusRede, 10000);
    // Licitações com abertura passada viram 'Expirada' já na abertura do
    // sistema (senão o Dashboard mostrava R$ 80 mi 'em disputa' até
    // alguém abrir a aba Licitações)
    if (typeof Licitacoes !== 'undefined' && Licitacoes.autoExpirar) setTimeout(() => { try { Licitacoes.autoExpirar(); } catch (e) { /* silencioso */ } }, 400);
    // Inspeção vencendo vira oportunidade de renovação sozinha (canal 5 do plano)
    if (typeof Validades !== 'undefined' && Validades.avisarPendentes) setTimeout(() => { try { Validades.avisarPendentes(); } catch (e) { /* silencioso */ } }, 900);
    if (typeof Faxina !== 'undefined' && Faxina.avisarSeHoraDeLimpar) setTimeout(() => { try { Faxina.avisarSeHoraDeLimpar(); } catch (e) { /* silencioso */ } }, 1400);
    // Meu espaço: despesas fixas do mês e salário já pago entram sozinhos
    if (typeof Pessoal !== 'undefined' && Pessoal.autoSincronizar) setTimeout(() => { try { Pessoal.autoSincronizar(); } catch (e) { /* silencioso */ } }, 1400);
    // Aplicar restrições de navegação após carregamento inicial
    setTimeout(() => aplicarPermissoesNavegacao(), 200);

    /* Nuvem vazia com cache cheio: pode ser exclusao feita noutro aparelho
       (a nuvem esta certa) ou falha de leitura (o cache esta certo). O
       sistema nao adivinha mais sozinho, entao ele avisa. */
    setTimeout(() => {
      try {
        const div = (typeof DB !== 'undefined' && DB.divergenciasDeCarga) ? DB.divergenciasDeCarga() : [];
        if (!div.length) return;
        const quais = div.map(d => `${d.entidade} (${d.locais})`).join(', ');
        Toast.warning('⚠ Diferença entre este aparelho e a nuvem em: ' + quais
          + '. A tela mostra o que está salvo aqui. Confira antes de confiar nesses números.', 10000);
      } catch (e) { /* silencioso */ }
    }, 2200);

    // Restaurar estado collapsed da sidebar (desktop)
    const savedCollapsed = localStorage.getItem('crm_sidebar_collapsed') === '1';
    if (savedCollapsed && window.innerWidth > 900) {
      _sidebarCollapsed = true;
      document.getElementById('sidebar')?.classList.add('collapsed');
    }

    // Fechar sidebar ao navegar (mobile)
    document.querySelectorAll('.nav-link[data-page]').forEach(link => {
      link.addEventListener('click', () => {
        if (window.innerWidth <= 900) {
          document.getElementById('sidebar')?.classList.remove('mobile-open');
          document.getElementById('sidebarOverlay')?.classList.remove('active');
        }
      });
    });

    // Fechar sidebar overlay ao redimensionar para desktop
    window.addEventListener('resize', () => {
      const sidebar = document.getElementById('sidebar');
      if (!sidebar) return;
      if (window.innerWidth > 900) {
        sidebar.classList.remove('mobile-open');
        document.getElementById('sidebarOverlay')?.classList.remove('active');
      }
    });

    // Keyboard navigation for global search
    const searchInput = document.getElementById('globalSearch');
    if (searchInput) {
      searchInput.addEventListener('keydown', _handleSearchKeydown);
    }

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const inInput = ['input','textarea','select'].includes(tag);
      const modalOpen = document.getElementById('modalBackdrop').classList.contains('open');
      const confirmOpen = document.getElementById('confirmBackdrop').classList.contains('open');

      if (e.key === 'Escape') {
        if (modalOpen) Modal.close();
        else if (confirmOpen) Confirm.close();
        else closeSearch();
        return;
      }

      // Don't fire shortcuts when typing in inputs or modal open
      if (inInput || modalOpen || confirmOpen) return;

      const pageKeys = { '1':'dashboard','2':'pipeline','3':'clientes','4':'contatos','5':'projetos','6':'atividades','7':'propostas','8':'financeiro','9':'rh' };

      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); addNew(); return; }
      if (e.key === '/' || e.key === 'k' && e.metaKey) {
        e.preventDefault();
        document.getElementById('globalSearch')?.focus();
        return;
      }
      if (pageKeys[e.key]) { e.preventDefault(); navigate(pageKeys[e.key]); return; }
      if (e.key === 'c' || e.key === 'C') { e.preventDefault(); navigate('calendario'); return; }
      if (e.key === 'l' || e.key === 'L') { e.preventDefault(); navigate('licitacoes'); return; }
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); navigate('relatorios'); return; }
      if (e.key === 'm' || e.key === 'M') { e.preventDefault(); navigate('metas'); return; }
      if (e.key === 't' || e.key === 'T') { e.preventDefault(); navigate('marketing'); return; }
      if (e.key === 'k' || e.key === 'K') { e.preventDefault(); navigate('contratos'); return; }
      // Q = Captura Rápida
      if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); quickCapture(); return; }
    });

    // Tabelas → cards no celular: rotula as células sempre que uma página
    // ou modal é (re)renderizada, sem cada módulo precisar saber disso.
    const _labelPending = { t: 0 };
    const _labelSoon = () => {
      if (_labelPending.t) return;
      // setTimeout (não requestAnimationFrame): rAF fica congelado em aba
      // oculta e as tabelas apareceriam sem rótulo ao voltar para o CRM.
      _labelPending.t = setTimeout(() => {
        _labelPending.t = 0;
        try {
          Utils.labelTables(document.getElementById('pageContent'));
          Utils.labelTables(document.getElementById('modalBody'));
          Utils.collapseActions(document.getElementById('pageContent'));
        } catch (e) { /* silencioso */ }
      });
    };
    ['pageContent', 'modalBody'].forEach(id => {
      const el = document.getElementById(id);
      if (el) new MutationObserver(_labelSoon).observe(el, { childList: true, subtree: true });
    });
    _labelSoon();

    // Clique fora fecha search
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-box') && !e.target.closest('#searchPanel')) closeSearch();
      const sidebar = document.getElementById('sidebar');
      if (window.innerWidth <= 900 && sidebar.classList.contains('mobile-open')) {
        if (!sidebar.contains(e.target) && !e.target.closest('.toggle-btn')) {
          sidebar.classList.remove('mobile-open');
        }
      }
    });
  }

  /* Tela de abertura. Padrao: 'hoje' (a tela que se resolve com cliques de
     feito/adiar). Quem preferir abrir no Dashboard muda em Configuracoes e a
     escolha fica salva no proprio navegador. */
  function _paginaInicial() {
    const salva = localStorage.getItem('crm_pagina_inicial');
    return salva && PAGES[salva] ? salva : 'hoje';
  }

  function setPaginaInicial(page) {
    if (!PAGES[page]) return;
    localStorage.setItem('crm_pagina_inicial', page);
    Toast.success('Abertura do sistema definida para "' + PAGES[page].title + '".');
  }

  function navigate(page) {
    if (!PAGES[page]) page = 'dashboard';
    // Verificar permissão para a página
    if (!_podeVer(page)) {
      Toast.error('Você não tem permissão para acessar esta seção.');
      page = 'dashboard';
    }
    _currentPage = page;

    /* A ficha do cliente ocupa a área de conteúdo. Trocar de tela pelo menu
       encerra a ficha: sem isso um save em outro módulo a redesenharia por
       cima da tela nova. */
    if (typeof ClienteFicha !== 'undefined') ClienteFicha.fechar();
    if (typeof FuncionarioFicha !== 'undefined') FuncionarioFicha.fechar();

    const grupo = _grupoDe(page);

    // Destaca no menu: a tela solta por data-page, a do grupo por data-grupo
    document.querySelectorAll('.nav-link, .bottom-nav-item').forEach(l => {
      const ativo = l.dataset.page === page || (!!grupo && l.dataset.grupo === grupo);
      l.classList.toggle('active', ativo);
    });

    _renderSubnav(grupo, page);

    const cfg = PAGES[page];
    // No grupo, o título é o do grupo; o submenu abaixo mostra onde se está
    document.getElementById('pageTitle').textContent = grupo ? GRUPOS[grupo].titulo : cfg.title;

    // Add button
    const btnAdd = document.getElementById('btnAddNew');
    if (cfg.addLabel) {
      btnAdd.style.display = '';
      btnAdd.textContent = cfg.addLabel;
      btnAdd.onclick = () => _moduloDe(cfg)?.addNew?.();
    } else {
      btnAdd.style.display = 'none';
    }

    // Close mobile sidebar
    if (window.innerWidth <= 900) {
      document.getElementById('sidebar').classList.remove('mobile-open');
    }

    const _desenhar = () => {
      const m = _moduloDe(cfg);
      if (!m) { if (typeof Carregador !== 'undefined') Carregador.avisarFalha(cfg.mod); return; }
      m.render();
      document.getElementById('pageContent').scrollTop = 0;
    };

    /* Tela sob demanda e ainda não baixada: mostra que está abrindo e
       desenha quando o arquivo chegar. Se a rede falhar, avisa em vez de
       deixar a área de conteúdo em branco. */
    if (cfg.mod && typeof Carregador !== 'undefined' && !Carregador.carregado(cfg.mod)) {
      const area = document.getElementById('pageContent');
      if (area) area.innerHTML = Carregador.aguardando(cfg.title);
      Carregador.garantir(cfg.mod).then(_desenhar).catch(() => {
        Carregador.avisarFalha(cfg.mod);
        if (area) area.innerHTML = `
          <div class="empty-state" style="padding:48px 20px">
            <div class="empty-icon">📡</div>
            <div class="empty-title">Esta tela não carregou</div>
            <div class="empty-sub">Verifique a conexão e clique para tentar de novo.</div>
            <div class="mt-4"><button class="btn btn-primary" onclick="App.navigate('${page}')">Tentar de novo</button></div>
          </div>`;
      });
      return;
    }
    _desenhar();
  }

  /* ================================================
     ESTADO DA REDE
     Em campo o celular perde sinal o tempo todo. Sem aviso, a pessoa não
     sabe se o que acabou de salvar chegou na nuvem ou está só neste
     aparelho. A faixa aparece quando falta sinal ou quando há escrita
     na fila, e some sozinha quando tudo sincroniza.
     ================================================ */
  function atualizarStatusRede() {
    const el = document.getElementById('statusRede');
    if (!el) return;
    const offline = navigator.onLine === false;
    const pendentes = (typeof DB !== 'undefined' && DB.pendingSync) ? DB.pendingSync() : 0;

    if (!offline && !pendentes) { el.style.display = 'none'; return; }
    el.style.display = '';
    if (offline) {
      el.className = 'status-rede offline';
      el.innerHTML = `📡 Sem conexão — o que você salvar fica neste aparelho`
        + (pendentes ? ` · <strong>${pendentes}</strong> aguardando envio` : '');
    } else {
      el.className = 'status-rede sincronizando';
      el.innerHTML = `☁ Enviando <strong>${pendentes}</strong> alteração(ões) para a nuvem…`;
    }
  }

  function addNew() {
    const cfg = PAGES[_currentPage];
    const _m = _moduloDe(cfg);
    if (_m?.addNew) _m.addNew();
  }

  function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const isMobile = window.innerWidth <= 900;

    if (isMobile) {
      const isOpen = sidebar.classList.contains('mobile-open');
      sidebar.classList.toggle('mobile-open', !isOpen);
      // Overlay
      let overlay = document.getElementById('sidebarOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'sidebarOverlay';
        overlay.className = 'sidebar-overlay';
        overlay.onclick = () => toggleSidebar();
        document.body.appendChild(overlay);
      }
      overlay.classList.toggle('active', !isOpen);
    } else {
      _sidebarCollapsed = !_sidebarCollapsed;
      sidebar.classList.toggle('collapsed', _sidebarCollapsed);
      localStorage.setItem('crm_sidebar_collapsed', _sidebarCollapsed ? '1' : '0');
      const btn = document.getElementById('sidebarCollapseBtn');
      if (btn) btn.style.transform = _sidebarCollapsed ? 'rotate(180deg)' : '';
    }
  }

  function updateBrand() {
    const cfg = DB.getConfig();
    document.getElementById('brandName').textContent = cfg.empresa || 'Bikows CRM';
    document.title = (cfg.empresa || 'Bikows CRM') + ' — CRM';
  }

  function updateUserInfo() {
    const cfg = DB.getConfig();
    const user = cfg.usuario || {};
    const nome = user.nome || 'Usuário';
    const initial = nome.charAt(0).toUpperCase();
    document.getElementById('sidebarAvatar').textContent = initial;
    document.getElementById('sidebarName').textContent = nome;
    document.getElementById('sidebarRole').textContent = user.cargo || 'Admin';
  }

  /* Mapa de notificações dispensadas. Uma entrada com status 'adiada' só
     conta enquanto a data de retorno não chegou — é o "lembrar depois". */
  function _notifDismissed() {
    const map = DB.getConfig().notificacoesStatus || {};
    const hoje = Utils.todayStr();
    const efetivo = {};
    Object.entries(map).forEach(([tag, info]) => {
      if (info && info.status === 'adiada') {
        if ((info.ate || '') > hoje) efetivo[tag] = info; // ainda adiada
        return;                                           // venceu: volta a aparecer
      }
      efetivo[tag] = info;
    });
    return efetivo;
  }

  /* Adia a pendência por N dias (ou até uma data). */
  function adiarNotif(tag, dias) {
    const cfg = DB.getConfig();
    const map = { ...(cfg.notificacoesStatus || {}) };
    const d = new Date(); d.setDate(d.getDate() + (Number(dias) || 1));
    const ate = Utils.localDateStr(d);
    map[tag] = { status: 'adiada', data: Utils.todayStr(), ate };
    DB.saveConfig({ ...cfg, notificacoesStatus: map });
    updateNotifBadge();
    Toast.success(`Lembrete adiado para ${Utils.formatDate(ate)}`);
    if (document.getElementById('modalBackdrop')?.classList.contains('open')) showPendencias();
  }

  function dismissNotif(tag, status) {
    const cfg = DB.getConfig();
    const map = { ...(cfg.notificacoesStatus || {}) };
    map[tag] = { status, data: Utils.todayStr() };
    DB.saveConfig({ ...cfg, notificacoesStatus: map });
    updateNotifBadge();
    // Se a modal de pendências estiver aberta, re-renderiza sem o item removido
    if (document.getElementById('modalBackdrop')?.classList.contains('open')) showPendencias();
  }

  // Reaproveita _pendenciasAtuais() (mesma fonte usada pela modal de
  // Pendências) em vez de recalcular tudo de novo aqui — as duas listas
  // já divergiram uma vez (Contas a Pagar/Marketing só existiam num dos
  // dois lados) e isso é justamente o que causava notificação reaparecendo
  // mesmo depois de excluída.
  function updateNotifBadge() {
    const p = _pendenciasAtuais();
    const total = p.followups.length + p.atrasadas.length + p.parcelasVencidas.length + p.licitacoes.length +
      p.projetosAtrasados.length + p.projSemArt.length + p.contratosVencendoLista.length +
      p.contasPagarVencendo.length + p.marketingProximos.length + p.inspecoesVencendo.length;
    const badge = document.getElementById('notifBadge');
    if (badge) {
      badge.textContent = total;
      badge.style.display = total > 0 ? '' : 'none';
    }
  }

  function _notifActions(tag) {
    return `<button class="btn btn-xs btn-ghost" onclick="App.adiarNotif('${tag}',1)" title="Lembrar amanhã">⏰ 1d</button>
      <button class="btn btn-xs btn-ghost" onclick="App.adiarNotif('${tag}',7)" title="Lembrar daqui a 7 dias">⏰ 7d</button>
      <button class="btn btn-xs btn-ghost" onclick="App.dismissNotif('${tag}','lida')" title="Marcar como lida">✓ Lida</button>
      <button class="btn btn-xs btn-ghost" onclick="App.dismissNotif('${tag}','excluida')" title="Excluir notificação">🗑</button>`;
  }

  /* Recalcula as mesmas listas usadas no sino/Pendências — centralizado
     aqui pra showPendencias() e dismissAllNotifs() nunca ficarem
     dessincronizados sobre o que conta como "pendência visível". */
  function _pendenciasAtuais() {
    const dispensados = _notifDismissed();
    const isLive = tag => !dispensados[tag];

    const leads = DB.getAll('leads');
    const atividades = DB.getAll('atividades');
    const recebiveis = DB.getAll('recebiveis');
    const licitacoes = DB.getAll('licitacoes').filter(l => {
      if (Utils.licEncerrada(l.status)) return false;
      const d = Utils.daysUntil(l.dataAbertura);
      return d != null && d >= 0 && d <= 7 && isLive('lic_'+l.id);
    });

    const followups = leads.filter(l =>
      !['fechado_ganho','executado','fechado_perdido'].includes(l.status) &&
      l.dataProximaAcao && Utils.isOverdue(l.dataProximaAcao) && isLive('lead_'+l.id)
    );
    const atrasadas = atividades.filter(a => a.status === 'pendente' && Utils.isOverdue(a.data) && isLive('atv_'+a.id));
    const parcelasVencidas = [];
    recebiveis.forEach(r => {
      const c = DB.get('clientes', r.clienteId);
      (r.parcelas||[]).forEach(p => {
        if (Utils.parcelaAberta(p) && Utils.isOverdue(p.vencimento) && isLive('parc_'+p.id)) {
          parcelasVencidas.push({ ...p, clienteNome: c?.nome||'—', descricao: r.descricao });
        }
      });
    });
    const projetosAtrasados = DB.getAll('projetos').filter(p =>
      p.status === 'em_andamento' && Utils.isOverdue(p.prazo) && isLive('proj_'+p.id)
    );
    const artsAll = DB.getAll('arts');
    const projSemArt = DB.getAll('projetos').filter(p =>
      p.status === 'em_andamento' &&
      !artsAll.some(a => a.projetoId === p.id) &&
      !p.art?.numero &&
      isLive('art_'+p.id)
    );
    const contratosVencendoLista = (typeof Contratos !== 'undefined' && Contratos.getContratosVencendo)
      ? Contratos.getContratosVencendo(30).filter(c => isLive('contrato_'+c.id))
      : [];

    // Estas duas existiam no aviso do navegador (notifications.js) mas nunca
    // apareciam aqui no sino — por isso não tinham como ser excluídas e
    // voltavam a notificar em toda sessão nova, mesmo com o resto já limpo.
    const contasPagarVencendo = DB.getAll('contaspagar').filter(c => c.status === 'pendente' && c.vencimento).filter(c => {
      const d = Utils.daysUntil(c.vencimento);
      return d != null && d <= 3 && d >= -7 && isLive('cp_'+c.id);
    });
    const marketingProximos = DB.getAll('marketing_posts').filter(p => p.status === 'agendado' && p.dataPublicacao).filter(p => {
      const d = Utils.daysUntil(p.dataPublicacao);
      return d != null && d <= 1 && d >= 0 && isLive('mkt_'+p.id);
    });

    // Equipamentos com inspeção vencida ou vencendo em 30 dias (recorrência)
    const inspecoesVencendo = (typeof Equipamentos !== 'undefined' && Equipamentos.getVencendo)
      ? Equipamentos.getVencendo(30).filter(e => isLive('eqp_' + e.id))
      : [];

    return { followups, atrasadas, parcelasVencidas, licitacoes, projetosAtrasados, projSemArt, contratosVencendoLista, contasPagarVencendo, marketingProximos, inspecoesVencendo };
  }

  /* Adia TODAS as pendências visíveis de uma vez. Útil quando o acúmulo é
     grande e o usuário quer revisar numa data específica em vez de excluir. */
  function adiarTodasNotifs(dias) {
    const p = _pendenciasAtuais();
    const tags = [
      ...p.followups.map(l => 'lead_'+l.id), ...p.atrasadas.map(a => 'atv_'+a.id),
      ...p.parcelasVencidas.map(pc => 'parc_'+pc.id), ...p.licitacoes.map(l => 'lic_'+l.id),
      ...p.projetosAtrasados.map(pr => 'proj_'+pr.id), ...p.projSemArt.map(pr => 'art_'+pr.id),
      ...p.contratosVencendoLista.map(c => 'contrato_'+c.id), ...p.contasPagarVencendo.map(c => 'cp_'+c.id),
      ...p.marketingProximos.map(m => 'mkt_'+m.id), ...p.inspecoesVencendo.map(e => 'eqp_'+e.id),
    ];
    if (!tags.length) { Toast.success('Nenhuma pendência para adiar.'); return; }
    const d = new Date(); d.setDate(d.getDate() + (Number(dias) || 7));
    const ate = Utils.localDateStr(d);
    const cfg = DB.getConfig();
    const map = { ...(cfg.notificacoesStatus || {}) };
    const hoje = Utils.todayStr();
    tags.forEach(t => { map[t] = { status: 'adiada', data: hoje, ate }; });
    DB.saveConfig({ ...cfg, notificacoesStatus: map });
    updateNotifBadge();
    Toast.success(`${tags.length} lembrete(s) adiado(s) para ${Utils.formatDate(ate)}.`);
    showPendencias();
  }

  function dismissAllNotifs() {
    const p = _pendenciasAtuais();
    const tags = [
      ...p.followups.map(l => 'lead_'+l.id),
      ...p.atrasadas.map(a => 'atv_'+a.id),
      ...p.parcelasVencidas.map(pc => 'parc_'+pc.id),
      ...p.licitacoes.map(l => 'lic_'+l.id),
      ...p.projetosAtrasados.map(pr => 'proj_'+pr.id),
      ...p.projSemArt.map(pr => 'art_'+pr.id),
      ...p.contratosVencendoLista.map(c => 'contrato_'+c.id),
      ...p.contasPagarVencendo.map(c => 'cp_'+c.id),
      ...p.marketingProximos.map(m => 'mkt_'+m.id),
      ...p.inspecoesVencendo.map(e => 'eqp_'+e.id),
    ];
    if (tags.length === 0) { Toast.success('Nenhuma pendência para excluir.'); return; }
    if (!confirm(`Excluir todas as ${tags.length} notificação(ões) pendente(s) do sino?\n\nOs registros originais (atividades, leads, contas, etc.) continuam intactos — só a notificação some.`)) return;
    const cfg = DB.getConfig();
    const map = { ...(cfg.notificacoesStatus || {}) };
    const hoje = Utils.todayStr();
    tags.forEach(t => { map[t] = { status: 'excluida', data: hoje }; });
    DB.saveConfig({ ...cfg, notificacoesStatus: map });
    updateNotifBadge();
    Toast.success(`${tags.length} notificação(ões) removida(s) do sino.`);
    showPendencias();
  }

  function showPendencias() {
    const { followups, atrasadas, parcelasVencidas, licitacoes, projetosAtrasados, projSemArt, contratosVencendoLista, contasPagarVencendo, marketingProximos, inspecoesVencendo } = _pendenciasAtuais();
    const totalPendencias = followups.length + atrasadas.length + parcelasVencidas.length + licitacoes.length + projetosAtrasados.length + projSemArt.length + contratosVencendoLista.length + contasPagarVencendo.length + marketingProximos.length + inspecoesVencendo.length;

    // Resumo no topo: com 50+ pendências a lista crua não dizia o que é
    // urgente. Agora mostra o placar por gravidade antes do detalhamento.
    const _venc = (d) => d != null && d < 0;
    const criticas = parcelasVencidas.length + inspecoesVencendo.filter(e => _venc(Utils.daysUntil(e.proximaInspecao))).length
      + contratosVencendoLista.filter(c => _venc(Utils.daysUntil(c.dataFim))).length
      + contasPagarVencendo.filter(c => _venc(Utils.daysUntil(c.vencimento))).length;
    const atrasos = followups.length + atrasadas.length + projetosAtrasados.length;
    const avisos = totalPendencias - criticas - atrasos;
    const _resumoChip = (cor, icone, n, label) => n > 0
      ? `<div style="flex:1;min-width:92px;background:var(--${cor}-light);border:1px solid var(--${cor}-border, var(--border));border-radius:var(--radius);padding:8px 10px;text-align:center">
          <div style="font-size:18px;font-weight:800;color:var(--${cor})">${icone} ${n}</div>
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.4px;color:var(--text-muted)">${label}</div>
        </div>` : '';

    Modal.open({
      title: '⚠ Pendências',
      size: 'modal-lg',
      body: `
        ${totalPendencias > 0 ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
            ${_resumoChip('danger', '💸', criticas, 'Dinheiro / vencido')}
            ${_resumoChip('warning', '⏰', atrasos, 'Em atraso')}
            ${_resumoChip('info', 'ℹ️', avisos, 'A vencer')}
          </div>
          <div class="mb-3" style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
            <span class="text-xs text-muted" style="margin-right:auto;align-self:center">⏰ adia o lembrete · ✓ marca como lida · 🗑 remove do sino (o registro continua intacto)</span>
            <button class="btn btn-xs btn-secondary" onclick="App.adiarTodasNotifs(7)" title="Adiar todas por 7 dias">⏰ Adiar todas (7d)</button>
            <button class="btn btn-xs btn-danger" onclick="App.dismissAllNotifs()">🗑 Excluir Todas (${totalPendencias})</button>
          </div>` : ''}
        ${followups.length > 0 ? `
          <div class="detail-label mb-2">Follow-ups Vencidos (${followups.length})</div>
          ${followups.map(l => {
            const telefone = l.contato || (() => {
              const contatos = DB.getAll('contatos').filter(ct => ct.clienteId === l.clienteId);
              const principal = contatos.find(ct => ct.principal) || contatos[0];
              return principal?.telefone || '';
            })();
            const clienteNome = Utils.getClientName(l.clienteId) || l.clienteNome || '';
            const msgWpp = `Olá ${clienteNome}, tudo bem? Passando para verificar o andamento da proposta de ${l.titulo}. Podemos conversar?`.replace(/['"]/g, '');
            const wppBtn = telefone
              ? `<button class="btn btn-xs btn-success ml-2" onclick="Utils.openWhatsApp('${Utils.escJs(telefone)}', '${Utils.escJs(msgWpp)}')" title="WhatsApp">📱 WhatsApp</button>`
              : '';
            return `<div class="followup-item urgent mb-2" style="flex-wrap:wrap;gap:6px">
              <div style="flex:1"><div class="font-bold text-sm">${Utils.escHtml(clienteNome)}</div>
              <div class="text-xs">${Utils.escHtml(l.titulo)} · ${Utils.escHtml(l.proximaAcao||'')}</div></div>
              <span class="badge badge-red">${Math.abs(Utils.daysUntil(l.dataProximaAcao))}d atraso</span>
              ${wppBtn}
              ${_notifActions('lead_'+l.id)}
            </div>`;
          }).join('')}
        ` : ''}

        ${atrasadas.length > 0 ? `
          <div class="detail-label mb-2 mt-3">Atividades Atrasadas (${atrasadas.length})</div>
          ${atrasadas.map(a => {
            const tipo = Utils.ATIV_TIPO[a.tipo] || { icon:'📌', bg:'#f1f5f9' };
            return `<div class="followup-item urgent mb-2">
              <div class="activity-icon" style="background:${tipo.bg};width:28px;height:28px;font-size:13px">${tipo.icon}</div>
              <div style="flex:1"><div class="font-bold text-sm">${Utils.escHtml(a.titulo)}</div>
              <div class="text-xs">${Utils.escHtml(Utils.getClientName(a.clienteId))} · ${Utils.formatDate(a.data)}</div></div>
              <span class="badge badge-red">${Math.abs(Utils.daysUntil(a.data))}d</span>
              ${_notifActions('atv_'+a.id)}
            </div>`;
          }).join('')}
        ` : ''}

        ${parcelasVencidas.length > 0 ? `
          <div class="detail-label mb-2 mt-3">Parcelas Vencidas (${parcelasVencidas.length})</div>
          ${parcelasVencidas.map(p => `<div class="followup-item urgent mb-2">
            <div style="flex:1"><div class="font-bold text-sm">${Utils.escHtml(p.clienteNome)}</div>
            <div class="text-xs">${Utils.escHtml(p.descricao||'')} · Venc: ${Utils.formatDate(p.vencimento)}</div></div>
            <span class="font-bold text-danger">${Utils.formatCurrency(p.valor)}</span>
            ${_notifActions('parc_'+p.id)}
          </div>`).join('')}
        ` : ''}

        ${licitacoes.length > 0 ? `
          <div class="detail-label mb-2 mt-3">Licitações com Abertura Próxima (${licitacoes.length})</div>
          ${licitacoes.map(l => {
            const dias = Utils.daysUntil(l.dataAbertura);
            return `<div class="followup-item urgent mb-2">
              <div style="flex:1"><div class="font-bold text-sm">🏛 ${Utils.escHtml(l.numero||'—')}</div>
              <div class="text-xs">${Utils.escHtml(Utils.truncate(l.orgao||'',40))}</div></div>
              <span class="badge ${dias===0?'badge-red':dias<=3?'badge-red':'badge-yellow'}">Abertura em ${dias}d</span>
              ${_notifActions('lic_'+l.id)}
            </div>`;
          }).join('')}
        ` : ''}

        ${projetosAtrasados.length > 0 ? `
            <div class="detail-label mb-2 mt-3">Projetos Atrasados (${projetosAtrasados.length})</div>
            ${projetosAtrasados.map(p => `<div class="followup-item urgent mb-2">
              <div style="flex:1">
                <div class="font-bold text-sm">🔧 ${Utils.escHtml(p.titulo)}</div>
                <div class="text-xs">${Utils.escHtml(Utils.getClientName(p.clienteId))} · Prazo: ${Utils.formatDate(p.prazo)}</div>
              </div>
              <span class="badge badge-red">${Math.abs(Utils.daysUntil(p.prazo))}d atraso</span>
              <button class="btn btn-xs btn-secondary" onclick="App.navigate('projetos');Modal.close()">Ver</button>
              ${_notifActions('proj_'+p.id)}
            </div>`).join('')}` : ''}

        ${projSemArt.length > 0 ? `
            <div class="detail-label mb-2 mt-3">Projetos sem ART Registrada (${projSemArt.length})</div>
            ${projSemArt.map(p => `<div class="followup-item urgent mb-2">
              <div style="flex:1">
                <div class="font-bold text-sm">📜 ${Utils.escHtml(p.titulo)}</div>
                <div class="text-xs">${Utils.escHtml(Utils.getClientName(p.clienteId))}</div>
              </div>
              <span class="badge badge-yellow">Sem ART</span>
              <button class="btn btn-xs btn-primary" onclick="Projetos.view('${p.id}','arts')">+ ART</button>
              ${_notifActions('art_'+p.id)}
            </div>`).join('')}` : ''}

        ${(() => {
          if (!contratosVencendoLista.length) return '';
          const vencidos = contratosVencendoLista.filter(c => Utils.daysUntil(c.dataFim) < 0).length;
          const titulo = vencidos > 0
            ? 'Contratos Vencidos e a Vencer (' + contratosVencendoLista.length + ' · ' + vencidos + ' já vencido' + (vencidos > 1 ? 's' : '') + ')'
            : 'Contratos Vencendo em 30 dias (' + contratosVencendoLista.length + ')';
          return '<div class="detail-label mb-2 mt-3">' + titulo + '</div>' +
            contratosVencendoLista.map(function(c) {
              const dias = Utils.daysUntil(c.dataFim);
              const venceu = dias < 0;
              const badge = venceu
                ? '<span class="badge badge-red">Vencido há ' + Math.abs(dias) + 'd</span>'
                : '<span class="badge badge-yellow">' + (dias === 0 ? 'Hoje' : dias + 'd') + '</span>';
              return '<div class="followup-item urgent mb-2"><div style="flex:1"><div class="font-bold text-sm">📋 ' + Utils.escHtml(c.objeto||c.numero||'—') + '</div><div class="text-xs">' + Utils.escHtml(Utils.getClientName(c.clienteId)) + ' · ' + (venceu ? 'Venceu' : 'Vence') + ': ' + Utils.formatDate(c.dataFim) + '</div></div>' + badge + '<button class="btn btn-xs btn-secondary" onclick="App.navigate(\'contratos\');Modal.close()">Ver</button>' + _notifActions('contrato_'+c.id) + '</div>';
            }).join('');
        })()}

        ${contasPagarVencendo.length > 0 ? `
          <div class="detail-label mb-2 mt-3">Contas a Pagar (${contasPagarVencendo.length})</div>
          ${contasPagarVencendo.map(c => {
            const dias = Utils.daysUntil(c.vencimento);
            const venceu = dias < 0;
            return `<div class="followup-item urgent mb-2">
              <div style="flex:1"><div class="font-bold text-sm">💸 ${Utils.escHtml(c.fornecedor||'—')}</div>
              <div class="text-xs">${Utils.escHtml(c.categoria||'')} · ${venceu ? 'Venceu' : 'Vence'}: ${Utils.formatDate(c.vencimento)}</div></div>
              <span class="badge ${venceu?'badge-red':'badge-yellow'}">${venceu ? 'Vencida há '+Math.abs(dias)+'d' : (dias===0?'Hoje':dias+'d')}</span>
              <span class="font-bold">${Utils.formatCurrency(c.valor)}</span>
              ${_notifActions('cp_'+c.id)}
            </div>`;
          }).join('')}
        ` : ''}

        ${marketingProximos.length > 0 ? `
          <div class="detail-label mb-2 mt-3">Posts Agendados (${marketingProximos.length})</div>
          ${marketingProximos.map(m => {
            const dias = Utils.daysUntil(m.dataPublicacao);
            return `<div class="followup-item urgent mb-2">
              <div style="flex:1"><div class="font-bold text-sm">📢 ${Utils.escHtml(Utils.truncate(m.titulo||'',50))}</div>
              <div class="text-xs">${Utils.escHtml(m.canal||'')} · Publica: ${Utils.formatDate(m.dataPublicacao)}</div></div>
              <span class="badge badge-blue">${dias===0?'Hoje':`em ${dias}d`}</span>
              ${_notifActions('mkt_'+m.id)}
            </div>`;
          }).join('')}
        ` : ''}

        ${inspecoesVencendo.length > 0 ? `
          <div class="detail-label mb-2 mt-3">Inspeções de Equipamentos (${inspecoesVencendo.length})</div>
          ${inspecoesVencendo.map(e => {
            const dias = Utils.daysUntil(e.proximaInspecao);
            const venceu = dias < 0;
            return `<div class="followup-item urgent mb-2">
              <div style="flex:1"><div class="font-bold text-sm">⚙️ ${Utils.escHtml(e.tag || e.descricao || '—')} · ${Utils.escHtml(e.norma || '')}</div>
              <div class="text-xs">${Utils.escHtml(Utils.getClientName(e.clienteId))} · ${venceu ? 'Venceu' : 'Vence'}: ${Utils.formatDate(e.proximaInspecao)}</div></div>
              <span class="badge ${venceu ? 'badge-red' : 'badge-yellow'}">${venceu ? 'Vencida há ' + Math.abs(dias) + 'd' : (dias === 0 ? 'Hoje' : dias + 'd')}</span>
              <button class="btn btn-xs btn-secondary" onclick="App.navigate('equipamentos');Modal.close()">Ver</button>
              ${_notifActions('eqp_' + e.id)}
            </div>`;
          }).join('')}
        ` : ''}

        ${followups.length === 0 && atrasadas.length === 0 && parcelasVencidas.length === 0 && licitacoes.length === 0 &&
          projetosAtrasados.length === 0 && projSemArt.length === 0 && contratosVencendoLista.length === 0 &&
          contasPagarVencendo.length === 0 && marketingProximos.length === 0 && inspecoesVencendo.length === 0 ?
          '<div class="empty-state"><div class="empty-icon">✅</div><div class="empty-title">Tudo em dia!</div><div class="empty-sub">Nenhuma pendência no momento.</div></div>' : ''}
      `,
    });
  }

  function _highlight(text, term) {
    if (!text || !term) return Utils.escHtml(text || '');
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return Utils.escHtml(String(text)).replace(new RegExp(`(${escaped})`, 'gi'), '<mark style="background:#fef08a;border-radius:2px;padding:0 1px">$1</mark>');
  }

  function _handleSearchKeydown(e) {
    const panel = document.getElementById('searchPanel');
    if (!panel || panel.style.display === 'none') return;
    const items = panel.querySelectorAll('.search-result-item');
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      _searchSelectedIdx = Math.min(_searchSelectedIdx + 1, items.length - 1);
      _updateSearchSelection(items);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      _searchSelectedIdx = Math.max(_searchSelectedIdx - 1, -1);
      _updateSearchSelection(items);
    } else if (e.key === 'Enter' && _searchSelectedIdx >= 0) {
      e.preventDefault();
      if (_searchResultActions[_searchSelectedIdx]) {
        _searchResultActions[_searchSelectedIdx]();
        closeSearch();
      }
    }
  }

  function _updateSearchSelection(items) {
    items.forEach((item, i) => {
      item.style.background = i === _searchSelectedIdx ? 'var(--primary-light, #eff6ff)' : '';
    });
  }

  function search(term) {
    const panel = document.getElementById('searchPanel');
    if (!term || term.length < 2) { if (panel) panel.style.display = 'none'; return; }

    _searchSelectedIdx = -1;
    _searchResultActions = [];

    const t = term.toLowerCase();

    // Estrutura: { category, icon, items: [{title, sub, action}] }
    const groups = [];

    // Clientes (max 4)
    const clientes = DB.getAll('clientes').filter(c =>
      c.nome?.toLowerCase().includes(t) ||
      c.cnpj?.includes(t) ||
      c.segmento?.toLowerCase().includes(t) ||
      c.cidade?.toLowerCase().includes(t)
    ).slice(0, 4);
    if (clientes.length) {
      groups.push({
        icon: '🏢', category: 'Clientes', items: clientes.map(c => ({
          title: c.nome,
          sub: (c.segmento || '') + (c.cidade ? ' · ' + c.cidade : ''),
          action: () => { try { App.navigate('clientes'); setTimeout(() => Clientes.view(c.id), 300); } catch(e) { App.navigate('clientes'); } }
        }))
      });
    }

    // Leads (max 4)
    const leads = DB.getAll('leads').filter(l =>
      l.titulo?.toLowerCase().includes(t) ||
      l.decisor?.toLowerCase().includes(t) ||
      Utils.getClientName(l.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 4);
    if (leads.length) {
      groups.push({
        icon: '💼', category: 'Leads', items: leads.map(l => ({
          title: l.titulo,
          sub: Utils.getClientName(l.clienteId),
          action: () => { try { App.navigate('pipeline'); setTimeout(() => Pipeline.viewLead(l.id), 300); } catch(e) { App.navigate('pipeline'); } }
        }))
      });
    }

    // Projetos (max 3)
    const projetos = DB.getAll('projetos').filter(p =>
      p.titulo?.toLowerCase().includes(t) ||
      p.codigo?.toLowerCase().includes(t) ||
      Utils.getClientName(p.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 3);
    if (projetos.length) {
      groups.push({
        icon: '📋', category: 'Projetos', items: projetos.map(p => ({
          title: p.titulo,
          sub: Utils.getClientName(p.clienteId) + (p.prazo ? ' · ' + Utils.formatDate(p.prazo) : ''),
          action: () => { try { App.navigate('projetos'); setTimeout(() => Projetos.view(p.id), 300); } catch(e) { App.navigate('projetos'); } }
        }))
      });
    }

    // Propostas (max 3)
    const propostas = DB.getAll('propostas').filter(p =>
      p.titulo?.toLowerCase().includes(t) ||
      p.numero?.toLowerCase().includes(t) ||
      Utils.getClientName(p.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 3);
    if (propostas.length) {
      groups.push({
        icon: '📄', category: 'Propostas', items: propostas.map(p => ({
          title: (p.numero ? p.numero + ' · ' : '') + p.titulo,
          sub: Utils.getClientName(p.clienteId),
          action: () => { try { App.navigate('propostas'); setTimeout(() => Propostas.view(p.id), 300); } catch(e) { App.navigate('propostas'); } }
        }))
      });
    }

    // Contratos (max 2)
    const contratos = DB.getAll('contratos').filter(ct =>
      ct.numero?.toLowerCase().includes(t) ||
      ct.titulo?.toLowerCase().includes(t) ||
      Utils.getClientName(ct.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 2);
    if (contratos.length) {
      groups.push({
        icon: '📝', category: 'Contratos', items: contratos.map(ct => ({
          title: (ct.numero ? ct.numero + ' · ' : '') + (ct.titulo || ''),
          sub: Utils.getClientName(ct.clienteId),
          action: () => { try { App.navigate('contratos'); setTimeout(() => Contratos.view(ct.id), 300); } catch(e) { App.navigate('contratos'); } }
        }))
      });
    }

    // Licitações (max 2)
    const licitacoes = DB.getAll('licitacoes').filter(l =>
      l.numero?.toLowerCase().includes(t) ||
      l.orgao?.toLowerCase().includes(t) ||
      l.objeto?.toLowerCase().includes(t)
    ).slice(0, 2);
    if (licitacoes.length) {
      groups.push({
        icon: '🏛', category: 'Licitações', items: licitacoes.map(l => ({
          title: (l.numero ? l.numero + ' · ' : '') + (l.orgao || ''),
          sub: l.objeto ? Utils.truncate(l.objeto, 60) : '',
          action: () => { try { App.navigate('licitacoes'); setTimeout(() => Licitacoes.view(l.id), 300); } catch(e) { App.navigate('licitacoes'); } }
        }))
      });
    }

    // Contatos (max 2)
    const contatos = DB.getAll('contatos').filter(c =>
      c.nome?.toLowerCase().includes(t) ||
      c.email?.toLowerCase().includes(t) ||
      c.empresa?.toLowerCase().includes(t)
    ).slice(0, 2);
    if (contatos.length) {
      groups.push({
        icon: '👤', category: 'Contatos', items: contatos.map(c => ({
          title: c.nome,
          sub: (c.cargo || '') + (c.empresa ? ' · ' + c.empresa : ''),
          action: () => { App.navigate('contatos'); }
        }))
      });
    }

    // Equipamentos (max 3)
    const equipamentos = DB.getAll('equipamentos').filter(e =>
      e.tag?.toLowerCase().includes(t) || e.descricao?.toLowerCase().includes(t) ||
      e.numeroSerie?.toLowerCase().includes(t) || e.modelo?.toLowerCase().includes(t) ||
      e.fabricante?.toLowerCase().includes(t) ||
      Utils.getClientName(e.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 3);
    if (equipamentos.length) {
      groups.push({
        icon: '⚙️', category: 'Equipamentos', items: equipamentos.map(e => ({
          title: (e.tag || '') + (e.descricao ? ' · ' + e.descricao : ''),
          sub: Utils.getClientName(e.clienteId) + (e.numeroSerie ? ' · s/n ' + e.numeroSerie : '') + (e.proximaInspecao ? ' · próx. ' + Utils.formatDate(e.proximaInspecao) : ''),
          action: () => { App.navigate('equipamentos'); setTimeout(() => Equipamentos.openForm(e.id), 300); }
        }))
      });
    }
    // Visitas técnicas (max 2)
    const visitas = DB.getAll('visitas').filter(v =>
      v.numero?.toLowerCase().includes(t) || v.objetivo?.toLowerCase().includes(t) || Utils.getClientName(v.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 2);
    if (visitas.length) {
      groups.push({
        icon: '🏭', category: 'Visitas Técnicas', items: visitas.map(v => ({
          title: (v.numero ? v.numero + ' · ' : '') + (v.objetivo || ''),
          sub: Utils.getClientName(v.clienteId) + (v.data ? ' · ' + Utils.formatDate(v.data) : ''),
          action: () => { App.navigate('visitas'); setTimeout(() => Visitas.view(v.id), 300); }
        }))
      });
    }

    // Arquivos anexados (max 3) — acha o laudo pelo nome do arquivo
    const anexos = (typeof Anexos !== 'undefined' ? DB.getAll('anexos') : []).filter(a =>
      !a.removido && (
        a.nome?.toLowerCase().includes(t) ||
        a.descricao?.toLowerCase().includes(t) ||
        (Anexos.TIPOS[a.tipo]?.label || '').toLowerCase().includes(t)
      )
    ).slice(0, 3);
    if (anexos.length) {
      groups.push({
        icon: '📎', category: 'Arquivos', items: anexos.map(a => ({
          title: a.nome || '(sem nome)',
          sub: Anexos.ondeEsta(a) + (a.validade ? ' · validade ' + Utils.formatDate(a.validade) : ''),
          action: () => { try { Anexos.abrir(a.entidade, a.registroId, ''); } catch (e) { App.navigate('documentos'); } }
        }))
      });
    }

    // Recebíveis (max 2)
    const recebiveis = DB.getAll('recebiveis').filter(r =>
      r.descricao?.toLowerCase().includes(t) ||
      Utils.getClientName(r.clienteId)?.toLowerCase().includes(t)
    ).slice(0, 2);
    if (recebiveis.length) {
      groups.push({
        icon: '💰', category: 'Recebíveis', items: recebiveis.map(r => ({
          title: r.descricao || '(sem descrição)',
          sub: Utils.getClientName(r.clienteId),
          action: () => { App.navigate('financeiro'); }
        }))
      });
    }

    if (!panel) return;

    const totalItems = groups.reduce((s, g) => s + g.items.length, 0);

    if (!totalItems) {
      panel.innerHTML = `<div style="padding:16px;text-align:center;color:var(--text-muted);font-size:13px">Nenhum resultado para "${Utils.escHtml(term)}"</div>`;
      panel.style.display = 'block';
      return;
    }

    // Construir HTML agrupado e preencher _searchResultActions
    let globalIdx = 0;
    let html = `<div style="padding:8px 16px;border-bottom:1px solid var(--border);font-size:11px;color:var(--text-muted)">${totalItems} resultado${totalItems !== 1 ? 's' : ''} para "<strong>${Utils.escHtml(term)}</strong>"</div>`;

    groups.forEach(group => {
      html += `<div style="padding:6px 12px 2px;font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.8px">${group.icon} ${Utils.escHtml(group.category)} (${group.items.length})</div>`;
      group.items.forEach(item => {
        const idx = globalIdx++;
        _searchResultActions.push(item.action);
        html += `
          <div class="search-result-item" data-result-index="${idx}" onclick="_searchResultActions_call(${idx})" style="cursor:pointer">
            <span class="search-result-icon">${group.icon}</span>
            <div style="flex:1;min-width:0">
              <div class="search-result-title">${_highlight(item.title, term)}</div>
              ${item.sub ? `<div class="search-result-sub">${_highlight(item.sub, term)}</div>` : ''}
            </div>
            <span style="font-size:10px;color:var(--text-muted);flex-shrink:0">↵</span>
          </div>`;
      });
    });

    panel.innerHTML = html;
    panel.style.display = 'block';
  }

  // Exposed helper so inline onclick can call result actions
  window._searchResultActions_call = function(idx) {
    if (_searchResultActions[idx]) {
      _searchResultActions[idx]();
      App.closeSearch();
    }
  };

  function closeSearch() {
    const panel = document.getElementById('searchPanel');
    if (panel) panel.style.display = 'none';
    const input = document.getElementById('globalSearch');
    if (input) input.value = '';
    document.querySelector('.search-wrap')?.classList.remove('mobile-open');
  }

  /* Busca em tela cheia no mobile (o campo fica oculto em telas pequenas) */
  function toggleMobileSearch(force) {
    const wrap = document.querySelector('.search-wrap');
    if (!wrap) return;
    const open = force !== undefined ? force : !wrap.classList.contains('mobile-open');
    if (open) {
      wrap.classList.add('mobile-open');
      setTimeout(() => document.getElementById('globalSearch')?.focus(), 60);
    } else {
      closeSearch();
    }
  }

  /* Modo escuro — um único estado para os dois botões (barra superior e
     menu lateral). Antes cada botão tinha seu próprio mecanismo e chave no
     localStorage (body.dark-mode / data-theme), e era possível ficar com
     um ligado e o outro desligado, ícones fora de sincronia. */
  function _setTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    document.body.classList.toggle('dark-mode', dark);
    localStorage.setItem('crm_theme', dark ? 'dark' : 'light');
    localStorage.removeItem('crm_dark');
    const btn = document.getElementById('darkToggle');
    if (btn) btn.textContent = dark ? '☀️' : '🌙';
    const icon = document.getElementById('darkModeIcon');
    if (icon) icon.textContent = dark ? '☀️' : '🌙';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#071120' : '#0B1B33');
  }
  function toggleTheme() {
    _setTheme(document.body.classList.contains('dark-mode') ? 'light' : 'dark');
  }
  const toggleDark = toggleTheme;      // compat: botão da barra superior
  const toggleDarkMode = toggleTheme;  // compat: botão do menu lateral

  /* ================================================
     CAPTURA RÁPIDA — adicionar item em 2 cliques
     ================================================ */
  function quickCapture() {
    const cfg = DB.getConfig();
    const clientes = DB.getAll('clientes').filter(c => c.ativo !== false);
    const clientOpts = clientes.map(c => `<option value="${c.id}">${Utils.escHtml(c.nome)}</option>`).join('');
    const respOpts = cfg.responsaveis.map(r => `<option value="${Utils.escHtml(r)}">${Utils.escHtml(r)}</option>`).join('');
    const hoje = Utils.todayStr();

    Modal.open({
      title: '⚡ Captura Rápida',
      body: `
        ${typeof Captura !== 'undefined' ? Captura.campoHtml() : ''}
        <div style="display:flex;align-items:center;gap:8px;margin:14px 0 12px">
          <div style="flex:1;height:1px;background:var(--border)"></div>
          <span style="font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.4px;font-weight:700">ou preencha o formulário</span>
          <div style="flex:1;height:1px;background:var(--border)"></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:20px">
          ${[
            { id:'qc-lead',   icon:'💼', label:'Lead',       color:'#1a56db' },
            { id:'qc-atv',    icon:'📋', label:'Atividade',  color:'#10b981' },
            { id:'qc-nota',   icon:'📝', label:'Nota',       color:'#8b5cf6' },
            { id:'qc-conta',  icon:'💸', label:'Conta a Pagar', color:'#ef4444' },
          ].map(t => `
            <div class="qc-tipo ${t.id === 'qc-lead' ? 'active' : ''}" data-tipo="${t.id}"
              style="cursor:pointer;text-align:center;padding:12px 8px;border-radius:var(--radius);border:2px solid ${t.id==='qc-lead'?t.color:'var(--border)'};background:${t.id==='qc-lead'?t.color+'15':'var(--bg)'};transition:all .15s"
              onclick="document.querySelectorAll('.qc-tipo').forEach(el=>{el.style.borderColor='var(--border)';el.style.background='var(--bg)';el.classList.remove('active')});this.style.borderColor='${t.color}';this.style.background='${t.color}15';this.classList.add('active');App._renderQcForm('${t.id}')">
              <div style="font-size:22px;margin-bottom:4px">${t.icon}</div>
              <div style="font-size:11px;font-weight:600;color:${t.color}">${t.label}</div>
            </div>`).join('')}
        </div>
        <div id="qcFormArea"></div>
      `,
      saveLabel: '⚡ Salvar rápido',
      saveCb: () => _saveQuickCapture(),
    });
    setTimeout(() => {
      _renderQcForm('qc-lead');
      // o formulário abaixo tem autofocus próprio; o cursor pertence ao campo
      // de uma linha, que é o caminho rápido
      document.getElementById('capLinha')?.focus();
    }, 50);
  }

  function _renderQcForm(tipo) {
    const cfg = DB.getConfig();
    const clientes = DB.getAll('clientes').filter(c => c.ativo !== false);
    const clientOpts = '<option value="">— Cliente —</option>' + clientes.map(c => `<option value="${c.id}">${Utils.escHtml(c.nome)}</option>`).join('');
    const respOpts = '<option value="">— Responsável —</option>' + cfg.responsaveis.map(r => `<option value="${Utils.escHtml(r)}">${Utils.escHtml(r)}</option>`).join('');
    const hoje = Utils.todayStr();
    const el = document.getElementById('qcFormArea');
    if (!el) return;

    const forms = {
      'qc-lead': `
        <div class="form-group"><label class="form-label">Oportunidade *</label><input class="form-control" id="qcTitulo" placeholder="Ex: Adequação NR-12 — Nome da Empresa" autofocus></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Cliente</label><select class="form-control" id="qcCliente">${clientOpts}</select></div>
          <div class="form-group"><label class="form-label">Valor Est. (R$)</label><input class="form-control" id="qcValor" type="text" inputmode="decimal" placeholder="0"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Responsável</label><select class="form-control" id="qcResp">${respOpts}</select></div>
          <div class="form-group"><label class="form-label">Próxima ação em</label><input class="form-control" id="qcDataAcao" type="date" value="${hoje}"></div>
        </div>`,
      'qc-atv': `
        <div class="form-group"><label class="form-label">Atividade *</label><input class="form-control" id="qcTitulo" placeholder="Ex: Ligar para decisor da empresa X" autofocus></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Data</label><input class="form-control" id="qcData" type="date" value="${hoje}"></div>
          <div class="form-group"><label class="form-label">Hora</label><input class="form-control" id="qcHora" type="time" value="09:00"></div>
          <div class="form-group"><label class="form-label">Prioridade</label>
            <select class="form-control" id="qcPrioridade"><option value="media">Média</option><option value="alta">Alta</option><option value="baixa">Baixa</option></select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Cliente</label><select class="form-control" id="qcCliente">${clientOpts}</select></div>
          <div class="form-group"><label class="form-label">Responsável</label><select class="form-control" id="qcResp">${respOpts}</select></div>
        </div>`,
      'qc-nota': `
        <div class="form-group"><label class="form-label">Título da Nota *</label><input class="form-control" id="qcTitulo" placeholder="Ex: Retorno do cliente sobre proposta" autofocus></div>
        <div class="form-group"><label class="form-label">Conteúdo da nota</label><textarea class="form-control" id="qcNota" rows="4" placeholder="Escreva aqui..."></textarea></div>
        <div class="form-group"><label class="form-label">Cliente</label><select class="form-control" id="qcCliente">${clientOpts}</select></div>`,
      'qc-conta': `
        <div class="form-group"><label class="form-label">Fornecedor / Descrição *</label><input class="form-control" id="qcTitulo" placeholder="Ex: Combustível campo — maio" autofocus></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Valor (R$) *</label><input class="form-control" id="qcValor" type="text" inputmode="decimal" placeholder="0"></div>
          <div class="form-group"><label class="form-label">Vencimento</label><input class="form-control" id="qcVencimento" type="date" value="${hoje}"></div>
        </div>
        <div class="form-group"><label class="form-label">Categoria</label>
          <select class="form-control" id="qcCategoria">
            <option>Combustível</option><option>Materiais</option><option>Aluguel</option><option>TI</option><option>Contabilidade</option><option>Marketing</option><option>Subcontratados</option><option>Outros</option>
          </select>
        </div>`,
    };
    el.innerHTML = forms[tipo] || '';
  }

  function _saveQuickCapture() {
    const tipo = document.querySelector('.qc-tipo.active')?.dataset?.tipo || 'qc-lead';
    const titulo = document.getElementById('qcTitulo')?.value?.trim();
    if (!titulo) { Toast.error('Título obrigatório'); return; }

    if (tipo === 'qc-lead') {
      DB.create('leads', {
        titulo,
        status: 'lead_identificado',
        dataEntrada: Utils.todayStr(),
        clienteId: document.getElementById('qcCliente')?.value || '',
        valorEstimado: Utils.parseMoney(document.getElementById('qcValor')?.value) || 0,
        responsavel: document.getElementById('qcResp')?.value || '',
        dataProximaAcao: document.getElementById('qcDataAcao')?.value || '',
        proximaAcao: 'Primeiro contato',
        origemLead: 'Prospecção',
      });
      Toast.success('Lead criado!');
    } else if (tipo === 'qc-atv') {
      DB.create('atividades', {
        titulo,
        tipo: 'tarefa',
        status: 'pendente',
        prioridade: document.getElementById('qcPrioridade')?.value || 'media',
        data: document.getElementById('qcData')?.value || Utils.todayStr(),
        hora: document.getElementById('qcHora')?.value || '',
        clienteId: document.getElementById('qcCliente')?.value || '',
        responsavel: document.getElementById('qcResp')?.value || '',
      });
      Toast.success('Atividade criada!');
    } else if (tipo === 'qc-nota') {
      DB.create('atividades', {
        titulo,
        tipo: 'nota',
        status: 'concluida',
        prioridade: 'baixa',
        data: Utils.todayStr(),
        clienteId: document.getElementById('qcCliente')?.value || '',
        descricao: document.getElementById('qcNota')?.value || '',
      });
      Toast.success('Nota registrada!');
    } else if (tipo === 'qc-conta') {
      const valor = Utils.parseMoney(document.getElementById('qcValor')?.value);
      if (!valor) { Toast.error('Valor obrigatório'); return; }
      DB.create('contaspagar', {
        fornecedor: titulo,
        descricao: titulo,
        categoria: document.getElementById('qcCategoria')?.value || 'Outros',
        valor,
        vencimento: document.getElementById('qcVencimento')?.value || Utils.todayStr(),
        status: 'pendente',
        recorrente: false,
      });
      Toast.success('Conta a pagar criada!');
    }

    Modal.close();
    // Refresh a página atual se afetada
    if (_currentPage === 'pipeline' && tipo === 'qc-lead') PAGES.pipeline.module.render();
    if (_currentPage === 'atividades' && ['qc-atv','qc-nota'].includes(tipo)) PAGES.atividades.module.render();
    if (_currentPage === 'financeiro' && tipo === 'qc-conta') PAGES.financeiro.module.render();
    App.updateNotifBadge();
  }

  function _applyDark() {
    // Aceita as duas chaves antigas para quem já tinha o modo escuro ligado
    const saved = localStorage.getItem('crm_theme') || (localStorage.getItem('crm_dark') === '1' ? 'dark' : 'light');
    _setTheme(saved === 'dark' ? 'dark' : 'light');
  }

  /* ================================================
     PERMISSÕES DE NAVEGAÇÃO (sistema de perfis)
     ================================================ */
  function aplicarPermissoesNavegacao() {
    try {
      // Obter e-mail do usuário logado
      const emailLogado = typeof Auth !== 'undefined' ? (Auth.getCurrentEmail?.() || '') : '';

      const cfg = DB.getConfig();
      const usuariosPerfis = cfg.usuariosPerfis || [];

      // Encontrar perfil do usuário atual
      const perfil = usuariosPerfis.find(u => u.email?.toLowerCase() === emailLogado);
      const role = perfil?.role || 'admin'; // padrão: admin (caso não configurado)

      const rolePages = typeof Config !== 'undefined' ? Config.getRolePages?.() : null;
      if (!rolePages) return; // Config não carregado ainda

      /* Visibilidade dos links do menu lateral.

         O link de um grupo abre a primeira tela do grupo, então olhar só o
         data-page dele escondia o grupo inteiro quando essa primeira tela era
         restrita, levando junto telas que o perfil podia ver. Um grupo some
         apenas quando NENHUMA das telas dele é permitida; caso contrário o
         link passa a abrir a primeira tela permitida. */
      document.querySelectorAll('.nav-link[data-page], .bottom-nav-item[data-page]').forEach(link => {
        const grupo = link.dataset.grupo;
        const destino = grupo
          ? _primeiraDoGrupo(grupo)
          : (_podeVer(link.dataset.page) ? link.dataset.page : null);
        if (destino) {
          link.style.display = '';
          link.dataset.page = destino;
        } else {
          link.style.display = 'none';
        }
      });

      /* Título de seção sem nenhum link visível embaixo é só ruído: para o
         perfil Comercial sobravam "FINANCEIRO" e "PESSOAL" encabeçando nada.
         A seção vai até o próximo título. */
      const rotulos = [...document.querySelectorAll('.nav-section-label')];
      rotulos.forEach(rotulo => {
        let temLink = false;
        let el = rotulo.nextElementSibling;
        while (el && !el.classList.contains('nav-section-label')) {
          if (el.matches?.('.nav-link[data-page]') && el.style.display !== 'none') { temLink = true; break; }
          el = el.nextElementSibling;
        }
        rotulo.style.display = temLink ? '' : 'none';
      });

      // Atualizar role visível no sidebar
      const roleEl = document.getElementById('sidebarRole');
      if (roleEl && perfil) {
        const roles = Config.getRoles?.() || {};
        roleEl.textContent = roles[role]?.label || role;
      }
    } catch(e) {
      // silencioso — não bloqueia o sistema
      console.warn('[App] aplicarPermissoesNavegacao:', e);
    }
  }

  return { init, navigate, addNew, toggleTelasVazias, setPaginaInicial, _paginaInicial, atualizarStatusRede, _grupoDe, GRUPOS, toggleSidebar, updateBrand, updateUserInfo, updateNotifBadge, showPendencias, dismissNotif, dismissAllNotifs, adiarNotif, adiarTodasNotifs, search, closeSearch, toggleMobileSearch, toggleDark, toggleDarkMode, toggleTheme, refreshIfNeeded, quickCapture, _renderQcForm, _saveQuickCapture, aplicarPermissoesNavegacao };
})();

// Inicialização — Auth verifica sessão e chama App.init() após loadAll()
document.addEventListener('DOMContentLoaded', () => Auth.init());
