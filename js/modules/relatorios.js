/* ==========================================
   RELATÓRIOS — Análise e indicadores
   ========================================== */
const Relatorios = (() => {

  let _tab = 'comercial';
  let _periodo = 'mes'; // 'mes' | 'trimestre' | 'semestre' | 'ano' | 'tudo'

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

  function render() {
    const periodoLabels = { mes: 'Este Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Este Ano', tudo: 'Tudo' };
    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Relatórios</h2>
        <div class="sec-actions">
          <div style="display:flex;gap:4px;background:var(--surface-2);border-radius:var(--radius);padding:3px;border:1px solid var(--border)">
            ${['mes','trimestre','semestre','ano','tudo'].map(p => `<button onclick="Relatorios.setPeriodo('${p}')" style="padding:4px 12px;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;transition:var(--t);${_periodo===p?'background:var(--primary);color:#fff;':'background:transparent;color:var(--text-muted);'}">${periodoLabels[p]}</button>`).join('')}
          </div>
          <button class="btn btn-secondary" onclick="Relatorios.exportarCSV()">📥 Exportar CSV</button>
          <button class="btn btn-secondary" onclick="Relatorios.exportarPDF()">📄 Exportar PDF</button>
          <button class="btn btn-secondary" onclick="window.print()">🖨 Imprimir</button>
        </div>
      </div>
      <div class="tabs">
        <button class="tab-btn ${_tab==='comercial'?'active':''}" onclick="Relatorios.setTab('comercial')">📊 Comercial</button>
        <button class="tab-btn ${_tab==='financeiro'?'active':''}" onclick="Relatorios.setTab('financeiro')">💰 Financeiro</button>
        <button class="tab-btn ${_tab==='operacional'?'active':''}" onclick="Relatorios.setTab('operacional')">🔧 Operacional</button>
        <button class="tab-btn ${_tab==='clientes'?'active':''}" onclick="Relatorios.setTab('clientes')">🏢 Clientes</button>
        <button class="tab-btn ${_tab==='licitacoes'?'active':''}" onclick="Relatorios.setTab('licitacoes')">🏛 Licitações</button>
        <button class="tab-btn ${_tab==='margem'?'active':''}" onclick="Relatorios.setTab('margem')">📊 Margem</button>
        <button class="tab-btn ${_tab==='comissoes'?'active':''}" onclick="Relatorios.setTab('comissoes')">💰 Comissões</button>
      </div>
      <div id="relContent">${renderTab()}</div>
    `;

    renderCharts();
  }

  function setTab(tab) {
    _tab = tab;
    render();
  }

  function renderTab() {
    if (_tab === 'comercial') return renderComercial();
    if (_tab === 'financeiro') return renderFinanceiro();
    if (_tab === 'operacional') return renderOperacional();
    if (_tab === 'clientes') return renderClientesTab();
    if (_tab === 'licitacoes') return renderLicitacoesTab();
    if (_tab === 'margem') return renderMargemTab();
    if (_tab === 'comissoes') return renderComissoesTab();
    return '';
  }

  function renderComercial() {
    const leadsAll = DB.getAll('leads');
    const leads = _filtrarPorPeriodo(leadsAll, 'dataEntrada');
    // Ganhos/perdidos do período contam pela data da DECISÃO, não da entrada.
    const ganhosPeriodo = _filtrarPorPeriodo(leadsAll.filter(l => ['fechado_ganho','executado'].includes(l.status)), 'dataMudancaStatus');
    const perdidosPeriodo = _filtrarPorPeriodo(leadsAll.filter(l => l.status === 'fechado_perdido'), 'dataMudancaStatus');
    const ganhos = ganhosPeriodo;
    const perdidos = perdidosPeriodo;
    // Pipeline ativo é foto do agora, não recorte de quem entrou no período.
    const ativos = leadsAll.filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status));
    const decididos = ganhos.length + perdidos.length;
    const taxa = decididos ? ((ganhos.length/decididos)*100).toFixed(1) : 0;
    const _valorGanho = l => Number(l.valorFechado) || Number(l.valorEstimado) || 0;
    const ticketMedio = ganhos.length ? ganhos.reduce((a,l)=>a+_valorGanho(l),0) / ganhos.length : 0;
    const byStatus = Utils.groupBy(leads, 'status');
    const byOrigem = Utils.groupBy(leads, 'origemLead');
    const bySegmento = Utils.groupBy(leads, 'segmento');
    const byResp = Utils.groupBy(leads, 'responsavel');
    const byMotivo = Utils.groupBy(perdidos, 'motivoPerda');

    return `
      <div class="kpi-grid mb-4">
        <div class="kpi-card" style="--kpi-color:#1a56db"><div class="kpi-label">Total de Leads</div><div class="kpi-value">${leads.length}</div></div>
        <div class="kpi-card" style="--kpi-color:#10b981"><div class="kpi-label">Taxa de Conversão</div><div class="kpi-value">${taxa}%</div></div>
        <div class="kpi-card" style="--kpi-color:#f59e0b"><div class="kpi-label">Ticket Médio</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(ticketMedio)}</div></div>
        <div class="kpi-card" style="--kpi-color:#8b5cf6"><div class="kpi-label">Pipeline Ativo</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(Utils.sum(ativos,'valorEstimado'))}</div></div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Leads por Status</div></div>
          <div class="card-body"><div id="rChartStatus"></div></div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Origem dos Leads</div></div>
          <div class="card-body"><div id="rChartOrigem"></div></div>
        </div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Performance por Responsável</div></div>
          <div class="card-body">
            <table class="tbl">
              <thead><tr><th>Responsável</th><th>Total Leads</th><th>Ganhos</th><th>Tx. Conversão</th><th>Valor Fechado</th></tr></thead>
              <tbody>
                ${Object.entries(byResp).map(([resp, rLeads]) => {
                  const rGanhos = rLeads.filter(l=>['fechado_ganho','executado'].includes(l.status));
                  const tx = ((rGanhos.length/rLeads.length)*100).toFixed(0);
                  return `<tr>
                    <td class="font-bold">${Utils.escHtml(resp||'N/D')}</td>
                    <td>${rLeads.length}</td>
                    <td><span class="badge badge-green">${rGanhos.length}</span></td>
                    <td>${tx}%</td>
                    <td class="font-bold text-primary">${Utils.formatCurrency(rGanhos.reduce((a,l)=>a+_valorGanho(l),0))}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Motivos de Perda</div></div>
          <div class="card-body">
            ${perdidos.length === 0 ? '<div class="empty-state"><div class="empty-sub">Nenhum lead perdido</div></div>' :
            `<table class="tbl">
              <thead><tr><th>Motivo</th><th>Qtd</th><th>% do Total Perdido</th></tr></thead>
              <tbody>
                ${Object.entries(byMotivo).sort((a,b)=>b[1].length-a[1].length).map(([motivo, list]) => `<tr>
                  <td>${Utils.escHtml(motivo||'N/D')}</td>
                  <td>${list.length}</td>
                  <td><div class="progress" style="min-width:80px"><div class="progress-fill" style="width:${(list.length/perdidos.length*100).toFixed(0)}%;background:var(--danger)"></div></div></td>
                </tr>`).join('')}
              </tbody>
            </table>`}
          </div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">Leads por Segmento</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead><tr><th>Segmento</th><th>Total</th><th>Ativos</th><th>Ganhos</th><th>Valor Estimado</th><th>Valor Fechado</th></tr></thead>
            <tbody>
              ${Object.entries(bySegmento).sort((a,b)=>b[1].length-a[1].length).map(([seg, sLeads]) => {
                const sAtivos = sLeads.filter(l=>!['fechado_ganho','executado','fechado_perdido'].includes(l.status));
                const sGanhos = sLeads.filter(l=>['fechado_ganho','executado'].includes(l.status));
                return `<tr>
                  <td><span class="badge badge-blue">${Utils.escHtml(seg)}</span></td>
                  <td>${sLeads.length}</td>
                  <td>${sAtivos.length}</td>
                  <td>${sGanhos.length}</td>
                  <td>${Utils.formatCurrency(Utils.sum(sAtivos,'valorEstimado'))}</td>
                  <td class="font-bold text-success">${Utils.formatCurrency(Utils.sum(sGanhos,'valorFechado'))}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderFinanceiro() {
    const recebiveis = DB.getAll('recebiveis');
    /* Mesma fonte do Financeiro. A soma propria que existia aqui ignorava o
       recebimento registrado dentro do servico e contava parcela cancelada. */
    const _c = (typeof FinNucleo !== 'undefined') ? FinNucleo.carteira() : null;
    let totalRecebido = 0, totalPendente = 0, totalVencido = 0;
    if (_c) {
      totalRecebido = _c.recebido;
      totalVencido  = _c.vencido;
      totalPendente = _c.aReceber - _c.vencido;
    } else recebiveis.forEach(r => {
      (r.parcelas||[]).forEach(p => {
        if (p.status==='recebido') totalRecebido += p.valor;
        else if (Utils.isOverdue(p.vencimento)) totalVencido += p.valor;
        else totalPendente += p.valor;
      });
    });
    const totalGeral = totalRecebido + totalPendente + totalVencido;
    const txRecebimento = totalGeral > 0 ? ((totalRecebido/totalGeral)*100).toFixed(1) : 0;

    const leads = DB.getAll('leads');
    const ganhos = leads.filter(l => l.status === 'fechado_ganho');
    const perdidos = leads.filter(l => l.status === 'fechado_perdido');
    const receitaFechada = Utils.sum(ganhos, 'valorFechado');

    return `
      <div class="kpi-grid mb-4">
        <div class="kpi-card" style="--kpi-color:#10b981"><div class="kpi-label">Recebido</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(totalRecebido)}</div><div class="kpi-sub">${txRecebimento}% do total</div></div>
        <div class="kpi-card" style="--kpi-color:#ef4444"><div class="kpi-label">Inadimplente</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(totalVencido)}</div><div class="kpi-icon">⚠</div></div>
        <div class="kpi-card" style="--kpi-color:#f59e0b"><div class="kpi-label">A Vencer</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(totalPendente)}</div></div>
        <div class="kpi-card" style="--kpi-color:#1a56db"><div class="kpi-label">Receita Negócios Ganhos</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(receitaFechada)}</div></div>
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">Situação dos Recebíveis</div></div>
        <div class="card-body"><div id="rChartReceb"></div></div>
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">Recebíveis por Cliente</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead><tr><th>Cliente</th><th>Total Contrato</th><th>Recebido</th><th>Pendente</th><th>Vencido</th><th>% Recebido</th></tr></thead>
            <tbody>
              ${recebiveis.map(r => {
                const cliente = DB.get('clientes', r.clienteId);
                let rec = 0, pend = 0, venc = 0;
                (r.parcelas||[]).forEach(p => {
                  if (p.status==='recebido') rec += p.valor;
                  else if (Utils.isOverdue(p.vencimento)) venc += p.valor;
                  else pend += p.valor;
                });
                const total = rec + pend + venc;
                const pct = total > 0 ? Math.round(rec/total*100) : 0;
                return `<tr>
                  <td><div class="font-bold">${Utils.escHtml(cliente?.nome||'—')}</div><div class="text-xs text-muted">${Utils.escHtml(r.descricao||'')}</div></td>
                  <td>${Utils.formatCurrency(total)}</td>
                  <td class="text-success font-bold">${Utils.formatCurrency(rec)}</td>
                  <td class="text-warning">${Utils.formatCurrency(pend)}</td>
                  <td class="text-danger">${venc > 0 ? Utils.formatCurrency(venc) : '—'}</td>
                  <td><div class="progress" style="min-width:80px"><div class="progress-fill" style="width:${pct}%"></div></div> ${pct}%</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderOperacional() {
    const projetos = DB.getAll('projetos');
    const atividades = DB.getAll('atividades');

    const statusGroups = Utils.groupBy(projetos, 'status');
    const atrasados = projetos.filter(p => p.status==='em_andamento' && Utils.isOverdue(p.prazo));

    return `
      <div class="kpi-grid mb-4">
        <div class="kpi-card" style="--kpi-color:#3b82f6"><div class="kpi-label">Em Andamento</div><div class="kpi-value">${projetos.filter(p=>p.status==='em_andamento').length}</div></div>
        <div class="kpi-card" style="--kpi-color:#ef4444"><div class="kpi-label">Atrasados</div><div class="kpi-value">${atrasados.length}</div></div>
        <div class="kpi-card" style="--kpi-color:#10b981"><div class="kpi-label">Concluídos</div><div class="kpi-value">${projetos.filter(p=>p.status==='concluido').length}</div></div>
        <div class="kpi-card" style="--kpi-color:#8b5cf6"><div class="kpi-label">Valor Ativo</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(Utils.sum(projetos.filter(p=>p.status==='em_andamento'),'valor'))}</div></div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Status dos Projetos</div></div>
          <div class="card-body"><div id="rChartProjStatus"></div></div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Atividades por Status</div></div>
          <div class="card-body"><div id="rChartAtivStatus"></div></div>
        </div>
      </div>

      ${atrasados.length > 0 ? `<div class="card mb-4">
        <div class="card-header"><div class="card-title" style="color:var(--danger)">⚠ Projetos Atrasados</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead><tr><th>Projeto</th><th>Cliente</th><th>Responsável</th><th>Prazo</th><th>Atraso</th><th>Valor</th></tr></thead>
            <tbody>
              ${atrasados.map(p => {
                const dias = Math.abs(Utils.daysUntil(p.prazo));
                return `<tr>
                  <td class="font-bold">${Utils.escHtml(p.titulo)}</td>
                  <td>${Utils.escHtml(Utils.getClientName(p.clienteId))}</td>
                  <td>${Utils.escHtml(p.responsavel||'—')}</td>
                  <td class="text-danger">${Utils.formatDate(p.prazo)}</td>
                  <td><span class="badge badge-red">${dias} dias</span></td>
                  <td>${Utils.formatCurrency(p.valor)}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>` : ''}

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">📜 Status das ARTs por Projeto</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead><tr><th>OS</th><th>Projeto</th><th>Cliente</th><th>ART Nº</th><th>Status ART</th><th>Engenheiro</th></tr></thead>
            <tbody>
              ${projetos.filter(p => p.status === 'em_andamento').map(p => {
                const artOk = p.art?.numero && p.art?.status === 'registrada';
                return `<tr>
                  <td class="text-xs font-bold" style="color:var(--primary)">${Utils.escHtml(p.ordemServico||'—')}</td>
                  <td class="font-bold text-sm">${Utils.escHtml(p.titulo)}</td>
                  <td class="text-sm">${Utils.escHtml(Utils.getClientName(p.clienteId))}</td>
                  <td class="text-sm">${p.art?.numero ? Utils.escHtml(p.art.numero) : '<span style="color:#ef4444">Sem ART</span>'}</td>
                  <td>${p.art?.status ? `<span class="badge ${artOk?'badge-green':'badge-yellow'}">${p.art.status}</span>` : '<span class="badge badge-red">pendente</span>'}</td>
                  <td class="text-sm">${Utils.escHtml(p.art?.engResponsavel||'—')}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="6" class="text-muted text-center">Nenhum projeto em andamento</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderClientesTab() {
    const clientes = DB.getAll('clientes');
    const leads = DB.getAll('leads');
    const projetos = DB.getAll('projetos');

    const bySegmento = Utils.groupBy(clientes, 'segmento');
    const byEstado = Utils.groupBy(clientes.filter(c=>c.estado), 'estado');

    return `
      <div class="stats-row mb-4">
        <div class="stat-box"><div class="stat-val">${clientes.length}</div><div class="stat-lbl">Total de Clientes</div></div>
        <div class="stat-box"><div class="stat-val">${clientes.filter(c=>c.ativo!==false).length}</div><div class="stat-lbl">Ativos</div></div>
        <div class="stat-box"><div class="stat-val">${Object.keys(bySegmento).length}</div><div class="stat-lbl">Segmentos</div></div>
        <div class="stat-box"><div class="stat-val">${Object.keys(byEstado).length}</div><div class="stat-lbl">Estados</div></div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Clientes por Segmento</div></div>
          <div class="card-body"><div id="rChartCliSeg"></div></div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Clientes por Estado</div></div>
          <div class="card-body">
            <table class="tbl">
              <thead><tr><th>Estado</th><th>Clientes</th><th>%</th></tr></thead>
              <tbody>
                ${Object.entries(byEstado).sort((a,b)=>b[1].length-a[1].length).slice(0,10).map(([estado, list]) =>
                  `<tr><td class="font-bold">${Utils.escHtml(estado)}</td><td>${list.length}</td><td><div class="progress"><div class="progress-fill" style="width:${(list.length/clientes.length*100).toFixed(0)}%"></div></div></td></tr>`
                ).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div class="card-title">Top Clientes por Receita</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead><tr><th>Cliente</th><th>Segmento</th><th>Leads</th><th>Projetos</th><th>Receita Fechada</th></tr></thead>
            <tbody>
              ${clientes.map(c => {
                const cLeads = leads.filter(l=>l.clienteId===c.id);
                const cGanhos = cLeads.filter(l=>l.status==='fechado_ganho');
                const cProj = projetos.filter(p=>p.clienteId===c.id).length;
                return { c, receita: Utils.sum(cGanhos,'valorFechado'), leads: cLeads.length, proj: cProj };
              }).sort((a,b)=>b.receita-a.receita).slice(0,10).map(({c,receita,leads:lc,proj}) =>
                `<tr>
                  <td class="font-bold">${Utils.escHtml(c.nome)}</td>
                  <td>${c.segmento?`<span class="badge badge-blue">${Utils.escHtml(c.segmento)}</span>`:'—'}</td>
                  <td>${lc}</td>
                  <td>${proj}</td>
                  <td class="font-bold text-success">${receita > 0 ? Utils.formatCurrency(receita) : '—'}</td>
                </tr>`
              ).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderCharts() {
    const leads = DB.getAll('leads');
    const projetos = DB.getAll('projetos');
    const atividades = DB.getAll('atividades');
    const recebiveis = DB.getAll('recebiveis');

    if (_tab === 'comercial') {
      const byStatus = Utils.groupBy(leads, 'status');
      Charts.bar({
        containerId: 'rChartStatus',
        data: Object.entries(Utils.LEAD_STATUS).map(([k,v]) => ({
          label: v.label.replace(/[^a-zA-Záéíóúãõ ]/g,'').trim().slice(0,10),
          value: (byStatus[k]||[]).length,
          color: v.color,
        })).filter(d => d.value > 0),
        height: 200,
      });

      const byOrigem = Utils.groupBy(leads, 'origemLead');
      Charts.donut({
        containerId: 'rChartOrigem',
        data: Object.entries(byOrigem).map(([k,v]) => ({ label: k||'N/D', value: v.length })),
        size: 160,
      });
    }

    if (_tab === 'financeiro') {
      let r = 0, p = 0, v = 0;
      recebiveis.forEach(rec => (rec.parcelas||[]).forEach(parc => {
        if (parc.status==='recebido') r+=parc.valor;
        else if (Utils.isOverdue(parc.vencimento)) v+=parc.valor;
        else p+=parc.valor;
      }));
      Charts.donut({
        containerId: 'rChartReceb',
        data: [{ label:'Recebido',value:r,color:'#10b981'},{label:'A Vencer',value:p,color:'#f59e0b'},{label:'Vencido',value:v,color:'#ef4444'}].filter(d=>d.value>0),
        size: 160,
      });
    }

    if (_tab === 'operacional') {
      const byProj = Utils.groupBy(projetos, 'status');
      Charts.donut({
        containerId: 'rChartProjStatus',
        data: Object.entries(Utils.PROJ_STATUS).map(([k,v]) => ({ label: v.label, value: (byProj[k]||[]).length })).filter(d=>d.value>0),
        size: 160,
      });

      const byAtiv = Utils.groupBy(atividades, 'status');
      Charts.donut({
        containerId: 'rChartAtivStatus',
        data: Object.entries(Utils.ATIV_STATUS).map(([k,v]) => ({ label: v.label, value: (byAtiv[k]||[]).length })).filter(d=>d.value>0),
        size: 160,
      });
    }

    if (_tab === 'clientes') {
      const clientes = DB.getAll('clientes');
      const bySegmento = Utils.groupBy(clientes, 'segmento');
      Charts.donut({
        containerId: 'rChartCliSeg',
        data: Object.entries(bySegmento).map(([k,v]) => ({ label: k||'N/D', value: v.length })),
        size: 160,
      });
    }
  }

  function renderLicitacoesTab() {
    const lics = DB.getAll('licitacoes');
    const ganhou = lics.filter(l => l.status === 'ganhou');
    const perdeu = lics.filter(l => l.status === 'perdeu');
    const emAndamento = lics.filter(l => !Utils.licEncerrada(l.status));
    const taxa = lics.length > 0 ? ((ganhou.length / lics.length)*100).toFixed(1) : 0;
    const valorGanho = ganhou.reduce((s,l) => s + (l.valorAdjudicado||l.valorProposta||0), 0);
    const valorDisputa = emAndamento.reduce((s,l) => s + (l.valorEstimado||0), 0);
    const valorPerdido = perdeu.reduce((s,l) => s + (l.valorEstimado||0), 0);

    // Agrupar por modalidade
    const byModalidade = {};
    lics.forEach(l => {
      const m = l.modalidade || 'Não informada';
      if (!byModalidade[m]) byModalidade[m] = { total:0, ganhou:0, perdeu:0, valor:0 };
      byModalidade[m].total++;
      if (l.status === 'ganhou') { byModalidade[m].ganhou++; byModalidade[m].valor += l.valorAdjudicado||l.valorProposta||0; }
      if (l.status === 'perdeu') byModalidade[m].perdeu++;
    });

    // Agrupar por status
    const byStatus = {};
    lics.forEach(l => { byStatus[l.status] = (byStatus[l.status]||0) + 1; });

    // Por mês (últimos 12 meses)
    const meses = {};
    for (let i = 11; i >= 0; i--) {
      /* setMonth() cru estourava o dia: rodando no dia 31, fevereiro sumia
         do relatorio e marco entrava duas vezes. */
      const d = Utils.addMonths(new Date(), -i);
      meses[Utils.localMonthStr(d)] = { label: Utils.monthLabel(-i), ganhou: 0, perdeu: 0, valor: 0 };
    }
    lics.forEach(l => {
      const m = l.dataAbertura?.substring(0,7);
      if (m && meses[m]) {
        if (l.status === 'ganhou') { meses[m].ganhou++; meses[m].valor += l.valorAdjudicado||l.valorProposta||0; }
        if (l.status === 'perdeu') meses[m].perdeu++;
      }
    });

    return `
      <div class="kpi-grid mb-4">
        <div class="kpi-card" style="--kpi-color:#0f766e"><div class="kpi-label">Em Disputa</div><div class="kpi-value">${emAndamento.length}</div><div class="kpi-sub">${Utils.formatCurrency(valorDisputa)}</div></div>
        <div class="kpi-card" style="--kpi-color:#10b981"><div class="kpi-label">Ganhas</div><div class="kpi-value">${ganhou.length}</div><div class="kpi-sub">${Utils.formatCurrency(valorGanho)} adjudicado</div></div>
        <div class="kpi-card" style="--kpi-color:#ef4444"><div class="kpi-label">Perdidas</div><div class="kpi-value">${perdeu.length}</div><div class="kpi-sub">${Utils.formatCurrency(valorPerdido)} perdido</div></div>
        <div class="kpi-card" style="--kpi-color:#7c3aed"><div class="kpi-label">Taxa de Vitória</div><div class="kpi-value">${taxa}%</div><div class="kpi-sub">${lics.length} disputadas total</div></div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Por Modalidade</div></div>
          <div class="card-body">
            <table class="tbl">
              <thead><tr><th>Modalidade</th><th>Total</th><th>Ganhas</th><th>Perdidas</th><th>Taxa</th><th>Valor Ganho</th></tr></thead>
              <tbody>
                ${Object.entries(byModalidade).sort((a,b)=>b[1].total-a[1].total).map(([mod, d]) => {
                  const tx = d.total > 0 ? Math.round(d.ganhou/d.total*100) : 0;
                  const cor = tx >= 40 ? '#10b981' : tx >= 20 ? '#f59e0b' : '#ef4444';
                  return `<tr>
                    <td class="font-bold text-sm">${Utils.escHtml(mod)}</td>
                    <td style="text-align:center">${d.total}</td>
                    <td style="text-align:center;color:#10b981;font-weight:700">${d.ganhou}</td>
                    <td style="text-align:center;color:#ef4444">${d.perdeu}</td>
                    <td style="text-align:center;font-weight:700;color:${cor}">${tx}%</td>
                    <td class="text-primary font-bold">${d.valor > 0 ? Utils.formatCurrency(d.valor) : '—'}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Por Status</div></div>
          <div class="card-body">
            ${Object.entries(byStatus).map(([st, n]) => {
              const pct = Math.round(n/lics.length*100);
              const colors = { ganhou:'#10b981', perdeu:'#ef4444', deserta:'#94a3b8', cancelada:'#94a3b8', em_analise:'#3b82f6', identificada:'#64748b', habilitacao:'#7c3aed', proposta_preparando:'#d97706', proposta_enviada:'#ea580c', sessao_realizada:'#0891b2', recurso:'#ca8a04' };
              const cor = colors[st] || '#64748b';
              return `<div style="margin-bottom:10px">
                <div style="display:flex;justify-content:space-between;margin-bottom:3px">
                  <span class="text-sm">${st}</span>
                  <span class="text-sm font-bold">${n} (${pct}%)</span>
                </div>
                <div style="height:8px;background:var(--border);border-radius:99px">
                  <div style="width:${pct}%;height:100%;background:${cor};border-radius:99px"></div>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">Histórico por Mês (últimos 12 meses)</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead><tr><th>Mês</th><th>Ganhas</th><th>Perdidas</th><th>Valor Adjudicado</th></tr></thead>
            <tbody>
              ${Object.entries(meses).reverse().filter(([,d]) => d.ganhou+d.perdeu > 0).map(([,d]) => `<tr>
                <td class="text-sm">${d.label}</td>
                <td style="text-align:center;color:#10b981;font-weight:700">${d.ganhou}</td>
                <td style="text-align:center;color:#ef4444">${d.perdeu}</td>
                <td class="font-bold text-primary">${d.valor > 0 ? Utils.formatCurrency(d.valor) : '—'}</td>
              </tr>`).join('') || '<tr><td colspan="4" class="text-muted text-center">Nenhuma licitação encerrada nos últimos 12 meses</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      ${lics.length === 0 ? '<div class="empty-state"><div class="empty-icon">🏛</div><div class="empty-title">Nenhuma licitação cadastrada</div><button class="btn btn-primary mt-4" onclick="App.navigate(\'licitacoes\')">Ir para Licitações</button></div>' : ''}
    `;
  }

  function renderMargemTab() {
    const projetos = DB.getAll('projetos');
    const recebiveis = DB.getAll('recebiveis');

    // Helper: soma recebimentos de um projeto
    const receitaProjeto = (projetoId) => {
      let total = 0;
      recebiveis.filter(r => r.projetoId === projetoId).forEach(r => {
        (r.parcelas||[]).forEach(p => { if (p.status === 'recebido') total += p.valor||0; });
      });
      return total;
    };

    // Calcular margem por projeto
    const projetosComMargem = projetos.map(p => {
      const receita = receitaProjeto(p.id) || p.valor || 0;
      const custo = p.custoEstimado || p.custoReal || 0;
      const margem = receita - custo;
      const margemPct = receita > 0 ? (margem / receita) * 100 : null;
      const tipoServico = p.tipoServico || p.segmento || 'Não classificado';
      return { ...p, receita, custo, margem, margemPct, tipoServico };
    }).filter(p => p.receita > 0 || p.custo > 0);

    // Verificar se há dados suficientes
    if (projetosComMargem.length === 0) {
      return `
        <div class="card" style="text-align:center;padding:48px 32px">
          <div style="font-size:48px;margin-bottom:16px">📊</div>
          <div class="font-bold" style="font-size:18px;margin-bottom:8px">Sem dados financeiros suficientes</div>
          <div class="text-muted" style="max-width:480px;margin:0 auto">
            Para visualizar a margem por serviço, cadastre os custos nos projetos e registre os recebimentos no módulo Financeiro.
          </div>
        </div>`;
    }

    // Agrupar por tipo de serviço
    const byTipo = {};
    projetosComMargem.forEach(p => {
      if (!byTipo[p.tipoServico]) byTipo[p.tipoServico] = [];
      byTipo[p.tipoServico].push(p);
    });

    // Calcular KPIs por grupo
    const grupos = Object.entries(byTipo).map(([tipo, pList]) => {
      const receitaTotal = pList.reduce((s, p) => s + p.receita, 0);
      const custoTotal = pList.reduce((s, p) => s + p.custo, 0);
      const margemTotal = receitaTotal - custoTotal;
      const margemPct = receitaTotal > 0 ? (margemTotal / receitaTotal) * 100 : null;
      return { tipo, pList, receitaTotal, custoTotal, margemTotal, margemPct };
    }).sort((a, b) => (b.margemPct||0) - (a.margemPct||0));

    // KPIs gerais
    const totalReceita = projetosComMargem.reduce((s, p) => s + p.receita, 0);
    const totalCusto = projetosComMargem.reduce((s, p) => s + p.custo, 0);
    const margemMedia = totalReceita > 0 ? ((totalReceita - totalCusto) / totalReceita * 100) : 0;
    const maiorMargem = grupos[0];
    const menorMargem = grupos[grupos.length - 1];

    // Status de margem
    const statusMargem = (pct) => {
      if (pct === null) return '<span class="text-muted">—</span>';
      if (pct >= 50) return '<span style="color:#10b981;font-weight:700">✅ Ótima</span>';
      if (pct >= 30) return '<span style="color:#f59e0b;font-weight:700">⚠ Regular</span>';
      return '<span style="color:#ef4444;font-weight:700">❌ Baixa</span>';
    };

    // Top 5 maior e menor margem (projetos individuais com receita > 0)
    const ordenados = [...projetosComMargem].filter(p => p.margemPct !== null).sort((a, b) => b.margemPct - a.margemPct);
    const top5maior = ordenados.slice(0, 5);
    const top5menor = [...ordenados].reverse().slice(0, 5);

    return `
      <div class="kpi-grid mb-4">
        <div class="kpi-card" style="--kpi-color:#1a56db">
          <div class="kpi-label">Margem Média Geral</div>
          <div class="kpi-value">${margemMedia.toFixed(1)}%</div>
          <div class="kpi-sub">${Utils.formatCurrency(totalReceita - totalCusto)} de margem</div>
        </div>
        <div class="kpi-card" style="--kpi-color:#10b981">
          <div class="kpi-label">Maior Margem</div>
          <div class="kpi-value" style="font-size:16px">${maiorMargem ? Utils.escHtml(maiorMargem.tipo) : '—'}</div>
          <div class="kpi-sub">${maiorMargem?.margemPct !== null ? maiorMargem.margemPct.toFixed(1)+'%' : ''}</div>
        </div>
        <div class="kpi-card" style="--kpi-color:#ef4444">
          <div class="kpi-label">Menor Margem</div>
          <div class="kpi-value" style="font-size:16px">${menorMargem && menorMargem !== maiorMargem ? Utils.escHtml(menorMargem.tipo) : '—'}</div>
          <div class="kpi-sub">${menorMargem && menorMargem !== maiorMargem && menorMargem.margemPct !== null ? menorMargem.margemPct.toFixed(1)+'%' : ''}</div>
        </div>
        <div class="kpi-card" style="--kpi-color:#8b5cf6">
          <div class="kpi-label">Total Analisado</div>
          <div class="kpi-value">${projetosComMargem.length}</div>
          <div class="kpi-sub">${grupos.length} tipos de serviço</div>
        </div>
      </div>

      <div class="card mb-4">
        <div class="card-header"><div class="card-title">Margem por Tipo de Serviço</div></div>
        <div class="card-body">
          <table class="tbl">
            <thead>
              <tr>
                <th>Serviço</th>
                <th>Projetos</th>
                <th>Receita Total</th>
                <th>Custo Total</th>
                <th>Margem R$</th>
                <th>Margem %</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${grupos.map(g => `<tr>
                <td class="font-bold">${Utils.escHtml(g.tipo)}</td>
                <td style="text-align:center">${g.pList.length}</td>
                <td class="text-success">${Utils.formatCurrency(g.receitaTotal)}</td>
                <td class="text-danger">${Utils.formatCurrency(g.custoTotal)}</td>
                <td class="font-bold ${g.margemTotal >= 0 ? 'text-success' : 'text-danger'}">${Utils.formatCurrency(g.margemTotal)}</td>
                <td class="font-bold">${g.margemPct !== null ? g.margemPct.toFixed(1)+'%' : '—'}</td>
                <td>${statusMargem(g.margemPct)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Top 5 — Maior Margem</div></div>
          <div class="card-body">
            <table class="tbl">
              <thead><tr><th>Projeto</th><th>Tipo</th><th>Receita</th><th>Margem %</th></tr></thead>
              <tbody>
                ${top5maior.length === 0 ? '<tr><td colspan="4" class="text-muted text-center">Sem dados</td></tr>' :
                top5maior.map(p => `<tr>
                  <td class="font-bold text-sm">${Utils.escHtml(p.titulo||p.ordemServico||'—')}</td>
                  <td><span class="badge badge-blue">${Utils.escHtml(p.tipoServico)}</span></td>
                  <td class="text-success">${Utils.formatCurrency(p.receita)}</td>
                  <td class="font-bold text-success">${(Number(p.margemPct)||0).toFixed(1)}%</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Top 5 — Menor Margem</div></div>
          <div class="card-body">
            <table class="tbl">
              <thead><tr><th>Projeto</th><th>Tipo</th><th>Receita</th><th>Margem %</th></tr></thead>
              <tbody>
                ${top5menor.length === 0 ? '<tr><td colspan="4" class="text-muted text-center">Sem dados</td></tr>' :
                top5menor.map(p => `<tr>
                  <td class="font-bold text-sm">${Utils.escHtml(p.titulo||p.ordemServico||'—')}</td>
                  <td><span class="badge badge-blue">${Utils.escHtml(p.tipoServico)}</span></td>
                  <td class="text-success">${Utils.formatCurrency(p.receita)}</td>
                  <td class="font-bold ${(p.margemPct||0) < 30 ? 'text-danger' : 'text-warning'}">${(Number(p.margemPct)||0).toFixed(1)}%</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function exportarCSV() {
    let rows = [], filename = '';

    if (_tab === 'comercial') {
      filename = 'relatorio_comercial';
      const leads = DB.getAll('leads');
      rows.push(['numero', 'cliente', 'status', 'valor_estimado', 'valor_fechado', 'origem', 'responsavel', 'data_entrada']);
      leads.forEach(l => {
        const cliente = DB.get('clientes', l.clienteId);
        rows.push([
          l.numero||'', cliente?.nome||l.clienteId||'', l.status||'',
          l.valorEstimado||0, l.valorFechado||0,
          l.origemLead||'', l.responsavel||'', l.dataEntrada||''
        ]);
      });
    } else if (_tab === 'financeiro') {
      filename = 'relatorio_financeiro';
      const recebiveis = DB.getAll('recebiveis');
      rows.push(['cliente', 'descricao', 'parcela', 'vencimento', 'valor', 'status']);
      recebiveis.forEach(r => {
        const cliente = DB.get('clientes', r.clienteId);
        (r.parcelas||[]).forEach((p, i) => {
          rows.push([
            cliente?.nome||r.clienteId||'', r.descricao||'',
            i+1, p.vencimento||'', p.valor||0, p.status||''
          ]);
        });
      });
    } else if (_tab === 'operacional') {
      filename = 'relatorio_operacional';
      const projetos = DB.getAll('projetos');
      rows.push(['os', 'titulo', 'cliente', 'status', 'prazo', 'art_numero', 'art_status', 'responsavel']);
      projetos.forEach(p => {
        rows.push([
          p.ordemServico||'', p.titulo||'',
          Utils.getClientName(p.clienteId)||'', p.status||'',
          p.prazo||'', p.art?.numero||'', p.art?.status||'', p.responsavel||''
        ]);
      });
    } else if (_tab === 'clientes') {
      filename = 'relatorio_clientes';
      const clientes = DB.getAll('clientes');
      rows.push(['codigo', 'nome', 'cnpj', 'segmento', 'porte', 'cidade', 'estado', 'nps', 'eng_responsavel']);
      clientes.forEach(c => {
        rows.push([
          c.codigo||'', c.nome||'', c.cnpj||'',
          c.segmento||'', c.porte||'', c.cidade||'', c.estado||'',
          c.nps||'', c.engResponsavel||''
        ]);
      });
    } else if (_tab === 'licitacoes') {
      filename = 'relatorio_licitacoes';
      const lics = DB.getAll('licitacoes');
      rows.push(['numero', 'orgao', 'modalidade', 'status', 'data_abertura', 'valor_estimado', 'resultado']);
      lics.forEach(l => {
        rows.push([
          l.numero||'', l.orgao||'', l.modalidade||'',
          l.status||'', l.dataAbertura||'',
          l.valorEstimado||0, l.resultado||''
        ]);
      });
    } else if (_tab === 'margem') {
      filename = 'relatorio_margem';
      const projetos = DB.getAll('projetos');
      const recebiveis = DB.getAll('recebiveis');
      const receitaProjeto = (projetoId) => {
        let total = 0;
        recebiveis.filter(r => r.projetoId === projetoId).forEach(r => {
          (r.parcelas||[]).forEach(p => { if (p.status === 'recebido') total += p.valor||0; });
        });
        return total;
      };
      rows.push(['projeto', 'tipo_servico', 'cliente', 'receita', 'custo', 'margem_rs', 'margem_pct']);
      projetos.forEach(p => {
        const receita = receitaProjeto(p.id) || p.valor || 0;
        const custo = p.custoEstimado || p.custoReal || 0;
        if (receita === 0 && custo === 0) return;
        const margem = receita - custo;
        const margemPct = receita > 0 ? (margem / receita * 100).toFixed(2) : '';
        rows.push([
          p.titulo||p.ordemServico||'', p.tipoServico||p.segmento||'',
          Utils.getClientName(p.clienteId)||'',
          receita, custo, margem, margemPct
        ]);
      });
    }

    if (rows.length <= 1) {
      alert('Nenhum dado para exportar nesta aba.');
      return;
    }

    const csv = rows.map(r => r.map(v => `"${String(v||'').replace(/"/g,'""')}"`).join(';')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename + '_' + Utils.localDateStr(new Date()) + '.csv';
    a.click();
  }

  /* ================================================
     MELHORIA 9: EXPORTAR PDF DO RELATÓRIO
     ================================================ */
  function exportarPDF() {
    const cfg = DB.getConfig();
    const periodoLabels = { mes: 'Este Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Este Ano', tudo: 'Tudo' };
    const periodoLabel = periodoLabels[_periodo] || '';

    const leads = _filtrarPorPeriodo(DB.getAll('leads'), 'dataEntrada');
    const ganhos = leads.filter(l => ['fechado_ganho','executado'].includes(l.status));
    const ativos = leads.filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status));
    const perdidos = leads.filter(l => l.status === 'fechado_perdido');
    const taxa = leads.length ? ((ganhos.length/leads.length)*100).toFixed(1) : 0;
    const receitaFechada = ganhos.reduce((s,l) => s + (l.valorFechado||0), 0);
    const pipeline = ativos.reduce((s,l) => s + (l.valorEstimado||0), 0);

    const contratos = DB.getAll('contratos').filter(c => ['ativo','renovando'].includes(c.status || 'ativo'));
    const valorContratos = contratos.reduce((s,c) => s + (c.valor||0), 0);

    const projetos = _filtrarPorPeriodo(DB.getAll('projetos'), 'dataInicio');
    const projetosAtivos = DB.getAll('projetos').filter(p => p.status === 'em_andamento');

    // Pipeline por estágio
    const STAGES = ['lead_identificado','primeiro_contato','qualificacao','proposta_elaboracao','proposta_enviada','negociacao'];
    const stageNames = { lead_identificado:'Lead Identificado', primeiro_contato:'Primeiro Contato', qualificacao:'Qualificação', proposta_elaboracao:'Prop. Elaboração', proposta_enviada:'Prop. Enviada', negociacao:'Negociação' };

    // Top clientes por receita fechada
    const clienteMap = {};
    ganhos.forEach(l => {
      const n = Utils.getClientName(l.clienteId) || 'Sem cliente';
      clienteMap[n] = (clienteMap[n]||0) + (l.valorFechado||0);
    });
    const topClientes = Object.entries(clienteMap).sort((a,b)=>b[1]-a[1]).slice(0,5);

    let area = document.getElementById('relatorioPrint');
    if (!area) {
      area = document.createElement('div');
      area.id = 'relatorioPrint';
      document.body.appendChild(area);
    }

    area.innerHTML = `
      <div style="font-family:'Inter',Arial,sans-serif;max-width:800px;margin:0 auto;padding:30px;color:#1e293b">
        <!-- CABEÇALHO -->
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:24px;padding-bottom:16px;border-bottom:3px solid #1d4ed8">
          <div>
            <div style="font-size:24px;font-weight:800;color:#1d4ed8">${Utils.escHtml(cfg.empresa || 'Bikows Engenharia')}</div>
            <div style="font-size:13px;color:#64748b">Relatório Gerencial — ${periodoLabel}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:11px;color:#64748b">Gerado em ${new Date().toLocaleDateString('pt-BR')}</div>
            <div style="font-size:11px;color:#64748b">Bikows CRM</div>
          </div>
        </div>

        <!-- RESULTADO COMERCIAL -->
        <div style="margin-bottom:24px">
          <h2 style="font-size:15px;font-weight:700;color:#1d4ed8;margin:0 0 12px;border-left:4px solid #1d4ed8;padding-left:8px">📊 Resultado Comercial</h2>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
            ${[
              { l:'Leads no Período', v:leads.length, u:'', c:'#1d4ed8' },
              { l:'Receita Fechada', v:Utils.formatCurrency(receitaFechada), u:'', c:'#10b981' },
              { l:'Pipeline Ativo', v:Utils.formatCurrency(pipeline), u:'', c:'#f59e0b' },
              { l:'Taxa de Conversão', v:taxa+'%', u:'', c:'#8b5cf6' },
            ].map(k => `<div style="background:#f8fafc;border-radius:8px;padding:12px;text-align:center;border-top:3px solid ${k.c}">
              <div style="font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">${k.l}</div>
              <div style="font-size:18px;font-weight:800;color:${k.c}">${k.v}</div>
            </div>`).join('')}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:16px">
            <thead>
              <tr style="background:#f8fafc">
                <th style="padding:8px;border:1px solid #e2e8f0;text-align:left">Etapa do Pipeline</th>
                <th style="padding:8px;border:1px solid #e2e8f0;text-align:center">Leads</th>
                <th style="padding:8px;border:1px solid #e2e8f0;text-align:right">Valor</th>
              </tr>
            </thead>
            <tbody>
              ${STAGES.map(s => {
                const ls = ativos.filter(l => l.status === s);
                if (!ls.length) return '';
                return `<tr>
                  <td style="padding:7px 8px;border:1px solid #e2e8f0">${stageNames[s]||s}</td>
                  <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:center">${ls.length}</td>
                  <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right">${Utils.formatCurrency(ls.reduce((s,l)=>s+(l.valorEstimado||0),0))}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>

        <!-- TOP CLIENTES -->
        ${topClientes.length ? `<div style="margin-bottom:24px">
          <h2 style="font-size:15px;font-weight:700;color:#1d4ed8;margin:0 0 12px;border-left:4px solid #1d4ed8;padding-left:8px">🏆 Top Clientes</h2>
          <table class="tbl" style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="background:#f8fafc">
              <th style="padding:8px;border:1px solid #e2e8f0;text-align:left">Cliente</th>
              <th style="padding:8px;border:1px solid #e2e8f0;text-align:right">Receita Fechada</th>
            </tr></thead>
            <tbody>${topClientes.map(([n,v]) => `<tr>
              <td style="padding:7px 8px;border:1px solid #e2e8f0">${Utils.escHtml(n)}</td>
              <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right;font-weight:700;color:#10b981">${Utils.formatCurrency(v)}</td>
            </tr>`).join('')}</tbody>
          </table>
        </div>` : ''}

        <!-- RESULTADO FINANCEIRO -->
        <div style="margin-bottom:24px">
          <h2 style="font-size:15px;font-weight:700;color:#1d4ed8;margin:0 0 12px;border-left:4px solid #1d4ed8;padding-left:8px">💰 Contratos em Vigência</h2>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
            <div style="background:#f8fafc;border-radius:8px;padding:12px;text-align:center;border-top:3px solid #10b981">
              <div style="font-size:10px;color:#64748b;text-transform:uppercase;margin-bottom:4px">Contratos Ativos</div>
              <div style="font-size:20px;font-weight:800;color:#10b981">${contratos.length}</div>
            </div>
            <div style="background:#f8fafc;border-radius:8px;padding:12px;text-align:center;border-top:3px solid #1d4ed8">
              <div style="font-size:10px;color:#64748b;text-transform:uppercase;margin-bottom:4px">Valor em Carteira</div>
              <div style="font-size:20px;font-weight:800;color:#1d4ed8">${Utils.formatCurrency(valorContratos)}</div>
            </div>
          </div>
        </div>

        <!-- PROJETOS -->
        <div>
          <h2 style="font-size:15px;font-weight:700;color:#1d4ed8;margin:0 0 12px;border-left:4px solid #1d4ed8;padding-left:8px">🔧 Projetos em Andamento</h2>
          ${projetosAtivos.length ? `<table class="tbl" style="width:100%;border-collapse:collapse;font-size:12px">
            <thead><tr style="background:#f8fafc">
              <th style="padding:8px;border:1px solid #e2e8f0;text-align:left">Projeto</th>
              <th style="padding:8px;border:1px solid #e2e8f0;text-align:left">Cliente</th>
              <th style="padding:8px;border:1px solid #e2e8f0;text-align:right">Valor</th>
              <th style="padding:8px;border:1px solid #e2e8f0;text-align:center">Prazo</th>
            </tr></thead>
            <tbody>${projetosAtivos.map(p => `<tr>
              <td style="padding:7px 8px;border:1px solid #e2e8f0">${Utils.escHtml(p.titulo)}</td>
              <td style="padding:7px 8px;border:1px solid #e2e8f0">${Utils.escHtml(Utils.getClientName(p.clienteId))}</td>
              <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:right">${Utils.formatCurrency(p.valor)}</td>
              <td style="padding:7px 8px;border:1px solid #e2e8f0;text-align:center">${Utils.formatDate(p.prazo)}</td>
            </tr>`).join('')}</tbody>
          </table>` : '<div style="color:#64748b;font-size:13px">Nenhum projeto em andamento.</div>'}
        </div>

        <div style="text-align:center;font-size:10px;color:#94a3b8;margin-top:32px;padding-top:12px;border-top:1px solid #e2e8f0">
          ${Utils.escHtml(cfg.empresa || 'Bikows Engenharia')} — Bikows CRM · Gerado em ${new Date().toLocaleDateString('pt-BR')}
        </div>
      </div>
    `;

    area.style.display = 'block';
    requestAnimationFrame(() => {
      window.print();
      area.style.display = 'none';
    });
  }

  /* ================================================
     MELHORIA 11: ABA DE COMISSÕES
     ================================================ */
  function renderComissoesTab() {
    const leads = _filtrarPorPeriodo(DB.getAll('leads'), 'dataEntrada');
    const ganhos = leads.filter(l => l.status === 'fechado_ganho');
    const contratos = _filtrarPorPeriodo(DB.getAll('contratos'), 'dataInicio');

    // Agrupa por responsável
    const porResp = {};
    ganhos.forEach(l => {
      const r = l.responsavel || 'Sem responsável';
      if (!porResp[r]) porResp[r] = { leads: [], contratos: [], totalLeads: 0, totalContratos: 0 };
      porResp[r].leads.push(l);
      porResp[r].totalLeads += (l.valorFechado || 0);
    });
    contratos.forEach(c => {
      if (!c.comissaoPerc) return;
      const r = c.responsavel || 'Sem responsável';
      if (!porResp[r]) porResp[r] = { leads: [], contratos: [], totalLeads: 0, totalContratos: 0 };
      porResp[r].contratos.push(c);
      porResp[r].totalContratos += (c.valor || 0);
    });

    const rows = Object.entries(porResp).map(([resp, d]) => {
      const totalBase = d.totalLeads + d.totalContratos;
      const percMedio = d.leads.reduce((s,l) => s + (l.comissaoPerc || 5), 0) / Math.max(d.leads.length, 1);
      const comissaoLeads = d.leads.reduce((s,l) => s + (l.valorFechado||0) * ((l.comissaoPerc||5)/100), 0);
      const comissaoContratos = d.contratos.reduce((s,c) => s + (c.valor||0) * ((c.comissaoPerc||0)/100), 0);
      const comissaoTotal = comissaoLeads + comissaoContratos;
      return { resp, fechados: d.leads.length, totalBase, percMedio: percMedio.toFixed(1), comissaoTotal };
    }).sort((a,b) => b.comissaoTotal - a.comissaoTotal);

    if (!rows.length) return '<div class="empty-state"><div class="empty-icon">💰</div><div class="empty-title">Nenhum dado de comissão</div><div class="empty-sub">Adicione o campo comissão (%) nos leads fechados.</div></div>';

    const totalComissao = rows.reduce((s,r) => s + r.comissaoTotal, 0);

    return `
      <div class="kpi-grid mb-4">
        <div class="kpi-card" style="--kpi-color:#10b981"><div class="kpi-label">Total de Comissões</div><div class="kpi-value" style="font-size:18px">${Utils.formatCurrency(totalComissao)}</div><div class="kpi-icon">💰</div></div>
        <div class="kpi-card" style="--kpi-color:#1a56db"><div class="kpi-label">Vendedores com Comissão</div><div class="kpi-value">${rows.length}</div><div class="kpi-icon">👤</div></div>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">💰 Comissões por Vendedor</div></div>
        <div class="table-wrap">
          <table class="tbl">
            <thead><tr><th>Vendedor</th><th>Contratos Fechados</th><th>Valor Total</th><th>Comissão %</th><th>Comissão R$</th></tr></thead>
            <tbody>
              ${rows.map(r => `<tr>
                <td class="font-bold text-sm">${Utils.escHtml(r.resp)}</td>
                <td class="text-center">${r.fechados}</td>
                <td class="font-bold text-primary">${Utils.formatCurrency(r.totalBase)}</td>
                <td class="text-center">${r.percMedio}%</td>
                <td class="font-bold" style="color:#10b981">${Utils.formatCurrency(r.comissaoTotal)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
      <div class="text-xs text-muted mt-3">
        ℹ Os valores de comissão são calculados com base no campo "comissaoPerc" dos leads fechados (padrão 5%). Para ajustar, edite cada lead.
      </div>
    `;
  }

  return { render, setTab, exportarCSV, exportarPDF, setPeriodo };
})();
