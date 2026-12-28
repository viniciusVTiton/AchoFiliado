import { FAIXAS_SHOPEE, FRETE_ML, custoUnitario, calcularVenda, precoPorMargem, precoAnunciado, armadilhaDeFaixa, producaoDiaria, orcamentoDiario } from './calculo.js';

// Consumo médio estimado imprimindo PLA (kWh por hora), não a potência máxima da fonte.
const IMPRESSORAS = {
  'AnkerMake M5': 0.12, 'Anycubic Kobra 2 Plus': 0.14, 'Anycubic Kobra 2 Pro': 0.12, 'Anycubic Kobra 3 Combo': 0.12,
  'Anycubic Kobra 3 Max Combo': 0.2, 'Bambu Lab A1': 0.1, 'Bambu Lab A1 mini': 0.08, 'Bambu Lab H2D': 0.2,
  'Bambu Lab P1S': 0.11, 'Bambu Lab X1 Carbon': 0.11, 'Bambu Lab X1E': 0.13, 'Creality CR-M4': 0.25,
  'Creality Ender-3 S1 Pro': 0.12, 'Creality Ender-3 V3 KE': 0.1, 'Creality Hi': 0.11, 'Creality K1': 0.12,
  'Creality K1 Max': 0.15, 'Original Prusa MK4S': 0.08, 'Original Prusa MINI+': 0.07, 'Original Prusa XL': 0.15,
  'QIDI X-Max 3': 0.25, 'QIDI X-Plus 3': 0.2, 'Snapmaker U1': 0.15,
};
const RAPIDOS = [['Caixa de papelão', 'Embalagem'], ['Plástico bolha', 'Embalagem'], ['Etiqueta', 'Embalagem'], ['Fita adesiva', 'Embalagem'], ['Saco plástico', 'Embalagem'], ['Mão de obra', 'Mão de obra']];
const CATEGORIAS = ['Embalagem', 'Mão de obra', 'Acabamento', 'Outros'];
const CHAVE = 'gestao3d.calculadora.v1';

const $ = (s, raiz = document) => raiz.querySelector(s);
const form = $('#form');
const c = form.elements;
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dec = (v, n = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n });
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** "1.234,56", "49,90" e "49.90" viram número. Vazio ou inválido vira null. */
function num(texto) {
  let t = String(texto ?? '').replace(/[R$%\s]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
const val = (nome) => num(c[nome].value) ?? 0;

// Partes repetidas da página
for (const nome of Object.keys(IMPRESSORAS)) c.impressora.add(new Option(nome, nome));
$('#faixas').innerHTML = FAIXAS_SHOPEE.map((f) => {
  const faixa = f.max === Infinity ? `A partir de ${brl(f.min)}` : f.min ? `${brl(f.min)} a ${brl(f.max)}` : `Até ${brl(f.max)}`;
  return `<tr><td>${faixa}</td><td>${f.comissao}%</td><td>${brl(f.fixa)}</td><td>até ${brl(f.frete)}</td><td>${f.pix ? `${f.pix}%` : 'não há'}</td></tr>`;
}).join('');
$('#rapidos').innerHTML = RAPIDOS.map(([n], i) => `<button type="button" data-rapido="${i}">+ ${n}</button>`).join('');

function novoItem(lista, classe, html) {
  const el = document.createElement('div');
  el.className = `item ${classe}`;
  el.innerHTML = html;
  $(lista).append(el);
  return el;
}
const novoFilamento = (d = {}) => novoItem('#filamentos', 'filamento', `
  <label class="campo">Filamento e cor<input data-k="nome" placeholder="Ex.: PLA preto" value="${esc(d.nome || '')}"></label>
  <label class="campo">Peso (g) *<input data-k="gramas" inputmode="decimal" placeholder="0" value="${esc(d.gramas || '')}"></label>
  <label class="campo">R$ por kg *<input data-k="precoKg" inputmode="decimal" placeholder="90" value="${esc(d.precoKg || '')}"></label>
  <button type="button" class="tirar" aria-label="Remover filamento">✕</button>`);
const novoExtra = (d = {}) => novoItem('#extras', 'extra', `
  <label class="campo">Item<input data-k="nome" placeholder="Ex.: ímã" value="${esc(d.nome || '')}"></label>
  <label class="campo">Qtd<input data-k="qtd" inputmode="decimal" value="${esc(d.qtd ?? '1')}"></label>
  <label class="campo">Preço (R$)<input data-k="preco" inputmode="decimal" placeholder="0,00" value="${esc(d.preco || '')}"></label>
  <label class="campo">Categoria<select data-k="categoria">${CATEGORIAS.map((k) => `<option${k === d.categoria ? ' selected' : ''}>${k}</option>`).join('')}</select></label>
  <button type="button" class="tirar" aria-label="Remover item">✕</button>`);
const lerLista = (id) => [...$(id).children].map((el) => Object.fromEntries([...el.querySelectorAll('[data-k]')].map((i) => [i.dataset.k, i.value])));

// Guarda e recupera o que foi digitado (só neste navegador)
function salvar() {
  const campos = {};
  for (const el of form.querySelectorAll('[name]')) {
    if (el.type === 'radio') { if (el.checked) campos[el.name] = el.value; }
    else campos[el.name] = el.type === 'checkbox' ? el.checked : el.value;
  }
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ campos, filamentos: lerLista('#filamentos'), extras: lerLista('#extras') }));
  } catch { /* navegador sem armazenamento */ }
}
function recuperar() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* ignora dado estragado */ }
  for (const [nome, v] of Object.entries(d?.campos || {})) {
    const el = c[nome];
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = v; else el.value = v;
  }
  $('#filamentos').replaceChildren();
  $('#extras').replaceChildren();
  (d?.filamentos?.length ? d.filamentos : [{}]).forEach((f) => novoFilamento(f));
  (d?.extras || []).forEach((e) => novoExtra(e));
}

