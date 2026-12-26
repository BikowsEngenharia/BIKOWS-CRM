/* ==========================================
   DASHBOARD — Visão geral com KPIs e gráficos
   ========================================== */
const Dashboard = (() => {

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

  function _filtrarPeriodoAnterior(lista, campo) {
    if (_periodo === 'tudo') return [];
    const hoje = new Date();
    let inicioAtual, fimAnterior, inicioAnterior;
    if (_periodo === 'mes') {
      inicioAtual = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
      fimAnterior = new Date(inicioAtual.getTime() - 1);
      inicioAnterior = new Date(fimAnterior.getFullYear(), fimAnterior.getMonth(), 1);
    } else if (_periodo === 'trimestre') {
      const q = Math.floor(hoje.getMonth() / 3);
      inicioAtual = new Date(hoje.getFullYear(), q * 3, 1);
      fimAnterior = new Date(inicioAtual.getTime() - 1);
      inicioAnterior = new Date(fimAnterior.getFullYear(), Math.floor(fimAnterior.getMonth() / 3) * 3, 1);
    } else if (_periodo === 'semestre') {
      const s = hoje.getMonth() < 6 ? 0 : 6;
      inicioAtual = new Date(hoje.getFullYear(), s, 1);
      fimAnterior = new Date(inicioAtual.getTime() - 1);
      inicioAnterior = new Date(fimAnterior.getFullYear(), fimAnterior.getMonth() < 6 ? 0 : 6, 1);
    } else if (_periodo === 'ano') {
      inicioAtual = new Date(hoje.getFullYear(), 0, 1);
      fimAnterior = new Date(inicioAtual.getTime() - 1);
      inicioAnterior = new Date(fimAnterior.getFullYear(), 0, 1);
    }
    const inicioStr = Utils.localDateStr(inicioAnterior);
    const fimStr = Utils.localDateStr(fimAnterior);
    return lista.filter(item => {
      const d = (item[campo] || item.createdAt || '').slice(0, 10);
      return d >= inicioStr && d <= fimStr;
    });
  }

  function _trendHtml(atual, anterior, isPercent = false) {
    if (_periodo === 'tudo' || anterior === 0 && atual === 0) return '';
    let diff, label;
    if (isPercent) {
      diff = atual - anterior;
      label = diff >= 0 ? `↑ +${diff.toFixed(0)}pp` : `↓ ${diff.toFixed(0)}pp`;
    } else if (anterior === 0) {
      label = atual > 0 ? '↑ novo' : '—';
      diff = atual;
    } else {
      diff = ((atual - anterior) / anterior) * 100;
      label = diff >= 0 ? `↑ +${diff.toFixed(0)}%` : `↓ ${diff.toFixed(0)}%`;
    }
    const color = diff >= 0 ? '#10b981' : '#ef4444';
    return `<div class="kpi-trend" style="color:${color}">
      ${label} <span style="color:var(--text-muted);font-weight:400">vs período anterior</span>
    </div>`;
  }

  /* Valor de um negócio ganho. Quando o "valor fechado" nunca foi preenchido
     (fechamento rápido pelo kanban), cai no valor estimado — sem isso a
     Receita Fechada aparecia R$ 0,00 mesmo com negócios ganhos no mês. */
  function _valorGanho(l) {
    return Number(l.valorFechado) || Number(l.valorEstimado) || 0;
  }

  function setPeriodo(p) {
    _periodo = p;
    render();
  }

  function render() {
    const leads = DB.getAll('leads');
    const projetos = DB.getAll('projetos');
    const atividades = DB.getAll('atividades');
    const clientes = DB.getAll('clientes');
    const recebiveis = DB.getAll('recebiveis');
    const contasPagar = DB.getAll('contaspagar');

    // Dados filtrados por período
    const leadsFiltrados = _filtrarPorPeriodo(leads, 'dataEntrada');
    const projetosFiltrados = _filtrarPorPeriodo(projetos, 'dataInicio');
    const atividadesFiltradas = _filtrarPorPeriodo(atividades, 'data');

    const periodoLabels = { mes: 'Este Mês', trimestre: 'Trimestre', semestre: 'Semestre', ano: 'Este Ano', tudo: 'Tudo' };
    const periodoLabel = periodoLabels[_periodo] || '';

    // Pipeline aberto é FOTO DO AGORA: uma oportunidade que entrou em maio
    // continua aberta hoje — filtrá-la pela data de entrada escondia quase
    // todo o pipeline sempre que o período era "Este Mês".
    const ativos = leads.filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status));
    const totalPipeline = Utils.sum(ativos, 'valorEstimado');

    // Ganhos/perdidos contam pela data da DECISÃO (dataMudancaStatus), não pela
    // data de entrada: um negócio fechado hoje que entrou meses atrás precisa
    // aparecer na receita DESTE mês.
    const ganhos = _filtrarPorPeriodo(leads.filter(l => ['fechado_ganho','executado'].includes(l.status)), 'dataMudancaStatus');
    const perdidos = _filtrarPorPeriodo(leads.filter(l => l.status === 'fechado_perdido'), 'dataMudancaStatus');
    const receitaFechada = ganhos.reduce((s, l) => s + _valorGanho(l), 0);
    const decididos = ganhos.length + perdidos.length;
    const taxaConversao = decididos > 0 ? ((ganhos.length / decididos) * 100).toFixed(0) : 0;

    // Período anterior para comparativo (mesma régua: data da decisão)
    const ganhosAnt = _filtrarPeriodoAnterior(leads.filter(l => ['fechado_ganho','executado'].includes(l.status)), 'dataMudancaStatus');
    const perdidosAnt = _filtrarPeriodoAnterior(leads.filter(l => l.status === 'fechado_perdido'), 'dataMudancaStatus');
    const receitaFechadaAnt = ganhosAnt.reduce((s, l) => s + _valorGanho(l), 0);
    const decididosAnt = ganhosAnt.length + perdidosAnt.length;
    const taxaConversaoAnt = decididosAnt > 0 ? (ganhosAnt.length / decididosAnt) * 100 : 0;

    const pendentes = atividadesFiltradas.filter(a => a.status === 'pendente');
    const atrasadas = pendentes.filter(a => Utils.isOverdue(a.data));
    const projetosAtivos = projetosFiltrados.filter(p => p.status === 'em_andamento');

    /* A carteira vem do nucleo financeiro, nao de uma soma propria. Antes
       esta tela varria `recebiveis` por conta propria e perdia o dinheiro dos
       servicos cujo recebimento foi registrado so por dentro, mostrando um
       total diferente do Financeiro para o mesmo periodo. */
    const _cart = (typeof FinNucleo !== 'undefined') ? FinNucleo.carteira() : null;
    let totalReceberAVencer = 0, totalReceberVencido = 0, totalRecebido = 0;
    if (_cart) {
      totalRecebido = _cart.recebido;
      totalReceberVencido = _cart.vencido;
      totalReceberAVencer = _cart.aReceber - _cart.vencido;
    } else recebiveis.forEach(r => {
      (r.parcelas || []).forEach(p => {
        if (p.status === 'recebido') totalRecebido += p.valor;
        else if (p.status === 'a_vencer') {
          if (Utils.isOverdue(p.vencimento)) totalReceberVencido += p.valor;
          else totalReceberAVencer += p.valor;
        }
      });
    });
    const totalReceberAtual = totalReceberAVencer + totalReceberVencido;
    // A receber do período anterior — baseado em recebiveis criados naquele período
    const recebiveisAnt = _filtrarPeriodoAnterior(recebiveis, 'createdAt');
    let totalReceberAnt = 0;
    recebiveisAnt.forEach(r => {
      (r.parcelas || []).forEach(p => {
        if (Utils.parcelaAberta(p)) totalReceberAnt += (p.valor || 0);
      });
    });

    // Licitações
    const licitacoes = DB.getAll('licitacoes');
    const licsAtivas = licitacoes.filter(l => !Utils.licEncerrada(l.status));
    const licsUrgentes = licsAtivas.filter(l => { const d = Utils.daysUntil(l.dataAbertura); return d != null && d >= 0 && d <= 7; }).length;
    const valorLics = licsAtivas.reduce((s,l) => s + (l.valorEstimado||0), 0);

    // ARTs pendentes
    const artSemNumero = projetos.filter(p => p.status === 'em_andamento' && !p.art?.numero).length;

    // Canal principal de leads
    const origemCount = {};
    leads.filter(l => l.origemLead).forEach(l => { origemCount[l.origemLead] = (origemCount[l.origemLead]||0) + 1; });
    const origemEntries = Object.entries(origemCount).sort((a,b) => b[1]-a[1]);
    const canalPrincipal = origemEntries[0]?.[0] || '—';
    const canalPrincipalQtd = origemEntries[0]?.[1] || 0;
    const canalPrincipalPct = leads.length > 0 ? Math.round(canalPrincipalQtd/leads.length*100) : 0;

    // NPS médio dos projetos
    const projsComNps = projetos.filter(p => p.npsCliente);
    const npsMedia = projsComNps.length > 0 ? (projsComNps.reduce((s,p) => s + p.npsCliente, 0) / projsComNps.length).toFixed(1) : null;
    const npsDisplay = npsMedia ? '⭐ ' + npsMedia : '—';
    const npsCount = projsComNps.length;

    // KPIs executivos extras
    const ticketMedio = ganhos.length > 0 ? receitaFechada / ganhos.length : 0;
    const ticketMedioAnt = ganhosAnt.length > 0 ? receitaFechadaAnt / ganhosAnt.length : 0;

    const propostasEnviadas = _filtrarPorPeriodo(DB.getAll('propostas'), 'dataEnvio');
    const propostasEnviadasAnt = _filtrarPeriodoAnterior(DB.getAll('propostas'), 'dataEnvio');

    const visitasRealizadas = _filtrarPorPeriodo(DB.getAll('visitas').filter(v => v.status === 'realizada'), 'data');
    const visitasRealizadasAnt = _filtrarPeriodoAnterior(DB.getAll('visitas').filter(v => v.status === 'realizada'), 'data');

    const cicloVendas = (() => {
      const ganhosComDatas = ganhos.filter(l => l.dataEntrada && l.dataMudancaStatus);
      if (!ganhosComDatas.length) return null;
      const soma = ganhosComDatas.reduce((s, l) => {
        const ini = new Date(l.dataEntrada);
        const fim = new Date(l.dataMudancaStatus);
        return s + Math.max(1, Math.round((fim - ini) / 86400000));
      }, 0);
      return Math.round(soma / ganhosComDatas.length);
    })();
    const cicloVendasAnt = (() => {
      const g = ganhosAnt.filter(l => l.dataEntrada && l.dataMudancaStatus);
      if (!g.length) return null;
      const soma = g.reduce((s, l) => {
        const ini = new Date(l.dataEntrada);
        const fim = new Date(l.dataMudancaStatus);
        return s + Math.max(1, Math.round((fim - ini) / 86400000));
      }, 0);
      return Math.round(soma / g.length);
    })();

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Dashboard</h2>
        <div class="sec-actions">
          <span class="text-muted text-sm">${new Date().toLocaleDateString('pt-BR', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}</span>
          <div style="display:flex;gap:4px;background:var(--surface-2);border-radius:var(--radius);padding:3px;border:1px solid var(--border)">
            ${[
              { k:'mes',       l:'Este Mês' },
              { k:'trimestre', l:'Trimestre' },
              { k:'semestre',  l:'Semestre' },
              { k:'ano',       l:'Este Ano' },
              { k:'tudo',      l:'Tudo' },
            ].map(p => `<button onclick="Dashboard.setPeriodo('${p.k}')" style="padding:4px 12px;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;transition:var(--t);${_periodo===p.k?'background:var(--primary);color:#fff;':'background:transparent;color:var(--text-muted);'}">${p.l}</button>`).join('')}
          </div>
        </div>
      </div>

      <!-- PRONTIDÃO DO SISTEMA (some sozinho quando tudo estiver preenchido) -->
      ${_renderProntidao()}

      <!-- FAÇA ISSO HOJE -->
      ${_renderFacaIssoHoje(atividades, leads, contasPagar, recebiveis)}

      <!-- KPIs -->
      <div class="kpi-grid">
        <div class="kpi-card" style="--kpi-color:#1a56db;cursor:pointer" onclick="Dashboard.drillDown('leads_ativos')">
          <div class="kpi-label">Pipeline Ativo <span style="font-size:10px;font-weight:400;opacity:.7">(em aberto agora)</span></div>
          <div class="kpi-value">${Utils.formatCurrency(totalPipeline)}</div>
          <div class="kpi-sub">${ativos.length} oportunidades abertas</div>
          <div class="kpi-icon"></div>
        </div>
        <div class="kpi-card" style="--kpi-color:#10b981;cursor:pointer" onclick="Dashboard.drillDown('leads_ganhos')">
          <div class="kpi-label">Receita Fechada <span style="font-size:10px;font-weight:400;opacity:.7">(${periodoLabel})</span></div>
          <div class="kpi-value">${Utils.formatCurrency(receitaFechada)}</div>
          <div class="kpi-sub">${ganhos.length} negócios ganhos</div>
          ${_trendHtml(receitaFechada, receitaFechadaAnt)}
          <div class="kpi-icon"></div>
        </div>
        <div class="kpi-card" style="--kpi-color:#f59e0b;cursor:pointer" onclick="Dashboard.drillDown('receber_avencer')">
          <div class="kpi-label">A Receber</div>
          <div class="kpi-value">${Utils.formatCurrency(totalReceberAtual)}</div>
          <div class="kpi-sub ${totalReceberVencido > 0 ? 'text-danger' : ''}">${totalReceberVencido > 0 ? `${Utils.formatCurrency(totalReceberVencido)} vencido` : 'Em dia'}</div>
          ${_trendHtml(totalReceberAtual, totalReceberAnt)}
          <div class="kpi-icon"></div>
        </div>
        <div class="kpi-card" style="--kpi-color:#8b5cf6;cursor:pointer" onclick="Dashboard.drillDown('leads_novos')">
          <div class="kpi-label">Taxa de Conversão <span style="font-size:10px;font-weight:400;opacity:.7">(${periodoLabel})</span></div>
          <div class="kpi-value">${taxaConversao}%</div>
          <div class="kpi-sub">${ganhos.length} ganhos / ${perdidos.length} perdidos</div>
          ${_trendHtml(Number(taxaConversao), taxaConversaoAnt, true)}
          <div class="kpi-icon"></div>
        </div>
      </div>

      <!-- KPIs SECUNDÁRIOS -->
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
        <!-- Licitações em andamento -->
        <div class="kpi-card" style="--kpi-color:#0f766e;cursor:pointer" onclick="Dashboard.drillDown('licitacoes_urgentes')">
          <div class="kpi-label">Licitações em Disputa</div>
          <div class="kpi-value">${licsAtivas.length}</div>
          <div class="kpi-sub ${licsUrgentes > 0 ? 'text-danger' : ''}">${licsUrgentes > 0 ? `${licsUrgentes} abrindo em ≤7 dias` : Utils.formatCurrency(valorLics) + ' em disputa'}</div>
          <div class="kpi-icon"></div>
        </div>
        <!-- ARTs pendentes -->
        <div class="kpi-card" style="--kpi-color:${artSemNumero > 0 ? '#ef4444' : '#10b981'}">
          <div class="kpi-label">ARTs Pendentes</div>
          <div class="kpi-value">${artSemNumero}</div>
          <div class="kpi-sub">${artSemNumero > 0 ? 'Projetos em andamento sem ART' : 'Todos os projetos com ART'}</div>
          <div class="kpi-icon"></div>
        </div>
        <!-- Canal principal de leads -->
        <div class="kpi-card" style="--kpi-color:#6366f1">
          <div class="kpi-label">Principal Canal</div>
          <div class="kpi-value" style="font-size:16px">${Utils.escHtml(canalPrincipal)}</div>
          <div class="kpi-sub">${canalPrincipalQtd} leads · ${canalPrincipalPct}% do total</div>
          <div class="kpi-icon"></div>
        </div>
        <!-- NPS médio -->
        <div class="kpi-card" style="--kpi-color:#f59e0b">
          <div class="kpi-label">NPS Médio (serviços)</div>
          <div class="kpi-value">${npsDisplay}</div>
          <div class="kpi-sub">${npsCount} avaliações recebidas</div>
          <div class="kpi-icon">⭐</div>
        </div>
      </div>

      <!-- KPIs OPERACIONAIS -->
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
        <div class="kpi-card" style="--kpi-color:#059669;cursor:pointer" onclick="Dashboard.drillDown('leads_ganhos')">
          <div class="kpi-label">Ticket Médio <span style="font-size:10px;font-weight:400;opacity:.7">(${periodoLabel})</span></div>
          <div class="kpi-value">${ganhos.length > 0 ? Utils.formatCurrency(ticketMedio) : '—'}</div>
          <div class="kpi-sub">${ganhos.length} negócios ganhos</div>
          ${_trendHtml(ticketMedio, ticketMedioAnt)}
          <div class="kpi-icon"></div>
        </div>
        <div class="kpi-card" style="--kpi-color:#2563eb">
          <div class="kpi-label">Ciclo de Vendas</div>
          <div class="kpi-value">${cicloVendas != null ? cicloVendas + ' dias' : '—'}</div>
          <div class="kpi-sub">${cicloVendas != null ? 'Média de dias do lead ao fechamento' : 'Sem dados de fechamento'}</div>
          ${cicloVendas != null && cicloVendasAnt != null ? _trendHtml(cicloVendasAnt, cicloVendas) : ''}
          <div class="kpi-icon"></div>
        </div>
        <div class="kpi-card" style="--kpi-color:#7c3aed;cursor:pointer" onclick="App.navigate('propostas')">
          <div class="kpi-label">Propostas Enviadas <span style="font-size:10px;font-weight:400;opacity:.7">(${periodoLabel})</span></div>
          <div class="kpi-value">${propostasEnviadas.length}</div>
          <div class="kpi-sub">${propostasEnviadas.filter(p=>p.status==='aprovada').length} aprovadas · ${propostasEnviadas.filter(p=>p.status==='recusada').length} recusadas</div>
          ${_trendHtml(propostasEnviadas.length, propostasEnviadasAnt.length)}
          <div class="kpi-icon"></div>
        </div>
        <div class="kpi-card" style="--kpi-color:#0891b2;cursor:pointer" onclick="App.navigate('visitas')">
          <div class="kpi-label">Visitas Realizadas <span style="font-size:10px;font-weight:400;opacity:.7">(${periodoLabel})</span></div>
          <div class="kpi-value">${visitasRealizadas.length}</div>
          <div class="kpi-sub">${visitasRealizadas.filter(v=>v.tipo==='inspecao').length} inspeções · ${visitasRealizadas.filter(v=>v.tipo==='levantamento').length} levantamentos</div>
          ${_trendHtml(visitasRealizadas.length, visitasRealizadasAnt.length)}
          <div class="kpi-icon"></div>
        </div>
      </div>

      <!-- ACESSO RÁPIDO ÀS FERRAMENTAS -->
      <div class="card mb-4" style="border:1px solid var(--border)">
        <div class="card-header">
          <div class="card-title">Ferramentas Externas</div>
        </div>
        <div class="card-body" style="padding:12px 16px">
          <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px">
            <a href="apps/gerador-orcamentos.html" target="_blank" style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--radius);background:var(--surface-2);border:1px solid var(--border);text-decoration:none;color:var(--text);transition:var(--t)" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
              <div style="width:36px;height:36px;border-radius:8px;background:#1D4F8C20;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">📋</div>
              <div><div style="font-size:13px;font-weight:600">Gerador de Orçamentos</div><div style="font-size:11px;color:var(--text-muted)">Criar propostas e orçamentos</div></div>
            </a>
            <a href="apps/sistema-campo.html" target="_blank" style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--radius);background:var(--surface-2);border:1px solid var(--border);text-decoration:none;color:var(--text);transition:var(--t)" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
              <div style="width:36px;height:36px;border-radius:8px;background:#C42B2B20;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">🔧</div>
              <div><div style="font-size:13px;font-weight:600">Sistema de Campo</div><div style="font-size:11px;color:var(--text-muted)">Inspeções, checklists, fotos</div></div>
            </a>
            <a href="apps/gerenciador-conteudo.html" target="_blank" style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--radius);background:var(--surface-2);border:1px solid var(--border);text-decoration:none;color:var(--text);transition:var(--t)" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
              <div style="width:36px;height:36px;border-radius:8px;background:#8B222220;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">📝</div>
              <div><div style="font-size:13px;font-weight:600">Gerenciador de Conteúdo</div><div style="font-size:11px;color:var(--text-muted)">Marketing e editorial</div></div>
            </a>
            <a href="apps/portal-cliente.html" target="_blank" style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--radius);background:var(--surface-2);border:1px solid var(--border);text-decoration:none;color:var(--text);transition:var(--t)" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
              <div style="width:36px;height:36px;border-radius:8px;background:#0B1B3320;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">👤</div>
              <div><div style="font-size:13px;font-weight:600">Portal do Cliente</div><div style="font-size:11px;color:var(--text-muted)">Acesso dos clientes</div></div>
            </a>
            <a href="apps/sistema-ponto.html" target="_blank" style="display:flex;align-items:center;gap:10px;padding:12px;border-radius:var(--radius);background:var(--surface-2);border:1px solid var(--border);text-decoration:none;color:var(--text);transition:var(--t)" onmouseover="this.style.borderColor='var(--primary)'" onmouseout="this.style.borderColor='var(--border)'">
              <div style="width:36px;height:36px;border-radius:8px;background:#05966920;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">⏱️</div>
              <div><div style="font-size:13px;font-weight:600">Sistema de Ponto</div><div style="font-size:11px;color:var(--text-muted)">Registro de horas</div></div>
            </a>
          </div>
        </div>
      </div>

      <!-- ROW 1 -->
      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Pipeline por Estágio</div>
          </div>
          <div class="card-body">
            <div id="chartFunnel"></div>
          </div>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">Leads por Segmento</div>
          </div>
          <div class="card-body">
            <div id="chartSegmento"></div>
          </div>
        </div>
      </div>

      <!-- ROW 2 -->
      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Receita por Mês</div>
          </div>
          <div class="card-body">
            <div id="chartReceita"></div>
          </div>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">Status dos Projetos</div>
          </div>
          <div class="card-body">
            <div id="chartProjetos"></div>
          </div>
        </div>
      </div>

      <!-- ROW 3 -->
      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header">
            <div class="card-title">Atividades Pendentes</div>
            <span class="badge ${atrasadas.length > 0 ? 'badge-red' : 'badge-blue'}">${pendentes.length} pendentes</span>
          </div>
          <div class="card-body" style="padding:0">
            <div class="activity-feed" style="padding:0 20px">
              ${renderAtividades(pendentes.slice(0, 6))}
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">Projetos em Andamento</div>
            <span class="badge badge-blue">${projetosAtivos.length}</span>
          </div>
          <div class="card-body" style="padding:0">
            <div style="padding:0 20px">
              ${renderProjetos(projetosAtivos)}
            </div>
          </div>
        </div>
      </div>

      <!-- ROW 3: Origem dos Leads -->
      <div class="grid-2 mb-4">
        <div class="card">
          <div class="card-header"><div class="card-title">Leads por Canal de Origem</div></div>
          <div class="card-body"><div id="chartOrigem"></div></div>
        </div>
        <div class="card">
          <div class="card-header">
            <div class="card-title">ARTs — Status</div>
          </div>
          <div class="card-body">
            ${(() => {
              const artStatus = { 'Sem ART': artSemNumero };
              projetos.forEach(p => {
                if (p.art?.numero) {
                  const s = p.art.status || 'pendente';
                  artStatus[s] = (artStatus[s]||0) + 1;
                }
              });
              const colors = { 'registrada':'#10b981','baixada':'#3b82f6','pendente':'#f59e0b','cancelada':'#94a3b8','Sem ART':'#ef4444' };
              const total = Object.values(artStatus).reduce((s,n) => s+n, 0);
              if (total === 0) return '<div class="empty-state"><div class="empty-sub">Nenhum projeto cadastrado</div></div>';
              return Object.entries(artStatus).filter(([,n]) => n > 0).map(([k,n]) => {
                const pct = Math.round(n/total*100);
                const cor = colors[k]||'#94a3b8';
                return `<div style="margin-bottom:10px">
                  <div style="display:flex;justify-content:space-between;margin-bottom:3px">
                    <span class="text-sm">${k}</span>
                    <span class="text-sm font-bold">${n} (${pct}%)</span>
                  </div>
                  <div style="height:8px;background:var(--border);border-radius:99px">
                    <div style="width:${pct}%;height:100%;background:${cor};border-radius:99px"></div>
                  </div>
                </div>`;
              }).join('');
            })()}
          </div>
        </div>
      </div>

      <!-- Licitações Urgentes -->
      ${_renderLicitacoesUrgentes(licsAtivas)}

      <!-- Alertas de Contratos e Laudos Vencendo -->
      ${_renderAlertasContratos()}

      <!-- Inspeções de equipamentos vencendo (recorrência NR-13 / NR-12) -->
      ${_renderAlertasInspecoes()}

      ${_renderTrafegoWidget()}

      <!-- Alertas Follow-up -->
      ${renderFollowupAlerts(ativos)}

      <div id="dashMetasKpi"></div>
      <div id="dashCarteira12"></div>
    `;

    // Renderizar gráficos
    const statusOrder = ['lead_identificado','primeiro_contato','qualificacao','proposta_elaboracao','proposta_enviada','negociacao'];
    Charts.funnel({
      containerId: 'chartFunnel',
      data: statusOrder.map(s => ({
        label: Utils.LEAD_STATUS[s].label,
        value: ativos.filter(l => l.status === s).length,
        color: Utils.LEAD_STATUS[s].color,
      })).filter(d => d.value > 0),
    });

    const bySegmento = Utils.groupBy(leadsFiltrados, 'segmento');
    Charts.donut({
      containerId: 'chartSegmento',
      data: Object.entries(bySegmento).map(([k,v], i) => ({ label: k, value: v.length })),
      size: 160,
    });

    /* Receita dos ultimos 6 meses pelo nucleo, mesma conta do DRE em regime
       de caixa. Somar `lancamentos` direto contava espelho e ignorava o
       recebimento que mora dentro do servico. */
    const monthData = [];
    for (let i = 5; i >= 0; i--) {
      const dt = Utils.addMonths(new Date(), -i);
      const mesStr = Utils.localMonthStr(dt);
      const val = (typeof FinNucleo !== 'undefined')
        ? FinNucleo.receitaPeriodo(mesStr + '-01', mesStr + '-31') : 0;
      monthData.push({ value: val, label: Utils.monthLabel(-i), color: '#1a56db' });
    }
    Charts.bar({ containerId: 'chartReceita', data: monthData, height: 180, showValues: false });

    const projStatus = Utils.groupBy(projetosFiltrados, 'status');
    Charts.donut({
      containerId: 'chartProjetos',
      data: Object.entries(projStatus).map(([k,v]) => ({ label: Utils.PROJ_STATUS[k]?.label || k, value: v.length })),
      size: 160,
    });

    // Gráfico de origem dos leads (filtrado)
    const origemCountFiltrado = {};
    leadsFiltrados.filter(l => l.origemLead).forEach(l => { origemCountFiltrado[l.origemLead] = (origemCountFiltrado[l.origemLead]||0) + 1; });
    const origemData = Object.entries(origemCountFiltrado).map(([k,v]) => ({ label: k, value: v }));
    if (origemData.length > 0) {
      Charts.donut({ containerId: 'chartOrigem', data: origemData, size: 160 });
    } else {
      const el = document.getElementById('chartOrigem');
      if (el) el.innerHTML = '<div class="empty-state"><div class="empty-sub">Nenhum lead com origem cadastrada</div></div>';
    }

    _renderMetasKpi();
    _renderCarteira12();
    _initDragListeners();
  }

  /* ================================================
     WIDGET: CARTEIRA DE RENOVAÇÃO DOS PRÓXIMOS 12 MESES

     Em engenharia de segurança a receita recorrente não vem de
     assinatura: vem de laudo, inspeção e contrato que vencem em data
     conhecida. Esse dinheiro já está combinado com o cliente, só
     precisa ser lembrado a tempo. O gráfico mostra, mês a mês, quanto
     vence e quantos itens são.
     ================================================ */
  function _renderCarteira12() {
    const el = document.getElementById('dashCarteira12');
    if (!el) return;
    if (typeof Validades === 'undefined') { el.innerHTML = ''; return; }

    const c = Validades.carteira12();
    if (!c.qtd) { el.innerHTML = ''; return; }

    const pico = Math.max(...c.meses.map(m => m.valor), 1);
    const proximos3 = c.meses.slice(0, 3).reduce((s, m) => s + m.valor, 0);

    el.innerHTML = `
      <div class="card mt-4">
        <div class="card-header">
          <div>
            <div class="font-bold text-sm">Carteira de renovação · próximos 12 meses</div>
            <div class="text-xs text-muted">${c.qtd} vencimento(s) com data marcada · ${Utils.formatCurrency(c.total)} no total · ${Utils.formatCurrency(proximos3)} nos próximos 3 meses</div>
          </div>
          <button class="btn btn-sm btn-secondary" onclick="App.navigate('validades')">Ver validades</button>
        </div>
        <div class="card-body">
          <div style="display:flex;align-items:flex-end;gap:6px;height:120px">
            ${c.meses.map(m => {
              const alt = m.valor ? Math.max(Math.round((m.valor / pico) * 96), 6) : 2;
              const cor = m.valor ? 'var(--primary)' : 'var(--border)';
              return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px"
                        title="${Utils.escHtml(m.rotulo)}: ${m.qtd} item(ns), ${Utils.formatCurrency(m.valor)}">
                        <div class="text-xs text-muted" style="font-size:10px">${m.qtd || ''}</div>
                        <div style="width:100%;height:${alt}px;background:${cor};border-radius:3px 3px 0 0"></div>
                        <div class="text-xs text-muted" style="font-size:10px">${Utils.escHtml(m.rotulo)}</div>
                      </div>`;
            }).join('')}
          </div>
        </div>
      </div>`;
  }

  /* ================================================
     WIDGET: ALERTAS DE CONTRATOS E LAUDOS VENCENDO
     ================================================ */
  function _renderAlertasContratos() {
    try {
      const contratos = DB.getAll('contratos').filter(c => c.status !== 'encerrado');

      // Inclui contratos JÁ VENCIDOS (d < 0) — antes sumiam do radar
      const vencendo = contratos.filter(c => {
        if (!c.dataFim) return false;
        const d = Utils.daysUntil(c.dataFim);
        return d != null && d <= 90;
      });

      const laudos = contratos.filter(c => {
        if (!c.validadeLaudo) return false;
        const d = Utils.daysUntil(c.validadeLaudo);
        return d != null && d <= 60;
      });

      if (vencendo.length === 0 && laudos.length === 0) return '';

      return `<div class="card mb-4" style="border-left:4px solid #f59e0b">
        <div class="card-header">
          <div class="card-title" style="color:#f59e0b">Alertas de Contratos e Laudos</div>
          <button class="btn btn-xs btn-secondary" onclick="App.navigate('contratos')">Ver contratos →</button>
        </div>
        <div class="card-body" style="padding:0 16px 16px">
          <div id="dashAlertasContratos">
            ${_renderAlertasContratosFiltrado(_alertaContratosDias)}
          </div>
        </div>
      </div>`;
    } catch(e) { return ''; }
  }

  // Equipamentos com inspeção vencida ou vencendo em 60 dias — cada um é uma
  // renovação de contrato (receita recorrente). Só aparece se houver algum.
  function _renderAlertasInspecoes() {
    try {
      if (typeof Equipamentos === 'undefined' || !Equipamentos.getVencendo) return '';
      const lista = Equipamentos.getVencendo(60);
      if (!lista.length) return '';
      const vencidas = lista.filter(e => Utils.daysUntil(e.proximaInspecao) < 0).length;
      const valor = lista.reduce((s, e) => s + (Number(e.valorInspecao) || 0), 0);
      return `<div class="card mb-4" style="border-left:4px solid var(--danger)">
        <div class="card-header">
          <div class="card-title" style="color:var(--danger)">Inspeções a vencer (60 dias) · ${lista.length}${vencidas ? ' · ' + vencidas + ' vencida(s)' : ''}</div>
          <div class="flex gap-2">
            ${valor ? `<span class="text-xs text-muted" style="align-self:center">${Utils.formatCurrency(valor)} em renovações</span>` : ''}
            <button class="btn btn-xs btn-secondary" onclick="App.navigate('equipamentos')">Ver equipamentos →</button>
          </div>
        </div>
        <div class="card-body" style="padding:8px 16px 12px">
          ${lista.slice(0, 6).map(e => {
            const d = Utils.daysUntil(e.proximaInspecao);
            const lead = e.leadRenovacaoId ? DB.get('leads', e.leadRenovacaoId) : null;
            const noPipeline = lead && !['fechado_ganho', 'executado', 'fechado_perdido'].includes(lead.status);
            return `<div class="followup-item ${d < 0 ? 'urgent' : ''} mb-2" style="gap:8px;flex-wrap:wrap">
              <div style="flex:1;min-width:160px"><div class="font-bold text-sm">${Utils.escHtml(e.tag || '—')} <span class="badge badge-blue">${Utils.escHtml(e.norma || '')}</span></div>
              <div class="text-xs text-muted">${Utils.escHtml(Utils.getClientName(e.clienteId))} · próxima ${Utils.formatDate(e.proximaInspecao)}</div></div>
              <span class="badge ${d < 0 ? 'badge-red' : d <= 30 ? 'badge-orange' : 'badge-yellow'}">${d < 0 ? Math.abs(d) + 'd vencida' : d === 0 ? 'Hoje' : 'em ' + d + 'd'}</span>
              ${noPipeline ? '<span class="badge badge-teal">↗ no pipeline</span>' : `<button class="btn btn-xs btn-secondary" onclick="Equipamentos.gerarOportunidade('${e.id}');Dashboard.render()">↗ Gerar renovação</button>`}
            </div>`;
          }).join('')}
          ${lista.length > 6 ? `<div class="text-xs text-muted">… e mais ${lista.length - 6}</div>` : ''}
        </div>
      </div>`;
    } catch (e) { return ''; }
  }

  let _alertaContratosDias = 90;

  function _filtrarAlertasContratos(dias) {
    _alertaContratosDias = dias;
    // Re-renderiza só o widget de alertas
    const container = document.getElementById('dashAlertasContratos');
    if (!container) { Toast.show(`Filtro: contratos que vencem em até ${dias} dias`); return; }
    container.innerHTML = _renderAlertasContratosFiltrado(dias);
  }

  function _renderAlertasContratosFiltrado(dias) {
    try {
      const contratos = DB.getAll('contratos').filter(c => c.status !== 'encerrado');

      // Inclui contratos JÁ VENCIDOS (d < 0) — antes sumiam do radar
      const vencendo = contratos.filter(c => {
        if (!c.dataFim) return false;
        const d = Utils.daysUntil(c.dataFim);
        return d != null && d <= dias;
      }).sort((a, b) => (a.dataFim||'').localeCompare(b.dataFim||''));

      const laudos = contratos.filter(c => {
        if (!c.validadeLaudo) return false;
        const d = Utils.daysUntil(c.validadeLaudo);
        return d != null && d <= Math.min(dias, 60);
      }).sort((a, b) => (a.validadeLaudo||'').localeCompare(b.validadeLaudo||''));

      let html = `<div style="display:flex;gap:8px;margin:0 0 12px;flex-wrap:wrap;align-items:center">
        <span class="text-xs font-bold text-muted">Filtrar:</span>
        ${[30,60,90].map(d => `<button onclick="Dashboard._filtrarAlertasContratos(${d})" class="btn btn-xs ${dias===d?'btn-primary':'btn-secondary'}">${d} dias</button>`).join('')}
        <span class="text-xs text-muted">(${vencendo.length + laudos.length} alertas)</span>
      </div>`;

      if (laudos.length === 0 && vencendo.length === 0) {
        return html + `<div class="text-sm text-muted" style="text-align:center;padding:16px">Nenhum alerta para os próximos ${dias} dias.</div>`;
      }

      if (laudos.length > 0) {
        html += `<div class="font-bold text-sm mb-2" style="color:#ef4444">Laudos / Certificados Vencendo (${laudos.length})</div>`;
        html += laudos.map(c => {
          const d = Utils.daysUntil(c.validadeLaudo);
          const cor = d == null ? '#94a3b8' : d < 0 ? '#ef4444' : d <= 30 ? '#ef4444' : '#f59e0b';
          const label = d == null ? '—' : d < 0 ? `Vencido há ${Math.abs(d)}d` : d === 0 ? 'Vence HOJE' : `${d} dias`;
          return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">
            <div style="flex:1">
              <div class="font-bold text-sm">${Utils.escHtml(Utils.getClientName(c.clienteId))}</div>
              <div class="text-xs text-muted">${Utils.escHtml(c.tipoLaudo || c.objeto || '—')} · ${Utils.escHtml(c.numero||'')}</div>
            </div>
            <span style="font-size:12px;font-weight:700;color:${cor}">${label}</span>
            <button class="btn btn-xs btn-warning" onclick="Contratos.criarLeadRenovacaoLaudo('${c.id}')">Lead</button>
          </div>`;
        }).join('');
      }

      if (vencendo.length > 0) {
        html += `<div class="font-bold text-sm mb-2 mt-3" style="color:#f59e0b">Contratos Vencendo em ${dias} Dias (${vencendo.length})</div>`;
        html += vencendo.map(c => {
          const d = Utils.daysUntil(c.dataFim);
          const cor = d == null ? '#94a3b8' : d < 0 ? '#ef4444' : d <= 30 ? '#ef4444' : d <= 60 ? '#f59e0b' : '#10b981';
          const label = d == null ? '—' : d < 0 ? `Vencido há ${Math.abs(d)}d` : d === 0 ? 'Vence HOJE' : `${d} dias`;
          return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border)">
            <div style="flex:1">
              <div class="font-bold text-sm">${Utils.escHtml(Utils.getClientName(c.clienteId))}</div>
              <div class="text-xs text-muted">${Utils.escHtml(c.objeto||'—')} · ${Utils.formatCurrency(c.valor)}</div>
            </div>
            <span style="font-size:12px;font-weight:700;color:${cor}">${label}</span>
            <button class="btn btn-xs btn-secondary" onclick="Contratos.criarLeadRenovacaoContrato('${c.id}');this.disabled=true;this.textContent=''">Renovar</button>
          </div>`;
        }).join('');
      }
      return html;
    } catch(e) { return '<div class="text-sm text-muted">Erro ao carregar alertas.</div>'; }
  }

  /* ================================================
     WIDGET: TRÁFEGO PAGO (Google Ads)
     ================================================ */
  function _renderTrafegoWidget() {
    try {
      const mesAtual = Utils.todayStr().slice(0, 7);

      // Leads de tráfego pago do mês
      const leadsTrafico = DB.getAll('leads').filter(l => {
        if (l.origemLead !== 'Tráfego Pago') return false;
        const d = l.dataEntrada || (l.createdAt||'').split('T')[0];
        return d && d.startsWith(mesAtual);
      });

      if (leadsTrafico.length === 0 && DB.getAll('trafego_campanhas').length === 0) return '';

      // Investimento do mês
      const campanhas = DB.getAll('trafego_campanhas');
      const investido = campanhas.filter(c => {
        const ini = (c.dataInicio||'').slice(0,7);
        const fim = (c.dataFim||'').slice(0,7) || '9999-12';
        return ini <= mesAtual && fim >= mesAtual;
      }).reduce((s,c) => s + (c.investidoReal || c.orcamentoMensal || 0), 0);

      const cpl = leadsTrafico.length > 0 && investido > 0 ? investido / leadsTrafico.length : null;
      const ganhos = leadsTrafico.filter(l => l.status === 'fechado_ganho');
      const receita = Utils.sum(ganhos, 'valorFechado');
      const roi = investido > 0 && receita > 0 ? ((receita - investido) / investido * 100).toFixed(0) : null;

      // Meta do mês
      const meta = DB.getAll('trafego_metas').find(m => m.mes === mesAtual);
      const metaCPL = meta?.metaCPL || null;
      const cplOk = cpl && metaCPL ? cpl <= metaCPL : true;

      const mesLabel = new Date(mesAtual + '-01').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

      return `
        <div class="card mb-4" style="border-left:4px solid #ef4444">
          <div class="card-header">
            <div class="card-title" style="color:#ef4444">Google Ads · ${mesLabel}</div>
            <button class="btn btn-xs btn-secondary" onclick="App.navigate('trafego')">Ver detalhes →</button>
          </div>
          <div class="card-body" style="padding:14px 18px">
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">
              <div style="text-align:center">
                <div style="font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">Investido</div>
                <div style="font-size:20px;font-weight:800;color:var(--text)">${investido > 0 ? Utils.formatCurrency(investido) : '—'}</div>
              </div>
              <div style="text-align:center">
                <div style="font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">Leads</div>
                <div style="font-size:20px;font-weight:800;color:#3b82f6">${leadsTrafico.length}</div>
                ${meta?.metaLeads ? `<div style="font-size:10px;color:var(--text-muted)">meta: ${meta.metaLeads}</div>` : ''}
              </div>
              <div style="text-align:center">
                <div style="font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">CPL</div>
                <div style="font-size:20px;font-weight:800;color:${cplOk ? '#10b981' : '#ef4444'}">${cpl ? Utils.formatCurrency(cpl) : '—'}</div>
                ${metaCPL ? `<div style="font-size:10px;color:var(--text-muted)">meta: ${Utils.formatCurrency(metaCPL)}</div>` : ''}
              </div>
              <div style="text-align:center">
                <div style="font-size:10px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px">ROI</div>
                <div style="font-size:20px;font-weight:800;color:${roi > 0 ? '#10b981' : roi < 0 ? '#ef4444' : 'var(--text)'}">${roi !== null ? roi + '%' : '—'}</div>
                ${receita > 0 ? `<div style="font-size:10px;color:var(--text-muted)">${Utils.formatCurrency(receita)} receita</div>` : ''}
              </div>
            </div>
          </div>
        </div>`;
    } catch(e) { return ''; }
  }

  /* ================================================
     WIDGET: LICITAÇÕES COM ABERTURA PRÓXIMA
     ================================================ */
  function _renderLicitacoesUrgentes(licsAtivas) {
    const urgentes = licsAtivas
      .filter(l => { const d = Utils.daysUntil(l.dataAbertura); return d != null && d <= 10; })
      .sort((a,b) => (a.dataAbertura||'').localeCompare(b.dataAbertura||''));
    if (urgentes.length === 0) return '';
    return `
      <div class="card mb-4" style="border-left:4px solid #0f766e">
        <div class="card-header">
          <div class="card-title" style="color:#0f766e">Licitações com Abertura Próxima</div>
          <button class="btn btn-xs btn-secondary" onclick="App.navigate('licitacoes')">Ver todas →</button>
        </div>
        <div class="card-body" style="padding:0">
          <table class="tbl">
            <thead><tr><th>Processo</th><th>Órgão</th><th>Modalidade</th><th>Abertura</th><th>Valor Est.</th><th>Status</th></tr></thead>
            <tbody>
              ${urgentes.map(l => {
                const dias = Utils.daysUntil(l.dataAbertura);
                const cor = dias < 0 ? '#ef4444' : dias <= 3 ? '#f97316' : dias <= 7 ? '#f59e0b' : '#0f766e';
                const label = dias < 0 ? `Encerrado ${Math.abs(dias)}d` : dias === 0 ? 'HOJE' : `${dias}d restantes`;
                return `<tr>
                  <td class="font-bold text-sm" style="color:var(--primary)">${Utils.escHtml(l.numero||'—')}</td>
                  <td class="text-sm">${Utils.escHtml(l.orgao||'—')}</td>
                  <td class="text-xs">${Utils.escHtml(l.modalidade||'—')}</td>
                  <td><div class="font-bold" style="font-size:12px;color:${cor}">${Utils.formatDate(l.dataAbertura)}</div><div style="font-size:11px;color:${cor}">${label}</div></td>
                  <td class="text-sm">${l.valorEstimado ? Utils.formatCurrency(l.valorEstimado) : '—'}</td>
                  <td class="text-xs">${l.status||'—'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  /* ================================================
     WIDGET: FAÇA ISSO HOJE
     ================================================ */

  /* ====================================================
     PRONTIDÃO DO SISTEMA

     O CRM calcula certo sobre dado que não existe, e isso é pior do que
     calcular errado: a tela mostra um lucro que é só o valor contratado,
     porque ninguém lançou custo. Este painel é o sistema dizendo, em voz
     alta, o que falta nele para os números valerem alguma coisa.

     Ele some sozinho quando tudo estiver preenchido. Não é um aviso que
     fica para sempre: é uma lista com fim.
     ==================================================== */

  const _PRONTIDAO_KEY = 'crm_prontidao_recolhida';

  function _itensProntidao() {
    const itens = [];

    /* 1. Margem desejada: sem ela o preço/hora não tem como ser calculado. */
    const par = (typeof CustoHora !== 'undefined') ? CustoHora.params() : null;
    const margem = par ? Number(par.margemDesejada) || 0 : 0;
    itens.push({
      ok: margem > 0,
      titulo: 'Margem desejada',
      falta: 'não definida',
      porque: 'sem ela o preço por hora não calcula e todo orçamento sai de cabeça',
      acao: "App.navigate('config')", rotulo: 'Definir',
    });

    /* 2. Catálogo sem preço: cada orçamento continua sendo feito de memória. */
    const cat = DB.getAll('catalogo_servicos');
    const comPreco = cat.filter(c => (Number(c.precoBase) || 0) > 0).length;
    itens.push({
      ok: cat.length > 0 && comPreco === cat.length,
      titulo: 'Preço no catálogo',
      falta: `${comPreco} de ${cat.length} serviços com preço`,
      porque: 'o orçamento rápido não tem de onde tirar valor',
      acao: "App.navigate('orcamento')", rotulo: 'Preencher',
    });

    /* 3. Custo nos serviços: sem custo, margem é o valor contratado inteiro. */
    let comCusto = 0, totalServ = 0;
    if (typeof FinNucleo !== 'undefined') {
      const linhas = FinNucleo.servicos().filter(l => l.projeto && l.projeto.status !== 'cancelado');
      totalServ = linhas.length;
      comCusto = linhas.filter(l => l.temCusto).length;
    }
    itens.push({
      ok: totalServ > 0 && comCusto === totalServ,
      titulo: 'Custo lançado nos serviços',
      falta: `${comCusto} de ${totalServ} com custo`,
      porque: 'sem custo o lucro que aparece é o valor contratado inteiro',
      acao: "App.navigate('financeiro')", rotulo: 'Lançar',
    });

    /* 4. Horas: sem apontamento, mão de obra custa zero em todo serviço. */
    const horas = DB.getAll('timesheet').length;
    itens.push({
      ok: horas > 0,
      titulo: 'Horas apontadas',
      falta: 'nenhuma hora lançada',
      porque: 'a mão de obra entra como custo zero em todos os serviços',
      acao: "App.navigate('projetos')", rotulo: 'Apontar',
    });

    /* 5. Contatos: cliente sem pessoa é cliente sem para quem ligar. */
    const nCli = DB.getAll('clientes').length;
    const nCtt = DB.getAll('contatos').length;
    itens.push({
      ok: nCli === 0 || nCtt >= nCli,
      titulo: 'Contatos dos clientes',
      falta: `${nCtt} contato(s) para ${nCli} cliente(s)`,
      porque: 'follow-up sem telefone vira tarefa manual de procurar o número',
      acao: "App.navigate('contatos')", rotulo: 'Cadastrar',
    });

    return itens;
  }

  function _renderProntidao() {
    let itens;
    try { itens = _itensProntidao(); } catch (e) {
      console.warn('[Dashboard] prontidão:', e);
      return '';
    }
    const faltam = itens.filter(i => !i.ok);
    if (!faltam.length) return '';   // completou: o painel some de vez

    const prontos = itens.length - faltam.length;
    let recolhida = false;
    try { recolhida = localStorage.getItem(_PRONTIDAO_KEY) === '1'; } catch (e) { /* sem storage */ }

    const cabecalho = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <div style="font-weight:700;color:var(--text)">Prontidão do sistema</div>
        <span class="badge badge-yellow">${prontos} de ${itens.length} prontos</span>
        <button class="btn btn-xs btn-ghost" style="margin-left:auto"
          onclick="Dashboard.toggleProntidao()">${recolhida ? 'Ver o que falta' : 'Recolher'}</button>
      </div>`;

    if (recolhida) {
      return `<div class="card mb-4" style="border-left:4px solid #f59e0b">
        <div class="card-body" style="padding:12px 16px">${cabecalho}</div>
      </div>`;
    }

    return `
      <div class="card mb-4" style="border-left:4px solid #f59e0b">
        <div class="card-body" style="padding:14px 16px">
          ${cabecalho}
          <p class="text-sm text-muted" style="margin:8px 0 12px">
            O que está abaixo não é erro do sistema: é informação que só você tem e que ainda não foi digitada.
            Enquanto faltar, os números financeiros desta tela contam uma história melhor do que a real.
          </p>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${faltam.map(i => `
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;background:var(--surface-2);border-radius:var(--radius)">
                <span style="font-size:14px">○</span>
                <div style="flex:1;min-width:180px">
                  <div class="text-sm font-semibold">${Utils.escHtml(i.titulo)}:
                    <span style="color:var(--danger);font-weight:700">${Utils.escHtml(i.falta)}</span></div>
                  <div class="text-xs text-muted">${Utils.escHtml(i.porque)}</div>
                </div>
                <button class="btn btn-xs btn-primary" onclick="${i.acao}">${Utils.escHtml(i.rotulo)}</button>
              </div>`).join('')}
            ${prontos ? `<div class="text-xs text-muted" style="padding-left:10px">
              ${itens.filter(i => i.ok).map(i => Utils.escHtml(i.titulo)).join(' · ')}</div>` : ''}
          </div>
        </div>
      </div>`;
  }

  function toggleProntidao() {
    try {
      const atual = localStorage.getItem(_PRONTIDAO_KEY) === '1';
      localStorage.setItem(_PRONTIDAO_KEY, atual ? '0' : '1');
    } catch (e) { /* sem storage: segue mostrando */ }
    render();
  }

  function _renderFacaIssoHoje(atividades, leads, contasPagar, recebiveis) {
    const hoje = Utils.todayStr();
    const items = [];

    // 1. Atividades do dia (status pendente, data = hoje)
    atividades
      .filter(a => a.status === 'pendente' && a.data === hoje)
      .forEach(a => items.push({
        prioridade: 1,
        icone: Utils.ATIV_TIPO[a.tipo]?.icon || '',
        cor: '#1a56db',
        titulo: a.titulo,
        subtitulo: Utils.getClientName(a.clienteId) || '',
        hora: a.hora || '',
        tipo: 'atividade',
        id: a.id,
        atividadeId: a.id,
        acao: `App.navigate('atividades')`,
      }));

    // 2. Atividades atrasadas (ordenadas por atraso)
    atividades
      .filter(a => a.status === 'pendente' && a.data && a.data < hoje)
      .sort((a,b) => a.data.localeCompare(b.data))
      .slice(0,2)
      .forEach(a => {
        const diasAtraso = Math.round((new Date(hoje) - new Date(a.data)) / 86400000);
        items.push({
          prioridade: 0,
          icone: '',
          cor: '#ef4444',
          titulo: a.titulo,
          subtitulo: `Atrasada ${diasAtraso}d — ${Utils.getClientName(a.clienteId)||''}`,
          hora: '',
          tipo: 'atraso',
          id: a.id,
          acao: `App.navigate('atividades')`,
        });
      });

    // 3. Leads com follow-up atrasado
    leads
      .filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status) && l.dataProximaAcao && l.dataProximaAcao <= hoje)
      .sort((a,b) => a.dataProximaAcao.localeCompare(b.dataProximaAcao))
      .slice(0,2)
      .forEach(l => {
        const diasAtraso = Math.round((new Date(hoje) - new Date(l.dataProximaAcao)) / 86400000);
        items.push({
          prioridade: l.dataProximaAcao < hoje ? 0 : 1,
          icone: '',
          cor: diasAtraso > 0 ? '#f59e0b' : '#8b5cf6',
          titulo: `Follow-up: ${l.titulo}`,
          subtitulo: diasAtraso > 0 ? `Atrasado ${diasAtraso}d` : 'Para hoje',
          hora: '',
          tipo: 'lead',
          id: l.id,
          acao: `App.navigate('pipeline')`,
        });
      });

    // 4. Contas a pagar vencendo hoje ou vencidas
    contasPagar
      .filter(c => c.status === 'pendente' && c.vencimento && c.vencimento <= hoje)
      .sort((a,b) => a.vencimento.localeCompare(b.vencimento))
      .slice(0,2)
      .forEach(c => {
        const vencida = c.vencimento < hoje;
        items.push({
          prioridade: vencida ? 0 : 1,
          icone: '',
          cor: vencida ? '#ef4444' : '#f59e0b',
          titulo: `${c.fornecedor} — ${Utils.formatCurrency(c.valor)}`,
          subtitulo: vencida ? `Vencida em ${Utils.formatDate(c.vencimento)}` : 'Vence hoje',
          hora: '',
          tipo: 'conta',
          id: c.id,
          acao: `App.navigate('financeiro')`,
        });
      });

    // 5. Parcelas vencendo hoje
    recebiveis.forEach(r => {
      (r.parcelas||[]).filter(p => Utils.parcelaAberta(p) && p.vencimento === hoje).forEach(p => {
        const cli = DB.get('clientes', r.clienteId);
        items.push({
          prioridade: 1,
          icone: '',
          cor: '#10b981',
          titulo: `Receber: ${cli?.nome || 'Cliente'} — ${Utils.formatCurrency(p.valor)}`,
          subtitulo: 'Parcela vence hoje',
          hora: '',
          tipo: 'recebivel',
          id: p.id,
          acao: `App.navigate('financeiro')`,
        });
      });
    });

    // Ordenar: atrasados primeiro (prioridade 0), depois por hora
    items.sort((a, b) => a.prioridade - b.prioridade || (a.hora || '').localeCompare(b.hora || ''));

    const top5 = items.slice(0, 5);

    if (top5.length === 0) {
      return `<div class="card mb-4" style="border-left:4px solid var(--success)">
        <div class="card-body" style="display:flex;align-items:center;gap:12px;padding:16px">
          <span style="font-size:16px;font-weight:700;color:var(--success)">OK</span>
          <div>
            <div class="font-bold">Dia limpo!</div>
            <div class="text-sm text-muted">Nenhuma tarefa urgente para hoje. Bom momento para trabalhar no pipeline.</div>
          </div>
        </div>
      </div>`;
    }

    return `<div class="card mb-4" style="border-left:4px solid var(--primary)">
      <div class="card-header">
        <div class="card-title">Faça isso hoje</div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="badge badge-blue">${top5.length} item${top5.length > 1 ? 's' : ''}</span>
          <span class="text-xs text-muted" style="font-size:11px">Arraste atividades para reagendar</span>
        </div>
      </div>
      <div class="card-body" style="padding:0">
        ${top5.map((item, idx) => {
          const isDraggable = item.atividadeId; // só atividades são arrastáveis
          return `
          <div class="hoje-item"
            ${isDraggable ? `draggable="true" ondragstart="Dashboard._dragStart(event,'${item.atividadeId}')"` : ''}
            onclick="${item.acao}"
            style="cursor:${isDraggable?'grab':'pointer'};display:flex;align-items:center;gap:12px;padding:12px 20px;border-bottom:1px solid var(--border);transition:background .15s${isDraggable?';user-select:none':''}"
            onmouseover="this.style.background='var(--bg)'"
            onmouseout="this.style.background=''">
            ${isDraggable ? `<span style="color:var(--text-muted);font-size:14px;cursor:grab;flex-shrink:0" title="Arraste para reagendar">⠿</span>` : ''}
            <div style="width:8px;height:8px;border-radius:50%;background:${item.cor};flex-shrink:0"></div>
            <div style="width:32px;height:32px;border-radius:8px;background:${item.cor}20;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0">${item.icone}</div>
            <div style="flex:1;min-width:0">
              <div class="font-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${Utils.escHtml(item.titulo)}</div>
              <div class="text-xs text-muted">${Utils.escHtml(item.subtitulo)}</div>
            </div>
            ${item.hora ? `<span class="text-xs text-muted">${item.hora}</span>` : ''}
            <span style="font-size:11px;color:${item.cor};font-weight:600;text-transform:uppercase">${item.tipo === 'atraso' ? 'ATRASADO' : item.tipo === 'conta' && item.prioridade === 0 ? 'VENCIDO' : 'HOJE'}</span>
          </div>`;
        }).join('')}

        <!-- Zonas de reagendamento — visíveis durante drag -->
        <div id="dashDropZones" style="display:none;padding:12px 20px;gap:8px;background:var(--primary-light,#eff6ff)">
          <div class="text-xs text-muted font-bold mb-2">Arraste aqui para reagendar:</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${[{n:1,label:'Amanhã'},{n:3,label:'+3 dias'},{n:7,label:'Semana que vem'},{n:14,label:'+2 semanas'},{n:30,label:'Próximo mês'}].map(z=>`
            <div class="dash-drop-zone" data-dias="${z.n}"
              ondragover="Dashboard._dragOver(event)"
              ondragleave="this.classList.remove('drag-over')"
              ondrop="Dashboard._drop(event,${z.n})"
              style="padding:8px 14px;border:2px dashed var(--border);border-radius:8px;font-size:12px;font-weight:600;color:var(--text-muted);cursor:default;transition:.15s;background:var(--surface)"
            >${z.label}</div>`).join('')}
          </div>
        </div>
      </div>
    </div>
    `;
  }

  function _renderMetasKpi() {
    const el = document.getElementById('dashMetasKpi');
    if (!el) return;
    /* Este bloco lê a tabela 'metas' do banco, não o módulo da tela de
       Metas. A trava antiga exigia o módulo carregado e escondia o painel
       à toa agora que a tela de Metas só entra quando é aberta. */

    const anoAtual = new Date().getFullYear();
    const qi = Math.floor(new Date().getMonth() / 3);
    const TRIMESTRES = ['Q1 (Jan–Mar)', 'Q2 (Abr–Jun)', 'Q3 (Jul–Set)', 'Q4 (Out–Dez)'];
    let meta = DB.getAll('metas').find(m => m.ano === anoAtual && m.trimestre === qi);
    const ano = meta ? anoAtual : anoAtual + 1;
    if (!meta) meta = DB.getAll('metas').find(m => m.ano === ano && m.trimestre === 0);
    if (!meta || !meta.receita) { el.innerHTML = ''; return; }

    const meses = [[0,1,2],[3,4,5],[6,7,8],[9,10,11]][qi];
    const inicio = Utils.localDateStr(new Date(ano, meses[0], 1));
    const fim = Utils.localDateStr(new Date(ano, meses[2] + 1, 0));
    const receitaReal = (typeof FinNucleo !== 'undefined')
      ? FinNucleo.receitaPeriodo(inicio, fim) : 0;
    const pct = Math.min(Math.round((receitaReal / meta.receita) * 100), 100);
    const color = pct >= 100 ? 'var(--success)' : pct >= 70 ? 'var(--warning)' : 'var(--primary)';

    el.innerHTML = `
      <div style="margin-top:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <h3 style="font-size:14px;font-weight:700;color:var(--text);margin:0;">Metas do Trimestre — ${TRIMESTRES[qi]}</h3>
          <button class="btn btn-xs btn-ghost" onclick="App.navigate('metas')">Ver tudo →</button>
        </div>
        <div class="card" style="padding:16px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <span style="font-size:13px;font-weight:600;color:var(--text);">Faturamento</span>
            <span style="font-size:13px;font-weight:700;color:${color};">${pct}%</span>
          </div>
          <div style="height:8px;background:var(--border);border-radius:99px;overflow:hidden;margin-bottom:6px;">
            <div style="width:${pct}%;height:100%;background:${color};border-radius:99px;transition:width .5s;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);">
            <span>Realizado: ${Utils.formatCurrency(receitaReal)}</span>
            <span>Meta: ${Utils.formatCurrency(meta.receita)}</span>
          </div>
        </div>
      </div>`;
  }

  function renderAtividades(list) {
    if (!list.length) return '<div class="empty-state" style="padding:30px"><div class="empty-icon"></div><div class="empty-sub">Nenhuma atividade pendente</div></div>';
    return list.map(a => {
      const tipo = Utils.ATIV_TIPO[a.tipo] || { icon: '', bg: '#f1f5f9' };
      const client = Utils.getClientName(a.clienteId);
      const alert = Utils.dateAlert(a.data, a.status);
      return `<div class="activity-item">
        <div class="activity-icon" style="background:${tipo.bg}">${tipo.icon}</div>
        <div class="activity-content">
          <div class="activity-title">${Utils.escHtml(a.titulo)}</div>
          <div class="activity-sub">${Utils.escHtml(client)} · ${Utils.formatDate(a.data)} ${a.hora || ''} ${alert}</div>
        </div>
        <div class="activity-time text-xs text-muted">${Utils.escHtml(a.responsavel || '')}</div>
      </div>`;
    }).join('');
  }

  function renderProjetos(list) {
    if (!list.length) return '<div class="empty-state" style="padding:30px"><div class="empty-icon"></div><div class="empty-sub">Nenhum projeto em andamento</div></div>';
    return list.map(p => {
      const etapas = p.etapas || [];
      const totalPct = etapas.length ? Math.round(etapas.reduce((s,e) => s + (e.pct||0), 0) / etapas.length) : 0;
      const dias = Utils.daysUntil(p.prazo);
      const diasStr = dias == null ? '' : dias < 0 ? `<span class="text-danger">Atrasado ${Math.abs(dias)}d</span>` : dias === 0 ? '<span class="text-warning">Vence hoje</span>' : `${dias}d restantes`;
      return `<div style="padding:12px 0;border-bottom:1px solid var(--border)">
        <div class="flex items-center justify-between mb-2">
          <span class="font-bold text-sm">${Utils.escHtml(p.titulo)}</span>
          <span class="text-xs text-muted">${totalPct}%</span>
        </div>
        <div class="progress mb-1"><div class="progress-fill" style="width:${totalPct}%"></div></div>
        <div class="text-xs text-muted">${Utils.escHtml(Utils.getClientName(p.clienteId))} · ${diasStr}</div>
      </div>`;
    }).join('');
  }

  function renderFollowupAlerts(leads) {
    const vencidos = leads.filter(l => l.dataProximaAcao && Utils.isOverdue(l.dataProximaAcao));
    const hoje = leads.filter(l => l.dataProximaAcao && Utils.isToday(l.dataProximaAcao));
    if (!vencidos.length && !hoje.length) return '';

    const items = [...vencidos.map(l => ({ ...l, urgente: true })), ...hoje].slice(0, 5);
    return `<div class="card mb-4">
      <div class="card-header">
        <div class="card-title">Ações de Follow-up Necessárias</div>
        <span class="badge badge-red">${vencidos.length + hoje.length}</span>
      </div>
      <div class="card-body">
        ${items.map(l => {
          const dias = Utils.daysUntil(l.dataProximaAcao);
          const label = dias < 0 ? `Atrasado ${Math.abs(dias)} dia(s)` : 'Hoje';
          return `<div class="followup-item ${l.urgente ? 'urgent' : ''}">
            <div style="flex:1">
              <div class="font-bold text-sm">${Utils.escHtml(Utils.getClientName(l.clienteId))}</div>
              <div class="text-xs text-muted">${Utils.escHtml(l.titulo)} · ${Utils.escHtml(l.proximaAcao || '')}</div>
            </div>
            <span class="badge ${l.urgente ? 'badge-red' : 'badge-yellow'}">${label}</span>
            <button class="btn btn-xs btn-primary" onclick="App.navigate('pipeline')">Ver Pipeline</button>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  /* ================================================
     DRILL-DOWN — Modal com lista de itens do KPI
     ================================================ */
  function drillDown(tipo) {
    const hoje = Utils.localDateStr(new Date());
    const configs = {
      'leads_ativos': {
        title: 'Leads Ativos',
        get items() { return DB.getAll('leads').filter(l => !['fechado_ganho','executado','fechado_perdido'].includes(l.status)); },
        cols: ['Lead','Etapa','Valor','Responsável'],
        row: l => [Utils.escHtml(l.titulo||'—'), Utils.escHtml(l.status||'—'), Utils.formatCurrency(l.valorEstimado||0), Utils.escHtml(l.responsavel||'—')],
        action: l => `onclick="App.navigate('pipeline');Modal.close()"`,
      },
      'leads_ganhos': {
        title: 'Leads Ganhos',
        get items() { return _filtrarPorPeriodo(DB.getAll('leads').filter(l => ['fechado_ganho','executado'].includes(l.status)), 'dataMudancaStatus'); },
        cols: ['Lead','Valor Fechado','Responsável'],
        row: l => [Utils.escHtml(l.titulo||'—'), Utils.formatCurrency(_valorGanho(l)), Utils.escHtml(l.responsavel||'—')],
        action: l => `onclick="App.navigate('pipeline');Modal.close()"`,
      },
      'leads_novos': {
        title: 'Leads do Período',
        get items() {
          return _filtrarPorPeriodo(DB.getAll('leads'), 'dataEntrada');
        },
        cols: ['Lead','Origem','Data','Responsável'],
        row: l => [Utils.escHtml(l.titulo||'—'), Utils.escHtml(l.origemLead||'—'), Utils.formatDate(l.dataEntrada||''), Utils.escHtml(l.responsavel||'—')],
        action: l => `onclick="App.navigate('pipeline');Modal.close()"`,
      },
      'atividades_atrasadas': {
        title: 'Atividades Atrasadas',
        get items() { return DB.getAll('atividades').filter(a => a.status === 'pendente' && a.data && a.data < hoje); },
        cols: ['Atividade','Tipo','Data','Responsável'],
        row: a => [Utils.escHtml(a.titulo||'—'), Utils.escHtml(a.tipo||'—'), Utils.formatDate(a.data||''), Utils.escHtml(a.responsavel||'—')],
        action: a => `onclick="App.navigate('atividades');Modal.close()"`,
      },
      'projetos_ativos': {
        title: 'Projetos em Andamento',
        get items() { return DB.getAll('projetos').filter(p => p.status === 'em_andamento'); },
        cols: ['Projeto','Cliente','Prazo','Responsável'],
        row: p => [Utils.escHtml(p.titulo||'—'), Utils.escHtml(Utils.getClientName(p.clienteId)||'—'), Utils.formatDate(p.prazo||''), Utils.escHtml(p.responsavel||'—')],
        action: p => `onclick="App.navigate('projetos');Modal.close()"`,
      },
      'receber_avencer': {
        title: 'Recebíveis a Vencer',
        get items() {
          const list = [];
          DB.getAll('recebiveis').forEach(r => {
            (r.parcelas||[]).forEach(p => {
              if (p.status === 'a_vencer' && !Utils.isOverdue(p.vencimento)) {
                list.push({ ...p, _clienteId: r.clienteId });
              }
            });
          });
          return list;
        },
        cols: ['Cliente','Valor','Vencimento'],
        row: p => [Utils.escHtml(Utils.getClientName(p._clienteId)||'—'), Utils.formatCurrency(p.valor||0), Utils.formatDate(p.vencimento||'')],
        action: p => `onclick="App.navigate('financeiro');Modal.close()"`,
      },
      'receber_vencido': {
        title: 'Recebíveis Vencidos',
        get items() {
          const list = [];
          DB.getAll('recebiveis').forEach(r => {
            (r.parcelas||[]).forEach(p => {
              if (p.status === 'a_vencer' && Utils.isOverdue(p.vencimento)) {
                list.push({ ...p, _clienteId: r.clienteId });
              }
            });
          });
          return list;
        },
        cols: ['Cliente','Valor','Vencimento'],
        row: p => [Utils.escHtml(Utils.getClientName(p._clienteId)||'—'), `<span style="color:#ef4444;font-weight:700">${Utils.formatCurrency(p.valor||0)}</span>`, `<span style="color:#ef4444">${Utils.formatDate(p.vencimento||'')}</span>`],
        action: p => `onclick="App.navigate('financeiro');Modal.close()"`,
      },
      'licitacoes_urgentes': {
        title: 'Licitações — Abertura em ≤7 dias',
        get items() {
          return DB.getAll('licitacoes').filter(l => {
            if (Utils.licEncerrada(l.status)) return false;
            const d = Utils.daysUntil(l.dataAbertura);
            return d != null && d >= 0 && d <= 7;
          });
        },
        cols: ['Objeto','Órgão','Data Abertura','Valor'],
        row: l => [Utils.escHtml(l.objeto||l.numero||'—'), Utils.escHtml(l.orgao||'—'), Utils.formatDate(l.dataAbertura||''), Utils.formatCurrency(l.valorEstimado||0)],
        action: l => `onclick="App.navigate('licitacoes');Modal.close()"`,
      },
      'contas_pagar': {
        title: 'Contas a Pagar',
        get items() { return DB.getAll('contaspagar').filter(c => c.status === 'pendente'); },
        cols: ['Descrição','Valor','Vencimento'],
        row: c => [Utils.escHtml(c.fornecedor||c.descricao||'—'), Utils.formatCurrency(c.valor||0), Utils.formatDate(c.vencimento||'')],
        action: c => `onclick="App.navigate('financeiro');Modal.close()"`,
      },
    };
    const cfg = configs[tipo]; if (!cfg) return;
    const items = cfg.items;
    Modal.open({
      title: `${cfg.title} — ${items.length} registro(s)`,
      body: `
        <div style="max-height:55vh;overflow-y:auto">
          <table class="tbl" style="width:100%;border-collapse:collapse;font-size:13px">
            <thead><tr style="background:var(--surface-2,#f8fafc);position:sticky;top:0">
              ${cfg.cols.map(c => `<th style="padding:8px 12px;text-align:left;font-weight:600;color:var(--text-muted);border-bottom:1px solid var(--border)">${c}</th>`).join('')}
            </tr></thead>
            <tbody>
              ${items.length ? items.map(item => `
                <tr style="border-bottom:1px solid var(--border);cursor:pointer;transition:background .15s"
                    onmouseover="this.style.background='var(--surface-2,#f8fafc)'"
                    onmouseout="this.style.background=''" ${cfg.action(item)}>
                  ${cfg.row(item).map(v => `<td style="padding:8px 12px">${v}</td>`).join('')}
                </tr>`).join('')
              : `<tr><td colspan="${cfg.cols.length}" style="padding:32px;text-align:center;color:var(--text-muted)">Nenhum registro</td></tr>`}
            </tbody>
          </table>
        </div>`,
      saveCb: null,
    });
    setTimeout(() => { const f = document.getElementById('modalFoot'); if(f) f.style.display='none'; }, 0);
  }

  /* ── Drag-to-reschedule helpers ──────────────────────────────────────── */
  let _dragAtivId = null;
  let _dragListenerActive = false;

  function _initDragListeners() {
    if (_dragListenerActive) return;
    _dragListenerActive = true;
    document.addEventListener('dragstart', function(e) {
      if (e.target.closest('.hoje-item[draggable="true"]')) {
        const zones = document.getElementById('dashDropZones');
        if (zones) zones.style.display = 'block';
      }
    });
    document.addEventListener('dragend', function() {
      const zones = document.getElementById('dashDropZones');
      if (zones) zones.style.display = 'none';
      document.querySelectorAll('.dash-drop-zone').forEach(el => {
        el.classList.remove('drag-over');
        el.style.borderColor = '';
        el.style.background  = '';
        el.style.color       = '';
      });
    });
  }

  function _dragStart(e, atividadeId) {
    _dragAtivId = atividadeId;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', atividadeId);
  }

  function _dragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('drag-over');
    e.currentTarget.style.borderColor = 'var(--primary)';
    e.currentTarget.style.background  = 'var(--primary-light,#eff6ff)';
    e.currentTarget.style.color       = 'var(--primary)';
  }

  function _drop(e, dias) {
    e.preventDefault();
    const id = _dragAtivId || e.dataTransfer.getData('text/plain');
    if (!id) return;
    const a = DB.get('atividades', id);
    if (!a) return;
    // Calcular nova data
    const base = new Date();
    base.setDate(base.getDate() + dias);
    const novaData = Utils.localDateStr(base);
    DB.update('atividades', id, { data: novaData });
    _dragAtivId = null;
    Toast.success(`Reagendado para ${Utils.formatDate(novaData)}`);
    if (typeof App !== 'undefined') App.updateNotifBadge();
    render();
  }

  return { render, setPeriodo, drillDown, toggleProntidao, _filtrarAlertasContratos, _dragStart, _dragOver, _drop };
})();
