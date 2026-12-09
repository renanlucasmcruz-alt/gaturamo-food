/* Gaturamo Food — financeiro do dono: compras (manual e XML de NF-e), despesas, equipe, outras vendas e lucro real */
const F = { month: new Date().toISOString().slice(0, 7), tab: 'visao', d: null, loading: false, modal: null, msg: '' };
const EXP_CATS = ['Aluguel', 'Energia', 'Água', 'Gás', 'Internet e telefone', 'Contador', 'Impostos', 'Embalagens', 'Manutenção', 'Marketing', 'Entregas por app', 'Equipe', 'Taxas e tarifas', 'Outros'];
const VAR_CATS = ['Embalagens', 'Gás', 'Entregas por app'];               // despesas que sobem e descem com as vendas
const SALE_CH = ['Balcão', 'iFood', '99Food', 'Telefone', 'Outros'];
const WD = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const PAYT = { mensal: 'Salário mensal', diaria: 'Diária', entrega: 'Por entrega (motoboy)' };

const mRange = m => { const [y, mo] = m.split('-').map(Number); return [new Date(y, mo - 1, 1), new Date(y, mo, 1)]; };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mLabel = m => { const [y, mo] = m.split('-').map(Number); const t = new Date(y, mo - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
const shiftM = (m, k) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + k, 1); return ymd(d).slice(0, 7); };
const brDate = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—';
const pct = (a, b) => b ? (a / b * 100) : 0;
const fmtPct = v => (Math.round(v * 10) / 10).toLocaleString('pt-BR') + '%';
const today = () => ymd(new Date());

function hoursOf(h, m) { // horas e dias abertos no mês conforme o horário da loja
  const [a, b] = mRange(m); let hrs = 0, days = 0;
  for (let d = new Date(a); d < b; d.setDate(d.getDate() + 1)) {
    const v = h && h[d.getDay()]; if (!v || !v[0] || !v[1]) continue;
    const [h1, m1] = v[0].split(':').map(Number), [h2, m2] = v[1].split(':').map(Number);
    let t = (h2 * 60 + m2) - (h1 * 60 + m1); if (t <= 0) t += 1440; hrs += t / 60; days++;
  }
  return { hrs, days };
}

async function finLoad() {
  F.loading = true; const [a, b] = mRange(F.month), sid = S.st.id;
  const [o, p, e, s, st, tbs] = await Promise.all([
    sb.from('orders').select('id,status,total,subtotal,fee,payment,mode,courier,created_at,order_items(qty,unit_cost)').eq('store_id', sid).gte('created_at', a.toISOString()).lt('created_at', b.toISOString()).limit(10000),
    sb.from('fin_purchases').select('*,fin_purchase_items(*)').eq('store_id', sid).gte('issued_on', ymd(a)).lt('issued_on', ymd(b)).order('issued_on', { ascending: false }),
    sb.from('fin_expenses').select('*').eq('store_id', sid).gte('due_on', ymd(a)).lt('due_on', ymd(b)).order('due_on'),
    sb.from('fin_sales').select('*').eq('store_id', sid).gte('day', ymd(a)).lt('day', ymd(b)).order('day', { ascending: false }),
    sb.from('fin_staff').select('*').eq('store_id', sid).order('created_at'),
    sb.from('tabs').select('id,service,discount,total,payments,closed_at').eq('store_id', sid).eq('status', 'fechada').gte('closed_at', a.toISOString()).lt('closed_at', b.toISOString())]);
  const err = [o, p, e, s, st].find(x => x.error);
  F.loading = false;
  if (err) { F.d = null; F.msg = errMsg(err.error); render(); return; }
  F.d = { orders: (o.data || []).filter(x => x.status !== 'recusado'), purchases: p.data || [], expenses: e.data || [], sales: s.data || [], staff: st.data || [], tabs: (tbs && tbs.data) || [] };
  render();
}
function finCalc() {
  const d = F.d, st = S.st;
  const app = d.orders.reduce((t, o) => t + o.total, 0), appFee = d.orders.reduce((t, o) => t + o.fee, 0), appSub = d.orders.reduce((t, o) => t + o.subtotal, 0);
  const other = d.sales.reduce((t, x) => t + x.amount, 0), otherFee = d.sales.reduce((t, x) => t + x.fee, 0);
  const tabDisc = d.tabs.reduce((t, x) => t + x.discount, 0), tabSrv = d.tabs.reduce((t, x) => t + x.service, 0);
  const revenue = app + other - tabDisc;
  const tabCard = d.tabs.reduce((t, x) => t + (x.payments || []).filter(p => p.method === 'card').reduce((a, p) => a + p.amount, 0), 0);
  const cardBase = d.orders.filter(o => o.payment === 'card').reduce((t, o) => t + o.total, 0) + tabCard;
  const cardFee = Math.round(cardBase * Number(st.card_fee_pct || 0) / 100);
  const purchases = d.purchases.reduce((t, x) => t + x.total, 0);
  const byCat = {}; d.expenses.forEach(x => byCat[x.category] = (byCat[x.category] || 0) + x.amount);
  const varExp = d.expenses.filter(x => VAR_CATS.includes(x.category)).reduce((t, x) => t + x.amount, 0);
  const staffExp = byCat['Equipe'] || 0;
  const fixedExp = d.expenses.filter(x => !VAR_CATS.includes(x.category) && x.category !== 'Equipe').reduce((t, x) => t + x.amount, 0);
  const variable = purchases + varExp + cardFee + otherFee;
  const mc = revenue - variable, mcPct = pct(mc, revenue);
  const fixed = fixedExp + staffExp, profit = mc - fixed;
  const { hrs, days } = hoursOf(st.hours, F.month);
  const be = mcPct > 0 ? Math.round(fixed / (mcPct / 100)) : null;
  const theo = d.orders.reduce((t, o) => t + (o.order_items || []).reduce((a, i) => a + (i.unit_cost || 0) * i.qty, 0), 0);
  const unpaid = [...d.expenses.filter(x => !x.paid).map(x => ({ t: 'exp', n: x.description, v: x.amount, due: x.due_on })), ...d.purchases.filter(x => !x.paid).map(x => ({ t: 'pur', n: 'Compra · ' + (x.supplier || 'sem fornecedor'), v: x.total, due: x.due_on || x.issued_on }))].sort((a, b) => (a.due > b.due ? 1 : -1));
  return { tabDisc, tabSrv, app, appFee, appSub, other, otherFee, revenue, cardFee, purchases, varExp, staffExp, fixedExp, byCat, variable, mc, mcPct, fixed, profit, hrs, days, be, theo, unpaid, nOrders: d.orders.length };
}