// data-se="campo=valor|outro" ou data-se="caixa"
function mostrarCampos() {
  for (const el of form.querySelectorAll('[data-se]')) {
    const [nome, valores] = el.dataset.se.split('=');
    el.hidden = valores ? !valores.split('|').includes(c[nome].value) : !c[nome].checked;
  }
}

function lerCanal() {
  const tipo = c.canal.value;
  if (tipo === 'shopee') return { tipo, conta: c.conta.value, mais450: c.mais450.checked, campanha: Number(c.campanha.value) };
  if (tipo === 'ml') return { tipo, comissao: val('mlComissao'), pesoKg: val('mlPeso'), freteManual: num(c.mlFrete.value) };
  if (tipo === 'tiktok') return { tipo, novo: c.ttNovo.checked, frete: val('ttFrete') };
  return { tipo, taxa: val('taxa'), freteGratis: c.frete.value === 'gratis', frete: val('custoFrete') };
}
function lerAds() {
  const modo = c.adsModo.value;
  const pronto = modo === 'roas' ? val('roas') > 0 : modo === 'cpc' && val('cpc') > 0 && val('conversao') > 0;
  if (!pronto) return undefined;
  return { modo, roas: val('roas'), cpc: val('cpc'), conversao: val('conversao'), parcela: Math.min(100, num(c.parcela.value) ?? 100) };
}

const linha = (nome, valor, classe = '') => `<div class="${classe}"><dt>${esc(nome)}</dt><dd>${valor}</dd></div>`;
const menos = (v) => `− ${brl(v)}`;
const cor = (v) => (v > 0.004 ? 'bom' : v < -0.004 ? 'ruim' : '');
const colorido = (v) => `<span class="${cor(v)}">${brl(v)}</span>`;
const vezes = (r) => `${dec(Math.ceil(r * 10 - 1e-9) / 10)}×`;
const paraBaixo = (v) => brl(Math.floor(v * 100 + 1e-6) / 100);

function calcular() {
  mostrarCampos();
  for (const el of form.querySelectorAll('input[inputmode]')) el.setAttribute('aria-invalid', Boolean(el.value.trim()) && num(el.value) === null);

  const horas = val('horas') + val('minutos') / 60;
  const filamentos = lerLista('#filamentos').map((f) => ({ gramas: num(f.gramas), precoKg: num(f.precoKg) }));
  const extras = lerLista('#extras').map((e) => ({ qtd: num(e.qtd), preco: num(e.preco), categoria: e.categoria }));
  const pecas = Math.max(1, Math.floor(val('pecas')));
  const custo = custoUnitario({ filamentos, extras, horas, pecas, kwhHora: val('kwhHora'), precoKwh: val('precoKwh'), falha: val('falha') });

  const dados = {
    custo: custo.total, canal: lerCanal(), imposto: val('imposto'), ads: lerAds(),
    cupom: c.canal.value === 'shopee' && c.cupom.checked ? { tipo: c.cupomTipo.value, valor: val('cupomValor') } : undefined,
  };
  const porMargem = c.modo.value === 'margem';

  const falta = [];
  if (!horas) falta.push('tempo de impressão');
  if (!filamentos.some((f) => f.gramas > 0)) falta.push('peso do filamento');
  if (filamentos.some((f) => !f.precoKg && (f.gramas > 0 || filamentos.length === 1))) falta.push('preço do filamento por kg');
  if (porMargem ? num(c.margem.value) === null : !val('preco')) falta.push(porMargem ? 'margem desejada' : 'preço de venda');

  const preco = falta.length ? null : porMargem ? precoPorMargem(val('margem'), dados) : val('preco');
  const atual = preco && dados.canal.tipo === 'shopee' ? FAIXAS_SHOPEE.findLastIndex((f) => preco >= f.min) : -1;
  [...$('#faixas').rows].forEach((tr, i) => tr.classList.toggle('atual', i === atual));

  let h = `<div class="cabeca"><h2>${esc(c.nome.value.trim() || 'Resumo')}</h2><button type="button" id="limpar">Limpar</button></div>`;
  const pesoAlto = dados.canal.tipo === 'ml' && dados.canal.freteManual === null && dados.canal.pesoKg > FRETE_ML.at(-1)[0];
  if (falta.length) h += `<p class="falta">Falta preencher: ${falta.join(', ')}.</p>`;
  else if (pesoAlto) h += '<p class="alerta">A tabela de envio daqui vai até 30 kg. Informe o custo de envio do Mercado Livre.</p>';
  else if (preco === null) h += '<p class="alerta">Nenhum preço entrega essa margem com as taxas, o imposto e os anúncios informados. Diminua a margem.</p>';
  else h += resultado({ preco, dados, custo, horas, pecas });
  $('#resumo').innerHTML = h;
}

