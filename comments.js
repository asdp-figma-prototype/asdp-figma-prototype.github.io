// Comment layer on top of the embedded prototype (edit browsers only).
// Figma does not allow comments inside embeds, so this page draws its own pins and writes REAL Figma comments
// through the store script (Code.gs, which holds the Figma token). Comments made in Figma show here too.
// C or the Comment button: comment mode. Click a spot or drag an area, type, Enter. Click a pin: thread, reply, Done, Edit, Delete.
(() => {
  const PV = window.PV; if (!PV || !PV.EDIT) return;
  const KEY = localStorage.getItem('pv-key') || '';
  const PAD = 48;                       // Figma "contain" scaling leaves 48 px around the board (measured 7 Dec at two window sizes)
  const $ = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const css = $('style', '', `
    #cm { position: fixed; inset: 0; z-index: 4; display: none; cursor: crosshair; }
    body.cmode #cm { display: block; }
    body.cmode #cmt { color: #fff; background: #262626; }
    #cm .pin { position: absolute; width: 26px; height: 26px; margin: -26px 0 0 0; border-radius: 13px 13px 13px 2px; background: #F5C518; color: #111;
      font: 600 12px/26px system-ui, sans-serif; text-align: center; cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,.6); }
    #cm .pin.done { background: #555; color: #ddd; }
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
    #cm .hint { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); padding: 4px 12px; border-radius: 10px;
      background: rgba(0,0,0,.75); color: #ccc; font: 12px system-ui, sans-serif; pointer-events: none; }`);
  document.head.appendChild(css);
  const layer = $('div'); layer.id = 'cm'; document.body.appendChild(layer);

  let on = false, comments = [], frames = JSON.parse(localStorage.getItem('pv-frames') || '{}'), openId = '', poll;

  // ---------- geometry: board coordinates <-> screen ----------
  function fit() {
    const v = PV.active(); if (!v) return null;
    const f = frames[v.current]; if (!f) return null;
    const W = innerWidth, H = innerHeight, s = Math.min((W - 2 * PAD) / f.w, (H - 2 * PAD) / f.h);
    return { id: v.current, s, ox: (W - f.w * s) / 2, oy: (H - f.h * s) / 2, w: f.w, h: f.h };
  }
  const toScreen = (g, x, y) => [g.ox + x * g.s, g.oy + y * g.s];
  const toBoard = (g, X, Y) => [Math.max(0, Math.min(g.w, (X - g.ox) / g.s)), Math.max(0, Math.min(g.h, (Y - g.oy) / g.s))];

  function needFrame() {
    const v = PV.active(); if (!v || frames[v.current]) return Promise.resolve();
    return fetch(PV.STORE_URL + '?action=frames&file=' + encodeURIComponent(PV.cfg.file) + '&ids=' + encodeURIComponent(v.current))
      .then(r => r.json()).then(d => { if (d.ok) { Object.assign(frames, d.frames); localStorage.setItem('pv-frames', JSON.stringify(frames)); } else PV.say('Board size not found: ' + d.error, true); });
  }
  function load(fresh) {
    return fetch(PV.STORE_URL + '?action=comments&file=' + encodeURIComponent(PV.cfg.file) + (fresh ? '&fresh=1' : ''))
      .then(r => r.json()).then(d => { if (!d.ok) throw d.error; comments = d.comments; draw(); })
      .catch(e => PV.say('Comments could not load' + (e ? ': ' + e : ''), true));
  }
  function post(body) {
    PV.say('saving', false, true);
    return fetch(PV.STORE_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(Object.assign({ key: KEY, file: PV.cfg.file }, body)) })
      .then(r => r.json()).then(d => { if (!d.ok) throw d.error; PV.say('saved'); return d; })
      .catch(e => { PV.say(e === 'key' ? 'Comments need the edit link with its key' : 'Not saved. Try again.', true); throw e; });
  }

  // ---------- comment data ----------
  const isDone = c => c.resolved || (PV.marks['cdone|' + c.id] && PV.marks['cdone|' + c.id].v === '1');
  function split(c) {                     // "Name: text" written by this page, or a native Figma comment
    const m = /^([^:\n]{1,40}): ([\s\S]*)$/.exec(c.msg || '');
    return c.user && m ? { who: m[1], text: m[2] } : { who: c.user || '?', text: c.msg };
  }
  const when = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const roots = () => { const g = fit(); return g ? comments.filter(c => !c.parent && c.meta && c.meta.node_id === g.id) : []; };
  const replies = id => comments.filter(c => c.parent === id).sort((a, b) => a.at < b.at ? -1 : 1);

  // ---------- drawing ----------
  function draw() {
    layer.innerHTML = '';
    const g = fit();
    layer.appendChild($('div', 'hint', g ? 'Click a spot or drag an area to comment. Esc leaves comment mode.' : 'Loading the board size...'));
    if (!g) return;
    for (const c of roots()) {
      const o = c.meta.node_offset || { x: 0, y: 0 }, r = c.meta.region_width ? c.meta : null;
      const px = r ? o.x + r.region_width : o.x, py = r ? o.y + r.region_height : o.y;
      const [X, Y] = toScreen(g, px, py);
      const p = $('div', 'pin' + (isDone(c) ? ' done' : '') + (openId === c.id ? ' sel' : ''), esc((split(c).who || '?').slice(0, 1).toUpperCase()));
      p.style.left = X + 'px'; p.style.top = Y + 'px'; p.title = split(c).text.slice(0, 80);
      p.onmousedown = e => e.stopPropagation();
      p.onclick = e => { e.stopPropagation(); openId = openId === c.id ? '' : c.id; draw(); };
      if (r && openId === c.id) area(g, o.x, o.y, r.region_width, r.region_height);
      layer.appendChild(p);
      if (openId === c.id) thread(c, X, Y);
    }
  }
  function area(g, x, y, w, h) {
    const [X, Y] = toScreen(g, x, y), a = $('div', 'area');
    Object.assign(a.style, { left: X + 'px', top: Y + 'px', width: w * g.s + 'px', height: h * g.s + 'px' });
    layer.appendChild(a); return a;
  }
  function place(box, X, Y) {
    layer.appendChild(box);
    const w = 300, h = box.offsetHeight;
    box.style.left = Math.min(innerWidth - w - 10, Math.max(10, X + 14)) + 'px';
    box.style.top = Math.min(innerHeight - h - 10, Math.max(56, Y - 10)) + 'px';
    box.onmousedown = e => e.stopPropagation(); box.onclick = e => e.stopPropagation();
  }
  function nameField(box) {
    if (localStorage.getItem('pv-name')) return null;
    const n = $('input'); n.placeholder = 'Your name (asked once)'; box.appendChild(n); return n;
  }
  function textBox(box, ph, send) {
    const t = $('textarea'); t.placeholder = ph; box.appendChild(t);
    t.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === 'Escape') { openId = ''; draw(); } };
    return t;
  }
  function author(nf) {
    if (nf) { const v = nf.value.trim(); if (!v) { nf.focus(); return ''; } localStorage.setItem('pv-name', v); }
    return localStorage.getItem('pv-name') || '';
  }

  function compose(g, x, y, w, h, X, Y) {
    draw();
    if (w) area(g, x, y, w, h);
    const box = $('div', 'box'), nf = nameField(box);
    const send = () => {
      const who = author(nf), text = t.value.trim(); if (!who || !text) return;
      const body = { action: 'comment', frameId: g.id, x: Math.round(x), y: Math.round(y), message: who + ': ' + text };
      if (w) Object.assign(body, { w: Math.round(w), h: Math.round(h) });
      post(body).then(d => { openId = d.id; return load(true); }).catch(() => {});
    };
    const t = textBox(box, 'Add a comment', send);
    const acts = $('div', 'acts'), cancel = $('button', '', 'Cancel'), go = $('button', 'go', 'Post');
    cancel.onclick = () => draw(); go.onclick = send; acts.append(cancel, go); box.appendChild(acts);
    place(box, X, Y); (nf || t).focus();
  }

  function thread(c, X, Y) {
    const box = $('div', 'box'), rs = replies(c.id);
    for (const m of [c, ...rs]) { const s = split(m); box.appendChild($('div', 'msg', '<span class="who">' + esc(s.who) + '</span><span class="when">' + esc(when(m.at)) + '</span><div>' + esc(s.text).replace(/\n/g, '<br>') + '</div>')); }
    const nf = nameField(box);
    const send = () => { const who = author(nf), text = t.value.trim(); if (!who || !text) return;
      post({ action: 'comment', parent: c.id, message: who + ': ' + text }).then(() => load(true)).catch(() => {}); };
    const t = textBox(box, 'Reply', send);
    const acts = $('div', 'acts');
    const done = $('button', '', isDone(c) ? 'Reopen' : 'Done');
    done.onclick = () => { if (c.resolved) return PV.say('Resolved in Figma: reopen it there', true); PV.save('cdone|' + c.id, isDone(c) ? '0' : '1', ''); setTimeout(draw, 50); };
    acts.appendChild(done);
    if (!rs.length && c.user) {           // edit = post the new text in the same place, then delete the old one (Figma has no edit)
      const ed = $('button', '', 'Edit');
      ed.onclick = () => { const s = split(c); t.value = s.text; t.focus();
        go.textContent = 'Save'; go.onclick = () => { const text = t.value.trim(); if (!text) return;
          const m = c.meta, body = { action: 'comment', frameId: m.node_id, x: m.node_offset.x, y: m.node_offset.y, message: s.who + ': ' + text };
          if (m.region_width) Object.assign(body, { w: m.region_width, h: m.region_height });
          post(body).then(d => post({ action: 'delete', id: c.id }).then(() => { openId = d.id; return load(true); })).catch(() => {}); }; };
      acts.appendChild(ed);
    }
    const del = $('button', '', 'Delete');
    del.onclick = () => { if (del.dataset.sure) { post({ action: 'delete', id: c.id }).then(() => { openId = ''; return load(true); }).catch(() => {}); }
      else { del.dataset.sure = '1'; del.textContent = 'Delete: sure?'; } };
    const go = $('button', 'go', 'Reply'); go.onclick = send;
    acts.append(del, go); box.appendChild(acts);
    place(box, X, Y);
  }

  // ---------- comment mode ----------
  let start = null, drag = null;
  layer.addEventListener('mousedown', e => {
    if (e.button !== 0) return; const g = fit(); if (!g) return;
    openId = ''; start = { X: e.clientX, Y: e.clientY, g }; draw(); drag = area(g, ...toBoard(g, e.clientX, e.clientY), 0, 0);
  });
  addEventListener('mousemove', e => {
    if (!start || !drag) return;
    const L = Math.min(start.X, e.clientX), T = Math.min(start.Y, e.clientY);
    Object.assign(drag.style, { left: L + 'px', top: T + 'px', width: Math.abs(e.clientX - start.X) + 'px', height: Math.abs(e.clientY - start.Y) + 'px' });
  });
  addEventListener('mouseup', e => {
    if (!start) return; const { X, Y, g } = start; start = null; if (drag) { drag.remove(); drag = null; }
    const big = Math.abs(e.clientX - X) > 8 && Math.abs(e.clientY - Y) > 8;
    if (!big) { const [x, y] = toBoard(g, X, Y); return compose(g, x, y, 0, 0, X, Y); }
    const [x1, y1] = toBoard(g, Math.min(X, e.clientX), Math.min(Y, e.clientY)), [x2, y2] = toBoard(g, Math.max(X, e.clientX), Math.max(Y, e.clientY));
    compose(g, x1, y1, x2 - x1, y2 - y1, Math.max(X, e.clientX), Math.max(Y, e.clientY));
  });
  function toggle(v) {
    on = v === undefined ? !on : v;
    document.body.classList.toggle('cmode', on); document.body.classList.remove('panel'); openId = '';
    clearInterval(poll);
    if (on) { draw(); needFrame().then(() => { draw(); return load(); }); poll = setInterval(() => load(), 30000); }
    else layer.innerHTML = '';
  }
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('textarea, input')) return;
    if ((e.key === 'c' || e.key === 'C') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggle(); }
    if (e.key === 'Escape' && on) toggle(false);
  });
  // keep the keyboard on this page so C works after clicking into the prototype (the prototype itself needs no keys)
  addEventListener('blur', () => setTimeout(() => { const a = document.activeElement; if (a && a.tagName === 'IFRAME') a.blur(); }, 0));
  addEventListener('resize', () => on && draw());
  window.PVC = { toggle, reload: () => load(true) };
})();