/* ---------- telas ---------- */
function finView() {
  if (!F.d && !F.loading) { finLoad(); }
  const tabs = [['visao', 'Visão do mês'], ['compras', 'Compras e notas'], ['despesas', 'Despesas'], ['equipe', 'Equipe'], ['vendas', 'Outras vendas'], ['config', 'Horário e taxas']];
  const head = `<div class="headrow"><div><h1>Financeiro</h1><p class="note">Só o dono vê esta área.</p></div>
  <div class="mpick"><button class="btn alt" data-f="m" data-k="-1" aria-label="Mês anterior">‹</button><b>${mLabel(F.month)}</b><button class="btn alt" data-f="m" data-k="1" aria-label="Próximo mês">›</button></div></div>
  <nav class="ftabs">${tabs.map(([k, n]) => `<button data-f="tab" data-t="${k}" class="${F.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>`;
  if (F.msg && !F.d) return head + `<p class="amsg">${esc(F.msg)}</p>`;
  if (!F.d) return head + '<p class="note">Carregando…</p>';
  const body = { visao: finVisao, compras: finCompras, despesas: finDespesas, equipe: finEquipe, vendas: finVendas, config: finConfig }[F.tab]();
  return head + body + (F.modal ? finModal() : '');
}
function finVisao() {
  const c = finCalc(); const st = S.st;
  const row = (l, v, cls = '', sub = '', signed) => `<tr class="${cls}"><td>${l}${sub ? `<div class="note">${sub}</div>` : ''}</td><td>${v < 0 ? '− ' + R(-v) : R(v)}</td><td class="note">${c.revenue ? (signed && v < 0 ? '− ' : '') + fmtPct(pct(Math.abs(v), c.revenue)) : ''}</td></tr>`;
  const cats = Object.entries(c.byCat).filter(([k]) => k !== 'Equipe' && !VAR_CATS.includes(k)).sort((a, b) => b[1] - a[1]);
  const late = c.unpaid.filter(u => u.due && u.due < today());
  const cmvReal = pct(c.purchases, c.revenue - c.appFee), cmvTeo = pct(c.theo, c.appSub);
  const empty = !c.revenue && !c.purchases && !F.d.expenses.length;
  return `${empty ? `<div class="card warnc" style="margin-top:14px"><b>Comece por aqui:</b> lance as despesas fixas (aluguel, luz, contador), cadastre a equipe e registre as compras do mês. Os pedidos do app já entram sozinhos.</div>` : ''}
  ${late.length ? `<div class="card warnc" style="margin-top:14px"><b>${pl(late.length, 'conta vencida', 'contas vencidas')}</b> · ${R(late.reduce((t, u) => t + u.v, 0))}<div class="note">${late.slice(0, 5).map(u => esc(u.n) + ' (' + brDate(u.due) + ')').join(' · ')}</div></div>` : ''}
  <div class="kpis"><div class="kpi"><div class="note">Vendas do mês</div><b>${R(c.revenue)}</b><div class="note">${pl(c.nOrders, 'pedido no app', 'pedidos no app')}${c.other ? ' + ' + R(c.other) + ' em outros canais' : ''}</div></div>
  <div class="kpi"><div class="note">Lucro do mês</div><b style="color:${c.profit >= 0 ? 'var(--ok)' : 'var(--red)'}">${c.profit < 0 ? '− ' : ''}${R(Math.abs(c.profit))}</b><div class="note">${c.revenue ? (c.profit < 0 ? 'prejuízo de ' : '') + fmtPct(pct(Math.abs(c.profit), c.revenue)) + ' das vendas' : 'sem vendas ainda'}</div></div>
  <div class="kpi"><div class="note">Para empatar no mês</div><b>${c.be !== null ? R(c.be) : '—'}</b><div class="note">${c.be === null ? 'precisa de vendas e custos lançados' : c.days ? 'média de ' + R(Math.round(c.be / c.days)) + ' por dia aberto' : 'cadastre o horário em Horário e taxas'}</div></div>
  <div class="kpi"><div class="note">Contas a pagar no mês</div><b>${R(c.unpaid.reduce((t, u) => t + u.v, 0))}</b><div class="note">${pl(c.unpaid.length, 'conta em aberto', 'contas em aberto')}</div></div></div>
  <div class="g2c"><div class="card"><h2>Resultado de ${mLabel(F.month)}</h2><table class="otab dre"><tbody>
  ${row('Vendas (app, balcão e mesas)', c.app, '', c.appFee ? 'inclui ' + R(c.appFee) + ' de taxas de entrega' : '')}${c.other ? row('Vendas em outros canais', c.other) : ''}${c.tabDisc ? row('(−) Descontos dados nas mesas', -c.tabDisc) : ''}
  ${row('= Receita', c.revenue, 'tot', c.tabSrv ? 'os 10% de serviço (' + R(c.tabSrv) + ') não entram: são da equipe' : '')}
  ${row('(−) Compras de insumos, bebidas e embalagens', -c.purchases, '', 'pela data da nota')}
  ${c.varExp ? row('(−) Gás, embalagens e entregas por app', -c.varExp) : ''}
  ${c.cardFee ? row(`(−) Maquininha (${String(st.card_fee_pct).replace('.', ',')}% do cartão)`, -c.cardFee, '', 'estimado') : ''}${c.otherFee ? row('(−) Comissões de outros canais', -c.otherFee) : ''}
  ${row('= Margem de contribuição', c.mc, 'tot', 'o que sobra de cada venda para pagar as contas fixas')}
  ${row('(−) Equipe', -c.staffExp)}${cats.map(([k, v]) => row('(−) ' + esc(k), -v)).join('')}
  ${row('= Lucro', c.profit, 'tot big', '', true)}</tbody></table></div>
  <div><div class="card"><h2>Quanto custa ficar aberto</h2>
  <table class="otab"><tbody><tr><td>Custos fixos do mês<div class="note">equipe + aluguel + contas</div></td><td><b>${R(c.fixed)}</b></td></tr>
  <tr><td>Dias e horas abertos<div class="note">${c.days ? 'pelo horário cadastrado' : '<b>cadastre o horário em Horário e taxas</b>'}</div></td><td><b>${c.days} dias · ${Math.round(c.hrs)} h</b></td></tr>
  <tr><td>Cada hora de porta aberta custa</td><td><b>${c.hrs ? R(Math.round(c.fixed / c.hrs)) : '—'}</b></td></tr>
  <tr><td>Cada dia aberto custa</td><td><b>${c.days ? R(Math.round(c.fixed / c.days)) : '—'}</b></td></tr>
  ${st.tables_count ? `<tr><td>Cada mesa vazia por hora<div class="note">${st.tables_count} mesas · custo fixo dividido por mesa</div></td><td><b>${c.hrs ? R(Math.round(c.fixed / c.hrs / st.tables_count)) : '—'}</b></td></tr>` : `<tr><td colspan="2" class="note">Informe quantas mesas tem em <b>Horário e taxas</b> para ver o custo da mesa vazia.</td></tr>`}</tbody></table></div>
  <div class="card" style="margin-top:14px"><h2>Custo dos produtos (CMV)</h2>
  <table class="otab"><tbody><tr><td>Pelas compras do mês<div class="note">o que você gastou ÷ o que vendeu de comida</div></td><td><b>${c.revenue ? fmtPct(cmvReal) : '—'}</b></td></tr>
  <tr><td>Pelo custo cadastrado nos produtos<div class="note">quanto deveria ter gastado</div></td><td><b>${c.theo ? fmtPct(cmvTeo) : '—'}</b></td></tr></tbody></table>
  ${c.theo && c.revenue && cmvReal - cmvTeo > 5 ? `<p class="note" style="color:var(--red);font-weight:700">O gasto real está ${fmtPct(cmvReal - cmvTeo)} acima do esperado. Pode ser desperdício, porção maior que a ficha, estoque parado ou custo desatualizado no cardápio.</p>` : `<p class="note">Restaurante saudável costuma ficar entre 28% e 35%. Se as compras passam muito do custo cadastrado, tem desperdício ou custo desatualizado.</p>`}</div></div></div>`;
}
function finCompras() {
  const d = F.d;
  return `<div class="card" style="margin-top:14px"><div class="ch"><div><h2>Compras de ${mLabel(F.month)}</h2><p class="note" style="margin:2px 0 0">Total: <b>${R(d.purchases.reduce((t, x) => t + x.total, 0))}</b> · ${pl(d.purchases.length, 'compra', 'compras')}</p></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn alt" style="cursor:pointer">Importar XML da nota<input type="file" accept=".xml,text/xml" multiple id="nfe" hidden></label><button class="btn" data-f="newPur">+ Lançar compra</button></div></div>
  ${F.msg ? `<p class="amsg">${esc(F.msg)}</p>` : ''}
  ${d.purchases.length ? `<table class="otab" style="margin-top:10px"><thead><tr><th>Data</th><th>Fornecedor</th><th>Itens</th><th>Total</th><th>Vencimento</th><th>Pago</th><th></th></tr></thead><tbody>${d.purchases.map(x => `<tr><td>${brDate(x.issued_on)}</td><td><b>${esc(x.supplier || '—')}</b>${x.doc ? `<div class="note">NF ${esc(x.doc)}${x.source === 'xml' ? ' · XML' : ''}</div>` : ''}</td><td class="note">${(x.fin_purchase_items || []).length ? esc(x.fin_purchase_items.slice(0, 3).map(i => i.name).join(', ')) + (x.fin_purchase_items.length > 3 ? ` e mais ${x.fin_purchase_items.length - 3}` : '') : esc(x.notes || '')}</td><td><b>${R(x.total)}</b></td><td>${brDate(x.due_on)}</td><td><button class="mini-sw ${x.paid ? 'on' : ''}" data-f="payPur" data-id="${x.id}" aria-pressed="${x.paid}" aria-label="Pago"></button></td><td><button class="lnk red" data-f="delPur" data-id="${x.id}">Excluir</button></td></tr>`).join('')}</tbody></table>` : '<p class="note" style="margin-top:10px">Nenhuma compra neste mês. Importe o XML que o fornecedor manda por e-mail, ou lance o valor da notinha do atacarejo.</p>'}
  <p class="note" style="font-size:12.5px;margin-top:12px">Dica: o XML da NF-e chega no e-mail da loja junto com a nota, ou dá para baixar no portal da SEFAZ-MT com a chave de acesso. Importar a mesma nota duas vezes é bloqueado.</p></div>`;
}
function finDespesas() {
  const d = F.d; const tot = d.expenses.reduce((t, x) => t + x.amount, 0), open = d.expenses.filter(x => !x.paid).reduce((t, x) => t + x.amount, 0);
  return `<div class="card" style="margin-top:14px"><div class="ch"><div><h2>Despesas de ${mLabel(F.month)}</h2><p class="note" style="margin:2px 0 0">Total ${R(tot)} · em aberto ${R(open)}</p></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn alt" data-f="copyFixed">Repetir fixas do mês anterior</button><button class="btn" data-f="newExp">+ Nova despesa</button></div></div>
  ${F.msg ? `<p class="amsg">${esc(F.msg)}</p>` : ''}
  ${d.expenses.length ? `<table class="otab" style="margin-top:10px"><thead><tr><th>Vence</th><th>Descrição</th><th>Categoria</th><th>Valor</th><th>Pago</th><th></th></tr></thead><tbody>${d.expenses.map(x => `<tr class="${!x.paid && x.due_on < today() ? 'late' : ''}"><td>${brDate(x.due_on)}</td><td><b>${esc(x.description)}</b>${x.fixed ? ' <span class="stb">fixa</span>' : ''}</td><td>${esc(x.category)}</td><td><b>${R(x.amount)}</b></td><td><button class="mini-sw ${x.paid ? 'on' : ''}" data-f="payExp" data-id="${x.id}" aria-pressed="${x.paid}" aria-label="Pago"></button></td><td><button class="lnk" data-f="editExp" data-id="${x.id}">Editar</button><button class="lnk red" data-f="delExp" data-id="${x.id}">Excluir</button></td></tr>`).join('')}</tbody></table>` : '<p class="note" style="margin-top:10px">Nenhuma despesa neste mês. Marque "fixa" no aluguel, luz, internet e contador: no mês seguinte é só tocar em <b>Repetir fixas do mês anterior</b>.</p>'}</div>`;
}
function deliveriesOf(name) { const n = name.trim().toLowerCase(); return F.d.orders.filter(o => o.mode === 'entrega' && o.status === 'entregue' && (o.courier || '').trim().toLowerCase() === n).length; }
function finEquipe() {
  const d = F.d; const paid = d.expenses.filter(x => x.category === 'Equipe');
  return `<div class="card" style="margin-top:14px"><div class="ch"><div><h2>Equipe</h2><p class="note" style="margin:2px 0 0">Quem trabalha na loja e como recebe. Motoboy por entrega conta sozinho as entregas feitas pelo app com o nome dele.</p></div><button class="btn" data-f="payroll">Fechar folha de ${mLabel(F.month).split(' ')[0].toLowerCase()}</button></div>
  <table class="otab" style="margin-top:10px"><thead><tr><th>Nome</th><th>Função</th><th>Como recebe</th><th>Valor</th><th>Entregas no mês</th><th>Ativo</th><th></th></tr></thead><tbody>
  ${d.staff.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.role)}</td><td>${PAYT[s.pay_type]}</td><td>${s.pay_type === 'entrega' ? R(s.per_delivery) + ' por entrega' + (s.amount ? ' + ' + R(s.amount) + '/dia' : '') : R(s.amount) + (s.pay_type === 'diaria' ? '/dia' : '/mês')}</td><td>${s.pay_type === 'entrega' ? deliveriesOf(s.name) : '—'}</td><td><button class="mini-sw ${s.active ? 'on' : ''}" data-f="actStaff" data-id="${s.id}" aria-pressed="${s.active}" aria-label="Ativo"></button></td><td><button class="lnk" data-f="editStaff" data-id="${s.id}">Editar</button></td></tr>`).join('')}
  </tbody></table>${d.staff.length ? '' : '<p class="note">Ninguém cadastrado ainda.</p>'}<button class="btn alt" style="margin-top:10px" data-f="newStaff">+ Pessoa</button>
  ${paid.length ? `<h2 style="margin-top:20px">Lançado em ${mLabel(F.month)}</h2><table class="otab"><tbody>${paid.map(x => `<tr><td>${esc(x.description)}</td><td><b>${R(x.amount)}</b></td><td>${x.paid ? '<span class="pxo">pago</span>' : '<span class="pxw">a pagar</span>'}</td></tr>`).join('')}<tr class="tot"><td>Total da equipe</td><td><b>${R(paid.reduce((t, x) => t + x.amount, 0))}</b></td><td></td></tr></tbody></table>` : ''}</div>`;
}
function finVendas() {
  const d = F.d;
  return `<div class="card" style="margin-top:14px"><h2>Vendas fora do app</h2><p class="note">Balcão, iFood, telefone… lance o total do dia (ou da semana) para o lucro ficar completo. Na comissão, coloque quanto o iFood ou a maquininha descontou.</p>
  <form id="fsale" class="g5"><label><span class="lbl">Dia</span><input class="f" type="date" name="day" value="${today().slice(0, 7) === F.month ? today() : F.month + '-01'}" required></label><label><span class="lbl">Canal</span><select class="f" name="ch">${SALE_CH.map(c => `<option>${c}</option>`).join('')}</select></label><label><span class="lbl">Valor vendido (R$)</span><input class="f" name="v" inputmode="decimal" required></label><label><span class="lbl">Comissão/taxa (R$)</span><input class="f" name="fee" inputmode="decimal" placeholder="0,00"></label><button class="btn">Lançar</button></form>
  ${F.msg ? `<p class="amsg">${esc(F.msg)}</p>` : ''}
  ${d.sales.length ? `<table class="otab" style="margin-top:12px"><thead><tr><th>Dia</th><th>Canal</th><th>Vendido</th><th>Comissão</th><th>Líquido</th><th></th></tr></thead><tbody>${d.sales.map(x => `<tr><td>${brDate(x.day)}</td><td>${esc(x.channel)}</td><td><b>${R(x.amount)}</b></td><td>${x.fee ? R(x.fee) + ` <span class="note">(${fmtPct(pct(x.fee, x.amount))})</span>` : '—'}</td><td>${R(x.amount - x.fee)}</td><td><button class="lnk red" data-f="delSale" data-id="${x.id}">Excluir</button></td></tr>`).join('')}</tbody></table>` : ''}</div>`;
}
function finConfig() {
  const st = S.st, h = st.hours || {};
  return `<form id="fcfg" class="card" style="margin-top:14px"><h2>Horário de funcionamento</h2><p class="note">Usado para calcular quanto custa cada hora e cada dia de porta aberta. Fechamento depois da meia-noite funciona (ex.: 18:00 às 00:30).</p>
  <div class="hrs">${WD.map((n, i) => { const v = h[i]; return `<div class="hr"><label class="tg" style="margin:0"><input type="checkbox" name="on${i}" ${v ? 'checked' : ''}> ${n}</label><input class="f" type="time" name="a${i}" value="${v ? v[0] : '18:00'}"><span class="note">às</span><input class="f" type="time" name="b${i}" value="${v ? v[1] : '23:00'}"></div>`; }).join('')}</div>
  <h2 style="margin-top:20px">Taxas e salão</h2><div class="g2"><label><span class="lbl">Taxa da maquininha no cartão (%)</span><input class="f" name="card" value="${String(st.card_fee_pct).replace('.', ',')}" inputmode="decimal"></label><label><span class="lbl">Quantas mesas a loja tem</span><input class="f" name="tables" type="number" min="0" max="500" value="${st.tables_count || 0}"></label></div>
  <p class="amsg" id="cmsg"></p><button class="btn" style="margin-top:10px;padding:12px 20px">Salvar</button></form>`;
}
function finModal() {
  const m = F.modal, cats = c => EXP_CATS.map(x => `<option ${x === c ? 'selected' : ''}>${x}</option>`).join('');
  let inner = '';
  if (m.t === 'pur') inner = `<h2>Lançar compra</h2><form id="fpur"><div class="g2"><label><span class="lbl">Fornecedor ou mercado</span><input class="f" name="sup" maxlength="80" placeholder="Ex.: Atacadão" required></label><label><span class="lbl">Valor total (R$)</span><input class="f" name="v" inputmode="decimal" required></label></div>
    <div class="g2"><label><span class="lbl">Data da compra</span><input class="f" type="date" name="d" value="${today()}" required></label><label><span class="lbl">Vencimento (se for a prazo)</span><input class="f" type="date" name="due"></label></div>
    <label><span class="lbl">O que comprou (opcional, um por linha: Carne 10kg; 389,90)</span><textarea class="f" name="items" rows="3"></textarea></label>
    <div class="tg"><label><input type="checkbox" name="paid" checked> Já está pago</label></div><p class="amsg" id="mmsg"></p><div class="pfoot"><span></span><button class="btn">Salvar compra</button></div></form>`;
  if (m.t === 'exp') { const x = m.x || {}; inner = `<h2>${x.id ? 'Editar despesa' : 'Nova despesa'}</h2><form id="fexp"><label><span class="lbl">Descrição</span><input class="f" name="desc" maxlength="120" value="${esc(x.description || '')}" placeholder="Ex.: Aluguel do ponto" required></label>
    <div class="g3"><label><span class="lbl">Categoria</span><select class="f" name="cat">${cats(x.category || 'Outros')}</select></label><label><span class="lbl">Valor (R$)</span><input class="f" name="v" inputmode="decimal" value="${x.amount != null ? centsIn(x.amount) : ''}" required></label><label><span class="lbl">Vencimento</span><input class="f" type="date" name="due" value="${x.due_on || (today().slice(0, 7) === F.month ? today() : F.month + '-10')}" required></label></div>
    <div class="tg"><label><input type="checkbox" name="fixed" ${x.fixed ? 'checked' : ''}> Despesa fixa (repete todo mês)</label><label><input type="checkbox" name="paid" ${x.paid ? 'checked' : ''}> Já está paga</label></div><p class="amsg" id="mmsg"></p><div class="pfoot"><span></span><button class="btn">Salvar</button></div></form>`; }
  if (m.t === 'staff') { const s = m.x || { pay_type: 'mensal', role: 'Cozinha' }; inner = `<h2>${s.id ? 'Editar pessoa' : 'Nova pessoa na equipe'}</h2><form id="fstaff"><div class="g2"><label><span class="lbl">Nome (igual ao usado no despacho, para motoboy)</span><input class="f" name="name" maxlength="60" value="${esc(s.name || '')}" required></label><label><span class="lbl">Função</span><input class="f" name="role" maxlength="40" value="${esc(s.role || '')}" placeholder="Chapeiro, atendente, motoboy…"></label></div>
    <div class="g3"><label><span class="lbl">Como recebe</span><select class="f" name="pt">${Object.entries(PAYT).map(([k, v]) => `<option value="${k}" ${k === s.pay_type ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label><span class="lbl">Salário, diária ou fixo/dia (R$)</span><input class="f" name="v" inputmode="decimal" value="${s.amount ? centsIn(s.amount) : ''}"></label><label><span class="lbl">Valor por entrega (R$)</span><input class="f" name="pd" inputmode="decimal" value="${s.per_delivery ? centsIn(s.per_delivery) : ''}"></label></div>
    <p class="note" style="font-size:12.5px">Motoboy: preencha o valor por entrega e, se ganha um fixo por dia além disso, coloque no campo do meio.</p><p class="amsg" id="mmsg"></p><div class="pfoot">${s.id ? `<button type="button" class="btn alt red" data-f="delStaff" data-id="${s.id}">Excluir</button>` : '<span></span>'}<button class="btn">Salvar</button></div></form>`; }
  if (m.t === 'payroll') { const act = F.d.staff.filter(s => s.active);
    inner = `<h2>Fechar folha de ${mLabel(F.month)}</h2><p class="note">Confira os valores. Cada pessoa vira uma despesa da categoria Equipe, com vencimento no último dia do mês.</p><form id="fpay"><table class="otab"><thead><tr><th>Pessoa</th><th>Cálculo</th><th>Dias</th><th>Valor (R$)</th></tr></thead><tbody>
    ${act.map(s => { const n = s.pay_type === 'entrega' ? deliveriesOf(s.name) : 0; const already = F.d.expenses.some(x => x.staff_id === s.id && x.category === 'Equipe');
      const base = s.pay_type === 'mensal' ? s.amount : s.pay_type === 'entrega' ? n * s.per_delivery : 0;
      return `<tr data-sid="${s.id}"><td><b>${esc(s.name)}</b>${already ? '<div class="note" style="color:var(--red)">já lançado neste mês</div>' : ''}</td><td class="note">${s.pay_type === 'mensal' ? 'salário' : s.pay_type === 'diaria' ? R(s.amount) + ' × dias' : `${n} entregas × ${R(s.per_delivery)}${s.amount ? ' + ' + R(s.amount) + ' × dias' : ''}`}</td>
      <td>${s.pay_type !== 'mensal' && (s.pay_type === 'diaria' || s.amount) ? `<input class="f pday" data-a1="${s.amount}" data-base="${base}" type="number" min="0" max="31" value="0" style="max-width:70px">` : '—'}</td><td><input class="f pval" value="${centsIn(base)}" inputmode="decimal" style="max-width:110px"></td></tr>`; }).join('')}</tbody></table>
    ${act.length ? '' : '<p class="note">Cadastre a equipe primeiro.</p>'}<p class="amsg" id="mmsg"></p><div class="pfoot"><span></span><button class="btn" ${act.length ? '' : 'disabled'}>Lançar folha</button></div></form>`; }
  return `<div class="modal" data-f="close"><div class="card pedit" role="dialog">${inner}<button class="lnk fx" data-f="close" aria-label="Fechar">✕</button></div></div>`;
}

