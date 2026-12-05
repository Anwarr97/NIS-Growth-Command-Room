/* The tree. NIS in the middle; everything else blooms out of it.

   Three depths: tracks, then one track's initiatives, then one initiative's pipeline.
   Opening anything is an animation, not a swap — the centre settles first, the wires draw
   outward, then the titles arrive one after another. Going back collapses the same way.

   Every title can be edited where it sits, and anything the plan no longer needs can be
   removed from the node itself rather than from a form somewhere else. */

const NST = 'http://www.w3.org/2000/svg';
const sv = (t, a = {}, p) => { const e = document.createElementNS(NST, t);
  for (const k in a) e.setAttribute(k, a[k]); p && p.appendChild(e); return e; };

let PATH = [];
let LASTSIG = '\u0000';                       // what was on screen last, so we only replay the
                                        // entrance when the level actually changed

function drawTree(root, data, api) {
  const W = root.clientWidth || 1200, H = root.clientHeight || 700;
  const cx = W / 2, cy = H / 2 + (W < 700 ? 0 : 6);
  const R = Math.min(W * 0.40, H * 0.40);

  const level = PATH.length;
  const track = PATH[0] || null;
  const item = PATH[1] ? window.ALLREF.find(d => d.id === PATH[1]) : null;
  const sig = PATH.join('>');
  const fresh = sig !== LASTSIG;        // a redraw after an edit must not re-animate
  LASTSIG = sig;

  root.innerHTML = `<div class="tree${fresh ? ' bloom' : ''}">
    <svg class="wires"></svg><div class="nodes"></div></div>`;
  const svg = root.querySelector('.wires');
  const layer = root.querySelector('.nodes');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  const live = d => !api.isRemoved(d);

  /* ---- what sits on the ring at this depth ---- */
  let ring = [], centre;
  if (level === 0) {
    centre = { kind: 'root' };
    ring = window.TRACKS.filter(t => data.some(d => d.track === t && live(d))).map(t => {
      const mine = data.filter(d => d.track === t && live(d));
      return { kind: 'track', key: t, title: t,
        meta: `${mine.length} initiative${mine.length > 1 ? 's' : ''}`,
        pct: mine.reduce((s, d) => s + d.progress, 0) / mine.length,
        late: mine.filter(api.isLate).length, dot: mine.some(d => d.weight >= 4),
        tone: window.TRACKS.indexOf(t) };
    });
  } else if (level === 1) {
    const mine = data.filter(d => d.track === track && live(d));
    centre = { kind: 'track', title: track,
      meta: `${mine.length} initiatives · ${Math.round(mine.reduce((s, d) => s + d.progress, 0) / (mine.length || 1))}% complete`,
      tone: window.TRACKS.indexOf(track) };
    ring = mine
      .sort((a, b) => ['Q1', 'Q2', 'Q3', 'Q4'].indexOf(a.timeline) - ['Q1', 'Q2', 'Q3', 'Q4'].indexOf(b.timeline))
      .map(d => ({ kind: 'item', key: d.id, title: d.initiative, field: 'initiative',
        meta: `${d.timeline} · ${d.owner}`, pct: d.progress, late: api.isLate(d),
        hi: d.weight >= 4, tone: window.TRACKS.indexOf(d.track), d, removable: true }));
  } else {
    const d = item;
    centre = { kind: 'item', title: d.initiative, field: 'initiative',
      meta: `${d.track} · ${d.owner} · ${d.timeline}`, tone: window.TRACKS.indexOf(d.track), d };
    const deps = (d.depends_on || []).map(l => ({ ...window.ALLREF.find(x => x.id === l.id), why: l.why }))
      .filter(x => x.id && live(x));
    ring = [
      { kind: 'leaf', label: 'Owner', title: d.owner, meta: d.status, field: 'owner', d },
      { kind: 'leaf', label: 'Next step', title: d.next_step || '—', field: 'next_step', d,
        meta: 'the one thing that moves it' },
      { kind: 'leaf', label: 'Deadline', title: d.deadline, field: 'deadline', d,
        meta: api.isLate(d) ? `${-api.daysTo(d)} days late` : `in ${api.daysTo(d)} days`, late: api.isLate(d) },
      { kind: 'leaf', label: 'Progress', title: d.progress + '%', field: 'progress', d,
        meta: `weight ${d.weight.toFixed(1)}`, pct: d.progress },
      { kind: 'leaf', label: 'Goal', title: d.goal, field: 'goal', d, meta: '' },
      { kind: 'leaf', label: 'KPI', title: d.kpi, field: 'kpi', d, meta: '' },
      ...deps.map(x => ({ kind: 'dep', key: x.id, label: 'Must happen first', title: x.initiative,
        meta: x.why, late: x.progress < 100, pct: x.progress })),
    ];
  }

  /* ---- the ring ---- */
  const n = ring.length;
  const start = -Math.PI / 2;
  ring.forEach((o, i) => {
    const ang = start + (i / n) * Math.PI * 2;
    const rx = R * (W < 700 ? 1.0 : 1.12), ry = R * 0.92;
    const x = cx + rx * Math.cos(ang), y = cy + ry * Math.sin(ang);
    const col = o.tone != null ? `var(--t${(o.tone % 7) + 1})` : 'var(--wire)';
    const stroke = o.late ? 'var(--late)' : col;
    const delay = fresh ? 0.26 + i * 0.045 : 0;

    const wire = sv('path', { d: `M${cx} ${cy}L${x} ${y}`, stroke,
      'stroke-width': 1.4, opacity: o.late ? .7 : .45, class: 'wire' }, svg);
    if (fresh) {
      const len = Math.hypot(x - cx, y - cy);
      wire.style.strokeDasharray = len; wire.style.strokeDashoffset = len;
      wire.style.animation = `draw .5s cubic-bezier(.3,.9,.3,1) ${delay - 0.14}s both`;
    }
    const dot = sv('circle', { cx: x, cy: y, r: o.hi || o.dot ? 4.2 : 3.2,
      fill: o.late ? 'var(--late)' : (o.hi || o.dot) ? 'var(--prio)' : col, class: 'wdot' }, svg);
    if (o.hi || o.dot || o.late) dot.setAttribute('filter', 'url(#gl)');
    if (fresh) dot.style.animation = `pin .4s cubic-bezier(.2,1.5,.4,1) ${delay}s both`;

    const el = document.createElement(o.kind === 'leaf' && !o.field ? 'div' : 'button');
    el.className = `tn ${o.kind}` + (o.late ? ' late' : '') + (o.hi ? ' hi' : '')
      + (o.field ? ' editable' : '');
    const right = Math.cos(ang) > 0.08, below = Math.abs(Math.cos(ang)) <= 0.08;
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.setProperty('--c', col);
    el.dataset.side = below ? 'c' : right ? 'r' : 'l';
    if (fresh) el.style.animationDelay = delay + 's';
    el.innerHTML =
      (o.label ? `<i>${api.esc(o.label)}</i>` : '') +
      `<b>${api.esc(o.title)}</b>` +
      (o.meta ? `<span>${api.esc(o.meta)}</span>` : '') +
      (o.pct != null ? `<u><s style="width:${o.pct}%"></s></u>` : '') +
      (o.removable ? `<em class="trash" title="Remove from the plan">✕</em>` : '');
    layer.appendChild(el);

    const trash = el.querySelector('.trash');
    if (trash) trash.onclick = e => { e.stopPropagation(); api.askRemove(o.d); };

    if (o.kind === 'track') el.onclick = () => { PATH = [o.key]; api.redraw(); };
    if (o.kind === 'item') el.onclick = () => { PATH = [o.d.track, o.key]; api.redraw(); };
    if (o.kind === 'dep') el.onclick = () => {
      const x2 = window.ALLREF.find(z => z.id === o.key);
      PATH = [x2.track, x2.id]; api.redraw();
    };
    // a double-click edits an initiative's own title without leaving the ring
    if (o.kind === 'item' && o.field) el.ondblclick = e => { e.stopPropagation(); editLeaf(el, o.d, o, api); };
    if (o.kind === 'leaf' && o.field) el.onclick = () => editLeaf(el, o.d, o, api);
  });

  /* glow for the live dots */
  const defs = sv('defs', {}, svg);
  const f = sv('filter', { id: 'gl', x: '-180%', y: '-180%', width: '460%', height: '460%' }, defs);
  sv('feGaussianBlur', { stdDeviation: 3.4, result: 'b' }, f);
  const m = sv('feMerge', {}, f);
  sv('feMergeNode', { in: 'b' }, m); sv('feMergeNode', { in: 'SourceGraphic' }, m);

  /* ---- the centre ---- */
  const hub = document.createElement('button');
  hub.className = 'hub ' + centre.kind;
  hub.style.left = cx + 'px'; hub.style.top = cy + 'px';
  if (centre.tone != null) hub.style.setProperty('--c', `var(--t${(centre.tone % 7) + 1})`);
  hub.innerHTML = centre.kind === 'root'
    ? `<span class="halo"></span><img src="nis-logo.png" alt="NIS"><span class="cap2">Growth plan</span>`
    : `<span class="halo"></span><span class="disc"><b>${api.esc(centre.title)}</b></span>
       <span class="meta">${api.esc(centre.meta)}</span>
       <em>${level === 1 ? 'back to all tracks' : 'back to the track'}</em>`;
  hub.onclick = () => { PATH = PATH.slice(0, -1); api.redraw(); };
  if (centre.kind === 'root') hub.onclick = () => api.go('dash');
  if (centre.kind === 'item') hub.ondblclick = e => { e.stopPropagation(); editLeaf(hub, item, centre, api); };
  layer.appendChild(hub);
  fitHub(hub);

  const trail = document.createElement('div');
  trail.className = 'trail';
  trail.innerHTML = level === 0
    ? 'Click a track to open it · click NIS for the dashboard'
    : level === 1 ? 'Click an initiative to open it · ✕ removes it · double-click renames it'
    : `Click any branch to edit it · <button id="tEdit">open the full record</button>`;
  root.appendChild(trail);
  const be = root.querySelector('#tEdit');
  if (be) be.onclick = () => api.openItem(item);
}

