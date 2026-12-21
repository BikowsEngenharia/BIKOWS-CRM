/* ==========================================
   UTILS.js — Funções utilitárias
   ========================================== */
const Utils = (() => {

  function formatCurrency(val) {
    if (val == null || val === '') return '—';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val));
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const [y, m, d] = iso.split('T')[0].split('-');
    return `${d}/${m}/${y}`;
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    const dt = new Date(iso);
    return dt.toLocaleString('pt-BR');
  }

  function formatCNPJ(v) {
    if (!v) return '';
    const n = v.replace(/\D/g, '').slice(0, 14);
    return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }

  function formatPhone(v) {
    if (!v) return '';
    const n = v.replace(/\D/g, '').slice(0, 11);
    if (n.length === 11) return n.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
    if (n.length === 10) return n.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
    return v;
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'agora';
    if (m < 60) return `${m}min atrás`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h atrás`;
    const days = Math.floor(h / 24);
    if (days < 7) return `${days}d atrás`;
    return formatDate(iso);
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const today = new Date(); today.setHours(0,0,0,0);
    const dt = new Date(dateStr + 'T00:00:00');
    return Math.round((dt - today) / 86400000);
  }

  function isOverdue(dateStr) {
    if (!dateStr) return false;
    return daysUntil(dateStr) < 0;
  }

  function isToday(dateStr) {
    if (!dateStr) return false;
    return daysUntil(dateStr) === 0;
  }

  // Converte valor digitado em formato brasileiro para número.
  // Aceita: "1.500,50" → 1500.5 · "1500,50" → 1500.5 · "1.500" → 1500 · "1500.50" → 1500.5
  // (inputs type=number rejeitavam ou interpretavam errado valores com vírgula/ponto de milhar)
  function parseMoney(v) {
    if (typeof v === 'number') return v;
    if (!v) return 0;
    let s = String(v).trim().replace(/[R$\s]/g, '');
    if (!s) return 0;
    const temVirgula = s.includes(','), temPonto = s.includes('.');
    if (temVirgula && temPonto)      s = s.replace(/\./g, '').replace(',', '.'); // 1.500,50
    else if (temVirgula)             s = s.replace(',', '.');                     // 1500,50
    else if (temPonto && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.500 (milhar)
    const n = parseFloat(s);
    return isNaN(n) ? 0 : Math.round(n * 100) / 100;
  }

  // Valor numérico → string para exibir em campo de edição ("1500.5" → "1500,50")
  function moneyToInput(v) {
    if (v == null || v === '') return '';
    return Number(v).toFixed(2).replace('.', ',');
  }

  // Data local YYYY-MM-DD (evita bug de timezone: toISOString() usa UTC e
  // no Brasil, após as 21h, retornaria a data de amanhã)
  function localDateStr(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // 'YYYY-MM-DD' → Date à meia-noite LOCAL. new Date('2026-09-01') interpreta
  // como UTC e no Brasil vira 31/08 21:00 — qualquer conta de dias/meses
  // feita em cima disso sai um dia atrasada.
  function parseDate(str) {
    if (!str) return null;
    if (str instanceof Date) return new Date(str);
    const s = String(str);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s);
    return isNaN(d) ? null : d;
  }

  function todayStr() {
    return localDateStr(new Date());
  }

  function truncate(str, n = 50) {
    if (!str) return '';
    return str.length > n ? str.slice(0, n) + '…' : str;
  }

  function escHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }

  // Escape para strings JS dentro de atributos onclick="Fn('...')".
  // escHtml NÃO protege esse contexto: o browser decodifica entidades HTML
  // antes de interpretar o JS, então &#39; volta a ser aspas e quebra a string.
  // Aqui escapamos com backslash (sobrevive à decodificação) + entidades HTML.
  function escJs(str) {
    if (!str) return '';
    return String(str)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\r?\n/g, '\\n')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const LEAD_STATUS = {
    lead_identificado:  { label: 'Lead Identificado',     badge: 'badge-gray',   color: '#64748b' },
    primeiro_contato:   { label: 'Primeiro Contato',      badge: 'badge-blue',   color: '#3b82f6' },
    qualificacao:       { label: 'Qualificação',          badge: 'badge-purple', color: '#8b5cf6' },
    proposta_elaboracao:{ label: 'Proposta em Elaboração', badge: 'badge-yellow', color: '#f59e0b' },
    proposta_enviada:   { label: 'Proposta Enviada',      badge: 'badge-orange', color: '#f97316' },
    negociacao:         { label: 'Negociação',            badge: 'badge-yellow', color: '#eab308' },
    fechado_ganho:      { label: 'Fechado / Ganho',       badge: 'badge-green',  color: '#10b981' },
    executado:          { label: 'Executado',             badge: 'badge-teal',   color: '#0891b2' },
    fechado_perdido:    { label: 'Fechado / Perdido',     badge: 'badge-red',    color: '#ef4444' },
  };

  const PROJ_STATUS = {
    planejado:    { label: 'Planejado',     badge: 'badge-gray'   },
    em_andamento: { label: 'Em Andamento',  badge: 'badge-blue'   },
    em_revisao:   { label: 'Em Revisão',    badge: 'badge-yellow' },
    concluido:    { label: 'Concluído',     badge: 'badge-green'  },
    atrasado:     { label: 'Atrasado',      badge: 'badge-red'    },
    cancelado:    { label: 'Cancelado',     badge: 'badge-gray'   },
  };

  const PROP_STATUS = {
    elaboracao: { label: 'Em Elaboração', badge: 'badge-gray'   },
    enviada:    { label: 'Enviada',       badge: 'badge-blue'   },
    negociacao: { label: 'Em Negociação', badge: 'badge-yellow' },
    aprovada:   { label: 'Aprovada',      badge: 'badge-green'  },
    recusada:   { label: 'Recusada',      badge: 'badge-red'    },
    /* 'reprovada' e sinonimo antigo de 'recusada'. Ele aparece em filtros de
       quatro modulos, mas nao tinha rotulo aqui: uma proposta com esse status
       saia na tela com a etiqueta vazia. Mantido como apelido ate o dado
       antigo acabar; nada novo grava 'reprovada'. */
    reprovada:  { label: 'Recusada',      badge: 'badge-red'    },
  };

  const ATIV_TIPO = {
    ligacao:  { label: 'Ligação',    icon: '', bg: '#dbeafe' },
    email:    { label: 'E-mail',     icon: '', bg: '#f0fdf4' },
    reuniao:  { label: 'Reunião',    icon: '', bg: '#ede9fe' },
    followup: { label: 'Follow-up',  icon: '', bg: '#fef9c3' },
    tarefa:   { label: 'Tarefa',     icon: '', bg: '#f1f5f9' },
    visita:   { label: 'Visita',     icon: '', bg: '#ffedd5' },
    nota:     { label: 'Nota',       icon: '', bg: '#fef3c7' },
  };

  // Status de licitação que NÃO contam como "em disputa" (encerradas). Fonte
  // única para Dashboard, Relatórios, sino de pendências e o próprio módulo.
  const LIC_ENCERRADAS = ['ganhou', 'perdeu', 'deserta', 'cancelada', 'expirada', 'descartada'];
  function licEncerrada(status) { return LIC_ENCERRADAS.includes(status); }

  const ATIV_STATUS = {
    pendente:  { label: 'Pendente',  badge: 'badge-yellow' },
    concluida: { label: 'Concluída', badge: 'badge-green'  },
    cancelada: { label: 'Cancelada', badge: 'badge-gray'   },
  };

  function badge(text, cls) {
    return `<span class="badge ${cls}">${escHtml(text)}</span>`;
  }

  function leadBadge(status) {
    const s = LEAD_STATUS[status] || { label: status, badge: 'badge-gray' };
    return badge(s.label, s.badge);
  }

  function projBadge(status) {
    const s = PROJ_STATUS[status] || { label: status, badge: 'badge-gray' };
    return badge(s.label, s.badge);
  }

  function propBadge(status) {
    const s = PROP_STATUS[status] || { label: status, badge: 'badge-gray' };
    return badge(s.label, s.badge);
  }

  function activBadge(status) {
    const s = ATIV_STATUS[status] || { label: status, badge: 'badge-gray' };
    return badge(s.label, s.badge);
  }

  function dateAlert(dateStr, status) {
    if (status === 'concluida' || status === 'cancelada') return '';
    const days = daysUntil(dateStr);
    if (days == null) return '';
    if (days < 0) return `<span class="badge badge-red">${Math.abs(days)}d atrasado</span>`;
    if (days === 0) return `<span class="badge badge-yellow">Hoje</span>`;
    if (days <= 3) return `<span class="badge badge-orange">Em ${days}d</span>`;
    return '';
  }

  /* Uma parcela está "em aberto" quando ainda não foi recebida E não foi
     cancelada. Existe como função única porque a regra estava repetida em 21
     lugares como `p.status !== 'recebido'`, e essa forma deixava a parcela
     cancelada passar como se estivesse viva: ela continuava somando em
     "A Receber", em vencidos, no calendário e no sino. */
  function parcelaAberta(p) {
    const s = p?.status;
    return s !== 'recebido' && s !== 'cancelado';
  }

  /* Recebível anulado (duplicata, desistência) não entra em conta nenhuma. */
  function recebivelAtivo(r) {
    return r?.status !== 'cancelado';
  }

  function sum(arr, key) {
    return arr.reduce((acc, x) => acc + (Number(x[key]) || 0), 0);
  }

  function groupBy(arr, key) {
    return arr.reduce((acc, x) => {
      const k = x[key] || 'Outro';
      if (!acc[k]) acc[k] = [];
      acc[k].push(x);
      return acc;
    }, {});
  }

  function currentMonth() {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  }

  /* Soma meses sem estourar o dia. setMonth() sozinho mente: 31/01 + 1 mes
     vira 03/03, porque "31 de fevereiro" nao existe e o JS empurra para
     marco. Na pratica isso virava parcela de fevereiro caindo em marco (duas
     no mesmo mes, nenhuma em fevereiro) e relatorio de 12 meses com mes
     repetido e mes faltando. A convencao aqui e a financeira: se o dia nao
     existe no mes de destino, gruda no ultimo dia dele. */
  function addMonths(data, n) {
    const d = data instanceof Date ? new Date(data) : parseDate(data);
    if (!d || isNaN(d.getTime())) return null;
    const dia = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + Number(n || 0));
    const ultimoDia = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dia, ultimoDia));
    return d;
  }

  /* Mes local YYYY-MM. toISOString().slice(0,7) devolve UTC: no Brasil, no
     ultimo dia do mes depois das 21h, ele ja diz o mes seguinte, e o painel
     abre num mes que ainda nao comecou (vazio). */
  function localMonthStr(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthLabel(offset = 0) {
    const d = addMonths(new Date(), offset) || new Date();
    return d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
  }

  /* ====================================================
     VINCULOS: o que aponta para um registro
     ====================================================
     Excluir um cadastro nao apagava o que dependia dele. O recebivel do
     cliente excluido continuava somando em "a receber" mostrando "Cliente
     --": o dinheiro segue na conta e ninguem sabe de quem cobrar. E a caixa
     de confirmacao nao dizia nada disso, so "Voce podera desfazer por
     alguns segundos", entao a decisao era tomada sem a informacao.
     Projetos ja resolvia isso contando, avisando e DESVINCULANDO em vez de
     apagar. Aqui o mesmo padrao fica num lugar so, para todos os cadastros. */
  const VINCULOS = {
    clientes: [
      ['leads', 'clienteId', 'oportunidade'],
      ['contatos', 'clienteId', 'contato'],
      ['projetos', 'clienteId', 'projeto'],
      ['propostas', 'clienteId', 'proposta'],
      ['contratos', 'clienteId', 'contrato'],
      ['atividades', 'clienteId', 'tarefa'],
      ['visitas', 'clienteId', 'visita'],
      ['equipamentos', 'clienteId', 'equipamento'],
      ['recebiveis', 'clienteId', 'recebível'],
      ['lancamentos', 'clienteId', 'lançamento'],
    ],
    propostas: [
      ['contratos', 'propostaId', 'contrato'],
      ['projetos', 'propostaId', 'projeto'],
      ['recebiveis', 'propostaId', 'recebível'],
      ['leads', 'propostaId', 'oportunidade'],
    ],
    contratos: [
      ['recebiveis', 'contratoId', 'recebível'],
      ['projetos', 'contratoId', 'projeto'],
    ],
    leads: [
      ['propostas', 'leadId', 'proposta'],
      ['atividades', 'leadId', 'tarefa'],
      ['recebiveis', 'leadId', 'recebível'],
    ],
    licitacoes: [
      ['leads', 'licitacaoOrigemId', 'oportunidade'],
      ['recebiveis', 'licitacaoOrigemId', 'recebível'],
    ],
    funcionarios: [
      ['folha', 'funcionarioId', 'folha de pagamento'],
    ],
  };

  /* Entidades que carregam dinheiro: no aviso elas vem primeiro e com valor,
     porque e a parte que a pessoa precisa ver antes de confirmar. */
  const COM_DINHEIRO = { recebiveis: 'valorTotal', lancamentos: 'valor', contratos: 'valor', propostas: 'valor' };

  function dependentesDe(entidade, id) {
    const regras = VINCULOS[entidade];
    if (!regras || !id) return [];
    const achados = [];
    regras.forEach(([ent, campo, rotulo]) => {
      const filhos = (DB.getAll(ent) || []).filter(f => f && f[campo] && String(f[campo]) === String(id));
      if (filhos.length) achados.push({ ent, campo, rotulo, filhos });
    });
    /* dinheiro primeiro */
    achados.sort((a, b) => (COM_DINHEIRO[b.ent] ? 1 : 0) - (COM_DINHEIRO[a.ent] ? 1 : 0));
    return achados;
  }

  function _plural(n, rotulo) {
    if (n === 1) return '1 ' + rotulo;
    if (/l$/.test(rotulo)) return n + ' ' + rotulo.replace(/l$/, 'is');   // recebível -> recebíveis
    if (/m$/.test(rotulo)) return n + ' ' + rotulo.replace(/m$/, 'ns');
    return n + ' ' + rotulo + 's';
  }

  function textoDependentes(deps) {
    if (!deps.length) return '';
    const partes = deps.map(d => {
      const campoValor = COM_DINHEIRO[d.ent];
      if (!campoValor) return _plural(d.filhos.length, d.rotulo);
      const total = d.filhos.reduce((acc, f) => acc + (Number(f[campoValor]) || 0), 0);
      return _plural(d.filhos.length, d.rotulo) + (total > 0 ? ' (' + formatCurrency(total) + ')' : '');
    });
    return partes.join(' · ');
  }

  /* Tira o vinculo sem apagar nada: o registro filho continua existindo e
     continua na conta, mas deixa de apontar para um id que nao existe mais. */
  function desvincular(deps) {
    let n = 0;
    deps.forEach(d => d.filhos.forEach(f => { DB.update(d.ent, f.id, { [d.campo]: '' }); n++; }));
    return n;
  }

  /* confirmDelete que conta o que depende, avisa e desvincula no confirmar. */
  function confirmDeleteVinculado(entidade, id, nome, cb) {
    const deps = dependentesDe(entidade, id);
    if (!deps.length) return confirmDelete(nome, cb);
    const resumo = textoDependentes(deps);
    Confirm.show(
      `Excluir "${nome}"?`,
      `Depende deste cadastro: ${resumo}. Nada disso será apagado: os registros ficam, ` +
      `só deixam de apontar para este cadastro. Depois você reatribui onde precisar.`,
      () => {
        desvincular(deps);
        cb();
        const snapshot = DB.peekLastDeleted();
        setTimeout(() => {
          Toast.undo(`"${truncate(nome, 30)}" excluído, ${deps.reduce((a, d) => a + d.filhos.length, 0)} vínculo(s) soltos`, () => {
            const r = DB.restoreDeleted(snapshot);
            if (r) {
              Toast.success('Registro restaurado! Os vínculos precisam ser refeitos à mão.');
              if (typeof App !== 'undefined') { App.refreshIfNeeded(r.entity); App.updateNotifBadge(); }
            }
          });
        }, 100);
      }
    );
  }

  function confirmDelete(name, cb) {
    Confirm.show(`Excluir "${name}"?`, `Você poderá desfazer por alguns segundos.`, () => {
      cb();
      // Captura o snapshot IMEDIATAMENTE (síncrono, logo após cb() rodar
      // DB.remove()) — cada toast fica preso ao item que ele mesmo apagou.
      // Antes lia DB.undoRemove() só no clique, que pegava o exclusão MAIS
      // RECENTE naquele momento — clicar num toast antigo restaurava o
      // item errado quando havia várias exclusões seguidas.
      const snapshot = DB.peekLastDeleted();
      setTimeout(() => {
        Toast.undo(`"${truncate(name, 30)}" excluído`, () => {
          const r = DB.restoreDeleted(snapshot);
          if (r) {
            Toast.success('Registro restaurado!');
            if (typeof App !== 'undefined') {
              App.refreshIfNeeded(r.entity);
              App.updateNotifBadge();
            }
          }
        });
      }, 100);
    });
  }

  function getClientName(clienteId) {
    const c = DB.get('clientes', clienteId);
    return c ? c.nome : '—';
  }

  function validateCNPJ(cnpj) {
    const n = cnpj.replace(/\D/g, '');
    if (n.length !== 14 || /^(\d)\1+$/.test(n)) return false;
    const calc = (l) => {
      let s = 0, p = l + 2;
      for (let i = 0; i < l; i++) { s += parseInt(n[i]) * p--; if (p < 2) p = 9; }
      const r = s % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return calc(12) === parseInt(n[12]) && calc(13) === parseInt(n[13]);
  }

  function autoFormatCNPJ(input) {
    let v = input.value.replace(/\D/g, '').slice(0, 14);
    v = v.replace(/^(\d{2})(\d)/, '$1.$2');
    v = v.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
    v = v.replace(/\.(\d{3})(\d)/, '.$1/$2');
    v = v.replace(/(\d{4})(\d)/, '$1-$2');
    input.value = v;
  }

  function autoFormatPhone(input) {
    let v = input.value.replace(/\D/g, '').slice(0, 11);
    if (v.length === 11) v = v.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
    else if (v.length === 10) v = v.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
    input.value = v;
  }

  function openWhatsApp(phone, message = '') {
    const num = (phone || '').replace(/\D/g, '');
    if (!num) { Toast.error('Telefone não cadastrado'); return; }
    const base = num.startsWith('55') ? num : '55' + num;
    const url = `https://wa.me/${base}${message ? '?text=' + encodeURIComponent(message) : ''}`;
    window.open(url, '_blank');
  }

  // Em telas ≤640px o CSS transforma cada linha de tabela em um card e cada
  // célula numa linha "RÓTULO  valor" usando o atributo data-label. Nenhum
  // módulo escreve esse atributo à mão, então esta função copia o texto do
  // <th> correspondente para cada <td> (a 1ª coluna de conteúdo vira o título
  // do card e fica sem rótulo; a coluna de ações recebe "Ações").
  function labelTables(root) {
    const scope = root || document;
    scope.querySelectorAll('table.tbl').forEach(table => {
      if (table.dataset.labeled === '1') return;
      const ths = [...(table.tHead ? table.tHead.querySelectorAll('th') : [])];
      if (!ths.length) return;
      const labels = ths.map(th => (th.getAttribute('data-label') || th.getAttribute('title') || th.textContent || '').replace(/\s+/g, ' ').trim());
      // Coluna-título do card: a 1ª cujo cabeçalho parece "nome da coisa"
      // (Atividade, Objeto, Cliente, Processo...); senão a 1ª que não é checkbox.
      const TITULO = /atividade|t[ií]tulo|nome|objeto|descri|processo|^n[ºo°]?$|cliente|fornecedor|empresa|proposta|contrato|projeto|meta|campanha|documento|funcion|lead|oportunidade|conta|categoria|item/i;
      let titleIdx = labels.findIndex((l, i) => l && TITULO.test(l) && !ths[i].querySelector('input[type=checkbox]'));
      if (titleIdx < 0) titleIdx = labels.findIndex((_, i) => !ths[i].querySelector('input[type=checkbox]'));
      table.querySelectorAll('tbody > tr').forEach(tr => {
        [...tr.children].forEach((td, i) => {
          if (td.tagName !== 'TD' || td.hasAttribute('data-label')) return;
          if (td.querySelector('input[type=checkbox]') && !td.textContent.trim()) { td.classList.add('td-check'); return; }
          if (i === titleIdx) { td.classList.add('td-title'); return; }
          if (td.querySelector('.tbl-actions') || /^(ações|acoes|acao|ação)$/i.test(labels[i] || '')) { td.setAttribute('data-label', 'Ações'); return; }
          if (labels[i]) td.setAttribute('data-label', labels[i]);
          // Conteúdo longo ou composto: rótulo em cima, valor embaixo (largura total)
          if (td.textContent.trim().length > 42 || td.children.length > 1) td.classList.add('td-block');
        });
      });
      table.dataset.labeled = '1';
    });
  }

  // Cabeçalhos de página com muitos botões (Pipeline tem 7) ocupavam a tela
  // inteira do celular antes de qualquer conteúdo. Em telas ≤900px, os botões
  // secundários são movidos para um menu "⋯ Mais"; o seletor de período, as
  // abas e o botão primário continuam visíveis. Os nós são MOVIDOS (não
  // recriados), então os onclick continuam funcionando.
  function collapseActions(root) {
    const scope = root || document;
    // Desktop: mantém os 2 primeiros secundários visíveis e recolhe o resto
    // quando há 4+ (o Pipeline tinha 7 botões e o título quebrava linha).
    // Celular/tablet: todos os secundários vão para o menu.
    /* Quantos secundarios ficam visiveis fora do menu. O padrao serve para
       a maioria das telas; data-keep no proprio .sec-actions manda nele,
       para um cabecalho que precisa ficar em uma linha so. */
    const keepPadrao = window.innerWidth > 900 ? 2 : 0;
    scope.querySelectorAll('.sec-header .sec-actions').forEach(sa => {
      if (sa.dataset.collapsed === '1') return;
      const keep = sa.dataset.keep != null ? Math.max(0, +sa.dataset.keep || 0) : keepPadrao;
      const kids = [...sa.children];
      const isPeriodo = el => el.tagName === 'DIV' && el.querySelector('[onclick*="setPeriodo"], [onclick*="Periodo"]');
      const isPrimary = el => el.classList.contains('btn-primary') || el.classList.contains('btn-danger') || el.classList.contains('btn-success');
      const isTab = el => el.id && /^btnTab/i.test(el.id) || el.classList.contains('tabs');
      const all = kids.filter(el => !isPeriodo(el) && !isPrimary(el) && !isTab(el) && (el.tagName === 'BUTTON' || el.tagName === 'LABEL' || el.tagName === 'A'));
      sa.dataset.collapsed = '1';
      const others = all.length >= Math.max(keep + 2, 2) ? all.slice(keep) : [];
      if (others.length < 2) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-secondary sec-more-btn';
      btn.textContent = '⋯ Mais (' + others.length + ')';
      const menu = document.createElement('div');
      menu.className = 'sec-more-menu';
      others.forEach(el => menu.appendChild(el));
      btn.onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
      menu.addEventListener('click', () => setTimeout(() => menu.classList.remove('open'), 50));
      document.addEventListener('click', (e) => { if (!menu.contains(e.target) && e.target !== btn) menu.classList.remove('open'); });
      // fica logo antes do botão primário principal (o último — "+ Novo ...")
      const primary = kids.filter(el => isPrimary(el) && !isTab(el)).pop();
      if (primary) { sa.insertBefore(btn, primary); } else sa.appendChild(btn);
      sa.appendChild(menu);
    });
  }

  /* Próximo número de uma série (ex.: "BIK-2026-PRJ-" → "BIK-2026-PRJ-012").
     Varre TODAS as fontes informadas e usa o MAIOR sufixo existente + 1.
     Antes cada módulo fazia `lista.length + 1`, que repete número sempre que
     um registro é excluído ou numerado à mão — foi o que gerou 3 projetos e
     1 proposta/contrato com número duplicado na base.
       fontes: [['projetos','codigo'], ...]  */
  function proximoNumero(prefixo, fontes, digitos = 3) {
    let max = 0;
    (fontes || []).forEach(([entidade, campo]) => {
      (DB.getAll(entidade) || []).forEach(r => {
        const v = String(r[campo] || '');
        if (!v.startsWith(prefixo)) return;
        const n = parseInt(v.slice(prefixo.length).replace(/\D.*$/, ''), 10);
        if (!isNaN(n) && n > max) max = n;
      });
    });
    return prefixo + String(max + 1).padStart(digitos, '0');
  }

  /* Já existe outro registro com este número?
     Ignora o próprio registro e o par legítimo proposta↔contrato (o contrato
     herda o número da proposta que o originou, via contrato.propostaId).
       idAtual  — id do registro sendo salvo
       parId    — id do registro irmão permitido (proposta ou contrato) */
  function numeroEmUso(numero, fontes, idAtual, parId) {
    const alvo = String(numero || '').trim().toLowerCase();
    if (!alvo) return null;
    for (const [entidade, campo] of (fontes || [])) {
      const achado = (DB.getAll(entidade) || []).find(r => {
        if (r.id === idAtual || (parId && r.id === parId)) return false;
        if (String(r[campo] || '').trim().toLowerCase() !== alvo) return false;
        // contrato gerado a partir desta proposta compartilha o número
        if (entidade === 'contratos' && idAtual && r.propostaId === idAtual) return false;
        // e o inverso: a proposta de origem do contrato sendo salvo
        if (entidade === 'propostas' && idAtual) {
          const ct = (DB.getAll('contratos') || []).find(c => c.id === idAtual);
          if (ct && ct.propostaId === r.id) return false;
        }
        return true;
      });
      if (achado) return { entidade, registro: achado };
    }
    return null;
  }

  // Séries usadas pela empresa (formato real da base, não inventado)
  const SERIE_PROPOSTA = () => `BIK-${new Date().getFullYear()}-CTR-`;
  const SERIE_PROJETO  = () => `BIK-${new Date().getFullYear()}-PRJ-`;
  // Proposta e contrato compartilham a mesma série: ao fechar, o contrato
  // herda o número da proposta.
  const FONTES_CTR = [['propostas', 'numero'], ['contratos', 'numero']];
  const FONTES_PRJ = [['projetos', 'codigo']];

  function waBtn(phone, cls = '') {
    if (!phone) return '';
    return `<button class="btn btn-xs btn-success ${cls}" style="background:#25D366;border-color:#25D366" onclick="Utils.openWhatsApp('${escJs(phone)}')" title="Abrir WhatsApp">WhatsApp</button>`;
  }

  /* Depois de salvar ou excluir, um modulo chamava render() e desenhava a
     propria lista. Como servico, equipamento e contato passaram a ser
     criados de dentro da ficha do cliente, isso tirava o usuario do lugar
     onde ele estava. Aqui a ficha tem a chance de se redesenhar; quando ela
     nao esta aberta, cai no render() de sempre. */
  function voltarAposSalvar(renderDaLista) {
    try {
      if (typeof ClienteFicha !== 'undefined' && ClienteFicha.recarregarSeAberta()) return;
      if (typeof FuncionarioFicha !== 'undefined' && FuncionarioFicha.recarregarSeAberta()) return;
    } catch (e) { /* se a ficha falhar, a lista ainda tem de aparecer */ }
    if (typeof renderDaLista === 'function') renderDaLista();
  }

  /* ====================================================
     FORMULARIO EM DUAS CAMADAS
     ====================================================
     Cadastrar um projeto pedia 43 campos de uma vez. Quem tem 14 projetos
     para lancar desiste no terceiro. A frente do formulario fica com o
     que e obrigatorio para o registro existir; o resto entra aqui, aberto
     so por quem precisa.
     Os campos continuam no DOM quando a gaveta esta fechada, entao todo
     saveCb que le por getElementById segue funcionando sem mudar nada. */
  function maisDetalhes(html, rotulo = 'Mais detalhes', aberto = false) {
    return `<details class="form-mais"${aberto ? ' open' : ''}>
      <summary>${escHtml(rotulo)}</summary>
      <div class="form-mais-corpo">${html}</div>
    </details>`;
  }

  /* Erro num campo que esta dentro da gaveta fechada deixava a pessoa
     olhando para um formulario que recusa salvar sem dizer onde. Abre a
     gaveta antes de acusar. */
  function focarCampo(id, marcar = true) {
    const el = typeof id === 'string' ? document.getElementById(id) : id;
    if (!el) return null;
    let p = el.parentElement;
    while (p) {
      if (p.tagName === 'DETAILS') p.open = true;
      p = p.parentElement;
    }
    if (marcar) {
      el.style.borderColor = 'var(--danger)';
      el.addEventListener('input', () => { el.style.borderColor = ''; }, { once: true });
    }
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* jsdom */ }
    el.focus();
    return el;
  }

  return {
    formatCurrency, formatDate, formatDateTime, formatCNPJ, formatPhone,
    timeAgo, daysUntil, isOverdue, isToday, todayStr, localDateStr, localMonthStr, addMonths, parseDate, truncate, escHtml, escJs,
    parseMoney, moneyToInput,
    LEAD_STATUS, PROJ_STATUS, PROP_STATUS, ATIV_TIPO, ATIV_STATUS, LIC_ENCERRADAS, licEncerrada,
    badge, leadBadge, projBadge, propBadge, activBadge, dateAlert,
    sum, groupBy, currentMonth, monthLabel, confirmDelete, getClientName,
    dependentesDe, textoDependentes, desvincular, confirmDeleteVinculado,
    parcelaAberta, recebivelAtivo,
    validateCNPJ, autoFormatCNPJ, autoFormatPhone, openWhatsApp, waBtn, labelTables, collapseActions,
    proximoNumero, numeroEmUso, SERIE_PROPOSTA, SERIE_PROJETO, FONTES_CTR, FONTES_PRJ,
    voltarAposSalvar,
    maisDetalhes, focarCampo,
  };
})();

