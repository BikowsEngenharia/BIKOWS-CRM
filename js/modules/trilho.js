/* ==========================================
   TRILHO DO SERVIÇO
   ==========================================
   Um serviço da Bikows atravessa sete etapas entre a primeira conversa e o
   dinheiro na conta. Hoje cada etapa mora numa tela diferente: o negócio no
   funil, a proposta em Vendas, o contrato em Contratos, a visita em Visitas,
   a ART dentro do projeto, o laudo nos anexos e o dinheiro no Financeiro.
   Para saber o que falta num serviço era preciso abrir sete telas e lembrar.

   O trilho responde isso numa faixa: o que está feito em verde, o que falta
   em vermelho, e um botão que leva direto ao lugar de resolver. Ele não
   guarda dado nenhum — lê o que já existe e conclui. Então não há o que
   sincronizar e nada aqui pode corromper registro.

   Etapa opcional (cinza) é a que nem todo serviço precisa: visita de campo
   num parecer de escritório, contrato formal num serviço pequeno. Ela não
   conta como falta, para o trilho não gritar errado. */
const Trilho = (() => {

  /* ---------- leitura: o que existe para este serviço ---------- */

  function _lead(proj) {
    if (typeof FinNucleo !== 'undefined') return FinNucleo.leadDoServico(proj);
    if (proj.leadOrigemId) return DB.get('leads', proj.leadOrigemId);
    return (DB.getAll('leads') || []).find(l => l.projetoId === proj.id) || null;
  }

  function _propostas(proj, lead) {
    const todas = DB.getAll('propostas') || [];
    return todas.filter(pr =>
      pr.projetoId === proj.id ||
      proj.propostaId === pr.id ||
      (lead && pr.leadId === lead.id) ||
      (lead && lead.propostaId && pr.id === lead.propostaId));
  }

  function _contratos(proj, props) {
    const ids = new Set(props.map(p => p.id));
    return (DB.getAll('contratos') || []).filter(c =>
      c.projetoId === proj.id || (c.propostaId && ids.has(c.propostaId)));
  }

  function _visitas(proj) {
    return (DB.getAll('visitas') || []).filter(v => v.projetoId === proj.id);
  }

  function _artsDo(proj) {
    const daEntidade = (DB.getAll('arts') || []).filter(a => a.projetoId === proj.id);
    if (daEntidade.length) return daEntidade;
    return proj.art?.numero ? [{ numero: proj.art.numero, status: proj.art.status || '', _inline: true }] : [];
  }

  function _entregaveis(proj) {
    const anexos = (DB.getAll('anexos') || [])
      .filter(a => !a.removido && a.entidade === 'projetos' && a.registroId === proj.id);
    const docs = (DB.getAll('documentos') || []).filter(d => d.projetoId === proj.id);
    const entrega = ['laudo', 'certificado', 'projeto', 'checklist', 'art'];
    return [...anexos.filter(a => entrega.includes(a.tipo)), ...docs.filter(d => entrega.includes(d.tipo))];
  }

  function _dinheiro(proj) {
    if (typeof FinNucleo === 'undefined') return { recebido: 0, aReceber: 0, temParcela: false };
    const parcelas = FinNucleo.parcelasDoServico(proj) || [];
    const s = FinNucleo.somarLista(parcelas) || {};
    return { recebido: s.recebido || 0, aReceber: s.aReceber || 0, temParcela: parcelas.length > 0 };
  }

  /* ---------- as sete etapas ---------- */

  const CONCLUIDOS = ['concluido', 'concluída', 'concluido_aguardando', 'entregue', 'finalizado'];

  /* Serviço pequeno não tem contrato formal e parecer de escritório não tem
     visita. Essas duas etapas só cobram quando o porte do serviço justifica. */
  const VALOR_EXIGE_CONTRATO = 10000;

  function etapas(projetoId) {
    const proj = DB.get('projetos', projetoId);
    if (!proj) return [];

    const lead     = _lead(proj);
    const props    = _propostas(proj, lead);
    const ctrs     = _contratos(proj, props);
    const vis      = _visitas(proj);
    const arts     = _artsDo(proj);
    const entregas = _entregaveis(proj);
    const grana    = _dinheiro(proj);
    const valor    = Number(proj.valor) || 0;
    const cancelado = proj.status === 'cancelado';
    const concluido = CONCLUIDOS.includes(String(proj.status || '').toLowerCase());

    const propAceita = props.find(p => ['aprovada', 'aceita'].includes(p.status));
    const visFeita   = vis.find(v => v.status === 'realizada');
    const artValida  = arts.find(a => a.numero && !['cancelada', 'baixada'].includes(String(a.status || '').toLowerCase()));

    const E = [];
    const add = (chave, rotulo, estado, detalhe, acao) =>
      E.push({ chave, rotulo, estado, detalhe, acao });

    /* 1. Negócio: de onde veio. Sem ele a taxa de conversão não fecha. */
    add('negocio', 'Negócio',
      lead ? 'feito' : 'falta',
      lead ? Utils.truncate(lead.titulo || 'negócio', 30) : 'sem origem no funil',
      lead ? { rotulo: 'Ver', js: `Pipeline.viewLead('${Utils.escJs(lead.id)}')` }
           : { rotulo: 'Vincular', js: `Trilho.vincularNegocio('${Utils.escJs(proj.id)}')` });

    /* 2. Proposta */
    add('proposta', 'Proposta',
      propAceita ? 'feito' : (props.length ? 'andamento' : 'falta'),
      propAceita ? (propAceita.numero || 'aprovada')
                 : (props.length ? props.length + ' sem aprovação' : 'nenhuma'),
      props.length ? { rotulo: 'Abrir', js: `Propostas.view('${Utils.escJs(props[0].id)}')` }
                   : { rotulo: 'Criar', js: `Trilho.irPara('propostas')` });

    /* 3. Contrato: só cobra acima do valor em que contrato formal se paga. */
    add('contrato', 'Contrato',
      ctrs.length ? 'feito' : (valor >= VALOR_EXIGE_CONTRATO ? 'falta' : 'opcional'),
      ctrs.length ? (ctrs[0].numero || 'assinado')
                  : (valor >= VALOR_EXIGE_CONTRATO ? 'sem contrato' : 'não exigido'),
      ctrs.length ? { rotulo: 'Abrir', js: `Contratos.view('${Utils.escJs(ctrs[0].id)}')` }
                  : { rotulo: 'Criar', js: `Trilho.irPara('contratos')` });

    /* 4. Visita: o trabalho de campo. Opcional só quando o serviço já está
       concluído sem nenhuma registrada — aí cobrar não ajuda mais ninguém. */
    add('visita', 'Visita',
      visFeita ? 'feito' : (vis.length ? 'andamento' : (concluido ? 'opcional' : 'falta')),
      visFeita ? (visFeita.numero || 'realizada')
               : (vis.length ? vis.length + ' agendada(s)' : (concluido ? 'sem visita' : 'nenhuma')),
      vis.length ? { rotulo: 'Abrir', js: `Trilho.irPara('visitas')` }
                 : { rotulo: 'Agendar', js: `Trilho.novaVisita('${Utils.escJs(proj.id)}')` });

    /* 5. ART: obrigação legal do CREA. Nunca é opcional em serviço técnico. */
    add('art', 'ART',
      artValida ? 'feito' : 'falta',
      artValida ? artValida.numero : 'sem ART registrada',
      artValida ? { rotulo: 'Ver', js: `Projetos.view('${Utils.escJs(proj.id)}','arts')` }
                : { rotulo: 'Registrar', js: `Projetos.view('${Utils.escJs(proj.id)}','arts')` });

    /* 6. Entrega: o laudo, o relatório, a planta. É o que o cliente recebe. */
    add('entrega', 'Entrega',
      entregas.length ? 'feito' : (concluido ? 'falta' : 'andamento'),
      entregas.length ? entregas.length + ' arquivo(s)'
                      : (concluido ? 'concluído sem arquivo' : 'em execução'),
      { rotulo: entregas.length ? 'Ver' : 'Anexar', js: `Anexos.abrir('projetos','${Utils.escJs(proj.id)}','${Utils.escJs(Utils.truncate(proj.titulo || '', 40))}')` });

    /* 7. Recebimento: o fim do trilho. */
    const recebeuTudo = grana.temParcela && grana.aReceber <= 0 && grana.recebido > 0;
    add('recebimento', 'Recebimento',
      recebeuTudo ? 'feito' : (grana.recebido > 0 ? 'andamento' : (grana.temParcela ? 'falta' : 'falta')),
      recebeuTudo ? Utils.formatCurrency(grana.recebido)
                  : (grana.recebido > 0 ? 'falta ' + Utils.formatCurrency(grana.aReceber)
                                        : (grana.temParcela ? 'nada recebido' : 'sem parcela lançada')),
      { rotulo: grana.temParcela ? 'Abrir' : 'Lançar', js: `Projetos.view('${Utils.escJs(proj.id)}','financeiro')` });

    /* Serviço cancelado não cobra nada: só mostra onde parou. */
    if (cancelado) E.forEach(e => { if (e.estado === 'falta') e.estado = 'opcional'; });

    return E;
  }

  function pendencias(projetoId) {
    return etapas(projetoId).filter(e => e.estado === 'falta');
  }

  /* ---------- a faixa ---------- */

  const _ICONE = { feito: '✓', falta: '!', andamento: '•', opcional: '–' };

  function faixa(projetoId, opcoes = {}) {
    const E = etapas(projetoId);
    if (!E.length) return '';
    const faltam = E.filter(e => e.estado === 'falta').length;
    const feitas = E.filter(e => e.estado === 'feito').length;

    const passos = E.map((e, i) => `
      <div class="trl-passo trl-${e.estado}" data-trl-etapa="${e.chave}">
        <div class="trl-bolha">${_ICONE[e.estado]}</div>
        <div class="trl-txt">
          <div class="trl-rot">${Utils.escHtml(e.rotulo)}</div>
          <div class="trl-det" title="${Utils.escHtml(e.detalhe)}">${Utils.escHtml(e.detalhe)}</div>
        </div>
        ${e.acao ? `<button class="trl-btn" onclick="${e.acao.js}" title="${Utils.escHtml(e.acao.rotulo + ' — ' + e.rotulo)}">${Utils.escHtml(e.acao.rotulo)}</button>` : ''}
        ${i < E.length - 1 ? '<div class="trl-linha"></div>' : ''}
      </div>`).join('');

    return `
      <div class="trl-faixa" data-trilho="${Utils.escHtml(projetoId)}">
        <div class="trl-cabeca">
          <span class="trl-titulo">Trilho do serviço</span>
          <span class="trl-resumo ${faltam ? 'trl-resumo-falta' : 'trl-resumo-ok'}">
            ${faltam ? faltam + ' etapa(s) em falta' : 'nada em falta'} · ${feitas} de ${E.length} concluída(s)
          </span>
        </div>
        <div class="trl-passos">${passos}</div>
        ${opcoes.semNota ? '' : `<div class="trl-nota">Verde é o que já existe no sistema. Vermelho é o que falta e pode travar o recebimento ou deixar o serviço sem respaldo técnico.</div>`}
      </div>`;
  }

  /* Versão de uma linha, para listas: sete pontinhos coloridos. */
  function minifaixa(projetoId) {
    const E = etapas(projetoId);
    if (!E.length) return '';
    const faltam = E.filter(e => e.estado === 'falta').length;
    return `<span class="trl-mini" title="${Utils.escHtml(E.map(e => e.rotulo + ': ' + e.detalhe).join(' · '))}">
      ${E.map(e => `<i class="trl-ponto trl-${e.estado}"></i>`).join('')}
      ${faltam ? `<b class="trl-mini-n">${faltam}</b>` : ''}
    </span>`;
  }

  /* ---------- ações ---------- */

  function irPara(pagina) {
    if (typeof Modal !== 'undefined') Modal.close();
    setTimeout(() => App.navigate(pagina), 120);
  }

  function novaVisita(projetoId) {
    const proj = DB.get('projetos', projetoId);
    if (typeof Modal !== 'undefined') Modal.close();
    setTimeout(() => {
      App.navigate('visitas');
      setTimeout(() => {
        if (typeof Visitas !== 'undefined' && Visitas.novaPara) {
          Visitas.novaPara({ projetoId, clienteId: proj?.clienteId || '' });
        }
      }, 250);
    }, 120);
  }

  /* Liga o serviço a um negócio já existente. É o vínculo que faz a taxa de
     conversão parar de mentir: sem ele o dinheiro executado não aparece em
     conta nenhuma do funil. */
  function vincularNegocio(projetoId) {
    const proj = DB.get('projetos', projetoId);
    if (!proj) return;
    const usados = new Set((DB.getAll('projetos') || []).map(p => p.leadOrigemId).filter(Boolean));
    const candidatos = (DB.getAll('leads') || [])
      .filter(l => !usados.has(l.id) || l.id === proj.leadOrigemId)
      .filter(l => !proj.clienteId || !l.clienteId || l.clienteId === proj.clienteId)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    if (!candidatos.length) {
      Toast.warning('Nenhum negócio livre para vincular. Crie o negócio no funil primeiro.');
      return;
    }

    Modal.open({
      title: 'Vincular negócio ao serviço',
      saveLabel: 'Vincular',
      body: `
        <div class="text-sm text-muted mb-3">
          "${Utils.escHtml(Utils.truncate(proj.titulo || 'este serviço', 55))}" não aponta para nenhum
          negócio. Sem esse vínculo o valor executado não entra em nenhuma conta de conversão.
        </div>
        <div class="form-group">
          <label class="form-label">Negócio de origem</label>
          <select class="form-control" id="trlLead">
            ${candidatos.map(l => `<option value="${l.id}">${Utils.escHtml(Utils.truncate(l.titulo || '—', 55))} · ${Utils.formatCurrency(l.valorFechado || l.valorEstimado)}</option>`).join('')}
          </select>
        </div>
      `,
      saveCb: () => {
        const leadId = document.getElementById('trlLead').value;
        if (!leadId) { Toast.error('Escolha o negócio'); return; }
        DB.update('projetos', projetoId, { leadOrigemId: leadId });
        if (!DB.get('leads', leadId)?.projetoId) DB.update('leads', leadId, { projetoId });
        Modal.close();
        Toast.success('Negócio vinculado ao serviço');
        if (typeof Projetos !== 'undefined') setTimeout(() => Projetos.view(projetoId), 180);
      },
    });
  }

  /* ---------- visão geral: todos os serviços e o que falta em cada um ---- */

  function resumoGeral() {
    const ativos = (DB.getAll('projetos') || []).filter(p => p.status !== 'cancelado');
    const linhas = ativos.map(p => ({ proj: p, faltam: pendencias(p.id) }));
    const comFalta = linhas.filter(l => l.faltam.length);
    const porEtapa = {};
    comFalta.forEach(l => l.faltam.forEach(e => { porEtapa[e.rotulo] = (porEtapa[e.rotulo] || 0) + 1; }));
    return { total: ativos.length, comFalta: comFalta.length, linhas, porEtapa };
  }

  return {
    etapas, pendencias, faixa, minifaixa, resumoGeral,
    irPara, novaVisita, vincularNegocio,
  };
})();