function resultado({ preco, dados, custo, horas, pecas }) {
  const v = calcularVenda(preco, dados);
  const { ads, canal } = dados;
  const lucro = v.lucroMedio;
  const desconto = c.promo.checked ? val('desconto') : 0;
  const cheio = precoAnunciado(preco, desconto);
  const minimo = precoPorMargem(0, dados);
  const troca = armadilhaDeFaixa(preco, dados);

  let h = `<p class="preco">${cheio > preco ? 'Preço cheio do anúncio' : 'Preço de venda'}<strong>${brl(cheio)}</strong>${cheio > preco ? `Com ${desconto.toLocaleString('pt-BR')}% de desconto, o cliente paga ${brl(preco)}` : ''}</p>
    <div class="lucro"><span>Lucro por peça${ads ? ', já com anúncios' : ''}</span><strong class="${cor(lucro)}">${brl(lucro)}</strong><span>Margem de ${dec(v.margemMedia * 100)}%${custo.total > 0 ? ` · markup de ${dec(preco / custo.total, 2)}×` : ''}</span></div>`;
  if (troca) h += `<p class="alerta">A ${brl(troca.preco)} você ganha ${brl(troca.ganho)} a mais por peça, porque a taxa fixa da Shopee é menor nessa faixa.</p>`;
  if (lucro < -0.004) h += `<p class="alerta">Você perde dinheiro nesse preço.${minimo ? ` Para empatar, cobre pelo menos ${brl(minimo)}.` : ''}</p>`;

  h += `<h3>Para onde vai o dinheiro</h3><dl>${linha('Cliente paga', brl(preco))}`;
  for (const l of v.taxas.linhas) h += linha(l.nome, menos(l.valor));
  if (v.imposto) h += linha('Imposto', menos(v.imposto));
  if (v.cupom) h += linha('Cupom da loja', menos(v.cupom));
  h += linha('Custo da peça', menos(custo.total));
  if (ads) h += linha(ads.parcela < 100 ? `Anúncios (em ${dec(ads.parcela, 0)}% dos pedidos)` : 'Anúncios', menos(v.lucro - lucro));
  h += `${linha('Lucro', brl(lucro), 'soma')}</dl>`;

  h += `<h3>Custo da peça</h3><dl>${linha('Material', brl(custo.material))}${linha('Energia', brl(custo.energia))}${linha('Reserva para falhas', brl(custo.reserva))}`;
  for (const [categoria, valor] of Object.entries(custo.porCategoria)) h += linha(categoria, brl(valor));
  h += `${linha('Total', brl(custo.total), 'soma')}</dl>`;

  h += '<h3>Anúncios por produto vendido</h3>';
  if (ads) {
    h += '<dl>' + linha('Custo por pedido anunciado', brl(v.anuncio)) + linha('Lucro na venda com anúncio', colorido(v.lucroComAnuncio)) + linha('Lucro na venda orgânica', colorido(v.lucro));
    if (v.cpcMaximo !== null) h += linha('Clique máximo sem prejuízo', paraBaixo(v.cpcMaximo));
    h += '</dl>';
  }
  h += metasDeAnuncio(v);
  const porDia = producaoDiaria(horas, pecas);
  if (v.lucro > 0.004) h += anuncioPorDia(v, ads, porDia);

  const loja = val('precoLoja');
  if (canal.tipo === 'direta' && c.revenda.checked && loja) {
    h += `<h3>Revenda para loja</h3><dl>${linha('Seu lucro por peça', colorido(loja * (1 - dados.imposto / 100) - custo.total))}`;
    if (val('precoFinalLoja')) h += linha('Markup da loja', `${dec(val('precoFinalLoja') / loja, 2)}×`);
    h += '</dl>';
  }

  return `${h}<h3>Potencial de uma impressora</h3><dl>${linha('Peças por mês', dec(porDia * 30, 0))}${linha('Lucro por dia', brl(porDia * lucro))}${linha('Lucro por mês', brl(porDia * lucro * 30))}</dl>
    <p class="nota">Imprimindo 20 horas por dia, 30 dias, e vendendo tudo.</p>`;
}

