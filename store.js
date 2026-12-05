/* Shared state.

   Until now every change lived in one person's browser, so the plan was 44 private copies.
   This puts the changed fields and the weekly updates in the artifact's own database, which
   every viewer reads live.

   Shape: one document per initiative, `initiatives/<id>`, holding
     { fields: { progress: 45, owner: "…" },        only what differs from the file
       updates: [ {date, who, note, from, to}, … ] }  newest first, capped
   One document per initiative rather than one for the whole plan, because writes are
   last-writer-wins: two owners updating two initiatives must not overwrite each other.

   When db is not available — signed out, or the page is open outside claude.ai — it falls
   back to this browser, and the header says so rather than pretending to be shared. */

const STORE = (() => {
  const LOCAL_F = 'nis.commandroom.edits.v1';
  const LOCAL_U = 'nis.commandroom.updates.v1';
  const LOCAL_R = 'nis.commandroom.resources.v1';
  const KEEP_UPDATES = 20;                 // a document is capped; old lines are pruned

  let db = null, user = null, mode = 'local', canWrite = true;
  let unsub = null, unsubR = null, onChange = null, loadTimer = null, stale = false;
  const pending = new Map();               // id -> promise, so one write at a time per doc
  const cache = new Map();                 // id -> {fields, updates}
  const rcache = new Map();                // resource id -> {fields} — the same idea, for Resources

  const readLocal = () => {
    let f = {}, u = {};
    try { f = JSON.parse(localStorage.getItem(LOCAL_F) || '{}'); } catch (e) {}
    try { u = JSON.parse(localStorage.getItem(LOCAL_U) || '{}'); } catch (e) {}
    const out = new Map();
    Object.entries(f).forEach(([id, rec]) => out.set(id, { fields: rec.now || {}, was: rec.was || {}, updates: [] }));
    Object.entries(u).forEach(([id, list]) => {
      const e = out.get(id) || { fields: {}, was: {}, updates: [] };
      e.updates = list; out.set(id, e);
    });
    return out;
  };
  const readLocalRes = () => {
    try { Object.entries(JSON.parse(localStorage.getItem(LOCAL_R) || '{}'))
      .forEach(([id, rec]) => rcache.set(id, { fields: rec.fields || {} })); } catch (e) {}
  };
  const writeLocalRes = () => {
    try {
      const r = {};
      rcache.forEach((v, id) => { if (v.fields && Object.keys(v.fields).length) r[id] = { fields: v.fields }; });
      localStorage.setItem(LOCAL_R, JSON.stringify(r));
    } catch (e) {}
  };
  const writeLocal = () => {
    try {
      const f = {}, u = {};
      cache.forEach((v, id) => {
        if (v.fields && Object.keys(v.fields).length) f[id] = { was: v.was || {}, now: v.fields };
        if (v.updates && v.updates.length) u[id] = v.updates;
      });
      localStorage.setItem(LOCAL_F, JSON.stringify(f));
      localStorage.setItem(LOCAL_U, JSON.stringify(u));
    } catch (e) {}
  };

  async function init(cb) {
    onChange = cb;
    // the page must render before this resolves — db is null for 10s when nobody answers
    const use = async n => {
      try { return window.claude && typeof window.claude.use === 'function' ? await window.claude.use(n) : null; }
      catch (e) { return null; }
    };
    db = await use('db');
    user = await use('user');

    if (!db) {
      mode = 'local';
      readLocal().forEach((v, k) => cache.set(k, v));
      readLocalRes();
      onChange(cache, status(), rcache);
      return status();
    }
    mode = 'shared';
    try { const w = await user?.can('data.write'); canWrite = w === null || w === undefined ? true : !!w; }
    catch (e) { canWrite = true; }

    // subscribe once; the handle is kept so nothing ever subscribes twice
    loadTimer = setTimeout(() => { stale = true; onChange(cache, status(), rcache); }, 10000);
    unsub = db.collection('initiatives').onSnapshot(
      snap => {
        if (!snap.metadata.fromCache) { clearTimeout(loadTimer); stale = false; }
        snap.docs.forEach(d => {
          const body = d.data() || {};
          cache.set(d.id, { fields: body.fields || {}, was: body.was || {}, updates: body.updates || [] });
        });
        snap.docChanges().forEach(c => { if (c.type === 'removed') cache.delete(c.doc.id); });
        onChange(cache, status(), rcache);
      },
      err => {
        clearTimeout(loadTimer);
        // fall back rather than leaving the page looking live when it is not
        mode = err.code === 'revoked' ? 'revoked' : 'local';
        readLocal().forEach((v, k) => { if (!cache.has(k)) cache.set(k, v); });
        readLocalRes();
        onChange(cache, status(), rcache);
      });

    /* Resources live in their own collection for the same reason the initiatives do:
       writes are last-writer-wins, so two people filling in two capacities must not
       land in one document and overwrite each other. */
    unsubR = db.collection('resources').onSnapshot(
      snap => {
        snap.docs.forEach(d => rcache.set(d.id, { fields: (d.data() || {}).fields || {} }));
        snap.docChanges().forEach(c => { if (c.type === 'removed') rcache.delete(c.doc.id); });
        onChange(cache, status(), rcache);
      },
      () => { readLocalRes(); onChange(cache, status(), rcache); });
    return status();
  }

  const status = () => ({ mode, canWrite, stale,
    label: mode === 'shared' ? (stale ? 'Shared · reconnecting' : 'Shared · live')
         : mode === 'revoked' ? 'Access ended' : 'This browser only' });

  const entry = id => cache.get(id) || { fields: {}, was: {}, updates: [] };

  /* queue per document so two quick edits to one initiative never overlap */
  function queue(id, work) {
    const prev = pending.get(id) || Promise.resolve();
    const next = prev.then(work, work).catch(() => {});
    pending.set(id, next);
    return next;
  }

  async function persist(id) {
    const e = entry(id);
    const body = { fields: e.fields, was: e.was, updates: e.updates.slice(0, KEEP_UPDATES) };
    if (mode !== 'shared' || !db) { writeLocal(); return { ok: true, local: true }; }
    try {
      await db.doc('initiatives/' + id).set(body);
      return { ok: true };
    } catch (err) {
      if (err && err.code === 'invalid_argument') { canWrite = false; onChange(cache, status(), rcache); }
      writeLocal();                                  // keep the person's work either way
      return { ok: false, code: err && err.code };
    }
  }

  /* one field changed. `was` records what the file said, once, so revert still works. */
  /* a resource field — capacity, who keeps it, a note. The file value is the fallback,
     so clearing a field back to the file's text removes the override entirely. */
  const resEntry = id => rcache.get(id) || { fields: {} };
  function setResField(id, key, value, fileValue) {
    const e = { fields: { ...resEntry(id).fields } };
    if (String(value) === String(fileValue == null ? '' : fileValue)) delete e.fields[key];
    else e.fields[key] = value;
    rcache.set(id, e);
    onChange(cache, status(), rcache);
    return queue('res:' + id, async () => {
      if (mode !== 'shared' || !db) { writeLocalRes(); return { ok: true, local: true }; }
      try {
        if (!Object.keys(e.fields).length) await db.doc('resources/' + id).delete();
        else await db.doc('resources/' + id).set({ fields: e.fields });
        return { ok: true };
      } catch (err) {
        if (err && err.code === 'invalid_argument') { canWrite = false; onChange(cache, status(), rcache); }
        writeLocalRes();
        return { ok: false, code: err && err.code };
      }
    });
  }

  function setField(id, key, value, fileValue) {
    const e = { ...entry(id) };
    e.fields = { ...e.fields }; e.was = { ...e.was };
    if (!(key in e.was)) e.was[key] = fileValue;
    if (String(value) === String(e.was[key])) { delete e.fields[key]; delete e.was[key]; }
    else e.fields[key] = value;
    cache.set(id, e);
    onChange(cache, status(), rcache);
    return queue(id, () => persist(id));
  }

  function addUpdate(id, update) {
    const e = { ...entry(id) };
    e.updates = [update, ...(e.updates || [])].slice(0, KEEP_UPDATES);
    cache.set(id, e);
    onChange(cache, status(), rcache);
    return queue(id, () => persist(id));
  }

  function revert(id) {
    const e = { ...entry(id) };
    const was = { ...e.was };
    e.fields = {}; e.was = {};
    cache.set(id, e);
    onChange(cache, status(), rcache);
    queue(id, () => (mode === 'shared' && db && !e.updates.length
      ? db.doc('initiatives/' + id).delete().catch(() => persist(id))
      : persist(id)));
    return was;
  }

  const allUpdates = () => {
    const out = [];
    cache.forEach((v, id) => (v.updates || []).forEach(u => out.push({ ...u, id })));
    return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  };

  return { init, status, entry, setField, addUpdate, revert, allUpdates, resEntry, setResField,
           stop: () => { unsub && unsub(); unsubR && unsubR(); clearTimeout(loadTimer); } };
})();

window.STORE = STORE;
