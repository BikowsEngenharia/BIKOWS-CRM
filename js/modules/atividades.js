/* ==========================================
   ATIVIDADES — Tarefas, ligações, follow-ups
   ========================================== */
const Atividades = (() => {

  let _periodo = 'mes'; // 'mes' | 'trimestre' | 'semestre' | 'ano' | 'tudo'
  let _tab = 'pendentes'; // 'pendentes' | 'concluidas'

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

  let _filter = { status: '', tipo: '', responsavel: '' };
  let _selected = new Set();

  function render() {
    const atividades = DB.getAll('atividades');
    const config = DB.getConfig();
    const periodoLabels = { mes: 'Este Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Este Ano', tudo: 'Tudo' };
    const atividadesFiltradas = _filtrarPorPeriodo(atividades, 'data');

    let list = [...atividades].sort((a, b) => {
      if (!a.data) return 1; if (!b.data) return -1;
      return b.data.localeCompare(a.data);
    });
    if (_tab === 'pendentes') list = list.filter(a => a.status === 'pendente');
    else if (_tab === 'concluidas') list = list.filter(a => a.status === 'concluida');
    if (_filter.tipo) list = list.filter(a => a.tipo === _filter.tipo);
    if (_filter.responsavel) list = list.filter(a => a.responsavel === _filter.responsavel);

    // Pendente/atrasada/hoje são ESTADO ATUAL: uma tarefa atrasada de julho
    // continua atrasada hoje e não pode sumir do painel por causa do período.
    const pendentes = atividades.filter(a => a.status === 'pendente').length;
    const atrasadas = atividades.filter(a => a.status === 'pendente' && Utils.isOverdue(a.data)).length;
    const hoje = atividades.filter(a => a.status === 'pendente' && Utils.isToday(a.data)).length;
    // Concluídas é fluxo — aí sim vale o recorte do período.
    const concluidas = atividadesFiltradas.filter(a => a.status === 'concluida').length;

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Atividades</h2>
        <div class="sec-actions">
          <div style="display:flex;gap:4px;background:var(--surface-2);border-radius:var(--radius);padding:3px;border:1px solid var(--border)">
            ${['mes','trimestre','semestre','ano','tudo'].map(p => `<button onclick="Atividades.setPeriodo('${p}')" style="padding:4px 12px;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;transition:var(--t);${_periodo===p?'background:var(--primary);color:#fff;':'background:transparent;color:var(--text-muted);'}">${periodoLabels[p]}</button>`).join('')}
          </div>
          <button class="btn btn-primary" onclick="Atividades.openForm()">+ Nova Atividade</button>
        </div>
      </div>

      <div class="stats-row mb-4">
        <div class="stat-box" style="cursor:pointer" onclick="Atividades.drillDown('pendentes')"><div class="stat-val">${pendentes}</div><div class="stat-lbl">Pendentes <span style="font-size:10px;opacity:.7">(${periodoLabels[_periodo]})</span></div></div>
        <div class="stat-box" style="border-left:3px solid var(--danger);cursor:pointer" onclick="Atividades.drillDown('atrasadas')"><div class="stat-val text-danger">${atrasadas}</div><div class="stat-lbl">Atrasadas</div></div>
        <div class="stat-box" style="border-left:3px solid var(--warning);cursor:pointer" onclick="Atividades.drillDown('hoje')"><div class="stat-val">${hoje}</div><div class="stat-lbl">Para Hoje</div></div>
        <div class="stat-box" style="cursor:pointer" onclick="Atividades.drillDown('concluidas')"><div class="stat-val text-success">${concluidas}</div><div class="stat-lbl">Concluídas <span style="font-size:10px;opacity:.7">(${periodoLabels[_periodo]})</span></div></div>
      </div>

      <div style="display:flex;gap:0;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;margin-bottom:16px;width:fit-content">
        <button onclick="Atividades.setTab('pendentes')" style="padding:8px 20px;border:none;font-size:13px;font-weight:600;cursor:pointer;transition:var(--t);${_tab==='pendentes'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Pendentes <span style="font-size:11px;opacity:.85">(${pendentes})</span></button>
        <button onclick="Atividades.setTab('concluidas')" style="padding:8px 20px;border:none;border-left:1px solid var(--border);font-size:13px;font-weight:600;cursor:pointer;transition:var(--t);${_tab==='concluidas'?'background:var(--primary);color:#fff;':'background:var(--surface-2);color:var(--text-muted);'}">Concluídas <span style="font-size:11px;opacity:.85">(${concluidas})</span></button>
      </div>

      ${_selected.size > 0 ? `
      <div class="bulk-bar">
        <span class="text-sm font-bold">${_selected.size} selecionada(s)</span>
        <button class="btn btn-sm btn-success" onclick="Atividades.bulkConcluir()">Concluir selecionadas</button>
        <button class="btn btn-sm btn-danger" onclick="Atividades.bulkExcluir()">Excluir selecionadas</button>
        <button class="btn btn-sm btn-ghost" onclick="Atividades.clearSelection()">Cancelar</button>
      </div>` : ''}

      <div class="card">
        <div class="card-header">
          <div class="filters">
            <select class="filter-select" onchange="Atividades.setFilter('tipo',this.value)">
              <option value="">Todos os tipos</option>
              ${Object.entries(Utils.ATIV_TIPO).map(([k,v]) => `<option value="${k}" ${_filter.tipo===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
            </select>
            <select class="filter-select" onchange="Atividades.setFilter('responsavel',this.value)">
              <option value="">Todos os responsáveis</option>
              ${config.responsaveis.map(r => `<option value="${Utils.escHtml(r)}" ${_filter.responsavel===r?'selected':''}>${Utils.escHtml(r)}</option>`).join('')}
            </select>
          </div>
          <span class="text-sm text-muted">${list.length} atividade(s)</span>
        </div>
        <div class="table-wrap">
          ${list.length === 0 ? emptyState() : `
          <table class="tbl">
            <thead><tr>
              <th><input type="checkbox" id="chkAll" onchange="Atividades.toggleAll(this.checked)" title="Selecionar todos"></th>
              <th>Tipo</th><th>Atividade</th><th>Cliente</th><th>Data/Hora</th><th>Responsável</th><th>Prioridade</th><th>Status</th><th>Ações</th>
            </tr></thead>
            <tbody>
              ${list.map(a => {
                const tipo = Utils.ATIV_TIPO[a.tipo] || { icon:'', bg:'#f1f5f9', label: a.tipo };
                const client = Utils.getClientName(a.clienteId);
                const alert = Utils.dateAlert(a.data, a.status);
                const prioColors = { alta: 'badge-red', media: 'badge-yellow', baixa: 'badge-gray' };
                const isSel = _selected.has(a.id);
                return `<tr class="${isSel?'row-selected':''}">
                  <td><input type="checkbox" class="chk-item" ${isSel?'checked':''} onchange="Atividades.toggleSelect('${a.id}',this.checked)"></td>
                  <td>
                    <div style="display:flex;align-items:center;gap:6px">
                      <span style="width:28px;height:28px;border-radius:50%;background:${tipo.bg};display:flex;align-items:center;justify-content:center;font-size:14px">${tipo.icon}</span>
                      <span class="text-xs text-muted">${tipo.label}</span>
                    </div>
                  </td>
                  <td><div class="font-bold" style="max-width:200px">${Utils.escHtml(a.titulo)}${a.recorrencia?` <span style="font-size:10px;background:#7c3aed20;color:#7c3aed;padding:1px 6px;border-radius:3px;font-weight:600">${{diaria:'Diária',semanal:'Semanal',quinzenal:'Quinzenal',mensal:'Mensal'}[a.recorrencia]||''}</span>`:''}</div>${a.descricao ? `<div class="text-xs text-muted">${Utils.escHtml(Utils.truncate(a.descricao,60))}</div>` : ''}</td>
                  <td class="text-sm">${Utils.escHtml(client)}</td>
                  <td class="text-sm">
                    ${a.diaInteiro
                      ? `${Utils.formatDate(a.data)}${a.dataFim && a.dataFim !== a.data ? `<br>↳ ${Utils.formatDate(a.dataFim)}` : ''}<br><span style="font-size:10px;background:#7c3aed20;color:#7c3aed;padding:1px 6px;border-radius:3px;font-weight:600">Dia inteiro</span>`
                      : `${Utils.formatDate(a.data)}<br>${a.hora ? `${a.hora}${a.horaFim ? `–${a.horaFim}` : ''}` : '—'}`
                    }
                    <br>${alert}
                  </td>
                  <td class="text-sm">${Utils.escHtml(a.responsavel||'—')}</td>
                  <td>${a.prioridade ? `<span class="badge ${prioColors[a.prioridade]||'badge-gray'}">${a.prioridade}</span>` : '—'}</td>
                  <td>${Utils.activBadge(a.status)}</td>
                  <td>
                    <div class="tbl-actions">
                      ${a.status === 'pendente' ? `<button class="btn btn-xs btn-success" onclick="Atividades.concluir('${a.id}')">Concluir</button>` : ''}
                      <button class="btn btn-xs btn-secondary" onclick="Atividades.openForm('${a.id}')">Editar</button>
                      <button class="btn btn-xs btn-danger" onclick="Atividades.deleteAtividade('${a.id}')">Excluir</button>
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

  function emptyState() {
    return `<div class="empty-state"><div class="empty-icon"></div><div class="empty-title">Nenhuma atividade</div><button class="btn btn-primary mt-4" onclick="Atividades.openForm()">+ Criar Atividade</button></div>`;
  }

  function setTab(t) { _tab = t; _selected.clear(); render(); }

  function setFilter(k, v) { _filter[k] = v; render(); }

  /* prefill: { clienteId, projetoId, leadId } — usado quando a atividade nasce
     de dentro da ficha de um projeto ou de um cliente, para não redigitar. */
  function openForm(id = null, prefilledDate = null, prefill = {}) {
    const cfg = DB.getConfig();
    const clientes = DB.getAll('clientes').filter(c => c.ativo !== false);
    const leads = DB.getAll('leads').filter(l => !['fechado_perdido'].includes(l.status));
    const projetos = DB.getAll('projetos').filter(p => !['cancelado'].includes(p.status));
    const a = id ? DB.get('atividades', id) : null;
    const isDiaInteiro = a?.diaInteiro || false;
    const defaultDate  = prefilledDate || a?.data || Utils.todayStr();

    const selCliente = a?.clienteId || prefill.clienteId || '';
    const selLead    = a?.leadId || prefill.leadId || '';
    const selProjeto = a?.projetoId || prefill.projetoId || '';
    const clientOpts = clientes.map(c => `<option value="${c.id}" ${selCliente===c.id?'selected':''}>${Utils.escHtml(c.nome)}</option>`).join('');
    const leadOpts   = leads.map(l => `<option value="${l.id}" ${selLead===l.id?'selected':''}>${Utils.escHtml(l.titulo)}</option>`).join('');
    const projOpts   = projetos.map(p => `<option value="${p.id}" ${selProjeto===p.id?'selected':''}>${Utils.escHtml((p.ordemServico?p.ordemServico+' — ':'')+(p.titulo||''))}</option>`).join('');
    const tipoOpts   = Object.entries(Utils.ATIV_TIPO).map(([k,v]) => `<option value="${k}" ${a?.tipo===k?'selected':''}>${v.icon} ${v.label}</option>`).join('');
    const respOpts   = cfg.responsaveis.map(r => `<option value="${Utils.escHtml(r)}" ${a?.responsavel===r?'selected':''}>${Utils.escHtml(r)}</option>`).join('');
    const statusOpts = Object.entries(Utils.ATIV_STATUS).map(([k,v]) => `<option value="${k}" ${(a?.status||'pendente')===k?'selected':''}>${v.label}</option>`).join('');

    Modal.open({
      title: id ? 'Editar Atividade' : 'Nova Atividade',
      body: `
        <div class="form-group">
          <label class="form-label">Título *</label>
          <input class="form-control" id="faTitulo" value="${Utils.escHtml(a?.titulo||'')}" placeholder="Descrição rápida da atividade">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Tipo</label>
            <select class="form-control" id="faTipo">${tipoOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Prioridade</label>
            <select class="form-control" id="faPrioridade">
              <option value="baixa" ${a?.prioridade==='baixa'?'selected':''}>Baixa</option>
              <option value="media" ${(a?.prioridade||'media')==='media'?'selected':''}>Média</option>
              <option value="alta" ${a?.prioridade==='alta'?'selected':''}>Alta</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="form-control" id="faStatus">${statusOpts}</select>
          </div>
        </div>

        <!-- Bloco de período / horário -->
        <div style="background:var(--surface-2,#f8fafc);border:1px solid var(--border);border-radius:10px;padding:14px 16px 10px;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:600;color:var(--text);user-select:none">
              <input type="checkbox" id="faDiaInteiro" ${isDiaInteiro?'checked':''}
                onchange="Atividades._toggleDiaInteiro(this.checked)"
                style="width:16px;height:16px;cursor:pointer;accent-color:var(--primary)">
              Dia inteiro / Período de dias
            </label>
            <span id="faDuracaoInfo" style="font-size:12px;color:var(--primary);font-weight:600;margin-left:auto;background:var(--primary-light,#eff6ff);padding:2px 8px;border-radius:12px;display:none"></span>
          </div>
          <div class="form-row" style="margin-bottom:0;gap:10px">
            <div class="form-group" style="margin-bottom:0">
              <label class="form-label">Data início</label>
              <input class="form-control" id="faData" type="date" value="${defaultDate}"
                onchange="Atividades._calcDuracao()">
            </div>
            <div class="form-group" id="grpDataFim" style="${isDiaInteiro?'':'display:none'};margin-bottom:0">
              <label class="form-label">Data fim</label>
              <input class="form-control" id="faDataFim" type="date" value="${a?.dataFim||defaultDate}"
                onchange="Atividades._calcDuracao()">
            </div>
            <div class="form-group" id="grpHora" style="${isDiaInteiro?'display:none':''};margin-bottom:0">
              <label class="form-label">Hora início</label>
              <input class="form-control" id="faHora" type="time" value="${a?.hora||'09:00'}"
                onchange="Atividades._calcDuracao()">
            </div>
            <div class="form-group" id="grpHoraFim" style="${isDiaInteiro?'display:none':''};margin-bottom:0">
              <label class="form-label">Hora fim <span style="font-size:11px;font-weight:400;color:var(--text-muted)">(opcional)</span></label>
              <input class="form-control" id="faHoraFim" type="time" value="${a?.horaFim||''}"
                onchange="Atividades._calcDuracao()">
            </div>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Responsável</label>
            <select class="form-control" id="faResp"><option value="">—</option>${respOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Cliente (opcional)</label>
            <select class="form-control" id="faCliente"><option value="">—</option>${clientOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Lead (opcional)</label>
            <select class="form-control" id="faLead"><option value="">—</option>${leadOpts}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Projeto (opcional)</label>
            <select class="form-control" id="faProjeto"><option value="">—</option>${projOpts}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Recorrência</label>
            <select class="form-control" id="faRecorrencia">
              <option value="" ${!a?.recorrencia?'selected':''}>Nenhuma</option>
              <option value="diaria" ${a?.recorrencia==='diaria'?'selected':''}>Diária</option>
              <option value="semanal" ${a?.recorrencia==='semanal'?'selected':''}>Semanal</option>
              <option value="quinzenal" ${a?.recorrencia==='quinzenal'?'selected':''}>Quinzenal</option>
              <option value="mensal" ${a?.recorrencia==='mensal'?'selected':''}>Mensal</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Descrição / Detalhes</label>
          <textarea class="form-control" id="faDescricao" rows="3">${Utils.escHtml(a?.descricao||'')}</textarea>
        </div>
      `,
      saveCb: () => saveAtividade(id),
    });
    setTimeout(() => Atividades._calcDuracao(), 50);
  }

  /* Alterna visibilidade dos campos de hora / data fim */
  function _toggleDiaInteiro(checked) {
    const grpHora    = document.getElementById('grpHora');
    const grpHoraFim = document.getElementById('grpHoraFim');
    const grpDataFim = document.getElementById('grpDataFim');
    if (grpHora)    grpHora.style.display    = checked ? 'none' : '';
    if (grpHoraFim) grpHoraFim.style.display = checked ? 'none' : '';
    if (grpDataFim) grpDataFim.style.display = checked ? '' : 'none';
    _calcDuracao();
  }

  /* Calcula e exibe duração em tempo real */
  function _calcDuracao() {
    const info = document.getElementById('faDuracaoInfo');
    if (!info) return;
    const diaInteiro  = document.getElementById('faDiaInteiro')?.checked;
    const dataInicio  = document.getElementById('faData')?.value;
    if (!dataInicio) { info.style.display = 'none'; return; }

    if (diaInteiro) {
      const dataFim = document.getElementById('faDataFim')?.value;
      if (dataFim && dataFim >= dataInicio) {
        const d1   = new Date(dataInicio + 'T00:00:00');
        const d2   = new Date(dataFim + 'T00:00:00');
        const dias = Math.round((d2 - d1) / 86400000) + 1;
        info.textContent  = dias === 1 ? '1 dia' : `${dias} dias`;
        info.style.display = '';
      } else {
        info.textContent  = '1 dia';
        info.style.display = '';
      }
    } else {
      const horaInicio = document.getElementById('faHora')?.value;
      const horaFim    = document.getElementById('faHoraFim')?.value;
      if (horaInicio && horaFim && horaFim > horaInicio) {
        const [h1, m1] = horaInicio.split(':').map(Number);
        const [h2, m2] = horaFim.split(':').map(Number);
        const totalMin = (h2 * 60 + m2) - (h1 * 60 + m1);
        if (totalMin > 0) {
          const h = Math.floor(totalMin / 60);
          const m = totalMin % 60;
          info.textContent  = h > 0 && m > 0 ? `${h}h ${m}min` : h > 0 ? `${h}h` : `${m}min`;
          info.style.display = '';
        } else {
          info.style.display = 'none';
        }
      } else {
        info.style.display = 'none';
      }
    }
  }

  function saveAtividade(id) {
    const titulo = document.getElementById('faTitulo').value.trim();
    if (!titulo) { Toast.error('Título obrigatório'); return; }

    const diaInteiro = document.getElementById('faDiaInteiro')?.checked || false;
    const dataInicio = document.getElementById('faData').value;
    const dataFim    = diaInteiro ? (document.getElementById('faDataFim')?.value || '') : '';
    const hora       = !diaInteiro ? (document.getElementById('faHora')?.value || '') : '';
    const horaFim    = !diaInteiro ? (document.getElementById('faHoraFim')?.value || '') : '';

    if (diaInteiro && dataFim && dataFim < dataInicio) {
      Toast.error('Data fim deve ser igual ou posterior à data início'); return;
    }
    if (!diaInteiro && hora && horaFim && horaFim <= hora) {
      Toast.error('Hora fim deve ser posterior à hora início'); return;
    }

    const data = {
      titulo,
      tipo:        document.getElementById('faTipo').value,
      prioridade:  document.getElementById('faPrioridade').value,
      status:      document.getElementById('faStatus').value,
      data:        dataInicio,
      hora,
      horaFim,
      diaInteiro,
      dataFim,
      responsavel: document.getElementById('faResp').value,
      clienteId:   document.getElementById('faCliente').value,
      leadId:      document.getElementById('faLead').value,
      projetoId:   document.getElementById('faProjeto')?.value || '',
      descricao:   document.getElementById('faDescricao').value,
      recorrencia: document.getElementById('faRecorrencia')?.value || '',
    };
    if (id) { DB.update('atividades', id, data); Toast.success('Atividade atualizada'); }
    else { DB.create('atividades', data); Toast.success('Atividade criada'); }
    Modal.close();
    render();
    App.updateNotifBadge();
  }

  function _proximaData(dataStr, recorrencia) {
    const d = new Date(dataStr + 'T00:00:00');
    if (recorrencia === 'diaria')    d.setDate(d.getDate() + 1);
    else if (recorrencia === 'semanal')   d.setDate(d.getDate() + 7);
    else if (recorrencia === 'quinzenal') d.setDate(d.getDate() + 14);
    else if (recorrencia === 'mensal')    d.setMonth(d.getMonth() + 1);
    else return null;
    return d.toISOString().substring(0, 10);
  }

  function concluir(id) {
    const a = DB.get('atividades', id);
    DB.update('atividades', id, { status: 'concluida' });
    if (a?.recorrencia) {
      const novaData = _proximaData(a.data || Utils.todayStr(), a.recorrencia);
      if (novaData) {
        const clone = { ...a, id: undefined, status: 'pendente', data: novaData };
        if (a.dataFim && a.diaInteiro) clone.dataFim = _proximaData(a.dataFim, a.recorrencia);
        delete clone.id; delete clone.created_at; delete clone.updated_at;
        DB.create('atividades', clone);
        Toast.success('Concluída! Próxima gerada para ' + Utils.formatDate(novaData));
      } else {
        Toast.success('Atividade concluída!');
      }
    } else {
      Toast.success('Atividade concluída!');
    }
    render();
    App.updateNotifBadge();
  }

  function deleteAtividade(id) {
    const a = DB.get('atividades', id);
    Utils.confirmDelete(a?.titulo || 'esta atividade', () => {
      DB.remove('atividades', id);
      Toast.success('Atividade removida');
      _selected.delete(id);
      render();
      App.updateNotifBadge();
    });
  }

  function toggleSelect(id, checked) {
    if (checked) _selected.add(id); else _selected.delete(id);
    render();
  }

  function toggleAll(checked) {
    const atividades = DB.getAll('atividades');
    let list = [...atividades];
    if (_filter.status) list = list.filter(a => a.status === _filter.status);
    if (_filter.tipo) list = list.filter(a => a.tipo === _filter.tipo);
    if (_filter.responsavel) list = list.filter(a => a.responsavel === _filter.responsavel);
    if (checked) list.forEach(a => _selected.add(a.id));
    else _selected.clear();
    render();
  }

  function clearSelection() { _selected.clear(); render(); }

  function bulkConcluir() {
    if (_selected.size === 0) return;
    Confirm.show(`Concluir ${_selected.size} atividade(s)?`, 'Todas serão marcadas como concluídas.', () => {
      _selected.forEach(id => DB.update('atividades', id, { status: 'concluida' }));
      Toast.success(`${_selected.size} atividade(s) concluída(s)!`);
      _selected.clear();
      render();
      App.updateNotifBadge();
    });
  }

  function bulkExcluir() {
    if (_selected.size === 0) return;
    Confirm.show(`Excluir ${_selected.size} atividade(s)?`, 'Esta ação não pode ser desfeita.', () => {
      _selected.forEach(id => DB.remove('atividades', id));
      Toast.success(`${_selected.size} atividade(s) removida(s)!`);
      _selected.clear();
      render();
      App.updateNotifBadge();
    });
  }

  function drillDown(tipo, tipoFiltro) {
    const hoje = Utils.localDateStr(new Date());
    const atividades = DB.getAll('atividades');
    const atividadesFiltradas = _filtrarPorPeriodo(atividades, 'data');
    let title = '', items = [], cols = [], rowFn = () => [];

    if (tipo === 'atrasadas') {
      title = 'Atrasadas';
      items = atividades.filter(a => a.status === 'pendente' && a.data && a.data < hoje);
      cols = ['Atividade', 'Tipo', 'Data', 'Responsável'];
      rowFn = a => [
        Utils.escHtml(a.titulo),
        Utils.escHtml(Utils.ATIV_TIPO?.[a.tipo]?.label || a.tipo || '—'),
        Utils.formatDate(a.data),
        Utils.escHtml(a.responsavel || '—'),
      ];
    } else if (tipo === 'hoje') {
      title = 'Para Hoje';
      items = atividades.filter(a => a.status === 'pendente' && a.data === hoje);
      cols = ['Atividade', 'Tipo', 'Hora', 'Responsável'];
      rowFn = a => [
        Utils.escHtml(a.titulo),
        Utils.escHtml(Utils.ATIV_TIPO?.[a.tipo]?.label || a.tipo || '—'),
        Utils.escHtml(a.hora || '—'),
        Utils.escHtml(a.responsavel || '—'),
      ];
    } else if (tipo === 'pendentes') {
      title = 'Pendentes';
      items = atividades.filter(a => a.status === 'pendente');
      cols = ['Atividade', 'Tipo', 'Data', 'Responsável'];
      rowFn = a => [
        Utils.escHtml(a.titulo),
        Utils.escHtml(Utils.ATIV_TIPO?.[a.tipo]?.label || a.tipo || '—'),
        Utils.formatDate(a.data),
        Utils.escHtml(a.responsavel || '—'),
      ];
    } else if (tipo === 'concluidas') {
      title = 'Concluídas';
      items = atividadesFiltradas.filter(a => a.status === 'concluida');
      cols = ['Atividade', 'Tipo', 'Data Conclusão', 'Responsável'];
      rowFn = a => [
        Utils.escHtml(a.titulo),
        Utils.escHtml(Utils.ATIV_TIPO?.[a.tipo]?.label || a.tipo || '—'),
        Utils.formatDate(a.data),
        Utils.escHtml(a.responsavel || '—'),
      ];
    } else if (tipo === 'por_tipo') {
      const tipoLabel = Utils.ATIV_TIPO?.[tipoFiltro]?.label || tipoFiltro || '—';
      title = `Tipo: ${tipoLabel}`;
      items = atividadesFiltradas.filter(a => a.tipo === tipoFiltro);
      cols = ['Atividade', 'Data', 'Responsável'];
      rowFn = a => [
        Utils.escHtml(a.titulo),
        Utils.formatDate(a.data),
        Utils.escHtml(a.responsavel || '—'),
      ];
    }

    if (!items) return;
    Modal.open({
      title: `${title} — ${items.length} registro(s)`,
      body: `
        <div style="max-height:55vh;overflow-y:auto">
          <table class="tbl" style="width:100%;border-collapse:collapse;font-size:13px">
            <thead><tr style="background:var(--surface-2,#f8fafc);position:sticky;top:0">
              ${cols.map(c=>`<th style="padding:8px 12px;text-align:left;font-weight:600;color:var(--text-muted);border-bottom:1px solid var(--border)">${c}</th>`).join('')}
            </tr></thead>
            <tbody>${items.length ? items.map(item => {
              const cells = rowFn(item);
              return `<tr style="border-bottom:1px solid var(--border);cursor:pointer"
                onmouseover="this.style.background='var(--surface-2)'" onmouseout="this.style.background=''">
                ${cells.map(v=>`<td style="padding:8px 12px">${v}</td>`).join('')}</tr>`;
            }).join('') : `<tr><td colspan="${cols.length}" style="padding:32px;text-align:center;color:var(--text-muted)">Nenhum registro</td></tr>`}
            </tbody>
          </table>
        </div>`,
      saveCb: null,
    });
    setTimeout(() => { const f=document.getElementById('modalFoot'); if(f) f.style.display='none'; }, 0);
  }

  function addNew() { openForm(); }

  return { render, openForm, saveAtividade, concluir, deleteAtividade, setFilter, setTab, addNew, toggleSelect, toggleAll, clearSelection, bulkConcluir, bulkExcluir, setPeriodo, drillDown, _toggleDiaInteiro, _calcDuracao };
})();
