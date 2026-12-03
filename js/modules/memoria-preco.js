/* ============================================================
   MEMORIA-PRECO.js — o que você já cobrou por serviço parecido

   O erro mais caro de quem orça sozinho não é errar a conta. É não
   lembrar. Dois laudos NR-12 da mesma complexidade saem por R$ 4.800
   num mês e R$ 2.900 no outro, não porque o custo mudou, mas porque na
   segunda vez o número foi chutado sob pressão de cliente ao telefone.
   O cliente que pagou mais caro descobre. E o preço baixo vira o novo
   teto para sempre.

   Este módulo responde uma pergunta só: "o que eu já cobrei por isto?"

   De onde vem a memória, do mais confiável para o menos:
     1. serviços concluídos — tem valor cobrado E horas reais, então
        tem preço/hora de verdade e margem apurada
     2. propostas aprovadas — o cliente aceitou o número
     3. propostas enviadas e recusadas — a recusada vale tanto quanto a
        aceita: é o preço que fez o cliente sumir
     4. catálogo de serviços — é tabela, não histórico, e entra só como
        referência

   A semelhança não usa IA: compara palavras do título, com peso extra
   para número de norma (NR-12, NR-10, NR-13...), que num serviço de
   engenharia de segurança carrega quase todo o significado.
   ============================================================ */