/* ---------- XML da NF-e ---------- */
function parseNFe(text) {
  const x = new DOMParser().parseFromString(text, 'text/xml');
  if (x.getElementsByTagName('parsererror').length) throw new Error('arquivo não é um XML válido');
  const g = (el, t) => { const n = el && el.getElementsByTagName(t)[0]; return n ? n.textContent.trim() : ''; };
  const inf = x.getElementsByTagName('infNFe')[0]; if (!inf) throw new Error('não parece uma NF-e (sem infNFe)');
  const emit = inf.getElementsByTagName('emit')[0], ide = inf.getElementsByTagName('ide')[0], tot = inf.getElementsByTagName('ICMSTot')[0];
  const items = [...inf.getElementsByTagName('det')].map(d => { const p = d.getElementsByTagName('prod')[0]; return { name: g(p, 'xProd').slice(0, 120), qty: Number(g(p, 'qCom')) || 1, unit: g(p, 'uCom').slice(0, 10), unit_price: Math.round(Number(g(p, 'vUnCom')) * 100) || 0, total: Math.round(Number(g(p, 'vProd')) * 100) || 0 }; });
  const dup = inf.getElementsByTagName('dup')[0];
  const total = Math.round(Number(g(tot, 'vNF')) * 100);
  if (!isFinite(total) || total <= 0) throw new Error('total da nota não encontrado');
  return { key: (inf.getAttribute('Id') || '').replace(/^NFe/, '') || null, supplier: (g(emit, 'xFant') || g(emit, 'xNome')).slice(0, 80), doc: g(ide, 'nNF'),
    issued: (g(ide, 'dhEmi') || g(ide, 'dEmi')).slice(0, 10), due: dup ? g(dup, 'dVenc') || null : null, total, items };
}
async function importNFe(files) {
  const ok = [], bad = [];
  for (const f of files) {
    try {
      const n = parseNFe(await f.text());
      const { data, error } = await sb.from('fin_purchases').insert({ store_id: S.st.id, supplier: n.supplier, doc: n.doc, nfe_key: n.key, issued_on: n.issued, due_on: n.due, total: n.total, paid: !n.due, source: 'xml' }).select().single();
      if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'esta nota já foi importada' : errMsg(error));
      if (n.items.length) { const r = await sb.from('fin_purchase_items').insert(n.items.map(i => ({ ...i, purchase_id: data.id }))); if (r.error) throw new Error(errMsg(r.error)); }
      ok.push(`${n.supplier} ${R(n.total)}`); if (n.issued.slice(0, 7) !== F.month) ok[ok.length - 1] += ` (entrou em ${brDate(n.issued)})`;
    } catch (e) { bad.push(`${f.name}: ${e.message}`); }
  }
  F.msg = (ok.length ? `Importado: ${ok.join(' · ')}. ` : '') + (bad.length ? `Não importado: ${bad.join(' · ')}` : '');
  await finLoad();
}

