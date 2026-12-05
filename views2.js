/* Table and dashboard. Both count from the data at render time — nothing is cached. */

let SORT = { k: 'deadline', dir: 1 };

function drawTable(root, data, api) {
  const esc = api.esc;
  const COLS = [
    ['initiative', 'Initiative'], ['track', 'Track'], ['owner', 'Owner'],
    ['timeline', 'Qtr'], ['deadline', 'Deadline'], ['progress', 'Progress'],
    ['status', 'Status'], ['weight', 'Weight'], ['deps', 'Blocked by'],
  ];
  const val = (d, k) => k === 'deps' ? (d.depends_on || []).filter(l =>
      (window.ALLREF.find(x => x.id === l.id) || {}).progress < 100).length : d[k];
  const rows = [...data].sort((a, b) => {
    const A = val(a, SORT.k), B = val(b, SORT.k);
    return (typeof A === 'number' ? A - B : String(A).localeCompare(String(B))) * SORT.dir;
  });

  root.innerHTML = `<div class="scroll"><table>
    <thead><tr>${COLS.map(([k, t]) =>
      `<th data-k="${k}">${t}${SORT.k === k ? (SORT.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(d => {
      const late = api.isLate(d), blk = val(d, 'deps');
      return `<tr data-id="${esc(d.id)}">
        <td><span class="sw" style="background:var(--t${(window.TRACKS.indexOf(d.track) % 7) + 1})"></span>
          ${esc(d.initiative)}${d.weight >= 4 ? ' <span class="pill pri">high</span>' : ''}</td>
        <td style="color:var(--mute)">${esc(d.track)}</td>
        <td style="color:var(--mute)">${esc(d.owner)}</td>
        <td class="mono">${esc(d.timeline)}</td>
        <td class="mono" style="color:${late ? 'var(--late)' : 'var(--mute)'}">${esc(d.deadline)}</td>
        <td><div style="display:flex;align-items:center;gap:7px"><span class="tr" style="width:70px">
          <span class="fl" style="width:${d.progress}%;background:${late ? 'var(--late)' : 'var(--ok)'}"></span></span>
          <span class="mono" style="color:var(--mute)">${d.progress}%</span></div></td>
        <td><span class="pill${d.status === 'Done' ? ' ok' : d.status === 'Blocked' ? ' late' : ''}">${esc(d.status)}</span></td>
        <td class="mono">${d.weight.toFixed(1)}</td>
        <td>${blk ? `<span class="pill late">${blk}</span>` : '<span style="color:var(--dim)">—</span>'}</td>
      </tr>`;
    }).join('')}</tbody></table>
    ${!rows.length ? '<div style="color:var(--mute);padding:30px 0;text-align:center">Nothing matches these filters.</div>' : ''}
  </div>`;

  /* anything removed from the plan is listed here, and only here, so a removal is
     always visible and always reversible */
  const gone = window.ALLREF.filter(d => api.isRemoved(d));
  if (gone.length) {
    root.querySelector('.scroll').insertAdjacentHTML('beforeend',
      `<div class="box" style="margin-top:18px"><h3>Removed from the plan · ${gone.length}</h3>
        ${gone.map(d => `<div class="trow" style="grid-template-columns:1fr auto;padding:7px 0;
            border-bottom:1px solid var(--line)">
          <div><span style="color:var(--mute)">${esc(d.initiative)}</span>
            <span style="font-size:10.5px;color:var(--dim);display:block">${esc(d.track)} · ${esc(d.owner)}</span></div>
          <button class="gb" data-restore="${esc(d.id)}">Put it back</button></div>`).join('')}
      </div>`);
    root.querySelectorAll('[data-restore]').forEach(b =>
      b.onclick = () => api.restore(window.ALLREF.find(d => d.id === b.dataset.restore)));
  }

  root.querySelectorAll('th').forEach(th => th.onclick = () => {
    const k = th.dataset.k;
    SORT = { k, dir: SORT.k === k ? -SORT.dir : 1 };
    drawTable(root, data, api);
  });
  root.querySelectorAll('tbody tr').forEach(tr =>
    tr.onclick = () => api.openItem(data.find(d => d.id === tr.dataset.id)));
}

function drawDash(root, data, api) {
  const esc = api.esc;
  const avg = a => a.length ? a.reduce((s, d) => s + d.progress, 0) / a.length : 0;
  const late = data.filter(api.isLate);
  const soon = data.filter(d => !api.isLate(d) && api.daysTo(d) <= 120 && d.progress < 100);
  const blocked = data.filter(d => (d.depends_on || []).some(l =>
    (window.ALLREF.find(x => x.id === l.id) || {}).progress < 100));
  const QS = ['Q1', 'Q2', 'Q3', 'Q4'];
  const tracks = window.TRACKS.filter(t => data.some(d => d.track === t));

  const row = d => {
    const n = api.daysTo(d), lt = api.isLate(d);
    return `<div class="trow" data-id="${esc(d.id)}" role="button" tabindex="0"
      style="grid-template-columns:1fr 92px;cursor:pointer;padding:6px 0;border-bottom:1px solid var(--line)">
      <div><div>${esc(d.initiative)}</div>
        <div style="font-size:10.5px;color:var(--dim);margin-top:2px">${esc(d.track)} · ${esc(d.owner)} · ${d.progress}%</div></div>
      <div class="mono" style="text-align:right;font-size:11px;color:${lt ? 'var(--late)' : n <= 45 ? 'var(--warn)' : 'var(--dim)'}">
        ${esc(d.deadline)}<br>${lt ? `${-n}d late` : `in ${n}d`}</div></div>`;
  };

  root.innerHTML = `<div class="scroll">
    <div class="figs">
      <div class="box"><div class="num" style="font-size:28px;color:var(--signal)">${Math.round(avg(data))}%</div><h3 style="margin:7px 0 0">Plan complete</h3></div>
      <div class="box"><div class="num" style="font-size:28px;color:${late.length ? 'var(--late)' : 'var(--ok)'}">${late.length}</div><h3 style="margin:7px 0 0">Past deadline</h3></div>
      <div class="box"><div class="num" style="font-size:28px;color:var(--warn)">${blocked.length}</div><h3 style="margin:7px 0 0">Blocked by another</h3></div>
      <div class="box"><div class="num" style="font-size:28px;color:var(--signal)">${soon.length}</div><h3 style="margin:7px 0 0">Due in 120 days</h3></div>
    </div>
    <div class="dgrid">
      <div class="box"><h3>Progress by track</h3>
        ${tracks.map(t => { const m = data.filter(d => d.track === t), p = avg(m);
          const c = `var(--t${(window.TRACKS.indexOf(t) % 7) + 1})`;
          return `<div class="trow"><div><span class="sw" style="background:${c}"></span>${esc(t)}</div>
            <div class="tr"><div class="fl" style="width:${p}%;background:${c}"></div></div>
            <div class="pc mono">${Math.round(p)}%</div></div>`; }).join('')
          || '<div style="color:var(--mute);font-size:12px">Nothing matches these filters.</div>'}
        <h3 style="margin-top:16px">Load per quarter</h3>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:7px">
          ${QS.map(q => { const m = data.filter(d => d.timeline === q);
            return `<div style="background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:9px 10px">
              <b style="font-family:Sora;font-size:18px;color:var(--signal)">${m.length}</b>
              <div style="font-size:9.5px;color:var(--dim);margin-top:2px">${q} · ${Math.round(avg(m))}%</div></div>`; }).join('')}
        </div>
      </div>
      <div class="box">
        <h3>${late.length ? `Past deadline · ${late.length}` : 'Nothing past deadline'}</h3>
        ${late.length ? late.sort((a, b) => api.daysTo(a) - api.daysTo(b)).map(row).join('')
          : '<div style="font-size:12px;color:var(--mute)">Every initiative is still inside its quarter.</div>'}
        <h3 style="margin-top:16px">Next up · ${soon.length}</h3>
        ${soon.length ? soon.sort((a, b) => api.daysTo(a) - api.daysTo(b)).slice(0, 8).map(row).join('')
          : '<div style="font-size:12px;color:var(--mute)">Nothing due in the next 120 days.</div>'}
      </div>
      ${resBox(api)}
      ${blocked.length ? `<div class="box" style="grid-column:1/-1"><h3>Waiting on something else · ${blocked.length}</h3>
        ${blocked.map(d => {
          const on = (d.depends_on || []).map(l => window.ALLREF.find(x => x.id === l.id))
            .filter(x => x && x.progress < 100);
          return `<div class="trow" data-id="${esc(d.id)}" role="button" tabindex="0"
            style="grid-template-columns:1fr 1fr;cursor:pointer;padding:7px 0;border-bottom:1px solid var(--line)">
            <div>${esc(d.initiative)}</div>
            <div style="font-size:11px;color:var(--warn)">needs: ${on.map(x => esc(x.initiative)).join(' · ')}</div></div>`;
        }).join('')}</div>` : ''}
    </div></div>`;

  root.querySelectorAll('[data-id]').forEach(n => {
    const d = data.find(x => x.id === n.dataset.id); if (!d) return;
    n.onclick = () => api.openItem(d);
    n.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); api.openItem(d); } };
  });
  const rb = root.querySelector('#toRes'); if (rb) rb.onclick = () => api.go('res');
}

/* What the dashboard can honestly say about resources: how many the plan reaches for,
   how many nobody has sized yet, which ones several initiatives are competing over, and
   which ones no initiative uses at all. Every line is counted, none is estimated. */
function resBox(api) {
  const R = window.RESREF || [], ALL = window.ALLREF || [];
  if (!R.length) return '';
  const esc = api.esc;
  const claims = r => (r.used_by || []).map(id => ALL.find(x => x.id === id))
    .filter(d => d && !api.isRemoved(d));
  const blank = R.filter(r => String(r.capacity || '').trim() === '');
  const idle = R.filter(r => !claims(r).length);
  const hot = R.map(r => ({ r, n: claims(r).length })).filter(x => x.n >= 5)
    .sort((a, b) => b.n - a.n);
  const list = (t, items, col) => items.length
    ? `<div style="margin-top:9px"><div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;
         color:${col};margin-bottom:5px">${t}</div>
       <div style="display:flex;flex-wrap:wrap;gap:5px">${items.map(s =>
         `<span class="pill">${esc(s)}</span>`).join('')}</div></div>` : '';
  return `<div class="box" style="grid-column:1/-1">
    <h3>Resources · ${R.length} listed, ${R.length - blank.length} with a capacity written down</h3>
    <div style="display:flex;align-items:baseline;gap:9px;flex-wrap:wrap">
      <b style="font-family:Sora;font-size:22px;color:${blank.length ? 'var(--warn)' : 'var(--ok)'}">${blank.length}</b>
      <span style="font-size:12px;color:var(--mute)">still have no capacity written down — until they do,
        nothing here can be planned against a number.</span>
      <button class="gb" id="toRes" style="margin-left:auto">Open Resources</button>
    </div>
    ${list(`Wanted by 5 or more initiatives`, hot.map(x => `${x.r.name} · ${x.n}`), 'var(--prio)')}
    ${list('No initiative uses these', idle.map(r => r.name), 'var(--warn)')}
  </div>`;
}

window.TABLEVIEW = drawTable;
window.DASHVIEW = drawDash;
