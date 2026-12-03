/* ==========================================
   CONTATOS — Gestão de pessoas / decisores
   ========================================== */
const Contatos = (() => {

  let _search = '';
  let _filtro = { clienteId: '', frieza: '' };   // frieza: '' | 'frios' | 'nunca'
  let _vista = localStorage.getItem('crm_contatos_vista') || 'cartoes';  // 'cartoes' | 'tabela'

  const DIAS_FRIO = 90;

  /* ====================================================
     ULTIMO CONTATO
     ====================================================
     A pergunta que a tela de contatos tem de responder nao e "quem existe",
     e sim "com quem eu nao falo ha tempo demais". Nao existe campo gravado
     para isso, e inventar um significaria alguem ter de mante-lo em dia.
     Entao ele e deduzido do que o sistema ja registra: a atividade concluida
     ligada aquela pessoa, e, na falta dela, a ultima atividade concluida com
     a empresa dela. Deduzido e aproximado, mas e verdade: nenhuma data aqui
     foi digitada duas vezes. */
  function ultimoContato(c) {
    if (!c) return null;
    const ativ = DB.getAll('atividades') || [];
    const concluidas = ativ.filter(a => a.status === 'concluida' && a.data);
    const dela = concluidas.filter(a => a.contatoId === c.id);
    const fonte = dela.length ? dela
      : (c.clienteId ? concluidas.filter(a => a.clienteId === c.clienteId) : []);
    if (!fonte.length) return null;
    const ultima = fonte.reduce((m, a) => (a.data > (m.data || '') ? a : m), fonte[0]);
    return {
      data: ultima.data,
      dias: -(Utils.daysUntil(ultima.data) ?? 0),
      titulo: ultima.titulo || '',
      direto: dela.length > 0,
    };
  }

  function _corDoTempo(u) {
    if (!u) return { cor: 'var(--text-muted)', texto: 'nunca registrado' };
    if (u.dias <= 30) return { cor: 'var(--ok-txt, #15803d)', texto: 'há ' + u.dias + ' dia(s)' };
    if (u.dias <= DIAS_FRIO) return { cor: '#d97706', texto: 'há ' + u.dias + ' dia(s)' };
    return { cor: '#C42B2B', texto: 'há ' + u.dias + ' dia(s)' };
  }

  function _lista() {
    let list = DB.getAll('contatos') || [];
    if (_search) {
      const s = _search.toLowerCase();
      list = list.filter(c =>
        (c.nome || '').toLowerCase().includes(s) ||
        (c.email || '').toLowerCase().includes(s) ||
        (c.cargo || '').toLowerCase().includes(s) ||
        (c.telefone || '').replace(/\D/g, '').includes(s.replace(/\D/g, '') || '\u0000') ||
        Utils.getClientName(c.clienteId).toLowerCase().includes(s));
    }
    if (_filtro.clienteId) list = list.filter(c => c.clienteId === _filtro.clienteId);
    if (_filtro.frieza === 'nunca') list = list.filter(c => !ultimoContato(c));
    if (_filtro.frieza === 'frios') list = list.filter(c => {
      const u = ultimoContato(c);
      return !u || u.dias > DIAS_FRIO;
    });
    return list.sort((a, b) => {
      const ua = ultimoContato(a), ub = ultimoContato(b);
      const da = ua ? ua.dias : 99999, db = ub ? ub.dias : 99999;
      if (da !== db) return db - da;             // mais frio primeiro
      return (a.nome || '').localeCompare(b.nome || '');
    });
  }

  function render() {
    const contatos = DB.getAll('contatos') || [];
    const clientes = DB.getAll('clientes') || [];
    const list = _lista();

    const frios = contatos.filter(c => { const u = ultimoContato(c); return !u || u.dias > DIAS_FRIO; }).length;
    const nunca = contatos.filter(c => !ultimoContato(c)).length;
    const empresas = new Set(contatos.map(c => c.clienteId).filter(Boolean)).size;

    const kpi = (val, rot, acao, cor) => `
      <div class="stat-box" ${acao ? `style="cursor:pointer${cor ? ';--kc:' + cor : ''}" onclick="${acao}"` : ''}>
        <div class="stat-val" ${cor ? `style="color:${cor}"` : ''}>${val}</div>
        <div class="stat-lbl">${rot}</div>
      </div>`;

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Contatos</h2>
        <div class="sec-actions">
          <button class="btn btn-secondary" onclick="Contatos.setVista('${_vista === 'cartoes' ? 'tabela' : 'cartoes'}')">
            ${_vista === 'cartoes' ? '\u2630 Tabela' : '\u25A6 Cart\u00f5es'}
          </button>
          <button class="btn btn-secondary" onclick="Contatos.colarLista()" title="Cole uma lista pronta e o sistema separa os campos">\u{1F4CB} Colar lista</button>
          <button class="btn btn-primary" onclick="Contatos.openForm()">+ Novo Contato</button>
        </div>
      </div>

      <div class="stats-row mb-4">
        ${kpi(contatos.length, 'Pessoas cadastradas', "Contatos.setFiltro('frieza','')")}
        ${kpi(empresas, 'Empresas com contato')}
        ${kpi(frios, 'Sem falar há mais de ' + DIAS_FRIO + ' dias', "Contatos.setFiltro('frieza','frios')", frios ? '#C42B2B' : null)}
        ${kpi(nunca, 'Sem nenhum registro', "Contatos.setFiltro('frieza','nunca')", nunca ? '#d97706' : null)}
      </div>

      <div class="card">
        <div class="card-header">
          <input class="form-control" style="max-width:240px" placeholder="Nome, empresa, cargo ou telefone..." value="${Utils.escHtml(_search)}"
            oninput="Contatos.setSearch(this.value)">
          <select class="filter-select" onchange="Contatos.setFiltro('clienteId',this.value)">
            <option value="">Todas as empresas</option>
            ${clientes.map(cl => `<option value="${cl.id}" ${_filtro.clienteId === cl.id ? 'selected' : ''}>${Utils.escHtml(cl.nome)}</option>`).join('')}
          </select>
          <select class="filter-select" onchange="Contatos.setFiltro('frieza',this.value)">
            <option value="" ${_filtro.frieza === '' ? 'selected' : ''}>Todos</option>
            <option value="frios" ${_filtro.frieza === 'frios' ? 'selected' : ''}>Frios (${DIAS_FRIO}+ dias)</option>
            <option value="nunca" ${_filtro.frieza === 'nunca' ? 'selected' : ''}>Sem registro</option>
          </select>
          <span class="text-sm text-muted">${list.length} de ${contatos.length}</span>
        </div>
        ${list.length === 0 ? _vazio(contatos.length) : (_vista === 'cartoes' ? _cartoes(list) : _tabela(list))}
      </div>
    `;
  }

  function _vazio(total) {
    if (total === 0) {
      return `<div class="empty-state"><div class="empty-icon">\u{1F464}</div>
        <div class="empty-title">Nenhum contato cadastrado</div>
        <div class="empty-sub">Tem a lista pronta num e-mail ou planilha? Cole de uma vez.</div>
        <div class="mt-4" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="Contatos.colarLista()">\u{1F4CB} Colar lista</button>
          <button class="btn btn-secondary" onclick="Contatos.openForm()">+ Cadastrar um por um</button>
        </div></div>`;
    }
    return `<div class="empty-state"><div class="empty-icon">\u{1F50D}</div>
      <div class="empty-title">Nenhum contato com esse filtro</div>
      <button class="btn btn-secondary mt-4" onclick="Contatos.limparFiltros()">Limpar filtros</button></div>`;
  }

  function _cartoes(list) {
    return `<div class="ctt-grade">${list.map(c => {
      const u = ultimoContato(c);
      const tempo = _corDoTempo(u);
      const empresa = Utils.getClientName(c.clienteId);
      const tel = (c.telefone || '').trim();
      const inicial = Utils.escHtml((c.nome || '?').trim().charAt(0).toUpperCase());
      return `<div class="ctt-card">
        <div class="ctt-topo">
          <div class="ctt-ini">${inicial}</div>
          <div class="ctt-id">
            <div class="ctt-nome">${Utils.escHtml(c.nome || '—')}${c.principal ? ' <span class="badge badge-green" style="font-size:9px;vertical-align:middle">principal</span>' : ''}</div>
            <div class="ctt-cargo">${Utils.escHtml(c.cargo || 'cargo não informado')}</div>
            <div class="ctt-emp">${empresa && empresa !== '—' ? '\u{1F3E2} ' + Utils.escHtml(empresa) : '<span class="text-muted">sem empresa</span>'}</div>
          </div>
        </div>
        <div class="ctt-tempo" style="color:${tempo.cor}">
          \u{1F550} Último contato: <b>${tempo.texto}</b>${u && !u.direto ? ' <span class="text-xs text-muted">(pela empresa)</span>' : ''}
          ${u && u.titulo ? `<div class="ctt-ult" title="${Utils.escHtml(u.titulo)}">${Utils.escHtml(Utils.truncate(u.titulo, 42))}</div>` : ''}
        </div>
        <div class="ctt-acoes">
          ${tel ? `<button class="btn btn-xs" style="background:#25D366;border-color:#25D366;color:#fff" onclick="Contatos.zap('${Utils.escJs(c.id)}')" title="${Utils.escHtml(tel)}">\u{1F4AC} WhatsApp</button>` : ''}
          ${c.email ? `<a class="btn btn-xs btn-secondary" href="mailto:${Utils.escHtml(c.email)}" title="${Utils.escHtml(c.email)}">\u2709 E-mail</a>` : ''}
          <button class="btn btn-xs btn-secondary" onclick="Contatos.registrarContato('${Utils.escJs(c.id)}')">\u{1F4DD} Registrar</button>
          <button class="btn btn-xs btn-ghost" onclick="Contatos.openForm('${Utils.escJs(c.id)}')">\u270F</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  function _tabela(list) {
    return `<div class="table-wrap">
      <table class="tbl">
        <thead><tr><th>Nome</th><th>Empresa</th><th>Cargo</th><th>Último contato</th><th>E-mail</th><th>Telefone</th><th>Ações</th></tr></thead>
        <tbody>
          ${list.map(c => {
            const u = ultimoContato(c);
            const tempo = _corDoTempo(u);
            return `<tr>
              <td><div class="font-bold">${Utils.escHtml(c.nome || '—')}</div>${c.principal ? '<span class="badge badge-green text-xs">principal</span>' : ''}</td>
              <td class="text-sm">${Utils.escHtml(Utils.getClientName(c.clienteId))}</td>
              <td class="text-sm text-muted">${Utils.escHtml(c.cargo || '—')}</td>
              <td class="text-sm" style="color:${tempo.cor};font-weight:600">${tempo.texto}</td>
              <td class="text-sm">${c.email ? `<a href="mailto:${Utils.escHtml(c.email)}" style="color:var(--primary)">${Utils.escHtml(Utils.truncate(c.email, 26))}</a>` : '—'}</td>
              <td class="text-sm">${c.telefone ? Utils.escHtml(c.telefone) : '—'}</td>
              <td><div class="tbl-actions">
                ${c.telefone ? `<button class="btn btn-xs" style="background:#25D366;border-color:#25D366;color:#fff" onclick="Contatos.zap('${Utils.escJs(c.id)}')">\u{1F4AC}</button>` : ''}
                <button class="btn btn-xs btn-secondary" onclick="Contatos.registrarContato('${Utils.escJs(c.id)}')" title="Registrar conversa">\u{1F4DD}</button>
                <button class="btn btn-xs btn-secondary" onclick="Contatos.openForm('${Utils.escJs(c.id)}')">\u270F</button>
                <button class="btn btn-xs btn-danger" onclick="Contatos.deleteContato('${Utils.escJs(c.id)}')">\u{1F5D1}</button>
              </div></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
  }

  /* ---------- ações ---------- */

  function zap(id) {
    const c = DB.get('contatos', id);
    if (!c || !c.telefone) { Toast.error('Esse contato não tem telefone'); return; }
    Utils.openWhatsApp(c.telefone);
  }

  /* Registrar a conversa é o que alimenta "último contato". Sem um caminho
     de um clique, a data nunca entra e a coluna vira enfeite. */
  function registrarContato(id) {
    const c = DB.get('contatos', id);
    if (!c) return;
    const tipos = ['ligacao', 'reuniao', 'email', 'nota'];
    Modal.open({
      title: 'Registrar contato com ' + Utils.truncate(c.nome || '', 32),
      saveLabel: 'Registrar',
      body: `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Como foi</label>
            <select class="form-control" id="rcTipo">
              ${tipos.map(k => `<option value="${k}">${Utils.ATIV_TIPO[k].icon} ${Utils.ATIV_TIPO[k].label}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Quando</label>
            <input class="form-control" id="rcData" type="date" value="${Utils.todayStr()}">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">O que foi conversado *</label>
          <input class="form-control" id="rcResumo" placeholder="Ex: pediu orçamento da adequação da prensa" autofocus>
        </div>
        <div class="form-group">
          <label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer">
            <input type="checkbox" id="rcProximo" style="margin-top:3px;width:16px;height:16px">
            <span class="text-sm">Marcar um próximo passo
              <div class="text-xs text-muted">Cria uma tarefa pendente para não depender da memória.</div></span>
          </label>
        </div>
        <div class="form-row" id="rcProximoBloco" style="display:none">
          <div class="form-group" style="flex:2">
            <label class="form-label">O que fazer</label>
            <input class="form-control" id="rcProxTitulo" placeholder="Ex: enviar a proposta revisada">
          </div>
          <div class="form-group">
            <label class="form-label">Quando</label>
            <input class="form-control" id="rcProxData" type="date" value="${Utils.todayStr()}">
          </div>
        </div>
      `,
      saveCb: () => _salvarContato(id),
    });
    setTimeout(() => {
      const chk = document.getElementById('rcProximo');
      chk?.addEventListener('change', () => {
        document.getElementById('rcProximoBloco').style.display = chk.checked ? '' : 'none';
      });
    }, 30);
  }

  function _salvarContato(id) {
    const c = DB.get('contatos', id);
    const resumo = document.getElementById('rcResumo').value.trim();
    if (!resumo) { Utils.focarCampo('rcResumo'); Toast.error('Escreva o que foi conversado'); return; }
    const tipo = document.getElementById('rcTipo').value;
    const data = document.getElementById('rcData').value || Utils.todayStr();

    DB.create('atividades', {
      titulo: Utils.ATIV_TIPO[tipo].label + ' com ' + (c.nome || 'contato'),
      tipo, prioridade: 'media', status: 'concluida',
      data, hora: '', horaFim: '', diaInteiro: true, dataFim: '',
      responsavel: '', clienteId: c.clienteId || '', leadId: '', projetoId: '',
      contatoId: id,
      descricao: resumo,
    });

    let criouProximo = false;
    if (document.getElementById('rcProximo')?.checked) {
      const tit = document.getElementById('rcProxTitulo').value.trim();
      if (tit) {
        DB.create('atividades', {
          titulo: tit, tipo: 'followup', prioridade: 'alta', status: 'pendente',
          data: document.getElementById('rcProxData').value || Utils.todayStr(),
          hora: '', horaFim: '', diaInteiro: true, dataFim: '',
          responsavel: '', clienteId: c.clienteId || '', leadId: '', projetoId: '',
          contatoId: id, descricao: 'Próximo passo com ' + (c.nome || ''),
        });
        criouProximo = true;
      }
    }

    Modal.close();
    Toast.success('Contato registrado' + (criouProximo ? ' e próximo passo agendado' : ''));
    render();
    if (typeof App !== 'undefined') App.updateNotifBadge?.();
  }

  function setVista(v) {
    _vista = v;
    localStorage.setItem('crm_contatos_vista', v);
    render();
  }
  function setFiltro(k, v) { _filtro[k] = v; render(); }
  function limparFiltros() { _filtro = { clienteId: '', frieza: '' }; _search = ''; render(); }

  function setSearch(v) { _search = v; render(); }

  /* prefillCliente: chamado de dentro da ficha do cliente, já deixa a empresa
     escolhida. Contato nasce quase sempre a partir de um cliente aberto. */
  function openForm(id = null, prefillCliente = '') {
    const clientes = DB.getAll('clientes').filter(c => c.ativo !== false);
    const c = id ? DB.get('contatos', id) : null;
    const selecionado = c?.clienteId || prefillCliente || '';
    const clientOptions = clientes.map(cl => `<option value="${cl.id}" ${selecionado===cl.id?'selected':''}>${Utils.escHtml(cl.nome)}</option>`).join('');

    Modal.open({
      title: id ? 'Editar Contato' : 'Novo Contato',
      body: `
        <div class="form-row">
          <div class="form-group" style="flex:2">
            <label class="form-label">Nome Completo *</label>
            <input class="form-control" id="fcNome" value="${Utils.escHtml(c?.nome||'')}" placeholder="Nome do contato">
          </div>
          <div class="form-group">
            <label class="form-label">Cargo</label>
            <input class="form-control" id="fcCargo" value="${Utils.escHtml(c?.cargo||'')}" placeholder="Gerente de Segurança">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Empresa</label>
          <select class="form-control" id="fcCliente">
            <option value="">Selecionar empresa</option>
            ${clientOptions}
          </select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">E-mail</label>
            <input class="form-control" id="fcEmail" type="email" value="${Utils.escHtml(c?.email||'')}" placeholder="contato@empresa.com.br">
          </div>
          <div class="form-group">
            <label class="form-label">Telefone / WhatsApp</label>
            <input class="form-control" id="fcTelefone" value="${Utils.escHtml(c?.telefone||'')}" placeholder="(XX) XXXXX-XXXX">
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">LinkedIn</label>
          <input class="form-control" id="fcLinkedin" value="${Utils.escHtml(c?.linkedin||'')}" placeholder="linkedin.com/in/perfil">
        </div>
        <div class="form-group">
          <label class="form-label">Observações</label>
          <textarea class="form-control" id="fcObs" rows="2">${Utils.escHtml(c?.observacoes||'')}</textarea>
        </div>
        <div class="form-group">
          <label style="display:flex;gap:8px;align-items:center;cursor:pointer">
            <input type="checkbox" id="fcPrincipal" ${c?.principal?'checked':''}>
            <span class="form-label" style="margin:0">Contato principal desta empresa</span>
          </label>
        </div>
      `,
      saveCb: () => saveContato(id),
    });
  }

  function saveContato(id) {
    const nome = document.getElementById('fcNome').value.trim();
    if (!nome) { Toast.error('Nome obrigatório'); return; }
    const data = {
      nome,
      cargo: document.getElementById('fcCargo').value,
      clienteId: document.getElementById('fcCliente').value,
      email: document.getElementById('fcEmail').value,
      telefone: document.getElementById('fcTelefone').value,
      linkedin: document.getElementById('fcLinkedin').value,
      observacoes: document.getElementById('fcObs').value,
      principal: document.getElementById('fcPrincipal').checked,
    };
    if (id) { DB.update('contatos', id, data); Toast.success('Contato atualizado'); }
    else { DB.create('contatos', data); Toast.success('Contato cadastrado'); }
    Modal.close();
    Utils.voltarAposSalvar(render);
  }

  function deleteContato(id) {
    const c = DB.get('contatos', id);
    Utils.confirmDelete(c?.nome || 'este contato', () => {
      DB.remove('contatos', id);
      Toast.success('Contato removido');
      Utils.voltarAposSalvar(render);
    });
  }

  function addNew() { openForm(); }


  /* ====================================================
     COLAR LISTA DE CONTATOS
     ====================================================
     Cadastrar contato a contato são sete campos por pessoa. Quem recebe
     uma lista de contatos por e-mail, ou copia a equipe de manutenção de
     um site, perde a tarde. Aqui a pessoa cola o texto cru e o sistema
     separa nome, cargo, telefone e e-mail; depois mostra tudo para
     conferir antes de gravar. Nada é criado sem a conferência.

     O parser não tenta ser esperto: ele reconhece o que é inequívoco
     (e-mail, telefone, LinkedIn), tira isso do texto, e trata o resto
     como nome e cargo. O que ele errar, a pessoa corrige na tabela. */

  const CARGOS = [
    'gerente','gerencia','diretor','diretora','coordenador','coordenadora','supervisor','supervisora',
    'engenheiro','engenheira','técnico','tecnico','técnica','analista','comprador','compradora',
    'encarregado','encarregada','proprietário','proprietario','sócio','socio','presidente','ceo',
    'cto','cfo','assistente','auxiliar','consultor','consultora','especialista','chefe','líder','lider',
    'mantenedor','manutenção','manutencao','segurança','seguranca','sesmt','rh','compras','suprimentos',
    'operações','operacoes','produção','producao','qualidade','projetos','industrial','planejamento',
  ];

  function _soDigitos(s) { return String(s || '').replace(/\D/g, ''); }

  /* Telefone brasileiro: 10 ou 11 dígitos, com 55 na frente ou sem. Exige
     DDD plausível (11 a 99) para não confundir com CNPJ, CEP ou data. */
  function _acharTelefone(texto) {
    const padrao = /(?:\+?55[\s.-]?)?\(?([1-9][0-9])\)?[\s.-]?(9?[0-9]{4})[\s.-]?([0-9]{4})(?![0-9])/g;
    let m;
    while ((m = padrao.exec(texto)) !== null) {
      const bruto = m[0];
      const n = _soDigitos(bruto).replace(/^55/, '');
      if (n.length === 10 || n.length === 11) return { bruto, valor: Utils.formatPhone(n) };
    }
    return null;
  }

  function _acharEmail(texto) {
    const m = texto.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    return m ? { bruto: m[0], valor: m[0].toLowerCase() } : null;
  }

  function _acharLinkedin(texto) {
    const m = texto.match(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s,;|]+/i);
    return m ? { bruto: m[0], valor: m[0] } : null;
  }

  function _ehCargo(p) {
    const s = p.toLowerCase();
    return CARGOS.some(c => s.includes(c));
  }

  /* Parece nome de pessoa: duas palavras ou mais, sem dígito, sem arroba,
     e nenhuma palavra de cargo. */
  function _ehNome(p) {
    if (!p || /[0-9@]/.test(p)) return false;
    if (_ehCargo(p)) return false;
    const palavras = p.trim().split(/\s+/).filter(w => w.length > 1);
    return palavras.length >= 2 && palavras.length <= 6;
  }

  /* Nome vindo de assinatura costuma estar em caixa alta. "JOAO DA SILVA"
     numa lista fica gritando; aqui vira "Joao da Silva", com as ligacoes
     em minuscula como se escreve em portugues. */
  const _LIGACOES = ['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du', 'del', 'van', 'von'];
  function _capitalizar(s) {
    const txt = String(s || '').trim();
    if (!txt) return '';
    if (txt !== txt.toUpperCase() && txt !== txt.toLowerCase()) return txt;  // ja esta misto: nao mexe
    return txt.toLowerCase().split(/\s+/).map((w, i) => {
      if (i > 0 && _LIGACOES.includes(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  function _normalizar(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /* Empresa citada no texto que bate com um cliente já cadastrado. */
  function _acharCliente(pedacos, clientes) {
    for (const p of pedacos) {
      const n = _normalizar(p);
      if (n.length < 4) continue;
      const achou = clientes.find(c => {
        const cn = _normalizar(c.nome);
        return cn && (cn === n || cn.includes(n) || n.includes(cn));
      });
      if (achou) return { cliente: achou, pedaco: p };
    }
    return null;
  }

  const _CABECALHOS = ['nome', 'cargo', 'telefone', 'email', 'e-mail', 'empresa', 'celular', 'contato', 'função', 'funcao'];

  function _ehCabecalho(linha) {
    const campos = linha.split(/[\t;|,]/).map(s => _normalizar(s)).filter(Boolean);
    if (campos.length < 2) return false;
    const batem = campos.filter(c => _CABECALHOS.includes(c)).length;
    return batem >= 2;
  }

  /* Uma linha vira um contato quando tem separador ou e-mail/telefone.
     Blocos separados por linha em branco (assinatura de e-mail colada)
     viram um contato cada. */
  function _fatiar(texto) {
    const linhas = String(texto || '').split(/\r?\n/);
    const comConteudo = linhas.filter(l => l.trim());
    const comSinal = comConteudo.filter(l => /[\t;|]/.test(l) || /@/.test(l) || _acharTelefone(l));
    if (comSinal.length >= Math.max(1, Math.ceil(comConteudo.length * 0.5))) {
      return comConteudo.filter(l => !_ehCabecalho(l));
    }
    // texto corrido: separa por linha em branco
    return String(texto || '').split(/\r?\n\s*\r?\n/).map(b => b.trim()).filter(Boolean);
  }

  function _lerRegistro(bruto, clientes) {
    let resto = ' ' + bruto + ' ';
    const email = _acharEmail(resto);
    if (email) resto = resto.replace(email.bruto, ' ');
    const linkedin = _acharLinkedin(resto);
    if (linkedin) resto = resto.replace(linkedin.bruto, ' ');
    const tel = _acharTelefone(resto);
    if (tel) resto = resto.replace(tel.bruto, ' ');

    const pedacos = resto.split(/[\t;|,\n]|\s[-–—]\s/)
      .map(s => s.replace(/\s+/g, ' ').trim())
      .filter(s => s && s.length > 1);

    const achouCliente = _acharCliente(pedacos, clientes);
    const sobra = pedacos.filter(p => p !== achouCliente?.pedaco);

    let nome = sobra.find(_ehNome) || '';
    let cargo = sobra.find(p => p !== nome && _ehCargo(p)) || '';
    if (!nome) nome = sobra.find(p => p !== cargo && !/[0-9@]/.test(p)) || '';
    if (!nome && email) nome = email.valor.split('@')[0].replace(/[._-]+/g, ' ');

    return {
      nome: _capitalizar(nome),
      cargo,
      email: email?.valor || '',
      telefone: tel?.valor || '',
      linkedin: linkedin?.valor || '',
      clienteId: achouCliente?.cliente.id || '',
      empresaTexto: achouCliente?.cliente.nome || '',
    };
  }

  /* Já existe alguém com este e-mail ou telefone? Colar a mesma lista duas
     vezes é o jeito mais fácil de duplicar a agenda inteira. */
  function _jaExiste(reg) {
    const todos = DB.getAll('contatos') || [];
    const em = (reg.email || '').toLowerCase();
    const tel = _soDigitos(reg.telefone);
    const nome = _normalizar(reg.nome);
    return todos.find(c =>
      (em && (c.email || '').toLowerCase() === em) ||
      (tel && _soDigitos(c.telefone) === tel) ||
      (nome && _normalizar(c.nome) === nome));
  }

  function colarLista(prefillCliente = '') {
    Modal.open({
      title: 'Colar lista de contatos',
      size: 'modal-lg',
      saveLabel: 'Separar os contatos',
      body: `
        <div class="text-sm text-muted mb-3">
          Cole do jeito que veio: planilha, e-mail, assinatura, lista de site.
          O sistema separa nome, cargo, telefone e e-mail e mostra tudo para
          você conferir antes de gravar.
        </div>
        <textarea class="form-control" id="clColado" rows="10" style="font-family:var(--mono,monospace);font-size:12px"
          placeholder="João Silva - Gerente de Manutenção - (43) 99999-8888 - joao@empresa.com.br&#10;Maria Souza&#9;Eng. de Segurança&#9;43 98888-7777&#9;maria@empresa.com.br"></textarea>
        <div class="text-xs text-muted mt-2">Uma pessoa por linha, ou blocos separados por linha em branco.</div>
      `,
      saveCb: () => {
        const texto = document.getElementById('clColado').value;
        if (!texto.trim()) { Toast.error('Cole a lista antes de continuar'); return; }
        const clientes = DB.getAll('clientes').filter(c => c.ativo !== false);
        const regs = _fatiar(texto).map(b => _lerRegistro(b, clientes));
        const uteis = regs.filter(r => r.nome || r.email || r.telefone);
        if (!uteis.length) { Toast.error('Não consegui achar contato nenhum nesse texto'); return; }
        Modal.close();
        setTimeout(() => _conferirColados(uteis, clientes, prefillCliente), 160);
      },
    });
  }

  function _conferirColados(regs, clientes, prefillCliente) {
    const opts = (sel) => '<option value="">— sem empresa —</option>' +
      clientes.map(cl => `<option value="${cl.id}" ${sel === cl.id ? 'selected' : ''}>${Utils.escHtml(cl.nome)}</option>`).join('');
    const mini = 'class="form-control" style="height:28px;padding:2px 8px;font-size:12px"';

    const linhas = regs.map((r, i) => {
      const dup = _jaExiste(r);
      const cli = r.clienteId || prefillCliente || '';
      return `<tr data-cl-linha data-i="${i}" ${dup ? 'style="background:var(--surface-2)"' : ''}>
        <td style="text-align:center"><input type="checkbox" data-cl-ok ${dup ? '' : 'checked'} style="width:16px;height:16px"></td>
        <td><input ${mini} data-cl-nome value="${Utils.escHtml(r.nome)}" style="min-width:150px"></td>
        <td><input ${mini} data-cl-cargo value="${Utils.escHtml(r.cargo)}" style="min-width:130px"></td>
        <td><input ${mini} data-cl-email value="${Utils.escHtml(r.email)}" style="min-width:160px"></td>
        <td><input ${mini} data-cl-tel value="${Utils.escHtml(r.telefone)}" style="min-width:120px"></td>
        <td><select ${mini} data-cl-cliente style="min-width:140px">${opts(cli)}</select></td>
        <td class="text-xs" style="white-space:nowrap">${dup ? `<span class="badge badge-orange" title="${Utils.escHtml(dup.nome || '')}">já existe</span>` : ''}</td>
      </tr>`;
    }).join('');

    const nDup = regs.filter(r => _jaExiste(r)).length;

    Modal.open({
      title: `Conferir ${regs.length} contato(s)`,
      size: 'modal-xl',
      saveLabel: 'Criar contatos',
      body: `
        <div class="text-sm text-muted mb-3">
          Corrija o que o sistema separou errado antes de gravar.
          ${nDup ? `<strong>${nDup}</strong> já parecem estar cadastrados e vêm desmarcados.` : ''}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px;padding:9px 11px;background:var(--surface-2);border-radius:6px">
          <span class="text-sm">Lista inteira é da mesma empresa?</span>
          <select class="form-control" id="clEmpresaTodos" style="height:28px;padding:2px 8px;font-size:12px;max-width:260px">
            ${opts(prefillCliente || '')}
          </select>
          <button class="btn btn-xs btn-secondary" onclick="Contatos._aplicarEmpresaTodos()">Aplicar a todos</button>
        </div>
        <div class="table-wrap" style="max-height:52vh;overflow:auto">
          <table class="tbl" style="min-width:900px">
            <thead><tr>
              <th style="width:34px"></th><th>Nome</th><th>Cargo</th><th>E-mail</th><th>Telefone</th><th>Empresa</th><th></th>
            </tr></thead>
            <tbody>${linhas}</tbody>
          </table>
        </div>
      `,
      saveCb: () => _criarColados(),
    });
  }

  /* Lista colada quase sempre e a equipe de uma empresa so. Escolher uma
     vez e aplicar vale por uma escolha em cada linha. */
  function _aplicarEmpresaTodos() {
    const v = document.getElementById('clEmpresaTodos')?.value || '';
    const linhas = [...document.querySelectorAll('[data-cl-linha]')];
    linhas.forEach(tr => { tr.querySelector('[data-cl-cliente]').value = v; });
    const nome = v ? (DB.get('clientes', v)?.nome || 'empresa') : 'sem empresa';
    Toast.success(linhas.length + ' contato(s) ligados a ' + Utils.truncate(nome, 30));
  }

  function _criarColados() {
    const linhas = [...document.querySelectorAll('[data-cl-linha]')];
    let criados = 0, pulados = 0;
    linhas.forEach(tr => {
      if (!tr.querySelector('[data-cl-ok]').checked) { pulados++; return; }
      const nome = tr.querySelector('[data-cl-nome]').value.trim();
      if (!nome) { pulados++; return; }
      DB.create('contatos', {
        nome,
        cargo: tr.querySelector('[data-cl-cargo]').value.trim(),
        clienteId: tr.querySelector('[data-cl-cliente]').value,
        email: tr.querySelector('[data-cl-email]').value.trim(),
        telefone: tr.querySelector('[data-cl-tel]').value.trim(),
        linkedin: '',
        observacoes: 'Colado em lista no CRM.',
        principal: false,
      });
      criados++;
    });
    Modal.close();
    if (criados) Toast.success(criados === 1 ? 'Contato cadastrado' : criados + ' contatos cadastrados');
    else Toast.warning('Nenhum contato foi criado');
    if (pulados) Toast.show(pulados + ' linha(s) ficaram de fora', 'default', 4000);
    render();
  }

  return { render, openForm, saveContato, deleteContato, setSearch, addNew,
           ultimoContato, zap, registrarContato, setVista, setFiltro, limparFiltros, DIAS_FRIO,
           colarLista, _fatiar, _lerRegistro, _criarColados, _jaExiste, _acharTelefone,
           _aplicarEmpresaTodos };
})();
