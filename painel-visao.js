/**
 * Seção Visão geral: números de hoje, situação do robô e últimas ações.
 * Lê do robô local (roboCall) e atualiza sozinha enquanto a seção está aberta.
 */
const TYPE = {
  sent: ['✅', 'Enviada'],
  skipped: ['⏭️', 'Pulada'],
  error: ['⚠️', 'Erro'],
  info: ['ℹ️', 'Aviso'],
};

function when(iso) {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return today ? hora : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`;
}

function firstLine(text) {
  const line = String(text ?? '').split('\n').map((l) => l.replace(/[*_~`]/g, '').trim()).find(Boolean) ?? '';
  return line.length > 90 ? line.slice(0, 89) + '…' : line;
}

export function initVisao({ roboCall }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids);
    return node;
  };
  const section = () => document.querySelector('[data-section="visao"]');
  let busy = false;

  function setStat(id, value, sub) {
    $(id).textContent = value;
    $(id + '-sub').textContent = sub;
  }

  function row(title, sub, ok) {
    const mark = ok === undefined ? '' : ok ? '🟢 ' : '🔴 ';
    return el('div', { className: 'row' }, el('div', {}, mark + title, el('small', { textContent: sub })));
  }

  function render({ wa, rules, conn }) {
    const today = wa.today ?? {};
    const names = new Map((wa.groups ?? []).map((g) => [g.id, g.name]));
    const active = rules.filter((r) => r.enabled);
    const sources = new Set(active.flatMap((r) => r.sources ?? []));
    const targets = new Set(active.flatMap((r) => r.targets ?? []));

    setStat('vg-sent', String(today.sent ?? 0), `${today.received ?? 0} mensagens recebidas das origens`);
    setStat('vg-skipped', String(today.skipped ?? 0), today.error ? `${today.error} erro(s) hoje` : 'pelos filtros das regras');
    setStat('vg-sources', String(sources.size), `${active.length} de ${rules.length} regra(s) ligada(s)`);
    setStat('vg-targets', String(targets.size), [...targets].map((id) => names.get(id)).filter(Boolean).slice(0, 2).join(', ') || 'nenhum ainda');

    // Situação
    const status = $('vg-status');
    const waOk = wa.status === 'connected';
    const waText = {
      connected: 'Conectado',
      reconnecting: 'Reconectando…',
      qr: 'Esperando ler o QR code (página Conexões)',
      starting: 'Ligando…',
      error: wa.error || 'Com erro',
    }[wa.status] ?? wa.status;
    const mlOk = Boolean(conn?.mercadolivre?.online);
    status.replaceChildren(
      row('WhatsApp', waText + (wa.queue ? ` · ${wa.queue} na fila de envio` : ''), waOk),
      row('Extensão do Mercado Livre', mlOk ? 'Ligada no Chrome' : 'Desligada: abra o Chrome com a extensão para gerar os links do ML', mlOk),
      row('Espelhamento', active.length ? `${active.length} regra(s) ligada(s)` : 'Nenhuma regra ligada', active.length > 0),
    );

    // Por grupo
    const by = Object.entries(today.byGroup ?? {}).sort((a, b) => b[1] - a[1]);
    $('vg-bygroup').replaceChildren(
      ...(by.length
        ? by.map(([g, n]) => el('div', { className: 'row' }, el('div', { textContent: g }), el('b', { textContent: String(n) })))
        : [el('p', { className: 'muted', textContent: 'Nenhuma ainda.' })]),
    );

    // Atividade (sem as mensagens recebidas, que são muitas)
    const items = (wa.activity ?? []).filter((a) => a.type in TYPE).slice(0, 15);
    $('vg-activity').replaceChildren(
      ...(items.length
        ? items.map((a) => {
            const [ico, label] = TYPE[a.type];
            const detail = a.type === 'sent' ? firstLine(a.text) : a.text;
            return el('div', { className: 'row' },
              el('div', {}, `${ico} ${label}${a.group ? ' · ' + a.group : ''}`, el('small', { textContent: firstLine(detail) })),
              el('small', { className: 'muted', textContent: when(a.at) }));
          })
        : [el('div', { className: 'empty' }, el('b', { textContent: 'Nada por aqui ainda' }), 'Quando o robô começar a postar, as últimas ações aparecem aqui.')]),
    );

    $('vg-updated').textContent = 'Atualizado ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    const msg = $('vg-msg');
    try {
      const [wa, rules, conn] = await Promise.all([
        roboCall('/api/whatsapp/status'),
        roboCall('/api/mirror/rules').then((r) => r.rules ?? []),
        roboCall('/api/connections').catch(() => null),
      ]);
      msg.hidden = true;
      render({ wa, rules, conn });
    } catch (err) {
      msg.hidden = false;
      msg.textContent = err.message === 'Conecte o robô primeiro.'
        ? 'Conecte o robô na página Conexões para ver os números.'
        : 'Não consegui falar com o robô: ' + err.message;
    } finally {
      busy = false;
    }
  }

  setInterval(() => { if (section() && !section().hidden && !document.hidden) refresh(); }, 15000);

  return {
    refresh,
    onView(view) { if (view === 'visao') refresh(); },
  };
}
