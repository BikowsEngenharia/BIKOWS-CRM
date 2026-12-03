/* ============================================================
   GATILHOS.js — mudar a etapa dispara o que vem depois

   O CRM já sabia reagir quando a etapa era trocada pelos BOTÕES de
   status. Só que, na prática, a etapa quase sempre é trocada dentro do
   formulário de edição, no campo "Status", e aí nada acontecia: a
   proposta virava "Aprovada" e o serviço não nascia, a licitação virava
   "Ganhou" e o projeto não era criado, o contrato saía de rascunho e
   ninguém lembrava de abrir a execução.

   Este módulo é o lugar único dessas regras. Cada tela chama
   `Gatilhos.aoMudarStatus(entidade, id, statusAnterior, statusNovo)`
   depois de salvar, e aqui se decide se há um próximo passo a sugerir.

   Três princípios, porque gatilho mal feito irrita mais do que ajuda:

   1. NUNCA cria nada sozinho. Sugere, abre o fluxo que já existe e
      deixa "Fazer depois" sempre à mão. O usuário é quem decide.
   2. Não insiste no que já foi feito. Se o serviço do contrato já
      existe, a sugestão nem aparece.
   3. Não apaga nem sobrescreve nada. Só lê o registro e aponta para
      telas que já existiam.

   `sugestao()` é separada de `aoMudarStatus()` de propósito: a primeira
   é pura (devolve o que seria sugerido, sem abrir janela), e é por ela
   que os testes conferem as regras.
   ============================================================ */