/* ==========================================
   MODAL — Sistema de modal dinâmico
   ========================================== */
const Modal = (() => {
  let _saveCb = null;
  let _destravar = null;   // timer da trava anti duplo-clique

  function open({ title, body, saveCb, saveLabel = 'Salvar', size = '' }) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = body;
    const box = document.getElementById('modalBox');
    box.className = 'modal-box' + (size ? ' ' + size : '');
    const btn = document.getElementById('btnModalSave');
    btn.textContent = saveLabel;
    /* Toda janela nasce com o botao livre. Sem isto, abrir uma janela
       dentro dos 800ms seguintes a um salvamento herdava o botao travado,
       e o clique em Salvar era engolido pelo guarda logo abaixo sem
       mensagem nenhuma. Os fluxos encadeados do CRM fazem exatamente
       isso: salvar a proposta abre a contratacao, fechar o lead abre o
       contrato. O sintoma era "cliquei em Salvar e nao salvou". */
    if (_destravar) { clearTimeout(_destravar); _destravar = null; }
    btn.disabled = false;
    _saveCb = saveCb || null;
    if (!saveCb) { document.getElementById('modalFoot').style.display = 'none'; }
    else { document.getElementById('modalFoot').style.display = ''; }
    // Trava anti duplo-clique: desabilita por 800ms para evitar registros duplicados
    btn.onclick = () => {
      if (!_saveCb || btn.disabled) return;
      btn.disabled = true;
      _destravar = setTimeout(() => { btn.disabled = false; _destravar = null; }, 800);
      _saveCb();
    };
    document.getElementById('modalBackdrop').classList.add('open');
    // esconde o botão flutuante de captura: no celular ele fica por cima do
    // conteúdo da janela (apareceu tapando a lista de anexos)
    document.body.classList.add('modal-aberto');
    const first = document.querySelector('#modalBody input, #modalBody select, #modalBody textarea');
    if (first) setTimeout(() => first.focus(), 100);
  }

  function close() {
    document.getElementById('modalBackdrop').classList.remove('open');
    document.body.classList.remove('modal-aberto');
    /* Fechar cancela a trava pendente: ela nao tem mais o que proteger, e
       deixada viva ia travar a proxima janela. */
    if (_destravar) { clearTimeout(_destravar); _destravar = null; }
    const btn = document.getElementById('btnModalSave');
    if (btn) btn.disabled = false;
    _saveCb = null;
  }

  function backdropClick(e) {
    if (e.target === document.getElementById('modalBackdrop')) close();
  }

  return { open, close, backdropClick };
})();

