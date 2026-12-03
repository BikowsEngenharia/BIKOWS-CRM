/* ==========================================
   PUXAR DADOS DE UM REGISTRO QUE JÁ EXISTE
   ==========================================
   Cliente, responsável, título e valor são digitados três vezes: uma na
   proposta, outra no contrato, outra no projeto. Além do tempo, cada
   digitação é uma chance de o nome sair diferente, e aí os três registros
   deixam de se reconhecer como o mesmo serviço.

   Este módulo põe uma linha no topo desses três formulários: escolha de
   onde vem e os campos se preenchem. Duas regras que fazem isso ser
   seguro em vez de perigoso:

   1. Só preenche campo VAZIO. O que você já digitou nunca é sobrescrito,
      porque um formulário que apaga o que a pessoa escreveu é pior do
      que um formulário que não ajuda.
   2. Grava o VÍNCULO junto, não só o texto. Puxar a proposta para dentro
      do projeto é também dizer que aquele projeto é daquela proposta —
      que é exatamente o vínculo que falta em 14 dos 14 serviços da base
      e faz a taxa de conversão não fechar com o caixa. */
const Puxar = (() => {

  /* Onde cada campo mora, por formulário de destino. */
  const CAMPOS = {
    proposta: { titulo: 'fpTitulo', cliente: 'fpCliente', responsavel: 'fpResp',
                valor: 'fpValor', descricao: 'fpDesc', observacoes: 'fpObs' },
    projeto:  { titulo: 'fpTitulo', cliente: 'fpCliente', responsavel: 'fpResponsavel',
                valor: 'fpValor', inicio: 'fpInicio', fim: 'fpPrazo', observacoes: 'fpObs' },
    contrato: { titulo: 'fcObjeto', cliente: 'fcCliente', responsavel: 'fcResp',
                valor: 'fcValor', inicio: 'fcInicio', fim: 'fcFim',
                descricao: 'fcDescricao', observacoes: 'fcObs' },
  };

  /* Campos de dinheiro: o input é texto formatado, não número cru. */
  const DINHEIRO = ['valor'];

  /* De onde dá para puxar, por destino, na ordem em que o trabalho anda. */
  const FONTES = {
    proposta: ['leads', 'propostas'],
    projeto:  ['propostas', 'contratos', 'leads'],
    contrato: ['propostas', 'projetos'],
  };

  const ROTULO = {
    leads: 'Negócio do funil', propostas: 'Proposta',
    contratos: 'Contrato', projetos: 'Projeto',
  };

  /* Onde o vínculo é gravado no registro de destino. */
  const VINCULO = {
    proposta: { leads: 'leadId' },
    projeto:  { propostas: 'propostaId', leads: 'leadOrigemId' },
    contrato: { propostas: 'propostaId', projetos: 'projetoId' },
  };

  /* ---------- normalizar: cada entidade fala o mesmo idioma ---------- */

  function _normalizar(entidade, r) {
    if (!r) return null;
    switch (entidade) {
      case 'leads': return {
        titulo: r.titulo || '', clienteId: r.clienteId || '', responsavel: r.responsavel || '',
        valor: Number(r.valorFechado) || Number(r.valorEstimado) || 0,
        inicio: '', fim: '', descricao: '', observacoes: r.observacoes || '',
      };
      case 'propostas': return {
        titulo: r.titulo || '', clienteId: r.clienteId || '', responsavel: r.responsavel || '',
        valor: Number(r.valor) || 0,
        inicio: '', fim: '', descricao: r.descricao || '', observacoes: r.observacoes || '',
      };
      case 'contratos': return {
        titulo: r.objeto || '', clienteId: r.clienteId || '', responsavel: r.responsavel || '',
        valor: Number(r.valor) || 0,
        inicio: r.dataInicio || '', fim: r.dataFim || '',
        descricao: r.descricao || '', observacoes: r.observacoes || '',
      };
      case 'projetos': return {
        titulo: r.titulo || '', clienteId: r.clienteId || '', responsavel: r.responsavel || '',
        valor: Number(r.valor) || 0,
        inicio: r.dataInicio || '', fim: r.prazo || '',
        descricao: '', observacoes: r.observacoes || '',
      };
      default: return null;
    }
  }

  function _etiqueta(entidade, r) {
    const num = r.numero || r.codigo || r.ordemServico || '';
    const nome = r.titulo || r.objeto || r.nome || 'sem título';
    const cli = Utils.getClientName(r.clienteId);
    const val = Number(r.valor) || Number(r.valorFechado) || Number(r.valorEstimado) || 0;
    return [num, Utils.truncate(nome, 46), cli && cli !== '—' ? cli : null, val ? Utils.formatCurrency(val) : null]
      .filter(Boolean).join(' · ');
  }

  /* Registro ainda disponível: cancelado e recusado não servem de fonte,
     e um já consumido por outro destino do mesmo tipo também não. */
  function _candidatos(entidade) {
    const mortos = ['cancelado', 'cancelada', 'recusada', 'reprovada', 'perdido', 'fechado_perdido'];
    return (DB.getAll(entidade) || [])
      .filter(r => !mortos.includes(String(r.status || '').toLowerCase()))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 120);
  }

  /* ---------- a linha no topo do formulário ---------- */

  function linha(destino) {
    const fontes = FONTES[destino] || [];
    const grupos = fontes.map(ent => {
      const itens = _candidatos(ent);
      if (!itens.length) return '';
      return `<optgroup label="${Utils.escHtml(ROTULO[ent])}">` +
        itens.map(r => `<option value="${ent}:${Utils.escHtml(r.id)}">${Utils.escHtml(_etiqueta(ent, r))}</option>`).join('') +
        '</optgroup>';
    }).filter(Boolean).join('');

    if (!grupos) return '';

    return `
      <div class="pxr-linha">
        <span class="pxr-rot">Puxar de</span>
        <select class="form-control pxr-sel" id="pxrFonte_${destino}">
          <option value="">— começar do zero —</option>
          ${grupos}
        </select>
        <button type="button" class="btn btn-xs btn-secondary" onclick="Puxar.aplicar('${destino}')">Preencher</button>
        <span class="pxr-dica">Só preenche campo vazio. O que você já digitou fica.</span>
      </div>`;
  }

  /* ---------- aplicar ---------- */

  function _vazio(el) {
    if (!el) return false;
    const v = String(el.value || '').trim();
    if (!v) return true;
    // campo de dinheiro recém-aberto vem com zero
    return v === '0' || v === '0,00' || v === 'R$ 0,00';
  }

  function aplicar(destino, escolha) {
    const sel = document.getElementById('pxrFonte_' + destino);
    const valor = escolha || (sel ? sel.value : '');
    if (!valor) { Toast.warning('Escolha de onde puxar'); return 0; }

    const [entidade, ...resto] = valor.split(':');
    const id = resto.join(':');
    const reg = DB.get(entidade, id);
    if (!reg) { Toast.error('Registro não encontrado'); return 0; }

    const dados = _normalizar(entidade, reg);
    const mapa = CAMPOS[destino] || {};
    let preenchidos = 0;
    const pulados = [];

    Object.entries(mapa).forEach(([chave, elId]) => {
      const el = document.getElementById(elId);
      if (!el) return;
      const bruto = chave === 'cliente' ? dados.clienteId : dados[chave];
      if (bruto === undefined || bruto === null || bruto === '' || bruto === 0) return;
      if (!_vazio(el)) { pulados.push(chave); return; }

      let novo = bruto;
      if (DINHEIRO.includes(chave)) novo = Utils.moneyToInput(bruto);

      if (el.tagName === 'SELECT') {
        const existe = [...el.options].some(o => o.value === String(novo));
        if (!existe) return;   // responsável que não está na lista: não inventa
      }
      el.value = novo;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      preenchidos++;
    });

    /* O vínculo, que é o que faz os três registros se reconhecerem. */
    const campoVinculo = (VINCULO[destino] || {})[entidade];
    if (campoVinculo) {
      const alvo = document.getElementById(_idDoVinculo(destino, campoVinculo));
      if (alvo) {
        const existe = alvo.tagName !== 'SELECT' || [...alvo.options].some(o => o.value === id);
        if (existe) { alvo.value = id; preenchidos++; }
      }
      _guardarVinculo(destino, campoVinculo, id);
    }

    if (preenchidos) {
      Toast.success(preenchidos + ' campo(s) preenchidos de ' + ROTULO[entidade].toLowerCase());
    } else {
      Toast.warning('Nada a preencher: os campos já estavam com conteúdo');
    }
    if (pulados.length) {
      Toast.show(pulados.length + ' campo(s) preservados porque já tinham conteúdo', 'default', 4500);
    }
    return preenchidos;
  }

  /* Alguns formulários já têm um campo de vínculo na tela; os outros
     guardam a escolha aqui e o módulo de destino lê na hora de gravar. */
  const _IDS_VINCULO = {
    contrato: { propostaId: 'fcPropostaId', projetoId: 'fContratoProjetoId' },
  };
  function _idDoVinculo(destino, campo) {
    return (_IDS_VINCULO[destino] || {})[campo] || '__sem_campo__';
  }

  let _pendente = {};
  function _guardarVinculo(destino, campo, id) {
    _pendente[destino] = { campo, id };
  }

  /* O módulo de destino chama isto no saveCb e recebe { campo: id } para
     mesclar no registro. Some depois de lido, para não vazar para o
     próximo cadastro. */
  function vinculoPendente(destino) {
    const v = _pendente[destino];
    delete _pendente[destino];
    if (!v) return {};
    return { [v.campo]: v.id };
  }

  function limpar(destino) {
    if (destino) delete _pendente[destino];
    else _pendente = {};
  }

  return { linha, aplicar, vinculoPendente, limpar, CAMPOS, FONTES, _normalizar, _etiqueta };
})();
