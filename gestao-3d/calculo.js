// Regras de preço da calculadora de impressão 3D. Sem DOM: roda no navegador e nos testes.
// Percentuais são números inteiros (6 = 6%). Valores em reais.

// Shopee Brasil, vigente desde 01/10/2026.
// Fonte: seller.shopee.com.br/edu/article/26839 (CNPJ e CPF) e /18484 (CPF).
export const FAIXAS_SHOPEE = [
  { min: 0, max: 79.99, comissao: 20, fixa: 4.5, frete: 20, pix: 0 },
  { min: 80, max: 99.99, comissao: 14, fixa: 16, frete: 30, pix: 5 },
  { min: 100, max: 199.99, comissao: 14, fixa: 20, frete: 30, pix: 5 },
  { min: 200, max: 499.99, comissao: 14, fixa: 26, frete: 40, pix: 5 },
  { min: 500, max: Infinity, comissao: 14, fixa: 26, frete: 40, pix: 8 },
];
export const ADICIONAL_CPF = 3;

// Mercado Livre: custo de envio do vendedor, reputação verde ou sem reputação, produto novo.
// Conferido em dez/2026 em três fontes secundárias (a página oficial é a ajuda/40538).
export const PRECOS_FRETE_ML = [0, 19, 49, 79, 100, 120, 150, 200];
export const FRETE_ML = [
  [0.3, 5.65, 6.85, 8.15, 12.95, 14.95, 16.95, 19.05, 21.65],
  [0.5, 5.95, 6.95, 8.25, 13.85, 16.15, 18.15, 20.45, 23.25],
  [1, 6.05, 7.15, 8.45, 14.45, 16.85, 19.05, 21.35, 24.45],
  [1.5, 6.15, 7.35, 8.65, 14.75, 17.15, 19.45, 21.75, 25.45],
  [2, 6.25, 7.45, 8.75, 15.05, 17.65, 19.85, 22.25, 25.55],
  [3, 6.35, 8.65, 9.15, 16.45, 19.15, 21.65, 24.35, 27.05],
  [4, 6.45, 8.75, 9.75, 17.85, 20.75, 23.35, 26.35, 29.25],
  [5, 6.55, 8.85, 10.25, 19.75, 22.85, 26.05, 29.25, 32.45],
  [6, 6.65, 8.95, 10.35, 25.95, 29.15, 33.35, 36.45, 40.85],
  [7, 6.75, 9.05, 10.45, 27.55, 31.65, 36.75, 40.85, 45.25],
  [8, 6.85, 9.25, 10.55, 29.45, 34.35, 39.25, 44.15, 49.35],
  [9, 6.95, 9.35, 10.65, 30.25, 35.25, 40.35, 45.35, 50.75],
  [10, 7.05, 9.45, 10.85, 38.25, 45.05, 51.95, 58.75, 65.85],
  [11, 7.05, 9.65, 11.05, 41.65, 48.55, 55.45, 62.35, 69.35],
  [13, 7.15, 10.05, 11.45, 42.55, 49.75, 56.85, 63.85, 70.95],
  [15, 7.25, 10.25, 11.65, 45.55, 52.95, 60.55, 68.15, 75.65],
  [17, 7.35, 10.45, 11.85, 48.95, 56.55, 64.05, 71.35, 79.35],
  [20, 7.45, 10.65, 12.05, 55.15, 64.35, 73.55, 82.75, 91.95],
  [25, 7.65, 11.05, 12.25, 64.55, 75.75, 85.45, 96.25, 106.85],
  [30, 7.75, 11.25, 12.45, 66.45, 76.05, 86.25, 97.15, 107.85],
];

// Preços em que alguma taxa muda de regra: o preço por margem é procurado trecho a trecho.
const QUEBRAS = [0.01, 4, 9, 12, 19, 49, 50, 79, 80, 100, 120, 150, 200, 500, 1e6];

const cent = (v) => Math.round(v * 100) / 100;
const pct = (valor, p) => (valor * (p || 0)) / 100;

