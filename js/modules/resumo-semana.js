/* ============================================================
   RESUMO-SEMANA.js — a semana em cinco linhas, pronta para mandar

   Quem toca a empresa sozinho não abre sete telas na segunda de manhã.
   Abre o WhatsApp. Então o CRM precisa saber dizer a semana inteira em
   cinco linhas que cabem numa mensagem, e com uma frase de foco no fim,
   que é a única que realmente muda o dia.

   O que entra, nesta ordem, porque é a ordem em que as coisas doem:
     1. caixa da semana (entra menos sai)
     2. entregas com prazo e o que já estourou
     3. funil: quanto está em jogo e quanto está parado
     4. validades e renovações que viram venda
     5. agenda: visitas e compromissos marcados
   e no fim, o foco: o item de maior peso entre os cinco.

   O botão de WhatsApp só ABRE a conversa com o texto escrito. Quem
   aperta enviar é você: sistema que manda mensagem sozinho no seu nome
   é como assinar documento sem ler.
   ============================================================ */
const ResumoSemana = (() => {

  const DIAS = 7;

  function _emDias(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return Utils.localDateStr(d);
  }

  function _moeda(v) {
    return Utils.formatCurrency(v || 0);
  }

  /* ---------- os números ---------- */

  function dados() {
    const hoje = Utils.todayStr();
    const fim = _emDias(DIAS);

    /* 1. caixa da semana */
    let aReceber = 0, parcelasQtd = 0, atrasadoReceber = 0;
    (DB.getAll('recebiveis') || []).forEach(r => {
      (r.parcelas || []).forEach(p => {
        if (!Utils.parcelaAberta(p) || !p.vencimento) return;
        if (p.vencimento < hoje) { atrasadoReceber += Number(p.valor) || 0; return; }
        if (p.vencimento <= fim) { aReceber += Number(p.valor) || 0; parcelasQtd++; }
      });
    });
    let aPagar = 0, contasQtd = 0;
    (DB.getAll('contaspagar') || []).forEach(c => {
      if (c.status !== 'pendente' || !c.vencimento) return;
      if (c.vencimento <= fim) { aPagar += Number(c.valor) || 0; contasQtd++; }
    });

    /* 2. entregas */
    const vivos = ['em_andamento', 'planejamento', 'aguardando_cliente'];
    const projetos = (DB.getAll('projetos') || []).filter(p => vivos.includes(p.status));
    const atrasados = projetos.filter(p => p.prazo && p.prazo < hoje);
    const naSemana = projetos.filter(p => p.prazo && p.prazo >= hoje && p.prazo <= fim);

    /* 3. funil */
    const fechados = ['fechado_ganho', 'fechado_perdido', 'executado'];
    const leads = (DB.getAll('leads') || []).filter(l => !fechados.includes(l.status));
    const emJogo = leads.reduce((s, l) => s + (Number(l.valorFechado) || Number(l.valorEstimado) || 0), 0);
    const atrasadoFup = leads.filter(l => l.dataProximaAcao && l.dataProximaAcao < hoje);

    /* 4. validades e renovações */
    let venc30 = 0, renovar = 0, valorRenovar = 0;
    if (typeof Validades !== 'undefined') {
      venc30 = Validades.tudo(30).length;
      const pend = Validades.pendentesDeRenovacao();
      renovar = pend.length;
      valorRenovar = pend.reduce((s, i) => s + (i.valor || 0), 0);
    }

    /* 5. agenda */
    const atividades = (DB.getAll('atividades') || []).filter(a =>
      a.status !== 'concluida' && a.data && a.data >= hoje && a.data <= fim);
    const visitas = (DB.getAll('visitas') || []).filter(v =>
      v.status === 'agendada' && v.data && v.data >= hoje && v.data <= fim);

    return {
      hoje, fim,
      caixa: { aReceber, parcelasQtd, aPagar, contasQtd, atrasadoReceber, saldo: aReceber - aPagar },
      entregas: { atrasados: atrasados.length, naSemana: naSemana.length, total: projetos.length,
                  pior: atrasados.sort((a, b) => (a.prazo || '').localeCompare(b.prazo || ''))[0] || null },
      funil: { abertos: leads.length, emJogo, atrasadoFup: atrasadoFup.length,
               maior: [...leads].sort((a, b) =>
                 (Number(b.valorFechado) || Number(b.valorEstimado) || 0) -
                 (Number(a.valorFechado) || Number(a.valorEstimado) || 0))[0] || null },
      validades: { venc30, renovar, valorRenovar },
      agenda: { atividades: atividades.length, visitas: visitas.length },
    };
  }

  /* ---------- o foco: a única linha que muda o dia ---------- */

  function foco(d) {
    if (d.caixa.atrasadoReceber > 0) {
      return `Foco: cobrar ${_moeda(d.caixa.atrasadoReceber)} que já venceu. Dinheiro atrasado não rende, só envelhece.`;
    }
    if (d.entregas.pior) {
      const dias = Math.abs(Utils.daysUntil(d.entregas.pior.prazo) || 0);
      return `Foco: "${Utils.truncate(d.entregas.pior.titulo || 'serviço', 42)}" está ${dias} dia(s) além do prazo. Renegociar a data vale mais do que correr atrás dela.`;
    }
    if (d.validades.renovar > 0) {
      return `Foco: ${d.validades.renovar} renovação(ões) esperando virar oportunidade${d.validades.valorRenovar ? ', ' + _moeda(d.validades.valorRenovar) : ''}. É venda já combinada com o cliente.`;
    }
    if (d.funil.atrasadoFup > 0) {
      return `Foco: ${d.funil.atrasadoFup} follow-up(s) atrasado(s) no funil. Negócio não se perde num dia, ele para.`;
    }
    if (d.funil.maior) {
      const v = Number(d.funil.maior.valorFechado) || Number(d.funil.maior.valorEstimado) || 0;
      return `Foco: "${Utils.truncate(d.funil.maior.titulo || 'negócio', 42)}" é o maior em jogo${v ? ', ' + _moeda(v) : ''}. Empurrar esse move o mês.`;
    }
    return 'Foco: semana limpa. Bom momento para prospecção, que é o que falta quando o funil esvazia.';
  }

  /* ---------- o texto ---------- */

  function texto() {
    const d = dados();
    const ate = Utils.formatDate(d.fim);
    const linhas = [
      `*Bikows · semana até ${ate}*`,
      `1. Caixa: entra ${_moeda(d.caixa.aReceber)} em ${d.caixa.parcelasQtd} parcela(s), sai ${_moeda(d.caixa.aPagar)} em ${d.caixa.contasQtd} conta(s). Saldo ${_moeda(d.caixa.saldo)}.`
        + (d.caixa.atrasadoReceber ? ` Atrasado a receber: ${_moeda(d.caixa.atrasadoReceber)}.` : ''),
      `2. Entregas: ${d.entregas.total} serviço(s) em andamento, ${d.entregas.naSemana} com prazo nesta semana, ${d.entregas.atrasados} além do prazo.`,
      `3. Funil: ${d.funil.abertos} negócio(s) abertos somando ${_moeda(d.funil.emJogo)}, ${d.funil.atrasadoFup} com follow-up atrasado.`,
      `4. Validades: ${d.validades.venc30} vencendo em 30 dias, ${d.validades.renovar} renovação(ões) a gerar${d.validades.valorRenovar ? ` (${_moeda(d.validades.valorRenovar)})` : ''}.`,
      `5. Agenda: ${d.agenda.atividades} compromisso(s) e ${d.agenda.visitas} visita(s) marcadas.`,
      '',
      foco(d),
    ];
    return linhas.join('\n');
  }

  /* ---------- a janela ---------- */

  function abrir() {
    const t = texto();
    const d = dados();
    Modal.open({
      title: '📆 Resumo da semana',
      size: 'modal-lg',
      body: `
        <div class="text-xs text-muted mb-2">Cinco linhas que cabem numa mensagem. Dê uma lida, ajuste se quiser, e mande para quem precisa saber.</div>
        <textarea class="form-control" id="rsTexto" rows="12"
          style="font-family:'IBM Plex Mono',ui-monospace,monospace;font-size:12.5px;line-height:1.6">${Utils.escHtml(t)}</textarea>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="ResumoSemana.copiar()">📋 Copiar</button>
          <button class="btn btn-secondary" onclick="ResumoSemana.abrirWhatsApp()">💬 Abrir no WhatsApp</button>
          <button class="btn btn-ghost" onclick="ResumoSemana.recarregar()">🔄 Gerar de novo</button>
        </div>
        <div class="text-xs text-muted" style="margin-top:10px">
          O WhatsApp abre com o texto já escrito. Quem aperta enviar é você.
        </div>
        ${d.validades.renovar ? `
        <div class="mt-4" style="border-top:1px solid var(--border);padding-top:12px">
          <div class="text-xs text-muted">${d.validades.renovar} renovação(ões) esperando virar oportunidade no funil.</div>
          <button class="btn btn-sm btn-secondary mt-2" onclick="Modal.close();App.navigate('validades')">Ver validades</button>
        </div>` : ''}
      `,
      saveLabel: null,
      cancelLabel: 'Fechar',
    });
  }

  function recarregar() {
    const el = document.getElementById('rsTexto');
    if (el) { el.value = texto(); Toast.success('Resumo atualizado'); }
  }

  function copiar() {
    const el = document.getElementById('rsTexto');
    if (!el) return;
    el.select();
    let deu = false;
    try { deu = document.execCommand('copy'); } catch (e) { deu = false; }
    if (!deu && navigator.clipboard) {
      navigator.clipboard.writeText(el.value).then(
        () => Toast.success('Resumo copiado'),
        () => Toast.error('Não deu para copiar. Selecione o texto e copie à mão.'));
      return;
    }
    if (deu) Toast.success('Resumo copiado');
    else Toast.error('Não deu para copiar. Selecione o texto e copie à mão.');
  }

  /* Abre o WhatsApp com o texto escrito, sem destinatário fixo: quem
     escolhe para quem vai é você, na própria tela do WhatsApp. */
  function abrirWhatsApp() {
    const el = document.getElementById('rsTexto');
    const t = el ? el.value : texto();
    const url = 'https://wa.me/?text=' + encodeURIComponent(t);
    window.open(url, '_blank', 'noopener');
  }

  return { abrir, texto, dados, foco, copiar, abrirWhatsApp, recarregar, DIAS };
})();