/* A title in the centre has to fit the medallion, and the titles run from "NIS Market"
   to "Nursery rollout: Shorouk, October, New Cairo". One CSS size cannot serve both, so
   the type is shrunk a step at a time until the words sit inside the disc. Measured, not
   guessed from the character count, because the font decides how wide a word really is. */
function fitHub(hub) {
  const disc = hub.querySelector('.disc'), b = hub.querySelector('b');
  if (!disc || !b) return;
  /* The hub is drawn mid-entrance, and hubIn animates scale(.6)→scale(1). Line rects come
     back scaled, so the radius has to come from the same scaled box — otherwise everything
     measures as if it fits and nothing is ever resized. */
  const R = disc.getBoundingClientRect().width / 2 || disc.clientWidth / 2;

  /* The limit is the circle, not a box: a block element's own width is the full column
     whatever the words do, so measure the line boxes themselves and ask whether the
     corner of the real text block still fits inside the disc. */
  const block = () => {
    const rg = document.createRange();
    rg.selectNodeContents(b);
    const lines = [...rg.getClientRects()].filter(r => r.width > 0 && r.height > 0);
    rg.detach && rg.detach();
    if (!lines.length) return { w: 0, h: 0 };
    const top = Math.min(...lines.map(r => r.top)), bot = Math.max(...lines.map(r => r.bottom));
    return { w: Math.max(...lines.map(r => r.width)), h: bot - top };
  };
  const fits = () => { const { w, h } = block(); return Math.hypot(w / 2, h / 2) <= R * 0.88; };

  let size = Math.max(13, Math.min(22, Math.round(disc.clientWidth / 8.6)));
  b.style.fontSize = size + 'px';
  for (let i = 0; i < 22 && size > 10 && !fits(); i++) {
    size -= 1;
    b.style.fontSize = size + 'px';
  }
}