/* ---------- ações ---------- */
const reqCents = (v, allowZero) => { const c = toCents(v); return isFinite(c) && (allowZero ? c >= 0 : c > 0) ? c : null; };
async function finDo(q, okMsg) { const { error } = await q; if (error) { toast(errMsg(error)); return false; } if (okMsg) toast(okMsg); return true; }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-f]'); if (!b) return; const a = b.dataset.f, id = b.dataset.id;
  if (a === 'close' && e.target !== b && !e.target.closest('button[data-f=close]')) return;
  const d = F.d;
  switch (a) {
    case 'tab': F.tab = b.dataset.t; F.msg = ''; render(); break;
    case 'm': F.month = shiftM(F.month, +b.dataset.k); F.d = null; F.msg = ''; render(); break;
    case 'close': F.modal = null; render(); break;
    case 'newPur': F.modal = { t: 'pur' }; render(); break;
    case 'newExp': F.modal = { t: 'exp' }; render(); break;
    case 'editExp': F.modal = { t: 'exp', x: d.expenses.find(x => x.id === id) }; render(); break;
    case 'newStaff': F.modal = { t: 'staff' }; render(); break;
    case 'editStaff': F.modal = { t: 'staff', x: d.staff.find(x => x.id === id) }; render(); break;
    case 'payroll': F.modal = { t: 'payroll' }; render(); break;
    case 'payPur': { const x = d.purchases.find(y => y.id === id); if (await finDo(sb.from('fin_purchases').update({ paid: !x.paid, paid_on: !x.paid ? today() : null }).eq('id', id))) { x.paid = !x.paid; render(); } break; }
    case 'payExp': { const x = d.expenses.find(y => y.id === id); if (await finDo(sb.from('fin_expenses').update({ paid: !x.paid, paid_on: !x.paid ? today() : null }).eq('id', id))) { x.paid = !x.paid; render(); } break; }
    case 'delPur': if (confirm('Excluir esta compra?')) { if (await finDo(sb.from('fin_purchases').delete().eq('id', id), 'Compra excluída')) finLoad(); } break;
    case 'delExp': if (confirm('Excluir esta despesa?')) { if (await finDo(sb.from('fin_expenses').delete().eq('id', id), 'Despesa excluída')) finLoad(); } break;
    case 'delSale': if (confirm('Excluir este lançamento?')) { if (await finDo(sb.from('fin_sales').delete().eq('id', id))) finLoad(); } break;
    case 'delStaff': if (confirm('Excluir esta pessoa? Os pagamentos já lançados continuam nas despesas.')) { if (await finDo(sb.from('fin_staff').delete().eq('id', id), 'Excluído')) { F.modal = null; finLoad(); } } break;
    case 'actStaff': { const x = d.staff.find(y => y.id === id); if (await finDo(sb.from('fin_staff').update({ active: !x.active }).eq('id', id))) { x.active = !x.active; render(); } break; }
    case 'copyFixed': {
      const [a0] = mRange(shiftM(F.month, -1)), [a1, b1] = mRange(F.month);
      const { data, error } = await sb.from('fin_expenses').select('*').eq('store_id', S.st.id).eq('fixed', true).gte('due_on', ymd(a0)).lt('due_on', ymd(a1));
      if (error) { toast(errMsg(error)); break; }
      const have = new Set(d.expenses.map(x => x.description.trim().toLowerCase()));
      const lastDay = new Date(b1 - 864e5).getDate();
      const rows = (data || []).filter(x => !have.has(x.description.trim().toLowerCase())).map(x => ({ store_id: S.st.id, description: x.description, category: x.category, amount: x.amount, fixed: true, paid: false, due_on: F.month + '-' + String(Math.min(+x.due_on.slice(8, 10), lastDay)).padStart(2, '0') }));
      if (!rows.length) { toast((data || []).length ? 'As fixas do mês anterior já estão aqui' : 'Nenhuma despesa fixa no mês anterior'); break; }
      if (await finDo(sb.from('fin_expenses').insert(rows), pl(rows.length, 'despesa copiada', 'despesas copiadas') + ' (valores iguais; ajuste a luz e a água)')) finLoad();
      break; }
  }
});
document.addEventListener('change', e => { if (e.target.id === 'nfe' && e.target.files.length) importNFe([...e.target.files]);
  if (e.target.classList.contains('pday')) { const t = e.target, row = t.closest('tr'); const v = (+t.dataset.base) + (+t.value || 0) * (+t.dataset.a1); row.querySelector('.pval').value = centsIn(v); } });
