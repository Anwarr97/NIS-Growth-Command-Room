/* The weekly check-in, and the status note it feeds.

   A plan dies when updating it is a chore. So: one screen, one owner, every initiative they
   hold, a slider and a line. Five minutes on a Monday.

   What they type is kept as a dated update, and the status note is written FROM those
   updates plus what the data already knows. The note never says anything the data does not
   support — no "good progress", no "on track" unless the numbers say so. */

/* updates live in the shared store, beside the field changes, so the whole team sees
   the same check-in history */
let CHECK_OWNER = '';
const today = () => new Date().toISOString().slice(0, 10);
const allUpdates = () => window.STORE.allUpdates();
const sinceDays = n => {
  const c = new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  return allUpdates().filter(u => u.date >= c);
};
const updatesFor = id => window.STORE.entry(id).updates || [];

/* ---------------- the check-in screen ---------------- */
function drawCheckin(root, data, api) {
  const esc = api.esc;
  const owners = [...new Set(window.ALLREF.map(d => d.owner))].sort();
  if (!CHECK_OWNER) CHECK_OWNER = owners[0];
  const mine = window.ALLREF.filter(d => d.owner === CHECK_OWNER)
    .sort((a, b) => (api.isLate(b) - api.isLate(a)) || a.deadline.localeCompare(b.deadline));
  const last = id => updatesFor(id)[0];

  root.innerHTML = `<div class="scroll"><div class="ci">
    <div class="cihead">
      <div>
        <h2>Weekly check-in</h2>
        <p>Move the slider, say what changed in one line. Only what you touch is recorded.</p>
      </div>
      <select id="ciWho" aria-label="Owner">${owners.map(o =>
        `<option${o === CHECK_OWNER ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>
    </div>

    ${mine.map(d => {
      const u = last(d.id), late = api.isLate(d);
      return `<div class="cirow${late ? ' late' : ''}" data-id="${esc(d.id)}">
        <div class="cimain">
          <b>${esc(d.initiative)}</b>
          <div class="cimeta">${esc(d.track)} · ${esc(d.timeline)} · due ${esc(d.deadline)}
            ${late ? `<span class="pill late">${-api.daysTo(d)} days late</span>` : ''}
            ${u ? `<span class="ciwas">last update ${esc(u.date)}: “${esc(u.note)}”</span>` : ''}</div>
        </div>
        <div class="cibar">
          <input type="range" class="cip" min="0" max="100" step="5" value="${d.progress}" aria-label="Progress">
          <b class="cipv">${d.progress}%</b>
        </div>
        <input type="text" class="cinote" placeholder="What moved this week?" aria-label="What moved">
        <button class="gb ciSave">Save</button>
      </div>`;
    }).join('') || '<div class="ciempty">Nothing is assigned to this owner.</div>'}

    ${mine.length ? `<div class="cifoot">
      <span>${mine.length} initiative${mine.length > 1 ? 's' : ''} · ${
        mine.filter(d => updatesFor(d.id).some(u => u.date >= new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10))).length
      } updated in the last 7 days</span>
      <button class="gb pri" id="ciAll">Save everything I changed</button></div>` : ''}

    ${resBlock(CHECK_OWNER, mine, api)}
  </div></div>`;

  $q(root, '#ciWho').onchange = e => { CHECK_OWNER = e.target.value; api.redraw(); };
  wireRes(root, api);
  root.querySelectorAll('.cirow').forEach(row => {
    const d = window.ALLREF.find(x => x.id === row.dataset.id);
    const rng = row.querySelector('.cip'), val = row.querySelector('.cipv');
    rng.oninput = () => { val.textContent = rng.value + '%'; row.classList.add('dirty'); };
    row.querySelector('.cinote').oninput = () => row.classList.add('dirty');
    row.querySelector('.ciSave').onclick = () => { commitRow(row, d, api); api.redraw(); };
  });
  const all = $q(root, '#ciAll');
  if (all) all.onclick = () => {
    let n = 0;
    root.querySelectorAll('.cirow.dirty').forEach(row => {
      const d = window.ALLREF.find(x => x.id === row.dataset.id);
      if (commitRow(row, d, api)) n++;
    });
    api.toast(n ? `${n} initiative${n > 1 ? 's' : ''} updated` : 'Nothing changed');
    api.redraw();
  };
}
const $q = (r, s) => r.querySelector(s);

/* ---------------- the resources half of the check-in ----------------

   Progress is the owner's to report; capacity is the owner's to know. So the same screen
   asks for both. An owner sees every resource they are down as keeping, plus every
   resource their own initiatives reach for — because a number somebody else has not
   written down is the thing most likely to stop their work.

   Only one field is asked for, and it is the one nobody can derive from the data. */
function resBlock(owner, mine, api) {
  const esc = api.esc;
  const R = window.RESREF || [];
  if (!R.length) return '';
  const claimedByMe = new Set(mine.map(d => d.id));

  const rows = R.map(r => {
    const keeps = (r.holder || '').trim() === owner;
    const used = (r.used_by || []).filter(id => claimedByMe.has(id));
    return { r, keeps, used };
  }).filter(x => x.keeps || x.used.length)
    .sort((a, b) => (b.keeps - a.keeps) || (b.used.length - a.used.length));

  if (!rows.length) return '';
  const blank = rows.filter(x => !String(x.r.capacity || '').trim()).length;

  return `<div class="cires">
    <div class="cihead" style="margin:26px 0 14px">
      <div>
        <h2>Resources behind your work</h2>
        <p>${blank === rows.length
          ? `None of these ${rows.length} has a capacity written down yet. It is the one number
             nobody can work out from the plan — if you know it, type it.`
          : blank
            ? `${blank} of these ${rows.length} still ${blank === 1 ? 'has' : 'have'} no capacity
               written down. It is the one number nobody can work out from the plan.`
            : `All ${rows.length} have a capacity written down. Correct any that has changed.`}</p>
      </div>
    </div>
    ${rows.map(({ r, keeps, used }) => {
      const kept = (r.holder || '').trim();
      return `<div class="ciresrow" data-res="${esc(r.id)}">
        <div class="cimain">
          <b>${esc(r.name)}</b>
          <div class="cimeta">
            <span class="pill${keeps ? ' sig' : kept ? '' : ' late'}">${
              keeps ? 'you keep this' : kept ? `kept by ${esc(kept)}` : 'nobody keeps this'}</span>
            ${used.length ? `<span>${used.length} of your initiatives ${
              used.length > 1 ? 'need' : 'needs'} it</span>` : ''}
            ${r.free_when ? `<span>free: ${esc(r.free_when)}</span>` : ''}
          </div>
        </div>
        <div class="ciresc">
          <input class="cicap" type="text" value="${esc(r.capacity || '')}" placeholder="—"
            aria-label="Capacity of ${esc(r.name)}">
          <span>${esc(r.unit || 'capacity')}</span>
        </div>
      </div>`;
    }).join('')}
    <div class="cifoot"><span>Saved for the whole team the moment you leave the field.</span>
      <button class="gb" id="ciToRes">Open Resources</button></div>
  </div>`;
}

function wireRes(root, api) {
  const to = $q(root, '#ciToRes');
  if (to) to.onclick = () => api.go('res');
  root.querySelectorAll('.ciresrow').forEach(row => {
    const r = (window.RESREF || []).find(x => x.id === row.dataset.res);
    const f = row.querySelector('.cicap');
    if (!r || !f) return;
    const save = () => {
      const v = f.value.trim();
      if (v === String(r.capacity == null ? '' : r.capacity)) return;
      api.resField(r, 'capacity', v);          // redraws
    };
    f.onchange = save;
    f.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); f.blur(); }
      if (e.key === 'Escape') { f.value = r.capacity || ''; f.blur(); }
    };
  });
}

function commitRow(row, d, api) {
  const to = +row.querySelector('.cip').value;
  const note = row.querySelector('.cinote').value.trim();
  if (to === d.progress && !note) return false;
  const from = d.progress;
  if (to !== from) api.commitField(d, 'progress', to);
  window.STORE.addUpdate(d.id, {
    date: today(), who: d.owner, note: note || `progress ${from}% → ${to}%`, from, to,
  });
  return true;
}

/* ---------------- the status note ---------------- */
function statusNote(api) {
  const A = window.ALLREF;
  const pct = Math.round(A.reduce((s, d) => s + d.progress, 0) / A.length);
  const late = A.filter(api.isLate);
  const blocked = A.filter(d => (d.depends_on || []).some(l =>
    (A.find(x => x.id === l.id) || {}).progress < 100));
  const soon = A.filter(d => !api.isLate(d) && api.daysTo(d) <= 120 && d.progress < 100)
    .sort((a, b) => api.daysTo(a) - api.daysTo(b));
  const week = sinceDays(7);
  const moved = week.filter(u => u.to > u.from);
  const started = A.filter(d => d.progress > 0 && d.progress < 100).length;
  const done = A.filter(d => d.progress >= 100);

  const name = id => (A.find(x => x.id === id) || {}).initiative || id;
  // sep is '; ' where the items themselves contain "and", or the sentence stops parsing
  const list = (arr, n = 3, sep = ', ') => {
    const s = arr.slice(0, n);
    const t = s.length === 1 ? s[0]
      : sep === '; ' ? s.join('; ')
      : s.slice(0, -1).join(', ') + ' and ' + s[s.length - 1];
    return t + (arr.length > n ? `${sep}and ${arr.length - n} more` : '');
  };

  const L = [];
  L.push(`NIS growth plan — status as of ${today()}.`);
  L.push('');
  L.push(`The plan is ${pct}% complete across ${A.length} initiatives in ${window.TRACKS.length} tracks. ` +
    `${done.length} ${done.length === 1 ? 'is' : 'are'} finished and ${started} ${started === 1 ? 'is' : 'are'} under way.`);

  if (moved.length) {
    L.push('');
    L.push(`Moved this week: ${list(moved.map(u => `${name(u.id)} (${u.from}% → ${u.to}%)`))}.`);
    const withNotes = week.filter(u => u.note && !/^progress \d+% → \d+%$/.test(u.note));
    if (withNotes.length) {
      L.push('');
      withNotes.slice(0, 4).forEach(u => L.push(`· ${name(u.id)} — ${u.note}`));
    }
  } else {
    L.push('');
    L.push('Nothing was recorded as moving this week.');
  }

  if (late.length) {
    L.push('');
    L.push(`Past deadline (${late.length}): ${list(late.map(d => `${d.initiative}, ${-api.daysTo(d)} days over`))}.`);
  }
  if (blocked.length) {
    L.push('');
    L.push(`Waiting on something else (${blocked.length}): ${list(blocked.map(d => {
      const on = (d.depends_on || []).map(l => A.find(x => x.id === l.id))
        .filter(x => x && x.progress < 100).map(x => x.initiative);
      return `${d.initiative} needs ${on.join(' and ')}`;
    }), 2, '; ')}.`);
  }
  if (soon.length) {
    L.push('');
    L.push(`Next up: ${list(soon.map(d => `${d.initiative} (${api.daysTo(d)} days)`))}.`);
  }

  /* only ever states what is recorded, never an estimate of what the capacity might be */
  const R = window.RESREF || [];
  if (R.length) {
    const blank = R.filter(r => String(r.capacity || '').trim() === '');
    const unused = R.filter(r => !(r.used_by || []).some(id => {
      const d = A.find(x => x.id === id);
      return d && !api.isRemoved(d);            // an initiative taken out stops claiming it
    }));
    L.push('');
    L.push(blank.length
      ? `Resources: ${R.length - blank.length} of ${R.length} have a capacity written down; ` +
        `${blank.length} still do not, so nothing that depends on them can be sized yet.`
      : `Resources: all ${R.length} have a capacity written down.`);
    if (unused.length) L.push(`No initiative uses ${list(unused.map(r => r.name), 3)}.`);
  }

  const first = soon.find(d => d.weight >= 4) || soon[0];
  if (first && first.next_step) {
    L.push('');
    L.push(`The single next step: ${first.next_step} — ${first.owner}, by ${first.deadline}.`);
  }
  L.push('');
  L.push('Draft for discussion. Owners, quarters and scores are proposals; progress is self-reported.');
  return L.join('\n');
}

function openNote(api) {
  const text = statusNote(api);
  const wrap = document.createElement('div');
  wrap.className = 'modal';
  wrap.innerHTML = `<div class="sheet">
      <header><h2>Status note</h2>
        <button class="x" aria-label="Close">×</button></header>
      <textarea readonly>${api.esc(text)}</textarea>
      <div class="sfoot">
        <span>Written from the data and this week's check-ins. Read it before you send it.</span>
        <button class="gb pri" id="noteCopy">Copy</button>
      </div></div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('.x').onclick = close;
  wrap.onclick = e => { if (e.target === wrap) close(); };
  wrap.querySelector('#noteCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(text); api.toast('Copied'); }
    catch (e) { const t = wrap.querySelector('textarea'); t.removeAttribute('readonly'); t.select(); api.toast('Select and copy'); }
  };
}

window.CHECKIN = drawCheckin;
window.STATUSNOTE = statusNote;
window.OPENNOTE = openNote;
window.recentUpdates = sinceDays;
