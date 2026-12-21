/* ==========================================
   TIMESHEET — Apontamento de horas por serviço
   Alimenta FinNucleo.horasServico() automaticamente
   ========================================== */
const Timesheet = (() => {
  let _filtro = { projetoId:'', funcionarioId:'', de:'', ate:'' };
  let _tab = 'apontar'; // 'apontar' | 'historico'

  function render() {
    const projetos = DB.getAll('projetos').filter(p => p.status === 'em_andamento' || p.status === 'planejado');
    const funcs = DB.getAll('funcionarios').filter(f => f.ativo !== false);

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Timesheet</h2>
        <div class="sec-actions">
          <button class="btn btn-primary btn-sm" onclick="Timesheet.openForm(null)">+ Novo Apontamento</button>
        </div>
      </div>
      <div class="tabs mb-4">
        <button class="tab-btn ${_tab==='apontar'?'active':''}" onclick="Timesheet.setTab('apontar')">Apontamento Rápido</button>
        <button class="tab-btn ${_tab==='historico'?'active':''}" onclick="Timesheet.setTab('historico')">Histórico</button>
        <button class="tab-btn ${_tab==='resumo'?'active':''}" onclick="Timesheet.setTab('resumo')">Resumo por Projeto</button>
      </div>
      <div id="tsContent"></div>`;
    renderTab();
  }

  function setTab(t) { _tab = t; render(); }

  function renderTab() {
    const el = document.getElementById('tsContent'); if (!el) return;
    switch (_tab) {
      case 'apontar':  el.innerHTML = buildApontar(); break;
      case 'historico': el.innerHTML = buildHistorico(); break;
      case 'resumo':   el.innerHTML = buildResumo(); break;
    }
  }

  function buildApontar() {
    const hoje = Utils.todayStr();
    const projetos = DB.getAll('projetos').filter(p => p.status === 'em_andamento' || p.status === 'planejado').sort((a,b) => (a.nome||'').localeCompare(b.nome||''));
    const funcs = DB.getAll('funcionarios').filter(f => f.ativo !== false).sort((a,b) => (a.nome||'').localeCompare(b.nome||''));
    const recentes = DB.getAll('timesheet').filter(t => t.data === hoje).sort((a,b) => (b.created_at||b.id||'').localeCompare(a.created_at||a.id||''));
    const totalHoje = recentes.reduce((s,t) => s + (Number(t.horas)||0), 0);

    return `
      <div class="card mb-4">
        <div class="card-header"><div class="card-title">Apontar horas de hoje (${Utils.formatDate(hoje)})</div></div>
        <div class="card-body">
          <div class="form-row">
            <div class="form-group" style="flex:2"><label class="form-label">Projeto *</label>
              <select class="form-control" id="tsProj">
                <option value="">Selecione o projeto</option>
                ${projetos.map(p => `<option value="${p.id}">${Utils.escHtml(p.nome||p.titulo||'Sem nome')}</option>`).join('')}
              </select>
            </div>
            <div class="form-group" style="flex:2"><label class="form-label">Funcionário</label>
              <select class="form-control" id="tsFunc">
                <option value="">Eu mesmo</option>
                ${funcs.map(f => `<option value="${f.id}">${Utils.escHtml(f.nome)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label class="form-label">Horas *</label>
              <input class="form-control" id="tsHoras" type="number" step="0.5" min="0.5" max="24" placeholder="Ex: 2.5" style="max-width:120px">
            </div>
            <div class="form-group"><label class="form-label">Data</label>
              <input class="form-control" id="tsData" type="date" value="${hoje}">
            </div>
            <div class="form-group" style="flex:2"><label class="form-label">Atividade realizada</label>
              <input class="form-control" id="tsDesc" placeholder="Ex: Levantamento de campo, Elaboração do laudo...">
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="Timesheet.salvarRapido()">Registrar Horas</button>
        </div>
      </div>

      ${recentes.length > 0 ? `
      <div class="card">
        <div class="card-header">
          <div class="card-title">Apontamentos de hoje</div>
          <span class="text-xs text-muted">${totalHoje.toFixed(1)}h total</span>
        </div>
        <div class="table-wrap">
          <table class="tbl"><thead><tr><th>Projeto</th><th>Funcionário</th><th>Horas</th><th>Atividade</th><th>Ações</th></tr></thead>
          <tbody>${recentes.map(t => {
            const proj = DB.get('projetos', t.projetoId);
            const func = t.funcionarioId ? DB.get('funcionarios', t.funcionarioId) : null;
            return `<tr>
              <td class="font-semibold text-sm">${Utils.escHtml(proj?.nome || proj?.titulo || '—')}</td>
              <td class="text-sm">${Utils.escHtml(func?.nome || t.funcionarioNome || t.responsavel || 'Eu')}</td>
              <td class="font-bold">${(Number(t.horas)||0).toFixed(1)}h</td>
              <td class="text-sm text-muted">${Utils.escHtml(Utils.truncate(t.descricao||'', 40))}</td>
              <td><div class="tbl-actions">
                <button class="btn btn-xs btn-secondary" onclick="Timesheet.openForm('${t.id}')">Editar</button>
                <button class="btn btn-xs btn-danger" onclick="Timesheet.remover('${t.id}')">Excluir</button>
              </div></td>
            </tr>`;
          }).join('')}</tbody></table>
        </div>
      </div>` : '<div class="card"><div class="card-body"><div class="empty-state"><div class="empty-title">Nenhum apontamento hoje</div><div class="empty-sub">Registre as horas trabalhadas em cada projeto</div></div></div></div>'}`;
  }

  function buildHistorico() {
    let list = DB.getAll('timesheet');
    const projetos = DB.getAll('projetos');
    const funcs = DB.getAll('funcionarios');
    const projMap = {}; projetos.forEach(p => projMap[p.id] = p);
    const funcMap = {}; funcs.forEach(f => funcMap[f.id] = f);

    const projsUsados = [...new Set(list.map(t => t.projetoId).filter(Boolean))].map(id => projMap[id]).filter(Boolean).sort((a,b) => (a.nome||'').localeCompare(b.nome||''));
    const funcsUsados = [...new Set(list.map(t => t.funcionarioId).filter(Boolean))].map(id => funcMap[id]).filter(Boolean).sort((a,b) => (a.nome||'').localeCompare(b.nome||''));

    if (_filtro.projetoId) list = list.filter(t => t.projetoId === _filtro.projetoId);
    if (_filtro.funcionarioId) list = list.filter(t => t.funcionarioId === _filtro.funcionarioId);
    if (_filtro.de) list = list.filter(t => (t.data||'') >= _filtro.de);
    if (_filtro.ate) list = list.filter(t => (t.data||'') <= _filtro.ate);

    list.sort((a,b) => (b.data||'').localeCompare(a.data||''));
    const totalH = list.reduce((s,t) => s + (Number(t.horas)||0), 0);

    return `
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;gap:8px">
          <div class="filters">
            <select class="filter-select" onchange="Timesheet.setFiltro('projetoId',this.value)">
              <option value="">Todos projetos</option>
              ${projsUsados.map(p => `<option value="${p.id}" ${_filtro.projetoId===p.id?'selected':''}>${Utils.escHtml(p.nome||p.titulo||'')}</option>`).join('')}
            </select>
            <select class="filter-select" onchange="Timesheet.setFiltro('funcionarioId',this.value)">
              <option value="">Todos funcionários</option>
              ${funcsUsados.map(f => `<option value="${f.id}" ${_filtro.funcionarioId===f.id?'selected':''}>${Utils.escHtml(f.nome)}</option>`).join('')}
            </select>
            <input type="date" class="form-control" style="max-width:140px;padding:5px 8px;font-size:12px" value="${_filtro.de}" onchange="Timesheet.setFiltro('de',this.value)" placeholder="De">
            <input type="date" class="form-control" style="max-width:140px;padding:5px 8px;font-size:12px" value="${_filtro.ate}" onchange="Timesheet.setFiltro('ate',this.value)" placeholder="Até">
            ${(_filtro.projetoId||_filtro.funcionarioId||_filtro.de||_filtro.ate) ? `<button class="btn btn-xs btn-ghost" onclick="Timesheet.limparFiltro()">Limpar</button>` : ''}
          </div>
          <span class="text-xs text-muted font-bold">${totalH.toFixed(1)}h em ${list.length} apontamento(s)</span>
        </div>
        <div class="table-wrap">
          ${list.length === 0 ? '<div class="empty-state"><div class="empty-title">Nenhum apontamento encontrado</div></div>' : `
          <table class="tbl"><thead><tr><th>Data</th><th>Projeto</th><th>Funcionário</th><th>Horas</th><th>Atividade</th><th>Ações</th></tr></thead>
          <tbody>${list.map(t => {
            const proj = projMap[t.projetoId];
            const func = funcMap[t.funcionarioId];
            return `<tr>
              <td class="text-sm">${Utils.formatDate(t.data)}</td>
              <td class="font-semibold text-sm">${Utils.escHtml(proj?.nome || proj?.titulo || '—')}</td>
              <td class="text-sm">${Utils.escHtml(func?.nome || t.funcionarioNome || t.responsavel || '—')}</td>
              <td class="font-bold">${(Number(t.horas)||0).toFixed(1)}h</td>
              <td class="text-sm text-muted">${Utils.escHtml(Utils.truncate(t.descricao||'', 50))}</td>
              <td><div class="tbl-actions">
                <button class="btn btn-xs btn-secondary" onclick="Timesheet.openForm('${t.id}')">Editar</button>
                <button class="btn btn-xs btn-danger" onclick="Timesheet.remover('${t.id}')">Excluir</button>
              </div></td>
            </tr>`;
          }).join('')}</tbody></table>`}
        </div>
      </div>`;
  }

  function buildResumo() {
    const projetos = DB.getAll('projetos').filter(p => p.status !== 'cancelado');
    const all = DB.getAll('timesheet');
    const mes = Utils.todayStr().substring(0, 7);

    const rows = projetos.map(p => {
      const apts = all.filter(t => t.projetoId === p.id);
      const aptsMes = apts.filter(t => (t.data||'').startsWith(mes));
      const totalH = apts.reduce((s,t) => s + (Number(t.horas)||0), 0);
      const totalHMes = aptsMes.reduce((s,t) => s + (Number(t.horas)||0), 0);
      const totalCusto = apts.reduce((s,t) => {
        const h = Number(t.horas)||0;
        const ch = Number(t.custoHora)||Number(t.valorHora)||0;
        return s + h * ch;
      }, 0);
      return { p, totalH, totalHMes, totalCusto, count: apts.length };
    }).filter(r => r.count > 0).sort((a,b) => b.totalH - a.totalH);

    const grandTotal = rows.reduce((s,r) => s + r.totalH, 0);
    const grandMes = rows.reduce((s,r) => s + r.totalHMes, 0);
    const grandCusto = rows.reduce((s,r) => s + r.totalCusto, 0);

    return `
      <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="kpi-card" style="--kpi-color:#1D4F8C"><div class="kpi-label">Total Acumulado</div><div class="kpi-value" style="font-size:19px">${grandTotal.toFixed(1)}h</div><div class="kpi-sub">${rows.length} projeto(s)</div></div>
        <div class="kpi-card" style="--kpi-color:#2563eb"><div class="kpi-label">Horas no Mês</div><div class="kpi-value" style="font-size:19px">${grandMes.toFixed(1)}h</div><div class="kpi-sub">${mes}</div></div>
        <div class="kpi-card" style="--kpi-color:#C42B2B"><div class="kpi-label">Custo Total (horas)</div><div class="kpi-value" style="font-size:19px">${Utils.formatCurrency(grandCusto)}</div><div class="kpi-sub">baseado no custo/hora apontado</div></div>
      </div>

      <div class="card mt-4">
        <div class="card-header"><div class="card-title">Horas por Projeto</div></div>
        <div class="table-wrap">
          ${rows.length === 0 ? '<div class="empty-state"><div class="empty-title">Nenhum apontamento registrado</div></div>' : `
          <table class="tbl"><thead><tr><th>Projeto</th><th>Status</th><th>Horas Mês</th><th>Horas Total</th><th>Custo Horas</th><th>Apontamentos</th></tr></thead>
          <tbody>${rows.map(r => `<tr>
            <td class="font-semibold">${Utils.escHtml(r.p.nome||r.p.titulo||'—')}</td>
            <td>${Utils.projectBadge ? Utils.projectBadge(r.p.status) : `<span class="badge badge-gray">${r.p.status||'—'}</span>`}</td>
            <td class="font-bold">${r.totalHMes.toFixed(1)}h</td>
            <td class="font-bold">${r.totalH.toFixed(1)}h</td>
            <td class="text-sm">${Utils.formatCurrency(r.totalCusto)}</td>
            <td class="text-sm text-muted">${r.count}</td>
          </tr>`).join('')}</tbody></table>`}
        </div>
      </div>`;
  }

  function salvarRapido() {
    const projetoId = document.getElementById('tsProj').value;
    if (!projetoId) { Toast.error('Selecione um projeto'); return; }
    const horas = Number(document.getElementById('tsHoras').value);
    if (!horas || horas <= 0) { Toast.error('Horas inválidas'); return; }
    const funcionarioId = document.getElementById('tsFunc').value || null;
    const func = funcionarioId ? DB.get('funcionarios', funcionarioId) : null;
    const custoHora = func ? ((typeof CustoHora !== 'undefined') ? CustoHora.custoHoraDe(funcionarioId) : 0) : 0;
    const data = {
      projetoId,
      funcionarioId,
      funcionarioNome: func?.nome || null,
      horas,
      custoHora,
      data: document.getElementById('tsData').value || Utils.todayStr(),
      descricao: document.getElementById('tsDesc').value.trim()
    };
    DB.create('timesheet', data);
    Toast.success(`${horas}h registradas`);
    document.getElementById('tsHoras').value = '';
    document.getElementById('tsDesc').value = '';
    renderTab();
  }

  function openForm(id) {
    const t = id ? DB.get('timesheet', id) : null;
    const projetos = DB.getAll('projetos').filter(p => p.status !== 'cancelado').sort((a,b) => (a.nome||'').localeCompare(b.nome||''));
    const funcs = DB.getAll('funcionarios').filter(f => f.ativo !== false).sort((a,b) => (a.nome||'').localeCompare(b.nome||''));

    Modal.open({ title: id ? 'Editar Apontamento' : '+ Novo Apontamento', body: `
      <div class="form-row">
        <div class="form-group" style="flex:2"><label class="form-label">Projeto *</label>
          <select class="form-control" id="tsfProj">
            <option value="">Selecione</option>
            ${projetos.map(p => `<option value="${p.id}" ${t?.projetoId===p.id?'selected':''}>${Utils.escHtml(p.nome||p.titulo||'')}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" style="flex:2"><label class="form-label">Funcionário</label>
          <select class="form-control" id="tsfFunc">
            <option value="">Eu mesmo</option>
            ${funcs.map(f => `<option value="${f.id}" ${t?.funcionarioId===f.id?'selected':''}>${Utils.escHtml(f.nome)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label class="form-label">Horas *</label>
          <input class="form-control" id="tsfHoras" type="number" step="0.5" min="0.5" max="24" value="${t?.horas||''}">
        </div>
        <div class="form-group"><label class="form-label">Custo/Hora (R$)</label>
          <input class="form-control" id="tsfCusto" type="text" inputmode="decimal" value="${t?.custoHora ? Utils.moneyToInput(t.custoHora) : ''}" placeholder="Auto do funcionário">
        </div>
        <div class="form-group"><label class="form-label">Data</label>
          <input class="form-control" id="tsfData" type="date" value="${t?.data||Utils.todayStr()}">
        </div>
      </div>
      <div class="form-group"><label class="form-label">Atividade realizada</label>
        <textarea class="form-control" id="tsfDesc" rows="2">${Utils.escHtml(t?.descricao||'')}</textarea>
      </div>`,
      saveCb: () => {
        const projetoId = document.getElementById('tsfProj').value;
        if (!projetoId) { Toast.error('Selecione um projeto'); return; }
        const horas = Number(document.getElementById('tsfHoras').value);
        if (!horas || horas <= 0) { Toast.error('Horas inválidas'); return; }
        const funcionarioId = document.getElementById('tsfFunc').value || null;
        const func = funcionarioId ? DB.get('funcionarios', funcionarioId) : null;
        let custoHora = Utils.parseMoney(document.getElementById('tsfCusto').value);
        if (!custoHora && func && typeof CustoHora !== 'undefined') custoHora = CustoHora.custoHoraDe(funcionarioId);
        const data = {
          projetoId,
          funcionarioId,
          funcionarioNome: func?.nome || null,
          horas,
          custoHora: custoHora || 0,
          data: document.getElementById('tsfData').value || Utils.todayStr(),
          descricao: document.getElementById('tsfDesc').value.trim()
        };
        if (id) { DB.update('timesheet', id, data); Toast.success('Atualizado'); }
        else { DB.create('timesheet', data); Toast.success(`${horas}h registradas`); }
        Modal.close(); renderTab();
      }
    });
  }

  function remover(id) {
    Utils.confirmDelete('este apontamento', () => {
      DB.remove('timesheet', id);
      Toast.success('Removido');
      renderTab();
    });
  }

  function setFiltro(k, v) { _filtro[k] = v; renderTab(); }
  function limparFiltro() { _filtro = { projetoId:'', funcionarioId:'', de:'', ate:'' }; renderTab(); }

  return { render, setTab, salvarRapido, openForm, remover, setFiltro, limparFiltro };
})();
