/* Gaturamo Food — loja do cliente (cardápio, sacola, pedido, acompanhamento) */
const Q = new URLSearchParams(location.search);
const SLUG = (Q.get('s') || '').trim().toLowerCase();
const S = { st: null, cats: [], prods: [], zones: [], screen: 'home', cat: null, q: '', prod: null, sel: {}, qty: 1, obs: '',
  cart: [], mode: 'entrega', zone: '', addr: { rua: '', num: '', comp: '', ref: '' }, pay: 'pix', troco: '', notes: '',
  name: '', phone: '', busy: false, err: '', track: null, trackTok: Q.get('p') || null };
const CK = 'gf-cart-' + SLUG, MK = 'gf-me', OK = 'gf-orders-' + SLUG;

function loadLocal() {
  try { const c = JSON.parse(ls(CK) || '[]'); if (Array.isArray(c)) S.cart = c; } catch (e) {}
  try { const m = JSON.parse(ls(MK) || '{}'); Object.assign(S, { name: m.name || '', phone: m.phone || '' }); if (m.addr) S.addr = { ...S.addr, ...m.addr }; if (m.zone && m.zone[SLUG]) S.zone = m.zone[SLUG]; if (m.mode) S.mode = m.mode; } catch (e) {}
}
const saveCart = () => ls(CK, JSON.stringify(S.cart));
function saveMe() { let m = {}; try { m = JSON.parse(ls(MK) || '{}'); } catch (e) {} m.name = S.name; m.phone = S.phone; m.addr = S.addr; m.mode = S.mode; m.zone = { ...(m.zone || {}), [SLUG]: S.zone }; ls(MK, JSON.stringify(m)); }
const myOrders = () => { try { return JSON.parse(ls(OK) || '[]'); } catch (e) { return []; } };

const PB = id => S.prods.find(p => p.id === id);
const P = p => ({ ...p, n: p.name });
const groups = p => Array.isArray(p.option_groups) ? p.option_groups : [];
function defSel(p) { const s = {}; groups(p).forEach((g, i) => { if ((g.min || 0) >= 1 && g.default !== undefined && g.options[g.default]) s[i] = [g.options[g.default].name]; }); return s; }
const priceOf = (p, sel) => p.price + groups(p).reduce((t, g, i) => t + (sel[i] || []).reduce((a, o) => { const f = g.options.find(x => x.name === o); return a + (f ? f.price || 0 : 0); }, 0), 0);
const selOk = (p, sel) => groups(p).every((g, i) => (sel[i] || []).length >= (g.min || 0));
const cartSub = () => S.cart.reduce((s, l) => s + l.unit * l.q, 0);
const cartQty = () => S.cart.reduce((s, l) => s + l.q, 0);
const zoneObj = () => S.zones.find(z => z.id === S.zone);
const fee = () => S.mode === 'entrega' && zoneObj() ? zoneObj().fee : 0;
const appDel = () => S.st && S.st.delivery_mode === 'app' && S.mode === 'entrega';
const minFee = () => S.zones.length ? Math.min(...S.zones.map(z => z.fee)) : 0;

