// Saves board documents and files. Uses the claude.ai page database when hosted there, and this browser's IndexedDB anywhere else.
// API: open(onDocs) -> Promise, put(id, doc), del(id), upload(blob) -> ref, src(ref) -> Promise<url>, drop(ref), local (boolean)
{
  const failed = (e) => { console.error(e); dispatchEvent(new CustomEvent('store-error', { detail: e })); };

  const cloud = () => {
    let col, assets;
    const pending = new Map(), busy = new Set();
    const flush = async (id) => {
      if (busy.has(id)) return;
      busy.add(id);
      let retried = false;
      while (pending.has(id)) {
        const doc = pending.get(id);
        try {
          await (doc ? col.doc(id).set(doc) : col.doc(id).delete());
          retried = false;
          if (pending.get(id) === doc) pending.delete(id);
        } catch (e) {
          if (e?.code === 'unavailable' && !retried) { retried = true; await new Promise((r) => setTimeout(r, 600 + Math.random() * 900)); continue; }
          if (pending.get(id) === doc) pending.delete(id);
          failed(e);
        }
      }
      busy.delete(id);
    };
    const write = (id, doc) => { pending.set(id, doc); flush(id); };
    return {
      local: false,
      async open(onDocs) {
        const [db, user, a] = await Promise.all([claude.use('db'), claude.use('user'), claude.use('assets')]);
        const uid = await user?.id();
        if (!db || !uid) throw new Error('No saved data in this view');
        assets = a; col = db.collection('data/users/' + uid);
        await new Promise((ready, fail) => {
          let live = false;
          col.onSnapshot((snap) => {
            if (!live && snap.metadata.fromCache) return;
            live = true;
            const docs = new Map(snap.docs.map((d) => [d.id, d.data()]));
            pending.forEach((doc, id) => (doc ? docs.set(id, doc) : docs.delete(id)));
            onDocs(docs); ready();
          }, (e) => { fail(e); if (live) failed(e); });
        });
      },
      put: (id, doc) => write(id, doc),
      del: (id) => write(id, null),
      async upload(blob) { if (!assets) throw new Error('Imports are not available here'); return (await assets.upload(blob)).id; },
      src: async (ref) => '/_blob/' + ref,
      drop: (ref) => assets?.delete(ref).catch(() => {}),
    };
  };

  const local = () => {
    let db; const urls = new Map();
    const run = (store, mode, fn) => new Promise((ok, no) => {
      const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
      tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
    return {
      local: true,
      async open(onDocs) {
        db = await new Promise((ok, no) => {
          const r = indexedDB.open('vision-board-2027', 1);
          r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('files'); };
          r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
        });
        navigator.storage?.persist?.().catch(() => {});
        const [ids, docs] = [await run('docs', 'readonly', (s) => s.getAllKeys()), await run('docs', 'readonly', (s) => s.getAll())];
        onDocs(new Map(ids.map((id, i) => [id, docs[i]])));
      },
      put: (id, doc) => run('docs', 'readwrite', (s) => s.put(doc, id)).catch(failed),
      del: (id) => run('docs', 'readwrite', (s) => s.delete(id)).catch(failed),
      async upload(blob) { const id = crypto.randomUUID(); await run('files', 'readwrite', (s) => s.put(blob, id)); return id; },
      async src(ref) {
        if (!urls.has(ref)) { const b = await run('files', 'readonly', (s) => s.get(ref)); if (!b) return ''; urls.set(ref, URL.createObjectURL(b)); }
        return urls.get(ref);
      },
      drop: (ref) => run('files', 'readwrite', (s) => s.delete(ref)).catch(() => {}),
    };
  };

  window.store = window.claude?.use ? cloud() : local();
}
