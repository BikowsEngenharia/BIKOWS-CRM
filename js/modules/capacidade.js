/* ============================================================
   CAPACIDADE.js — horas que você tem contra horas que já vendeu

   A conta que decide se vale a pena pegar mais um serviço não é
   "tenho dinheiro entrando?". É "tenho hora livre?". Empresa de
   engenharia não vende produto, vende hora de gente com CREA. Quando
   se vende mais hora do que existe no mês, o resultado nunca é o
   cliente esperando: é prazo estourado, laudo feito às pressas e
   margem corroída por retrabalho.

   Três números por mês:
     DISPONÍVEL   — horas produtivas da equipe ativa (jornada × ocupação)
     COMPROMETIDO — o que falta executar nos serviços já vendidos
     POTENCIAL    — o que o funil traria se fechasse, ponderado pela
                    etapa, jogado no mês seguinte (negócio fechado hoje
                    vira trabalho no mês que vem, não hoje)

   De onde saem as horas de um serviço, nesta ordem de confiança:
     1. orçamento previsto (p.orcamento.horasPrevistas) — foi calculado
     2. horas já lançadas no timesheet, se não há orçamento e o serviço
        está em andamento — é o que se sabe de concreto
     3. dedução pelo preço: valor ÷ preço/hora de venda — é estimativa,
        e a tela diz que é

   A tela marca a fonte de cada número. Estimativa que se passa por
   medição é pior do que não ter número nenhum.
   ============================================================ */
