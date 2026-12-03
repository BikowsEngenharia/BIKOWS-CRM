/* ============================================================
   DOSSIE.js — o cliente inteiro numa página, para levar na reunião

   Antes de sentar com cliente, a preparação costuma ser abrir seis telas
   e anotar num papel. O que escapa nessa catação é sempre a mesma coisa:
   a parcela vencida que ninguém cobrou, o laudo que vence em 40 dias, a
   proposta de abril que nunca foi respondida. São justamente os assuntos
   que fazem a reunião valer.

   O dossiê junta tudo numa folha e abre pronta para impressão. Não
   inventa número: tudo que está nele veio do próprio CRM. Os números
   financeiros e a margem ficam na folha porque ela é de uso interno,
   nunca para entregar ao cliente — a tela avisa isso em letras visíveis.

   A última seção é a que importa: três pontos para puxar na conversa,
   escolhidos pela mesma ordem de prioridade que o resumo da semana usa
   (dinheiro vencido, validade vencendo, proposta parada, oportunidade).
   ============================================================ */
const Dossie = (() => {

  const VIVOS = ['em_andamento', 'planejamento', 'aguardando_cliente'];
  const FECHADOS_LEAD = ['fechado_ganho', 'fechado_perdido', 'executado'];

  /* ---------- montagem ---------- */

  function _diasAte(data) {
    if (!data) return null;
    return Math.round((new Date(data + 'T12:00:00') - new Date(Utils.todayStr() + 'T12:00:00')) / 86400000);
  }

  function dados(clienteId) {
    const c = DB.get('clientes', clienteId);
    if (!c) return null;
    const hoje = Utils.todayStr();

    const m = (typeof ClienteFicha !== 'undefined' && ClienteFicha.metricas)
      ? ClienteFicha.metricas(clienteId) : null;

    const contatos = (DB.getAll('contatos') || [])
      .filter(ct => ct.clienteId === clienteId)
      .sort((a, b) => (b.principal ? 1 : 0) - (a.principal ? 1 : 0));

    const servicos = (DB.getAll('projetos') || [])
      .filter(p => p.clienteId === clienteId && p.status !== 'cancelado')
      .sort((a, b) => (b.dataInicio || '').localeCompare(a.dataInicio || ''));

    const abertos = servicos.filter(p => VIVOS.includes(p.status));

    const propostasAbertas = (DB.getAll('propostas') || [])
      .filter(p => p.clienteId === clienteId && ['enviada', 'negociacao'].includes(p.status))
      .map(p => ({ ...p, diasValidade: _diasAte(p.validade) }))
      .sort((a, b) => (a.validade || '').localeCompare(b.validade || ''));

    const leads = (DB.getAll('leads') || [])
      .filter(l => l.clienteId === clienteId && !FECHADOS_LEAD.includes(l.status))
      .sort((a, b) => (Number(b.valorEstimado) || 0) - (Number(a.valorEstimado) || 0));

    /* Dinheiro: parcela a parcela, porque é a parcela que vence, não o
       recebível inteiro. */
    let aReceber = 0, vencido = 0, nVencidas = 0, proximaParcela = null;
    (DB.getAll('recebiveis') || [])
      .filter(r => r.clienteId === clienteId && (Utils.recebivelAtivo ? Utils.recebivelAtivo(r) : true))
      .forEach(r => {
        (r.parcelas || []).forEach(p => {
          if (!Utils.parcelaAberta(p)) return;
          const v = Number(p.valor) || 0;
          aReceber += v;
          if (p.vencimento && p.vencimento < hoje) { vencido += v; nVencidas++; }
          else if (p.vencimento && (!proximaParcela || p.vencimento < proximaParcela.vencimento)) {
            proximaParcela = { vencimento: p.vencimento, valor: v, descricao: r.descricao || '' };
          }
        });
      });

    /* Validades: usa o mesmo motor da tela de renovação, para dossiê e
       painel nunca divergirem sobre o que vence quando. */
    let validades = [];
    if (typeof Validades !== 'undefined' && Validades.tudo) {
      try { validades = Validades.tudo(180).filter(v => v.clienteId === clienteId); } catch (e) { validades = []; }
    }

    const equipamentos = (DB.getAll('equipamentos') || [])
      .filter(e => e.clienteId === clienteId && e.status !== 'inativo');

    const contratos = (DB.getAll('contratos') || []).filter(ct => ct.clienteId === clienteId);

    const visitas = (DB.getAll('visitas') || [])
      .filter(v => v.clienteId === clienteId)
      .sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    const ultimaVisita = visitas.find(v => v.status === 'realizada') || null;
    const proximaVisita = visitas.filter(v => v.status === 'agendada' && v.data >= hoje)
      .sort((a, b) => (a.data || '').localeCompare(b.data || ''))[0] || null;

    const atividades = (DB.getAll('atividades') || [])
      .filter(a => a.clienteId === clienteId && a.status !== 'concluida')
      .sort((a, b) => (a.data || '').localeCompare(b.data || ''));

    let oportunidades = { jaTem: [], faltam: [] };
    if (typeof ClienteFicha !== 'undefined' && ClienteFicha.oportunidades) {
      try { oportunidades = ClienteFicha.oportunidades(clienteId) || oportunidades; } catch (e) { /* segue sem */ }
    }

    return {
      cliente: c, metricas: m, contatos, servicos, abertos, propostasAbertas, leads,
      financeiro: { aReceber, vencido, nVencidas, proximaParcela },
      validades, equipamentos, contratos, visitas, ultimaVisita, proximaVisita,
      atividades, oportunidades, geradoEm: hoje,
    };
  }

  /* ---------- os três pontos da conversa ---------- */

  /* Mesma ordem do resumo da semana: o que já virou dinheiro parado vem
     antes do que ainda é promessa. */
  function pauta(d) {
    const p = [];
    if (d.financeiro.vencido > 0) {
      p.push({ tom: 'cobranca', titulo: 'Cobrança em aberto',
        texto: `${Utils.formatCurrency(d.financeiro.vencido)} em ${d.financeiro.nVencidas} parcela(s) já vencida(s). Trate antes de falar de serviço novo: pedido novo em cima de dívida antiga costuma ser a dívida crescendo.` });
    }
    const criticas = d.validades.filter(v => v.dias != null && v.dias <= 60).sort((a, b) => a.dias - b.dias);
    if (criticas.length) {
      const v = criticas[0];
      p.push({ tom: 'renovacao', titulo: 'Validade vencendo',
        texto: `${v.titulo} ${v.dias < 0 ? 'venceu há ' + Math.abs(v.dias) + ' dia(s)' : 'vence em ' + v.dias + ' dia(s)'}${criticas.length > 1 ? ', e mais ' + (criticas.length - 1) + ' item(ns) no mesmo intervalo' : ''}. É venda já combinada: só falta marcar.` });
    }
    const paradas = d.propostasAbertas.filter(pr => pr.diasValidade != null && pr.diasValidade < 15);
    if (paradas.length) {
      const pr = paradas[0];
      p.push({ tom: 'proposta', titulo: 'Proposta esperando resposta',
        texto: `${pr.titulo || pr.numero || 'Proposta'} de ${Utils.formatCurrency(Number(pr.valor) || 0)}${pr.diasValidade < 0 ? ' já venceu' : ' vence em ' + pr.diasValidade + ' dia(s)'}. Pergunte o que travou: silêncio quase nunca é preço, é prioridade.` });
    }
    if (d.abertos.length) {
      const atrasado = d.abertos.filter(s => s.prazo && s.prazo < d.geradoEm)
        .sort((a, b) => (a.prazo || '').localeCompare(b.prazo || ''))[0];
      if (atrasado) {
        p.push({ tom: 'entrega', titulo: 'Entrega além do prazo',
          texto: `"${Utils.truncate(atrasado.titulo || 'serviço', 50)}" passou do prazo combinado. Abra você o assunto: prazo renegociado na frente do cliente custa menos do que prazo descoberto por ele.` });
      }
    }
    if (d.oportunidades.faltam && d.oportunidades.faltam.length) {
      const nomes = d.oportunidades.faltam.slice(0, 3).map(o => o.nome || o.titulo || '').filter(Boolean);
      if (nomes.length) {
        p.push({ tom: 'oportunidade', titulo: 'O que ele ainda não comprou',
          texto: `${nomes.join(', ')}. Cliente que já confia é mais barato de vender do que cliente novo.` });
      }
    }
    if (!p.length) {
      p.push({ tom: 'ok', titulo: 'Relação em dia',
        texto: 'Nada vencido, nada parado e nenhuma entrega atrasada. Reunião de relacionamento: pergunte o que mudou no parque e o que está no orçamento do ano que vem.' });
    }
    return p.slice(0, 4);
  }

  /* ---------- a folha ---------- */

  function _linha(rotulo, valor) {
    if (!valor && valor !== 0) return '';
    return `<div class="campo"><label>${rotulo}</label><p>${valor}</p></div>`;
  }

  function imprimir(clienteId) {
    const d = dados(clienteId);
    if (!d) { Toast.error('Cliente não encontrado.'); return; }
    const w = window.open('', '_blank');
    if (!w) { Toast.error('Bloqueador de pop-up ativo. Permita pop-ups para este site e tente de novo.'); return; }

    const c = d.cliente;
    const m = d.metricas;
    const esc = Utils.escHtml;
    const moeda = Utils.formatCurrency;
    const dt = Utils.formatDate;

    const contatosHtml = d.contatos.length ? `
      <table>
        <thead><tr><th>Nome</th><th>Cargo</th><th>Telefone</th><th>E-mail</th></tr></thead>
        <tbody>${d.contatos.map(ct => `<tr>
          <td>${esc(ct.nome || '')}${ct.principal ? ' <span class="tag">principal</span>' : ''}</td>
          <td>${esc(ct.cargo || '')}</td><td>${esc(ct.telefone || '')}</td><td>${esc(ct.email || '')}</td>
        </tr>`).join('')}</tbody>
      </table>` : '<p class="vazio">Nenhum contato cadastrado. Numa reunião isso é o primeiro a preencher.</p>';

    const servicosHtml = d.servicos.length ? `
      <table>
        <thead><tr><th>Início</th><th>Serviço</th><th>Situação</th><th class="num">Valor</th></tr></thead>
        <tbody>${d.servicos.slice(0, 20).map(s => `<tr>
          <td>${s.dataInicio ? dt(s.dataInicio) : '—'}</td>
          <td>${esc(s.titulo || 'Sem título')}${s.art && s.art.numero ? `<div class="sub">ART ${esc(s.art.numero)}</div>` : ''}</td>
          <td>${esc((Utils.PROJ_STATUS[s.status] || {}).label || s.status || '')}</td>
          <td class="num">${moeda(Number(s.valor) || 0)}</td>
        </tr>`).join('')}</tbody>
      </table>
      ${d.servicos.length > 20 ? `<p class="vazio">e mais ${d.servicos.length - 20} serviço(s) no histórico.</p>` : ''}`
      : '<p class="vazio">Nenhum serviço registrado ainda.</p>';

    const validadesHtml = d.validades.length ? `
      <table>
        <thead><tr><th>O que vence</th><th>Data</th><th>Prazo</th></tr></thead>
        <tbody>${d.validades.slice(0, 15).map(v => `<tr${v.dias != null && v.dias <= 30 ? ' class="alerta"' : ''}>
          <td>${esc(v.titulo || '')}</td><td>${v.data ? dt(v.data) : '—'}</td>
          <td>${v.dias == null ? '—' : v.dias < 0 ? 'vencido há ' + Math.abs(v.dias) + 'd' : 'em ' + v.dias + 'd'}</td>
        </tr>`).join('')}</tbody>
      </table>` : '<p class="vazio">Nada com data de validade cadastrada.</p>';

    const parqueHtml = d.equipamentos.length ? `
      <table>
        <thead><tr><th>Equipamento</th><th>Setor</th><th>Fabricante / Série</th></tr></thead>
        <tbody>${d.equipamentos.slice(0, 20).map(e => `<tr>
          <td>${esc(e.nome || e.tag || 'Sem nome')}</td><td>${esc(e.setor || e.local || '')}</td>
          <td>${esc([e.fabricante, e.modelo, e.numeroSerie ? 's/n ' + e.numeroSerie : ''].filter(Boolean).join(' · '))}</td>
        </tr>`).join('')}</tbody>
      </table>
      ${d.equipamentos.length > 20 ? `<p class="vazio">e mais ${d.equipamentos.length - 20} equipamento(s).</p>` : ''}`
      : '<p class="vazio">Parque de máquinas não mapeado. Mapear é por si só uma oportunidade de serviço.</p>';

    const abertoHtml = (d.propostasAbertas.length || d.leads.length) ? `
      <table>
        <thead><tr><th>O que está em aberto</th><th>Situação</th><th class="num">Valor</th></tr></thead>
        <tbody>
          ${d.propostasAbertas.map(p => `<tr>
            <td>${esc(p.titulo || p.numero || 'Proposta')}</td>
            <td>proposta ${esc((Utils.PROP_STATUS[p.status] || {}).label || p.status || '')}${p.diasValidade != null ? (p.diasValidade < 0 ? ' · vencida' : ' · vence em ' + p.diasValidade + 'd') : ''}</td>
            <td class="num">${moeda(Number(p.valor) || 0)}</td></tr>`).join('')}
          ${d.leads.map(l => `<tr>
            <td>${esc(l.titulo || 'Negócio')}</td>
            <td>funil · ${esc((Utils.LEAD_STATUS[l.status] || {}).label || l.status || '')}</td>
            <td class="num">${moeda(Number(l.valorFechado) || Number(l.valorEstimado) || 0)}</td></tr>`).join('')}
        </tbody>
      </table>` : '<p class="vazio">Nada em aberto no funil nem em proposta.</p>';

    const pautaHtml = pauta(d).map((x, i) => `
      <div class="ponto"><div class="n">${i + 1}</div>
        <div><strong>${esc(x.titulo)}</strong><p>${esc(x.texto)}</p></div></div>`).join('');

    w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
      <title>Dossie - ${esc(c.nome || '')}</title>
      <style>
        *{box-sizing:border-box}
        body{font-family:Arial,Helvetica,sans-serif;color:#0B1B33;margin:0;padding:28px 32px;font-size:12.5px;line-height:1.5}
        h1{font-size:22px;margin:0;color:#0B1B33}
        h2{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#1D4F8C;border-bottom:2px solid #1D4F8C;padding-bottom:4px;margin:22px 0 8px}
        .topo{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #1D4F8C;padding-bottom:12px}
        .topo .meta{text-align:right;font-size:11px;color:#475569}
        .aviso{background:#fef3c7;border-left:4px solid #C42B2B;padding:8px 12px;margin:12px 0;font-size:11.5px}
        .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:8px}
        .campo label{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:#64748b;font-weight:700}
        .campo p{margin:1px 0 0;font-size:12.5px}
        .kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:8px}
        .kpi{background:#f1f5f9;border-radius:6px;padding:9px 10px}
        .kpi .v{font-size:16px;font-weight:800;color:#0B1B33}
        .kpi .l{font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;color:#64748b;font-weight:700}
        .kpi.ruim{background:#fee2e2}.kpi.ruim .v{color:#C42B2B}
        table{width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px}
        th{background:#1D4F8C;color:#fff;padding:6px 7px;text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em}
        td{padding:5px 7px;border-bottom:1px solid #e2e8f0;vertical-align:top}
        tr:nth-child(even) td{background:#f8fafc}
        tr.alerta td{background:#fee2e2}
        .num{text-align:right;white-space:nowrap}
        .sub{font-size:10px;color:#64748b}
        .tag{background:#1D4F8C;color:#fff;border-radius:99px;padding:1px 6px;font-size:9px}
        .vazio{color:#64748b;font-size:11.5px;font-style:italic;margin:6px 0}
        .ponto{display:flex;gap:10px;align-items:flex-start;margin:8px 0}
        .ponto .n{background:#C42B2B;color:#fff;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0}
        .ponto p{margin:2px 0 0;font-size:11.5px;color:#334155}
        .rodape{margin-top:26px;border-top:1px solid #e2e8f0;padding-top:8px;font-size:10px;color:#64748b}
        @media print{body{padding:12px 14px}h2{page-break-after:avoid}table{page-break-inside:auto}tr{page-break-inside:avoid}}
      </style></head><body>

      <div class="topo">
        <div>
          <h1>${esc(c.nome || 'Cliente')}</h1>
          <div style="font-size:11.5px;color:#475569">${esc([c.cnpj ? 'CNPJ ' + c.cnpj : '', c.cidade, c.estado].filter(Boolean).join(' · '))}</div>
        </div>
        <div class="meta">
          <div style="font-weight:700;color:#1D4F8C">DOSSIÊ DO CLIENTE</div>
          <div>gerado em ${dt(d.geradoEm)}</div>
          ${c.codigoCliente ? `<div>código ${esc(c.codigoCliente)}</div>` : ''}
        </div>
      </div>

      <div class="aviso"><strong>Uso interno.</strong> Esta folha traz custo, margem e situação de cobrança. Não entregue ao cliente.</div>

      <h2>Identificação</h2>
      <div class="grid">
        ${_linha('Segmento', esc(c.segmento || '—'))}
        ${_linha('Porte', esc(c.porte || '—'))}
        ${_linha('Telefone', esc(c.telefone || '—'))}
        ${_linha('E-mail', esc(c.email || '—'))}
        ${_linha('Eng. responsável', esc(c.engResponsavel || '—'))}
        ${_linha('Situação', c.ativo === false ? 'Inativo' : 'Ativo')}
        ${_linha('NPS', c.nps != null ? c.nps : '—')}
        ${_linha('Site', esc(c.site || '—'))}
      </div>

      <h2>A relação em números</h2>
      <div class="kpis">
        <div class="kpi"><div class="v">${m ? m.servicos.length : 0}</div><div class="l">serviços</div></div>
        <div class="kpi"><div class="v">${moeda(m ? m.contratado : 0)}</div><div class="l">contratado</div></div>
        <div class="kpi"><div class="v">${moeda(m ? m.ticket : 0)}</div><div class="l">ticket médio</div></div>
        <div class="kpi"><div class="v">${m && m.temCusto && m.margemPct != null ? m.margemPct + '%' : '—'}</div><div class="l">margem apurada</div></div>
        <div class="kpi${d.financeiro.vencido > 0 ? ' ruim' : ''}"><div class="v">${moeda(d.financeiro.vencido)}</div><div class="l">vencido</div></div>
      </div>
      <p class="vazio">
        ${m && m.primeiro ? 'Cliente desde ' + dt(m.primeiro) + '.' : 'Ainda sem serviço fechado.'}
        ${m && m.ultimo ? ' Último serviço em ' + dt(m.ultimo) + (m.diasDesdeUltimo != null ? ' (' + m.diasDesdeUltimo + ' dias atrás)' : '') + '.' : ''}
        ${m && !m.temCusto ? ' A margem aparece vazia porque nenhum serviço teve custo lançado: margem sem custo é número inventado.' : ''}
        ${' A receber: ' + moeda(d.financeiro.aReceber) + '.'}
        ${d.financeiro.proximaParcela ? ' Próxima parcela ' + moeda(d.financeiro.proximaParcela.valor) + ' em ' + dt(d.financeiro.proximaParcela.vencimento) + '.' : ''}
      </p>

      <h2>Quem é quem</h2>
      ${contatosHtml}

      <h2>Em aberto agora</h2>
      ${abertoHtml}

      <h2>O que vence nos próximos seis meses</h2>
      ${validadesHtml}

      <h2>Histórico de serviços</h2>
      ${servicosHtml}

      <h2>Parque de máquinas</h2>
      ${parqueHtml}

      <h2>Visitas e pendências</h2>
      <p class="vazio">
        ${d.ultimaVisita ? 'Última visita realizada em ' + dt(d.ultimaVisita.data) + (d.ultimaVisita.objetivo ? ': ' + esc(d.ultimaVisita.objetivo) : '') + '.' : 'Nenhuma visita registrada como realizada.'}
        ${d.proximaVisita ? ' Próxima visita agendada para ' + dt(d.proximaVisita.data) + '.' : ''}
        ${d.atividades.length ? ' ' + d.atividades.length + ' compromisso(s) em aberto com este cliente.' : ''}
      </p>

      <h2>Para puxar na conversa</h2>
      ${pautaHtml}

      <div class="rodape">
        Gerado pelo CRM da Bikows Engenharia em ${dt(d.geradoEm)}. Os números vêm do que está cadastrado:
        se algo aqui estiver errado, o lugar de corrigir é o cadastro, não a folha.
      </div>
      <script>window.onload=function(){setTimeout(function(){window.print();},350);};<\/script>
      </body></html>`);
    w.document.close();
  }

  /* ---------- a prévia na tela ---------- */

  function abrir(clienteId) {
    const d = dados(clienteId);
    if (!d) { Toast.error('Cliente não encontrado.'); return; }
    const m = d.metricas;
    const pontos = pauta(d);

    Modal.open({
      title: '📄 Dossiê de ' + Utils.truncate(d.cliente.nome || 'cliente', 40),
      size: 'modal-lg',
      body: `
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <div style="flex:1;min-width:110px"><div class="text-xs text-muted">serviços</div><div class="font-bold" style="font-size:18px">${m ? m.servicos.length : 0}</div></div>
          <div style="flex:1;min-width:110px"><div class="text-xs text-muted">contratado</div><div class="font-bold" style="font-size:18px">${Utils.formatCurrency(m ? m.contratado : 0)}</div></div>
          <div style="flex:1;min-width:110px"><div class="text-xs text-muted">a receber</div><div class="font-bold" style="font-size:18px">${Utils.formatCurrency(d.financeiro.aReceber)}</div></div>
          <div style="flex:1;min-width:110px"><div class="text-xs text-muted">vencido</div><div class="font-bold" style="font-size:18px;color:${d.financeiro.vencido > 0 ? '#C42B2B' : 'inherit'}">${Utils.formatCurrency(d.financeiro.vencido)}</div></div>
        </div>

        <div class="card" style="margin-bottom:12px">
          <div class="card-header"><div class="card-title">Para puxar na conversa</div></div>
          <div class="card-body">
            ${pontos.map((x, i) => `<div style="display:flex;gap:10px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--border)">
              <div style="background:#C42B2B;color:#fff;width:20px;height:20px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0">${i + 1}</div>
              <div><div class="text-sm font-bold">${Utils.escHtml(x.titulo)}</div><div class="text-xs text-muted">${Utils.escHtml(x.texto)}</div></div>
            </div>`).join('')}
          </div>
        </div>

        <div class="text-xs text-muted" style="margin-bottom:10px">
          ${d.contatos.length} contato(s) · ${d.equipamentos.length} equipamento(s) · ${d.validades.length} validade(s) em 180 dias ·
          ${d.propostasAbertas.length} proposta(s) em aberto · ${d.leads.length} negócio(s) no funil
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="Dossie.imprimir('${Utils.escJs(clienteId)}')">🖨 Abrir folha para imprimir</button>
          ${typeof ClienteFicha !== 'undefined' ? `<button class="btn btn-secondary" onclick="Modal.close();ClienteFicha.abrir('${Utils.escJs(clienteId)}')">Abrir ficha completa</button>` : ''}
        </div>
        <div class="text-xs text-muted" style="margin-top:10px">
          A folha traz custo, margem e cobrança. É material de preparação, não de entrega ao cliente.
        </div>`,
      saveLabel: null,
      cancelLabel: 'Fechar',
    });
  }

  return { abrir, imprimir, dados, pauta, VIVOS };
})();