const MemoriaPreco = (() => {

  const MIN_SCORE = 0.18;
  const MAX_RESULTADOS = 12;

  /* Palavras que aparecem em quase todo título e por isso não distinguem
     nada. Deixá-las dentro faria "Laudo de ponte rolante" parecer com
     "Laudo de prensa" só por causa de "laudo de". */
  const VAZIAS = new Set([
    'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'no', 'na', 'nos', 'nas', 'para', 'por',
    'com', 'sem', 'a', 'o', 'as', 'os', 'um', 'uma', 'ao', 'aos', 'servico', 'servicos',
    'projeto', 'cliente', 'empresa', 'ltda', 'sa', 'eireli', 'mei',
  ]);

  const ORIGENS = {
    projeto:  { rotulo: 'Serviço concluído',  icone: '🏁', peso: 3, cor: '#10b981' },
    aprovada: { rotulo: 'Proposta aprovada',  icone: '✅', peso: 2, cor: '#1D4F8C' },
    recusada: { rotulo: 'Proposta recusada',  icone: '❌', peso: 1, cor: '#C42B2B' },
    enviada:  { rotulo: 'Proposta enviada',   icone: '📤', peso: 1, cor: '#f59e0b' },
    catalogo: { rotulo: 'Tabela do catálogo', icone: '📘', peso: 0, cor: '#64748b' },
  };

  /* ---------- semelhança ---------- */

  function _normalizar(s) {
    return (s || '').toString().toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  /* Normas são a assinatura do serviço: "nr 12" e "nr12" têm de virar o
     mesmo símbolo, senão dois laudos da mesma norma não se encontram. */
  function _normas(texto) {
    const t = _normalizar(texto);
    const achadas = new Set();
    const re = /\bnr\s*(\d{1,2})\b/g;
    let m;
    while ((m = re.exec(t)) !== null) achadas.add('nr' + m[1]);
    return achadas;
  }

  function tokens(texto) {
    return new Set(_normalizar(texto).split(' ')
      .filter(p => p.length > 2 && !VAZIAS.has(p)));
  }

  /* Jaccard sobre as palavras, com bônus forte para norma em comum e
     penalidade quando as duas citam normas diferentes: laudo NR-12 e
     laudo NR-13 são serviços distintos, por mais parecido que soe. */
  function semelhanca(a, b) {
    const ta = tokens(a), tb = tokens(b);
    if (!ta.size || !tb.size) return 0;
    let comum = 0;
    ta.forEach(p => { if (tb.has(p)) comum++; });
    const uniao = ta.size + tb.size - comum;
    let s = uniao > 0 ? comum / uniao : 0;

    const na = _normas(a), nb = _normas(b);
    if (na.size && nb.size) {
      let iguais = 0;
      na.forEach(n => { if (nb.has(n)) iguais++; });
      if (iguais) s = Math.min(1, s + 0.35);
      else s = s * 0.4;
    }
    return Math.round(s * 1000) / 1000;
  }

  /* ---------- a memória ---------- */

  function _horasDoProjeto(p) {
    const ts = (DB.getAll('timesheet') || []).filter(t => t.projetoId === p.id);
    if (ts.length) return ts.reduce((s, t) => s + (Number(t.horas) || 0), 0);
    return Number(p.horasTrabalhadas) || 0;
  }

  function _custoDoProjeto(p) {
    const ts = (DB.getAll('timesheet') || []).filter(t => t.projetoId === p.id);
    const pessoal = ts.length
      ? ts.reduce((s, t) => s + ((Number(t.horas) || 0) * (Number(t.custoHora) || 0)), 0)
      : (Number(p.horasTrabalhadas) || 0) * (Number(p.valorHora) || 0);
    return pessoal + (Number(p.custosDirectos) || 0);
  }

  /* Monta a lista inteira de referências, sem filtrar por semelhança. */
  function acervo() {
    const itens = [];

    (DB.getAll('projetos') || []).forEach(p => {
      const valor = Number(p.valor) || 0;
      if (valor <= 0) return;
      if (!['concluido', 'em_andamento'].includes(p.status)) return;
      const horas = _horasDoProjeto(p);
      const custo = _custoDoProjeto(p);
      itens.push({
        origem: p.status === 'concluido' ? 'projeto' : 'aprovada',
        entidade: 'projetos', id: p.id,
        titulo: p.titulo || 'Sem título', clienteId: p.clienteId,
        data: p.dataInicio || p.createdAt || '', valor, horas,
        precoHora: horas > 0 ? valor / horas : null,
        margem: valor > 0 && custo > 0 ? (valor - custo) / valor : null,
        detalhe: p.status === 'concluido' ? 'serviço entregue' : 'em andamento',
      });
    });

    (DB.getAll('propostas') || []).forEach(pr => {
      const valor = Number(pr.valor) || 0;
      if (valor <= 0) return;
      /* 'reprovada' é o apelido antigo de 'recusada' e ainda existe em dado
         gravado antes: deixá-lo de fora esconderia justamente os preços que
         o mercado rejeitou, que são os mais úteis da lista. */
      const mapa = { aprovada: 'aprovada', recusada: 'recusada', reprovada: 'recusada', enviada: 'enviada', negociacao: 'enviada' };
      const origem = mapa[pr.status];
      if (!origem) return;
      itens.push({
        origem, entidade: 'propostas', id: pr.id,
        titulo: pr.titulo || pr.descricao || pr.numero || 'Proposta', clienteId: pr.clienteId,
        data: pr.validade || pr.createdAt || '', valor, horas: 0,
        precoHora: null, margem: null,
        detalhe: pr.numero ? 'proposta ' + pr.numero : '',
      });
      /* Itens de proposta valem por si: é neles que mora o preço unitário
         que se repete de orçamento em orçamento. */
      (pr.itens || []).forEach((it, k) => {
        const tot = Number(it.total) || 0;
        if (tot <= 0 || !it.desc) return;
        itens.push({
          origem, entidade: 'propostas', id: pr.id, item: k,
          titulo: it.desc, clienteId: pr.clienteId,
          data: pr.validade || pr.createdAt || '', valor: tot, horas: 0,
          precoHora: null, margem: null,
          detalhe: `item de ${pr.numero || 'proposta'} · ${it.qtd || 1} ${it.un || 'un'} × ${Utils.formatCurrency(it.unit || 0)}`,
        });
      });
    });

    (DB.getAll('catalogo_servicos') || []).forEach(s => {
      const valor = Number(s.precoBase) || Number(s.preco) || 0;
      if (valor <= 0 || s.ativo === false) return;
      itens.push({
        origem: 'catalogo', entidade: 'catalogo_servicos', id: s.id,
        titulo: s.nome || s.titulo || 'Serviço', clienteId: null,
        data: '', valor, horas: Number(s.horasEstimadas) || 0,
        precoHora: Number(s.horasEstimadas) > 0 ? valor / Number(s.horasEstimadas) : null,
        margem: null, detalhe: 'preço de tabela',
      });
    });

    return itens;
  }

  /* Os parecidos com `texto`, do mais relevante para o menos. Relevância
     mistura semelhança, confiança da origem e idade: preço de três anos
     atrás não é referência, é arqueologia. */
  function parecidos(texto, opcoes) {
    const o = opcoes || {};
    const hoje = Utils.todayStr();
    const lista = acervo()
      .filter(i => !o.excluirId || i.id !== o.excluirId)
      .map(i => {
        const s = semelhanca(texto, i.titulo);
        const meses = i.data ? Math.max(0, Math.round((new Date(hoje + 'T12:00:00') - new Date(i.data + 'T12:00:00')) / 2592000000)) : 36;
        const recencia = meses <= 6 ? 1 : meses <= 12 ? 0.85 : meses <= 24 ? 0.65 : 0.4;
        const peso = (ORIGENS[i.origem] || ORIGENS.catalogo).peso;
        return { ...i, semelhanca: s, meses, relevancia: s * (1 + peso * 0.2) * recencia };
      })
      .filter(i => i.semelhanca >= (o.minimo != null ? o.minimo : MIN_SCORE))
      .sort((a, b) => b.relevancia - a.relevancia);
    return lista.slice(0, o.limite || MAX_RESULTADOS);
  }

  function _mediana(nums) {
    const v = nums.filter(n => n != null && !isNaN(n)).sort((a, b) => a - b);
    if (!v.length) return null;
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  /* A faixa que esses serviços formam, que é o que se olha antes de dar
     um número ao telefone. */
  function faixa(texto, opcoes) {
    const lista = parecidos(texto, opcoes);
    /* Catálogo é tabela: entra na lista para consulta, mas não na
       estatística, senão o preço de referência puxa a própria tabela. */
    const reais = lista.filter(i => i.origem !== 'catalogo');
    const valores = reais.map(i => i.valor);
    const precosHora = reais.map(i => i.precoHora).filter(v => v != null);
    const margens = reais.map(i => i.margem).filter(v => v != null);
    return {
      lista, n: reais.length,
      menor: valores.length ? Math.min(...valores) : null,
      maior: valores.length ? Math.max(...valores) : null,
      mediana: _mediana(valores),
      precoHora: _mediana(precosHora),
      margem: _mediana(margens),
      ganhos: reais.filter(i => i.origem === 'projeto' || i.origem === 'aprovada').length,
      perdidos: reais.filter(i => i.origem === 'recusada').length,
    };
  }

  /* A leitura em uma frase. */
  function leitura(f) {
    if (!f.n) return 'Nada parecido no histórico. Este é o primeiro desta família, então o preço sai do orçamento por horas, não da memória.';
    const partes = [];
    partes.push(`${f.n} serviço(s) parecido(s) no histórico, entre ${Utils.formatCurrency(f.menor)} e ${Utils.formatCurrency(f.maior)}, mediana ${Utils.formatCurrency(f.mediana)}.`);
    if (f.precoHora) partes.push(`Deu ${Utils.formatCurrency(f.precoHora)} por hora.`);
    if (f.margem != null) partes.push(`Margem apurada de ${Math.round(f.margem * 100)}%.`);
    if (f.perdidos && f.ganhos) partes.push(`${f.ganhos} fecharam e ${f.perdidos} foram recusadas: a faixa de recusa marca o teto que o mercado aceitou.`);
    else if (f.perdidos && !f.ganhos) partes.push(`Todas foram recusadas. O preço desta família está acima do que este mercado paga.`);
    return partes.join(' ');
  }

  /* Compara um preço que se pretende cobrar com a memória. */
  function avaliar(texto, preco) {
    const f = faixa(texto);
    if (!f.n || !f.mediana || !preco) return { ...f, veredito: 'sem_base', texto: leitura(f) };
    const desvio = (preco - f.mediana) / f.mediana;
    let veredito = 'alinhado', frase;
    if (desvio < -0.25) {
      veredito = 'barato';
      frase = `${Utils.formatCurrency(preco)} está ${Math.round(Math.abs(desvio) * 100)}% abaixo da mediana de ${Utils.formatCurrency(f.mediana)}. Preço baixo não ganha cliente bom, só vira o novo teto na próxima vez.`;
    } else if (desvio > 0.25) {
      veredito = 'caro';
      frase = `${Utils.formatCurrency(preco)} está ${Math.round(desvio * 100)}% acima da mediana de ${Utils.formatCurrency(f.mediana)}. Defensável se o escopo cresceu, mas precisa estar escrito na proposta.`;
    } else {
      frase = `${Utils.formatCurrency(preco)} está dentro da faixa que você já praticou (mediana ${Utils.formatCurrency(f.mediana)}).`;
    }
    return { ...f, veredito, desvio, texto: frase + ' ' + leitura(f) };
  }

  /* ---------- a janela ---------- */

  let _ultimoTexto = '';
  let _aoEscolher = null;

  function abrir(texto, aoEscolher) {
    _ultimoTexto = texto || '';
    _aoEscolher = typeof aoEscolher === 'function' ? aoEscolher : null;
    Modal.open({
      title: '💡 O que já cobrei por isso',
      size: 'modal-lg',
      body: `
        <div class="form-group">
          <label class="form-label">Descrição do serviço</label>
          <input class="form-control" id="mpBusca" value="${Utils.escHtml(_ultimoTexto)}"
                 placeholder="ex.: Laudo NR-12 prensa excêntrica" oninput="MemoriaPreco._buscar()">
        </div>
        <div id="mpResultado"></div>`,
      saveLabel: null,
      cancelLabel: 'Fechar',
    });
    setTimeout(() => { _buscar(); const el = document.getElementById('mpBusca'); if (el) el.focus(); }, 60);
  }

  let _timer = null;
  function _buscar() {
    clearTimeout(_timer);
    _timer = setTimeout(_desenhar, 200);
  }

  function _desenhar() {
    const alvo = document.getElementById('mpResultado');
    if (!alvo) return;
    const texto = (document.getElementById('mpBusca') || {}).value || '';
    _ultimoTexto = texto;
    if (_normalizar(texto).length < 3) {
      alvo.innerHTML = '<div class="text-sm text-muted">Escreva o serviço para o sistema procurar no histórico.</div>';
      return;
    }
    const f = faixa(texto);

    const linhas = f.lista.map(i => {
      const o = ORIGENS[i.origem] || ORIGENS.catalogo;
      const cli = i.clienteId ? Utils.getClientName(i.clienteId) : '';
      const quando = i.data ? Utils.formatDate(i.data) : 'sem data';
      return `<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1;min-width:0">
          <div class="text-sm font-bold" style="overflow:hidden;text-overflow:ellipsis">${Utils.escHtml(Utils.truncate(i.titulo, 72))}</div>
          <div class="text-xs text-muted">
            <span style="color:${o.cor}">${o.icone} ${o.rotulo}</span>
            ${cli ? ' · ' + Utils.escHtml(cli) : ''} · ${quando}
            ${i.detalhe ? ' · ' + Utils.escHtml(i.detalhe) : ''}
            ${i.precoHora ? ' · ' + Utils.formatCurrency(i.precoHora) + '/h' : ''}
            ${i.margem != null ? ' · margem ' + Math.round(i.margem * 100) + '%' : ''}
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div class="font-bold">${Utils.formatCurrency(i.valor)}</div>
          ${_aoEscolher ? `<button class="btn btn-xs btn-secondary" style="margin-top:3px" onclick="MemoriaPreco.usar(${i.valor})">usar</button>` : ''}
        </div>
      </div>`;
    }).join('');

    alvo.innerHTML = `
      <div class="card" style="margin-bottom:10px">
        <div class="card-body">
          <div class="text-sm" style="line-height:1.5">${Utils.escHtml(leitura(f))}</div>
          ${f.n ? `<div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:10px">
            <div><div class="text-xs text-muted">menor</div><div class="font-bold">${Utils.formatCurrency(f.menor)}</div></div>
            <div><div class="text-xs text-muted">mediana</div><div class="font-bold" style="color:#1D4F8C">${Utils.formatCurrency(f.mediana)}</div></div>
            <div><div class="text-xs text-muted">maior</div><div class="font-bold">${Utils.formatCurrency(f.maior)}</div></div>
            ${f.precoHora ? `<div><div class="text-xs text-muted">por hora</div><div class="font-bold">${Utils.formatCurrency(f.precoHora)}</div></div>` : ''}
          </div>` : ''}
        </div>
      </div>
      ${linhas || '<div class="text-sm text-muted">Nada parecido encontrado.</div>'}`;
  }

  function usar(valor) {
    if (_aoEscolher) { _aoEscolher(Number(valor) || 0); Modal.close(); Toast.success('Valor trazido do histórico. Confira o escopo antes de enviar.'); }
  }

  /* Botão pronto para colar em qualquer formulário que tenha um campo de
     descrição e um de valor. */
  function botao(idCampoTexto, idCampoValor) {
    return `<button type="button" class="btn btn-xs btn-secondary"
      onclick="MemoriaPreco.abrirDoCampo('${Utils.escJs(idCampoTexto)}'${idCampoValor ? `,'${Utils.escJs(idCampoValor)}'` : ''})"
      title="Ver o que já foi cobrado em serviço parecido">💡 Já cobrei quanto?</button>`;
  }

  function abrirDoCampo(idTexto, idValor) {
    const t = (document.getElementById(idTexto) || {}).value || '';
    if (_normalizar(t).length < 3) { Toast.warning('Escreva a descrição do serviço primeiro.'); return; }
    abrir(t, idValor ? (v => {
      const el = document.getElementById(idValor);
      if (el) { el.value = Utils.moneyToInput ? Utils.moneyToInput(v) : v; el.dispatchEvent(new Event('input', { bubbles: true })); }
    }) : null);
  }

  return {
    abrir, abrirDoCampo, botao, usar, parecidos, faixa, avaliar, leitura,
    acervo, semelhanca, tokens, _buscar, _desenhar, _normalizar, _normas, _mediana,
    ORIGENS, MIN_SCORE, VAZIAS,
  };
})();
