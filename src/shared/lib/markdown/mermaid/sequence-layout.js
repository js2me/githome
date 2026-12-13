// Runs in the sandbox. Keep Mermaid's original SVG for unsupported notation.
globalThis.layoutSequence = async (mermaid, source, dark) => {
  const { db } = await mermaid.mermaidAPI.getDiagramFromText(source);
  const actors = [...db.getActors().values()];
  const messages = db.getMessages();
  const { SOLID, DOTTED, OPT_START, OPT_END } = db.LINETYPE;
  if (
    actors.length < 2 ||
    actors.length > 10 ||
    !messages.length ||
    messages.length > 200 ||
    db.hasAtLeastOneBox() ||
    db.getCreatedActors().size ||
    db.getDestroyedActors().size ||
    db.getDiagramTitle() ||
    actors.some(
      (a) => a.type !== 'participant' || Object.keys(a.links).length,
    ) ||
    messages.some(
      (m) =>
        ![SOLID, DOTTED, OPT_START, OPT_END].includes(m.type) ||
        m.centralConnection ||
        (m.from === m.to && m.type === DOTTED),
    )
  )
    return;

  return drawSequence(actors, messages, db.LINETYPE, dark);
};

function drawSequence(actors, messages, { DOTTED, OPT_START, OPT_END }, dark) {
  const surface = dark ? '#202225' : '#f8fafc';
  const ink = dark ? '#ebeff5' : '#202935';
  const muted = dark ? '#aab8ca' : '#52647a';
  const accent = dark ? '#75daca' : '#087669';
  const panel = dark ? '#2c3036' : '#ffffff';
  const border = dark ? '#49505b' : '#cbd5e1';
  const lane = 262;
  const width = lane * actors.length;
  const centers = new Map(actors.map((a, i) => [a.name, lane * (i + 0.5)]));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('font-family', 'Arial, sans-serif');
  const draw = (tag, attrs) => {
    const el = document.createElementNS(svg.namespaceURI, tag);
    for (const [key, value] of Object.entries(attrs))
      el.setAttribute(key, value);
    svg.append(el);
    return el;
  };
  const wrap = createLabelWrapper();
  function label(lines, x, y, fill, weight = 400, background = panel) {
    lines.forEach((line, i) => {
      draw('text', {
        x,
        y: y + i * 19 + 14,
        fill,
        'font-size': 15,
        'font-weight': weight,
        'text-anchor': 'middle',
        'paint-order': 'stroke',
        stroke: background,
        'stroke-width': 4,
        'stroke-linejoin': 'round',
      }).textContent = line;
    });
  }
  const headings = actors.map((a) => wrap(a.description, lane - 46, 600));
  const height = Math.max(...headings.map((h) => h.length)) * 19 + 26;
  const guides = actors.map((actor, i) => {
    const x = centers.get(actor.name);
    draw('rect', {
      x: x - lane / 2 + 10,
      y: 8,
      width: lane - 20,
      height,
      rx: 10,
      fill: panel,
      stroke: border,
    });
    label(headings[i], x, 8 + (height - headings[i].length * 19) / 2, ink, 600);
    return draw('line', {
      x1: x,
      x2: x,
      y1: height + 8,
      stroke: border,
      'stroke-dasharray': '4 6',
    });
  });
  let y = height + 24;
  const tinted = dark ? '#252d2f' : '#eaf2f4';
  let condition;
  for (const { type, from, to, message } of messages) {
    if (type === OPT_START) {
      if (condition) return;
      y += 6;
      condition = draw('rect', {
        class: 'condition',
        x: 6,
        y,
        width: width - 12,
        rx: 10,
        fill: accent,
        'fill-opacity': 0.06,
      });
      const lines = wrap(message ? `opt · ${message}` : 'opt', width - 48, 600);
      label(lines, width / 2, y + 10, accent, 600, tinted);
      y += lines.length * 19 + 20;
      continue;
    }
    if (type === OPT_END) {
      condition.setAttribute('height', y - Number(condition.getAttribute('y')));
      condition = null;
      y += 12;
      continue;
    }
    const x = centers.get(from);
    const end = centers.get(to);
    if (x === undefined || end === undefined) return;
    drawMessage(x, end, type, message);
  }

  function drawMessage(x, end, type, message) {
    const color = type === DOTTED ? muted : accent;
    if (x === end) {
      const lines = wrap(message, lane - 50);
      const h = lines.length * 19 + 18;
      draw('rect', {
        class: 'local-action',
        x: x - lane / 2 + 12,
        y: y + 5,
        width: lane - 24,
        height: h,
        rx: 9,
        fill: panel,
        stroke: border,
      });
      label(lines, x, y + 14, ink);
      y += h + 16;
      return;
    }
    const direction = Math.sign(end - x);
    const lines = wrap(message, Math.abs(end - x) - 26);
    y += 8;
    label(lines, (x + end) / 2, y, ink, 400, condition ? tinted : surface);
    y += lines.length * 19 + 9;
    draw('line', {
      class: 'connection',
      x1: x,
      x2: end - direction * 10,
      y1: y,
      y2: y,
      stroke: color,
      'stroke-width': 1.8,
      'stroke-dasharray': type === DOTTED ? '5 5' : 'none',
    });
    draw('circle', { cx: x, cy: y, r: 4, fill: color });
    draw('path', {
      d: `M${end} ${y} l${-direction * 11} -5 v10 Z`,
      fill: color,
    });
    y += 20;
  }
  for (const guide of guides) guide.setAttribute('y2', y);
  svg.setAttribute('viewBox', `0 0 ${width} ${y + 4}`);
  return { svg: new XMLSerializer().serializeToString(svg), width };
}

function createLabelWrapper() {
  const ctx = document.createElement('canvas').getContext('2d');
  return function wrap(text, max, weight = 400) {
    if (/[<>&]|#\d+;/.test(text)) throw new Error('Use Mermaid formatting');
    ctx.font = `${weight} 15px Arial, sans-serif`;
    const lines = [''];
    for (const word of text.split(/\s+/)) {
      if (ctx.measureText(word).width > max) throw new Error('Long label');
      const line = `${lines.at(-1)} ${word}`.trim();
      if (ctx.measureText(line).width > max) lines.push(word);
      else lines[lines.length - 1] = line;
    }
    return lines;
  };
}
