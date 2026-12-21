// ==UserScript==
// @name         WA Stealth Read
// @namespace    https://web.whatsapp.com/
// @version      6.4.0
// @updateURL    https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @downloadURL  https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @description  Stealth read, edit/delete history in local IndexedDB, stealth media download/play. No panic button.
// @match        https://web.whatsapp.com/*
// @run-at       document-start
// @grant        none
// @require      https://cdn.jsdelivr.net/npm/@wppconnect/wa-js@4.8.6/dist/wppconnect-wa.js
// ==/UserScript==
(function () {
  'use strict';
  var VERSION = '6.4.0';
  var MEDIA_TYPES = ['image', 'video', 'audio', 'ptt', 'document', 'sticker', 'gif'];
  var state = { on: true, hooks: [], blocked: 0, wppReady: false, badge: true, counts: { new: 0, edit: 0, revoke: 0 } };
  function log() { console.log.apply(console, ['[wa-stealth]'].concat([].slice.call(arguments))); }
  function nowISO() { return new Date().toISOString(); }
  function fmt(ts) { var d = new Date(ts); return isNaN(d) ? String(ts) : d.toLocaleString('en-GB', { hour12: false }); }
  function toMs(v) { if (v == null || v === '') return 0; var n = typeof v === 'number' ? v : Date.parse(v); return isNaN(n) ? 0 : n; }
  function localDay(ms) { var d = new Date(ms); if (isNaN(d)) return ''; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function serialize(id) { if (!id) return ''; if (typeof id === 'string') return id; if (id._serialized) return String(id._serialized); try { var s = id.toString(); if (s && s !== '[object Object]') return s; } catch (e) {} return ''; }

  // ---------- IndexedDB history ----------
  var DB_NAME = 'wa-stealth-history', DB_VER = 2, dbPromise = null;
  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (res, rej) {
      var r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('messages')) d.createObjectStore('messages', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('events')) d.createObjectStore('events', { keyPath: 'eid', autoIncrement: true });
        if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'k' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    dbPromise.catch(function () { dbPromise = null; }); // allow retry after a failed open
    return dbPromise;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), req = fn(t.objectStore(store));
        t.oncomplete = function () { res(req && req.result); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error); };
      });
    }).catch(function (e) { log('idb error', store, e); });
  }
  var idb = {
    get: function (id) { return tx('messages', 'readonly', function (s) { return s.get(id); }); },
    put: function (rec) { return tx('messages', 'readwrite', function (s) { return s.put(rec); }); },
    all: function () { return tx('messages', 'readonly', function (s) { return s.getAll(); }); },
    event: function (ev) { return tx('events', 'readwrite', function (s) { return s.add(ev); }); },
    events: function () { return tx('events', 'readonly', function (s) { return s.getAll(); }); },
    del: function (id) { return tx('messages', 'readwrite', function (s) { return s.delete(id); }); },
    clear: function () { return tx('messages', 'readwrite', function (s) { return s.clear(); }); },
    getSetting: function (k) { return tx('settings', 'readonly', function (s) { return s.get(k); }); },
    putSetting: function (k, v) { return tx('settings', 'readwrite', function (s) { return s.put({ k: k, v: v }); }); }
  };

  // Serialise writes per message id so concurrent events (WPP event + DOM scan) don't overwrite each other.
  var locks = {};
  function withLock(id, fn) {
    var prev = locks[id] || Promise.resolve();
    var next = prev.then(fn, fn);
    locks[id] = next.then(function () { if (locks[id] === next) delete locks[id]; }, function () { if (locks[id] === next) delete locks[id]; });
    return next;
  }

  // Look up a record by full id; fall back to a legacy record keyed by the bare hash (older versions stored those)
  // and migrate it to the full id so later edit/delete events attach to it.
  function getRec(id) {
    return idb.get(id).then(function (r) {
      if (r || !/^(true|false)_[^_]+@[^_]+_.+/.test(id)) return r;
      var bare = id.split('_')[2];
      return idb.get(bare).then(function (old) {
        if (!old) return old;
        old.id = id;
        var m = /^(?:true|false)_([^_]+)_/.exec(id); if (!old.chatId && m) old.chatId = m[1];
        return idb.put(old).then(function () { return idb.del(bare); }).then(function () { log('migrated legacy record', bare); return old; });
      });
    });
  }

  function msgText(m) {
    if (!m) return '';
    return m.body || m.caption || m.text || (m.msg && (m.msg.body || m.msg.caption)) || '';
  }
  function msgId(m) {
    if (!m) return '';
    return serialize(m.id || (m.msg && m.msg.id));
  }
  function snapshot(m, chatId) {
    var id = m.id || {};
    return {
      id: msgId(m),
      chatId: serialize(chatId) || serialize(id.remote) || serialize(m.chatId) || serialize(m.from) || serialize(m.to) || '',
      author: serialize(m.author) || serialize(m.from) || '',
      type: m.type || (m.msg && m.msg.type) || 'chat',
      text: msgText(m), ts: (m.t ? m.t * 1000 : (m.timestamp ? m.timestamp * 1000 : Date.now())),
      seenAt: nowISO(), versions: [], deletedAt: null, editedAt: null
    };
  }
  function recordMessage(m, chatId, opts) {
    var snap = snapshot(m, chatId);
    if (!snap.id) return Promise.resolve();
    return withLock(snap.id, function () {
      return getRec(snap.id).then(function (old) {
        if (!old) { snap.versions = [{ text: snap.text, at: snap.seenAt, kind: 'original' }]; if (opts && opts.source) snap.source = opts.source; return idb.put(snap); }
        if (opts && opts.insertOnly) return; // DOM fallback never overwrites richer event data
        var changed = false;
        if (snap.text && old.text !== snap.text) { old.versions = old.versions || []; old.versions.push({ text: snap.text, at: nowISO(), kind: 'edit-observed' }); old.text = snap.text; old.editedAt = nowISO(); changed = true; }
        if (old.source === 'dom' && !(opts && opts.source === 'dom')) { // upgrade DOM-only record with real metadata
          ['chatId', 'author', 'type', 'ts'].forEach(function (k) { if (snap[k]) old[k] = snap[k]; }); delete old.source; changed = true;
        }
        if (changed) return idb.put(old);
      });
    });
  }
  function recordEdit(ev) {
    var m = ev.msg || ev, id = serialize(ev.id) || msgId(m), newText = msgText(m);
    if (!id) return Promise.resolve();
    return withLock(id, function () {
      return getRec(id).then(function (old) {
        var at = nowISO();
        if (!old) { old = snapshot(m, ev.chat); old.id = id; old.versions = [{ text: '(prior version not captured)', at: at, kind: 'unknown-prior' }]; }
        old.versions = old.versions || [];
        if (newText && old.text !== newText) old.versions.push({ text: newText, at: at, kind: 'edit' });
        old.text = newText || old.text; old.editedAt = at;
        return idb.put(old).then(function () { return idb.event({ kind: 'edit', id: id, at: at, text: newText }); });
      });
    });
  }
  function recordRevoke(ev) {
    var id = serialize(ev.refId) || serialize(ev.id);
    if (!id) return Promise.resolve();
    return withLock(id, function () {
      return getRec(id).then(function (old) {
        if (old && old.deletedAt) return; // already recorded (WPP event and DOM scan both report deletions)
        var at = nowISO();
        if (!old) old = { id: id, chatId: serialize(ev.from) || serialize(ev.to) || '', author: serialize(ev.author) || serialize(ev.from) || '', type: 'revoked', text: '(content not captured before deletion)', ts: Date.now(), seenAt: at, versions: [] };
        old.deletedAt = at; old.revokeType = ev.type || 'revoke';
        return idb.put(old).then(function () { return idb.event({ kind: 'delete', id: id, at: at, type: old.revokeType }); });
      });
    });
  }

  // ---------- Layer 1: visibility / focus spoof ----------
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return state.on ? 'hidden' : 'visible'; } });
    Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return state.on; } });
    var origHasFocus = document.hasFocus.bind(document);
    document.hasFocus = function () { return state.on ? false : origHasFocus(); };
    ['visibilitychange', 'focus', 'blur'].forEach(function (e) {
      window.addEventListener(e, function (ev) { if (state.on) ev.stopImmediatePropagation(); }, true);
    });
  } catch (e) { log('visibility spoof failed', e); }
  // (The old "Layer 2" fetch blocker was removed: WhatsApp sends receipts over its WebSocket, not fetch,
  //  and the URL regex could fake-200 unrelated requests and break media downloads.)

  // ---------- Layer 2: function hooks ----------
  // 'sendReceipt' is intentionally NOT hooked: in WhatsApp it is the generic sender that also sends delivery receipts.
  var HOOK_NAMES = ['sendSeen', 'markSeen', 'markChatRead', 'markIsRead', 'markMessageAsRead', 'sendPlayedReceipt', 'markPlayed'];
  // WhatsApp's own internal modules (not wa-js's wrappers) that send read / seen / played / status-view receipts.
  // Each is identified by a sibling export so an unrelated module that happens to share a name is never touched.
  var WA_TARGETS = [
    { marker: 'prepareChatReadReceiptOrigins', fns: ['markChatRead', 'markEditedMsgsRead', 'markStatusRead', 'sendAddOnReadReceipts'] },
    { marker: 'markUnseen', fns: ['sendSeen', 'sendSeenDebounced', 'markSeen'] },
    { marker: 'canMarkPlayed', fns: ['markPlayed'] }
  ];
  var waScanned = false;
  function hookWhatsAppModules() {
    var L = window.WPP && window.WPP.loader, req = L && L.moduleRequire;
    if (!req || !req.m) return;
    var found = 0;
    Object.keys(req.m).forEach(function (id) {
      var m; try { m = req(id); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      WA_TARGETS.forEach(function (t) {
        var has; try { has = Object.prototype.hasOwnProperty.call(m, t.marker); } catch (e) { return; }
        if (!has) return;
        found++;
        t.fns.forEach(function (n) { hookFn(m, n, 'WA.' + t.marker); });
      });
    });
    waScanned = true;
    if (found < WA_TARGETS.length) log('WARNING: only ' + found + '/' + WA_TARGETS.length + ' internal WhatsApp receipt modules found');
  }
  function waHookCount() { return state.hooks.filter(function (h) { return h.indexOf('WA.') === 0; }).length; }
  function hookFn(obj, name, path) {
    try {
      if (!obj || typeof obj[name] !== 'function' || obj[name].__waStealth) return;
      var orig = obj[name];
      var wrapped = function () {
        if (state.on) { state.blocked++; log('blocked', path + '.' + name); return Promise.resolve({ unreadCount: 0, wid: arguments[0] }); }
        return orig.apply(this, arguments);
      };
      wrapped.__waStealth = true;
      try { obj[name] = wrapped; } catch (e) {}
      if (obj[name] !== wrapped) { try { Object.defineProperty(obj, name, { value: wrapped, writable: true, configurable: true, enumerable: true }); } catch (e) {} }
      if (obj[name] !== wrapped) { log('hook not writable', path + '.' + name); return; }
      if (state.hooks.indexOf(path + '.' + name) < 0) state.hooks.push(path + '.' + name);
    } catch (e) { log('hook failed', path, name, e); }
  }
  var eventsBound = false;
  function bindEvents() {
    if (eventsBound || !window.WPP || typeof window.WPP.on !== 'function') return;
    eventsBound = true;
    try {
      window.WPP.on('chat.new_message', function (m) { state.counts.new++; recordMessage(m); });
      window.WPP.on('chat.msg_edited', function (ev) { state.counts.edit++; recordEdit(ev); });
      window.WPP.on('chat.msg_revoke', function (ev) { state.counts.revoke++; recordRevoke(ev); });
      log('history events bound: chat.new_message, chat.msg_edited, chat.msg_revoke');
    } catch (e) { log('event bind failed', e); eventsBound = false; }
  }
  function installHooks() {
    if (!window.WPP) return;
    bindEvents();
    var full = !!(window.WPP.isFullReady || window.WPP.isReady);
    if (full) state.wppReady = true;
    HOOK_NAMES.forEach(function (n) { hookFn(window.WPP.chat, n, 'WPP.chat'); });
    try {
      var wa = window.WPP.whatsapp || {};
      Object.keys(wa).forEach(function (mod) {
        var m; try { m = wa[mod]; } catch (e) { return; }
        if (m && (typeof m === 'object' || typeof m === 'function')) HOOK_NAMES.forEach(function (n) { hookFn(m, n, 'WPP.whatsapp.' + mod); });
      });
    } catch (e) { log('scan failed', e); }
    if (full && (!waScanned || !waHookCount())) { try { hookWhatsAppModules(); } catch (e) { log('internal hook scan failed', e); } }
    updateBadge();
    if (waHookCount()) log('hooks active:', state.hooks.join(', '));
    else if (full) log('WARNING: WhatsApp receipt functions not hooked. Stealth NOT reliable.');
  }
  function waitForWPP(tries) {
    tries = tries || 0;
    if (window.WPP && window.WPP.loader && typeof window.WPP.loader.onFullReady === 'function') {
      bindEvents();
      window.WPP.loader.onFullReady(installHooks);
      setTimeout(installHooks, 20000);
      setInterval(function () { if (!waHookCount()) installHooks(); }, 60000);
    } else if (window.WPP && (window.WPP.isReady || window.WPP.chat)) {
      installHooks(); setTimeout(installHooks, 5000); setTimeout(installHooks, 20000);
      setInterval(function () { if (!waHookCount()) installHooks(); }, 60000);
    } else if (tries < 60) setTimeout(function () { waitForWPP(tries + 1); }, 1000);
    else { log('WARNING: WA-JS never loaded'); updateBadge(); }
  }

  // ---------- Small UI helpers ----------
  function waConfirm(msg, cb, opts) {
    var old = document.getElementById('wa-stealth-confirm'); if (old) old.remove();
    var info = !!(opts && opts.info);
    var d = document.createElement('div'); d.id = 'wa-stealth-confirm';
    d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:2147483647;display:flex;align-items:center;justify-content:center';
    var box = document.createElement('div');
    box.style.cssText = 'background:#1f2c34;color:#e9edef;padding:20px;border-radius:12px;max-width:420px;max-height:80vh;overflow:auto;font:14px sans-serif';
    var text = document.createElement('div');
    text.style.cssText = 'margin-bottom:16px;white-space:pre-wrap;word-break:break-word';
    text.textContent = msg; // textContent, never innerHTML: message text is attacker-controlled
    var ok = document.createElement('button'); ok.textContent = info ? 'Close' : 'OK';
    ok.style.cssText = 'background:' + (info ? '#2a3942' : '#f15c6d') + ';color:#fff;border:0;padding:8px 16px;border-radius:8px;margin-right:8px;cursor:pointer';
    box.appendChild(text); box.appendChild(ok);
    var cancel = null;
    if (!info) { cancel = document.createElement('button'); cancel.textContent = 'Cancel'; cancel.style.cssText = 'background:#2a3942;color:#e9edef;border:0;padding:8px 16px;border-radius:8px;cursor:pointer'; box.appendChild(cancel); }
    d.appendChild(box); document.body.appendChild(d);
    function close() { d.remove(); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    document.addEventListener('keydown', onKey, true);
    ok.onclick = function () { close(); if (!info && cb) cb(); };
    if (cancel) cancel.onclick = close;
    d.onclick = function (e) { if (e.target === d) close(); };
  }
  function waInfo(msg) { waConfirm(msg, null, { info: true }); }

  // ---------- Badge ----------
  var badgeEl = null, clickTimer = null;
  function clampPos(x, y) { return { x: Math.max(0, Math.min(innerWidth - 44, x)), y: Math.max(0, Math.min(innerHeight - 44, y)) }; }
  function updateBadge() {
    if (!document.body) return;
    if (!badgeEl) {
      badgeEl = document.createElement('div');
      badgeEl.id = 'wa-stealth-badge';
      badgeEl.style.cssText = 'position:fixed;left:12px;top:38%;z-index:99999;width:40px;height:40px;flex:none;border-radius:50%;cursor:pointer;color:#fff;background:#555;pointer-events:auto;display:flex;align-items:center;justify-content:center;font:600 13px system-ui;box-shadow:0 1px 4px rgba(0,0,0,.25);touch-action:none;user-select:none';
      document.body.appendChild(badgeEl);
      idb.getSetting('badgePos').then(function (r) {
        if (r && r.v) { var p = clampPos(r.v.x, r.v.y); badgeEl.style.left = p.x + 'px'; badgeEl.style.top = p.y + 'px'; }
      });
      var drag = null, dragged = false;
      badgeEl.addEventListener('pointerdown', function (e) {
        var r = badgeEl.getBoundingClientRect();
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY };
        dragged = false; try { badgeEl.setPointerCapture(e.pointerId); } catch (er) {}
      });
      badgeEl.addEventListener('pointermove', function (e) {
        if (!drag) return;
        if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 5) dragged = true;
        if (!dragged) return;
        var p = clampPos(e.clientX - drag.dx, e.clientY - drag.dy);
        badgeEl.style.left = p.x + 'px'; badgeEl.style.top = p.y + 'px';
      });
      badgeEl.addEventListener('pointerup', function () {
        if (drag && dragged) {
          var r = badgeEl.getBoundingClientRect();
          idb.putSetting('badgePos', { x: Math.round(r.left), y: Math.round(r.top) });
        }
        drag = null;
      });
      // Single click opens history; double click hides the badge (bring back with waStealth.badge(true)).
      badgeEl.addEventListener('click', function () {
        if (dragged) { dragged = false; return; }
        clearTimeout(clickTimer);
        clickTimer = setTimeout(function () { window.waStealth.status(); showPanel(); }, 250);
      });
      badgeEl.addEventListener('dblclick', function () { clearTimeout(clickTimer); state.badge = false; updateBadge(); log('badge hidden - waStealth.badge(true) to show'); });
      window.addEventListener('resize', function () { var r = badgeEl.getBoundingClientRect(), p = clampPos(r.left, r.top); badgeEl.style.left = p.x + 'px'; badgeEl.style.top = p.y + 'px'; });
    }
    if (!state.badge) { badgeEl.style.display = 'none'; return; }
    badgeEl.style.display = 'flex';
    var ok = state.on && waHookCount() > 0;
    badgeEl.style.background = !state.on ? '#666' : (ok ? '#128c4a' : '#c62828');
    badgeEl.textContent = 'S';
    badgeEl.title = (!state.on ? 'Stealth OFF' : (ok ? 'Stealth ON v' + VERSION + ', ' + waHookCount() + ' WhatsApp + ' + (state.hooks.length - waHookCount()) + ' wa-js hooks, blocked ' + state.blocked : 'Stealth WARNING: WhatsApp receipt functions NOT hooked')) + ' - click for history, drag to move, double-click to hide';
  }

  // ---------- Panel: history + import/export ----------
  var panelEl = null, nameCache = {};
  function resolveName(jid) {
    if (!jid) return Promise.resolve('');
    if (nameCache[jid]) return Promise.resolve(nameCache[jid]);
    var done = function (n) { nameCache[jid] = n || jid; return nameCache[jid]; };
    try {
      if (window.WPP && window.WPP.contact && window.WPP.contact.get) {
        return Promise.resolve(window.WPP.contact.get(jid)).then(function (c) {
          return done(c && (c.name || c.pushname || c.verifiedName || c.formattedName));
        }).catch(function () { return done(null); });
      }
    } catch (e) {}
    return Promise.resolve(done(null));
  }
  function isMediaRecord(m) { return String(m.id).indexOf('media:') === 0 || MEDIA_TYPES.indexOf(m.type) > -1; }
  function showPanel() {
    if (panelEl) { panelEl.remove(); panelEl = null; return; }
    panelEl = document.createElement('div');
    panelEl.id = 'wa-stealth-panel';
    panelEl.style.cssText = 'position:fixed;left:64px;top:64px;z-index:99999;width:440px;max-width:92vw;max-height:80vh;overflow:auto;background:#111;color:#eee;font:12px system-ui;padding:12px;border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,.5)';
    panelEl.innerHTML = '<div id="was-drag" style="cursor:move;user-select:none;touch-action:none"><b>WA Stealth history</b><span style="float:right;cursor:pointer;padding:0 4px" id="was-close">x</span></div>' +
      '<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap">' +
      '<input id="was-q" placeholder="Search name, group, text" style="flex:1;min-width:160px;padding:5px;border-radius:6px;border:1px solid #444;background:#222;color:#eee">' +
      '<select id="was-type" style="padding:5px;border-radius:6px;background:#222;color:#eee"><option value="">Edited + deleted + media</option><option value="deleted">Deleted</option><option value="edited">Edited</option><option value="all">All captured</option></select>' +
      '<select id="was-chat" style="padding:5px;border-radius:6px;background:#222;color:#eee"><option value="">Groups + 1:1</option><option value="group">Groups only</option><option value="direct">1:1 only</option></select>' +
      '<label style="align-self:center"><input type="checkbox" id="was-show-ignored"> show ignored</label>' +
      '<input type="date" id="was-from" title="From date" style="padding:4px;border-radius:6px;background:#222;color:#eee">' +
      '<input type="date" id="was-to" title="To date" style="padding:4px;border-radius:6px;background:#222;color:#eee"></div>' +
      '<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap"><button id="was-export">Export filtered</button> <button id="was-export-all">Export all</button> <button id="was-import">Import</button> ' +
      '<button id="was-refresh">Refresh</button> <button id="was-del-filtered" style="color:#c62828">Delete filtered</button> <button id="was-clear" style="color:#c62828">Delete all</button>' +
      '<input type="file" id="was-file" accept=".json,application/json" style="display:none"></div>' +
      '<div id="was-count" style="color:#999;margin:4px 0"></div><div id="was-list">loading...</div>';
    document.body.appendChild(panelEl);
    idb.getSetting('panelPos').then(function (r) {
      if (r && r.v && panelEl) { panelEl.style.left = Math.max(0, Math.min(innerWidth - 120, r.v.x)) + 'px'; panelEl.style.top = Math.max(0, Math.min(innerHeight - 60, r.v.y)) + 'px'; }
    });
    var pdrag = null, dragEl = panelEl.querySelector('#was-drag');
    dragEl.addEventListener('pointerdown', function (e) {
      if (e.target.id === 'was-close') return;
      var r = panelEl.getBoundingClientRect(); pdrag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { dragEl.setPointerCapture(e.pointerId); } catch (er) {}
    });
    dragEl.addEventListener('pointermove', function (e) {
      if (!pdrag) return;
      panelEl.style.left = Math.max(0, Math.min(innerWidth - 120, e.clientX - pdrag.dx)) + 'px';
      panelEl.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - pdrag.dy)) + 'px';
    });
    dragEl.addEventListener('pointerup', function () {
      if (pdrag && panelEl) { var r = panelEl.getBoundingClientRect(); idb.putSetting('panelPos', { x: Math.round(r.left), y: Math.round(r.top) }); }
      pdrag = null;
    });
    panelEl.querySelector('#was-close').onclick = showPanel;
    panelEl.querySelector('#was-refresh').onclick = renderHistory;
    var qTimer = null;
    ['#was-q', '#was-type', '#was-chat', '#was-show-ignored', '#was-from', '#was-to'].forEach(function (sel) {
      // one listener (input fires for every control), debounced so typing doesn't re-render per keystroke
      panelEl.querySelector(sel).addEventListener('input', function () { clearTimeout(qTimer); qTimer = setTimeout(renderHistory, 150); });
    });
    panelEl.querySelector('#was-export').onclick = function () { exportRecords(window.__wasFiltered || [], null, 'filtered'); };
    panelEl.querySelector('#was-export-all').onclick = function () { window.waStealth.exportHistory(); };
    panelEl.querySelector('#was-del-filtered').onclick = function () {
      var list = window.__wasFiltered || [];
      waConfirm('Delete ' + list.length + ' filtered history entries?', function () {
        Promise.all(list.map(function (m) { return idb.del(m.id); })).then(renderHistory);
      });
    };
    panelEl.querySelector('#was-clear').onclick = function () {
      waConfirm('Delete ALL stealth history?', function () { idb.clear().then(renderHistory); });
    };
    var file = panelEl.querySelector('#was-file');
    panelEl.querySelector('#was-import').onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files[0]; file.value = '';
      if (f) window.waStealth.importHistory(f).then(function (n) { waInfo('Imported ' + n + ' entries.'); renderHistory(); }).catch(function (e) { waInfo('Import failed: ' + e.message); });
    };
    renderHistory();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function blobToDataURL(b) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsDataURL(b); }); }
  function dataURLToBlob(u) { return fetch(u).then(function (r) { return r.blob(); }); }
  // Blobs can't go through JSON.stringify, so media is converted to a data URL for export.
  function exportRecords(msgs, events, label) {
    return Promise.all((msgs || []).map(function (m) {
      if (!(m.blob instanceof Blob)) return m;
      var copy = {}; Object.keys(m).forEach(function (k) { if (k !== 'blob') copy[k] = m[k]; });
      return blobToDataURL(m.blob).then(function (u) { copy.dataUrl = u; return copy; });
    })).then(function (out) {
      var data = { app: 'wa-stealth', version: 4, exportedAt: nowISO(), messages: out };
      if (events) data.events = events;
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      saveBlob(blob, 'wa-stealth-history-' + (label ? label + '-' : '') + Date.now() + '.json');
      log('exported', out.length, 'messages');
      return data;
    });
  }

  function recordDay(m) { return localDay(toMs(m.deletedAt) || toMs(m.editedAt) || toMs(m.ts) || toMs(m.seenAt)); }
  function recordSortKey(m) { return toMs(m.deletedAt) || toMs(m.editedAt) || toMs(m.ts) || toMs(m.seenAt); }
  function renderHistory() {
    if (!panelEl) return;
    var q = (panelEl.querySelector('#was-q').value || '').toLowerCase();
    var type = panelEl.querySelector('#was-type').value;
    var chatType = panelEl.querySelector('#was-chat').value;
    var from = panelEl.querySelector('#was-from').value;
    var to = panelEl.querySelector('#was-to').value;
    var si = panelEl.querySelector('#was-show-ignored'); var showIgnored = !!(si && si.checked);
    Promise.all([idb.all(), idb.getSetting('ignoreList')]).then(function (rr) {
      var all = rr[0], ignoreList = (rr[1] && rr[1].v) || [];
      window.__wasIgnoreList = ignoreList;
      var msgs = (all || []).filter(function (m) {
        var media = String(m.id).indexOf('media:') === 0;
        if (type === 'deleted' && !m.deletedAt) return false;
        if (type === 'edited' && !m.editedAt) return false;
        if (!type && !media && !m.deletedAt && !m.editedAt && !(m.versions && m.versions.length > 1)) return false;
        if (!showIgnored && (ignoreList.indexOf(m.chatId) > -1 || ignoreList.indexOf(m.author) > -1)) return false;
        var isGroup = /@g\.us/.test(m.chatId || '');
        if (chatType === 'group' && !isGroup) return false;
        if (chatType === 'direct' && isGroup) return false;
        var d = recordDay(m);
        if (from && d && d < from) return false;
        if (to && d && d > to) return false;
        return true;
      });
      var jids = {};
      msgs.forEach(function (m) { if (m.chatId) jids[m.chatId] = 1; if (m.author) jids[m.author] = 1; });
      return Promise.all(Object.keys(jids).map(resolveName)).then(function () {
        if (q) msgs = msgs.filter(function (m) {
          var hay = [nameCache[m.chatId] || m.chatId, nameCache[m.author] || m.author, m.text,
            (m.versions || []).map(function (v) { return v.text; }).join(' ')].join(' ').toLowerCase();
          return hay.indexOf(q) > -1;
        });
        msgs.sort(function (a, b) { return recordSortKey(b) - recordSortKey(a); });
        window.__wasFiltered = msgs;
        if (!panelEl) return;
        var countEl = panelEl.querySelector('#was-count');
        if (countEl) countEl.textContent = msgs.length + ' entries' + (msgs.length > 200 ? ' (showing newest 200)' : '');
        var html = msgs.length ? '' : 'No entries match. Only messages seen while the script runs are captured.';
        msgs.slice(0, 200).forEach(function (m, i) {
          var who = nameCache[m.author] || nameCache[m.chatId] || m.author || m.chatId || 'Unknown';
          var chatLabel = m.chatId === 'status@broadcast' ? 'Status' : nameCache[m.chatId];
          var where = chatLabel && chatLabel !== who ? ' in ' + chatLabel : '';
          var ignored = ignoreList.indexOf(m.chatId) > -1 || ignoreList.indexOf(m.author) > -1;
          html += '<div style="border-top:1px solid #333;padding:6px 0">' +
            '<b>' + esc(who) + esc(where) + '</b> <span style="float:right"><span style="cursor:pointer;color:#ffd180" data-ignore="' + i + '">' + (ignored ? 'unignore' : 'ignore') + '</span> ' +
            (isMediaRecord(m) ? '<span style="cursor:pointer;color:#8ab4f8" data-media="' + i + '">view/play</span> ' : '') +
            '<span style="cursor:pointer;color:#ff8a80" data-del="' + i + '">delete</span></span><br>' +
            (m.deletedAt ? '<b style="color:#ff8a80">Deleted ' + esc(fmt(m.deletedAt)) + '</b><br>' : '') +
            (m.editedAt ? '<b style="color:#ffd180">Edited ' + esc(fmt(m.editedAt)) + '</b><br>' : '') +
            (m.ts ? '<span style="color:#999">sent ' + esc(fmt(m.ts)) + '</span><br>' : '');
          (m.versions || []).forEach(function (v) { var vt = String(v.text || ''); if (vt.length > 300) vt = vt.slice(0, 300) + '...'; html += '<div>' + esc(v.kind) + ' ' + esc(fmt(v.at)) + ': ' + esc(vt) + '</div>'; });
          html += '</div>';
        });
        var el = panelEl.querySelector('#was-list');
        if (!el) return;
        el.innerHTML = html;
        el.querySelectorAll('[data-ignore]').forEach(function (btn) {
          btn.onclick = function () {
            var m = msgs[Number(btn.getAttribute('data-ignore'))]; if (!m) return;
            var list = (window.__wasIgnoreList || []).slice();
            var already = list.indexOf(m.chatId) > -1 || list.indexOf(m.author) > -1;
            if (already) list = list.filter(function (j) { return j !== m.chatId && j !== m.author; });
            else [m.chatId, m.author].forEach(function (j) { if (j && list.indexOf(j) < 0) list.push(j); });
            idb.putSetting('ignoreList', list).then(renderHistory);
          };
        });
        el.querySelectorAll('[data-media]').forEach(function (btn) {
          btn.onclick = function () {
            var m = msgs[Number(btn.getAttribute('data-media'))]; if (!m) return;
            var p;
            if (m.blob instanceof Blob) p = Promise.resolve(m.blob);
            else if (String(m.text || '').indexOf('data:') === 0) p = dataURLToBlob(m.text); // records from v6.2
            else p = downloadBlob(String(m.id).replace(/^media:/, ''), m.chatId);
            p.then(openBlob).catch(function (e) { waInfo('Media unavailable (deleted or never downloaded): ' + e.message); });
          };
        });
        el.querySelectorAll('[data-del]').forEach(function (btn) {
          btn.onclick = function () { var m = msgs[Number(btn.getAttribute('data-del'))]; if (m) waConfirm('Delete this entry?', function () { idb.del(m.id).then(renderHistory); }); };
        });
      });
    });
  }

  // ---------- Media ----------
  function findMsgId(el) {
    var node = el;
    for (var i = 0; i < 8 && node; i++) {
      var id = node.getAttribute && (node.getAttribute('data-id') || node.getAttribute('data-msg-id'));
      if (id) return id;
      node = node.parentElement;
    }
    return null;
  }
  // Fully serialized ids look like "false_972...@c.us_3EB0...". Current WhatsApp Web puts only the bare
  // hash ("3EB0...") in the DOM data-id, so DOM ids are resolved to full ids through wa-js's MsgStore.
  function isSerializedId(id) { return /^(true|false)_[^_]+@[^_]+_.+/.test(id || ''); }
  function bareId(id) { id = String(id || ''); if (!isSerializedId(id)) return id; return id.split('_')[2] || id; }
  var msgIndex = null, msgIndexAt = 0;
  function msgModel(domId) {
    if (!domId) return null;
    var bare = bareId(domId);
    try {
      var store = window.WPP && window.WPP.whatsapp && window.WPP.whatsapp.MsgStore;
      if (!store) return null;
      if (msgIndex && msgIndex[bare]) return msgIndex[bare];
      if (!msgIndex || Date.now() - msgIndexAt > 50) { // on a miss, rebuild (at most every 50 ms within one pass)
        msgIndex = {}; msgIndexAt = Date.now();
        (store.getModelsArray ? store.getModelsArray() : (store.models || [])).forEach(function (m) { if (m && m.id && m.id.id) msgIndex[m.id.id] = m; });
      }
      return msgIndex[bare] || null;
    } catch (e) { return null; }
  }
  function fullId(domId) { if (isSerializedId(domId)) return domId; var m = msgModel(domId); return m ? serialize(m.id) : null; }
  // Own (outgoing) messages: from the model if available, else from the delivery-status label only outgoing bubbles have.
  function isOwnMsg(host, domId) {
    if (/^true_/.test(domId || '')) return true;
    var m = msgModel(domId); if (m && m.id) return !!m.id.fromMe;
    if (host.querySelector('[data-testid="tail-out"], [data-icon^="msg-check"], [data-icon^="msg-dblcheck"], [data-icon="msg-time"]')) return true;
    var meta = host.querySelector('[data-testid="msg-meta"]');
    return !!(meta && [].some.call(meta.querySelectorAll('[aria-label]'), function (e) { return /^\s*(read|delivered|sent|pending|played)\s*$/i.test(e.getAttribute('aria-label')); }));
  }
  // Locate a stored record for a DOM id: exact full id, else any record whose id contains "_<hash>".
  function findRecord(domId) {
    var full = fullId(domId);
    return (full ? idb.get(full) : Promise.resolve(null)).then(function (r) {
      if (r) return r;
      var bare = bareId(domId);
      return idb.all().then(function (all) { return (all || []).filter(function (m) { var s = String(m.id); return s === domId || s.indexOf('_' + bare) > -1 && s.indexOf('media:') !== 0; })[0] || null; });
    });
  }
  function downloadBlobRaw(messageId, chatId) {
    if (!window.WPP || !window.WPP.chat || !window.WPP.chat.downloadMedia) return Promise.reject(new Error('downloadMedia unavailable'));
    if (!isSerializedId(messageId)) { var f = fullId(messageId); if (f) messageId = f; }
    if (isSerializedId(messageId)) return window.WPP.chat.downloadMedia(messageId);
    var chat = window.WPP.chat.getActiveChat && window.WPP.chat.getActiveChat();
    var jid = chatId || (chat && serialize(chat.id));
    if (!jid) return Promise.reject(new Error('no active chat'));
    return Promise.resolve(window.WPP.chat.getMessages(jid, { count: 100 })).then(function (ms) {
      var hit = (ms || []).filter(function (m) { var s = serialize(m.id); return s && s.indexOf(messageId) > -1; })[0];
      if (!hit) throw new Error('message not in the last 100 of this chat');
      return window.WPP.chat.downloadMedia(serialize(hit.id));
    });
  }
  function downloadBlob(messageId, chatId) {
    return downloadBlobRaw(messageId, chatId).then(function (b) {
      // Store the Blob itself (IndexedDB supports Blobs). v6.2 stored a data URL cut at 2 MB, which corrupted larger files.
      var full = fullId(messageId) || messageId;
      var m = /^(?:true|false)_([^_]+)_/.exec(full);
      idb.put({ id: 'media:' + full, chatId: chatId || (m && m[1]) || '', type: b.type, blob: b, ts: Date.now(), seenAt: nowISO(),
        versions: [{ text: 'media captured ' + b.type + ' ' + b.size + ' bytes', at: nowISO(), kind: 'media' }] });
      return b;
    });
  }
  var BLOB_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'application/pdf': 'pdf' };
  function saveBlob(blob, name) {
    var a = document.createElement('a');
    var ext = BLOB_EXT[String(blob.type).split(';')[0]];
    a.href = URL.createObjectURL(blob); a.download = name || ('wa-media-' + Date.now() + (ext ? '.' + ext : ''));
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  // Shared full-screen overlay: closes on backdrop click, close button or Escape, and cleans up its listeners.
  function overlay(id, child, onClose) {
    var old = document.getElementById(id); if (old && old.__close) old.__close();
    var wrap = document.createElement('div');
    wrap.id = id;
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:2147483647;display:flex;align-items:center;justify-content:center;gap:8px';
    var btn = document.createElement('button'); btn.textContent = '\u00d7'; btn.title = 'Close (Esc)';
    btn.style.cssText = 'position:absolute;top:16px;right:16px;background:#333;color:#fff;border:0;border-radius:50%;width:32px;height:32px;font-size:20px;line-height:1;cursor:pointer';
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    function close() { if (!wrap.parentNode) return; document.removeEventListener('keydown', onKey, true); wrap.remove(); if (onClose) onClose(); }
    wrap.__close = close;
    btn.onclick = close;
    wrap.onclick = function (e) { if (e.target === wrap) close(); };
    document.addEventListener('keydown', onKey, true);
    wrap.appendChild(child); wrap.appendChild(btn); document.body.appendChild(wrap);
    return wrap;
  }
  function playBlob(blob) {
    var audio = document.createElement('audio');
    audio.controls = true; audio.autoplay = true; audio.src = URL.createObjectURL(blob);
    overlay('wa-stealth-player', audio, function () { audio.pause(); URL.revokeObjectURL(audio.src); });
  }
  // directUrl is a URL owned by WhatsApp (e.g. a thumbnail): shown but never revoked.
  function viewBlob(blob, directUrl) {
    var owned = !directUrl, url = directUrl || URL.createObjectURL(blob), media;
    var t = String(blob && blob.type || '');
    if (/^video/.test(t)) { media = document.createElement('video'); media.controls = true; media.autoplay = true; }
    else if (/^audio/.test(t)) { media = document.createElement('audio'); media.controls = true; media.autoplay = true; }
    else if (/pdf/.test(t)) { media = document.createElement('embed'); media.type = 'application/pdf'; media.style.width = '92vw'; media.style.height = '92vh'; }
    else if (/^image/.test(t) || directUrl) { media = document.createElement('img'); }
    else if (/^text\/|json|xml/.test(t)) { // .txt / .md / .csv / .json: show as plain text
      if (owned) URL.revokeObjectURL(url);
      var pre = document.createElement('pre');
      pre.style.cssText = 'max-width:92vw;max-height:88vh;overflow:auto;background:#111;color:#eee;padding:16px;border-radius:8px;font:13px/1.45 ui-monospace,monospace;white-space:pre-wrap;word-break:break-word;margin:0';
      pre.textContent = 'loading...';
      blob.text().then(function (s) { pre.textContent = s.length > 500000 ? s.slice(0, 500000) + '\n\n... (truncated; use Download for the full file)' : s; });
      overlay('wa-stealth-viewer', pre);
      return;
    }
    else { if (owned) URL.revokeObjectURL(url); saveBlob(blob); return; } // unknown type: just download it
    media.src = url; media.style.maxWidth = '92vw'; media.style.maxHeight = '92vh';
    overlay('wa-stealth-viewer', media, function () { if (media.pause) media.pause(); if (owned) URL.revokeObjectURL(url); });
  }
  function openBlob(b) { if (/^audio/.test(b.type)) playBlob(b); else viewBlob(b); }

  function addBtn(container, label, title, fn) {
    if (container.querySelector('[data-was="' + label + '"]')) return;
    if (!(container.dataset && container.dataset.wasAllowOwn) && isOwnMsg(container, container.getAttribute('data-id'))) return;
    var b = document.createElement('button');
    b.textContent = label; b.title = title; b.setAttribute('data-was', label);
    b.style.cssText = 'font:10px system-ui;margin:2px;padding:2px 6px;border-radius:8px;border:0;background:#128c4a;color:#fff;cursor:pointer;opacity:.9';
    if (!container.style.position) container.style.position = 'relative';
    container.style.overflow = 'visible';
    var off = container.querySelectorAll('[data-was]').length * 60;
    b.style.cssText += ';position:absolute;top:2px;left:calc(' + (container.dataset.wasLeft || '100%') + ' + ' + (8 + off) + 'px);z-index:99999;white-space:nowrap';
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); fn(b); });
    container.appendChild(b);
  }
  var AUDIO_SEL = '[data-testid*="audio"], [data-testid*="ptt"], [data-testid*="voice"]';
  // Image thumbnails are data: URLs on current WhatsApp Web, so match by testid rather than img[src^="blob:"].
  var MEDIA_SEL = '[data-testid="image-thumb"], [data-testid*="video"], [data-testid="document-thumb"], [data-testid*="sticker"], [data-testid*="media-download"], [data-testid*="download"], img[src^="blob:"], video';
  function decorate() {
    // Voice messages
    document.querySelectorAll(AUDIO_SEL).forEach(function (el) {
      var host = el.closest('[data-id]'); if (!host) return;
      var id = findMsgId(host); if (!id) return;
      if (!host.dataset.wasLeft) host.dataset.wasLeft = Math.round(el.getBoundingClientRect().right - host.getBoundingClientRect().left) + 'px';
      addBtn(host, 'Listen', 'Download and play here, no played receipt', function () {
        downloadBlob(id).then(playBlob).catch(function (e) {
          var pb = host.querySelector('button[aria-label*="play" i], [data-testid*="play" i]');
          var warn = waHookCount() ? '' : '\n\nWARNING: no receipt hooks are active, so native playback WILL send a "played" receipt.';
          if (pb) waConfirm('Stealth download failed: ' + e.message + '\n\nUse WhatsApp\'s own player instead?' + warn, function () { pb.click(); });
          else waInfo('Stealth play failed: ' + e.message);
        });
      });
    });
    // Images, videos, documents
    document.querySelectorAll(MEDIA_SEL).forEach(function (el) {
      if (el.closest('[data-was]')) return;
      var host = el.closest('[data-id]'); if (!host) return;
      var id = findMsgId(host); if (!id) return;
      if (host.querySelector(AUDIO_SEL) || host.querySelector('[data-was="View"]')) return;
      if (!host.dataset.wasLeft) host.dataset.wasLeft = Math.round(el.getBoundingClientRect().right - host.getBoundingClientRect().left) + 'px';
      addBtn(host, 'View', 'Download-first viewer, no open/read mark', function () {
        downloadBlob(id).then(viewBlob).catch(function (e) {
          var imgEl = el.tagName === 'IMG' ? el : host.querySelector('[data-testid="image-thumb"] img, img[src^="blob:"], img[src^="data:"]');
          if (imgEl && imgEl.src) viewBlob(new Blob([], { type: 'image/jpeg' }), imgEl.src); // low-res thumbnail fallback
          else waInfo('View failed: ' + e.message);
        });
      });
      addBtn(host, 'Download', 'Download without opening', function () {
        downloadBlob(id).then(function (b) { saveBlob(b); }).catch(function (e) { waInfo('Download failed: ' + e.message); });
      });
    });
    // Edited / deleted messages: show captured history
    document.querySelectorAll('[data-testid="msg-container"]').forEach(function (host) {
      var t = host.textContent || '';
      if (!/This message was deleted|You deleted this message|\bEdited\b/i.test(t)) return;
      var hid = findMsgId(host); if (!hid) return;
      host.dataset.wasLeft = '100%'; host.dataset.wasAllowOwn = '1';
      addBtn(host, 'History', 'Show captured prior versions', function () {
        findRecord(hid).then(function (m) {
          if (!m) { waInfo('Nothing was captured for this message before it was edited/deleted.'); return; }
          return resolveName(m.author || m.chatId).then(function (who) {
            var lines = (m.versions || []).map(function (v) {
              var s = String(v.text || ''); if (s.length > 500) s = s.slice(0, 500) + '...';
              return v.kind + ' ' + fmt(v.at) + ':\n' + s;
            });
            waInfo((who || 'Unknown') + (m.deletedAt ? '\nDeleted ' + fmt(m.deletedAt) : '') + '\n\n' + (lines.join('\n\n') || '(no prior version captured)'));
          });
        });
      });
    });
    // View-once placeholders: explain, never bypass
    document.querySelectorAll('[data-testid*="view-once"], [data-testid*="view_once"]').forEach(function (el) {
      var host = el.parentElement; if (!host) return;
      addBtn(host, 'view-once?', 'Why this cannot open on web', function () { waInfo('View-once media cannot be opened on WhatsApp Web, phone only. Stealth does not bypass this.'); });
    });
  }

  // DOM fallback: records visible messages (insert-only) and catches "deleted" placeholders even if the WPP event is missed.
  var domSeen = {};
  function domScan() {
    document.querySelectorAll('[data-id]').forEach(function (el) {
      var domId = el.getAttribute('data-id'); if (!domId || /\s/.test(domId)) return;
      if (el.parentElement && el.parentElement.closest('[data-id]')) return; // only the outermost message node
      var textEl = el.querySelector('[data-testid="selectable-text"], .selectable-text');
      var txt;
      if (textEl) txt = (textEl.innerText || textEl.textContent || '').trim();
      else { var c = el.cloneNode(true); c.querySelectorAll('[data-was]').forEach(function (n) { n.remove(); }); txt = (c.textContent || '').trim(); }
      txt = txt.slice(0, 2000);
      if (/^(this message was deleted|you deleted this message)/i.test((el.textContent || '').trim()) || /this message was deleted/i.test(txt)) {
        if (!domSeen[domId + ':deleted']) {
          domSeen[domId + ':deleted'] = 1;
          findRecord(domId).then(function (rec) {
            var rid = (rec && rec.id) || fullId(domId);
            if (rid) recordRevoke({ refId: rid, type: 'dom-observed' });
          });
        }
        return;
      }
      var id = fullId(domId);
      if (!id) return; // can't key it reliably yet (wa-js not ready); the next scan will retry
      if (txt && domSeen[domId] !== txt) {
        domSeen[domId] = txt;
        var model = msgModel(domId);
        if (model && model.type && model.type !== 'chat' && !model.caption) return; // media without caption: nothing to keep
        recordMessage({ id: id, body: (model && (model.body && model.type === 'chat' ? model.body : model.caption)) || txt, type: (model && model.type) || 'chat',
          t: model && model.t, author: model && serialize(model.author || model.from) }, model && serialize(model.id && model.id.remote), { insertOnly: true, source: 'dom' });
      }
    });
  }

  var decorateTimer = null;
  function observe() {
    if (!document.body) { setTimeout(observe, 500); return; }
    updateBadge(); decorate(); domScan();
    new MutationObserver(function (muts) {
      // ignore mutations caused only by our own UI
      var ours = muts.every(function (mu) { var t = mu.target; return t && t.closest && t.closest('#wa-stealth-panel, #wa-stealth-badge, #wa-stealth-confirm, #wa-stealth-viewer, #wa-stealth-player'); });
      if (ours) return;
      clearTimeout(decorateTimer);
      decorateTimer = setTimeout(function () { try { decorate(); domScan(); } catch (e) { log('decorate error', e); } }, 800);
    }).observe(document.body, { childList: true, subtree: true });
  }

  // ---------- Public API ----------
  window.waStealth = {
    version: VERSION,
    on: function () { state.on = true; updateBadge(); return this.status(); },
    off: function () { state.on = false; updateBadge(); log('OFF'); return this.status(); },
    badge: function (show) { state.badge = show !== false; updateBadge(); return state.badge; },
    status: function () {
      var s = { version: VERSION, on: state.on, wppReady: state.wppReady, internalHooks: waHookCount(), hooks: state.hooks.slice(), blocked: state.blocked, eventsBound: eventsBound, events: Object.assign({}, state.counts), db: DB_NAME };
      log('status', s);
      if (!s.internalHooks) log('WARNING: WhatsApp receipt functions not hooked = do not trust stealth.');
      return s;
    },
    history: function () { if (!panelEl) showPanel(); return idb.all(); },
    exportHistory: function () {
      return Promise.all([idb.all(), idb.events()]).then(function (r) { return exportRecords(r[0] || [], r[1] || [], ''); });
    },
    importHistory: function (fileOrData) {
      var read = (fileOrData && typeof fileOrData.text === 'function') ? fileOrData.text() : Promise.resolve(typeof fileOrData === 'string' ? fileOrData : JSON.stringify(fileOrData));
      return read.then(function (txt) {
        var data = JSON.parse(txt);
        if (!data || !Array.isArray(data.messages)) throw new Error('not a wa-stealth export');
        var n = 0;
        var jobs = data.messages.filter(function (m) { return m && m.id; }).map(function (m) {
          n++;
          var prep = m.dataUrl ? dataURLToBlob(m.dataUrl).then(function (b) { m.blob = b; delete m.dataUrl; return m; }) : Promise.resolve(m);
          return prep.then(function (rec) {
            return withLock(rec.id, function () {
              return idb.get(rec.id).then(function (old) {
                if (!old) return idb.put(rec);
                // merge: keep every distinct version, keep deletion/edit markers from either side
                var seen = {}, merged = [];
                (old.versions || []).concat(rec.versions || []).forEach(function (v) { var k = v.kind + '|' + v.at + '|' + v.text; if (!seen[k]) { seen[k] = 1; merged.push(v); } });
                merged.sort(function (a, b) { return toMs(a.at) - toMs(b.at); });
                old.versions = merged;
                old.deletedAt = old.deletedAt || rec.deletedAt || null;
                old.editedAt = old.editedAt || rec.editedAt || null;
                if (!old.blob && rec.blob) old.blob = rec.blob;
                return idb.put(old);
              });
            });
          });
        });
        return Promise.all(jobs).then(function () {
          return idb.events().then(function (existing) {
            var have = {}; (existing || []).forEach(function (e) { have[e.kind + '|' + e.id + '|' + e.at] = 1; });
            return Promise.all((data.events || []).filter(function (ev) { return !have[ev.kind + '|' + ev.id + '|' + ev.at]; })
              .map(function (ev) { var c = Object.assign({}, ev); delete c.eid; return idb.event(c); }));
          });
        }).then(function () { log('imported', n, 'messages'); return n; });
      });
    },
    download: function (messageId) { return downloadBlob(messageId).then(function (b) { saveBlob(b); return b; }); },
    play: function (messageId) { return downloadBlob(messageId).then(playBlob); },
    view: function (messageId) { return downloadBlob(messageId).then(viewBlob); },
    _test: { recordMessage: recordMessage, recordEdit: recordEdit, recordRevoke: recordRevoke, idb: idb, domScan: domScan, decorate: decorate, renderHistory: renderHistory, installHooks: installHooks }
  };

  waitForWPP(); observe();
  setInterval(updateBadge, 5000);
  log('loaded v' + VERSION + ', stealth ON. waStealth.status() to verify. Badge on the left edge; click it for history.');
})();
