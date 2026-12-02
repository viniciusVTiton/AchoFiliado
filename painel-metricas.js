/**
 * Seção Métricas: números do ML Afiliados (cliques, pedidos, ganhos) e os produtos vendidos.
 * O robô guarda a última leitura; "Atualizar agora" pede à extensão para ler de novo.
 */
const STATUS = {
  IN_REVIEW: ['Em revisão', 'warn'],
  APPROVED: ['Aprovada', 'ok'],
  PAID: ['Paga', 'ok'],
  REJECTED: ['Recusada', 'bad'],
  CANCELLED: ['Cancelada', 'bad'],
};
const brl = (n) => `R$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const int = (n) => Number(n || 0).toLocaleString('pt-BR');

export function initMetricas({ roboCall }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  let loaded = false;
  let busy = false;

  function trend(v) {
    if (v === null || v === undefined) return 'sem comparação';
    return `${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toLocaleString('pt-BR')}% vs. período anterior`;
  }

  function setStat(id, value, sub) {
    $(id).textContent = value;
    $(`${id}-sub`).textContent = sub;
  }

  function render({ data, label }) {
    setStat('mt-earn', brl(data.earnings), trend(data.variation?.earnings));
    setStat('mt-sales', brl(data.sales), `${brl(data.grossSales)} brutas · ${int(data.notEffective)} não efetivada(s)`);
    setStat('mt-orders', int(data.orders), `${int(data.units)} unidade(s) · ${int(data.buyers)} comprador(es)`);
    setStat('mt-clicks', int(data.clicks), trend(data.variation?.clicks));
    const by = data.earningsBy ?? {};
    $('mt-split').textContent = `Parceria do Mercado Livre ${brl(by.marketplace)} · parceria do vendedor ${brl(by.seller)} · marcas ${brl(by.brand)}`;
    const when = data.fetchedAt ? new Date(data.fetchedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
    $('mt-updated').textContent = `${label} · lido às ${when}`;

    const items = data.items ?? [];
    const more = data.totalItems > items.length ? ` (mostrando ${items.length} de ${data.totalItems})` : '';
    $('mt-items-title').textContent = `Produtos vendidos — ${int(data.totalItems)} venda(s)${more}`;
    if (!items.length) {
      $('mt-items').replaceChildren(el('div', { className: 'empty' }, el('b', { textContent: 'Nenhuma venda no período' }), 'Quando alguém comprar pelo seu link, a venda aparece aqui.'));
      return;
    }
    const rows = items.map((it) => {
      const [st, cls] = STATUS[it.status] ?? [it.status || '—', ''];
      const img = el('img', { src: it.image || '', alt: '', loading: 'lazy' });
      const name = it.link ? el('a', { href: it.link, target: '_blank', rel: 'noopener', textContent: it.title }) : el('span', { textContent: it.title });
      return el('tr', {},
        el('td', { className: 'mt-prod' }, img, el('div', {}, name, el('small', { textContent: `${it.date} · ${it.store}${it.category ? ` · ${it.category}` : ''}` }))),
        el('td', {}, brl(it.value), el('small', { textContent: `${it.units} un.` })),
        el('td', {}, el('b', { textContent: brl(it.commission) }), el('small', { textContent: `${it.type === 'DIRECT' ? 'direta' : 'indireta'} · ${String(it.percent).replace('.', ',')}%` })),
        el('td', {}, el('span', { className: `mt-st ${cls}`, textContent: st })));
    });
    $('mt-items').replaceChildren(el('table', { className: 'mt-table' },
      el('thead', {}, el('tr', {}, el('th', { textContent: 'Produto' }), el('th', { textContent: 'Venda' }), el('th', { textContent: 'Seu ganho' }), el('th', { textContent: 'Situação' }))),
      el('tbody', {}, ...rows)));
  }

  async function load(refresh = false) {
    if (busy) return;
    busy = true;
    const period = $('mt-period').value;
    $('mt-refresh').disabled = true;
    $('mt-msg').hidden = false;
    $('mt-msg').textContent = refresh ? 'Lendo a página de Métricas do Mercado Livre no Chrome do robô (uns 20 segundos)…' : 'Carregando…';
    try {
      const r = await roboCall(`/api/metrics/ml?period=${period}${refresh ? '&refresh=1' : ''}`);
      render(r);
      loaded = true;
      $('mt-msg').hidden = true;
    } catch (e) {
      $('mt-msg').textContent = `Não consegui ler as métricas: ${e.message}`;
    } finally {
      busy = false;
      $('mt-refresh').disabled = false;
    }
  }

  $('mt-period').addEventListener('change', () => load(false));
  $('mt-refresh').addEventListener('click', () => load(true));

  return {
    onView(view) {
      if (view === 'metricas' && !loaded) load(false);
    },
    refresh: () => loaded && load(false),
  };
}
