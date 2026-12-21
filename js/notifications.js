/* ==========================================
   notifications.js — Gerenciador de lembretes e alertas
   ========================================== */
const Notifications = (() => {

  /* Quais pendências já foram avisadas HOJE.

     Estava em sessionStorage, que é por aba: abrir o CRM numa segunda aba, ou
     simplesmente recarregar a página, zerava a lista e o mesmo alerta era
     disparado de novo. Em localStorage, com o dia na chave, o aviso sai uma
     vez por dia por item, em qualquer aba do mesmo navegador, e volta a sair
     amanhã se a pendência continuar lá. */
  const NOTIF_KEY = 'crm_notif_sent';

  function _avisadosHoje() {
    try {
      const raw = localStorage.getItem(NOTIF_KEY);
      if (!raw) return [];
      const o = JSON.parse(raw);
      if (!o || o.dia !== Utils.todayStr() || !Array.isArray(o.tags)) return [];
      return o.tags;
    } catch (e) {
      console.warn('[Notifications] cache de avisos inválido, ignorando:', e);
      return [];
    }
  }

  function _marcarAvisados(tags) {
    try {
      localStorage.setItem(NOTIF_KEY, JSON.stringify({ dia: Utils.todayStr(), tags }));
    } catch (e) { /* localStorage cheio ou bloqueado: avisar de novo e melhor que quebrar */ }
  }

  /* ---- Preferências padrão ---- */
  function _defaultPrefs() {
    return {
      browser:  true,
      inApp:    true,
      email:    false,
      emailDest: '',
      horaChecagem: '08:00',
      // Fora desta janela o CRM não dispara notificação do navegador (ainda
      // conta no sino). Antes, abrir o CRM às 23h disparava tudo.
      silencioDe:  '20:00',
      silencioAte: '07:00',
      // Uma notificação do navegador por vez, agrupada. Antes era UMA POR
      // ITEM: com 26 follow-ups + 17 atividades atrasadas o sistema abria
      // dezenas de notificações de uma vez ao abrir o CRM.
      agruparBrowser: true,
      antecedencia: {
        atividades:  1,
        reunioes:    1,
        leads:       0,
        parcelas:    3,
        licitacoes:  3,
        marketing:   1,
        contasPagar: 3,
      },
      /* Faixas dos dois alertas que não são de data e sim de ritmo. */
      orcamentoAlertaPct: 80,
      leadFrioDias: 21,
    };
  }

  function getPrefs() {
    const cfg = DB.getConfig();
    return { ..._defaultPrefs(), ...(cfg.notificacoes || {}) };
  }

  function savePrefs(prefs) {
    const cfg = DB.getConfig();
    DB.saveConfig({ ...cfg, notificacoes: prefs });
  }

  /* ---- Inicialização ----
     Protegido contra chamada repetida. A causa raiz de notificação duplicada
     era o app religar a cada renovação de token e chamar init() de novo, o
     que criava mais um setInterval de verificação por hora de aba aberta.
     A correção principal está no auth.js; esta guarda é a segunda trava. */
  let _iniciado = false;

  async function init() {
    if (_iniciado) return;
    _iniciado = true;
    _registerSW();
    await _requestPermission();
    _startPeriodicCheck();
    _checkAll(); // verifica imediatamente ao carregar
    _checkWeeklySummary(); // verifica se deve mostrar resumo semanal

    // Browser push permission (se ainda não decidido)
    if ('Notification' in window && Notification.permission === 'default') {
      setTimeout(function() { Notification.requestPermission(); }, 3000);
    }
    // Faxina do histórico de dispensas (ver limparDispensasAntigas)
    setTimeout(function() { limparDispensasAntigas(true); }, 2500);
    // (Removida aqui a notificação fixa de "Contratos Vencendo": ela ignorava
    //  as preferências e as dispensas do usuário, e reaparecia em toda sessão.
    //  Contratos vencendo já entram pelo sino e pelo _checkAll.)
  }

  /* ---- Service Worker ----
     O caminho vem da própria URL da página, não fixo em '/BIKOWS-CRM/': assim
     funciona igual no GitHub Pages (que serve sob um subdiretório), em
     pré-visualização local e em qualquer domínio que o CRM venha a ter. Antes,
     fora do GitHub Pages o registro dava 404 e o app ficava sem offline e sem
     notificação, em silêncio. */
  function _registerSW() {
    if (!('serviceWorker' in navigator)) return;
    const base = location.pathname.replace(/[^/]*$/, '');   // .../BIKOWS-CRM/
    navigator.serviceWorker.register(base + 'sw.js', { scope: base })
      .then(reg => {
        console.log('[SW] Registrado:', reg.scope);
        // Versão nova encontrada: assume na hora, sem esperar fechar as abas
        reg.addEventListener('updatefound', () => {
          const novo = reg.installing;
          if (!novo) return;
          novo.addEventListener('statechange', () => {
            if (novo.state === 'installed' && navigator.serviceWorker.controller) {
              novo.postMessage('skip-waiting');
            }
          });
        });
      })
      .catch(err => console.warn('[SW] Erro:', err));
  }

  /* ---- Permissão de notificação ---- */
  async function _requestPermission() {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  }

  async function requestPermission() {
    const granted = await _requestPermission();
    if (granted) Toast.success('Notificações do navegador ativadas!');
    else Toast.error('Permissão de notificação negada pelo navegador.');
    return granted;
  }

  /* ---- Verificação periódica ---- */
  let _timerCheck = null;

  function _startPeriodicCheck() {
    // Verifica a cada 30 minutos. Limpa o anterior: dois timers rodando
    // significam dois avisos.
    if (_timerCheck) clearInterval(_timerCheck);
    _timerCheck = setInterval(() => _checkAll(), 30 * 60 * 1000);
  }

  /* ====================================================
     VERIFICAÇÕES
     ==================================================== */
  function _checkAll() {
    const prefs = getPrefs();
    let items = [];

    items.push(..._checkAtividades(prefs));
    items.push(..._checkLeads(prefs));
    items.push(..._checkParcelas(prefs));
    items.push(..._checkLicitacoes(prefs));
    items.push(..._checkContasPagar(prefs));
    items.push(..._checkInspecoes(prefs));
    items.push(..._checkARTPendente(prefs));
    items.push(..._checkAnexosVencendo(prefs));
    items.push(..._checkMarketing(prefs));
    items.push(..._checkCPLTrafico(prefs));
    items.push(..._checkOrcamentoEstourando(prefs));
    items.push(..._checkLeadsEsfriando(prefs));
    items.push(..._checkMetasEmRisco(prefs));

    // Remove itens que o usuário já marcou como lida/excluída no sino de notificações
    // (persistido em config — evita repetir o mesmo alerta a cada nova sessão/aba)
    const dispensados = DB.getConfig().notificacoesStatus || {};
    items = items.filter(i => !dispensados[i.tag]);

    if (items.length === 0) return;

    // Evita re-avisar o que já foi avisado hoje, em qualquer aba.
    const sent = _avisadosHoje();
    const novos = items.filter(i => !sent.includes(i.tag));

    if (novos.length === 0) return;

    if (prefs.browser && !_emSilencio(prefs)) {
      if (prefs.agruparBrowser !== false && novos.length > 1) {
        // Uma notificação só, resumindo por categoria
        const porTipo = {};
        novos.forEach(i => { const k = (i.tag || '').split('_')[0]; porTipo[k] = (porTipo[k] || 0) + 1; });
        const NOMES = { atv: 'atividade(s)', lead: 'follow-up(s)', parc: 'parcela(s)', lic: 'licitação(ões)', cp: 'conta(s) a pagar', eqp: 'inspeção(ões)', art: 'projeto(s) sem ART', mkt: 'post(s) agendado(s)', cpl: 'alerta(s) de tráfego', meta: 'meta(s) em risco' };
        const resumo = Object.entries(porTipo).map(([k, n]) => `${n} ${NOMES[k] || 'pendência(s)'}`).join(' · ');
        _notifyBrowser({ tag: 'resumo_' + Utils.todayStr(), title: `${novos.length} pendências no CRM`, body: resumo });
      } else {
        novos.forEach(item => _notifyBrowser(item));
      }
    }

    // In-app: mostra toast resumido
    if (prefs.inApp && novos.length > 0) {
      setTimeout(() => {
        const msg = novos.length === 1
          ? novos[0].body
          : `${novos.length} lembretes pendentes`;
        Toast.warning(msg, 6000);
      }, 1500);
    }

    // Marca como avisados hoje
    _marcarAvisados([...sent, ...novos.map(i => i.tag)]);

    // Email (se configurado)
    if (prefs.email && prefs.emailDest) _sendEmailDigest(novos, prefs);
  }

  /* Janela de silêncio (ex.: 20:00 → 07:00, atravessando a meia-noite). */
  function _emSilencio(prefs) {
    const de = prefs.silencioDe, ate = prefs.silencioAte;
    if (!de || !ate) return false;
    const agora = new Date();
    const hhmm = String(agora.getHours()).padStart(2, '0') + ':' + String(agora.getMinutes()).padStart(2, '0');
    return de <= ate ? (hhmm >= de && hhmm < ate) : (hhmm >= de || hhmm < ate);
  }

  /* Limpa o histórico de notificações dispensadas.
     Problema que isto resolve: 'notificacoesStatus' só crescia — chegou a 165
     entradas / 11 KB dos 12 KB do registro de configuração, reenviado inteiro a
     cada clique em "lida". Além disso, uma pendência dispensada nunca mais
     alertava, mesmo depois de ganhar data nova.
     Regras: some a entrada cujo registro não existe mais, e a marcada como
     "lida" há mais de 30 dias (a "excluída" é decisão explícita e fica). */
  function limparDispensasAntigas(silencioso) {
    try {
      const cfg = DB.getConfig();
      const map = cfg.notificacoesStatus || {};
      const tags = Object.keys(map);
      if (!tags.length) return 0;
      const ENT = { atv: 'atividades', lead: 'leads', lic: 'licitacoes', proj: 'projetos', art: 'projetos', contrato: 'contratos', cp: 'contaspagar', mkt: 'marketing_posts', eqp: 'equipamentos' };
      const limite = new Date(Date.now() - 30 * 86400000);
      const novo = {};
      let removidas = 0;
      tags.forEach(t => {
        const info = map[t] || {};
        const idx = t.indexOf('_');
        const prefixo = idx > 0 ? t.slice(0, idx) : '';
        const id = idx > 0 ? t.slice(idx + 1) : '';
        // registro sumiu? a dispensa não serve mais para nada
        const ent = ENT[prefixo];
        if (ent && id && !DB.get(ent, id) && prefixo !== 'parc') { removidas++; return; }
        // "lida" vencida volta a poder alertar
        if (info.status === 'lida' && info.data && new Date(info.data) < limite) { removidas++; return; }
        novo[t] = info;
      });
      if (removidas > 0) {
        DB.saveConfig({ ...cfg, notificacoesStatus: novo });
        if (!silencioso) Toast.success(`${removidas} notificação(ões) antiga(s) removida(s) do histórico.`);
        if (typeof App !== 'undefined') App.updateNotifBadge();
      }
      return removidas;
    } catch (e) { console.warn('[Notif] limparDispensasAntigas:', e); return 0; }
  }

  function _daysUntil(dateStr) {
    if (!dateStr) return null;
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const d = new Date(dateStr + 'T00:00:00'); d.setHours(0,0,0,0);
    return Math.round((d - hoje) / 86400000);
  }

  /* ---- Atividades ---- */
  function _checkAtividades(prefs) {
    const ant = prefs.antecedencia?.atividades ?? 1;
    return DB.getAll('atividades')
      .filter(a => a.status === 'pendente' && a.data)
      .filter(a => {
        const d = _daysUntil(a.data);
        return d !== null && d <= ant && d >= -7;
      })
      .map(a => {
        const d = _daysUntil(a.data);
        const label = d < 0 ? `${Math.abs(d)}d atrasada` : d === 0 ? 'hoje' : `em ${d}d`;
        return {
          tag: 'atv_' + a.id,
          title: 'Atividade — ' + label,
          body: a.titulo + (a.responsavel ? ' · ' + a.responsavel : ''),
        };
      });
  }

  /* ---- Leads / Follow-ups ---- */
  function _checkLeads(prefs) {
    const ant = prefs.antecedencia?.leads ?? 0;
    return DB.getAll('leads')
      .filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status) && l.dataProximaAcao)
      .filter(l => {
        const d = _daysUntil(l.dataProximaAcao);
        return d !== null && d <= ant && d >= -30;
      })
      .map(l => {
        const d = _daysUntil(l.dataProximaAcao);
        const label = d < 0 ? `${Math.abs(d)}d atrasado` : d === 0 ? 'hoje' : `em ${d}d`;
        return {
          tag: 'lead_' + l.id,
          title: 'Follow-up — ' + label,
          body: l.titulo + ' · ' + (l.proximaAcao || 'Verificar pipeline'),
        };
      });
  }

  /* ---- Parcelas a receber ---- */
  function _checkParcelas(prefs) {
    const ant = prefs.antecedencia?.parcelas ?? 3;
    const items = [];
    DB.getAll('recebiveis').forEach(r => {
      (r.parcelas || []).forEach(p => {
        if (!Utils.parcelaAberta(p)) return;
        const d = _daysUntil(p.vencimento);
        if (d !== null && d <= ant && d >= -30) {
          const label = d < 0 ? `${Math.abs(d)}d vencida` : d === 0 ? 'vence hoje' : `vence em ${d}d`;
          const cli = DB.get('clientes', r.clienteId);
          items.push({
            tag: 'parc_' + p.id,
            title: 'Parcela — ' + label,
            body: (cli?.nome || 'Cliente') + ' · ' + Utils.formatCurrency(p.valor),
          });
        }
      });
    });
    return items;
  }

  /* ---- Licitações ---- */
  function _checkLicitacoes(prefs) {
    const ant = prefs.antecedencia?.licitacoes ?? 3;
    return DB.getAll('licitacoes')
      .filter(l => !Utils.licEncerrada(l.status) && l.dataAbertura)
      .filter(l => {
        const d = _daysUntil(l.dataAbertura);
        return d !== null && d <= ant && d >= 0;
      })
      .map(l => {
        const d = _daysUntil(l.dataAbertura);
        const label = d === 0 ? 'HOJE' : `em ${d}d`;
        return {
          tag: 'lic_' + l.id,
          title: 'Licitação abre ' + label,
          body: (l.numero || '—') + ' · ' + Utils.truncate(l.orgao || '', 40),
        };
      });
  }

  /* ---- Equipamentos: inspeção vencida / vencendo em 30 dias ---- */
  function _checkInspecoes(prefs) {
    if (typeof Equipamentos === 'undefined' || !Equipamentos.getVencendo) return [];
    return Equipamentos.getVencendo(30).map(e => {
      const d = _daysUntil(e.proximaInspecao);
      const label = d < 0 ? `vencida há ${Math.abs(d)}d` : d === 0 ? 'vence hoje' : `vence em ${d}d`;
      return {
        tag: 'eqp_' + e.id,
        title: 'Inspeção ' + (e.norma || '') + ' — ' + label,
        body: (e.tag || '—') + ' · ' + Utils.truncate(Utils.getClientName(e.clienteId), 40),
      };
    });
  }

  /* ---- Contas a pagar ---- */
  function _checkContasPagar(prefs) {
    const ant = prefs.antecedencia?.contasPagar ?? 3;
    return DB.getAll('contaspagar')
      .filter(c => c.status === 'pendente' && c.vencimento)
      .filter(c => {
        const d = _daysUntil(c.vencimento);
        return d !== null && d <= ant && d >= -7;
      })
      .map(c => {
        const d = _daysUntil(c.vencimento);
        const label = d < 0 ? `${Math.abs(d)}d vencida` : d === 0 ? 'vence hoje' : `vence em ${d}d`;
        return {
          tag: 'cp_' + c.id,
          title: 'Conta a pagar — ' + label,
          body: c.fornecedor + ' · ' + Utils.formatCurrency(c.valor),
        };
      });
  }

  /* ---- Projetos sem ART (em andamento) ---- */
  function _checkARTPendente(prefs) {
    return DB.getAll('projetos')
      .filter(p => p.status === 'em_andamento' && (!p.art?.numero))
      .map(p => ({
        tag: 'art_' + p.id,
        title: 'Projeto sem ART registrada',
        body: (p.ordemServico ? p.ordemServico + ' — ' : '') + p.titulo + ' · ' + (Utils.getClientName(p.clienteId) || ''),
      }));
  }

  /* ---- Anexos com validade (ART, certificado, laudo, contrato) ----
     É o motivo de o anexo ter campo de validade: avisar antes de vencer,
     em vez de a pessoa descobrir no dia da fiscalização. */
  function _checkAnexosVencendo(prefs) {
    if (typeof Anexos === 'undefined' || !Anexos.vencendo) return [];
    const ant = prefs.antecedencia?.anexos ?? 30;
    return Anexos.vencendo(ant).map(a => {
      const d = _daysUntil(a.validade);
      const label = d < 0 ? `vencido há ${Math.abs(d)}d` : d === 0 ? 'vence hoje' : `vence em ${d}d`;
      const t = Anexos.tipoDe(a.tipo);
      return {
        tag: 'anx_' + a.id,
        title: t.label + ' — ' + label,
        body: (a.nome || 'arquivo') + ' · ' + Anexos.ondeEsta(a),
      };
    });
  }

  /* ---- Serviço passando do orçado ----

     Estouro de orçamento só aparece no fim, quando não dá mais para
     renegociar. O aviso chega quando o custo cruza a faixa escolhida
     (80% por padrão) ou quando o ritmo de gasto corre na frente da
     entrega, que é o sinal que chega cedo o bastante para agir. */
  function _checkOrcamentoEstourando(prefs) {
    if (typeof FinNucleo === 'undefined' || !FinNucleo.comparativo) return [];
    const limite = prefs.orcamentoAlertaPct ?? 80;
    const vivos = ['em_andamento', 'planejamento', 'aguardando_cliente'];
    return DB.getAll('projetos')
      .filter(p => vivos.includes(p.status))
      .map(p => {
        let c = null;
        try { c = FinNucleo.comparativo(p); } catch (e) { return null; }
        if (!c || !c.temOrcamento || c.consumidoPct == null) return null;
        const estourou = c.alerta === 'estouro';
        const acelerado = c.alerta === 'atencao';
        if (!estourou && !acelerado && c.consumidoPct < limite) return null;
        const titulo = estourou
          ? 'Orçamento estourado — ' + c.consumidoPct + '% do previsto'
          : 'Orçamento em ' + c.consumidoPct + '% do previsto';
        return {
          tag: 'orc_' + p.id + '_' + Math.floor(c.consumidoPct / 10),
          title: titulo,
          body: Utils.truncate(p.titulo || 'Serviço', 46) + ' · ' + (c.motivo || ''),
        };
      })
      .filter(Boolean);
  }

  /* ---- Negócio esfriando no funil ----

     Um negócio não se perde num dia: ele para. Sem data de próxima ação
     ele não entra no aviso de follow-up e some da vista. Aqui o critério
     é tempo parado desde o último sinal de vida: atividade registrada,
     proposta enviada ou a própria entrada no funil. */
  function _checkLeadsEsfriando(prefs) {
    const limite = prefs.leadFrioDias ?? 21;
    const fechados = ['fechado_ganho', 'executado', 'fechado_perdido'];
    const hoje = Utils.todayStr();
    const atividades = DB.getAll('atividades') || [];
    const propostas = DB.getAll('propostas') || [];

    return DB.getAll('leads')
      .filter(l => !fechados.includes(l.status))
      .map(l => {
        const datas = [l.dataEntrada, l.updatedAt ? String(l.updatedAt).slice(0, 10) : null];
        atividades.forEach(a => {
          if (a.leadId === l.id || (l.clienteId && a.clienteId === l.clienteId)) {
            if (a.status === 'concluida' && a.data) datas.push(a.data);
          }
        });
        propostas.forEach(pr => {
          if (pr.leadId === l.id || (l.propostaId && pr.id === l.propostaId)) {
            if (pr.updatedAt) datas.push(String(pr.updatedAt).slice(0, 10));
          }
        });
        const ultima = datas.filter(Boolean).sort().pop();
        if (!ultima) return null;
        const parado = _diasEntre(ultima, hoje);
        if (parado == null || parado < limite) return null;
        /* Quem já tem próxima ação marcada no futuro não está esquecido:
           o aviso de follow-up cuida dele na data certa. */
        if (l.dataProximaAcao && _daysUntil(l.dataProximaAcao) > 0) return null;
        return {
          tag: 'frio_' + l.id + '_' + Math.floor(parado / 7),
          title: 'Negócio parado há ' + parado + ' dias',
          body: Utils.truncate(l.titulo || 'sem título', 46)
            + (l.clienteId ? ' · ' + Utils.truncate(Utils.getClientName(l.clienteId), 30) : ''),
        };
      })
      .filter(Boolean);
  }

  /* Dias entre duas datas YYYY-MM-DD, sem passar por fuso. */
  function _diasEntre(de, ate) {
    if (!de || !ate) return null;
    const a = new Date(de + 'T12:00:00');
    const b = new Date(ate + 'T12:00:00');
    if (isNaN(a) || isNaN(b)) return null;
    return Math.round((b - a) / 86400000);
  }

  /* ---- Marketing (posts agendados) ---- */
  function _checkMarketing(prefs) {
    const ant = prefs.antecedencia?.marketing ?? 1;
    return DB.getAll('marketing_posts')
      .filter(p => p.status === 'agendado' && p.dataPublicacao)
      .filter(p => {
        const d = _daysUntil(p.dataPublicacao);
        return d !== null && d <= ant && d >= 0;
      })
      .map(p => {
        const d = _daysUntil(p.dataPublicacao);
        const label = d === 0 ? 'hoje' : `em ${d}d`;
        return {
          tag: 'mkt_' + p.id,
          title: 'Post agendado — ' + label,
          body: (p.canal || '') + ' · ' + Utils.truncate(p.titulo || '', 50),
        };
      });
  }

  /* ---- CPL de Tráfego Pago acima da meta ---- */
  function _checkCPLTrafico(prefs) {
    try {
      const mesAtual = Utils.todayStr().slice(0, 7);

      // Buscar meta do mês
      const metas = DB.getAll('trafego_metas');
      const meta = metas.find(m => m.mes === mesAtual);
      if (!meta?.metaCPL) return []; // sem meta definida, sem alerta

      // Calcular CPL atual
      const leads = DB.getAll('leads').filter(l => {
        if (l.origemLead !== 'Tráfego Pago') return false;
        const d = l.dataEntrada || (l.createdAt || '').split('T')[0];
        return d && d.startsWith(mesAtual);
      });
      if (leads.length === 0) return [];

      const campanhas = DB.getAll('trafego_campanhas');
      const investido = campanhas.filter(c => {
        const ini = (c.dataInicio || '').slice(0, 7);
        const fim = (c.dataFim || '').slice(0, 7) || '9999-12';
        return ini <= mesAtual && fim >= mesAtual;
      }).reduce((s, c) => s + (c.investidoReal || c.orcamentoMensal || 0), 0);

      if (investido === 0) return [];

      const cplAtual = investido / leads.length;
      const metaCPL = meta.metaCPL;

      if (cplAtual <= metaCPL) return []; // dentro da meta

      const pct = Math.round((cplAtual / metaCPL - 1) * 100);
      return [{
        tag: 'cpl_' + mesAtual,
        title: 'CPL acima da meta — Google Ads',
        body: `CPL atual: ${Utils.formatCurrency(cplAtual)} · Meta: ${Utils.formatCurrency(metaCPL)} · ${pct}% acima`,
      }];
    } catch (e) { return []; }
  }

  /* ---- Metas em risco ---- */
  function _checkMetasEmRisco(prefs) {
    try {
      const metas = DB.getAll('metas');
      if (!metas.length) return [];
      const hoje = new Date();
      const items = [];
      metas.forEach(m => {
        if (m.status === 'concluida' || m.status === 'cancelada') return;
        const atual = Number(m.valorAtual || 0);
        const alvo = Number(m.valorAlvo || 0);
        if (!alvo) return;
        const pct = Math.round((atual / alvo) * 100);
        const prazo = m.prazo || m.dataFim;
        if (!prazo) return;
        const fim = new Date(prazo + 'T23:59:59');
        const diasRestantes = Math.ceil((fim - hoje) / 86400000);
        if (diasRestantes < 0 || diasRestantes > 30) return;
        const ritmoEsperado = Math.round((1 - diasRestantes / 30) * 100);
        if (pct < ritmoEsperado - 15) {
          items.push({
            tag: 'meta_risco_' + m.id,
            title: 'Meta em risco: ' + (m.titulo || m.nome || 'Sem título'),
            body: `${pct}% concluído, prazo em ${diasRestantes} dia(s). Ritmo abaixo do esperado.`,
          });
        }
      });
      return items;
    } catch (e) { return []; }
  }

  /* ---- Notificação no navegador ---- */
  function _notifyBrowser(item) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const notif = new Notification(item.title, {
        body: item.body,
        icon: '/BIKOWS-CRM/img/logo-bikows.png',
        tag: item.tag,
        renotify: false,
      });
      notif.onclick = () => { window.focus(); notif.close(); };
      setTimeout(() => notif.close(), 8000);
    } catch (e) {
      console.warn('[Notif] Erro ao exibir:', e);
    }
  }

  /* ---- Resumo semanal (toda segunda-feira) ---- */
  function _checkWeeklySummary() {
    const hoje = new Date();
    if (hoje.getDay() !== 1) return; // 1 = segunda-feira

    /* A chave já trazia a data, ou seja, a intenção sempre foi "uma vez por
       dia". Em sessionStorage isso valia por aba, então toda segunda-feira o
       resumo reaparecia a cada recarga. */
    const WEEKLY_KEY = 'crm_weekly_' + Utils.localDateStr(hoje);
    try {
      if (localStorage.getItem(WEEKLY_KEY)) return;
      localStorage.setItem(WEEKLY_KEY, '1');
      /* Limpa as chaves das segundas anteriores, para não acumular sem fim. */
      Object.keys(localStorage)
        .filter(k => k.startsWith('crm_weekly_') && k !== WEEKLY_KEY)
        .forEach(k => localStorage.removeItem(k));
    } catch (e) { /* sem localStorage: mostra, e no maximo repete */ }

    // Gerar resumo
    setTimeout(() => _showWeeklySummary(), 3000); // aguarda app carregar
  }

  function _showWeeklySummary() {
    const leads = DB.getAll('leads');
    const atividades = DB.getAll('atividades');
    const projetos = DB.getAll('projetos');
    const recebiveis = DB.getAll('recebiveis');
    const contasPagar = DB.getAll('contaspagar');

    const ativos = leads.filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status));
    const hoje = new Date();
    const semanaFim = new Date(hoje); semanaFim.setDate(hoje.getDate() + 7);
    const semanaFimStr = Utils.localDateStr(semanaFim);
    const hojeStr = Utils.localDateStr(hoje);

    const ativsHojeOuMais = atividades.filter(a => a.status === 'pendente' && a.data && a.data >= hojeStr && a.data <= semanaFimStr);
    const ativsAtrasadas = atividades.filter(a => a.status === 'pendente' && a.data && a.data < hojeStr);
    const followupsSemana = ativos.filter(l => l.dataProximaAcao && l.dataProximaAcao >= hojeStr && l.dataProximaAcao <= semanaFimStr);
    const followupsAtrasados = ativos.filter(l => l.dataProximaAcao && l.dataProximaAcao < hojeStr);
    const projetosAtrasados = projetos.filter(p => p.status === 'em_andamento' && p.prazo && p.prazo < hojeStr);

    let parcelasVencendoSemana = 0, parcelasVencidas = 0;
    recebiveis.forEach(r => {
      (r.parcelas||[]).forEach(p => {
        if (!Utils.parcelaAberta(p)) return;
        if (p.vencimento >= hojeStr && p.vencimento <= semanaFimStr) parcelasVencendoSemana++;
        else if (p.vencimento < hojeStr) parcelasVencidas++;
      });
    });

    let contasVencendoSemana = 0;
    contasPagar.filter(c => c.status === 'pendente').forEach(c => {
      if (c.vencimento >= hojeStr && c.vencimento <= semanaFimStr) contasVencendoSemana++;
    });

    // Resumo do pipeline
    const totalPipeline = Utils.sum(ativos, 'valorEstimado');

    const linhas = [
      ativsAtrasadas.length > 0 ? `**${ativsAtrasadas.length}** atividade(s) atrasada(s)` : null,
      followupsAtrasados.length > 0 ? `**${followupsAtrasados.length}** follow-up(s) em atraso` : null,
      parcelasVencidas > 0 ? `**${parcelasVencidas}** parcela(s) vencida(s) a receber` : null,
      ativsHojeOuMais.length > 0 ? `**${ativsHojeOuMais.length}** atividade(s) para essa semana` : null,
      followupsSemana.length > 0 ? `**${followupsSemana.length}** follow-up(s) essa semana` : null,
      parcelasVencendoSemana > 0 ? `**${parcelasVencendoSemana}** parcela(s) vencendo essa semana` : null,
      contasVencendoSemana > 0 ? `**${contasVencendoSemana}** conta(s) a pagar essa semana` : null,
      projetosAtrasados.length > 0 ? `**${projetosAtrasados.length}** projeto(s) atrasado(s)` : null,
      `Pipeline total: **${Utils.formatCurrency(totalPipeline)}** (${ativos.length} leads)`,
    ].filter(Boolean);

    if (linhas.length === 0) return;

    Toast.show(`<strong>Bom começo de semana!</strong><br>${linhas.slice(0,4).map(l => l.replace(/\*\*/g, '')).join(' · ')}`, 10000);

    // Browser notification
    const prefs = getPrefs();
    if (prefs.browser) {
      _notifyBrowser({
        tag: 'weekly_summary',
        title: 'Resumo da Semana — Bikows CRM',
        body: linhas.slice(0,3).map(l => l.replace(/\*\*/g, '')).join(' | '),
      });
    }

    // E-mail
    if (prefs.email && prefs.emailDest) {
      _sendEmailDigest(linhas.map((l, i) => ({
        tag: 'weekly_' + i,
        title: 'Resumo Semanal',
        body: l.replace(/\*\*/g, ''),
      })), prefs);
    }
  }

  /* ---- Digest por e-mail (via Edge Function crm-notifications) ---- */
  async function _sendEmailDigest(items, prefs) {
    if (!prefs.emailDest) return;
    try {
      // Dispara o digest urgente — a edge function re-consulta o banco e envia
      await _supabase.functions.invoke('crm-notifications', {
        body: { tipo: 'urgent' },
      });
    } catch (e) {
      console.warn('[Notif] Email falhou:', e);
    }
  }

  /* ---- Enviar e-mail de teste (chamada manual da Config) ---- */
  async function sendTestEmail() {
    try {
      const { data, error } = await _supabase.functions.invoke('crm-notifications', {
        body: { tipo: 'daily' },
      });
      if (error) throw error;
      if (data?.ok === false && data?.reason === 'sem_alertas') {
        Toast.success('E-mail de teste enviado! (sem alertas hoje, chegará vazio)');
      } else if (data?.ok) {
        Toast.success('E-mail enviado com sucesso para ' + (data.to || 'destinatário'));
      } else {
        Toast.error('Erro ao enviar: ' + (data?.resend?.message || 'verifique a API key'));
      }
    } catch (e) {
      Toast.error('Erro: ' + e.message);
    }
  }

  /* ====================================================
     API PÚBLICA
     ==================================================== */
  return {
    init,
    requestPermission,
    getPrefs,
    savePrefs,
    checkAll: _checkAll,
    /* Abertos para teste: são os dois alertas que não dependem de data
       e sim de ritmo, e por isso precisam de conferência própria. */
    _checkOrcamentoEstourando, _checkLeadsEsfriando, _diasEntre,
    sendTestEmail,
    limparDispensasAntigas,
  };
})();
