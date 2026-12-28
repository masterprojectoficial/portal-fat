/* Portal FAT - interface. */
(function () {
  const FAT = window.FAT;
  const $main = document.getElementById('main');
  const $file = document.getElementById('fileInput');
  const $json = document.getElementById('jsonInput');

  let config = FAT.store.getConfig();
  const R = FAT.remoto;

  // Perfis (no modo local tudo é liberado, como antes)
  const papel = () => (R.ativo ? R.me.papel : 'admin');
  const podeExecutar = () => ['admin', 'executora', 'ambos'].includes(papel());
  // A mesma pessoa pode executar e aprovar; só fica separado se o parâmetro exigirAprovadorDiferente estiver ligado.
  const separaFuncoes = () => !!config.exigirAprovadorDiferente;
  const enviouEu = (s) => R.ativo && s.fluxo.envio && s.fluxo.envio.usuario_id === R.me.id;
  const podeAprovar = (s) => ['admin', 'aprovadora', 'ambos'].includes(papel()) && (!R.ativo || papel() === 'admin' || !separaFuncoes() || !enviouEu(s));
  const podeDecidir = (s) => podeExecutar() && (s.fluxo.status === 'rascunho' || s.fluxo.status === 'devolvido');
  const roAbre = (ok) => (ok ? '' : '<fieldset class="ro" disabled>');
  const roFecha = (ok) => (ok ? '' : '</fieldset>');
  const historico = () => (R.ativo ? R.historico : FAT.store.getHistorico());

  // ---------- utilitários ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fN2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fInt = new Intl.NumberFormat('pt-BR');
  const brl = (n) => fBRL.format(n || 0);
  const n2 = (n) => fN2.format(n || 0);
  const int = (n) => fInt.format(n || 0);
  const pct = (a, b) => (b ? ((a / b) * 100).toFixed(1).replace('.', ',') + '%' : '-');
  const dataBR = FAT.exportar.dataBR;
  const diaMes = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  const agora = () => new Date().toLocaleString('pt-BR');
  function mesAnterior() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); }
  const compBR = (c) => (c ? c.slice(5, 7) + '/' + c.slice(0, 4) : '');
  const nomeFilial = (f) => (config.filiais[f] ? `${f} · ${config.filiais[f]}` : f);

  const fluxoNovo = () => ({ status: 'rascunho', envio: null, aprovacao: null, devolucao: null, tramite: [] });
  const STATUS_FLUXO = { rascunho: ['info', 'Em conferência'], em_aprovacao: ['warn', 'Aguardando aprovação'], devolvido: ['bad', 'Devolvido para ajuste'], aprovado: ['ok', 'Aprovado'] };
  const pillFluxo = (s) => (s.res ? pill(STATUS_FLUXO[s.fluxo.status][0], STATUS_FLUXO[s.fluxo.status][1] + (s.fluxo.status === 'aprovado' ? ' por ' + s.fluxo.aprovacao.por : '')) : '');

  function lerPref(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function gravarPref(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* navegador sem armazenamento */ } }
  const state = {
    rota: 'inicio',
    f1: { rotina: 'Faturamento', competencia: mesAnterior(), reports: {}, res: null, filtro: 'todas', sit: '', filial: '', dia: '', busca: '', pedido: null, decisoes: {}, aval: {}, fluxo: fluxoNovo(), envPor: 'Master Project', envObs: '', valPor: 'Raquel', valObs: '', valCheck: false, sel: '', avalFiltro: 'todos', avalBusca: '', selec: new Set(), op: '', loteDec: '', loteObs: '' },
    f2: { competencia: mesAnterior(), reports: {}, res: null, unidade: '', bloco: 'SEMESTRES', aval: {}, fluxo: fluxoNovo(), envPor: 'Master Project', envObs: '', valPor: 'Raquel', valObs: '', valCheck: false, sel: '', avalFiltro: 'todos', avalBusca: '' },
    regras: { aba: 'regras', busca: '', rbusca: '', tipoF: '', ver: null, novaBase: null, edit: null, ajFiltro: 'revisar', aj: { ra: '', doc: '', conta: '', valor: '', tipo: '', serie: '', motivo: '' } },
    uploadAlvo: 'f1',
    usuarios: { nome: '', email: '', papel: 'ambos' },
    filaVer: 'minha',
    f3: { comp: mesAnterior(), reports: {}, res: null, ajustes: {}, aba: 'visao', filtro: 'todas', motivo: '', origem: '', unidade: '', busca: '', item: '', selec: new Set(), loteClasse: '', sujo: false },
    dens: lerPref('fat.dens') === 'comp' ? 'comp' : 'conf',
    hist: { f: 'todos', frente: '', busca: '', ver: null },
    usrFiltro: { f: 'todos', papel: '', busca: '', ver: '' },
  };

  let tCfg = null;
  function salvarConfig() {
    if (!R.ativo) { FAT.store.setConfig(config); return; }
    clearTimeout(tCfg); marcaSalvo('Salvando...');
    tCfg = setTimeout(async () => {
      try { await R.api('PUT', 'parametros', { config }); marcaSalvo('Parâmetros salvos'); } catch (e) { marcaSalvo('Não salvo'); toast('Não consegui salvar os parâmetros: ' + e.message); }
    }, 600);
  }
  function marcaSalvo(txt) { const e = document.getElementById('salvoTxt'); if (e) e.textContent = txt; }

  // ---------- gravação no portal (decisões e aval vão aos poucos, só o que mudou)
  const pend = { f1: { decisoes: new Set(), aval: new Set() }, f2: { decisoes: new Set(), aval: new Set() } };
  let tPend = null;
  function agendar(fr, tipo, chave) {
    if (!R.ativo || !state[fr].id) return;
    pend[fr][tipo].add(chave); marcaSalvo('Salvando...');
    clearTimeout(tPend); tPend = setTimeout(salvarPendentes, 700);
  }
  function corpoPendente(fr) {
    const s = state[fr], p = pend[fr], c = {};
    if (p.decisoes.size) { c.decisoes = {}; p.decisoes.forEach((k) => { c.decisoes[k] = s.decisoes[k] || null; }); }
    if (p.aval.size) { c.aval = {}; p.aval.forEach((k) => { c.aval[k] = s.aval[k] || null; }); }
    return c;
  }
  async function salvarPendentes() {
    clearTimeout(tPend);
    if (!R.ativo) return true;
    for (const fr of ['f1', 'f2']) {
      const s = state[fr], p = pend[fr];
      if (!s.id || (!p.decisoes.size && !p.aval.size)) continue;
      const corpo = corpoPendente(fr), dk = [...p.decisoes], ak = [...p.aval];
      p.decisoes.clear(); p.aval.clear();
      try {
        const r = await R.api('PATCH', 'conferencias?id=' + encodeURIComponent(s.id), corpo);
        if (r && r.decisoes) Object.entries(r.decisoes).forEach(([k, v]) => { const d = s.decisoes[k]; if (!d || p.decisoes.has(k)) return; ['por', 'usuario_id', 'em'].forEach((f) => { if (v && v[f] !== undefined) d[f] = v[f]; else delete d[f]; }); atualizaConv(fr, k, true); });
        marcaSalvo('Salvo às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      } catch (e) {
        if (e.status !== 403 && e.status !== 409) { dk.forEach((k) => p.decisoes.add(k)); ak.forEach((k) => p.aval.add(k)); }
        marcaSalvo('Não salvo'); toast('Não consegui salvar: ' + e.message);
        return false;
      }
    }
    return true;
  }
  window.addEventListener('pagehide', () => {
    if (!R.ativo) return;
    ['f1', 'f2'].forEach((fr) => {
      const p = pend[fr];
      if (!state[fr].id || (!p.decisoes.size && !p.aval.size)) return;
      fetch('/api/conferencias?id=' + encodeURIComponent(state[fr].id), { method: 'PATCH', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpoPendente(fr)) });
    });
  });

  // Conferência do banco para a tela
  const metaArquivos = (reports, lista) => Object.fromEntries(lista.filter(([t]) => reports[t]).map(([t]) => [t, { arquivo: reports[t].arquivo, aba: reports[t].aba, linhas: reports[t].linhas }]));
  function aplicarConf(fr, c) {
    const s = state[fr];
    if (!c) {
      if (s.id) { s.id = null; s.res = null; s.conf = null; s.decisoes = {}; s.aval = {}; s.fluxo = fluxoNovo(); }
      return;
    }
    const mesma = s.id === c.id;
    s.id = c.id; s.res = c.resultado; s.competencia = c.competencia;
    if (fr === 'f1' && c.rotina) s.rotina = c.rotina;
    s.decisoes = c.decisoes || {}; s.aval = c.aval || {}; s.fluxo = c.fluxo;
    s.conf = { criado_por: c.criado_por, criado_em: c.criado_em };
    if (c.criado_por) s.envPor = c.criado_por;
    if (c.aprovador_previsto) s.valPor = c.aprovador_previsto;
    if (!mesma) {
      s.sel = ''; s.avalBusca = ''; s.avalFiltro = c.status === 'em_aprovacao' && contagemAval(fr).nao ? 'nao' : 'todos';
      if (fr === 'f1') { s.filtro = 'todas'; s.sit = ''; s.filial = ''; s.dia = ''; s.busca = ''; s.selec = new Set(); s.op = ''; }
      if (fr === 'f2' && s.res && s.res.unidades && s.res.unidades[0]) { s.unidade = s.res.unidades[0].unidade; s.bloco = 'SEMESTRES'; }
    }
    Object.entries(c.arquivos || {}).forEach(([t, m]) => { if (!s.reports[t] || !s.reports[t].rows) s.reports[t] = m; });
  }
  // Começa uma conferência nova (outra rotina ou competência) sem mexer na que já está gravada.
  function novaConferencia(fr) {
    const s = state[fr];
    if (s.res && s.fluxo.status === 'em_aprovacao') { toast('Esta frente está com a aprovadora. Espere a aprovação ou a devolução antes de começar outra.'); return false; }
    s.nova = true; s.id = null; s.res = null; s.conf = null; s.decisoes = {}; s.aval = {}; s.fluxo = fluxoNovo(); s.sel = ''; s.avalFiltro = 'todos'; s.avalBusca = '';
    Object.keys(s.reports).forEach((t) => { if (!s.reports[t].rows) delete s.reports[t]; });
    return true;
  }
  async function sincronizar(rota) {
    try {
      if (['inicio', 'frente1', 'frente2'].includes(rota)) { const c = await R.api('GET', 'conferencias?atual=1'); if (!state.f1.nova) aplicarConf('f1', c.f1); if (!state.f2.nova) aplicarConf('f2', c.f2); }
      if (rota === 'inicio' || rota === 'historico') R.historico = await R.api('GET', 'historico');
      if (rota === 'usuarios' && papel() === 'admin') R.usuarios = await R.api('GET', 'usuarios');
    } catch (e) { toast('Não consegui atualizar: ' + e.message); }
  }
  async function recarregarUsuarios() {
    try { R.usuarios = await R.api('GET', 'usuarios'); const m = await R.api('GET', 'me'); R.aprovadoras = m.aprovadoras || []; } catch (e) { toast(e.message); }
    render();
  }
  function montarUsuario() {
    const box = document.getElementById('userbox'); if (!box) return;
    const PAP = { admin: 'administradora', executora: 'executora', aprovadora: 'aprovadora', ambos: 'executa e aprova' };
    const ini = R.me.nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
    box.innerHTML = `<div class="me"><span class="av" aria-hidden="true">${esc(ini)}</span><span class="me-tx"><b>${esc(R.me.nome)}</b><small>${PAP[R.me.papel] || ''}</small></span></div><div class="me-links"><a href="#senha">Trocar senha</a><a href="#" data-sair>Sair</a></div><div class="foot">Master Project · versão 2.2.0</div>`;
    box.querySelector('[data-sair]').addEventListener('click', (e) => { e.preventDefault(); salvarPendentes().finally(R.sair); });
    if (R.me.papel === 'admin') document.getElementById('navUsuarios').classList.remove('hidden');
  }
  function abrirRemoto(id) {
    const w = window.open('', '_blank');
    R.api('GET', 'relatorios?id=' + encodeURIComponent(id)).then((r) => {
      const url = URL.createObjectURL(new Blob([r.html], { type: 'text/html;charset=utf-8' }));
      if (w) w.location.href = url; else FAT.relatorio.abrir(r.html);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }).catch((e) => { if (w) w.close(); toast(e.message); });
  }
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3800);
  }
  function overlay(msg) {
    let o = document.querySelector('.overlay');
    if (!msg) { if (o) o.remove(); return; }
    if (!o) { o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = '<div class="box"><div class="spin"></div><div class="msg"></div></div>'; document.body.appendChild(o); }
    o.querySelector('.msg').textContent = msg;
  }
  const pausa = () => new Promise((r) => setTimeout(r, 30));

  // ---------- roteamento ----------
  const ROTAS = { inicio: vInicio, guia: vGuia, frente1: vFrente1, frente2: vFrente2, frente3: vFrente3, regras: vRegras, historico: vHistorico, usuarios: vUsuarios, senha: vSenha };
  // Menu: item da rota acesa, subitens (rotina da Frente 1, seções de Regras) e bolinha da situação de cada conferência.
  const ROT_NOME = (r) => (r === 'Baixa' ? 'Baixas' : 'Faturamento');
  const rotinaAberta = () => (state.f1.res ? state.f1.res.rotina || state.f1.rotina : state.f1.rotina);
  const REGRAS_ABAS = ['regras', 'tipos', 'filiais', 'topicos', 'unidades', 'ajustes', 'contas'];
  function atualizaMenu(r) {
    const f1 = state.f1, rot = f1.pedido || rotinaAberta();
    document.querySelectorAll('.side a[data-route]').forEach((a) => {
      let on = a.dataset.route === r;
      if (on && a.dataset.rotina) on = a.dataset.rotina === rot;
      if (on && a.dataset.aba) on = a.dataset.aba === state.regras.aba;
      if (on && a.classList.contains('pai')) on = false;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.side .nv-grupo').forEach((g) => g.classList.toggle('ativo', g.dataset.grupo === r));
    const ponto = (el, s, vale) => { const st = vale && s.res ? s.fluxo.status : 'vazio'; el.className = 'dot st-' + st; el.title = st === 'vazio' ? 'Sem conferência aberta' : STATUS_FLUXO[st][1]; };
    document.querySelectorAll('.side [data-dot]').forEach((el) => { const k = el.dataset.dot; if (k === 'f2') ponto(el, state.f2, true); else if (k === 'f3') { el.className = 'dot st-' + (state.f3.res ? 'rascunho' : 'vazio'); el.title = state.f3.res ? 'Em conferência, só neste navegador' : 'Sem base aberta'; } else ponto(el, f1, k === 'f1-' + rotinaAberta()); });
  }
  function render() {
    const r = ROTAS[state.rota] ? state.rota : 'inicio';
    atualizaMenu(r);
    document.body.classList.toggle('dens-comp', state.dens === 'comp');
    $main.innerHTML = '<div class="page">' + ROTAS[r]() + '</div>';
    atualizaCrumbs(r);
    const b = document.getElementById('badgeFila');
    if (b) { const n = itensFila().filter((q) => q.papel === 'aprov' || q.cls === 'q-dev').length; b.textContent = n ? String(n) : ''; }
  }
  const CRUMBS = { inicio: ['', 'Fila de trabalho'], guia: ['Ajuda', 'Como funciona'], frente1: ['Frentes', 'Conferência da Integração'], frente2: ['Frentes', 'Resumo de Tópicos'], frente3: ['Frentes', 'Base Consolidada'], regras: ['Gestão', 'Regras e parâmetros'], historico: ['Gestão', 'Histórico de aprovações'], usuarios: ['Gestão', 'Usuários'], senha: ['Acesso', 'Trocar senha'] };
  function atualizaCrumbs(r) {
    const tx = document.getElementById('crumbsTx'), st = document.getElementById('crumbsSt');
    if (!tx) return;
    const [sec, tit] = CRUMBS[r] || ['', ''];
    const fr = r === 'frente1' ? 'f1' : r === 'frente2' ? 'f2' : null, s = fr && state[fr];
    const det = s && s.res ? ' · ' + (fr === 'f1' ? (s.rotina === 'Baixa' ? 'Baixas' : 'Faturamento') + ' · ' : '') + compBR(s.competencia) : '';
    tx.innerHTML = (sec ? `<span class="muted">${esc(sec)}</span><span class="sep" aria-hidden="true">/</span>` : '') + `<b>${esc(tit)}${esc(det)}</b>`;
    if (r === 'frente3' && state.f3.res) tx.querySelector('b').textContent += ' · ' + compBR(state.f3.res.competencia);
    st.innerHTML = s ? pillFluxo(s) : r === 'frente3' && state.f3.res ? pill('info', 'Em conferência') : '';
  }
  // Subrotas do menu: #frente1/fat, #frente1/bx e #regras/<seção>.
  // A Frente 1 guarda uma conferência por vez: pedir a outra rotina não descarta a aberta, só mostra o aviso.
  function aplicarSubrota(rota, sub) {
    const f1 = state.f1; f1.pedido = null;
    if (rota === 'frente1' && (sub === 'fat' || sub === 'bx')) {
      const quer = sub === 'bx' ? 'Baixa' : 'Faturamento';
      if (!f1.res) f1.rotina = quer;
      else if (rotinaAberta() !== quer) f1.pedido = quer;
    }
    if (rota === 'regras' && REGRAS_ABAS.includes(sub) && state.regras.aba !== sub) { state.regras.aba = sub; state.regras.edit = null; }
  }
  async function irPara() {
    const [rota, sub] = (location.hash || '#inicio').slice(1).split('/');
    state.rota = rota || 'inicio';
    if (R.ativo && R.me.trocar_senha) state.rota = 'senha';
    if (R.ativo) { await salvarPendentes(); await sincronizar(state.rota); }
    aplicarSubrota(state.rota, sub);
    document.body.classList.remove('menu-cel');
    render(); $main.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', irPara);
  if (lerPref('fat.menuMin') === '1') document.body.classList.add('menu-min');
  const $btnMenu = document.getElementById('btnMenu');
  if ($btnMenu) {
    const rotulo = () => { const cel = window.matchMedia('(max-width: 860px)').matches, ab = cel ? document.body.classList.contains('menu-cel') : !document.body.classList.contains('menu-min'); $btnMenu.setAttribute('aria-expanded', String(ab)); $btnMenu.setAttribute('aria-label', ab ? (cel ? 'Fechar o menu' : 'Recolher o menu') : (cel ? 'Abrir o menu' : 'Abrir o menu lateral')); };
    $btnMenu.addEventListener('click', () => {
      if (window.matchMedia('(max-width: 860px)').matches) document.body.classList.toggle('menu-cel');
      else { const min = document.body.classList.toggle('menu-min'); gravarPref('fat.menuMin', min ? '1' : '0'); }
      rotulo();
    });
    window.addEventListener('resize', rotulo); rotulo();
  }

  // ---------- componentes ----------
  const pill = (cls, txt) => `<span class="pill ${cls}">${esc(txt)}</span>`;
  const kpi = (l, v, s, cls = '') => `<div class="kpi ${cls}"><div class="l">${esc(l)}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
  // Indicador clicável: filtra a lista logo abaixo.
  const kcBtn = (l, v, sub, attrs, on, cls = '') => `<button type="button" class="kc click ${on ? 'on' : ''}" ${attrs} aria-pressed="${on ? 'true' : 'false'}"><span class="l">${esc(l)}</span><span class="v ${cls}">${v}</span>${sub ? `<span class="s">${sub}</span>` : ''}</button>`;
  // Painel de detalhe à direita (título e subtítulo já escapados por quem chama o subtítulo).
  const painel = (id, titulo, sub, corpo, rodape, fechar) => `<aside class="drawer" id="${id}" role="dialog" aria-label="${esc(titulo)}"><div class="dw-head"><div class="dw-tt"><b>${esc(titulo)}</b>${sub ? `<small>${sub}</small>` : ''}</div><button type="button" class="dw-x" data-action="${fechar}" aria-label="Fechar o painel">×</button></div><div class="dw-body">${corpo}</div>${rodape ? `<div class="dw-foot">${rodape}</div>` : ''}</aside>`;
  const dl = (campos) => `<dl class="av-dl">${campos.map(([k, v, hl]) => `<div class="${hl ? 'hl' : ''}"><dt>${esc(k)}</dt><dd>${esc(v == null || v === '' ? '-' : v)}</dd></div>`).join('')}</dl>`;

  // ---------- conversa por item: quem decidiu, "Preciso de ajuda" e comentários (só no portal com login)
  // A chave é o idOp na Frente 1 e a chave do aval nos demais itens (u:<unidade> na Frente 2).
  const chaveConv = (fr, key) => (fr === 'f1' && key.startsWith('p:') ? key.slice(2) : key);
  const itemDec = (fr, k) => (state[fr].decisoes || {})[k] || {};
  const temAjuda = (d) => !!(d && d.ajuda && d.ajuda.marcado);
  const nComent = (d) => ((d && d.comentarios) || []).length;
  const minhaDecisao = (d) => !!(R.ativo && d && d.decisao && d.usuario_id === R.me.id);
  const ICO_COM = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3h11v7.5H7l-3 2.5v-2.5H2.5z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  function marcasConv(d) {
    const a = temAjuda(d), n = nComent(d);
    return (a ? '<span class="cv-ic aj" title="Preciso de ajuda">?</span>' : '') + (n ? `<span class="cv-ic cm" title="${n} comentário(s)">${ICO_COM}${n}</span>` : '');
  }
  const decPorTxt = (d) => (d && d.decisao && d.por ? `Decidido por <b>${esc(d.por)}</b> em ${esc(d.em || '')}` : '');
  const convLigada = (fr) => R.ativo && !!state[fr].id;
  function conversaHTML(fr, k) {
    const d = itemDec(fr, k), aj = d.ajuda || {}, on = !!aj.marcado, lista = d.comentarios || [], lig = convLigada(fr);
    const quem = aj.por ? `${on ? 'Marcado' : 'Desmarcado'} por ${esc(aj.por)} em ${esc(aj.em || '')}` : 'Marque quando o item precisar de outra pessoa.';
    const pode = (c) => R.ativo && (c.usuario_id === R.me.id || papel() === 'admin');
    return `<div class="conv" data-conv-k="${esc(fr + '|' + k)}">
      <div class="conv-aj"><button type="button" class="btn sm ${on ? 'aj-on' : 'ghost'}" data-action="conv-ajuda" data-fr="${fr}" data-k="${esc(k)}" aria-pressed="${on}" ${lig ? '' : 'disabled'}>${on ? '? Precisa de ajuda' : 'Preciso de ajuda'}</button><span class="small muted">${quem}</span></div>
      <div class="conv-t">Conversa${lista.length ? ' · ' + int(lista.length) : ''}</div>
      ${lista.length ? `<ol class="conv-lista">${lista.map((c) => `<li class="${R.ativo && c.usuario_id === R.me.id ? 'meu' : ''}"><div class="conv-q"><b>${esc(c.por || '')}</b><span>${esc(NOME_PAPEL[c.papel] || c.papel || '')}</span><time>${esc(c.em || '')}</time>${pode(c) ? `<button type="button" class="conv-rm" data-action="conv-remover" data-fr="${fr}" data-k="${esc(k)}" data-id="${esc(c.id)}">remover</button>` : ''}</div><p>${esc(c.texto)}</p></li>`).join('')}</ol>` : '<p class="small muted">Nenhum comentário ainda.</p>'}
      ${lig ? `<div class="conv-novo"><textarea data-convtx="${esc(fr + '|' + k)}" rows="2" maxlength="2000" placeholder="Escreva para o time (Ctrl+Enter envia)" aria-label="Novo comentário"></textarea><button type="button" class="btn sm" data-action="conv-enviar" data-fr="${fr}" data-k="${esc(k)}">Comentar</button></div>`
        : `<p class="small conv-off">${R.ativo ? 'A conversa abre quando a conferência estiver gravada no portal.' : 'A conversa e o "Preciso de ajuda" funcionam no portal compartilhado, com login. Neste modo local ficam desativados.'}</p>`}
    </div>`;
  }
  const DECISOES = ['Reprocessar', 'Justificar', 'Criar regra', 'Abrir chamado'];
  const cabecalho = (kicker, titulo, texto, direita = '') => `<div class="page-head"><div><div class="kicker">${esc(kicker)}</div><h1>${esc(titulo)}</h1>${texto ? `<p>${texto}</p>` : ''}</div>${direita}</div>`;
  const iconeUpload = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v4h16v-4"/></svg>';

  function botaoNova(fr) {
    const s = state[fr];
    if (!podeExecutar()) return '';
    if (s.res && s.fluxo.status !== 'em_aprovacao') return `<div class="btns"><button type="button" class="btn ghost" data-action="nova-conf" data-fr="${fr}">+ Nova conferência</button></div>`;
    if (!s.res && s.nova) return `<div class="btns"><button type="button" class="btn ghost" data-action="voltar-conf" data-fr="${fr}">Voltar para a última conferência</button></div>`;
    return '';
  }
  const soExecutora = (inner) => (podeExecutar() ? inner : '<p class="small muted" style="margin-bottom:12px">Quem sobe os relatórios e processa é a executora.</p>' + roAbre(false) + inner + roFecha(false));
  function blocoAprovacao(fr) {
    const s = state[fr];
    if (!s.res || s.fluxo.status !== 'em_aprovacao') return '';
    if (podeAprovar(s)) return avalWs(fr) + decisaoBox(fr);
    const f = s.fluxo, c = contagemAval(fr);
    const minha = enviouEu(s) && separaFuncoes() && papel() !== 'admin';
    return `<div class="alert warn"><div><b>Com ${esc(s.valPor)} para aprovação desde ${esc(f.envio.em)}.</b>${minha ? 'Você enviou esta conferência, então o aval e a aprovação ficam com outra pessoa. ' : ''}Aval até agora: ${int(c.sim + c.nao)} de ${int(c.total)} itens. Se ela devolver para ajuste, volta para a fila da executora.</div></div>`;
  }
  function camposEnvio(fr, s) {
    if (!R.ativo) return `<label class="fld">Enviado por<input type="text" data-bind="${fr}.envPor" value="${esc(s.envPor)}"></label>
          <label class="fld">Aprovação com<input type="text" data-bind="${fr}.valPor" value="${esc(s.valPor)}"></label>`;
    const ap = R.aprovadoras.length ? R.aprovadoras : [s.valPor].filter(Boolean);
    if (!ap.includes(s.valPor)) s.valPor = ap[0] || '';
    return `<label class="fld">Enviado por<input type="text" value="${esc(R.me.nome)}" disabled></label>
          <label class="fld">Aprovação com<select data-bind="${fr}.valPor">${ap.length ? ap.map((n) => `<option ${n === s.valPor ? 'selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">Nenhuma aprovadora cadastrada</option>'}</select></label>`;
  }

  // Envio dos arquivos: sozinho quando não há conferência; no fim da aba Relatórios ("Arquivos de entrada") quando há.
  function cardUpload(titulo, s, inner, resumo) {
    const trava = s.res && s.fluxo.status === 'em_aprovacao';
    const nota = trava ? '<p class="small muted" style="margin-bottom:12px">A conferência está com a aprovadora. Para subir arquivos novos, espere a aprovação ou a devolução.</p>'
      : s.res && podeExecutar() ? '<p class="small muted" style="margin-bottom:12px">Para refazer esta conferência, suba os arquivos de novo e processe. Para outra rotina ou competência, use "+ Nova conferência" no topo da página.</p>' : '';
    return `<div class="card" id="sec-arquivos"><div class="card-head"><h2>${esc(titulo)}</h2>${s.res ? `<span class="small muted">${resumo}</span>` : ''}</div>${nota}${trava ? roAbre(false) + inner + roFecha(false) : soExecutora(inner)}</div>`;
  }

  function listaArquivos(reports, exigidos) {
    return '<ul class="files">' + exigidos.map(([tipo, nome, opcional]) => {
      const r = reports[tipo];
      if (r) return `<li class="ok"><span class="ic">✓</span><span><span class="nm">${esc(nome)}</span><br><span class="small muted">${esc(r.arquivo)} · aba "${esc(r.aba)}"</span></span><span class="meta">${int(r.linhas)} linhas</span></li>`;
      return `<li class="wait"><span class="ic">${opcional ? '·' : '!'}</span><span><span class="nm">${esc(nome)}</span><br><span class="small muted">${opcional ? 'Opcional' : 'Aguardando arquivo'}</span></span></li>`;
    }).join('') + '</ul>';
  }

  // ======================================================== INÍCIO
  function itensFila() {
    const fr = [['f1', 'frente1', 'Conferência da Integração', 'Frente 1'], ['f2', 'frente2', 'Resumo de Tópicos', 'Frente 2']];
    const out = fr.map(([k, rota, nome, n]) => {
      const s = state[k], f = s.fluxo, st = f.status;
      const det = k === 'f1' ? `${s.rotina === 'Baixa' ? 'Baixas' : 'Faturamento'} · ${compBR(s.competencia)}` : compBR(s.competencia);
      const b = { k, rota: k === 'f1' ? 'frente1/' + (s.rotina === 'Baixa' ? 'bx' : 'fat') : rota, nome, n, det };
      if (!s.res) return { ...b, papel: 'exec', cls: 'q-exec', tag: pill('mute', 'Aguardando arquivos'), quem: s.envPor + ' (executora)', desde: '-', prox: 'Subir os relatórios e processar', acao: 'Abrir' };
      const pe = k === 'f1' ? (() => { const d = progDecisoes(); return [d.feitas, d.total, 0]; })() : (() => { const u = s.res.unidades.length; return [u - difsF2(s.res).length, u, 0]; })();
      if (st === 'rascunho') return { ...b, prog: pe, papel: 'exec', cls: 'q-exec', tag: pill('info', 'Em conferência'), quem: s.envPor + ' (executora)', desde: '-', prox: k === 'f1' ? `Registrar as decisões das ${int(s.res.kpis.pendentes)} pendências e enviar` : 'Conferir o check e enviar para aprovação', acao: 'Continuar' };
      if (st === 'devolvido') return { ...b, prog: pe, papel: 'exec', cls: 'q-dev', tag: pill('bad', 'Devolvido para ajuste'), quem: s.envPor + ' (executora)', desde: f.devolucao.em, prox: 'Ajustar o que foi apontado e reenviar', acao: 'Ajustar' };
      if (st === 'em_aprovacao') { const c = contagemAval(k); return { ...b, prog: [c.sim + c.nao, c.total, c.nao], papel: 'aprov', cls: 'q-aprov', tag: pill('warn', 'Aguardando aprovação'), quem: s.valPor + ' (aprovadora)', desde: f.envio.em, prox: `Dar o aval: ${int(c.sim + c.nao)} de ${int(c.total)} itens avaliados`, acao: 'Avaliar' }; }
      return { ...b, prog: [contagemAval(k).total, contagemAval(k).total, 0], papel: 'fim', cls: 'q-ok', tag: pill('ok', 'Aprovado'), quem: f.aprovacao.por + ' (aprovou)', desde: f.aprovacao.em, prox: 'Baixar o relatório final', acao: 'Ver resultado' };
    });
    const p3 = f3Prog(), r3 = state.f3.res;
    out.push({ k: 'f3', rota: 'frente3', nome: 'Base Consolidada', n: 'Frente 3', det: compBR(r3 ? r3.competencia : state.f3.comp), papel: 'exec', cls: 'q-exec', tag: r3 ? pill('info', 'Em conferência') : pill('mute', 'Aguardando arquivos'), quem: r3 ? 'aberta só neste navegador' : 'executora', desde: '-', prog: r3 ? [p3.feitas, p3.total, 0] : null, prox: !r3 ? 'Subir a base do mês e processar' : p3.faltam ? `Resolver ${int(p3.faltam)} exceções` : 'Baixar a prévia em Excel', acao: r3 ? 'Continuar' : 'Abrir' });
    return out;
  }

  function proxFechamento() {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }
  function vInicio() {
    const fila = itensFila(), hist = historico();
    fila.forEach((q) => { q.minha = (q.papel === 'aprov' && podeAprovar(state[q.k])) || (q.papel === 'exec' && podeExecutar()); });
    const minhas = fila.filter((q) => q.minha), ver = '';
    const comAprov = fila.filter((q) => q.papel === 'aprov').length;
    const nome = R.ativo ? R.me.nome.split(/\s+/)[0] : '';
    const hr = new Date().getHours(), saud = hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite';
    const mes = new Date().toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' });
    const doMes = (x) => String(x.em || '').slice(3, 10) === mes;
    const aprovMes = hist.filter((x) => (x.status || 'Aprovado') === 'Aprovado' && doMes(x)).length, devMes = hist.filter((x) => x.status === 'Devolvido' && doMes(x)).length;
    const comExec = fila.filter((q) => q.papel === 'exec').length, devolvidas = fila.filter((q) => q.cls === 'q-dev').length;
    const primeiro = minhas[0];
    const sub = minhas.length ? `${minhas.length === 1 ? 'Uma etapa espera' : int(minhas.length) + ' etapas esperam'} por você.` : 'Nada esperando por você agora.';
    const barra = (q) => (q.prog ? `<div class="prog"><div class="bar"><i style="width:${q.prog[1] ? ((q.prog[0] - q.prog[2]) / q.prog[1]) * 100 : 0}%"></i><i class="n" style="width:${q.prog[1] ? (q.prog[2] / q.prog[1]) * 100 : 0}%"></i></div><span>${int(q.prog[0])} de ${int(q.prog[1])}</span></div>` : '<span class="muted small">sem progresso para mostrar</span>');
    const ponto = (st) => (st === 'Aprovado' ? 'ok' : 'bad');
    const linhaFila = (q, vez) => `<div class="fl-row ${vez ? 'vez' : ''}"><div class="fr"><b>${esc(q.nome)}</b><small>${esc(q.n)} · ${esc(q.det)}</small></div><div class="fl-sit">${vez ? pill('warn', 'Sua vez') : q.tag}<small>${esc(q.quem)}${q.desde !== '-' ? ' · desde ' + esc(q.desde) : ''}</small></div><div class="fl-prog">${barra(q)}<small>${esc(q.prox)}</small></div><a class="btn ${vez ? 'p' : 'ghost'} sm" href="#${q.rota}">${esc(q.acao)}</a></div>`;
    const blocos = [
      ['vez', 'É a sua vez', '#d28027', fila.filter((q) => q.minha && q.papel !== 'fim'), 'Nada esperando por você agora.'],
      ['outros', 'Com a aprovadora ou a executora', '#5b7fa3', fila.filter((q) => !(q.minha && q.papel !== 'fim') && q.papel !== 'fim'), 'Nenhuma conferência com outra pessoa.'],
      ['fim', 'Concluídas', '#2e8b5e', fila.filter((q) => q.papel === 'fim'), 'Nenhuma conferência aprovada em aberto. As aprovadas ficam também no histórico.'],
    ];
    return `<div class="hello"><div><h1>${saud}${nome ? ', ' + esc(nome) : ''}</h1><p>${sub}${devolvidas ? ` ${devolvidas === 1 ? 'Uma conferência voltou' : devolvidas + ' conferências voltaram'} para ajuste.` : ' Nenhuma devolução em aberto.'} Próximo fechamento: ${proxFechamento()} (Faturamento, 1º dia útil).</p></div>
        ${primeiro ? `<a class="btn" href="#${primeiro.rota}">${esc(primeiro.acao)}: ${esc(primeiro.nome)} <span aria-hidden="true">→</span></a>` : ''}</div>
      <div class="kcards">
        ${kcBtn('Sua vez', int(minhas.length), primeiro ? esc(primeiro.nome) : 'nada pendente', 'data-action="fila-ver" data-v="minha"', ver === 'minha', 'vez')}
        ${kcBtn('Com a executora', int(comExec), 'subir, conferir ou ajustar', 'data-action="fila-ver" data-v="exec"', ver === 'exec')}
        ${kcBtn('Com a aprovadora', int(comAprov), 'aval e decisão', 'data-action="fila-ver" data-v="aprov"', ver === 'aprov')}
        ${kcBtn('Aprovadas no mês', int(aprovMes), devMes ? int(devMes) + ' devolução(ões) no mês' : 'nenhuma devolução no mês', 'data-action="hist-ir" data-v="Aprovado"', false, 'ok')}
      </div>
      ${blocos.map(([id, tit, cor, lista, vazio]) => `<section class="card fila-bloco" id="bloco-${id}"><div class="card-head"><h2><span class="fb-pt" style="background:${cor}" aria-hidden="true"></span>${tit} <span class="bdg mute">${int(lista.length)}</span></h2>${id === 'vez' && R.ativo ? '<button type="button" class="btn ghost sm" data-action="sync">Atualizar</button>' : ''}</div>
        ${lista.length ? `<div class="fila-l">${lista.map((q) => linhaFila(q, id === 'vez')).join('')}</div>` : `<p class="muted fila-vazio">${vazio}</p>`}</section>`).join('')}
      <div class="duas">
        <section class="card"><div class="card-head"><h2>Atividade recente</h2><a class="btn ghost sm" href="#historico">Ver histórico</a></div>
          ${hist.length ? `<ol class="ativ">${hist.slice(0, 5).map((x) => `<li><span class="pt ${ponto(x.status || 'Aprovado')}" aria-hidden="true"></span><span><b>${esc(x.frente)} ${esc(compBR(x.competencia))}</b> ${(x.status || 'Aprovado') === 'Aprovado' ? 'aprovada' : 'devolvida'} por ${esc(x.por)}${x.obs ? ': ' + esc(x.obs.slice(0, 90)) : ''}<small>${esc(x.em)}</small></span></li>`).join('')}</ol>` : '<p class="muted">Nenhuma aprovação registrada ainda.</p>'}</section>
        <section class="card"><div class="card-head"><h2>Como o fluxo anda</h2><a class="btn ghost sm" href="#guia">Como funciona</a></div>
          <ol class="passos">${[['Envio', 'sobe os relatórios'], ['Conferência', 'portal cruza e aponta'], ['Aval', 'item a item, aprova ou devolve'], ['Resultado', 'relatório e Excel']].map(([t, d], i) => `<li><b>${i + 1} · ${t}</b><span>${d}</span></li>`).join('')}</ol></section>
      </div>`;
  }

  // ======================================================== COMO FUNCIONA
  const FR_ATUAL = () => (state.rota === 'frente2' ? 'f2' : 'f1');
  const NOME_PAPEL = { admin: 'administradora', executora: 'executora', aprovadora: 'aprovadora', ambos: 'executa e aprova' };

  // O que a pessoa logada precisa fazer agora nesta frente.
  function passoAgora(fr) {
    const s = state[fr], st = s.fluxo.status, f1 = fr === 'f1';
    const exec = podeExecutar(), aprov = s.res && podeAprovar(s);
    const quemAprova = s.valPor || 'a aprovadora';
    if (!s.res) return exec
      ? { vez: true, t: 'Subir os relatórios e processar', p: f1
        ? ['Escolha a rotina (Faturamento no 1º dia útil, Baixas no 4º dia útil) e a competência.', 'Arraste os três relatórios: Integração do Protheus, Movimentação Contábil do Lyceum e Razão do Protheus. Pode ser um Excel só, com as abas.', 'Clique em "Processar conferência". Os arquivos são lidos no seu computador e só o resultado vai para o portal.']
        : ['Escolha a competência.', 'Arraste o Razão do Protheus (contas de resultado) e a Base de Alunos do BI. Pode ser a exportação direta do BI (aba Export), sem tratar. A lista de alunos do Lyceum é opcional.', 'Clique em "Gerar resumo".'] }
      : { vez: false, t: 'Aguardando a executora', p: ['A executora sobe os relatórios e processa. Quando ela enviar para aprovação, a conferência aparece na sua fila de trabalho.'] };
    if (st === 'rascunho') return exec
      ? { vez: true, t: f1 ? 'Conferir e registrar as decisões' : 'Conferir o resumo', p: f1
        ? ['Na Visão geral, veja os indicadores e a matriz unidade x dia. As células vermelhas são os dias e as unidades com pendência: o clique leva para essas pendências. Os tipos sem regra ficam em "Regras aplicadas".', 'Na aba "Pendências", registre uma decisão para cada operação: Reprocessar, Justificar, Criar regra ou Abrir chamado, com observação quando ajudar. O filtro "Sem decisão" mostra o que falta. Tudo é salvo sozinho.', `Clique em "Enviar para aprovação" na faixa do topo ou na aba "Aprovação", onde você escolhe ${esc(quemAprova)} e deixa um comentário. Dá para enviar sem todas as decisões: o portal avisa quantas faltam.`]
        : ['Na Visão geral, confira os indicadores e o consolidado (o detalhe por unidade fica na sub-aba ao lado).', 'Na aba "Check e exceções", veja o razão x resumo, os alunos BI x resumo e os lançamentos sem aluno, fora das unidades ou sem tópico.', `Clique em "Enviar para aprovação" na faixa do topo ou na aba "Aprovação", onde você escolhe ${esc(quemAprova)}.`] }
      : { vez: false, t: 'Em conferência com a executora', p: ['A executora está registrando as decisões. Quando ela enviar, a conferência aparece na sua fila de trabalho.'] };
    if (st === 'devolvido') return exec
      ? { vez: true, t: 'Ajustar o que foi devolvido', p: ['Leia o motivo da devolução na aba "Aprovação". Os itens em desacordo aparecem em vermelho nas tabelas, com a observação da aprovadora.', 'Ajuste as decisões. Se precisar de arquivos novos, suba e processe de novo em "Arquivos de entrada", na aba "Relatórios": o trâmite e o aval dos itens que continuam são mantidos.', 'Clique em "Reenviar para aprovação" na faixa do topo ou na aba "Aprovação".'] }
      : { vez: false, t: 'Devolvido para a executora', p: ['A conferência voltou para ajuste. Quando a executora reenviar, ela aparece na sua fila de trabalho, já filtrada nos itens em desacordo.'] };
    if (st === 'em_aprovacao') return aprov
      ? { vez: true, t: 'Dar o aval e decidir', p: [`Na aba "Aprovação", no painel "Aval da aprovadora", avalie cada item: De acordo (tecla A) ou Não de acordo (tecla N). Use as setas para navegar. Ao marcar de acordo, o portal já vai para o próximo item.`, 'Em item com problema, marque Não de acordo e escreva a observação: ela volta junto com a devolução.', 'Em "Decisão final", logo abaixo do painel, marque a confirmação de que revisou e clique em "Aprovar". Se algum item estiver em desacordo, use "Devolver para ajuste".'] }
      : { vez: false, t: `Com ${esc(quemAprova)} para aprovação`, p: [enviouEu(s) && separaFuncoes() && papel() !== 'admin' ? 'Você enviou esta conferência e os parâmetros pedem aprovação por outra pessoa. Enquanto isso, as decisões ficam travadas.' : 'A aprovadora está dando o aval item a item. Se ela devolver, a conferência volta para a sua fila com os itens marcados.'] };
    return { vez: true, t: 'Aprovado: pegar o resultado final', p: [`Na aba "Relatórios", baixe o relatório em HTML (com o carimbo da aprovação) e o Excel${f1 ? ', e a lista de reprocessamento só com os dias e unidades pendentes' : ' com uma aba por unidade'}.`, 'O relatório também fica guardado no "Histórico de aprovações" para qualquer pessoa reabrir.', 'Para conferir outra rotina ou outra competência, clique em "+ Nova conferência" no topo da página. Esta aprovação continua guardada no histórico.'] };
  }

  // ---------- abas por assunto ----------
  // Cada frente tem cinco abas fixas; o andamento do trabalho fica numa barra fixa logo abaixo delas.
  const ABAS = {
    f1: [['visao', 'Visão geral'], ['pend', 'Pendências'], ['regras', 'Regras aplicadas'], ['aprov', 'Aprovação'], ['rel', 'Relatórios']],
    f2: [['visao', 'Visão geral'], ['chk', 'Check e exceções'], ['regras', 'Regras aplicadas'], ['aprov', 'Aprovação'], ['rel', 'Relatórios']],
  };
  const ALVO_ABA = { 'sec-visao': 'visao', 'sec-cons': 'visao', 'sec-det': 'visao', 'sec-pend': 'pend', 'sec-pre': 'regras', 'sec-just': 'regras', 'sec-regras': 'regras', 'sec-check': 'chk', 'sec-aprov': 'aprov', 'sec-tramite': 'aprov', 'sec-final': 'rel', 'sec-reproc': 'rel', 'sec-arquivos': 'rel' };
  const ALVO_SUB = { 'sec-cons': 'cons', 'sec-det': 'det' };
  const abaDoAlvo = (alvo) => (/^(decisao|avalws)-/.test(alvo) ? 'aprov' : ALVO_ABA[alvo] || null);
  const chaveAba = (s) => (s.res ? 'r' : 'x') + s.fluxo.status;
  // Aba de abertura conforme a situação: rascunho na área de trabalho, aprovação e devolução em Aprovação, aprovado em Relatórios.
  function abaAuto(fr) {
    const st = state[fr].fluxo.status;
    if (st === 'em_aprovacao' || st === 'devolvido') return 'aprov';
    if (st === 'aprovado') return 'rel';
    return fr === 'f1' ? 'pend' : 'chk';
  }
  // A aba escolhida vale enquanto a conferência não muda de situação; depois volta para a aba da vez.
  const abaAtual = (fr) => { const s = state[fr]; return s.res && s.aba && s.abaKey === chaveAba(s) && ABAS[fr].some(([id]) => id === s.aba) ? s.aba : abaAuto(fr); };
  function irAba(fr, aba, sub) { const s = state[fr]; s.aba = aba; s.abaKey = chaveAba(s); if (sub) s.sub = sub; }

  // Quantas pendências da Frente 1 já têm decisão.
  function progDecisoes() {
    const s = state.f1, p = s.res ? s.res.pendencias : [];
    const feitas = p.filter((x) => (s.decisoes[x.idOp] || {}).decisao).length;
    return { feitas, total: p.length, faltam: p.length - feitas };
  }
  const difsF2 = (r) => r.unidades.filter((u) => Math.abs(u.check.difFaturamento) > 0.05 || u.check.difAlunos !== 0);

  // Linha de apoio de cada aba (o número que importa ali) e a marca: alerta (laranja) ou ok (verde).
  function infoAbas(fr) {
    const s = state[fr], r = s.res, st = s.fluxo.status, edita = st === 'rascunho' || st === 'devolvido';
    const ca = contagemAval(fr);
    const aprov = { t: STATUS_FLUXO[st][1], m: (st === 'devolvido' && podeExecutar()) || (st === 'em_aprovacao' && podeAprovar(s)) ? 'alerta' : st === 'aprovado' ? 'ok' : '', n: st === 'em_aprovacao' ? ca.sem || null : st === 'devolvido' ? ca.nao || null : null };
    const rel = { t: st === 'aprovado' ? 'relatório e Excel liberados' : 'liberados após a aprovação', m: st === 'aprovado' ? 'ok' : '', n: null };
    if (fr === 'f1') {
      const k = r.kpis, d = progDecisoes();
      return {
        visao: { t: `${int(k.total)} operações · ${int(k.pendentes)} pendentes`, m: '', n: k.pendentes || null },
        pend: { t: d.total ? `${int(d.feitas)} de ${int(d.total)} com decisão` : 'nenhuma pendência', m: !d.faltam ? 'ok' : edita ? 'alerta' : '', n: d.total ? (d.faltam || d.total) : null },
        regras: { t: `${r.semRegra.length ? int(r.semRegra.length) + ' tipo(s) sem regra' : 'todos os tipos com regra'} · ${int(k.justificado)} justificadas`, m: r.semRegra.length ? 'alerta' : '', n: r.semRegra.length || null },
        aprov, rel,
      };
    }
    const difs = difsF2(r), re = (r.realocacoes || []).length, aj = (r.ajustesAplicados || []).length;
    return {
      visao: { t: `${int(r.unidades.length)} unidades · ${int(r.topicos.length)} tópicos`, m: '', n: r.unidades.length },
      chk: { t: difs.length ? `${int(difs.length)} unidade(s) com diferença` : `${int(r.unidades.length)} de ${int(r.unidades.length)} unidades batem`, m: difs.length ? 'alerta' : 'ok', n: difs.length || null },
      regras: { t: re || aj ? `${int(re)} realocação(ões) · ${int(aj)} ajuste(s)` : 'nenhuma aplicada', m: '', n: re + aj || null },
      aprov, rel,
    };
  }
  function abasInner(fr) {
    const atual = abaAtual(fr), info = infoAbas(fr);
    return ABAS[fr].map(([id, nome]) => {
      const i = info[id], on = id === atual;
      return `<button type="button" role="tab" class="et ${on ? 'on' : ''}" data-action="aba" data-fr="${fr}" data-v="${id}" aria-selected="${on}" title="${esc(i.t)}"><b>${esc(nome)}</b>${i.n != null ? `<span class="bdg ${i.m === 'alerta' ? '' : i.m === 'ok' ? 'ok' : 'mute'}">${int(i.n)}</span>` : ''}</button>`;
    }).join('');
  }
  const barraProg = (feito, total, nao = 0) => `<span class="and-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${feito}"><i style="width:${total ? ((feito - nao) / total) * 100 : 0}%"></i>${nao ? `<i class="n" style="width:${(nao / total) * 100}%"></i>` : ''}</span>`;
  // Quatro passos clicáveis: Arquivos, Conferência, Aprovação e Relatório final.
  function passos4(fr) {
    const s = state[fr], st = s.res ? s.fluxo.status : 'vazio', f1 = fr === 'f1';
    let conf = ['fut', 'Depois dos arquivos'], ap = ['fut', 'Depois do envio'];
    if (st === 'rascunho' || st === 'devolvido') {
      const falta = f1 ? progDecisoes().faltam : difsF2(s.res).length;
      conf = ['agora', st === 'devolvido' ? 'Devolvida: ajustar' : !falta ? 'Pronta para enviar' : f1 ? `Faltam ${int(falta)} decisões` : `${int(falta)} unidade(s) com diferença`];
      if (st === 'devolvido') ap = ['volta', 'Devolvida por ' + s.fluxo.devolucao.por];
    } else if (s.res) conf = ['ok', 'Enviada'];
    if (st === 'em_aprovacao') { const c = contagemAval(fr); ap = ['agora', `Com a aprovadora · ${int(c.sim + c.nao)} de ${int(c.total)}`]; }
    if (st === 'aprovado') ap = ['ok', 'Aprovada'];
    const itens = [
      ['Arquivos', s.res ? ['ok', 'Carregados'] : ['agora', 'Suba e processe'], 'data-action="ir-secao" data-alvo="sec-arquivos"'],
      ['Conferência', conf, `data-action="aba" data-v="${f1 ? 'pend' : 'chk'}"`],
      ['Aprovação', ap, 'data-action="aba" data-v="aprov"'],
      ['Relatório final', st === 'aprovado' ? ['ok', 'Liberado'] : ['fut', 'Depois da aprovação'], 'data-action="aba" data-v="rel"'],
    ];
    return itens.map(([t, [c, info], acao], i) => `<li><button type="button" class="ps ps-${c}" ${s.res ? acao + ` data-fr="${fr}"` : 'disabled'} ${c === 'agora' ? 'aria-current="step"' : ''}><span class="bola" aria-hidden="true">${c === 'ok' ? '✓' : c === 'volta' ? '!' : i + 1}</span><span class="ps-tx"><b>${t}</b><small>${esc(info)}</small></span></button></li>`).join('');
  }
  // Faixa "de quem é a vez", com um único botão laranja para o próximo passo.
  function vezInner(fr) {
    const s = state[fr], f1 = fr === 'f1', exec = podeExecutar(), g = passoAgora(fr), st = s.res ? s.fluxo.status : 'vazio';
    const B = (txt, attrs) => `<button type="button" class="btn p" ${attrs}>${txt}</button>`;
    let tit = '', det = '', bar = '', bt = '', calma = false;
    if (!s.res) {
      if (exec) { tit = 'Sua vez.'; det = f1 ? 'Escolha a rotina e a competência, suba os três relatórios e processe.' : 'Suba o razão e a base de alunos e gere o resumo.'; bt = B('Escolher arquivos', `data-action="upload" data-alvo="${fr}"`); }
      else { calma = true; tit = 'Com a executora.'; det = 'Ela sobe os relatórios e processa. Quando enviar, a conferência aparece na sua fila.'; }
    } else if (st === 'rascunho' || st === 'devolvido') {
      const dev = st === 'devolvido';
      if (f1) {
        const d = progDecisoes(); det = d.total ? `${int(d.feitas)} de ${int(d.total)} decisões registradas.` : 'Nenhuma pendência para decidir.'; if (d.total) bar = barraProg(d.feitas, d.total);
        if (exec) { tit = dev ? 'Devolvido para você.' : d.faltam ? 'Sua vez.' : 'Tudo decidido.'; bt = d.faltam ? B('Decidir a próxima', 'data-action="f1-proxima"') : B(dev ? 'Reenviar para aprovação' : 'Enviar para aprovação', 'data-action="fluxo-enviar" data-fr="f1"'); }
      } else {
        const n = s.res.unidades.length, df = difsF2(s.res).length; det = `Check: ${int(n - df)} de ${int(n)} unidades batem.`; bar = barraProg(n - df, n);
        if (exec) { tit = dev ? 'Devolvido para você.' : 'Sua vez.'; bt = B(dev ? 'Reenviar para aprovação' : 'Enviar para aprovação', 'data-action="fluxo-enviar" data-fr="f2"'); }
      }
      if (dev) det = `${esc(s.fluxo.devolucao.por)} devolveu em ${esc(s.fluxo.devolucao.em)}. ${det}`;
      if (!exec) { calma = true; tit = 'Com a executora.'; det += ' Você pode consultar e comentar enquanto isso.'; }
    } else if (st === 'em_aprovacao') {
      const c = contagemAval(fr); bar = barraProg(c.sim + c.nao, c.total, c.nao);
      det = `${int(c.sim + c.nao)} de ${int(c.total)} itens avaliados${c.nao ? ` · ${int(c.nao)} não de acordo` : ''}.`;
      if (podeAprovar(s)) { tit = 'Sua vez. Confira os itens e dê o aval.'; bt = B('Dar o aval', `data-action="ir-secao" data-fr="${fr}" data-alvo="avalws-${fr}"`); }
      else { calma = true; tit = `Com ${esc(s.valPor || 'a aprovadora')}.`; det += ' Você pode consultar e comentar enquanto isso.'; }
    } else { tit = 'Conferência concluída.'; det = `Aprovada por ${esc(s.fluxo.aprovacao.por)} em ${esc(s.fluxo.aprovacao.em)}.`; bt = B('Abrir relatório', `data-action="fluxo-abrir" data-fr="${fr}"`); }
    const como = `<details class="vez-como"><summary>Como fazer</summary><p class="small"><b>${g.t}</b></p><ol>${g.p.map((x) => `<li>${x}</li>`).join('')}</ol><a href="#guia" class="small">Como funciona o fluxo</a></details>`;
    return { html: `<div class="vez-tx"><b>${tit}</b> <span>${det}</span></div>${bar}${bt}${como}`, calma };
  }
  // Esqueleto comum das frentes com conferência: o mesmo cabeçalho, as mesmas abas e a mesma faixa.
  function cabConf(fr, titulo, texto) {
    const s = state[fr], f1 = fr === 'f1', v = vezInner(fr);
    const kick = `Frente ${f1 ? '1 · ' + ROT_NOME(rotinaAberta()) : '2'} · ${compBR(s.competencia)}`;
    return `<section class="conf" id="cab-${fr}" aria-label="Andamento da conferência">
      <div class="conf-topo"><div><div class="kicker">${esc(kick)}</div><h1>${esc(titulo)}</h1>${texto ? `<p>${texto}</p>` : ''}</div><div class="conf-dir">${s.res ? pillFluxo(s) : pill('mute', 'Aguardando arquivos')}${botaoNova(fr)}</div></div>
      <ol class="passos4" id="passos-${fr}">${passos4(fr)}</ol>
      <div class="vez-faixa ${v.calma ? 'calma' : ''}" id="vez-${fr}">${v.html}</div></section>` +
      (s.res ? `<nav class="etapas abas" role="tablist" aria-label="Assuntos da conferência" id="abas-${fr}">${abasInner(fr)}</nav>` : '');
  }
  // Atualiza os passos, a faixa, as abas e os contadores sem redesenhar a página (mantém rolagem e foco).
  function atualizaAndamento(fr) {
    if (!state[fr].res) return;
    const ps = document.getElementById('passos-' + fr); if (ps) ps.innerHTML = passos4(fr);
    const vz = document.getElementById('vez-' + fr);
    if (vz) { const aberto = !!vz.querySelector('details.vez-como[open]'), v = vezInner(fr); vz.innerHTML = v.html; vz.classList.toggle('calma', v.calma); if (aberto) vz.querySelector('details.vez-como').open = true; }
    const ab = document.getElementById('abas-' + fr); if (ab) ab.innerHTML = abasInner(fr);
    if (fr === 'f1') { const ch = document.getElementById('chips-f1'); if (ch) ch.innerHTML = chipsF1(state.f1.res); const at = document.getElementById('ativos-f1'); if (at) at.innerHTML = ativosF1(state.f1.res); }
    atualizaMenu(state.rota);
  }
  // Gráfico de barras clicável: cada barra abre a lista já filtrada.
  function barras(titulo, itens, cls = '') {
    const max = Math.max(1, ...itens.map((x) => x[1]));
    return `<div class="graf"><div class="graf-t">${titulo}</div>${itens.length ? itens.map(([rot, n, attrs, c, val]) => `<button type="button" class="gb" ${attrs} title="${esc(rot)}: ${esc(val || int(n))}"><span class="gb-l">${esc(rot)}</span><span class="gb-b"><i class="${c || cls}" style="width:${(n / max) * 100}%"></i></span><span class="gb-n">${esc(val || int(n))}</span></button>`).join('') : '<p class="small muted">Nada a mostrar.</p>'}</div>`;
  }
  function subAbas(fr, lista, atual) {
    return `<div class="subabas" role="tablist">${lista.map(([id, nome, qtd]) => `<button type="button" role="tab" aria-selected="${id === atual}" class="${id === atual ? 'on' : ''}" data-action="sub" data-fr="${fr}" data-v="${id}">${esc(nome)}${qtd != null ? ` <span class="ct">${esc(qtd)}</span>` : ''}</button>`).join('')}</div>`;
  }
  // Sem conferência processada, a frente mostra só o envio dos arquivos, com o passo a passo recolhido.
  function vGuia() {
    const voce = R.ativo ? `<p class="small muted" style="margin-top:6px">Você entrou como <b>${esc(NOME_PAPEL[papel()] || '')}</b>.</p>` : '';
    const etapa = (n, t, quem, itens) => `<li class="g-etapa"><span class="g-n">${n}</span><div><h3>${t}</h3><p class="small muted">${quem}</p><ul>${itens.map((x) => `<li>${x}</li>`).join('')}</ul></div></li>`;
    return cabecalho('Ajuda', 'Como funciona o portal', 'Quem executa sobe e confere, quem aprova dá o aval item a item, e só depois da aprovação sai o resultado final.') + voce +
      `<div class="card"><div class="card-head"><h2>As quatro etapas</h2></div><ol class="g-etapas">
        ${etapa(1, 'Envio dos arquivos', 'Executora', ['Frente 1 (Conferência da Integração): rotina Faturamento no 1º dia útil e Baixas no 4º dia útil. Relatório de Integração do Protheus, Movimentação Contábil do Lyceum e Razão do Protheus.', 'Frente 2 (Resumo de Tópicos): mensal. Razão do Protheus (contas de resultado) e Base de Alunos do BI, que pode ser a exportação direta do BI, sem tratar. O portal usa os ativos (ATIVOS_HOJE), o tipo de aluno e a unidade (Medicina na unidade MED, os demais cursos na EXMED/ODON). A lista de alunos do Lyceum é opcional.', 'Os arquivos são lidos no computador de quem sobe e não vão para o servidor. Só o resultado da conferência fica guardado no portal.'])}
        ${etapa(2, 'Conferência', 'Executora', ['O portal cruza as bases e organiza o resultado em cinco abas: Visão geral, a área de trabalho (Pendências na Frente 1, Check e exceções na Frente 2), Regras aplicadas, Aprovação e Relatórios.', 'No topo, os quatro passos e a faixa de quem é a vez mostram quanto falta e têm o botão do próximo passo.', 'Na Frente 1, a executora registra uma decisão para cada pendência: Reprocessar, Justificar, Criar regra ou Abrir chamado. Dá para marcar várias e decidir em lote, e clicar na linha abre o painel da operação. Tudo é salvo sozinho.', 'Pela faixa do topo ou na aba "Aprovação", ela escolhe a aprovadora e clica em "Enviar para aprovação". Dá para enviar sem todas as decisões: o portal avisa quantas faltam.'])}
        ${etapa(3, 'Aprovação', 'Aprovadora (Raquel)', ['A conferência aparece na fila de trabalho dela, com o painel "Aval da aprovadora" na aba "Aprovação" da frente.', 'Ela avalia cada item: De acordo ou Não de acordo, com observação. Atalhos: A, N e as setas.', 'Para aprovar, todos os itens precisam estar de acordo e ela marca a confirmação de que revisou. Se algo estiver errado, ela devolve: a conferência volta para a executora com os itens e as observações.'])}
        ${etapa(4, 'Resultado final', 'Todas as pessoas', ['Depois da aprovação, a aba "Relatórios" libera o relatório final em HTML (com o carimbo da aprovação, o trâmite e o aval item a item) e o Excel.', 'O relatório fica no "Histórico de aprovações" e pode ser reaberto por qualquer pessoa do portal.'])}
      </ol></div>
      <div class="card"><div class="card-head"><h2>As cinco abas de cada frente</h2></div><div class="g-abas">
        <div><b>Visão geral</b><span>Indicadores e o resumo do mês. Na Frente 1, a matriz unidade x dia.</span></div>
        <div><b>Pendências ou Check</b><span>A área de trabalho: decisões (uma a uma ou em lote) e o painel da operação ao lado.</span></div>
        <div><b>Regras aplicadas</b><span>O que o portal resolveu sozinho e o que ficou sem regra.</span></div>
        <div><b>Aprovação</b><span>Envio, aval item a item, decisão final e o trâmite em linha do tempo.</span></div>
        <div><b>Relatórios</b><span>Relatório final e Excel, liberados depois da aprovação, e os arquivos de entrada.</span></div>
      </div><p class="small muted" style="margin-top:12px">No topo de cada conferência ficam os quatro passos (Arquivos, Conferência, Aprovação e Relatório final, cada um leva à sua aba) e a faixa de quem é a vez, com quanto falta e um botão laranja para o próximo passo.</p></div>
      <div class="grid f" style="margin-bottom:16px">
        <div class="card" style="margin:0"><div class="card-head"><h2>Executora</h2></div><ul class="g-lista"><li>Sobe os relatórios e processa</li><li>Registra as decisões das pendências</li><li>Envia e reenvia para aprovação</li><li>Ajusta as regras e os parâmetros</li><li>Baixa o resultado final</li></ul></div>
        <div class="card" style="margin:0"><div class="card-head"><h2>Aprovadora</h2></div><ul class="g-lista"><li>Dá o aval em cada item</li><li>Aprova ou devolve para ajuste</li><li>Consulta regras e histórico</li><li>Baixa o resultado final</li></ul></div>
        <div class="card" style="margin:0"><div class="card-head"><h2>Administradora</h2></div><ul class="g-lista"><li>Faz tudo o que as outras fazem</li><li>Cadastra as pessoas e define o perfil</li><li>Gera nova senha temporária</li><li>Desativa quem sai do processo</li></ul></div>
      </div>
      <div class="card"><div class="card-head"><h2>Regras que o portal garante</h2></div><ul class="g-lista">
        <li>A mesma pessoa pode executar e aprovar. Se a administradora ligar "aprovação por outra pessoa" em Usuários, quem envia não aprova a própria conferência.</li>
        <li>Enquanto a frente está com a aprovadora, ninguém reprocessa nem muda as decisões.</li>
        <li>Aprovação só com todos os itens de acordo e com a confirmação marcada. Devolução precisa de item em desacordo ou de um parecer.</li>
        <li>O relatório final só é liberado depois da aprovação e não pode ser trocado depois.</li>
        <li>Toda aprovação e devolução fica registrada no histórico, com quem fez e quando.</li>
      </ul></div>
      <div class="card"><div class="card-head"><h2>Dúvidas comuns</h2></div><dl class="g-faq">
        <dt>A Frente 3 (Base Consolidada) segue o mesmo fluxo?</dt><dd>Nesta primeira versão, não por inteiro. Ela lê a base do mês, preenche as colunas e mostra as exceções, mas roda só no navegador: não fica salva e ainda não vai para aprovação. O Excel sai como prévia.</dd>
        <dt>Esqueci a senha ou fui bloqueada.</dt><dd>Depois de 5 senhas erradas o acesso fica bloqueado por 15 minutos. A administradora pode gerar uma nova senha temporária na tela "Usuários".</dd>
        <dt>A tela não mostra o que a outra pessoa acabou de fazer.</dt><dd>Clique em "Atualizar" na fila de trabalho ou troque de página no menu: o portal busca a situação mais recente.</dd>
        <dt>Preciso corrigir algo depois de aprovado.</dt><dd>Suba os relatórios de novo e processe: começa uma conferência nova, que passa pelo mesmo fluxo. A aprovada continua no histórico.</dd>
        <dt>Aparece "Salvando..." no topo.</dt><dd>As decisões e o aval são salvos sozinhos em poucos segundos. Espere aparecer "Salvo às..." antes de fechar a página.</dd>
      </dl></div>`;
  }

  // ======================================================== FRENTE 1
  const F1_ARQS = [['integracao', 'Relatório de Integração (Protheus)'], ['movLyceum', 'Movimentação Contábil (Lyceum)'], ['razao', 'Razão (Protheus)']];

  function vFrente1() {
    const s = state.f1;
    const pronto = F1_ARQS.every(([t]) => s.reports[t] && s.reports[t].rows);
    const tabelasNoArquivo = s.reports.tipoOperacao || s.reports.regra;
    let html = cabConf('f1', 'Conferência da Integração',
      'Confere se tudo que foi gerado no Lyceum subiu para o Protheus e entrou no razão. O "verde" da integração não basta: só o cruzamento com o razão confirma.');
    const upInner = `<div class="row" style="margin-bottom:16px">
        <div class="fld"><span class="small" style="font-weight:600;color:var(--ink-2)">Rotina</span>
          <div class="seg" role="group" aria-label="Rotina">
            <button type="button" data-action="f1-rotina" data-v="Faturamento" class="${s.rotina === 'Faturamento' ? 'on' : ''}">Faturamento · 1º dia útil</button>
            <button type="button" data-action="f1-rotina" data-v="Baixa" class="${s.rotina === 'Baixa' ? 'on' : ''}">Baixas · 4º dia útil</button>
          </div></div>
        <label class="fld">Competência<input type="month" data-bind="f1.competencia" value="${esc(s.competencia)}"></label>
      </div>
      <div class="drop" role="button" tabindex="0" data-action="upload" data-alvo="f1">${iconeUpload}
        <strong>Arraste os relatórios aqui ou clique para escolher</strong>
        <span class="small muted">Integração do Protheus, Movimentação Contábil do Lyceum e Razão do Protheus. Pode ser um arquivo por relatório ou um único Excel com as abas.</span></div>
      ${listaArquivos(s.reports, F1_ARQS)}
      ${tabelasNoArquivo ? `<div class="alert info" style="margin-top:14px"><div><b>O arquivo também traz ${s.reports.tipoOperacao ? 'a tabela de Tipos de Operação' : ''}${s.reports.tipoOperacao && s.reports.regra ? ' e ' : ''}${s.reports.regra ? 'a tabela de Regras' : ''}.</b>Você pode atualizar os parâmetros do portal com ela (as condições já cadastradas são mantidas).</div><button class="btn ghost sm" data-action="f1-importar-tabelas" style="margin-left:auto">Atualizar parâmetros</button></div>` : ''}
      <div class="btns" style="margin-top:16px">
        <button class="btn" data-action="f1-processar" ${pronto ? '' : 'disabled'}>Processar conferência</button>
        ${Object.keys(s.reports).length ? '<button class="btn ghost" data-action="f1-limpar">Limpar arquivos</button>' : ''}
        ${pronto ? '' : '<span class="small muted">Suba os 3 relatórios para liberar o processamento.</span>'}
      </div>`;
    const resumoArq = `${F1_ARQS.filter(([t]) => s.reports[t]).length} relatórios · ${s.rotina === 'Baixa' ? 'Baixas' : 'Faturamento'} · ${compBR(s.competencia)}${s.conf ? ' · processado por ' + esc(s.conf.criado_por) + ' em ' + esc(s.conf.criado_em) : ''}`;
    if (!s.res) return html + cardUpload('Relatórios do dia', s, upInner, resumoArq);
    const r = s.res, k = r.kpis, aba = abaAtual('f1');
    html += avisoRotina();

    // Visão geral: indicadores, alerta, matriz unidade x dia e o informativo sem origem no Lyceum.
    if (aba === 'visao') {
      html += `<div class="card" id="sec-visao"><div class="card-head"><h2>${esc('Conferência · ' + (r.rotina === 'Baixa' ? 'Baixas' : 'Faturamento') + ' · ' + compBR(s.competencia))}</h2></div>
      <div class="grid k" style="margin-bottom:18px">
        ${kpi('Operações no escopo (Lyceum)', int(k.total), brl(k.valorTotal))}
        ${kpi('Contabilizadas', int(k.contabilizado), pct(k.contabilizado, k.total) + ' do total', 'ok')}
        ${kpi('Justificadas por regra', int(k.justificado), brl(k.valor_justificado))}
        ${kpi('Pendentes', int(k.pendentes), brl(k.valorPendente), k.pendentes ? 'bad' : 'ok')}
        ${kpi('Integradas sem origem no Lyceum', int(k.semOrigem), 'informativo', k.semOrigem ? 'warn' : '')}
      </div>
      ${k.pendentes ? `<div class="alert bad"><div><b>${int(k.pendentes)} operação(ões) pendente(s) em ${r.reprocessar.length} combinação(ões) de unidade e dia.</b>${int(k.nao_integrado)} não integraram · ${int(k.nao_contabilizado)} integraram mas não estão no razão · ${int(k.erro)} com erro na integração.</div><button type="button" class="btn sm" data-action="aba" data-fr="f1" data-v="pend" style="margin-left:auto">Ver pendências</button></div>`
        : `<div class="alert ok"><div><b>Tudo conferido.</b>Todas as operações do escopo estão contabilizadas no razão ou justificadas por regra.</div></div>`}
      ${k.pendentes ? `<div class="g2">${graficosF1(r)}</div>` : ''}
      <h3 style="margin:18px 0 10px">Unidade x dia <span class="small muted" style="font-weight:400">· clique numa célula vermelha para ver essas pendências</span></h3>
      ${matriz(r)}
      </div>`;
      if (r.semOrigem.length) {
        html += `<div class="card"><div class="box aberto"><div class="box-t">Integrado no Protheus sem origem na movimentação do Lyceum (${int(r.semOrigem.length)}) · informativo</div>
        <div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Filial</th><th>Dia</th><th>ID operação</th><th>Tipo</th><th class="num">Valor</th><th>Histórico</th></tr></thead><tbody>${r.semOrigem.slice(0, 300).map((x) => `<tr><td>${esc(x.filial)}</td><td>${esc(dataBR(x.dia))}</td><td class="mono">${esc(x.idOp)}</td><td>${esc(x.tipoOp)} · ${esc(x.descTipoOp)}</td><td class="num">${brl(x.valor)}</td><td class="small">${esc(x.historico)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
      }
      return html;
    }

    if (aba === 'pend') { const po = painelOp(r); return html + `<div class="duo ${po ? 'com-op' : ''}">${cardPendencias(r)}${po}</div>`; }

    // Regras aplicadas: a pré-análise (tipos sem regra) e as justificadas automaticamente.
    if (aba === 'regras') {
      html += `<div class="card" id="sec-pre"><div class="card-head"><h2>Pré-análise das regras</h2><a class="btn ghost sm" href="#regras">Ver regras</a></div>` +
        (r.semRegra.length ? `<div class="alert warn"><div><b>${r.semRegra.length} tipo(s) de operação do Lyceum sem regra cadastrada.</b>Essas operações cairiam na conta lixo e não sobem para o Protheus. Avaliar a criação de regra no Agiros.</div></div>
          <div class="tbl-wrap"><table><thead><tr><th>Tipo</th><th>Nome</th><th class="num">Operações</th><th class="num">Valor</th></tr></thead><tbody>${r.semRegra.map((x) => `<tr><td>${esc(x.tipoOp)}</td><td>${esc(x.nome)}</td><td class="num">${int(x.qtd)}</td><td class="num">${brl(x.valor)}</td></tr>`).join('')}</tbody></table></div>`
          : `<div class="alert ok"><div><b>Todos os tipos de operação do Lyceum têm regra cadastrada.</b>Nenhuma operação vai para a conta lixo por falta de regra.</div></div>`) +
        `<p class="small muted">Fora do escopo desta rotina: ${int(k.naoContabiliza)} operações marcadas como "Não contabiliza" na tabela de tipos de operação.</p></div>`;
      const just = agrupar(r.justificados, (j) => j.tipoOp, (j) => ({ tipoOp: j.tipoOp, nome: j.nomeTipoOp, analise: j.regraAnalise, acao: j.regraAcao }));
      html += `<div class="card" id="sec-just"><div class="card-head"><h2>Justificadas automaticamente</h2><div class="btns">${pill('info', int(k.justificado) + ' operações')}</div></div>` +
        (just.length ? `<div class="tbl-wrap"><table><thead><tr><th>Tipo</th><th>Operação</th><th class="num">Qtd</th><th class="num">Valor</th><th>Regra aplicada</th><th>Ação</th>${avalHead(s)}</tr></thead><tbody>${just.map((g) => `<tr class="${classeAval('f1', 'j:' + g.tipoOp)}"><td>${esc(g.tipoOp)}</td><td>${esc(g.nome)}</td><td class="num">${int(g.qtd)}</td><td class="num">${brl(g.valor)}</td><td class="small">${esc(g.analise)}</td><td class="small">${esc(g.acao)}</td>${avalCells('f1', 'j:' + g.tipoOp)}</tr>`).join('')}</tbody></table></div>`
          : '<div class="empty">Nenhuma operação precisou de justificativa nesta conferência.</div>') + '</div>';
      return html;
    }

    const fl = cardFluxo('f1', s, [['f1-export', 'Conferência completa (Excel)']]);
    if (aba === 'aprov') return html + blocoAprovacao('f1') + fl.aprov + tramiteLinha('f1');
    // Relatórios: relatório final, Excel, lista de reprocessamento e, embaixo, os arquivos de entrada.
    return html + fl.fim + cardReprocessar(r, s) + cardUpload('Arquivos de entrada', s, upInner, resumoArq);
  }

  // A Frente 1 guarda uma conferência por vez. Pedir a outra rotina no menu nunca descarta a aberta.
  function avisoRotina() {
    const s = state.f1, quer = s.pedido;
    if (!quer || !s.res || rotinaAberta() === quer) return '';
    const st = s.fluxo.status, cur = ROT_NOME(rotinaAberta()), q = ROT_NOME(quer), sit = STATUS_FLUXO[st][1].toLowerCase();
    const msg = st === 'aprovado' ? `Ela já está aprovada e guardada no histórico. Você pode começar a de ${q}.`
      : st === 'em_aprovacao' ? `Ela está com a aprovadora. Espere a aprovação ou a devolução para começar a de ${q}.`
      : `Para não perder o trabalho em aberto, termine e envie a de ${cur} antes de começar a de ${q}.`;
    return `<div class="alert info" id="aviso-rotina"><div><b>A Frente 1 guarda uma conferência por vez, e a aberta é a de ${esc(cur)} (${esc(sit)}).</b>${esc(msg)}</div><div class="btns" style="margin-left:auto">${st === 'aprovado' && podeExecutar() ? `<button type="button" class="btn sm" data-action="f1-comecar" data-v="${esc(quer)}">Começar ${esc(q)}</button>` : ''}<a class="btn ghost sm" href="#frente1/${rotinaAberta() === 'Baixa' ? 'bx' : 'fat'}">Continuar na de ${esc(cur)}</a></div></div>`;
  }
  // Visão geral da Frente 1: onde estão as pendências (clique abre a lista filtrada).
  function graficosF1(r) {
    const k = r.kpis, porUn = new Map();
    r.pendencias.forEach((p) => porUn.set(p.filial, (porUn.get(p.filial) || 0) + 1));
    const un = [...porUn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return barras('Pendências por situação <span class="small muted">· clique para abrir a lista</span>', [['Não integrou', k.nao_integrado, 'data-action="f1-ir-pend" data-sit="nao_integrado"', 'bad'], ['Fora do razão', k.nao_contabilizado, 'data-action="f1-ir-pend" data-sit="nao_contabilizado"', 'warn'], ['Erro na integração', k.erro, 'data-action="f1-ir-pend" data-sit="erro"', 'bad']].filter((x) => x[1]))
      + barras(`Pendências por unidade${porUn.size > 8 ? ' <span class="small muted">· as 8 com mais</span>' : ''}`, un.map(([f, n]) => [nomeFilial(f), n, `data-action="f1-ir-pend" data-filial="${esc(f)}"`, 'info']));
  }

  function cardReprocessar(r, s) {
    const ok = s.fluxo.status === 'aprovado';
    return `<div class="card" id="sec-reproc"><div class="card-head"><h2>Lista de reprocessamento</h2><button class="btn ghost sm" data-action="f1-export-rep" ${ok ? '' : 'disabled'}>Baixar lista (Excel)</button></div>
      <p class="small muted" style="margin-bottom:10px">Só os dias e as unidades com pendência, nunca o período inteiro.${ok ? '' : ' O Excel é liberado depois da aprovação.'}</p>
      ${r.reprocessar.length ? `<div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Unidade</th><th>Dia</th><th class="num">Pendências</th><th class="num">Valor</th><th>Motivos</th></tr></thead><tbody>${r.reprocessar.map((x) => `<tr><td>${esc(nomeFilial(x.filial))}</td><td>${esc(dataBR(x.dia))}</td><td class="num">${int(x.qtd)}</td><td class="num">${brl(x.valor)}</td><td class="small">${esc(x.motivos)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nada a reprocessar: nenhuma pendência nesta conferência.</div>'}</div>`;
  }

  function agrupar(lista, chaveFn, baseFn) {
    const m = new Map();
    lista.forEach((x) => { const k = chaveFn(x); const g = m.get(k) || { ...baseFn(x), qtd: 0, valor: 0 }; g.qtd++; g.valor += x.valor; m.set(k, g); });
    return [...m.values()].sort((a, b) => b.qtd - a.qtd);
  }

  function matriz(r) {
    const m = r.matriz;
    return `<div class="tbl-wrap"><table class="mx"><thead><tr><th>Unidade</th>${m.dias.map((d) => `<th>${esc(diaMes(d))}</th>`).join('')}</tr></thead><tbody>` +
      m.filiais.map((f) => `<tr><td>${esc(nomeFilial(f))}</td>${m.dias.map((d) => {
        const c = m.cells[f + '|' + d];
        if (!c) return '<td><span class="c none">·</span></td>';
        if (c.pend) return `<td><button type="button" class="c bad" data-action="f1-cel" data-f="${esc(f)}" data-d="${esc(d)}" title="${esc(nomeFilial(f))} em ${esc(dataBR(d))}: ${c.pend} pendente(s) de ${c.total} · ${brl(c.valorPend)}">${c.pend}</button></td>`;
        return `<td><span class="c ok" title="${esc(nomeFilial(f))} em ${esc(dataBR(d))}: ${c.total} operações ok${c.just ? ' (' + c.just + ' justificadas)' : ''}">✓</span></td>`;
      }).join('')}</tr>`).join('') + '</tbody></table></div>';
  }

  const temDecisao = (p) => !!(state.f1.decisoes[p.idOp] || {}).decisao;
  function chipsF1(r) {
    const k = r.kpis, com = r.pendencias.filter(temDecisao).length, s = state.f1;
    const chips = [['todas', 'Todas', k.pendentes], ['sem_dec', 'Sem decisão', r.pendencias.length - com], ['com_dec', 'Decididas', com]];
    if (R.ativo) chips.push(['minhas', 'Minhas decisões', r.pendencias.filter((p) => minhaDecisao(s.decisoes[p.idOp])).length], ['ajuda', 'Preciso de ajuda', r.pendencias.filter((p) => temAjuda(s.decisoes[p.idOp])).length]);
    return chips.map(([v, t, n]) => `<button type="button" class="chip ${s.filtro === v ? 'on' : ''} ${v === 'sem_dec' ? 'chip-dec' : ''}" data-action="f1-filtro" data-v="${v}">${v === 'ajuda' ? '<span class="cv-ic aj" aria-hidden="true">?</span>' : ''}${esc(t)} · ${int(n)}</button>`).join('');
  }
  function listaPend(r) {
    const s = state.f1;
    let lista = r.pendencias;
    if (s.filtro === 'sem_dec') lista = lista.filter((p) => !temDecisao(p));
    else if (s.filtro === 'com_dec') lista = lista.filter(temDecisao);
    else if (s.filtro === 'minhas') lista = lista.filter((p) => minhaDecisao(s.decisoes[p.idOp]));
    else if (s.filtro === 'ajuda') lista = lista.filter((p) => temAjuda(s.decisoes[p.idOp]));
    if (s.sit) lista = lista.filter((p) => p.status === s.sit);
    if (s.filial) lista = lista.filter((p) => p.filial === s.filial);
    if (s.dia) lista = lista.filter((p) => p.dia === s.dia);
    if (s.busca) { const b = s.busca.toLowerCase(); lista = lista.filter((p) => [p.idOp, p.cobranca, p.aluno, p.nomeTipoOp, p.tipoOp, p.principCodLanc].join(' ').toLowerCase().includes(b)); }
    return lista;
  }
  const VISAO_F1 = { sem_dec: 'Sem decisão', com_dec: 'Decididas', minhas: 'Minhas decisões', ajuda: 'Preciso de ajuda' };
  // Filtros ativos, cada um com o x para tirar, e o "Limpar tudo".
  function ativosF1(r) {
    const s = state.f1, S = FAT.conferencia.STATUS, l = listaPend(r).length, at = [];
    if (VISAO_F1[s.filtro]) at.push(['filtro', VISAO_F1[s.filtro]]);
    if (s.sit) at.push(['sit', S[s.sit]]);
    if (s.filial) at.push(['filial', nomeFilial(s.filial)]);
    if (s.dia) at.push(['dia', dataBR(s.dia)]);
    if (s.busca) at.push(['busca', `"${s.busca}"`]);
    const conta = `<span class="conta">${int(l)} de ${int(r.pendencias.length)} pendência(s)</span>`;
    if (!at.length) return conta;
    return `<span class="small muted">Filtrando por</span>${at.map(([k, t]) => `<button type="button" class="chip f" data-action="f1-tirar" data-k="${k}" aria-label="Tirar o filtro ${esc(t)}">${esc(t)} <span aria-hidden="true">×</span></button>`).join('')}<button type="button" class="lnk" data-action="f1-limpar-filtros">Limpar tudo</button>${conta}`;
  }
  const densSeg = () => `<div class="seg dens-seg" role="group" aria-label="Densidade das tabelas"><button type="button" data-action="dens" data-v="conf" class="${state.dens === 'conf' ? 'on' : ''}">Confortável</button><button type="button" data-action="dens" data-v="comp" class="${state.dens === 'comp' ? 'on' : ''}">Compacta</button></div>`;
  // Barra da decisão em lote: aparece quando há pendência selecionada.
  function loteInner() {
    const s = state.f1, n = s.selec.size;
    if (!n) return '';
    return `<b>${int(n)} selecionada(s)</b><label class="lote-fld">Decisão<select data-bind="f1.loteDec" aria-label="Decisão para as selecionadas"><option value="">Escolha...</option>${DECISOES.map((o) => `<option ${s.loteDec === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
      <input type="text" data-bind="f1.loteObs" value="${esc(s.loteObs)}" placeholder="Observação (opcional, vale para todas)" aria-label="Observação para as selecionadas">
      <button type="button" class="btn sm" data-action="f1-lote-aplicar">Aplicar</button><button type="button" class="btn ghost sm" data-action="f1-lote-limpar">Limpar seleção</button>`;
  }
  function atualizaLote() {
    const el = document.getElementById('lote-f1'); if (!el) return;
    el.innerHTML = loteInner(); el.classList.toggle('on', state.f1.selec.size > 0);
    const all = document.querySelector('input[data-selall]');
    if (all && state.f1.res) { const l = listaPend(state.f1.res); all.checked = l.length > 0 && l.every((p) => state.f1.selec.has(p.idOp)); }
  }
  function cardPendencias(r) {
    const s = state.f1, S = FAT.conferencia.STATUS;
    const lista = listaPend(r), dec = podeDecidir(s), sel = s.selec;
    const todasSel = lista.length > 0 && lista.every((p) => sel.has(p.idOp));
    const LIM = 300;
    const k = r.kpis;
    return `<div class="card" id="sec-pend"><div class="card-head"><h2>Pendências</h2>${r.pendencias.length ? densSeg() : ''}</div>` +
      (r.pendencias.length ? `
      <div class="filtros2"><div class="chips" id="chips-f1" role="group" aria-label="Visões prontas">${chipsF1(r)}</div>
      <div class="row">
        <label class="fld grow">Buscar<input type="search" data-bind="f1.busca" value="${esc(s.busca)}" placeholder="ID, cobrança, aluno, tipo..."></label>
        <label class="fld">Situação<select data-bind="f1.sit"><option value="">Todas</option>${[['nao_integrado', k.nao_integrado], ['nao_contabilizado', k.nao_contabilizado], ['erro', k.erro]].map(([v, n]) => `<option value="${v}" ${s.sit === v ? 'selected' : ''}>${esc(S[v])} (${int(n)})</option>`).join('')}</select></label>
        <label class="fld">Unidade<select data-bind="f1.filial"><option value="">Todas</option>${r.matriz.filiais.map((f) => `<option value="${esc(f)}" ${s.filial === f ? 'selected' : ''}>${esc(nomeFilial(f))}</option>`).join('')}</select></label>
        <label class="fld">Dia<select data-bind="f1.dia"><option value="">Todos</option>${r.matriz.dias.map((d) => `<option value="${esc(d)}" ${s.dia === d ? 'selected' : ''}>${esc(dataBR(d))}</option>`).join('')}</select></label>
      </div>
      <div class="fl-ativos" id="ativos-f1">${ativosF1(r)}</div></div>
      <p class="small muted" style="margin-bottom:8px">${dec ? 'Marque a caixa da primeira coluna para decidir em lote. ' : ''}Clique na linha para ver a operação no painel ao lado, com Anterior e Próximo.</p>
      <div class="tbl-wrap tbl-scroll"><table><thead><tr><th class="ck">${dec ? `<input type="checkbox" data-selall="1" ${todasSel ? 'checked' : ''} title="Selecionar todas do filtro" aria-label="Selecionar as ${int(lista.length)} pendências do filtro">` : ''}</th>${avalHead(s)}<th>Situação</th><th>Unidade</th><th>Dia</th><th>ID operação</th><th>Tipo de operação</th><th class="num">Valor</th><th>Decisão</th><th>Observação</th><th>Cobrança</th><th>PRINCIP_COD_LANC</th></tr></thead><tbody>
      ${lista.slice(0, LIM).map((p) => { const d = s.decisoes[p.idOp] || {}, on = sel.has(p.idOp); return `<tr class="clic ${classeAval('f1', 'p:' + p.idOp)} ${s.op === p.idOp ? 'op-on' : ''} ${on ? 'sel' : ''}" data-action="f1-op" data-id="${esc(p.idOp)}" data-pend="${esc(p.idOp)}"><td class="ck">${dec ? `<input type="checkbox" data-selop="${esc(p.idOp)}" ${on ? 'checked' : ''} aria-label="Selecionar a operação ${esc(p.idOp)}">` : ''}</td>${avalCells('f1', 'p:' + p.idOp)}
        <td>${pill(p.status === 'erro' ? 'bad' : p.status === 'nao_contabilizado' ? 'warn' : 'bad', S[p.status])}</td>
        <td>${esc(p.filial)}</td><td>${esc(dataBR(p.dia))}</td><td class="mono">${esc(p.idOp)}<span class="cv-marcas" data-cvmark="${esc('f1|' + p.idOp)}">${marcasConv(d)}</span></td>
        <td>${esc(p.tipoOp)} · ${esc(p.nomeTipoOp)}${p.msgErro ? `<div class="small" style="color:var(--bad)">${esc(p.msgErro)}</div>` : ''}</td>
        <td class="num">${brl(p.valor)}</td>
        <td><select data-dec="${esc(p.idOp)}" ${dec ? '' : 'disabled'} aria-label="Decisão da operação ${esc(p.idOp)}"><option value="">-</option>${DECISOES.map((o) => `<option ${d.decisao === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td>
        <td><input type="text" data-obs="${esc(p.idOp)}" ${dec ? '' : 'disabled'} value="${esc(d.obs || '')}" aria-label="Observação da operação ${esc(p.idOp)}" style="min-width:160px"></td><td class="mono">${esc(p.cobranca)}</td><td class="small">${esc(p.principCodLanc)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="lote ${dec && sel.size ? 'on' : ''}" id="lote-f1" role="region" aria-label="Decisão em lote">${dec ? loteInner() : ''}</div>
      <p class="small muted" style="margin-top:8px">${lista.length > LIM ? `Mostrando ${LIM} de ${int(lista.length)}. A seleção de todas do filtro e a exportação trazem todas.` : `${int(lista.length)} pendência(s) no filtro.`}</p>
      <div class="box aberto"><div class="box-t">Resumo por tipo de operação</div><div class="tbl-wrap"><table><thead><tr><th>Situação</th><th>Tipo</th><th class="num">Qtd</th><th class="num">Valor</th></tr></thead><tbody>${r.porTipo.map((g) => `<tr><td>${esc(S[g.status])}</td><td>${esc(g.tipoOp)} · ${esc(g.nome)}</td><td class="num">${int(g.qtd)}</td><td class="num">${brl(g.valor)}</td></tr>`).join('')}</tbody></table></div></div>`
        : '<div class="empty">Nenhuma pendência.</div>') + '</div>';
  }
  // Vizinho da operação aberta na lista filtrada; se ela saiu do filtro, segue a ordem da lista completa.
  function vizinhoOp(d) {
    const s = state.f1, r = s.res; if (!r || !s.op) return null;
    const l = listaPend(r), i = l.findIndex((x) => x.idOp === s.op);
    if (i >= 0) return l[i + d] || null;
    const todas = r.pendencias, pos = new Map(todas.map((x, j) => [x.idOp, j])), j = pos.get(s.op);
    if (j == null) return null;
    return (d > 0 ? l.find((x) => pos.get(x.idOp) > j) : [...l].reverse().find((x) => pos.get(x.idOp) < j)) || null;
  }
  // Painel lateral da operação: os campos do aval, a decisão, a observação e a navegação no filtro.
  function painelOp(r) {
    const s = state.f1, S = FAT.conferencia.STATUS, p = s.op && r.pendencias.find((x) => x.idOp === s.op);
    if (!p) return '';
    const it = itensAval('f1').find((i) => i.key === 'p:' + p.idOp);
    const campos = it ? it.campos.filter(([k]) => !/da executora$|^Decidido por$/.test(k)) : [];
    const d = s.decisoes[p.idOp] || {}, ok = podeDecidir(s), a = s.aval['p:' + p.idOp];
    const l = listaPend(r), i = l.findIndex((x) => x.idOp === p.idOp), ant = vizinhoOp(-1), prox = vizinhoOp(1);
    const corpo = dl(campos) + `<div class="dw-form">
        <label class="fld">Decisão<select data-dec="${esc(p.idOp)}" ${ok ? '' : 'disabled'}><option value="">Sem decisão</option>${DECISOES.map((o) => `<option ${d.decisao === o ? 'selected' : ''}>${o}</option>`).join('')}</select></label>
        <label class="fld">Observação<textarea data-obs="${esc(p.idOp)}" ${ok ? '' : 'disabled'} rows="3" placeholder="Opcional">${esc(d.obs || '')}</textarea></label>
        <p class="small dec-por" data-decpor="${esc('f1|' + p.idOp)}">${decPorTxt(d)}</p>
        <p class="small muted">${ok ? 'Salvo sozinho, igual à tabela.' : 'As decisões ficam travadas enquanto a conferência está com a aprovadora ou depois da aprovação.'}</p></div>` +
      (a && a.ok ? `<div class="alert ${a.ok === 'sim' ? 'ok' : 'bad'}" style="margin-top:12px"><div><b>Aval da aprovadora: ${a.ok === 'sim' ? 'de acordo' : 'não de acordo'}</b>${esc(a.obs || '')}</div></div>` : '') +
      conversaHTML('f1', p.idOp);
    const rodape = `<button type="button" class="btn ghost sm" data-action="f1-op-nav" data-d="-1" ${ant ? '' : 'disabled'}>Anterior</button><button type="button" class="btn ghost sm" data-action="f1-op-nav" data-d="1" ${prox ? '' : 'disabled'}>Próximo</button>
      <span class="small muted">${i >= 0 ? `${int(i + 1)} de ${int(l.length)} no filtro` : 'fora do filtro'}</span>
      <button type="button" class="btn ghost sm" data-action="f1-criar-regra" data-tipo="${esc(p.tipoOp)}" data-nome="${esc(p.nomeTipoOp)}" style="margin-left:auto">Criar regra</button>`;
    return painel('op-f1', `${p.tipoOp} · ${p.nomeTipoOp}`, `Operação ${esc(p.idOp)} · ${esc(S[p.status])} · ${esc(brl(p.valor))}`, corpo, rodape, 'f1-op-fechar');
  }

  // ---------- aval da aprovadora, item a item ----------
  // Itens que a aprovadora avalia: pendências e justificadas (Frente 1), unidades do resumo (Frente 2).
  function itensAval(fr) {
    const s = state[fr];
    if (!s.res) return [];
    if (fr === 'f1') {
      const S = FAT.conferencia.STATUS;
      const just = agrupar(s.res.justificados, (j) => j.tipoOp, (j) => ({ tipoOp: j.tipoOp, nome: j.nomeTipoOp, analise: j.regraAnalise, acao: j.regraAcao }));
      return [
        ...s.res.pendencias.map((x) => { const d = s.decisoes[x.idOp] || {}; return { key: 'p:' + x.idOp, grupo: 'Pendências', label: `Pendência ${x.idOp} · tipo ${x.tipoOp} · ${x.filial} ${dataBR(x.dia)}`,
          titulo: `${x.tipoOp} · ${x.nomeTipoOp}`, sub: `${S[x.status]} · ${x.filial} · ${dataBR(x.dia)} · ${brl(x.valor)}`,
          campos: [['Situação', S[x.status]], ['Unidade', nomeFilial(x.filial)], ['Dia', dataBR(x.dia)], ['ID operação', x.idOp], ['Tipo de operação', x.tipoOp + ' · ' + x.nomeTipoOp], ['Valor', brl(x.valor)], ['Cobrança', x.cobranca], ['PRINCIP_COD_LANC', x.principCodLanc], ...(x.msgErro ? [['Erro na integração', x.msgErro, 1]] : []), ['Decisão da executora', d.decisao || 'Sem decisão registrada', d.decisao ? 0 : 1], ...(d.decisao && d.por ? [['Decidido por', `${d.por} em ${d.em || ''}`]] : []), ['Observação da executora', d.obs || '-']] }; }),
        ...just.map((g) => ({ key: 'j:' + g.tipoOp, grupo: 'Justificadas por regra', label: `Justificadas tipo ${g.tipoOp} · ${g.nome} (${g.qtd})`,
          titulo: `${g.tipoOp} · ${g.nome}`, sub: `${int(g.qtd)} operações · ${brl(g.valor)}`,
          campos: [['Tipo de operação', g.tipoOp + ' · ' + g.nome], ['Operações', int(g.qtd)], ['Valor', brl(g.valor)], ['Regra aplicada', g.analise || '-'], ['Ação', g.acao || '-']] })),
      ];
    }
    return s.res.consolidado.map((u) => {
      const un = s.res.unidades.find((x) => x.unidade === u.unidade), c = un ? un.check : null;
      const okF = !c || Math.abs(c.difFaturamento) <= 0.05, okA = !c || c.difAlunos === 0;
      return { key: 'u:' + u.unidade, grupo: 'Unidades do consolidado', label: 'Unidade ' + u.unidade, titulo: u.unidade,
        sub: `${int(u.qtd)} alunos · ticket ${n2(u.ticket)} · check ${okF && okA ? 'ok' : 'com diferença'}`,
        campos: [['Qtd alunos', int(u.qtd)], ['Ticket médio', n2(u.ticket)], ['Ticket médio líquido', n2(u.ticketLiquido)], ...regrasDaUnidade(s.res, u.unidade), ...s.res.topicos.map((t) => [t, n2(u[t])]),
          ...(c ? [['Faturamento resumo x razão', `${n2(c.faturamentoResumo)} x ${n2(c.faturamentoRazao)} (dif. ${n2(c.difFaturamento)})`, okF ? 0 : 1], ['Alunos resumo x BI', `${int(c.alunosResumo)} x ${int(c.alunosBI)} (dif. ${int(c.difAlunos)})`, okA ? 0 : 1]] : [])] };
    });
  }
  // Regras de semestre aplicadas numa unidade (automática e ajustes manuais), para o aval e as telas.
  function regrasDaUnidade(res, unidade) {
    const re = (res.realocacoes || []).filter((x) => x.unidade === unidade), aj = (res.ajustesAplicados || []).filter((x) => x.unidade === unidade);
    const out = [];
    if (re.length) out.push(['Semestre sem aluno realocado', `${int(re.length)} · ${re.map((x) => `${x.tipo.charAt(0) + x.tipo.slice(1).toLowerCase()} ${x.de}º → ${x.para}º`).slice(0, 4).join(', ')}${re.length > 4 ? '...' : ''}`, 1]);
    if (aj.length) out.push(['Ajustes manuais aplicados', `${int(aj.length)} lançamento(s) · ${n2(aj.reduce((a, x) => a + x.movimento, 0))}`, 1]);
    return out;
  }
  function cardRegrasAplicadas(r) {
    const re = r.realocacoes || [], aj = r.ajustesAplicados || [];
    if (!re.length && !aj.length) return `<div class="card" id="sec-regras"><div class="card-head"><h2>Regras de semestre aplicadas</h2><a class="btn ghost sm" href="#regras" data-action="ir-ajustes">Ver regras</a></div><p class="muted">Nenhuma: todo valor caiu em semestre com aluno e nenhum ajuste manual se aplicou.</p></div>`;
    return `<div class="card" id="sec-regras"><div class="card-head"><h2>Regras de semestre aplicadas</h2><a class="btn ghost sm" href="#regras" data-action="ir-ajustes">Ver regras</a></div>
      ${re.length ? `<h3 style="margin-bottom:8px">Semestre sem aluno → próximo semestre com aluno (${int(re.length)})</h3><div class="tbl-wrap" style="margin-bottom:14px"><table><thead><tr><th>Unidade</th><th>Tipo</th><th>De</th><th>Para</th><th class="num">Faturamento movido</th><th class="num">Total movido</th></tr></thead><tbody>${re.map((x) => `<tr><td>${esc(x.unidade)}</td><td>${esc(x.tipo)}</td><td>${esc(x.de)}º</td><td>${esc(x.para)}º</td><td class="num">${n2(x.faturamento)}</td><td class="num">${n2(x.valor)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${aj.length ? `<h3 style="margin-bottom:8px">Ajustes manuais (${int(aj.length)})</h3><div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Unidade</th><th>RA</th><th>Tópico</th><th>De</th><th>Para</th><th class="num">Valor</th><th>Motivo</th></tr></thead><tbody>${aj.map((x) => `<tr><td>${esc(x.unidade)}</td><td class="mono">${esc(x.ra)}</td><td class="small">${esc(x.topico)}</td><td>${esc(x.deTipo)} ${esc(x.deSerie)}º</td><td>${esc(x.paraTipo)} ${esc(x.paraSerie)}º</td><td class="num">${n2(x.movimento)}</td><td class="small">${esc(x.motivo)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
  }
  function contagemAval(fr) {
    const s = state[fr], itens = itensAval(fr);
    const c = { total: itens.length, sim: 0, nao: 0, sem: 0, desacordos: [] };
    itens.forEach((i) => { const a = s.aval[i.key] || {}; if (a.ok === 'sim') c.sim++; else if (a.ok === 'nao') { c.nao++; c.desacordos.push({ ...i, obs: a.obs || '' }); } else c.sem++; });
    return c;
  }
  const mostraAval = (s) => s.fluxo.status === 'devolvido' || s.fluxo.status === 'aprovado';
  const avalHead = (s) => (mostraAval(s) ? '<th class="aval-h">Aval da aprovadora</th><th class="aval-h">Obs. da aprovadora</th>' : '');
  function avalCells(fr, key) {
    const s = state[fr];
    if (!mostraAval(s)) return '';
    const a = s.aval[key] || {};
    return `<td class="aval">${a.ok === 'sim' ? pill('ok', 'De acordo') : a.ok === 'nao' ? pill('bad', 'Não de acordo') : '<span class="muted small">-</span>'}</td><td class="aval small">${esc(a.obs || '')}</td>`;
  }
  const classeAval = (fr, key) => { const a = state[fr].aval[key]; return a && a.ok ? 'aval-' + a.ok : ''; };
  function resumoAvalHTML(fr) {
    const c = contagemAval(fr);
    if (!c.total) return '<p class="small muted">Nenhum item para avaliar nesta conferência.</p>';
    return `<div class="aval-resumo"><span>${pill('ok', int(c.sim) + ' de acordo')}</span><span>${pill('bad', int(c.nao) + ' não de acordo')}</span><span>${pill('info', int(c.sem) + ' sem aval')}</span><span class="small muted">de ${int(c.total)} itens</span></div>` +
      (c.desacordos.length ? `<ul class="small" style="margin:8px 0 0;padding-left:18px">${c.desacordos.slice(0, 15).map((d) => `<li>${esc(d.label)}${d.obs ? ' · ' + esc(d.obs) : ''}</li>`).join('')}${c.desacordos.length > 15 ? `<li>e mais ${c.desacordos.length - 15}</li>` : ''}</ul>` : '');
  }
  // Itens no filtro atual. O item selecionado fica visível até a aprovadora sair dele.
  function avalVisiveis(fr) {
    const s = state[fr], f = s.avalFiltro, b = (s.avalBusca || '').toLowerCase();
    return itensAval(fr).filter((i) => { const ok = (s.aval[i.key] || {}).ok; return (f === 'todos' || (f === 'sem' && !ok) || f === ok || i.key === s.sel) && (!b || (i.titulo + ' ' + i.sub + ' ' + i.label).toLowerCase().includes(b)); });
  }
  const LIM_AV = 600;
  function avalWsInner(fr) {
    const s = state[fr], itens = itensAval(fr), c = contagemAval(fr);
    if (!itens.length) return '<div class="av-empty">Nenhum item para avaliar nesta conferência. Pode seguir para a decisão final.</div>';
    let vis = avalVisiveis(fr);
    if (!vis.some((i) => i.key === s.sel)) { s.sel = (vis[0] || {}).key || ''; vis = avalVisiveis(fr); }
    const sel = itens.find((i) => i.key === s.sel);
    const fil = [['todos', 'Todos', c.total], ['sem', 'Sem aval', c.sem], ['nao', 'Não de acordo', c.nao], ['sim', 'De acordo', c.sim]];
    const semVis = vis.filter((i) => !(s.aval[i.key] || {}).ok).length;
    let grp = '', lista = '';
    vis.slice(0, LIM_AV).forEach((i) => {
      if (i.grupo !== grp) { grp = i.grupo; lista += `<li class="av-grp">${esc(grp)}</li>`; }
      const ok = (s.aval[i.key] || {}).ok || 'sem';
      lista += `<li class="av-item st-${ok} ${i.key === s.sel ? 'on' : ''}" data-action="aval-sel" data-fr="${fr}" data-key="${esc(i.key)}" role="option" aria-selected="${i.key === s.sel}"><span class="mk"></span><span class="tx"><b>${esc(i.titulo)}<span class="cv-marcas" data-cvmark="${esc(fr + '|' + chaveConv(fr, i.key))}">${marcasConv(itemDec(fr, chaveConv(fr, i.key)))}</span></b><small>${esc(i.sub)}</small></span><span class="st" title="${ok === 'sim' ? 'De acordo' : ok === 'nao' ? 'Não de acordo' : 'Sem aval'}">${ok === 'sim' ? '✓' : ok === 'nao' ? '✕' : ''}</span></li>`;
    });
    if (vis.length > LIM_AV) lista += `<li class="av-empty small">Mostrando ${LIM_AV} de ${int(vis.length)}. Use a busca para achar os demais.</li>`;
    if (!vis.length) lista = '<li class="av-empty">Nenhum item neste filtro.</li>';
    const a = sel ? s.aval[sel.key] || {} : {};
    const pos = sel ? vis.findIndex((i) => i.key === sel.key) : -1;
    const painel = !sel ? '<div class="av-empty">Selecione um item na lista.</div>' : `
      <div><div class="av-pos">${esc(sel.grupo)} · item ${pos + 1} de ${int(vis.length)}${s.avalFiltro !== 'todos' || s.avalBusca ? ' no filtro' : ''}</div><h3>${esc(sel.titulo)}</h3></div>
      <dl class="av-dl">${sel.campos.map(([k, v, hl]) => `<div class="${hl ? 'hl' : ''}"><dt>${esc(k)}</dt><dd>${esc(v == null || v === '' ? '-' : v)}</dd></div>`).join('')}</dl>
      <div class="av-choice" role="group" aria-label="Seu aval">
        <button type="button" class="av-btn sim ${a.ok === 'sim' ? 'on' : ''}" data-action="aval-set" data-fr="${fr}" data-v="sim" aria-pressed="${a.ok === 'sim'}"><kbd>A</kbd> De acordo</button>
        <button type="button" class="av-btn nao ${a.ok === 'nao' ? 'on' : ''}" data-action="aval-set" data-fr="${fr}" data-v="nao" aria-pressed="${a.ok === 'nao'}"><kbd>N</kbd> Não de acordo</button>
      </div>
      <label class="fld">Observação da aprovadora<textarea data-avalobs="${fr}|${esc(sel.key)}" rows="2" placeholder="${a.ok === 'nao' ? 'Diga o que precisa ser ajustado' : 'Opcional'}">${esc(a.obs || '')}</textarea></label>
      <div class="av-nav"><button type="button" class="btn ghost sm" data-action="aval-nav" data-fr="${fr}" data-d="-1" ${pos <= 0 ? 'disabled' : ''}>Anterior</button><button type="button" class="btn ghost sm" data-action="aval-nav" data-fr="${fr}" data-d="1" ${pos >= vis.length - 1 ? 'disabled' : ''}>Próximo</button><span class="hint"><kbd>A</kbd> de acordo · <kbd>N</kbd> não de acordo · <kbd>↑</kbd> <kbd>↓</kbd> navegar · <kbd>Esc</kbd> sai da observação</span></div>
      ${conversaHTML(fr, chaveConv(fr, sel.key))}`;
    return `<div class="av-head"><div><h2>Aval da aprovadora</h2><p>Confira item a item. Para aprovar, todos precisam estar de acordo. Item em desacordo volta para ajuste com a sua observação.</p></div>
        <div class="av-prog"><div class="bar"><i style="width:${(c.sim / c.total) * 100}%"></i><i class="n" style="width:${(c.nao / c.total) * 100}%"></i></div><span>${int(c.sim + c.nao)} de ${int(c.total)} avaliados · ${int(c.sim)} de acordo · ${int(c.nao)} não de acordo</span></div></div>
      <div class="av-tools"><div class="chips" role="group" aria-label="Filtrar itens">${fil.map(([v, t, n]) => `<button type="button" class="chip ${s.avalFiltro === v ? 'on' : ''}" data-action="aval-filtro" data-fr="${fr}" data-v="${v}">${t} · ${int(n)}</button>`).join('')}</div>
        <input type="search" data-avalbusca="${fr}" value="${esc(s.avalBusca)}" placeholder="Buscar ID, tipo, unidade..." aria-label="Buscar item">
        ${semVis ? `<button type="button" class="btn ghost sm" data-action="aval-todos" data-fr="${fr}">De acordo nos ${int(semVis)} sem aval${s.avalFiltro !== 'todos' || s.avalBusca ? ' do filtro' : ''}</button>` : ''}</div>
      <div class="av-body"><ul class="av-list" role="listbox" aria-label="Itens para avaliar">${lista}</ul><div class="av-panel">${painel}</div></div>`;
  }
  const avalWs = (fr) => `<section class="avalws" id="avalws-${fr}" aria-label="Aval da aprovadora">${avalWsInner(fr)}</section>`;

  // Atualiza só o painel de aval, sem redesenhar a página (mantém rolagem e foco).
  function atualizaAval(fr, focarObs) {
    const el = document.getElementById('avalws-' + fr);
    if (!el) { render(); return; }
    const l1 = el.querySelector('.av-list'), top = l1 ? l1.scrollTop : 0;
    const ae = document.activeElement, caret = ae && ae.dataset && ae.dataset.avalbusca != null ? ae.selectionStart : null;
    el.innerHTML = avalWsInner(fr);
    const l2 = el.querySelector('.av-list');
    if (l2) {
      l2.scrollTop = top;
      const on = l2.querySelector('.av-item.on');
      if (on) { const a = on.offsetTop - 30, b = on.offsetTop + on.offsetHeight; if (a < l2.scrollTop) l2.scrollTop = a; else if (b > l2.scrollTop + l2.clientHeight) l2.scrollTop = b - l2.clientHeight + 4; }
    }
    if (caret != null) { const b = el.querySelector('[data-avalbusca]'); if (b) { b.focus(); b.setSelectionRange(caret, caret); } }
    else if (focarObs) { const t = el.querySelector('textarea[data-avalobs]'); if (t) t.focus(); }
    const f = document.getElementById('decisao-falta-' + fr); if (f) f.innerHTML = faltaTxt(fr);
    atualizaAndamento(fr);
  }
  function marcarAval(fr, v) {
    const s = state[fr]; if (!s.sel) return;
    const vis = avalVisiveis(fr), idx = vis.findIndex((i) => i.key === s.sel);
    const a = s.aval[s.sel] || (s.aval[s.sel] = {}); a.ok = v; agendar(fr, 'aval', s.sel);
    if (v === 'sim') {
      const prox = vis.slice(idx + 1).concat(vis.slice(0, Math.max(idx, 0))).find((i) => !(s.aval[i.key] || {}).ok);
      if (prox) s.sel = prox.key; else if (vis[idx + 1]) s.sel = vis[idx + 1].key;
    }
    atualizaAval(fr, v === 'nao');
  }
  function moverSel(fr, d) {
    const s = state[fr], vis = avalVisiveis(fr), i = vis.findIndex((x) => x.key === s.sel);
    const n = vis[Math.min(vis.length - 1, Math.max(0, i + d))];
    if (n && n.key !== s.sel) { s.sel = n.key; atualizaAval(fr); }
  }
  function faltaTxt(fr) {
    const c = contagemAval(fr);
    if (c.nao) return `<span style="color:var(--bad)">${int(c.nao)} item(ns) não de acordo. Use "Devolver para ajuste".</span>`;
    if (c.sem) return `<span class="muted">Faltam ${int(c.sem)} item(ns) sem aval no painel acima.</span>`;
    return '<span style="color:var(--ok)">Todos os itens de acordo. Pode aprovar.</span>';
  }
  // Trâmite como linha do tempo, com o passo que está aberto agora no fim.
  function tramiteLinha(fr) {
    const s = state[fr], f = s.fluxo, st = f.status;
    const cls = (a) => (/Aprovado/.test(a) ? 'ok' : /Devolvido/.test(a) ? 'bad' : 'info');
    const itens = [];
    if (s.conf && s.conf.criado_em) itens.push(`<li class="info"><span class="tl-pt" aria-hidden="true"></span><div><b>Conferência processada</b> <span class="muted">por ${esc(s.conf.criado_por)} em ${esc(s.conf.criado_em)}</span></div></li>`);
    f.tramite.forEach((t) => itens.push(`<li class="${cls(t.acao)}"><span class="tl-pt" aria-hidden="true"></span><div><b>${esc(t.acao)}</b> <span class="muted">por ${esc(t.por)} em ${esc(t.em)}</span>${t.obs ? `<p>${esc(t.obs)}</p>` : ''}</div></li>`));
    const prox = st === 'em_aprovacao' ? `Aguardando o aval e a decisão de ${s.valPor || 'a aprovadora'}` : st === 'devolvido' ? 'Aguardando o ajuste e o reenvio da executora' : st === 'rascunho' ? 'Aguardando o envio para aprovação' : '';
    if (prox) itens.push(`<li class="tl-agora"><span class="tl-pt" aria-hidden="true"></span><div><b>${esc(prox)}</b></div></li>`);
    return `<div class="card" id="sec-tramite"><div class="card-head"><h2>Trâmite</h2><span class="small muted">${f.tramite.length ? int(f.tramite.length) + ' registro(s)' : 'nenhum envio ainda'}</span></div><ol class="tl">${itens.join('')}</ol></div>`;
  }
  function decisaoBox(fr) {
    const s = state[fr], f = s.fluxo;
    return `<div class="card decisao" id="decisao-${fr}"><div class="card-head"><h2>Decisão final</h2>${pill('warn', 'Aguardando aprovação de ' + s.valPor)}</div>
      <p class="small muted" style="margin-bottom:12px">Enviado por ${esc(f.envio.por)} em ${esc(f.envio.em)}.${f.envio.obs ? ' Comentário: ' + esc(f.envio.obs) : ''} As outras abas ficam abertas para consulta.</p>
      <div class="row" style="margin-bottom:12px">
        ${R.ativo ? `<label class="fld">Aprovado por<input type="text" value="${esc(R.me.nome)}" disabled></label>` : `<label class="fld">Aprovado por<input type="text" data-bind="${fr}.valPor" value="${esc(s.valPor)}"></label>`}
        <label class="fld" style="flex:1;min-width:240px">Parecer<input type="text" data-bind="${fr}.valObs" value="${esc(s.valObs)}" placeholder="Obrigatório para devolver sem item marcado"></label>
      </div>
      <label class="check" style="margin-bottom:14px"><input type="checkbox" data-bind="${fr}.valCheck" ${s.valCheck ? 'checked' : ''}>${fr === 'f1' ? 'Conferi as pendências, as decisões e as justificativas' : 'Conferi o consolidado, o check e as exceções'}</label>
      <div class="btns"><button class="btn" data-action="fluxo-aprovar" data-fr="${fr}">Aprovar</button><button class="btn danger" data-action="fluxo-devolver" data-fr="${fr}">Devolver para ajuste</button><button class="btn ghost" data-action="fluxo-previa" data-fr="${fr}">Prévia do relatório</button><span class="small" id="decisao-falta-${fr}" style="margin-left:6px">${faltaTxt(fr)}</span></div></div>`;
  }

  // Cartões da aba Aprovação (envio, devolução ou aprovação registrada) e da aba Relatórios.
  function cardFluxo(fr, s, acoesExcel) {
    const f = s.fluxo, st = f.status, f1 = fr === 'f1';
    let corpo = '';
    if (st === 'rascunho' || st === 'devolvido') {
      const d = f1 ? progDecisoes() : null;
      corpo = (st === 'devolvido' ? `<div class="alert bad"><div><b>Devolvido por ${esc(f.devolucao.por)} em ${esc(f.devolucao.em)}.</b>${esc(f.devolucao.obs)}</div></div><h3 style="margin:14px 0 6px">Aval da aprovadora</h3>${resumoAvalHTML(fr)}<p class="small muted" style="margin:6px 0 14px">Os itens em desacordo aparecem em vermelho ${f1 ? 'nas abas Pendências e Regras aplicadas' : 'no consolidado da Visão geral'}, com a observação dela.</p>` : '') +
        (podeExecutar() ? '' : '<p class="small muted" style="margin-bottom:10px">Quem registra as decisões e envia para aprovação é a executora.</p>') + roAbre(podeExecutar()) +
        `<p class="muted" style="margin-bottom:14px">${f1 ? 'Registre as decisões das pendências e envie para aprovação.' : 'Confira o consolidado, o check e as exceções e envie para aprovação.'} A aprovadora dá o aval item a item e aprova ou devolve. O relatório final e o Excel ficam na aba Relatórios, liberados depois da aprovação.</p>
        ${d && d.faltam ? `<div class="alert warn"><div><b>${int(d.faltam)} de ${int(d.total)} pendência(s) ainda sem decisão.</b>Dá para enviar assim mesmo: a aprovadora vê esses itens como "Sem decisão registrada".</div><button type="button" class="btn ghost sm" data-action="f1-ver-sem-dec" style="margin-left:auto">Ver as que faltam</button></div>` : ''}
        <div class="row" style="margin-bottom:12px">
          ${camposEnvio(fr, s)}
          <label class="fld" style="flex:1;min-width:220px">Comentário para a aprovação<input type="text" data-bind="${fr}.envObs" value="${esc(s.envObs)}" placeholder="${st === 'devolvido' ? 'O que foi ajustado' : 'Opcional'}"></label>
        </div>
        <div class="btns"><button class="btn" data-action="fluxo-enviar" data-fr="${fr}">${st === 'devolvido' ? 'Reenviar para aprovação' : 'Enviar para aprovação'}</button><span class="lock">Relatório final liberado após a aprovação</span></div>` + roFecha(podeExecutar());
    } else if (st === 'aprovado') {
      corpo = `<div class="alert ok"><div><b>Aprovado por ${esc(f.aprovacao.por)} em ${esc(f.aprovacao.em)}.</b>${f.aprovacao.parecer ? esc(f.aprovacao.parecer) : 'Sem observações.'}</div></div><h3 style="margin:14px 0 6px">Aval da aprovadora</h3>${resumoAvalHTML(fr)}`;
    }
    const aprov = st === 'em_aprovacao' ? '' : `<div class="card" id="sec-aprov"><div class="card-head"><h2>${st === 'aprovado' ? 'Aprovação' : 'Envio para aprovação'}</h2>${pill(STATUS_FLUXO[st][0], STATUS_FLUXO[st][1])}</div>${corpo}</div>`;
    const ok = st === 'aprovado';
    const fim = `<div class="card ${ok ? 'final' : ''}" id="sec-final"><div class="card-head"><h2>Relatório final</h2>${ok ? pill('ok', 'Liberado') : pill('mute', 'Liberado após a aprovação')}</div>
      ${ok ? '<p class="muted" style="margin-bottom:14px">Relatório final em HTML, no formato de painel, com o carimbo da aprovação. Abre em qualquer navegador e pode ser impresso ou salvo em PDF. O Excel traz a base completa.</p>' : '<p class="muted" style="margin-bottom:14px">Liberado assim que a aprovação for registrada. Até lá, a prévia fica com a aprovadora, na aba Aprovação.</p>'}
      <div class="btns">
        <button class="btn" data-action="fluxo-relatorio" data-fr="${fr}" ${ok ? '' : 'disabled'}>Baixar relatório final (HTML)</button>
        <button class="btn ghost" data-action="fluxo-abrir" data-fr="${fr}" ${ok ? '' : 'disabled'}>Abrir relatório</button>
        ${acoesExcel.map(([a, t]) => `<button class="btn ghost" data-action="${a}" ${ok ? '' : 'disabled'}>${esc(t)}</button>`).join('')}
      </div></div>`;
    return { aprov, fim };
  }

  // ======================================================== FRENTE 2
  const F2_ARQS = [['razao', 'Razão (Protheus) - contas de resultado'], ['baseAlunos', 'Base de Alunos (BI)'], ['alunosLyceum', 'Alunos por matrícula (Lyceum) - reserva para RA não encontrado', true]];

  function vFrente2() {
    const s = state.f2;
    const pronto = !!(s.reports.razao && s.reports.razao.rows && s.reports.baseAlunos && s.reports.baseAlunos.rows);
    let html = cabConf('f2', 'Resumo de Tópicos',
      'Abertura da receita por unidade, tipo de aluno (pagante, ProUni, FIES) e semestre, a partir da mesma base: razão do Protheus classificado por tópico e base de alunos do BI.');
    const upInner = `<div class="row" style="margin-bottom:16px"><label class="fld">Competência<input type="month" data-bind="f2.competencia" value="${esc(s.competencia)}"></label>
      ${state.f1.reports.razao && state.f1.reports.razao.rows && !(s.reports.razao && s.reports.razao.rows) ? '<button class="btn ghost" data-action="f2-usar-razao">Usar o razão já carregado na Frente 1</button>' : ''}</div>
      <div class="drop" role="button" tabindex="0" data-action="upload" data-alvo="f2">${iconeUpload}
        <strong>Arraste as bases aqui ou clique para escolher</strong>
        <span class="small muted">Razão do Protheus (contas de receita) e Base de Alunos do BI. A lista de alunos por matrícula do Lyceum é opcional.</span></div>
      ${listaArquivos(s.reports, F2_ARQS)}
      <div class="btns" style="margin-top:16px"><button class="btn" data-action="f2-processar" ${pronto ? '' : 'disabled'}>Gerar resumo</button>
      ${Object.keys(s.reports).length ? '<button class="btn ghost" data-action="f2-limpar">Limpar arquivos</button>' : ''}</div>`;
    const resumoArq = `${F2_ARQS.filter(([t]) => s.reports[t]).length} bases · ${compBR(s.competencia)}${s.conf ? ' · processado por ' + esc(s.conf.criado_por) + ' em ' + esc(s.conf.criado_em) : ''}`;
    if (!s.res) return html + cardUpload('Bases do mês', s, upInner, resumoArq);
    FAT.resumo.completar(s.res);
    const r = s.res, T = FAT.resumo.T, tg = r.totalGeral, aba = abaAtual('f2');
    const difs = difsF2(r);
    const ex = r.excecoes;

    const fl = cardFluxo('f2', s, [['f2-export', 'Resumo completo (Excel)']]);
    if (aba === 'aprov') return html + blocoAprovacao('f2') + fl.aprov + tramiteLinha('f2');
    // Relatórios: relatório final, Excel e, embaixo, as bases do mês.
    if (aba === 'rel') return html + fl.fim + cardUpload('Arquivos de entrada · bases do mês', s, upInner, resumoArq);
    if (aba === 'regras') return html + cardRegrasAplicadas(r);

    // Check e exceções: a área de trabalho da Frente 2.
    if (aba === 'chk') return html + `<div class="card" id="sec-check"><div class="card-head"><h2>Check e exceções</h2>${difs.length ? pill('bad', int(difs.length) + ' unidade(s) com diferença') : pill('ok', 'Check fechado')}</div>
      <div class="tbl-wrap"><table><thead><tr><th>Unidade</th><th class="num">Faturamento resumo</th><th class="num">Faturamento razão</th><th class="num">Diferença</th><th class="num">Alunos resumo</th><th class="num">Alunos BI</th><th class="num">Diferença</th></tr></thead><tbody>
      ${r.unidades.map((u) => { const c = u.check; const okF = Math.abs(c.difFaturamento) <= 0.05, okA = c.difAlunos === 0; return `<tr><td>${esc(u.unidade)}</td><td class="num">${n2(c.faturamentoResumo)}</td><td class="num">${n2(c.faturamentoRazao)}</td><td class="num" style="color:${okF ? 'var(--ok)' : 'var(--bad)'}">${n2(c.difFaturamento)}</td><td class="num">${int(c.alunosResumo)}</td><td class="num">${int(c.alunosBI)}</td><td class="num" style="color:${okA ? 'var(--ok)' : 'var(--bad)'}">${int(c.difAlunos)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="box aberto"><div class="box-t">Lançamentos sem aluno classificado (${int(ex.semAluno.length)})</div>${ex.semAluno.length ? `<div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Unidade</th><th>Conta</th><th>Tópico</th><th>RA</th><th>Data</th><th>Histórico</th><th class="num">Movimento</th></tr></thead><tbody>${ex.semAluno.slice(0, 300).map((x) => `<tr><td>${esc(x.unidade)}</td><td class="mono">${esc(x.conta)}</td><td>${esc(x.topico)}</td><td class="mono">${esc(x.ra)}</td><td>${esc(dataBR(x.data))}</td><td class="small">${esc(x.historico)}</td><td class="num">${n2(x.movimento)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum. Todos os lançamentos foram classificados pelo RA.</p>'}</div>
      <div class="box aberto"><div class="box-t">Lançamentos fora das unidades do resumo (${int(ex.foraUnidade.length)})</div>${ex.foraUnidade.length ? `<div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Filial</th><th>C. custo</th><th>Conta</th><th>Tópico</th><th>Data</th><th>Histórico</th><th class="num">Movimento</th></tr></thead><tbody>${ex.foraUnidade.slice(0, 300).map((x) => `<tr><td>${esc(x.filial)}</td><td>${esc(x.cc)}</td><td class="mono">${esc(x.conta)}</td><td>${esc(x.topico)}</td><td>${esc(dataBR(x.data))}</td><td class="small">${esc(x.historico)}</td><td class="num">${n2(x.movimento)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum.</p>'}</div>
      <div class="box aberto"><div class="box-t">Contas de receita sem tópico (${int(ex.contasSemTopico.length)}) · não entram no resumo</div>${ex.contasSemTopico.length ? `<p class="small muted" style="margin-bottom:8px">Se alguma dessas contas deve entrar, mapeie em Regras e parâmetros &gt; Tópicos do resumo.</p><div class="tbl-wrap"><table><thead><tr><th>Conta</th><th class="num">Lançamentos</th><th class="num">Movimento</th></tr></thead><tbody>${ex.contasSemTopico.map((x) => `<tr><td class="mono">${esc(x.conta)}</td><td class="num">${int(x.qtd)}</td><td class="num">${n2(x.movimento)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhuma.</p>'}</div>
      </div>`;

    // Visão geral: indicadores, consolidado e o detalhe por unidade como sub-aba.
    const sub = ['cons', 'det'].includes(s.sub) ? s.sub : 'cons';
    html += `<div class="card" id="sec-visao"><div class="card-head"><h2>${esc('Resumo · ' + compBR(s.competencia))}</h2></div>
      <div class="grid k" style="margin-bottom:16px">
        ${kpi('Faturamento por semestre', brl(Math.abs(tg[T.FAT])), 'todas as unidades')}
        ${kpi('Alunos (BI)', int(tg.qtd), 'pagante + ProUni + FIES')}
        ${kpi('Ticket médio', brl(Math.abs(tg.ticket)), 'faturamento ÷ alunos')}
        ${kpi('Check razão x resumo', difs.length ? int(difs.length) + ' unidade(s)' : 'OK', difs.length ? 'com diferença' : 'faturamento e alunos batem', difs.length ? 'bad' : 'ok')}
      </div>
      ${difs.length ? `<div class="alert bad" style="margin-bottom:0"><div><b>Diferença entre resumo e razão/BI.</b>${difs.map((u) => esc(u.unidade)).join(', ')}. Veja o check e as exceções.</div><button type="button" class="btn sm" data-action="aba" data-fr="f2" data-v="chk" style="margin-left:auto">Ver o check</button></div>`
        : '<div class="alert ok" style="margin-bottom:0"><div><b>Check fechado.</b>O faturamento de cada unidade bate com o razão e a quantidade de alunos bate com o BI.</div></div>'}
      <div class="g2" style="margin-top:16px">${barras('Faturamento por unidade <span class="small muted">· clique para abrir o detalhe</span>', r.consolidado.map((c) => [c.unidade, Math.abs(c[T.FAT] || 0), `data-action="f2-ir-unidade" data-u="${esc(c.unidade)}"`, difs.includes(r.unidades.find((u) => u.unidade === c.unidade)) ? 'bad' : 'info', brl(Math.abs(c[T.FAT] || 0))]).sort((a, b) => b[1] - a[1]))}
        ${barras('Alunos por unidade (BI) <span class="small muted">· clique para abrir o detalhe</span>', r.consolidado.map((c) => [c.unidade, c.qtd || 0, `data-action="f2-ir-unidade" data-u="${esc(c.unidade)}"`, 'info']).sort((a, b) => b[1] - a[1]))}</div></div>`;
    html += subAbas('f2', [['cons', 'Consolidado'], ['det', 'Detalhe por unidade']], sub);
    if (sub === 'cons') {
      const principais = r.topicos.filter((t) => r.topicos.slice().sort((a, b) => Math.abs(tg[b] || 0) - Math.abs(tg[a] || 0)).slice(0, 5).includes(t));
      const todas = s.colunas === 'todos' || r.topicos.length <= 6, cols = todas ? r.topicos : principais;
      return html + `<div class="card" id="sec-cons"><div class="card-head"><h2>Consolidado</h2>${r.topicos.length > 6 ? `<div class="seg" role="group" aria-label="Colunas de tópicos"><button type="button" data-action="f2-colunas" data-v="princ" class="${todas ? '' : 'on'}">Tópicos principais (5)</button><button type="button" data-action="f2-colunas" data-v="todos" class="${todas ? 'on' : ''}">Todos (${int(r.topicos.length)})</button></div>` : ''}</div>
      <div class="tbl-wrap"><table class="fix1"><thead><tr><th>Unidade</th>${avalHead(s)}<th class="num">Qtd alunos</th><th class="num">Ticket médio</th><th class="num">Ticket médio líquido</th>${cols.map((t) => `<th class="num">${esc(t)}</th>`).join('')}</tr></thead><tbody>
      ${[...r.consolidado, tg].map((c, i, a) => { const tot = i === a.length - 1; return `<tr class="${tot ? 'total' : classeAval('f2', 'u:' + c.unidade)}"><td>${esc(c.unidade)}${tot ? '' : `<span class="cv-marcas" data-cvmark="${esc('f2|u:' + c.unidade)}">${marcasConv(itemDec('f2', 'u:' + c.unidade))}</span>`}</td>${tot ? (mostraAval(s) ? '<td></td><td></td>' : '') : avalCells('f2', 'u:' + c.unidade)}<td class="num">${int(c.qtd)}</td><td class="num">${n2(c.ticket)}</td><td class="num">${n2(c.ticketLiquido)}</td>${cols.map((t) => `<td class="num">${n2(c[t])}</td>`).join('')}</tr>`; }).join('')}
      </tbody></table></div>
      <p class="small muted" style="margin-top:8px">Valores com o sinal do razão (receita negativa, deduções positivas), igual à planilha do resumo.</p></div>`;
    }

    const un = r.unidades.find((u) => u.unidade === s.unidade) || r.unidades[0];
    const bl = s.bloco;
    const linhas = bl === 'TOTAL' || bl === 'SEMESTRES' ? null : un.blocos[bl];
    const t = un.resumoSemestre.total;
    return html + `<div class="card" id="sec-det"><div class="card-head"><h2>Detalhe por unidade</h2>
      <label class="fld" style="flex-direction:row;align-items:center;gap:8px">Unidade<select data-bind="f2.unidade">${r.unidades.map((u) => `<option ${u.unidade === un.unidade ? 'selected' : ''}>${esc(u.unidade)}</option>`).join('')}</select></label></div>
      <p class="small muted" style="margin-bottom:14px">${esc(un.razaoSocial)} · filial ${esc(un.filial)} · BI "${esc(un.unidadeBI)}" · ISS ${n2(un.iss * 100)}% · PDD ${n2(un.pdd * 100)}%</p>
      <div class="kcards" style="margin-bottom:16px"><div class="kc"><span class="l">Alunos ativos</span><span class="v">${int(t.qtd)}</span><span class="s">pagante + ProUni + FIES</span></div><div class="kc"><span class="l">Receita bruta</span><span class="v">${brl(t.receitaBruta)}</span><span class="s">ticket bruto ${brl(t.ticketBruto)}</span></div><div class="kc"><span class="l">Receita líquida</span><span class="v">${brl(t.receitaLiquida)}</span><span class="s">${t.receitaBruta ? n2((t.receitaLiquida / t.receitaBruta) * 100) + '% da bruta' : '-'}</span></div><div class="kc destaque"><span class="l">Ticket médio líquido</span><span class="v">${brl(t.ticketLiquido)}</span><span class="s">receita líquida ÷ alunos</span></div></div>
      <div class="tabs" role="tablist">${['SEMESTRES', 'PAGANTE', 'PROUNI', 'FIES', 'TOTAL'].map((b) => `<button type="button" role="tab" aria-selected="${bl === b}" class="${bl === b ? 'on' : ''}" data-action="f2-bloco" data-v="${b}">${b === 'SEMESTRES' ? 'Resumo por semestre' : b === 'TOTAL' ? 'Total por tipo' : b === 'PROUNI' ? 'ProUni' : b.charAt(0) + b.slice(1).toLowerCase()}</button>`).join('')}</div>
      ${bl === 'SEMESTRES' ? tabelaSemestres(un) : `<div class="tbl-wrap"><table><thead><tr><th>${linhas ? 'Semestre' : 'Tipo de aluno'}</th><th class="num">Qtd</th><th class="num">Ticket médio</th>${r.topicos.map((x) => `<th class="num">${esc(x)}</th>`).join('')}<th class="num">Ticket médio líquido</th></tr></thead><tbody>
      ${linhas ? linhas.map((l) => `<tr><td>${esc(l.serie)}º</td><td class="num">${int(l.qtd)}</td><td class="num">${n2(l.ticket)}</td>${r.topicos.map((x) => `<td class="num">${n2(l.valores[x])}</td>`).join('')}<td class="num">${n2(l.ticketLiquido)}</td></tr>`).join('') +
        `<tr class="total"><td>Total</td><td class="num">${int(un.totalBloco[bl].qtd)}</td><td class="num">${n2(un.totalBloco[bl].ticket)}</td>${r.topicos.map((x) => `<td class="num">${n2(un.totalBloco[bl].valores[x])}</td>`).join('')}<td class="num">${n2(un.totalBloco[bl].ticketLiquido)}</td></tr>`
        : FAT.resumo.TIPOS_ALUNO.map((x) => `<tr><td>${esc(x)}</td><td class="num">${int(un.totalBloco[x].qtd)}</td><td class="num">${n2(un.totalBloco[x].ticket)}</td>${r.topicos.map((k) => `<td class="num">${n2(un.totalBloco[x].valores[k])}</td>`).join('')}<td class="num">${n2(un.totalBloco[x].ticketLiquido)}</td></tr>`).join('') +
        `<tr class="total"><td>Total da unidade</td><td class="num">${int(un.total.qtd)}</td><td class="num">${n2(un.total.ticket)}</td>${r.topicos.map((k) => `<td class="num">${n2(un.total.valores[k])}</td>`).join('')}<td class="num">${n2(un.total.ticketLiquido)}</td></tr>`}
      </tbody></table></div>`}
      <div class="box aberto conv-box"><div class="box-t">Conversa sobre a unidade ${esc(un.unidade)}</div>${conversaHTML('f2', 'u:' + un.unidade)}</div></div>`;
  }

  // Quadro das abas de unidade da planilha: alunos, ticket e receita, bruto e líquido, por semestre.
  function tabelaSemestres(un) {
    const rs = un.resumoSemestre, t = rs.total, d = rs.dif;
    const temDif = d.alunos !== 0 || Math.abs(d.receitaBruta) > 0.05 || Math.abs(d.receitaLiquida) > 0.05;
    return `<div class="tbl-wrap"><table><thead><tr><th>Semestre</th><th class="num">Total alunos</th><th class="num">Ticket bruto</th><th class="num">Receita bruta</th><th class="num">Ticket líquido</th><th class="num">Receita líquida</th></tr></thead><tbody>
      ${rs.linhas.map((l) => `<tr><td>${esc(l.serie)}º</td><td class="num">${int(l.qtd)}</td><td class="num">${n2(l.ticketBruto)}</td><td class="num">${n2(l.receitaBruta)}</td><td class="num">${n2(l.ticketLiquido)}</td><td class="num">${n2(l.receitaLiquida)}</td></tr>`).join('')}
      <tr class="total"><td>Total</td><td class="num">${int(t.qtd)}</td><td class="num">${n2(t.ticketBruto)}</td><td class="num">${n2(t.receitaBruta)}</td><td class="num">${n2(t.ticketLiquido)}</td><td class="num">${n2(t.receitaLiquida)}</td></tr>
      </tbody></table></div>
      <p class="small ${temDif ? '' : 'muted'}" style="margin-top:8px;${temDif ? 'color:var(--warn)' : ''}">${temDif ? `Conferência com o total da unidade: alunos ${int(d.alunos)} · receita bruta ${n2(d.receitaBruta)} · receita líquida ${n2(d.receitaLiquida)}. Diferença vem de receita em semestre sem aluno no BI.` : 'Conferência com o total da unidade: alunos, receita bruta e receita líquida batem.'} Ticket = receita ÷ total de alunos. Receita líquida = soma de todos os tópicos (faturamento, deduções, impostos e PDD), em valor positivo como na planilha.</p>`;
  }

  // ======================================================== FRENTE 3
  // A base roda e fica só no navegador: nada desta frente é gravado no portal nesta versão.
  const F3 = FAT.consolidada;
  const F3_ARQS = [['mes', 'Base do mês (Fat_ctb)'], ['manuais', 'Lançamentos manuais do mês', true]];
  const ABAS_F3 = [['visao', 'Visão geral'], ['exc', 'Exceções'], ['regras', 'Regras aplicadas'], ['aprov', 'Aprovação'], ['rel', 'Relatórios']];
  const f3Falta = (it) => F3.faltaNoItem(it, state.f3.ajustes[it.id]);
  const f3Prog = () => { const l = state.f3.res ? state.f3.res.itens : [], feitas = l.filter((it) => !f3Falta(it).length).length; return { feitas, total: l.length, faltam: l.length - feitas }; };
  const f3Aba = () => (ABAS_F3.some(([id]) => id === state.f3.aba) ? state.f3.aba : 'visao');
  const f3Unidade = (u) => (config.filiais[u] ? nomeFilial(u) : u || '(sem unidade)');
  const f3Motivos = (it) => Object.keys(it.motivos).map((k) => pill(k === 'sem_nota' ? 'bad' : 'warn', F3.MOTIVOS[k])).join(' ');
  function f3Resposta(it) {
    const a = state.f3.ajustes[it.id] || {}, t = [];
    if (a.nota) t.push('Nota ' + a.nota); else if (a.classe) t.push(a.classe);
    if (a.conta && it.motivos.conta) t.push('Conta ' + a.conta);
    if (a.ciente && it.motivos.aluno) t.push('Dados do aluno na planilha');
    return t.join(' · ');
  }
  const F3_VISAO = { faltam: 'A resolver', feitas: 'Resolvidas' };
  function f3Lista() {
    const s = state.f3; let l = s.res.itens;
    if (s.filtro === 'faltam') l = l.filter((it) => f3Falta(it).length);
    if (s.filtro === 'feitas') l = l.filter((it) => !f3Falta(it).length);
    if (s.motivo) l = l.filter((it) => it.motivos[s.motivo]);
    if (s.origem) l = l.filter((it) => it.origem === s.origem);
    if (s.unidade) l = l.filter((it) => it.unidade === s.unidade);
    if (s.busca) { const b = s.busca.toLowerCase(); l = l.filter((it) => `${it.cobranca} ${it.aluno} ${it.nome}`.toLowerCase().includes(b)); }
    return l;
  }
  function f3Limpar() { Object.assign(state.f3, { filtro: 'todas', motivo: '', origem: '', unidade: '', busca: '' }); }
  function f3Chips() {
    const s = state.f3, p = f3Prog();
    return [['todas', 'Todas', p.total], ['faltam', 'A resolver', p.faltam], ['feitas', 'Resolvidas', p.feitas]].map(([v, t, n]) => `<button type="button" class="chip ${s.filtro === v ? 'on' : ''} ${v === 'faltam' ? 'chip-dec' : ''}" data-action="f3-filtro" data-v="${v}">${t} · ${int(n)}</button>`).join('');
  }
  function f3Ativos(l) {
    const s = state.f3, at = [];
    if (F3_VISAO[s.filtro]) at.push(['filtro', F3_VISAO[s.filtro]]);
    if (s.motivo) at.push(['motivo', F3.MOTIVOS[s.motivo]]);
    if (s.origem) at.push(['origem', s.origem]);
    if (s.unidade) at.push(['unidade', f3Unidade(s.unidade)]);
    if (s.busca) at.push(['busca', `"${s.busca}"`]);
    const conta = `<span class="conta">${int(l.length)} de ${int(s.res.itens.length)} exceção(ões)</span>`;
    if (!at.length) return conta;
    return `<span class="small muted">Filtrando por</span>${at.map(([k, t]) => `<button type="button" class="chip f" data-action="f3-tirar" data-k="${k}" aria-label="Tirar o filtro ${esc(t)}">${esc(t)} <span aria-hidden="true">×</span></button>`).join('')}<button type="button" class="lnk" data-action="f3-limpar-filtros">Limpar tudo</button>${conta}`;
  }

  // Cabeçalho no mesmo esqueleto das Frentes 1 e 2: título, quatro passos, faixa de quem é a vez e abas.
  function f3Cab() {
    const s = state.f3, r = s.res, p = f3Prog(), exec = podeExecutar();
    const passos = [
      ['Arquivos', r ? ['ok', 'Carregados'] : ['agora', 'Suba e processe'], 'rel'],
      ['Conferência', !r ? ['fut', 'Depois dos arquivos'] : p.faltam ? ['agora', `Faltam ${int(p.faltam)} exceções`] : ['ok', 'Exceções resolvidas'], 'exc'],
      ['Aprovação', ['fut', 'Na próxima versão'], 'aprov'],
      ['Relatório final', r ? ['fut', 'Prévia em Excel liberada'] : ['fut', 'Depois da conferência'], 'rel'],
    ].map(([t, [c, info], aba], i) => `<li><button type="button" class="ps ps-${c}" ${r ? `data-action="f3-aba" data-v="${aba}"` : 'disabled'} ${c === 'agora' ? 'aria-current="step"' : ''}><span class="bola" aria-hidden="true">${c === 'ok' ? '✓' : i + 1}</span><span class="ps-tx"><b>${t}</b><small>${esc(info)}</small></span></button></li>`).join('');
    const B = (t, a) => `<button type="button" class="btn p" ${a}>${t}</button>`;
    let tit = 'Sua vez.', det, bar = '', bt = '';
    if (!exec) { tit = 'Com a executora.'; det = 'Ela sobe a base do mês e confere as exceções no computador dela.'; }
    else if (!r && s.reports.mes) { det = 'Base do mês carregada. Confira a competência e processe.'; bt = B('Processar a base', 'data-action="f3-processar"'); }
    else if (!r) { det = 'Escolha a competência, suba a base do mês e processe.'; bt = B('Escolher arquivos', 'data-action="upload" data-alvo="f3"'); }
    else { bar = p.total ? barraProg(p.feitas, p.total) : ''; det = p.total ? `${int(p.feitas)} de ${int(p.total)} exceções resolvidas.` : 'Nenhuma exceção nesta base.'; bt = p.faltam ? B('Resolver a próxima', 'data-action="f3-proxima"') : B('Baixar a prévia em Excel', 'data-action="f3-exportar"'); }
    const como = `<details class="vez-como"><summary>Como fazer</summary><ol><li>Suba a base do mês (arquivo Fat_ctb) e, se tiver, os lançamentos manuais. O arquivo do ano inteiro não entra aqui.</li><li>O portal preenche a conta contábil, as observações, a nota e a classificação. O que não tem regra segura vira exceção.</li><li>Na aba "Exceções", clique na linha, veja o motivo e informe a nota, a classificação ou a conta. Dá para classificar várias de uma vez.</li><li>Baixe a prévia em Excel antes de fechar a página: a base não fica salva no portal.</li></ol></details>`;
    return `<section class="conf" id="cab-f3" aria-label="Andamento da base consolidada">
      <div class="conf-topo"><div><div class="kicker">Frente 3 · ${esc(compBR(r ? r.competencia : s.comp))}</div><h1>Base Consolidada de Faturamento</h1><p>Junta a base do mês e os lançamentos manuais, com a conta contábil, a nota e a classificação de cada linha.</p></div><div class="conf-dir">${r ? pill('info', 'Em conferência') : pill('mute', 'Aguardando arquivos')}</div></div>
      <ol class="passos4" id="passos-f3">${passos}</ol>
      <div class="vez-faixa ${exec ? '' : 'calma'}" id="vez-f3"><div class="vez-tx"><b>${tit}</b> <span>${det}</span></div>${bar}${bt}${como}</div></section>` +
      (r ? `<nav class="etapas abas" role="tablist" aria-label="Assuntos da base consolidada" id="abas-f3">${ABAS_F3.map(([id, nome]) => { const on = id === f3Aba(), n = id === 'exc' ? p.faltam || p.total || null : null; return `<button type="button" role="tab" class="et ${on ? 'on' : ''}" data-action="f3-aba" data-v="${id}" aria-selected="${on}"><b>${esc(nome)}</b>${n != null ? `<span class="bdg ${p.faltam ? '' : 'ok'}">${int(n)}</span>` : ''}</button>`; }).join('')}</nav>` : '') +
      '<div class="alert warn" id="f3-naosalva"><div><b>Esta base não fica salva.</b>Ela roda só neste navegador, e ninguém mais vê o que você preencher aqui. Fechar ou recarregar a página apaga tudo: baixe o Excel antes de sair.</div></div>';
  }

  function vFrente3() {
    const s = state.f3, r = s.res, aba = f3Aba();
    const up = `<div class="row" style="margin-bottom:16px"><label class="fld">Competência<input type="month" data-bind="f3.comp" value="${esc(s.comp)}"></label></div>
      <div class="drop" role="button" tabindex="0" data-action="upload" data-alvo="f3">${iconeUpload}
        <strong>Arraste a base do mês aqui ou clique para escolher</strong>
        <span class="small muted">Arquivo Fat_ctb do mês e, se houver, a planilha dos lançamentos manuais. Os arquivos são lidos no seu computador e não vão para o servidor.</span></div>
      ${listaArquivos(s.reports, F3_ARQS)}
      <p class="small muted" style="margin:12px 0">Os lançamentos manuais entram nas colunas da aba "Rel de Faturamento". O que estiver em branco do aluno o portal completa pela cobrança e, na falta, pelo número do aluno. <button type="button" class="lnk" data-action="f3-modelo">Baixar o modelo</button></p>
      <div class="btns"><button class="btn" data-action="f3-processar" ${s.reports.mes ? '' : 'disabled'}>${r ? 'Processar de novo' : 'Processar a base'}</button>
      ${Object.keys(s.reports).length ? '<button class="btn ghost" data-action="f3-limpar">Limpar tudo</button>' : ''}${s.reports.mes ? '' : '<span class="small muted">Suba a base do mês para liberar o processamento.</span>'}</div>`;
    const upload = (tit) => `<div class="card" id="sec-arquivos"><div class="card-head"><h2>${tit}</h2></div>${soExecutora(up)}</div>`;
    const html = f3Cab();
    if (!r) return html + upload('Arquivos do mês');
    if (aba === 'exc') { const pn = f3Painel(); return html + `<div class="duo ${pn ? 'com-op' : ''}">${f3CardExc()}${pn}</div>${f3Resolvidas()}`; }
    if (aba === 'regras') return html + f3Regras();
    if (aba === 'aprov') return html + `<div class="card"><div class="card-head"><h2>Aprovação</h2>${pill('mute', 'Na próxima versão')}</div>
      <p style="margin-bottom:12px">Nesta versão a base não é gravada, então ainda não dá para enviar para aprovação. O Excel sai como prévia, sem carimbo.</p>
      <p class="muted" style="margin-bottom:12px">Para ligar o mesmo fluxo das Frentes 1 e 2, falta combinar com a Clariens:</p>
      <ul class="g-lista"><li>quem pode ver a base, que tem nome e número de aluno</li><li>por quanto tempo ela fica guardada</li><li>como a base do ano começa: pela planilha já classificada ou mês a mês</li></ul></div>`;
    if (aba === 'rel') return html + `<div class="card" id="sec-final"><div class="card-head"><h2>Base consolidada em Excel</h2>${pill('warn', 'Prévia, sem aprovação')}</div>
      <p class="muted" style="margin-bottom:14px">Sai no layout da aba "Rel de Faturamento", com ${int(r.linhas.length)} linhas e as suas respostas aplicadas. Traz também uma aba com as exceções e outra com os totais. O que ainda não foi resolvido aparece como "${F3.CONFERIR}".</p>
      <div class="btns"><button class="btn" data-action="f3-exportar">Baixar a prévia em Excel</button><span class="small muted">Leva alguns segundos para montar.</span></div></div>` + upload('Arquivos de entrada');
    return html + f3Visao();
  }

  function f3Visao() {
    const r = state.f3.res, t = r.resumo.totais, bate = r.entrada.linhas === r.saida.linhas && Math.abs(r.entrada.valor - r.saida.valor) < 0.01;
    const daBase = state.f3.reports.mes ? F3.competenciaDaBase(state.f3.reports.mes.base) : '';
    const nMot = (k) => r.itens.filter((it) => it.motivos[k]).length, porUn = new Map();
    r.itens.forEach((it) => porUn.set(it.unidade, (porUn.get(it.unidade) || 0) + 1));
    const ig = r.ignoradas;
    return `<div class="card" id="sec-visao"><div class="card-head"><h2>Base de ${esc(compBR(r.competencia))}</h2></div>
      ${daBase && daBase !== r.competencia ? `<div class="alert bad"><div><b>O arquivo parece ser de ${esc(compBR(daBase))}, e a competência escolhida é ${esc(compBR(r.competencia))}.</b>Confira o mês em "Relatórios > Arquivos de entrada" e processe de novo.</div></div>` : ''}
      <div class="grid k k-rs" style="margin-bottom:18px">
        ${kpi('Linhas na base', int(t.linhas), `${int(t.automaticas)} automáticas<br>${int(t.manuais)} manuais`)}
        ${kpi('Valor total', brl(t.valor), `Automáticas ${brl(t.valorAuto)}<br>Manuais ${brl(t.valorManual)}`)}
        ${kpi('Linhas resolvidas pelas regras', pct(t.resolvidas, t.linhas), `${int(t.resolvidas)} linhas`, 'ok')}
        ${kpi('Cobranças em exceção', int(r.itens.length), `${int(t.linhas - t.resolvidas)} linhas`, r.itens.length ? 'bad' : 'ok')}
        ${kpi('Fora do faturamento', brl(t.naoConsiderado), 'transitória FIES')}
      </div>
      <div class="alert ${bate ? 'ok' : 'bad'}"><div><b>${bate ? 'Totais conferidos.' : 'Os totais não batem.'}</b>Entraram ${int(r.entrada.linhas)} linhas e ${brl(r.entrada.valor)}. Saíram ${int(r.saida.linhas)} linhas e ${brl(r.saida.valor)}.</div></div>
      ${ig.outroMes || ig.automaticas ? `<div class="alert info"><div><b>Linhas do arquivo de manuais que não entraram.</b>${ig.outroMes ? `${int(ig.outroMes)} de outro mês. ` : ''}${ig.automaticas ? `${int(ig.automaticas)} automáticas, que já vêm da base do mês.` : ''}</div></div>` : ''}
      ${r.itens.length ? `<div class="g2">${barras('Exceções por motivo <span class="small muted">· clique para abrir a lista</span>', Object.keys(F3.MOTIVOS).map((k) => [F3.MOTIVOS[k], nMot(k), `data-action="f3-ir-exc" data-motivo="${k}"`, k === 'sem_nota' ? 'bad' : 'warn']).filter((x) => x[1]))}
        ${barras('Exceções por unidade', [...porUn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([u, n]) => [f3Unidade(u), n, `data-action="f3-ir-exc" data-unidade="${esc(u)}"`, 'info']))}</div>` : ''}</div>
      <div class="card"><div class="card-head"><h2>Totais por unidade</h2></div>${f3Tabela(r.resumo.unidades, 'Unidade', f3Unidade, true)}
      <p class="small muted" style="margin-top:8px">Os lançamentos manuais vêm com o código da filial no lugar do nome da unidade, como na planilha.</p></div>`;
  }
  function f3Tabela(lista, rot, nome, comExc) {
    const T = lista.reduce((a, g) => ({ linhas: a.linhas + g.linhas, valor: a.valor + g.valor, excecoes: a.excecoes + g.excecoes, valorExc: a.valorExc + g.valorExc }), { linhas: 0, valor: 0, excecoes: 0, valorExc: 0 });
    const c = (g, tit, cls) => `<tr class="${cls}"><td>${esc(tit)}</td><td class="num">${int(g.linhas)}</td><td class="num">${brl(g.valor)}</td>${comExc ? `<td class="num">${int(g.excecoes)}</td><td class="num">${brl(g.valorExc)}</td>` : ''}</tr>`;
    return `<div class="tbl-wrap"><table><thead><tr><th>${rot}</th><th class="num">Linhas</th><th class="num">Valor</th>${comExc ? '<th class="num">Linhas em exceção</th><th class="num">Valor em exceção</th>' : ''}</tr></thead><tbody>${lista.map((g) => c(g, nome(g.nome), '')).join('')}${c(T, 'Total', 'total')}</tbody></table></div>`;
  }
  const f3Resolvidas = () => { const r = state.f3.res; return `<div class="card" id="sec-resolvidas" style="margin-top:16px"><div class="card-head"><h2>Linhas resolvidas pelas regras</h2><span class="small muted">agrupadas por classificação</span></div>${f3Tabela(r.resumo.classes, 'Classificação', (x) => x, false)}</div>`; };

  function f3LoteInner() {
    const s = state.f3, n = s.selec.size; if (!n) return '';
    return `<b>${int(n)} selecionada(s)</b><label class="lote-fld">Sem nota, classificar como<select data-bind="f3.loteClasse" aria-label="Classificação para as selecionadas"><option value="">Escolha...</option>${F3.classesSemNota(s.res.competencia).map((o) => `<option ${s.loteClasse === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>
      <button type="button" class="btn sm" data-action="f3-lote-aplicar">Aplicar</button><button type="button" class="btn ghost sm" data-action="f3-lote-limpar">Limpar seleção</button>`;
  }
  function f3AtualizaLote() {
    const el = document.getElementById('lote-f3'); if (!el) return;
    el.innerHTML = f3LoteInner(); el.classList.toggle('on', state.f3.selec.size > 0);
  }
  function f3CardExc() {
    const s = state.f3, r = s.res;
    if (!r.itens.length) return '<div class="card" id="sec-exc"><div class="card-head"><h2>Exceções</h2></div><div class="empty">Nenhuma exceção: todas as linhas foram resolvidas pelas regras.</div></div>';
    const l = f3Lista(), LIM = 300, dec = podeExecutar(), sel = s.selec, todas = l.length > 0 && l.every((it) => sel.has(it.id));
    const uns = [...new Set(r.itens.map((it) => it.unidade))].sort(), cont = (f) => r.itens.filter(f).length;
    const op = (v, t, n, at) => `<option value="${esc(v)}" ${at === v ? 'selected' : ''}>${esc(t)} (${int(n)})</option>`;
    return `<div class="card" id="sec-exc"><div class="card-head"><h2>Exceções</h2>${densSeg()}</div>
      <div class="filtros2"><div class="chips" id="chips-f3" role="group" aria-label="Visões prontas">${f3Chips()}</div>
      <div class="row">
        <label class="fld grow">Buscar<input type="search" data-bind="f3.busca" value="${esc(s.busca)}" placeholder="Cobrança, número ou nome do aluno"></label>
        <label class="fld">Motivo<select data-bind="f3.motivo"><option value="">Todos</option>${Object.entries(F3.MOTIVOS).map(([k, t]) => op(k, t, cont((it) => it.motivos[k]), s.motivo)).join('')}</select></label>
        <label class="fld">Origem<select data-bind="f3.origem"><option value="">Todas</option>${['Automática', 'Manual', 'As duas'].map((o) => op(o, o, cont((it) => it.origem === o), s.origem)).join('')}</select></label>
        <label class="fld">Unidade<select data-bind="f3.unidade"><option value="">Todas</option>${uns.map((u) => `<option value="${esc(u)}" ${s.unidade === u ? 'selected' : ''}>${esc(f3Unidade(u))}</option>`).join('')}</select></label>
      </div><div class="fl-ativos" id="ativos-f3">${f3Ativos(l)}</div></div>
      <p class="small muted" style="margin-bottom:8px">Cada linha é uma cobrança. Clique para ver o motivo e responder no painel. ${dec ? 'Marque a primeira coluna para classificar várias de uma vez.' : ''}</p>
      <div class="tbl-wrap tbl-scroll"><table><thead><tr><th class="ck">${dec ? `<input type="checkbox" data-f3todas="1" ${todas ? 'checked' : ''} aria-label="Selecionar as ${int(l.length)} exceções do filtro">` : ''}</th><th>Motivo</th><th>Cobrança</th><th>Aluno</th><th>Unidade</th><th>Origem</th><th class="num">Linhas</th><th class="num">Valor</th><th>Resposta</th></tr></thead><tbody>
      ${l.slice(0, LIM).map((it) => { const on = sel.has(it.id), resp = f3Resposta(it); return `<tr class="clic ${s.item === it.id ? 'op-on' : ''} ${on ? 'sel' : ''}" data-action="f3-item" data-id="${esc(it.id)}"><td class="ck">${dec ? `<input type="checkbox" data-f3sel="${esc(it.id)}" ${on ? 'checked' : ''} aria-label="Selecionar a cobrança ${esc(it.cobranca)}">` : ''}</td><td>${f3Motivos(it)}</td><td class="mono">${esc(it.cobranca || '-')}</td><td>${esc(it.nome)}<div class="small muted mono">${esc(it.aluno)}</div></td><td>${esc(f3Unidade(it.unidade))}</td><td>${esc(it.origem)}</td><td class="num">${int(it.idx.length)}</td><td class="num">${brl(it.valor)}</td><td class="small">${resp ? (f3Falta(it).length ? '' : '<span style="color:var(--ok)">✓</span> ') + esc(resp) : '<span class="muted">-</span>'}</td></tr>`; }).join('') || '<tr><td colspan="9"><div class="empty">Nenhuma exceção neste filtro.</div></td></tr>'}
      </tbody></table></div>
      <div class="lote ${dec && sel.size ? 'on' : ''}" id="lote-f3" role="region" aria-label="Classificação em lote">${dec ? f3LoteInner() : ''}</div>
      <p class="small muted" style="margin-top:8px">${l.length > LIM ? `Mostrando ${LIM} de ${int(l.length)}, das de maior valor para as de menor. A seleção de todas do filtro e o Excel trazem todas.` : `${int(l.length)} exceção(ões) no filtro.`}</p></div>`;
  }
  // Vizinho na lista filtrada; se o item saiu do filtro (acabou de ser resolvido), segue a ordem da lista completa.
  function f3Vizinho(d) {
    const s = state.f3, l = f3Lista(), i = l.findIndex((x) => x.id === s.item);
    if (i >= 0) return l[i + d] || null;
    const pos = new Map(s.res.itens.map((x, j) => [x.id, j])), j = pos.get(s.item);
    if (j == null) return null;
    return (d > 0 ? l.find((x) => pos.get(x.id) > j) : [...l].reverse().find((x) => pos.get(x.id) < j)) || null;
  }
  function f3Painel() {
    const s = state.f3, r = s.res, it = s.item && r.itens.find((x) => x.id === s.item);
    if (!it) return '';
    const C = F3.C, L = r.linhas[it.idx[0]], a = s.ajustes[it.id] || {}, ok = podeExecutar(), dis = ok ? '' : 'disabled', id = esc(it.id);
    const falta = f3Falta(it), nota = it.motivos.sem_nota || it.motivos.notas, LIM = 40;
    const campos = [['Cobrança', it.cobranca], ['Valor da cobrança', brl(it.valor)], ['Aluno', it.nome], ['Número do aluno', it.aluno], ['Unidade', f3Unidade(it.unidade)], ['Origem', it.origem], ['Tipo de pagante', L[C.CLASSIFICACAO_TIPO_PAGANTE]], ['Situação do aluno', L[C.SITUACAO_ALUNO]], ['Curso', L[C.NOME_CURSO]], ['Série', L[C.SERIE]]];
    const corpo = Object.entries(it.motivos).map(([k, t]) => `<div class="alert ${k === 'sem_nota' ? 'bad' : 'warn'}"><div><b>${esc(F3.MOTIVOS[k])}</b>${esc(t)}</div></div>`).join('') + dl(campos) + `<div class="dw-form">
        ${nota ? `<label class="fld">Número da nota<input type="text" inputmode="numeric" data-f3aj="nota" data-id="${id}" value="${esc(a.nota || '')}" ${dis} placeholder="Se você achou a nota"></label>
        <label class="fld">Ou classificar sem nota<select data-f3aj="classe" data-id="${id}" ${dis}><option value="">Escolha...</option>${F3.classesSemNota(r.competencia).map((o) => `<option ${a.classe === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>` : ''}
        ${it.motivos.conta ? `<label class="fld">Conta contábil<input type="text" data-f3aj="conta" data-id="${id}" value="${esc(a.conta || '')}" ${dis} placeholder="${esc(it.sugestoes.conta ? 'Sugerida: ' + it.sugestoes.conta : 'Conta ou ' + r.contaTransitoria)}"></label>${it.sugestoes.conta && !a.conta && ok ? `<button type="button" class="btn ghost sm" data-action="f3-usar-conta" data-id="${id}">Usar a conta sugerida</button>` : ''}` : ''}
        ${it.motivos.aluno ? `<label class="check"><input type="checkbox" data-f3aj="ciente" data-id="${id}" ${a.ciente ? 'checked' : ''} ${dis}>Vou completar os dados do aluno na planilha</label>` : ''}
        <label class="fld">Observação<textarea data-f3aj="obs" data-id="${id}" rows="2" ${dis} placeholder="Opcional, sai na aba Exceções do Excel">${esc(a.obs || '')}</textarea></label>
        <p class="small" id="f3-falta">${falta.length ? 'Falta: ' + esc(falta.join(', ')) + '.' : '<span style="color:var(--ok)">✓ Resolvida</span>'}</p></div>
      <div class="box aberto"><div class="box-t">Linhas da cobrança (${int(it.idx.length)})</div><div class="tbl-wrap"><table><thead><tr><th>Lançamento</th><th>Conta</th><th class="num">Valor</th></tr></thead><tbody>${it.idx.slice(0, LIM).map((i) => { const x = r.linhas[i]; return `<tr><td class="small">${esc(x[C.TIPO_BOLSA] || x[C.CODIGO_LANC] || '-')}<div class="muted">${esc(x[C.DESCRICAO])}</div></td><td class="mono small">${esc(x[C['CONTA CONTABIL']])}</td><td class="num">${n2(x[C.VALOR])}</td></tr>`; }).join('')}</tbody></table></div>${it.idx.length > LIM ? `<p class="small muted">Mostrando ${LIM} linhas. O Excel traz todas.</p>` : ''}</div>`;
    const l = f3Lista(), i = l.findIndex((x) => x.id === it.id);
    return painel('op-f3', it.cobranca ? 'Cobrança ' + it.cobranca : 'Lançamento sem cobrança', `${esc(Object.keys(it.motivos).map((k) => F3.MOTIVOS[k]).join(' · '))} · ${esc(brl(it.valor))}`, corpo,
      `<button type="button" class="btn ghost sm" data-action="f3-nav" data-d="-1" ${f3Vizinho(-1) ? '' : 'disabled'}>Anterior</button><button type="button" class="btn ghost sm" data-action="f3-nav" data-d="1" ${f3Vizinho(1) ? '' : 'disabled'}>Próximo</button><span class="small muted">${i >= 0 ? `${int(i + 1)} de ${int(l.length)} no filtro` : 'fora do filtro'}</span>`, 'f3-fechar');
  }
  // Redesenha mantendo a posição da lista e do painel.
  function f3Render() {
    const pega = (q) => { const e = document.querySelector(q); return e ? [e.scrollTop, e.scrollLeft] : null; }, poe = (q, v) => { const e = document.querySelector(q); if (e && v) { e.scrollTop = v[0]; e.scrollLeft = v[1]; } };
    const a = pega('#sec-exc .tbl-scroll'), b = pega('#op-f3 .dw-body'); render(); poe('#sec-exc .tbl-scroll', a); poe('#op-f3 .dw-body', b);
  }

  const quandoConta = (g) => [g.tipo === 'BOLSA' ? 'Bolsa' : g.tipo === 'FATURAMENTO_BRUTO' ? 'Faturamento' : g.tipo || 'Qualquer tipo', g.periodo === 'anterior' ? 'de ano anterior' : g.periodo === 'atual' ? 'do ano da competência' : '', g.bolsaCalc, g.bolsa, g.codigo && 'código ' + g.codigo, g.categoria].filter(Boolean).join(' · ');
  function f3Regras() {
    const r = state.f3.res, ps = r.pontos, opt = (k) => F3.PONTOS[k].opcoes.find(([v]) => v === r.opcoes[k]);
    const det = { situacaoManual: `${int(ps.situacaoManual.linhas)} linhas, ${int(ps.situacaoManual.comSugestao)} com a situação na base do mês`, zeradaComNota: `${int(ps.zeradaComNota.cobrancas)} cobranças, ${int(ps.zeradaComNota.linhas)} linhas`, zeradaProuni: `${int(ps.zeradaProuni.cobrancas)} cobranças, ${int(ps.zeradaProuni.linhas)} linhas` };
    const usados = [...r.usoRegra].sort((a, b) => b.linhas - a.linhas);
    return `<div class="card"><div class="card-head"><h2>Pontos que esperam resposta da Clariens</h2><a class="btn ghost sm" href="#regras/contas">Mudar em Regras e parâmetros</a></div>
      <p class="muted" style="margin-bottom:12px">O portal não decide estes casos sozinho. Cada um é uma opção: quando a resposta chegar, basta trocar e processar de novo.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Ponto</th><th>Nesta base</th><th>Como está saindo</th></tr></thead><tbody>${Object.keys(F3.PONTOS).map((k) => `<tr><td>${esc(F3.PONTOS[k].titulo)}</td><td class="small">${det[k]}</td><td class="small">${esc((opt(k) || ['', ''])[1])}</td></tr>`).join('')}
      <tr><td>Nota de cobrança que não está na base do mês</td><td class="small">${int(r.itens.filter((it) => it.motivos.sem_nota).length)} cobranças</td><td class="small">Fica em exceção</td></tr>
      <tr><td>Vestibular, Clínica Veterinária e Outras Receitas</td><td class="small">não entram</td><td class="small">Fora desta versão</td></tr></tbody></table></div>
      ${podeExecutar() ? '<div class="btns" style="margin-top:14px"><button type="button" class="btn ghost sm" data-action="f3-processar">Processar de novo com as regras atuais</button></div>' : ''}</div>
      <div class="card"><div class="card-head"><h2>Conta contábil: regras usadas</h2><span class="small muted">linhas automáticas</span></div>
      <div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Quando</th><th>Conta</th><th class="num">Linhas</th><th class="num">Valor</th><th></th></tr></thead><tbody>${usados.map((u) => `<tr><td>${esc(quandoConta(u.regra))}</td><td class="mono">${esc(u.regra.conta)}</td><td class="num">${int(u.linhas)}</td><td class="num">${brl(u.valor)}</td><td>${u.regra.conferir ? pill('warn', 'Conferir') : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted" style="margin-top:8px">As regras marcadas "Conferir" acertaram menos de 95% de janeiro a setembro: a conta sai preenchida e a cobrança entra nas exceções. Nos lançamentos manuais, a conta vem do próprio arquivo.</p></div>`;
  }

  // Regras e parâmetros > Contas da base consolidada
  const cfgF3 = () => { if (!config.consolidada) config.consolidada = FAT.store.clone(FAT.DEFAULT_CONFIG.consolidada); const c = config.consolidada; if (!Array.isArray(c.contas)) c.contas = FAT.store.clone(FAT.DEFAULT_CONFIG.consolidada.contas); if (!c.opcoes) c.opcoes = {}; return c; };
  function abaContas() {
    const g = F3.regras(config), b = (state.regras.cbusca || '').toLowerCase();
    const vis = g.contas.map((x, i) => ({ ...x, i })).filter((x) => !b || [x.tipo, x.periodo, x.bolsaCalc, x.bolsa, x.codigo, x.categoria, x.conta].join(' ').toLowerCase().includes(b));
    const sel = (attrs, v, ops) => `<select ${attrs}>${ops.map(([o, t]) => `<option value="${o}" ${v === o ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const TP = [['', 'Qualquer'], ['FATURAMENTO_BRUTO', 'Faturamento'], ['BOLSA', 'Bolsa']], PE = [['', 'Qualquer'], ['atual', 'Ano atual'], ['anterior', 'Ano anterior']];
    const linha = (x, id) => { const at = (k) => (id === 'nova' ? `id="cc-${k}"` : `data-cconta="${id}" data-k="${k}"`), inp = (k, w, rot) => `<td><input type="text" ${at(k)} value="${esc(x[k] || '')}" placeholder="${id === 'nova' && k === 'conta' ? 'Conta' : 'Qualquer'}" aria-label="${rot}" style="width:${w}px"></td>`;
      return `<tr><td>${sel(at('tipo') + ' aria-label="Tipo"', x.tipo || '', TP)}</td><td>${sel(at('periodo') + ' aria-label="Período"', x.periodo || '', PE)}</td>${inp('bolsaCalc', 105, 'Tipo de bolsa calculado')}${inp('bolsa', 130, 'Tipo de bolsa')}${inp('codigo', 90, 'Código do lançamento')}${inp('categoria', 100, 'Categoria do curso')}${inp('conta', 130, 'Conta contábil')}<td><input type="checkbox" ${at('conferir')} ${x.conferir ? 'checked' : ''} aria-label="Conferir"></td><td>${id === 'nova' ? '<button class="btn sm" data-action="cconta-add">Adicionar</button>' : `<button class="btn danger sm" data-action="cconta-del" data-i="${id}">Remover</button>`}</td></tr>`; };
    const cab = '<thead><tr><th>Tipo</th><th>Período</th><th>Bolsa calculada</th><th>Tipo de bolsa</th><th>Código</th><th>Categoria</th><th>Conta</th><th>Conferir</th><th></th></tr></thead>';
    return `<div class="filtros"><label class="fld grow">Buscar<input type="search" data-bind="regras.cbusca" value="${esc(state.regras.cbusca || '')}" placeholder="Bolsa, código ou conta"></label><span class="conta">${int(vis.length)} de ${int(g.contas.length)} regras</span></div><!--topo-->
      <div class="card"><div class="card-head"><h2>Conta contábil de cada lançamento</h2></div>
      <p class="muted" style="margin-bottom:12px">Usada na Frente 3. Campo em branco vale para qualquer valor. Quando mais de uma regra serve, ganha a mais específica. "Conferir" preenche a conta e manda a cobrança para as exceções. A conta "${esc(g.contaTransitoria)}" tira a linha do faturamento (CONSIDERA? = NÃO).</p>
      <div class="tbl-wrap tb-cc" style="margin-bottom:14px"><table>${cab}<tbody>${linha({}, 'nova')}</tbody></table></div>
      <div class="tbl-wrap tbl-scroll tb-cc"><table>${cab}<tbody>${vis.map((x) => linha(x, x.i)).join('') || '<tr><td colspan="9"><div class="empty">Nenhuma regra nesta busca.</div></td></tr>'}</tbody></table></div></div>
      <div class="card"><div class="card-head"><h2>Pontos que esperam resposta da Clariens</h2></div><p class="muted" style="margin-bottom:12px">Troque quando a resposta chegar. Vale na próxima vez que a base for processada.</p>
      <div style="display:grid;gap:12px;max-width:640px">${Object.entries(F3.PONTOS).map(([k, p]) => `<label class="fld">${esc(p.titulo)}${sel(`data-f3op="${k}"`, g.opcoes[k], p.opcoes.map(([v, t]) => [v, esc(t)]))}</label>`).join('')}</div></div>`;
  }

  async function lerArquivosF3(files) {
    const s = state.f3; let n = 0;
    try {
      for (const f of files) {
        if (f.size > 40 * 1024 * 1024) { toast(`"${f.name}" é grande demais para o navegador. Suba só a base do mês, não a do ano inteiro.`); continue; }
        overlay(`Lendo ${f.name}... pode levar alguns segundos.`); await pausa();
        const l = F3.lerPlanilha(new Uint8Array(await f.arrayBuffer()), f.name);
        l.forEach((x) => { s.reports[x.tipo] = { ...x, linhas: x.linhas.length, base: x }; n++; if (x.tipo === 'mes') { const c = F3.competenciaDaBase(x); if (c) s.comp = c; } });
        if (!l.length) toast(`Não reconheci "${f.name}". Confira se é a base do mês (Fat_ctb) ou a planilha de lançamentos manuais no modelo.`);
      }
    } catch (e) { console.error(e); toast('Não consegui ler o arquivo: ' + (e.message || e)); }
    overlay(null); if (n) toast(`${n} arquivo(s) reconhecido(s).`); render();
  }
  async function processarF3() {
    const s = state.f3; if (!s.reports.mes) return;
    if (!/^\d{4}-\d{2}$/.test(s.comp)) { toast('Escolha a competência.'); return; }
    overlay('Montando a base consolidada...'); await pausa();
    try {
      const antes = s.res;
      s.res = F3.run({ mes: s.reports.mes.base, manuais: s.reports.manuais ? s.reports.manuais.base : null, competencia: s.comp, config });
      // Reprocessar a mesma competência mantém as respostas das cobranças que continuam em exceção.
      const ids = new Set(s.res.itens.map((it) => it.id));
      s.ajustes = antes && antes.competencia === s.comp ? Object.fromEntries(Object.entries(s.ajustes).filter(([k]) => ids.has(k))) : {};
      s.selec = new Set(); s.item = ''; f3Limpar(); s.aba = 'visao';
    } catch (e) { console.error(e); toast('Erro ao processar: ' + e.message); }
    overlay(null); render(); window.scrollTo(0, 0);
  }
  async function exportarF3() {
    const s = state.f3, p = f3Prog(); if (!s.res) return;
    if (p.faltam && !confirm(`${int(p.faltam)} de ${int(p.total)} exceções ainda sem resposta. Elas saem como "${F3.CONFERIR}" no Excel.\n\nBaixar a prévia assim mesmo?`)) return;
    overlay('Montando o Excel... pode levar alguns segundos.'); await pausa();
    try { FAT.exportar.consolidada(s.res, s.ajustes); s.sujo = false; } catch (e) { console.error(e); toast('Não consegui montar o Excel: ' + e.message); }
    overlay(null);
  }
  // Depois de uma resposta: redesenha no próximo instante, para não engolir o clique que tirou o foco do campo, e devolve o foco.
  function f3Depois() {
    setTimeout(() => {
      const f = document.activeElement, k = f && f.dataset && f.dataset.f3aj, id = k && f.dataset.id;
      f3Render(); if (k) document.querySelector(`#op-f3 [data-f3aj="${k}"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    }, 150);
  }
  const f3Ajuste = (id) => state.f3.ajustes[id] || (state.f3.ajustes[id] = {});
  window.addEventListener('beforeunload', (ev) => { if (state.f3.sujo) { ev.preventDefault(); ev.returnValue = ''; } });

  // ======================================================== REGRAS
  const CAMPOS_COND = ['', 'PRINCIP_COD_LANC', 'TIPO_ENCARGO', 'CODIGO_LANC', 'TIPO_PAGAMENTO', 'ADIANTAMENTO', 'TIPODESCONTO'];
  const descCond = (c) => (!c ? 'Sempre' : `${c.campo} ${c.operador === 'vazio_ou_em' ? 'vazio ou em' : 'em'} [${(c.valores || []).join(', ')}]`);
  const NOME_CAMPO = { PRINCIP_COD_LANC: 'Código principal do lançamento', TIPO_ENCARGO: 'Tipo de encargo', CODIGO_LANC: 'Código do lançamento', TIPO_PAGAMENTO: 'Tipo de pagamento', ADIANTAMENTO: 'Adiantamento (S ou N)', TIPODESCONTO: 'Tipo de desconto' };
  // A condição em português: "quando Tipo de encargo for MULTA ou JUROS".
  function quandoTexto(c) {
    if (!c || !c.campo) return 'em qualquer caso';
    const v = (c.valores || []).map((x) => `"${x}"`);
    const lista = v.length > 1 ? v.slice(0, -1).join(', ') + ' ou ' + v[v.length - 1] : v[0] || '""';
    return `quando ${NOME_CAMPO[c.campo] || c.campo} ${c.operador === 'vazio_ou_em' ? 'estiver vazio ou for ' : 'for '}${lista}`;
  }
  const rotinaDoTipo = (tipo) => { const t = config.tiposOperacao.find((x) => String(x.codigo) === String(tipo)); return t ? t.tipo : ''; };

  function vRegras() {
    const s = state.regras;
    const stAj = (x) => x.status || (x.ativo === false ? 'revogado' : 'ativo');
    const aj = ajustesCfg(), rev = aj.filter((x) => stAj(x) === 'revisar').length;
    const abas = [['regras', 'Regras de justificativa', `${int(config.regras.length)} regras`], ['tipos', 'Tipos de operação', `${int(config.tiposOperacao.length)} tipos`], ['filiais', 'Unidades e filiais', `${int(Object.keys(config.unidadeFilial).length)} unidades`], ['topicos', 'Tópicos do resumo', `${int(Object.keys(config.contaTopico).length)} contas`], ['unidades', 'Unidades do resumo', `${int(config.unidadesResumo.length)} unidades`], ['ajustes', 'Ajustes de aluno', rev ? `${int(rev)} para revisar` : `${int(aj.filter((x) => stAj(x) === 'ativo').length)} ativos`, rev], ['contas', 'Contas da base consolidada', `${int(F3.regras(config).contas.length)} regras`]];
    let corpo = '';
    if (s.aba === 'regras') corpo = abaRegras();
    if (s.aba === 'tipos') corpo = abaTipos();
    if (s.aba === 'filiais') corpo = abaFiliais();
    if (s.aba === 'topicos') corpo = abaTopicos();
    if (s.aba === 'unidades') corpo = abaUnidades();
    if (s.aba === 'ajustes') corpo = abaAjustes();
    if (s.aba === 'contas') corpo = abaContas();
    return cabecalho('Gestão', 'Regras e parâmetros',
      `O time ajusta, inclui ou exclui uma regra sem depender de desenvolvimento. ${R.ativo ? 'Vale para todo mundo na próxima conferência processada.' + (podeExecutar() ? '' : ' O seu perfil só consulta.') : 'Fica salvo neste navegador: para levar a outra máquina, exporte e importe.'}`,
      `<div class="btns"><button class="btn ghost sm" data-action="cfg-exportar">Exportar parâmetros</button>${podeExecutar() ? '<button class="btn ghost sm" data-action="cfg-importar">Importar parâmetros</button><button class="btn danger sm" data-action="cfg-reset">Restaurar padrão</button>' : ''}</div>`) +
      `<nav class="etapas abas6 solo" role="tablist" aria-label="Parâmetros">${abas.map(([v, t, sub, alerta]) => `<button type="button" role="tab" aria-selected="${s.aba === v}" class="et ${s.aba === v ? 'on' : ''}" data-action="cfg-aba" data-v="${v}"><b>${alerta ? '<span class="et-dot" aria-hidden="true"></span>' : ''}${esc(t)}</b><small>${esc(sub)}</small></button>`).join('')}</nav>
      ${corpo.includes('<!--topo-->') ? corpo.split('<!--topo-->')[0] : ''}${roAbre(podeExecutar())}${corpo.includes('<!--topo-->') ? corpo.split('<!--topo-->')[1] : corpo}${roFecha(podeExecutar())}${s.aba === 'regras' ? painelRegra() : ''}`;
  }

  function painelRegra() {
    const s = state.regras, r = s.ver != null && config.regras[s.ver];
    if (!r) return '';
    const res = state.f1.res, rot = rotinaDoTipo(r.tipo);
    const u = res ? res.justificados.filter((j) => j.tipoOp === String(r.tipo) && j.regraAnalise === r.analise).length : null;
    const campos = [['Tipo de operação', r.tipo], ['Nome', r.nome], ['Rotina', rot === 'Baixa' ? 'Baixas' : rot || '-'], ['Quando justifica', quandoTexto(r.condicao)], ['Por que não sobe para o Protheus', r.analise], ['Ação', r.acao]];
    if (u != null) campos.push(['Usada na conferência aberta', int(u) + ' operação(ões)']);
    return painel('regra-dw', `Tipo ${r.tipo} · ${r.nome}`, esc(rot === 'Baixa' ? 'Baixas' : rot || 'Sem rotina'), dl(campos),
      podeExecutar() ? `<button class="btn sm" data-action="regra-editar" data-i="${s.ver}">Editar</button><button class="btn danger sm" data-action="regra-excluir" data-i="${s.ver}">Excluir</button>` : '', 'regra-fechar');
  }

  function abaRegras() {
    const s = state.regras;
    const e = s.edit != null ? (s.edit === -1 ? { tipo: (s.novaBase || {}).tipo || '', nome: (s.novaBase || {}).nome || '', analise: '', acao: 'Não parametrizar', condicao: null } : config.regras[s.edit]) : null;
    const c = (e && e.condicao) || {};
    const form = e ? `<div class="card" style="background:#fafbfd">
      <h3 style="margin-bottom:12px">${s.edit === -1 ? 'Nova regra' : 'Editar regra do tipo ' + esc(e.tipo)}</h3>
      <div class="row" style="margin-bottom:12px">
        <label class="fld">Tipo de operação<input type="text" id="r-tipo" value="${esc(e.tipo)}" style="width:110px"></label>
        <label class="fld" style="flex:1;min-width:220px">Nome<input type="text" id="r-nome" value="${esc(e.nome)}"></label>
        <label class="fld" style="flex:1;min-width:200px">Ação<input type="text" id="r-acao" value="${esc(e.acao)}"></label></div>
      <label class="fld" style="margin-bottom:12px">Análise (justificativa)<textarea id="r-analise">${esc(e.analise)}</textarea></label>
      <div class="row" style="margin-bottom:14px">
        <label class="fld">Condição - campo<select id="r-campo">${CAMPOS_COND.map((x) => `<option value="${x}" ${(c.campo || '') === x ? 'selected' : ''}>${x ? esc(NOME_CAMPO[x] || x) + ' · ' + x : 'Sem condição (sempre justifica)'}</option>`).join('')}</select></label>
        <label class="fld">Operador<select id="r-op"><option value="em" ${c.operador !== 'vazio_ou_em' ? 'selected' : ''}>está em</option><option value="vazio_ou_em" ${c.operador === 'vazio_ou_em' ? 'selected' : ''}>vazio ou está em</option></select></label>
        <label class="fld" style="flex:1;min-width:220px">Valores (separados por vírgula)<input type="text" id="r-valores" value="${esc((c.valores || []).join(', '))}"></label></div>
      <div class="alert info" style="margin-bottom:14px"><div><b>Como fica a regra hoje:</b>Operação do tipo ${esc(e.tipo || '?')} que não integrou é justificada ${esc(quandoTexto(e.condicao))}. Os valores são comparados sem diferença de maiúsculas e acentos.</div></div>
      <div class="btns"><button class="btn" data-action="regra-salvar">Salvar regra</button><button class="btn ghost" data-action="regra-cancelar">Cancelar</button></div></div>` : '';
    const res = state.f1.res, filtro = s.rotinaFiltro || '';
    const usos = (r) => (res ? res.justificados.filter((j) => j.tipoOp === String(r.tipo) && j.regraAnalise === r.analise).length : null);
    const b = (s.rbusca || '').toLowerCase();
    const lista = config.regras.map((r, i) => ({ r, i, rotina: rotinaDoTipo(r.tipo) })).filter((x) => (!filtro || (filtro === 'usadas' ? usos(x.r) > 0 : x.rotina === filtro)) && (!b || [x.r.tipo, x.r.nome, x.r.analise, x.r.acao].join(' ').toLowerCase().includes(b)));
    const rotinas = [...new Set(config.regras.map((r) => rotinaDoTipo(r.tipo)).filter(Boolean))];
    const comoFunciona = `<ol class="passos" style="margin-bottom:16px" aria-label="Como uma regra funciona">
        <li><b>1. O Lyceum gera a operação</b>Cada baixa ou faturamento vira uma operação na Movimentação Contábil.</li>
        <li><b>2. Ela não chegou no Protheus</b>Não aparece no relatório de Integração.</li>
        <li><b>3. O portal procura uma regra</b>Do mesmo tipo de operação, e confere a condição (se houver).</li>
        <li><b>4. Resultado</b>Achou: vira <span class="pill ok">Justificada</span>. Não achou: vira <span class="pill bad">Pendência</span>.</li></ol>`;
    const nRot = (t) => config.regras.filter((r) => rotinaDoTipo(r.tipo) === t).length;
    return form + `<div class="card"><div class="card-head"><h2>Como uma regra funciona</h2></div>${comoFunciona}</div>
      <div class="kcards">
        ${kcBtn('Regras cadastradas', int(config.regras.length), 'todas as rotinas', 'data-action="regra-rot" data-v=""', !filtro)}
        ${rotinas.map((t) => kcBtn(t === 'Baixa' ? 'Baixas' : t, int(nRot(t)), 'regras desta rotina', `data-action="regra-rot" data-v="${esc(t)}"`, filtro === t)).join('')}
        ${res ? kcBtn('Usadas na conferência aberta', int(config.regras.filter((r) => usos(r) > 0).length), `${esc(res.rotina === 'Baixa' ? 'Baixas' : 'Faturamento')} ${esc(compBR(state.f1.competencia))}`, 'data-action="regra-rot" data-v="usadas"', filtro === 'usadas', 'ok') : ''}
      </div>
      <div class="filtros"><label class="fld grow">Buscar<input type="search" data-bind="regras.rbusca" value="${esc(s.rbusca)}" placeholder="Tipo, nome, justificativa ou ação"></label><span class="conta">${int(lista.length)} de ${int(config.regras.length)} regras</span>${podeExecutar() ? '<button class="btn sm" data-action="regra-nova">Nova regra</button>' : ''}</div><!--topo-->
      <div class="card flush"><div class="tbl-wrap bare"><table><thead><tr><th>Regra</th><th>Rotina</th><th>Por que não sobe para o Protheus</th><th>Ação</th>${res ? '<th class="num">Usada</th>' : ''}<th></th></tr></thead><tbody>
      ${lista.map(({ r, i, rotina }) => { const u = usos(r); return `<tr class="clic ${s.ver === i ? 'op-on' : ''}" data-action="regra-ver" data-i="${i}"><td><b>Tipo ${esc(r.tipo)} · ${esc(r.nome)}</b><div class="small muted">Justifica ${esc(quandoTexto(r.condicao))}</div></td><td class="small">${esc(rotina === 'Baixa' ? 'Baixas' : rotina || '-')}</td><td class="small">${esc(r.analise)}</td><td class="small">${esc(r.acao)}</td>${res ? `<td class="num">${u ? int(u) : '<span class="muted">0</span>'}</td>` : ''}
        <td style="white-space:nowrap"><button class="btn ghost sm" data-action="regra-editar" data-i="${i}">Editar</button> <button class="btn danger sm" data-action="regra-excluir" data-i="${i}">Excluir</button></td></tr>`; }).join('') || `<tr><td colspan="6"><div class="empty">Nenhuma regra neste filtro.</div></td></tr>`}
      </tbody></table></div></div>`;
  }

  function abaTipos() {
    const rg = state.regras, b = rg.busca.toLowerCase(), f = rg.tipoF || '';
    const lista = config.tiposOperacao.map((t, i) => ({ ...t, i })).filter((t) => (!f || t.tipo === f) && (!b || (t.codigo + ' ' + t.descricao + ' ' + t.tipo).toLowerCase().includes(b)));
    const n = (t) => config.tiposOperacao.filter((x) => x.tipo === t).length;
    return `<div class="kcards">
        ${kcBtn('Todos os tipos', int(config.tiposOperacao.length), 'tabela de tipos de operação', 'data-action="tipo-f" data-v=""', !f)}
        ${kcBtn('Faturamento', int(n('Faturamento')), 'conferidos no 1º dia útil', 'data-action="tipo-f" data-v="Faturamento"', f === 'Faturamento')}
        ${kcBtn('Baixas', int(n('Baixa')), 'conferidos no 4º dia útil', 'data-action="tipo-f" data-v="Baixa"', f === 'Baixa')}
        ${kcBtn('Não contabiliza', int(n('Não contabiliza')), 'ficam fora da conferência', 'data-action="tipo-f" data-v="Não contabiliza"', f === 'Não contabiliza')}
      </div>
      <div class="filtros"><label class="fld grow">Buscar<input type="search" data-bind="regras.busca" value="${esc(rg.busca)}" placeholder="Código, descrição ou classificação"></label><span class="conta">${int(lista.length)} de ${int(config.tiposOperacao.length)} tipos</span></div><!--topo-->
      <div class="card"><div class="tbl-wrap tbl-scroll"><table><thead><tr><th>Código</th><th>Descrição</th><th>Classificação</th></tr></thead><tbody>
      ${lista.slice(0, 400).map((t) => `<tr><td class="mono">${esc(t.codigo)}</td><td>${esc(t.descricao)}</td><td><select data-tipo-i="${t.i}">${['Faturamento', 'Baixa', 'Não contabiliza'].map((o) => `<option ${t.tipo === o ? 'selected' : ''}>${o}</option>`).join('')}</select></td></tr>`).join('')}
      </tbody></table></div>
      <p class="small muted" style="margin:8px 0 14px">A classificação define em qual rotina a operação é conferida. "Não contabiliza" fica fora da conferência.</p>
      <div class="row"><label class="fld">Código<input type="text" id="t-cod" style="width:100px"></label><label class="fld" style="min-width:220px">Descrição<input type="text" id="t-desc"></label>
      <label class="fld">Classificação<select id="t-tipo"><option>Faturamento</option><option>Baixa</option><option>Não contabiliza</option></select></label><button class="btn sm" data-action="tipo-add">Adicionar tipo</button></div></div>`;
  }

  function abaFiliais() {
    const m = Object.entries(config.unidadeFilial);
    return `<div class="card"><p class="muted" style="margin-bottom:12px">Como a unidade do Lyceum se relaciona com a filial do Protheus. Usado para montar a visão por unidade e dia.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Unidade Lyceum</th><th>Filial Protheus</th><th>Nome da filial</th><th></th></tr></thead><tbody>
      ${m.map(([u, f]) => `<tr><td class="mono">${esc(u)}</td><td><input type="text" data-uf="${esc(u)}" value="${esc(f)}" style="width:110px"></td><td><input type="text" data-fn="${esc(f)}" value="${esc(config.filiais[f] || '')}"></td><td><button class="btn danger sm" data-action="uf-del" data-u="${esc(u)}">Remover</button></td></tr>`).join('')}
      </tbody></table></div>
      <div class="row" style="margin-top:12px"><label class="fld">Unidade Lyceum<input type="text" id="uf-u" style="width:110px"></label><label class="fld">Filial Protheus<input type="text" id="uf-f" style="width:110px"></label><label class="fld">Nome<input type="text" id="uf-n"></label><button class="btn sm" data-action="uf-add">Adicionar</button></div></div>`;
  }

  function abaTopicos() {
    const m = Object.entries(config.contaTopico).sort();
    const opts = (sel) => config.topicos.filter((t) => t !== 'IMPOSTOS' && t !== 'PDD').map((t) => `<option ${t === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
    return `<div class="card"><p class="muted" style="margin-bottom:12px">De-para da conta contábil para o tópico do resumo. Impostos e PDD são calculados pelos percentuais de cada unidade.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Conta</th><th>Tópico</th><th></th></tr></thead><tbody>
      ${m.map(([c, t]) => `<tr><td class="mono">${esc(c)}</td><td><select data-ct="${esc(c)}">${opts(t)}</select></td><td><button class="btn danger sm" data-action="ct-del" data-c="${esc(c)}">Remover</button></td></tr>`).join('')}
      </tbody></table></div>
      <div class="row" style="margin-top:12px"><label class="fld">Conta<input type="text" id="ct-c" style="width:160px"></label><label class="fld">Tópico<select id="ct-t">${opts('')}</select></label><button class="btn sm" data-action="ct-add">Adicionar</button></div></div>`;
  }

  // ---------- Ajustes de aluno (semestre e tipo) ----------
  const ajustesCfg = () => (config.ajustesAluno = config.ajustesAluno || []);
  const quemAgora = () => (R.ativo ? R.me.nome : 'neste navegador');
  function abaAjustes() {
    const rg = state.regras, lista = ajustesCfg(), f = rg.ajFiltro, a = rg.aj;
    const st = (x) => x.status || (x.ativo === false ? 'revogado' : 'ativo');
    const cont = { revisar: 0, ativo: 0, revogado: 0 }; lista.forEach((x) => { cont[st(x)]++; });
    const vis = lista.map((x, i) => ({ ...x, i })).filter((x) => st(x) === f);
    const regra = config.regraSemestreSemAluno || 'proximo';
    const fmtAj = (x) => [x.serie ? `Semestre ${x.deSerie ? x.deSerie + 'º → ' : ''}${x.serie}º` : '', x.tipo ? `Tipo ${x.deTipo ? x.deTipo + ' → ' : ''}${x.tipo}` : ''].filter(Boolean).join(' · ');
    return `<div class="card"><div class="alert info"><div><b>Duas regras para o semestre e o tipo do aluno no Resumo de Tópicos.</b>1) Automática: semestre sem aluno não fica com valor; o valor vai para o próximo semestre com aluno do mesmo tipo (sem próximo, para o anterior). 2) Ajuste manual: para casos pontuais, por lançamento ou por RA, sempre com motivo. Os dois aparecem no resumo, no aval e no relatório final.</div></div>
      <div class="row" style="margin-bottom:16px">
        <label class="fld">Regra automática do semestre sem aluno<select data-cfg="regraSemestreSemAluno"><option value="proximo" ${regra === 'proximo' ? 'selected' : ''}>Ligada: vai para o próximo semestre com aluno</option><option value="desligada" ${regra === 'desligada' ? 'selected' : ''}>Desligada</option></select></label>
        <button class="btn ghost" data-action="aj-importar" type="button">Importar ajustes de uma planilha do resumo</button>
        <span class="small muted" style="flex:1;min-width:240px">A importação lê a aba Razão da planilha e traz para revisão só os lançamentos digitados à mão que a regra automática não explica.</span>
      </div>
      <div class="aj-grid"><div class="aj-main"><div class="toolbar"><div class="chips" role="group" aria-label="Situação">${[['revisar', 'Para revisar'], ['ativo', 'Ativos'], ['revogado', 'Revogados']].map(([v, t]) => `<button type="button" class="chip ${f === v ? 'on' : ''}" data-action="aj-filtro" data-v="${v}">${t} · ${int(cont[v])}</button>`).join('')}</div>
        ${f === 'revisar' && cont.revisar ? `<button class="btn sm" type="button" data-action="aj-aceitar-todos">Aceitar os ${int(cont.revisar)} para revisar</button>` : ''}</div>
      ${vis.length ? `<div class="tbl-wrap tbl-scroll"><table><thead><tr><th>RA</th><th>Unidade</th><th>Alcance</th><th>Ajuste</th><th class="num">Valor</th><th>Motivo</th><th>Registro</th><th></th></tr></thead><tbody>
        ${vis.map((x) => `<tr><td class="mono">${esc(x.ra)}</td><td>${esc(x.unidade || '-')}</td><td class="small">${x.doc ? `Lançamento ${esc(x.doc)}${x.conta ? ' · conta ' + esc(x.conta) : ''}` : 'Todos os lançamentos do RA'}</td><td>${esc(fmtAj(x))}</td><td class="num">${x.valor != null && x.valor !== '' ? n2(x.valor) : '-'}</td>
          <td><input type="text" data-ajmotivo="${x.i}" value="${esc(x.motivo || '')}" placeholder="Obrigatório" aria-label="Motivo do ajuste" style="min-width:200px"></td><td class="small muted">${esc(x.por || '')}${x.em ? '<br>' + esc(x.em) : ''}</td>
          <td style="white-space:nowrap">${st(x) === 'revisar' ? `<button class="btn sm" type="button" data-action="aj-status" data-i="${x.i}" data-v="ativo">Aceitar</button> <button class="btn ghost sm" type="button" data-action="aj-excluir" data-i="${x.i}">Descartar</button>` : st(x) === 'ativo' ? `<button class="btn danger sm" type="button" data-action="aj-status" data-i="${x.i}" data-v="revogado">Revogar</button>` : `<button class="btn ghost sm" type="button" data-action="aj-status" data-i="${x.i}" data-v="ativo">Reativar</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="empty">${f === 'revisar' ? 'Nada para revisar.' : f === 'ativo' ? 'Nenhum ajuste ativo.' : 'Nenhum ajuste revogado.'}</div>`}
      </div><aside class="card aj-form" aria-label="Novo ajuste"><h3 style="margin-bottom:12px">Novo ajuste</h3><div class="aj-campos">
        <label class="fld">RA<input type="text" data-bind="regras.aj.ra" value="${esc(a.ra)}" style="width:140px"></label>
        <label class="fld">Lançamento (opcional)<input type="text" data-bind="regras.aj.doc" value="${esc(a.doc)}" placeholder="LOTE/SUB/DOC/LINHA" style="width:180px"></label>
        <label class="fld">Conta (opcional)<input type="text" data-bind="regras.aj.conta" value="${esc(a.conta)}" style="width:140px"></label>
        <label class="fld">Valor (opcional)<input type="text" data-bind="regras.aj.valor" value="${esc(a.valor)}" style="width:110px"></label>
        <label class="fld">Semestre<input type="number" min="1" max="14" data-bind="regras.aj.serie" value="${esc(a.serie)}" style="width:90px"></label>
        <label class="fld">Tipo de aluno<select data-bind="regras.aj.tipo"><option value="">Manter</option>${['PAGANTE', 'PROUNI', 'FIES'].map((t) => `<option ${a.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="fld" style="flex:1;min-width:220px">Motivo<input type="text" data-bind="regras.aj.motivo" value="${esc(a.motivo)}" placeholder="Por que o semestre ou o tipo muda"></label>
        <button class="btn" type="button" data-action="aj-salvar">Salvar ajuste</button></div>
        <p class="small muted" style="margin-top:10px">Sem lançamento, o ajuste vale para todos os lançamentos do RA. Com lançamento, informe também conta e valor para não pegar outras linhas do mesmo documento. Vale na próxima vez que o resumo for processado.</p></aside></div></div>`;
  }

  // Lê a aba Razão de uma planilha do resumo e traz os lançamentos com tipo/semestre digitado à mão que a regra automática não explica.
  async function importarAjustesPlanilha(file) {
    overlay('Lendo a planilha e procurando ajustes manuais...'); await pausa();
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const wb = XLSX.read(buf, { type: 'array', cellFormula: true, sheets: ['Razão', 'Razao'] });
      const ws = wb.Sheets['Razão'] || wb.Sheets['Razao'];
      if (!ws) throw new Error('a planilha não tem a aba "Razão"');
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
      const hi = aoa.findIndex((r) => r && r.some((c) => FAT.parse.norm(c) === 'ITEM CONTA') && r.some((c) => FAT.parse.norm(c) === 'SERIE'));
      if (hi < 0) throw new Error('não achei o cabeçalho da aba Razão (ITEM CONTA, SÉRIE)');
      const H = {}; aoa[hi].forEach((c, j) => { const k = FAT.parse.norm(c); if (k && !(k in H)) H[k] = j; });
      const col = (k) => H[k];
      const ref = XLSX.utils.decode_range(ws['!ref']);
      const base = FAT.parse.readWorkbook(buf, file.name);
      const bA = (base.find((x) => x.tipo === 'baseAlunos') || {}).rows || [];
      const bL = (base.find((x) => x.tipo === 'alunosLyceum') || {}).rows || [];
      const rz = (base.find((x) => x.tipo === 'razao') || {}).rows || [];
      const alunos = new Map(); bA.forEach((a) => { if (a.ra && !alunos.has(a.ra)) alunos.set(a.ra, a); }); bL.forEach((a) => { if (a.ra && !alunos.has(a.ra)) alunos.set(a.ra, a); });
      // Quantidade de alunos por unidade x tipo x semestre, com a regra automática ligada e sem ajustes
      const cfgSem = { ...config, ajustesAluno: [], regraSemestreSemAluno: 'proximo' };
      const res = bA.length && rz.length ? FAT.resumo.run({ razao: rz, baseAlunos: bA, alunosLyceum: bL, config: cfgSem }) : null;
      const qtd = {}; if (res) res.unidades.forEach((u) => FAT.resumo.TIPOS_ALUNO.forEach((t) => u.blocos[t].forEach((l) => { qtd[u.unidade + '|' + t + '|' + l.serie] = l.qtd; })));
      const unidadeDe = (fil, cc) => config.unidadesResumo.find((u) => u.filial === fil && (u.ccRegra === 'diferente' ? cc !== config.centroCustoMedicina : cc === config.centroCustoMedicina));
      const tipoN = (t) => { const v = FAT.parse.norm(t); return v === 'IMES' ? 'PAGANTE' : v; };
      const atuais = new Set(ajustesCfg().map((x) => [x.ra, x.doc, x.conta, x.valor].join('|')));
      let novos = 0, explicados = 0;
      for (let r = hi + 1; r <= ref.e.r; r++) {
        const cel = (k) => ws[XLSX.utils.encode_cell({ r, c: col(k) })];
        const cS = cel('SERIE'), cT = cel('ALUNO'), cU = cel('SITUACAO');
        if (!cS || !cU || +cU.v !== 1) continue;
        if (cS.f && cT && cT.f) continue; // fórmula intacta
        const ra = String((cel('ITEM CONTA') || {}).v || '').trim(); if (!ra) continue;
        const doc = String((cel('LOTE/SUB/DOC/LINHA') || {}).v || '').trim(), conta = String((cel('CONTA') || {}).v || '').trim();
        const valor = +(+((cel('MOVIMENTO') || {}).v || 0)).toFixed(2);
        const fil = FAT.parse.pad((cel('FILIAL DE ORIGEM') || {}).v, 6), cc = String((cel('C CUSTO') || {}).v || '').trim();
        const u = unidadeDe(fil, cc); const al = alunos.get(ra);
        const deTipo = al ? tipoN(al.tipoAluno) : '', deSerie = al ? al.serie : '';
        const paraTipo = tipoN(cT ? cT.v : deTipo), paraSerie = +cS.v;
        if (u && al && paraTipo === deTipo) {
          const com = Object.keys(qtd).filter((k) => k.startsWith(u.nome + '|' + deTipo + '|') && qtd[k] > 0).map((k) => +k.split('|')[2]).sort((x, y) => x - y);
          const prox = com.find((x) => x > deSerie) ?? [...com].reverse().find((x) => x < deSerie);
          if (!(qtd[u.nome + '|' + deTipo + '|' + deSerie] > 0) && prox === paraSerie) { explicados++; continue; }
          if (paraSerie === deSerie) continue;
        }
        const k = [ra, doc, conta, valor].join('|'); if (atuais.has(k)) continue; atuais.add(k);
        ajustesCfg().push({ id: 'aj' + Date.now().toString(36) + novos, ra, doc, conta, valor, unidade: u ? u.nome : '', deTipo, deSerie, tipo: paraTipo !== deTipo ? paraTipo : '', serie: paraSerie !== deSerie ? paraSerie : '', motivo: '', status: 'revisar', por: 'importado de ' + file.name + ' por ' + quemAgora(), em: agora() });
        novos++;
      }
      salvarConfig(); state.regras.ajFiltro = 'revisar';
      toast(`${novos} ajuste(s) para revisar. ${explicados} lançamento(s) já são cobertos pela regra automática e não foram trazidos.`);
    } catch (e) { console.error(e); toast('Não consegui importar: ' + e.message); }
    overlay(null); render();
  }

  function abaUnidades() {
    return `<div class="card"><p class="muted" style="margin-bottom:12px">Cada unidade do resumo é uma filial com uma regra de centro de custo (${esc(config.centroCustoMedicina)} = medicina). O nome no BI liga a unidade à base de alunos.</p>
      <div class="tbl-wrap"><table><thead><tr><th>Unidade</th><th>Filial</th><th>Centro de custo</th><th>Nome no BI</th><th class="num">ISS %</th><th class="num">PDD %</th></tr></thead><tbody>
      ${config.unidadesResumo.map((u, i) => `<tr><td>${esc(u.nome)}</td><td><input type="text" data-un="${i}" data-k="filial" value="${esc(u.filial)}" style="width:100px"></td>
        <td><select data-un="${i}" data-k="ccRegra"><option value="igual" ${u.ccRegra === 'igual' ? 'selected' : ''}>= ${esc(config.centroCustoMedicina)}</option><option value="diferente" ${u.ccRegra === 'diferente' ? 'selected' : ''}>diferente de ${esc(config.centroCustoMedicina)}</option></select></td>
        <td><input type="text" data-un="${i}" data-k="unidadeBI" value="${esc(u.unidadeBI)}"></td>
        <td class="num"><input type="number" step="0.1" data-un="${i}" data-k="iss" value="${+(u.iss * 100).toFixed(4)}" style="width:90px"></td>
        <td class="num"><input type="number" step="0.1" data-un="${i}" data-k="pdd" value="${+(u.pdd * 100).toFixed(4)}" style="width:90px"></td></tr>`).join('')}
      </tbody></table></div></div>`;
  }

  // ======================================================== HISTÓRICO
  const stHist = (x) => x.status || 'Aprovado';
  function vHistorico() {
    const h = historico(), st = state.hist;
    const head = cabecalho('Gestão', 'Histórico de aprovações', R.ativo ? 'Cada aprovação e devolução feita no portal, com o relatório final.' : 'Cada aprovação e devolução feita neste navegador, com o relatório final.',
      h.length ? `<div class="btns"><button class="btn ghost sm" data-action="hist-export">Exportar (Excel)</button>${R.ativo ? '' : '<button class="btn danger sm" data-action="hist-limpar">Limpar histórico</button>'}</div>` : '');
    if (!h.length) return head + '<div class="card"><div class="empty">Nenhuma aprovação registrada ainda.</div></div>';
    const frentes = [...new Set(h.map((x) => x.frente).filter(Boolean))];
    const b = (st.busca || '').toLowerCase();
    const vis = h.map((x, i) => ({ x, i })).filter(({ x }) => (st.f === 'todos' || (st.f === 'rel' ? x.relatorioId : stHist(x) === st.f)) && (!st.frente || x.frente === st.frente) && (!b || [x.por, x.obs, x.resultado, x.frente, x.rotina, compBR(x.competencia), x.em].join(' ').toLowerCase().includes(b)));
    const n = (f) => h.filter(f).length;
    const sel = st.ver != null ? h[st.ver] : null;
    return head + `<div class="kcards">
        ${kcBtn('Registros', int(h.length), 'aprovações e devoluções', 'data-action="hist-f" data-v="todos"', st.f === 'todos')}
        ${kcBtn('Aprovadas', int(n((x) => stHist(x) === 'Aprovado')), 'com o relatório final liberado', 'data-action="hist-f" data-v="Aprovado"', st.f === 'Aprovado', 'ok')}
        ${kcBtn('Devolvidas', int(n((x) => stHist(x) === 'Devolvido')), 'voltaram para ajuste', 'data-action="hist-f" data-v="Devolvido"', st.f === 'Devolvido', 'bad')}
        ${kcBtn('Com relatório guardado', int(n((x) => x.relatorioId)), 'dá para reabrir', 'data-action="hist-f" data-v="rel"', st.f === 'rel')}
      </div>
      <div class="filtros"><label class="fld">Frente<select data-bind="hist.frente"><option value="">Todas</option>${frentes.map((f) => `<option ${st.frente === f ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
        <label class="fld grow">Buscar<input type="search" data-bind="hist.busca" value="${esc(st.busca)}" placeholder="Responsável, parecer, competência..."></label><span class="conta">${int(vis.length)} de ${int(h.length)} registros</span></div>
      <div class="card flush"><div class="tbl-wrap bare"><table><thead><tr><th>Data</th><th>Situação</th><th>Frente</th><th>Rotina</th><th>Competência</th><th>Responsável</th><th>Resultado</th><th>Relatório</th></tr></thead><tbody>
      ${vis.map(({ x, i }) => `<tr class="clic ${st.ver === i ? 'op-on' : ''}" data-action="hist-ver" data-i="${i}"><td>${esc(x.em)}</td><td>${pill(stHist(x) === 'Aprovado' ? 'ok' : 'bad', stHist(x))}</td><td>${esc(x.frente)}</td><td>${esc(x.rotina || '-')}</td><td>${esc(compBR(x.competencia))}</td><td>${esc(x.por)}</td><td class="small">${esc(x.resultado)}</td><td>${x.relatorioId ? `<button class="btn ghost sm" data-action="hist-abrir" data-id="${esc(x.relatorioId)}">Abrir</button>` : '-'}</td></tr>`).join('') || '<tr><td colspan="8"><div class="empty">Nenhum registro neste filtro.</div></td></tr>'}
      </tbody></table></div></div>` +
      (sel ? painel('hist-dw', `${sel.frente} · ${compBR(sel.competencia)}`, esc(stHist(sel) + ' por ' + sel.por + ' em ' + sel.em),
        dl([['Situação', stHist(sel)], ['Frente', sel.frente], ['Rotina', sel.rotina || '-'], ['Competência', compBR(sel.competencia)], ['Responsável', sel.por], ['Data', sel.em], ['Resultado', sel.resultado], ['Parecer', sel.obs || 'Sem observações', stHist(sel) === 'Devolvido']]),
        sel.relatorioId ? `<button class="btn sm" data-action="hist-abrir" data-id="${esc(sel.relatorioId)}">Abrir relatório final</button>` : '<span class="small muted">Sem relatório guardado para este registro.</span>', 'hist-fechar') : '');
  }

  // ======================================================== USUÁRIOS (admin)
  const PAPEIS = { ambos: 'Executa e aprova', executora: 'Só executa', aprovadora: 'Só aprova', admin: 'Administradora' };
  function vUsuarios() {
    if (!R.ativo || papel() !== 'admin') return cabecalho('Gestão', 'Usuários', '') + '<div class="alert info"><div>Esta tela é só da administradora do portal compartilhado.</div></div>';
    const u = state.usuarios, nova = R.novaSenha, uf = state.usrFiltro;
    const opts = (sel) => Object.entries(PAPEIS).map(([v, t]) => `<option value="${v}" ${sel === v ? 'selected' : ''}>${t}</option>`).join('');
    const sit = (x) => (!x.ativo ? 'off' : x.trocar_senha ? 'novo' : 'ativo');
    const b = (uf.busca || '').toLowerCase();
    const vis = R.usuarios.filter((x) => (uf.f === 'todos' || sit(x) === uf.f) && (!uf.papel || x.papel === uf.papel) && (!b || (x.nome + ' ' + x.email).toLowerCase().includes(b)));
    const n = (v) => R.usuarios.filter((x) => sit(x) === v).length;
    const sel = uf.ver && R.usuarios.find((x) => String(x.id) === String(uf.ver));
    const acoes = (x) => (x.id === R.me.id ? '<span class="small muted">você</span>' : `<button class="btn ghost sm" data-action="usr-senha" data-id="${esc(x.id)}">Nova senha</button> <button class="btn ${x.ativo ? 'danger' : 'ghost'} sm" data-action="usr-ativo" data-id="${esc(x.id)}" data-v="${x.ativo ? 0 : 1}">${x.ativo ? 'Desativar' : 'Reativar'}</button>`);
    return cabecalho('Gestão', 'Usuários', 'Quem entra no portal e o que cada pessoa pode fazer. "Executa e aprova" faz o fluxo inteiro; "Só executa" e "Só aprova" limitam a uma parte.') +
      (nova ? `<div class="alert ok"><div><b>Senha temporária de ${esc(nova.email)}</b>Passe por um canal separado do e-mail de acesso (telefone ou mensagem). No primeiro acesso o portal pede para trocar. Ela não aparece de novo.<br><span class="senha-temp">${esc(nova.senha)}</span></div><button class="btn ghost sm" data-action="usr-ok" style="margin-left:auto">Já anotei</button></div>` : '') +
      `<div class="kcards">
        ${kcBtn('Pessoas', int(R.usuarios.length), 'com cadastro no portal', 'data-action="usr-f" data-v="todos"', uf.f === 'todos')}
        ${kcBtn('Ativas', int(n('ativo')), 'entram normalmente', 'data-action="usr-f" data-v="ativo"', uf.f === 'ativo', 'ok')}
        ${kcBtn('Aguardam 1º acesso', int(n('novo')), 'precisam trocar a senha', 'data-action="usr-f" data-v="novo"', uf.f === 'novo', 'vez')}
        ${kcBtn('Desativadas', int(n('off')), 'sem acesso', 'data-action="usr-f" data-v="off"', uf.f === 'off')}
      </div>
      <div class="filtros"><label class="fld">Perfil<select data-bind="usrFiltro.papel"><option value="">Todos</option>${Object.entries(PAPEIS).map(([v, t]) => `<option value="${v}" ${uf.papel === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="fld grow">Buscar<input type="search" data-bind="usrFiltro.busca" value="${esc(uf.busca)}" placeholder="Nome ou e-mail"></label><span class="conta">${int(vis.length)} de ${int(R.usuarios.length)} pessoas</span></div>
      <div class="card flush"><div class="tbl-wrap bare"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th></th></tr></thead><tbody>
      ${vis.map((x) => `<tr class="clic ${String(uf.ver) === String(x.id) ? 'op-on' : ''}" data-action="usr-ver" data-id="${esc(x.id)}"><td>${esc(x.nome)}</td><td>${esc(x.email)}</td><td><select data-usr-papel="${esc(x.id)}" ${x.id === R.me.id ? 'disabled' : ''} aria-label="Perfil de ${esc(x.nome)}">${opts(x.papel)}</select></td>
        <td>${!x.ativo ? pill('mute', 'Desativado') : x.trocar_senha ? pill('warn', 'Aguarda 1º acesso') : pill('ok', 'Ativo')}</td><td class="small">${esc(x.ultimo_acesso || '-')}</td>
        <td class="num">${acoes(x)}</td></tr>`).join('') || '<tr><td colspan="6"><div class="empty">Ninguém neste filtro.</div></td></tr>'}
      </tbody></table></div></div>
      <div class="duas">
        <div class="card"><div class="card-head"><h2>Nova pessoa</h2></div><div class="row">
          <label class="fld" style="flex:1;min-width:180px">Nome<input type="text" data-bind="usuarios.nome" value="${esc(u.nome)}"></label>
          <label class="fld" style="flex:1;min-width:200px">E-mail<input type="text" data-bind="usuarios.email" value="${esc(u.email)}" inputmode="email" autocomplete="off"></label>
          <label class="fld">Perfil<select data-bind="usuarios.papel">${opts(u.papel)}</select></label>
          <button class="btn" data-action="usr-criar">Cadastrar</button></div></div>
        <div class="card"><div class="card-head"><h2>Aprovação</h2></div><label class="fld">Quem pode aprovar uma conferência<select data-cfg="exigirAprovadorDiferente" data-bool="1"><option value="" ${config.exigirAprovadorDiferente ? '' : 'selected'}>Qualquer pessoa que aprova, inclusive quem enviou</option><option value="1" ${config.exigirAprovadorDiferente ? 'selected' : ''}>Só outra pessoa (quem enviou não aprova)</option></select></label><p class="small muted" style="margin-top:8px">O histórico sempre registra quem enviou e quem aprovou, nos dois casos.</p></div>
      </div>` +
      (sel ? painel('usr-dw', sel.nome, esc(sel.email), dl([['Perfil', PAPEIS[sel.papel] || sel.papel], ['Situação', !sel.ativo ? 'Desativado' : sel.trocar_senha ? 'Aguarda 1º acesso' : 'Ativo'], ['Último acesso', sel.ultimo_acesso || '-'], ['E-mail', sel.email]]), acoes(sel), 'usr-fechar') : '');
  }

  function vSenha() {
    const forcar = R.ativo && R.me.trocar_senha;
    return cabecalho('Acesso', 'Trocar senha', forcar ? 'Primeiro acesso: troque a senha temporária por uma sua para continuar.' : 'Use pelo menos 10 caracteres.') +
      `<div class="card" style="max-width:460px"><div style="display:grid;gap:12px">
        <label class="fld">Senha atual${forcar ? ' (a temporária)' : ''}<input type="password" id="s-atual" autocomplete="current-password"></label>
        <label class="fld">Nova senha (10 caracteres ou mais)<input type="password" id="s-nova" autocomplete="new-password"></label>
        <label class="fld">Repita a nova senha<input type="password" id="s-nova2" autocomplete="new-password"></label>
        <div class="btns"><button class="btn" data-action="senha-salvar">Salvar nova senha</button>${forcar ? '' : '<a class="btn ghost" href="#inicio">Cancelar</a>'}</div></div></div>`;
  }

  // ======================================================== ARQUIVOS
  async function lerArquivos(files, alvo) {
    if (alvo === 'f3') { await lerArquivosF3(files); return; }
    const s = state[alvo];
    let reconhecidos = 0;
    try {
      for (const f of files) {
        overlay(`Lendo ${f.name}... arquivos grandes podem levar alguns segundos.`);
        await pausa();
        const buf = await f.arrayBuffer();
        await pausa();
        const found = FAT.parse.readWorkbook(new Uint8Array(buf), f.name);
        found.forEach((r) => { s.reports[r.tipo] = r; reconhecidos++; });
        if (!found.length) toast(`Não reconheci nenhum relatório em "${f.name}". Confira se é um dos relatórios esperados.`);
      }
    } catch (e) {
      console.error(e);
      toast('Não consegui ler o arquivo: ' + (e.message || e));
    } finally { overlay(null); }
    if (reconhecidos) toast(`${reconhecidos} relatório(s) reconhecido(s).`);
    render();
  }

  async function processarF1() {
    const s = state.f1;
    overlay('Conferindo Lyceum x Integração x Razão...'); await pausa();
    try {
      s.res = FAT.conferencia.run({ integracao: s.reports.integracao.rows, mov: s.reports.movLyceum.rows, razao: s.reports.razao.rows, rotina: s.rotina, config });
      s.decisoes = {}; s.aval = {}; s.sel = ''; s.avalFiltro = 'todos'; s.avalBusca = ''; s.fluxo = fluxoNovo(); s.valCheck = false; s.valObs = ''; s.filtro = 'todas'; s.sit = ''; s.filial = ''; s.dia = ''; s.busca = ''; s.aba = null; s.sub = null; s.selec = new Set(); s.op = '';
    } catch (e) { console.error(e); toast('Erro ao processar: ' + e.message); }
    if (R.ativo && s.res) await gravarConferencia('f1', F1_ARQS);
    overlay(null); render();
  }

  async function gravarConferencia(fr, arqs) {
    const s = state[fr];
    overlay('Gravando no portal...');
    try {
      const c = await R.api('POST', 'conferencias', { frente: fr, rotina: fr === 'f1' ? s.rotina : null, competencia: s.competencia, resultado: s.res, arquivos: metaArquivos(s.reports, arqs) });
      s.id = null; s.nova = false; aplicarConf(fr, c);
      toast('Conferência gravada no portal.');
    } catch (e) {
      toast(e.message); s.res = null; s.id = null;
      await sincronizar(fr === 'f1' ? 'frente1' : 'frente2');
    }
  }

  async function processarF2() {
    const s = state.f2;
    overlay('Montando o resumo de tópicos...'); await pausa();
    try {
      s.res = FAT.resumo.run({ razao: s.reports.razao.rows, baseAlunos: s.reports.baseAlunos.rows, alunosLyceum: s.reports.alunosLyceum ? s.reports.alunosLyceum.rows : [], config });
      s.unidade = s.res.unidades[0].unidade; s.bloco = 'SEMESTRES'; s.aval = {}; s.sel = ''; s.avalFiltro = 'todos'; s.avalBusca = ''; s.fluxo = fluxoNovo(); s.valCheck = false; s.valObs = ''; s.aba = null; s.sub = null;
    } catch (e) { console.error(e); toast('Erro ao processar: ' + e.message); }
    if (R.ativo && s.res) await gravarConferencia('f2', F2_ARQS);
    overlay(null); render();
  }

  // ---------- fluxo de aprovação ----------
  function resultadoTexto(fr, s) {
    if (fr === 'f1') {
      const k = s.res.kpis, dec = Object.values(s.decisoes).filter((d) => d.decisao).length;
      return `${int(k.total)} operações · ${int(k.contabilizado)} contabilizadas · ${int(k.justificado)} justificadas · ${int(k.pendentes)} pendentes (${int(dec)} com decisão)`;
    }
    const difs = s.res.unidades.filter((u) => Math.abs(u.check.difFaturamento) > 0.05 || u.check.difAlunos !== 0).length;
    return `${s.res.unidades.length} unidades · ${int(s.res.totalGeral.qtd)} alunos · check ${difs ? difs + ' com diferença' : 'fechado'}`;
  }
  function gerarRelatorio(fr) {
    const s = state[fr];
    const ctx = { competencia: s.competencia, fluxo: s.fluxo, decisoes: s.decisoes, aval: s.aval, avalItens: itensAval(fr), config };
    return fr === 'f1' ? FAT.relatorio.conferencia(s.res, ctx) : FAT.relatorio.resumo(FAT.resumo.completar(s.res), ctx);
  }
  const nomeRelatorio = (fr) => (fr === 'f1' ? `Relatorio_Conferencia_${state.f1.rotina}_${state.f1.competencia}.html` : `Relatorio_Resumo_de_Topicos_${state.f2.competencia}.html`);
  function registrar(fr, status, por, obs, extra) {
    const s = state[fr];
    FAT.store.addHistorico({ em: agora(), frente: fr === 'f1' ? 'Conferência da Integração' : 'Resumo de Tópicos', rotina: fr === 'f1' ? s.rotina : '', competencia: s.competencia, status, por, resultado: resultadoTexto(fr, s), obs, ...extra });
  }

  async function fluxoRemoto(acao, fr) {
    const s = state[fr];
    if (acao === 'enviar' && !s.valPor) { toast('Escolha com quem fica a aprovação.'); return; }
    if (acao === 'devolver' && !s.valObs.trim() && !contagemAval(fr).nao) { toast('Marque os itens em desacordo ou escreva no parecer o que precisa ser ajustado.'); return; }
    if (acao === 'aprovar') {
      const ca = contagemAval(fr);
      if (ca.nao) { toast(`Há ${ca.nao} item(ns) não de acordo. Use "Devolver para ajuste".`); return; }
      if (ca.sem) { toast(`Faltam ${ca.sem} item(ns) sem aval. Marque de acordo ou não de acordo em cada um.`); return; }
      if (!s.valCheck) { toast('Marque a confirmação de que a conferência foi revisada.'); return; }
    }
    overlay('Registrando...');
    try {
      if (!(await salvarPendentes())) return;
      const r = await R.api('POST', 'acao', { id: s.id, acao, obs: acao === 'enviar' ? s.envObs : s.valObs, check: !!s.valCheck, aprovador: s.valPor });
      aplicarConf(fr, r.conferencia);
      if (acao === 'aprovar') {
        try { await R.api('POST', 'relatorios', { conferencia_id: s.id, html: gerarRelatorio(fr), nome: nomeRelatorio(fr) }); } catch (e) { toast('Aprovado, mas o relatório não foi guardado (' + e.message + '). Use "Baixar relatório final".'); }
      }
      s.envObs = ''; s.valObs = ''; s.valCheck = false;
      if (acao === 'enviar') { s.sel = ''; s.avalBusca = ''; }
      toast(acao === 'enviar' ? 'Enviado para aprovação de ' + s.valPor + '.' : acao === 'devolver' ? 'Devolvido para ajuste.' : 'Aprovado. Relatório final liberado.');
    } catch (e) { toast(e.message); } finally { overlay(null); render(); }
  }

  function fluxoAcao(acao, fr) {
    if (R.ativo) { fluxoRemoto(acao, fr); return; }
    const s = state[fr], f = s.fluxo;
    if (acao === 'enviar') {
      if (!s.envPor.trim()) { toast('Informe quem está enviando.'); return; }
      if (!s.valPor.trim()) { toast('Informe com quem fica a aprovação.'); return; }
      f.envio = { por: s.envPor.trim(), em: agora(), obs: s.envObs.trim() };
      f.tramite.push({ acao: f.status === 'devolvido' ? 'Reenviado para aprovação' : 'Enviado para aprovação', ...f.envio });
      f.status = 'em_aprovacao'; s.envObs = ''; s.valObs = ''; s.valCheck = false;
      s.sel = ''; s.avalBusca = ''; s.avalFiltro = contagemAval(fr).nao ? 'nao' : 'todos';
      toast('Enviado para aprovação de ' + s.valPor.trim() + '.');
    } else if (acao === 'devolver') {
      if (!s.valPor.trim()) { toast('Informe quem está devolvendo.'); return; }
      const cd = contagemAval(fr);
      if (!s.valObs.trim() && !cd.nao) { toast('Marque os itens em desacordo ou escreva no parecer o que precisa ser ajustado.'); return; }
      const itensTxt = cd.nao ? `${cd.nao} item(ns) em desacordo: ` + cd.desacordos.slice(0, 10).map((d) => d.label + (d.obs ? ' (' + d.obs + ')' : '')).join('; ') + (cd.nao > 10 ? '; e mais ' + (cd.nao - 10) : '') : '';
      f.devolucao = { por: s.valPor.trim(), em: agora(), obs: [s.valObs.trim(), itensTxt].filter(Boolean).join(' · ') };
      f.tramite.push({ acao: 'Devolvido para ajuste', ...f.devolucao });
      f.status = 'devolvido';
      registrar(fr, 'Devolvido', f.devolucao.por, f.devolucao.obs);
      toast('Devolvido para ajuste.');
    } else if (acao === 'aprovar') {
      if (!s.valPor.trim()) { toast('Informe quem está aprovando.'); return; }
      const ca = contagemAval(fr);
      if (ca.nao) { toast(`Há ${ca.nao} item(ns) não de acordo. Use "Devolver para ajuste".`); return; }
      if (ca.sem) { toast(`Faltam ${ca.sem} item(ns) sem aval. Marque de acordo ou não de acordo em cada um.`); return; }
      if (!s.valCheck) { toast('Marque a confirmação de que a conferência foi revisada.'); return; }
      f.aprovacao = { por: s.valPor.trim(), em: agora(), parecer: s.valObs.trim() };
      f.tramite.push({ acao: 'Aprovado', por: f.aprovacao.por, em: f.aprovacao.em, obs: f.aprovacao.parecer });
      f.status = 'aprovado';
      const id = 'r' + Date.now();
      FAT.store.salvarRelatorio(id, gerarRelatorio(fr));
      registrar(fr, 'Aprovado', f.aprovacao.por, f.aprovacao.parecer, { relatorioId: id, arquivo: nomeRelatorio(fr) });
      toast('Aprovado. Relatório final liberado.');
    }
    render();
  }

  function baixarJSON(obj, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
    a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ======================================================== EVENTOS
  $main.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-action]');
    if (!el || el.closest('fieldset[disabled]')) return;
    const a = el.dataset.action, f1 = state.f1, f2 = state.f2, f3 = state.f3, rg = state.regras;
    switch (a) {
      case 'upload': state.uploadAlvo = el.dataset.alvo; $file.value = ''; $file.click(); break;
      case 'f1-rotina': if (f1.rotina === el.dataset.v) break; if (f1.res && !novaConferencia('f1')) break; f1.rotina = el.dataset.v; toast('Rotina alterada: suba os relatórios e processe.'); render(); break;
      case 'nova-conf': { const fr = el.dataset.fr; if (novaConferencia(fr)) { render(); window.scrollTo(0, 0); toast('Nova conferência: escolha a rotina e a competência e suba os arquivos.'); } break; }
      case 'voltar-conf': { const fr = el.dataset.fr; state[fr].nova = false; sincronizar(fr === 'f1' ? 'frente1' : 'frente2').then(render); break; }
      case 'f1-processar': processarF1(); break;
      case 'f1-limpar': f1.reports = {}; if (!R.ativo) f1.res = null; render(); break;
      case 'f1-filtro': f1.filtro = el.dataset.v; render(); break;
      case 'f1-tirar': f1[el.dataset.k] = el.dataset.k === 'filtro' ? 'todas' : ''; render(); break;
      case 'f1-limpar-filtros': f1.filtro = 'todas'; f1.sit = ''; f1.filial = ''; f1.dia = ''; f1.busca = ''; render(); break;
      case 'f1-ir-pend': f1.filtro = 'todas'; f1.sit = el.dataset.sit || ''; f1.filial = el.dataset.filial || ''; f1.dia = ''; f1.busca = ''; irAba('f1', 'pend'); render(); document.getElementById('sec-pend')?.scrollIntoView({ block: 'start' }); break;
      case 'f1-proxima': {
        const p = f1.res && f1.res.pendencias.find((x) => !temDecisao(x));
        if (!p) { toast('Todas as pendências já têm decisão.'); break; }
        f1.filtro = 'sem_dec'; f1.sit = ''; f1.filial = ''; f1.dia = ''; f1.busca = ''; f1.op = p.idOp; irAba('f1', 'pend'); render();
        const tr = document.querySelector(`tr[data-id="${CSS.escape(p.idOp)}"]`); if (tr) tr.scrollIntoView({ block: 'center' });
        const sel = document.querySelector(`#op-f1 select[data-dec]`); if (sel) sel.focus({ preventScroll: true });
        break;
      }
      case 'f1-comecar': { const q = el.dataset.v; if (novaConferencia('f1')) { f1.rotina = q; f1.pedido = null; history.replaceState(null, '', '#frente1/' + (q === 'Baixa' ? 'bx' : 'fat')); render(); window.scrollTo(0, 0); toast(`Nova conferência de ${ROT_NOME(q)}: escolha a competência e suba os relatórios.`); } break; }
      case 'f2-ir-unidade': f2.unidade = el.dataset.u; irAba('f2', 'visao', 'det'); render(); document.getElementById('sec-det')?.scrollIntoView({ block: 'start' }); break;
      case 'dens': state.dens = el.dataset.v === 'comp' ? 'comp' : 'conf'; gravarPref('fat.dens', state.dens); render(); break;
      case 'f1-cel': f1.filial = el.dataset.f; f1.dia = el.dataset.d; f1.filtro = 'todas'; f1.sit = ''; f1.busca = ''; irAba('f1', 'pend'); render(); document.getElementById('sec-pend')?.scrollIntoView({ block: 'start' }); break;
      case 'conv-ajuda': { const fr = el.dataset.fr, k = el.dataset.k; conversar(fr, k, { ajuda: { [k]: !temAjuda(itemDec(fr, k)) } }); break; }
      case 'conv-enviar': { const fr = el.dataset.fr, k = el.dataset.k, tx = document.querySelector(`textarea[data-convtx="${CSS.escape(fr + '|' + k)}"]`), t = tx ? tx.value.trim() : '';
        if (!t) { toast('Escreva o comentário antes de enviar.'); if (tx) tx.focus(); break; }
        conversar(fr, k, { comentarios: { [k]: t } }); break; }
      case 'conv-remover': { const fr = el.dataset.fr, k = el.dataset.k; if (confirm('Remover este comentário?')) conversar(fr, k, { comentarios: { [k]: { remover: el.dataset.id } } }); break; }
      case 'f1-op': { if (ev.target.closest('input, select, textarea, button, a, label')) break; f1.op = f1.op === el.dataset.id ? '' : el.dataset.id; render(); break; }
      case 'f1-op-fechar': f1.op = ''; render(); break;
      case 'f1-op-nav': { const n = vizinhoOp(Number(el.dataset.d)); if (n) { f1.op = n.idOp; render(); const tr = document.querySelector(`tr[data-id="${CSS.escape(n.idOp)}"]`); if (tr) tr.scrollIntoView({ block: 'nearest' }); } break; }
      case 'f1-criar-regra': rg.aba = 'regras'; rg.edit = -1; rg.ver = null; rg.novaBase = { tipo: el.dataset.tipo, nome: el.dataset.nome }; f1.op = ''; location.hash = '#regras'; break;
      case 'f1-lote-limpar': f1.selec.clear(); render(); break;
      case 'f1-lote-aplicar': {
        if (!podeDecidir(f1)) break;
        if (!f1.loteDec) { toast('Escolha a decisão para as selecionadas.'); break; }
        const ids = f1.res.pendencias.filter((p) => f1.selec.has(p.idOp)).map((p) => p.idOp), obs = f1.loteObs.trim();
        ids.forEach((id) => { const d = f1.decisoes[id] || (f1.decisoes[id] = {}); d.decisao = f1.loteDec; if (obs) d.obs = obs; agendar('f1', 'decisoes', id); });
        toast(`Decisão "${f1.loteDec}" registrada em ${int(ids.length)} pendência(s).`);
        f1.selec.clear(); f1.loteObs = ''; render(); break;
      }
      case 'f3-aba': f3.aba = el.dataset.v; render(); break;
      case 'f3-processar': processarF3(); break;
      case 'f3-exportar': exportarF3(); break;
      case 'f3-modelo': FAT.exportar.modeloManuais(); break;
      case 'f3-limpar': if (f3.res && !confirm('Limpar os arquivos e tudo o que foi preenchido nesta base?')) break; Object.assign(f3, { reports: {}, res: null, ajustes: {}, item: '', selec: new Set(), sujo: false }); f3Limpar(); render(); break;
      case 'f3-filtro': f3.filtro = el.dataset.v; render(); break;
      case 'f3-tirar': f3[el.dataset.k] = el.dataset.k === 'filtro' ? 'todas' : ''; render(); break;
      case 'f3-limpar-filtros': f3Limpar(); render(); break;
      case 'f3-ir-exc': f3Limpar(); f3.motivo = el.dataset.motivo || ''; f3.unidade = el.dataset.unidade || ''; f3.aba = 'exc'; render(); document.getElementById('sec-exc')?.scrollIntoView({ block: 'start' }); break;
      case 'f3-item': if (ev.target.closest('input, select, textarea, button, a, label')) break; f3.item = f3.item === el.dataset.id ? '' : el.dataset.id; f3Render(); break;
      case 'f3-fechar': f3.item = ''; f3Render(); break;
      case 'f3-nav': { const n = f3Vizinho(Number(el.dataset.d)); if (n) { f3.item = n.id; f3Render(); document.querySelector(`tr[data-id="${CSS.escape(n.id)}"]`)?.scrollIntoView({ block: 'nearest' }); } break; }
      case 'f3-proxima': { const n = f3.res.itens.find((it) => f3Falta(it).length); if (!n) break; f3Limpar(); f3.filtro = 'faltam'; f3.item = n.id; f3.aba = 'exc'; render(); document.querySelector('#op-f3 [data-f3aj]')?.focus({ preventScroll: true }); break; }
      case 'f3-usar-conta': { const it = f3.res.itens.find((x) => x.id === el.dataset.id); f3Ajuste(it.id).conta = it.sugestoes.conta; f3.sujo = true; f3Render(); break; }
      case 'f3-lote-limpar': f3.selec.clear(); f3Render(); break;
      case 'f3-lote-aplicar': {
        if (!podeExecutar()) break;
        if (!f3.loteClasse) { toast('Escolha a classificação para as selecionadas.'); break; }
        const l = f3.res.itens.filter((it) => f3.selec.has(it.id)), dn = l.filter((it) => it.motivos.sem_nota || it.motivos.notas), al = dn.filter((it) => !(f3.ajustes[it.id] || {}).nota);
        al.forEach((it) => { f3Ajuste(it.id).classe = f3.loteClasse; }); f3.sujo = f3.sujo || al.length > 0;
        toast(`${int(al.length)} exceção(ões) classificadas como "${f3.loteClasse}".${dn.length > al.length ? ` ${int(dn.length - al.length)} já tinham nota informada e ficaram como estavam.` : ''}${l.length > dn.length ? ` ${int(l.length - dn.length)} não são de nota e ficaram como estavam.` : ''}`);
        f3.selec.clear(); f3.loteClasse = ''; f3Render(); break;
      }
      case 'cconta-add': {
        const v = (k) => document.getElementById('cc-' + k), nova = {};
        ['tipo', 'periodo', 'bolsaCalc', 'bolsa', 'codigo', 'categoria', 'conta'].forEach((k) => { const x = v(k).value.trim(); if (x) nova[k] = x; });
        if (!nova.conta) { toast('Informe a conta.'); break; }
        if (Object.keys(nova).length === 1) { toast('Preencha pelo menos um campo além da conta: do jeito que está, a regra valeria para tudo.'); break; }
        if (v('conferir').checked) nova.conferir = true;
        cfgF3().contas.unshift(nova); salvarConfig(); toast('Regra adicionada. Vale na próxima vez que a base for processada.'); render(); break;
      }
      case 'cconta-del': { const l = cfgF3().contas, i = +el.dataset.i; if (confirm(`Remover a regra "${quandoConta(l[i])}"?`)) { l.splice(i, 1); salvarConfig(); render(); } break; }
      case 'hist-f': state.hist.f = el.dataset.v; state.hist.ver = null; render(); break;
      case 'hist-ver': { if (ev.target.closest('button, a, input, select')) break; const i = Number(el.dataset.i); state.hist.ver = state.hist.ver === i ? null : i; render(); break; }
      case 'hist-fechar': state.hist.ver = null; render(); break;
      case 'hist-ir': state.hist.f = el.dataset.v; state.hist.ver = null; location.hash = '#historico'; break;
      case 'usr-f': state.usrFiltro.f = el.dataset.v; render(); break;
      case 'usr-ver': { if (ev.target.closest('button, a, input, select')) break; const u = state.usrFiltro; u.ver = u.ver === el.dataset.id ? '' : el.dataset.id; render(); break; }
      case 'usr-fechar': state.usrFiltro.ver = ''; render(); break;
      case 'regra-ver': { if (ev.target.closest('button, a, input, select')) break; const i = Number(el.dataset.i); rg.ver = rg.ver === i ? null : i; render(); break; }
      case 'regra-fechar': rg.ver = null; render(); break;
      case 'regra-rot': rg.rotinaFiltro = el.dataset.v; render(); break;
      case 'tipo-f': rg.tipoF = el.dataset.v; render(); break;
      case 'f1-ver-sem-dec': f1.filtro = 'sem_dec'; f1.sit = ''; f1.filial = ''; f1.dia = ''; f1.busca = ''; irAba('f1', 'pend'); render(); document.getElementById('sec-pend')?.scrollIntoView({ block: 'start' }); break;
      case 'f1-importar-tabelas': {
        if (f1.reports.tipoOperacao) config.tiposOperacao = f1.reports.tipoOperacao.rows.filter((t) => t.codigo);
        if (f1.reports.regra) {
          const atuais = new Map(config.regras.map((r) => [r.tipo, r.condicao]));
          config.regras = f1.reports.regra.rows.filter((r) => r.tipo).map((r) => ({ ...r, condicao: atuais.get(r.tipo) || null }));
        }
        salvarConfig(); toast('Parâmetros atualizados com as tabelas do arquivo.'); render(); break;
      }
      case 'fluxo-enviar': {
        // O envio não exige 100% das decisões: só avisa o que falta.
        const fr = el.dataset.fr, d = fr === 'f1' ? progDecisoes() : null;
        if (d && d.faltam && !confirm(`${d.faltam} de ${d.total} pendência(s) ainda sem decisão.\n\nEnviar para aprovação assim mesmo? A aprovadora vai ver esses itens como "Sem decisão registrada".`)) break;
        fluxoAcao('enviar', fr); break;
      }
      case 'aval-todos': {
        const fr = el.dataset.fr, s = state[fr];
        const sem = avalVisiveis(fr).filter((i) => !(s.aval[i.key] || {}).ok);
        sem.forEach((i) => { s.aval[i.key] = { ...(s.aval[i.key] || {}), ok: 'sim' }; agendar(fr, 'aval', i.key); });
        toast(`${int(sem.length)} item(ns) marcados de acordo. Os não de acordo foram mantidos.`);
        atualizaAval(fr); break;
      }
      case 'aval-sel': state[el.dataset.fr].sel = el.dataset.key; atualizaAval(el.dataset.fr); break;
      case 'aval-set': marcarAval(el.dataset.fr, el.dataset.v); break;
      case 'aval-nav': moverSel(el.dataset.fr, +el.dataset.d); break;
      case 'aval-filtro': state[el.dataset.fr].avalFiltro = el.dataset.v; state[el.dataset.fr].sel = ''; atualizaAval(el.dataset.fr); break;
      case 'fila-ver': { const b = document.getElementById('bloco-' + (el.dataset.v === 'minha' ? 'vez' : 'outros')); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); break; }
      case 'sync': irPara(); break;
      case 'usr-ok': R.novaSenha = null; render(); break;
      case 'usr-criar': (async () => {
        const u = state.usuarios;
        try { const r = await R.api('POST', 'usuarios', { nome: u.nome, email: u.email, papel: u.papel }); R.novaSenha = { email: r.email, senha: r.senhaTemporaria }; state.usuarios = { nome: '', email: '', papel: 'ambos' }; await recarregarUsuarios(); window.scrollTo(0, 0); } catch (e) { toast(e.message); }
      })(); break;
      case 'usr-senha': if (confirm('Gerar uma nova senha temporária? A senha atual deixa de valer e a pessoa sai do portal.')) (async () => {
        try { const r = await R.api('PATCH', 'usuarios?id=' + encodeURIComponent(el.dataset.id), { novaSenha: true }); const x = R.usuarios.find((y) => y.id === el.dataset.id); R.novaSenha = { email: x ? x.email : '', senha: r.senhaTemporaria }; await recarregarUsuarios(); window.scrollTo(0, 0); } catch (e) { toast(e.message); }
      })(); break;
      case 'usr-ativo': (async () => {
        try { await R.api('PATCH', 'usuarios?id=' + encodeURIComponent(el.dataset.id), { ativo: el.dataset.v === '1' }); await recarregarUsuarios(); } catch (e) { toast(e.message); }
      })(); break;
      case 'senha-salvar': (async () => {
        const v = (id) => document.getElementById(id).value;
        if (v('s-nova') !== v('s-nova2')) { toast('As duas senhas novas não são iguais.'); return; }
        try { await R.api('POST', 'senha', { atual: v('s-atual'), nova: v('s-nova') }); R.me.trocar_senha = false; toast('Senha trocada.'); if (location.hash === '#inicio') irPara(); else location.hash = '#inicio'; } catch (e) { toast(e.message); }
      })(); break;
      case 'fluxo-aprovar': fluxoAcao('aprovar', el.dataset.fr); break;
      case 'fluxo-devolver': fluxoAcao('devolver', el.dataset.fr); break;
      case 'fluxo-previa': FAT.relatorio.abrir(gerarRelatorio(el.dataset.fr).replace('<body>', '<body><div style="background:#fdf3e2;color:#9a5b06;text-align:center;padding:8px;font:600 13px Segoe UI,sans-serif">PRÉVIA · ainda não aprovado</div>')); break;
      case 'fluxo-relatorio': FAT.relatorio.baixar(gerarRelatorio(el.dataset.fr), nomeRelatorio(el.dataset.fr)); break;
      case 'fluxo-abrir': FAT.relatorio.abrir(gerarRelatorio(el.dataset.fr)); break;
      case 'hist-abrir': if (R.ativo) { abrirRemoto(el.dataset.id); break; } { const h = FAT.store.getRelatorio(el.dataset.id); if (h) FAT.relatorio.abrir(h); else toast('Esse relatório não está mais guardado neste navegador.'); break; }
      case 'f1-export': FAT.exportar.conferencia(f1.res, { competencia: f1.competencia, validadoPor: f1.fluxo.aprovacao && f1.fluxo.aprovacao.por, validadoEm: f1.fluxo.aprovacao && f1.fluxo.aprovacao.em, observacao: f1.fluxo.aprovacao && f1.fluxo.aprovacao.parecer, aval: f1.aval, avalItens: itensAval('f1') }, f1.decisoes); break;
      case 'f1-export-rep': FAT.exportar.reprocessamento(f1.res, { competencia: f1.competencia }); break;
      case 'f2-usar-razao': f2.reports.razao = f1.reports.razao; render(); break;
      case 'f2-processar': processarF2(); break;
      case 'f2-limpar': f2.reports = {}; if (!R.ativo) f2.res = null; render(); break;
      case 'aba': { irAba(el.dataset.fr, el.dataset.v); render(); const b = document.getElementById('abas-' + el.dataset.fr) || document.querySelector('.etapas'); if (b && b.getBoundingClientRect().top < 52) window.scrollTo(0, Math.max(0, window.scrollY + b.getBoundingClientRect().top - 62)); break; }
      case 'sub': { const fr = el.dataset.fr; irAba(fr, abaAtual(fr), el.dataset.v); render(); break; }
      case 'f2-colunas': f2.colunas = el.dataset.v; render(); break;
      case 'f2-bloco': f2.bloco = el.dataset.v; render(); break;
      case 'f2-export': FAT.exportar.resumo(FAT.resumo.completar(f2.res), { competencia: f2.competencia, validadoPor: f2.fluxo.aprovacao && f2.fluxo.aprovacao.por, validadoEm: f2.fluxo.aprovacao && f2.fluxo.aprovacao.em, aval: f2.aval, avalItens: itensAval('f2') }); break;
      case 'cfg-aba': rg.aba = el.dataset.v; rg.edit = null; history.replaceState(null, '', '#regras/' + rg.aba); render(); break;
      case 'cfg-exportar': baixarJSON(config, 'parametros-portal-fat.json'); break;
      case 'cfg-importar': $json.value = ''; $json.click(); break;
      case 'cfg-reset': if (confirm(R.ativo ? 'Restaurar todos os parâmetros para o padrão? As alterações feitas no portal serão perdidas para todo mundo.' : 'Restaurar todos os parâmetros para o padrão? As alterações feitas neste navegador serão perdidas.')) { config = R.ativo ? FAT.store.clone(FAT.DEFAULT_CONFIG) : FAT.store.resetConfig(); if (R.ativo) salvarConfig(); toast('Parâmetros restaurados.'); render(); } break;
      case 'regra-nova': rg.edit = -1; rg.novaBase = null; rg.ver = null; render(); window.scrollTo(0, 0); break;
      case 'regra-filtro': rg.rotinaFiltro = el.dataset.v; render(); break;
      case 'regra-editar': rg.edit = +el.dataset.i; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); break;
      case 'regra-cancelar': rg.edit = null; render(); break;
      case 'regra-excluir': { const r = config.regras[+el.dataset.i]; if (confirm(`Excluir a regra do tipo ${r.tipo} (${r.nome})?`)) { config.regras.splice(+el.dataset.i, 1); salvarConfig(); render(); } break; }
      case 'regra-salvar': {
        const v = (id) => document.getElementById(id).value.trim();
        if (!v('r-tipo')) { toast('Informe o tipo de operação.'); return; }
        const campo = v('r-campo');
        const nova = { tipo: v('r-tipo'), nome: v('r-nome'), analise: v('r-analise'), acao: v('r-acao'),
          condicao: campo ? { campo, operador: v('r-op'), valores: v('r-valores').split(',').map((x) => x.trim()).filter(Boolean) } : null };
        if (rg.edit === -1) config.regras.push(nova); else config.regras[rg.edit] = nova;
        rg.edit = null; salvarConfig(); toast('Regra salva.'); render(); break;
      }
      case 'tipo-add': {
        const cod = document.getElementById('t-cod').value.trim();
        if (!cod) { toast('Informe o código.'); return; }
        if (config.tiposOperacao.some((t) => t.codigo === cod)) { toast('Esse código já existe.'); return; }
        config.tiposOperacao.push({ codigo: cod, descricao: document.getElementById('t-desc').value.trim(), tipo: document.getElementById('t-tipo').value });
        salvarConfig(); render(); break;
      }
      case 'uf-add': {
        const u = FAT.parse.pad(document.getElementById('uf-u').value, 2), f = FAT.parse.pad(document.getElementById('uf-f').value, 6), n = document.getElementById('uf-n').value.trim();
        if (!u || !f) { toast('Informe unidade e filial.'); return; }
        config.unidadeFilial[u] = f; if (n) config.filiais[f] = n; salvarConfig(); render(); break;
      }
      case 'uf-del': delete config.unidadeFilial[el.dataset.u]; salvarConfig(); render(); break;
      case 'ct-add': { const c = document.getElementById('ct-c').value.trim(); if (!c) { toast('Informe a conta.'); return; } config.contaTopico[c] = document.getElementById('ct-t').value; salvarConfig(); render(); break; }
      case 'ct-del': delete config.contaTopico[el.dataset.c]; salvarConfig(); render(); break;
      case 'ir-ajustes': rg.aba = 'ajustes'; break;
      case 'ir-secao': { const fr = el.dataset.fr || FR_ATUAL(), ab = abaDoAlvo(el.dataset.alvo); if (ab && state[fr] && state[fr].res) { irAba(fr, ab, ALVO_SUB[el.dataset.alvo]); render(); } const alvo = document.getElementById(el.dataset.alvo); if (alvo) { if (alvo.tagName === 'DETAILS') alvo.open = true; alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); alvo.classList.add('pisca'); setTimeout(() => alvo.classList.remove('pisca'), 1600); } else toast('Essa parte ainda não está disponível.'); break; }
      case 'aj-filtro': rg.ajFiltro = el.dataset.v; render(); break;
      case 'aj-importar': { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xlsm,.xls'; inp.onchange = () => { if (inp.files[0]) importarAjustesPlanilha(inp.files[0]); }; inp.click(); break; }
      case 'aj-status': { const x = ajustesCfg()[+el.dataset.i]; if (el.dataset.v === 'ativo' && !String(x.motivo || '').trim()) { toast('Preencha o motivo antes de aceitar.'); return; } x.status = el.dataset.v; x.ativo = el.dataset.v === 'ativo'; x.revisadoPor = quemAgora(); x.revisadoEm = agora(); salvarConfig(); render(); break; }
      case 'aj-excluir': ajustesCfg().splice(+el.dataset.i, 1); salvarConfig(); render(); break;
      case 'aj-aceitar-todos': {
        const pend = ajustesCfg().filter((x) => (x.status || 'ativo') === 'revisar');
        const sem = pend.filter((x) => !String(x.motivo || '').trim()).length;
        const motivo = sem ? prompt(`${sem} ajuste(s) sem motivo. Escreva um motivo para usar neles:`, 'Ajuste da planilha revisado') : '';
        if (sem && !motivo) return;
        pend.forEach((x) => { if (!String(x.motivo || '').trim()) x.motivo = motivo; x.status = 'ativo'; x.ativo = true; x.revisadoPor = quemAgora(); x.revisadoEm = agora(); });
        salvarConfig(); toast(`${pend.length} ajuste(s) ativos. Valem na próxima vez que o resumo for processado.`); render(); break;
      }
      case 'aj-salvar': {
        const a = rg.aj;
        if (!a.ra.trim()) { toast('Informe o RA.'); return; }
        if (!a.serie && !a.tipo) { toast('Informe o semestre ou o tipo de aluno.'); return; }
        if (!a.motivo.trim()) { toast('O motivo é obrigatório.'); return; }
        ajustesCfg().push({ id: 'aj' + Date.now().toString(36), ra: a.ra.trim(), doc: a.doc.trim(), conta: a.conta.trim(), valor: a.valor === '' ? '' : +String(a.valor).replace(/\./g, '').replace(',', '.'), tipo: a.tipo, serie: a.serie ? +a.serie : '', motivo: a.motivo.trim(), status: 'ativo', ativo: true, por: quemAgora(), em: agora() });
        rg.aj = { ra: '', doc: '', conta: '', valor: '', tipo: '', serie: '', motivo: '' }; rg.ajFiltro = 'ativo';
        salvarConfig(); toast('Ajuste salvo. Vale na próxima vez que o resumo for processado.'); render(); break;
      }
      case 'hist-export': { const h = historico(); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(h), 'Histórico'); XLSX.writeFile(wb, 'historico-aprovacoes-portal-fat.xlsx'); break; }
      case 'hist-limpar': if (confirm('Apagar todo o histórico de aprovações e os relatórios guardados neste navegador?')) { FAT.store.limparHistorico(); FAT.store.limparRelatorios(); render(); } break;
    }
  });

  // Atalhos do painel de aval: A de acordo, N não de acordo, setas para navegar.
  document.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Escape') { const x = document.querySelector('.drawer .dw-x'); if (x && !(ev.target.closest && ev.target.closest('input, textarea, select'))) { x.click(); return; } }
    const fr = state.rota === 'frente1' ? 'f1' : state.rota === 'frente2' ? 'f2' : null;
    if (!fr || state[fr].fluxo.status !== 'em_aprovacao' || !podeAprovar(state[fr])) return;
    const ws = document.getElementById('avalws-' + fr); if (!ws) return;
    const t = ev.target;
    if (t.closest && t.closest('input, textarea, select')) { if (ev.key === 'Escape') t.blur(); return; }
    const r = ws.getBoundingClientRect(); if (r.bottom < 80 || r.top > innerHeight - 80) return;
    const k = ev.key.toLowerCase();
    if (k === 'a') { ev.preventDefault(); marcarAval(fr, 'sim'); }
    else if (k === 'n') { ev.preventDefault(); marcarAval(fr, 'nao'); }
    else if (k === 'arrowdown' || k === 'j') { ev.preventDefault(); moverSel(fr, 1); }
    else if (k === 'arrowup' || k === 'k') { ev.preventDefault(); moverSel(fr, -1); }
  });

  $main.addEventListener('keydown', (ev) => {
    if (ev.target.dataset && ev.target.dataset.convtx && ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); const b = ev.target.parentNode.querySelector('[data-action="conv-enviar"]'); if (b) b.click(); return; }
    const d = ev.target.closest('.drop');
    if (d && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); d.click(); }
  });

  // Grava ajuda ou comentário na hora (não espera o agendamento) e atualiza só o que mostra a conversa.
  async function conversar(fr, k, corpo) {
    const s = state[fr];
    if (!convLigada(fr)) { toast('A conversa funciona só no portal compartilhado, com login.'); return; }
    const bts = document.querySelectorAll(`.conv[data-conv-k="${CSS.escape(fr + '|' + k)}"] button`); bts.forEach((b) => { b.disabled = true; });
    try {
      await salvarPendentes();
      const r = await R.api('PATCH', 'conferencias?id=' + encodeURIComponent(s.id), corpo);
      const v = r && r.decisoes ? r.decisoes[k] : undefined;
      const d = s.decisoes[k] || (s.decisoes[k] = {});
      if (v === null) { delete d.ajuda; delete d.comentarios; }
      else if (v) { if (v.ajuda) d.ajuda = v.ajuda; else delete d.ajuda; d.comentarios = v.comentarios || []; }
      atualizaConv(fr, k);
      if (corpo.comentarios && typeof corpo.comentarios[k] === 'string') toast('Comentário enviado.');
    } catch (e) { toast('Não consegui gravar: ' + e.message); bts.forEach((b) => { b.disabled = false; }); }
  }
  function atualizaConv(fr, k, soDecisao) {
    const id = CSS.escape(fr + '|' + k), d = itemDec(fr, k);
    document.querySelectorAll(`[data-decpor="${id}"]`).forEach((x) => { x.innerHTML = decPorTxt(d); });
    if (soDecisao) { if (fr === 'f1' && state.f1.res) atualizaAndamento('f1'); return; }
    document.querySelectorAll(`[data-cvmark="${id}"]`).forEach((x) => { x.innerHTML = marcasConv(d); });
    document.querySelectorAll(`.conv[data-conv-k="${id}"]`).forEach((x) => { x.outerHTML = conversaHTML(fr, k); });
    if (state[fr].res) atualizaAndamento(fr);
  }
  function aplicarBind(el) {
    const partes = el.dataset.bind.split('.');
    let o = state; partes.slice(0, -1).forEach((p) => { o = o[p]; });
    o[partes[partes.length - 1]] = el.type === 'checkbox' ? el.checked : el.value;
  }
  $main.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.dataset.bind && el.type === 'search') {
      aplicarBind(el);
      clearTimeout(el._t);
      el._t = setTimeout(() => { const pos = el.selectionStart; render(); const n = document.querySelector(`[data-bind="${el.dataset.bind}"]`); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 250);
    } else if (el.dataset.bind && el.type === 'text') aplicarBind(el);
    if (el.dataset.avalbusca) { const fr = el.dataset.avalbusca; state[fr].avalBusca = el.value; clearTimeout(state[fr]._tb); state[fr]._tb = setTimeout(() => atualizaAval(fr), 200); }
    if (el.dataset.avalobs) { const [fr, k] = el.dataset.avalobs.split(/\|(.*)/s); const a = state[fr].aval[k] || (state[fr].aval[k] = {}); a.obs = el.value; agendar(fr, 'aval', k); }
    if (el.dataset.obs) { const d = state.f1.decisoes[el.dataset.obs] || (state.f1.decisoes[el.dataset.obs] = {}); d.obs = el.value; agendar('f1', 'decisoes', el.dataset.obs); document.querySelectorAll(`[data-obs="${CSS.escape(el.dataset.obs)}"]`).forEach((x) => { if (x !== el) x.value = el.value; }); }
  });
  $main.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset.bind && el.type !== 'search' && el.type !== 'text') {
      const frc = el.dataset.bind.endsWith('.competencia') && el.dataset.bind.split('.')[0];
      if (frc && state[frc].res && state[frc].competencia !== el.value && !novaConferencia(frc)) { el.value = state[frc].competencia; return; }
      aplicarBind(el);
      if (el.tagName === 'SELECT' || el.dataset.bind.endsWith('competencia')) render();
    }
    if (el.dataset.aval) {
      const [fr, k] = el.dataset.aval.split(/\|(.*)/s);
      const a = state[fr].aval[k] || (state[fr].aval[k] = {}); a.ok = el.value;
      const tr = el.closest('tr'); if (tr) { tr.classList.remove('aval-sim', 'aval-nao'); if (el.value) tr.classList.add('aval-' + el.value); }
      const box = document.getElementById('aval-resumo-' + fr); if (box) box.innerHTML = resumoAvalHTML(fr);
      atualizaAndamento(fr);
    }
    if (el.dataset.dec) {
      const d = state.f1.decisoes[el.dataset.dec] || (state.f1.decisoes[el.dataset.dec] = {}); d.decisao = el.value; agendar('f1', 'decisoes', el.dataset.dec);
      document.querySelectorAll(`[data-dec="${CSS.escape(el.dataset.dec)}"]`).forEach((x) => { if (x !== el) x.value = el.value; });
      atualizaAndamento('f1');
    }
    if (el.dataset.f3aj) {
      const a = f3Ajuste(el.dataset.id), k = el.dataset.f3aj; a[k] = el.type === 'checkbox' ? el.checked : el.value.trim(); state.f3.sujo = true;
      if (k === 'nota' && a.nota) a.classe = ''; if (k === 'classe' && a.classe) a.nota = '';
      f3Depois();
    }
    if (el.dataset.f3sel) { const sl = state.f3.selec; if (el.checked) sl.add(el.dataset.f3sel); else sl.delete(el.dataset.f3sel); const tr = el.closest('tr'); if (tr) tr.classList.toggle('sel', el.checked); f3AtualizaLote(); }
    if (el.dataset.f3todas) { const sl = state.f3.selec; f3Lista().forEach((it) => (el.checked ? sl.add(it.id) : sl.delete(it.id))); f3Render(); }
    if (el.dataset.f3op) { cfgF3().opcoes[el.dataset.f3op] = el.value; salvarConfig(); toast('Opção atualizada. Vale na próxima vez que a base for processada.'); }
    if (el.dataset.cconta) {
      const g = cfgF3().contas[+el.dataset.cconta], k = el.dataset.k, v = el.type === 'checkbox' ? el.checked : el.value.trim();
      if (k === 'conta' && !v) { el.value = g.conta; toast('A conta não pode ficar em branco. Para tirar a regra, use Remover.'); return; }
      if (v) g[k] = v; else delete g[k];
      salvarConfig(); toast('Regra atualizada. Vale na próxima vez que a base for processada.');
    }
    if (el.dataset.selop) { const sl = state.f1.selec; if (el.checked) sl.add(el.dataset.selop); else sl.delete(el.dataset.selop); const tr = el.closest('tr'); if (tr) tr.classList.toggle('sel', el.checked); atualizaLote(); }
    if (el.dataset.selall) { const sl = state.f1.selec; listaPend(state.f1.res).forEach((p) => (el.checked ? sl.add(p.idOp) : sl.delete(p.idOp))); render(); }
    if (el.dataset.usrPapel) R.api('PATCH', 'usuarios?id=' + encodeURIComponent(el.dataset.usrPapel), { papel: el.value }).then(() => { toast('Perfil atualizado.'); recarregarUsuarios(); }).catch((e) => { toast(e.message); recarregarUsuarios(); });
    if (el.dataset.cfg) { config[el.dataset.cfg] = el.dataset.bool ? !!el.value : el.value; salvarConfig(); toast('Parâmetro atualizado.'); }
    if (el.dataset.ajmotivo != null) { ajustesCfg()[+el.dataset.ajmotivo].motivo = el.value; salvarConfig(); }
    if (el.dataset.tipoI) { config.tiposOperacao[+el.dataset.tipoI].tipo = el.value; salvarConfig(); toast('Classificação atualizada.'); }
    if (el.dataset.uf) { config.unidadeFilial[el.dataset.uf] = FAT.parse.pad(el.value, 6); salvarConfig(); }
    if (el.dataset.fn != null) { config.filiais[el.dataset.fn] = el.value.trim(); salvarConfig(); }
    if (el.dataset.ct) { config.contaTopico[el.dataset.ct] = el.value; salvarConfig(); }
    if (el.dataset.un != null) {
      const u = config.unidadesResumo[+el.dataset.un], k = el.dataset.k;
      u[k] = (k === 'iss' || k === 'pdd') ? (parseFloat(String(el.value).replace(',', '.')) || 0) / 100 : el.value.trim();
      salvarConfig(); toast('Unidade atualizada.');
    }
  });

  $main.addEventListener('dragover', (ev) => { const d = ev.target.closest('.drop'); if (d) { ev.preventDefault(); d.classList.add('over'); } });
  $main.addEventListener('dragleave', (ev) => { const d = ev.target.closest('.drop'); if (d) d.classList.remove('over'); });
  $main.addEventListener('drop', (ev) => {
    const d = ev.target.closest('.drop');
    if (!d || d.closest('fieldset[disabled]')) return;
    ev.preventDefault(); d.classList.remove('over');
    if (ev.dataTransfer.files.length) lerArquivos([...ev.dataTransfer.files], d.dataset.alvo);
  });
  $file.addEventListener('change', () => { if ($file.files.length) lerArquivos([...$file.files], state.uploadAlvo); });
  $json.addEventListener('change', async () => {
    const f = $json.files[0]; if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!obj.tiposOperacao || !obj.regras || !obj.unidadesResumo) throw new Error('arquivo não parece ser de parâmetros do Portal FAT');
      config = obj; salvarConfig(); toast('Parâmetros importados.'); render();
    } catch (e) { toast('Não consegui importar: ' + e.message); }
  });

  if (!window.XLSX) {
    $main.innerHTML = '<div class="page"><div class="alert bad"><div><b>Não foi possível carregar a biblioteca de leitura de Excel.</b>O portal precisa de acesso à internet para carregar o componente (cdnjs). Verifique a conexão e recarregue a página.</div></div></div>';
  } else {
    (async () => {
      const ok = await R.iniciar();
      if (ok === 'login') return;
      if (R.ativo) {
        montarUsuario();
        try { const p = await R.api('GET', 'parametros'); config = p.config || FAT.store.clone(FAT.DEFAULT_CONFIG); } catch (e) { toast('Não consegui carregar os parâmetros: ' + e.message); }
      }
      irPara();
    })();
  }
})();
