/* Resources — what the school already owns, and who in the plan is already spending it.

   Two rules this screen is built on:

   1. Every resource here is in the plan's own briefs. The claim lists are not a guess:
      each one names the initiatives whose brief or goal reaches for that resource, and
      the row quotes the brief underneath so anyone can check it.

   2. No capacity number is invented. How many free pitch hours there are, how many
      teachers can train others, how many seats are empty — nobody has told us, so the
      field is empty and editable, with the unit written next to it so the blank is a
      question somebody can answer rather than a mystery.

   What the screen computes for itself is only what the data can support: how many
   initiatives claim each resource, which resources nothing claims, and how the plan's
   initiatives are spread across the people who own them. */

function drawRes(root, data, api) {
  const esc = api.esc;
  const RES = window.RESREF || [];
  const ALL = window.ALLREF || [];
  const live = id => { const d = ALL.find(x => x.id === id); return d && !api.isRemoved(d) ? d : null; };

  /* a claim only counts while the initiative is still in the plan */
  const claims = r => (r.used_by || []).map(live).filter(Boolean);
  const filled = r => String(r.capacity || '').trim() !== '';
  const idle = RES.filter(r => !claims(r).length);
  /* "contested" has to be rare to mean anything: at four claims it flagged half the list,
     so the bar is five, and the headline figure names the single busiest resource
     instead of counting flags. */
  const CONTESTED = 5;
  const hot = RES.filter(r => claims(r).length >= CONTESTED);
  const busiest = RES.map(r => ({ r, n: claims(r).length })).sort((a, b) => b.n - a.n)[0]
    || { r: { name: '—' }, n: 0 };
  const known = RES.filter(filled);

  const chip = d => `<button class="rchip" data-id="${esc(d.id)}" style="--c:var(--t${
    (window.TRACKS.indexOf(d.track) % 7) + 1})" title="${esc(d.initiative)} · ${esc(d.owner)}">
    ${esc(d.initiative)}</button>`;

  const field = (r, k, ph) => `<span class="rf" data-r="${esc(r.id)}" data-k="${k}"
      role="button" tabindex="0">${r[k] ? esc(r[k]) : `<em>${esc(ph)}</em>`}</span>`;

  const card = r => {
    const c = claims(r), n = c.length;
    return `<article class="rcard${n ? '' : ' idle'}${n >= CONTESTED ? ' hot' : ''}" data-res="${esc(r.id)}">
      <header>
        <h4>${esc(r.name)}</h4>
        <span class="rtag${n ? (n >= CONTESTED ? ' hot' : '') : ' idle'}">${
          n ? `${n} initiative${n > 1 ? 's' : ''}` : 'unclaimed'}</span>
      </header>
      <div class="rmeta">${field(r, 'holder', 'who keeps it?')} · ${field(r, 'where', 'where?')}</div>

      <div class="rcap">
        <div class="rcapv${filled(r) ? ' on' : ''}">${field(r, 'capacity', '—')}</div>
        <div class="rcapu"><b>${esc(r.unit || 'capacity')}</b>
          <span>free: ${field(r, 'free_when', 'when?')}</span></div>
      </div>

      ${n ? `<div class="rclaims">${c.map(chip).join('')}</div>` : ''}
      <p class="rev">${esc(r.evidence)}</p>
      ${(r.ideas || []).length ? `<ul class="rideas">${
        r.ideas.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
      <div class="rnote">${field(r, 'note', 'add a note')}</div>
    </article>`;
  };

  const column = kind => {
    const mine = RES.filter(r => r.kind === kind);
    return `<section class="rcol">
      <div class="rhead"><h3>${esc(kind)}</h3>
        <span>${mine.length} · ${mine.filter(filled).length} with a capacity written down</span></div>
      ${mine.map(card).join('')}
    </section>`;
  };

  /* the one capacity reading the plan can already give you without anyone typing a number */
  const owners = [...new Set(ALL.filter(d => !api.isRemoved(d)).map(d => d.owner))]
    .map(o => {
      const mine = ALL.filter(d => d.owner === o && !api.isRemoved(d));
      const q = ['Q1', 'Q2', 'Q3', 'Q4'].map(x => mine.filter(d => d.timeline === x).length);
      return { o, n: mine.length, q, peak: Math.max(...q) };
    }).sort((a, b) => b.n - a.n);
  const widest = Math.max(1, ...owners.map(x => x.n));

  root.innerHTML = `<div class="scroll">
    <div class="figs">
      <div class="box"><div class="num" style="font-size:28px;color:var(--signal)">${RES.length}</div>
        <h3 style="margin:7px 0 0">Resources listed</h3></div>
      <div class="box"><div class="num" style="font-size:28px;color:${known.length ? 'var(--ok)' : 'var(--warn)'}">${known.length}<i
        style="font-style:normal;font-size:15px;color:var(--dim)">/${RES.length}</i></div>
        <h3 style="margin:7px 0 0">Capacity written down</h3></div>
      <div class="box"><div class="num" style="font-size:28px;color:var(--warn)">${idle.length}</div>
        <h3 style="margin:7px 0 0">Nothing in the plan uses</h3></div>
      <div class="box"><div class="num" style="font-size:28px;color:var(--prio)">${busiest.n}</div>
        <h3 style="margin:7px 0 2px">Most contested</h3>
        <span style="font-size:11px;color:var(--mute)">${esc(busiest.r.name)}</span></div>
    </div>

    <div class="rlead">
      <b>Every capacity field is empty on purpose.</b> Nobody has told us how many free pitch hours,
      empty seats or spare teachers there are, so the plan would be guessing. Click any field and type
      the real number — it saves for everyone, the same way the plan's own fields do.
      The claim lists under each resource come from the briefs, which are quoted underneath.
    </div>

    <div class="rgrid">${column('Physical')}${column('Human')}</div>

    <div class="box rload">
      <h3>People, measured from the plan itself · ${owners.length} owners, ${
        ALL.filter(d => !api.isRemoved(d)).length} initiatives</h3>
      <p class="rsub">This is the one capacity reading that needs no new information: how many
        initiatives each owner is carrying, and the heaviest single quarter for each of them.</p>
      ${owners.map(x => `<div class="rloadrow">
        <div class="rln">${esc(x.o)}</div>
        <div class="rlb"><span style="width:${x.n / widest * 100}%"></span></div>
        <div class="rlq mono">${x.n}<i>${x.peak} in one qtr</i></div>
      </div>`).join('')}
    </div>
  </div>`;

  root.querySelectorAll('.rchip').forEach(b =>
    b.onclick = () => api.openItem(ALL.find(d => d.id === b.dataset.id)));
  root.querySelectorAll('.rf').forEach(el => {
    el.onclick = () => editRes(el, api);
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editRes(el, api); } };
  });
}

/* Edit one resource field in place. Same contract as the tree: Enter saves, Esc abandons,
   leaving the field saves — so nothing is lost by clicking elsewhere. */
function editRes(el, api) {
  if (el.querySelector('input,textarea')) return;
  if (document.body.classList.contains('readonly')) { api.toast('You have view access only'); return; }
  const r = (window.RESREF || []).find(x => x.id === el.dataset.r);
  if (!r) return;
  const k = el.dataset.k, cur = r[k] == null ? '' : String(r[k]);
  const long = k === 'note';
  const keep = el.innerHTML;
  el.innerHTML = long
    ? `<textarea class="rinl" rows="3">${api.esc(cur)}</textarea>`
    : `<input class="rinl" type="text" value="${api.esc(cur)}">`;
  const f = el.querySelector('.rinl');
  f.focus(); if (f.select) f.select();

  let closed = false;
  const done = save => {
    if (closed) return; closed = true;
    const v = f.value.trim();
    if (save && v !== cur) { api.resField(r, k, v); return; }        // redraws
    el.innerHTML = keep;
    api.redraw();
  };
  f.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); done(false); }
    if (e.key === 'Enter' && !(long && e.shiftKey)) { e.preventDefault(); done(true); }
  };
  f.onblur = () => done(true);
  el.onclick = e => e.stopPropagation();
}

window.RESVIEW = drawRes;
