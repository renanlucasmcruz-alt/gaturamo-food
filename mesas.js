/* Gaturamo Food — mesas e garçom: abrir mesa, lançar pedido, levar à mesa, fechar conta (10%, desconto, divisão, vários pagamentos) */
const M = { tabs: [], tab: null, screen: 'grid', cart: [], cat: null, q: '', prod: null, sel: {}, qty: 1, note: '', pays: [], service: true, disc: '', busy: false, msg: '' };
PAYN.conta = 'Na conta da mesa';
const tabOrders = id => S.orders.filter(o => o.tab_id === id && o.status !== 'recusado').sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const tabSub = id => tabOrders(id).reduce((t, o) => t + o.subtotal, 0);
const since = d => { const m = Math.floor((Date.now() - new Date(d)) / 60000); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
const grp = p => Array.isArray(p.option_groups) ? p.option_groups : [];
const mPrice = (p, sel) => p.price + grp(p).reduce((t, g, i) => t + (sel[i] || []).reduce((a, o) => { const f = g.options.find(x => x.name === o); return a + (f ? f.price || 0 : 0); }, 0), 0);
const mDef = p => { const s = {}; grp(p).forEach((g, i) => { if ((g.min || 0) >= 1 && g.default !== undefined && g.options[g.default]) s[i] = [g.options[g.default].name]; }); return s; };
const mOk = (p, sel) => grp(p).every((g, i) => (sel[i] || []).length >= (g.min || 0));

async function loadTabs() {
  if (!S.st) return; const { data, error } = await sb.from('tabs').select('*').eq('store_id', S.st.id).eq('status', 'aberta').order('opened_at');
  if (!error) M.tabs = data || [];
  const ids = M.tabs.map(t => t.id).filter(id => !S.orders.some(o => o.tab_id === id));
  if (ids.length) { const r = await sb.from('orders').select(ORDER_SEL).in('tab_id', ids); (r.data || []).forEach(o => { if (!S.orders.some(x => x.id === o.id)) S.orders.push(o); }); }
  if (M.tab && !M.tabs.some(t => t.id === M.tab) && M.screen !== 'done') { M.tab = null; M.screen = 'grid'; }
}

function mesasView() {
  if (!M.loaded) { M.loaded = true; loadTabs().then(() => S.view === 'mesas' && render()); }
  const t = M.tabs.find(x => x.id === M.tab);
  if (M.screen === 'done') return doneView();
  if (t && M.screen === 'add') return addView(t);
  if (t && M.screen === 'close') return closeView(t);
  if (t) return tabView(t);
  return gridView();
}
function gridView() {
  const n = S.st.tables_count || 0;
  const labels = [...Array(n)].map((_, i) => String(i + 1));
  M.tabs.forEach(t => { if (!labels.includes(t.table_label)) labels.push(t.table_label); });
  const open = Object.fromEntries(M.tabs.map(t => [t.table_label, t]));
  const busy = M.tabs.length;
  return `<div class="headrow"><div><h1>Mesas</h1><p class="note">${busy ? pl(busy, 'mesa ocupada', 'mesas ocupadas') + ' · ' + R(M.tabs.reduce((s, t) => s + tabSub(t.id), 0)) + ' em consumo' : 'Todas livres'}${n ? '' : ' · cadastre a quantidade de mesas em Financeiro › Horário e taxas'}</p></div><button class="btn alt" data-m="loose">+ Comanda avulsa</button></div>
  <div class="mgrid">${labels.map(l => { const t = open[l]; if (!t) return `<button class="mcell" data-m="open" data-l="${esc(l)}"><b>${esc(l)}</b><span>Livre</span></button>`;
    const os = tabOrders(t.id), ready = os.filter(o => o.status === 'pronto').length, cooking = os.filter(o => ['novo', 'preparo'].includes(o.status)).length;
    return `<button class="mcell on ${ready ? 'ready' : ''}" data-m="tab" data-id="${t.id}"><b>${esc(l)}</b><span class="mt">${R(tabSub(t.id))}</span><small>${since(t.opened_at)} · ${pl(t.people, 'pessoa', 'pessoas')}</small>${ready ? `<em>${pl(ready, 'pronto p/ levar', 'prontos p/ levar')}</em>` : cooking ? `<small>${cooking} na cozinha</small>` : ''}</button>`; }).join('')}</div>
  ${!labels.length ? '<div class="card" style="margin-top:14px"><p class="note">Nenhuma mesa cadastrada. O dono informa quantas mesas tem em <b>Financeiro › Horário e taxas</b>. Enquanto isso, use <b>Comanda avulsa</b> (ex.: "Balcão", "João").</p></div>' : ''}`;
}
function tabView(t) {
  const os = tabOrders(t.id), sub = tabSub(t.id);
  const stb = o => `<span class="stb s-${o.status}">${o.status === 'entregue' ? 'Na mesa' : STN()[o.status]}</span>`;
  return `<div class="mhead"><button class="lnk" data-m="grid">← Mesas</button><h1>Mesa ${esc(t.table_label)}</h1><span class="note">${pl(t.people, 'pessoa', 'pessoas')} · aberta há ${since(t.opened_at)}</span></div>
  <div class="card" style="margin-top:12px">${os.length ? os.map(o => `<div class="mord"><div class="mo-h"><b>#${o.number}</b> ${stb(o)} <span class="note">${hhmm(o.created_at)}${o.customer_phone ? ' · ' + esc(o.customer_phone) : ''}</span>${o.status === 'pronto' ? `<button class="kb g" data-a="st" data-id="${o.id}" data-to="entregue">Levado à mesa</button>` : ''}</div>
    <ul>${(o.order_items || []).map(i => `<li><span>${i.qty}x ${esc(i.name)}${(i.options || []).length || i.note ? `<small>${esc([...(i.options || []).map(x => x.replace(/^[^:]+: /, '')), i.note].filter(Boolean).join(' · '))}</small>` : ''}</span><span>${R(i.unit_price * i.qty)}</span></li>`).join('')}</ul></div>`).join('') : '<p class="note">Nenhum pedido ainda. Toque em <b>Lançar pedido</b>.</p>'}
  <div class="msum"><span>Consumo</span><b>${R(sub)}</b></div>${sub ? `<div class="msum note"><span>Com 10% de serviço</span><span>${R(sub + Math.round(sub * .1))}</span></div>` : ''}</div>
  <div class="mbar"><button class="btn" data-m="add">+ Lançar pedido</button>${sub ? `<button class="btn alt" data-m="prebill">Conta parcial</button><button class="btn dark" data-m="close">Fechar conta</button>` : `<button class="btn alt red" data-m="cancel">Liberar mesa</button>`}</div>`;
}
function addView(t) {
  const q = M.q.trim().toLowerCase(); const prods = S.prods.filter(p => p.available && (!q || p.name.toLowerCase().includes(q)));
  const cats = S.cats.filter(c => prods.some(p => p.category_id === c.id)); const cat = q ? null : (M.cat && cats.some(c => c.id === M.cat) ? M.cat : cats[0] && cats[0].id);
  const list = q ? prods : prods.filter(p => p.category_id === cat || (!cat && !p.category_id));
  const tot = M.cart.reduce((s, l) => s + l.unit * l.q, 0), n = M.cart.reduce((s, l) => s + l.q, 0);
  let h = `<div class="mhead"><button class="lnk" data-m="back">← Mesa ${esc(t.table_label)}</button><h1>Lançar pedido</h1></div>
  <input class="f msearch" id="mq" placeholder="Buscar produto" value="${esc(M.q)}" autocomplete="off">
  ${q ? '' : `<div class="mcats">${cats.map(c => `<button data-m="cat" data-id="${c.id}" class="${c.id === cat ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>`}
  <div class="mprods">${list.map(p => { const inCart = M.cart.filter(l => l.pid === p.id).reduce((s, l) => s + l.q, 0); return `<button class="mprod" data-m="prod" data-id="${p.id}"><span><b>${esc(p.name)}</b><small>${R(p.price)}${grp(p).some(g => g.min > 0) ? ' · escolher opções' : ''}</small></span>${inCart ? `<i>${inCart}</i>` : '<i class="pl">+</i>'}</button>`; }).join('') || '<p class="note">Nada encontrado.</p>'}</div>
  ${M.cart.length ? `<div class="card mcart"><h2>Pedido da mesa ${esc(t.table_label)}</h2>${M.cart.map((l, i) => `<div class="mline"><span><b>${l.q}x ${esc(l.n)}</b>${l.opts.length || l.note ? `<small>${esc([...l.opts, l.note].filter(Boolean).join(' · '))}</small>` : ''}</span><span>${R(l.unit * l.q)}</span><span class="mini"><button data-m="lm" data-i="${i}" aria-label="Menos">−</button><button data-m="lp" data-i="${i}" aria-label="Mais">+</button></span></div>`).join('')}
    <input class="f" id="mnote" placeholder="Observação para a cozinha (opcional)" maxlength="300" value="${esc(M.note)}" style="margin-top:8px;max-width:none"></div>` : ''}
  ${M.msg ? `<p class="amsg">${esc(M.msg)}</p>` : ''}
  <div class="msend"><button class="btn wide" data-m="send" ${n && !M.busy ? '' : 'disabled'}>${M.busy ? 'Enviando…' : n ? `Enviar para a cozinha · ${pl(n, 'item', 'itens')} · ${R(tot)}` : 'Toque nos produtos para adicionar'}</button></div>`;
  if (M.prod) h += optModal();
  return h;
}
function optModal() {
  const p = S.prods.find(x => x.id === M.prod); const ok = mOk(p, M.sel);
  return `<div class="modal" data-m="pclose"><div class="card pedit"><button class="lnk fx" data-m="pclose" aria-label="Fechar">✕</button><h2>${esc(p.name)}</h2><p class="note">${esc(p.description || '')}</p>
  ${grp(p).map((g, gi) => { const sel = M.sel[gi] || [], multi = (g.max || 1) > 1; return `<div class="grp"><div class="gh">${esc(g.name)}<span class="${g.min ? '' : 'opt'}">${g.min ? 'Obrigatório' : multi ? 'Até ' + g.max : 'Opcional'}</span></div>${g.options.map(o => `<button class="opt-row ${multi ? 'sq' : ''} ${sel.includes(o.name) ? 'on' : ''}" data-m="opt" data-g="${gi}" data-o="${esc(o.name)}"><span>${esc(o.name)}</span><em>${o.price ? '+ ' + R(o.price) : ''}</em><span class="ck">${sel.includes(o.name) ? '✓' : ''}</span></button>`).join('')}</div>`; }).join('')}
  <input class="f" id="mpn" placeholder="Observação deste item (ex.: sem cebola)" maxlength="200" style="margin-top:12px;max-width:none" value="${esc(M.pnote || '')}">
  <div class="pfoot"><div class="step"><button data-m="qm" aria-label="Menos">−</button><b>${M.qty}</b><button data-m="qp" aria-label="Mais">+</button></div><button class="btn" data-m="addp" ${ok ? '' : 'disabled'}>${ok ? 'Adicionar · ' + R(mPrice(p, M.sel) * M.qty) : 'Escolha as opções'}</button></div></div></div>`;
}
function closeCalc(t) {
  const sub = tabSub(t.id), srv = M.service ? Math.round(sub * .1) : 0, disc = M.disc.trim() ? toCents(M.disc) : 0;
  const total = sub + srv - (isFinite(disc) ? disc : 0);
  const paid = M.pays.reduce((s, p) => s + (isFinite(toCents(p.v)) ? toCents(p.v) : 0), 0), cash = M.pays.filter(p => p.m === 'cash').reduce((s, p) => s + (isFinite(toCents(p.v)) ? toCents(p.v) : 0), 0);
  return { sub, srv, disc, total, paid, cash, missing: Math.max(0, total - paid), change: Math.max(0, paid - total) };
}
function closeView(t) {
  if (!M.pays.length) M.pays = [{ m: 'pix', v: '' }];
  const c = closeCalc(t), pend = tabOrders(t.id).filter(o => ['novo', 'preparo', 'pronto'].includes(o.status)).length;
  const err = !isFinite(c.disc) || c.disc < 0 || c.disc > c.sub ? 'Desconto inválido' : c.missing ? `Faltam ${R(c.missing)}` : c.change > c.cash ? 'Só dinheiro pode ter troco. Ajuste os valores.' : '';
  return `<div class="mhead"><button class="lnk" data-m="back">← Mesa ${esc(t.table_label)}</button><h1>Fechar conta · Mesa ${esc(t.table_label)}</h1></div>
  ${pend ? `<p class="soundtip warn">${pend === 1 ? '1 pedido ainda não foi levado à mesa. Ele continua na cozinha e entra na conta.' : pend + ' pedidos ainda não foram levados à mesa. Eles continuam na cozinha e entram na conta.'}</p>` : ''}
  <div class="card" style="margin-top:12px"><div class="msum"><span>Consumo</span><b>${R(c.sub)}</b></div>
  <label class="msum tgl"><span><input type="checkbox" id="msrv" ${M.service ? 'checked' : ''}> 10% de serviço</span><span>${R(c.srv)}</span></label>
  <div class="msum"><span>Desconto (R$)</span><input class="f" id="mdisc" value="${esc(M.disc)}" placeholder="0,00" inputmode="decimal" style="max-width:120px"></div>
  <div class="msum big"><span>Total</span><b>${R(c.total)}</b></div>
  ${t.people > 1 ? `<div class="msum note"><span>Dividido por ${t.people}</span><span>${R(Math.ceil(c.total / t.people))} cada</span></div>` : ''}
  <h2 style="margin-top:16px">Pagamento</h2>${M.pays.map((p, i) => `<div class="mpay"><select class="f" data-pm="${i}">${['pix', 'card', 'cash'].map(k => `<option value="${k}" ${p.m === k ? 'selected' : ''}>${{ pix: 'Pix', card: 'Cartão', cash: 'Dinheiro' }[k]}</option>`).join('')}</select><input class="f" data-pv="${i}" value="${esc(p.v)}" placeholder="${R(c.missing || c.total).replace('R$ ', '')}" inputmode="decimal">${M.pays.length > 1 ? `<button class="lnk red" data-m="rmpay" data-i="${i}" aria-label="Remover">✕</button>` : ''}</div>`).join('')}
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn alt" data-m="addpay">+ Outra forma</button><button class="btn alt" data-m="fill">Preencher o que falta</button></div>
  <div class="msum ${c.missing ? 'warn' : ''}" id="mstat"><span>${c.missing ? 'Falta' : c.change ? 'Troco' : 'Pago'}</span><b>${R(c.missing || c.change || c.paid)}</b></div>
  ${M.msg ? `<p class="amsg">${esc(M.msg)}</p>` : ''}</div>
  <div class="mbar"><button class="btn wide dark" data-m="doclose" ${err || M.busy ? 'disabled' : ''}>${M.busy ? 'Fechando…' : err || 'Confirmar e fechar mesa'}</button></div>`;
}
function doneView() { const d = M.done; return `<div class="card" style="max-width:520px;margin:30px auto;text-align:center"><div class="ping" style="margin:0 auto"><span>✓</span></div><h1 style="font-size:24px">Mesa ${esc(d.label)} fechada</h1><p class="note">Total ${R(d.total)}${d.change ? ` · <b>troco ${R(d.change)}</b>` : ''}</p>
  <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px"><button class="btn alt" data-m="receipt">Imprimir conta</button><button class="btn" data-m="grid">Voltar às mesas</button></div></div>`; }

function billHtml(label, people, orders, c, payments, closed) {
  const lines = {}; orders.forEach(o => (o.order_items || []).forEach(i => { const k = i.name + '|' + (i.options || []).join(',') + '|' + i.unit_price; lines[k] = lines[k] || { n: i.name, o: (i.options || []).map(x => x.replace(/^[^:]+: /, '')), q: 0, u: i.unit_price }; lines[k].q += i.qty; }));
  const now = new Date();
  return `<div class="rc"><div class="c"><b>${esc(S.st.name.toUpperCase())}</b><br>${closed ? 'CONTA' : 'CONTA PARCIAL · NÃO É DOCUMENTO FISCAL'}</div><hr><div class="row"><b>MESA ${esc(label)}</b><span>${now.toLocaleDateString('pt-BR')} ${hhmm(now)}</span></div><hr>
  ${Object.values(lines).map(l => `<div class="row"><span>${l.q}x ${esc(l.n)}</span><span>${R(l.u * l.q)}</span></div>${l.o.length ? `<div style="padding-left:12px">${esc(l.o.join(', '))}</div>` : ''}`).join('')}<hr>
  <div class="row"><span>Consumo</span><span>${R(c.sub)}</span></div>${c.srv ? `<div class="row"><span>Serviço 10%</span><span>${R(c.srv)}</span></div>` : ''}${c.disc ? `<div class="row"><span>Desconto</span><span>-${R(c.disc)}</span></div>` : ''}
  <div class="row"><b>TOTAL</b><b>${R(c.total)}</b></div>${people > 1 ? `<div class="row"><span>Por pessoa (${people})</span><span>${R(Math.ceil(c.total / people))}</span></div>` : ''}
  ${payments ? '<hr>' + payments.map(p => `<div class="row"><span>${PAYN[p.method]}</span><span>${R(p.amount)}</span></div>`).join('') + (c.change ? `<div class="row"><b>TROCO</b><b>${R(c.change)}</b></div>` : '') : ''}<hr><div class="c" style="font-size:11px">Obrigado pela preferência!</div></div>`;
}
function printBill(html) { $('#print').innerHTML = html; document.body.classList.add('printing'); setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 50); }

function keepClose() { const d = $('#mdisc'); if (d) M.disc = d.value; const s = $('#msrv'); if (s) M.service = s.checked; document.querySelectorAll('[data-pv]').forEach(i => { M.pays[+i.dataset.pv].v = i.value; }); document.querySelectorAll('[data-pm]').forEach(i => { M.pays[+i.dataset.pm].m = i.value; }); const n = $('#mnote'); if (n) M.note = n.value; const pn = $('#mpn'); if (pn) M.pnote = pn.value; }
function keepScroll(fn) { const y = scrollY; fn(); render(); scrollTo(0, y); }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-m]'); if (!b) return; const a = b.dataset.m;
  if (a === 'pclose' && e.target !== b && !e.target.closest('button[data-m=pclose]')) return;
  keepClose(); const t = M.tabs.find(x => x.id === M.tab);
  switch (a) {
    case 'grid': M.tab = null; M.screen = 'grid'; M.msg = ''; await loadTabs(); render(); scrollTo(0, 0); break;
    case 'tab': M.tab = b.dataset.id; M.screen = 'tab'; M.msg = ''; render(); scrollTo(0, 0); break;
    case 'back': M.screen = 'tab'; M.msg = ''; render(); scrollTo(0, 0); break;
    case 'open': case 'loose': {
      const label = a === 'open' ? b.dataset.l : (prompt('Nome da comanda (ex.: Balcão, João):') || '').trim(); if (!label) break;
      const ppl = parseInt(prompt(`Mesa ${label}: quantas pessoas?`, '2')); if (!ppl) break;
      const { data, error } = await sb.rpc('open_tab', { p_store: S.st.id, p_label: label, p_people: ppl }); if (error) { toast(errMsg(error)); await loadTabs(); render(); break; }
      await loadTabs(); M.tab = data; M.screen = 'add'; M.cart = []; M.note = ''; M.q = ''; render(); scrollTo(0, 0); break; }
    case 'add': M.screen = 'add'; M.cart = []; M.note = ''; M.q = ''; M.cat = null; M.msg = ''; render(); scrollTo(0, 0); break;
    case 'cat': keepScroll(() => { M.cat = b.dataset.id; }); break;
    case 'prod': { const p = S.prods.find(x => x.id === b.dataset.id); if (!grp(p).length) { keepScroll(() => { const ex = M.cart.find(l => l.pid === p.id && !l.opts.length && !l.note); if (ex) ex.q++; else M.cart.push({ pid: p.id, n: p.name, q: 1, sel: {}, opts: [], note: '', unit: p.price }); }); toast(p.name + ' adicionado'); break; }
      keepScroll(() => { M.prod = p.id; M.sel = mDef(p); M.qty = 1; M.pnote = ''; }); break; }
    case 'opt': keepScroll(() => { const p = S.prods.find(x => x.id === M.prod), gi = +b.dataset.g, g = grp(p)[gi], o = b.dataset.o; let cur = M.sel[gi] || [];
      if ((g.max || 1) === 1) cur = cur.includes(o) && !(g.min > 0) ? [] : [o]; else if (cur.includes(o)) cur = cur.filter(x => x !== o); else if (cur.length < g.max) cur = [...cur, o]; M.sel[gi] = cur; }); break;
    case 'qm': keepScroll(() => { M.qty = Math.max(1, M.qty - 1); }); break;
    case 'qp': keepScroll(() => { M.qty = Math.min(50, M.qty + 1); }); break;
    case 'pclose': keepScroll(() => { M.prod = null; }); break;
    case 'addp': { const p = S.prods.find(x => x.id === M.prod); if (!mOk(p, M.sel)) break; const note = M.pnote || '';
      keepScroll(() => { M.cart.push({ pid: p.id, n: p.name, q: M.qty, sel: M.sel, opts: Object.values(M.sel).flat(), note: note.trim(), unit: mPrice(p, M.sel) }); M.prod = null; }); break; }
    case 'lm': case 'lp': keepScroll(() => { const l = M.cart[+b.dataset.i]; l.q += a === 'lp' ? 1 : -1; if (l.q < 1) M.cart.splice(+b.dataset.i, 1); }); break;
    case 'send': { if (!M.cart.length || M.busy) break; M.busy = true; M.msg = ''; render();
      const items = M.cart.map(l => { const p = S.prods.find(x => x.id === l.pid); return { product_id: l.pid, qty: l.q, note: l.note, choices: Object.entries(l.sel).flatMap(([gi, os]) => os.map(o => ({ group: grp(p)[gi].name, option: o }))) }; });
      const { data, error } = await sb.rpc('tab_order', { p_tab: M.tab, p_items: items, p_note: M.note.trim() || null }); M.busy = false;
      if (error) { M.msg = errMsg(error); await loadMenu(); render(); break; }
      M.cart = []; M.note = ''; M.screen = 'tab'; await loadOrders(); render(); scrollTo(0, 0); toast(`Pedido #${data.number} enviado para a cozinha`); break; }
    case 'prebill': { const c = { sub: tabSub(t.id), srv: Math.round(tabSub(t.id) * .1), disc: 0 }; c.total = c.sub + c.srv; printBill(billHtml(t.table_label, t.people, tabOrders(t.id), c, null, false)); break; }
    case 'close': M.screen = 'close'; M.pays = []; M.service = true; M.disc = ''; M.msg = ''; render(); scrollTo(0, 0); break;
    case 'addpay': keepScroll(() => { const c = closeCalc(t); M.pays.push({ m: 'card', v: c.missing ? centsIn(c.missing) : '' }); }); break;
    case 'rmpay': keepScroll(() => { M.pays.splice(+b.dataset.i, 1); }); break;
    case 'fill': keepScroll(() => { const c = closeCalc(t); const empty = M.pays.find(p => !p.v.trim()); if (empty) empty.v = centsIn(c.missing); else if (c.missing) M.pays.push({ m: 'pix', v: centsIn(c.missing) }); }); break;
    case 'doclose': { const c = closeCalc(t); if (M.busy) break; M.busy = true; render();
      const payments = M.pays.filter(p => toCents(p.v) > 0).map(p => ({ method: p.m, amount: toCents(p.v) }));
      const { data, error } = await sb.rpc('close_tab', { p_tab: t.id, p_service: M.service, p_discount: isFinite(c.disc) ? c.disc : 0, p_payments: payments }); M.busy = false;
      if (error) { M.msg = errMsg(error); await loadOrders(); render(); break; }
      M.done = { label: t.table_label, total: data.total, change: data.change, bill: billHtml(t.table_label, t.people, tabOrders(t.id), { sub: data.subtotal, srv: data.service, disc: c.disc || 0, total: data.total, change: data.change }, payments, true) };
      M.screen = 'done'; M.tab = null; await loadOrders(); await loadTabs(); render(); scrollTo(0, 0); break; }
    case 'receipt': printBill(M.done.bill); break;
    case 'cancel': if (confirm(`Liberar a mesa ${t.table_label} sem consumo?`)) { const { error } = await sb.rpc('cancel_tab', { p_tab: t.id }); if (error) toast(errMsg(error)); M.tab = null; M.screen = 'grid'; await loadTabs(); render(); } break;
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'mq') { M.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#mq'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }
  if (e.target.id === 'mdisc' || e.target.dataset.pv !== undefined) { keepClose(); const t = M.tabs.find(x => x.id === M.tab); if (!t) return; const c = closeCalc(t);
    const tt = document.querySelector('.msum.big b'); if (tt) tt.textContent = R(c.total);
    const st = $('#mstat'); if (st) { st.className = 'msum ' + (c.missing ? 'warn' : ''); st.innerHTML = `<span>${c.missing ? 'Falta' : c.change ? 'Troco' : 'Pago'}</span><b>${R(c.missing || c.change || c.paid)}</b>`; }
    const btn = document.querySelector('[data-m=doclose]'); const err = !isFinite(c.disc) || c.disc < 0 || c.disc > c.sub ? 'Desconto inválido' : c.missing ? `Faltam ${R(c.missing)}` : c.change > c.cash ? 'Só dinheiro pode ter troco. Ajuste os valores.' : '';
    if (btn) { btn.disabled = !!err; btn.textContent = err || 'Confirmar e fechar mesa'; } }
});
document.addEventListener('change', e => { if (e.target.id === 'msrv' || e.target.dataset.pm !== undefined) { keepClose(); const y = scrollY; render(); scrollTo(0, y); } });
