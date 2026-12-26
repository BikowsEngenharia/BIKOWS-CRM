/* ==========================================
   PESSOAL — Meu Financeiro (controle pessoal)
   Entradas puxadas do lado empresa (salário da
   Folha + retiradas selecionadas) + despesas
   pessoais manuais.
   ========================================== */
const Pessoal = (() => {

  let _mes = Utils.todayStr().substring(0, 7);

  const CATS_DESP = ['Moradia','Alimentação','Transporte','Saúde','Educação','Lazer','Assinaturas','Cartão de Crédito','Investimentos','Outros'];
  const CATS_REC  = ['Salário','Retirada da Empresa','Rendimentos','Outros'];

  const MESES_LB = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  function _mesLabel(m) { const [y, mo] = m.split('-'); return MESES_LB[parseInt(mo) - 1] + '/' + y; }
  function _addMes(m, n) { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }

  /* ---- RENDER ---- */
  function render() {
    const all = DB.getAll('pessoal_lancamentos');
    const doMes = all.filter(l => (l.data || '').startsWith(_mes));
    const rec = doMes.filter(l => l.tipo === 'receita').reduce((s, l) => s + l.valor, 0);
    const dsp = doMes.filter(l => l.tipo === 'despesa').reduce((s, l) => s + l.valor, 0);
    const saldoMes = rec - dsp;
    const saldoTotal = all.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor), 0);
    const hoje = Utils.todayStr().substring(0, 7);

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Meu Financeiro</h2>
        <div class="sec-actions">
          <div style="display:flex;align-items:center;gap:6px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:3px 6px">
            <button class="btn btn-ghost btn-sm" onclick="Pessoal.mudarMes(-1)">←</button>
            <span class="font-bold" style="min-width:76px;text-align:center;font-size:13px">${_mesLabel(_mes)}</span>
            <button class="btn btn-ghost btn-sm" onclick="Pessoal.mudarMes(1)">→</button>
            ${_mes !== hoje ? `<button class="btn btn-xs btn-secondary" onclick="Pessoal.irHoje()">Hoje</button>` : ''}
          </div>
          <button class="btn btn-success btn-sm" onclick="Pessoal.novaReceita()">+ Entrada</button>
          <button class="btn btn-danger btn-sm" onclick="Pessoal.novaDespesa()">+ Despesa</button>
        </div>
      </div>

      <div class="fin-kpi" style="grid-template-columns:repeat(2,1fr)">
        <div class="fin-kpi-cell"><div class="fin-kpi-label">Entradas do Mês</div><div class="fin-kpi-val text-success">${Utils.formatCurrency(rec)}</div><div class="fk-sub">${doMes.filter(l=>l.tipo==='receita').length} lançamento(s)</div></div>
        <div class="fin-kpi-cell"><div class="fin-kpi-label">Despesas do Mês</div><div class="fin-kpi-val text-danger">${Utils.formatCurrency(dsp)}</div><div class="fk-sub">${doMes.filter(l=>l.tipo==='despesa').length} lançamento(s)</div></div>
        <div class="fin-kpi-cell"><div class="fin-kpi-label">Sobra do Mês</div><div class="fin-kpi-val ${saldoMes>=0?'text-success':'text-danger'}">${Utils.formatCurrency(saldoMes)}</div><div class="fk-sub">${rec>0?((saldoMes/rec)*100).toFixed(0)+'% da renda':'—'}</div></div>
        <div class="fin-kpi-cell"><div class="fin-kpi-label">Saldo Acumulado</div><div class="fin-kpi-val ${saldoTotal>=0?'text-success':'text-danger'}">${Utils.formatCurrency(saldoTotal)}</div><div class="fk-sub">Todo o histórico</div></div>
      </div>

      <div class="grid-2 mb-4">
        <div class="card"><div class="card-header"><div class="card-title">Sobra Mensal — 6 meses</div></div><div class="card-body"><div id="chartPessoal6m" style="height:170px"></div></div></div>
        <div class="card"><div class="card-header"><div class="card-title">Despesas por Categoria — ${_mesLabel(_mes)}</div></div><div class="card-body"><div id="chartPessoalCat"></div></div></div>
      </div>

      ${_buildImportar()}

      ${_buildDespesasFixas()}

      <div class="card">
        <div class="card-header">
          <div class="card-title">Lançamentos de ${_mesLabel(_mes)}</div>
          <span class="text-sm text-muted">${doMes.length} lançamento(s)</span>
        </div>
        <div class="table-wrap">
          ${doMes.length === 0 ? '<div class="empty-state"><div class="empty-icon"></div><div class="empty-title">Nenhum lançamento neste mês</div><div class="empty-sub">Puxe seu salário/retiradas acima ou adicione manualmente.</div></div>' : `
          <table class="tbl"><thead><tr><th>Tipo</th><th>Descrição</th><th>Categoria</th><th>Data</th><th>Valor</th><th>Ações</th></tr></thead>
          <tbody>${[...doMes].sort((a,b)=>(b.data||'').localeCompare(a.data||'')).map(l => {
            const iR = l.tipo === 'receita';
            const origemBadge = l.origem === 'folha' ? '<span class="badge badge-blue" style="font-size:9px">Folha</span>'
                              : l.origem === 'retirada' ? '<span class="badge badge-purple" style="font-size:9px">Empresa</span>'
                              : l.origem === 'despesa_fixa' ? '<span class="badge badge-gray" style="font-size:9px">Fixa</span>' : '';
            return `<tr>
              <td><span class="badge ${iR?'badge-green':'badge-red'}">${iR?'⬆':'⬇'}</span></td>
              <td class="font-semibold text-sm">${Utils.escHtml(Utils.truncate(l.descricao, 40))} ${origemBadge}</td>
              <td class="text-xs text-muted">${Utils.escHtml(l.categoria || '—')}</td>
              <td class="text-sm">${Utils.formatDate(l.data)}</td>
              <td class="font-bold ${iR?'text-success':'text-danger'}">${Utils.formatCurrency(l.valor)}</td>
              <td><div class="tbl-actions">
                ${l.origem === 'manual' || !l.origem ? `<button class="btn btn-xs btn-secondary" onclick="Pessoal.editar('${l.id}')">Editar</button>` : ''}
                <button class="btn btn-xs btn-danger" onclick="Pessoal.excluir('${l.id}')">Excluir</button>
              </div></td>
            </tr>`;
          }).join('')}</tbody></table>`}
        </div>
      </div>`;

    setTimeout(_renderCharts, 50);
  }

  /* ---- IMPORTAR DO CRM (salário + retiradas selecionadas) ---- */
  function _buildImportar() {
    const cfg = DB.getConfig();
    const funcionarios = DB.getAll('funcionarios').filter(f => f.ativo !== false);
    const meuFuncId = cfg.pessoalFuncId || '';
    const importados = new Set(DB.getAll('pessoal_lancamentos').map(l => l.origemId).filter(Boolean));

    // Salário / retirada do funcionário vinculado.
    // ANTES: só listava folhas JÁ GERADAS no módulo RH — como a folha
    // raramente é gerada, a lista vinha vazia com a mensagem enganosa
    // "nenhum salário pendente" e nada podia ser puxado.
    // AGORA: lista os últimos 6 meses; usa o líquido da folha quando ela
    // existe e, quando não existe, calcula do cadastro (mesmas regras do
    // RH — sócio/PJ sem INSS, IRRF ou FGTS).
    let folhaHtml = '<div class="text-xs text-muted">Selecione seu nome acima para ver seu salário / retirada.</div>';
    if (meuFuncId) {
      const func = DB.get('funcionarios', meuFuncId);
      if (!func) {
        folhaHtml = '<div class="text-xs text-muted">Cadastro de funcionário não encontrado.</div>';
      } else {
        const ehSocio = typeof Folha !== 'undefined' && Folha.ehCLT ? !Folha.ehCLT(func) : false;
        const calc = (typeof Folha !== 'undefined' && Folha.calcFolhaFuncionario)
          ? Folha.calcFolhaFuncionario(func)
          : { liquido: func.salarioBase || 0 };
        const folhasDoFunc = DB.getAll('folha').filter(r => r.funcionarioId === meuFuncId);
        const rotulo = ehSocio ? 'Retirada' : 'Salário';

        // últimos 6 meses, do mais recente para o mais antigo
        const linhas = [];
        for (let i = 0; i < 6; i++) {
          const m = _addMes(Utils.todayStr().substring(0, 7), -i);
          const folhaMes = folhasDoFunc.find(r => r.mes === m);
          const origemId = folhaMes ? 'folha:' + folhaMes.id : 'retirada-cad:' + meuFuncId + ':' + m;
          if (importados.has(origemId)) continue;               // já puxado
          /* Sem folha gerada, calcula o liquido DAQUELE mes: assim o vale que
             a pessoa pegou aparece no que ela de fato recebeu, em vez do
             salario cheio do cadastro. */
          const estimado = (typeof Folha !== 'undefined' && Folha.calcFolhaFuncionario)
            ? Folha.calcFolhaFuncionario(func, m) : calc;
          const valor = folhaMes ? (folhaMes.liquido || 0) : (estimado.liquido || 0);
          if (!valor) continue;                                  // sem valor cadastrado
          linhas.push({ mes: m, valor, folhaId: folhaMes?.id || '', origemId });
        }

        folhaHtml = linhas.length === 0
          ? `<div class="text-xs text-muted">${rotulo}s dos últimos 6 meses já lançados.</div>`
          : `${ehSocio ? '<div class="text-xs text-muted mb-2">Retirada de sócio — valor cheio, sem INSS/IRRF.</div>' : ''}` +
            linhas.map(l => `
              <div class="parcela-row">
                <div style="flex:1">
                  <div class="text-sm font-semibold">${rotulo} ${_mesLabel(l.mes)}</div>
                  <div class="text-xs text-muted">${l.folhaId ? 'Líquido da Folha (RH)' : 'Do cadastro em RH / Folha'}</div>
                </div>
                <div class="font-bold text-success">${Utils.formatCurrency(l.valor)}</div>
                <button class="btn btn-xs btn-success" onclick="Pessoal.puxarSalario('${l.mes}')">＋ Puxar</button>
              </div>`).join('');
      }
    }

    // Lançamentos de despesa da empresa (candidatos a retirada) — últimos 90 dias, não puxados
    const corte = Utils.localDateStr(new Date(Date.now() - 90 * 86400000));
    const candidatos = DB.getAll('lancamentos')
      .filter(l => l.tipo === 'despesa' && (l.data || '') >= corte && !importados.has('retirada:' + l.id))
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''))
      .slice(0, 8);
    const retiradasHtml = candidatos.length === 0
      ? '<div class="text-xs text-muted">Nenhum lançamento de despesa da empresa nos últimos 90 dias.</div>'
      : candidatos.map(l => `
        <div class="parcela-row">
          <div style="flex:1"><div class="text-sm font-semibold">${Utils.escHtml(Utils.truncate(l.descricao, 34))}</div>
          <div class="text-xs text-muted">${Utils.escHtml(l.categoria || '—')} · ${Utils.formatDate(l.data)}</div></div>
          <div class="font-bold">${Utils.formatCurrency(l.valor)}</div>
          <button class="btn btn-xs btn-primary" onclick="Pessoal.puxarRetirada('${l.id}')" title="Marcar como retirada minha">＋ É minha retirada</button>
        </div>`).join('');

    return `
      <div class="card mb-4">
        <div class="card-header" style="flex-wrap:wrap;gap:8px">
          <div class="card-title">Puxar do CRM da Empresa</div>
          <select class="filter-select" onchange="Pessoal.setFuncionario(this.value)" title="Seu cadastro de funcionário">
            <option value="">— Vincular meu nome (funcionário) —</option>
            ${funcionarios.map(f => `<option value="${f.id}" ${meuFuncId === f.id ? 'selected' : ''}>${Utils.escHtml(f.nome)}</option>`).join('')}
          </select>
        </div>
        <div class="card-body">
          <div class="grid-2" style="gap:16px">
            <div>
              <div class="form-label mb-2">Salários da Folha</div>
              ${folhaHtml}
            </div>
            <div>
              <div class="form-label mb-2">Retiradas (lançamentos da empresa)</div>
              ${retiradasHtml}
            </div>
          </div>
        </div>
      </div>`;
  }

  function setFuncionario(id) {
    DB.saveConfig({ pessoalFuncId: id });
    render();
  }

  /* ---- DESPESAS FIXAS PESSOAIS (recorrentes) ---- */
  function _buildDespesasFixas() {
    const list = DB.getAll('pessoal_despesas_fixas');
    const totalMensal = list.filter(d => d.ativo !== false).reduce((s, d) => s + (d.valor || 0), 0);
    return `
      <div class="card mb-4">
        <div class="card-header" style="flex-wrap:wrap;gap:8px">
          <div class="card-title">Despesas Fixas Recorrentes <span class="text-xs text-muted font-normal">— total mensal ${Utils.formatCurrency(totalMensal)}</span></div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-sm btn-success" onclick="Pessoal.gerarLancamentosDoMes()" title="Cria os lançamentos deste mês a partir das despesas fixas ativas">Gerar Lançamentos do Mês</button>
            <button class="btn btn-sm btn-primary" onclick="Pessoal.openFormDespFixa(null)">+ Despesa Fixa</button>
          </div>
        </div>
        ${list.length === 0 ? '<div class="card-body"><div class="empty-state"><div class="empty-icon"></div><div class="empty-title">Nenhuma despesa fixa cadastrada</div><div class="empty-sub">Ex: aluguel, plano de saúde, escola, assinaturas...</div></div></div>' : `
        <div class="table-wrap"><table class="tbl"><thead><tr><th>Nome</th><th>Categoria</th><th>Valor</th><th>Dia Venc.</th><th>Status</th><th>Ações</th></tr></thead>
        <tbody>${list.map(d => `<tr>
          <td class="font-semibold text-sm">${Utils.escHtml(d.nome || '—')}</td>
          <td class="text-xs text-muted">${Utils.escHtml(d.categoria || '—')}</td>
          <td class="font-bold">${Utils.formatCurrency(d.valor || 0)}</td>
          <td class="text-sm">${d.diaVencimento || '—'}</td>
          <td><span class="badge ${d.ativo !== false ? 'badge-green' : 'badge-gray'}">${d.ativo !== false ? 'Ativa' : 'Inativa'}</span></td>
          <td><div class="tbl-actions">
            <button class="btn btn-xs btn-secondary" onclick="Pessoal.openFormDespFixa('${d.id}')">Editar</button>
            <button class="btn btn-xs ${d.ativo !== false ? 'btn-ghost' : 'btn-success'}" onclick="Pessoal.toggleDespFixa('${d.id}')">${d.ativo !== false ? 'Desativar' : 'Ativar'}</button>
            <button class="btn btn-xs btn-danger" onclick="Pessoal.deleteDespFixa('${d.id}')">Excluir</button>
          </div></td>
        </tr>`).join('')}</tbody></table></div>`}
      </div>`;
  }

  function openFormDespFixa(id) {
    const d = id ? DB.get('pessoal_despesas_fixas', id) : null;
    Modal.open({
      title: id ? 'Editar Despesa Fixa' : '+ Nova Despesa Fixa Pessoal',
      body: `
        <div class="form-group"><label class="form-label">Nome *</label><input class="form-control" id="pdfNome" value="${Utils.escHtml(d?.nome || '')}" placeholder="Ex: Aluguel, Plano de saúde, Escola..."></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Categoria</label><select class="form-control" id="pdfCat">${CATS_DESP.map(c => `<option value="${c}" ${d?.categoria === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="form-group"><label class="form-label">Valor (R$) *</label><input class="form-control" id="pdfValor" type="text" inputmode="decimal" value="${Utils.moneyToInput(d?.valor)}" placeholder="0,00"></div>
        </div>
        <div class="form-group"><label class="form-label">Dia de Vencimento</label><input class="form-control" id="pdfDia" type="number" min="1" max="31" value="${d?.diaVencimento || ''}"></div>
        <div class="form-group"><label class="form-label"><input type="checkbox" id="pdfAtivo" ${d?.ativo !== false ? 'checked' : ''}> Ativa</label></div>`,
      saveCb: () => {
        const nome = document.getElementById('pdfNome').value.trim(); if (!nome) { Toast.error('Nome obrigatório'); return; }
        const valor = Utils.parseMoney(document.getElementById('pdfValor').value); if (!valor) { Toast.error('Valor inválido — use o formato 1500,00'); return; }
        const data = { nome, categoria: document.getElementById('pdfCat').value, valor, diaVencimento: Number(document.getElementById('pdfDia').value) || null, ativo: document.getElementById('pdfAtivo').checked };
        if (id) { DB.update('pessoal_despesas_fixas', id, data); Toast.success('Atualizado'); }
        else { DB.create('pessoal_despesas_fixas', data); Toast.success('Despesa fixa criada'); }
        Modal.close(); render();
      }
    });
  }

  function toggleDespFixa(id) { const d = DB.get('pessoal_despesas_fixas', id); if (!d) return; DB.update('pessoal_despesas_fixas', id, { ativo: d.ativo === false }); Toast.success('Status alterado'); render(); }
  function deleteDespFixa(id) { Utils.confirmDelete('esta despesa fixa', () => { DB.remove('pessoal_despesas_fixas', id); Toast.success('Removida'); render(); }); }

  /* Gera os lançamentos do mês atual a partir das despesas fixas ativas.
     Idempotente: não duplica se já foi gerada (marca origemId). */
  function gerarLancamentosDoMes(silencioso) {
    const mes = Utils.todayStr().substring(0, 7);
    const fixas = DB.getAll('pessoal_despesas_fixas').filter(d => d.ativo !== false);
    if (fixas.length === 0) {
      if (!silencioso) Toast.warning('Nenhuma despesa fixa ativa cadastrada.');
      return 0;
    }
    const existentes = new Set(DB.getAll('pessoal_lancamentos').map(l => l.origemId).filter(Boolean));
    let criadas = 0;
    fixas.forEach(d => {
      const origemId = 'dfp:' + d.id + ':' + mes;
      if (existentes.has(origemId)) return;
      const dia = Math.min(Math.max(d.diaVencimento || 10, 1), 28);
      DB.create('pessoal_lancamentos', {
        tipo: 'despesa', categoria: d.categoria || 'Outros',
        descricao: `${d.nome} — ${_mesLabel(mes)}`, valor: d.valor,
        data: `${mes}-${String(dia).padStart(2, '0')}`,
        origem: 'despesa_fixa', origemId,
      });
      criadas++;
    });
    if (!silencioso) {
      if (criadas > 0) Toast.success(`${criadas} lançamento(s) do mês gerado(s)`);
      else Toast.warning('Todas as despesas fixas deste mês já foram geradas.');
      render();
    }
    return criadas;
  }

  /* Puxa o salário/retirada de um mês. Usa a folha do RH quando existe;
     senão calcula do cadastro do funcionário (regras do módulo Folha —
     sócio/PJ recebem valor cheio, sem INSS/IRRF). */
  function puxarSalario(mes, silencioso) {
    const cfg = DB.getConfig();
    const meuFuncId = cfg.pessoalFuncId || '';
    const func = meuFuncId ? DB.get('funcionarios', meuFuncId) : null;
    if (!func) {
      if (!silencioso) Toast.error('Vincule seu nome (funcionário) primeiro.');
      return false;
    }

    const folhaMes = DB.getAll('folha').find(r => r.funcionarioId === meuFuncId && r.mes === mes);
    const ehSocio = typeof Folha !== 'undefined' && Folha.ehCLT ? !Folha.ehCLT(func) : false;

    let valor;
    if (folhaMes) {
      valor = folhaMes.liquido || 0;
    } else if (typeof Folha !== 'undefined' && Folha.calcFolhaFuncionario) {
      valor = Folha.calcFolhaFuncionario(func, mes).liquido || 0;
    } else {
      valor = func.salarioBase || 0;
    }

    if (!valor) {
      if (!silencioso) Toast.error('Sem valor cadastrado. Preencha o salário/retirada em RH / Folha.');
      return false;
    }

    const origemId = folhaMes ? 'folha:' + folhaMes.id : 'retirada-cad:' + meuFuncId + ':' + mes;
    if (DB.getAll('pessoal_lancamentos').some(l => l.origemId === origemId)) {
      if (!silencioso) Toast.warning('Já puxado.');
      return false;
    }

    const rotulo = ehSocio ? 'Retirada' : 'Salário';
    DB.create('pessoal_lancamentos', {
      tipo: 'receita',
      categoria: ehSocio ? 'Retirada da Empresa' : 'Salário',
      descricao: `${rotulo} ${_mesLabel(mes)}`,
      valor,
      data: mes + '-05',
      origem: 'folha', origemId,
    });
    if (!silencioso) {
      Toast.success(`${rotulo} de ${_mesLabel(mes)} lançada no seu financeiro`);
      render();
    }
    return true;
  }

  /* ---- Sincronização automática ----
     Roda uma vez por sessão, na abertura do sistema, no mesmo padrão das
     outras automações. Faz duas coisas que antes exigiam abrir a tela e
     clicar: gera os lançamentos das despesas fixas do mês e puxa o
     salário ou a retirada quando a empresa já pagou.

     Só puxa quando a folha do mês está marcada como paga: antes disso o
     dinheiro não entrou na sua conta, e lançar como entrada seria mentira
     no seu caixa pessoal. As guardas de idempotência por origemId são as
     mesmas do caminho manual, então rodar de novo não duplica nada. */
  let _autoSincronizou = false;

  function autoSincronizar() {
    if (_autoSincronizou) return;
    _autoSincronizou = true;
    setTimeout(() => {
      try {
        const partes = [];
        const fixas = gerarLancamentosDoMes(true);
        if (fixas) partes.push(`${fixas} despesa(s) fixa(s)`);

        const mes = Utils.todayStr().substring(0, 7);
        const meuFuncId = DB.getConfig().pessoalFuncId || '';
        const func = meuFuncId ? DB.get('funcionarios', meuFuncId) : null;
        const ehSocio = func && (typeof Folha !== 'undefined' && Folha.ehCLT ? !Folha.ehCLT(func) : false);
        const minhaFolha = meuFuncId
          ? DB.getAll('folha').find(r => r.funcionarioId === meuFuncId && r.mes === mes && r.pago)
          : null;
        if ((minhaFolha || ehSocio) && puxarSalario(mes, true)) partes.push('salário/retirada do mês');

        if (partes.length) {
          Toast.show(`Meu espaço atualizado: ${partes.join(' e ')}.`, 6000);
          if (typeof App !== 'undefined') App.refreshIfNeeded('pessoal_lancamentos');
        }
      } catch (e) { console.warn('[Pessoal] sincronização automática:', e); }
    }, 1200);
  }

  // Mantida por compatibilidade (folhas geradas antes desta versão)
  function puxarFolha(folhaId) {
    const r = DB.get('folha', folhaId); if (!r) return;
    puxarSalario(r.mes);
  }

  function puxarRetirada(lancId) {
    const l = DB.get('lancamentos', lancId); if (!l) return;
    const origemId = 'retirada:' + lancId;
    if (DB.getAll('pessoal_lancamentos').some(p => p.origemId === origemId)) { Toast.warning('Já puxado.'); return; }
    DB.create('pessoal_lancamentos', {
      tipo: 'receita', categoria: 'Retirada da Empresa',
      descricao: l.descricao || 'Retirada',
      valor: l.valor,
      data: l.data || Utils.todayStr(),
      origem: 'retirada', origemId,
    });
    Toast.success('Retirada puxada para o seu financeiro');
    render();
  }

  /* ---- CRUD MANUAL ---- */
  function novaReceita() { _openForm(null, 'receita'); }
  function novaDespesa() { _openForm(null, 'despesa'); }
  function editar(id)    { _openForm(id); }

  function _openForm(id, tipoDefault = 'despesa') {
    const l = id ? DB.get('pessoal_lancamentos', id) : null;
    const tipo = l?.tipo || tipoDefault;
    const cats = tipo === 'receita' ? CATS_REC : CATS_DESP;
    Modal.open({
      title: id ? 'Editar Lançamento' : (tipo === 'receita' ? '+ Entrada Pessoal' : '+ Despesa Pessoal'),
      body: `
        <div class="form-group"><label class="form-label">Descrição *</label><input class="form-control" id="plDesc" value="${Utils.escHtml(l?.descricao || '')}" placeholder="Ex: Mercado, Escola, Investimento…"></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Valor (R$) *</label><input class="form-control" id="plValor" type="text" inputmode="decimal" value="${Utils.moneyToInput(l?.valor)}" placeholder="0,00"></div>
          <div class="form-group"><label class="form-label">Data</label><input class="form-control" id="plData" type="date" value="${l?.data || Utils.todayStr()}"></div>
          <div class="form-group"><label class="form-label">Categoria</label><select class="form-control" id="plCat">${cats.map(c => `<option value="${c}" ${l?.categoria === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        </div>`,
      saveCb: () => {
        const desc = document.getElementById('plDesc').value.trim();
        if (!desc) { Toast.error('Descrição obrigatória'); return; }
        const valor = Utils.parseMoney(document.getElementById('plValor').value);
        if (!valor) { Toast.error('Valor inválido — use o formato 1500,00'); return; }
        const data = {
          tipo, descricao: desc, valor,
          data: document.getElementById('plData').value || Utils.todayStr(),
          categoria: document.getElementById('plCat').value,
          origem: l?.origem || 'manual', origemId: l?.origemId || '',
        };
        if (id) { DB.update('pessoal_lancamentos', id, data); Toast.success('Atualizado'); }
        else    { DB.create('pessoal_lancamentos', data); Toast.success('Lançamento criado'); }
        Modal.close(); render();
      },
    });
  }

  function excluir(id) {
    Utils.confirmDelete('este lançamento pessoal', () => {
      DB.remove('pessoal_lancamentos', id);
      Toast.success('Removido');
      render();
    });
  }

  /* ---- CHARTS ---- */
  function _renderCharts() {
    const all = DB.getAll('pessoal_lancamentos');
    // 6 meses terminando no mês selecionado
    const meses = []; for (let i = 5; i >= 0; i--) meses.push(_addMes(_mes, -i));
    Charts.bar({
      containerId: 'chartPessoal6m',
      data: meses.map(m => {
        const doM = all.filter(l => (l.data || '').startsWith(m));
        const v = doM.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor), 0);
        const [, mo] = m.split('-');
        return { label: MESES_LB[parseInt(mo) - 1], value: v, color: v >= 0 ? '#10b981' : '#C42B2B' };
      }),
      height: 170, showValues: false,
    });
    const cats = {};
    all.filter(l => l.tipo === 'despesa' && (l.data || '').startsWith(_mes)).forEach(l => { cats[l.categoria || 'Outros'] = (cats[l.categoria || 'Outros'] || 0) + l.valor; });
    const cd = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ label: k, value: v }));
    const el = document.getElementById('chartPessoalCat');
    if (cd.length > 0) Charts.donut({ containerId: 'chartPessoalCat', data: cd, size: 120, showLegend: true });
    else if (el) el.innerHTML = '<div class="empty-state" style="padding:16px"><div class="empty-icon"></div><div class="empty-sub">Sem despesas no mês</div></div>';
  }

  /* ---- NAVEGAÇÃO ---- */
  function mudarMes(n) { _mes = _addMes(_mes, n); render(); }
  function irHoje()    { _mes = Utils.todayStr().substring(0, 7); render(); }
  function addNew()    { novaDespesa(); }

  return { render, mudarMes, irHoje, novaReceita, novaDespesa, editar, excluir, setFuncionario, puxarSalario, puxarFolha, puxarRetirada, addNew, openFormDespFixa, toggleDespFixa, deleteDespFixa, gerarLancamentosDoMes, autoSincronizar };
})();