/** Taxas da Shopee por item, sobre o preço que o comprador paga (sem frete). */
export function taxasShopee(preco, { conta = 'cnpj', mais450 = false, campanha = 0 } = {}) {
  const faixa = FAIXAS_SHOPEE.findLast((f) => cent(preco) >= f.min) || FAIXAS_SHOPEE[0];
  let fixa = faixa.fixa;
  let estimada = false;
  if (conta === 'cnpj' && preco < 9) fixa = preco / 2;
  if (conta === 'cpf' && preco < 12) {
    // A Shopee só publica dois exemplos, já com os R$ 3 do CPF: R$ 8 paga R$ 6 e R$ 10 paga R$ 6,50.
    // Tirando os R$ 3, a reta que passa pelos dois é 1 + preço/4.
    fixa = Math.min(1 + preco / 4, preco / 2);
    estimada = true;
  }
  const adicional = conta === 'cpf' && mais450 ? ADICIONAL_CPF : 0;
  const comissao = pct(preco, faixa.comissao);
  const extra = pct(preco, campanha);
  const linhas = [
    { nome: `Comissão ${faixa.comissao}%`, valor: comissao },
    { nome: `Taxa fixa por item${estimada ? ' (estimada)' : ''}`, valor: fixa },
  ];
  if (adicional) linhas.push({ nome: 'Adicional CPF', valor: adicional });
  if (extra) linhas.push({ nome: `Campanha de destaque ${String(campanha).replace('.', ',')}%`, valor: extra });
  return { faixa, linhas, total: comissao + fixa + adicional + extra };
}

/** Custo de envio do Mercado Livre. null = peso acima da tabela. */
export function freteMercadoLivre(preco, pesoKg) {
  const linha = FRETE_ML.find(([max]) => (pesoKg || 0) <= max);
  if (!linha) return null;
  const valor = linha[PRECOS_FRETE_ML.findLastIndex((min) => cent(preco) >= min) + 1];
  return preco < 19 ? Math.min(valor, preco / 2) : valor;
}

/** Taxas do canal escolhido para um preço final. */
export function taxasCanal(preco, canal) {
  if (canal.tipo === 'shopee') return taxasShopee(preco, canal);
  let linhas;
  if (canal.tipo === 'ml') {
    const frete = canal.freteManual ?? freteMercadoLivre(preco, canal.pesoKg) ?? 0;
    linhas = [
      { nome: `Comissão ${canal.comissao}%`, valor: pct(preco, canal.comissao) },
      { nome: 'Custo de envio', valor: frete },
    ];
  } else if (canal.tipo === 'tiktok') {
    const [comissao, tarifa] = cent(preco) < 50 ? [10, 4] : [6, 6];
    linhas = [
      { nome: `Comissão ${comissao}%${canal.novo ? ' (isenta)' : ''}`, valor: canal.novo ? 0 : pct(preco, comissao) },
      { nome: 'Tarifa por item', valor: tarifa },
      { nome: 'Programa de envio 6%', valor: Math.min(pct(preco, 6), 50) },
      { nome: 'Frete adicional', valor: canal.frete || 0 },
    ];
  } else {
    linhas = [
      { nome: `Taxa de pagamento ${String(canal.taxa || 0).replace('.', ',')}%`, valor: pct(preco, canal.taxa) },
      { nome: 'Envio por sua conta', valor: canal.freteGratis ? canal.frete || 0 : 0 },
    ];
  }
  linhas = linhas.filter((l) => l.valor > 0);
  return { linhas, total: linhas.reduce((s, l) => s + l.valor, 0) };
}

/** Custo para produzir uma peça. Material, energia e tempo são da mesa inteira. */
export function custoUnitario({ filamentos = [], kwhHora = 0, precoKwh = 0, horas = 0, pecas = 1, falha = 0, extras = [] }) {
  const n = Math.max(1, pecas || 1);
  const material = filamentos.reduce((s, f) => s + ((f.gramas || 0) / 1000) * (f.precoKg || 0), 0) / n;
  const energia = (kwhHora * precoKwh * horas) / n;
  const reserva = pct(material + energia, falha);
  const porCategoria = {};
  for (const e of extras) {
    const v = (e.qtd || 0) * (e.preco || 0);
    if (v) porCategoria[e.categoria] = (porCategoria[e.categoria] || 0) + v;
  }
  const extra = Object.values(porCategoria).reduce((s, v) => s + v, 0);
  return { material, energia, reserva, porCategoria, total: material + energia + reserva + extra };
}

