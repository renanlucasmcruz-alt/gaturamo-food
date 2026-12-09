/* Gaturamo Food — painel da equipe: cozinha ao vivo, cardápio, loja, equipe e resumo */
const BASE = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
const S = { user: null, mems: [], mem: null, st: null, view: ls('gf-view') || 'hoje', orders: [], cats: [], prods: [], costs: {}, zones: [],
  authMode: 'entrar', msg: '', busy: false, recovery: false, edit: null, invites: null, team: null, sum: null, courierFor: null };
const STORE_COLS = 'id,slug,name,segment,initials,color1,color2,accent,prep_label,eta,is_open,min_order,pickup_enabled,delivery_enabled,pix_key,pix_name,whatsapp,address,created_at,card_fee_pct,tables_count,hours,delivery_mode';
const ROLEN = { dono: 'Dono', gerente: 'Gerente', cozinha: 'Cozinha' };
const VIEWS = [['hoje', 'Hoje', ['dono', 'gerente']], ['cozinha', 'Cozinha', ['dono', 'gerente', 'cozinha']], ['mesas', 'Mesas', ['dono', 'gerente', 'cozinha']], ['pedidos', 'Pedidos', ['dono', 'gerente', 'cozinha']], ['cardapio', 'Cardápio', ['dono', 'gerente']], ['resumo', 'Resumo', ['dono']], ['financeiro', 'Financeiro', ['dono']], ['loja', 'Loja', ['dono']], ['equipe', 'Equipe', ['dono']]];
const can = v => S.mem && (VIEWS.find(x => x[0] === v) || [, , []])[2].includes(S.mem.role);
const STN = () => ({ novo: 'Novo', preparo: (S.st && S.st.prep_label) || 'Em preparo', pronto: 'Pronto', saiu: 'Saiu para entrega', entregue: 'Entregue', recusado: 'Recusado' });
const storeUrl = () => BASE + 'loja.html?s=' + encodeURIComponent(S.st.slug);

/* ---------- autenticação ---------- */
async function boot() {
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === 'PASSWORD_RECOVERY') { S.recovery = true; S.user = session && session.user; render(); return; }
    if (ev === 'SIGNED_OUT') { S.user = null; S.mem = null; S.st = null; unsub(); render(); }
  });
  const { data } = await sb.auth.getSession();
  S.user = data.session ? data.session.user : null;
  if (S.user && !S.recovery) await afterLogin(); else render();
}
async function afterLogin() {
  S.busy = false;
  const { data, error } = await sb.from('store_members').select('role,display_name,store_id,stores(id,slug,name)').eq('user_id', S.user.id);
  if (error) { S.msg = errMsg(error); render(); return; }
  S.mems = (data || []).filter(m => m.stores);
  const last = ls('gf-store');
  const m = S.mems.find(x => x.store_id === last) || S.mems[0];
  if (m) await openStore(m); else render();
}
async function authSubmit(e) {
  e.preventDefault(); const f = e.target; const email = f.email ? f.email.value.trim() : '', pass = f.pass ? f.pass.value : ''; S.email = email;
  S.msg = ''; S.busy = true; render();
  try {
    if (S.recovery) { const { error } = await sb.auth.updateUser({ password: pass }); if (error) throw error; S.recovery = false; S.msg = ''; history.replaceState(null, '', location.pathname); await afterLogin(); return; }
    if (S.authMode === 'entrar') { const { data, error } = await sb.auth.signInWithPassword({ email, password: pass }); if (error) throw error; S.user = data.user; await afterLogin(); return; }
    if (S.authMode === 'criar') { const { data, error } = await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: BASE + 'painel.html' } }); if (error) throw error;
      if (data.session) { S.user = data.user; await afterLogin(); return; } S.authMode = 'entrar'; S.msg = 'Conta criada! Abra o e-mail que enviamos para confirmar e depois entre aqui.'; }
    if (S.authMode === 'senha') { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: BASE + 'painel.html' }); if (error) throw error; S.authMode = 'entrar'; S.msg = 'Enviamos um link para criar uma nova senha. Confira seu e-mail.'; }
  } catch (err) { S.msg = traduz(errMsg(err)); }
  S.busy = false; render();
}
const traduz = m => /invalid login/i.test(m) ? 'E-mail ou senha incorretos.' : /not confirmed/i.test(m) ? 'Confirme seu e-mail antes de entrar (veja a caixa de entrada e o spam).' : /already registered/i.test(m) ? 'Este e-mail já tem conta. Use "Entrar".' : /at least 6/i.test(m) ? 'A senha precisa de pelo menos 6 caracteres.' : /rate limit/i.test(m) ? 'Muitas tentativas. Espere um minuto e tente de novo.' : m;
function authView() {
  const t = S.recovery ? 'Criar nova senha' : { entrar: 'Entrar no painel', criar: 'Criar sua conta', senha: 'Recuperar senha' }[S.authMode];
  return `<div class="authw"><div class="card auth"><div class="abrand">${birdLogo(40)}<div><b>Gaturamo Food</b><small>Painel da loja</small></div></div><h1>${t}</h1>
  <form id="authf" novalidate>${S.recovery ? '' : `<label class="lbl" for="email">E-mail</label><input class="f" id="email" name="email" type="email" autocomplete="email" required value="${esc(S.email || '')}">`}
  ${S.authMode !== 'senha' || S.recovery ? `<label class="lbl" for="pass">${S.recovery ? 'Nova senha' : 'Senha'}</label><input class="f" id="pass" name="pass" type="password" minlength="6" autocomplete="${S.authMode === 'criar' || S.recovery ? 'new-password' : 'current-password'}" required>` : ''}
  ${S.msg ? `<p class="amsg" role="status">${esc(S.msg)}</p>` : ''}
  <button class="btn wide" ${S.busy ? 'disabled' : ''}>${S.busy ? 'Aguarde…' : S.recovery ? 'Salvar senha' : { entrar: 'Entrar', criar: 'Criar conta', senha: 'Enviar link' }[S.authMode]}</button></form>
  ${S.recovery ? '' : `<div class="alinks">${S.authMode !== 'entrar' ? '<button data-a="am" data-m="entrar">Já tenho conta</button>' : '<button data-a="am" data-m="criar">Criar conta</button><button data-a="am" data-m="senha">Esqueci a senha</button>'}</div>`}</div>
  <p class="note" style="text-align:center;margin-top:14px">Área da equipe da loja. Clientes pedem pelo link da loja.</p></div>`;
}
function joinView() {
  return `${topbar()}<main><div class="card" style="max-width:520px;margin:30px auto"><h1 style="font-size:24px">Entrar numa loja</h1><p class="note">Peça ao dono da loja o código de convite. Cada código dá um acesso: dono, gerente ou cozinha.</p>
  <form id="joinf"><label class="lbl" for="code">Código de convite</label><input class="f" id="code" autocomplete="off" autocapitalize="off" required placeholder="Ex.: 3fa9c2b17d04" value="${esc(S.jcode || '')}">
  <label class="lbl" for="dn">Seu nome (aparece para a equipe)</label><input class="f" id="dn" maxlength="60" placeholder="Ex.: Ana" value="${esc(S.jname || '')}">
  ${S.msg ? `<p class="amsg">${esc(S.msg)}</p>` : ''}<button class="btn wide" style="margin-top:14px" ${S.busy ? 'disabled' : ''}>Entrar na loja</button>${S.st ? '<button type="button" class="btn alt wide" style="margin-top:8px" data-a="cancelJoin">Voltar</button>' : ''}</form></div></main>`;
}
async function joinSubmit(e) {
  e.preventDefault(); S.jcode = $('#code').value.trim().toLowerCase(); S.jname = $('#dn').value.trim(); S.busy = true; S.msg = ''; render();
  const { data, error } = await sb.rpc('join_store', { p_code: S.jcode, p_name: S.jname || null });
  S.busy = false;
  if (error) { S.msg = errMsg(error); render(); return; }
  S.msg = ''; S.joining = false; await afterLogin();
}