const Gatilhos = (() => {

  const PROJ_ABERTO = ['cancelado'];   // status que NÃO contam como serviço vivo

  /* ---------- leituras auxiliares ---------- */

  function _projetoDaProposta(prop) {
    if (!prop) return null;
    return (DB.getAll('projetos') || []).find(p =>
      !PROJ_ABERTO.includes(p.status) &&
      (p.propostaId === prop.id || (prop.projetoId && p.id === prop.projetoId))
    ) || null;
  }

  function _projetoDoContrato(ctr) {
    if (!ctr) return null;
    return (DB.getAll('projetos') || []).find(p =>
      !PROJ_ABERTO.includes(p.status) &&
      (p.contratoId === ctr.id || (ctr.projetoId && p.id === ctr.projetoId))
    ) || null;
  }

  function _projetoDaLicitacao(lic) {
    if (!lic) return null;
    return (DB.getAll('projetos') || []).find(p =>
      !PROJ_ABERTO.includes(p.status) &&
      (p.licitacaoId === lic.id || (lic.projetoId && p.id === lic.projetoId))
    ) || null;
  }

  /* O negócio no funil que deu origem à proposta. */
  function _leadDaProposta(prop) {
    if (!prop) return null;
    const leads = DB.getAll('leads') || [];
    return leads.find(l => l.propostaId === prop.id)
        || (prop.leadId ? leads.find(l => l.id === prop.leadId) : null)
        || null;
  }

  const _leadFechado = l => !l || ['fechado_ganho', 'fechado_perdido', 'executado'].includes(l.status);

  /* ---------- a regra (pura, sem janela) ---------- */

  /* Devolve { icone, titulo, texto, acoes:[{rotulo, chamada, principal}] }
     ou null quando não há nada a sugerir. */
  function sugestao(entidade, id, novo, anterior) {
    if (!novo) return null;
    const reg = (typeof DB !== 'undefined') ? DB.get(entidade, id) : null;
    if (!reg) return null;
    /* Quase toda regra só vale quando a etapa realmente mudou. A visita é
       a exceção: ela já nasce ou já estava "realizada" e o que dispara é a
       pendência escrita no relatório, que costuma ser preenchida DEPOIS. */
    const mudou = anterior === undefined || anterior !== novo;
    const esc = v => (typeof Utils !== 'undefined' ? Utils.escJs(String(v)) : String(v));

    /* ── Proposta aprovada → fechar contrato e abrir o serviço ── */
    if (entidade === 'propostas' && novo === 'aprovada') {
      if (!mudou) return null;
      if (_projetoDaProposta(reg)) return null;
      return {
        chave: 'proposta_aprovada',
        icone: '🤝',
        titulo: 'Proposta aprovada',
        texto: 'O passo seguinte é fechar o contrato e abrir o serviço. O fluxo já vem preenchido com os dados desta proposta.',
        acoes: [
          { rotulo: '🤝 Fechar contrato e abrir o serviço', principal: true,
            chamada: `Propostas.abrirFluxoContratacao('${esc(id)}')` },
        ],
      };
    }

    /* ── Proposta recusada → fechar o negócio no funil ── */
    if (entidade === 'propostas' && (novo === 'recusada' || novo === 'reprovada')) {
      if (!mudou) return null;
      const lead = _leadDaProposta(reg);
      if (_leadFechado(lead)) return null;
      return {
        chave: 'proposta_recusada',
        icone: '📉',
        titulo: 'Proposta recusada',
        texto: `O negócio "${lead.titulo || 'sem título'}" continua aberto no funil. Registrar a perda agora mantém a taxa de conversão verdadeira.`,
        acoes: [
          { rotulo: '📉 Registrar o motivo da perda', principal: true,
            chamada: `Pipeline.fecharPerdido('${esc(lead.id)}')` },
        ],
      };
    }

    /* ── Contrato saiu do rascunho → abrir o serviço ── */
    if (entidade === 'contratos' && novo === 'ativo' && anterior !== 'ativo') {
      if (!mudou) return null;
      if (_projetoDoContrato(reg)) return null;
      return {
        chave: 'contrato_ativo',
        icone: '📝',
        titulo: 'Contrato ativo',
        texto: 'Nenhum serviço está ligado a este contrato ainda. Abrir agora já traz cliente, valor e prazo preenchidos.',
        acoes: [
          { rotulo: '📋 Abrir o serviço deste contrato', principal: true,
            chamada: `Gatilhos.abrirProjetoDe('contratos','${esc(id)}')` },
        ],
      };
    }

    /* ── Licitação ganha → criar o projeto ── */
    if (entidade === 'licitacoes' && novo === 'ganhou') {
      if (!mudou) return null;
      if (_projetoDaLicitacao(reg)) return null;
      return {
        chave: 'licitacao_ganhou',
        icone: '🏛',
        titulo: 'Licitação ganha',
        texto: 'Falta abrir o serviço para executar o que foi adjudicado.',
        acoes: [
          { rotulo: '📋 Criar o projeto da licitação', principal: true,
            chamada: `Licitacoes.criarProjeto('${esc(id)}')` },
        ],
      };
    }

    /* ── Visita realizada com pendência → marcar o retorno ── */
    if (entidade === 'visitas' && novo === 'realizada') {
      if (!reg.pendencias || reg.pendenciasResolvidas) return null;
      // já existe tarefa de retorno aberta para esta visita: não insiste
      const jaTem = (DB.getAll('atividades') || []).some(a =>
        a.visitaId === reg.id && a.tipo === 'followup' && a.status !== 'concluida');
      if (jaTem) return null;
      return {
        chave: 'visita_pendencia',
        icone: '🏭',
        titulo: 'Visita realizada com pendência',
        texto: 'A pendência anotada no relatório some da sua frente se não virar uma tarefa com data.',
        acoes: [
          { rotulo: '📅 Criar o follow-up da pendência', principal: true,
            chamada: `Visitas.criarFollowup('${esc(id)}')` },
        ],
      };
    }

    /* ── Serviço concluído → conferir o que ainda falta entregar ── */
    if (entidade === 'projetos' && ['concluido', 'concluída', 'entregue', 'finalizado'].includes(novo)) {
      if (!mudou) return null;
      if (typeof Trilho === 'undefined') return null;
      let falta = [];
      try { falta = (Trilho.pendencias(id) || []); } catch (e) { return null; }
      if (!falta.length) return null;
      const nomes = falta.map(f => f.rotulo || f.chave).join(', ');
      return {
        chave: 'projeto_concluido',
        icone: '✅',
        titulo: 'Serviço concluído, com pontas soltas',
        texto: `Antes de encerrar de vez, ainda falta: ${nomes}.`,
        acoes: [
          { rotulo: '🔎 Ver o trilho do serviço', principal: true,
            chamada: `Projetos.view('${esc(id)}')` },
        ],
      };
    }

    return null;
  }

  /* ---------- o disparo (abre a janela de sugestão) ---------- */

  function aoMudarStatus(entidade, id, anterior, novo) {
    const s = sugestao(entidade, id, novo, anterior);
    if (!s) return null;
    // 180ms para não brigar com o Modal.close() do formulário que acabou de salvar
    setTimeout(() => _abrir(s), 180);
    return s;
  }

  function _abrir(s) {
    if (typeof Modal === 'undefined') return;
    const esc = v => (typeof Utils !== 'undefined' ? Utils.escHtml(String(v)) : String(v));
    Modal.open({
      title: `${s.icone} ${s.titulo}`,
      size: 'modal-sm',
      body: `
        <div style="text-align:center;padding:6px 0 14px">
          <div style="font-size:38px;margin-bottom:6px">${s.icone}</div>
          <div class="text-sm text-muted" style="line-height:1.5">${esc(s.texto)}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${s.acoes.map(a => `
            <button class="btn ${a.principal ? 'btn-primary' : 'btn-secondary'}"
              onclick="Modal.close();${a.chamada}">${esc(a.rotulo)}</button>`).join('')}
          <button class="btn btn-ghost" onclick="Modal.close()">Fazer depois</button>
        </div>
      `,
      saveLabel: null,
    });
  }

  /* ---------- ação reaproveitada: abrir projeto já vinculado ---------- */

  /* Abre o formulário de serviço e puxa os dados do registro de origem,
     que é o mesmo caminho do botão "Puxar de" dentro do formulário. O
     vínculo é o que importa: sem ele o serviço nasce solto. */
  function abrirProjetoDe(entidade, id) {
    if (typeof Projetos === 'undefined') return;
    Projetos.openForm();
    setTimeout(() => {
      if (typeof Puxar !== 'undefined') Puxar.aplicar('projeto', entidade + ':' + id);
    }, 320);
  }

  return { aoMudarStatus, sugestao, abrirProjetoDe, _abrir, _leadDaProposta };
})();
