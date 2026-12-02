import { mlCreateLink, readMlProduct } from './ml.js';
import { pdpVerdicts, toNumber, verdictText } from './coupon-check.js';

const SERVER = 'http://localhost:3000';
const $ = (id) => document.getElementById(id);

function say(id, text, cls) {
  const el = $(id);
  el.textContent = text;
  el.className = `${el.className.split(' ')[0]} ${cls ?? ''}`.trim();
}

async function run(tabId, func, args = [], world = 'ISOLATED') {
  const [r] = await chrome.scripting.executeScript({ target: { tabId }, func, args, world });
  return r?.result;
}

let status = null;
try {
  status = await fetch(`${SERVER}/api/status`).then((r) => r.json());
  say('robot', 'Robô: conectado', 'ok');
  say('ml', status.mlTag ? `Mercado Livre: etiqueta ${status.mlTag}` : 'Mercado Livre: etiqueta não configurada no robô', status.mlTag ? 'ok' : 'bad');
} catch {
  say('robot', 'Robô: desligado. Abra o AchoFiliado no computador.', 'bad');
  say('ml', '');
}

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const onMl = /^https:\/\/([a-z]+\.)?mercadolivre\.com\.br\//.test(tab?.url ?? '');
let product = null;
if (onMl) {
  try {
    product = await run(tab.id, readMlProduct);
  } catch {
    product = null;
  }
}

if (!product?.isProduct) {
  $('hint').hidden = false;
} else {
  $('product').hidden = false;
  $('img').src = product.image;
  $('title').textContent = product.title;
  $('price').innerHTML = '';
  if (product.price) {
    $('price').append(`R$ ${product.price}`);
    if (product.oldPrice) {
      const old = document.createElement('span');
      old.className = 'old';
      old.textContent = `R$ ${product.oldPrice}`;
      $('price').append(old);
    }
  }
  $('add').hidden = false;
  $('add').disabled = !status?.mlTag;
  // Cupons que ainda valem hoje (seção Cupons do painel): os do Mercado Livre e os de qualquer loja.
  try {
    const { coupons = [] } = await fetch(`${SERVER}/api/coupons`).then((r) => r.json());
    const usable = coupons.filter((c) => !c.store || c.store === 'mercadolivre');
    for (const c of usable) {
      const opt = document.createElement('option');
      opt.value = c.id;
      const info = c.info ?? c.condition;
      opt.textContent = info ? `${c.code} · ${info}` : c.code;
      $('coupon').append(opt);
    }
    $('coupon-box').hidden = usable.length === 0;
    checkCoupons(coupons.filter((c) => c.store === 'mercadolivre')).catch((e) => say('check-status', e.message, 'bad'));
  } catch {
    // robô sem a seção Cupons: segue sem o seletor
  }
}

/** Verificador: quais cupons da sua conta valem neste anúncio (resposta do próprio Mercado Livre). */
async function checkCoupons(mlCoupons) {
  $('check').hidden = false;
  const price = product.basePrice || toNumber(product.price);
  if (!product.itemId) {
    say('check-status', 'não achei o código do anúncio', 'bad');
    return;
  }
  say('check-status', 'perguntando ao Mercado Livre...');
  const r = await chrome.runtime.sendMessage({ type: 'checkCoupons', itemId: product.itemId, price });
  if (r?.error || !r?.coupons) {
    say('check-status', r?.error ?? 'não consegui verificar', 'bad');
    return;
  }
  const { ok, min, store, notHere } = pdpVerdicts(r.coupons, mlCoupons, price);
  const row = (v, icon, cls) => {
    const li = document.createElement('li');
    li.className = cls;
    const i = document.createElement('span');
    i.textContent = icon;
    const t = document.createElement('span');
    const b = document.createElement('b');
    b.textContent = v.code;
    const why = document.createElement('span');
    why.className = 'why';
    why.textContent = v.text ?? verdictText(v, price);
    t.append(b, why);
    li.append(i, t);
    return li;
  };
  // Em cima: os do Mercado Livre que valem (maior desconto primeiro) e os da loja.
  const top = [...ok.map((v) => row(v, '✅', 'ok')), ...store.map((v) => row(v, '🏪', v.active ? 'ok' : ''))];
  if (top.length) $('check-ok').replaceChildren(...top);
  else {
    const li = document.createElement('li');
    li.textContent = 'Nenhum cupom da sua conta vale neste produto.';
    li.style.display = 'block';
    $('check-ok').replaceChildren(li);
  }
  // Recolhidos: valem mas o preço não chega ao mínimo; e os cupons do robô que não valem aqui.
  $('check-unsure').replaceChildren(...min.map((v) => row(v, '➖', 'min')));
  $('check-unsure-box').hidden = min.length === 0;
  $('check-unsure-title').textContent = `${min.length} valem, mas o preço não chega à compra mínima`;
  $('check-no').replaceChildren(...notHere.map((v) => row({ ...v, text: 'não vale neste produto' }, '❌', 'out')));
  $('check-more').hidden = notHere.length === 0;
  $('check-more-title').textContent = `${notHere.length} cupons do painel não valem aqui`;
  say('check-status', ok.length ? `${ok.length} valem` : 'nenhum do Mercado Livre', ok.length ? 'ok' : 'bad');
  // No seletor da Vitrine: os que não valem ficam desativados e os que valem sobem com ✅.
  const okIds = new Set(ok.map((v) => v.id).filter(Boolean));
  const offIds = new Set(notHere.map((v) => v.id));
  for (const opt of [...$('coupon').options]) {
    if (offIds.has(opt.value)) opt.disabled = true;
    if (okIds.has(opt.value)) {
      opt.textContent = `✅ ${opt.textContent}`;
      $('coupon').insertBefore(opt, $('coupon').options[1] ?? null);
    }
  }
  // Já escolhe o melhor cupom para a Vitrine (se você ainda não escolheu outro).
  const best = ok.find((v) => v.id);
  if (best && !$('coupon').value) $('coupon').value = best.id;
}

$('add').addEventListener('click', async () => {
  const btn = $('add');
  btn.disabled = true;
  btn.textContent = 'Gerando seu link...';
  say('msg', '');
  try {
    // Na aba aberta só funciona se for www.mercadolivre.com.br; senão o fundo da extensão gera numa aba do www.
    const onWww = /^https:\/\/www\.mercadolivre\.com\.br\//.test(tab.url ?? '');
    const link = onWww
      ? await run(tab.id, mlCreateLink, [product.url, status.mlTag], 'MAIN')
      : await chrome.runtime.sendMessage({ type: 'createLink', url: product.url, tag: status.mlTag });
    if (!link?.shortUrl) throw new Error(link?.error ?? 'Não consegui gerar o link');
    const res = await fetch(`${SERVER}/api/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...product, store: 'mercadolivre', affiliateUrl: link.shortUrl, couponId: $('coupon').value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? `Erro ${res.status}`);
    say('msg', `Adicionado à Vitrine com o seu link ${link.shortUrl}${data.product?.coupon ? ` e o cupom ${data.product.coupon}` : ''}`, 'ok');
    btn.textContent = 'Adicionado ✓';
  } catch (e) {
    say('msg', e.message, 'bad');
    btn.textContent = 'Tentar de novo';
    btn.disabled = false;
  }
});