/* ---------- loja aberta ---------- */
let chan = null, pollT = null, tickT = null;
function unsub() { if (chan) { sb.removeChannel(chan); chan = null; } clearInterval(pollT); clearInterval(tickT); }
async function openStore(m) {
  unsub(); S.mem = m; ls('gf-store', m.store_id); S.invites = S.team = S.sum = null; S.more = false; F.d = null; F.modal = null; M.loaded = false; M.tab = null; M.screen = 'grid'; M.tabs = [];
  const { data: st, error } = await sb.from('stores').select(STORE_COLS).eq('id', m.store_id).single();
  if (error) { S.msg = errMsg(error); render(); return; }
  S.st = st; if (!can(S.view)) S.view = can('hoje') ? 'hoje' : 'cozinha';
  await Promise.all([loadOrders(), loadMenu()]);
  chan = sb.channel('orders-' + st.id).on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: 'store_id=eq.' + st.id }, onOrderChange)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'stores', filter: 'id=eq.' + st.id }, p => { Object.assign(S.st, p.new); topRefresh(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tabs', filter: 'store_id=eq.' + st.id }, () => loadTabs().then(softRender))
    .subscribe();
  pollT = setInterval(() => loadOrders().then(() => softRender()), 20000);
  tickT = setInterval(tick, 1000);
  render();
}
const ORDER_SEL = 'id,tab_id,table_label,number,status,channel,mode,customer_name,customer_phone,address,zone_name,subtotal,fee,discount,total,payment,paid,change_for,notes,courier,created_at,accepted_at,ready_at,dispatched_at,delivered_at,order_items(name,qty,unit_price,unit_cost,options,note)';
async function loadOrders() {
  const since = new Date(Date.now() - 36 * 3600e3).toISOString();
  const { data, error } = await sb.from('orders').select(ORDER_SEL).eq('store_id', S.st.id).or(`created_at.gte."${since}",status.in.(novo,preparo,pronto,saiu)`).order('created_at', { ascending: false }).limit(300);
  if (!error) { const before = new Set(S.orders.map(o => o.id)); S.orders = data; if (seen) data.filter(o => !before.has(o.id) && o.status === 'novo').forEach(o => alertNew(o)); seen = true; }
}
let seen = false;
async function onOrderChange(p) {
  if (p.eventType === 'INSERT') {
    const { data } = await sb.from('orders').select(ORDER_SEL).eq('id', p.new.id).single();
    if (data && !S.orders.some(o => o.id === data.id)) { S.orders.unshift(data); alertNew(data); }
  } else if (p.eventType === 'UPDATE') { const o = S.orders.find(x => x.id === p.new.id); if (o) Object.assign(o, p.new); }
  softRender();
}
async function loadMenu() {
  const [c, p, z] = await Promise.all([
    sb.from('categories').select('*').eq('store_id', S.st.id).order('position'),
    sb.from('products').select('id,category_id,name,description,price,available,featured,option_groups,art,image_url,position').eq('store_id', S.st.id).order('position'),
    sb.from('zones').select('*').eq('store_id', S.st.id).order('position')]);
  S.cats = c.data || []; S.prods = p.data || []; S.zones = z.data || [];
  if (['dono', 'gerente'].includes(S.mem.role)) { const { data } = await sb.rpc('product_costs', { p_store: S.st.id }); S.costs = Object.fromEntries((data || []).map(r => [r.id, r.cost])); }
}

/* ---------- som e alerta ---------- */
let audioCtx = null; const fresh = new Set();
const soundOn = () => !!audioCtx && ls('gf-sound') === '1';
function beep() { if (!soundOn()) return; [[880, 0], [1175, .22], [880, .6], [1175, .82]].forEach(([f, t]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(), n = audioCtx.currentTime + t; o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(audioCtx.destination); g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(.4, n + .02); g.gain.exponentialRampToValueAtTime(.0001, n + .45); o.start(n); o.stop(n + .5); }); }
function alertNew(o) { fresh.add(o.id); setTimeout(() => { fresh.delete(o.id); softRender(); }, 6000); beep(); if (document.hidden) document.title = '🔔 Novo pedido #' + o.number; if (ls('gf-autoprint') === '1') setTimeout(() => printOrder(o.id), 400); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) { document.title = 'Painel · Gaturamo Food'; if (S.st) loadOrders().then(softRender); } });

