{
  const $ = (id) => document.getElementById(id);
  const SECTIONS = [['career', 'Career'], ['music', 'Music'], ['health', 'Health'], ['family', 'Family & love'], ['joy', 'Joymaxxing'], ['money', 'Money']];
  const CAP = 28;
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const svg = (w, h, inner) => { const t = document.createElement('template'); t.innerHTML = `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inner}</svg>`; return t.content.firstChild; };
  const CROSS = '<path d="M1 1l6 6M7 1L1 7"/>';
  const DOTS = [2, 6, 10].map((x) => `<circle cx="${x}" cy="2" r="1.1"/><circle cx="${x}" cy="6" r="1.1"/>`).join('');

  const GRIP = [2, 6, 10].map((y) => `<circle cx="2" cy="${y}" r="1.1"/><circle cx="6" cy="${y}" r="1.1"/>`).join('');
  const KIND = { text: 'quote', img: 'image', vid: 'video', clip: 'video' };
  const called = (d) => d.name || KIND[d.kind];

  const docs = new Map();
  let sec = 'career', ready = false, drag = null, gone = null, goneTimer;
  const tiles = new Map();
  const board = $('board');
  const list = (t, s = sec) => [...docs.values()].filter((d) => d.t === t && d.sec === s).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const save = (d) => { docs.set(d.id, d); store.put(d.id, d); };
  const kill = (d) => { docs.delete(d.id); store.del(d.id); };

  /* ---------- edit in place: Enter or clicking away saves, Escape cancels ---------- */
  let editing = null, sorting = false, stale = false; // stale: the goals changed elsewhere while one was being edited
  const editText = (btn, field, done, ...extra) => {
    editing?.(true);
    const box = el('div', { className: 'edit' }, field, ...extra);
    const fit = () => { if (field.tagName === 'TEXTAREA') { field.style.height = 0; field.style.height = field.scrollHeight + 'px'; } };
    const end = (keep, back) => {
      if (editing !== end) return;
      editing = null; box.replaceWith(btn);
      if (keep) done(field.value.trim().replace(/\s+/g, ' '));
      if (back) btn.focus();
      if (stale) { stale = false; setTimeout(() => { if (!editing && !sorting) drawGoals(); }, 400); }
    };
    editing = end; btn.replaceWith(box); fit(); field.focus(); field.select();
    field.oninput = fit; field.onblur = () => end(true);
    field.onkeydown = (e) => {
      if (e.isComposing || e.keyCode === 229) return; // still choosing characters, e.g. Hangul
      if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(e.key === 'Enter', true); }
    };
    return end;
  };

  /* ---------- layout: positions are in grid cells, kept separately for phone (6 columns) and desktop (12) ---------- */
  const cols = () => (board.clientWidth < 560 ? 6 : 12);
  const key = (c) => 'p' + c;
  const sizes = (d, c) => {
    if (d.kind === 'text') {
      const short = d.text.length < 20;
      return c === 6 ? (short ? [[6, 2], [4, 2]] : [[6, 2.5], [5, 3]]) : (short ? [[5, 2], [4, 2], [4, 1.5]] : [[4, 2.5], [3, 3], [5, 2]]);
    }
    if (d.ratio) return (c === 6 ? [3, 4, 6] : [3, 4, 5]).map((w) => [w, Math.max(1.5, Math.min(7, Math.round((w / d.ratio + 0.45) * 2) / 2))]);
    return c === 6 ? [[4, 4], [3, 3.5], [3, 4], [6, 5]] : [[3, 3.5], [4, 4], [3, 4.5], [5, 4.5], [4, 3.5]];
  };
  const spot = (w, h, placed, c, r) => {
    for (let y = 0; ; y += 0.5) {
      const xs = [];
      for (let x = 0; x + w <= c; x++) if (placed.every((o) => x >= o.x + o.w || o.x >= x + w || y >= o.y + o.h || o.y >= y + h)) xs.push(x);
      if (xs.length) return { x: xs[Math.floor(r() * xs.length)], y, w, h };
    }
  };
  const pack = (items, c) => {
    let best = null, low = Infinity;
    for (let n = 0; n < 30; n++) {
      const placed = [], pos = new Map(); let area = 0;
      items.map((d) => [Math.random(), d]).sort((a, b) => a[0] - b[0]).forEach(([, d]) => {
        const own = d['own' + c] && d[key(c)], s = own ? [[Math.min(own.w, c), own.h]] : sizes(d, c), [w, h] = s[Math.floor(Math.random() * s.length)], p = spot(w, h, placed, c, Math.random);
        placed.push(p); pos.set(d.id, p); area += w * h;
      });
      const H = Math.max(...placed.map((p) => p.y + p.h)), R = Math.max(...placed.map((p) => p.x + p.w));
      const score = H * c - area + (c - R) * 6;
      if (score < low) { low = score; best = pos; }
    }
    return best;
  };
  // Give anything without a place the first free gap. Deterministic, so nothing is written until something changes.
  const place = (items, c) => {
    const k = key(c), out = new Map(items.filter((d) => d[k]).map((d) => [d.id, d[k]]));
    items.forEach((d) => { if (!out.has(d.id)) out.set(d.id, spot(...sizes(d, c)[0], [...out.values()], c, () => 0)); });
    return out;
  };
  const setPlaces = (c, pos) => list('item').forEach((d) => {
    const p = pos.get(d.id), o = d[key(c)];
    if (p && (!o || o.x !== p.x || o.y !== p.y || o.w !== p.w || o.h !== p.h)) save({ ...d, [key(c)]: { x: p.x, y: p.y, w: p.w, h: p.h } });
  });

  /* ---------- tiles ---------- */
  const fontSize = (d, w, fh, big) => {
    const g = d.look === 'gothic', n = d.text.length, k = g ? 0.4 : 0.52, aw = w - 56, ah = Math.max(fh - 22, 14);
    const long = Math.max(...d.text.split(/\s+/).map((s) => s.length));
    return Math.max(13, Math.min(Math.sqrt((aw * ah) / (n * k * 1.35)), aw / (long * k * 1.08), ah / 1.12, (g ? 72 : 34) * big));
  };
  const linkCard = (d, bare) => {
    const a = el('a', { href: d.href, target: '_blank', rel: 'noopener noreferrer', draggable: false });
    a.setAttribute('aria-label', 'Open ' + d.host + ' in a new tab');
    if (d.kind === 'clip') a.append(el('span', { className: 'play' }, svg(16, 18, '<path d="M2 1l13 8-13 8z"/>')));
    if (bare) a.append(el('span', { textContent: d.host }));
    return a;
  };
  const makeTile = (d) => {
    const face = el('div', { className: 'face' });
    const btn = (cls, ...kids) => el('button', { type: 'button', className: cls }, ...kids);
    const n = el('div', { className: ['tile', d.look || '', d.kind === 'clip' ? 'clip' : '', d.spin ? 'spin' : ''].filter(Boolean).join(' ') },
      face, el('div', { className: 'cap' }, btn('name'), btn('grip', svg(12, 8, DOTS))), btn('size', el('i', {}, svg(8, 8, '<path d="M7 1v6H1"/>'))), btn('x', el('i', {}, svg(8, 8, CROSS))));
    if (d.kind === 'text') face.append(el('p', { textContent: d.text }));
    else {
      const web = d.href && (d.kind === 'img' ? d.href : d.thumb);
      const show = (src) => {
        if (d.kind === 'vid') { const v = el('video', { src, loop: true, muted: true, autoplay: true, playsInline: true }); v.setAttribute('muted', ''); face.prepend(v); v.play?.().catch(() => {}); return; }
        const im = el('img', { src, alt: called(docs.get(d.id) || d), draggable: false });
        im.onerror = () => { im.remove(); if (d.href) { face.querySelector('a')?.remove(); face.append(linkCard(d, true)); } };
        face.prepend(im);
      };
      if (d.file) store.src(d.file).then((u) => u && show(u)); else if (d.src) show(d.src); else if (web) show(web);
      if (d.kind === 'clip') face.append(linkCard(d, !web));
    }
    n.dataset.id = d.id;
    return n;
  };
  const nameTile = (n, d) => {
    if (n.dataset.name === d.name) return;
    n.dataset.name = d.name;
    n.nameButton ||= n.querySelector('.name');
    n.nameButton.textContent = d.name;
    n.nameButton.setAttribute('aria-label', d.name ? 'Rename ' + d.name : 'Add a name to this ' + KIND[d.kind]);
    const set = (c, t) => n.querySelector(c)?.setAttribute('aria-label', t);
    set('.grip', 'Move ' + called(d) + ' with arrow keys'); set('.size', 'Resize ' + called(d) + ' with arrow keys'); set('.x', 'Delete ' + called(d));
    const im = n.querySelector('img'); if (im) im.alt = called(d);
  };
  const drawBoard = () => {
    const c = cols(), u = board.clientWidth / c, gx = c === 6 ? 10 : 16, items = list('item'), pos = place(items, c);
    const ids = new Set(items.map((d) => d.id)), stack = [...items].sort((a, b) => (a.z || 0) - (b.z || 0)).map((d) => d.id);
    tiles.forEach((n, id) => { if (!ids.has(id)) { n.remove(); tiles.delete(id); } });
    items.forEach((d) => {
      let n = tiles.get(d.id);
      const p = drag?.id === d.id ? drag.p : pos.get(d.id), w = p.w * u - gx, h = p.h * u - 10;
      if (!n) { n = makeTile(d); tiles.set(d.id, n); board.append(n); }
      nameTile(n, d);
      Object.assign(n.style, { left: p.x * u + 'px', top: p.y * u + 'px', width: w + 'px', height: h + 'px', zIndex: drag?.id === d.id ? 8000 : stack.indexOf(d.id) + 1 });
      if (d.kind === 'text') {
        const t = n.querySelector('p');
        let f = fontSize(d, w, h - CAP, Math.max(1, p.w / (c === 6 ? 6 : 5)));
        Object.assign(t.style, { fontSize: f + 'px', width: w - 2 + 'px', height: h - CAP - 2 + 'px' }); // the tile itself is still animating to this size
        while (f > 11 && (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1)) t.style.fontSize = (f *= 0.94) + 'px';
      }
      pos.set(d.id, p);
    });
    board.querySelector('.empty')?.remove();
    if (!items.length) board.append(el('p', { className: 'empty', textContent: ready ? 'Nothing here yet. Press + to add a quote, image or video.' : 'Loading your board' }));
    board.style.height = items.length ? Math.max(...items.map((d) => pos.get(d.id).y + pos.get(d.id).h)) * u + 'px' : '';
    $('remix').disabled = items.length < 2;
  };

  /* ---------- receipt ---------- */
  const field = (value) => { const f = el('textarea', { value, rows: 1, maxLength: 140 }); f.setAttribute('aria-label', 'Goal'); f.enterKeyHint = 'done'; return f; };
  const BAR = [1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2];
  $('bars').append(...Array.from({ length: 44 }, (_, i) => { const s = el('span'); s.style.width = BAR[(i * 7) % 11] + 'px'; return s; }));
  const drawGoals = () => {
    editing?.(true);
    const active = document.activeElement, role = active?.dataset?.role, focus = active?.closest?.('#goals li')?.dataset.id;
    const goals = list('goal'), done = goals.filter((g) => g.done).length;
    $('goals').replaceChildren(...goals.map((g) => {
      const now = () => docs.get(g.id) || g;
      const part = (tag, r, props, label, ...kids) => { const n = el(tag, props, ...kids); n.dataset.role = r; if (tag === 'button') n.type = 'button'; if (label) n.setAttribute('aria-label', label); return n; };
      const box = part('input', 'done', { type: 'checkbox', checked: g.done, onchange: () => { save({ ...now(), done: box.checked }); drawGoals(); } }, g.text);
      const text = part('button', 'text', { className: 'text', textContent: g.text, title: 'Click to edit, drag to reorder' }, 'Edit goal: ' + g.text);
      text.onclick = () => editText(text, field(now().text), (v) => {
        if (!v || v === now().text || !docs.has(g.id)) return; // an emptied goal keeps its text, × removes it
        save({ ...now(), text: v }); text.textContent = v;
        text.setAttribute('aria-label', 'Edit goal: ' + v); box.setAttribute('aria-label', v); x.setAttribute('aria-label', 'Remove goal: ' + v);
      });
      const x = part('button', 'x', { onclick: () => remove([now()], 'Removed goal') }, 'Remove goal: ' + g.text, svg(8, 8, CROSS));
      const li = el('li', { className: g.done ? 'done' : '' }, part('button', 'grip', { className: 'sort' }, 'Move goal with arrow keys: ' + g.text, svg(8, 12, GRIP)), el('label', {}, box), text, x);
      li.dataset.id = g.id;
      return li;
    }));
    if (focus) $('goals').querySelector(`[data-id="${CSS.escape(focus)}"] [data-role="${role}"]`)?.focus();
    $('total').textContent = done + ' / ' + goals.length;
    const lit = goals.length ? Math.round((done / goals.length) * 44) : 0;
    [...$('bars').children].forEach((s, i) => { s.style.background = i < lit ? '#000' : '#d0d0d0'; });
    $('renew').disabled = !done;
  };

  /* ---------- page ---------- */
  const drawDates = () => {
    const now = new Date(), start = new Date(2027, 0, 1), end = new Date(2028, 0, 1), days = (t) => Math.max(0, Math.ceil((t - now) / 864e5));
    const n = days(now < start ? start : end), d = n + (n === 1 ? ' day' : ' days');
    $('countdown').textContent = now < start ? d + ' until 2027 ★ start before you feel ready' : now < end ? d + ' left in 2027 ★ keep going' : '2027 is done ★ look what you made';
    $('today').textContent = now.toLocaleDateString('en-GB');
  };
  const draw = () => {
    const label = SECTIONS.find((s) => s[0] === sec)[1];
    $('title').textContent = $('receipt-section').textContent = label;
    [...$('nav').children].forEach((b) => b.setAttribute('aria-current', b.dataset.sec === sec ? 'page' : 'false'));
    drawBoard();
    if (editing || sorting) stale = true; else drawGoals();
  };
  const go = (s) => {
    if (s === sec) return;
    editing?.(true); sec = s; closeMenu(); tiles.forEach((n) => n.remove()); tiles.clear(); draw();
    try { localStorage.setItem('vb-section', s); } catch (e) { /* private mode */ }
  };
  SECTIONS.forEach(([id, name]) => { const b = el('button', { type: 'button', onclick: () => go(id) }, el('span', { textContent: name })); b.dataset.sec = id; $('nav').append(b); });

  /* ---------- toast and undo ---------- */
  const dropFiles = () => { gone?.forEach((d) => d.file && store.drop(d.file)); gone = null; };
  const toast = (text, undo) => {
    clearTimeout(goneTimer); const t = $('toast');
    t.hidden = false; t.firstElementChild.textContent = text; t.lastElementChild.hidden = !undo;
    goneTimer = setTimeout(() => { t.hidden = true; dropFiles(); }, 7000);
  };
  function remove(ds, text) {
    editing?.(true);
    dropFiles();
    if (ds.some((d) => d.t === 'item')) [6, 12].forEach((c) => setPlaces(c, place(list('item'), c))); // keep the others where they are
    gone = ds.map((d) => docs.get(d.id) || d); ds.forEach(kill); draw(); toast(text, true);
  }
  $('toast').lastElementChild.onclick = () => { const back = gone || []; gone = null; $('toast').hidden = true; clearTimeout(goneTimer); back.forEach(save); draw(); };
  addEventListener('store-error', (e) => toast(e.detail?.code === 'quota_exceeded' ? 'Storage is full. Delete some assets to save new ones.' : "That change wasn't saved. Check your connection."));

  /* ---------- drag, delete, keyboard ---------- */
  let moved = false, tappedAt = 0;
  // Scale the picture itself, not its caption or the gaps, so its shape stays the same.
  const scaled = (p, k, c, u) => {
    const gx = c === 6 ? 10 : 16, w = p.w * u - gx, h = p.h * u - 10 - CAP, most = (c - p.x) * u - gx;
    k = Math.min(Math.max(k, 84 / w, 40 / h), Math.max(1, most / w));
    return { ...p, w: (w * k + gx) / u, h: (h * k + 10 + CAP) / u };
  };
  board.addEventListener('pointerdown', (e) => {
    const n = e.target.closest('.tile'); moved = false;
    if (!n || e.button > 0 || !ready) return;
    const touch = e.pointerType === 'touch';
    if (touch && !n.classList.contains('on')) { board.querySelector('.on')?.classList.remove('on'); n.classList.add('on'); tappedAt = Date.now(); }
    const sizing = e.target.closest('.size');
    if (e.target.closest('.x,.edit') || (touch && !sizing && !e.target.closest('.cap'))) return;
    if (!touch && !e.target.closest('button')) e.preventDefault();
    const c = cols(), u = board.clientWidth / c, id = n.dataset.id, start = place(list('item'), c).get(id), sx = e.clientX, sy = e.clientY + scrollY;
    const gx = c === 6 ? 10 : 16, fw = start.w * u - gx, fh = start.h * u - 10 - CAP;
    drag = { id, p: { ...start } }; n.classList.add('drag');
    const mv = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY + scrollY - sy;
      if (Math.hypot(dx, dy) > 4) moved = true;
      if (!moved) return;
      if (sizing) drag.p = scaled(start, 1 + (dx * fw + dy * fh) / (fw * fw + fh * fh), c, u);
      else drag.p = { ...start, x: Math.max(0, Math.min(c - start.w, start.x + dx / u)), y: Math.max(0, start.y + dy / u) };
      drawBoard();
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      ['pointermove', 'pointerup', 'pointercancel'].forEach((t, i) => removeEventListener(t, i ? up : mv));
      const p = drag.p; drag = null; n.classList.remove('drag');
      if (moved && docs.has(id)) { const pos = place(list('item'), c); pos.set(id, p); setPlaces(c, pos); save({ ...docs.get(id), z: Date.now(), ...(sizing && { ['own' + c]: true }) }); }
      drawBoard();
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  board.addEventListener('click', (e) => {
    if (moved) { e.preventDefault(); return; }
    const x = e.target.closest('.x');
    if (Date.now() - tappedAt <= 400) return;
    const name = e.target.closest('.name');
    if (name) {
      const id = name.closest('.tile').dataset.id, f = el('input', { type: 'text', value: docs.get(id).name, maxLength: 60, placeholder: 'Name', autocomplete: 'off' });
      f.setAttribute('aria-label', 'Name'); f.enterKeyHint = 'done';
      const clear = el('button', { type: 'button', className: 'clear', title: 'Remove name', onpointerdown: (ev) => ev.preventDefault(), onclick: () => { f.value = ''; end(true); } }, svg(8, 8, CROSS));
      clear.setAttribute('aria-label', 'Remove name');
      const end = editText(name, f, (v) => { const d = docs.get(id); if (d && v !== d.name) { save({ ...d, name: v }); drawBoard(); } }, clear);
      return;
    }
    if (x) { const d = docs.get(x.parentElement.dataset.id); if (d) remove([d], 'Deleted ' + called(d)); }
  });
  board.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key], g = e.target.closest('.grip,.size');
    if (!step || !g || !ready) return;
    e.preventDefault();
    const c = cols(), id = g.closest('.tile').dataset.id, pos = place(list('item'), c), p = pos.get(id);
    if (g.matches('.size')) { pos.set(id, scaled(p, 1 + (step[0] + step[1]) * 0.2, c, board.clientWidth / c)); save({ ...docs.get(id), ['own' + c]: true }); }
    else pos.set(id, { ...p, x: Math.max(0, Math.min(c - p.w, p.x + step[0])), y: Math.max(0, p.y + step[1]) });
    setPlaces(c, pos); drawBoard();
  });
  $('remix').onclick = () => { if (!ready) return; const c = cols(); setPlaces(c, pack(list('item'), c)); drawBoard(); };

  /* ---------- add menu ---------- */
  const panels = [...document.querySelectorAll('.panel')], rows = [...document.querySelectorAll('.row')];
  const err = (p, text) => { const n = p.querySelector('.error'); if (n) { n.hidden = !text; n.textContent = text || ''; } };
  const openType = (type) => {
    panels.forEach((p) => { p.hidden = p.dataset.panel !== type; err(p, ''); });
    rows.forEach((r) => r.setAttribute('aria-expanded', r.dataset.type === type));
  };
  function closeMenu() { $('menu').hidden = true; $('plus').setAttribute('aria-expanded', 'false'); openType(null); }
  $('plus').onclick = () => { if (!$('menu').hidden) return closeMenu(); $('menu').hidden = false; $('plus').setAttribute('aria-expanded', 'true'); openType(null); };
  rows.forEach((r) => { r.onclick = () => openType(r.getAttribute('aria-expanded') === 'true' ? null : r.dataset.type); });
  $('add').addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); $('plus').focus(); } });
  document.addEventListener('pointerdown', (e) => {
    if (!$('menu').hidden && !e.target.closest('#add')) closeMenu();
    if (!e.target.closest('.tile')) board.querySelector('.on')?.classList.remove('on');
  });
  const addItem = (d, where = sec) => {
    save({ t: 'item', id: uid('i'), sec: where, at: Date.now(), ...d });
    if (where === sec) { [6, 12].forEach((c) => setPlaces(c, place(list('item'), c))); closeMenu(); draw(); }
  };
  const parse = (v) => {
    try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : 'https://' + v); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u : null; } catch (e) { return null; }
  };
  const youtube = (u, host) => {
    const id = host === 'youtu.be' ? u.pathname.slice(1) : /(^|\.)youtube\.com$/.test(host) ? u.searchParams.get('v') || (u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]+)/) || [])[1] : '';
    return /^[\w-]{6,20}$/.test(id || '') ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : '';
  };
  panels.forEach((p) => {
    const type = p.dataset.panel;
    p.onsubmit = (e) => {
      e.preventDefault();
      const field = p.querySelector('textarea,input[type=url]'), v = field.value.trim();
      if (!ready || !v) return field.focus();
      if (type === 'quote') {
        const last = list('item').filter((d) => d.kind === 'text' && d.look !== 'gothic').pop();
        addItem({ kind: 'text', name: 'Quote', text: v.replace(/\s+/g, ' '), look: v.length < 20 ? 'gothic' : last?.look === 'black' ? 'plain' : 'black' });
      } else {
        const u = parse(v); if (!u) return err(p, "That link doesn't look right. Paste the full address.");
        const host = u.hostname.replace(/^www\./, '');
        addItem(type === 'image' ? { kind: 'img', name: host, host, href: u.href } : { kind: 'clip', name: 'Video, ' + host, host, href: u.href, thumb: youtube(u, host) });
      }
      field.value = '';
    };
  });
  const readImage = async (file) => {
    const url = URL.createObjectURL(file), im = new Image();
    try {
      im.src = url; await im.decode();
      const w = im.naturalWidth, h = im.naturalHeight, max = 1600, k = Math.min(1, max / Math.max(w, h));
      if (/gif|svg/.test(file.type) || (k === 1 && file.size < 1.5e6 && /jpeg|png|webp/.test(file.type))) return [file, w / h];
      const c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) }), g = c.getContext('2d');
      const png = file.type === 'image/png'; if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(im, 0, 0, c.width, c.height);
      return [await new Promise((r) => c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.86)) || file, w / h];
    } finally { URL.revokeObjectURL(url); }
  };
  const readVideo = (file) => new Promise((ok, no) => {
    const v = el('video', { preload: 'metadata', muted: true, playsInline: true }), url = URL.createObjectURL(file);
    const end = (f, x) => { clearTimeout(t); URL.revokeObjectURL(url); f(x); }, t = setTimeout(() => end(no, new Error('timeout')), 15000);
    v.onloadedmetadata = () => end(ok, [file, v.videoWidth / v.videoHeight || 1]); v.onerror = () => end(no, new Error('format')); v.src = url;
  });
  const importer = (input, kind) => {
    input.onchange = async () => {
      const file = input.files[0], p = input.closest('.panel'), label = p.querySelector('.file span'), was = label.textContent, where = sec;
      input.value = ''; if (!file || !ready) return;
      err(p, '');
      if (file.size > 32 * 1048576 && kind === 'vid') return err(p, 'That video is over 32 MB. Trim it, or paste a link instead.');
      p.setAttribute('aria-busy', 'true'); label.textContent = 'Importing';
      let step = 'read';
      try {
        const [blob, ratio] = await (kind === 'vid' ? readVideo : readImage)(file);
        step = 'save';
        const ref = await store.upload(blob);
        addItem({ kind, name: file.name.replace(/\.[^.]+$/, '') || 'Untitled', file: ref, ratio: Math.round(ratio * 100) / 100 }, where);
      } catch (e) {
        console.error(e);
        err(p, step === 'save' ? (e?.message || "That file couldn't be saved. Try again.") : kind === 'vid' ? "This browser can't play that video. Try an MP4." : "This browser can't open that image. Try a JPEG or PNG.");
      } finally { p.removeAttribute('aria-busy'); label.textContent = was; }
    };
  };
  importer($('image-file'), 'img'); importer($('video-file'), 'vid');

  /* ---------- goals ---------- */
  $('goal-form').onsubmit = (e) => {
    e.preventDefault(); const f = $('goal-text'), text = f.value.trim(); if (!text || !ready) return;
    save({ t: 'goal', id: uid('g'), sec, at: Date.now(), text, done: false }); f.value = ''; drawGoals();
  };
  let sorted = false;
  const saveOrder = () => [...$('goals').children].forEach((li, i) => { const d = docs.get(li.dataset.id); if (d && d.at !== i) save({ ...d, at: i }); });
  $('goals').addEventListener('pointerdown', (e) => {
    const li = e.target.closest('li'); sorted = false;
    if (!li || e.button > 0 || !ready || e.target.closest('label,.edit,[data-role=x]') || (e.pointerType === 'touch' && !e.target.closest('.sort'))) return;
    const y0 = e.clientY + scrollY, top = li.offsetTop;
    const mv = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dy = ev.clientY + scrollY - y0;
      if (!sorting) { if (Math.abs(dy) < 5) return; editing?.(true); sorting = sorted = true; li.classList.add('drag'); }
      const mid = top + dy + li.offsetHeight / 2; let o;
      while ((o = li.previousElementSibling) && mid < o.offsetTop + o.offsetHeight / 2) li.after(o);
      while ((o = li.nextElementSibling) && mid > o.offsetTop + o.offsetHeight / 2) li.before(o);
      li.style.transform = `translateY(${top + dy - li.offsetTop}px)`;
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      ['pointermove', 'pointerup', 'pointercancel'].forEach((t, i) => removeEventListener(t, i ? up : mv));
      if (!sorting) return;
      sorting = false; li.classList.remove('drag'); li.style.transform = '';
      saveOrder(); if (stale) { stale = false; drawGoals(); }
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  $('goals').addEventListener('click', (e) => { if (sorted) { sorted = false; e.preventDefault(); e.stopPropagation(); } }, true); // the end of a drag is not a click
  $('goals').addEventListener('keydown', (e) => {
    const li = e.target.closest('.sort')?.parentElement, o = li && { ArrowUp: li.previousElementSibling, ArrowDown: li.nextElementSibling }[e.key];
    if (o === undefined || !li || !ready) return;
    e.preventDefault(); if (!o) return;
    if (e.key === 'ArrowUp') li.after(o); else li.before(o);
    saveOrder();
  });
  $('renew').onclick = () => { const done = list('goal').filter((g) => g.done); if (done.length) remove(done, 'Cleared ' + done.length + (done.length === 1 ? ' goal' : ' goals')); };

  /* ---------- start ---------- */
  const samples = async (v) => { // first visit in this browser, or its board still has the first version's placeholder goals
    const r = await fetch('samples.json', { cache: 'no-cache' }); if (!r.ok) return;
    (await r.json()).forEach(({ id, data, was }) => {
      const cur = docs.get(id);
      if (!v ? data : data?.t === 'goal' && (!cur || cur.text === was)) save({ ...data, id });
      else if (v && !data && cur?.text === was) kill(cur);
    });
    save({ id: 'settings', t: 'settings', v: 2 });
  };
  const start = (kept = {}) => {
    try { const s = localStorage.getItem('vb-section'); if (SECTIONS.some((x) => x[0] === s)) sec = s; } catch (e) { /* private mode */ }
    if (SECTIONS.some((x) => x[0] === kept.sec)) sec = kept.sec;
    Object.entries(kept.drafts || {}).forEach(([id, v]) => { if ($(id)) $(id).value = v; });
    if (kept.menu !== undefined && kept.menu !== false) { $('menu').hidden = false; $('plus').setAttribute('aria-expanded', 'true'); openType(kept.menu); }
    drawDates(); setInterval(drawDates, 60000); draw();
    new ResizeObserver(() => { if (!drag) drawBoard(); }).observe($('title').closest('.layout'));
    const slow = setTimeout(() => { if (!ready) toast("Your board hasn't loaded yet. Check your connection."); }, 10000);
    store.open((next) => {
      docs.clear(); next.forEach((d, id) => docs.set(id, { ...d, id }));
      if (ready) { if (!drag) draw(); }
    }).then(async () => {
      if (store.local && !(docs.get('settings')?.v >= 2)) await samples(docs.get('settings')?.v).catch(console.error);
      ready = true; clearTimeout(slow); draw();
    }).catch((e) => { console.error(e); clearTimeout(slow); toast("Your board couldn't be opened. Reload to try again."); });
  };
  const hot = window.claude?.hot, drafts = ['quote-text', 'image-url', 'video-url', 'goal-text'];
  hot?.snapshot?.(() => ({ sec, menu: $('menu').hidden ? false : rows.find((r) => r.getAttribute('aria-expanded') === 'true')?.dataset.type ?? null, drafts: Object.fromEntries(drafts.map((id) => [id, $(id).value])) }));
  if (hot?.ready) hot.ready((d) => start(d || {})); else start(hot?.data ?? {});
}