/** Quanto o anúncio custa em cada pedido que veio dele. */
export function custoAnuncio(preco, ads) {
  if (ads?.modo === 'roas') return ads.roas > 0 ? preco / ads.roas : 0;
  if (ads?.modo === 'cpc') return ads.conversao > 0 ? ads.cpc / (ads.conversao / 100) : 0;
  return 0;
}

/** Conta completa de uma venda pelo preço final (o que o comprador paga). */
export function calcularVenda(preco, { custo, canal, imposto = 0, cupom, ads }) {
  const taxas = taxasCanal(preco, canal);
  const valorImposto = pct(preco, imposto);
  const valorCupom = cupom ? (cupom.tipo === 'fixo' ? cupom.valor || 0 : pct(preco, cupom.valor)) : 0;
  const lucro = preco - taxas.total - valorImposto - valorCupom - custo;
  const anuncio = custoAnuncio(preco, ads);
  const parcela = ads?.modo ? (ads.parcela ?? 100) / 100 : 0;
  const lucroMedio = lucro - anuncio * parcela;
  const margem = preco > 0 ? lucro / preco : 0;
  // Quanto dá para gastar de anúncio num pedido e ainda sobrar esse percentual do preço
  const meta = (sobra) => {
    const gasto = lucro - pct(preco, sobra);
    return { sobra, lucro: pct(preco, sobra), gasto: gasto > 0 ? gasto : null, roas: gasto > 0 ? preco / gasto : null };
  };
  return {
    preco, taxas, imposto: valorImposto, cupom: valorCupom, custo, lucro, margem,
    anuncio, lucroComAnuncio: lucro - anuncio, lucroMedio, margemMedia: preco > 0 ? lucroMedio / preco : 0,
    metasAnuncio: [meta(0), meta(15), meta(30)],
    cpcMaximo: ads?.modo === 'cpc' ? Math.max(0, lucro) * (ads.conversao / 100) : null,
  };
}

/** Peças que uma impressora faz por dia, com 20 horas úteis. Impressão mais longa conta como fração. */
export function producaoDiaria(horas, pecas) {
  return (horas <= 20 ? Math.floor(20 / horas) : 20 / horas) * pecas;
}

/** Orçamento de anúncio e lucro do dia em cada meta, para um número de vendas vindas do anúncio. */
export function orcamentoDiario(metas, vendas) {
  return metas.filter((m) => m.gasto !== null).map((m) => ({ sobra: m.sobra, orcamento: m.gasto * vendas, lucro: m.lucro * vendas }));
}

/** Menor preço final que entrega a margem pedida. null = impossível com essas taxas. */
export function precoPorMargem(margem, dados) {
  const folga = (p) => calcularVenda(p, dados).lucroMedio - pct(p, margem);
  for (let i = 0; i < QUEBRAS.length - 1; i++) {
    let lo = Math.round(QUEBRAS[i] * 100);
    let hi = Math.round(QUEBRAS[i + 1] * 100) - 1;
    if (folga(lo / 100) >= -1e-9) return lo / 100;
    if (folga(hi / 100) < 0) continue;
    while (hi - lo > 1) {
      const meio = (lo + hi) >> 1;
      if (folga(meio / 100) >= -1e-9) hi = meio; else lo = meio;
    }
    return hi / 100;
  }
  return null;
}

/** Preço cheio do anúncio para que, com o desconto, o comprador pague o preço final. */
export function precoAnunciado(precoFinal, desconto) {
  return desconto > 0 && desconto < 100 ? Math.ceil((precoFinal / (1 - desconto / 100)) * 100 - 1e-6) / 100 : precoFinal;
}

/** Na Shopee, subir um pouco de faixa pode render menos. Devolve o preço melhor, se houver. */
export function armadilhaDeFaixa(preco, dados) {
  if (dados.canal.tipo !== 'shopee') return null;
  const i = FAIXAS_SHOPEE.findLastIndex((f) => cent(preco) >= f.min);
  if (i < 1) return null;
  const melhor = FAIXAS_SHOPEE[i - 1].max;
  const ganho = calcularVenda(melhor, dados).lucro - calcularVenda(preco, dados).lucro;
  return ganho > 0.005 ? { preco: melhor, ganho } : null;
}