/* ---------- app instalável ---------- */
let installEvt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
function setupApp() {
  const add = (tag, attrs) => { const el = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); document.head.appendChild(el); };
  add('link', { rel: 'manifest', href: 'm/' + SLUG + '.webmanifest' });
  add('link', { rel: 'apple-touch-icon', href: 'm/' + SLUG + '-192.png' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (S.st) renderKeep(); });
  addEventListener('appinstalled', () => { ls('gf-inst-' + SLUG, 'ok'); installEvt = null; if (S.st) renderKeep(); });
}
const canOfferInstall = () => !isStandalone() && ls('gf-inst-' + SLUG) !== 'no' && ls('gf-inst-' + SLUG) !== 'ok' && (installEvt || isIOS());
function installBanner(big) {
  if (!S.st || !canOfferInstall()) return '';
  const st = S.st, ios = !installEvt && isIOS();
  return `<div class="inst${big ? ' big' : ''}"><div class="ai" style="${logoBg(st)}">${esc(st.initials || st.name.slice(0, 2).toUpperCase())}</div><div><b>${big ? 'Peça mais rápido da próxima vez' : 'Instale o app da ' + esc(st.name)}</b><small>${ios ? 'Toque em <b>Compartilhar</b> ⬆️ e depois em <b>Adicionar à Tela de Início</b>' : 'Abre direto no cardápio, sem procurar o link'}</small></div>${ios ? '' : '<button class="go" data-a="instDo">Instalar</button>'}<button class="no" data-a="instNo" aria-label="Agora não">×</button></div>`;
}
async function boot() {
  setupApp();
  if (!SLUG) return fatal('Endereço incompleto', 'Abra o link que a loja enviou para você.');
  loadLocal();
  if (S.trackTok) { S.screen = 'track'; await pollTrack(true); }
  const ok = await loadStore();
  if (!ok) return;
  // limpa itens da sacola que saíram do cardápio ou mudaram
  S.cart = S.cart.filter(l => { const p = PB(l.pid); return p && p.available; }).map(l => { const p = PB(l.pid); return { ...l, n: p.name, unit: priceOf(p, l.sel || {}) }; });
  saveCart();
  if (!S.zone && S.zones[0]) S.zone = '';
  render();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadStore().then(ok => ok && renderKeep()); });
}
async function loadStore() {
  const { data: st, error } = await sb.from('stores').select('id,slug,name,segment,initials,color1,color2,accent,prep_label,eta,is_open,min_order,pickup_enabled,delivery_enabled,pix_key,pix_name,whatsapp,address,delivery_mode').eq('slug', SLUG).maybeSingle();
  if (error) { fatal('Não foi possível abrir a loja', errMsg(error)); return false; }
  if (!st) { fatal('Loja não encontrada', 'Confira o link com a loja.'); return false; }
  const [c, p, z] = await Promise.all([
    sb.from('categories').select('id,name,position').eq('store_id', st.id).order('position'),
    sb.from('products').select('id,category_id,name,description,price,available,featured,option_groups,art,image_url,position').eq('store_id', st.id).order('position'),
    sb.from('zones').select('id,name,fee,minutes,position,active').eq('store_id', st.id).eq('active', true).order('position')
  ]);
  if (c.error || p.error || z.error) { fatal('Não foi possível carregar o cardápio', errMsg(c.error || p.error || z.error)); return false; }
  S.st = st; S.cats = c.data; S.prods = p.data; S.zones = z.data;
  if (!st.delivery_enabled) S.mode = 'retirada'; else if (!st.pickup_enabled) S.mode = 'entrega';
  if (S.zone && !zoneObj()) S.zone = '';
  document.title = st.name + ' · Peça online';
  document.documentElement.style.cssText = storeVars(st);
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = st.color1 || '#1c1917';
  return true;
}
function fatal(t, d) { $('#screen').innerHTML = `<div class="scroll"><div class="trk"><div class="ping" style="background:var(--reds);color:var(--red)"><span>!</span></div><h3 style="margin:0;font-size:21px">${esc(t)}</h3><p class="note">${esc(d)}</p><button class="cta" onclick="location.reload()" style="width:100%;margin-top:10px"><span>Tentar de novo</span><span>↻</span></button></div></div>`; }

