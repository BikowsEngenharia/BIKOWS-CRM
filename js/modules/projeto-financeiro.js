/* ==========================================
   PROJETO-FINANCEIRO.js
   Controle financeiro individual por projeto
   DRE · Recebimentos · Custos · Parceiros
   ========================================== */
const ProjetoFinanceiro = (() => {

  /* ====================================================
     HELPERS INTERNOS
     ==================================================== */
  function _fin(p) {
    return p.financeiro || { recebimentos: [], custos: [], parceiros: [] };
  }

  /* Onde este corpo esta desenhado: 'janela' quando veio de open(), 'ficha'
     quando esta embutido como aba da ficha do servico. O Modal e unico, e
     abrir o formulario de um recebimento substitui o corpo dele; depois de
     salvar e preciso saber para onde voltar. */
  let _ondeEstou = 'janela';

  function _save(projetoId, financeiro) {
    DB.update('projetos', projetoId, { financeiro });
  }

  function _get(projetoId) {
    return DB.get('projetos', projetoId);
  }

  /* ====================================================
     CÁLCULO DRE
     ==================================================== */
  function calcDRE(p) {
    const fin = _fin(p);
    const receita = p.valor || 0;

    // Custos de horas (do campo básico do projeto)
    const custoHoras = (p.horasTrabalhadas || 0) * (p.valorHora || 0);

    // Custos diretos lançados no financeiro do projeto
    const custosLancados = (fin.custos || []).reduce((s, c) => s + (c.valor || 0), 0);

    // Custos diretos do campo básico (compatibilidade)
    const custosBasico = p.custosDirectos || 0;

    // Total custos (evita duplicidade: se há custos lançados, usa eles; senão usa o campo básico)
    const custosDirectos = custosLancados > 0 ? custosLancados : custosBasico;

    const custoTotal = custoHoras + custosDirectos;
    const lucroBruto = receita - custoTotal;

    // Parceiros / comissões (calculadas sobre lucro bruto)
    let totalComissoes = 0;
    (fin.parceiros || []).forEach(par => {
      if (par.tipo === 'comissao') {
        totalComissoes += lucroBruto > 0 ? lucroBruto * (par.percentual || 0) / 100 : 0;
      } else {
        totalComissoes += par.valorFixo || 0;
      }
    });

    const lucroLiquido = lucroBruto - totalComissoes;
    const margemPct = receita > 0 ? Math.round((lucroLiquido / receita) * 100) : 0;

    // Recebimentos
    const totalRecebido = (fin.recebimentos || [])
      .filter(r => r.status === 'recebido')
      .reduce((s, r) => s + (r.valor || 0), 0);
    const totalAReceber = (fin.recebimentos || [])
      .filter(r => Utils.parcelaAberta(r))
      .reduce((s, r) => s + (r.valor || 0), 0);

    return {
      receita, custoHoras, custosDirectos, custoTotal,
      lucroBruto, totalComissoes, lucroLiquido, margemPct,
      totalRecebido, totalAReceber,
    };
  }

  /* ====================================================
     MODAL PRINCIPAL
     ==================================================== */
  function open(projetoId) {
    const p = _get(projetoId);
    if (!p) return;

    _ondeEstou = 'janela';
    Modal.open({
      title: `💰 Financeiro — ${Utils.escHtml(p.titulo)}`,
      size: 'modal-xl',
      body: `<div id="pfHost">${_buildBody(p)}</div>`,
      saveLabel: null,
      cancelLabel: 'Fechar',
    });
  }

  /* Corpo embutido na ficha do servico. Mesmo conteudo da janela, so que
     desenhado dentro da aba Financeiro em vez de abrir outra tela: as
     informacoes principais e o dinheiro do servico ficam no mesmo lugar. */
  function buildEmbutido(projetoId) {
    const p = _get(projetoId);
    if (!p) return '<div class="text-sm text-muted p-3">Serviço não encontrado.</div>';
    _ondeEstou = 'ficha';
    return `<div id="pfHost">${_buildBody(p)}</div>`;
  }

  function _buildBody(p) {
    const dre = calcDRE(p);
    const fin = _fin(p);
    /* A cor sai da margem media da propria carteira, calculada na hora. Um
       limiar fixo no codigo seria meta de negocio em repositorio publico. */
    const margemColor = (typeof FinNucleo !== 'undefined')
      ? FinNucleo.corDaMargem(dre.margemPct)
      : 'var(--text)';

    return `
      <!-- Tabs -->
      <div class="tabs-bar" style="margin-bottom:20px;border-bottom:2px solid var(--border);display:flex;gap:0">
        <button class="pf-tab active" onclick="ProjetoFinanceiro._switchTab('dre','${p.id}')" id="pftab-dre"
          style="padding:8px 18px;border:none;background:none;font-weight:600;color:var(--primary);border-bottom:2px solid var(--primary);cursor:pointer;margin-bottom:-2px">
          📊 DRE
        </button>
        <button class="pf-tab" onclick="ProjetoFinanceiro._switchTab('rec','${p.id}')" id="pftab-rec"
          style="padding:8px 18px;border:none;background:none;color:var(--text-muted);cursor:pointer;margin-bottom:-2px">
          💵 Recebimentos
        </button>
        <button class="pf-tab" onclick="ProjetoFinanceiro._switchTab('custos','${p.id}')" id="pftab-custos"
          style="padding:8px 18px;border:none;background:none;color:var(--text-muted);cursor:pointer;margin-bottom:-2px">
          📦 Custos
        </button>
        <button class="pf-tab" onclick="ProjetoFinanceiro._switchTab('parceiros','${p.id}')" id="pftab-parceiros"
          style="padding:8px 18px;border:none;background:none;color:var(--text-muted);cursor:pointer;margin-bottom:-2px">
          🤝 Parceiros
        </button>
        <button class="pf-tab" onclick="ProjetoFinanceiro._switchTab('orc','${p.id}')" id="pftab-orc"
          style="padding:8px 18px;border:none;background:none;color:var(--text-muted);cursor:pointer;margin-bottom:-2px">
          🎯 Orçado × Realizado${_seloOrcado(p)}
        </button>
      </div>

      <!-- DRE -->
      <div id="pfpanel-dre">${_renderDRE(p, dre, margemColor)}</div>

      <!-- Recebimentos -->
      <div id="pfpanel-rec" style="display:none">${_renderRecebimentos(p, fin, dre)}</div>

      <!-- Custos -->
      <div id="pfpanel-custos" style="display:none">${_renderCustos(p, fin)}</div>

      <!-- Parceiros -->
      <div id="pfpanel-parceiros" style="display:none">${_renderParceiros(p, fin, dre)}</div>

      <!-- Orçado × Realizado -->
      <div id="pfpanel-orc" style="display:none">${_renderOrcado(p)}</div>
    `;
  }

  /* Pastilha no proprio botao da aba: quem estourou o orcamento precisa
     descobrir isso sem ter de clicar em lugar nenhum. */
  function _seloOrcado(p) {
    if (typeof FinNucleo === 'undefined') return '';
    const c = FinNucleo.comparativo(p);
    if (!c || !c.temOrcamento) return '';
    if (c.alerta !== 'estouro' && c.alerta !== 'atencao') return '';
    const cor = FinNucleo.corDoAlerta(c.alerta);
    return ` <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${cor};vertical-align:middle"></span>`;
  }

  function _switchTab(tab, projetoId) {
    ['dre','rec','custos','parceiros','orc'].forEach(t => {
      const panel = document.getElementById('pfpanel-' + t);
      const btn   = document.getElementById('pftab-' + t);
      if (!panel || !btn) return;
      const active = t === tab;
      panel.style.display = active ? '' : 'none';
      btn.style.color        = active ? 'var(--primary)' : 'var(--text-muted)';
      btn.style.fontWeight   = active ? '600' : '400';
      btn.style.borderBottom = active ? '2px solid var(--primary)' : '2px solid transparent';
    });
  }

  /* ====================================================
     PAINEL DRE
     ==================================================== */
  function _renderDRE(p, dre, margemColor) {
    const rows = [
      { label: '(+) Receita do Contrato',   val: dre.receita,         bold: true,  color: 'var(--primary)' },
      { label: '(-) Custo de Horas',         val: -dre.custoHoras,     small: true, color: '#ef4444' },
      { label: '(-) Custos Diretos',         val: -dre.custosDirectos, small: true, color: '#ef4444' },
      { label: '(=) Lucro Bruto',            val: dre.lucroBruto,      bold: true,  sep: true },
      { label: '(-) Comissões / Parceiros',  val: -dre.totalComissoes, small: true, color: '#f59e0b' },
      { label: '(=) Lucro Líquido',          val: dre.lucroLiquido,    bold: true,  sep: true, color: margemColor },
    ];

    const kpis = [
      { label: 'Receita',       val: Utils.formatCurrency(dre.receita),      color: 'var(--primary)' },
      { label: 'Custos Totais', val: Utils.formatCurrency(dre.custoTotal),   color: '#ef4444' },
      { label: 'Lucro Líquido', val: Utils.formatCurrency(dre.lucroLiquido), color: margemColor },
      { label: 'Margem',        val: dre.margemPct + '%',                     color: margemColor },
      { label: 'Recebido',      val: Utils.formatCurrency(dre.totalRecebido), color: '#10b981' },
      { label: 'A Receber',     val: Utils.formatCurrency(dre.totalAReceber), color: '#f59e0b' },
    ];

    return `
      <!-- KPIs -->
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px">
        ${kpis.map(k => `
          <div style="background:var(--bg);border-radius:var(--radius);padding:14px;text-align:center;border-left:3px solid ${k.color}">
            <div class="text-xs text-muted mb-1">${k.label}</div>
            <div class="font-bold" style="color:${k.color};font-size:17px">${k.val}</div>
          </div>`).join('')}
      </div>

      <!-- Demonstrativo -->
      <div style="background:var(--bg);border-radius:var(--radius);padding:16px">
        <div class="font-bold text-sm mb-3">📄 Demonstrativo de Resultado</div>
        ${rows.map(r => `
          <div style="display:flex;justify-content:space-between;align-items:center;
            padding:7px 0;${r.sep ? 'border-top:1px solid var(--border);margin-top:4px' : ''}">
            <span style="font-size:${r.small ? '13px' : '14px'};color:var(--text-muted);padding-left:${r.small ? '16px' : '0'}">${r.label}</span>
            <span style="font-weight:${r.bold ? '700' : '500'};color:${r.color || 'var(--text)'};font-size:${r.bold ? '15px' : '13px'}">
              ${Utils.formatCurrency(Math.abs(r.val))}${r.val < 0 ? ' ↓' : ''}
            </span>
          </div>`).join('')}
      </div>

      <!-- Barra de margem -->
      <div style="margin-top:16px">
        <div class="flex items-center justify-between mb-1">
          <span class="text-xs text-muted">Margem Líquida</span>
          <span class="font-bold" style="color:${margemColor}">${dre.margemPct}%</span>
        </div>
        <div style="background:var(--border);height:10px;border-radius:99px;overflow:hidden">
          <div style="width:${Math.max(0,Math.min(100,dre.margemPct))}%;height:100%;background:${margemColor};border-radius:99px;transition:width .4s"></div>
        </div>
        <div class="text-xs text-muted mt-1">
          ${dre.margemPct >= 40 ? '✅ Excelente margem' : dre.margemPct >= 20 ? '⚠ Margem aceitável — revise custos' : '🔴 Margem baixa — atenção aos custos'}
        </div>
      </div>

      ${dre.custoTotal === 0 && (dre.fin?.custos||[]).length === 0 ? `
        <div style="margin-top:12px;padding:10px;background:#fef9c3;border-radius:var(--radius);font-size:13px;color:#854d0e">
          ℹ Para ver a margem real, registre horas trabalhadas no projeto ou lance custos na aba "Custos".
        </div>` : ''}
    `;
  }

  /* ====================================================
     PAINEL RECEBIMENTOS
     ==================================================== */
  function _renderRecebimentos(p, fin, dre) {
    const recs = fin.recebimentos || [];
    const totalConfig = recs.reduce((s, r) => s + (r.valor || 0), 0);
    const diff = p.valor - totalConfig;

    return `
      <div class="flex items-center justify-between mb-3">
        <div>
          <div class="font-bold">Parcelas / Medições</div>
          <div class="text-xs text-muted">Valor do contrato: ${Utils.formatCurrency(p.valor)} |
            Configurado: ${Utils.formatCurrency(totalConfig)} |
            <span style="color:${Math.abs(diff)<0.01?'#10b981':'#ef4444'};font-weight:600">
              ${Math.abs(diff) < 0.01 ? '✅ Balanceado' : `Falta: ${Utils.formatCurrency(diff)}`}
            </span>
          </div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="ProjetoFinanceiro.openAddRecebimento('${p.id}')">+ Parcela</button>
      </div>

      ${recs.length === 0 ? `
        <div class="empty-state" style="padding:30px">
          <div class="empty-icon">💵</div>
          <div>Nenhuma parcela configurada.</div>
          <div class="text-xs text-muted mt-1">Configure o cronograma de recebimentos do projeto.</div>
        </div>` : `
        <table class="tbl">
          <thead>
            <tr><th>#</th><th>Descrição</th><th>Valor</th><th>Vencimento</th><th>Pagamento</th><th>Status</th><th>Financeiro</th><th>Ações</th></tr>
          </thead>
          <tbody>
            ${recs.map((r, i) => {
              const dias = Utils.daysUntil(r.vencimento);
              const atrasado = Utils.parcelaAberta(r) && dias !== null && dias < 0;
              return `<tr>
                <td class="text-xs text-muted font-bold">${i + 1}</td>
                <td class="font-bold text-sm">${Utils.escHtml(r.descricao || `Parcela ${i+1}`)}</td>
                <td class="font-bold">${Utils.formatCurrency(r.valor)}</td>
                <td class="text-sm ${atrasado ? 'text-danger' : ''}">
                  ${Utils.formatDate(r.vencimento)}
                  ${atrasado ? `<div class="text-xs">⚠ ${Math.abs(dias)}d atraso</div>` : ''}
                </td>
                <td class="text-xs text-muted">${Utils.escHtml(r.formaPagamento || '—')}</td>
                <td>${r.status === 'recebido'
                  ? `<span class="badge badge-green">✅ Recebido</span><div class="text-xs text-muted">${Utils.formatDate(r.dataRecebimento)}</div>`
                  : `<span class="badge badge-yellow">⏳ Pendente</span>`}</td>
                <td>${r.lancadoFinanceiro
                  ? `<span class="badge badge-green text-xs">✅ Lançado</span>`
                  : `<span class="badge badge-gray text-xs">Não lançado</span>`}</td>
                <td>
                  <div class="tbl-actions">
                    ${Utils.parcelaAberta(r) ? `
                      <button class="btn btn-xs btn-primary" onclick="ProjetoFinanceiro.marcarRecebido('${p.id}','${r.id}')">✅ Receber</button>
                    ` : ''}
                    ${!r.lancadoFinanceiro ? `
                      <button class="btn btn-xs btn-secondary" onclick="ProjetoFinanceiro.lancarFinanceiro('${p.id}','${r.id}')">📤 Lançar</button>
                    ` : ''}
                    <button class="btn btn-xs btn-danger" onclick="ProjetoFinanceiro.removeRecebimento('${p.id}','${r.id}')">🗑</button>
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>

        <div style="margin-top:12px;padding:10px;background:var(--bg);border-radius:var(--radius);font-size:13px">
          💡 <strong>Lançar no Financeiro:</strong> gera um recebível no controle geral da empresa com a data de vencimento configurada.
          <strong>Receber:</strong> marca como pago e registra o recebimento no caixa.
        </div>
      `}
    `;
  }

  /* ====================================================
     PAINEL CUSTOS
     ==================================================== */
  function _renderCustos(p, fin) {
    const custos = fin.custos || [];
    const total = custos.reduce((s, c) => s + (c.valor || 0), 0);

    return `
      <div class="flex items-center justify-between mb-3">
        <div>
          <div class="font-bold">Custos do Projeto</div>
          <div class="text-xs text-muted">Total lançado: <strong>${Utils.formatCurrency(total)}</strong></div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="ProjetoFinanceiro.openAddCusto('${p.id}')">+ Custo</button>
      </div>

      ${custos.length === 0 ? `
        <div class="empty-state" style="padding:30px">
          <div class="empty-icon">📦</div>
          <div>Nenhum custo lançado neste projeto.</div>
          <div class="text-xs text-muted mt-1">Lance deslocamentos, materiais, subcontratações e outros custos diretos.</div>
        </div>` : `
        <table class="tbl">
          <thead>
            <tr><th>Descrição</th><th>Categoria</th><th>Fornecedor</th><th>Data</th><th>Valor</th><th>Financeiro</th><th>Ações</th></tr>
          </thead>
          <tbody>
            ${custos.map(c => `<tr>
              <td class="font-bold text-sm">${Utils.escHtml(c.descricao)}</td>
              <td class="text-xs text-muted">${Utils.escHtml(c.categoria || '—')}</td>
              <td class="text-sm">${Utils.escHtml(c.fornecedor || '—')}</td>
              <td class="text-sm text-muted">${Utils.formatDate(c.data)}</td>
              <td class="font-bold text-danger">${Utils.formatCurrency(c.valor)}</td>
              <td>${c.lancadoFinanceiro
                ? `<span class="badge badge-green text-xs">✅ Lançado</span>`
                : `<span class="badge badge-gray text-xs">Não lançado</span>`}</td>
              <td>
                <div class="tbl-actions">
                  ${!c.lancadoFinanceiro ? `
                    <button class="btn btn-xs btn-secondary" onclick="ProjetoFinanceiro.lancarCustoFinanceiro('${p.id}','${c.id}')">📤 Lançar</button>
                  ` : ''}
                  <button class="btn btn-xs btn-danger" onclick="ProjetoFinanceiro.removeCusto('${p.id}','${c.id}')">🗑</button>
                </div>
              </td>
            </tr>`).join('')}
          </tbody>
        </table>

        <div class="flex justify-between mt-3 font-bold" style="padding:10px;background:var(--bg);border-radius:var(--radius)">
          <span>Total de Custos</span>
          <span style="color:#ef4444">${Utils.formatCurrency(total)}</span>
        </div>

        <div style="margin-top:8px;font-size:13px;color:var(--text-muted)">
          💡 <strong>Lançar no Financeiro:</strong> registra como conta a pagar no controle geral da empresa,
          garantindo que o caixa reflita esses gastos.
        </div>
      `}
    `;
  }

  /* ====================================================
     PAINEL PARCEIROS
     ==================================================== */
  function _renderParceiros(p, fin, dre) {
    const parceiros = fin.parceiros || [];

    return `
      <div class="flex items-center justify-between mb-3">
        <div>
          <div class="font-bold">Parceiros / Comissões</div>
          <div class="text-xs text-muted">Comissões calculadas sobre o lucro bruto do projeto</div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="ProjetoFinanceiro.openAddParceiro('${p.id}')">+ Parceiro</button>
      </div>

      <!-- Aviso de base de cálculo -->
      <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:var(--radius);padding:10px 14px;margin-bottom:14px;font-size:13px">
        📐 <strong>Base de cálculo:</strong> Lucro Bruto = ${Utils.formatCurrency(dre.lucroBruto)}
        (Receita ${Utils.formatCurrency(dre.receita)} − Custos ${Utils.formatCurrency(dre.custoTotal)})
      </div>

      ${parceiros.length === 0 ? `
        <div class="empty-state" style="padding:30px">
          <div class="empty-icon">🤝</div>
          <div>Nenhum parceiro cadastrado.</div>
          <div class="text-xs text-muted mt-1">Adicione parceiros com comissão % sobre lucro bruto ou valor fixo.</div>
        </div>` : `
        <table class="tbl">
          <thead>
            <tr><th>Nome / Empresa</th><th>Tipo</th><th>Base / Valor</th><th>Valor a Pagar</th><th>Vencimento</th><th>Status</th><th>Financeiro</th><th>Ações</th></tr>
          </thead>
          <tbody>
            ${parceiros.map(par => {
              const valorPagar = par.tipo === 'comissao'
                ? (dre.lucroBruto > 0 ? dre.lucroBruto * (par.percentual || 0) / 100 : 0)
                : (par.valorFixo || 0);
              return `<tr>
                <td class="font-bold text-sm">${Utils.escHtml(par.nome)}</td>
                <td>${par.tipo === 'comissao'
                  ? `<span class="badge badge-purple">% Comissão</span>`
                  : `<span class="badge badge-blue">Fixo</span>`}</td>
                <td class="text-sm">${par.tipo === 'comissao'
                  ? `${par.percentual}% sobre lucro bruto`
                  : Utils.formatCurrency(par.valorFixo)}</td>
                <td class="font-bold" style="color:#f59e0b">${Utils.formatCurrency(valorPagar)}</td>
                <td class="text-sm text-muted">${Utils.formatDate(par.vencimento) || '—'}</td>
                <td>${par.status === 'pago'
                  ? `<span class="badge badge-green">✅ Pago</span>`
                  : `<span class="badge badge-yellow">⏳ Pendente</span>`}</td>
                <td>${par.lancadoFinanceiro
                  ? `<span class="badge badge-green text-xs">✅ Lançado</span>`
                  : `<span class="badge badge-gray text-xs">Não lançado</span>`}</td>
                <td>
                  <div class="tbl-actions">
                    ${par.status !== 'pago' ? `
                      <button class="btn btn-xs btn-primary" onclick="ProjetoFinanceiro.marcarParceiroPago('${p.id}','${par.id}')">✅ Pagar</button>
                    ` : ''}
                    ${!par.lancadoFinanceiro ? `
                      <button class="btn btn-xs btn-secondary" onclick="ProjetoFinanceiro.lancarParceiroFinanceiro('${p.id}','${par.id}')">📤 Lançar</button>
                    ` : ''}
                    <button class="btn btn-xs btn-danger" onclick="ProjetoFinanceiro.removeParceiro('${p.id}','${par.id}')">🗑</button>
                  </div>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>

        <div class="flex justify-between mt-3 font-bold" style="padding:10px;background:var(--bg);border-radius:var(--radius)">
          <span>Total de Comissões / Pagamentos</span>
          <span style="color:#f59e0b">${Utils.formatCurrency(dre.totalComissoes)}</span>
        </div>
      `}
    `;
  }

  /* ====================================================
     AÇÕES — RECEBIMENTOS
     ==================================================== */
  function openAddRecebimento(projetoId) {
    const p = _get(projetoId);
    if (!p) return;
    const fin = _fin(p);
    const recs = fin.recebimentos || [];
    const idx = recs.length + 1;

    Modal.open({
      title: '+ Nova Parcela / Medição',
      size: 'modal-sm',
      body: `
        <div class="form-group">
          <label class="form-label">Descrição</label>
          <input class="form-control" id="pfRecDescricao" value="Parcela ${idx}" placeholder="Ex: Parcela 1, Medição Final...">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Valor (R$) *</label>
            <input class="form-control" id="pfRecValor" type="text" inputmode="decimal" placeholder="0,00">
          </div>
          <div class="form-group">
            <label class="form-label">Vencimento *</label>
            <input class="form-control" id="pfRecVencimento" type="date" value="${Utils.todayStr()}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Forma de Pagamento</label>
          <select class="form-control" id="pfRecForma">
            <option value="">—</option>
            <option value="PIX">PIX</option>
            <option value="Transferência">Transferência Bancária</option>
            <option value="Boleto">Boleto</option>
            <option value="Cheque">Cheque</option>
            <option value="Dinheiro">Dinheiro</option>
          </select>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:4px">
          <input type="checkbox" id="pfRecLancar" checked>
          <span class="text-sm">Lançar automaticamente no financeiro geral (Contas a Receber)</span>
        </label>
      `,
      saveCb: () => _saveRecebimento(projetoId),
    });
  }

  function _saveRecebimento(projetoId) {
    const valor = Utils.parseMoney(document.getElementById('pfRecValor').value);
    const vencimento = document.getElementById('pfRecVencimento').value;
    if (!valor || !vencimento) { Toast.error('Valor e vencimento obrigatórios'); return; }

    const p = _get(projetoId);
    const fin = _fin(p);
    const novoId = Date.now().toString(36) + Math.random().toString(36).substr(2,4);
    const lancar = document.getElementById('pfRecLancar').checked;

    const rec = {
      id: novoId,
      descricao: document.getElementById('pfRecDescricao').value.trim() || `Parcela ${(fin.recebimentos||[]).length + 1}`,
      valor,
      vencimento,
      formaPagamento: document.getElementById('pfRecForma').value,
      status: 'pendente',
      lancadoFinanceiro: false,
      recebiveisId: null, // será preenchido ao lançar
    };

    fin.recebimentos = [...(fin.recebimentos || []), rec];

    if (lancar) _lancarRecebimentoGeral(p, rec); // seta rec.recebiveisId + rec.lancadoFinanceiro

    _save(projetoId, fin); // salva uma vez após o lançamento

    Modal.close();
    Toast.success('Parcela adicionada!');
    _voltarAoFinanceiro(projetoId);
  }

  function marcarRecebido(projetoId, recId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    const rec = (fin.recebimentos || []).find(r => r.id === recId);
    if (!rec) return;

    // Mini modal para confirmar data de recebimento
    Modal.open({
      title: '✅ Confirmar Recebimento',
      size: 'modal-sm',
      body: `
        <p class="text-sm mb-3">Confirme a data de recebimento de <strong>${Utils.formatCurrency(rec.valor)}</strong> — ${Utils.escHtml(rec.descricao)}.</p>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Data de Recebimento</label>
            <input class="form-control" id="pfDataReceb" type="date" value="${Utils.todayStr()}">
          </div>
          <div class="form-group">
            <label class="form-label">Forma de Pagamento</label>
            <select class="form-control" id="pfFormaReceb">
              <option value="PIX" ${rec.formaPagamento==='PIX'?'selected':''}>PIX</option>
              <option value="Transferência" ${rec.formaPagamento==='Transferência'?'selected':''}>Transferência</option>
              <option value="Boleto" ${rec.formaPagamento==='Boleto'?'selected':''}>Boleto</option>
              <option value="Cheque" ${rec.formaPagamento==='Cheque'?'selected':''}>Cheque</option>
              <option value="Dinheiro" ${rec.formaPagamento==='Dinheiro'?'selected':''}>Dinheiro</option>
            </select>
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
          <input type="checkbox" id="pfLancarCaixa" checked>
          <span class="text-sm">Registrar no caixa geral (Lançamentos)</span>
        </label>
      `,
      saveCb: () => {
        const dataRecebimento = document.getElementById('pfDataReceb').value;
        if (typeof Fechamento !== 'undefined' && !Fechamento.permite(dataRecebimento, 'Este recebimento')) return;
        const forma = document.getElementById('pfFormaReceb').value;
        const lancarCaixa = document.getElementById('pfLancarCaixa').checked;

        rec.status = 'recebido';
        rec.dataRecebimento = dataRecebimento;
        rec.formaPagamento = forma;

        // Fecha o registro no financeiro geral (Contas a Receber) se existir
        if (rec.recebiveisId) {
          DB.update('recebiveis', rec.recebiveisId, {
            status: 'recebido',
            dataRecebimento,
            formaPagamento: forma,
          });
        }

        // Registra entrada no caixa geral
        if (lancarCaixa) {
          DB.create('lancamentos', {
            descricao: `${p.titulo} — ${rec.descricao}`,
            valor: rec.valor,
            tipo: 'receita',
            // status é obrigatório: o DRE soma receita com status 'recebido' e
            // "A Receber" soma 'a_receber'. Sem status, o lançamento existia na
            // lista mas não entrava em cálculo nenhum — R$ 55.929,78 de receita
            // ficaram invisíveis assim até 07/11/2026.
            status: 'recebido',
            data: dataRecebimento,
            categoria: 'Serviços de Engenharia',
            formaPagamento: forma,
            projetoId,
            origem: 'projeto_financeiro',
          });
          rec.lancadoFinanceiro = true;
        }

        _save(projetoId, fin);
        Modal.close();
        Toast.success('Recebimento registrado!');
        _voltarAoFinanceiro(projetoId);
      },
    });
  }

  function lancarFinanceiro(projetoId, recId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    const rec = (fin.recebimentos || []).find(r => r.id === recId);
    if (!rec) return;

    // Lança em recebiveis (contas a receber) e guarda o ID para fechar depois
    const recebivel = DB.create('recebiveis', {
      descricao: `${p.titulo} — ${rec.descricao}`,
      clienteId: p.clienteId,
      valor: rec.valor,
      vencimento: rec.vencimento,
      status: 'pendente',
      formaPagamento: rec.formaPagamento,
      projetoId,
      origem: 'projeto_financeiro',
    });
    rec.recebiveisId = recebivel.id; // link para fechar ao receber
    rec.lancadoFinanceiro = true;
    _save(projetoId, fin);
    Toast.success('Parcela lançada no financeiro geral!');
    _refresh(projetoId);
  }

  function removeRecebimento(projetoId, recId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    fin.recebimentos = (fin.recebimentos || []).filter(r => r.id !== recId);
    _save(projetoId, fin);
    Toast.success('Parcela removida');
    _refresh(projetoId);
  }

  /* ====================================================
     AÇÕES — CUSTOS
     ==================================================== */
  function openAddCusto(projetoId) {
    Modal.open({
      title: '+ Novo Custo',
      size: 'modal-sm',
      body: `
        <div class="form-group">
          <label class="form-label">Descrição *</label>
          <input class="form-control" id="pfCustoDesc" placeholder="Ex: Deslocamento, Material, Subcontratação...">
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Valor (R$) *</label>
            <input class="form-control" id="pfCustoValor" type="text" inputmode="decimal">
          </div>
          <div class="form-group">
            <label class="form-label">Data</label>
            <input class="form-control" id="pfCustoData" type="date" value="${Utils.todayStr()}">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Categoria</label>
            <select class="form-control" id="pfCustoCat">
              <option value="">—</option>
              <option value="Deslocamento">Deslocamento / Combustível</option>
              <option value="Hospedagem">Hospedagem / Alimentação</option>
              <option value="Materiais">Materiais / Equipamentos</option>
              <option value="Subcontratação">Subcontratação</option>
              <option value="EPI">EPIs / Segurança</option>
              <option value="Outros">Outros</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Fornecedor / Nome</label>
            <input class="form-control" id="pfCustoForn" placeholder="Opcional">
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:4px">
          <input type="checkbox" id="pfCustoLancar">
          <span class="text-sm">Preciso pagar isto a um fornecedor numa data (cria uma conta a pagar)</span>
        </label>
        <div class="text-xs text-muted mt-1">
          O custo já entra no resultado deste serviço e no total que vai para o financeiro geral.
          Marque acima só quando houver alguém esperando o pagamento e você quiser controlar a data:
          a conta a pagar é apenas o controle de quando e a quem pagar, e o valor não é contado duas vezes.
        </div>
      `,
      saveCb: () => _saveCusto(projetoId),
    });
  }

  function _saveCusto(projetoId) {
    const desc = document.getElementById('pfCustoDesc').value.trim();
    const valor = Utils.parseMoney(document.getElementById('pfCustoValor').value);
    if (!desc || !valor) { Toast.error('Descrição e valor obrigatórios'); return; }
    /* Custo lancado com data em mes fechado mudaria o resultado daquele mes:
       o custo do servico entra no DRE pela data do proprio custo. */
    const dataCusto = document.getElementById('pfCustoData').value;
    if (typeof Fechamento !== 'undefined' && !Fechamento.permite(dataCusto, 'Este custo')) return;

    const p = _get(projetoId);
    const fin = _fin(p);
    const novoId = Date.now().toString(36) + Math.random().toString(36).substr(2,4);
    const lancar = document.getElementById('pfCustoLancar').checked;

    const custo = {
      id: novoId,
      descricao: desc,
      valor,
      data: document.getElementById('pfCustoData').value,
      categoria: document.getElementById('pfCustoCat').value,
      fornecedor: document.getElementById('pfCustoForn').value.trim(),
      lancadoFinanceiro: false,
    };

    fin.custos = [...(fin.custos || []), custo];
    _save(projetoId, fin);

    if (lancar) {
      DB.create('contaspagar', {
        fornecedor: custo.fornecedor || custo.descricao,
        descricao: `${p.titulo} — ${custo.descricao}`,
        valor: custo.valor,
        vencimento: custo.data,
        status: 'pendente',
        categoria: custo.categoria || 'Custos de Projeto',
        projetoId,
        origem: 'projeto_financeiro',
      });
      custo.lancadoFinanceiro = true;
      _save(projetoId, fin);
    }

    Modal.close();
    Toast.success('Custo lançado!');
    _voltarAoFinanceiro(projetoId);
  }

  function lancarCustoFinanceiro(projetoId, custoId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    const custo = (fin.custos || []).find(c => c.id === custoId);
    if (!custo) return;

    DB.create('contaspagar', {
      fornecedor: custo.fornecedor || custo.descricao,
      descricao: `${p.titulo} — ${custo.descricao}`,
      valor: custo.valor,
      vencimento: custo.data,
      status: 'pendente',
      categoria: custo.categoria || 'Custos de Projeto',
      projetoId,
      origem: 'projeto_financeiro',
    });
    custo.lancadoFinanceiro = true;
    _save(projetoId, fin);
    Toast.success('Custo lançado no financeiro geral!');
    _refresh(projetoId);
  }

  function removeCusto(projetoId, custoId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    fin.custos = (fin.custos || []).filter(c => c.id !== custoId);
    _save(projetoId, fin);
    Toast.success('Custo removido');
    _refresh(projetoId);
  }

  /* ====================================================
     AÇÕES — PARCEIROS
     ==================================================== */
  function openAddParceiro(projetoId) {
    const p = _get(projetoId);
    const dre = calcDRE(p);

    Modal.open({
      title: '+ Novo Parceiro / Comissão',
      size: 'modal-sm',
      body: `
        <div class="form-group">
          <label class="form-label">Nome / Empresa *</label>
          <input class="form-control" id="pfParNome" placeholder="Ex: Eng. João Silva, Empresa XYZ">
        </div>
        <div class="form-group">
          <label class="form-label">Tipo de Remuneração *</label>
          <select class="form-control" id="pfParTipo" onchange="ProjetoFinanceiro._toggleTipoParceiro()">
            <option value="comissao">% Comissão sobre Lucro Bruto</option>
            <option value="fixo">Valor Fixo</option>
          </select>
        </div>

        <div id="pfParComissaoGrp">
          <div class="form-group">
            <label class="form-label">Percentual de Comissão (%)</label>
            <input class="form-control" id="pfParPercentual" type="number" step="0.1" min="0" max="100" placeholder="Ex: 10">
          </div>
          <div style="background:#f0fdf4;border-radius:var(--radius);padding:8px 12px;font-size:13px;margin-bottom:12px">
            💡 Lucro Bruto atual: <strong>${Utils.formatCurrency(dre.lucroBruto)}</strong>
            — valor será recalculado ao fechar o projeto.
          </div>
        </div>

        <div id="pfParFixoGrp" style="display:none">
          <div class="form-group">
            <label class="form-label">Valor Fixo (R$)</label>
            <input class="form-control" id="pfParValorFixo" type="text" inputmode="decimal" placeholder="0,00">
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Data de Pagamento</label>
            <input class="form-control" id="pfParVencimento" type="date">
          </div>
          <div class="form-group">
            <label class="form-label">Observações</label>
            <input class="form-control" id="pfParObs" placeholder="Acordo, contrato, etc.">
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;margin-top:4px">
          <input type="checkbox" id="pfParLancar">
          <span class="text-sm">Lançar como conta a pagar no financeiro geral</span>
        </label>
      `,
      saveCb: () => _saveParceiro(projetoId),
    });
  }

  function _toggleTipoParceiro() {
    const tipo = document.getElementById('pfParTipo').value;
    document.getElementById('pfParComissaoGrp').style.display = tipo === 'comissao' ? '' : 'none';
    document.getElementById('pfParFixoGrp').style.display = tipo === 'fixo' ? '' : 'none';
  }

  function _saveParceiro(projetoId) {
    const nome = document.getElementById('pfParNome').value.trim();
    const tipo = document.getElementById('pfParTipo').value;
    if (!nome) { Toast.error('Nome obrigatório'); return; }

    const p = _get(projetoId);
    const fin = _fin(p);
    const dre = calcDRE(p);
    const novoId = Date.now().toString(36) + Math.random().toString(36).substr(2,4);
    const lancar = document.getElementById('pfParLancar').checked;

    const percentual = Number(document.getElementById('pfParPercentual').value) || 0;
    const valorFixo  = Utils.parseMoney(document.getElementById('pfParValorFixo').value) || 0;
    const vencimento = document.getElementById('pfParVencimento').value;

    const valorPagar = tipo === 'comissao'
      ? (dre.lucroBruto > 0 ? dre.lucroBruto * percentual / 100 : 0)
      : valorFixo;

    const parceiro = {
      id: novoId,
      nome,
      tipo,
      percentual: tipo === 'comissao' ? percentual : null,
      valorFixo: tipo === 'fixo' ? valorFixo : null,
      vencimento,
      observacoes: document.getElementById('pfParObs').value.trim(),
      status: 'pendente',
      lancadoFinanceiro: false,
    };

    fin.parceiros = [...(fin.parceiros || []), parceiro];
    _save(projetoId, fin);

    if (lancar && valorPagar > 0 && vencimento) {
      DB.create('contaspagar', {
        fornecedor: nome,
        descricao: `Comissão/Parceria — ${p.titulo}`,
        valor: valorPagar,
        vencimento,
        status: 'pendente',
        categoria: 'Comissões / Parcerias',
        projetoId,
        origem: 'projeto_financeiro',
      });
      parceiro.lancadoFinanceiro = true;
      _save(projetoId, fin);
    }

    Modal.close();
    Toast.success('Parceiro adicionado!');
    _voltarAoFinanceiro(projetoId);
  }

  function marcarParceiroPago(projetoId, parceiroId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    const par = (fin.parceiros || []).find(x => x.id === parceiroId);
    if (!par) return;
    const dre = calcDRE(p);
    const valorPagar = par.tipo === 'comissao'
      ? (dre.lucroBruto > 0 ? dre.lucroBruto * (par.percentual || 0) / 100 : 0)
      : (par.valorFixo || 0);

    Modal.open({
      title: '✅ Registrar Pagamento ao Parceiro',
      size: 'modal-sm',
      body: `
        <p class="text-sm mb-3">Confirmar pagamento de <strong>${Utils.formatCurrency(valorPagar)}</strong> para <strong>${Utils.escHtml(par.nome)}</strong>.</p>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Data do Pagamento</label>
            <input class="form-control" id="pfParDataPgto" type="date" value="${Utils.todayStr()}">
          </div>
          <div class="form-group">
            <label class="form-label">Forma de Pagamento</label>
            <select class="form-control" id="pfParFormaPgto">
              <option value="PIX">PIX</option>
              <option value="Transferência">Transferência</option>
              <option value="Dinheiro">Dinheiro</option>
              <option value="Cheque">Cheque</option>
            </select>
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer">
          <input type="checkbox" id="pfParLancarPgto" checked>
          <span class="text-sm">Registrar saída no caixa geral (Lançamentos)</span>
        </label>
      `,
      saveCb: () => {
        const data = document.getElementById('pfParDataPgto').value;
        if (typeof Fechamento !== 'undefined' && !Fechamento.permite(data, 'Este pagamento de comissão')) return;
        const forma = document.getElementById('pfParFormaPgto').value;
        const lancar = document.getElementById('pfParLancarPgto').checked;

        par.status = 'pago';
        par.dataPagamento = data;

        if (lancar) {
          DB.create('lancamentos', {
            descricao: `Comissão ${par.nome} — ${p.titulo}`,
            valor: valorPagar,
            tipo: 'despesa',
            status: 'pago',   // mesma razão do lançamento de receita acima
            data,
            categoria: 'Comissões / Parcerias',
            formaPagamento: forma,
            projetoId,
            origem: 'projeto_financeiro',
          });
          par.lancadoFinanceiro = true;
        }

        _save(projetoId, fin);
        Modal.close();
        Toast.success('Pagamento ao parceiro registrado!');
        _voltarAoFinanceiro(projetoId);
      },
    });
  }

  function lancarParceiroFinanceiro(projetoId, parceiroId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    const par = (fin.parceiros || []).find(x => x.id === parceiroId);
    if (!par) return;
    const dre = calcDRE(p);
    const valorPagar = par.tipo === 'comissao'
      ? (dre.lucroBruto > 0 ? dre.lucroBruto * (par.percentual || 0) / 100 : 0)
      : (par.valorFixo || 0);

    if (!valorPagar) { Toast.error('Valor zerado — registre os custos do projeto primeiro.'); return; }
    if (!par.vencimento) { Toast.error('Defina a data de pagamento do parceiro antes de lançar.'); return; }

    DB.create('contaspagar', {
      fornecedor: par.nome,
      descricao: `Comissão/Parceria — ${p.titulo}`,
      valor: valorPagar,
      vencimento: par.vencimento,
      status: 'pendente',
      categoria: 'Comissões / Parcerias',
      projetoId,
      origem: 'projeto_financeiro',
    });
    par.lancadoFinanceiro = true;
    _save(projetoId, fin);
    Toast.success('Comissão lançada no financeiro geral!');
    _refresh(projetoId);
  }

  function removeParceiro(projetoId, parceiroId) {
    const p = _get(projetoId);
    const fin = _fin(p);
    fin.parceiros = (fin.parceiros || []).filter(x => x.id !== parceiroId);
    _save(projetoId, fin);
    Toast.success('Parceiro removido');
    _refresh(projetoId);
  }

  /* ====================================================
     LANÇAMENTO INICIAL NO FINANCEIRO GERAL
     (chamado quando status → em_andamento/contratado)
     ==================================================== */
  function sugerirConfiguracaoPagamentos(projetoId) {
    const p = _get(projetoId);
    if (!p || !p.valor) return;
    const fin = _fin(p);
    if ((fin.recebimentos || []).length > 0) return; // já configurado

    setTimeout(() => {
      Toast.show(
        `💰 Projeto "<strong>${Utils.escHtml(p.titulo)}</strong>" em andamento. ` +
        `<a href="#" onclick="ProjetoFinanceiro.open('${projetoId}');return false;" style="color:var(--primary);font-weight:600">` +
        `Configure o cronograma de recebimentos →</a>`,
        8000
      );
    }, 800);
  }

  /* ====================================================
     UTILITÁRIOS
     ==================================================== */
  function _lancarRecebimentoGeral(p, rec) {
    // Cria em Contas a Receber e guarda o ID para fechar ao confirmar recebimento
    const recebivel = DB.create('recebiveis', {
      descricao: `${p.titulo} — ${rec.descricao}`,
      clienteId: p.clienteId,
      valor: rec.valor,
      vencimento: rec.vencimento,
      status: 'pendente',
      formaPagamento: rec.formaPagamento,
      projetoId: p.id,
      origem: 'projeto_financeiro',
    });
    rec.recebiveisId = recebivel.id; // link para fechar ao confirmar recebimento
    rec.lancadoFinanceiro = true;
  }

  /* ====================================================
     ORÇADO × REALIZADO
     Responde, enquanto o serviço ainda está acontecendo: "está dando certo?"
     Depois de entregue, responde outra: "o que eu errei na estimativa?" —
     que é o que faz o próximo orçamento sair melhor.
     ==================================================== */
  function _renderOrcado(p) {
    if (typeof FinNucleo === 'undefined') {
      return '<div class="text-sm text-muted p-3">Núcleo financeiro não carregado.</div>';
    }
    const c = FinNucleo.comparativo(p);
    if (!c) return '<div class="text-sm text-muted p-3">Serviço não encontrado.</div>';

    if (!c.temOrcamento) {
      return `
        <div class="empty-state">
          <div class="empty-icon">🎯</div>
          <div class="empty-title">Nenhum orçamento previsto</div>
          <div class="empty-sub">Sem o custo previsto gravado, só dá para ver o resultado depois que o serviço acaba.
            Com ele, o sistema avisa enquanto ainda dá para fazer alguma coisa.<br><br>
            Até aqui este serviço consumiu <strong>${Utils.formatCurrency(c.realizado.custoTotal)}</strong>
            ${c.avanco != null ? ` com ${c.avanco}% das etapas concluídas` : ''}.</div>
          <button class="btn btn-primary mt-4" onclick="ProjetoFinanceiro.definirOrcamento('${p.id}')">Definir orçamento</button>
        </div>`;
    }

    const cor = FinNucleo.corDoAlerta(c.alerta);
    const rot = FinNucleo.rotuloDoAlerta(c.alerta);
    const consumido = c.consumidoPct == null ? 0 : c.consumidoPct;

    /* Linha de comparação. Gastar menos é bom em todos os campos de custo,
       então o desvio negativo é verde — MENOS quando o realizado é zero. Zero
       não é economia, é dado que ninguém lançou, e pintar isso de verde
       entregaria uma boa notícia que não existe. */
    const linha = (rotulo, prev, real, fmt, sub) => {
      const d = real - prev;
      const pct = prev > 0 ? Math.round((d / prev) * 100) : null;
      const vazio = real === 0 && prev > 0;
      const cor = (d === 0 || vazio) ? 'var(--text-muted)'
        : (d < 0 ? 'var(--ok-txt)' : 'var(--ruim-txt)');
      return `<tr>
        <td class="text-sm">${rotulo}${sub ? `<div class="text-xs text-muted">${sub}</div>` : ''}</td>
        <td class="text-right">${fmt(prev)}</td>
        <td class="text-right font-semibold ${vazio ? 'text-muted' : ''}">${fmt(real)}</td>
        <td class="text-right font-bold" style="color:${cor}">
          ${vazio ? '<span class="text-xs" style="font-weight:600">nada lançado</span>'
            : (d === 0 ? '—' : (d > 0 ? '+' : '') + fmt(d))}
          ${(pct != null && d !== 0 && !vazio) ? `<div class="text-xs" style="font-weight:600">${pct > 0 ? '+' : ''}${pct}%</div>` : ''}
        </td>
      </tr>`;
    };
    const moeda = v => Utils.formatCurrency(v);
    const horas = v => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + ' h';

    /* Equipe: quem foi orçado contra quem realmente apontou hora. */
    const prevPorPessoa = (c.orcamento.equipe || []);
    const realPorPessoa = FinNucleo.custoServico(p).horasPorPessoa || [];
    const nomes = [...new Set([...prevPorPessoa.map(x => x.nome), ...realPorPessoa.map(x => x.nome)])];

    return `
      <div class="orc-topo" style="--oc:${cor}">
        <div class="orc-selo">
          <div class="orc-rot">${rot}</div>
          <div class="orc-motivo">${Utils.escHtml(c.motivo || 'O gasto está dentro do previsto.')}</div>
        </div>
        <div class="orc-barras">
          <div class="orc-barra-linha">
            <span class="orc-barra-lb">Orçamento consumido</span>
            <div class="orc-barra"><span style="width:${Math.min(100, consumido)}%;background:${cor}"></span></div>
            <span class="orc-barra-val">${c.consumidoPct == null ? '—' : c.consumidoPct + '%'}</span>
          </div>
          <div class="orc-barra-linha">
            <span class="orc-barra-lb">Trabalho entregue</span>
            <div class="orc-barra"><span style="width:${c.avanco || 0}%;background:var(--info-txt)"></span></div>
            <span class="orc-barra-val">${c.avanco == null ? 'sem etapas' : c.avanco + '%'}</span>
          </div>
        </div>
      </div>

      ${c.projecao ? `
      <div class="ficha-aviso">
        No ritmo atual, este serviço termina custando <strong>${Utils.formatCurrency(c.projecao.custoFinal)}</strong>
        e fechando com margem de <strong>${c.projecao.margemFinal}%</strong>.
        ${c.projecao.estouroPrevisto > 0
          ? `Isso é ${Utils.formatCurrency(c.projecao.estouroPrevisto)} acima do orçado.`
          : `Isso é ${Utils.formatCurrency(Math.abs(c.projecao.estouroPrevisto))} abaixo do orçado.`}
        <br><span class="text-xs">A projeção parte do custo já gasto dividido pelo avanço das etapas. Ela muda conforme você atualiza o percentual de cada etapa.</span>
      </div>` : ''}

      <table class="tbl mb-4">
        <thead><tr><th>O quê</th><th class="text-right">Previsto</th><th class="text-right">Realizado</th><th class="text-right">Desvio</th></tr></thead>
        <tbody>
          ${linha('Horas de equipe', c.previsto.horas, c.realizado.horas, horas,
                  c.realizado.horas === 0 ? 'nenhuma hora apontada ainda' : '')}
          ${linha('Custo de pessoas', c.previsto.custoPessoas, c.realizado.custoPessoas, moeda)}
          ${linha('Custos diretos', c.previsto.custoDiretos, c.realizado.custoDiretos, moeda,
                  'material, deslocamento, subcontratação')}
          <tr style="border-top:1px solid var(--border)">
            <td class="font-bold">Subtotal comparável</td>
            <td class="text-right font-bold">${moeda(c.previsto.custoTotal)}</td>
            <td class="text-right font-bold">${moeda(c.custoComparavel)}</td>
            <td class="text-right font-bold" style="color:${c.desvio.custoTotal.valor <= 0 ? 'var(--ok-txt)' : 'var(--ruim-txt)'}">
              ${c.desvio.custoTotal.valor === 0 ? '—' : (c.desvio.custoTotal.valor > 0 ? '+' : '') + moeda(c.desvio.custoTotal.valor)}
            </td>
          </tr>
          ${c.realizado.comissoes ? `<tr>
            <td class="text-sm">Comissões e parcerias
              <div class="text-xs text-muted">não estavam no orçamento previsto: o parceiro costuma entrar depois</div></td>
            <td class="text-right text-muted">não previsto</td>
            <td class="text-right font-semibold">${moeda(c.realizado.comissoes)}</td>
            <td class="text-right text-muted">—</td>
          </tr>` : ''}
          <tr style="border-top:2px solid var(--border)">
            <td class="font-bold">Custo total do serviço</td>
            <td class="text-right">${moeda(c.previsto.custoTotal)}</td>
            <td class="text-right font-bold" style="font-size:15px">${moeda(c.realizado.custoTotal)}</td>
            <td></td>
          </tr>
        </tbody>
      </table>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><div class="card-title">Preço e margem</div></div>
          <div class="card-body" style="padding:0">
            <table class="tbl"><tbody>
              <tr><td class="text-sm">Preço sugerido pelo custo</td>
                  <td class="text-right font-semibold">${c.previsto.preco ? moeda(c.previsto.preco) : '—'}</td></tr>
              <tr><td class="text-sm">Preço fechado com o cliente</td>
                  <td class="text-right font-semibold">${moeda(c.realizado.receita)}</td></tr>
              ${c.desvio.desconto != null ? `<tr>
                  <td class="text-sm">${c.desvio.desconto < 0 ? 'Desconto dado na negociação' : 'Acima do sugerido'}</td>
                  <td class="text-right font-bold" style="color:${c.desvio.desconto < 0 ? 'var(--ruim-txt)' : 'var(--ok-txt)'}">${c.desvio.desconto > 0 ? '+' : ''}${c.desvio.desconto}%</td>
                </tr>` : ''}
              <tr style="border-top:1px solid var(--border)">
                  <td class="text-sm">Margem que se esperava</td>
                  <td class="text-right font-semibold">${c.previsto.margemPct != null ? c.previsto.margemPct + '%' : '—'}</td></tr>
              <tr><td class="text-sm font-bold">Margem realizada
                    ${p.status === 'concluido' ? '' : '<div class="text-xs text-muted">provisória: o serviço não terminou e ainda há custo por lançar</div>'}</td>
                  <td class="text-right font-bold" style="font-size:15px;color:${FinNucleo.corDaMargem(c.realizado.margemPct)}">${c.realizado.margemPct != null ? c.realizado.margemPct + '%' : '—'}</td></tr>
            </tbody></table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div class="card-title">Quem foi orçado × quem trabalhou</div></div>
          <div class="card-body" style="padding:0">
            ${nomes.length === 0
              ? '<div class="text-sm text-muted p-3">Nenhuma pessoa no orçamento nem no apontamento.</div>'
              : `<table class="tbl">
              <thead><tr><th>Pessoa</th><th class="text-right">Horas previstas</th><th class="text-right">Horas apontadas</th></tr></thead>
              <tbody>${nomes.map(n => {
                const pv = prevPorPessoa.find(x => x.nome === n);
                const rl = realPorPessoa.find(x => x.nome === n);
                const hp = pv ? pv.horas : 0, hr = rl ? rl.horas : 0;
                return `<tr>
                  <td class="text-sm font-semibold">${Utils.escHtml(n)}
                    ${!pv ? '<div class="text-xs" style="color:var(--ruim-txt)">não estava no orçamento</div>' : ''}
                    ${pv && !rl ? '<div class="text-xs text-muted">orçada, sem hora apontada</div>' : ''}</td>
                  <td class="text-right">${hp ? horas(hp) : '—'}</td>
                  <td class="text-right font-semibold" style="${hr > hp && hp > 0 ? 'color:var(--ruim-txt)' : ''}">${hr ? horas(hr) : '—'}</td>
                </tr>`;
              }).join('')}</tbody></table>`}
          </div>
        </div>
      </div>

      <div class="flex gap-2 mt-4" style="flex-wrap:wrap">
        <button class="btn btn-sm btn-secondary" onclick="ProjetoFinanceiro.definirOrcamento('${p.id}')">✏ Rever orçamento</button>
        <span class="text-xs text-muted" style="align-self:center">
          definido em ${Utils.formatDate(c.orcamento.definidoEm)} ·
          complexidade ${Utils.escHtml((CustoHora.COMPLEXIDADES.find(x => x.id === c.orcamento.complexidade) || {}).label || '—')} ·
          margem alvo ${c.orcamento.margem != null ? Math.round(c.orcamento.margem * 100) + '%' : '—'}
        </span>
      </div>`;
  }

  /* Abre a calculadora amarrada a este serviço. O que for salvo lá vira o
     previsto daqui. */
  function definirOrcamento(projetoId) {
    /* A calculadora de orçamento só entra na memória quando é usada.
       Pede o módulo, espera chegar, e só então abre. */
    if (typeof Carregador !== 'undefined' && !Carregador.carregado('Orcamento')) {
      Carregador.garantir('Orcamento')
        .then(() => Orcamento.abrirCalculadora(null, projetoId))
        .catch(() => Toast.error('A calculadora de orçamento não carregou. Verifique a conexão.'));
      return;
    }
    if (typeof Orcamento === 'undefined') { Toast.error('Módulo de orçamento não carregado.'); return; }
    Orcamento.abrirCalculadora(null, projetoId);
  }

  /* Reabre o financeiro no lugar de onde o usuário saiu (aba da ficha ou
     janela separada). Usada por quem abre um formulário por cima. */
  function reabrir(projetoId) { _voltarAoFinanceiro(projetoId); }

  /* Depois de um formulario que ocupou o modal inteiro, volta para onde o
     financeiro estava: a aba dentro da ficha do servico, ou a janela
     separada. Antes era sempre a janela, o que tirava o usuario da ficha
     do servico toda vez que ele lancava um recebimento ou um custo. */
  function _voltarAoFinanceiro(projetoId) {
    setTimeout(() => {
      if (_ondeEstou === 'ficha' && typeof Projetos !== 'undefined') {
        Projetos.view(projetoId, 'financeiro');
      } else {
        open(projetoId);
      }
    }, 200);
  }

  function _refresh(projetoId) {
    const p = _get(projetoId);
    if (!p) return;

    // Caso normal: o container segue na tela, só o conteúdo muda.
    const host = document.getElementById('pfHost');
    if (host) { host.innerHTML = _buildBody(p); return; }

    /* O container não está mais lá porque um formulário ocupou o mesmo
       modal. Volta para a aba Financeiro da ficha do serviço, que foi de
       onde o usuário partiu. */
    if (_ondeEstou === 'ficha' && typeof Projetos !== 'undefined') {
      Projetos.view(projetoId, 'financeiro');
      return;
    }

    const body = document.querySelector('.modal-body');
    if (body) body.innerHTML = `<div id="pfHost">${_buildBody(p)}</div>`;
  }

  /* ====================================================
     API PÚBLICA
     ==================================================== */
  return {
    open,
    buildEmbutido,
    calcDRE,
    // Recebimentos
    openAddRecebimento,
    marcarRecebido,
    lancarFinanceiro,
    removeRecebimento,
    // Custos
    openAddCusto,
    lancarCustoFinanceiro,
    removeCusto,
    // Parceiros
    openAddParceiro,
    marcarParceiroPago,
    lancarParceiroFinanceiro,
    removeParceiro,
    // Hooks
    sugerirConfiguracaoPagamentos,
    // Orçado × Realizado
    definirOrcamento,
    reabrir,
    // Internos expostos para inline events
    _switchTab,
    _toggleTipoParceiro,
  };
})();
