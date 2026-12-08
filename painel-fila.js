/**
 * Fila de envio (página própria, das regras de Espelhamento): o que vai sair em cada grupo, na ordem de prioridade.
 * Você pode enviar uma oferta antes da hora ou tirar da fila.
 */
const brl = (n) => `R$ ${Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function ago(ms) {
  const min = Math.max(0, Math.round((Date.now() - ms) / 60000));
  return min < 60 ? `há ${min} min` : `há ${Math.floor(min / 60)} h ${min % 60} min`;
}

function until(ms) {
  const min = Math.ceil((ms - Date.now()) / 60000);
  if (min <= 0) return 'agora';
  return min < 60 ? `em ${min} min` : `em ${Math.floor(min / 60)} h ${min % 60} min`;
}

export function initFila({ roboCall }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
    return node;
  };
  let visible = false;
  let timer = null;
  let busy = false;

  const msg = (text, isError = false) => {
    $('fila-msg').textContent = text;
    $('fila-msg').hidden = !text;
    $('fila-msg').style.color = isError ? '#f87171' : '';
  };

  async function act(fn, okText) {
    if (busy) return;
    busy = true;
    try {
      const r = await fn();
      msg(r?.sent === false ? `Não saiu: ${r.reason}` : okText, r?.sent === false);
    } catch (e) {
      msg(e.message, true);
    } finally {
      busy = false;
      load();
    }
  }

  function itemRow(q, it, pos) {
    const price = it.price ? brl(it.price) : it.priceText || '—';
    const old = it.oldPrice ? el('s', { className: 'muted', textContent: brl(it.oldPrice) }) : null;
    return el('li', { className: 'fila-item' },
      el('span', { className: 'fila-pos', textContent: String(pos) }),
      it.image ? el('img', { src: it.image, alt: '', loading: 'lazy' }) : el('span', { className: 'fila-noimg' }),
      el('div', { className: 'fila-main' },
        el('b', { textContent: it.title || '(sem título)' }),
        el('div', { className: 'fila-price' }, old, el('strong', { textContent: price }), it.discount ? el('span', { className: 'fila-off', textContent: `-${it.discount}%` }) : null,
          it.coupon ? el('span', { className: 'fila-cupom', textContent: `🏷️ ${it.coupon}${it.couponInfo ? ' · ' + it.couponInfo : ''}` }) : null),
        el('small', { className: 'muted', textContent: `${it.category || 'sem tipo'} · de ${it.source} · chegou ${ago(it.at)}` }),
        el('small', { className: 'fila-why', textContent: `Prioridade ${it.score}: ${it.reasons.join(' · ') || 'sem destaque'}` }),
      ),
      el('div', { className: 'btn-row fila-btns' },
        el('button', { className: 'btn btn-sm btn-primary', type: 'button', textContent: 'Enviar agora', onclick: () => act(() => roboCall('/api/mirror/queue/send', { method: 'POST', body: { ruleId: q.ruleId, id: it.id } }), 'Enviada.') }),
        el('button', { className: 'btn btn-sm btn-ghost', type: 'button', textContent: 'Tirar', onclick: () => act(() => roboCall('/api/mirror/queue/remove', { method: 'POST', body: { id: it.id } }), 'Tirada da fila.') }),
      ),
    );
  }

  function queueCard(q) {
    const next = !q.enabled
      ? 'fila desligada nesta regra'
      : !q.items.length
        ? 'fila vazia'
        : !q.inSchedule
          ? 'fora do horário da regra'
          : `próxima ${until(q.nextAt)}`;
    return el('div', { className: 'card fila-card' },
      el('div', { className: 'fila-head' },
        el('div', {},
          el('h3', { textContent: `${q.name || 'Regra sem nome'} → ${q.targets.join(', ')}` }),
          el('p', { className: 'muted small', textContent: `1 oferta a cada ${q.everyMinutes} min · ${q.items.length} na fila · ${next}${q.lastSentAt ? ` · última ${ago(q.lastSentAt)}` : ''} · ofertas vencem em ${q.maxAgeHours} h` }),
        ),
        q.items.length ? el('button', { className: 'btn btn-sm btn-ghost', type: 'button', textContent: 'Enviar a próxima agora', onclick: () => act(() => roboCall('/api/mirror/queue/send', { method: 'POST', body: { ruleId: q.ruleId } }), 'Enviada a melhor da fila.') }) : null,
      ),
      q.items.length
        ? el('ol', { className: 'fila-list' }, ...q.items.map((it, i) => itemRow(q, it, i + 1)))
        : el('p', { className: 'muted', textContent: 'As ofertas que chegarem nos grupos de origem aparecem aqui, na ordem em que vão sair.' }),
    );
  }

  async function load() {
    try {
      const { queues } = await roboCall('/api/mirror/queue');
      if ($('fila-msg').textContent.startsWith('Não foi possível ler')) msg('');
      $('fila-empty').hidden = queues.length > 0;
      $('fila-list').replaceChildren(...queues.map(queueCard));
    } catch (e) {
      msg(`Não foi possível ler a fila: ${e.message}`, true);
    }
  }

  return {
    onView(view) {
      visible = view === 'fila';
      clearInterval(timer);
      if (!visible) return;
      load();
      timer = setInterval(() => !busy && load(), 20000);
    },
    refresh: () => visible && load(),
  };
}