const METAS = { 0: 'Empata', 15: 'Ideal', 30: 'Excelente' };

/** Orçamento diário para o número de vendas que se quer ter com anúncio. */
function anuncioPorDia(v, ads, porDia) {
  const vendas = val('vendasDia');
  let h = '<h3>Orçamento de anúncio por dia</h3>';
  if (!vendas) return `${h}<p class="nota">Preencha "Vendas por dia com anúncio" para ver quanto investir por dia.</p>`;
  const n = vendas.toLocaleString('pt-BR');
  const linhas = orcamentoDiario(v.metasAnuncio, vendas)
    .map((m) => `<tr><th scope="row">${METAS[m.sobra]}</th><td><b>${paraBaixo(m.orcamento)}</b></td><td class="${cor(m.lucro)}">${brl(m.lucro)}</td></tr>`).join('');
  h += `<table class="metas"><thead><tr><th>Para ${n} ${vendas === 1 ? 'venda' : 'vendas'}</th><th>Invista até</th><th>Lucro do dia</th></tr></thead><tbody>${linhas}</tbody></table>`;
  if (ads) h += `<dl>${linha('Gasto com seu anúncio atual', brl(v.anuncio * vendas))}${linha('Lucro do dia com ele', colorido(v.lucroComAnuncio * vendas))}</dl>`;
  if (vendas > porDia + 1e-9) {
    h += `<p class="alerta">Uma impressora faz cerca de ${porDia.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por dia. Para ${n} vendas, você precisa de ${Math.ceil(vendas / porDia - 1e-9)} impressoras ou de estoque pronto.</p>`;
  }
  return `${h}<p class="nota">O orçamento não garante as vendas. Comece baixo e, depois de alguns dias, divida o gasto pelos pedidos do anúncio: o resultado deve ficar abaixo do "Gaste até".</p>`;
}

/** Limite de gasto com anúncio em cada venda, em reais, e o que sobra para o vendedor. */
function metasDeAnuncio(v) {
  if (v.lucro <= 0.004) return '<p class="nota">Nesse preço não sobra lucro para pagar anúncio.</p>';
  const linhas = v.metasAnuncio.map((m) => {
    const nome = `<th scope="row">${METAS[m.sobra]}<small>${m.sobra ? `sobra ${m.sobra}%` : 'sem lucro'}</small></th>`;
    return m.gasto === null
      ? `<tr>${nome}<td colspan="3" class="nao">Não dá: precisa sobrar ${brl(m.lucro)}</td></tr>`
      : `<tr>${nome}<td><b>${paraBaixo(m.gasto)}</b></td><td class="${cor(m.lucro)}">${brl(m.lucro)}</td><td>${vezes(m.roas)}</td></tr>`;
  }).join('');
  return `<table class="metas"><thead><tr><th>Meta</th><th>Gaste até</th><th>Sobra</th><th>ROAS</th></tr></thead><tbody>${linhas}</tbody></table>
    <p class="nota">Sem anúncio, você ganha ${brl(v.lucro)} por produto. O gasto com anúncio sai desse valor. No painel, use o ROAS da tabela ou maior.</p>`;
}

form.addEventListener('input', (e) => {
  const { name, value } = e.target;
  if (name === 'impressora' && IMPRESSORAS[value]) c.kwhHora.value = dec(IMPRESSORAS[value], 2);
  if (name === 'mlTipo') c.mlComissao.value = value;
  if (name === 'pagamento') c.taxa.value = value;
  calcular();
  salvar();
});
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.add) {
    $('input', b.dataset.add === 'extra' ? novoExtra() : novoFilamento()).focus();
  } else if (b.dataset.rapido) {
    const [nome, categoria] = RAPIDOS[b.dataset.rapido];
    $('[data-k=preco]', novoExtra({ nome, categoria })).focus();
  } else if (b.classList.contains('tirar')) {
    b.parentElement.remove();
    if (!$('#filamentos').children.length) novoFilamento();
  }
  calcular();
  salvar();
});
$('#resumo').addEventListener('click', (e) => {
  if (e.target.id !== 'limpar' || !confirm('Apagar tudo o que foi preenchido?')) return;
  form.reset();
  try { localStorage.removeItem(CHAVE); } catch { /* nada salvo */ }
  recuperar();
  calcular();
});

recuperar();
calcular();