const Capacidade = (() => {

  const MESES = 6;
  const VIVOS = ['em_andamento', 'planejamento', 'aguardando_cliente'];

  /* Acima disto o mês está vendido demais; abaixo do piso, está vazio
     demais e a conta que falta é prospecção, não execução. */
  const TETO = 0.95;
  const PISO = 0.50;

  /* Serviço vivo sem prazo cadastrado não tem como ser agendado. Jogar tudo
     no mês corrente faria o painel gritar todo mês por falta de cadastro, e
     painel que grita sempre deixa de ser lido. A convenção é espalhar num
     horizonte de dois meses e contar à parte quanto do mês veio daí, para a
     tela poder dizer que o conserto é preencher o prazo, não recusar
     serviço. */
  const PRAZO_PRESUMIDO = 60;

  const FONTES = {
    orcamento: { rotulo: 'orçado',     cor: '#10b981', peso: 3 },
    timesheet: { rotulo: 'lançado',    cor: '#1D4F8C', peso: 2 },
    preco:     { rotulo: 'estimado',   cor: '#f59e0b', peso: 1 },
    nenhuma:   { rotulo: 'sem base',   cor: '#64748b', peso: 0 },
  };

  let _horizonte = MESES;

  /* ---------- base de horas ---------- */

  /* Horas produtivas da equipe no mês. Sem módulo de custo/hora ou sem
     ninguém cadastrado o painel não inventa número: devolve zero e a
     tela explica o que falta preencher. */
  function disponivelMes() {
    if (typeof CustoHora === 'undefined') return 0;
    try { return CustoHora.horasProdutivasEquipe() || 0; } catch (e) { return 0; }
  }

  function equipe() {
    return (DB.getAll('funcionarios') || [])
      .filter(f => f.ativo !== false)
      .map(f => ({
        id: f.id, nome: f.nome || 'Sem nome',
        horas: (typeof CustoHora !== 'undefined' ? CustoHora.horasProdutivas(f) : 0) || 0,
      }))
      .sort((a, b) => b.horas - a.horas);
  }

  /* Preço de venda de uma hora. Serve só para deduzir horas de um valor
     quando não há orçamento. Se não dá para calcular, a dedução não
     acontece e o serviço aparece como "sem base". */
  function precoHoraVenda() {
    if (typeof CustoHora === 'undefined') return 0;
    try {
      const r = CustoHora.precoHoraEquipe();
      return r && r.valor > 0 ? r.valor : 0;
    } catch (e) { return 0; }
  }

  function horasFeitas(projetoId, p) {
    const ts = (DB.getAll('timesheet') || []).filter(t => t.projetoId === projetoId);
    if (ts.length) return ts.reduce((s, t) => s + (Number(t.horas) || 0), 0);
    return Number(p && p.horasTrabalhadas) || 0;
  }

  /* As horas de um serviço, com a fonte declarada. */
  function horasDe(p) {
    const feitas = horasFeitas(p.id, p);
    const orcadas = Number(p.orcamento && p.orcamento.horasPrevistas) || 0;

    if (orcadas > 0) {
      return { previstas: orcadas, feitas, restantes: Math.max(0, orcadas - feitas), fonte: 'orcamento' };
    }
    if (feitas > 0) {
      /* Sem orçamento, o que foi lançado é o piso do que o serviço custa.
         Assume-se que está na metade: é chute, e a tela diz que é. */
      const previstas = Math.round(feitas * 2 * 10) / 10;
      return { previstas, feitas, restantes: Math.max(0, previstas - feitas), fonte: 'timesheet' };
    }
    const ph = precoHoraVenda();
    const valor = Number(p.valor) || 0;
    if (ph > 0 && valor > 0) {
      const previstas = Math.round((valor / ph) * 10) / 10;
      return { previstas, feitas: 0, restantes: previstas, fonte: 'preco' };
    }
    return { previstas: 0, feitas, restantes: 0, fonte: 'nenhuma' };
  }

  /* ---------- espalhar as horas pelos meses ---------- */

  function _mesDe(data) { return (data || '').substring(0, 7); }

  function _somarDias(data, n) {
    const d = new Date(data + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function proximosMeses(n) {
    const lista = [];
    const hoje = new Date();
    for (let i = 0; i < (n || _horizonte); i++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
      const mes = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      /* monthLabel recebe deslocamento em meses, nao a string do mes: passar
         '2026-12' devolveria o mes de hoje em todas as linhas. */
      lista.push({ mes, rotulo: Utils.monthLabel ? Utils.monthLabel(i) : mes });
    }
    return lista;
  }

  /* Distribui `horas` entre `de` e `ate`, proporcional aos dias que caem em
     cada mês. Prazo vencido ou ausente joga tudo no mês corrente: serviço
     atrasado não se espalha no futuro, ele pesa agora. */
  function _espalhar(horas, de, ate, meses) {
    const mapa = {};
    if (!horas) return mapa;
    const hojeStr = Utils.todayStr();
    const inicio = (de && de > hojeStr) ? de : hojeStr;
    const mesAtual = _mesDe(hojeStr);

    if (!ate || ate < inicio) { mapa[mesAtual] = horas; return mapa; }

    const dIni = new Date(inicio + 'T12:00:00');
    const dFim = new Date(ate + 'T12:00:00');
    const totalDias = Math.max(1, Math.round((dFim - dIni) / 86400000) + 1);

    const porMes = {};
    for (let i = 0; i < totalDias; i++) {
      const d = new Date(dIni.getTime() + i * 86400000);
      const dia = d.getDay();
      if (dia === 0 || dia === 6) continue;   /* fim de semana não é capacidade */
      const m = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      porMes[m] = (porMes[m] || 0) + 1;
    }
    const somaUteis = Object.values(porMes).reduce((s, v) => s + v, 0);
    if (!somaUteis) { mapa[mesAtual] = horas; return mapa; }

    const nomes = (meses || proximosMeses()).map(m => m.mes);
    Object.keys(porMes).forEach(m => {
      /* O que cai fora da janela mostrada volta para o último mês visível,
         senão a hora some do painel e o mês parece mais livre do que é. */
      const alvo = nomes.includes(m) ? m : (m < nomes[0] ? nomes[0] : nomes[nomes.length - 1]);
      mapa[alvo] = (mapa[alvo] || 0) + horas * (porMes[m] / somaUteis);
    });
    return mapa;
  }

  /* ---------- o painel ---------- */

  function carga(n) {
    const meses = proximosMeses(n);
    const disponivel = disponivelMes();
    const linhas = meses.map(m => ({
      mes: m.mes, rotulo: m.rotulo,
      disponivel, comprometido: 0, potencial: 0, semPrazo: 0,
      servicos: [], fontes: { orcamento: 0, timesheet: 0, preco: 0, nenhuma: 0 },
    }));
    const porMes = {};
    linhas.forEach(l => { porMes[l.mes] = l; });

    /* 1. serviços vendidos */
    (DB.getAll('projetos') || []).filter(p => VIVOS.includes(p.status)).forEach(p => {
      const h = horasDe(p);
      if (h.restantes <= 0) return;
      const semPrazo = !p.prazo;
      const ate = p.prazo || _somarDias(Utils.todayStr(), PRAZO_PRESUMIDO);
      const espalhado = _espalhar(h.restantes, p.dataInicio, ate, meses);
      Object.keys(espalhado).forEach(m => {
        const linha = porMes[m];
        if (!linha) return;
        linha.comprometido += espalhado[m];
        linha.fontes[h.fonte] += espalhado[m];
        if (semPrazo) linha.semPrazo += espalhado[m];
        linha.servicos.push({
          id: p.id, titulo: p.titulo || 'Sem título', clienteId: p.clienteId,
          horas: espalhado[m], prazo: p.prazo, semPrazo, fonte: h.fonte, status: p.status,
        });
      });
    });

    /* 2. o que o funil traria. Negócio fechado vira trabalho no mês
       seguinte, não no mesmo dia: por isso o deslocamento de um mês. */
    const ph = precoHoraVenda();
    if (ph > 0) {
      const stages = (typeof Pipeline !== 'undefined' && Pipeline.STAGES) ? Pipeline.STAGES : [];
      const fechados = ['fechado_ganho', 'fechado_perdido', 'executado'];
      (DB.getAll('leads') || []).filter(l => !fechados.includes(l.status)).forEach(l => {
        const st = stages.find(s => s.key === l.status);
        const prob = st ? (st.prob || 0) / 100 : 0;
        if (prob <= 0) return;
        const valor = Number(l.valorFechado) || Number(l.valorEstimado) || 0;
        if (valor <= 0) return;
        const alvo = linhas[1] || linhas[0];
        if (alvo) alvo.potencial += (valor / ph) * prob;
      });
    }

    linhas.forEach(l => {
      l.comprometido = Math.round(l.comprometido * 10) / 10;
      l.potencial = Math.round(l.potencial * 10) / 10;
      l.semPrazo = Math.round(l.semPrazo * 10) / 10;
      l.livre = Math.round((l.disponivel - l.comprometido) * 10) / 10;
      l.pct = l.disponivel > 0 ? l.comprometido / l.disponivel : 0;
      l.pctComFunil = l.disponivel > 0 ? (l.comprometido + l.potencial) / l.disponivel : 0;
      l.servicos.sort((a, b) => b.horas - a.horas);
      Object.keys(l.fontes).forEach(k => { l.fontes[k] = Math.round(l.fontes[k] * 10) / 10; });
      l.situacao = !l.disponivel ? 'sem_equipe'
        : l.pct > 1 ? 'estourado'
        : l.pct >= TETO ? 'cheio'
        : l.pct < PISO ? 'vazio'
        : 'ok';
    });
    return linhas;
  }

  function resumo(n) {
    const linhas = carga(n);
    const estourados = linhas.filter(l => l.situacao === 'estourado');
    const vazios = linhas.filter(l => l.situacao === 'vazio');
    const confianca = linhas.reduce((o, l) => {
      Object.keys(l.fontes).forEach(k => { o[k] = (o[k] || 0) + l.fontes[k]; });
      return o;
    }, {});
    const totalH = Object.values(confianca).reduce((s, v) => s + v, 0);
    const semPrazo = linhas.reduce((s, l) => s + l.semPrazo, 0);
    const comprometidoTotal = linhas.reduce((s, l) => s + l.comprometido, 0);
    return {
      linhas, estourados, vazios, confianca, totalH,
      semPrazo: Math.round(semPrazo * 10) / 10,
      semPrazoPct: comprometidoTotal > 0 ? semPrazo / comprometidoTotal : 0,
      disponivel: linhas[0] ? linhas[0].disponivel : 0,
      pessoas: equipe().length,
      precoHora: precoHoraVenda(),
      /* Fatia do que está no painel que é chute puro. Acima de um terço, o
         painel serve para olhar tendência, não para prometer prazo. */
      incerto: totalH > 0 ? ((confianca.preco || 0) + (confianca.nenhuma || 0)) / totalH : 0,
    };
  }

  /* A frase que vale a pena ler primeiro. */
  function veredito(r) {
    if (!r.pessoas) return { tom: 'warning', texto: 'Nenhuma pessoa ativa cadastrada em Equipe. Sem jornada e ocupação não há capacidade para comparar.' };
    if (!r.disponivel) return { tom: 'warning', texto: 'A equipe está cadastrada mas sem jornada ou ocupação preenchida. Abra Equipe e preencha, senão todo mês aparece lotado.' };
    if (r.estourados.length) {
      const m = r.estourados[0];
      /* Antes de mandar renegociar com cliente, verifica se o estouro é de
         cadastro. Serviço sem prazo entra por prazo presumido: nesse caso o
         conserto é preencher a data, não telefonar para ninguém. */
      if (m.semPrazo > (m.comprometido - m.disponivel)) {
        return { tom: 'warning', texto: `${m.rotulo} aparece com ${m.comprometido.toFixed(0)}h para ${m.disponivel.toFixed(0)}h disponíveis, mas ${m.semPrazo.toFixed(0)}h vêm de serviço sem prazo cadastrado, encaixado por estimativa. Preencha o prazo desses serviços antes de concluir que o mês estourou.` };
      }
      return { tom: 'error', texto: `${m.rotulo} está vendido além do que cabe: ${m.comprometido.toFixed(0)}h comprometidas para ${m.disponivel.toFixed(0)}h disponíveis. Renegociar prazo agora custa menos do que entregar atrasado depois.` };
    }
    const cheio = r.linhas.find(l => l.situacao === 'cheio');
    if (cheio) return { tom: 'warning', texto: `${cheio.rotulo} está praticamente fechado, com ${cheio.livre.toFixed(0)}h livres. Serviço novo para este mês só entra renegociando outro.` };
    if (r.vazios.length >= 2) {
      const m = r.vazios[0];
      return { tom: 'warning', texto: `${m.rotulo} tem ${m.livre.toFixed(0)}h livres de ${m.disponivel.toFixed(0)}h. Hora parada é custo fixo sem receita: o que falta aqui é prospecção, não execução.` };
    }
    const prox = r.linhas[0];
    return { tom: 'ok', texto: `${prox.rotulo} está com ${Math.round(prox.pct * 100)}% da capacidade vendida e ${prox.livre.toFixed(0)}h livres. Dá para pegar serviço novo sem apertar prazo.` };
  }

  /* ---------- tela ---------- */

  function setHorizonte(n) { _horizonte = Number(n) || MESES; render(); }

  function _barra(l) {
    const total = Math.max(l.disponivel, l.comprometido + l.potencial, 1);
    const pComp = Math.min(100, (l.comprometido / total) * 100);
    const pPot = Math.min(100 - pComp, (l.potencial / total) * 100);
    const pLinha = Math.min(100, (l.disponivel / total) * 100);
    const cor = l.situacao === 'estourado' ? '#C42B2B'
      : l.situacao === 'cheio' ? '#f59e0b'
      : l.situacao === 'vazio' ? '#64748b' : '#1D4F8C';
    return `
      <div style="position:relative;height:26px;background:var(--bg-soft,#f1f5f9);border-radius:6px;overflow:hidden">
        <div style="position:absolute;left:0;top:0;bottom:0;width:${pComp}%;background:${cor}"></div>
        <div style="position:absolute;left:${pComp}%;top:0;bottom:0;width:${pPot}%;background:repeating-linear-gradient(45deg,#94a3b8,#94a3b8 4px,#cbd5e1 4px,#cbd5e1 8px);opacity:.75"></div>
        <div title="limite de horas disponíveis" style="position:absolute;left:${pLinha}%;top:0;bottom:0;width:2px;background:#0B1B33"></div>
      </div>`;
  }

  function render() {
    const r = resumo();
    const v = veredito(r);
    const corTom = { ok: '#10b981', warning: '#f59e0b', error: '#C42B2B' }[v.tom];

    const linhasHtml = r.linhas.map((l, i) => {
      const faixa = l.situacao === 'estourado' ? '<span class="badge badge-red">vendido demais</span>'
        : l.situacao === 'cheio' ? '<span class="badge badge-yellow">cheio</span>'
        : l.situacao === 'vazio' ? '<span class="badge badge-gray">agenda vazia</span>'
        : '<span class="badge badge-green">folga saudável</span>';
      const top = l.servicos.slice(0, 4).map(s => {
        const cli = s.clienteId ? Utils.getClientName(s.clienteId) : '';
        const f = FONTES[s.fonte] || FONTES.nenhuma;
        return `<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px solid var(--border)">
          <span class="text-xs" style="cursor:pointer;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
                onclick="Capacidade.abrirServico('${Utils.escJs(s.id)}')" title="${Utils.escHtml((s.titulo || '') + (cli ? ' · ' + cli : ''))}">${Utils.escHtml(Utils.truncate(s.titulo, 46))}</span>
          <span class="text-xs font-bold" style="flex-shrink:0">${s.horas.toFixed(0)}h</span>
          ${s.semPrazo ? '<span class="text-xs" style="flex-shrink:0;color:#C42B2B" title="sem prazo cadastrado: encaixado por estimativa">sem prazo</span>' : ''}
          <span class="text-xs" style="flex-shrink:0;color:${f.cor}">${f.rotulo}</span>
        </div>`;
      }).join('');
      const resto = l.servicos.length > 4 ? `<div class="text-xs text-muted" style="padding-top:4px">e mais ${l.servicos.length - 4} serviço(s)</div>` : '';

      return `<div class="card" style="margin-bottom:12px">
        <div class="card-body">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px">
            <div class="font-bold">${Utils.escHtml(l.rotulo)}${i === 0 ? ' <span class="text-xs text-muted">(mês atual)</span>' : ''}</div>
            <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
              ${faixa}
              <span class="text-sm"><strong>${l.comprometido.toFixed(0)}h</strong> vendidas de ${l.disponivel.toFixed(0)}h</span>
              <span class="text-sm" style="color:${l.livre < 0 ? '#C42B2B' : 'var(--text-muted)'}">${l.livre >= 0 ? l.livre.toFixed(0) + 'h livres' : Math.abs(l.livre).toFixed(0) + 'h a mais do que cabe'}</span>
              <span class="text-sm font-bold">${Math.round(l.pct * 100)}%</span>
            </div>
          </div>
          ${_barra(l)}
          <div class="text-xs text-muted" style="margin-top:6px">
            ${l.potencial > 0 ? `listrado: ${l.potencial.toFixed(0)}h que o funil traria se fechasse (${Math.round(l.pctComFunil * 100)}% com o funil dentro) · ` : ''}linha escura: o limite da equipe${l.semPrazo > 0 ? ` · ${l.semPrazo.toFixed(0)}h vêm de serviço sem prazo cadastrado` : ''}
          </div>
          ${l.servicos.length ? `<div style="margin-top:10px">${top}${resto}</div>` : '<div class="text-xs text-muted" style="margin-top:10px">Nenhum serviço com hora prevista neste mês.</div>'}
        </div>
      </div>`;
    }).join('');

    const pessoasHtml = equipe().map(p =>
      `<div style="display:flex;justify-content:space-between;padding:3px 0"><span class="text-sm">${Utils.escHtml(p.nome)}</span><span class="text-sm font-bold">${p.horas.toFixed(0)}h/mês</span></div>`
    ).join('') || '<div class="text-sm text-muted">Nenhuma pessoa ativa.</div>';

    document.getElementById('pageContent').innerHTML = `
      <div class="page-header">
        <h2 class="page-title">⏱ Capacidade</h2>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${[3, 6, 12].map(n => `<button class="btn btn-sm ${_horizonte === n ? 'btn-primary' : 'btn-secondary'}" onclick="Capacidade.setHorizonte(${n})">${n} meses</button>`).join('')}
        </div>
      </div>

      <div class="card" style="border-left:4px solid ${corTom};margin-bottom:16px">
        <div class="card-body">
          <div style="font-size:15px;line-height:1.5">${Utils.escHtml(v.texto)}</div>
          <div class="text-xs text-muted" style="margin-top:8px">
            Capacidade da equipe: <strong>${r.disponivel.toFixed(0)}h por mês</strong> com ${r.pessoas} pessoa(s) ativa(s).
            ${r.precoHora > 0 ? `Hora de venda de referência: ${Utils.formatCurrency(r.precoHora)}.` : 'Sem preço/hora calculado, os serviços sem orçamento ficam fora da conta.'}
            ${r.incerto > 0.33 ? ` <span style="color:#f59e0b">Atenção: ${Math.round(r.incerto * 100)}% das horas do painel são estimativa, não orçamento. Use para tendência, não para prometer prazo.</span>` : ''}
            ${r.semPrazoPct > 0.2 ? ` <span style="color:#C42B2B">${Math.round(r.semPrazoPct * 100)}% das horas vêm de serviço sem prazo cadastrado, encaixado em ${PRAZO_PRESUMIDO} dias. Preencher o prazo arruma o painel sozinho.</span>` : ''}
          </div>
        </div>
      </div>

      ${linhasHtml}

      <div class="card">
        <div class="card-header"><div class="card-title">De onde vem a capacidade</div></div>
        <div class="card-body">
          ${pessoasHtml}
          <div class="text-xs text-muted" style="margin-top:10px">
            Cada pessoa entra por jornada mensal × ocupação, não por horas de contrato.
            Ninguém produz oito horas limpas por dia: o resto é deslocamento, proposta, telefone e retrabalho.
            Ajuste jornada e ocupação em Equipe.
          </div>
          <div class="text-xs text-muted" style="margin-top:10px">
            Fonte das horas comprometidas:
            ${Object.keys(FONTES).filter(k => (r.confianca[k] || 0) > 0).map(k =>
              `<span style="color:${FONTES[k].cor}">${FONTES[k].rotulo} ${(r.confianca[k] || 0).toFixed(0)}h</span>`).join(' · ') || 'nenhuma'}
          </div>
        </div>
      </div>`;
  }

  function abrirServico(id) {
    if (typeof Projetos !== 'undefined' && Projetos.view) { App.navigate('projetos'); setTimeout(() => Projetos.view(id), 200); }
  }

  function addNew() { Toast.warning('A capacidade é calculada a partir da equipe e dos serviços. Não há nada para cadastrar aqui.'); }

  return {
    render, carga, resumo, veredito, horasDe, horasFeitas, disponivelMes, equipe,
    precoHoraVenda, proximosMeses, setHorizonte, abrirServico, addNew,
    MESES, VIVOS, TETO, PISO, FONTES, _espalhar,
  };
})();