/* Edit one branch where it sits. Esc abandons, Enter commits, blur commits. */
function editLeaf(el, d, o, api) {
  if (!d || el.querySelector('.inl')) return;
  if (document.body.classList.contains('readonly')) { api.toast('You have view access only'); return; }
  const cur = d[o.field];
  const long = o.field === 'goal' || o.field === 'next_step' || o.field === 'initiative';
  const keep = el.innerHTML;
  el.innerHTML = `${o.label ? `<i>${api.esc(o.label)}</i>` : ''}
    ${o.field === 'progress'
      ? `<input class="inl" type="range" min="0" max="100" step="5" value="${cur}">
         <b class="inlv">${cur}%</b>`
      : o.field === 'deadline'
        ? `<input class="inl" type="date" value="${api.esc(cur)}">`
        : long ? `<textarea class="inl" rows="3">${api.esc(cur)}</textarea>`
               : `<input class="inl" type="text" value="${api.esc(cur)}">`}
    <span class="inlhint">Enter saves · Esc cancels</span>`;
  const f = el.querySelector('.inl');
  f.focus(); if (f.select) f.select();

  let closed = false;
  const done = save => {
    if (closed) return; closed = true;
    if (save) {
      const v = o.field === 'progress' ? Math.max(0, Math.min(100, +f.value)) : f.value.trim();
      if (String(v) !== String(cur)) { api.commitField(d, o.field, v); return; }   // redraws
    }
    el.innerHTML = keep;
    api.redraw();
  };
  if (o.field === 'progress') f.oninput = () => { el.querySelector('.inlv').textContent = f.value + '%'; };
  f.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); done(false); }
    if (e.key === 'Enter' && !(long && e.shiftKey)) { e.preventDefault(); done(true); }
  };
  f.onblur = () => done(true);
  el.onclick = e => e.stopPropagation();
}

window.TREE = drawTree;
window.treePath = () => PATH;
window.setTreePath = p => { PATH = p; LASTSIG = '\u0000'; };