document.addEventListener('submit', async e => {
  const f = e.target, id = f.id; if (!['fpur', 'fexp', 'fstaff', 'fpay', 'fsale', 'fcfg'].includes(id)) return; e.preventDefault();
  const msg = t => { const m = f.querySelector('.amsg'); if (m) m.textContent = t; };
  if (id === 'fpur') { const v = reqCents(f.v.value); if (!v) return msg('Informe o valor total.');
    const items = f.items.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [n, p] = l.split(';'); const c = p ? toCents(p) : 0; return { name: n.trim().slice(0, 120), qty: 1, total: isFinite(c) ? c : 0, unit_price: isFinite(c) ? c : 0 }; });
    const { data, error } = await sb.from('fin_purchases').insert({ store_id: S.st.id, supplier: f.sup.value.trim(), total: v, issued_on: f.d.value, due_on: f.due.value || null, paid: f.paid.checked, paid_on: f.paid.checked ? f.d.value : null }).select().single();
    if (error) return msg(errMsg(error));
    if (items.length) await sb.from('fin_purchase_items').insert(items.map(i => ({ ...i, purchase_id: data.id })));
    F.modal = null; toast('Compra lançada'); if (f.d.value.slice(0, 7) !== F.month) F.month = f.d.value.slice(0, 7); finLoad(); }
  if (id === 'fexp') { const v = reqCents(f.v.value); if (!v) return msg('Informe o valor.');
    const row = { description: f.desc.value.trim(), category: f.cat.value, amount: v, due_on: f.due.value, fixed: f.fixed.checked, paid: f.paid.checked, paid_on: f.paid.checked ? today() : null };
    const x = F.modal.x; const q = x && x.id ? sb.from('fin_expenses').update(row).eq('id', x.id) : sb.from('fin_expenses').insert({ ...row, store_id: S.st.id });
    const { error } = await q; if (error) return msg(errMsg(error)); F.modal = null; toast('Despesa salva'); if (row.due_on.slice(0, 7) !== F.month) F.month = row.due_on.slice(0, 7); finLoad(); }
  if (id === 'fstaff') { const v = f.v.value.trim() ? reqCents(f.v.value, true) : 0, pd = f.pd.value.trim() ? reqCents(f.pd.value, true) : 0;
    if (v === null || pd === null) return msg('Valor inválido.'); if (f.pt.value === 'entrega' && !pd) return msg('Informe o valor por entrega.'); if (f.pt.value !== 'entrega' && !v) return msg('Informe o valor do salário ou da diária.');
    const row = { name: f.name.value.trim(), role: f.role.value.trim() || 'Equipe', pay_type: f.pt.value, amount: v, per_delivery: pd };
    const x = F.modal.x; const { error } = await (x && x.id ? sb.from('fin_staff').update(row).eq('id', x.id) : sb.from('fin_staff').insert({ ...row, store_id: S.st.id }));
    if (error) return msg(errMsg(error)); F.modal = null; toast('Equipe atualizada'); finLoad(); }
  if (id === 'fpay') { const [, b1] = mRange(F.month); const due = ymd(new Date(b1 - 864e5)); const rows = [];
    for (const tr of f.querySelectorAll('tr[data-sid]')) { const s = F.d.staff.find(x => x.id === tr.dataset.sid); const v = reqCents(tr.querySelector('.pval').value, true); if (v === null) return msg('Valor inválido para ' + s.name); if (!v) continue;
      const day = tr.querySelector('.pday'); const n = s.pay_type === 'entrega' ? deliveriesOf(s.name) : 0;
      rows.push({ store_id: S.st.id, category: 'Equipe', staff_id: s.id, amount: v, due_on: due, description: `Folha ${F.month.slice(5)}/${F.month.slice(0, 4)} · ${s.name}` + (s.pay_type === 'entrega' ? ` (${n} entregas${day && +day.value ? ' + ' + day.value + ' dias' : ''})` : s.pay_type === 'diaria' ? ` (${day ? day.value : 0} diárias)` : '') }); }
    if (!rows.length) return msg('Nenhum valor para lançar.');
    const again = rows.filter(r => F.d.expenses.some(x => x.staff_id === r.staff_id && x.category === 'Equipe'));
    if (again.length && !confirm(`Já existe pagamento lançado este mês para: ${again.map(r => F.d.staff.find(s => s.id === r.staff_id).name).join(', ')}. Lançar de novo mesmo assim?`)) return;
    const { error } = await sb.from('fin_expenses').insert(rows); if (error) return msg(errMsg(error)); F.modal = null; toast('Folha lançada: ' + R(rows.reduce((t, r) => t + r.amount, 0))); finLoad(); }
  if (id === 'fsale') { const v = reqCents(f.v.value), fee = f.fee.value.trim() ? reqCents(f.fee.value, true) : 0; if (!v) { F.msg = 'Informe o valor vendido.'; render(); return; }
    if (fee === null || fee > v) { F.msg = 'Comissão inválida.'; render(); return; }
    const { error } = await sb.from('fin_sales').insert({ store_id: S.st.id, day: f.day.value, channel: f.ch.value, amount: v, fee }); if (error) { F.msg = errMsg(error); render(); return; }
    F.msg = ''; toast('Venda lançada'); if (f.day.value.slice(0, 7) !== F.month) F.month = f.day.value.slice(0, 7); finLoad(); }
  if (id === 'fcfg') { const hours = {}; for (let i = 0; i < 7; i++) hours[i] = f['on' + i].checked && f['a' + i].value && f['b' + i].value ? [f['a' + i].value, f['b' + i].value] : null;
    const card = parseFloat(f.card.value.replace(',', '.')); if (!(card >= 0 && card <= 20)) return msg('Taxa do cartão entre 0 e 20%.');
    const row = { hours, card_fee_pct: card, tables_count: Math.max(0, Math.min(500, parseInt(f.tables.value) || 0)) };
    const { error } = await sb.from('stores').update(row).eq('id', S.st.id); if (error) return msg(errMsg(error)); Object.assign(S.st, row); toast('Salvo'); F.tab = 'visao'; render(); }
});
