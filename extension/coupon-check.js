/**
 * Verificador de cupom do popup. A fonte é a própria página "Ver cupons disponíveis" do anúncio
 * (/cupons/pdp), que o Mercado Livre monta com os cupons da sua conta que valem nele.
 * Só funções puras (testadas em test/coupon-check.test.js).
 */

export const toNumber = (s) => Number(String(s ?? '').replace(/\./g, '').replace(',', '.')) || 0;
export const brl = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "Compra mínima R$ 1.299,90" → 1299.9 */
export const moneyOf = (s) => toNumber(String(s ?? '').match(/R\$\s*([\d.]+(?:,\d{1,2})?)/)?.[1] ?? '');

/** Campanha do cupom guardado no robô (vem no link "Produtos válidos": ?coupon_campaign_id=…). */
export function campaignOf(coupon) {
  return String(coupon?.official?.campaignId ?? coupon?.official?.productsUrl?.match(/coupon_campaign_id=(\d+)/)?.[1] ?? '');
}

/** Código que dá para divulgar: "COM HORADOCUPOM" → HORADOCUPOM; "Múltiplas Categorias" → ''. */
export function codeFromCategory(category) {
  const words = String(category ?? '').replace(/^com\s+/i, '').trim().split(/\s+/);
  return words.length === 1 && /^[A-Z0-9_-]{4,30}$/.test(words[0]) ? words[0] : '';
}

/** Quanto o cupom tira do preço: "18% OFF" com limite, ou "R$ 10 OFF". */
export function offOf({ title, cap }, price) {
  if (!(price > 0)) return 0;
  const pct = String(title ?? '').match(/(\d{1,2}(?:[.,]\d+)?)\s*%/);
  let off = pct ? (price * Number(pct[1].replace(',', '.'))) / 100 : moneyOf(title);
  if (cap > 0) off = Math.min(off, cap);
  return Math.min(Math.max(off, 0), price);
}

/**
 * Junta a resposta do Mercado Livre com os cupons do robô.
 * @param {Array} found     cupons da página do anúncio: { group: 'meli'|'store', campaignId, code, title, category, min, cap, status, seller }
 * @param {Array} robot     cupons do Mercado Livre guardados no robô
 * @param {number} price    preço do produto
 * @returns {{ ok: Array, min: Array, store: Array, notHere: Array }}
 */
export function pdpVerdicts(found, robot, price) {
  const byCampaign = new Map(robot.map((c) => [campaignOf(c), c]).filter(([k]) => k));
  const ok = [];
  const min = [];
  const store = [];
  const matched = new Set();
  for (const f of found) {
    if (f.status && f.status !== 'ACTIVE' && f.group === 'meli') continue;
    const mine = byCampaign.get(String(f.campaignId));
    if (mine) matched.add(mine.id);
    const isStore = f.group === 'store';
    const code = mine?.code || f.code || (isStore ? '' : codeFromCategory(f.category));
    const off = offOf(f, price);
    const active = !f.status || f.status === 'ACTIVE';
    const v = {
      id: mine?.id ?? '',
      code: code || f.title,
      label: isStore
        ? `cupom da loja ${f.category}${active ? '' : ' (ative na página do produto)'}`
        : code ? f.title : `${f.category || 'cupom automático'} (sem código, já vem na sua conta)`,
      off,
      final: price - off,
      min: f.min,
      cap: f.cap,
      auto: !code,
      active,
    };
    if (isStore) store.push(v);
    else if (f.min > 0 && price > 0 && price < f.min) min.push(v);
    else ok.push(v);
  }
  ok.sort((a, b) => b.off - a.off || a.code.localeCompare(b.code));
  const notHere = robot.filter((c) => !matched.has(c.id)).map((c) => ({ id: c.id, code: c.code }));
  return { ok, min, store, notHere };
}

/** Texto de cada linha. */
export function verdictText(v, price) {
  const parts = [v.label];
  if (v.min > 0) parts.push(`mín. R$ ${brl(v.min)}`);
  if (v.cap > 0) parts.push(`limite R$ ${brl(v.cap)}`);
  if (price > 0 && v.off > 0 && !(v.min > price)) parts.push(`fica R$ ${brl(v.final)}`);
  if (v.min > price && price > 0) parts.push(`faltam R$ ${brl(v.min - price)}`);
  return parts.join(' · ');
}