/* ---------- cabeçalho ---------- */
function birdLogo(z) { return `<svg width="${z}" height="${z}" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="24" fill="#FBF7EF"/><g transform="translate(2 4)">${BIRD}</g></svg>`; }
const ICONS = {
  hoje: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z"/>',
  cozinha: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 3-3 4-4 4 0-2 0-4-2-6-1 4-5 6-5 11 0 4 4 7 8 7z"/>',
  mesas: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  pedidos: '<path d="M6 2.5h12v19l-3-2-3 2-3-2-3 2z"/><path d="M9 7.5h6M9 11.5h6M9 15.5h3.5"/>',
  cardapio: '<path d="M5 3.5h10.5A3.5 3.5 0 0 1 19 7v13.5H8.5A3.5 3.5 0 0 1 5 17z"/><path d="M9 8.5h6M9 12.5h6"/>',
  resumo: '<path d="M3.5 3.5v17h17"/><path d="M7.5 15l4-4.5 3 3 5-6"/>',
  financeiro: '<rect x="2.5" y="5.5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M16 15h2.5"/>',
  loja: '<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4.5 10v10.5h15V10"/><path d="M9.5 20.5v-5h5v5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/>',
  equipe: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20c0-2.8-1.7-4.8-4.3-5.6"/>',
  mais: '<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  sair: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10"/>',
  troca: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  cash: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/>', bag: '<path d="M5 8h14l-1 12.5H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  ticket: '<path d="M4 7.5V5h16v2.5a2 2 0 0 0 0 4V14a2 2 0 0 0 0 4v1H4v-1a2 2 0 0 0 0-4v-2.5a2 2 0 0 0 0-4z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.2"/>', ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'
};
const ico = (k, z = 20) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ''}</svg>`;
function navBadge(k) {
  if (k === 'cozinha') { const n = S.orders.filter(o => o.status === 'novo').length; return n ? `<b class="nb">${n}</b>` : ''; }
  if (k === 'mesas' && typeof M !== 'undefined') { const n = M.tabs.filter(t => S.orders.some(o => o.tab_id === t.id && o.status === 'pronto')).length; return n ? `<b class="nb y">${n}</b>` : ''; }
  return '';
}
const openSw = () => S.st && ['dono', 'gerente'].includes(S.mem.role) ? `<button class="opensw ${S.st.is_open ? 'on' : ''}" data-a="toggleOpen" aria-pressed="${S.st.is_open}"><i></i>${S.st.is_open ? 'Aberta' : 'Fechada'}</button>` : '';
const avatar = () => { const n = (S.mem && S.mem.display_name) || (S.user && S.user.email) || '?'; return `<span class="av">${esc(n.trim()[0].toUpperCase())}</span>`; };
function userMenu() {
  return `<div class="dd hidden" id="dd">${S.mems.length > 1 ? S.mems.map(m => `<button data-a="pick" data-id="${m.store_id}">${ico('troca', 16)} ${esc(m.stores.name)} <small>${ROLEN[m.role]}</small></button>`).join('') + '<hr>' : ''}<button data-a="joinNew">${ico('troca', 16)} Entrar em outra loja</button>${S.st ? `<a href="${esc(storeUrl())}" target="_blank" rel="noopener">${ico('ext', 16)} Abrir a loja do cliente</a>` : ''}<button data-a="logout">${ico('sair', 16)} Sair</button></div>`;
}
function sideHTML() {
  const st = S.st;
  return `<aside class="side"><div class="sbrand">${birdLogo(38)}<div><b>${esc(st.name)}</b><small>Gaturamo Food</small></div></div>
  <div class="sopen">${openSw()}</div>
  <nav class="snav">${VIEWS.filter(v => can(v[0])).map(v => `<a href="#${v[0]}" data-a="view" data-v="${v[0]}" class="${S.view === v[0] ? 'on' : ''}">${ico(v[0])}<span>${v[1]}</span>${navBadge(v[0])}</a>`).join('')}</nav>
  <div class="sfoot who"><button class="ubtn" data-a="menu" aria-haspopup="true">${avatar()}<span><b>${esc((S.mem && S.mem.display_name) || (S.user && S.user.email) || '')}</b><small>${ROLEN[S.mem.role]}</small></span>${ico('mais', 18)}</button>${userMenu()}</div></aside>`;
}
const MOB_MAIN = { dono: ['hoje', 'cozinha', 'mesas', 'pedidos'], gerente: ['hoje', 'cozinha', 'mesas', 'cardapio'], cozinha: ['cozinha', 'mesas', 'pedidos'] };
function mtopHTML() { return `<header class="mtop">${birdLogo(32)}<b>${esc(S.st.name)}</b>${openSw()}</header>`; }
function bnavHTML() {
  const main = MOB_MAIN[S.mem.role] || ['cozinha'], label = k => (VIEWS.find(v => v[0] === k) || [, k])[1];
  return `<nav class="bnav">${main.map(k => `<a href="#${k}" data-a="view" data-v="${k}" class="${S.view === k ? 'on' : ''}">${ico(k, 22)}<span>${label(k)}</span>${navBadge(k)}</a>`).join('')}<button data-a="more" class="${!main.includes(S.view) ? 'on' : ''}">${ico('mais', 22)}<span>Mais</span></button></nav>`;
}
function moreSheet() {
  const main = MOB_MAIN[S.mem.role] || [];
  return `<div class="msheet" data-a="moreClose"><div class="msbox"><div class="msgrab"></div><div class="msuser">${avatar()}<div><b>${esc((S.mem && S.mem.display_name) || S.user.email)}</b><small>${ROLEN[S.mem.role]} · ${esc(S.st.name)}</small></div></div>
  <div class="msgrid">${VIEWS.filter(v => can(v[0]) && !main.includes(v[0])).map(v => `<a href="#${v[0]}" data-a="view" data-v="${v[0]}" class="${S.view === v[0] ? 'on' : ''}">${ico(v[0], 24)}<span>${v[1]}</span></a>`).join('')}</div>
  <div class="mslist">${S.mems.length > 1 ? S.mems.filter(m => m.store_id !== S.st.id).map(m => `<button data-a="pick" data-id="${m.store_id}">${ico('troca', 18)} Trocar para ${esc(m.stores.name)}</button>`).join('') : ''}<a href="${esc(storeUrl())}" target="_blank" rel="noopener">${ico('ext', 18)} Abrir a loja do cliente</a><button data-a="joinNew">${ico('troca', 18)} Entrar em outra loja</button><button data-a="logout" class="red">${ico('sair', 18)} Sair</button></div></div></div>`;
}
function topbar() { return `<header class="jtop">${birdLogo(34)}<b>Gaturamo Food</b><span style="flex:1"></span>${S.user ? `<button class="btn alt" data-a="logout">Sair</button>` : ''}</header>`; }

function topRefresh() { ['.side', '.mtop', '.bnav'].forEach(sel => { const el = document.querySelector(sel); if (el) el.outerHTML = sel === '.side' ? sideHTML() : sel === '.mtop' ? mtopHTML() : bnavHTML(); }); }

/* ---------- hoje (painel inicial do dono e do gerente) ---------- */
function todayView() {
  if (typeof M !== 'undefined' && !M.loaded) { M.loaded = true; loadTabs().then(() => S.view === 'hoje' && render()); }
  const now = new Date(), today = now.toDateString(), h = now.getHours();
  const l = S.orders.filter(o => new Date(o.created_at).toDateString() === today && o.status !== 'recusado');
  const fat = l.reduce((t, o) => t + o.total, 0), n = l.length;
  const live = S.orders.filter(o => ['novo', 'preparo', 'pronto', 'saiu'].includes(o.status));
  const pix = S.orders.filter(o => o.payment === 'pix' && !o.paid && o.status !== 'recusado');
  const waiting = S.orders.filter(o => o.status === 'novo' && Date.now() - new Date(o.created_at) > 5 * 60000);
  const tabs = typeof M !== 'undefined' ? M.tabs : [];
  const readyT = tabs.filter(t => S.orders.some(o => o.tab_id === t.id && o.status === 'pronto'));
  const alerts = [];
  if (!S.st.is_open) alerts.push(['alert', 'A loja está <b>fechada</b>. Clientes veem o cardápio, mas não conseguem pedir.', 'toggleOpen', 'Abrir agora']);
  if (waiting.length) alerts.push(['clock', `${pl(waiting.length, 'pedido espera', 'pedidos esperam')} aceite há mais de 5 minutos.`, 'view:cozinha', 'Ver cozinha']);
  if (pix.length) alerts.push(['cash', `${pl(pix.length, 'Pix aguardando', 'Pix aguardando')} confirmação · ${R(pix.reduce((t, o) => t + o.total, 0))}.`, 'view:cozinha', 'Conferir']);
  if (readyT.length) alerts.push(['mesas', `${readyT.map(t => 'Mesa ' + esc(t.table_label)).join(', ')} com prato pronto para levar.`, 'view:mesas', 'Ver mesas']);
  const top = {}; l.forEach(o => (o.order_items || []).forEach(i => { top[i.name] = (top[i.name] || 0) + i.qty; }));
  const tops = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5), mx = tops.length ? tops[0][1] : 1;
  const recent = [...S.orders].filter(o => new Date(o.created_at).toDateString() === today).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 7);
  const name = ((S.mem && S.mem.display_name) || '').split(' ')[0];
  const kpi = (icon, label, val, sub, tone = '') => `<div class="tk2 ${tone}"><span class="ti">${ico(icon, 20)}</span><div class="tkl">${label}</div><div class="tv">${val}</div><div class="ts">${sub}</div></div>`;
  return `<div class="hero2"><div><div class="hdate">${(d => d.charAt(0).toUpperCase() + d.slice(1))(now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))}</div><h1>${h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'}${name ? ', ' + esc(name) : ''}</h1></div>
  <a class="btn alt" href="${esc(storeUrl())}" target="_blank" rel="noopener">${ico('ext', 16)}&nbsp; Ver minha loja</a></div>
  <div class="tkpis">${kpi('cash', 'Vendas hoje', R(fat), n ? pl(n, 'pedido', 'pedidos') : 'nenhum pedido ainda', 'blue')}${kpi('ticket', 'Ticket médio', n ? R(Math.round(fat / n)) : '—', 'por pedido')}${kpi('cozinha', 'Em andamento', String(live.length), live.length ? live.filter(o => o.status === 'novo').length + ' novos · ' + live.filter(o => o.status === 'saiu').length + ' na rua' : 'tudo em dia', live.some(o => o.status === 'novo') ? 'warm' : '')}${kpi('mesas', 'Mesas ocupadas', String(tabs.length), S.st.tables_count ? 'de ' + S.st.tables_count + ' mesas' : 'comandas abertas')}</div>
  <div class="tgrid"><div class="tcol">
    <section class="card2"><h2>Precisa da sua atenção</h2>${alerts.length ? alerts.map(([i, t, act, bl]) => `<div class="alrt">${ico(i, 20)}<p>${t}</p><button class="btn alt sm" ${act.startsWith('view:') ? `data-a="view" data-v="${act.slice(5)}"` : `data-a="${act}"`}>${bl}</button></div>`).join('') : `<div class="calm">${ico('ok', 22)}<span>Tudo certo por aqui. Nenhuma pendência agora.</span></div>`}</section>
    <section class="card2"><div class="ch"><h2>Pedidos de hoje</h2><button class="lnk" data-a="view" data-v="pedidos">Ver todos</button></div>${recent.length ? `<div class="feed">${recent.map(o => `<div class="fi"><span class="fn">#${o.number}</span><div class="fw"><b>${o.mode === 'mesa' ? 'Mesa ' + esc(o.table_label || '') : esc(o.customer_name)}</b><small>${hhmm(o.created_at)} · ${o.mode === 'mesa' ? 'salão' : o.mode === 'entrega' ? 'entrega' : 'retirada'} · ${pl((o.order_items || []).reduce((t, i) => t + i.qty, 0), 'item', 'itens')}</small></div><span class="stb s-${o.status}">${o.status === 'entregue' && o.mode === 'mesa' ? 'Na mesa' : STN()[o.status]}</span><b class="fv">${R(o.total)}</b></div>`).join('')}</div>` : `<div class="empty2">${birdLogo(56)}<p><b>Ainda sem pedidos hoje.</b><br>Divulgue o link da loja no Instagram e no WhatsApp.</p></div>`}</section>
  </div><div class="tcol">
    <section class="card2"><h2>Mais vendidos hoje</h2>${tops.length ? tops.map(([n, q]) => `<div class="tbar"><div class="tbl"><span>${esc(n)}</span><b>${q}</b></div><i style="width:${Math.max(6, q / mx * 100)}%"></i></div>`).join('') : '<p class="note">Aparece aqui assim que sair o primeiro pedido.</p>'}</section>
    ${linkCard()}
  </div></div>`;
}

/* ---------- cozinha ---------- */
const age = o => Math.max(0, Math.floor((Date.now() - new Date(o.status === 'novo' ? o.created_at : (o.accepted_at || o.created_at))) / 1000));
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const couriers = () => [...new Set(S.orders.map(o => o.courier).filter(Boolean))].slice(0, 6);
function ticket(o) {
  const s = age(o), cls = s < 600 ? 'fresh' : s < 1200 ? 'mid' : 'late', pixWait = o.payment === 'pix' && !o.paid;
  let act = '';
  if (o.status === 'novo') act = `<button class="kb" data-a="st" data-id="${o.id}" data-to="preparo">Aceitar e preparar</button><button class="kb n" data-a="st" data-id="${o.id}" data-to="recusado">Recusar</button>`;
  else if (o.status === 'preparo') act = `<button class="kb" data-a="st" data-id="${o.id}" data-to="pronto">Marcar como pronto</button>`;
  else if (o.status === 'pronto' && o.mode === 'mesa') act = `<button class="kb g" data-a="st" data-id="${o.id}" data-to="entregue">Levado à mesa ${esc(o.table_label || '')}</button>`;
  else if (o.status === 'pronto' && o.mode === 'retirada') act = `<button class="kb g" data-a="st" data-id="${o.id}" data-to="entregue">Cliente retirou</button>`;
  else if (o.status === 'pronto' && S.st.delivery_mode === 'app') act = `<button class="kb" data-a="callApp" data-id="${o.id}">Chamar entregador</button>`;
  else if (o.status === 'pronto') act = S.courierFor === o.id ? `<form class="cform" data-id="${o.id}"><input class="f" name="c" placeholder="Nome do motoboy" list="couriers" required autofocus maxlength="40"><button class="kb">Saiu</button></form>` : `<button class="kb" data-a="courier" data-id="${o.id}">Despachar motoboy</button>`;
  else if (o.status === 'saiu') act = `<button class="kb g" data-a="st" data-id="${o.id}" data-to="entregue">Entregue</button>`;
  return `<div class="tk ${o.status === 'saiu' ? '' : cls}${fresh.has(o.id) ? ' newin' : ''}"><div class="th"><b>#${o.number}</b><span class="tm" data-id="${o.id}">${o.status === 'saiu' ? hhmm(o.dispatched_at || o.created_at) : mmss(s)}</span></div>
  <div class="who">${o.channel === 'whatsapp' ? '<span class="zpb">WhatsApp</span> ' : ''}${o.payment === 'pix' ? (pixWait ? '<span class="pxw">Aguardando Pix</span> ' : '<span class="pxo">Pix pago ✓</span> ') : ''}${o.mode === 'mesa' ? `<span class="mesab">Mesa ${esc(o.table_label || '')}</span> garçom ${esc(o.customer_phone || '')}` : `${esc(o.customer_name)} · ${o.mode === 'entrega' ? 'Entrega · ' + esc(o.zone_name || '') : 'Retirada'}${o.payment !== 'pix' ? ' · ' + PAYN[o.payment] : ''}`}</div>
  ${o.mode === 'entrega' && o.address ? `<div class="adr">${esc(fmtAddr(o.address))}</div>` : ''}
  <ul>${(o.order_items || []).map(it => `<li><b>${it.qty}x</b>${esc(it.name)}${(it.options || []).length || it.note ? `<small>${esc([...(it.options || []).map(x => x.replace(/^[^:]+: /, '')), it.note].filter(Boolean).join(' · '))}</small>` : ''}</li>`).join('')}</ul>
  ${o.notes ? `<div class="ob">${esc(o.notes)}</div>` : ''}${o.change_for ? `<div class="ob tr">Levar troco: ${R(o.change_for - o.total)} (paga com ${R(o.change_for)})</div>` : ''}
  ${o.status === 'saiu' && o.courier ? `<div class="note" style="font-size:12.5px">Com ${esc(o.courier)}</div>` : ''}
  <div class="ka">${act}${pixWait && o.status !== 'recusado' ? `<button class="kb n" data-a="paid" data-id="${o.id}">Confirmar Pix</button>` : ''}<button class="kb n" data-a="print" data-id="${o.id}">Comanda</button>${o.customer_phone && o.mode !== 'mesa' ? `<a class="kb n" href="${esc(waUrl(o.customer_phone, 'Olá, ' + o.customer_name.split(' ')[0] + '! Aqui é da ' + S.st.name + ', sobre o seu pedido #' + o.number + '.'))}" target="_blank" rel="noopener" title="WhatsApp do cliente">Zap</a>` : ''}</div></div>`;
}
function kitchenView() {
  const col = (sts, t) => { const l = S.orders.filter(o => sts.includes(o.status)).sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); return `<div class="kcol"><h3>${t}<span>${l.length}</span></h3>${l.map(ticket).join('') || '<div class="kempty">Nada aqui</div>'}</div>`; };
  const hasDelivery = S.orders.some(o => o.status === 'saiu') || S.st.delivery_enabled;
  return `<div class="kds"><div class="kds-h"><h1>Cozinha</h1><span class="note">Verde até 10 min · amarelo até 20 · vermelho depois</span>
  <div class="kbar"><button data-a="sound" class="${soundOn() ? 'on' : ''}">${soundOn() ? 'Som ligado' : 'Ativar som de pedido'}</button><button data-a="autoprint" class="${ls('gf-autoprint') === '1' ? 'on' : ''}">Imprimir sozinho: ${ls('gf-autoprint') === '1' ? 'ligado' : 'desligado'}</button><button data-a="fs">Tela cheia</button></div><span class="clock" id="clock">${hhmm(new Date())}</span></div>
  ${!soundOn() ? '<p class="soundtip">Toque em <b>Ativar som de pedido</b> para ouvir a campainha quando chegar pedido novo. Deixe esta tela aberta.</p>' : ''}
  ${S.st.is_open ? '' : `<p class="soundtip warn">A loja está <b>fechada</b>: clientes veem o cardápio mas não conseguem pedir.${['dono', 'gerente'].includes(S.mem.role) ? ' Use o botão <b>Fechada</b> no topo para abrir.' : ''}</p>`}
  <div class="kcols ${hasDelivery ? 'k4' : ''}">${col(['novo'], 'Novos')}${col(['preparo'], STN().preparo)}${col(['pronto'], 'Prontos')}${hasDelivery ? col(['saiu'], 'Na rua') : ''}</div></div>
  <datalist id="couriers">${couriers().map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
}
function tick() { const c = $('#clock'); if (c) c.textContent = hhmm(new Date()); document.querySelectorAll('.tm[data-id]').forEach(el => { const o = S.orders.find(x => x.id === el.dataset.id); if (o && o.status !== 'saiu') el.textContent = mmss(age(o)); }); }

/* ---------- entregador por aplicativo ---------- */
const DEL_APPS = [['Uber', 'https://m.uber.com/'], ['99', 'https://99app.com/99-entrega/'], ['iFood', 'https://portal.ifood.com.br/']];
function callAppModal() {
  const o = S.orders.find(x => x.id === S.callApp); if (!o) return '';
  const txt = callText(o);
  return `<div class="modal" data-a="closeApp"><div class="card pedit"><button class="lnk fx" data-a="closeApp" aria-label="Fechar">✕</button><h2>Chamar entregador · #${o.number}</h2>
  <p class="note">Peça a entrega no app de sua preferência com os dados abaixo. ${o.payment === 'pix' && !o.paid ? '<b style="color:var(--red)">O Pix deste pedido ainda não foi confirmado.</b>' : 'Pagamento já resolvido: o entregador não cobra nada.'}</p>
  <pre class="calltxt" id="calltxt">${esc(txt)}</pre>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="copyCall">Copiar dados</button>${DEL_APPS.map(([n, u]) => `<a class="btn alt" href="${u}" target="_blank" rel="noopener">Abrir ${n}</a>`).join('')}</div>
  <h2 style="margin-top:18px">Entregador a caminho?</h2><p class="note" style="margin-top:0">Marque por qual app saiu. O cliente vê "saiu para entrega".</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap">${DEL_APPS.map(([n]) => `<button class="kb" style="flex:1" data-a="sentApp" data-app="${n}">Saiu com ${n}</button>`).join('')}<button class="kb n" style="flex:1" data-a="sentApp" data-app="Outro app">Outro</button></div></div></div>`;
}
function callText(o) {
  const st = S.st, a = o.address || {};
  return [`COLETA: ${st.name}${st.address ? ' · ' + st.address : ''}${st.whatsapp ? ' · ' + fmtPhone(st.whatsapp) : ''}`,
    `ENTREGA: ${[a.rua && (a.rua + (a.num ? ', ' + a.num : '')), a.comp, o.zone_name].filter(Boolean).join(' · ')}${a.ref ? ' (Ref.: ' + a.ref + ')' : ''}`,
    `CLIENTE: ${o.customer_name} · ${fmtPhone(o.customer_phone)}`,
    `PEDIDO #${o.number} · ${(o.order_items || []).reduce((t, i) => t + i.qty, 0)} itens · ${o.payment === 'pix' ? 'NÃO COBRAR NADA: pago via Pix' : 'COBRAR ' + R(o.total) + ' (' + PAYN[o.payment] + ')'}`].join('\n');
}

/* ---------- pedidos (histórico) ---------- */
function ordersView() {
  const today = new Date().toDateString(); const l = S.orders.filter(o => new Date(o.created_at).toDateString() === today);
  const ok = l.filter(o => o.status !== 'recusado'), fat = ok.reduce((s, o) => s + o.total, 0);
  return `<div class="headrow"><div><h1>Pedidos de hoje</h1><p class="note">${pl(ok.length, 'pedido', 'pedidos')} · ${R(fat)}${ok.length ? ' · ticket médio ' + R(Math.round(fat / ok.length)) : ''}</p></div></div>
  <div class="card" style="margin-top:14px;overflow-x:auto">${l.length ? `<table class="otab"><thead><tr><th>#</th><th>Hora</th><th>Cliente</th><th>Itens</th><th>Tipo</th><th>Pagamento</th><th>Total</th><th>Status</th><th></th></tr></thead><tbody>
  ${l.map(o => `<tr><td><b>${o.number}</b></td><td>${hhmm(o.created_at)}</td><td>${esc(o.customer_name)}<div class="note">${esc(fmtPhone(o.customer_phone))}</div></td><td>${esc((o.order_items || []).map(i => i.qty + 'x ' + i.name).join(', '))}</td><td>${o.mode === 'mesa' ? 'Mesa ' + esc(o.table_label || '') : o.mode === 'entrega' ? 'Entrega' + (o.zone_name ? '<div class="note">' + esc(o.zone_name) + '</div>' : '') : 'Retirada'}</td><td>${PAYN[o.payment]}${o.payment === 'pix' ? (o.paid ? ' <span class="pxo">pago</span>' : ' <span class="pxw">pendente</span>') : ''}</td><td><b>${R(o.total)}</b></td><td><span class="stb s-${o.status}">${STN()[o.status]}</span></td><td><button class="lnk" data-a="print" data-id="${o.id}">Comanda</button></td></tr>`).join('')}</tbody></table>` : '<p class="note">Nenhum pedido hoje ainda. Assim que um cliente pedir pelo link da loja, ele aparece aqui e na Cozinha.</p>'}</div>
  ${linkCard()}`;
}
function linkCard() { const u = storeUrl(); return `<div class="card linkc" style="margin-top:14px"><div><h2>Link da sua loja</h2><p class="note">Coloque na bio do Instagram, no status do WhatsApp e imprima o QR Code no balcão e nas embalagens.</p><div class="cpy"><input class="f" readonly value="${esc(u)}" id="slink"><button class="btn" data-a="copy" data-t="slink">Copiar</button></div><div class="row" style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><a class="btn alt" href="${esc(u)}" target="_blank" rel="noopener">Abrir loja</a><button class="btn alt" data-a="printqr">Imprimir QR Code</button></div></div><div class="qrbox">${qrSvg(u, 150)}</div></div>`; }

/* ---------- cardápio ---------- */
function menuView() {
  const loose = S.prods.filter(p => !S.cats.some(c => c.id === p.category_id));
  const sec = (c, items) => `<div class="card" style="margin-top:16px"><div class="ch"><h2>${esc(c ? c.name : 'Sem categoria')}</h2>${c ? `<div class="cact"><button class="lnk" data-a="catUp" data-id="${c.id}" aria-label="Subir">↑</button><button class="lnk" data-a="catDown" data-id="${c.id}" aria-label="Descer">↓</button><button class="lnk" data-a="catRen" data-id="${c.id}">Renomear</button><button class="lnk red" data-a="catDel" data-id="${c.id}">Excluir</button></div>` : ''}</div>
  ${items.length ? `<table class="stack ed"><thead><tr><th>Produto</th><th>Preço (R$)</th><th>Custo (R$)</th><th>À venda</th><th>Destaque</th><th></th></tr></thead><tbody>${items.map(p => `<tr><td><div class="who2"><div class="pth">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : art({ ...p, n: p.name })}</div><div><b>${esc(p.name)}</b><div class="note">${esc(p.description || '')}</div>${(p.option_groups || []).length ? `<div class="note" style="font-size:12px">${(p.option_groups || []).map(g => esc(g.name)).join(' · ')}</div>` : ''}</div></div></td>
  <td><input class="f" data-price="${p.id}" value="${centsIn(p.price)}" inputmode="decimal" aria-label="Preço de ${esc(p.name)}"></td><td><input class="f" data-cost="${p.id}" value="${S.costs[p.id] ? centsIn(S.costs[p.id]) : ''}" placeholder="—" inputmode="decimal" aria-label="Custo de ${esc(p.name)}"></td>
  <td><button class="mini-sw ${p.available ? 'on' : ''}" data-a="avail" data-id="${p.id}" aria-label="${p.available ? 'À venda' : 'Esgotado'}" aria-pressed="${p.available}"></button></td><td><button class="mini-sw ${p.featured ? 'on' : ''}" data-a="feat" data-id="${p.id}" aria-label="Destaque" aria-pressed="${p.featured}"></button></td><td><button class="lnk" data-a="editP" data-id="${p.id}">Editar</button></td></tr>`).join('')}</tbody></table>` : '<p class="note">Nenhum produto nesta categoria.</p>'}
  ${c ? `<button class="btn alt" style="margin-top:10px" data-a="newP" data-c="${c.id}">+ Produto em ${esc(c.name)}</button>` : ''}</div>`;
  return `<div class="headrow"><div><h1>Cardápio</h1><p class="note">${pl(S.prods.filter(p => p.available).length, 'item à venda', 'itens à venda')}${S.prods.some(p => !p.available) ? ' · ' + pl(S.prods.filter(p => !p.available).length, 'esgotado', 'esgotados') : ''}. Preço e disponibilidade salvam sozinhos e a loja atualiza na hora. O custo fica só para você (calcula o lucro no Resumo).</p></div><button class="btn" data-a="newCat">+ Categoria</button></div>
  ${S.cats.map(c => sec(c, S.prods.filter(p => p.category_id === c.id))).join('')}${loose.length ? sec(null, loose) : ''}${!S.cats.length ? '<div class="card" style="margin-top:16px"><p class="note">Comece criando uma categoria (ex.: Lanches, Bebidas).</p></div>' : ''}${S.edit ? editModal() : ''}`;
}
function editModal() {
  const p = S.edit; const gs = p.option_groups || [];
  return `<div class="modal" data-a="mclose"><div class="card pedit" role="dialog" aria-label="Editar produto"><div class="ch"><h2>${p.id ? 'Editar produto' : 'Novo produto'}</h2><button class="lnk" data-a="mclose" aria-label="Fechar">✕</button></div>
  <form id="pform"><div class="g2"><label><span class="lbl">Nome</span><input class="f" name="name" value="${esc(p.name || '')}" required maxlength="80"></label><label><span class="lbl">Categoria</span><select class="f" name="cat">${S.cats.map(c => `<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
  <label><span class="lbl">Descrição</span><textarea class="f" name="desc" maxlength="240" rows="2">${esc(p.description || '')}</textarea></label>
  <div class="g2"><label><span class="lbl">Preço (R$)</span><input class="f" name="price" value="${p.price != null ? centsIn(p.price) : ''}" inputmode="decimal" required></label><label><span class="lbl">Foto (link da imagem, opcional)</span><input class="f" name="img" value="${esc(p.image_url || '')}" placeholder="https://…" type="url"></label></div>
  <div class="lbl" style="margin-top:16px">Opções do produto <span class="note" style="font-weight:600">(ponto da carne, tamanho, adicionais…)</span></div>
  <div id="groups">${gs.map((g, i) => groupEd(g, i)).join('')}</div><button type="button" class="btn alt" data-a="addG">+ Grupo de opções</button>
  <p class="amsg" id="pmsg"></p><div class="pfoot">${p.id ? `<button type="button" class="btn alt red" data-a="delP" data-id="${p.id}">Excluir produto</button>` : '<span></span>'}<button class="btn">Salvar</button></div></form></div></div>`;
}
function groupEd(g, i) {
  return `<div class="ged" data-g="${i}"><div class="g3"><label><span class="lbl">Nome do grupo</span><input class="f" data-k="name" value="${esc(g.name || '')}" placeholder="Ex.: Adicionais"></label><label><span class="lbl">Mínimo</span><input class="f" data-k="min" type="number" min="0" max="20" value="${g.min || 0}"></label><label><span class="lbl">Máximo</span><input class="f" data-k="max" type="number" min="1" max="20" value="${g.max || 1}"></label></div>
  <label><span class="lbl">Opções: uma por linha, com preço extra depois de ";" (ex.: Bacon; 5,00)</span><textarea class="f" data-k="opts" rows="3">${esc((g.options || []).map(o => o.name + (o.price ? '; ' + centsIn(o.price) : '')).join('\n'))}</textarea></label>
  <p class="note" style="font-size:12px;margin:4px 0 0">Mínimo 1 = obrigatório. Máximo 1 = escolhe só uma.</p><button type="button" class="lnk red" data-a="delG" data-g="${i}">Remover grupo</button></div>`;
}
function readGroups() {
  return [...document.querySelectorAll('.ged')].map(el => { const v = k => el.querySelector(`[data-k=${k}]`).value;
    const options = v('opts').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [n, pr] = l.split(';'); const c = pr ? toCents(pr) : 0; return { name: n.trim().slice(0, 60), price: isFinite(c) && c > 0 ? c : 0 }; });
    const min = Math.max(0, parseInt(v('min')) || 0), max = Math.max(1, parseInt(v('max')) || 1);
    return { name: v('name').trim().slice(0, 60), min: Math.min(min, options.length), max: Math.min(Math.max(max, min), Math.max(options.length, 1)), options };
  }).filter(g => g.name && g.options.length);
}
async function saveProduct(e) {
  e.preventDefault(); const f = e.target, m = $('#pmsg'); const price = toCents(f.price.value);
  if (!isFinite(price) || price <= 0) { m.textContent = 'Informe um preço válido.'; return; }
  const row = { name: f.name.value.trim(), description: f.desc.value.trim(), category_id: f.cat.value || null, price, image_url: f.img.value.trim() || null, option_groups: readGroups() };
  if (!row.name) { m.textContent = 'Informe o nome.'; return; }
  m.textContent = 'Salvando…';
  const q = S.edit.id ? sb.from('products').update(row).eq('id', S.edit.id) : sb.from('products').insert({ ...row, store_id: S.st.id, available: true, position: S.prods.length });
  const { error } = await q; if (error) { m.textContent = errMsg(error); return; }
  S.edit = null; await loadMenu(); render(); toast('Produto salvo');
}

/* ---------- loja (configurações) ---------- */
function storeView() {
  const st = S.st;
  return `<div class="headrow"><div><h1>Sua loja</h1><p class="note">Como a loja aparece para o cliente, Pix, entrega e horários.</p></div></div>
  <form id="sform" class="card" style="margin-top:14px"><h2>Aparência</h2>
  <div class="g2"><label><span class="lbl">Nome da loja</span><input class="f" name="name" value="${esc(st.name)}" required maxlength="60"></label><label><span class="lbl">Iniciais no logo</span><input class="f" name="initials" value="${esc(st.initials || '')}" maxlength="3"></label></div>
  <div class="g3"><label><span class="lbl">Cor 1</span><input class="f clr" type="color" name="color1" value="${esc(st.color1 || '#1c1917')}"></label><label><span class="lbl">Cor 2</span><input class="f clr" type="color" name="color2" value="${esc(st.color2 || '#ea580c')}"></label><label><span class="lbl">Cor dos botões</span><input class="f clr" type="color" name="accent" value="${esc(st.accent || '#ea580c')}"></label></div>
  <div class="g2"><label><span class="lbl">Tempo de entrega (texto)</span><input class="f" name="eta" value="${esc(st.eta || '')}" placeholder="35–45 min" maxlength="30"></label><label><span class="lbl">Nome da etapa de preparo</span><input class="f" name="prep_label" value="${esc(st.prep_label || '')}" placeholder="Na brasa, No forno…" maxlength="30"></label></div>
  <h2 style="margin-top:22px">Pedidos e pagamento</h2>
  <div class="g2"><label><span class="lbl">Pedido mínimo (R$)</span><input class="f" name="min_order" value="${centsIn(st.min_order)}" inputmode="decimal"></label><label><span class="lbl">WhatsApp da loja</span><input class="f" name="whatsapp" value="${esc(st.whatsapp || '')}" placeholder="(65) 99999-0000" inputmode="tel"></label></div>
  <div class="g2"><label><span class="lbl">Chave Pix</span><input class="f" name="pix_key" value="${esc(st.pix_key || '')}" placeholder="CNPJ, CPF, e-mail, celular ou aleatória"></label><label><span class="lbl">Nome do recebedor (como no banco)</span><input class="f" name="pix_name" value="${esc(st.pix_name || '')}" maxlength="25"></label></div>
  <p class="note" style="font-size:12.5px">O cliente recebe um QR Code e um Pix copia e cola já com o valor do pedido. O dinheiro cai direto na sua conta, sem taxa. Confira o pagamento no banco e toque em <b>Confirmar Pix</b> na cozinha.</p>
  <label><span class="lbl">Endereço (para retirada)</span><input class="f" name="address" value="${esc(st.address || '')}" maxlength="140"></label>
  <div class="tg"><label><input type="checkbox" name="delivery_enabled" ${st.delivery_enabled ? 'checked' : ''}> Faz entrega</label><label><input type="checkbox" name="pickup_enabled" ${st.pickup_enabled ? 'checked' : ''}> Cliente pode retirar</label></div>
  <div class="lbl">Quem faz as entregas?</div><div class="dmode"><label class="${st.delivery_mode !== 'app' ? 'on' : ''}"><input type="radio" name="delivery_mode" value="proprio" ${st.delivery_mode !== 'app' ? 'checked' : ''}><b>Motoboy próprio</b><small>Aceita Pix, cartão e dinheiro na entrega</small></label><label class="${st.delivery_mode === 'app' ? 'on' : ''}"><input type="radio" name="delivery_mode" value="app" ${st.delivery_mode === 'app' ? 'checked' : ''}><b>Aplicativo de entrega</b><small>Uber, 99 ou iFood Envios. Entrega só com Pix pago antes</small></label></div>
  <p class="amsg" id="smsg"></p><button class="btn">Salvar alterações</button></form>
  <div class="card" style="margin-top:14px"><div class="ch"><h2>Bairros e taxas de entrega</h2><button class="btn alt" data-a="addZ">+ Bairro</button></div>
  <table class="stack ed"><thead><tr><th>Bairro</th><th>Taxa (R$)</th><th>Tempo (min)</th><th>Ativo</th><th></th></tr></thead><tbody>${S.zones.map(z => `<tr><td><input class="f" data-zn="${z.id}" value="${esc(z.name)}" maxlength="50" style="max-width:none"></td><td><input class="f" data-zf="${z.id}" value="${centsIn(z.fee)}" inputmode="decimal"></td><td><input class="f" data-zm="${z.id}" value="${z.minutes || ''}" inputmode="numeric"></td><td><button class="mini-sw ${z.active ? 'on' : ''}" data-a="zAct" data-id="${z.id}" aria-pressed="${z.active}" aria-label="Ativo"></button></td><td><button class="lnk red" data-a="zDel" data-id="${z.id}">Excluir</button></td></tr>`).join('')}</tbody></table>
  ${S.zones.length ? '' : '<p class="note">Cadastre os bairros que você atende. O cliente escolhe e a taxa entra no pedido.</p>'}</div>${linkCard()}`;
}
async function saveStore(e) {
  e.preventDefault(); const f = e.target, m = $('#smsg'); const mo = toCents(f.min_order.value);
  const row = { name: f.name.value.trim(), initials: f.initials.value.trim().toUpperCase() || null, color1: f.color1.value, color2: f.color2.value, accent: f.accent.value, eta: f.eta.value.trim() || null, prep_label: f.prep_label.value.trim() || null,
    min_order: isFinite(mo) && mo >= 0 ? mo : 0, whatsapp: f.whatsapp.value.trim() || null, pix_key: f.pix_key.value.trim() || null, pix_name: f.pix_name.value.trim() || null, address: f.address.value.trim() || null,
    delivery_enabled: f.delivery_enabled.checked, pickup_enabled: f.pickup_enabled.checked, delivery_mode: f.delivery_mode.value };
  if (row.delivery_mode === 'app' && row.delivery_enabled && !row.pix_key) { m.textContent = 'Entrega por aplicativo exige chave Pix (o entregador não cobra). Preencha a chave Pix.'; return; }
  if (!row.delivery_enabled && !row.pickup_enabled) { m.textContent = 'Ative entrega ou retirada (ou os dois).'; return; }
  if (row.pix_key && normPixKey(row.pix_key) === row.pix_key.trim() && !/@|^[0-9a-f-]{36}$/i.test(row.pix_key) && !/^\d{11}$|^\d{14}$|^\+\d{12,13}$/.test(row.pix_key.replace(/\s/g, ''))) { m.textContent = 'Chave Pix com formato estranho. Use CNPJ/CPF só com números, e-mail, celular com DDD ou chave aleatória.'; return; }
  m.textContent = 'Salvando…'; const { error } = await sb.from('stores').update(row).eq('id', S.st.id);
  if (error) { m.textContent = errMsg(error); return; } Object.assign(S.st, row); render(); toast('Loja atualizada');
}

/* ---------- equipe ---------- */
function teamView() {
  if (!S.invites) { loadTeam(); return `<div class="headrow"><h1>Equipe</h1></div><p class="note">Carregando…</p>`; }
  const row = (r, d) => `<div class="inv"><div><b>${ROLEN[r]}</b><div class="note">${d}</div></div><code>${esc(S.invites[r])}</code><button class="btn alt" data-a="copyTxt" data-t="${esc(S.invites[r])}">Copiar</button><button class="lnk" data-a="rot" data-r="${r}">Trocar código</button></div>`;
  return `<div class="headrow"><div><h1>Equipe</h1><p class="note">Cada pessoa cria a própria conta em <b>${esc(BASE)}painel.html</b> e entra com o código do papel dela.</p></div></div>
  <div class="card" style="margin-top:14px"><h2>Códigos de convite</h2>${row('cozinha', 'Vê e move pedidos, confirma Pix, imprime comanda')}${row('gerente', 'Tudo da cozinha + cardápio e abrir/fechar a loja')}${row('dono', 'Acesso total: loja, Pix, equipe e resumo. Não compartilhe')}<p class="note" style="font-size:12.5px;margin-top:10px">Trocar um código não tira quem já entrou; ele só para de funcionar para gente nova.</p></div>
  <div class="card" style="margin-top:14px"><h2>Quem tem acesso</h2>${(S.team || []).map(t => `<div class="inv"><div><b>${esc(t.display_name || t.email)}</b><div class="note">${esc(t.email)}</div></div><span class="stb">${ROLEN[t.role]}</span>${t.user_id !== S.user.id ? `<button class="lnk red" data-a="rmMem" data-id="${t.user_id}">Remover</button>` : '<span class="note">você</span>'}</div>`).join('')}</div>`;
}
async function loadTeam() { const [i, t] = await Promise.all([sb.rpc('store_invites', { p_store: S.st.id }), sb.rpc('store_team', { p_store: S.st.id })]); S.invites = i.data || {}; S.team = t.data || []; if (S.view === 'equipe') render(); }

/* ---------- resumo ---------- */
function summaryView() {
  if (!S.sum) { loadSummary(); return `<div class="headrow"><h1>Resumo</h1></div><p class="note">Calculando…</p>`; }
  const all = S.sum.filter(o => o.status !== 'recusado');
  const day = d => all.filter(o => new Date(o.created_at).toDateString() === d.toDateString());
  const today = day(new Date()), yd = day(new Date(Date.now() - 864e5));
  const fat = l => l.reduce((s, o) => s + o.total, 0), sub = l => l.reduce((s, o) => s + o.subtotal, 0);
  const cost = l => l.reduce((s, o) => s + (o.order_items || []).reduce((a, i) => a + (i.unit_cost || 0) * i.qty, 0), 0);
  const hasCost = all.some(o => (o.order_items || []).some(i => i.unit_cost));
  const d7 = all.filter(o => Date.now() - new Date(o.created_at) < 7 * 864e5), d30 = all;
  const kpi = (t, l, cmp) => `<div class="kpi"><div class="note">${t}</div><b>${R(fat(l))}</b><div class="note">${pl(l.length, 'pedido', 'pedidos')}${l.length ? ' · ticket ' + R(Math.round(fat(l) / l.length)) : ''}</div>${cmp !== undefined ? `<div class="d ${fat(l) >= cmp ? '' : 'dn'}">${cmp ? (fat(l) >= cmp ? '▲ ' : '▼ ') + Math.abs(Math.round((fat(l) - cmp) / cmp * 100)) + '% vs ontem' : ''}</div>` : ''}</div>`;
  const top = {}; d30.forEach(o => (o.order_items || []).forEach(i => { top[i.name] = top[i.name] || { q: 0, v: 0 }; top[i.name].q += i.qty; top[i.name].v += i.qty * i.unit_price; }));
  const tops = Object.entries(top).sort((a, b) => b[1].q - a[1].q).slice(0, 8);
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * 864e5); return [d, fat(day(d))]; }); const mx = Math.max(1, ...days.map(d => d[1]));
  const pend = S.orders.filter(o => o.payment === 'pix' && !o.paid && o.status !== 'recusado');
  const chan = { pix: 0, card: 0, cash: 0, conta: 0 }; d30.forEach(o => chan[o.payment] += o.total);
  return `<div class="headrow"><div><h1>Resumo</h1><p class="note">Pedidos feitos pelo seu link nos últimos 30 dias. Valores incluem a taxa de entrega e não contam pedidos recusados. O lucro estimado usa só os produtos (sem taxa de entrega) e o custo que você cadastrou.</p></div><button class="btn alt" data-a="reSum">Atualizar</button></div>
  <div class="kpis">${kpi('Hoje', today, fat(yd))}${kpi('Últimos 7 dias', d7)}${kpi('Últimos 30 dias', d30)}${hasCost ? `<div class="kpi"><div class="note">Sobra após custo dos produtos (30 dias)</div><b>${R(sub(d30) - cost(d30))}</b><div class="note">${sub(d30) ? Math.round((sub(d30) - cost(d30)) / sub(d30) * 100) : 0}% das vendas, antes de aluguel, equipe e outras despesas</div></div>` : `<div class="kpi"><div class="note">Lucro estimado</div><b>—</b><div class="note">Preencha o custo dos produtos no Cardápio</div></div>`}</div>
  ${pend.length ? `<div class="card warnc" style="margin-top:14px"><b>${pl(pend.length, 'Pix aguardando confirmação', 'Pix aguardando confirmação')}</b> · ${R(pend.reduce((s, o) => s + o.total, 0))}<div class="note">${pend.map(o => '#' + o.number).join(', ')}: confira no banco e confirme na Cozinha.</div></div>` : ''}
  <div class="g2c"><div class="card" style="margin-top:14px"><h2>Faturamento por dia</h2><div class="bars">${days.map(([d, v]) => `<div class="bar" title="${d.toLocaleDateString('pt-BR')}: ${R(v)}"><i style="height:${Math.round(v / mx * 100)}%"></i><span>${d.getDate()}</span></div>`).join('')}</div></div>
  <div class="card" style="margin-top:14px"><h2>Mais vendidos (30 dias)</h2>${tops.length ? `<table class="otab"><tbody>${tops.map(([n, t], i) => `<tr><td>${i + 1}. ${esc(n)}</td><td>${t.q} un.</td><td><b>${R(t.v)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="note">Ainda sem vendas.</p>'}
  <h2 style="margin-top:18px">Formas de pagamento</h2><table class="otab"><tbody>${Object.entries(chan).map(([k, v]) => `<tr><td>${PAYN[k]}</td><td><b>${R(v)}</b></td><td class="note">${fat(d30) ? Math.round(v / fat(d30) * 100) : 0}%</td></tr>`).join('')}</tbody></table></div></div>`;
}
async function loadSummary() { const since = new Date(Date.now() - 30 * 864e5).toISOString(); const { data } = await sb.from('orders').select('id,number,status,total,subtotal,payment,paid,created_at,order_items(name,qty,unit_price,unit_cost)').eq('store_id', S.st.id).gte('created_at', since).limit(5000); S.sum = data || []; if (S.view === 'resumo') render(); }

/* ---------- comanda / QR ---------- */
function printOrder(id) {
  const o = S.orders.find(x => x.id === id); if (!o) return; const d = new Date(o.created_at);
  $('#print').innerHTML = `<div class="rc"><div class="c"><b>${esc(S.st.name.toUpperCase())}</b></div><hr><div class="row"><b>PEDIDO #${o.number}</b><span>${d.toLocaleDateString('pt-BR')} ${hhmm(d)}</span></div><div>${esc(o.customer_name)} · ${esc(fmtPhone(o.customer_phone))}</div><div><b>${o.mode === 'entrega' ? 'ENTREGA · ' + esc(o.zone_name || '') : 'RETIRADA'}</b></div>${o.mode === 'entrega' ? `<div>${esc(fmtAddr(o.address))}</div>` : ''}<hr>
  ${(o.order_items || []).map(t => `<div class="row"><span>${t.qty}x ${esc(t.name)}</span><span>${R(t.unit_price * t.qty)}</span></div>${(t.options || []).length ? `<div style="padding-left:12px">${esc(t.options.join(', '))}</div>` : ''}${t.note ? `<div style="padding-left:12px"><b>OBS: ${esc(t.note)}</b></div>` : ''}`).join('')}
  ${o.notes ? `<hr><b>OBS: ${esc(o.notes)}</b>` : ''}<hr>${o.fee ? `<div class="row"><span>Entrega</span><span>${R(o.fee)}</span></div>` : ''}<div class="row"><b>TOTAL</b><b>${R(o.total)}</b></div><div>Pagamento: ${PAYN[o.payment]}${o.payment === 'pix' ? (o.paid ? ' (PAGO)' : ' (CONFERIR)') : ''}</div>${o.change_for ? `<div><b>LEVAR TROCO: ${R(o.change_for - o.total)}</b> (paga com ${R(o.change_for)})</div>` : ''}<hr><div class="c" style="font-size:11px">Pedido online · Gaturamo Food</div></div>`;
  document.body.classList.add('printing'); setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 50);
}
function printQR() { const u = storeUrl(); $('#print').innerHTML = `<div class="qrprint"><h1>${esc(S.st.name)}</h1><p>Peça pelo celular, sem taxa de app</p>${qrSvg(u, 420)}<p><b>Aponte a câmera do celular</b></p><small>${esc(u)}</small></div>`; document.body.classList.add('printing', 'pq'); setTimeout(() => { window.print(); document.body.classList.remove('printing', 'pq'); }, 50); }

/* ---------- render ---------- */
function body() {
  if (!S.user || S.recovery) return authView();
  if (!S.st || S.joining) return joinView();
  const v = can(S.view) ? S.view : (can('hoje') ? 'hoje' : 'cozinha');
  const page = { hoje: todayView, cozinha: kitchenView, mesas: mesasView, pedidos: ordersView, cardapio: menuView, loja: storeView, equipe: teamView, resumo: summaryView, financeiro: finView }[v]();
  return `<div class="shell">${sideHTML()}<div class="mainw">${mtopHTML()}${S.callApp ? callAppModal() : ''}<main class="v-${v}">${page}</main></div>${bnavHTML()}${S.more ? moreSheet() : ''}</div>`;
}
function render() { const y = scrollY; const a = document.activeElement; $('#app').innerHTML = body(); scrollTo(0, y); }
function softRender() { // não atrapalhar quem está digitando
  const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { topRefresh(); return; }
  if (['hoje', 'cozinha', 'pedidos', 'mesas'].includes(S.view)) render(); else topRefresh();
}
let toastT; function toast(t) { let el = $('#toast'); el.classList.remove('undo'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }
function undoToast(t, id, back) { const el = $('#toast'); el.innerHTML = `<span>${esc(t)}</span><button data-a="undo" data-id="${id}" data-to="${back}">Desfazer</button>`; el.classList.add('on', 'undo'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on', 'undo'), 7000); }

/* ---------- ações ---------- */
async function setStatus(id, to, undo) {
  const o = S.orders.find(x => x.id === id); if (!o) return;
  const pixOpen = o.payment === 'pix' && !o.paid;
  if (!undo && to === 'recusado' && !confirm(`Recusar o pedido #${o.number}? O cliente verá "pedido recusado".` + (o.payment === 'pix' && o.paid ? `\n\nATENÇÃO: o Pix de ${R(o.total)} já foi confirmado. Devolva o dinheiro ao cliente.` : ''))) return;
  if (!undo && (to === 'saiu' || to === 'entregue') && pixOpen && !confirm(`O Pix de ${R(o.total)} do pedido #${o.number} AINDA NÃO FOI CONFIRMADO.\n\nConfira no banco antes. ${to === 'saiu' ? 'Mandar o motoboy' : 'Entregar ao cliente'} mesmo assim?`)) return;
  const row = { status: to };
  const prev = { ...o }; Object.assign(o, row); render();
  const { error } = await sb.from('orders').update(row).eq('id', id);
  if (error) { Object.assign(o, prev); toast(errMsg(error)); await loadOrders(); render(); return; }
  if (!undo) undoToast(`#${o.number} → ${STN()[to]}`, id, prev.status); else toast(`#${o.number} voltou para ${STN()[prev.status === to ? to : to]}`);
}
async function patch(table, id, row, list) { const it = list.find(x => x.id === id); const prev = it ? { ...it } : null; if (it) Object.assign(it, row); const { error } = await sb.from(table).update(row).eq('id', id); if (error) { if (it) Object.assign(it, prev); toast('Não salvou: ' + errMsg(error)); render(); return false; } return true; }
document.addEventListener('submit', e => {
  if (e.target.id === 'authf') return authSubmit(e);
  if (e.target.id === 'joinf') return joinSubmit(e);
  if (e.target.id === 'pform') return saveProduct(e);
  if (e.target.id === 'sform') return saveStore(e);
  if (e.target.classList.contains('cform')) { e.preventDefault(); const id = e.target.dataset.id, c = e.target.c.value.trim(); if (!c) return; const o = S.orders.find(x => x.id === id);
    if (o && o.payment === 'pix' && !o.paid && !confirm(`O Pix de ${R(o.total)} do pedido #${o.number} AINDA NÃO FOI CONFIRMADO.\n\nConfira no banco antes. Mandar o motoboy mesmo assim?`)) return;
    S.courierFor = null; if (o) o.courier = c; render();
    sb.from('orders').update({ courier: c, status: 'saiu' }).eq('id', id).then(async ({ error }) => { if (error) { toast(errMsg(error)); await loadOrders(); } else if (o) { o.status = 'saiu'; undoToast(`#${o.number} → saiu com ${c}`, id, 'pronto'); } render(); }); }
});
document.addEventListener('click', async e => {
  const dd = $('#dd'); if (dd && !e.target.closest('.who')) dd.classList.add('hidden');
  const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, id = b.dataset.id;
  if (b.tagName === 'A' && a === 'view') e.preventDefault();
  if ((a === 'mclose' || a === 'closeApp' || a === 'moreClose') && e.target !== b && !e.target.closest('button[data-a=' + a + ']')) return;
  switch (a) {
    case 'am': S.authMode = b.dataset.m; S.msg = ''; render(); break;
    case 'more': S.more = true; render(); break;
    case 'moreClose': S.more = false; render(); break;
    case 'view': S.more = false; S.view = b.dataset.v; ls('gf-view', S.view); history.replaceState(null, '', '#' + S.view); render(); scrollTo(0, 0); break;
    case 'menu': $('#dd').classList.toggle('hidden'); break;
    case 'logout': await sb.auth.signOut(); ls('gf-store', null); break;
    case 'pick': { const m = S.mems.find(x => x.store_id === id); if (m) openStore(m); break; }
    case 'cancelJoin': S.joining = false; S.msg = ''; render(); break;
    case 'joinNew': S.joining = true; S.msg = ''; render(); break;
    case 'toggleOpen': { const v = !S.st.is_open; const { error } = await sb.rpc('set_store_open', { p_store: S.st.id, p_open: v }); if (error) toast(errMsg(error)); else { S.st.is_open = v; render(); toast(v ? 'Loja aberta para pedidos' : 'Loja fechada'); } break; }
    case 'st': setStatus(id, b.dataset.to); break;
    case 'callApp': S.callApp = id; render(); break;
    case 'closeApp': S.callApp = null; render(); break;
    case 'copyCall': { const t = $('#calltxt').textContent; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Dados copiados. Cole no app de entrega.'), () => { const r = document.createRange(); r.selectNodeContents($('#calltxt')); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); toast('Selecionado: copie e cole no app'); }); break; }
    case 'sentApp': { const oid = S.callApp, o = S.orders.find(x => x.id === oid), app = b.dataset.app;
      if (o && o.payment === 'pix' && !o.paid && !confirm(`O Pix de ${R(o.total)} do pedido #${o.number} AINDA NÃO FOI CONFIRMADO. Mandar mesmo assim?`)) break;
      S.callApp = null; if (o) o.courier = app; render();
      const { error } = await sb.from('orders').update({ courier: app, status: 'saiu' }).eq('id', oid);
      if (error) { toast(errMsg(error)); await loadOrders(); } else if (o) { o.status = 'saiu'; undoToast(`#${o.number} → saiu com ${app}`, oid, 'pronto'); } render(); break; }
    case 'undo': $('#toast').classList.remove('on', 'undo'); setStatus(id, b.dataset.to, true); break;
    case 'courier': S.courierFor = id; render(); setTimeout(() => { const i = document.querySelector('.cform input'); if (i) i.focus(); }, 30); break;
    case 'paid': { const o = S.orders.find(x => x.id === id); if (o && confirm(`Confirmar que o Pix de ${R(o.total)} do pedido #${o.number} caiu na conta?`)) { if (await patch('orders', id, { paid: true }, S.orders)) { render(); toast('Pix confirmado'); } } break; }
    case 'print': printOrder(id); break;
    case 'printqr': printQR(); break;
    case 'sound': if (soundOn()) { ls('gf-sound', '0'); } else { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); ls('gf-sound', '1'); beep(); } render(); break;
    case 'autoprint': ls('gf-autoprint', ls('gf-autoprint') === '1' ? '0' : '1'); render(); break;
    case 'fs': if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); else document.exitFullscreen(); break;
    case 'copy': { const i = document.getElementById(b.dataset.t); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.resolve(document.execCommand('copy'))).then(() => toast('Copiado')); break; }
    case 'copyTxt': navigator.clipboard && navigator.clipboard.writeText(b.dataset.t).then(() => toast('Código copiado')); break;
    case 'avail': { const p = S.prods.find(x => x.id === id); if (await patch('products', id, { available: !p.available }, S.prods)) { render(); toast(p.available ? 'Voltou à venda' : 'Marcado como esgotado'); } break; }
    case 'feat': { const p = S.prods.find(x => x.id === id); if (await patch('products', id, { featured: !p.featured }, S.prods)) render(); break; }
    case 'editP': S.edit = JSON.parse(JSON.stringify(S.prods.find(x => x.id === id))); render(); break;
    case 'newP': if (!S.cats.length) { toast('Crie uma categoria primeiro'); break; } S.edit = { category_id: b.dataset.c || S.cats[0].id, option_groups: [] }; render(); break;
    case 'mclose': S.edit = null; render(); break;
    case 'addG': { const gs = readGroups(); S.edit.option_groups = [...gs, { name: '', min: 0, max: 1, options: [] }]; keepEditFields(); render(); const all = document.querySelectorAll('.ged'); const last = all[all.length - 1]; if (last) last.querySelector('input').focus(); break; }
    case 'delG': { keepEditFields(); const gs = [...document.querySelectorAll('.ged')].map(el => ({ name: el.querySelector('[data-k=name]').value, min: +el.querySelector('[data-k=min]').value, max: +el.querySelector('[data-k=max]').value, options: el.querySelector('[data-k=opts]').value.split('\n').filter(Boolean).map(l => { const [n, p] = l.split(';'); return { name: n.trim(), price: p ? toCents(p) || 0 : 0 }; }) })); gs.splice(+b.dataset.g, 1); S.edit.option_groups = gs; render(); break; }
    case 'delP': if (confirm('Excluir este produto do cardápio? Pedidos antigos continuam no histórico.')) { const { error } = await sb.from('products').delete().eq('id', id); if (error) { toast(errMsg(error)); break; } S.edit = null; await loadMenu(); render(); toast('Produto excluído'); } break;
    case 'newCat': { const n = prompt('Nome da nova categoria (ex.: Lanches, Bebidas):'); if (!n || !n.trim()) break; const { error } = await sb.from('categories').insert({ store_id: S.st.id, name: n.trim().slice(0, 40), position: S.cats.length }); if (error) toast(errMsg(error)); await loadMenu(); render(); break; }
    case 'catRen': { const c = S.cats.find(x => x.id === id); const n = prompt('Novo nome da categoria:', c.name); if (!n || !n.trim()) break; if (await patch('categories', id, { name: n.trim().slice(0, 40) }, S.cats)) render(); break; }
    case 'catDel': { const c = S.cats.find(x => x.id === id); const n = S.prods.filter(p => p.category_id === id).length; if (!confirm(n ? `A categoria "${c.name}" tem ${pl(n, 'produto', 'produtos')}. Eles ficam "sem categoria" (continuam à venda). Excluir?` : `Excluir a categoria "${c.name}"?`)) break; const { error } = await sb.from('categories').delete().eq('id', id); if (error) toast(errMsg(error)); await loadMenu(); render(); break; }
    case 'catUp': case 'catDown': { const i = S.cats.findIndex(x => x.id === id), j = i + (a === 'catUp' ? -1 : 1); if (j < 0 || j >= S.cats.length) break; const [x, y] = [S.cats[i], S.cats[j]]; await Promise.all([sb.from('categories').update({ position: j }).eq('id', x.id), sb.from('categories').update({ position: i }).eq('id', y.id)]); await loadMenu(); render(); break; }
    case 'addZ': { const n = prompt('Nome do bairro:'); if (!n || !n.trim()) break; const { error } = await sb.from('zones').insert({ store_id: S.st.id, name: n.trim().slice(0, 50), fee: 500, minutes: 30, position: S.zones.length }); if (error) toast(errMsg(error)); await loadMenu(); render(); toast('Bairro criado com taxa de R$ 5,00. Ajuste se precisar.'); break; }
    case 'zAct': { const z = S.zones.find(x => x.id === id); if (await patch('zones', id, { active: !z.active }, S.zones)) render(); break; }
    case 'zDel': { const z = S.zones.find(x => x.id === id); if (!confirm(`Excluir o bairro ${z.name}?`)) break; const { error } = await sb.from('zones').delete().eq('id', id); if (error) toast(errMsg(error)); await loadMenu(); render(); break; }
    case 'rot': if (confirm('Gerar um código novo? O antigo para de funcionar.')) { const { data, error } = await sb.rpc('rotate_invite', { p_store: S.st.id, p_role: b.dataset.r }); if (error) toast(errMsg(error)); else { S.invites = data; render(); toast('Código trocado'); } } break;
    case 'rmMem': if (confirm('Tirar o acesso desta pessoa à loja?')) { const { error } = await sb.from('store_members').delete().eq('store_id', S.st.id).eq('user_id', id); if (error) toast(errMsg(error)); else { S.team = S.team.filter(t => t.user_id !== id); render(); toast('Acesso removido'); } } break;
    case 'reSum': S.sum = null; render(); break;
  }
});
function keepEditFields() { const f = $('#pform'); if (!f || !S.edit) return; S.edit.name = f.name.value; S.edit.description = f.desc.value; S.edit.category_id = f.cat.value; const c = toCents(f.price.value); S.edit.price = isFinite(c) ? c : null; S.edit.image_url = f.img.value; }
document.addEventListener('change', async e => {
  const t = e.target, d = t.dataset;
  if (d.price) { const c = toCents(t.value); if (!isFinite(c) || c <= 0) { toast('Preço inválido'); t.value = centsIn(S.prods.find(p => p.id === d.price).price); return; } if (await patch('products', d.price, { price: c }, S.prods)) { t.value = centsIn(c); toast('Preço salvo'); } }
  if (d.cost !== undefined && t.dataset.cost) { const c = t.value.trim() ? toCents(t.value) : 0; if (!isFinite(c) || c < 0) { toast('Custo inválido'); return; } const { error } = await sb.rpc('set_product_cost', { p_product: d.cost, p_cost: c }); if (error) toast(errMsg(error)); else { S.costs[d.cost] = c; t.value = c ? centsIn(c) : ''; toast('Custo salvo'); } }
  if (d.zn) { const v = t.value.trim(); if (v && await patch('zones', d.zn, { name: v.slice(0, 50) }, S.zones)) toast('Salvo'); }
  if (d.zf) { const c = toCents(t.value); if (!isFinite(c) || c < 0) { toast('Taxa inválida'); return; } if (await patch('zones', d.zf, { fee: c }, S.zones)) { t.value = centsIn(c); toast('Taxa salva'); } }
  if (d.zm) { const m = parseInt(t.value) || null; if (await patch('zones', d.zm, { minutes: m }, S.zones)) toast('Salvo'); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (S.edit) { S.edit = null; render(); } else if (S.courierFor) { S.courierFor = null; render(); } } });
window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (v && VIEWS.some(x => x[0] === v) && can(v) && v !== S.view) { S.view = v; ls('gf-view', v); render(); } });
{ const v = location.hash.slice(1); if (VIEWS.some(x => x[0] === v)) S.view = v; }
if (ls('gf-sound') === '1') { const arm = () => { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); document.removeEventListener('pointerdown', arm); softRender(); }; document.addEventListener('pointerdown', arm); }
boot();
