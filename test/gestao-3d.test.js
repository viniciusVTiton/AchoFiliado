import test from 'node:test';
import assert from 'node:assert/strict';
import {
  taxasShopee, freteMercadoLivre, taxasCanal, custoUnitario, calcularVenda,
  precoPorMargem, precoAnunciado, armadilhaDeFaixa, producaoDiaria, orcamentoDiario,
} from '../gestao-3d/calculo.js';

const perto = (a, b, tol = 0.006) => assert.ok(Math.abs(a - b) <= tol, `${a} deveria ser ${b}`);
const shopee = { tipo: 'shopee', conta: 'cnpj' };

test('Shopee: exemplo oficial, item de R$ 500 deixa R$ 404', () => {
  perto(500 - taxasShopee(500).total, 404);
});

test('Shopee: limites das faixas', () => {
  perto(taxasShopee(79.99).total, 79.99 * 0.2 + 4.5);
  perto(taxasShopee(80).total, 27.2);
  perto(taxasShopee(99.99).total, 99.99 * 0.14 + 16);
  perto(taxasShopee(100).total, 34);
  perto(taxasShopee(200).total, 54);
});

test('Shopee: itens baratos, CPF e campanha', () => {
  perto(taxasShopee(8).total, 1.6 + 4);
  perto(taxasShopee(9).total, 1.8 + 4.5);
  const cpf = { conta: 'cpf', mais450: true };
  perto(taxasShopee(8, cpf).total, 1.6 + 6); // exemplos da própria Shopee
  perto(taxasShopee(10, cpf).total, 2 + 6.5);
  perto(taxasShopee(50, cpf).total, 10 + 4.5 + 3);
  perto(taxasShopee(50, { conta: 'cpf' }).total, 14.5);
  perto(taxasShopee(50, { campanha: 2.5 }).total, 15.75);
});

test('Mercado Livre: frete por peso e preço, teto abaixo de R$ 19', () => {
  assert.equal(freteMercadoLivre(89.9, 0.3), 12.95);
  assert.equal(freteMercadoLivre(78.99, 0.31), 8.25);
  assert.equal(freteMercadoLivre(10, 0.2), 5);
  assert.equal(freteMercadoLivre(250, 30), 107.85);
  assert.equal(freteMercadoLivre(50, 31), null);
});

test('TikTok Shop: faixas, programa de envio e vendedor novo', () => {
  perto(taxasCanal(40, { tipo: 'tiktok' }).total, 4 + 4 + 2.4);
  perto(taxasCanal(100, { tipo: 'tiktok' }).total, 6 + 6 + 6);
  perto(taxasCanal(100, { tipo: 'tiktok', novo: true }).total, 12);
  perto(taxasCanal(1000, { tipo: 'tiktok' }).total, 60 + 6 + 50);
});

// Mesmo caso digitado na calculadora da STLFlix em 17/12/2026.
const caso = {
  filamentos: [{ gramas: 200, precoKg: 100 }], kwhHora: 0.09, precoKwh: 0.751, horas: 10, pecas: 12, falha: 210,
  extras: [{ qtd: 1, preco: 5, categoria: 'Mão de obra' }, { qtd: 1, preco: 2, categoria: 'Embalagem' }],
};

test('mesmos números da STLFlix', () => {
  const c = custoUnitario(caso);
  perto(c.material, 1.67); perto(c.energia, 0.06); perto(c.reserva, 3.62); perto(c.total, 12.34);
  const v = calcularVenda(77, { custo: c.total, canal: shopee, imposto: 6 });
  perto(v.taxas.total, 19.9); perto(v.lucro, 40.14); perto(v.margem, 0.521, 0.0005);
  const p = precoPorMargem(40, { custo: c.total, canal: { tipo: 'direta', taxa: 1.99 }, imposto: 6 });
  perto(p, 23.73, 0.011);
});

