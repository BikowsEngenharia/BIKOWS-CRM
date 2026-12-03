/* ============================================================
   VALIDADES.js — tudo que tem data para vencer, numa tela só

   O que sustenta a receita recorrente de engenharia de segurança é um
   calendário de vencimentos: laudo de NR-13 vence, ART vence, contrato
   vence, certificado vence. Só que essas datas estavam espalhadas em
   quatro lugares diferentes do CRM, cada um com sua própria tela e seu
   próprio jeito de avisar. Quem olhava Equipamentos não via contrato
   vencendo; quem olhava Contratos não via inspeção atrasada.

   Aqui tudo isso vira UMA lista, com a mesma régua de prazo, e um motor
   único de renovação: o que está vencendo e ainda não tem oportunidade
   aberta no funil vira oportunidade.

   Duas travas importantes:

   1. O motor NUNCA cria duas vezes a mesma renovação. Cada item tem uma
      chave estável (entidade:id:campo) que fica gravada no negócio
      criado. Antes disso, clicar duas vezes em "gerar renovação" de um
      contrato criava dois negócios iguais no funil, e a previsão de
      receita dobrava sozinha.
   2. Nada aqui apaga nem altera o registro de origem. Este módulo só lê
      datas e cria oportunidade.
   ============================================================ */
