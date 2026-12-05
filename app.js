/* NIS Growth Command Room — state, filters, the detail panel, editing and export.

   Edits are a diff against data/initiatives.json: you can always see what the file said and
   put it back. They survive a reload in this browser and come out as a CSV. There is no
   backend in v1, so nothing is shared between people — the edit form says so. */

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WEIGHT = d => 0.4 * d.impact + 0.3 * d.fit + 0.2 * d.speed + 0.1 * d.ease;
const HIGH = 4, KEY = 'nis.commandroom.edits.v1';
const TODAY = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00');
const STATUSES = ['Idea', 'Planned', 'In progress', 'Blocked', 'Done'];
const VIEWS = [['tree', 'Plan'], ['check', 'Check-in'], ['res', 'Resources'], ['table', 'Table'], ['dash', 'Dashboard']];

let ALL = [], EDITS = {}, view = 'map', editing = false, focusId = null;
let RES = [], RESFILE = {};
const F = { track: '', owner: '', quarter: '', prio: false };

const daysTo = d => d.deadline ? Math.round((new Date(d.deadline + 'T00:00:00') - TODAY) / 864e5) : null;
const isLate = d => d.progress < 100 && daysTo(d) !== null && daysTo(d) < 0;

/* ---------- tooltip / toast ---------- */
const tipEl = $('#tip');
function hover(node, o) {
  const show = e => { tipEl.innerHTML = `<b>${esc(o.title)}</b><span>${esc(o.sub)}</span>`;
    tipEl.classList.add('on'); move(e); };
  const move = e => {
    const p = e.touches ? e.touches[0] : e;
    tipEl.style.left = Math.min(innerWidth - tipEl.offsetWidth - 10, Math.max(10, p.clientX + 14)) + 'px';
    tipEl.style.top = Math.max(10, p.clientY - tipEl.offsetHeight - 12) + 'px';
  };
  node.addEventListener('pointerenter', show);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerleave', () => tipEl.classList.remove('on'));
  node.addEventListener('focus', () => { const r = node.getBoundingClientRect();
    show({ clientX: r.left + r.width / 2, clientY: r.top }); });
  node.addEventListener('blur', () => tipEl.classList.remove('on'));
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2000); }

/* ---------- persistence ---------- */
/* ALL carries the file values plus whatever the store says has changed. applyStore runs on
   every snapshot, so another viewer's edit lands here the moment it is written. */
let FILE = {};
function applyStore(cache) {
  ALL.forEach(d => {
    const e = cache.get(d.id) || { fields: {}, was: {} };
    EDITS[d.id] = Object.keys(e.was || {}).length ? e.was : undefined;
    if (!EDITS[d.id]) delete EDITS[d.id];
    const overrides = d.__ov || [];
    overrides.forEach(k => { if (!(k in (e.fields || {}))) delete d[k]; });
    Object.keys(FILE[d.id]).forEach(k => { d[k] = FILE[d.id][k]; });
    d.__ov = Object.keys(e.fields || {});
    Object.entries(e.fields || {}).forEach(([k, v]) => { d[k] = v; });
    d.weight = WEIGHT(d);
  });
}

/* Resources carry their own overrides — a capacity somebody typed in, who keeps a resource,
   a note — and the same rule applies: the file is the truth underneath, the store is the
   layer on top, and clearing a field drops the override instead of saving an empty string. */
function applyRes(rc) {
  if (!rc) return;
  RES.forEach(r => {
    const e = rc.get(r.id) || { fields: {} };
    (r.__ov || []).forEach(k => { if (!(k in (e.fields || {}))) delete r[k]; });
    Object.keys(RESFILE[r.id] || {}).forEach(k => { r[k] = RESFILE[r.id][k]; });
    r.__ov = Object.keys(e.fields || {});
    Object.entries(e.fields || {}).forEach(([k, v]) => { r[k] = v; });
  });
}