/* ---------- telas ---------- */
const thumb = p => p.image_url ? `<img src="${esc(p.image_url)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover">` : art(P(p));
function homeView() {
  const st = S.st, q = S.q.trim().toLowerCase();
  const vis = S.prods;
  const list = q ? vis.filter(p => (p.name + ' ' + (p.description || '')).toLowerCase().includes(q)) : vis;
  const tops = vis.filter(p => p.featured && p.available);
  const cats = S.cats.filter(c => vis.some(p => p.category_id === c.id));
  const loose = vis.filter(p => !p.category_id || !S.cats.some(c => c.id === p.category_id));
  const secs = q ? [{ id: '_q', name: 'Resultados', items: list }] : [...cats.map(c => ({ id: c.id, name: c.name, items: list.filter(p => p.category_id === c.id) })), ...(loose.length ? [{ id: '_o', name: 'Outros', items: loose }] : [])];
  const active = myOrders().filter(o => Date.now() - o.at < 6 * 3600e3)[0];
  let h = `<div class="scroll" id="sc"><div class="hero">${heroArt(st.segment)}<div class="shade"></div></div>
  <div class="store"><div class="logo" style="${logoBg(st)}">${esc(st.initials || st.name.slice(0, 2).toUpperCase())}</div><h3>${esc(st.name)}</h3>
  <div class="meta"><span><i class="dot${st.is_open ? '' : ' off'}"></i>${st.is_open ? 'Aberto agora' : 'Fechado agora'}</span>${st.eta ? `<span>${esc(st.eta)}</span>` : ''}${st.delivery_enabled && S.zones.length ? `<span>Entrega a partir de ${R(minFee())}</span>` : ''}</div>
  <div class="pix">${st.pix_key ? '<span class="pill g">Pix sem taxa</span>' : ''}${st.min_order ? `<span class="pill">Pedido mínimo ${R(st.min_order)}</span>` : ''}${st.pickup_enabled ? '<span class="pill">Retirada no balcão</span>' : ''}</div></div>
  ${active && S.screen === 'home' ? `<button class="again" data-a="goTrack" data-t="${esc(active.t)}" style="width:calc(100% - 32px);text-align:left"><span class="ta" style="display:grid;place-items:center;background:var(--ems);color:var(--em);font-weight:800">#</span><div><b style="font-size:13.5px">Pedido #${active.n} em andamento</b><small>Toque para acompanhar</small></div><span style="color:var(--em);font-weight:800">Ver →</span></button>` : ''}
  ${myOrders().length ? installBanner(false) : ''}
  ${st.is_open ? '' : '<div class="closed">A loja está fechada no momento. Você pode ver o cardápio, mas os pedidos abrem quando a loja abrir.</div>'}
  <label class="search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="q" placeholder="Buscar no cardápio" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search"></label>`;
  if (!q && tops.length) h += `<div class="sec"><h4>Os mais pedidos</h4></div><div class="rail">${tops.map(p => `<button class="feat" data-a="open" data-id="${p.id}"><div class="art">${thumb(p)}</div><div class="t">${esc(p.name)}<span>${R(p.price)}</span></div></button>`).join('')}</div>`;
  if (!q && secs.length > 1) h += `<div class="cats" id="cats">${secs.map((c, i) => `<button data-a="cat" data-c="${c.id}" class="${(S.cat || secs[0].id) === c.id ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>`;
  secs.forEach(c => { if (!c.items.length) return;
    h += `<div class="sec" id="sec-${c.id}"><h4>${esc(c.name)}</h4>${c.items.map(p => `<button class="item${p.available ? '' : ' soldout'}" ${p.available ? `data-a="open" data-id="${p.id}"` : 'aria-disabled="true"'}><div><b>${esc(p.name)}</b>${p.featured && p.available ? '<span class="tag">Mais pedido</span>' : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}${p.available ? `<span class="pr">${groups(p).some(g => g.options.some(o => o.price > 0)) ? 'a partir de ' : ''}${R(p.price)}</span>` : '<span class="sold">Esgotado hoje</span>'}</div><div class="thumb">${thumb(p)}${p.available ? '<span class="plus">+</span>' : ''}</div></button>`).join('')}</div>`; });
  if (q && !list.length) h += `<div class="sec"><p class="note">Nada encontrado para "${esc(S.q)}".</p></div>`;
  if (!S.prods.length) h += `<div class="sec"><p class="note">O cardápio desta loja ainda está sendo montado.</p></div>`;
  h += `<p class="gfby">Pedido online por <b>Gaturamo Food</b></p></div>`;
  if (cartQty()) h += `<button class="bag" data-a="cart"><span>Ver sacola <small>· ${pl(cartQty(), 'item', 'itens')}</small></span><span>${R(cartSub())}</span></button>`;
  return h;
}
function sheetView() {
  const p = PB(S.prod); if (!p) return '';
  const price = priceOf(p, S.sel) * S.qty, ok = selOk(p, S.sel), open = S.st.is_open;
  let h = `<div class="sheet" role="dialog" aria-label="${esc(p.name)}"><div class="body"><div class="bigart">${thumb(p)}<button class="x" data-a="close" aria-label="Fechar">×</button></div><div class="pad"><h3>${esc(p.name)}</h3>${p.description ? `<p class="note" style="font-size:14px;margin:6px 0 4px">${esc(p.description)}</p>` : ''}<b style="font-size:18px">${R(p.price)}</b>`;
  groups(p).forEach((g, gi) => { const sel = S.sel[gi] || [], req = (g.min || 0) >= 1, multi = (g.max || 1) > 1;
    h += `<div class="grp"><div class="gh">${esc(g.name)}<span class="${req ? '' : 'opt'}">${req ? (g.min > 1 ? 'Escolha ' + g.min : 'Obrigatório') : multi ? 'Até ' + g.max : 'Opcional'}</span></div>${g.options.map(o => `<button class="opt-row ${multi ? 'sq' : ''} ${sel.includes(o.name) ? 'on' : ''}" data-a="opt" data-g="${gi}" data-o="${esc(o.name)}" aria-pressed="${sel.includes(o.name)}"><span>${esc(o.name)}</span><em>${o.price ? '+ ' + R(o.price) : ''}</em><span class="ck">${sel.includes(o.name) ? '✓' : ''}</span></button>`).join('')}</div>`; });
  h += `<div class="lbl">Alguma observação?</div><textarea id="obs" maxlength="200" placeholder="Ex.: sem cebola, caprichar no molho…">${esc(S.obs)}</textarea></div></div>
  <div class="foot"><div class="step"><button data-a="qm" aria-label="Menos">−</button><b>${S.qty}</b><button data-a="qp" aria-label="Mais">+</button></div><button class="cta" data-a="add" ${ok && open ? '' : 'disabled'}><span>${open ? (ok ? 'Adicionar' : 'Escolha as opções') : 'Loja fechada'}</span><span>${R(price)}</span></button></div></div>`;
  return h;
}
function cartNeed() { const st = S.st, sub = cartSub(); if (appDel() && S.pay !== 'pix') return st.pix_key ? 'Escolha Pix para entrega' : 'Entrega indisponível: retire na loja';
  return !st.is_open ? 'Loja fechada' : sub < st.min_order ? 'Mínimo de ' + R(st.min_order) : S.mode === 'entrega' && !S.zone ? 'Escolha o bairro' : S.mode === 'entrega' && !(S.addr.rua.trim() && S.addr.num.trim()) ? 'Informe rua e número' : S.name.trim().length < 2 ? 'Informe seu nome' : S.phone.replace(/\D/g, '').length < 10 ? 'Informe seu WhatsApp' : ''; }
function cartView() {
  const st = S.st;
  if (!S.cart.length) return `<div class="scroll"><div class="hdr"><button data-a="home" aria-label="Voltar">←</button><h3>Sua sacola</h3></div><div class="pad"><p class="note">Sua sacola está vazia.</p><button class="cta" data-a="home" style="width:100%"><span>Ver cardápio</span><span>→</span></button></div></div>`;
  const sub = cartSub(), total = sub + fee();
  const need = cartNeed();
  return `<div class="scroll"><div class="hdr"><button data-a="home" aria-label="Voltar">←</button><h3>Sua sacola</h3></div><div class="pad" style="padding-top:0">
  ${S.cart.map((l, i) => { const p = PB(l.pid); return `<div class="line"><div class="ta">${p ? thumb(p) : ''}</div><div><b style="font-size:14px">${esc(l.n)}</b><small>${esc([...(l.opts || []), l.obs].filter(Boolean).join(' · '))}</small><small style="color:var(--ink);font-weight:700">${R(l.unit * l.q)}</small></div><div class="mini"><button data-a="lm" data-i="${i}" aria-label="Menos">−</button><b>${l.q}</b><button data-a="lp" data-i="${i}" aria-label="Mais">+</button></div></div>`; }).join('')}
  <button data-a="home" style="border:0;background:none;color:var(--em);font-weight:800;padding:12px 0">+ Adicionar mais itens</button>
  ${st.delivery_enabled && st.pickup_enabled ? `<div class="seg"><button data-a="mode" data-m="entrega" class="${S.mode === 'entrega' ? 'on' : ''}">Entrega</button><button data-a="mode" data-m="retirada" class="${S.mode === 'retirada' ? 'on' : ''}">Retirar na loja</button></div>` : ''}
  ${S.mode === 'entrega' ? `<div class="lbl">Bairro</div><select class="f" id="zone"><option value="">Escolha seu bairro</option>${S.zones.map(z => `<option value="${z.id}" ${z.id === S.zone ? 'selected' : ''}>${esc(z.name)} · ${R(z.fee)}${z.minutes ? ' · ~' + z.minutes + ' min' : ''}</option>`).join('')}</select>
  <p class="note" style="margin:6px 0 0;font-size:12.5px">Não achou seu bairro? ${st.whatsapp ? `<a href="${esc(waUrl(st.whatsapp, 'Olá! Vocês entregam no meu bairro?'))}" target="_blank" rel="noopener" style="color:var(--em);font-weight:700">Fale com a loja</a>` : 'Escolha retirar na loja.'}</p>
  <div class="lbl">Endereço de entrega</div><div style="display:grid;gap:8px"><input class="f" id="rua" value="${esc(S.addr.rua)}" placeholder="Rua ou avenida" autocomplete="address-line1" maxlength="120"><div style="display:grid;grid-template-columns:110px minmax(0,1fr);gap:8px"><input class="f" id="num" value="${esc(S.addr.num)}" placeholder="Número" maxlength="20"><input class="f" id="comp" value="${esc(S.addr.comp)}" placeholder="Apto, casa, bloco" maxlength="80"></div><input class="f" id="ref" value="${esc(S.addr.ref)}" placeholder="Ponto de referência (ajuda o motoboy)" maxlength="120"></div>`
    : `<p class="note">Retirada no balcão${st.address ? ': ' + esc(st.address) : ''}.</p>`}
  <div class="lbl">Seus dados</div><div style="display:grid;gap:8px"><input class="f" id="nm" value="${esc(S.name)}" placeholder="Seu nome" autocomplete="name" maxlength="80"><input class="f" id="ph" value="${esc(S.phone)}" placeholder="WhatsApp com DDD" inputmode="tel" autocomplete="tel" maxlength="20"></div>
  <div class="lbl">Pagamento</div>${appDel() ? `<p class="note" style="margin:0 0 8px;font-size:12.5px">${st.pix_key ? 'As entregas desta loja são feitas por aplicativo parceiro, que não leva maquininha nem troco. Pague com Pix.' : 'Esta loja só entrega com pagamento por Pix, que ainda não está configurado. Escolha retirar na loja.'}</p>` : ''}<div class="pays">
   ${st.pix_key ? `<button class="pay ${S.pay === 'pix' ? 'on' : ''}" data-a="pay" data-p="pix"><i>PIX</i><span><b>Pix</b><small>Direto na conta da loja, sem taxa</small></span></button>` : ''}
   ${appDel() ? '' : `<button class="pay ${S.pay === 'card' ? 'on' : ''}" data-a="pay" data-p="card"><i>▭</i><span><b>Cartão na ${S.mode === 'entrega' ? 'entrega' : 'retirada'}</b><small>Crédito ou débito na maquininha</small></span></button>
   <button class="pay ${S.pay === 'cash' ? 'on' : ''}" data-a="pay" data-p="cash"><i>R$</i><span><b>Dinheiro</b><small>Informe se precisa de troco</small></span></button>`}</div>
  ${S.pay === 'cash' ? `<input class="f" id="troco" style="margin-top:8px" value="${esc(S.troco)}" placeholder="Vai pagar com quanto? (para o troco)" inputmode="decimal">` : ''}
  <div class="lbl">Observação para a loja</div><input class="f" id="notes" value="${esc(S.notes)}" placeholder="Opcional" maxlength="300">
  <div class="sum"><div><span>Subtotal</span><span>${R(sub)}</span></div><div><span>Entrega</span><span>${S.mode === 'entrega' ? (S.zone ? R(fee()) : '—') : 'Retirada'}</span></div><div class="tot"><span>Total</span><span>${R(total)}</span></div></div>
  ${S.err ? `<p class="errbox" role="alert">${esc(S.err)}</p>` : ''}
  </div></div><div class="foot"><button class="cta" data-a="place" ${need || S.busy ? 'disabled' : ''}><span>${S.busy ? 'Enviando…' : need || 'Fazer pedido'}</span><span>${R(total)}</span></button></div>`;
}
function trackView() {
  const o = S.track;
  if (!o) return `<div class="scroll"><div class="trk"><h3>Carregando pedido…</h3></div></div>`;
  const st = o.store;
  const flow = o.mode === 'entrega' ? [['novo', 'Pedido recebido'], ['preparo', st.prep_label || 'Em preparo'], ['pronto', 'Pronto'], ['saiu', 'Saiu para entrega'], ['entregue', 'Entregue']] : [['novo', 'Pedido recebido'], ['preparo', st.prep_label || 'Em preparo'], ['pronto', 'Pronto para retirar'], ['entregue', 'Retirado']];
  const idx = o.status === 'recusado' ? -1 : flow.findIndex(f => f[0] === o.status);
  const done = o.status === 'entregue';
  const code = o.payment === 'pix' && st.pix_key ? pixCode({ key: st.pix_key, name: st.pix_name || st.name, amount: o.total, txid: 'GF' + o.number }) : '';
  const nItems = (o.items || []).reduce((s, t) => s + t.qty, 0);
  const wa = st.whatsapp ? waUrl(st.whatsapp, `Olá! Sobre o pedido #${o.number}${o.payment === 'pix' && !o.paid ? ' — segue o comprovante do Pix.' : '.'}`) : '';
  return `<div class="scroll"><div class="trk"><div class="ping" ${o.status === 'recusado' ? 'style="background:var(--reds);color:var(--red)"' : ''}><span>${o.status === 'recusado' ? '×' : '✓'}</span></div>
  <h3 style="margin:0;font-size:22px">${o.status === 'recusado' ? 'Pedido recusado' : done ? 'Pedido #' + o.number + ' concluído' : 'Pedido #' + o.number + ' enviado!'}</h3>
  <p class="note" style="margin:6px 0 0">${o.status === 'recusado' ? 'A loja não conseguiu aceitar seu pedido agora.' + (wa ? ' Fale com ela pelo WhatsApp.' : '') : done ? 'Obrigado por pedir na ' + esc(st.name) + '!' : esc(st.name) + (st.eta ? ' · previsão ' + esc(st.eta) : '') + '. Esta página atualiza sozinha.'}</p>
  ${o.status !== 'recusado' ? `<div class="tl">${flow.map((f, i) => `<div class="${i < idx || done && i === idx ? 'done' : i === idx ? 'now' : ''}"><i>${i < idx || done && i === idx ? '✓' : i + 1}</i><span>${f[1]}</span></div>`).join('')}</div>` : ''}
  ${S.priceNote ? `<p class="errbox" style="background:var(--warns);color:#78350f;text-align:left">${esc(S.priceNote)}</p>` : ''}
  ${code && o.status !== 'recusado' ? (o.paid ? `<div class="pixbox paid"><b>Pix recebido ✓ ${R(o.total)}</b><div class="note">A loja confirmou o pagamento.</div></div>`
      : `<div class="pixbox"><b>Pague ${R(o.total)} com Pix</b><div class="note">Escaneie o QR Code ou copie o código e cole no app do seu banco.</div><div class="qrw">${qrSvg(code, 200)}</div><code>${esc(code)}</code><button data-a="copypix">Copiar código Pix</button> <span class="note" id="pixmsg"></span><div class="note pxwait" style="margin-top:8px"><span class="spin"></span>Aguardando a loja confirmar o pagamento…</div>${wa ? `<a class="wabtn" href="${esc(wa)}" target="_blank" rel="noopener">Enviar comprovante no WhatsApp</a>` : ''}</div>`) : ''}
  ${o.status === 'saiu' ? `<div class="pixbox" style="border:2px solid var(--ok);margin-top:10px"><b>${esc(o.courier || 'O motoboy')} saiu com seu pedido 🛵</b><div class="note">${esc(fmtAddr(o.address))}</div></div>` : ''}
  <div class="sum" style="text-align:left">${(o.items || []).map(t => `<div><span>${t.qty}x ${esc(t.name)}${t.options && t.options.length ? `<small style="display:block;color:var(--mut)">${esc(t.options.join(' · '))}</small>` : ''}</span><span>${R(t.unit_price * t.qty)}</span></div>`).join('')}
  ${o.fee ? `<div><span>Entrega${o.zone ? ' · ' + esc(o.zone) : ''}</span><span>${R(o.fee)}</span></div>` : ''}<div class="tot"><span>Total · ${PAYN[o.payment]}</span><span>${R(o.total)}</span></div>${o.change_for ? `<div><span>Troco para</span><span>${R(o.change_for)}</span></div>` : ''}</div>
  ${wa && o.status !== 'recusado' && !(code && !o.paid) ? `<a class="wabtn" href="${esc(wa)}" target="_blank" rel="noopener" style="margin-top:12px">Falar com a loja</a>` : ''}
  ${o.status !== 'recusado' ? installBanner(true) : ''}
  <button class="cta" data-a="newo" style="width:100%;margin-top:12px"><span>${done || o.status === 'recusado' ? 'Fazer outro pedido' : 'Voltar ao cardápio'}</span><span>→</span></button></div></div>`;
}

/* ---------- render ---------- */
function inner() { if (S.screen === 'track') return trackView(); if (!S.st) return ''; if (S.screen === 'cart') return cartView(); return homeView() + (S.screen === 'product' ? sheetView() : ''); }
function render() { $('#screen').innerHTML = inner(); }
function renderKeep() { const sc = document.querySelector('#screen .scroll'), t = sc ? sc.scrollTop : 0; const b = document.querySelector('.sheet .body'), bt = b ? b.scrollTop : 0; render(); const n = document.querySelector('#screen .scroll'); if (n) n.scrollTop = t; const nb = document.querySelector('.sheet .body'); if (nb) nb.scrollTop = bt; }
function keepForm() {
  const g = id => { const x = document.getElementById(id); return x ? x.value : null; };
  ['rua', 'num', 'comp', 'ref'].forEach(k => { const v = g(k); if (v !== null) S.addr[k] = v; });
  const n = g('nm'), p = g('ph'), z = g('zone'), t = g('troco'), no = g('notes'), ob = g('obs');
  if (n !== null) S.name = n; if (p !== null) S.phone = p; if (z !== null) S.zone = z; if (t !== null) S.troco = t; if (no !== null) S.notes = no; if (ob !== null) S.obs = ob;
}

/* ---------- acompanhamento ---------- */
let pollT = null;
async function pollTrack(first) {
  clearTimeout(pollT);
  if (!S.trackTok) return;
  const { data, error } = await sb.rpc('get_order', { p_token: S.trackTok });
  if (error || !data) { if (first) { S.trackTok = null; S.screen = 'home'; history.replaceState(null, '', '?s=' + encodeURIComponent(SLUG)); } return; }
  const changed = JSON.stringify(data) !== JSON.stringify(S.track);
  S.track = data;
  if (S.screen === 'track' && changed && !first) renderKeep();
  if (!['entregue', 'recusado'].includes(data.status) && S.screen === 'track') pollT = setTimeout(pollTrack, document.hidden ? 20000 : 6000);
}
function goTrack(tok) { S.trackTok = tok; S.track = null; S.screen = 'track'; history.pushState(null, '', '?s=' + encodeURIComponent(SLUG) + '&p=' + tok); render(); pollTrack(false).then(renderKeep); }

/* ---------- ações ---------- */
async function placeOrder() {
  keepForm(); S.err = ''; S.busy = true; renderKeep(); saveMe();
  const items = S.cart.map(l => { const p = PB(l.pid); return { product_id: l.pid, qty: l.q, note: l.obs || '', choices: Object.entries(l.sel || {}).flatMap(([gi, opts]) => opts.map(o => ({ group: groups(p)[gi].name, option: o }))) }; });
  const troco = S.pay === 'cash' && S.troco.trim() ? toCents(S.troco) : null;
  const expected = cartSub() + fee();
  if (troco !== null && (!isFinite(troco) || troco < expected)) { S.busy = false; S.err = !isFinite(troco) ? 'Valor para troco inválido. Digite só o número, ex.: 100' : `O valor para troco (${R(troco)}) é menor que o total (${R(expected)}). Deixe em branco se não precisa de troco.`; renderKeep(); return; }
  const payload = { mode: S.mode, payment: S.pay, customer_name: S.name.trim(), customer_phone: S.phone.trim(), notes: S.notes.trim(), items,
    zone_id: S.mode === 'entrega' ? S.zone : null, address: S.mode === 'entrega' ? S.addr : null, change_for: troco && isFinite(troco) ? troco : null };
  const { data, error } = await sb.rpc('place_order', { p_slug: SLUG, p_order: payload });
  S.busy = false;
  if (error) { S.err = errMsg(error); await loadStore(); renderKeep(); return; }
  const list = myOrders(); list.unshift({ t: data.token, n: data.number, at: Date.now() }); ls(OK, JSON.stringify(list.slice(0, 10)));
  S.cart = []; saveCart(); S.notes = ''; S.troco = '';
  S.priceNote = data.total !== expected ? `A loja atualizou o preço de algum item enquanto você montava o pedido. Total confirmado: ${R(data.total)}.` : '';
  goTrack(data.token);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
  const a = b.dataset.a; keepForm();
  if (a === 'open') { const p = PB(b.dataset.id); if (!p || !p.available) return; S.prod = p.id; S.sel = defSel(p); S.qty = 1; S.obs = ''; S.screen = 'product'; renderKeep(); return; }
  if (a === 'close') { S.screen = 'home'; renderKeep(); return; }
  if (a === 'opt') { const p = PB(S.prod), gi = +b.dataset.g, g = groups(p)[gi], o = b.dataset.o; let cur = S.sel[gi] || [];
    if ((g.max || 1) === 1) cur = cur.includes(o) && (g.min || 0) < 1 ? [] : [o];
    else if (cur.includes(o)) cur = cur.filter(x => x !== o); else if (cur.length < g.max) cur = [...cur, o];
    S.sel[gi] = cur; renderKeep(); return; }
  if (a === 'qm') { S.qty = Math.max(1, S.qty - 1); renderKeep(); return; }
  if (a === 'qp') { S.qty = Math.min(50, S.qty + 1); renderKeep(); return; }
  if (a === 'add') { const p = PB(S.prod); if (!selOk(p, S.sel)) return; const opts = Object.values(S.sel).flat(); const key = p.id + '|' + JSON.stringify(S.sel) + '|' + S.obs;
    const ex = S.cart.find(l => l.key === key); if (ex) ex.q = Math.min(50, ex.q + S.qty); else S.cart.push({ key, pid: p.id, n: p.name, q: S.qty, sel: S.sel, opts, obs: S.obs.trim(), unit: priceOf(p, S.sel) });
    saveCart(); S.screen = 'home'; renderKeep(); return; }
  if (a === 'cart') { S.screen = 'cart'; S.err = ''; if (appDel() && S.st.pix_key) S.pay = 'pix'; render(); return; }
  if (a === 'home') { S.screen = 'home'; render(); return; }
  if (a === 'cat') { S.cat = b.dataset.c; const el = document.getElementById('sec-' + b.dataset.c), sc = $('#sc'); if (el && sc) sc.scrollTo({ top: el.offsetTop - 64, behavior: 'smooth' }); document.querySelectorAll('#cats button').forEach(x => x.classList.toggle('on', x === b)); return; }
  if (a === 'lm' || a === 'lp') { const l = S.cart[+b.dataset.i]; if (!l) return; l.q += a === 'lp' ? 1 : -1; if (l.q < 1) S.cart.splice(+b.dataset.i, 1); l.q = Math.min(50, l.q); saveCart(); renderKeep(); return; }
  if (a === 'mode') { S.mode = b.dataset.m; if (appDel() && S.st.pix_key) S.pay = 'pix'; renderKeep(); return; }
  if (a === 'pay') { S.pay = b.dataset.p; renderKeep(); return; }
  if (a === 'place') { placeOrder(); return; }
  if (a === 'goTrack') { goTrack(b.dataset.t); return; }
  if (a === 'newo') { S.priceNote = ''; clearTimeout(pollT); S.screen = 'home'; S.trackTok = null; history.pushState(null, '', '?s=' + encodeURIComponent(SLUG)); if (S.st) render(); else boot(); return; }
  if (a === 'instDo') { if (installEvt) { installEvt.prompt(); installEvt.userChoice.then(c => { if (c.outcome === 'accepted') ls('gf-inst-' + SLUG, 'ok'); installEvt = null; renderKeep(); }); } return; }
  if (a === 'instNo') { ls('gf-inst-' + SLUG, 'no'); renderKeep(); return; }
  if (a === 'copypix') { const c = document.querySelector('.pixbox code'); const m = $('#pixmsg'); const done = () => { if (m) m.textContent = 'Código copiado! Cole no app do banco.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(c.textContent).then(done, () => { selectText(c); if (m) m.textContent = 'Selecionado: copie e cole no banco.'; }); else { selectText(c); if (m) m.textContent = 'Selecionado: copie e cole no banco.'; } return; }
});
function selectText(el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } return; }
  if (['nm', 'ph', 'rua', 'num'].includes(e.target.id)) { keepForm(); const btn = document.querySelector('[data-a=place]'); if (btn && !S.busy) { const need = cartNeed(); btn.disabled = !!need; btn.firstElementChild.textContent = need || 'Fazer pedido'; } }
});
document.addEventListener('change', e => { if (['zone'].includes(e.target.id)) { keepForm(); renderKeep(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.screen === 'product') { S.screen = 'home'; renderKeep(); } });
window.addEventListener('popstate', () => { const q = new URLSearchParams(location.search); const t = q.get('p'); if (t) { S.trackTok = t; S.screen = 'track'; pollTrack(false).then(renderKeep); } else { clearTimeout(pollT); S.trackTok = null; S.screen = 'home'; if (S.st) render(); } });
boot();
