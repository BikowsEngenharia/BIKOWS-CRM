/* ============================================================
   FAXINA.js — a varredura que arruma o sistema sozinha

   Sistema que roda sozinho junta sujeira: atividade apontando para um
   projeto que não existe mais, proposta que venceu e continua como
   "enviada", negócio ganho que nunca virou serviço, equipamento sem
   periodicidade que por isso nunca avisa vencimento. Nada disso quebra
   o CRM na hora. O estrago aparece no número: a conversão mente, o
   painel de validades perde item, o caixa não fecha.

   REGRA DE OURO DESTE MÓDULO: ele NUNCA apaga nada. Nem registro, nem
   anexo, nem histórico. O que ele faz é:
     • desvincular (tirar um ponteiro quebrado, preservando o registro);
     • corrigir campo derivado (recalcular o que o sistema mesmo gera);
     • APONTAR o que exige decisão sua, sem mexer.

   E ele mostra o que vai fazer antes de fazer. Faxina que mexe sem
   mostrar é como funcionário que joga papel fora sem perguntar: uma
   hora vai o contrato assinado junto.
   ============================================================ */
const Faxina = (() => {

  const CHAVE_ULTIMA = 'crm_faxina_ultima';

  /* gravidade: 'alta' atrapalha número de negócio; 'media' atrapalha
     rotina; 'baixa' é arrumação. */
  const G = { alta: { label: 'Atrapalha o número', cor: '#C42B2B', badge: 'badge-red' },
              media: { label: 'Atrapalha a rotina', cor: '#f59e0b', badge: 'badge-orange' },
              baixa: { label: 'Arrumação', cor: '#64748b', badge: 'badge-gray' } };

  const FECHADOS_LEAD = ['fechado_ganho', 'fechado_perdido', 'executado'];

  function _nome(entidade, id) {
    const r = DB.get(entidade, id);
    if (!r) return '(registro apagado)';
    return r.titulo || r.nome || r.objeto || r.numero || r.tag || r.descricao || id;
  }

  /* ---------- as varreduras ---------- */
  /* Cada uma devolve { chave, gravidade, titulo, porque, itens[], corrigir? }
     onde `itens` é [{id, texto, sub}] e `corrigir` é a função que arruma,
     ausente quando o caso exige decisão humana. */

  function _ponteirosQuebrados() {
    const checagens = [
      { entidade: 'atividades', campo: 'projetoId', alvo: 'projetos' },
      { entidade: 'atividades', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'propostas', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'contratos', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'contratos', campo: 'projetoId', alvo: 'projetos' },
      { entidade: 'projetos', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'projetos', campo: 'propostaId', alvo: 'propostas' },
      { entidade: 'recebiveis', campo: 'projetoId', alvo: 'projetos' },
      { entidade: 'recebiveis', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'leads', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'leads', campo: 'propostaId', alvo: 'propostas' },
      { entidade: 'contatos', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'equipamentos', campo: 'clienteId', alvo: 'clientes' },
      { entidade: 'visitas', campo: 'projetoId', alvo: 'projetos' },
    ];
    const itens = [];
    checagens.forEach(c => {
      (DB.getAll(c.entidade) || []).forEach(r => {
        const v = r[c.campo];
        if (!v) return;
        if (DB.get(c.alvo, v)) return;
        itens.push({
          id: c.entidade + '|' + r.id + '|' + c.campo,
          texto: _nome(c.entidade, r.id),
          sub: `${c.entidade} · campo ${c.campo} aponta para ${c.alvo} que não existe mais`,
          _e: c.entidade, _r: r.id, _c: c.campo,
        });
      });
    });
    return {
      chave: 'ponteiros', gravidade: 'media',
      titulo: 'Vínculos apontando para registro apagado',
      porque: 'O registro some da ficha do cliente e some das somas. Desvincular deixa o registro no lugar e só tira o ponteiro quebrado.',
      itens,
      corrigir: (lista) => {
        lista.forEach(i => DB.update(i._e, i._r, { [i._c]: '' }));
        return lista.length;
      },
      rotuloCorrigir: 'Desvincular',
    };
  }

  function _inspecaoSemPeriodicidade() {
    const itens = (DB.getAll('equipamentos') || [])
      .filter(e => e.status !== 'inativo')
      .filter(e => !(Number(e.periodicidadeMeses) > 0) && !e.proximaInspecao)
      .map(e => ({ id: e.id, texto: e.tag || e.descricao || 'equipamento',
                   sub: 'sem periodicidade e sem próxima inspeção: nunca entra em Validades' }));
    return {
      chave: 'periodicidade', gravidade: 'alta',
      titulo: 'Equipamento que nunca vai avisar vencimento',
      porque: 'Sem periodicidade nem data da próxima inspeção, o equipamento fica fora do painel de validades e a renovação não é lembrada. Cada um desses é receita recorrente que não vai ser cobrada.',
      itens,
    };
  }

  function _propostaVencida() {
    const abertas = ['enviada', 'negociacao'];
    const hoje = Utils.todayStr();
    const itens = (DB.getAll('propostas') || [])
      .filter(p => abertas.includes(p.status) && p.validade && p.validade < hoje)
      .map(p => {
        const d = Utils.daysUntil(p.validade);
        return { id: p.id, texto: (p.numero ? p.numero + ' · ' : '') + (p.titulo || ''),
                 sub: `validade venceu há ${Math.abs(d)} dia(s) e o status continua "${(Utils.PROP_STATUS[p.status] || {}).label || p.status}"` };
      });
    return {
      chave: 'proposta_vencida', gravidade: 'alta',
      titulo: 'Proposta vencida ainda contando como aberta',
      porque: 'Proposta fora da validade inflando o funil faz a previsão de receita mentir. Decidir entre renegociar ou marcar como recusada é escolha sua, por isso a faxina só aponta.',
      itens,
    };
  }

  function _ganhoSemServico() {
    const projetos = DB.getAll('projetos') || [];
    const itens = (DB.getAll('leads') || [])
      .filter(l => l.status === 'fechado_ganho')
      .filter(l => !projetos.some(p => p.leadOrigemId === l.id || (l.projetoId && p.id === l.projetoId)))
      .map(l => ({ id: l.id, texto: l.titulo || 'negócio',
                   sub: 'ganho, mas nenhum serviço foi aberto' }));
    return {
      chave: 'ganho_sem_servico', gravidade: 'alta',
      titulo: 'Negócio ganho que nunca virou serviço',
      porque: 'O dinheiro foi contado como ganho e a execução não existe no sistema. É o furo que faz a conversão não bater com o caixa.',
      itens,
    };
  }

  function _parcelaForaDoTotal() {
    const itens = (DB.getAll('recebiveis') || [])
      .filter(r => Array.isArray(r.parcelas) && r.parcelas.length)
      .map(r => {
        const soma = r.parcelas.reduce((s, p) => s + (Number(p.valor) || 0), 0);
        const total = Number(r.valorTotal) || 0;
        const dif = Math.round((soma - total) * 100) / 100;
        if (Math.abs(dif) < 0.02) return null;
        return { id: r.id, texto: r.descricao || 'recebível',
                 sub: `parcelas somam ${Utils.formatCurrency(soma)} e o total diz ${Utils.formatCurrency(total)} (diferença de ${Utils.formatCurrency(dif)})`,
                 _soma: soma };
      })
      .filter(Boolean);
    return {
      chave: 'parcela_total', gravidade: 'alta',
      titulo: 'Recebível com parcelas que não fecham com o total',
      porque: 'O painel financeiro usa os dois números em lugares diferentes, então a mesma venda aparece com dois valores. Corrigir aqui ajusta o total para a soma das parcelas, que é o que realmente vai ser cobrado.',
      itens,
      corrigir: (lista) => {
        lista.forEach(i => DB.update('recebiveis', i.id, { valorTotal: i._soma }));
        return lista.length;
      },
      rotuloCorrigir: 'Ajustar total pela soma',
    };
  }

  function _visitaConcluidaComTarefaAberta() {
    const atividades = DB.getAll('atividades') || [];
    const itens = (DB.getAll('visitas') || [])
      .filter(v => v.status === 'realizada' && v.atividadeId)
      .map(v => {
        const a = atividades.find(x => x.id === v.atividadeId);
        if (!a || a.status === 'concluida') return null;
        return { id: v.id, texto: (v.numero ? v.numero + ' · ' : '') + (v.objetivo || 'visita'),
                 sub: 'visita realizada, mas a tarefa dela continua pendente na agenda',
                 _atv: a.id };
      })
      .filter(Boolean);
    return {
      chave: 'visita_tarefa', gravidade: 'media',
      titulo: 'Visita realizada com tarefa aberta na agenda',
      porque: 'A tarefa fica aparecendo como atrasada para sempre e o contador do sino nunca zera. Concluir a tarefa não apaga nada: o histórico continua lá.',
      itens,
      corrigir: (lista) => {
        lista.forEach(i => DB.update('atividades', i._atv, { status: 'concluida', concluidaEm: Utils.todayStr() }));
        return lista.length;
      },
      rotuloCorrigir: 'Concluir as tarefas',
    };
  }

  function _clienteDuplicado() {
    const porDoc = {};
    (DB.getAll('clientes') || []).forEach(c => {
      const doc = String(c.cnpj || '').replace(/\D/g, '');
      if (doc.length < 11) return;
      (porDoc[doc] = porDoc[doc] || []).push(c);
    });
    const itens = Object.entries(porDoc)
      .filter(([, l]) => l.length > 1)
      .map(([doc, l]) => ({ id: doc, texto: l.map(c => c.nome).join('  ·  '),
                            sub: `${l.length} cadastros com o mesmo CNPJ ${doc}` }));
    return {
      chave: 'cliente_duplicado', gravidade: 'media',
      titulo: 'Mesmo cliente cadastrado mais de uma vez',
      porque: 'Histórico, proposta e contrato ficam divididos entre dois cadastros, e a ficha do cliente nunca mostra a conta inteira. Juntar os dois é decisão sua, porque escolhe qual cadastro fica.',
      itens,
    };
  }

  function _contatoSemCanal() {
    const itens = (DB.getAll('contatos') || [])
      .filter(c => !c.telefone && !c.celular && !c.email)
      .map(c => ({ id: c.id, texto: c.nome || 'contato',
                   sub: 'sem telefone e sem e-mail: não dá para falar com essa pessoa' }));
    return {
      chave: 'contato_sem_canal', gravidade: 'baixa',
      titulo: 'Contato sem telefone nem e-mail',
      porque: 'É um nome que não serve para nada no dia da cobrança ou do follow-up.',
      itens,
    };
  }

  function _servicoSemArt() {
    const itens = (DB.getAll('projetos') || [])
      .filter(p => ['em_andamento', 'concluido'].includes(p.status))
      .filter(p => !(p.art && p.art.numero))
      .map(p => ({ id: p.id, texto: p.titulo || 'serviço',
                   sub: `status "${p.status}" sem número de ART registrado` }));
    return {
      chave: 'sem_art', gravidade: 'alta',
      titulo: 'Serviço em andamento ou concluído sem ART',
      porque: 'ART é obrigação legal do responsável técnico, não detalhe de cadastro. Sem ela o serviço não está regular, e isso não é algo que um sistema deva resolver sozinho.',
      itens,
    };
  }

  const VARREDURAS = [
    _ganhoSemServico, _propostaVencida, _inspecaoSemPeriodicidade, _parcelaForaDoTotal,
    _servicoSemArt, _ponteirosQuebrados, _visitaConcluidaComTarefaAberta,
    _clienteDuplicado, _contatoSemCanal,
  ];

  /* ---------- a varredura inteira ---------- */

  function varrer() {
    const achados = [];
    VARREDURAS.forEach(fn => {
      let r = null;
      try { r = fn(); } catch (e) { return; }
      if (r && r.itens && r.itens.length) achados.push(r);
    });
    const ordem = { alta: 0, media: 1, baixa: 2 };
    return achados.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade] || b.itens.length - a.itens.length);
  }

  function resumo() {
    const a = varrer();
    return {
      grupos: a.length,
      itens: a.reduce((s, g) => s + g.itens.length, 0),
      alta: a.filter(g => g.gravidade === 'alta').reduce((s, g) => s + g.itens.length, 0),
      corrigiveis: a.filter(g => g.corrigir).reduce((s, g) => s + g.itens.length, 0),
    };
  }

  /* Aviso uma vez por dia, na primeira abertura. Não arruma nada sozinho:
     só conta o que está sujo e deixa o caminho a um clique. */
  function avisarSeHoraDeLimpar() {
    const hoje = Utils.todayStr();
    if (localStorage.getItem(CHAVE_ULTIMA) === hoje) return;
    localStorage.setItem(CHAVE_ULTIMA, hoje);
    setTimeout(() => {
      const r = resumo();
      if (!r.alta) return;
      Toast.show(`🧹 A faxina encontrou ${r.alta} ponto(s) que atrapalham o número do mês. `
        + 'Abra Configurações › Faxina do sistema para ver.', 'warning', 8000);
    }, 2600);
  }

  /* ---------- correção ---------- */

  function corrigirGrupo(chave) {
    const g = varrer().find(x => x.chave === chave);
    if (!g || !g.corrigir) { Toast.error('Este ponto precisa da sua decisão, não dá para arrumar sozinho.'); return; }
    Confirm.show('Arrumar ' + g.itens.length + ' item(ns)',
      `${g.rotuloCorrigir}: ${g.titulo.toLowerCase()}. Nada é apagado, só ${g.rotuloCorrigir.toLowerCase()}. Confirma?`,
      () => {
        let n = 0;
        try { n = g.corrigir(g.itens); } catch (e) { Toast.error('Não deu para arrumar: ' + e.message); return; }
        Toast.success(`${n} item(ns) arrumado(s)`);
        if (typeof App !== 'undefined') App.updateNotifBadge();
        render();
      });
  }

  function corrigirTudoSeguro() {
    const grupos = varrer().filter(g => g.corrigir);
    const total = grupos.reduce((s, g) => s + g.itens.length, 0);
    if (!total) { Toast.success('Nada para arrumar automaticamente: o que sobrou precisa da sua decisão.'); return; }
    Confirm.show('Arrumar o que dá para arrumar sozinho',
      `São ${total} item(ns) em ${grupos.length} ponto(s): desvincular ponteiro quebrado, concluir tarefa de visita já realizada e acertar total de recebível pela soma das parcelas. Nenhum registro é apagado. Confirma?`,
      () => {
        let n = 0;
        grupos.forEach(g => { try { n += g.corrigir(g.itens) || 0; } catch (e) { /* segue */ } });
        Toast.success(`${n} item(ns) arrumado(s). O resto precisa da sua decisão.`);
        if (typeof App !== 'undefined') App.updateNotifBadge();
        render();
      });
  }

  /* ---------- tela ---------- */

  function render() {
    const achados = varrer();
    const r = resumo();

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Faxina do sistema</h2>
        <div class="sec-actions">
          <button class="btn btn-secondary" onclick="Faxina.render()">🔄 Varrer de novo</button>
          ${r.corrigiveis ? `<button class="btn btn-primary" onclick="Faxina.corrigirTudoSeguro()">🧹 Arrumar o que dá (${r.corrigiveis})</button>` : ''}
        </div>
      </div>

      ${!achados.length ? `
        <div class="card"><div class="empty-state">
          <div class="empty-icon">✨</div>
          <div class="empty-title">Nada sujo por aqui</div>
          <div class="empty-sub">Nenhum vínculo quebrado, nenhuma proposta vencida contando como aberta, nenhum negócio ganho sem serviço. A varredura olha nove pontos e todos passaram.</div>
        </div></div>` : `

      <div class="card mb-4" style="border-left:4px solid ${r.alta ? 'var(--danger)' : 'var(--warning)'}">
        <div class="card-body" style="padding:12px 16px">
          <div class="font-bold text-sm mb-1">${r.itens} ponto(s) a arrumar, em ${r.grupos} tipo(s)</div>
          <div class="text-xs text-muted">
            ${r.alta ? `<strong>${r.alta}</strong> atrapalham o número do mês. ` : ''}
            Esta varredura <strong>nunca apaga nada</strong>: ela desvincula, acerta campo que o próprio sistema calcula, e aponta o que depende de decisão sua.
          </div>
        </div>
      </div>

      ${achados.map(g => {
        const gr = G[g.gravidade];
        return `
        <div class="card mb-4">
          <div class="card-header">
            <div style="min-width:0">
              <div class="font-bold text-sm">${Utils.escHtml(g.titulo)} <span class="badge ${gr.badge}">${gr.label}</span></div>
              <div class="text-xs text-muted" style="margin-top:3px;max-width:760px">${Utils.escHtml(g.porque)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
              <span class="text-sm text-muted">${g.itens.length}</span>
              ${g.corrigir
                ? `<button class="btn btn-sm btn-primary" onclick="Faxina.corrigirGrupo('${g.chave}')">${Utils.escHtml(g.rotuloCorrigir)}</button>`
                : `<span class="badge badge-gray" title="Este ponto muda decisão de negócio, então o sistema não mexe sozinho">decisão sua</span>`}
            </div>
          </div>
          <div class="card-body" style="padding:0">
            <table class="tbl">
              <tbody>
                ${g.itens.slice(0, 12).map(i => `
                  <tr>
                    <td><div class="font-bold text-sm">${Utils.escHtml(Utils.truncate(i.texto, 70))}</div>
                        <div class="text-xs text-muted">${Utils.escHtml(i.sub)}</div></td>
                  </tr>`).join('')}
                ${g.itens.length > 12 ? `<tr><td class="text-xs text-muted">e mais ${g.itens.length - 12} item(ns)</td></tr>` : ''}
              </tbody>
            </table>
          </div>
        </div>`;
      }).join('')}
      `}
    `;
  }

  function addNew() { render(); }

  return {
    render, varrer, resumo, corrigirGrupo, corrigirTudoSeguro, avisarSeHoraDeLimpar, addNew,
    CHAVE_ULTIMA, GRAVIDADES: G,
  };
})();