/* ---------- panel ---------- */
const FIELDS = [
  ['initiative', 'Initiative', 'text'], ['track', 'Track', 'track'], ['owner', 'Owner', 'text'],
  ['timeline', 'Quarter', 'q'], ['deadline', 'Deadline', 'date'],
  ['progress', 'Progress %', 'range'], ['status', 'Status', 'status'],
  ['brief', 'Brief', 'area'], ['goal', 'Goal', 'area'], ['next_step', 'Next step', 'area'],
  ['kpi', 'KPI', 'text'],
  ['impact', 'Impact', 'score'], ['fit', 'Fit', 'score'], ['speed', 'Speed', 'score'], ['ease', 'Ease', 'score'],
  ['owner_note', 'Note', 'area'],
];

function openItem(d) {
  if (!d) return;
  focusId = d.id;
  const was = EDITS[d.id] || {}, late = isLate(d), n = daysTo(d);
  const blockers = (d.depends_on || []).map(l => ({ ...ALL.find(x => x.id === l.id), why: l.why }))
    .filter(x => x.id);
  const feeds = ALL.filter(x => (x.depends_on || []).some(l => l.id === d.id));

  $('#panel').innerHTML = `
    <header>
      <button class="x" id="px" aria-label="Close">×</button>
      <h2>${esc(d.initiative)}</h2>
      <div style="font-size:11.5px;margin-top:5px;color:var(--t${(TRACKS.indexOf(d.track) % 7) + 1})">
        ${esc(d.track)} · ${esc(d.owner)}</div>
      <div class="pills">
        <span class="pill sig">${esc(d.timeline)}</span><span class="pill">${esc(d.status)}</span>
        <span class="pill${d.weight >= HIGH ? ' pri' : ''}">weight ${d.weight.toFixed(1)}</span>
        <span class="pill ${late ? 'late' : d.progress >= 100 ? 'ok' : ''}">${
          d.progress >= 100 ? 'done' : late ? `${-n} days late` : `due in ${n} days`}</span>
        ${Object.keys(was).length ? '<span class="pill pri">edited</span>' : ''}
      </div>
      <div class="tr" style="margin-top:10px"><div class="fl" style="width:${d.progress}%;
        background:${late ? 'var(--late)' : 'var(--ok)'}"></div></div>
    </header>
    <div class="body">${editing ? editBody(d, was) : readBody(d, blockers, feeds)}</div>
    <div class="foot">
      ${editing
        ? `<button class="gb pri" id="esave" style="flex:1">Save</button>
           <button class="gb" id="ecancel">Cancel</button>
           ${Object.keys(was).length ? '<button class="gb" id="erevert">Revert</button>' : ''}`
        : `<button class="gb on" id="eedit" style="flex:1">Edit</button>`}
    </div>`;
  $('#panel').classList.add('on');
  $('#px').onclick = closePanel;
  const b = id => $('#' + id);
  if (b('eedit')) b('eedit').onclick = () => { editing = true; openItem(d); };
  if (b('esave')) b('esave').onclick = () => { commit(d); editing = false; openItem(d); render(); };
  if (b('ecancel')) b('ecancel').onclick = () => { editing = false; openItem(d); };
  if (b('erevert')) b('erevert').onclick = () => { revert(d); editing = false; openItem(d); render(); };
  const rg = $('#f-progress'); if (rg) rg.oninput = e => { $('#pv').textContent = e.target.value + '%'; };
  $$('#panel .dep').forEach(el => el.onclick = () => openItem(ALL.find(x => x.id === el.dataset.id)));
}

