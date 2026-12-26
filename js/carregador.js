/* ============================================================
   CARREGADOR.js — o módulo só entra quando a tela abre

   O index.html mandava o navegador baixar e executar 47 arquivos antes
   de desenhar a primeira tela. No escritório isso não aparece; no
   celular, em 4G, é a diferença entre abrir o CRM na obra e desistir.

   Aqui ficam de fora da carga inicial só os módulos que NENHUM outro
   chama. Essa é a regra, e ela não é estética: se a tela A chamasse a
   tela B que não foi carregada, o botão simplesmente não funcionaria, e
   o erro apareceria na frente do cliente. Por isso módulos como
   Propostas, Pipeline e Financeiro continuam na carga inicial, mesmo
   sendo grandes: meia dúzia de telas chama cada um deles.

   A única exceção é Orcamento, que tem um chamador conhecido
   (ProjetoFinanceiro.abrirCalculadora). Lá o chamador pede o módulo
   antes de usar, pelo mesmo `garantir()`.

   O nome do módulo é um `const` de topo de script, que NÃO vira
   propriedade de window. Por isso a conferência é por eval indireto, do
   mesmo jeito que o `onclick` do HTML enxerga esses módulos.
   ============================================================ */
const Carregador = (() => {

  /* nome do módulo → arquivo. Mexeu no arquivo, suba a versão aqui
     também, senão o navegador serve a cópia velha do cache. */
  const SOB_DEMANDA = {
    Agenda:     'js/modules/agenda.js?v=20261226b',
    Capacidade: 'js/modules/capacidade.js?v=20261226b',
    Marketing:  'js/modules/marketing.js?v=20261226b',
    Metas:      'js/modules/metas.js?v=20261226b',
    Orcamento:  'js/modules/orcamento.js?v=20261226b',
    Plano:      'js/modules/plano.js?v=20261226b',
    Prospeccao: 'js/modules/prospeccao.js?v=20261226b',
    Relatorios: 'js/modules/relatorios.js?v=20261226b',
    Trafego:    'js/modules/trafego.js?v=20261226b',
    Timesheet:  'js/modules/timesheet.js?v=20261226b',
  };

  const _emVoo = {};        // nome → Promise, para dois cliques não baixarem duas vezes
  const _falhou = {};       // nome → true, para a mensagem sair uma vez só

  /* Enxerga `const X = (() => ...)()` de topo de script, que não existe
     em window. eval indireto roda no escopo global, que é onde o const
     mora. */
  function _global(nome) {
    try { return (0, eval)(nome); } catch (e) { return undefined; }
  }

  function carregado(nome) {
    return _global(nome) !== undefined;
  }

  function sobDemanda(nome) {
    return Object.prototype.hasOwnProperty.call(SOB_DEMANDA, nome);
  }

  /* Devolve o módulo pronto para uso, ou undefined se ainda não entrou. */
  function modulo(nome) {
    return _global(nome);
  }

  /* Garante que um módulo (ou vários) esteja carregado. Sempre devolve
     Promise, inclusive quando não há nada a fazer, para quem chama não
     precisar saber se o módulo é sob demanda ou não. */
  function garantir(nomes) {
    const lista = Array.isArray(nomes) ? nomes : [nomes];
    return Promise.all(lista.map(_um)).then(() => true);
  }

  function _um(nome) {
    if (!nome || carregado(nome) || !sobDemanda(nome)) return Promise.resolve(true);
    if (_emVoo[nome]) return _emVoo[nome];

    _emVoo[nome] = new Promise((pronto, erro) => {
      const el = document.createElement('script');
      el.src = SOB_DEMANDA[nome];
      el.async = false;
      el.onload = () => {
        if (!carregado(nome)) { erro(new Error('arquivo de ' + nome + ' carregou mas o módulo não apareceu')); return; }
        pronto(true);
      };
      el.onerror = () => {
        delete _emVoo[nome];      // deixa tentar de novo numa próxima navegação
        erro(new Error('não foi possível baixar ' + nome));
      };
      document.body.appendChild(el);
    });
    return _emVoo[nome];
  }

  /* Aviso de rede, dito em português de gente. Uma vez por módulo, para
     não encher a tela de toast quando a conexão está ruim. */
  function avisarFalha(nome) {
    if (_falhou[nome]) return;
    _falhou[nome] = true;
    if (typeof Toast !== 'undefined') {
      Toast.error('Esta tela não carregou. Verifique a conexão e tente abrir de novo.', 6000);
    }
  }

  /* Tela de espera enquanto o arquivo desce, para o clique não parecer
     perdido numa conexão lenta. */
  function aguardando(titulo) {
    return `
      <div class="empty-state" style="padding:48px 20px">
        <div class="empty-icon"></div>
        <div class="empty-title">Abrindo ${typeof Utils !== 'undefined' ? Utils.escHtml(titulo || 'a tela') : (titulo || 'a tela')}</div>
        <div class="empty-sub">Esta parte do sistema é carregada só quando você entra nela, para o CRM abrir rápido no celular.</div>
      </div>`;
  }

  return { garantir, carregado, sobDemanda, modulo, avisarFalha, aguardando, SOB_DEMANDA };
})();