const Validades = (() => {

  /* Quantos dias para a frente o motor considera "hora de renovar". */
  const DIAS_MOTOR = 60;

  const TIPOS = {
    inspecao:  { label: 'Inspeção de equipamento', icone: '⚙️', cor: '#0ea5e9' },
    laudo:     { label: 'Laudo / certificado',     icone: '📑', cor: '#10b981' },
    contrato:  { label: 'Contrato',                icone: '📋', cor: '#3b82f6' },
    art:       { label: 'ART',                     icone: '📜', cor: '#f59e0b' },
    arquivo:   { label: 'Arquivo com validade',    icone: '📎', cor: '#8b5cf6' },
  };

  const FAIXAS = [
    { chave: 'vencida',  label: 'Vencidas',        cor: '#C42B2B', badge: 'badge-red',    testa: d => d < 0 },
    { chave: 'critica',  label: 'Vencem em 30d',   cor: '#ef4444', badge: 'badge-orange', testa: d => d >= 0 && d <= 30 },
    { chave: 'atencao',  label: 'Vencem em 60d',   cor: '#f59e0b', badge: 'badge-yellow', testa: d => d > 30 && d <= 60 },
    { chave: 'horizonte',label: 'Vencem em 90d',   cor: '#64748b', badge: 'badge-gray',   testa: d => d > 60 && d <= 90 },
  ];

  let _filtro = { tipo: '', clienteId: '', faixa: '' };
  let _horizonte = 90;

  function faixaDe(dias) {
    const f = FAIXAS.find(x => x.testa(dias));
    return f ? f.chave : 'longe';
  }

  /* ---------- o levantamento ---------- */

  function _item(tipo, chave, titulo, clienteId, data, origem, extra) {
    const dias = Utils.daysUntil(data);
    return Object.assign({
      tipo, chave, titulo, clienteId, data, dias,
      faixa: dias == null ? 'longe' : faixaDe(dias),
      origem,
    }, extra || {});
  }

  /* Inspeções de equipamento. A data vem do próprio módulo, que sabe
     calcular a próxima a partir da última mais a periodicidade. */
  function _deEquipamentos() {
    if (typeof Equipamentos === 'undefined') return [];
    return (DB.getAll('equipamentos') || [])
      .filter(e => e.status !== 'inativo')
      .map(e => {
        const prox = Equipamentos.proximaInspecao(e);
        if (!prox) return null;
        const t = (Equipamentos.TIPOS || {})[e.tipo] || {};
        return _item('inspecao', 'equipamentos:' + e.id + ':proximaInspecao',
          (e.tag || e.descricao || 'Equipamento') + (t.label ? ' · ' + t.label : ''),
          e.clienteId, prox, { entidade: 'equipamentos', id: e.id },
          { valor: Number(e.valorInspecao) || 0, norma: e.norma || t.norma || '', serie: e.numeroSerie || '' });
      })
      .filter(Boolean);
  }

  /* Contratos: o fim da vigência e a validade do laudo são duas datas
     diferentes, e as duas geram renovação. */
  function _deContratos() {
    const encerrados = ['encerrado', 'cancelado'];
    const out = [];
    (DB.getAll('contratos') || []).forEach(c => {
      if (!encerrados.includes(c.status)) {
        if (c.dataFim) {
          out.push(_item('contrato', 'contratos:' + c.id + ':dataFim',
            (c.numero ? c.numero + ' · ' : '') + (c.objeto || 'Contrato'),
            c.clienteId, c.dataFim, { entidade: 'contratos', id: c.id },
            { valor: Number(c.valor) || 0 }));
        }
      }
      if (c.validadeLaudo) {
        out.push(_item('laudo', 'contratos:' + c.id + ':validadeLaudo',
          (c.tipoLaudo || 'Laudo') + (c.numero ? ' do contrato ' + c.numero : ''),
          c.clienteId, c.validadeLaudo, { entidade: 'contratos', id: c.id },
          { valor: Number(c.valor) || 0 }));
      }
    });
    return out;
  }

  /* Arquivos com data de validade: ART, certificado, laudo e contrato
     anexados em qualquer ficha. */
  function _deAnexos() {
    if (typeof Anexos === 'undefined') return [];
    return (DB.getAll('anexos') || [])
      .filter(a => !a.removido && a.validade)
      .map(a => {
        const tipo = a.tipo === 'art' ? 'art'
          : (a.tipo === 'laudo' || a.tipo === 'certificado') ? 'laudo'
          : a.tipo === 'contrato' ? 'contrato' : 'arquivo';
        const reg = DB.get(a.entidade, a.registroId);
        return _item(tipo, 'anexos:' + a.id + ':validade',
          a.nome || 'Arquivo', reg?.clienteId || '', a.validade,
          { entidade: 'anexos', id: a.id },
          { onde: Anexos.ondeEsta(a), anexo: true });
      });
  }

  /* A lista inteira, ordenada do mais urgente para o menos. */
  function tudo(dias) {
    const limite = dias == null ? null : Number(dias);
    let lista = [..._deEquipamentos(), ..._deContratos(), ..._deAnexos()]
      .filter(i => i.dias != null);
    if (limite != null) lista = lista.filter(i => i.dias <= limite);
    return lista.sort((a, b) => a.dias - b.dias);
  }

  function resumo(dias) {
    const lista = tudo(dias == null ? 365 : dias);
    const r = { total: lista.length, valor: 0 };
    FAIXAS.forEach(f => { r[f.chave] = lista.filter(i => i.faixa === f.chave).length; });
    r.valor = lista.filter(i => ['vencida', 'critica', 'atencao'].includes(i.faixa))
      .reduce((s, i) => s + (i.valor || 0), 0);
    return r;
  }

  /* ---------- o motor de renovação ---------- */

  /* Já existe negócio aberto para esta mesma validade? A chave gravada
     no negócio é o que impede renovação duplicada. O campo antigo
     leadRenovacaoId dos equipamentos continua valendo, para não criar
     uma segunda oportunidade onde já havia uma. */
  const FECHADOS = ['fechado_ganho', 'fechado_perdido', 'executado'];

  function _temLeadAberto(item) {
    const leads = DB.getAll('leads') || [];
    if (leads.some(l => l.renovacaoChave === item.chave && !FECHADOS.includes(l.status))) return true;
    if (item.origem.entidade === 'equipamentos') {
      const eq = DB.get('equipamentos', item.origem.id);
      const l = eq && eq.leadRenovacaoId ? DB.get('leads', eq.leadRenovacaoId) : null;
      if (l && !FECHADOS.includes(l.status)) return true;
    }
    return false;
  }

  /* O que está na janela do motor e ainda não virou oportunidade. */
  function pendentesDeRenovacao(dias) {
    return tudo(dias == null ? DIAS_MOTOR : dias)
      .filter(i => i.tipo !== 'arquivo')
      .filter(i => !_temLeadAberto(i));
  }

  function _criarLead(item) {
    const cliente = Utils.getClientName(item.clienteId);
    const rotulo = TIPOS[item.tipo]?.label || 'Renovação';
    const quando = item.dias < 0
      ? `venceu há ${Math.abs(item.dias)} dia(s)`
      : item.dias === 0 ? 'vence hoje' : `vence em ${item.dias} dia(s)`;
    const novo = DB.create('leads', {
      titulo: `Renovação · ${rotulo} — ${cliente || 'sem cliente'}`,
      clienteId: item.clienteId || '',
      status: 'lead_identificado',
      valorEstimado: item.valor || 0,
      origemLead: 'Recorrência',
      renovacaoChave: item.chave,
      dataEntrada: Utils.todayStr(),
      observacoes: `${item.titulo} — ${quando} (${Utils.formatDate(item.data)}). Oportunidade criada pelo painel de Validades.`,
    });
    /* Equipamento guarda o vínculo de volta, que é o que a tela de
       Equipamentos já usava para mostrar "no pipeline". */
    if (novo && item.origem.entidade === 'equipamentos') {
      DB.update('equipamentos', item.origem.id, { leadRenovacaoId: novo.id });
    }
    return novo;
  }

  function gerarUma(chave) {
    const item = tudo(365).find(i => i.chave === chave);
    if (!item) { Toast.error('Esta validade não existe mais.'); return; }
    if (_temLeadAberto(item)) { Toast.warning('Já existe uma oportunidade aberta para esta renovação.'); return; }
    _criarLead(item);
    Toast.success('Oportunidade de renovação criada no funil');
    if (typeof App !== 'undefined') { App.updateNotifBadge(); }
    render();
  }

  function gerarTodas() {
    const alvo = pendentesDeRenovacao();
    if (!alvo.length) { Toast.success('Nenhuma renovação pendente: tudo que está vencendo já está no funil.'); return; }
    Confirm.show('Gerar renovações',
      `Criar ${alvo.length} oportunidade(s) de renovação no funil, para o que vence nos próximos ${DIAS_MOTOR} dias (inclui o que já venceu)?`,
      () => {
        alvo.forEach(_criarLead);
        Toast.success(`${alvo.length} oportunidade(s) criada(s) no funil`);
        if (typeof App !== 'undefined') { App.updateNotifBadge(); App.refreshIfNeeded('leads'); }
        render();
      });
  }

  /* Rodado uma vez por sessão, bem depois do boot: só AVISA quantas
     renovações estão esperando. Criar sozinho, sem a pessoa ver, era o
     caminho curto para o funil encher de negócio que ninguém pediu. */
  let _avisouSessao = false;
  function avisarPendentes() {
    if (_avisouSessao) return;
    _avisouSessao = true;
    setTimeout(() => {
      const alvo = pendentesDeRenovacao();
      if (!alvo.length) return;
      const valor = alvo.reduce((s, i) => s + (i.valor || 0), 0);
      Toast.show(`♻️ ${alvo.length} renovação(ões) esperando virar oportunidade`
        + (valor ? ` · ${Utils.formatCurrency(valor)}` : '')
        + '. Abra Projetos › Validades para gerar.', 'warning', 8000);
    }, 1800);
  }

  /* ---------- carteira dos próximos 12 meses (alimenta o Resumo) ---------- */

  function carteira12() {
    const hoje = new Date();
    const meses = [];
    for (let k = 0; k < 12; k++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() + k, 1);
      meses.push({
        chave: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        rotulo: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][d.getMonth()]
          + '/' + String(d.getFullYear()).slice(2),
        qtd: 0, valor: 0,
      });
    }
    const porChave = {};
    meses.forEach(m => { porChave[m.chave] = m; });
    tudo(400).filter(i => i.tipo !== 'arquivo').forEach(i => {
      const ch = (i.data || '').slice(0, 7);
      const m = porChave[ch];
      if (!m) return;
      m.qtd++;
      m.valor += i.valor || 0;
    });
    return { meses, total: meses.reduce((s, m) => s + m.valor, 0), qtd: meses.reduce((s, m) => s + m.qtd, 0) };
  }

  /* ---------- tela ---------- */

  function setFiltro(k, v) { _filtro[k] = v; render(); }
  function setHorizonte(v) { _horizonte = Number(v) || 90; render(); }
  function limparFiltros() { _filtro = { tipo: '', clienteId: '', faixa: '' }; render(); }

  function _lista() {
    let l = tudo(_horizonte);
    if (_filtro.tipo) l = l.filter(i => i.tipo === _filtro.tipo);
    if (_filtro.clienteId) l = l.filter(i => i.clienteId === _filtro.clienteId);
    if (_filtro.faixa) l = l.filter(i => i.faixa === _filtro.faixa);
    return l;
  }

  function _badgePrazo(i) {
    const f = FAIXAS.find(x => x.chave === i.faixa);
    const txt = i.dias < 0 ? `venceu há ${Math.abs(i.dias)}d`
      : i.dias === 0 ? 'vence hoje' : `em ${i.dias}d`;
    return `<span class="badge ${f ? f.badge : 'badge-gray'}">${txt}</span>`;
  }

  function render() {
    const r = resumo(365);
    const lista = _lista();
    const pendentes = pendentesDeRenovacao();
    const clientes = DB.getAll('clientes') || [];
    const comValidade = new Set(tudo(365).map(i => i.clienteId).filter(Boolean));

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Validades e renovações</h2>
        <div class="sec-actions">
          <button class="btn btn-secondary" onclick="Validades.exportCSV()" title="Baixar a lista em planilha">📥 CSV</button>
          <button class="btn btn-primary" onclick="Validades.gerarTodas()"
            title="Cria no funil uma oportunidade para cada validade vencendo que ainda não tem negócio aberto">
            ♻️ Gerar renovações${pendentes.length ? ` (${pendentes.length})` : ''}</button>
        </div>
      </div>

      <div class="kpi-grid mb-4">
        ${FAIXAS.map(f => `
          <div class="kpi-card" style="--kpi-color:${f.cor};cursor:pointer"
            onclick="Validades.setFiltro('faixa','${_filtro.faixa === f.chave ? '' : f.chave}')"
            title="Clique para filtrar">
            <div class="kpi-label">${f.label}</div>
            <div class="kpi-value">${r[f.chave] || 0}</div>
            <div class="kpi-sub">${_filtro.faixa === f.chave ? 'filtro ativo, clique para tirar' : 'clique para filtrar'}</div>
          </div>`).join('')}
        <div class="kpi-card" style="--kpi-color:#7c3aed">
          <div class="kpi-label">Receita em risco</div>
          <div class="kpi-value" style="font-size:19px">${Utils.formatCurrency(r.valor)}</div>
          <div class="kpi-sub">valor das validades até 60 dias</div>
          <div class="kpi-icon">💰</div>
        </div>
      </div>

      ${pendentes.length ? `
      <div class="card mb-4" style="border-left:4px solid var(--danger)">
        <div class="card-body" style="padding:12px 16px">
          <div class="font-bold text-sm mb-2">♻️ ${pendentes.length} renovação(ões) sem oportunidade no funil</div>
          <div class="text-xs text-muted">Cada laudo, inspeção ou contrato vencendo é uma venda que já está combinada com o cliente. Use <strong>Gerar renovações</strong> para criar todas de uma vez, ou o botão ♻️ na linha.</div>
        </div>
      </div>` : ''}

      <div class="card">
        <div class="card-header">
          <div class="filters">
            <select class="filter-select" onchange="Validades.setHorizonte(this.value)">
              ${[30, 60, 90, 180, 365].map(d => `<option value="${d}" ${_horizonte === d ? 'selected' : ''}>Próximos ${d} dias</option>`).join('')}
            </select>
            <select class="filter-select" onchange="Validades.setFiltro('tipo',this.value)">
              <option value="">Todos os tipos</option>
              ${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${_filtro.tipo === k ? 'selected' : ''}>${t.icone} ${t.label}</option>`).join('')}
            </select>
            <select class="filter-select" onchange="Validades.setFiltro('clienteId',this.value)">
              <option value="">Todos os clientes</option>
              ${clientes.filter(c => comValidade.has(c.id)).map(c => `<option value="${c.id}" ${_filtro.clienteId === c.id ? 'selected' : ''}>${Utils.escHtml(c.nome)}</option>`).join('')}
            </select>
            ${(_filtro.tipo || _filtro.clienteId || _filtro.faixa) ? `<button class="btn btn-xs btn-ghost" onclick="Validades.limparFiltros()">limpar filtros</button>` : ''}
          </div>
          <span class="text-sm text-muted">${lista.length} validade(s)</span>
        </div>
        <div class="table-wrap">
          ${lista.length === 0 ? `
            <div class="empty-state">
              <div class="empty-icon">📅</div>
              <div class="empty-title">Nada vencendo ${_filtro.tipo || _filtro.clienteId || _filtro.faixa ? 'neste filtro' : 'nos próximos ' + _horizonte + ' dias'}</div>
              <div class="empty-sub">Esta tela junta inspeção de equipamento, fim de contrato, validade de laudo e arquivo com data. Cadastre a data de validade nos anexos e a periodicidade nos equipamentos para o CRM avisar antes de vencer.</div>
            </div>` : `
          <table class="tbl">
            <thead><tr>
              <th>O que vence</th><th>Tipo</th><th>Cliente</th><th>Data</th><th>Prazo</th><th>Valor</th><th>Ações</th>
            </tr></thead>
            <tbody>
              ${lista.map(i => {
                const t = TIPOS[i.tipo] || TIPOS.arquivo;
                const temLead = _temLeadAberto(i);
                return `<tr>
                  <td><div class="font-bold">${t.icone} ${Utils.escHtml(Utils.truncate(i.titulo, 54))}</div>
                      ${i.onde ? `<div class="text-xs text-muted">${Utils.escHtml(i.onde)}</div>` : ''}
                      ${i.serie ? `<div class="text-xs text-muted">s/n ${Utils.escHtml(i.serie)}</div>` : ''}</td>
                  <td class="text-sm"><span class="badge badge-blue">${Utils.escHtml(t.label)}</span></td>
                  <td class="text-sm">${Utils.escHtml(Utils.getClientName(i.clienteId) || '—')}</td>
                  <td class="text-sm">${Utils.formatDate(i.data)}</td>
                  <td>${_badgePrazo(i)}</td>
                  <td class="text-sm">${i.valor ? Utils.formatCurrency(i.valor) : '—'}</td>
                  <td>
                    <div class="tbl-actions">
                      <button class="btn btn-xs btn-secondary" onclick="Validades.abrirOrigem('${Utils.escJs(i.chave)}')" title="Abrir o registro de origem">↗</button>
                      ${i.tipo === 'arquivo' ? '' : (temLead
                        ? `<span class="badge badge-teal" title="Já existe oportunidade de renovação no funil">no funil</span>`
                        : `<button class="btn btn-xs btn-primary" onclick="Validades.gerarUma('${Utils.escJs(i.chave)}')" title="Criar oportunidade de renovação no funil">♻️</button>`)}
                    </div>
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>`}
        </div>
      </div>
    `;
  }

  function abrirOrigem(chave) {
    const i = tudo(365).find(x => x.chave === chave);
    if (!i) return;
    const { entidade, id } = i.origem;
    if (entidade === 'equipamentos') { App.navigate('equipamentos'); setTimeout(() => Equipamentos.openForm(id), 300); return; }
    if (entidade === 'contratos') { App.navigate('contratos'); setTimeout(() => Contratos.view(id), 300); return; }
    if (entidade === 'anexos') {
      const a = DB.get('anexos', id);
      if (a) Anexos.abrir(a.entidade, a.registroId, '');
      return;
    }
  }

  function exportCSV() {
    const lista = _lista();
    if (!lista.length) { Toast.error('Nada para exportar neste filtro.'); return; }
    const linhas = [['O que vence', 'Tipo', 'Cliente', 'Data', 'Dias', 'Valor']];
    lista.forEach(i => linhas.push([
      i.titulo, (TIPOS[i.tipo] || {}).label || i.tipo,
      Utils.getClientName(i.clienteId) || '', i.data, i.dias, i.valor || 0,
    ]));
    const QUEBRA = String.fromCharCode(10);
    const BOM = String.fromCharCode(65279);   // faz o Excel abrir acento certo
    const csv = linhas.map(r => r.map(x => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(';')).join(QUEBRA);
    const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `validades-${Utils.todayStr()}.csv`;
    a.click();
  }

  function addNew() { App.navigate('equipamentos'); setTimeout(() => Equipamentos.addNew(), 300); }

  return {
    render, tudo, resumo, carteira12, pendentesDeRenovacao, gerarUma, gerarTodas,
    avisarPendentes, abrirOrigem, exportCSV, setFiltro, setHorizonte, limparFiltros,
    addNew, faixaDe, TIPOS, FAIXAS, DIAS_MOTOR, _temLeadAberto, _criarLead,
  };
})();
