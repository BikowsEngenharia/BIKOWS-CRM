/* ==========================================
   CONFIG — Configurações do sistema
   ========================================== */
const Config = (() => {

  function render() {
    const cfg = DB.getConfig();

    document.getElementById('pageContent').innerHTML = `
      <div class="sec-header">
        <h2 class="sec-title">Configurações</h2>
      </div>

      <div class="grid-2">
        <!-- Dados da Empresa -->
        <div class="card">
          <div class="card-header"><div class="card-title">Dados da Empresa</div></div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Nome da Empresa</label>
              <input class="form-control" id="cfgEmpresa" value="${Utils.escHtml(cfg.empresa||'')}">
            </div>
            <div class="form-group">
              <label class="form-label">CNPJ</label>
              <input class="form-control" id="cfgCnpj" value="${Utils.escHtml(cfg.cnpj||'')}">
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Cidade</label>
                <input class="form-control" id="cfgCidade" value="${Utils.escHtml(cfg.cidade||'')}">
              </div>
              <div class="form-group">
                <label class="form-label">Estado</label>
                <input class="form-control" id="cfgEstado" value="${Utils.escHtml(cfg.estado||'')}">
              </div>
            </div>
            <button class="btn btn-primary w-full" onclick="Config.saveEmpresa()">Salvar Dados da Empresa</button>
          </div>
        </div>

        <!-- Usuário -->
        <div class="card">
          <div class="card-header"><div class="card-title">Meu Perfil</div></div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Nome</label>
              <input class="form-control" id="cfgUserNome" value="${Utils.escHtml(cfg.usuario?.nome||'')}">
            </div>
            <div class="form-group">
              <label class="form-label">Cargo</label>
              <input class="form-control" id="cfgUserCargo" value="${Utils.escHtml(cfg.usuario?.cargo||'')}">
            </div>
            <button class="btn btn-primary w-full" onclick="Config.saveUsuario()">Salvar Perfil</button>
          </div>
        </div>

        <!-- Responsáveis -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Responsáveis / Equipe</div>
            <button class="btn btn-sm btn-secondary" onclick="Config.addResponsavel()">+ Adicionar</button>
          </div>
          <div class="card-body">
            <div id="listResponsaveis">
              ${(cfg.responsaveis||[]).map((r,i) => `
                <div class="parcela-row" data-idx="${i}">
                  <span class="flex-1 font-bold text-sm">${Utils.escHtml(r)}</span>
                  <button class="btn btn-xs btn-danger" onclick="Config.removeResponsavel(${i})">Remover</button>
                </div>
              `).join('')}
            </div>
            ${(cfg.responsaveis||[]).length === 0 ? '<div class="text-sm text-muted">Nenhum responsável cadastrado</div>' : ''}
          </div>
        </div>

        <!-- Segmentos -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Segmentos de Mercado</div>
            <button class="btn btn-sm btn-secondary" onclick="Config.addSegmento()">+ Adicionar</button>
          </div>
          <div class="card-body">
            <div id="listSegmentos">
              ${(cfg.segmentos||[]).map((s,i) => `
                <div class="parcela-row" data-idx="${i}">
                  <span class="flex-1 font-bold text-sm">${Utils.escHtml(s)}</span>
                  <button class="btn btn-xs btn-danger" onclick="Config.removeSegmento(${i})">Remover</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Serviços -->
        <div class="card col-span-2">
          <div class="card-header">
            <div class="card-title">Serviços Oferecidos</div>
            <button class="btn btn-sm btn-secondary" onclick="Config.addServico()">+ Adicionar</button>
          </div>
          <div class="card-body">
            <div style="display:flex;flex-wrap:wrap;gap:8px" id="listServicos">
              ${(cfg.servicos||[]).map((s,i) => `
                <div style="display:flex;align-items:center;gap:6px;background:var(--bg);padding:6px 10px;border-radius:100px;border:1px solid var(--border)">
                  <span class="text-sm font-bold">${Utils.escHtml(s)}</span>
                  <button class="btn btn-xs btn-danger" style="padding:1px 5px;border-radius:100px" onclick="Config.removeServico(${i})">x</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- Perfis de Usuário -->
        <div class="card col-span-2">
          <div class="card-header">
            <div class="card-title">Perfis de Acesso da Equipe</div>
            <button class="btn btn-sm btn-secondary" onclick="Config.addUsuarioPerfil()">+ Adicionar Usuário</button>
          </div>
          <div class="card-body">
            <div class="text-xs text-muted mb-3">
              Defina o nível de acesso de cada membro da equipe. O perfil é aplicado ao e-mail de login.
              <strong>Admin</strong> tem acesso total. <strong>Comercial</strong> vê Pipeline, Clientes, Propostas e Atividades.
              <strong>Técnico</strong> vê Projetos, Atividades e Clientes. <strong>Financeiro</strong> vê Financeiro e Relatórios. <strong>Visualizador</strong> apenas Dashboard.
            </div>
            <div id="listUsuariosPerfis">
              ${_renderUsuariosPerfis(cfg)}
            </div>
          </div>
        </div>

        <!-- Templates de Proposta -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Templates de Proposta</div>
            <button class="btn btn-sm btn-secondary" onclick="Config.addTemplateProposta()">+ Novo Template</button>
          </div>
          <div class="card-body" id="listaTemplatesPropostas">
            ${_renderTemplatesPropostas(cfg)}
          </div>
        </div>

        <!-- Defaults do Gerador de Proposta -->
        <div class="card col-span-2">
          <div class="card-header">
            <div class="card-title">Dados padrão do Gerador de Proposta</div>
            <button class="btn btn-sm btn-secondary" onclick="Config.savePropostaDefaults()">Salvar</button>
          </div>
          <div class="card-body">
            <p class="text-sm text-muted mb-3">Estes dados preenchem automaticamente toda proposta nova. Altere aqui para nao precisar editar em cada proposta.</p>
            <div class="form-row">
              <div class="form-group" style="flex:2"><label class="form-label">Nome do Engenheiro</label><input class="form-control" id="cfgPropEngNome" value="${Utils.escHtml(cfg.propostaEng?.nome||'')}"></div>
              <div class="form-group"><label class="form-label">CREA</label><input class="form-control" id="cfgPropEngCrea" value="${Utils.escHtml(cfg.propostaEng?.crea||'')}"></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label class="form-label">Titulo 1</label><input class="form-control" id="cfgPropEngT1" value="${Utils.escHtml(cfg.propostaEng?.titulo1||'')}"></div>
              <div class="form-group"><label class="form-label">Titulo 2</label><input class="form-control" id="cfgPropEngT2" value="${Utils.escHtml(cfg.propostaEng?.titulo2||'')}"></div>
              <div class="form-group"><label class="form-label">Titulo 3</label><input class="form-control" id="cfgPropEngT3" value="${Utils.escHtml(cfg.propostaEng?.titulo3||'')}"></div>
            </div>
            <div class="form-group">
              <label class="form-label">Itens inclusos no valor (um por linha)</label>
              <textarea class="form-control" id="cfgPropInclui" rows="4" placeholder="Despesas com deslocamento e outros">${Utils.escHtml((cfg.propostaInclui||[]).join('\\n'))}</textarea>
            </div>
            <div class="text-xs text-muted">Escopo e cronograma padrão sao editaveis diretamente no gerador de proposta.</div>
          </div>
        </div>

        <!-- Regime Tributário -->
        <div class="card">
          <div class="card-header"><div class="card-title">Configurações Financeiras</div></div>
          <div class="card-body">
            <div class="form-group">
              <label class="form-label">Regime Tributário</label>
              <select class="form-control" id="cfgRegime">
                ${['Simples Nacional','Lucro Presumido','Lucro Real'].map(r=>`<option value="${r}" ${(cfg.regimeTributario||'Simples Nacional')===r?'selected':''}>${r}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Alíquota Efetiva de Impostos (%)</label>
              <input class="form-control" id="cfgAliquota" type="number" step="0.1" min="0" max="100" value="${(cfg.aliquotaImpostos||6).toFixed(1)}" placeholder="Ex: 6.0">
              <div class="text-xs text-muted mt-1">Usada no cálculo da DRE. Simples Nacional: 4–15% · Lucro Presumido: ~14–16%</div>
            </div>
            <button class="btn btn-primary w-full" onclick="Config.saveFinanceiro()">Salvar Configurações Financeiras</button>
          </div>
        </div>

        <!-- Precificação: a base de todo preço de hora -->
        <div class="card">
          <div class="card-header"><div class="card-title">Precificação e custo/hora</div></div>
          <div class="card-body">
            <p class="text-sm text-muted mb-3">
              Estes quatro parâmetros definem o custo e o preço da hora de toda a equipe, e por consequência
              o preço de todo orçamento. Em branco, o sistema usa um padrão técnico e avisa na tela que está usando padrão.
            </p>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Jornada mensal (horas)</label>
                <input class="form-control" id="cfgJornada" type="number" step="1" min="1" value="${cfg.precificacao?.jornada || ''}" placeholder="padrão: 176">
                <div class="text-xs text-muted mt-1">176 h = 22 dias úteis × 8 h</div>
              </div>
              <div class="form-group">
                <label class="form-label">Ocupação técnica (%)</label>
                <input class="form-control" id="cfgOcupacao" type="number" step="1" min="1" max="100" value="${cfg.precificacao?.ocupacao || ''}" placeholder="padrão: 70">
                <div class="text-xs text-muted mt-1">Fatia da jornada que vira hora de serviço. O resto é proposta, deslocamento e administrativo</div>
              </div>
              <div class="form-group">
                <label class="form-label">Margem desejada (%)</label>
                <input class="form-control" id="cfgMargem" type="number" step="1" min="0" max="99" value="${cfg.precificacao?.margemDesejada || ''}" placeholder="usa a média da carteira">
                <div class="text-xs text-muted mt-1">Em branco, o sistema usa a margem que os seus serviços entregam de verdade</div>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Fator de encargo por regime de contratação</label>
              <div class="cfg-encargos">
                ${['CLT','Sócio','PJ','Autônomo','Estágio','Parceria'].map(r => `
                  <div>
                    <div class="text-xs text-muted mb-1">${r}</div>
                    <input class="form-control" id="cfgEnc${r.replace(/[^A-Za-z]/g,'')}" type="number" step="0.0001" min="1"
                      value="${cfg.precificacao?.encargos?.[r] || ''}"
                      placeholder="${r === 'CLT' ? '1,3333' : '1,0000'}" style="padding:5px 8px;font-size:12px">
                  </div>`).join('')}
              </div>
              <div class="text-xs text-muted mt-2">
                Quanto o custo real supera a remuneração. CLT 1,3333 cobre FGTS, 13º e férias com 1/3.
                Empresa no Simples Nacional, Anexo III, não recolhe contribuição patronal sobre a folha —
                se o seu enquadramento recolhe, aumente o fator. Confira com o seu contador: é daqui que sai todo preço.
              </div>
            </div>
            <button class="btn btn-primary w-full" onclick="Config.savePrecificacao()">Salvar Precificação</button>
          </div>
        </div>

        <!-- Faxina do sistema -->
        <div class="card">
          <div class="card-header"><div class="card-title">Faxina do sistema</div></div>
          <div class="card-body">
            <p class="text-sm text-muted mb-3">Varredura em nove pontos que sujam o número do mês: negócio ganho que nunca virou serviço, proposta vencida ainda contando como aberta, equipamento que nunca vai avisar vencimento, vínculo apontando para registro apagado. <strong>Ela nunca apaga nada</strong>: desvincula, acerta campo que o próprio sistema calcula, e aponta o que depende da sua decisão.</p>
            <button class="btn btn-primary" onclick="App.navigate('faxina')">Abrir a faxina</button>
          </div>
        </div>

        <!-- Backup e Restauração (consolidado) -->
        <div class="card">
          <div class="card-header"><div class="card-title">Backup e Restauração</div></div>
          <div class="card-body">
            <p class="text-sm text-muted mb-3">Exporte um backup completo de todos os dados do CRM ou restaure a partir de um arquivo anterior. Dados são sincronizados com o Supabase.</p>
            <div class="flex gap-2 mb-3" style="flex-wrap:wrap">
              <button class="btn btn-primary" onclick="Config.exportBackup()">Baixar Backup Completo</button>
              <label class="btn btn-secondary" style="cursor:pointer">
                Restaurar Backup
                <input type="file" accept=".json" style="display:none" onchange="Config.importBackup(event)">
              </label>
              <button class="btn btn-danger" onclick="Config.resetData()">Limpar Todos os Dados</button>
            </div>
            <div class="text-xs text-muted">
              Último backup: <span id="lastBackupDate">—</span><br>
              <strong>Exporte regularmente!</strong> O reset apaga dados sem recuperação.
            </div>
          </div>
        </div>

        <!-- Log de Auditoria -->
        <div class="card" style="grid-column:1/-1">
          <div class="card-header">
            <div class="card-title">Log de Auditoria</div>
            <div style="display:flex;gap:8px;align-items:center">
              <input class="form-control" style="max-width:200px;font-size:12px"
                placeholder="Filtrar por entidade ou resumo..."
                id="auditSearch" oninput="Config.filterAudit(this.value)">
              <button class="btn btn-xs btn-secondary" onclick="Config.clearAudit()">Limpar</button>
            </div>
          </div>
          <div class="card-body" style="padding:0;max-height:320px;overflow-y:auto" id="auditLogContainer">
            ${_renderAuditLog('')}
          </div>
        </div>

        <!-- Notificações -->
        <div class="card" style="grid-column:1/-1;">
          <div class="card-header"><div class="card-title">Notificações e Lembretes</div></div>
          <div class="card-body">
            <div class="grid-2" style="gap:16px;">
              <div>
                <div class="detail-label mb-2">Canais de notificação</div>
                <div style="display:flex;flex-direction:column;gap:10px;">
                  <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
                    <input type="checkbox" id="cfgNotifBrowser" ${(cfg.notificacoes?.browser!==false)?'checked':''}>
                    <span class="text-sm"><strong>Navegador (push)</strong> — notifica mesmo com app em background</span>
                  </label>
                  <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
                    <input type="checkbox" id="cfgNotifInApp" ${(cfg.notificacoes?.inApp!==false)?'checked':''}>
                    <span class="text-sm"><strong>In-app</strong> — toast visual ao usar o CRM</span>
                  </label>
                  <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
                    <input type="checkbox" id="cfgNotifEmail" ${cfg.notificacoes?.email?'checked':''} onchange="Config.toggleEmailDest()">
                    <span class="text-sm"><strong>E-mail</strong> — resumo diário (requer configuração)</span>
                  </label>
                  <div class="form-group" id="emailDestGrp" style="${cfg.notificacoes?.email?'':'display:none'}">
                    <label class="form-label">E-mail de destino</label>
                    <input class="form-control" id="cfgEmailDest" value="${Utils.escHtml(cfg.notificacoes?.emailDest||'')}" placeholder="seu@email.com.br">
                  </div>
                </div>
              </div>
              <div>
                <div class="detail-label mb-2">Antecedência por tipo (dias)</div>
                <div style="display:flex;flex-direction:column;gap:8px;">
                  ${[
                    ['atividades','Atividades',1],
                    ['reunioes','Reuniões',1],
                    ['leads','Follow-ups',0],
                    ['parcelas','Parcelas',3],
                    ['licitacoes','Licitações',3],
                    ['marketing','Posts marketing',1],
                    ['contasPagar','Contas a pagar',3],
                  ].map(([key,label,def]) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
                      <span class="text-sm">${label}</span>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <input type="number" class="form-control form-control-sm" id="cfgAnt_${key}"
                          value="${cfg.notificacoes?.antecedencia?.[key]??def}" min="0" max="30" style="width:60px;text-align:center;">
                        <span class="text-xs text-muted">dias antes</span>
                      </div>
                    </div>`).join('')}
                </div>
              </div>
            </div>
            <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="Config.saveNotificacoes()">Salvar configurações</button>
              <button class="btn btn-ghost" onclick="Notifications.requestPermission()">Ativar push no navegador</button>
              <button class="btn btn-ghost" onclick="Notifications.checkAll()">Verificar lembretes agora</button>
              <button class="btn btn-secondary" onclick="Notifications.sendTestEmail()" title="Dispara o e-mail diário agora para testar">Testar e-mail</button>
            </div>
            <div style="margin-top:14px;padding:12px 16px;background:var(--surface-2);border-radius:var(--radius);border:1px solid var(--border);font-size:12px;color:var(--text-muted)">
              <strong>Agendamentos automáticos:</strong>
              Resumo diário <strong>08h</strong> (seg–dom) · Relatório semanal <strong>segunda às 08h</strong> · Alertas urgentes <strong>07h</strong> (seg–sex, somente se houver itens críticos).<br>
              Requer a <strong>RESEND_API_KEY</strong> configurada nos segredos do Supabase para funcionar.
            </div>
          </div>
        </div>

        <!-- Google Calendar -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Google Calendar</div>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:0.9rem;font-weight:500">
              <input type="checkbox" id="gcalEnabledToggle" ${DB.getConfig()?.gcalEnabled ? 'checked' : ''}
                onchange="Config.toggleGcal(this.checked)"
                style="width:16px;height:16px;cursor:pointer">
              Ativar integração
            </label>
          </div>
          <div class="card-body" id="gcalStatusCard">
            ${!DB.getConfig()?.gcalEnabled
              ? `<div class="text-sm text-muted">Integração desativada. Ative o toggle acima para conectar o Google Calendar.</div>`
              : `<div class="text-sm text-muted">Verificando integração...</div>`
            }
          </div>
        </div>

        <!-- Atalhos de teclado -->
        <div class="card">
          <div class="card-header"><div class="card-title">Atalhos de Teclado</div></div>
          <div class="card-body">
            <div class="detail-grid">
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">N</kbd></div><div class="detail-value text-sm">Novo item na tela atual</div></div>
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">/</kbd></div><div class="detail-value text-sm">Focar busca global</div></div>
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">ESC</kbd></div><div class="detail-value text-sm">Fechar modal / busca</div></div>
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">1</kbd>–<kbd class="shortcut-hint">9</kbd></div><div class="detail-value text-sm">Navegar entre módulos</div></div>
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">C</kbd></div><div class="detail-value text-sm">Abrir Calendário</div></div>
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">L</kbd></div><div class="detail-value text-sm">Abrir Licitações</div></div>
              <div class="detail-field"><div class="detail-label"><kbd class="shortcut-hint">R</kbd></div><div class="detail-value text-sm">Abrir Relatórios</div></div>
            </div>
            <div class="text-xs text-muted mt-3">Atalhos desativados quando um campo de texto está focado ou modal está aberto.</div>
          </div>
        </div>

        <!-- Info sistema -->
        <div class="card">
          <div class="card-header"><div class="card-title">ℹ Sistema</div></div>
          <div class="card-body">
            <div class="detail-grid">
              <div class="detail-field"><div class="detail-label">Clientes</div><div class="detail-value">${DB.getAll('clientes').length}</div></div>
              <div class="detail-field"><div class="detail-label">Leads</div><div class="detail-value">${DB.getAll('leads').length}</div></div>
              <div class="detail-field"><div class="detail-label">Projetos</div><div class="detail-value">${DB.getAll('projetos').length}</div></div>
              <div class="detail-field"><div class="detail-label">Contatos</div><div class="detail-value">${DB.getAll('contatos').length}</div></div>
              <div class="detail-field"><div class="detail-label">Propostas</div><div class="detail-value">${DB.getAll('propostas').length}</div></div>
              <div class="detail-field"><div class="detail-label">Atividades</div><div class="detail-value">${DB.getAll('atividades').length}</div></div>
              <div class="detail-field"><div class="detail-label">Licitações</div><div class="detail-value">${DB.getAll('licitacoes').length}</div></div>
            </div>
          </div>
        </div>
      </div>
    `;
    // Render Google Calendar status after DOM is ready
    setTimeout(() => {
      if (typeof GoogleCal !== 'undefined' && DB.getConfig()?.gcalEnabled) {
        GoogleCal.renderStatus('#gcalStatusCard');
      }
      // Show last backup date
      const lb = localStorage.getItem('crm_last_backup');
      const el = document.getElementById('lastBackupDate');
      if (el && lb) el.textContent = Utils.formatDate(lb.split('T')[0]) + ' às ' + lb.split('T')[1].substring(0, 5);
    }, 50);
  }

  function toggleGcal(enabled) {
    DB.saveConfig({ gcalEnabled: enabled });
    const card = document.getElementById('gcalStatusCard');
    if (!card) return;
    if (enabled) {
      card.innerHTML = '<div class="text-sm text-muted">Verificando integração...</div>';
      if (typeof GoogleCal !== 'undefined') {
        GoogleCal.init();
        setTimeout(() => GoogleCal.renderStatus('#gcalStatusCard'), 500);
      }
      Toast.success('Integração com Google Calendar ativada.');
    } else {
      if (typeof GoogleCal !== 'undefined') GoogleCal.disconnect();
      card.innerHTML = '<div class="text-sm text-muted">Integração desativada. Ative o toggle acima para conectar o Google Calendar.</div>';
      Toast.show('Integração com Google Calendar desativada.');
    }
  }

  function saveEmpresa() {
    const empresa = document.getElementById('cfgEmpresa').value.trim();
    if (!empresa) { Toast.error('Nome da empresa obrigatório'); return; }
    DB.saveConfig({
      empresa,
      cnpj: document.getElementById('cfgCnpj').value,
      cidade: document.getElementById('cfgCidade').value,
      estado: document.getElementById('cfgEstado').value,
    });
    Toast.success('Dados da empresa salvos');
    App.updateBrand();
  }

  function savePropostaDefaults() {
    const eng = {};
    const nome = document.getElementById('cfgPropEngNome')?.value?.trim();
    if (nome) eng.nome = nome;
    const crea = document.getElementById('cfgPropEngCrea')?.value?.trim();
    if (crea) eng.crea = crea;
    const t1 = document.getElementById('cfgPropEngT1')?.value?.trim();
    if (t1) eng.titulo1 = t1;
    const t2 = document.getElementById('cfgPropEngT2')?.value?.trim();
    if (t2) eng.titulo2 = t2;
    const t3 = document.getElementById('cfgPropEngT3')?.value?.trim();
    if (t3) eng.titulo3 = t3;
    const incluiTxt = document.getElementById('cfgPropInclui')?.value || '';
    const inclui = incluiTxt.split('\n').map(s => s.trim()).filter(Boolean);
    const upd = {};
    if (Object.keys(eng).length) upd.propostaEng = eng;
    if (inclui.length) upd.propostaInclui = inclui;
    DB.saveConfig(upd);
    Toast.success('Defaults de proposta salvos');
  }

  function saveFinanceiro() {
    const aliquota = Number(document.getElementById('cfgAliquota').value);
    if (isNaN(aliquota) || aliquota < 0 || aliquota > 100) { Toast.error('Alíquota inválida (0–100%)'); return; }
    DB.saveConfig({ regimeTributario: document.getElementById('cfgRegime').value, aliquotaImpostos: aliquota });
    Toast.success('Configurações financeiras salvas');
  }

  /* A precificacao mora no banco, nunca no codigo: margem desejada e
     informacao de negocio e este repositorio e publico. */
  function savePrecificacao() {
    const num = (id) => { const v = document.getElementById(id)?.value; return v === '' || v == null ? null : Number(v); };
    const jornada = num('cfgJornada');
    const ocupacao = num('cfgOcupacao');
    const margem = num('cfgMargem');
    if (jornada != null && (isNaN(jornada) || jornada <= 0 || jornada > 744)) { Toast.error('Jornada mensal inválida.'); return; }
    if (ocupacao != null && (isNaN(ocupacao) || ocupacao <= 0 || ocupacao > 100)) { Toast.error('A ocupação tem de ficar entre 1% e 100%.'); return; }
    if (margem != null && (isNaN(margem) || margem < 0 || margem > 99)) { Toast.error('A margem tem de ficar entre 0% e 99%.'); return; }

    const aliq = Number(DB.getConfig().aliquotaImpostos) || 0;
    if (margem != null && margem + aliq >= 100) {
      Toast.error(`Margem de ${margem}% somada ao imposto de ${aliq}% chega a 100% do preço. Reduza a margem.`);
      return;
    }

    const encargos = {};
    ['CLT','Sócio','PJ','Autônomo','Estágio','Parceria'].forEach(r => {
      const v = num('cfgEnc' + r.replace(/[^A-Za-z]/g, ''));
      if (v != null && !isNaN(v) && v >= 1) encargos[r] = v;
    });

    DB.saveConfig({ precificacao: { jornada, ocupacao, margemDesejada: margem, encargos } });
    Toast.success('Precificação salva. O custo/hora de toda a equipe foi recalculado.');
    render();
  }

  function saveUsuario() {
    const nome = document.getElementById('cfgUserNome').value.trim();
    if (!nome) { Toast.error('Nome obrigatório'); return; }
    DB.saveConfig({
      usuario: {
        nome,
        cargo: document.getElementById('cfgUserCargo').value,
      }
    });
    Toast.success('Perfil atualizado');
    App.updateUserInfo();
  }

  function addResponsavel() {
    Modal.open({
      title: 'Adicionar Responsável',
      body: `<div class="form-group"><label class="form-label">Nome do Responsável</label><input class="form-control" id="newResp" placeholder="Ex: Maria Santos"></div>`,
      saveCb: () => {
        const nome = document.getElementById('newResp').value.trim();
        if (!nome) { Toast.error('Nome obrigatório'); return; }
        const cfg = DB.getConfig();
        const responsaveis = [...(cfg.responsaveis||[]), nome];
        DB.saveConfig({ responsaveis });
        Toast.success('Responsável adicionado');
        Modal.close();
        render();
      },
    });
  }

  function removeResponsavel(idx) {
    const cfg = DB.getConfig();
    const responsaveis = (cfg.responsaveis||[]).filter((_,i) => i !== idx);
    DB.saveConfig({ responsaveis });
    Toast.success('Responsável removido');
    render();
  }

  function addSegmento() {
    Modal.open({
      title: 'Adicionar Segmento',
      body: `<div class="form-group"><label class="form-label">Nome do Segmento</label><input class="form-control" id="newSeg" placeholder="Ex: Papel e Celulose"></div>`,
      saveCb: () => {
        const nome = document.getElementById('newSeg').value.trim();
        if (!nome) { Toast.error('Nome obrigatório'); return; }
        const cfg = DB.getConfig();
        const segmentos = [...(cfg.segmentos||[]), nome];
        DB.saveConfig({ segmentos });
        Toast.success('Segmento adicionado');
        Modal.close();
        render();
      },
    });
  }

  function removeSegmento(idx) {
    const cfg = DB.getConfig();
    const segmentos = (cfg.segmentos||[]).filter((_,i) => i !== idx);
    DB.saveConfig({ segmentos });
    render();
  }

  function addServico() {
    Modal.open({
      title: 'Adicionar Serviço',
      body: `<div class="form-group"><label class="form-label">Nome do Serviço</label><input class="form-control" id="newServ" placeholder="Ex: NR-12, Laudo de Caldeira..."></div>`,
      saveCb: () => {
        const nome = document.getElementById('newServ').value.trim();
        if (!nome) { Toast.error('Nome obrigatório'); return; }
        const cfg = DB.getConfig();
        const servicos = [...(cfg.servicos||[]), nome];
        DB.saveConfig({ servicos });
        Toast.success('Serviço adicionado');
        Modal.close();
        render();
      },
    });
  }

  function removeServico(idx) {
    const cfg = DB.getConfig();
    const servicos = (cfg.servicos||[]).filter((_,i) => i !== idx);
    DB.saveConfig({ servicos });
    render();
  }

  // exportData/importData legados removidos — usar exportBackup/importBackup (consolidado).

  function resetData() {
    Confirm.show('Limpar todos os dados?', 'ATENÇÃO: Esta ação apagará TODOS os dados do CRM. Esta ação não pode ser desfeita!', () => {
      Object.keys(localStorage).filter(k => k.startsWith('crm_')).forEach(k => localStorage.removeItem(k));
      Toast.success('Dados removidos. Recarregando...');
      setTimeout(() => window.location.reload(), 1500);
    });
    // Aguarda o modal renderizar antes de alterar o botão
    setTimeout(() => {
      const btn = document.getElementById('btnConfirm');
      if (btn) {
        btn.style.background = '#dc2626';
        btn.textContent = 'SIM, LIMPAR TUDO';
      }
    }, 50);
  }

  function saveNotificacoes() {
    const prefs = {
      browser:  document.getElementById('cfgNotifBrowser')?.checked ?? true,
      inApp:    document.getElementById('cfgNotifInApp')?.checked ?? true,
      email:    document.getElementById('cfgNotifEmail')?.checked ?? false,
      emailDest: (document.getElementById('cfgEmailDest')?.value || '').trim(),
      antecedencia: {
        atividades:  parseInt(document.getElementById('cfgAnt_atividades')?.value  ?? 1),
        reunioes:    parseInt(document.getElementById('cfgAnt_reunioes')?.value    ?? 1),
        leads:       parseInt(document.getElementById('cfgAnt_leads')?.value       ?? 0),
        parcelas:    parseInt(document.getElementById('cfgAnt_parcelas')?.value    ?? 3),
        licitacoes:  parseInt(document.getElementById('cfgAnt_licitacoes')?.value  ?? 3),
        marketing:   parseInt(document.getElementById('cfgAnt_marketing')?.value   ?? 1),
        contasPagar: parseInt(document.getElementById('cfgAnt_contasPagar')?.value ?? 3),
      },
    };
    Notifications.savePrefs(prefs);
    Toast.success('Configurações de notificação salvas!');
    if (prefs.browser) Notifications.requestPermission();
  }

  function toggleEmailDest() {
    const show = document.getElementById('cfgNotifEmail')?.checked;
    const grp  = document.getElementById('emailDestGrp');
    if (grp) grp.style.display = show ? '' : 'none';
  }

  function exportBackup() {
    const backup = {
      versao: '1.0',
      data: new Date().toISOString(),
      empresa: DB.getConfig()?.empresa || 'CRM',
      dados: {}
    };
    // TODAS as entidades do banco (antes a lista era fixa e deixava de fora
    // funcionários, despesas fixas, dívidas, marketing, tráfego, plano, agenda...)
    const colecoes = (DB.entities ? DB.entities() : []).concat(['config']);
    colecoes.forEach(c => {
      try { backup.dados[c] = DB.getAll(c); } catch(e) {}
    });
    backup.dados.config = DB.getConfig();

    const json = JSON.stringify(backup, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `backup-crm-${Utils.localDateStr(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);

    localStorage.setItem('crm_last_backup', new Date().toISOString());
    Toast.success('Backup realizado com sucesso!');
    // Update displayed date
    const el = document.getElementById('lastBackupDate');
    const lb = localStorage.getItem('crm_last_backup');
    if (el && lb) el.textContent = Utils.formatDate(lb.split('T')[0]) + ' às ' + lb.split('T')[1].substring(0, 5);
  }

  function importBackup(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        const backup = JSON.parse(e.target.result);

        // Validação de campos obrigatórios
        if (!backup || typeof backup !== 'object') {
          Toast.error('Arquivo não é um JSON de backup válido.'); return;
        }
        // Aceita formato v1 (`dados`) E v2 (`clientes`/`leads` no root)
        const v2 = !backup.dados && (backup.clientes || backup.leads || backup.projetos);
        const dados = backup.dados || (v2 ? backup : null);
        if (!dados) {
          Toast.error('Backup sem campo "dados". Verifique o arquivo.'); return;
        }

        const dataLabel = (backup.data || backup.exportedAt) ?
          Utils.formatDate((backup.data || backup.exportedAt).split('T')[0]) : 'data desconhecida';

        // Conta registros para mostrar ao usuário
        const totalRegistros = Object.values(dados)
          .filter(Array.isArray)
          .reduce((s, arr) => s + arr.length, 0);

        if (!(await Utils.confirmDelete(`Restaurar backup de ${dataLabel}?\n\n${totalRegistros} registros serão importados (MERGE).\n\nObs: itens com IDs iguais aos do backup serão sobrescritos no Supabase. Itens novos adicionados após o backup serão mantidos. Para substituição total, use "Limpar Todos os Dados" antes.\n\nDeseja continuar?`))) {
          event.target.value = '';
          return;
        }

        Toast.success('Restaurando backup... Aguarde.');

        // Restaura via DB.create — internamente faz upsert no Supabase + atualiza cache
        Object.entries(dados).forEach(([col, items]) => {
          if (col === 'config') {
            DB.saveConfig(items);
            return;
          }
          if (!Array.isArray(items)) return;

          // Mapa de chaves legadas v2 → v3
          const colName = ({ marketing: 'marketing_posts' }[col]) || col;

          items.forEach(item => {
            try {
              if (item && typeof item === 'object' && item.id) {
                DB.create(colName, item);
              }
            } catch (e) {
              console.warn('[Backup] falha ao importar item em', col, e);
            }
          });
        });

        Toast.success(`Backup restaurado: ${totalRegistros} registros! Recarregando...`);
        setTimeout(() => location.reload(), 2000);
      } catch (err) {
        Toast.error('Erro ao ler arquivo: ' + (err.message || 'JSON inválido'));
        console.error('[importBackup]', err);
      }
      event.target.value = '';
    };
    reader.readAsText(file);
  }

  function _renderAuditLog(filtro) {
    const logs = DB.getAuditLog();
    const f = (filtro || '').toLowerCase();
    const filtered = f ? logs.filter(l =>
      l.entidade?.toLowerCase().includes(f) ||
      l.resumo?.toLowerCase().includes(f) ||
      l.op?.toLowerCase().includes(f)
    ) : logs;

    if (filtered.length === 0) {
      return '<div class="empty-state" style="padding:24px"><div class="empty-sub">Nenhum registro de auditoria ainda.</div></div>';
    }

    const opIcon  = { create: '+', update: '~', delete: 'x' };
    const opColor = { create: '#10b981', update: '#3b82f6', delete: '#ef4444' };
    const entIcon = { leads:'L', clientes:'C', projetos:'P', propostas:'PR', contratos:'CT', licitacoes:'LC', atividades:'AT' };

    return `
      <table class="tbl">
        <thead><tr><th style="width:160px">Data/Hora</th><th style="width:80px">Operação</th><th style="width:100px">Módulo</th><th>Registro</th></tr></thead>
        <tbody>
          ${filtered.slice(0, 200).map(l => {
            const dt = new Date(l.ts);
            const dataHora = dt.toLocaleDateString('pt-BR') + ' ' + dt.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'});
            const cor   = opColor[l.op] || '#94a3b8';
            const icone = opIcon[l.op]  || '•';
            const entIcn = entIcon[l.entidade] || '·';
            return `<tr>
              <td class="text-xs text-muted" style="font-family:var(--font-mono)">${dataHora}</td>
              <td><span style="font-size:11px;font-weight:700;color:${cor};background:${cor}18;padding:2px 6px;border-radius:99px">${icone} ${l.op}</span></td>
              <td class="text-xs">${entIcn} ${l.entidade}</td>
              <td class="text-sm" style="color:var(--text-secondary)">${Utils.escHtml(l.resumo||'—')}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="text-xs text-muted" style="padding:8px 16px">${filtered.length} registro(s) — exibindo até 200</div>
    `;
  }

  function filterAudit(val) {
    const el = document.getElementById('auditLogContainer');
    if (el) el.innerHTML = _renderAuditLog(val);
  }

  async function clearAudit() {
    if (!(await Utils.confirmDelete('Limpar todo o log de auditoria?'))) return;
    DB.clearAuditLog();
    const el = document.getElementById('auditLogContainer');
    if (el) el.innerHTML = _renderAuditLog('');
    Toast.success('Log de auditoria limpo.');
  }

  /* ====================================================
     PERFIS DE USUÁRIO — sistema de roles
     ==================================================== */
  const ROLES = {
    admin:      { label: 'Admin',        cor: '#ef4444', desc: 'Acesso total ao sistema' },
    comercial:  { label: 'Comercial',    cor: '#3b82f6', desc: 'Pipeline, Clientes, Propostas, Atividades' },
    tecnico:    { label: 'Técnico',      cor: '#10b981', desc: 'Projetos, Atividades, Clientes (leitura)' },
    financeiro: { label: 'Financeiro',   cor: '#f59e0b', desc: 'Financeiro, Relatórios, Clientes (leitura)' },
    viewer:     { label: 'Visualizador', cor: '#94a3b8', desc: 'Somente Dashboard e Relatórios' },
  };

  /* Páginas que nunca entram num perfil comum, com o motivo de cada uma.
     Quem precisar de uma delas recebe o perfil Admin, e não um remendo nesta
     lista: são telas com dado pessoal, salário ou poder de alterar registro
     em massa. */
  const SO_ADMIN = {
    pessoal: 'Meu Financeiro: são as contas pessoais do dono, não as da empresa.',
    rh:      'RH / Folha: mostra o salário de cada funcionário.',
    agenda:  'Agenda Pessoal: blocos de tempo particulares.',
    plano:   'Plano de Negócios: metas, estratégia e números da direção.',
    faxina:  'Faxina do sistema: altera registro em massa, mesmo sem apagar nada.',
  };

  /* Páginas permitidas por perfil. null = tudo.

     REGRA: toda página registrada em App.PAGES precisa aparecer aqui ou em
     SO_ADMIN. Ao criar uma tela nova, inclua-a numa das duas. Esquecer disso
     não gera erro nenhum: a tela simplesmente some para quem não é Admin e
     ninguém percebe. Foi o que aconteceu com Validades, Capacidade,
     Prospecção, Marketing e Tráfego até 15/12/2026. O teste
     .tests/test_perfis.js existe para nao deixar repetir. */
  const ROLE_PAGES = {
    admin:      null,
    comercial:  ['hoje','dashboard','pipeline','clientes','contatos','propostas','orcamento','atividades','calendario','relatorios','metas','config','equipamentos','visitas','prospeccao','marketing','trafego','validades','documentos'],
    tecnico:    ['hoje','dashboard','projetos','atividades','clientes','contatos','calendario','relatorios','licitacoes','config','visitas','equipamentos','documentos','validades','capacidade'],
    financeiro: ['hoje','dashboard','financeiro','relatorios','clientes','contatos','contratos','config','validades'],
    viewer:     ['hoje','dashboard','relatorios'],
  };

  function _renderUsuariosPerfis(cfg) {
    const usuarios = cfg.usuariosPerfis || [];
    if (usuarios.length === 0) {
      return `<div class="text-sm text-muted">Nenhum usuário configurado. O admin tem acesso total por padrão.</div>`;
    }
    return usuarios.map((u, i) => {
      const role = ROLES[u.role] || ROLES.viewer;
      return `
        <div class="parcela-row" style="align-items:center">
          <div style="width:36px;height:36px;border-radius:50%;background:${role.cor};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;flex-shrink:0">${(u.nome||'?')[0].toUpperCase()}</div>
          <div style="flex:1;min-width:0">
            <div class="font-bold text-sm">${Utils.escHtml(u.nome||'—')}</div>
            <div class="text-xs text-muted">${Utils.escHtml(u.email||'—')}</div>
          </div>
          <span style="font-size:11px;font-weight:700;padding:2px 10px;border-radius:99px;background:${role.cor}20;color:${role.cor};border:1px solid ${role.cor}44">${role.label}</span>
          <button class="btn btn-xs btn-secondary" onclick="Config.editUsuarioPerfil(${i})">Editar</button>
          <button class="btn btn-xs btn-danger" onclick="Config.removeUsuarioPerfil(${i})">Remover</button>
        </div>`;
    }).join('');
  }

  function addUsuarioPerfil() { _formUsuarioPerfil(null); }

  function editUsuarioPerfil(idx) { _formUsuarioPerfil(idx); }

  function _formUsuarioPerfil(idx) {
    const cfg = DB.getConfig();
    const usuarios = cfg.usuariosPerfis || [];
    const u = idx !== null ? usuarios[idx] : null;
    const roleOpts = Object.entries(ROLES).map(([k,v]) =>
      `<option value="${k}" ${(u?.role||'comercial')===k?'selected':''}>${v.label} — ${v.desc}</option>`
    ).join('');

    Modal.open({
      title: idx !== null ? 'Editar Usuário' : 'Adicionar Usuário',
      body: `
        <div class="form-group">
          <label class="form-label">Nome *</label>
          <input class="form-control" id="upNome" value="${Utils.escHtml(u?.nome||'')}" placeholder="Nome do usuário" autofocus>
        </div>
        <div class="form-group">
          <label class="form-label">E-mail de login *</label>
          <input class="form-control" id="upEmail" type="email" value="${Utils.escHtml(u?.email||'')}" placeholder="usuario@empresa.com.br">
          <div class="text-xs text-muted mt-1">Deve corresponder ao e-mail usado no login do Supabase Auth.</div>
        </div>
        <div class="form-group">
          <label class="form-label">Perfil de Acesso</label>
          <select class="form-control" id="upRole">${roleOpts}</select>
        </div>
      `,
      saveCb: () => {
        const nome = document.getElementById('upNome').value.trim();
        const email = document.getElementById('upEmail').value.trim().toLowerCase();
        const role = document.getElementById('upRole').value;
        if (!nome || !email) { Toast.error('Nome e e-mail obrigatórios'); return; }

        const arr = [...(DB.getConfig().usuariosPerfis || [])];
        if (idx !== null) arr[idx] = { nome, email, role };
        else arr.push({ nome, email, role });

        DB.saveConfig({ usuariosPerfis: arr });
        Toast.success(idx !== null ? 'Usuário atualizado!' : 'Usuário adicionado!');
        const el = document.getElementById('listUsuariosPerfis');
        if (el) el.innerHTML = _renderUsuariosPerfis(DB.getConfig());
        // Reaplicar restrições de navegação ao usuário atual
        App.aplicarPermissoesNavegacao();
      },
    });
  }

  function removeUsuarioPerfil(idx) {
    const arr = [...(DB.getConfig().usuariosPerfis || [])];
    arr.splice(idx, 1);
    DB.saveConfig({ usuariosPerfis: arr });
    const el = document.getElementById('listUsuariosPerfis');
    if (el) el.innerHTML = _renderUsuariosPerfis(DB.getConfig());
    Toast.success('Usuário removido');
    App.aplicarPermissoesNavegacao();
  }

  /* ── Templates de Proposta ──────────────────────────────────────────── */
  function _renderTemplatesPropostas(cfg) {
    const templates = cfg.templatesPropostas || [];
    if (!templates.length) return '<p class="text-sm text-muted">Nenhum template cadastrado. Crie templates para agilizar a abertura de propostas.</p>';
    return templates.map((t, i) => `
      <div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1">
          <div class="font-bold text-sm">${Utils.escHtml(t.nome)}</div>
          <div class="text-xs text-muted">${t.formaPagamento ? `Pgto: ${Utils.escHtml(t.formaPagamento)}` : ''} ${t.prazoExecucao ? `· Prazo: ${Utils.escHtml(t.prazoExecucao)}` : ''}</div>
        </div>
        <button class="btn btn-xs btn-secondary" onclick="Config.editTemplateProposta(${i})">Editar</button>
        <button class="btn btn-xs btn-danger" onclick="Config.removeTemplateProposta(${i})">Excluir</button>
      </div>`).join('');
  }

  function addTemplateProposta() { _formTemplateProposta(null); }
  function editTemplateProposta(idx) { _formTemplateProposta(idx); }

  function _formTemplateProposta(idx) {
    const cfg = DB.getConfig();
    const templates = cfg.templatesPropostas || [];
    const t = idx !== null ? templates[idx] : null;
    Modal.open({
      title: idx !== null ? 'Editar Template' : 'Novo Template de Proposta',
      body: `
        <div class="form-group"><label class="form-label">Nome do Template *</label>
          <input class="form-control" id="tpNome" value="${Utils.escHtml(t?.nome||'')}" placeholder="Ex: NR-12 Padrão, Laudo Estrutural..."></div>
        <div class="form-group"><label class="form-label">Título padrão da proposta</label>
          <input class="form-control" id="tpTitulo" value="${Utils.escHtml(t?.titulo||'')}" placeholder="Ex: Adequação NR-12 —"></div>
        <div class="form-group"><label class="form-label">Descrição / Escopo padrão</label>
          <textarea class="form-control" id="tpDescricao" rows="4" placeholder="Descrição padrão do serviço...">${Utils.escHtml(t?.descricao||'')}</textarea></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Forma de pagamento padrão</label>
            <input class="form-control" id="tpFormaPgto" value="${Utils.escHtml(t?.formaPagamento||'')}" placeholder="Ex: 50% entrada + 50% entrega"></div>
          <div class="form-group"><label class="form-label">Prazo de execução padrão</label>
            <input class="form-control" id="tpPrazo" value="${Utils.escHtml(t?.prazoExecucao||'')}" placeholder="Ex: 15 dias úteis"></div>
        </div>
        <div class="form-group"><label class="form-label">Observações padrão</label>
          <textarea class="form-control" id="tpObs" rows="3" placeholder="Cláusulas, condições, garantias...">${Utils.escHtml(t?.observacoes||'')}</textarea></div>`,
      saveCb: () => {
        const nome = document.getElementById('tpNome').value.trim();
        if (!nome) { Toast.error('Nome obrigatório'); return; }
        const novo = {
          nome,
          titulo:         document.getElementById('tpTitulo').value,
          descricao:      document.getElementById('tpDescricao').value,
          formaPagamento: document.getElementById('tpFormaPgto').value,
          prazoExecucao:  document.getElementById('tpPrazo').value,
          observacoes:    document.getElementById('tpObs').value,
        };
        const cfg2 = DB.getConfig();
        const list = [...(cfg2.templatesPropostas || [])];
        if (idx !== null) list[idx] = novo; else list.push(novo);
        DB.saveConfig({ ...cfg2, templatesPropostas: list });
        Modal.close();
        const el = document.getElementById('listaTemplatesPropostas');
        if (el) el.innerHTML = _renderTemplatesPropostas(DB.getConfig());
        Toast.success(idx !== null ? 'Template atualizado' : 'Template criado');
      },
    });
  }

  function removeTemplateProposta(idx) {
    Confirm.show('Remover template?', 'Esta ação não pode ser desfeita.', () => {
      const cfg = DB.getConfig();
      const list = [...(cfg.templatesPropostas || [])];
      list.splice(idx, 1);
      DB.saveConfig({ ...cfg, templatesPropostas: list });
      const el = document.getElementById('listaTemplatesPropostas');
      if (el) el.innerHTML = _renderTemplatesPropostas(DB.getConfig());
      Toast.success('Template removido');
    });
  }

  // Expor ROLE_PAGES para o App.js
  function getRolePages() { return ROLE_PAGES; }
  function getRoles() { return ROLES; }
  function getSoAdmin() { return SO_ADMIN; }

  return { savePrecificacao,
    render, saveEmpresa, saveUsuario, saveFinanceiro,
    addResponsavel, removeResponsavel, addSegmento, removeSegmento, addServico, removeServico,
    resetData, saveNotificacoes, toggleEmailDest, exportBackup, importBackup,
    filterAudit, clearAudit, toggleGcal,
    addUsuarioPerfil, editUsuarioPerfil, removeUsuarioPerfil,
    getRolePages, getRoles, getSoAdmin,
    addTemplateProposta, editTemplateProposta, removeTemplateProposta,
    savePropostaDefaults,
  };
})();
