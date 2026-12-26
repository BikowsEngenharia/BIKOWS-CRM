/* ==========================================
   PIPELINE — Kanban CRM com drag & drop
   ========================================== */
const Pipeline = (() => {

  const STAGES = [
    { key: 'lead_identificado',   label: 'Lead Identificado',      color: '#64748b', prob: 5  },
    { key: 'primeiro_contato',    label: 'Primeiro Contato',       color: '#3b82f6', prob: 10 },
    { key: 'qualificacao',        label: 'Qualificação',           color: '#8b5cf6', prob: 25 },
    { key: 'proposta_elaboracao', label: 'Proposta em Elaboração', color: '#f59e0b', prob: 40 },
    { key: 'proposta_enviada',    label: 'Proposta Enviada',       color: '#f97316', prob: 55 },
    { key: 'negociacao',          label: 'Negociação',             color: '#eab308', prob: 75 },
    { key: 'fechado_ganho',       label: 'Fechado / Ganho',        color: '#10b981', prob: 100 },
    { key: 'executado',           label: 'Executado',              color: '#0891b2', prob: 100 },
    { key: 'fechado_perdido',     label: 'Fechado / Perdido',      color: '#ef4444', prob: 0  },
  ];

  // Dias sem atualização para considerar lead frio
  const DIAS_FRIO = 7;
  const DIAS_SEM_RETORNO = 60;

  /* ---- SLA por etapa (dias) ---- */
  const _SLA = {
    lead_identificado:   { amarelo: 7,  vermelho: 14 },
    primeiro_contato:    { amarelo: 3,  vermelho: 7  },
    qualificacao:        { amarelo: 7,  vermelho: 15 },
    proposta_elaboracao: { amarelo: 5,  vermelho: 10 },
    proposta_enviada:    { amarelo: 3,  vermelho: 7  },
    negociacao:          { amarelo: 7,  vermelho: 15 },
  };

  /* Dias que o lead está na etapa atual */
  function _diasNaEtapa(lead) {
    const ref = lead.dataMudancaStatus || lead.createdAt;
    if (!ref) return null;
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const d = new Date(ref); d.setHours(0,0,0,0);
    return Math.round((hoje - d) / 86400000);
  }

  /* SLA badge e border color para o card */
  function _slaBadge(lead) {
    const sla = _SLA[lead.status];
    if (!sla) return { badge: '', borderColor: '' };
    const dias = _diasNaEtapa(lead);
    if (dias === null) return { badge: '', borderColor: '' };
    if (dias >= sla.vermelho) {
      return {
        badge: `<span style="font-size:10px;background:#ef444420;color:#ef4444;padding:1px 5px;border-radius:99px;font-weight:700">${dias}d</span>`,
        borderColor: '#ef4444',
      };
    }
    if (dias >= sla.amarelo) {
      return {
        badge: `<span style="font-size:10px;background:#f59e0b20;color:#f59e0b;padding:1px 5px;border-radius:99px;font-weight:700">${dias}d</span>`,
        borderColor: '#f59e0b',
      };
    }
    return { badge: `<span style="font-size:10px;color:var(--text-muted)">${dias}d</span>`, borderColor: '' };
  }

  /* ---- Score de Lead (0–100) ---- */
  function calcLeadScore(lead) {
    let score = 0;
    const detalhes = [];

    // Porte (por valor estimado como proxy)
    const val = lead.valorEstimado || 0;
    if (val > 100000) { score += 25; detalhes.push('Porte Grande +25'); }
    else if (val > 30000) { score += 15; detalhes.push('Porte Médio +15'); }
    else { score += 5; detalhes.push('Porte Pequeno +5'); }

    // Segmento premium (prefixo parcial p/ casar com os nomes completos do config)
    const segsPremium = ['Metalmecânica','Alimentos','Agroindústria','Energia','Química','Automotivo','Fundição','Papel'];
    if (lead.segmento && segsPremium.some(p => lead.segmento.startsWith(p))) { score += 20; detalhes.push('Segmento Premium +20'); }

    // Valor estimado
    if (val > 50000) { score += 20; detalhes.push('Valor >50k +20'); }
    else if (val >= 20000) { score += 15; detalhes.push('Valor 20-50k +15'); }
    else if (val >= 10000) { score += 10; detalhes.push('Valor 10-20k +10'); }
    else { score += 5; detalhes.push('Valor <10k +5'); }

    // Origem
    if (lead.origemLead === 'Indicação') { score += 15; detalhes.push('Origem Indicação +15'); }
    else if (['LinkedIn','Evento / Feira'].includes(lead.origemLead)) { score += 10; detalhes.push(`Origem ${lead.origemLead} +10`); }
    else if (lead.origemLead) { score += 5; detalhes.push(`Origem ${lead.origemLead} +5`); }

    // Etapa
    if (['negociacao','fechado_ganho'].includes(lead.status)) { score += 15; detalhes.push('Etapa avançada +15'); }
    else if (lead.status === 'proposta_enviada') { score += 10; detalhes.push('Proposta enviada +10'); }
    else if (lead.status === 'qualificacao') { score += 5; detalhes.push('Qualificação +5'); }

    // Tempo no funil
    const diasFunil = _diasSemAtualizacao(lead);
    if (diasFunil !== null && diasFunil < 14) { score += 5; detalhes.push('Recente (<14d) +5'); }
    else if (diasFunil !== null && diasFunil > 60) { score -= 10; detalhes.push('Esfriando (>60d) -10'); }

    score = Math.max(0, Math.min(100, score));
    return { score, detalhes };
  }

  function _scoreBadge(lead) {
    const { score } = calcLeadScore(lead);
    if (score >= 70) return `<span style="font-size:11px;font-weight:700;color:#10b981" title="Score: ${score}/100">${score}</span>`;
    if (score >= 40) return `<span style="font-size:11px;font-weight:700;color:#f59e0b" title="Score: ${score}/100">${score}</span>`;
    return `<span style="font-size:11px;font-weight:700;color:#94a3b8" title="Score: ${score}/100">${score}</span>`;
  }

  /* ---- Templates de e-mail por etapa ---- */
  const _EMAIL_TEMPLATES = {
    lead_identificado: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nSomos a Bikows Engenharia, especializados em segurança do trabalho e engenharia industrial (NR-12, NR-35, NR-33, Laudos, ARTs).\n\nTemos soluções completas que podem atender às necessidades de ${clienteNome || 'sua empresa'}. Podemos agendar uma conversa?\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
    primeiro_contato: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nConforme nossa conversa, gostaria de agendar uma visita técnica para levantarmos as necessidades de ${clienteNome || 'sua empresa'} e elaborarmos uma proposta personalizada.\n\nQual seria a melhor data para você?\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
    qualificacao: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nPara elaborarmos a proposta mais adequada para ${clienteNome || 'vocês'}, preciso de algumas informações:\n\n1. Quantas máquinas/equipamentos precisam de adequação?\n2. Qual o prazo ideal para o serviço?\n3. Há algum laudo ou ART existente para referência?\n\nAguardo seu retorno!\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
    proposta_elaboracao: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nEstamos elaborando a proposta para ${clienteNome || 'vocês'} referente a: ${lead.titulo}.\n\nAssim que estiver pronta, encaminharei para sua análise. Fique à vontade para sanar qualquer dúvida!\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
    proposta_enviada: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nEnviei nossa proposta para ${lead.titulo}. Gostaria de saber se recebeu e se ficou alguma dúvida sobre os serviços ou valores.\n\nEstou à disposição para uma call de alinhamento quando quiser!\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
    negociacao: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nEstou verificando se podemos avançar com a proposta para ${lead.titulo}. Há algum ponto que precise de ajuste?\n\nNossa equipe está pronta para iniciar assim que tivermos o go-ahead!\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
    followup: (lead, clienteNome) =>
      `Olá ${lead.decisor || clienteNome || '[Nome]'},\n\nPassando para retomar o contato sobre nossa proposta para ${clienteNome || 'vocês'}. Houve alguma mudança no cenário ou posso ajudar com alguma informação adicional?\n\nAtenciosamente,\n${lead.responsavel || 'Bikows Engenharia'}`,
  };

  /* ---- Mapa de canais de origem ---- */
  const _ORIGENS_MAP = {
    'Tráfego Pago':      { icon: '', color: '#ef4444', bg: '#fef2f2' },
    'Indicação':         { icon: '', color: '#10b981', bg: '#f0fdf4' },
    'Recorrência':       { icon: '', color: '#8b5cf6', bg: '#f5f3ff' },
    'Prospecção Ativa':  { icon: '', color: '#3b82f6', bg: '#eff6ff' },
    'Site / SEO':        { icon: '', color: '#06b6d4', bg: '#ecfeff' },
    'LinkedIn':          { icon: '', color: '#0a66c2', bg: '#eff6ff' },
    'Evento / Feira':    { icon: '', color: '#f59e0b', bg: '#fffbeb' },
    'Parceria':          { icon: '', color: '#6366f1', bg: '#eef2ff' },
    'Licitação Pública': { icon: '', color: '#0f766e', bg: '#f0fdfa' },
    'Produto / Loja':    { icon: '', color: '#f59e0b', bg: '#fffbeb' },
    'Outro':             { icon: '', color: '#94a3b8', bg: '#f8fafc' },
  };

  const _MODALIDADES_LIC = [
    'Pregão Eletrônico',
    'Dispensa Eletrônica',
    'Concorrência Eletrônica',
    'Pregão Presencial',
    'Inexigibilidade',
    'Outro',
  ];

  /* Retorna dados da licitação ou null */
  function _getLic(lead) { return lead?.licitacao && lead.licitacao.edital ? lead.licitacao : null; }

  /* Badge compacto de prazo do edital para o card */
  function _editalPrazoBadge(dataEntrega) {
    if (!dataEntrega) return '';
    const dias = Utils.daysUntil(dataEntrega);
    if (dias == null) return '';
    const cor  = dias < 0 ? '#ef4444' : dias <= 3 ? '#f97316' : dias <= 7 ? '#f59e0b' : '#0f766e';
    const txt  = dias < 0 ? `Prazo vencido ${Math.abs(dias)}d` : dias === 0 ? 'Vence HOJE' : `${dias}d p/ entrega`;
    return `<div style="font-size:10px;font-weight:700;color:${cor};margin:2px 0">${txt}</div>`;
  }

  /* Toggle da seção de licitação no formulário */
  function _toggleLicitacaoSection(val) {
    const sec = document.getElementById('licitacaoSection');
    if (!sec) return;
    sec.style.display = val === 'Licitação Pública' ? 'block' : 'none';
  }

  /* Toggle da seção de campanha Google Ads no formulário */
  function _toggleCampanhaSection(val) {
    const sec = document.getElementById('campanhaTrafegoSection');
    if (!sec) return;
    sec.style.display = val === 'Tráfego Pago' ? 'block' : 'none';
  }

  function _origemIcon(o) { return _ORIGENS_MAP[o]?.icon || ''; }
  function _origemBadge(o) {
    if (!o || !_ORIGENS_MAP[o]) return '';
    const m = _ORIGENS_MAP[o];
    return `<span style="display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:600;color:${m.color};background:${m.bg};padding:2px 8px;border-radius:99px;border:1px solid ${m.color}33">${Utils.escHtml(o)}</span>`;
  }
  function _previewOrigem(sel) {
    const el = document.getElementById('fOrigemPreview');
    if (el) el.innerHTML = _origemBadge(sel.value);
    _toggleLicitacaoSection(sel.value);
    _toggleCampanhaSection(sel.value);
  }

  let _periodo = 'mes'; // 'mes' | 'trimestre' | 'semestre' | 'ano' | 'tudo'
  let _pipelineTab = 'ativo'; // 'ativo' | 'historico' | 'sem_retorno'
  let _vista = null;          // null = decide pela largura da tela · 'kanban' | 'foco'
  let _anoHistorico = '';      // '' = todos, '2026', '2027' etc

  /* ================================================================
     AGRUPAR, ORDENAR, COLAPSAR

     O quadro antes gastava 415px dos 720px da tela antes do primeiro
     cartão aparecer, e o cartão trazia 8 linhas e 6 botões em 258px de
     largura — boa parte delas vazia, porque metade dos campos quase nunca
     é preenchida. Aqui o quadro passa a ser configurável: escolhe-se por
     onde agrupar, como ordenar e o que fica recolhido, e a escolha é
     lembrada.

     Os critérios foram escolhidos medindo o preenchimento real nos 37
     leads ativos: segmento 37/37, origem 36/37, prazo 35/37,
     responsável 0/37 (entra para quando a equipe registrar) e cliente
     7/37 — este último ficou de fora de propósito, viraria uma coluna
     gigante de "sem cliente".
     ================================================================ */
  const AGRUPAMENTOS = {
    etapa:       { label: 'Etapa' },
    segmento:    { label: 'Segmento' },
    origem:      { label: 'Canal' },
    prazo:       { label: 'Prazo da ação' },
    responsavel: { label: 'Responsável' },
  };

  const ORDENACOES = {
    acao:    { label: 'Ação mais urgente',
               fn: (a, b) => (a.dataProximaAcao || '9999-12-31').localeCompare(b.dataProximaAcao || '9999-12-31') },
    valor:   { label: 'Maior valor',
               fn: (a, b) => (Number(b.valorEstimado) || 0) - (Number(a.valorEstimado) || 0) },
    parado:  { label: 'Parado há mais tempo',
               fn: (a, b) => (a.updatedAt || a.createdAt || '').localeCompare(b.updatedAt || b.createdAt || '') },
    recente: { label: 'Mais recente',
               fn: (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') },
  };

  /* Faixas de prazo: é o agrupamento mais acionável, porque responde
     "o que está me esperando" em vez de "onde o negócio está". */
  const FAIXAS_PRAZO = [
    { key: 'atrasado', label: 'Atrasado',         cor: '#C42B2B', teste: d => d !== null && d < 0 },
    { key: 'hoje',     label: 'Hoje',             cor: '#ea580c', teste: d => d === 0 },
    { key: 'semana',   label: 'Próximos 7 dias',  cor: '#d97706', teste: d => d !== null && d > 0 && d <= 7 },
    { key: 'depois',   label: 'Depois',            cor: '#1D4F8C', teste: d => d !== null && d > 7 },
    { key: 'sem_data', label: '— Sem data',     cor: '#94a3b8', teste: d => d === null },
  ];

  const PALETA_GRUPO = ['#1D4F8C', '#0891b2', '#8b5cf6', '#059669', '#d97706', '#C42B2B', '#0f766e', '#6366f1', '#ec4899', '#64748b'];

  /* Etapas que encerram o negócio: separam o quadro Ativo do Histórico. */
  const TERMINAIS = ['fechado_ganho', 'executado', 'fechado_perdido'];
  const SEM_VALOR = '— não informado';

  function _lerPref(chave, padrao) {
    try { return localStorage.getItem('crm_funil_' + chave) || padrao; } catch (e) { return padrao; }
  }
  function _gravarPref(chave, valor) {
    try { localStorage.setItem('crm_funil_' + chave, valor); } catch (e) { /* cota */ }
  }

  let _agrupamento = AGRUPAMENTOS[_lerPref('agrupar', 'etapa')] ? _lerPref('agrupar', 'etapa') : 'etapa';
  let _ordenacao   = ORDENACOES[_lerPref('ordenar', 'acao')] ? _lerPref('ordenar', 'acao') : 'acao';
  let _densidade   = _lerPref('densidade', 'compacto');
  let _filtrosAbertos = false;

  /* Colunas recolhidas, guardadas por agrupamento: recolher "Qualificação"
     não some com "Alimentos" quando se troca de critério. */
  function _colapsadas() {
    try { return JSON.parse(localStorage.getItem('crm_funil_colapsadas') || '{}'); } catch (e) { return {}; }
  }
  function _estaColapsada(key) {
    return !!_colapsadas()[_agrupamento + ':' + key];
  }
  function toggleColuna(key) {
    const mapa = _colapsadas();
    const chave = _agrupamento + ':' + key;
    if (mapa[chave]) delete mapa[chave]; else mapa[chave] = true;
    try { localStorage.setItem('crm_funil_colapsadas', JSON.stringify(mapa)); } catch (e) { /* cota */ }
    render();
  }

  /* Reabre tudo que esta recolhido no agrupamento atual. */
  function expandirTodas() {
    const mapa = _colapsadas();
    Object.keys(mapa)
      .filter(k => k.startsWith(_agrupamento + ':'))
      .forEach(k => delete mapa[k]);
    try { localStorage.setItem('crm_funil_colapsadas', JSON.stringify(mapa)); } catch (e) { /* cota */ }
    render();
  }

  function setAgrupamento(v) {
    if (!AGRUPAMENTOS[v]) return;
    _agrupamento = v; _gravarPref('agrupar', v); render();
  }
  function setOrdenacao(v) {
    if (!ORDENACOES[v]) return;
    _ordenacao = v; _gravarPref('ordenar', v); render();
  }
  function setDensidade(v) {
    _densidade = v === 'completo' ? 'completo' : 'compacto';
    _gravarPref('densidade', _densidade); render();
  }
  function toggleFiltros() { _filtrosAbertos = !_filtrosAbertos; render(); }

  /* Arrastar só faz sentido agrupado por etapa: arrastar um cartão entre
     colunas de Canal reescreveria de onde o lead veio, corrompendo em
     silêncio o painel dos 6 canais. Nos outros agrupamentos o cartão
     continua com "Avançar", que move a etapa sem tocar no critério. */
  function _podeArrastar() { return _agrupamento === 'etapa'; }

  function _filtrarPorPeriodo(lista, campo) {
    if (_periodo === 'tudo') return lista;
    const hoje = new Date();
    let inicio;
    if (_periodo === 'mes') {
      inicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    } else if (_periodo === 'trimestre') {
      const q = Math.floor(hoje.getMonth() / 3);
      inicio = new Date(hoje.getFullYear(), q * 3, 1);
    } else if (_periodo === 'semestre') {
      const s = hoje.getMonth() < 6 ? 0 : 6;
      inicio = new Date(hoje.getFullYear(), s, 1);
    } else if (_periodo === 'ano') {
      inicio = new Date(hoje.getFullYear(), 0, 1);
    }
    const inicioStr = Utils.localDateStr(inicio);
    return lista.filter(item => (item[campo] || item.createdAt || '') >= inicioStr);
  }

  function setPeriodo(p) {
    _periodo = p;
    render();
  }

  function setPipelineTab(t) {
    _pipelineTab = t;
    render();
  }

  let _filter = {
    search: '', status: '', segmento: '',
    responsavel: '', origemLead: '',
    valorMin: '', valorMax: '',
    dataEntradaDe: '', dataEntradaAte: '',
  };

  function setFilter(key, value) {
    _filter[key] = value;
    render();
  }

  function clearFilters() {
    _filter = {
      search: '', status: '', segmento: '',
      responsavel: '', origemLead: '',
      valorMin: '', valorMax: '',
      dataEntradaDe: '', dataEntradaAte: '',
    };
    render();
  }

  let dragId = null;

  /* ---- Detecção de lead frio ---- */
  function _diasSemAtualizacao(lead) {
    const ref = lead.updatedAt || lead.createdAt;
    if (!ref) return null;
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const d = new Date(ref); d.setHours(0,0,0,0);
    return Math.round((hoje - d) / 86400000);
  }

  function _isLeadFrio(lead) {
    if (['fechado_ganho','executado','fechado_perdido'].includes(lead.status)) return false;
    const diasSemAtualizar = _diasSemAtualizacao(lead);
    if (diasSemAtualizar !== null && diasSemAtualizar >= DIAS_FRIO) return true;
    // Também considera frio se dataProximaAcao passou há mais de 3 dias sem update
    if (lead.dataProximaAcao) {
      const diasAcao = Utils.daysUntil(lead.dataProximaAcao);
      if (diasAcao !== null && diasAcao < -3) return true;
    }
    return false;
  }

  function _isLeadSemRetorno(lead) {
    if (TERMINAIS.includes(lead.status)) return false;
    if (lead.status === 'arquivado') return false;
    const dias = _diasSemAtualizacao(lead);
    return dias !== null && dias >= DIAS_SEM_RETORNO;
  }

  /* ---- Receita ponderada (valor × probabilidade por etapa) ---- */
  /* Mesmo critério do Dashboard: negócio ganho sem "valor fechado" preenchido
     cai no valor estimado, senão a receita aparece zerada. */
  function _valorGanho(l) {
    return Number(l.valorFechado) || Number(l.valorEstimado) || 0;
  }

  function _receitaPonderada(leads) {
    return leads
      .filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status))
      .reduce((sum, l) => {
        const stage = STAGES.find(s => s.key === l.status);
        const prob = (stage?.prob || 0) / 100;
        return sum + (l.valorEstimado || 0) * prob;
      }, 0);
  }

  /* ---- Criação automática de atividade de follow-up ---- */
  function criarFollowupAutomatico(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    // Verificar se já existe atividade pendente de follow-up para este lead
    const jaExiste = DB.getAll('atividades').some(a =>
      a.leadId === leadId &&
      a.status === 'pendente' &&
      a.tipo === 'ligacao' &&
      a.titulo?.includes('Follow-up automático')
    );
    if (jaExiste) return;
    // Criar atividade de follow-up para amanhã
    const amanha = new Date(); amanha.setDate(amanha.getDate() + 1);
    const amanhaStr = Utils.localDateStr(amanha);
    DB.create('atividades', {
      titulo: `Follow-up automático — ${lead.titulo}`,
      tipo: 'ligacao',
      prioridade: 'alta',
      status: 'pendente',
      data: amanhaStr,
      hora: '09:00',
      responsavel: lead.responsavel || '',
      clienteId: lead.clienteId || '',
      leadId: leadId,
      descricao: `Lead frio: sem atualização há ${DIAS_FRIO}+ dias. Retomar contato.`,
    });
    Toast.warning(`Lead frio detectado! Atividade de follow-up criada para "${lead.titulo}".`, 5000);
  }

  /* ---- Verificar leads frios e criar atividades ---- */
  function _checkLeadsFrios() {
    const leads = DB.getAll('leads').filter(l => _isLeadFrio(l));
    leads.forEach(l => criarFollowupAutomatico(l.id));
  }

  function render() {
    const leads = DB.getAll('leads');
    const config = DB.getConfig();

    const leadsFiltrados = _filtrarPorPeriodo(leads, 'dataEntrada');
    const FECHADOS = ['fechado_ganho','executado','fechado_perdido'];
    const semRetorno = leads.filter(l => _isLeadSemRetorno(l));
    const ativos = leads.filter(l => !FECHADOS.includes(l.status) && !_isLeadSemRetorno(l));
    // Ganhos/perdidos pela data da DECISÃO, não da entrada.
    const ganhos = _filtrarPorPeriodo(leads.filter(l => ['fechado_ganho','executado'].includes(l.status)), 'dataMudancaStatus');
    const perdidosPeriodo = _filtrarPorPeriodo(leads.filter(l => l.status === 'fechado_perdido'), 'dataMudancaStatus');
    const fechadosPeriodo = ganhos.length + perdidosPeriodo.length;
    const totalPipeline = Utils.sum(ativos, 'valorEstimado');
    const receitaPond = _receitaPonderada(ativos);
    const taxa = fechadosPeriodo ? ((ganhos.length / fechadosPeriodo)*100).toFixed(0) : 0;
    const frios = ativos.filter(l => _isLeadFrio(l)).length;
    const periodoLabels = { mes: 'Este Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Este Ano', tudo: 'Tudo' };

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Pipeline CRM</h2>
        <div class="sec-actions" data-keep="0">
          <button class="btn btn-secondary" onclick="Pipeline.filtrarLicitacoes()" title="Mostrar somente leads vindos de licitação pública">Licitações</button>
          <button class="btn btn-secondary" onclick="Pipeline.reativarLeadsPerdidos()" title="Reabrir leads perdidos há mais de 90 dias">Reativar perdidos</button>
          <button class="btn btn-secondary" onclick="Pipeline.viradaDeAno()" title="Preparar o pipeline para o proximo ano sem perder historico">Virada de Ano</button>
          <button class="btn btn-secondary" onclick="Pipeline.relatorioOrigem()" title="Desempenho por canal de origem">Relatório por canal</button>
          <button class="btn btn-secondary" onclick="Pipeline.downloadCSVTemplate()" title="Baixar o modelo de planilha para importar leads">Modelo CSV</button>
          <label class="btn btn-secondary" title="Importar leads de uma planilha CSV">
            Importar CSV
            <input type="file" accept=".csv" style="display:none" onchange="Pipeline.importCSV(event)">
          </label>
          <button class="btn btn-primary" onclick="Pipeline.openForm()">+ Novo Lead</button>
        </div>
      </div>

      <!-- O período muda só os dois cartões de fechamento, nunca o quadro.
           Por isso ele fica aqui, colado neles, e não solto no cabeçalho. -->
      <!-- Os quatro números em uma faixa só, com o seletor de período na
           própria faixa: ele muda os dois últimos, e só eles. -->
      <div class="funil-kpis">
        <button class="kpi" onclick="Pipeline.drillDown('pipeline_total')"
          title="Soma de tudo que está em aberto agora, sem olhar período. Clique para ver os leads.">
          <span class="kpi-rot">Em aberto agora</span>
          <span class="kpi-val">${Utils.formatCurrency(totalPipeline)}</span>
          <span class="kpi-sub">${ativos.length} oportunidade${ativos.length === 1 ? '' : 's'}</span>
        </button>
        <button class="kpi" onclick="Pipeline.drillDown('propostas_abertas')"
          title="Valor × probabilidade da etapa de cada lead em aberto. Clique para ver as propostas abertas.">
          <span class="kpi-rot">Esperado</span>
          <span class="kpi-val" style="color:var(--success)">${Utils.formatCurrency(receitaPond)}</span>
          <span class="kpi-sub">ponderado pela etapa</span>
        </button>
        <button class="kpi" onclick="Pipeline.drillDown('receita_fechada')"
          title="Negócios ganhos ou executados no período escolhido. Clique para ver a receita fechada.">
          <span class="kpi-rot">Ganho · ${periodoLabels[_periodo]}</span>
          <span class="kpi-val">${Utils.formatCurrency(ganhos.reduce((a,l)=>a+_valorGanho(l),0))}</span>
          <span class="kpi-sub">${ganhos.length} negócio${ganhos.length === 1 ? '' : 's'}</span>
        </button>
        <button class="kpi" onclick="Pipeline.drillDown('leads_frios')"
          title="Ganhos sobre o total decidido no período. Clique para ver os leads parados.">
          <span class="kpi-rot">Conversão · ${periodoLabels[_periodo]}</span>
          <span class="kpi-val">${taxa}%</span>
          <span class="kpi-sub">${perdidosPeriodo.length} perdido${perdidosPeriodo.length === 1 ? '' : 's'}</span>
        </button>
        <label class="kpi kpi-periodo"
          title="Muda só Ganho e Conversão. O quadro mostra sempre tudo que está em aberto.">
          <span class="kpi-rot">Período</span>
          <select id="funilPeriodo" class="filter-select" onchange="Pipeline.setPeriodo(this.value)">
            ${['mes','trimestre','semestre','ano','tudo'].map(p => `<option value="${p}" ${_periodo===p?'selected':''}>${periodoLabels[p]}</option>`).join('')}
          </select>
        </label>
      </div>

      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:16px">
      <div style="display:flex;gap:0;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;width:fit-content">
        <button onclick="Pipeline.setPipelineTab('ativo')" style="padding:8px 20px;border:none;font-size:13px;font-weight:600;cursor:pointer;transition:var(--t);${_pipelineTab==='ativo'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Pipeline Ativo</button>
        <button onclick="Pipeline.setPipelineTab('sem_retorno')" style="padding:8px 20px;border:none;border-left:1px solid var(--border);font-size:13px;font-weight:600;cursor:pointer;transition:var(--t);${_pipelineTab==='sem_retorno'?'background:#d97706;color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Sem Retorno ${semRetorno.length ? `<span style="font-size:11px;opacity:.85;${_pipelineTab==='sem_retorno'?'':'color:#d97706;font-weight:700'}">(${semRetorno.length})</span>` : ''}</button>
        <button onclick="Pipeline.setPipelineTab('historico')" style="padding:8px 20px;border:none;border-left:1px solid var(--border);font-size:13px;font-weight:600;cursor:pointer;transition:var(--t);${_pipelineTab==='historico'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Histórico <span style="font-size:11px;opacity:.85">(${leads.filter(l=>['fechado_ganho','executado','fechado_perdido'].includes(l.status)).length})</span></button>
      </div>
        <div style="display:flex;gap:0;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;width:fit-content">
          <button onclick="Pipeline.setVista('kanban')" title="Quadro com colunas (arrastar e soltar)" style="padding:8px 14px;border:none;font-size:12.5px;font-weight:600;cursor:pointer;transition:var(--t);${_vistaAtual()==='kanban'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Quadro</button>
          <button onclick="Pipeline.setVista('foco')" title="Lista vertical com ação direta (indicado para celular)" style="padding:8px 14px;border:none;border-left:1px solid var(--border);font-size:12.5px;font-weight:600;cursor:pointer;transition:var(--t);${_vistaAtual()==='foco'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Foco</button>
          <button onclick="Pipeline.setVista('conversao')" title="O que o funil diz que fechou contra o que entrou em caixa" style="padding:8px 14px;border:none;border-left:1px solid var(--border);font-size:12.5px;font-weight:600;cursor:pointer;transition:var(--t);${_vistaAtual()==='conversao'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Conversão</button>
        </div>
        ${_pipelineTab === 'historico' ? `<select class="filter-select" onchange="Pipeline.setAnoHistorico(this.value)" style="margin-left:8px">
          <option value="" ${!_anoHistorico?'selected':''}>Todos os anos</option>
          ${(() => {
            const anos = new Set();
            leads.filter(l => TERMINAIS.includes(l.status)).forEach(l => {
              const a = l.anoFechamento || (l.dataMudancaStatus ? new Date(l.dataMudancaStatus).getFullYear() : new Date().getFullYear());
              anos.add(a);
            });
            return [...anos].sort((a,b)=>b-a).map(a => `<option value="${a}" ${_anoHistorico===String(a)?'selected':''}>${a}</option>`).join('');
          })()}
        </select>` : ''}
      </div>

      <!-- BARRA DE CONTROLE DO QUADRO -->
      <div class="funil-barra">
        ${_vistaAtual() !== 'kanban' ? '' : `
        <label class="funil-ctl">
          <span>Agrupar</span>
          <select class="filter-select" onchange="Pipeline.setAgrupamento(this.value)">
            ${Object.entries(AGRUPAMENTOS).map(([k, g]) => `<option value="${k}" ${_agrupamento === k ? 'selected' : ''}>${g.label}</option>`).join('')}
          </select>
        </label>
        <label class="funil-ctl">
          <span>Ordenar</span>
          <select class="filter-select" onchange="Pipeline.setOrdenacao(this.value)">
            ${Object.entries(ORDENACOES).map(([k, o]) => `<option value="${k}" ${_ordenacao === k ? 'selected' : ''}>${o.label}</option>`).join('')}
          </select>
        </label>
        <span style="flex:1"></span>
        <div style="display:flex;border:1.5px solid var(--border);border-radius:var(--radius);overflow:hidden">
          <button onclick="Pipeline.setDensidade('compacto')" class="funil-dens${_densidade === 'compacto' ? ' ativo' : ''}" title="Cartão enxuto">Compacto</button>
          <button onclick="Pipeline.setDensidade('completo')" class="funil-dens${_densidade === 'completo' ? ' ativo' : ''}" title="Cartão com todos os detalhes">Completo</button>
        </div>`}
        <button class="btn btn-sm btn-secondary" onclick="Pipeline.toggleFiltros()">
          Filtros${(() => { const n = Object.values(_filter).filter(Boolean).length; return n ? ` <span class="badge badge-blue">${n}</span>` : ''; })()}
        </button>
      </div>

      <!-- FILTROS AVANÇADOS -->
      <div style="background:var(--bg);border:1px solid var(--border);border-radius:var(--radius);padding:10px 14px;margin-bottom:10px;flex-wrap:wrap;gap:8px;align-items:center;display:${_filtrosAbertos ? 'flex' : 'none'}">
        <select class="filter-select" onchange="Pipeline.setFilter('responsavel',this.value)">
          <option value="">Todos os responsáveis</option>
          ${[...new Set(DB.getAll('leads').map(l => l.responsavel).filter(Boolean))].map(r => `<option value="${r}" ${_filter.responsavel===r?'selected':''}>${Utils.escHtml(r)}</option>`).join('')}
        </select>
        <select class="filter-select" onchange="Pipeline.setFilter('origemLead',this.value)">
          <option value="">Todas as origens</option>
          ${Object.keys(_ORIGENS_MAP).map(o => `<option value="${o}" ${_filter.origemLead===o?'selected':''}>${_origemIcon(o)} ${o}</option>`).join('')}
        </select>
        <select class="filter-select" onchange="Pipeline.setFilter('segmento',this.value)">
          <option value="">Todos os segmentos</option>
          ${config.segmentos.map(s => `<option value="${s}" ${_filter.segmento===s?'selected':''}>${Utils.escHtml(s)}</option>`).join('')}
        </select>
        <input class="form-control" style="max-width:130px" type="number" placeholder="Valor mín. (R$)"
          value="${_filter.valorMin}" onchange="Pipeline.setFilter('valorMin',this.value)" title="Filtrar por valor mínimo">
        <input class="form-control" style="max-width:130px" type="number" placeholder="Valor máx. (R$)"
          value="${_filter.valorMax}" onchange="Pipeline.setFilter('valorMax',this.value)" title="Filtrar por valor máximo">
        <input class="form-control" style="max-width:145px" type="date" title="Data de entrada — de"
          value="${_filter.dataEntradaDe}" onchange="Pipeline.setFilter('dataEntradaDe',this.value)">
        <input class="form-control" style="max-width:145px" type="date" title="Data de entrada — até"
          value="${_filter.dataEntradaAte}" onchange="Pipeline.setFilter('dataEntradaAte',this.value)">
      </div>

      <!-- CHIPS DE FILTROS ATIVOS -->
      ${(() => {
        const chips = [];
        if (_filter.responsavel) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('responsavel','')">${Utils.escHtml(_filter.responsavel)} ×</span>`);
        if (_filter.origemLead) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('origemLead','')">${Utils.escHtml(_filter.origemLead)} ×</span>`);
        if (_filter.segmento) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('segmento','')">${Utils.escHtml(_filter.segmento)} ×</span>`);
        if (_filter.valorMin) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('valorMin','')">≥ ${Utils.formatCurrency(Number(_filter.valorMin))} ×</span>`);
        if (_filter.valorMax) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('valorMax','')">≤ ${Utils.formatCurrency(Number(_filter.valorMax))} ×</span>`);
        if (_filter.dataEntradaDe) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('dataEntradaDe','')">De ${Utils.formatDate(_filter.dataEntradaDe)} ×</span>`);
        if (_filter.dataEntradaAte) chips.push(`<span class="badge badge-blue" style="cursor:pointer" onclick="Pipeline.setFilter('dataEntradaAte','')">Até ${Utils.formatDate(_filter.dataEntradaAte)} ×</span>`);
        if (!chips.length) return '';
        const totalFiltrado = (() => {
          let ls = DB.getAll('leads');
          if (_filter.responsavel) ls = ls.filter(l => l.responsavel === _filter.responsavel);
          if (_filter.origemLead) ls = ls.filter(l => l.origemLead === _filter.origemLead);
          if (_filter.segmento) ls = ls.filter(l => l.segmento === _filter.segmento);
          if (_filter.valorMin) ls = ls.filter(l => (l.valorEstimado||0) >= Number(_filter.valorMin));
          if (_filter.valorMax) ls = ls.filter(l => (l.valorEstimado||0) <= Number(_filter.valorMax));
          if (_filter.dataEntradaDe) ls = ls.filter(l => (l.dataEntrada||l.createdAt||'').slice(0,10) >= _filter.dataEntradaDe);
          if (_filter.dataEntradaAte) ls = ls.filter(l => (l.dataEntrada||l.createdAt||'').slice(0,10) <= _filter.dataEntradaAte);
          return ls.length;
        })();
        return `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px">
          <span class="text-xs text-muted">Filtros ativos:</span>
          ${chips.join('')}
          <button class="btn btn-xs btn-danger" onclick="Pipeline.clearFilters()">Limpar todos</button>
          <span class="text-xs text-muted" style="margin-left:auto">Exibindo <strong>${totalFiltrado}</strong> leads</span>
        </div>`;
      })()}

      <!-- O que pede atenção: contagem, não botão. Saiu do cabeçalho e veio
           para onde se olha de verdade, encostado no quadro. -->
      ${(() => {
        const semAcao = _semProximaAcao().length;
        const chips = [];
        if (semAcao) chips.push(`<button class="funil-alerta" style="--c:#C42B2B;--cbg:#C42B2B14;--cbd:#C42B2B40"
          onclick="Pipeline.drillDown('sem_proxima_acao')"
          title="Leads em aberto sem próxima ação marcada: ninguém é lembrado deles">${semAcao} sem próxima ação</button>`);
        if (frios) chips.push(`<button class="funil-alerta" style="--c:#d97706;--cbg:#d9770614;--cbd:#d9770640"
          onclick="Pipeline.listaLeadsFrios()"
          title="Leads em aberto parados há muito tempo">${frios} frios</button>`);
        return chips.length ? `<div class="funil-alertas">${chips.join('')}</div>` : '';
      })()}

      ${_pipelineTab === 'ativo' && _vistaAtual() === 'kanban' && _agrupamento === 'etapa' ? _renderProbabilidadeLegend() : ''}

      ${_pipelineTab === 'sem_retorno' ? _renderSemRetorno(semRetorno)
        : _vistaAtual() === 'conversao' ? renderConversao(leads)
        : _vistaAtual() === 'foco' ? renderFoco(leads) : (() => {
        const grupos = _montarGrupos(_aplicarFiltros(leads));
        const quadro = corpo => `<div class="kanban-wrap"><div class="kanban-board" id="kanbanBoard">${corpo}</div></div>`;

        if (!grupos.some(g => g.leads.length)) {
          return quadro(`<div class="kanban-sem-nada">
            Nenhum lead neste recorte.<br>
            <span class="text-xs">Troque o agrupamento ou limpe os filtros.</span>
          </div>`);
        }

        /* Se tudo que sobrou está em coluna recolhida, o quadro parece vazio
           mesmo tendo resultado. A contagem continua na faixa da coluna, mas
           é fácil não ver: avisa antes do quadro e oferece abrir. */
        const escondidos = grupos.filter(g => _estaColapsada(g.key)).reduce((s, g) => s + g.leads.length, 0);
        const temAMostra = grupos.some(g => !_estaColapsada(g.key) && g.leads.length);
        const aviso = (escondidos && !temAMostra) ? `<div class="kanban-tudo-recolhido">
            <span>${escondidos} lead(s) estão em colunas recolhidas, por isso o quadro parece vazio.</span>
            <button class="btn btn-xs btn-secondary" onclick="Pipeline.expandirTodas()">Abrir todas as colunas</button>
          </div>` : '';

        return aviso + quadro(grupos.map(renderColuna).join(''));
      })()}
    `;
    // Note: kanban board shows all leads regardless of period (period only affects KPI summary)

    if (_vistaAtual() === 'kanban') initDragDrop();
    // Auto-check desabilitado: use o botão Frios para verificar manualmente
    // setTimeout(() => _checkLeadsFrios(), 300);
  }

  function _renderSemRetorno(lista) {
    if (!lista.length) {
      return `<div class="card"><div class="card-body">
        <div class="empty-state">
          <div class="empty-title">Nenhum lead sem retorno</div>
          <div class="empty-sub">Leads que ficarem mais de ${DIAS_SEM_RETORNO} dias sem nenhuma atualizacao aparecem aqui automaticamente, saindo do pipeline ativo.</div>
        </div>
      </div></div>`;
    }
    const sorted = [...lista].sort((a, b) => (_diasSemAtualizacao(b) || 0) - (_diasSemAtualizacao(a) || 0));
    const totalValor = Utils.sum(sorted, 'valorEstimado');
    return `
      <div style="margin-bottom:16px;padding:14px 18px;background:#fef3c7;border-radius:var(--radius);border-left:4px solid #d97706">
        <div class="text-sm"><strong>${lista.length} lead(s)</strong> sem nenhuma atualizacao ha <strong>${DIAS_SEM_RETORNO}+ dias</strong>.
          Total parado: <strong>${Utils.formatCurrency(totalValor)}</strong>.</div>
        <div class="text-xs text-muted" style="margin-top:4px">Esses leads foram removidos do pipeline ativo para nao poluir a visao. Voce pode <strong>reativar</strong> (volta ao pipeline) ou <strong>arquivar</strong> (marca como perdido por sem resposta).</div>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:12px">
        <button class="btn btn-sm btn-primary" onclick="Pipeline.reativarTodosSemRetorno()">Reativar todos</button>
        <button class="btn btn-sm btn-danger" onclick="Pipeline.arquivarTodosSemRetorno()">Arquivar todos como perdidos</button>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr>
              <th>Lead</th><th>Cliente</th><th>Etapa</th><th>Valor</th><th>Dias parado</th><th>Ultima atualizacao</th><th>Acoes</th>
            </tr></thead>
            <tbody>
              ${sorted.map(l => {
                const stage = STAGES.find(s => s.key === l.status);
                const dias = _diasSemAtualizacao(l);
                const cli = Utils.getClientName(l.clienteId);
                return `<tr>
                  <td><div class="font-semibold text-sm">${Utils.escHtml(l.titulo || l.empresa || '(sem titulo)')}</div></td>
                  <td class="text-sm">${cli && cli !== '—' ? Utils.escHtml(cli) : '<span class="text-muted">—</span>'}</td>
                  <td><span style="font-size:11px;color:${stage?.color};font-weight:600">${stage?.label || l.status}</span></td>
                  <td class="text-sm font-bold">${Utils.formatCurrency(l.valorEstimado)}</td>
                  <td><span class="badge badge-yellow" style="font-weight:700">${dias}d</span></td>
                  <td class="text-xs text-muted">${Utils.formatDate(l.updatedAt || l.createdAt)}</td>
                  <td>
                    <div style="display:flex;gap:4px">
                      <button class="btn btn-xs btn-primary" onclick="Pipeline.reativarSemRetorno('${l.id}')" title="Reativa o lead atualizando a data, volta para o pipeline ativo">Reativar</button>
                      <button class="btn btn-xs btn-danger" onclick="Pipeline.arquivarSemRetorno('${l.id}')" title="Fecha como perdido com motivo Sem resposta">Arquivar</button>
                      <button class="btn btn-xs btn-secondary" onclick="Pipeline.viewLead('${l.id}')">Ver</button>
                      ${l.contato ? `<button class="btn btn-xs" style="background:#25D366;border-color:#25D366;color:#fff" onclick="Utils.openWhatsApp('${Utils.escJs(l.contato)}')">WhatsApp</button>` : ''}
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function reativarSemRetorno(leadId) {
    DB.update('leads', leadId, { updatedAt: new Date().toISOString() });
    Toast.success('Lead reativado e movido de volta ao pipeline ativo.');
    render();
  }

  function arquivarSemRetorno(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    DB.update('leads', leadId, {
      status: 'fechado_perdido',
      motivoPerda: 'Sem resposta',
      detalhePerda: `Arquivado automaticamente: ${_diasSemAtualizacao(lead)}d sem retorno`,
      dataMudancaStatus: Utils.todayStr(),
    });
    _recusarPropostasDoLead(leadId, 'Sem resposta');
    Toast.success('Lead arquivado como perdido (sem resposta).');
    render();
    App.updateNotifBadge();
  }

  function reativarTodosSemRetorno() {
    const lista = DB.getAll('leads').filter(l => _isLeadSemRetorno(l));
    if (!lista.length) { Toast.info('Nenhum lead sem retorno.'); return; }
    if (!confirm(`Reativar ${lista.length} lead(s)? Todos voltam ao pipeline ativo com data de hoje.`)) return;
    lista.forEach(l => DB.update('leads', l.id, { updatedAt: new Date().toISOString() }));
    Toast.success(`${lista.length} lead(s) reativados.`);
    _pipelineTab = 'ativo';
    render();
  }

  function arquivarTodosSemRetorno() {
    const lista = DB.getAll('leads').filter(l => _isLeadSemRetorno(l));
    if (!lista.length) { Toast.info('Nenhum lead sem retorno.'); return; }
    if (!confirm(`Arquivar ${lista.length} lead(s) como perdidos (motivo: sem resposta)? Essa acao move todos para o historico.`)) return;
    lista.forEach(l => {
      DB.update('leads', l.id, {
        status: 'fechado_perdido',
        motivoPerda: 'Sem resposta',
        detalhePerda: `Arquivado: ${_diasSemAtualizacao(l)}d sem retorno`,
        dataMudancaStatus: Utils.todayStr(),
      });
      _recusarPropostasDoLead(l.id, 'Sem resposta');
    });
    Toast.success(`${lista.length} lead(s) arquivados como perdidos.`);
    _pipelineTab = 'historico';
    render();
    App.updateNotifBadge();
  }

  function viradaDeAno() {
    const anoAtual = new Date().getFullYear();
    const leads = DB.getAll('leads');
    const semRetorno = leads.filter(l => _isLeadSemRetorno(l));
    const fechados = leads.filter(l => TERMINAIS.includes(l.status));
    const ativos = leads.filter(l => !TERMINAIS.includes(l.status) && !_isLeadSemRetorno(l));

    Modal.open({
      title: `Virada de Ano ${anoAtual} → ${anoAtual + 1}`,
      size: 'modal-md',
      saveLabel: 'Executar virada',
      body: `
        <div class="text-sm mb-3">
          Prepare o pipeline para ${anoAtual + 1} sem perder o historico de ${anoAtual}.
        </div>
        <div style="background:var(--surface-2);border-radius:var(--radius);padding:14px;margin-bottom:14px">
          <div class="text-sm font-bold mb-2">Resumo do pipeline atual:</div>
          <div class="detail-grid">
            <div class="detail-field"><div class="detail-label">Ativos (continuam)</div><div class="detail-value font-bold" style="color:var(--primary)">${ativos.length}</div></div>
            <div class="detail-field"><div class="detail-label">Sem retorno (60d+)</div><div class="detail-value font-bold" style="color:#d97706">${semRetorno.length}</div></div>
            <div class="detail-field"><div class="detail-label">Historico (fechados)</div><div class="detail-value font-bold">${fechados.length}</div></div>
            <div class="detail-field"><div class="detail-label">Total geral</div><div class="detail-value font-bold">${leads.length}</div></div>
          </div>
        </div>
        <div class="form-group">
          <label style="display:flex;gap:9px;align-items:flex-start;padding:10px;background:var(--surface-2);border-radius:6px;cursor:pointer;margin-bottom:8px">
            <input type="checkbox" id="vaArquivarSR" checked style="margin-top:3px;width:16px;height:16px">
            <span class="text-sm"><strong>Arquivar os ${semRetorno.length} leads sem retorno</strong> como perdidos (motivo: Sem resposta)
              <div class="text-xs text-muted mt-1">Limpa o pipeline. Ficam no historico de ${anoAtual}.</div></span>
          </label>
          <label style="display:flex;gap:9px;align-items:flex-start;padding:10px;background:var(--surface-2);border-radius:6px;cursor:pointer">
            <input type="checkbox" id="vaMarcarAno" checked style="margin-top:3px;width:16px;height:16px">
            <span class="text-sm"><strong>Marcar todos os fechados com ano ${anoAtual}</strong>
              <div class="text-xs text-muted mt-1">Permite filtrar o historico por ano. Leads ja marcados nao sao alterados.</div></span>
          </label>
        </div>
        <div style="background:#fef3c7;border-radius:6px;padding:10px;border-left:3px solid #d97706;margin-top:12px">
          <div class="text-sm"><strong>Os ${ativos.length} leads ativos continuam no pipeline.</strong> So saem os sem retorno (se marcado acima).</div>
        </div>
      `,
      saveCb: () => {
        const arquivarSR = document.getElementById('vaArquivarSR')?.checked;
        const marcarAno = document.getElementById('vaMarcarAno')?.checked;
        let ops = 0;
        if (arquivarSR && semRetorno.length) {
          semRetorno.forEach(l => {
            DB.update('leads', l.id, {
              status: 'fechado_perdido',
              motivoPerda: 'Sem resposta',
              detalhePerda: `Virada ${anoAtual}: ${_diasSemAtualizacao(l)}d sem retorno`,
              dataMudancaStatus: Utils.todayStr(),
              anoFechamento: anoAtual,
            });
            _recusarPropostasDoLead(l.id, 'Sem resposta');
          });
          ops += semRetorno.length;
        }
        if (marcarAno) {
          fechados.forEach(l => {
            if (!l.anoFechamento) {
              const ano = l.dataMudancaStatus ? new Date(l.dataMudancaStatus).getFullYear() : anoAtual;
              DB.update('leads', l.id, { anoFechamento: ano });
              ops++;
            }
          });
        }
        Modal.close();
        Toast.success(`Virada de ano concluida. ${ops} registro(s) atualizados.`);
        _pipelineTab = 'ativo';
        render();
        App.updateNotifBadge();
      },
    });
  }

  function setAnoHistorico(ano) {
    _anoHistorico = ano;
    render();
  }

  function _renderProbabilidadeLegend() {
    return `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
      <span class="text-xs text-muted">Probabilidade por etapa:</span>
      ${STAGES.filter(s => !['fechado_ganho','executado','fechado_perdido'].includes(s.key)).map(s =>
        `<span style="font-size:11px;background:${s.color}22;color:${s.color};padding:2px 8px;border-radius:99px;border:1px solid ${s.color}44">${s.label.split(' ')[1]||s.label.split(' ')[0]} ${s.prob}%</span>`
      ).join('')}
    </div>`;
  }

  /* Filtros do topo da tela — fonte única para as duas vistas (quadro e foco).
     Antes este bloco vivia solto dentro de renderColumn; a vista Foco precisa
     do mesmo recorte, e duplicar a regra significaria uma vista mostrando
     lead que a outra esconde. */
  function _aplicarFiltros(leads) {
    if (_filter.responsavel) leads = leads.filter(l => l.responsavel === _filter.responsavel);
    if (_filter.origemLead) leads = leads.filter(l => l.origemLead === _filter.origemLead);
    if (_filter.segmento) leads = leads.filter(l => l.segmento === _filter.segmento);
    if (_filter.valorMin) leads = leads.filter(l => (l.valorEstimado||0) >= Number(_filter.valorMin));
    if (_filter.valorMax) leads = leads.filter(l => (l.valorEstimado||0) <= Number(_filter.valorMax));
    if (_filter.dataEntradaDe) leads = leads.filter(l => (l.dataEntrada||l.createdAt||'').slice(0,10) >= _filter.dataEntradaDe);
    if (_filter.dataEntradaAte) leads = leads.filter(l => (l.dataEntrada||l.createdAt||'').slice(0,10) <= _filter.dataEntradaAte);
    return leads;
  }

  /* ---- Vista Foco ---------------------------------------------------------
     No quadro o funil tem 6 colunas e cada cartão carrega 8 botões de 11px:
     no celular isso virava rolagem horizontal e toque errado. Aqui cada lead
     é uma faixa vertical com os quatro caminhos que se usam em campo
     (WhatsApp, ligar, registrar contato, avançar etapa) e alvo de toque
     grande. É a vista padrão em tela de até 760px; trocar vale pela sessão.
     ---------------------------------------------------------------------- */
  function _vistaAtual() {
    if (_vista) return _vista;
    return window.innerWidth <= 760 ? 'foco' : 'kanban';
  }

  function setVista(v) {
    _vista = ['foco', 'kanban', 'conversao'].includes(v) ? v : null;
    render();
  }

  /* ====================================================
     VISTA CONVERSÃO — o funil confrontado com o caixa

     O quadro e a lista mostram o que se espera vender. Esta vista mostra o
     que de fato virou dinheiro: para cada negócio ganho, o que o lead diz
     que fechou, o que o serviço foi contratado e o que entrou em caixa.
     ==================================================== */
  function renderConversao(allLeads) {
    if (typeof FinNucleo === 'undefined') {
      return '<div class="card"><div class="card-body text-muted">Núcleo financeiro não carregado.</div></div>';
    }
    const f = FinNucleo.funilRealizado();
    const semLead = FinNucleo.servicosSemLead();

    const kpi = (rot, val, sub, cor) => `
      <div class="kpi" ${cor ? `style="--kc:${cor}"` : ''}>
        <div class="kpi-rot">${rot}</div><div class="kpi-val">${val}</div>
        <div class="kpi-sub">${sub}</div>
      </div>`;

    const corAlerta = {
      sem_servico: 'var(--ruim-txt)', divergente: '#d97706',
      nao_recebido: '#d97706', ok: 'var(--ok-txt)', aberto: 'var(--text-muted)',
    };
    const rotAlerta = {
      sem_servico: 'Sem serviço', divergente: 'Valor diverge',
      nao_recebido: 'Nada recebido', ok: 'Confere', aberto: 'Em aberto',
    };

    return `
      ${f.nSemServico ? `<div class="ficha-aviso">
        <div><strong>${f.nSemServico} de ${f.nGanhos} negócios ganhos não têm serviço vinculado</strong>,
        somando ${Utils.formatCurrency(f.semServicoValor)}. Sem o vínculo, não dá para saber se esse
        dinheiro entrou, e o funil conta uma história que o financeiro não confirma.
        Use o botão "Vincular serviço" em cada um.</div>
      </div>` : ''}

      <div class="funil-kpis">
        ${kpi('Ganhos', String(f.nGanhos), `${f.nComServico} com serviço vinculado`)}
        ${kpi('O funil diz que fechou', Utils.formatCurrency(f.fechadoDeclarado), 'valor registrado nos leads')}
        ${kpi('Contratado de verdade', Utils.formatCurrency(f.contratadoReal), 'soma dos serviços vinculados')}
        ${kpi('Entrou em caixa', Utils.formatCurrency(f.recebidoReal), 'recebido nos serviços vinculados', 'var(--ok-txt)')}
        ${f.nSemServico ? kpi('Sem rastro no caixa', Utils.formatCurrency(f.semServicoValor), `${f.nSemServico} negócio(s)`, 'var(--ruim-txt)') : ''}
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">Negócios ganhos × dinheiro</div>
          <span class="text-sm text-muted">${f.linhas.length} negócio(s)</span>
        </div>
        <div class="table-wrap">
          ${f.linhas.length === 0
            ? '<div class="empty-state"><div class="empty-title">Nenhum negócio ganho ainda</div></div>'
            : `<table class="tbl">
            <thead><tr>
              <th>Negócio</th><th>Cliente</th><th class="text-right">Estimado</th>
              <th class="text-right">Fechado</th><th class="text-right">Contratado</th>
              <th class="text-right">Recebido</th><th>Margem</th><th>Situação</th><th>Ações</th>
            </tr></thead>
            <tbody>${f.linhas.map(x => {
              const cli = Utils.getClientName(x.lead.clienteId);
              return `<tr>
                <td><div class="font-semibold text-sm">${Utils.escHtml(Utils.truncate(x.lead.titulo || '—', 32))}</div>
                    ${x.servico ? `<div class="text-xs text-muted">${Utils.escHtml(Utils.truncate(x.servico.titulo, 28))}</div>` : ''}</td>
                <td class="text-xs">${cli && cli !== '—' ? Utils.escHtml(Utils.truncate(cli, 18)) : '<span class="text-muted">—</span>'}</td>
                <td class="text-right text-sm text-muted">${Utils.formatCurrency(x.estimado)}</td>
                <td class="text-right font-semibold">${x.fechado ? Utils.formatCurrency(x.fechado) : '—'}</td>
                <td class="text-right ${x.contratado == null ? 'text-muted' : 'font-semibold'}">${x.contratado == null ? 'sem serviço' : Utils.formatCurrency(x.contratado)}</td>
                <td class="text-right ${x.recebido ? 'font-bold' : 'text-muted'}" ${x.recebido ? 'style="color:var(--ok-txt)"' : ''}>${x.recebido == null ? '—' : Utils.formatCurrency(x.recebido)}</td>
                <td>${x.margemPct != null ? `<span class="font-bold" style="color:${FinNucleo.corDaMargem(x.margemPct)}">${x.margemPct}%</span>` : '<span class="text-xs text-muted">—</span>'}</td>
                <td><span class="badge" style="background:${corAlerta[x.alerta]}22;color:${corAlerta[x.alerta]}" title="${Utils.escHtml(x.motivo || '')}">${rotAlerta[x.alerta]}</span></td>
                <td><div class="tbl-actions">
                  ${x.servico
                    ? `<button class="btn btn-xs btn-secondary" onclick="Projetos.view('${x.servico.id}','financeiro')" title="Abrir o financeiro do serviço">Financeiro</button>`
                    : `<button class="btn btn-xs btn-primary" onclick="Pipeline.vincularServico('${x.lead.id}')">Vincular serviço</button>`}
                  <button class="btn btn-xs btn-ghost" onclick="Pipeline.viewLead('${x.lead.id}')">Ver</button>
                </div></td>
              </tr>`;
            }).join('')}</tbody>
          </table>`}
        </div>
      </div>

      ${semLead.length ? `
      <div class="card mt-4">
        <div class="card-header">
          <div class="card-title">Serviços sem negócio de origem</div>
          <span class="text-sm text-muted">${semLead.length}</span>
        </div>
        <div class="card-body">
          <p class="text-sm text-muted mb-2">Trabalho executado que não aparece em nenhuma conta de conversão.
            Ou veio de fora do funil (indicação direta, recorrência), ou o vínculo nunca foi feito.</p>
          <div class="table-wrap"><table class="tbl">
            <thead><tr><th>Serviço</th><th>Cliente</th><th class="text-right">Valor</th><th>Status</th><th></th></tr></thead>
            <tbody>${semLead.map(p => {
              const cli = Utils.getClientName(p.clienteId);
              return `<tr>
                <td class="font-semibold text-sm">${Utils.escHtml(Utils.truncate(p.titulo || '—', 34))}</td>
                <td class="text-xs">${cli && cli !== '—' ? Utils.escHtml(Utils.truncate(cli, 18)) : '—'}</td>
                <td class="text-right">${Utils.formatCurrency(p.valor)}</td>
                <td><span class="badge badge-gray">${Utils.escHtml((p.status || '').replace('_', ' '))}</span></td>
                <td><button class="btn btn-xs btn-secondary" onclick="Projetos.view('${p.id}')">Abrir</button></td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>
        </div>
      </div>` : ''}`;
  }

  /* Liga um negócio ganho a um serviço que já existe. Era o que faltava para
     o histórico fechar: o caminho "criar projeto" só servia para negócio
     novo, e nenhum dos ganhos antigos tinha por onde ser amarrado. */
  function vincularServico(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const candidatos = DB.getAll('projetos')
      .filter(p => p.status !== 'cancelado')
      .filter(p => !FinNucleo.leadDoServico(p) || p.leadOrigemId === leadId || lead.projetoId === p.id)
      .sort((a, b) => {
        /* Mesmo cliente primeiro, depois valor parecido com o fechado. */
        const mesmoA = a.clienteId && a.clienteId === lead.clienteId ? 1 : 0;
        const mesmoB = b.clienteId && b.clienteId === lead.clienteId ? 1 : 0;
        if (mesmoA !== mesmoB) return mesmoB - mesmoA;
        const alvo = Number(lead.valorFechado) || Number(lead.valorEstimado) || 0;
        return Math.abs((a.valor || 0) - alvo) - Math.abs((b.valor || 0) - alvo);
      });

    if (!candidatos.length) {
      Toast.error('Nenhum serviço livre para vincular. Use "Criar projeto" para gerar um a partir deste negócio.');
      return;
    }
    const alvo = Number(lead.valorFechado) || Number(lead.valorEstimado) || 0;

    Modal.open({
      title: 'Vincular serviço — ' + Utils.escHtml(Utils.truncate(lead.titulo || '', 34)),
      size: 'modal-md',
      saveLabel: 'Vincular',
      body: `
        <p class="text-sm mb-3">
          Escolha o serviço que executou este negócio. A partir do vínculo, a vista Conversão
          passa a comparar o que o lead registra como fechado com o que o serviço contratou
          e com o que entrou em caixa.
        </p>
        <div class="detail-grid mb-3">
          <div class="detail-field"><div class="detail-label">Cliente do negócio</div>
            <div class="detail-value">${Utils.escHtml(Utils.getClientName(lead.clienteId))}</div></div>
          <div class="detail-field"><div class="detail-label">Valor fechado</div>
            <div class="detail-value font-bold">${alvo ? Utils.formatCurrency(alvo) : '—'}</div></div>
        </div>
        <div class="form-group">
          <label class="form-label">Serviço *</label>
          <select class="form-control" id="vsProjeto">
            <option value="">Escolha...</option>
            ${candidatos.map(p => {
              const cli = Utils.getClientName(p.clienteId);
              const marca = p.clienteId && p.clienteId === lead.clienteId ? '' : '';
              return `<option value="${p.id}" ${lead.projetoId === p.id ? 'selected' : ''}>${marca}${Utils.escHtml(Utils.truncate(p.titulo, 40))} · ${Utils.formatCurrency(p.valor)}${cli && cli !== '—' ? ' · ' + Utils.escHtml(Utils.truncate(cli, 18)) : ''}</option>`;
            }).join('')}
          </select>
          <div class="form-hint">marca os serviços do mesmo cliente do negócio</div>
        </div>`,
      saveCb: () => {
        const pid = document.getElementById('vsProjeto').value;
        if (!pid) { Toast.error('Escolha um serviço.'); return; }
        const proj = DB.get('projetos', pid);
        if (!proj) { Toast.error('Serviço não encontrado.'); return; }
        /* Grava dos dois lados: foi exatamente a falta disso que deixou o
           funil e o financeiro sem conversarem. */
        DB.update('leads', leadId, { projetoId: pid });
        DB.update('projetos', pid, { leadOrigemId: leadId });
        if (!proj.clienteId && lead.clienteId) DB.update('projetos', pid, { clienteId: lead.clienteId });
        Modal.close();
        Toast.success('Vinculado. A vista Conversão já compara os valores.');
        render();
      },
    });
  }

  function renderFoco(allLeads) {
    const TERMINAL = ['fechado_ganho','executado','fechado_perdido'];
    const stages = _pipelineTab === 'ativo'
      ? STAGES.filter(s => !TERMINAL.includes(s.key))
      : STAGES.filter(s => TERMINAL.includes(s.key));

    const blocos = stages.map(stage => {
      const leads = _aplicarFiltros(allLeads.filter(l => l.status === stage.key))
        .sort((a, b) => {
          // próxima ação mais antiga primeiro; lead sem data vai para o fim
          const da = a.dataProximaAcao || '9999-12-31';
          const db = b.dataProximaAcao || '9999-12-31';
          if (da !== db) return da.localeCompare(db);
          return (b.valorEstimado || 0) - (a.valorEstimado || 0);
        });
      if (!leads.length) return '';
      const total = Utils.sum(leads, 'valorEstimado');
      return `
        <div class="foco-bloco" style="--fc:${stage.color}">
          <div class="foco-bloco-head">
            <div class="foco-bloco-tit">${stage.label}
              <span class="badge badge-gray" style="margin-left:4px">${leads.length}</span>
            </div>
            <div class="foco-bloco-val">${total > 0 ? Utils.formatCurrency(total) : ''}</div>
          </div>
          ${leads.map(l => _focoCard(l, stage)).join('')}
          <button class="foco-add" onclick="Pipeline.openForm(null,'${stage.key}')">+ Lead nesta etapa</button>
        </div>`;
    }).join('');

    if (!blocos) {
      return `<div class="card"><div class="card-body"><div class="empty-state">
        <div class="empty-title">Nenhum lead nesta visão</div>
        <div class="empty-sub">Ajuste os filtros do topo ou cadastre um lead com o botão + Novo Lead.</div>
      </div></div></div>`;
    }
    return blocos;
  }

  function _focoCard(lead, stage) {
    const client = DB.get('clientes', lead.clienteId);
    const empresa = client ? (client.razaoSocial || client.nome || lead.empresa || '') : (lead.empresa || '');
    const fone = lead.contato || client?.telefone || '';
    const alerta = Utils.dateAlert(lead.dataProximaAcao, '');
    const frio = _isLeadFrio(lead);
    const idx = _ORDEM_MOVER.indexOf(lead.status);
    const podeAvancar = idx !== -1 && idx < _ORDEM_MOVER.length - 1;
    const proxima = podeAvancar ? (Utils.LEAD_STATUS[_ORDEM_MOVER[idx + 1]]?.label || '') : '';

    const sub = [
      empresa ? Utils.escHtml(empresa) : '',
      lead.dataProximaAcao
        ? Utils.formatDate(lead.dataProximaAcao)
        : '<span style="color:var(--warning)">sem próxima ação</span>',
      lead.proximaAcao ? Utils.escHtml(Utils.truncate(lead.proximaAcao, 40)) : '',
    ].filter(Boolean).join(' · ');

    return `
      <div class="foco-card">
        <div class="foco-card-top">
          <div class="foco-card-tit">${Utils.escHtml(lead.titulo || empresa || '(sem título)')}</div>
          <div class="foco-card-val">${Utils.formatCurrency(lead.valorEstimado)}</div>
        </div>
        <div class="foco-card-sub">${sub} ${alerta}</div>
        <div class="foco-card-acts">
          ${fone ? `<button class="btn btn-sm btn-success" style="background:#25D366;border-color:#25D366" onclick="Utils.openWhatsApp('${Utils.escJs(fone)}')" title="WhatsApp">WhatsApp</button>
            <a class="btn btn-sm btn-secondary" href="tel:${Utils.escHtml(String(fone).replace(/\D/g, ''))}" title="Ligar">Ligar</a>` : ''}
          ${typeof Hoje !== 'undefined' ? `<button class="btn btn-sm btn-primary" onclick="Hoje.registrarContato('${lead.id}')" title="Registrar o que foi conversado e marcar o próximo passo">Registrar</button>` : ''}
          ${['qualificacao','proposta_elaboracao','proposta_enviada','negociacao'].includes(lead.status) && typeof Propostas !== 'undefined'
            ? `<button class="btn btn-sm btn-secondary" onclick="Propostas.propostaRapida('${lead.id}')" title="Gerar proposta a partir de um modelo de serviço" style="background:#7c3aed;color:#fff;border-color:#7c3aed">Proposta</button>` : ''}
          ${podeAvancar ? `<button class="btn btn-sm btn-secondary" onclick="Pipeline.moverEtapa('${lead.id}',1)" title="Avançar para ${Utils.escHtml(proxima)}">Avançar</button>` : ''}
          <button class="btn btn-sm btn-secondary" onclick="Pipeline.viewLead('${lead.id}')">Abrir</button>
        </div>
      </div>`;
  }

  /* Antes a coluna era a etapa, sempre. Agora o quadro pergunta ao
     critério escolhido quais colunas desenhar; todo o resto do desenho
     continua igual, porque o formato devolvido é sempre o mesmo:
     { key, label, cor, prob?, leads }. */
  function _montarGrupos(leads) {
    if (_pipelineTab === 'ativo') {
      leads = leads.filter(l => !_isLeadSemRetorno(l));
    }
    if (_pipelineTab === 'historico' && _anoHistorico) {
      leads = leads.filter(l => {
        const ano = l.anoFechamento || (l.dataMudancaStatus ? new Date(l.dataMudancaStatus).getFullYear() : null);
        return String(ano) === _anoHistorico;
      });
    }
    if (_agrupamento === 'etapa') {
      const stages = _pipelineTab === 'ativo'
        ? STAGES.filter(s => !TERMINAIS.includes(s.key))
        : STAGES.filter(s => TERMINAIS.includes(s.key));
      return stages.map(s => ({
        key: s.key, label: s.label, cor: s.color, prob: s.prob,
        leads: leads.filter(l => l.status === s.key),
      }));
    }

    const base = _pipelineTab === 'ativo'
      ? leads.filter(l => !TERMINAIS.includes(l.status))
      : leads.filter(l => TERMINAIS.includes(l.status));

    if (_agrupamento === 'prazo') {
      return FAIXAS_PRAZO.map(f => ({
        key: f.key, label: f.label, cor: f.cor,
        leads: base.filter(l => f.teste(Utils.daysUntil(l.dataProximaAcao))),
      }));
    }

    const campo = { segmento: 'segmento', origem: 'origemLead', responsavel: 'responsavel' }[_agrupamento];
    const mapa = new Map();
    base.forEach(l => {
      const v = String(l[campo] || '').trim() || SEM_VALOR;
      if (!mapa.has(v)) mapa.set(v, []);
      mapa.get(v).push(l);
    });
    /* Coluna mais cheia primeiro, e "não informado" sempre por último:
       ali é pendência de cadastro, não categoria de negócio. */
    return [...mapa.entries()]
      .sort((a, b) => (a[0] === SEM_VALOR ? 1 : b[0] === SEM_VALOR ? -1 : b[1].length - a[1].length))
      .map(([nome, ls], i) => ({
        key: nome,
        label: (_agrupamento === 'origem' ? (_origemIcon(nome) + ' ') : '') + nome,
        cor: nome === SEM_VALOR ? '#94a3b8'
          : ((_agrupamento === 'origem' && _ORIGENS_MAP[nome] && _ORIGENS_MAP[nome].color) || PALETA_GRUPO[i % PALETA_GRUPO.length]),
        leads: ls,
      }));
  }

  /* Coluna recolhida: faixa estreita com nome e contagem, clicável para abrir.
     É o que resolve o quadro poluído sem esconder informação: a coluna
     continua ali, só não ocupa 260px da tela. */
  function _colunaColapsada(g) {
    const total = Utils.sum(g.leads, 'valorEstimado');
    const resumo = `${g.leads.length} lead(s)${total > 0 ? ' · ' + Utils.formatCurrency(total) : ''}`;
    return `<div class="kanban-col colapsada" data-stage="${Utils.escHtml(g.key)}"
      onclick="Pipeline.toggleColuna('${Utils.escJs(g.key)}')"
      title="${Utils.escHtml(g.label)} — ${resumo}. Clique para abrir.">
      <span class="col-fechada-num" style="background:${g.cor}">${g.leads.length}</span>
      <span class="col-fechada-nome" style="color:${g.cor}">${Utils.escHtml(g.label)}</span>
      <span class="col-fechada-abrir">›</span>
    </div>`;
  }

  function renderColuna(g) {
    if (_estaColapsada(g.key)) return _colunaColapsada(g);
    const leads = [...g.leads].sort(ORDENACOES[_ordenacao].fn);
    const total = Utils.sum(leads, 'valorEstimado');
    const ponderado = g.prob != null ? leads.reduce((s, l) => s + (l.valorEstimado || 0) * (g.prob / 100), 0) : 0;
    const arrasta = _podeArrastar();

    return `<div class="kanban-col" data-stage="${Utils.escHtml(g.key)}">
      <div class="kanban-col-header" style="cursor:pointer" title="Clique para recolher esta coluna"
        onclick="Pipeline.toggleColuna('${Utils.escJs(g.key)}')">
        <div class="kanban-col-title" style="color:${g.cor}">${g.label}</div>
        <div style="display:flex;align-items:center;gap:4px">
          ${g.prob != null ? `<span class="text-xs text-muted">${g.prob}%</span>` : ''}
          <div class="kanban-col-count">${leads.length}</div>
          <span class="col-recolher">▾</span>
        </div>
      </div>
      ${total > 0 ? `<div class="kanban-col-total">${Utils.formatCurrency(total)}${ponderado > 0 && g.prob < 100 && g.prob > 0 ? ` <span style="color:var(--success)">↳ ${Utils.formatCurrency(ponderado)} esperado</span>` : ''}</div>` : ''}
      <div class="kanban-cards"
        ${arrasta ? `ondragover="Pipeline.dragOver(event)" ondrop="Pipeline.drop(event,'${Utils.escJs(g.key)}')" ondragleave="Pipeline.dragLeave(event)"` : ''}>
        ${leads.length
          ? leads.map(l => renderCard(l, g.cor)).join('')
          : `<div class="kanban-vazia">nenhum lead aqui</div>`}
      </div>
      ${_agrupamento === 'etapa' ? `<button class="kanban-add" onclick="Pipeline.openForm(null,'${g.key}')">+ Adicionar lead</button>` : ''}
    </div>`;
  }

  /* Cartão enxuto: título, valor, prazo e as duas ações que são usadas de
     verdade. O cartão completo continua a um clique de distância, no botão
     Completo da barra, e também em Abrir. */
  function _cardCompacto(lead, color) {
    const frio = _isLeadFrio(lead);
    const dias = Utils.daysUntil(lead.dataProximaAcao);
    const sla = _slaBadge(lead);
    const cli = DB.get('clientes', lead.clienteId);
    const empresa = (cli && (cli.razaoSocial || cli.nome)) || lead.empresa || '';
    const valor = Number(lead.valorEstimado) || 0;
    const valColor = valor >= 20000 ? '#10b981' : valor >= 5000 ? '#3b82f6' : '#94a3b8';
    const prazo = !lead.dataProximaAcao
      ? `<span style="color:var(--text-muted);opacity:.65">sem data</span>`
      : dias < 0 ? `<span style="color:#C42B2B;font-weight:700">${Math.abs(dias)}d atrasado</span>`
      : dias === 0 ? `<span style="color:#ea580c;font-weight:700">hoje</span>`
      : dias <= 7 ? `<span style="color:#d97706;font-weight:600">em ${dias}d</span>`
      : `<span style="color:var(--text-muted)">${Utils.formatDate(lead.dataProximaAcao)}</span>`;

    return `<div class="kanban-card compacto${frio ? ' lead-frio' : ''}" data-id="${lead.id}" ${Anexos.alvo('leads', lead.id)}
      style="--card-color:${color}${sla.borderColor ? `;border-left:3px solid ${sla.borderColor}` : ''}"
      ${_podeArrastar() ? `draggable="true" ondragstart="Pipeline.dragStart(event,'${lead.id}')" ondragend="Pipeline.dragEnd(event)"` : ''}>
      <div class="kc-compacto-titulo">${Utils.escHtml(lead.titulo || lead.empresa || '')}</div>
      <div class="kc-compacto-linha">
        <span style="font-weight:700;color:${valColor}">${valor > 0 ? Utils.formatCurrency(valor) : '—'}</span>
        <span>${prazo}</span>
      </div>
      ${empresa ? `<div class="kc-compacto-sub">${Utils.escHtml(empresa)}</div>` : ''}
      <div class="kc-compacto-acoes">
        <button class="btn btn-xs btn-secondary" onclick="Pipeline.moverEtapa('${lead.id}',1)" title="Avançar para a próxima etapa">Avançar</button>
        <button class="btn btn-xs btn-secondary" onclick="Pipeline.viewLead('${lead.id}')">Abrir</button>
        ${lead.contato ? `<button class="btn btn-xs" style="background:#25D366;border-color:#25D366;color:#fff" onclick="Utils.openWhatsApp('${Utils.escJs(lead.contato)}')" title="WhatsApp">WhatsApp</button>` : ''}
      </div>
    </div>`;
  }

  function renderCard(lead, color) {
    if (_densidade === 'compacto') return _cardCompacto(lead, color);
    const client = DB.get('clientes', lead.clienteId);
    const empresa = client ? (client.razaoSocial || client.nome || lead.empresa || '—') : (lead.empresa || '—');
    const alert = Utils.dateAlert(lead.dataProximaAcao, '');
    const dias = Utils.daysUntil(lead.dataProximaAcao);
    const dateClass = dias != null && dias < 0 ? 'text-danger' : 'text-muted';
    const frio = _isLeadFrio(lead);
    const diasSemAtualizar = _diasSemAtualizacao(lead);
    const proposta = _getPropostaLead(lead.id);
    const lic = _getLic(lead);
    const licBadge = lic ? `
      <div style="background:#f0fdfa;border:1px solid #0f766e33;border-radius:6px;padding:4px 7px;margin:3px 0;font-size:10px;line-height:1.4">
        <div style="font-weight:700;color:#0f766e">${Utils.escHtml(lic.edital||'')}</div>
        <div style="color:#0f766e88">${Utils.escHtml(lic.orgao||'')}${lic.modalidade ? ' · '+lic.modalidade : ''}</div>
        ${_editalPrazoBadge(lic.dataEntrega)}
      </div>` : '';

    const propBadge = proposta
      ? `<div style="margin:3px 0;display:flex;align-items:center;gap:4px">
           <span style="font-size:10px;background:${Utils.PROP_STATUS[proposta.status]?.badge==='badge-green'?'#dcfce7':'#eff6ff'};color:${proposta.status==='aprovada'?'#16a34a':'#1d4ed8'};padding:1px 6px;border-radius:99px;font-weight:600">
             ${Utils.escHtml(proposta.numero||'Proposta')} · ${Utils.PROP_STATUS[proposta.status]?.label||proposta.status}
           </span>
         </div>`
      : (['proposta_elaboracao','proposta_enviada','negociacao'].includes(lead.status)
          ? `<div style="font-size:10px;color:var(--text-muted);margin:3px 0">Sem proposta vinculada</div>`
          : '');

    const sla = _slaBadge(lead);
    const scoreEl = _scoreBadge(lead);
    const valColor = (lead.valorEstimado||0) >= 20000 ? '#10b981' : (lead.valorEstimado||0) >= 5000 ? '#3b82f6' : '#94a3b8';
    const borderStyle = sla.borderColor ? `border-left:3px solid ${sla.borderColor}` : '';
    return `<div class="kanban-card ${frio ? 'lead-frio' : ''}" data-id="${lead.id}" ${Anexos.alvo('leads', lead.id)}
      style="--card-color:${color};${borderStyle}"
      ${_podeArrastar() ? `draggable="true" ondragstart="Pipeline.dragStart(event,'${lead.id}')" ondragend="Pipeline.dragEnd(event)"` : ''}>
      <div class="kc-name" style="display:flex;align-items:flex-start;justify-content:space-between;gap:4px">
        <span>${frio ? `<span title="Lead frio: ${diasSemAtualizar}d sem atualização" style="cursor:help"></span> ` : ''}${Utils.escHtml(lead.titulo || lead.empresa || "")}</span>
        ${scoreEl}
      </div>
      <div class="kc-empresa" style="display:flex;align-items:center;justify-content:space-between;gap:4px">
        <span>${Utils.escHtml(empresa)}</span>
        ${lead.origemLead ? _origemBadge(lead.origemLead) : ''}
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin:2px 0">
        <span style="font-size:12px;font-weight:700;color:${valColor}">${Utils.formatCurrency(lead.valorEstimado)}</span>
        ${sla.badge}
      </div>
      <!-- kc-valor removed — value shown above -->
      ${licBadge}
      ${propBadge}
      ${frio ? `<div style="font-size:10px;color:#f59e0b;margin-bottom:4px">${diasSemAtualizar}d sem atualização</div>` : ''}
      <div class="kc-footer">
        <span class="text-xs ${dateClass}">
          ${lead.dataProximaAcao ? '' + Utils.formatDate(lead.dataProximaAcao) : ''}
          ${alert}
        </span>
        <span class="text-xs text-muted">${Utils.escHtml(lead.responsavel || '')}</span>
      </div>
      <div class="kc-actions">
        <span class="kanban-move-btns">
          <button class="btn btn-xs btn-secondary" onclick="Pipeline.moverEtapa('${lead.id}',-1)" title="Etapa anterior">◀</button>
          <button class="btn btn-xs btn-secondary" onclick="Pipeline.moverEtapa('${lead.id}',1)" title="Próxima etapa">▶</button>
        </span>
        <button class="btn btn-xs btn-secondary" onclick="Pipeline.viewLead('${lead.id}')">Ver</button>
        ${proposta
          ? `<button class="btn btn-xs btn-secondary" onclick="Modal.close();Propostas.view('${proposta.id}')" title="Ver proposta">Proposta</button>`
          : (['proposta_elaboracao','proposta_enviada','negociacao'].includes(lead.status)
              ? `<button class="btn btn-xs btn-secondary" onclick="Propostas.propostaRapida('${lead.id}')" title="Proposta rápida por template de serviço" style="background:#7c3aed;color:#fff;border-color:#7c3aed">Proposta</button>`
              : '')}
        ${lead.status === 'fechado_ganho' ? `<button class="btn btn-xs btn-primary" onclick="Pipeline.abrirContratoLead('${lead.id}')" title="Preencher condições de pagamento, prazo e criar projeto" style="background:#059669;border-color:#059669;font-size:10px;padding:2px 6px">Contrato</button>` : ''}
        ${lead.contato ? `<button class="btn btn-xs btn-success" style="background:#25D366;border-color:#25D366" onclick="Utils.openWhatsApp('${Utils.escJs(lead.contato)}')" title="WhatsApp">WhatsApp</button>` : ''}
        ${frio ? `<button class="btn btn-xs btn-warning" onclick="Pipeline.criarFollowupAutomatico('${lead.id}')" title="Criar follow-up">Follow-up</button>` : ''}
        <button class="btn btn-xs btn-secondary" onclick="Pipeline.openForm('${lead.id}')">Editar</button>
        <button class="btn btn-xs btn-danger" onclick="Pipeline.deleteLead('${lead.id}')">Excluir</button>
      </div>
    </div>`;
  }

  function listaLeadsFrios() {
    const frios = DB.getAll('leads').filter(l => _isLeadFrio(l));
    if (!frios.length) { Toast.success('Nenhum lead frio no momento!'); return; }

    Modal.open({
      title: `Leads Frios — ${frios.length} leads`,
      size: 'modal-lg',
      body: `
        <div style="margin-bottom:12px;padding:10px;background:#fef3c7;border-radius:var(--radius);border-left:3px solid #f59e0b">
          <div class="text-sm">Leads sem atualização há <strong>${DIAS_FRIO}+ dias</strong>. Reative o contato para não perder o negócio.</div>
        </div>
        <table class="tbl">
          <thead><tr><th>Lead</th><th>Cliente</th><th>Valor</th><th>Etapa</th><th>Sem atualizar</th><th>Ações</th></tr></thead>
          <tbody>
            ${frios.map(l => {
              const stage = STAGES.find(s => s.key === l.status);
              const dias = _diasSemAtualizacao(l);
              return `<tr>
                <td class="font-bold text-sm">${Utils.escHtml(l.titulo)}</td>
                <td class="text-sm">${Utils.escHtml(Utils.getClientName(l.clienteId))}</td>
                <td class="text-sm font-bold">${Utils.formatCurrency(l.valorEstimado)}</td>
                <td><span style="font-size:11px;color:${stage?.color}">${stage?.label||l.status}</span></td>
                <td><span class="badge badge-yellow">${dias}d</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-primary" onclick="Modal.close();Pipeline.openForm('${l.id}')">Atualizar</button>
                    <button class="btn btn-xs btn-warning" onclick="Pipeline.criarFollowupAutomatico('${l.id}');this.disabled=true;this.textContent='Criado'">Follow-up</button>
                    ${l.contato ? `<button class="btn btn-xs btn-success" style="background:#25D366;border-color:#25D366" onclick="Utils.openWhatsApp('${Utils.escJs(l.contato)}')">WhatsApp</button>` : ''}
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      `,
      saveLabel: null,
    });
  }

  function initDragDrop() {
    // Handled via inline handlers
  }

  function dragStart(e, id) {
    dragId = id;
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => e.target.classList.add('dragging'), 0);
  }

  function dragEnd(e) {
    e.target.classList.remove('dragging');
    dragId = null;
  }

  function dragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drag-over');
  }

  function dragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
  }

  function drop(e, newStatus) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    if (!dragId) return;
    _aplicarMudancaEtapa(dragId, newStatus);
  }

  /* Lógica compartilhada de mudança de etapa (drag & drop E botões mobile)
     — garante que os gatilhos automáticos disparam nos dois caminhos */
  /* ====================================================
     PERDER E DECISAO, NAO AVANCO
     ====================================================
     Vinte negocios sairam do funil em 2026 e o sistema nao sabe dizer se
     foi preco, prazo ou concorrencia: o motivo era opcional e ninguem
     preenchia. Pior, a proposta vinculada continuava "aprovada", entao as
     14 propostas do ano estavam todas aprovadas enquanto 20 negocios
     tinham sido perdidos. A taxa de conversao do sistema dava 100%, e
     qualquer meta ou projecao em cima dela era ficcao.
     Agora fechar como perdido passa por uma caixa que pede o motivo e
     acerta a proposta junto. */
  const MOTIVOS_PERDA = ['Preço','Concorrência','Sem orçamento','Sem urgência','Sem resposta','Outro'];

  /* Propostas vivas presas a este negocio, pelos dois lados do vinculo. */
  function _propostasDoLead(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return [];
    return DB.getAll('propostas').filter(pr =>
      (pr.leadId === leadId || (lead.propostaId && pr.id === lead.propostaId)) &&
      !['recusada', 'reprovada', 'cancelada'].includes(pr.status));
  }

  function _recusarPropostasDoLead(leadId, motivo) {
    const alvo = _propostasDoLead(leadId);
    alvo.forEach(pr => DB.update('propostas', pr.id, {
      status: 'recusada',
      motivoPerda: motivo || pr.motivoPerda || '',
    }));
    return alvo.length;
  }

  function fecharPerdido(leadId) {
    const lead = DB.get('leads', leadId); if (!lead) return;
    const props = _propostasDoLead(leadId);
    Modal.open({
      title: 'Fechar como perdido',
      saveLabel: 'Confirmar perda',
      body: `
        <div class="text-sm text-muted mb-3">
          "${Utils.escHtml(Utils.truncate(lead.titulo || 'este negócio', 60))}" sai do funil.
          O motivo não é burocracia: é o que mostra, no fim do ano, o que te fez perder.
        </div>
        <div class="form-group">
          <label class="form-label">Motivo da perda *</label>
          <select class="form-control" id="fpMotivo">
            <option value="">— escolha —</option>
            ${MOTIVOS_PERDA.map(m => `<option value="${m}">${m}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Detalhe (opcional)</label>
          <input class="form-control" id="fpDetalhe" placeholder="Ex: ficou acima do concorrente no prazo de entrega">
        </div>
        ${props.length ? `
        <label style="display:flex;gap:9px;align-items:flex-start;padding:10px;background:var(--surface-2);border-radius:6px;cursor:pointer">
          <input type="checkbox" id="fpProposta" checked style="margin-top:3px;width:16px;height:16px">
          <span class="text-sm">Marcar ${props.length === 1 ? 'a proposta vinculada' : 'as ' + props.length + ' propostas vinculadas'} como recusada${props.length > 1 ? 's' : ''}
            <div class="text-xs text-muted mt-1">Sem isso a proposta continua aprovada e a taxa de conversão do sistema vira ficção.</div></span>
        </label>` : ''}
      `,
      saveCb: () => {
        const motivo = document.getElementById('fpMotivo').value;
        if (!motivo) {
          Toast.error('Escolha o motivo da perda');
          const sel = document.getElementById('fpMotivo');
          if (sel) { sel.style.borderColor = 'var(--danger)'; sel.focus(); }
          return;
        }
        const detalhe = document.getElementById('fpDetalhe').value.trim();
        const marcar = document.getElementById('fpProposta')?.checked;
        DB.update('leads', leadId, {
          status: 'fechado_perdido',
          motivoPerda: motivo,
          detalhePerda: detalhe,
          dataMudancaStatus: Utils.todayStr(),
        });
        const n = marcar ? _recusarPropostasDoLead(leadId, detalhe ? motivo + ': ' + detalhe : motivo) : 0;
        Modal.close();
        Toast.success('Negócio fechado como perdido' + (n ? ', ' + n + ' proposta(s) recusada(s)' : ''));
        render();
        App.updateNotifBadge();
      },
    });
  }

  function _aplicarMudancaEtapa(leadId, newStatus) {
    if (newStatus === 'fechado_perdido') { fecharPerdido(leadId); return; }
    const lead = DB.get('leads', leadId);
    const statusAnterior = lead?.status;
    const mudanca = { status: newStatus, dataMudancaStatus: Utils.todayStr() };
    // Ao ganhar sem valor fechado informado, herda o estimado — antes o negócio
    // ficava com valorFechado 0 e sumia da receita do Dashboard.
    if (['fechado_ganho','executado'].includes(newStatus) && !Number(lead?.valorFechado)) {
      mudanca.valorFechado = Number(lead?.valorEstimado) || 0;
    }
    DB.update('leads', leadId, mudanca);
    Toast.success('Lead movido para ' + (Utils.LEAD_STATUS[newStatus]?.label || newStatus));
    if (newStatus !== statusAnterior) {
      _autoAtividade(leadId, newStatus, lead?.titulo || '');
    }
    render();
    App.updateNotifBadge();

    // Hook: ao mover para Fechado/Ganho → garante o cliente e inicia contratação
    if (newStatus === 'fechado_ganho') {
      setTimeout(() => _garantirCliente(leadId, () => _promptContratacao(leadId)), 350);
    }
    // Hook: ao entrar em Proposta em Elaboração → sugere criar proposta
    if (newStatus === 'proposta_elaboracao') {
      setTimeout(() => _sugerirCriarProposta(leadId), 350);
    }
    // Hook: ao enviar proposta → cria sequência de follow-up automática
    if (newStatus === 'proposta_enviada') {
      setTimeout(() => _criarSequenciaFollowup(leadId), 500);
    }
  }

  /* Mover etapa pelos botões ◀ ▶ (touch não suporta drag & drop do browser).
     'fechado_perdido' fica fora da sequência — perder é decisão, não avanço. */
  const _ORDEM_MOVER = ['lead_identificado','primeiro_contato','qualificacao','proposta_elaboracao','proposta_enviada','negociacao','fechado_ganho','executado'];

  function moverEtapa(leadId, dir) {
    const lead = DB.get('leads', leadId); if (!lead) return;
    const idx = _ORDEM_MOVER.indexOf(lead.status);
    if (idx === -1) { Toast.warning('Edite o lead para alterar a etapa.'); return; }
    const novoIdx = idx + dir;
    if (novoIdx < 0 || novoIdx >= _ORDEM_MOVER.length) return;
    _aplicarMudancaEtapa(leadId, _ORDEM_MOVER[novoIdx]);
  }

  /* ---- Sequência automática de follow-up ao enviar proposta ---- */
  function _criarSequenciaFollowup(leadId) {
    const lead = DB.get('leads', leadId); if (!lead) return;
    const jaExiste = DB.getAll('atividades').some(a =>
      a.leadId === leadId && a.status === 'pendente' && a.titulo?.includes('Follow-up proposta')
    );
    if (jaExiste) return;
    const addDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return Utils.localDateStr(d); };
    const clienteNome = Utils.getClientName(lead.clienteId) || lead.empresa || lead.titulo || '';
    [
      { dias:3,  titulo:`Follow-up proposta — ${clienteNome}`, desc:'Confirmar recebimento e tirar dúvidas iniciais.' },
      { dias:7,  titulo:`Follow-up proposta +7d — ${clienteNome}`, desc:'Verificar análise da proposta, perguntar sobre dúvidas técnicas ou de valor.' },
      { dias:14, titulo:`Follow-up proposta +14d — ${clienteNome}`, desc:'Decisão: negociar, ajustar ou entender motivo da não aprovação.' },
    ].forEach(f => DB.create('atividades', {
      titulo: f.titulo, tipo:'ligacao', prioridade:'alta', status:'pendente',
      data: addDias(f.dias), hora:'09:00',
      responsavel: lead.responsavel||'', clienteId: lead.clienteId||'', leadId,
      descricao: f.desc,
    }));
    Toast.success('Sequência de follow-up criada: +3d, +7d e +14d', 4000);
  }

  function viewLead(id) {
    const lead = DB.get('leads', id);
    if (!lead) return;
    const client = DB.get('clientes', lead.clienteId);
    const stage = STAGES.find(s => s.key === lead.status);
    const servicos = (lead.servicoInteresse || []).join(', ');
    const dias = Utils.daysUntil(lead.dataProximaAcao);
    const diasLabel = dias == null ? '—' : dias < 0 ? `Atrasado ${Math.abs(dias)}d` : dias === 0 ? 'Hoje' : `Em ${dias} dias`;
    const frio = _isLeadFrio(lead);
    const prob = stage?.prob || 0;
    const receitaEsperada = (lead.valorEstimado || 0) * (prob / 100);

    Modal.open({
      title: lead.titulo,
      size: 'modal-lg',
      body: `
        ${frio ? `<div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:var(--radius);padding:10px;margin-bottom:16px">
          <strong>Lead frio!</strong> Sem atualização há ${_diasSemAtualizacao(lead)} dias. Reative o contato.
        </div>` : ''}
        <div class="detail-grid mb-4">
          <div class="detail-field"><div class="detail-label">Cliente</div><div class="detail-value">${Utils.escHtml(client?.nome || '—')}</div></div>
          <div class="detail-field"><div class="detail-label">Status</div><div class="detail-value">${Utils.leadBadge(lead.status)}</div></div>
          <div class="detail-field"><div class="detail-label">Valor Estimado</div><div class="detail-value font-bold text-primary">${Utils.formatCurrency(lead.valorEstimado)}</div></div>
          <div class="detail-field"><div class="detail-label">Valor Fechado</div><div class="detail-value">${Utils.formatCurrency(lead.valorFechado)}</div></div>
          <div class="detail-field"><div class="detail-label">Probabilidade</div><div class="detail-value"><span style="color:${stage?.color};font-weight:700">${prob}%</span> → <strong>${Utils.formatCurrency(receitaEsperada)}</strong> esperado</div></div>
          <div class="detail-field"><div class="detail-label">Origem</div><div class="detail-value">${_origemBadge(lead.origemLead) || Utils.escHtml(lead.origemLead || '—')}</div></div>
          <div class="detail-field"><div class="detail-label">Responsável</div><div class="detail-value">${Utils.escHtml(lead.responsavel || '—')}</div></div>
          <div class="detail-field"><div class="detail-label">Decisor</div><div class="detail-value">${Utils.escHtml(lead.decisor || '—')}</div></div>
          <div class="detail-field"><div class="detail-label">Segmento</div><div class="detail-value">${Utils.escHtml(lead.segmento || '—')}</div></div>
          <div class="detail-field"><div class="detail-label">Serviços</div><div class="detail-value">${Utils.escHtml(servicos || '—')}</div></div>
          <div class="detail-field"><div class="detail-label">Proposta Nº</div><div class="detail-value">${Utils.escHtml(lead.propostaNum || '—')}</div></div>
        </div>
        ${typeof Anexos !== 'undefined' ? `<div class="mb-4">${Anexos.botao('leads', lead.id, lead.titulo)}</div>` : ''}
        <!-- LICITAÇÃO -->
        ${(() => {
          const lic = _getLic(lead);
          if (!lic) return '';
          const diasEntrega = Utils.daysUntil(lic.dataEntrega);
          const prazoColor = diasEntrega == null ? '#94a3b8' : diasEntrega < 0 ? '#ef4444' : diasEntrega <= 3 ? '#f97316' : diasEntrega <= 7 ? '#f59e0b' : '#0f766e';
          const prazoLabel = diasEntrega == null ? '—' : diasEntrega < 0 ? `Prazo vencido há ${Math.abs(diasEntrega)} dias` : diasEntrega === 0 ? 'Vence HOJE' : `${diasEntrega} dias restantes`;
          const desconto = lic.valorOrgao && lic.lance ? Math.round((1 - lic.lance / lic.valorOrgao) * 100) : null;
          const resultColors = { 'Ganhou': '#10b981', 'Perdeu': '#ef4444', 'Cancelado': '#94a3b8', 'Suspenso': '#f59e0b', 'Em disputa': '#3b82f6' };
          return `<div style="background:#f0fdfa;border:1px solid #0f766e33;border-radius:var(--radius);padding:14px;margin-bottom:14px">
            <div style="font-weight:700;color:#0f766e;margin-bottom:10px;font-size:14px">Dados da Licitação</div>
            <div class="detail-grid">
              <div class="detail-field"><div class="detail-label">Edital / Processo</div><div class="detail-value font-bold">${Utils.escHtml(lic.edital||'—')}</div></div>
              <div class="detail-field"><div class="detail-label">Órgão Licitante</div><div class="detail-value">${Utils.escHtml(lic.orgao||'—')}</div></div>
              <div class="detail-field"><div class="detail-label">Modalidade</div><div class="detail-value">${Utils.escHtml(lic.modalidade||'—')}</div></div>
              ${lic.uasg ? `<div class="detail-field"><div class="detail-label">UASG</div><div class="detail-value">${Utils.escHtml(lic.uasg)}</div></div>` : ''}
              ${lic.dataEntrega ? `<div class="detail-field"><div class="detail-label">Prazo para Proposta</div><div class="detail-value" style="color:${prazoColor};font-weight:700">${Utils.formatDate(lic.dataEntrega)}<br><span class="text-xs">${prazoLabel}</span></div></div>` : ''}
              ${lic.valorOrgao ? `<div class="detail-field"><div class="detail-label">Valor Estimado Órgão</div><div class="detail-value">${Utils.formatCurrency(lic.valorOrgao)}</div></div>` : ''}
              ${lic.lance ? `<div class="detail-field"><div class="detail-label">Nosso Lance</div><div class="detail-value font-bold text-primary">${Utils.formatCurrency(lic.lance)}${desconto !== null ? `<span class="text-xs text-muted ml-1">(${desconto}% abaixo do teto)</span>` : ''}</div></div>` : ''}
              ${lic.resultado ? `<div class="detail-field"><div class="detail-label">Resultado</div><div class="detail-value font-bold" style="color:${resultColors[lic.resultado]||'#64748b'}">${lic.resultado}</div></div>` : ''}
            </div>
            ${lic.link ? `<div class="mt-2"><a href="${Utils.escHtml(lic.link)}" target="_blank" class="btn btn-xs btn-secondary">Abrir Edital</a></div>` : ''}
          </div>`;
        })()}
        <div class="detail-field mb-3" style="background:var(--warning-bg);padding:12px;border-radius:var(--radius);border-left:3px solid var(--warning)">
          <div class="detail-label">Próxima Ação</div>
          <div class="detail-value">${Utils.escHtml(lead.proximaAcao || '—')}</div>
          <div class="text-xs text-muted mt-1">${Utils.formatDate(lead.dataProximaAcao)} · ${diasLabel}</div>
        </div>
        ${lead.observacoes ? `<div class="detail-field"><div class="detail-label">Observações</div><div class="detail-value" style="white-space:pre-wrap">${Utils.escHtml(lead.observacoes)}</div></div>` : ''}
        ${lead.motivoPerda ? `<div class="detail-field mt-2"><div class="detail-label">Motivo de Perda</div><div class="detail-value text-danger">${Utils.escHtml(lead.motivoPerda)}</div></div>` : ''}
        <!-- PROPOSTA VINCULADA -->
        ${(() => {
          const prop = _getPropostaLead(lead.id);
          if (prop) {
            return `<div style="background:var(--bg);border-radius:var(--radius);padding:12px;margin:12px 0;border-left:3px solid var(--primary)">
              <div class="text-xs text-muted mb-1">Proposta Vinculada</div>
              <div class="flex items-center justify-between">
                <div>
                  <div class="font-bold text-sm">${Utils.escHtml(prop.numero||'—')} · ${Utils.escHtml(prop.titulo)}</div>
                  <div class="text-xs text-muted">${Utils.formatCurrency(prop.valor)} · ${Utils.PROP_STATUS[prop.status]?.label||prop.status}</div>
                </div>
                <div class="flex gap-2">
                  <button class="btn btn-xs btn-secondary" onclick="Modal.close();Propostas.view('${prop.id}')">Ver</button>
                  <button class="btn btn-xs btn-secondary" onclick="Modal.close();Propostas.openForm('${prop.id}')">Editar</button>
                  ${prop.status !== 'aprovada' ? `<button class="btn btn-xs btn-primary" onclick="Modal.close();Propostas.changeStatus('${prop.id}','aprovada')">Fechar</button>` : ''}
                </div>
              </div>
            </div>`;
          } else if (['proposta_elaboracao','proposta_enviada','negociacao'].includes(lead.status)) {
            return `<div style="background:#fef9c3;border-radius:var(--radius);padding:10px 14px;margin:12px 0;font-size:13px;color:#854d0e">
              Nenhuma proposta vinculada a este lead.
              <button class="btn btn-xs btn-secondary" style="margin-left:8px" onclick="Modal.close();Pipeline.criarPropostaLead('${lead.id}')">+ Criar Proposta</button>
            </div>`;
          }
          return '';
        })()}

        <!-- SCORE DETALHADO -->
        ${(() => {
          const { score, detalhes } = calcLeadScore(lead);
          const scoreCor = score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#94a3b8';
          const scoreIcon = score >= 70 ? '' : score >= 40 ? '' : '';
          return `<div style="background:var(--bg);border-radius:var(--radius);padding:12px;margin-top:12px;border-left:3px solid ${scoreCor}">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
              <div class="font-bold text-sm">${scoreIcon} Score do Lead</div>
              <div style="font-size:22px;font-weight:800;color:${scoreCor}">${score}<span style="font-size:13px">/100</span></div>
            </div>
            <div style="height:6px;background:var(--border);border-radius:99px;margin-bottom:8px">
              <div style="width:${score}%;height:100%;background:${scoreCor};border-radius:99px"></div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:4px">${detalhes.map(d => `<span style="font-size:10px;background:var(--surface-2);padding:2px 6px;border-radius:99px;color:var(--text-muted)">${Utils.escHtml(d)}</span>`).join('')}</div>
          </div>`;
        })()}

        <!-- MODELOS DE E-MAIL -->
        ${(() => {
          const clienteNome = Utils.getClientName(lead.clienteId) || '';
          const tmplFn = _EMAIL_TEMPLATES[lead.status] || _EMAIL_TEMPLATES.followup;
          const texto = tmplFn(lead, clienteNome);
          const textEsc = Utils.escHtml(texto);
          const wppText = encodeURIComponent(texto);
          const telefone = lead.contato || '';
          return `<div style="background:var(--bg);border-radius:var(--radius);padding:12px;margin-top:12px">
            <div class="font-bold text-sm mb-2">Modelo de E-mail / Mensagem</div>
            <div id="emailTemplate_${lead.id}" style="background:var(--surface);border:1px solid var(--border);border-radius:6px;padding:10px;font-size:12px;white-space:pre-wrap;max-height:140px;overflow-y:auto;color:var(--text)">${textEsc}</div>
            <div style="display:flex;gap:8px;margin-top:8px">
              <button class="btn btn-xs btn-secondary" onclick="navigator.clipboard.writeText(document.getElementById('emailTemplate_${lead.id}').textContent).then(()=>Toast.success('Copiado!'))">Copiar</button>
              ${telefone ? `<button class="btn btn-xs btn-success" style="background:#25D366;border-color:#25D366;color:#fff" onclick="window.open('https://wa.me/55${encodeURIComponent(telefone.replace(/\D/g,''))}?text=${wppText}','_blank')">WhatsApp</button>` : ''}
              <button class="btn btn-xs btn-secondary" onclick="Pipeline.showEmailTemplates('${lead.id}')">Ver todos modelos</button>
            </div>
          </div>`;
        })()}

        <!-- HISTÓRICO DO REGISTRO -->
        ${(() => {
          const logs = (DB.getAuditLog ? DB.getAuditLog() : []).filter(l => l.recordId === lead.id);
          if (!logs.length) return `<div style="margin-top:12px"><div class="font-bold text-sm mb-1">Histórico</div><div class="text-xs text-muted">Nenhuma alteração registrada ainda.</div></div>`;
          return `<div style="background:var(--bg);border-radius:var(--radius);padding:12px;margin-top:12px">
            <div class="font-bold text-sm mb-2">Histórico de Alterações</div>
            <div style="max-height:120px;overflow-y:auto">
              ${logs.slice(-10).reverse().map(l => `<div style="font-size:11px;padding:4px 0;border-bottom:1px solid var(--border);display:flex;gap:8px">
                <span style="color:var(--text-muted);white-space:nowrap">${Utils.formatDate(l.ts?.split('T')[0]||'')}</span>
                <span>${Utils.escHtml(l.action||'')}: ${Utils.escHtml(l.field||'')} ${l.from !== undefined ? `<em>${Utils.escHtml(String(l.from||''))}</em> → <strong>${Utils.escHtml(String(l.to||''))}</strong>` : ''}</span>
              </div>`).join('')}
            </div>
          </div>`;
        })()}

        <div class="mt-4 flex gap-2" style="flex-wrap:wrap">
          ${lead.status === 'fechado_ganho' ? `<button class="btn btn-success btn-sm" onclick="Modal.close();Pipeline.abrirContratoLead('${id}')">Fechar Contrato</button>` : ''}
          ${['proposta_elaboracao','proposta_enviada','negociacao'].includes(lead.status) && !_getPropostaLead(lead.id) ? `<button class="btn btn-secondary btn-sm" onclick="Modal.close();Pipeline.criarPropostaLead('${id}')">Criar Proposta</button>` : ''}
          ${frio ? `<button class="btn btn-warning btn-sm" onclick="Pipeline.criarFollowupAutomatico('${lead.id}');Modal.close()">Criar Follow-up</button>` : ''}
          ${lead.contato ? `<button class="btn btn-sm" style="background:#25D366;border-color:#25D366;color:#fff" onclick="Utils.openWhatsApp('${Utils.escJs(lead.contato)}','Olá ${Utils.escJs(lead.decisor||'')}! Sou da Bikows Engenharia. Gostaria de falar sobre ${Utils.escJs(lead.titulo)}.')">WhatsApp</button>` : ''}
          <button class="btn btn-primary btn-sm" onclick="Modal.close();Pipeline.openForm('${id}')">Editar</button>
          <button class="btn btn-ghost btn-sm" onclick="Modal.close()">Fechar</button>
        </div>
      `,
    });
  }

  /* Mostrar todos os modelos de e-mail para o lead */
  function showEmailTemplates(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const clienteNome = Utils.getClientName(lead.clienteId) || '';
    const etapas = [
      { key: 'lead_identificado', label: 'Lead Identificado' },
      { key: 'primeiro_contato', label: 'Primeiro Contato' },
      { key: 'qualificacao', label: 'Qualificação' },
      { key: 'proposta_elaboracao', label: 'Proposta em Elaboração' },
      { key: 'proposta_enviada', label: 'Proposta Enviada' },
      { key: 'negociacao', label: 'Negociação' },
      { key: 'followup', label: 'Follow-up Genérico' },
    ];
    let activeKey = lead.status;
    if (!_EMAIL_TEMPLATES[activeKey]) activeKey = 'followup';

    Modal.open({
      title: 'Modelos de E-mail / Mensagem',
      size: 'modal-lg',
      body: `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${etapas.map(e => `<button class="btn btn-xs ${e.key===activeKey?'btn-primary':'btn-secondary'}" onclick="Pipeline._selectEmailTemplate('${leadId}','${e.key}','${Utils.escHtml(clienteNome)}')" id="etmpl_btn_${e.key}">${e.label}</button>`).join('')}
        </div>
        <div id="etmpl_text" style="background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:14px;font-size:13px;white-space:pre-wrap;min-height:150px;color:var(--text)">${Utils.escHtml((_EMAIL_TEMPLATES[activeKey]||_EMAIL_TEMPLATES.followup)(lead, clienteNome))}</div>
        <div style="display:flex;gap:8px;margin-top:10px">
          <button class="btn btn-secondary" onclick="navigator.clipboard.writeText(document.getElementById('etmpl_text').textContent).then(()=>Toast.success('Copiado!'))">Copiar</button>
          ${lead.contato ? `<button class="btn btn-success" style="background:#25D366;border-color:#25D366;color:#fff" onclick="window.open('https://wa.me/55'+document.getElementById('etmpl_text').textContent.replace(/\\D/g,'').slice(-11)+'?text='+encodeURIComponent(document.getElementById('etmpl_text').textContent),'_blank')">WhatsApp</button>` : ''}
        </div>
      `,
      saveLabel: null,
    });
  }

  function _selectEmailTemplate(leadId, key, clienteNome) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const fn = _EMAIL_TEMPLATES[key] || _EMAIL_TEMPLATES.followup;
    const texto = fn(lead, clienteNome);
    const el = document.getElementById('etmpl_text');
    if (el) el.textContent = texto;
    document.querySelectorAll('[id^="etmpl_btn_"]').forEach(b => b.classList.replace('btn-primary','btn-secondary'));
    const btn = document.getElementById(`etmpl_btn_${key}`);
    if (btn) { btn.classList.replace('btn-secondary','btn-primary'); }
  }

  /* ====================================================
     INTEGRAÇÃO PROPOSTA ↔ PIPELINE
     ==================================================== */

  // Encontra proposta vinculada ao lead (por leadId na proposta ou propostaId no lead)
  function _getPropostaLead(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return null;
    return DB.getAll('propostas').find(p =>
      p.leadId === leadId || (lead.propostaId && p.id === lead.propostaId)
    ) || null;
  }

  // Cria proposta a partir do lead e vincula os dois
  // silencioso=true → não abre o formulário (usado na auto-criação ao entrar na coluna)
  function criarPropostaLead(leadId, silencioso = false) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const nextNum = Propostas.nextNumeroProposta(); // gerador centralizado com piso histórico
    const proposta = DB.create('propostas', {
      numero: nextNum,
      titulo: lead.titulo,
      clienteId: lead.clienteId,
      responsavel: lead.responsavel,
      valor: lead.valorEstimado || 0,
      status: 'elaboracao',
      leadId,
      itens: [],
      versoes: [],
    });
    // Vincula no lead
    DB.update('leads', leadId, { propostaId: proposta.id, propostaNum: proposta.numero });
    render();
    if (!silencioso) {
      Toast.success(`Proposta ${proposta.numero} criada e vinculada ao lead!`);
      setTimeout(() => Propostas.openForm(proposta.id), 300);
    }
    return proposta;
  }

  // Abre o fluxo completo de fechamento de contrato para um lead
  function abrirContratoLead(leadId) {
    const proposta = _getPropostaLead(leadId);
    if (proposta) {
      // Já tem proposta → usa o fluxo de fechamento dela
      Propostas.abrirFluxoContratacao(proposta.id);
    } else {
      // Sem proposta → cria uma rascunho e já abre o fechamento
      const lead = DB.get('leads', leadId);
      if (!lead) return;
      Modal.open({
        title: 'Fechar Contrato',
        size: 'modal-sm',
        body: `
          <p class="text-sm mb-3">Este lead não tem proposta vinculada.</p>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button class="btn btn-primary" onclick="Modal.close();Pipeline.criarPropostaLead('${leadId}')">
              Criar proposta primeiro e depois fechar
            </button>
            <button class="btn btn-secondary" onclick="Modal.close();Pipeline._fecharSemProposta('${leadId}')">
              Fechar contrato diretamente (sem proposta)
            </button>
          </div>
        `,
        saveLabel: null,
        cancelLabel: 'Cancelar',
      });
    }
  }

  // Fecha contrato direto (sem proposta prévia) — cria uma rascunho internamente
  function _fecharSemProposta(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const nextNum = 'BIK-' + new Date().getFullYear() + '-CTR-' + String(DB.getAll('propostas').length + 1).padStart(3,'0');
    const proposta = DB.create('propostas', {
      numero: nextNum,
      titulo: lead.titulo,
      clienteId: lead.clienteId,
      responsavel: lead.responsavel,
      valor: lead.valorFechado || lead.valorEstimado || 0,
      status: 'elaboracao',
      leadId,
      itens: [],
      versoes: [],
    });
    DB.update('leads', leadId, { propostaId: proposta.id, propostaNum: proposta.numero });
    Propostas.abrirFluxoContratacao(proposta.id);
  }

  // Prompt ao arrastar lead para "Fechado/Ganho"
  /* Negócio ganho sem cliente vinculado é o buraco que mata a recorrência:
     sem ficha, não há parque de equipamentos, não há próxima inspeção e não
     há renovação. Medido em 07/11/2026: 3 negócios ganhos ou executados não
     tinham cliente na base, e nenhum lead trazia o nome da empresa preenchido,
     então não dá para criar sozinho sem inventar dado. Aqui o sistema pergunta
     uma vez, no momento em que a informação importa, e segue o fluxo. */
  function _garantirCliente(leadId, depois) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    if (lead.clienteId && DB.get('clientes', lead.clienteId)) { depois?.(); return; }

    const clientes = DB.getAll('clientes').filter(c => c.ativo !== false)
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const cfg = DB.getConfig();
    const sugestao = lead.empresa || '';

    Modal.open({
      title: 'Qual é o cliente deste negócio?',
      body: `
        <div style="background:var(--warning-light);border:1px solid var(--warning-border);border-radius:var(--radius);padding:11px;margin-bottom:14px;font-size:12.5px;color:var(--warning)">
          Negócio ganho sem cliente na base não gera ficha, nem parque de equipamentos,
          nem renovação de inspeção depois. Por isso o sistema pede agora.
        </div>
        <div class="form-group">
          <label class="form-label">Cliente já cadastrado</label>
          <select class="form-control" id="gcExistente" onchange="document.getElementById('gcNovoBloco').style.display=this.value?'none':''">
            <option value="">— cadastrar um novo —</option>
            ${clientes.map(c => `<option value="${c.id}">${Utils.escHtml(c.nome)}</option>`).join('')}
          </select>
        </div>
        <div id="gcNovoBloco">
          <div class="form-row">
            <div class="form-group" style="flex:2">
              <label class="form-label">Nome da empresa *</label>
              <input class="form-control" id="gcNome" value="${Utils.escHtml(sugestao)}" placeholder="Razão social ou nome fantasia">
            </div>
            <div class="form-group">
              <label class="form-label">Segmento</label>
              <select class="form-control" id="gcSegmento">
                <option value="">—</option>
                ${(cfg.segmentos || []).map(s => `<option value="${Utils.escHtml(s)}" ${lead.segmento === s ? 'selected' : ''}>${Utils.escHtml(s)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label class="form-label">CNPJ</label><input class="form-control" id="gcCnpj" placeholder="00.000.000/0000-00"></div>
            <div class="form-group"><label class="form-label">Telefone</label><input class="form-control" id="gcTelefone" value="${Utils.escHtml(lead.contato || '')}"></div>
          </div>
        </div>`,
      saveLabel: 'Vincular e continuar',
      saveCb: () => {
        const existente = document.getElementById('gcExistente')?.value || '';
        let clienteId = existente;
        if (!clienteId) {
          const nome = document.getElementById('gcNome')?.value?.trim();
          if (!nome) { Toast.error('Informe o nome da empresa ou escolha um cliente da lista.'); return; }
          const jaTem = DB.getAll('clientes').find(c => (c.nome || '').toLowerCase() === nome.toLowerCase());
          if (jaTem) {
            clienteId = jaTem.id;
          } else {
            clienteId = DB.create('clientes', {
              nome,
              segmento: document.getElementById('gcSegmento')?.value || lead.segmento || '',
              cnpj: document.getElementById('gcCnpj')?.value?.trim() || '',
              telefone: document.getElementById('gcTelefone')?.value?.trim() || '',
              origem: 'Convertido do funil',
              ativo: true,
            }).id;
            Toast.success('Cliente cadastrado a partir do negócio ganho.');
          }
        }
        DB.update('leads', leadId, { clienteId });
        Modal.close();
        render();
        if (typeof App !== 'undefined') App.refreshIfNeeded('clientes');
        setTimeout(() => depois?.(), 250);
      },
    });
  }

  function _promptContratacao(leadId) {
    const lead = DB.get('leads', leadId);
    const proposta = _getPropostaLead(leadId);
    const propInfo = proposta
      ? `Proposta vinculada: <strong>${Utils.escHtml(proposta.numero)} · ${Utils.formatCurrency(proposta.valor)}</strong>`
      : 'Nenhuma proposta vinculada ainda.';

    Modal.open({
      title: 'Negócio Ganho! Iniciar Contratação?',
      size: 'modal-sm',
      body: `
        <div style="text-align:center;padding:10px 0 16px">
          <div style="font-size:40px;margin-bottom:8px"></div>
          <div class="font-bold" style="font-size:16px">${Utils.escHtml(lead?.titulo||'')}</div>
          <div class="text-sm text-muted mt-1">${propInfo}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-primary" onclick="Modal.close();Pipeline.abrirContratoLead('${leadId}')">
            Abrir fluxo de contratação
          </button>
          <button class="btn btn-secondary" onclick="Modal.close()">
            Fazer depois
          </button>
        </div>
      `,
      saveLabel: null,
      cancelLabel: null,
    });
  }

  // Ao entrar em "Proposta em Elaboração": cria stub automaticamente e notifica com o número
  function _sugerirCriarProposta(leadId) {
    const propostaExistente = _getPropostaLead(leadId);
    if (propostaExistente) {
      // Já tem proposta — apenas informa
      Toast.show(
        `Proposta <strong>${Utils.escHtml(propostaExistente.numero||'')}</strong> já vinculada a este lead.`,
        4000
      );
      return;
    }
    const lead = DB.get('leads', leadId);
    // Cria stub silenciosamente (não abre form ainda)
    const proposta = criarPropostaLead(leadId, true);
    if (!proposta) return;
    // Toast com o número reservado + link para abrir e preencher
    Toast.success(
      `Número <strong>${Utils.escHtml(proposta.numero)}</strong> reservado para ` +
      `"<strong>${Utils.escHtml(lead?.titulo||'')}</strong>". ` +
      `<a href="#" onclick="Propostas.openForm('${proposta.id}');return false;" style="color:#fff;text-decoration:underline;font-weight:600">` +
      `Preencher proposta →</a>`,
      9000
    );
  }

  function criarProjeto(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const cfg = DB.getConfig();
    // "quantidade + 1" repetia código quando um projeto era excluído
    const codigo = Utils.proximoNumero(Utils.SERIE_PROJETO(), Utils.FONTES_PRJ, 3);
    const respOpts = cfg.responsaveis.map(r => `<option value="${Utils.escHtml(r)}" ${lead.responsavel===r?'selected':''}>${Utils.escHtml(r)}</option>`).join('');
    Modal.open({
      title: 'Criar Projeto a partir do Lead',
      size: 'modal-lg',
      body: `
        <div style="background:var(--primary-light);padding:12px;border-radius:var(--radius);margin-bottom:16px;border-left:3px solid var(--primary)">
          <div class="text-xs text-muted">Lead de origem</div>
          <div class="font-bold">${Utils.escHtml(lead.titulo)}</div>
          <div class="text-sm text-muted">${Utils.escHtml(Utils.getClientName(lead.clienteId))} · ${Utils.formatCurrency(lead.valorFechado||lead.valorEstimado)}</div>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label class="form-label">Título do Projeto *</label>
            <input class="form-control" id="cpTitulo" value="${Utils.escHtml(lead.titulo)}">
          </div>
          <div class="form-group">
            <label class="form-label">Código</label>
            <input class="form-control" id="cpCodigo" value="${codigo}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Valor (R$) *</label>
            <input class="form-control" id="cpValor" type="text" inputmode="decimal" value="${Utils.moneyToInput(lead.valorFechado||lead.valorEstimado)}">
          </div>
          <div class="form-group">
            <label class="form-label">Data de Início</label>
            <input class="form-control" id="cpInicio" type="date" value="${Utils.todayStr()}">
          </div>
          <div class="form-group">
            <label class="form-label">Prazo</label>
            <input class="form-control" id="cpPrazo" type="date">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Responsável</label>
          <select class="form-control" id="cpResp"><option value="">—</option>${respOpts}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Observações</label>
          <textarea class="form-control" id="cpObs" rows="2">${Utils.escHtml(lead.observacoes||'')}</textarea>
        </div>`,
      saveCb: () => {
        const titulo = document.getElementById('cpTitulo').value.trim();
        const valor = Utils.parseMoney(document.getElementById('cpValor').value);
        if (!titulo) { Toast.error('Título obrigatório'); return; }
        const os = Utils.proximoNumero(`OS-${new Date().getFullYear()}-`, [['projetos', 'ordemServico']], 5);
        const novo = DB.create('projetos', {
          titulo, valor,
          codigo: document.getElementById('cpCodigo').value,
          ordemServico: os,
          clienteId: lead.clienteId,
          responsavel: document.getElementById('cpResp').value,
          dataInicio: document.getElementById('cpInicio').value,
          prazo: document.getElementById('cpPrazo').value,
          status: 'planejado',
          nfEmitida: false, pagamentoRecebido: false,
          etapas: [],
          observacoes: document.getElementById('cpObs').value,
          leadOrigemId: leadId,
        });
        DB.update('leads', leadId, { projetoId: novo.id });
        Toast.success(`Projeto criado! OS: ${os}`);
        Modal.close();
        App.navigate('projetos');
      },
    });
  }

  function criarRecebivel(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;

    // Evitar duplicação: um recebível por lead
    const jaExiste = DB.getAll('recebiveis').find(r => r.leadId === leadId);
    if (jaExiste) {
      Toast.warning('Este lead já tem recebível criado — veja em Financeiro → Contas a Receber.');
      return;
    }

    const valorSugerido = lead.valorFechado || lead.valorEstimado || 0;
    const d30 = new Date(); d30.setDate(d30.getDate() + 30);

    Modal.open({
      title: `Gerar Financeiro — ${Utils.escHtml(Utils.truncate(lead.titulo || '', 40))}`,
      body: `
        <p class="text-sm text-muted mb-3">Cria o recebível com as parcelas no Financeiro, vinculado ao cliente.</p>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Valor Total (R$) *</label>
            <input class="form-control" id="grValor" type="text" inputmode="decimal" value="${Utils.moneyToInput(valorSugerido)}" placeholder="0,00"></div>
          <div class="form-group"><label class="form-label">Nº de Parcelas</label>
            <select class="form-control" id="grParcelas">${[1,2,3,4,5,6,8,10,12].map(n=>`<option value="${n}">${n}x</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">1º Vencimento *</label>
            <input class="form-control" id="grVenc" type="date" value="${Utils.localDateStr(d30)}"></div>
        </div>
        <div class="text-xs text-muted">As parcelas seguintes vencem de 30 em 30 dias (mensal). Você pode ajustar depois em Financeiro → Contas a Receber.</div>
      `,
      saveLabel: 'Criar Recebível',
      saveCb: () => {
        const valor = Utils.parseMoney(document.getElementById('grValor').value);
        if (!valor) { Toast.error('Valor inválido — use o formato 1500,00'); return; }
        const nParc = Number(document.getElementById('grParcelas').value) || 1;
        const venc1 = document.getElementById('grVenc').value;
        if (!venc1) { Toast.error('Informe o primeiro vencimento'); return; }

        const parcelas = [];
        const base = Math.floor((valor / nParc) * 100) / 100;
        let acumulado = 0;
        for (let i = 0; i < nParc; i++) {
          /* 1o vencimento em 31/01 com setMonth cru dava 31/01, 03/03 e
             31/03: duas parcelas em marco e fevereiro vazio. */
          const dt = Utils.addMonths(venc1, i);
          const v = i === nParc - 1 ? Math.round((valor - acumulado) * 100) / 100 : base;
          acumulado += v;
          parcelas.push({ id: Date.now().toString(36) + i, valor: v, vencimento: Utils.localDateStr(dt), status: 'a_vencer', dataPagamento: null, nfNumero: '' });
        }

        DB.create('recebiveis', {
          clienteId: lead.clienteId, leadId,
          descricao: lead.titulo, valorTotal: valor,
          origem: 'pipeline', parcelas,
        });
        DB.update('leads', leadId, { valorFechado: valor });
        Modal.close();
        Toast.success(`Recebível criado: ${nParc}x — 1ª parcela em ${Utils.formatDate(venc1)}`);
      },
    });
  }

  function openForm(id = null, defaultStatus = 'lead_identificado') {
    const cfg = DB.getConfig();
    const clientes = DB.getAll('clientes').filter(c => c.ativo !== false);
    const lead = id ? DB.get('leads', id) : null;
    const st = lead ? lead.status : defaultStatus;

    const clientOptions = clientes.map(c => `<option value="${c.id}" ${lead?.clienteId === c.id ? 'selected' : ''}>${Utils.escHtml(c.nome)}</option>`).join('');
    const stageOptions = STAGES.map(s => `<option value="${s.key}" ${st === s.key ? 'selected' : ''}>${s.label} (${s.prob}%)</option>`).join('');
    const respOptions = cfg.responsaveis.map(r => `<option value="${Utils.escHtml(r)}" ${lead?.responsavel === r ? 'selected' : ''}>${Utils.escHtml(r)}</option>`).join('');
    const servicosOptions = cfg.servicos.map(s => {
      const sel = (lead?.servicoInteresse || []).includes(s) ? 'selected' : '';
      return `<option value="${s}" ${sel}>${s}</option>`;
    }).join('');
    const origens = [
      '','Tráfego Pago','Indicação','Recorrência',
      'Prospecção Ativa','Site / SEO','LinkedIn','Evento / Feira',
      'Parceria','Outro'
    ];
    const motivos = MOTIVOS_PERDA;

    Modal.open({
      title: id ? 'Editar Lead' : 'Novo Lead',
      size: 'modal-lg',
      body: `
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label class="form-label">Título / Oportunidade *</label>
            <input class="form-control" id="fTitulo" value="${Utils.escHtml(lead?.titulo||'')}" placeholder="Ex: Adequação NR-12 Linha de Produção">
          </div>
          <div class="form-group">
            <label class="form-label">Status / Etapa</label>
            <select class="form-control" id="fStatus">${stageOptions}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label class="form-label">Cliente</label>
            <select class="form-control" id="fCliente"><option value="">Selecionar cliente</option>${clientOptions}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Segmento</label>
            <select class="form-control" id="fSegmento">
              ${cfg.segmentos.map(s => `<option value="${Utils.escHtml(s)}" ${lead?.segmento === s ? 'selected' : ''}>${Utils.escHtml(s)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Valor Estimado (R$)</label>
            <input class="form-control" id="fValor" type="text" inputmode="decimal" value="${Utils.moneyToInput(lead?.valorEstimado)}" placeholder="0">
          </div>
          <div class="form-group">
            <label class="form-label">Valor Fechado (R$)</label>
            <input class="form-control" id="fValorFechado" type="text" inputmode="decimal" value="${Utils.moneyToInput(lead?.valorFechado)}" placeholder="0">
          </div>
          <div class="form-group">
            <label class="form-label">Responsável</label>
            <select class="form-control" id="fResponsavel"><option value="">—</option>${respOptions}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Origem do Lead </label>
            <select class="form-control" id="fOrigem" onchange="Pipeline._previewOrigem(this)">
              ${origens.map(o => `<option value="${o}" ${lead?.origemLead===o?'selected':''}>${_origemIcon(o)} ${o||'— Selecionar —'}</option>`).join('')}
            </select>
            <div id="fOrigemPreview" style="margin-top:4px;min-height:20px">${_origemBadge(lead?.origemLead||'')}</div>
          </div>
          <div class="form-group" style="flex:2">
            <label class="form-label">Decisor</label>
            <input class="form-control" id="fDecisor" value="${Utils.escHtml(lead?.decisor||'')}" placeholder="Nome e cargo do decisor">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label class="form-label">Próxima Ação *</label>
            <input class="form-control" id="fProximaAcao" value="${Utils.escHtml(lead?.proximaAcao||'')}" placeholder="O que fazer?">
          </div>
          <div class="form-group">
            <label class="form-label">Data da Próxima Ação *</label>
            <input class="form-control" id="fDataAcao" type="date" value="${lead?.dataProximaAcao||''}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Telefone / WhatsApp do Contato </label>
          <input class="form-control" id="fContato" value="${Utils.escHtml(lead?.contato||'')}" placeholder="(XX) XXXXX-XXXX" oninput="Utils.autoFormatPhone(this)">
        </div>
        ${Utils.maisDetalhes(`
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Proposta Vinculada</label>
            ${(() => {
              const props = DB.getAll('propostas').filter(p => !p.clienteId || p.clienteId === (lead?.clienteId||''));
              const opts = props.map(p => `<option value="${p.id}" ${(lead?.propostaId===p.id)?'selected':''}>${Utils.escHtml(p.numero||'—')} · ${Utils.escHtml(p.titulo)} (${Utils.PROP_STATUS[p.status]?.label||p.status})</option>`).join('');
              return `<select class="form-control" id="fPropostaId">
                <option value="">— Nenhuma / Criar depois</option>
                ${opts}
              </select>
              <input type="hidden" id="fPropostaNum" value="${Utils.escHtml(lead?.propostaNum||'')}">`;
            })()}
          </div>
          <div class="form-group">
            <label class="form-label">Motivo de Perda</label>
            <select class="form-control" id="fMotivo">
              <option value="">—</option>
              ${motivos.map(m => `<option value="${m}" ${lead?.motivoPerda===m?'selected':''}>${m}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Serviços de Interesse</label>
          <select class="form-control" id="fServicos" multiple style="height:80px">${servicosOptions}</select>
          <div class="text-xs text-muted mt-1">Segure Ctrl para selecionar múltiplos</div>
        </div>
        <div class="form-group">
          <label class="form-label">Comissão do Responsável (%)</label>
          <input class="form-control" id="fComissaoPerc" type="number" min="0" max="100" step="0.5" value="${lead?.comissaoPerc||5}" placeholder="5">
          <div class="text-xs text-muted mt-1">Padrão: 5%. Usado no relatório de comissões.</div>
        </div>
        <div class="form-group">
          <label class="form-label">Observações</label>
          <textarea class="form-control" id="fObs" rows="3">${Utils.escHtml(lead?.observacoes||'')}</textarea>
        </div>
        `, 'Mais detalhes: proposta vinculada, motivo de perda, serviços, comissão e observações')}

        <!-- SEÇÃO CAMPANHA GOOGLE ADS (exibida só quando origem = Tráfego Pago) -->
        <div id="campanhaTrafegoSection" style="display:${lead?.origemLead==='Tráfego Pago'?'block':'none'};background:var(--teal-light);border:1px solid #99f6e4;border-radius:var(--radius);padding:14px;margin-top:8px">
          <div class="form-label" style="color:#0d9488;margin-bottom:8px">GOOGLE ADS — Campanha</div>
          <div class="form-group">
            <label class="form-label">Campanha vinculada</label>
            <select class="form-control" id="fCampanhaId">
              <option value="">— Selecionar campanha —</option>
              ${DB.getAll('trafego_campanhas').filter(c => c.status !== 'encerrada').map(c =>
                `<option value="${c.id}" ${lead?.campanhaId===c.id?'selected':''}>${Utils.escHtml(c.nome)} · ${Utils.escHtml(c.plataforma || 'Google Ads')}</option>`
              ).join('')}
            </select>
            <span class="form-hint">Vincule este lead a uma campanha para acompanhar o ROI</span>
          </div>
        </div>

        <!-- SEÇÃO LICITAÇÃO (exibida só quando origem = Licitação Pública) -->
        <div id="licitacaoSection" style="display:${lead?.origemLead==='Licitação Pública'?'block':'none'}">
          <div style="background:#f0fdfa;border:1px solid #0f766e44;border-radius:var(--radius);padding:14px;margin-top:4px">
            <div style="font-weight:700;font-size:14px;color:#0f766e;margin-bottom:12px">Dados da Licitação</div>
            <div class="form-row">
              <div class="form-group" style="flex:2">
                <label class="form-label">Nº do Edital / Processo *</label>
                <input class="form-control" id="fLicEdital" value="${Utils.escHtml(lead?.licitacao?.edital||'')}" placeholder="Ex: Pregão Eletrônico 003/${new Date().getFullYear()}">
              </div>
              <div class="form-group">
                <label class="form-label">Modalidade</label>
                <select class="form-control" id="fLicModalidade">
                  <option value="">—</option>
                  ${_MODALIDADES_LIC.map(m => `<option value="${m}" ${lead?.licitacao?.modalidade===m?'selected':''}>${m}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group" style="flex:2">
                <label class="form-label">Órgão Licitante</label>
                <input class="form-control" id="fLicOrgao" value="${Utils.escHtml(lead?.licitacao?.orgao||'')}" placeholder="Ex: Prefeitura de Ribeirão do Pinhal / Ministério da Saúde">
              </div>
              <div class="form-group">
                <label class="form-label">UASG (ComprasNet)</label>
                <input class="form-control" id="fLicUasg" value="${Utils.escHtml(lead?.licitacao?.uasg||'')}" placeholder="Ex: 153046">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Data Limite para Proposta </label>
                <input class="form-control" id="fLicDataEntrega" type="date" value="${lead?.licitacao?.dataEntrega||''}">
                <div class="text-xs text-muted mt-1">Gera alerta automático no card</div>
              </div>
              <div class="form-group">
                <label class="form-label">Valor Estimado pelo Órgão (R$)</label>
                <input class="form-control" id="fLicValorOrgao" type="text" inputmode="decimal" value="${Utils.moneyToInput(lead?.licitacao?.valorOrgao)}" placeholder="Teto declarado no edital">
              </div>
              <div class="form-group">
                <label class="form-label">Nosso Lance / Proposta (R$)</label>
                <input class="form-control" id="fLicLance" type="text" inputmode="decimal" value="${Utils.moneyToInput(lead?.licitacao?.lance)}" placeholder="Valor que ofertamos">
              </div>
            </div>
            <div class="form-row">
              <div class="form-group" style="flex:3">
                <label class="form-label">Link do Edital</label>
                <input class="form-control" id="fLicLink" value="${Utils.escHtml(lead?.licitacao?.link||'')}" placeholder="https://comprasnet.gov.br/...">
              </div>
              <div class="form-group">
                <label class="form-label">Resultado</label>
                <select class="form-control" id="fLicResultado">
                  ${['','Em disputa','Ganhou','Perdeu','Cancelado','Suspenso'].map(r =>
                    `<option value="${r}" ${lead?.licitacao?.resultado===r?'selected':''}>${r||'— Aguardando —'}</option>`).join('')}
                </select>
              </div>
            </div>
          </div>
        </div>
      `,
      saveCb: () => saveLead(id),
    });
  }

  function saveLead(id) {
    const titulo = document.getElementById('fTitulo').value.trim();
    if (!titulo) { Toast.error('Título obrigatório'); return; }
    const existingLead = id ? DB.get('leads', id) : null;

    const servicos = [...document.getElementById('fServicos').selectedOptions].map(o => o.value);
    const campanhaId = document.getElementById('fCampanhaId')?.value || null;
    const data = {
      titulo,
      status: document.getElementById('fStatus').value,
      clienteId: document.getElementById('fCliente').value,
      segmento: document.getElementById('fSegmento').value,
      valorEstimado: Utils.parseMoney(document.getElementById('fValor').value) || 0,
      valorFechado: Utils.parseMoney(document.getElementById('fValorFechado').value) || 0,
      responsavel: document.getElementById('fResponsavel').value,
      origemLead: document.getElementById('fOrigem').value,
      campanhaId: campanhaId,
      licitacao: document.getElementById('fOrigem').value === 'Licitação Pública' ? {
        edital:      document.getElementById('fLicEdital')?.value.trim() || '',
        modalidade:  document.getElementById('fLicModalidade')?.value || '',
        orgao:       document.getElementById('fLicOrgao')?.value.trim() || '',
        uasg:        document.getElementById('fLicUasg')?.value.trim() || '',
        dataEntrega: document.getElementById('fLicDataEntrega')?.value || '',
        valorOrgao:  Utils.parseMoney(document.getElementById('fLicValorOrgao')?.value) || 0,
        lance:       Utils.parseMoney(document.getElementById('fLicLance')?.value) || 0,
        link:        document.getElementById('fLicLink')?.value.trim() || '',
        resultado:   document.getElementById('fLicResultado')?.value || '',
      } : (existingLead?.licitacao || null),
      decisor: document.getElementById('fDecisor').value,
      proximaAcao: document.getElementById('fProximaAcao').value,
      dataProximaAcao: document.getElementById('fDataAcao').value,
      propostaNum: document.getElementById('fPropostaNum').value,
      propostaId: document.getElementById('fPropostaId')?.value || existingLead?.propostaId || null,
      motivoPerda: document.getElementById('fMotivo').value,
      contato: document.getElementById('fContato').value,
      servicoInteresse: servicos,
      comissaoPerc: Number(document.getElementById('fComissaoPerc')?.value) || 5,
      observacoes: document.getElementById('fObs').value,
    };

    /* Mesma regra da caixa de perda, para quem fecha pelo formulario. */
    if (data.status === 'fechado_perdido' && !data.motivoPerda) {
      Toast.error('Escolha o motivo da perda antes de fechar o negócio');
      Utils.focarCampo('fMotivo');
      return;
    }

    if (id) {
      const wasNotGanho = existingLead?.status !== 'fechado_ganho';
      const statusAnteriorSave = existingLead?.status;
      if (data.status !== statusAnteriorSave) { data.dataMudancaStatus = Utils.todayStr(); }
      // Ganho sem valor fechado informado herda o estimado (mesma regra do kanban)
      if (['fechado_ganho','executado'].includes(data.status) && !data.valorFechado) {
        data.valorFechado = Number(data.valorEstimado) || 0;
      }
      DB.update('leads', id, data);
      Toast.success('Lead atualizado');
      if (data.status !== statusAnteriorSave) {
        _autoAtividade(id, data.status, data.titulo);
      }
      /* A proposta acompanha o negocio: perdido com proposta aprovada em
         aberto era a origem do funil que mostrava 100% de conversao. */
      if (data.status === 'fechado_perdido' && statusAnteriorSave !== 'fechado_perdido') {
        const nRec = _recusarPropostasDoLead(id, data.motivoPerda);
        if (nRec) Toast.warning(nRec + ' proposta(s) marcada(s) como recusada(s)', 5000);
      }
      // Ao mudar para Fechado/Ganho via formulário → disparar fluxo de contratação
      if (data.status === 'fechado_ganho' && wasNotGanho) {
        Modal.close();
        render();
        App.updateNotifBadge();
        setTimeout(() => _promptContratacao(id), 400);
        return;
      }
    } else {
      // Sem isto o lead nascia sem data de entrada e toda métrica por período
      // tinha de adivinhar pelo createdAt.
      data.dataEntrada = data.dataEntrada || Utils.todayStr();
      DB.create('leads', data);
      Toast.success('Lead criado');
      // Notificar equipe via Telegram
      _notificarEvento('lead_novo', {
        titulo: data.titulo || data.cliente || '',
        valor: data.valorEstimado || 0,
        servico: data.servico || data.segmento || '',
        responsavel: data.responsavel || '',
      });
    }
    Modal.close();
    render();
    App.updateNotifBadge();
  }

  // Via SDK: envia o JWT da sessão logada (a edge function agora exige
  // usuário autenticado — a chave anon pública deixou de ser aceita).
  async function _notificarEvento(evento, dados) {
    try {
      const { error } = await _supabase.functions.invoke('crm-notificacoes-eventos', { body: { evento, dados } });
      if (error) console.warn('[Pipeline] notificação de evento falhou:', error.message || error);
    } catch (e) { console.warn('[Pipeline] notificação de evento falhou:', e); }
  }

  function deleteLead(id) {
    const lead = DB.get('leads', id);
    Utils.confirmDeleteVinculado('leads', id, lead?.titulo || 'este lead', () => {
      DB.remove('leads', id);
      Toast.success('Lead removido');
      render();
      App.updateNotifBadge();
    });
  }

  function importCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const lines = e.target.result.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length < 2) { Toast.error('CSV vazio ou sem dados'); return; }
        const headers = lines[0].split(';').map(h => h.trim().toLowerCase().replace(/['"]/g, ''));
        const idx = (col) => headers.indexOf(col);

        let created = 0, skipped = 0;
        lines.slice(1).forEach(line => {
          const cols = line.split(';').map(c => c.trim().replace(/^["']|["']$/g, ''));
          const titulo = cols[idx('titulo')] || '';
          if (!titulo) { skipped++; return; }

          // Buscar ou criar cliente
          const clienteNome = cols[idx('clientenome')] || cols[idx('cliente')] || cols[idx('clientenome')] || '';
          let clienteId = null;
          if (clienteNome) {
            const existente = DB.getAll('clientes').find(c => c.nome?.toLowerCase() === clienteNome.toLowerCase());
            if (existente) {
              clienteId = existente.id;
            } else {
              const segmento = cols[idx('segmento')] || '';
              // DB.create devolve o REGISTRO, não o id. Antes guardava o objeto
              // inteiro aqui, e o lead importado ficava com um vínculo quebrado
              // que nenhuma tela conseguia resolver.
              clienteId = DB.create('clientes', { nome: clienteNome, segmento, ativo: true }).id;
            }
          }

          const statusRaw = cols[idx('status')] || 'lead_identificado';
          const statusVal = STAGES.find(s => s.key === statusRaw) ? statusRaw : 'lead_identificado';

          DB.create('leads', {
            titulo,
            clienteId,
            clienteNome: clienteNome,
            segmento: cols[idx('segmento')] || '',
            valorEstimado: Number(cols[idx('valorestimado')]) || 0,
            status: statusVal,
            responsavel: cols[idx('responsavel')] || '',
            origemLead: cols[idx('origemlead')] || '',
            decisor: cols[idx('decisor')] || '',
            observacoes: cols[idx('observacoes')] || '',
            dataEntrada: Utils.todayStr(),
          });
          created++;
        });

        Toast.success(`${created} lead(s) importado(s)!${skipped ? ` (${skipped} linha(s) ignorada(s))` : ''}`);
        render();
        App.updateNotifBadge();
      } catch (err) {
        Toast.error('Erro ao processar CSV: ' + err.message);
      }
    };
    reader.readAsText(file, 'UTF-8');
  }

  function downloadCSVTemplate() {
    const header = 'titulo;clienteNome;segmento;valorEstimado;status;responsavel;origemLead;decisor;observacoes';
    const example = 'Adequação NR-12 — Frigorífico Exemplo;Frigorífico Exemplo Ltda;Alimentos;85000;lead_identificado;João Silva;Indicação;Maria Costa (Diretora);Lead quente — visita técnica agendada';
    const blob = new Blob([header + '\n' + example], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'modelo-leads.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    Toast.success('Modelo CSV baixado!');
  }

  function addNew() { openForm(); }

  /* ---- Drill-down dos KPI cards ---- */
  /* Ativos sem data de próxima ação: não aparecem em lugar nenhum hoje. */
  function _semProximaAcao() {
    return DB.getAll('leads').filter(l =>
      !['fechado_ganho', 'executado', 'fechado_perdido'].includes(l.status) && !l.dataProximaAcao);
  }

  /* Marca a próxima ação de um lead em N dias, direto da lista. */
  function definirProximaAcao(leadId, dias) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    const d = new Date(); d.setDate(d.getDate() + (Number(dias) || 3));
    DB.update('leads', leadId, {
      dataProximaAcao: Utils.localDateStr(d),
      proximaAcao: lead.proximaAcao || 'Retomar contato',
    });
    Toast.success(`Próxima ação de "${Utils.truncate(lead.titulo || '', 30)}" marcada para ${Utils.formatDate(Utils.localDateStr(d))}`);
    if (typeof App !== 'undefined') App.updateNotifBadge();
    drillDown('sem_proxima_acao');
  }

  function drillDown(tipo) {
    const hoje = Utils.localDateStr(new Date());
    let title = '', items = [], cols = [], rowFn = () => [];

    const allLeads = DB.getAll('leads');
    const leadsAtivos = allLeads.filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status));

    if (tipo === 'sem_proxima_acao') {
      title = 'Leads ativos sem próxima ação';
      items = _semProximaAcao().sort((a, b) => (b.valorEstimado || 0) - (a.valorEstimado || 0));
      cols = ['Lead', 'Etapa', 'Valor', 'Marcar ação para'];
      rowFn = l => {
        const stage = STAGES.find(s => s.key === l.status);
        return [
          Utils.escHtml(l.titulo || ''),
          `<span style="font-size:11px;color:${stage?.color || '#64748b'}">${stage?.label || l.status}</span>`,
          Utils.formatCurrency(l.valorEstimado),
          `<div class="tbl-actions">
            <button class="btn btn-xs btn-secondary" onclick="Pipeline.definirProximaAcao('${l.id}',1)" title="Amanhã">1d</button>
            <button class="btn btn-xs btn-secondary" onclick="Pipeline.definirProximaAcao('${l.id}',3)" title="Em 3 dias">3d</button>
            <button class="btn btn-xs btn-secondary" onclick="Pipeline.definirProximaAcao('${l.id}',7)" title="Em 7 dias">7d</button>
            <button class="btn btn-xs btn-primary" onclick="Modal.close();Pipeline.viewLead('${l.id}')" title="Abrir o lead">Abrir</button>
          </div>`,
        ];
      };
    } else if (tipo === 'pipeline_total') {
      title = 'Total em Pipeline';
      items = leadsAtivos;
      cols = ['Lead', 'Etapa', 'Valor', 'Responsável'];
      rowFn = l => {
        const stage = STAGES.find(s => s.key === l.status);
        return [
          Utils.escHtml(l.titulo),
          `<span style="font-size:11px;color:${stage?.color||'#64748b'}">${stage?.label||l.status}</span>`,
          Utils.formatCurrency(l.valorEstimado),
          Utils.escHtml(l.responsavel || '—'),
        ];
      };
    } else if (tipo === 'receita_fechada') {
      title = 'Receita Fechada / Ganho';
      items = allLeads.filter(l => l.status === 'fechado_ganho');
      cols = ['Lead', 'Valor Fechado', 'Data', 'Responsável'];
      rowFn = l => [
        Utils.escHtml(l.titulo),
        `<strong>${Utils.formatCurrency(l.valorFechado)}</strong>`,
        Utils.formatDate(l.updatedAt ? l.updatedAt.split('T')[0] : l.createdAt?.split('T')[0]),
        Utils.escHtml(l.responsavel || '—'),
      ];
    } else if (tipo === 'leads_frios') {
      title = 'Leads Frios';
      items = leadsAtivos.filter(l => _isLeadFrio(l));
      cols = ['Lead', 'Etapa', 'Dias sem Atualização', 'Responsável'];
      rowFn = l => {
        const stage = STAGES.find(s => s.key === l.status);
        const dias = _diasSemAtualizacao(l);
        return [
          Utils.escHtml(l.titulo),
          `<span style="font-size:11px;color:${stage?.color||'#64748b'}">${stage?.label||l.status}</span>`,
          `<span style="color:#f59e0b;font-weight:700">${dias != null ? dias + 'd' : '—'}</span>`,
          Utils.escHtml(l.responsavel || '—'),
        ];
      };
    } else if (tipo === 'propostas_abertas') {
      title = 'Propostas em Aberto';
      items = leadsAtivos.filter(l => ['proposta_elaboracao','proposta_enviada'].includes(l.status));
      cols = ['Lead', 'Etapa', 'Valor', 'Responsável'];
      rowFn = l => {
        const stage = STAGES.find(s => s.key === l.status);
        return [
          Utils.escHtml(l.titulo),
          `<span style="font-size:11px;color:${stage?.color||'#64748b'}">${stage?.label||l.status}</span>`,
          Utils.formatCurrency(l.valorEstimado),
          Utils.escHtml(l.responsavel || '—'),
        ];
      };
    } else if (tipo === 'em_negociacao') {
      title = 'Em Negociação';
      items = leadsAtivos.filter(l => l.status === 'negociacao');
      cols = ['Lead', 'Valor', 'Próxima Ação', 'Responsável'];
      rowFn = l => [
        Utils.escHtml(l.titulo),
        `<strong>${Utils.formatCurrency(l.valorEstimado)}</strong>`,
        Utils.escHtml(l.proximaAcao || '—'),
        Utils.escHtml(l.responsavel || '—'),
      ];
    }

    Modal.open({
      title: `${title} — ${items.length} registro(s)`,
      body: `<div style="max-height:55vh;overflow-y:auto">
        <table class="tbl" style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="background:var(--surface-2,#f8fafc);position:sticky;top:0">
            ${cols.map(c=>`<th style="padding:8px 12px;text-align:left;font-weight:600;color:var(--text-muted);border-bottom:1px solid var(--border)">${c}</th>`).join('')}
          </tr></thead>
          <tbody>${items.length ? items.map(item=>{
            const cells = rowFn(item);
            return `<tr style="border-bottom:1px solid var(--border);cursor:pointer"
              onmouseover="this.style.background='var(--surface-2)'" onmouseout="this.style.background=''">
              ${cells.map(v=>`<td style="padding:8px 12px">${v}</td>`).join('')}</tr>`;
          }).join('') : `<tr><td colspan="${cols.length}" style="padding:32px;text-align:center;color:var(--text-muted)">Nenhum registro</td></tr>`}
          </tbody>
        </table></div>`,
      saveCb: null,
    });
    setTimeout(()=>{ const f=document.getElementById('modalFoot'); if(f) f.style.display='none'; },0);
  }

  /* ---- Relatório de leads por canal de origem ---- */
  function relatorioOrigem() {
    const leads = DB.getAll('leads');
    const canais = Object.keys(_ORIGENS_MAP);
    // Inclui "Sem origem" para leads sem campo preenchido
    const semOrigem = leads.filter(l => !l.origemLead || !_ORIGENS_MAP[l.origemLead]);

    const rows = canais.map(canal => {
      const grupo = leads.filter(l => l.origemLead === canal);
      const ativos  = grupo.filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status));
      const ganhos  = grupo.filter(l => ['fechado_ganho','executado'].includes(l.status));
      const perdidos = grupo.filter(l => l.status === 'fechado_perdido');
      const valorPipeline = Utils.sum(ativos, 'valorEstimado');
      const valorFechado  = Utils.sum(ganhos, 'valorFechado');
      const taxa = grupo.length ? Math.round((ganhos.length / grupo.length) * 100) : 0;
      const m = _ORIGENS_MAP[canal];
      return { canal, m, total: grupo.length, ativos: ativos.length, ganhos: ganhos.length, perdidos: perdidos.length, valorPipeline, valorFechado, taxa };
    }).filter(r => r.total > 0)
      .sort((a, b) => b.total - a.total);

    const totalGeral = leads.length;
    const canalMaisLeads = rows[0]?.canal || '—';

    Modal.open({
      title: 'Leads por Canal de Origem',
      size: 'modal-lg',
      saveLabel: null,
      body: `
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px">
          <div style="background:var(--bg);padding:12px;border-radius:var(--radius);text-align:center">
            <div class="text-xs text-muted">Total de leads</div>
            <div class="font-bold" style="font-size:22px">${totalGeral}</div>
          </div>
          <div style="background:var(--bg);padding:12px;border-radius:var(--radius);text-align:center">
            <div class="text-xs text-muted">Canais ativos</div>
            <div class="font-bold" style="font-size:22px">${rows.length}</div>
          </div>
          <div style="background:var(--bg);padding:12px;border-radius:var(--radius);text-align:center">
            <div class="text-xs text-muted">Canal com mais leads</div>
            <div class="font-bold" style="font-size:16px">${_origemBadge(canalMaisLeads)}</div>
          </div>
        </div>

        <!-- Barras visuais por canal -->
        <div style="margin-bottom:20px">
          ${rows.map(r => {
            const pct = totalGeral > 0 ? Math.round((r.total / totalGeral) * 100) : 0;
            return `
            <div style="margin-bottom:14px">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                <span>${_origemBadge(r.canal)}</span>
                <span class="text-xs text-muted">${r.total} leads · ${pct}% do total</span>
              </div>
              <div style="height:8px;background:var(--border);border-radius:99px;overflow:hidden">
                <div style="width:${pct}%;height:100%;background:${r.m.color};border-radius:99px"></div>
              </div>
            </div>`;
          }).join('')}
        </div>

        <!-- Tabela detalhada -->
        <table class="tbl">
          <thead>
            <tr>
              <th>Canal</th>
              <th style="text-align:center">Total</th>
              <th style="text-align:center">Ativos</th>
              <th style="text-align:center">Ganhos</th>
              <th style="text-align:center">Taxa</th>
              <th style="text-align:right">Pipeline</th>
              <th style="text-align:right">Fechado</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td>${_origemBadge(r.canal)}</td>
              <td style="text-align:center;font-weight:700">${r.total}</td>
              <td style="text-align:center" class="text-muted">${r.ativos}</td>
              <td style="text-align:center;color:#10b981;font-weight:700">${r.ganhos}</td>
              <td style="text-align:center">
                <span style="font-weight:700;color:${r.taxa>=40?'#10b981':r.taxa>=20?'#f59e0b':'#ef4444'}">${r.taxa}%</span>
              </td>
              <td style="text-align:right" class="font-bold text-primary">${Utils.formatCurrency(r.valorPipeline)}</td>
              <td style="text-align:right;color:#10b981;font-weight:700">${Utils.formatCurrency(r.valorFechado)}</td>
            </tr>`).join('')}
            ${semOrigem.length ? `<tr style="opacity:.6">
              <td><span style="font-size:11px;color:var(--text-muted)">Sem origem</span></td>
              <td style="text-align:center">${semOrigem.length}</td>
              <td colspan="5" class="text-xs text-muted">Preencha o campo Origem nos leads</td>
            </tr>` : ''}
          </tbody>
        </table>
        ${semOrigem.length ? `<div class="text-xs text-muted mt-3">${semOrigem.length} lead(s) sem canal de origem preenchido. Edite-os para melhorar a análise.</div>` : ''}
      `,
    });
  }

  /* ---- Atalho para filtrar somente licitações ---- */
  function filtrarLicitacoes() {
    const total = DB.getAll('leads').filter(l => l.origemLead === 'Licitação Pública').length;
    if (total === 0) { Toast.show('Nenhum lead com origem "Licitação Pública" cadastrado ainda.'); return; }
    _filter.origemLead = 'Licitação Pública';
    render();
  }

  /* ================================================
     MELHORIA 8: REATIVAÇÃO DE LEADS PERDIDOS
     ================================================ */
  function reativarLeadsPerdidos() {
    const limiteData = new Date();
    limiteData.setDate(limiteData.getDate() - 90);
    const limitStr = Utils.localDateStr(limiteData);

    const perdidos = DB.getAll('leads').filter(l => {
      if (l.status !== 'fechado_perdido') return false;
      const ref = l.updatedAt || l.createdAt || '';
      return ref.slice(0,10) <= limitStr;
    }).sort((a,b) => (a.updatedAt||a.createdAt||'').localeCompare(b.updatedAt||b.createdAt||''));

    if (!perdidos.length) {
      Toast.show('Nenhum lead perdido há mais de 90 dias encontrado.');
      return;
    }

    Modal.open({
      title: `Reativar Leads Perdidos — ${perdidos.length} leads`,
      size: 'modal-lg',
      body: `
        <div style="margin-bottom:12px;padding:10px;background:#ecfdf5;border-radius:var(--radius);border-left:3px solid #10b981">
          <div class="text-sm">Leads marcados como perdidos há <strong>mais de 90 dias</strong>. Reative para colocar de volta no pipeline.</div>
        </div>
        <table class="tbl">
          <thead><tr><th>Empresa/Lead</th><th>Motivo Perda</th><th>Valor</th><th>Dias desde perda</th><th>Resp.</th><th>Ações</th></tr></thead>
          <tbody>
            ${perdidos.map(l => {
              const ref = l.updatedAt || l.createdAt || '';
              const diasPerda = ref ? Math.round((Date.now() - new Date(ref)) / 86400000) : '—';
              return `<tr id="row_reativar_${l.id}">
                <td>
                  <div class="font-bold text-sm">${Utils.escHtml(l.titulo)}</div>
                  <div class="text-xs text-muted">${Utils.escHtml(Utils.getClientName(l.clienteId))}</div>
                </td>
                <td class="text-xs">${Utils.escHtml(l.motivoPerda || '—')}</td>
                <td class="text-sm font-bold">${Utils.formatCurrency(l.valorEstimado)}</td>
                <td><span class="badge badge-yellow">${diasPerda}d</span></td>
                <td class="text-xs">${Utils.escHtml(l.responsavel || '—')}</td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-primary" onclick="Pipeline._reativarLead('${l.id}')">Reativar</button>
                    <button class="btn btn-xs btn-danger" onclick="Pipeline._arquivarLead('${l.id}')">Arquivar</button>
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      `,
      saveLabel: null,
    });
  }

  function _reativarLead(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    DB.update('leads', leadId, {
      status: 'lead_identificado',
      motivoPerda: null,
      dataProximaAcao: Utils.todayStr(),
      proximaAcao: 'Reativar contato',
    });
    Toast.success(`Lead "${lead.titulo}" reativado e voltou ao funil!`);
    // Remove a linha da tabela
    const row = document.getElementById(`row_reativar_${leadId}`);
    if (row) row.remove();
    render();
  }

  function _arquivarLead(leadId) {
    const lead = DB.get('leads', leadId);
    if (!lead) return;
    DB.update('leads', leadId, { status: 'fechado_perdido', arquivado: true });
    Toast.show(`Lead "${lead.titulo}" arquivado definitivamente.`);
    const row = document.getElementById(`row_reativar_${leadId}`);
    if (row) row.remove();
  }

  function _addDias(dateStr, n) {
    var d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return Utils.localDateStr(d);
  }

  function _autoAtividade(leadId, novoStatus, leadTitulo) {
    var templates = {
      'proposta_enviada': { titulo: 'Follow-up: ' + leadTitulo, tipo: 'followup', prioridade: 'alta', data: _addDias(Utils.todayStr(), 3), hora: '09:00', descricao: 'Follow-up automático — proposta enviada há 3 dias', leadId: leadId },
      'negociacao':       { titulo: 'Negociação ativa: ' + leadTitulo, tipo: 'reuniao', prioridade: 'alta', data: _addDias(Utils.todayStr(), 2), hora: '10:00', descricao: 'Verificar andamento da negociação', leadId: leadId },
    };
    var tmpl = templates[novoStatus];
    if (!tmpl) return;
    DB.create('atividades', Object.assign({}, tmpl, { status: 'pendente', clienteId: '' }));
    Toast.success('Atividade criada: ' + tmpl.titulo);
    if (typeof App !== 'undefined') App.updateNotifBadge();
  }

  return {
    /* STAGES sai daqui para o painel de capacidade usar a MESMA
       probabilidade por etapa. Copiar a tabela para la criaria duas
       versoes que divergem na primeira vez que uma for ajustada. */
    STAGES,
    renderConversao, vincularServico,
    fecharPerdido, _recusarPropostasDoLead, _propostasDoLead, MOTIVOS_PERDA,
    render, openForm, saveLead, deleteLead, viewLead, addNew, definirProximaAcao,
    dragStart, dragEnd, dragOver, dragLeave, drop, moverEtapa,
    criarProjeto, criarRecebivel, criarFollowupAutomatico, listaLeadsFrios,
    criarPropostaLead, abrirContratoLead, _fecharSemProposta, _garantirCliente,
    relatorioOrigem, filtrarLicitacoes,
    setFilter, clearFilters, setPeriodo, setPipelineTab, setVista, _vistaAtual,
    setAgrupamento, setOrdenacao, setDensidade, toggleFiltros, toggleColuna, expandirTodas,
    drillDown, setAnoHistorico,
    reativarSemRetorno, arquivarSemRetorno, reativarTodosSemRetorno, arquivarTodosSemRetorno,
    viradaDeAno,
    _previewOrigem, _toggleLicitacaoSection, _toggleCampanhaSection,
    importCSV, downloadCSVTemplate,
    reativarLeadsPerdidos, _reativarLead, _arquivarLead,
    showEmailTemplates, _selectEmailTemplate,
    calcLeadScore,
    _autoAtividade, _addDias,
    _criarSequenciaFollowup,
  };
})();