test('preço por margem é o menor que atinge a margem, em todos os canais', () => {
  const canais = [shopee, { tipo: 'shopee', conta: 'cpf', mais450: true }, { tipo: 'ml', comissao: 14, pesoKg: 0.5 }, { tipo: 'tiktok' }, { tipo: 'direta', taxa: 3 }];
  for (const canal of canais) for (const custo of [1, 3, 12, 25, 40, 60, 150]) for (const margem of [0, 15, 30]) {
    const d = { custo, canal, imposto: 6 };
    const p = precoPorMargem(margem, d);
    assert.ok(calcularVenda(p, d).margem >= margem / 100 - 1e-9);
    for (let q = Math.max(0.01, p - 60); q < p - 0.005; q += 0.01) {
      assert.ok(calcularVenda(q, d).margem < margem / 100 + 1e-9, `${canal.tipo} custo ${custo}: ${q} já bastava, deu ${p}`);
    }
  }
  assert.equal(precoPorMargem(90, { custo: 10, canal: shopee }), null);
});

test('anúncios: ROAS e CPC dão o mesmo lucro quando o custo por pedido é igual', () => {
  const d = { custo: 12, canal: shopee };
  const porRoas = calcularVenda(60, { ...d, ads: { modo: 'roas', roas: 6 } });
  const porCpc = calcularVenda(60, { ...d, ads: { modo: 'cpc', cpc: 0.5, conversao: 5 } });
  perto(porRoas.lucro, 31.5); perto(porRoas.anuncio, 10); perto(porCpc.anuncio, 10);
  perto(porRoas.lucroComAnuncio, 21.5); perto(porCpc.cpcMaximo, 1.575);
  perto(calcularVenda(60, { ...d, ads: { modo: 'roas', roas: porRoas.metasAnuncio[0].roas } }).lucroComAnuncio, 0);
  perto(calcularVenda(60, { ...d, ads: { modo: 'roas', roas: porRoas.metasAnuncio[1].roas } }).margemMedia, 0.15);
  perto(calcularVenda(60, { ...d, ads: { modo: 'roas', roas: 6, parcela: 40 } }).lucroMedio, 27.5);
});

test('metas de anúncio em reais por produto', () => {
  // R$ 50 na Shopee CNPJ com custo de R$ 22: sobram R$ 13,50 (27%) sem anúncio
  const [empata, ideal, excelente] = calcularVenda(50, { custo: 22, canal: shopee }).metasAnuncio;
  perto(empata.gasto, 13.5); perto(empata.lucro, 0); perto(empata.roas, 3.704);
  perto(ideal.gasto, 6); perto(ideal.lucro, 7.5); perto(ideal.roas, 8.333);
  assert.equal(excelente.gasto, null); perto(excelente.lucro, 15);
});

test('orçamento de anúncio por dia e produção da impressora', () => {
  const dia = orcamentoDiario(calcularVenda(50, { custo: 22, canal: shopee }).metasAnuncio, 5);
  assert.deepEqual(dia.map((m) => m.sobra), [0, 15]); // 30% não é possível nesse preço
  perto(dia[0].orcamento, 67.5); perto(dia[0].lucro, 0);
  perto(dia[1].orcamento, 30); perto(dia[1].lucro, 37.5);
  assert.equal(producaoDiaria(3, 1), 6);
  assert.equal(producaoDiaria(10, 12), 24);
  assert.equal(producaoDiaria(40, 1), 0.5);
});

test('promoção, cupom e armadilha de faixa', () => {
  perto(precoAnunciado(70, 10), 77.78);
  assert.equal(precoAnunciado(90, 10), 100);
  perto(calcularVenda(50, { custo: 10, canal: shopee, cupom: { tipo: 'pct', valor: 10 } }).cupom, 5);
  const d = { custo: 10, canal: shopee };
  assert.equal(armadilhaDeFaixa(85, d).preco, 79.99);
  assert.equal(armadilhaDeFaixa(90, d), null);
  assert.equal(armadilhaDeFaixa(70, d), null);
});
