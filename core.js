/* Gaturamo Food — núcleo compartilhado (loja do cliente e painel da equipe) */
const GF = {
  url: 'https://hfnzdsrhijkuewflkgmy.supabase.co',
  key: 'sb_publishable_LBfoOyBiRkYDpYeYtxNvUA_YtHN1Kxa'
};
const sb = window.supabase.createClient(GF.url, GF.key, { auth: { persistSession: true, autoRefreshToken: true } });

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const R = c => 'R$ ' + ((c || 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const toCents = v => { const n = parseFloat(String(v || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) : NaN; };
const centsIn = c => ((c || 0) / 100).toFixed(2).replace('.', ',');
const hhmm = d => new Date(d).toTimeString().slice(0, 5);
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };
const errMsg = e => { const m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Erro'); return /fetch|network/i.test(m) ? 'Sem conexão. Confira a internet e tente de novo.' : m; };

/* Pix "copia e cola" (BR Code / EMV) — padrão do Banco Central */
function crc16(s) { let c = 0xFFFF; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
const ascii = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .@+\-_]/g, '').trim();
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
function normPixKey(k) {
  k = String(k || '').trim(); const d = k.replace(/\D/g, '');
  if (/@/.test(k)) return k.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return k.toLowerCase();
  if (/^\+/.test(k)) return '+' + d;
  if (d.length === 11 && /[().\s-]/.test(k) && /\(/.test(k)) return '+55' + d;   // (65) 99999-0000
  if (d.length === 11 || d.length === 14) return d;                            // CPF / CNPJ
  if (d.length === 10 || d.length === 13) return '+' + (d.length === 10 ? '55' + d : d);
  return k;
}
function pixCode({ key, name, city = 'CUIABA', amount, txid = '***' }) {
  const mai = tlv('00', 'br.gov.bcb.pix') + tlv('01', normPixKey(key));
  let p = tlv('00', '01') + tlv('26', mai) + tlv('52', '0000') + tlv('53', '986');
  if (amount) p += tlv('54', (amount / 100).toFixed(2));
  p += tlv('58', 'BR') + tlv('59', ascii(name).toUpperCase().slice(0, 25) || 'LOJA') + tlv('60', ascii(city).toUpperCase().slice(0, 15) || 'CUIABA');
  p += tlv('62', tlv('05', ascii(txid).replace(/[^A-Za-z0-9*]/g, '').slice(0, 25) || '***'));
  p += '6304';
  return p + crc16(p);
}
function qrSvg(text, px = 220) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 2, size = n + m * 2; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg viewBox="0 0 ${size} ${size}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="QR Code do Pix"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
}
const waUrl = (phone, text) => { const d = String(phone || '').replace(/\D/g, ''); if (!d) return ''; return `https://wa.me/${d.length <= 11 ? '55' + d : d}${text ? '?text=' + encodeURIComponent(text) : ''}`; };
const fmtAddr = a => a ? [a.rua && (a.rua + (a.num ? ', ' + a.num : '')), a.comp, a.ref && 'Ref.: ' + a.ref].filter(Boolean).join(' · ') : '';
const PAYN = { pix: 'Pix', card: 'Cartão na entrega', cash: 'Dinheiro' };
const storeVars = s => `--em:${s.accent || '#ea580c'};--em2:color-mix(in srgb,${s.accent || '#ea580c'} 82%,#fff)`;
const logoBg = s => `background:linear-gradient(135deg,${s.color1 || '#1c1917'},${s.color2 || '#ea580c'})`;
const fmtPhone = p => { const d = String(p || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}` : String(p || ''); };