function readBody(d, blockers, feeds) {
  const bar = (l, v) => `<div class="bar"><span>${l}</span><span class="tr">
    <span class="fl" style="width:${v / 5 * 100}%;background:var(--signal)"></span></span><span>${v}</span></div>`;
  return `
    <div class="kpis">
      <div class="kpi"><b style="color:var(--signal)">${d.progress}%</b><span>Progress</span></div>
      <div class="kpi"><b class="mono" style="font-size:13px">${esc(d.deadline)}</b><span>Deadline</span></div>
    </div>
    <div class="blk"><dt>Brief</dt><dd>${esc(d.brief)}</dd></div>
    <div class="blk"><dt>Goal</dt><dd>${esc(d.goal)}</dd></div>
    <div class="blk"><dt>Next step</dt><dd>${esc(d.next_step)}</dd></div>
    <div class="blk"><dt>KPI</dt><dd>${esc(d.kpi)}</dd></div>
    ${d.owner_note ? `<div class="blk"><dt>Note</dt><dd>${esc(d.owner_note)}</dd></div>` : ''}
    ${blockers.length ? `<div class="blk"><dt>Must happen first</dt>
      ${blockers.map(x => `<div class="dep" data-id="${esc(x.id)}" style="border-left-color:${
        x.progress >= 100 ? 'var(--ok)' : 'var(--late)'}">
        <b>${esc(x.initiative)} <span class="pill${x.progress >= 100 ? ' ok' : ' late'}">${x.progress}%</span></b>
        <i>${esc(x.why)}</i></div>`).join('')}</div>` : ''}
    ${feeds.length ? `<div class="blk"><dt>This unlocks</dt>
      ${feeds.map(x => `<div class="dep" data-id="${esc(x.id)}"><b>${esc(x.initiative)}</b></div>`).join('')}</div>` : ''}
    <div class="blk"><dt>Scores</dt><div class="bars">
      ${bar('Impact', d.impact)}${bar('Fit', d.fit)}${bar('Speed', d.speed)}${bar('Ease', d.ease)}</div></div>`;
}