/* ==========================================
   CONFIRM — Diálogo de confirmação
   ========================================== */
const Confirm = (() => {
  let _cb = null;

  function show(title, msg, cb) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMsg').textContent = msg;
    _cb = cb;
    document.getElementById('btnConfirm').onclick = () => { if (_cb) _cb(); close(); };
    document.getElementById('confirmBackdrop').classList.add('open');
  }

  function close() {
    document.getElementById('confirmBackdrop').classList.remove('open');
    _cb = null;
  }

  return { show, close };
})();

/* ==========================================
   TOAST — Notificações
   ========================================== */
const Toast = (() => {
  function show(msg, type = 'default', duration = 3000) {
    const icons = { success: '', error: '', warning: '', default: '' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span class="toast-icon">${icons[type]||icons.default}</span><span class="toast-msg">${Utils.escHtml(msg)}</span><button class="toast-x" onclick="this.parentElement.remove()"></button>`;
    document.getElementById('toastStack').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, duration);
  }
  const success = (m) => show(m, 'success');
  const error = (m) => show(m, 'error');
  const warning = (m) => show(m, 'warning');

  // Toast com botão "Desfazer" — usado após exclusões
  let _undoCb = null;
  function undo(msg, cb, duration = 6000) {
    _undoCb = cb;
    const el = document.createElement('div');
    el.className = 'toast toast-default';
    el.innerHTML = `<span class="toast-icon"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10h13a4 4 0 010 8H7"/><path d="M3 10l5-5M3 10l5 5"/></svg></span><span class="toast-msg">${Utils.escHtml(msg)}</span>` +
      `<button class="btn btn-xs btn-primary" style="margin-left:8px;flex-shrink:0" onclick="Toast._runUndo(this)">Desfazer</button>` +
      `<button class="toast-x" onclick="this.parentElement.remove()"></button>`;
    document.getElementById('toastStack').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, duration);
  }
  function _runUndo(btn) {
    if (_undoCb) { try { _undoCb(); } finally { _undoCb = null; } }
    btn.closest('.toast')?.remove();
  }

  return { show, success, error, warning, undo, _runUndo };
})();
