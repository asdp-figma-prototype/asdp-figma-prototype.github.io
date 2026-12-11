// Comment layer on top of the embedded prototype (edit browsers only).
// Figma does not allow comments inside embeds, so this page draws its own pins and writes REAL Figma comments
// through the store script (Code.gs, which holds the Figma token). Comments made in Figma show here too.
// C or the Comment button: comment mode. Click a spot or drag an area, type, Enter. Click a pin: thread, reply, Done, Edit, Delete.
(() => {
  const PV = window.PV; if (!PV || !PV.ROLE) return;   // loaded by index.html only after the store confirmed the personal link
  const KEY = PV.KEY, OWNER = PV.ROLE === 'owner', ME = PV.NAME;
  const PAD = 48;                       // Figma "contain" scaling leaves 48 px around the board (measured 7 Dec at two window sizes)
  const $ = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const css = $('style', '', `
    #cm { position: fixed; inset: 0; z-index: 4; display: none; cursor: crosshair; }
    #cbtn { position: fixed; right: 14px; bottom: 14px; z-index: 6; display: flex; align-items: center; gap: 8px; padding: 11px 18px 11px 14px;
      border-radius: 20px; background: rgba(18,18,18,.92); border: 1px solid #333; color: #ddd; font: 600 15px system-ui, sans-serif; cursor: pointer;
      box-shadow: 0 4px 16px rgba(0,0,0,.5); user-select: none; }
    #cbtn:hover { color: #fff; border-color: #555; } #cbtn svg { width: 20px; height: 20px; }
    #cbtn kbd { font: 11px system-ui; color: #888; border: 1px solid #444; border-radius: 4px; padding: 0 5px; }
    body.cmode #cbtn { background: #F5C518; color: #111; border-color: #F5C518; } body.cmode #cbtn kbd { color: #333; border-color: #333; }
    body.cpanel #cbtn { right: 374px; }
    body.cpanel #cm { display: block; pointer-events: none; cursor: default; }   /* panel open: pins show, the prototype stays clickable */
    body.cpanel #cm .pin, body.cpanel #cm .box { pointer-events: auto; }
    body.cmode #cm { display: block; pointer-events: auto; cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cpath d='M2 26V12C2 6.5 6.5 2 12 2h4c5.5 0 10 4.5 10 10s-4.5 10-10 10H6z' fill='%23F5C518' stroke='%23111' stroke-width='1.6' stroke-linejoin='round'/%3E%3C/svg%3E") 2 26, crosshair; }
    body.cpanel #bar { opacity: 1; }
    #cmt .sw { display: inline-block; position: relative; width: 24px; height: 13px; margin-left: 8px; border-radius: 7px; background: #3a3a3a; vertical-align: -2px; transition: background .15s; }
    #cmt .sw::after { content: ''; position: absolute; left: 2px; top: 2px; width: 9px; height: 9px; border-radius: 5px; background: #999; transition: left .15s, background .15s; }
    body.cpanel #cmt { color: #fff; } body.cpanel #cmt .sw { background: #F5C518; } body.cpanel #cmt .sw::after { left: 13px; background: #111; }
    #cm .pin { position: absolute; width: 26px; height: 26px; margin: -26px 0 0 0; border-radius: 13px 13px 13px 2px; background: #F5C518; color: #111;
      font: 600 12px/26px system-ui, sans-serif; text-align: center; cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,.6); }
    #cm .pin.done { background: #555; color: #ddd; }
    #cm .pin.cl { background: #3AA0FF; color: #04121f; } #cp .item.cl .av { background: #3AA0FF; color: #04121f; }
    #cm .acts .fc { margin-right: auto; } #cm .acts .fc.on { background: #3AA0FF; color: #04121f; }
    #cm .pin.sel { outline: 2px solid #fff; }
    #cm .area { position: absolute; border: 1.5px solid #F5C518; background: rgba(245,197,24,.08); pointer-events: none; }
    #cm .box { position: absolute; width: 300px; padding: 10px; border-radius: 9px; background: #141414; border: 1px solid #2f2f2f; color: #ddd;
      font: 13px/1.4 system-ui, sans-serif; cursor: default; box-shadow: 0 6px 24px rgba(0,0,0,.6); }
    #cm .box textarea, #cm .box input { width: 100%; box-sizing: border-box; background: #0c0c0c; color: #eee; border: 1px solid #333; border-radius: 6px;
      padding: 6px 8px; font: inherit; resize: vertical; }
    #cm .box textarea { min-height: 54px; } #cm .box input { margin-bottom: 6px; }
    #cm .msg { padding: 6px 0; border-bottom: 1px solid #222; } #cm .msg:last-of-type { border: 0; }
    #cm .who { color: #fff; font-weight: 600; } #cm .when { color: #777; font-size: 11px; margin-left: 6px; }
    #cm .acts { display: flex; gap: 6px; justify-content: flex-end; margin-top: 8px; flex-wrap: wrap; }
    #cm .acts button { all: unset; cursor: pointer; padding: 3px 9px; border-radius: 6px; background: #222; color: #ccc; font-size: 12px; }
    #cm .acts button:hover { background: #2c2c2c; color: #fff; } #cm .acts .go { background: #F5C518; color: #111; }
    body.cpanel .view { width: calc(100% - 360px); }
    body.cpanel #cm { right: 360px; }
    body.cpanel #note { right: 370px; }
    #cp { position: fixed; top: 0; right: 0; bottom: 0; width: 360px; z-index: 6; display: none; overflow: auto; box-sizing: border-box;
      padding: 12px 10px 24px; background: #101010; border-left: 1px solid #262626; color: #ddd; font: 13px/1.4 system-ui, sans-serif; }
    body.cpanel #cp { display: block; }
    #cp .hd { display: flex; align-items: center; gap: 8px; margin: 2px 4px 10px; }
    #cp .hd b { flex: 1; font-size: 14px; color: #fff; } #cp .hd span { color: #888; font-size: 12px; }
    #cp .hd button { all: unset; cursor: pointer; color: #888; padding: 0 6px; font-size: 16px; } #cp .hd button:hover { color: #fff; }
    #cp .note { color: #777; font-size: 12px; margin: 0 4px 10px; }
    #cp .fold { display: flex; align-items: center; gap: 6px; padding: 5px 6px; border-radius: 6px; cursor: pointer; user-select: none; }
    #cp .fold:hover { background: #1a1a1a; }
    #cp .fold i { font-style: normal; width: 12px; color: #888; font-size: 10px; transition: transform .15s; }
    #cp .fold.open i { transform: rotate(90deg); }
    #cp .fold .n { margin-left: auto; color: #888; font-size: 12px; }
    #cp .app { color: #fff; font-weight: 600; } #cp .board { padding-left: 22px; color: #ccc; }
    #cp .kids { display: none; } #cp .fold.open + .kids { display: block; }
    #cp .item { display: flex; gap: 8px; padding: 6px 8px 6px 40px; border-radius: 6px; cursor: pointer; }
    #cp .item:hover { background: #1a1a1a; } #cp .item.done { opacity: .45; }
    #cp .item .av { flex: none; width: 20px; height: 20px; border-radius: 10px 10px 10px 2px; background: #F5C518; color: #111; font: 600 11px/20px system-ui; text-align: center; }
    #cp .item.done .av { background: #555; color: #ddd; }
    #cp .item .tx { flex: 1; min-width: 0; } #cp .item .t1 { color: #e6e6e6; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    #cp .item .t2 { color: #777; font-size: 11px; }
    #cm .hint { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); padding: 4px 12px; border-radius: 10px;
      background: rgba(0,0,0,.75); color: #ccc; font: 12px system-ui, sans-serif; pointer-events: none; }`);
  document.head.appendChild(css);
  const layer = $('div'); layer.id = 'cm'; document.body.appendChild(layer);

  const panelEl = $('div'); panelEl.id = 'cp'; document.body.appendChild(panelEl);
  let loaded = false, on = false, comments = [], frames = JSON.parse(localStorage.getItem('pv-frames') || '{}'), openId = '', poll;
  // what the person is typing lives here, not in the box, so a redraw (30 s refresh, zoom, resize) never closes or empties it
  let drafting = null, editing = '', lastSig = '';
  const replyText = {}, busy = new Set();   // busy: threads with a reply or edit on its way to Figma

  // ---------- geometry: board coordinates <-> screen ----------
  function fit() {                        // board -> screen, including the page zoom (index.html: v.z, v.px, v.py)
    const v = PV.active(); if (!v) return null;
    const f = frames[v.current]; if (!f) return null;
    const W = v.el.offsetWidth, H = v.el.offsetHeight, s0 = Math.min((W - 2 * PAD) / f.w, (H - 2 * PAD) / f.h), z = v.z || 1;
    return { id: v.current, s: s0 * z, ox: (v.px || 0) + (W - f.w * s0) / 2 * z, oy: (v.py || 0) + (H - f.h * s0) / 2 * z, w: f.w, h: f.h };
  }
  const toScreen = (g, x, y) => [g.ox + x * g.s, g.oy + y * g.s];
  const toBoard = (g, X, Y) => [Math.max(0, Math.min(g.w, (X - g.ox) / g.s)), Math.max(0, Math.min(g.h, (Y - g.oy) / g.s))];

  function needFrame() {
    const v = PV.active(); if (!v || frames[v.current]) return Promise.resolve();
    return fetch(PV.STORE_URL + '?action=frames&key=' + encodeURIComponent(KEY) + '&file=' + encodeURIComponent(PV.cfg.file) + '&ids=' + encodeURIComponent(v.current))
      .then(r => r.json()).then(d => { if (d.ok) { Object.assign(frames, d.frames); localStorage.setItem('pv-frames', JSON.stringify(frames)); } else PV.say('Board size not found: ' + d.error, true); });
  }
  function load(fresh) {
    return fetch(PV.STORE_URL + '?action=comments&key=' + encodeURIComponent(KEY) + '&file=' + encodeURIComponent(PV.cfg.file) + (fresh ? '&fresh=1' : ''))
      .then(r => r.json()).then(d => { if (!d.ok) throw d.error;
        const sig = JSON.stringify(d.comments); if (loaded && sig === lastSig) return;   // nothing new: leave the screen alone
        lastSig = sig; comments = d.comments; loaded = true; draw(); tree(); })
      .catch(e => PV.say('Comments could not load' + (e ? ': ' + e : ''), true));
  }
  function post(body) {
    PV.say('saving', false, true);
    return fetch(PV.STORE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(Object.assign({ key: KEY, file: PV.cfg.file }, body)) })
      .then(r => r.json()).then(d => { if (!d.ok) throw d.error; PV.say('saved'); return d; })
      .catch(e => { PV.say(e === 'key' ? 'This personal link is no longer valid' : e === 'rights' ? 'Your link cannot do that' : 'Not saved. Try again.', true); throw e; });
  }

  // ---------- comment data ----------
  const isDone = c => c.resolved || (PV.marks['cdone|' + c.id] && PV.marks['cdone|' + c.id].v === '1');
  function split(c) {                     // "Name: text" written by this page, or a native Figma comment
    const m = /^([^:\n]{1,40}): ([\s\S]*)$/.exec(c.msg || '');
    return c.user && m ? { who: m[1], text: m[2] } : { who: c.user || '?', text: c.msg };
  }
  const forClaude = c => /@claude/i.test(c.msg || '');   // "@Claude" anywhere = a job for Claude (he reads, applies, replies, marks Done)
  const when = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const roots = () => { const g = fit(); return g ? comments.filter(c => !c.parent && c.meta && c.meta.node_id === g.id) : []; };
  // Figma stores an area comment by its PIN corner (node_offset), the area reaching away from it
  function region(m) {
    const o = m.node_offset || { x: 0, y: 0 };
    if (!m.region_width) return { x: o.x, y: o.y, w: 0, h: 0, px: o.x, py: o.y };
    const w = m.region_width, h = m.region_height, k = m.comment_pin_corner || 'bottom-right';
    const x = k.endsWith('right') ? o.x - w : o.x, y = k.startsWith('bottom') ? o.y - h : o.y;
    return { x, y, w, h, px: o.x, py: o.y };
  }
  const replies = id => comments.filter(c => c.parent === id).sort((a, b) => a.at < b.at ? -1 : 1);

  // ---------- drawing ----------
  const showing = () => on || document.body.classList.contains('cpanel');
  let wantFocus = false;
  function draw() {
    const a = document.activeElement, ta = a && a.tagName === 'TEXTAREA' && layer.contains(a) ? a : null;
    const keep = ta ? { k: ta.closest('.box').dataset.k, s: ta.selectionStart, e: ta.selectionEnd } : null;
    layer.innerHTML = '';
    if (!showing()) return;
    const g = fit();
    if (on) layer.appendChild($('div', 'hint', g ? 'Click a spot or drag an area to comment · Ctrl + wheel: zoom · middle drag: move · V: leave' : 'Loading the board size...'));
    if (!g) return;
    if (drafting && drafting.id !== g.id) drafting = null;   // the prototype moved to another board
    if (drafting) composeBox(g);
    for (const c of roots()) {
      const r = region(c.meta);
      const [X, Y] = toScreen(g, r.px, r.py);
      const p = $('div', 'pin' + (isDone(c) ? ' done' : forClaude(c) ? ' cl' : '') + (openId === c.id ? ' sel' : ''), esc((split(c).who || '?').slice(0, 1).toUpperCase()));
      p.style.left = X + 'px'; p.style.top = Y + 'px'; p.title = split(c).text.slice(0, 80);
      p.onmousedown = e => e.stopPropagation();
      p.onclick = e => { e.stopPropagation(); openId = openId === c.id ? '' : c.id; editing = ''; drafting = null; draw(); };
      if (r.w && openId === c.id) area(g, r.x, r.y, r.w, r.h);
      layer.appendChild(p);
      if (openId === c.id) thread(c, X, Y);
    }
    const nt = layer.querySelector('.box textarea');   // give the keyboard back to the box that had it, caret where it was
    if (nt && (wantFocus || (keep && nt.closest('.box').dataset.k === keep.k))) {
      nt.focus(); if (keep && !wantFocus) nt.setSelectionRange(keep.s, keep.e); else nt.setSelectionRange(nt.value.length, nt.value.length);
    }
    wantFocus = false;
  }
  function area(g, x, y, w, h) {
    const [X, Y] = toScreen(g, x, y), a = $('div', 'area');
    Object.assign(a.style, { left: X + 'px', top: Y + 'px', width: w * g.s + 'px', height: h * g.s + 'px' });
    layer.appendChild(a); return a;
  }
  function place(box, X, Y) {             // always fully on screen: right of the pin, or left of it when there is no room
    layer.appendChild(box);
    const W = layer.clientWidth, H = layer.clientHeight, TOP = 56, M = 10;   // the layer stops at the side panel when it is open
    box.style.maxHeight = Math.max(80, H - TOP - M - 22) + 'px'; box.style.overflowY = 'auto';   // a long thread scrolls inside the box (22 = padding + border)
    const w = box.offsetWidth, h = box.offsetHeight;
    let L = X + 34;                       // the pin covers X .. X + 26
    if (L + w > W - M) L = X - 8 - w;
    box.style.left = Math.max(M, Math.min(W - w - M, L)) + 'px';
    box.style.top = Math.max(TOP, Math.min(H - h - M, Y - 10)) + 'px';
    box.onmousedown = e => e.stopPropagation(); box.onclick = e => e.stopPropagation();
  }
  function nameField() { return null; }   // the name comes from the personal link (store script)
  function textBox(box, ph, send, key) {   // key: where the typed text is kept (drafting, or replyText[thread id])
    const t = $('textarea'); t.placeholder = ph; box.appendChild(t);
    t.value = key === 'new' ? (drafting ? drafting.text : '') : (replyText[key] || '');
    t.oninput = () => { if (key === 'new') { if (drafting) drafting.text = t.value; } else replyText[key] = t.value; };
    t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
      if (e.key === 'Escape') { drafting = null; editing = ''; openId = ''; draw(); } };
    return t;
  }
  function author() { return ME; }

  function compose(g, x, y, w, h) {
    drafting = { id: g.id, x, y, w, h, text: '' }; openId = ''; editing = ''; wantFocus = true; draw();
  }
  function composeBox(g) {
    const d = drafting, { x, y, w, h } = d;
    if (w) area(g, x, y, w, h);
    const [X, Y] = toScreen(g, x + w, y + h);
    const box = $('div', 'box'); box.dataset.k = 'new';
    const send = () => {
      const text = t.value.trim(); if (!author() || !text || d.sending) return;
      const body = { action: 'comment', frameId: d.id, x: Math.round(x + w), y: Math.round(y + h), text: (fc && fc.classList.contains('on') ? '@Claude ' : '') + text };   // area: pin = bottom-right corner
      if (w) Object.assign(body, { w: Math.round(w), h: Math.round(h) });
      d.sending = true;
      post(body).then(r => { if (drafting === d) drafting = null; openId = r.id; return load(true); }).catch(() => { d.sending = false; });
    };
    const t = textBox(box, 'Add a comment', send, 'new');
    const acts = $('div', 'acts'), cancel = $('button', '', 'Cancel'), go = $('button', 'go', 'Post');
    const fc = OWNER ? $('button', 'fc' + (localStorage.getItem('pv-fc') === '1' ? ' on' : ''), 'For Claude') : null;
    if (fc) { fc.title = 'Claude reads it, makes the change, replies here and marks it Done';
      fc.onclick = () => { fc.classList.toggle('on'); localStorage.setItem('pv-fc', fc.classList.contains('on') ? '1' : '0'); t.focus(); }; acts.append(fc); }
    cancel.onclick = () => { drafting = null; draw(); }; go.onclick = send; acts.append(cancel, go); box.appendChild(acts);
    place(box, X, Y);
  }

  function thread(c, X, Y) {
    const box = $('div', 'box'), rs = replies(c.id); box.dataset.k = c.id;
    for (const m of [c, ...rs]) { const s = split(m); box.appendChild($('div', 'msg', '<span class="who">' + esc(s.who) + '</span><span class="when">' + esc(when(m.at)) + '</span><div>' + esc(s.text).replace(/\n/g, '<br>') + '</div>')); }
    const send = () => { const text = t.value.trim(); if (!author() || !text || busy.has(c.id)) return;   // Enter twice = one reply
      busy.add(c.id);
      post({ action: 'comment', parent: c.id, text }).then(() => { delete replyText[c.id]; return load(true); }).catch(() => {}).then(() => busy.delete(c.id)); };
    const t = textBox(box, editing === c.id ? 'Edit' : 'Reply', () => go.onclick(), c.id);
    const acts = $('div', 'acts');
    if (OWNER) { const done = $('button', '', isDone(c) ? 'Reopen' : 'Done');
      done.onclick = () => { if (c.resolved) return PV.say('Resolved in Figma: reopen it there', true); PV.save('cdone|' + c.id, isDone(c) ? '0' : '1', ''); setTimeout(() => { draw(); tree(); }, 50); };
      acts.appendChild(done); }
    const mine = split(c).who === ME && /^[^:\n]{1,40}: /.test(c.msg || '');
    const go = $('button', 'go', 'Reply'); go.onclick = send;
    if (!rs.length && mine) {             // edit = post the new text in the same place, then the old one is deleted (Figma has no edit)
      const save = () => { const text = t.value.trim(); if (!text || busy.has(c.id)) return;
        const m = c.meta, rg = region(m), body = { action: 'comment', frameId: m.node_id, x: rg.x + rg.w, y: rg.y + rg.h, text, replaces: c.id };
        if (m.region_width) Object.assign(body, { w: m.region_width, h: m.region_height });
        busy.add(c.id);
        post(body).then(d => { editing = ''; delete replyText[c.id]; openId = d.id; return load(true); }).catch(() => {}).then(() => busy.delete(c.id)); };
      if (editing === c.id) { go.textContent = 'Save'; go.onclick = save; }
      else { const ed = $('button', '', 'Edit');
        ed.onclick = () => { editing = c.id; replyText[c.id] = split(c).text; wantFocus = true; draw(); };
        acts.appendChild(ed); }
    }
    const del = $('button', '', 'Delete'); if (!OWNER && !mine) del.style.display = 'none';
    del.onclick = () => { if (del.dataset.sure) { post({ action: 'delete', id: c.id }).then(() => { openId = ''; return load(true); }).catch(() => {}); }
      else { del.dataset.sure = '1'; del.textContent = 'Delete: sure?'; } };
    acts.append(del, go); box.appendChild(acts);
    place(box, X, Y);
  }

  // ---------- side panel: every comment of the prototype, app > board > thread ----------
  const fold = JSON.parse(localStorage.getItem('pv-fold') || '{}');
  const isOpen = (k, def) => (k in fold ? fold[k] : def);
  let BJ = { pages: {}, boards: {} };      // boards.json: every board of the six pages (Claude regenerates it from Figma)
  fetch('boards.json', { cache: 'no-store' }).then(r => r.json()).then(d => { BJ = d;
    for (const [id, b] of Object.entries(d.boards)) if (!frames[id]) frames[id] = { w: b[2], h: b[3] }; tree(); }).catch(() => {});
  function boards() {                     // node id -> { app, name, old }
    const m = {};
    for (const [id, b] of Object.entries(BJ.boards || {})) m[id] = { app: b[0], name: b[1], old: !!b[4] };
    for (const [id, app] of Object.entries(BJ.pages || {})) m[id] = { app, name: 'On the page, not on a board', old: true };
    for (const r of Object.values(PV.reg || {})) if (r && r.frameId && r.app && !m[r.frameId]) m[r.frameId] = { app: r.app, name: r.frame, old: false };
    return m;
  }
  function tree() {
    const btn = document.getElementById('cmt'), map = boards();
    // only comments on boards of the prototypes: other Figma pages, page canvas and old boards cannot be opened here (still in Figma)
    const onProto = c => { const n = c.meta && c.meta.node_id, b = n && map[n]; return !!(b && !b.old); };
    const all = comments.filter(c => !c.parent && onProto(c)), open = all.filter(c => !isDone(c));
    if (btn) btn.innerHTML = (open.length ? 'Comments ' + open.length : 'Comments') + '<span class="sw"></span>';
    if (!document.body.classList.contains('cpanel')) return;
    const groups = {};
    for (const c of all) {
      const node = c.meta && c.meta.node_id, b = node && map[node];
      const app = b ? b.app : 'other', board = node || 'none';
      ((groups[app] = groups[app] || {})[board] = groups[app][board] || { name: b ? b.name : (node ? 'Board ' + node : 'Not on a board'), old: b ? b.old : true, list: [] }).list.push(c);
    }
    let h = '<div class="hd"><b>Comments</b><span>' + open.length + ' open</span><button title="Close">×</button></div>' +
      (loaded ? '' : '<div class="note">Loading comments...</div>') + (loaded && !all.length ? '<div class="note">No comments yet. Press C, then click or drag on the board.</div>' : '');
    const apps = PV.cfg.apps.map(a => [a.key, a.title || a.label]).concat([['other', 'Other']]);
    for (const [key, label] of apps) {
      const g = groups[key]; if (!g) continue;
      const n = Object.values(g).reduce((s, b) => s + b.list.filter(c => !isDone(c)).length, 0);
      h += '<div class="fold app' + (isOpen('a|' + key, true) ? ' open' : '') + '" data-f="a|' + esc(key) + '"><i>▶</i>' + esc(label) + '<span class="n">' + n + '</span></div><div class="kids">';
      const boardHtml = ([bid, b]) => {
        const list = b.list.slice().sort((x, y) => (isDone(x) - isDone(y)) || (x.at < y.at ? 1 : -1));
        let o = '<div class="fold board' + (isOpen('b|' + bid, false) ? ' open' : '') + '" data-f="b|' + esc(bid) + '"><i>▶</i>' + esc(b.name) +
          '<span class="n">' + list.filter(c => !isDone(c)).length + '/' + list.length + '</span></div><div class="kids">';
        for (const c of list) {
          const s = split(c), rn = replies(c.id).length;
          o += '<div class="item' + (isDone(c) ? ' done' : forClaude(c) ? ' cl' : '') + '" data-id="' + esc(c.id) + '"><div class="av">' + esc((s.who || '?').slice(0, 1).toUpperCase()) +
            '</div><div class="tx"><div class="t1"><b>' + esc(s.who) + '</b> ' + esc(s.text) + '</div><div class="t2">' + esc(when(c.at)) +
            (rn ? ' · ' + rn + (rn > 1 ? ' replies' : ' reply') : '') + (isDone(c) ? ' · done' : '') + '</div></div></div>';
        }
        return o + '</div>';
      };
      const byName = (x, y) => String(x[1].name).localeCompare(String(y[1].name), undefined, { numeric: true });
      const cur = Object.entries(g).filter(([, b]) => !b.old).sort(byName), olds = Object.entries(g).filter(([, b]) => b.old).sort(byName);
      h += cur.map(boardHtml).join('');
      if (olds.length) {
        const k = 'o|' + key, n2 = olds.reduce((s2, [, b]) => s2 + b.list.length, 0);
        h += '<div class="fold board' + (isOpen(k, false) ? ' open' : '') + '" data-f="' + esc(k) + '"><i>▶</i><span style="color:#888">Old boards</span><span class="n">' + n2 + '</span></div><div class="kids" style="padding-left:14px">' + olds.map(boardHtml).join('') + '</div>';
      }
      h += '</div>';
    }
    const top = panelEl.scrollTop; panelEl.innerHTML = h; panelEl.scrollTop = top;
  }
  panelEl.addEventListener('click', e => {
    if (e.target.closest('.hd button')) return panel(false);
    const f = e.target.closest('.fold');
    if (f) { const k = f.dataset.f, def = k.startsWith('a|'); fold[k] = !isOpen(k, def); localStorage.setItem('pv-fold', JSON.stringify(fold)); return tree(); }
    const it = e.target.closest('.item'); if (!it) return;
    const c = comments.find(x => x.id === it.dataset.id); if (!c || !c.meta || !c.meta.node_id) return;
    const node = c.meta.node_id, b = boards()[node];
    if (b) PV.go(b.app, node);
    openId = c.id; drafting = null; editing = '';   // just show the thread: the mouse stays a normal pointer (no comment mode)
    let tries = 0;                        // wait until the prototype shows that board, then open the thread
    const wait = setInterval(() => { const v = PV.active();
      if ((v && v.current === node) || ++tries > 40) { clearInterval(wait); needFrame().then(() => { openId = c.id; draw(); }); } }, 150);
  });
  let ppoll;
  function panel(v) {
    const open = v === undefined ? !document.body.classList.contains('cpanel') : v;
    document.body.classList.toggle('cpanel', open);
    clearInterval(ppoll);
    if (open) { tree(); load(); ppoll = setInterval(() => load(), 30000); }
    else { openId = ''; editing = ''; }
    tree(); setTimeout(() => needFrame().then(draw), 50);   // the board shrinks or grows with the panel
  }

  // ---------- comment mode ----------
  let start = null, drag = null;
  layer.addEventListener('mousedown', e => {
    if (e.button !== 0) return; const g = fit(); if (!g) return;
    openId = ''; editing = ''; drafting = null; start = { X: e.clientX, Y: e.clientY, g }; draw(); drag = area(g, ...toBoard(g, e.clientX, e.clientY), 0, 0);
  });
  addEventListener('mousemove', e => {
    if (!start || !drag) return;
    const L = Math.min(start.X, e.clientX), T = Math.min(start.Y, e.clientY);
    Object.assign(drag.style, { left: L + 'px', top: T + 'px', width: Math.abs(e.clientX - start.X) + 'px', height: Math.abs(e.clientY - start.Y) + 'px' });
  });
  addEventListener('mouseup', e => {
    if (!start) return; const { X, Y, g } = start; start = null; if (drag) { drag.remove(); drag = null; }
    const big = Math.abs(e.clientX - X) > 8 && Math.abs(e.clientY - Y) > 8;
    const [bx0, by0] = toScreen(g, 0, 0), [bx1, by1] = toScreen(g, g.w, g.h);
    const onBoard = (px, py) => px >= bx0 && px <= bx1 && py >= by0 && py <= by1;
    if (!big) { if (!onBoard(X, Y)) return draw();   // a click on the dark margin is not a comment
      const [x, y] = toBoard(g, X, Y); return compose(g, x, y, 0, 0, X, Y); }
    const [x1, y1] = toBoard(g, Math.min(X, e.clientX), Math.min(Y, e.clientY)), [x2, y2] = toBoard(g, Math.max(X, e.clientX), Math.max(Y, e.clientY));
    if (x2 - x1 < 1 || y2 - y1 < 1) return draw();   // the whole area lies off the board
    compose(g, x1, y1, x2 - x1, y2 - y1, Math.max(X, e.clientX), Math.max(Y, e.clientY));
  });
  function toggle(v) {
    on = v === undefined ? !on : v;
    document.body.classList.toggle('cmode', on); document.body.classList.remove('panel'); openId = ''; editing = ''; drafting = null;
    clearInterval(poll);
    if (on) { draw(); needFrame().then(() => { draw(); return load(); }); poll = setInterval(() => load(), 30000); }
    else { draw(); tree(); }
  }
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('textarea, input')) return;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if ((e.key === 'c' || e.key === 'C') && plain) { e.preventDefault(); toggle(); }
    if ((e.key === 'v' || e.key === 'V') && plain && on) { e.preventDefault(); toggle(false); }   // V = back to the normal pointer, as in Figma
    if (e.key === 'Escape') {             // first Esc closes the open box, the next one leaves comment mode
      if (drafting || openId) { drafting = null; openId = ''; editing = ''; draw(); }
      else if (on) toggle(false);
    }
  });
  // keep the keyboard on this page so C works after clicking into the prototype (the prototype itself needs no keys)
  addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME') a.blur(); }, 0));
  addEventListener('resize', () => draw());
  let seen = '';                          // the prototype moved to another board or tab: redraw its pins
  setInterval(() => { if (!showing()) return; const v = PV.active(), k = v ? location.hash + '|' + v.current : '';
    if (k !== seen) { seen = k; needFrame().then(() => { if (openId && !roots().some(c => c.id === openId)) openId = ''; draw(); }); } }, 300);
  // floating Comment button (bottom right) and "Comment here" from the right click menu
  const cbtn = $('div', '', '<svg viewBox="0 0 24 24"><path d="M3 21V11a8 8 0 0 1 8-8h2a8 8 0 0 1 0 16H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>Comment <kbd>C</kbd>');
  cbtn.id = 'cbtn'; cbtn.title = 'Comment mode: click a spot or drag an area'; cbtn.onclick = () => toggle(); document.body.appendChild(cbtn);
  function commentAt(X, Y) {
    if (!on) toggle(true);
    needFrame().then(() => { const g = fit(); if (!g) return;
      const [bx0, by0] = toScreen(g, 0, 0), [bx1, by1] = toScreen(g, g.w, g.h);
      if (X < bx0 || X > bx1 || Y < by0 || Y > by1) return PV.say('Right click on the board to comment there');
      const [x, y] = toBoard(g, X, Y); compose(g, x, y, 0, 0, X, Y); });
  }
  layer.addEventListener('contextmenu', e => { if (e.target.closest('.box')) return; e.preventDefault(); e.stopPropagation(); PV.openMenu(e.clientX, e.clientY); });
  window.PVC = { toggle, panel, reload: () => load(true), redraw: () => draw(), commentAt };
  setTimeout(() => load(), 3000);         // fill the count on the Comments button
})();