function editBody(d, was) {
  const f = ([k, label, kind]) => {
    const ch = k in was ? ' ch' : '', v = esc(d[k]);
    const tag = `<label>${label}${k in was ? ` <i>was: ${esc(was[k]) || 'empty'}</i>` : ''}</label>`;
    let c;
    if (kind === 'area') c = `<textarea id="f-${k}" rows="3">${v}</textarea>`;
    else if (kind === 'date') c = `<input id="f-${k}" type="date" value="${v}">`;
    else if (kind === 'range') c = `<div style="display:flex;align-items:center;gap:9px">
        <input id="f-${k}" type="range" min="0" max="100" step="5" value="${d[k]}">
        <b id="pv" class="mono" style="font-size:12px;min-width:38px">${d[k]}%</b></div>`;
    else if (kind === 'score') c = `<input id="f-${k}" type="number" min="1" max="5" step="1" value="${v}">`;
    else if (kind === 'q') c = `<select id="f-${k}">${['Q1', 'Q2', 'Q3', 'Q4'].map(q => `<option${d[k] === q ? ' selected' : ''}>${q}</option>`).join('')}</select>`;
    else if (kind === 'status') c = `<select id="f-${k}">${STATUSES.map(s => `<option${d[k] === s ? ' selected' : ''}>${s}</option>`).join('')}</select>`;
    else if (kind === 'track') c = `<select id="f-${k}">${TRACKS.map(t => `<option${d[k] === t ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    else c = `<input id="f-${k}" type="text" value="${v}">`;
    return `<div class="ef${ch}">${tag}${c}</div>`;
  };
  const pick = k => FIELDS.find(x => x[0] === k);
  const pair = (a, b) => `<div class="erow">${f(pick(a))}${f(pick(b))}</div>`;
  return `${['initiative', 'track', 'owner'].map(k => f(pick(k))).join('')}
    ${pair('timeline', 'deadline')}${f(pick('progress'))}${f(pick('status'))}
    ${['brief', 'goal', 'next_step', 'kpi'].map(k => f(pick(k))).join('')}
    ${pair('impact', 'fit')}${pair('speed', 'ease')}${f(pick('owner_note'))}
    <div style="font-size:11px;color:var(--dim);line-height:1.6;border-top:1px solid var(--line);padding-top:10px">
      Saved in <b>this browser only</b> — there is no server yet, so nobody else sees it.
      Use <b>Export changes</b> to get them out.</div>`;
}

function commit(d) {
  let n = 0;
  FIELDS.forEach(([k, , kind]) => {
    const el = $('#f-' + k); if (!el) return;
    let v = el.value;
    if (kind === 'score') v = Math.max(1, Math.min(5, Number(v) || 1));
    else if (kind === 'range') v = Math.max(0, Math.min(100, Number(v) || 0));
    else v = String(v).trim();
    if (String(v) === String(d[k])) return;
    STORE.setField(d.id, k, v, FILE[d.id][k]);
    n++;
  });
  toast(n ? `Saved — ${n} field${n > 1 ? 's' : ''} changed` : 'Nothing changed');
}
function revert(d) {
  STORE.revert(d.id);
  toast('Reverted to the file');
}
function exportEdits() {
  const ids = Object.keys(EDITS);
  if (!ids.length) { toast('No changes to export yet'); return; }
  const cols = [...new Set(ids.flatMap(i => Object.keys(EDITS[i])))];
  const q = s => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
  const head = ['id', 'initiative', ...cols.flatMap(c => [c, c + '_was'])];
  const rows = ids.map(i => { const d = ALL.find(x => x.id === i), was = EDITS[i];
    return [d.id, d.initiative, ...cols.flatMap(c => [c in was ? d[c] : '', c in was ? was[c] : ''])]; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n')],
    { type: 'text/csv;charset=utf-8' }));
  a.download = `nis-growth-changes-${ids.length}.csv`; a.click();
  toast(`Exported ${ids.length} changed initiative${ids.length > 1 ? 's' : ''}`);
}
const closePanel = () => { $('#panel').classList.remove('on'); editing = false; };

/* ---------- views ---------- */
const filtered = () => ALL.filter(d => !isRemoved(d) &&
  (!F.track || d.track === F.track) && (!F.owner || d.owner === F.owner) &&
  (!F.quarter || d.timeline === F.quarter) && (!F.prio || d.weight >= HIGH));

/* one field, edited in place on the tree — recorded exactly like a panel edit so the
   "was", the revert and the CSV export all still see it */
function commitField(d, k, v) {
  if (String(v) === String(d[k])) return;
  STORE.setField(d.id, k, v, FILE[d.id][k]);
  toast(`${k.replace('_', ' ')} saved`);
}

function setStatus(st) {
  const el = $('#status'); if (!el) return;
  el.textContent = st.label;
  el.className = 'live ' + (st.mode === 'shared' && !st.stale ? 'ok' : st.mode === 'local' ? 'warn' : 'bad');
  document.body.classList.toggle('readonly', st.mode === 'shared' && !st.canWrite);
}
/* Removing an initiative marks it removed in the shared store — the file is never
   rewritten, so anyone can put it back and nothing is lost. */
const isRemoved = d => d && d.removed === true;
function askRemove(d) {
  if (!d) return;
  if (!confirm(`Remove "${d.initiative}" from the plan?\n\nIt stops counting everywhere. You can put it back from the Table.`)) return;
  STORE.setField(d.id, 'removed', true, false);
  toast(`Removed — restore it from the Table`);
}
function restore(d) {
  STORE.setField(d.id, 'removed', false, false);
  toast(`${d.initiative} is back in the plan`);
}

function resField(r, k, v) {
  if (String(v) === String(r[k] == null ? '' : r[k])) return;
  STORE.setResField(r.id, k, v, (RESFILE[r.id] || {})[k]);
  toast(k === 'capacity' ? `${r.name}: capacity saved` : `${r.name}: ${k.replace('_', ' ')} saved`);
}

const API = { hover, esc, isLate, daysTo, openItem, go, HIGH, commitField, toast,
              isRemoved, askRemove, restore, resField, redraw: () => render() };
function go(v) { view = v; closePanel(); render(); }

function render() {
  const data = filtered();
  window.ALLREF = ALL;
  VIEWS.forEach(([v]) => $('#v-' + v).classList.toggle('on', v === view));
  $$('#nav button').forEach(b => b.setAttribute('aria-current', String(b.dataset.v === view)));
  if (view === 'tree') window.TREE($('#v-tree'), data, API);
  if (view === 'check') window.CHECKIN($('#v-check'), data, API);
  if (view === 'res') window.RESVIEW($('#v-res'), data, API);
  if (view === 'table') window.TABLEVIEW($('#v-table'), data, API);
  if (view === 'dash') window.DASHVIEW($('#v-dash'), data, API);

  const n = Object.keys(EDITS).length;
  /* Resources are not filtered by track or quarter, so the bar would be lying about them —
     it counts resources and how many still have no capacity instead. */
  if (view === 'res') {
    const blank = RES.filter(r => String(r.capacity || '').trim() === '').length;
    $('#crumb').innerHTML = `<span>${RES.length} resources</span>`
      + (blank ? ` <span style="color:var(--warn)">· ${blank} without a capacity</span>` : '');
  } else {
    $('#crumb').innerHTML = (`<span>${data.length === ALL.length ? `${ALL.length} initiatives` : `${data.length} of ${ALL.length}`}</span>`)
      + (n ? ` <span style="color:var(--prio)">· ${n} edited</span>` : '');
  }
  document.body.classList.toggle('nofilters', view === 'res');
  const cb = $('#cbMap'); if (cb) cb.onclick = () => go('map');
  if (location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
}

/* ---------- boot ---------- */
Promise.all([
  fetch('data/initiatives.json').then(r => r.json()),
  /* the resource list is reference data like the plan itself; a missing file must not
     take the whole room down, so the view simply shows nothing */
  fetch('data/resources.json').then(r => r.json()).catch(() => []),
]).then(([raw, rres]) => {
  RES = rres.map(r => ({ ...r }));
  RESFILE = Object.fromEntries(rres.map(r => [r.id, { ...r }]));
  window.RESREF = RES;
  ALL = raw.map(d => ({ ...d, weight: WEIGHT(d) }));
  window.TRACKS = [...new Set(ALL.map(d => d.track))];
  window.ALLREF = ALL;
  FILE = Object.fromEntries(raw.map(d => [d.id, { ...d }]));

  $('#nav').innerHTML = VIEWS.map(([v, t]) => `<button data-v="${v}">${t}</button>`).join('');
  $$('#nav button').forEach(b => b.onclick = () => go(b.dataset.v));
  const fill = (s, items, label) => { $(s).innerHTML = `<option value="">${label}</option>` +
    items.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); };
  fill('#fTrack', TRACKS, 'All tracks');
  fill('#fOwner', [...new Set(ALL.map(d => d.owner))].sort(), 'All owners');
  fill('#fQuarter', ['Q1', 'Q2', 'Q3', 'Q4'], 'All quarters');
  const re = () => { render(); };
  $('#fTrack').onchange = e => { F.track = e.target.value; re(); };
  $('#fOwner').onchange = e => { F.owner = e.target.value; re(); };
  $('#fQuarter').onchange = e => { F.quarter = e.target.value; re(); };
  $('#fPrio').onchange = e => { F.prio = e.target.checked; re(); };
  $('#fClear').onclick = () => { F.track = F.owner = F.quarter = ''; F.prio = false;
    $('#fTrack').value = ''; $('#fOwner').value = ''; $('#fQuarter').value = ''; $('#fPrio').checked = false; re(); };
  $('#export').onclick = exportEdits;
  $('#note').onclick = () => window.OPENNOTE(API);
  $('#present').onclick = togglePresent;

  const h = location.hash.slice(1);
  view = VIEWS.some(([v]) => v === h) ? h : 'tree';
  render();

  /* the page is usable before the store answers; when it does, and on every later change
     by anyone, apply it and redraw */
  STORE.init((cache, st, rc) => { applyStore(cache); applyRes(rc); setStatus(st); render(); });
  window.__ready = true;
});

function togglePresent() {
  const on = !document.body.classList.contains('present');
  document.body.classList.toggle('present', on);
  $('#present').classList.toggle('on', on);
  if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  setTimeout(() => { render(); }, 150);
}
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && document.body.classList.contains('present')) togglePresent();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape') { closePanel(); return; }
  if (e.target.matches('input,select,textarea')) return;
  const i = VIEWS.findIndex(([v]) => v === view);
  if (e.key === 'ArrowRight') go(VIEWS[Math.min(VIEWS.length - 1, i + 1)][0]);
  if (e.key === 'ArrowLeft') go(VIEWS[Math.max(0, i - 1)][0]);
});
let rt; addEventListener('resize', () => { clearTimeout(rt);
  rt = setTimeout(() => { render(); }, 220); });
