// ==UserScript==
// @name         WA Stealth Read
// @namespace    https://web.whatsapp.com/
// @version      6.2.0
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
  var state = { on: true, hooks: [], blocked: 0, wppReady: false, badge: true, events: [] };
  function log() { console.log.apply(console, ['[wa-stealth]'].concat([].slice.call(arguments))); }
  function nowISO() { return new Date().toISOString(); }
  function fmt(ts) { try { return new Date(ts).toLocaleString('en-GB', { hour12: false }); } catch (e) { return String(ts); } }

  // ---------- IndexedDB history ----------
  var capturedBlobs = [];
  try {
    var origCreate = URL.createObjectURL.bind(URL);
    URL.createObjectURL = function (obj) {
      var url = origCreate(obj);
      try { if (obj && obj.type && /audio|ogg|opus|image|pdf|octet/.test(obj.type)) { capturedBlobs.push({ url: url, blob: obj, t: Date.now() }); log('captured blob', obj.type, obj.size); } } catch (e) {}
      return url;
    };
  } catch (e) {}
  try {
    var origFetch = window.fetch.bind(window);
    window.fetch = function () {
      return origFetch.apply(null, arguments).then(function (res) {
        try {
          var ct = res.headers && res.headers.get('content-type') || '';
          if (/audio|ogg|opus|image|pdf|octet/.test(ct)) { res.clone().blob().then(function (b) { capturedBlobs.push({ url: res.url, blob: b, t: Date.now() }); log('captured fetch audio', ct, b.size); }); }
        } catch (e) {}
        return res;
      });
    };
  } catch (e) {}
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
    return dbPromise;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), req = fn(t.objectStore(store));
        t.oncomplete = function () { res(req && req.result); };
        t.onerror = function () { rej(t.error); };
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

  function msgText(m) {
    if (!m) return '';
    return m.body || m.caption || m.text || (m.msg && (m.msg.body || m.msg.caption)) || '';
  }
  function msgId(m) {
    if (!m) return '';
    var id = m.id || (m.msg && m.msg.id) || '';
    return String(id && id._serialized ? id._serialized : id);
  }
  function snapshot(m, chatId) {
    return {
      id: msgId(m), chatId: String(chatId || m.chatId || m.from || m.to || ''),
      author: String(m.author || m.from || ''), type: m.type || (m.msg && m.msg.type) || 'chat',
      text: msgText(m), ts: (m.t ? m.t * 1000 : (m.timestamp ? m.timestamp * 1000 : Date.now())),
      seenAt: nowISO(), versions: [], deletedAt: null, editedAt: null
    };
  }
  function recordMessage(m, chatId) {
    var snap = snapshot(m, chatId);
    if (!snap.id) return Promise.resolve();
    return idb.get(snap.id).then(function (old) {
      if (!old) { snap.versions = [{ text: snap.text, at: snap.seenAt, kind: 'original' }]; return idb.put(snap); }
      if (old.text !== snap.text && snap.text) {
        old.versions.push({ text: snap.text, at: nowISO(), kind: 'edit-observed' });
        old.text = snap.text; old.editedAt = nowISO();
        return idb.put(old);
      }
    });
  }
  function recordEdit(ev) {
    var m = ev.msg || ev, id = String(ev.id || msgId(m)), newText = msgText(m);
    return idb.get(id).then(function (old) {
      var at = nowISO();
      if (!old) { old = snapshot(m, ev.chat); old.id = id; old.versions = [{ text: '(prior version not captured)', at: at, kind: 'unknown-prior' }]; }
      if (newText && old.text !== newText) old.versions.push({ text: newText, at: at, kind: 'edit' });
      old.text = newText || old.text; old.editedAt = at;
      return idb.put(old).then(function () { return idb.event({ kind: 'edit', id: id, at: at, text: newText }); });
    });
  }
  function recordRevoke(ev) {
    var id = String((ev.refId && (ev.refId._serialized || ev.refId)) || ev.id && (ev.id._serialized || ev.id) || '');
    var at = nowISO();
    return idb.get(id).then(function (old) {
      if (!old) old = { id: id, chatId: String(ev.from || ev.to || ''), author: String(ev.author || ev.from || ''), type: 'revoked', text: '(content not captured before deletion)', ts: Date.now(), seenAt: at, versions: [] };
      old.deletedAt = at; old.revokeType = ev.type || 'revoke';
      return idb.put(old).then(function () { return idb.event({ kind: 'delete', id: id, at: at, type: old.revokeType }); });
    });
  }

  // ---------- Layer 1 visibility ----------
  try {
    Object.defineProperty(document, 'visibilityState', { get: function () { return state.on ? 'hidden' : 'visible'; } });
    Object.defineProperty(document, 'hidden', { get: function () { return state.on; } });
    var origHasFocus = document.hasFocus.bind(document);
    document.hasFocus = function () { return state.on ? false : origHasFocus(); };
    ['visibilitychange', 'focus', 'blur'].forEach(function (e) {
      window.addEventListener(e, function (ev) { if (state.on) ev.stopImmediatePropagation(); }, true);
    });
  } catch (e) { log('visibility spoof failed', e); }

  // ---------- Layer 2 fetch ----------
  try {
    var origFetch = window.fetch;
    window.fetch = function (u, o) {
      if (state.on && /presence|typing|receipt|seen|played/i.test(String(u))) {
        state.blocked++; return Promise.resolve(new Response('{}', { status: 200 }));
      }
      return origFetch(u, o);
    };
  } catch (e) { log('fetch block failed', e); }

  // ---------- Layer 3 hooks ----------
  var HOOK_NAMES = ['sendSeen', 'markSeen', 'markChatRead', 'markIsRead', 'markMessageAsRead', 'sendPlayedReceipt', 'markPlayed', 'sendReceipt'];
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
      if (obj[name] !== wrapped) Object.defineProperty(obj, name, { value: wrapped, writable: true, configurable: true, enumerable: true });
      if (obj[name] !== wrapped) { log('hook not writable', path, name); return; }
      state.hooks.push(path + '.' + name);
    } catch (e) { log('hook failed', path, name, e); }
  }
  var eventsBound = false;
  function bindEvents() {
    if (eventsBound || !window.WPP || !window.WPP.on) return;
    eventsBound = true;
    try {
      window.WPP.on('chat.new_message', function (m) { state.events.push('new'); recordMessage(m); });
      window.WPP.on('chat.msg_edited', function (ev) { state.events.push('edit'); recordEdit(ev); });
      window.WPP.on('chat.msg_revoke', function (ev) { state.events.push('revoke'); recordRevoke(ev); });
      log('history events bound: chat.new_message, chat.msg_edited, chat.msg_revoke');
    } catch (e) { log('event bind failed', e); eventsBound = false; }
  }
  function installHooks() {
    if (!window.WPP || state.hooks.length >= 6) return;
    state.wppReady = true; bindEvents();
    HOOK_NAMES.forEach(function (n) { hookFn(window.WPP.chat, n, 'WPP.chat'); });
    try {
      var wa = window.WPP.whatsapp || {};
      Object.keys(wa).forEach(function (mod) {
        var m = wa[mod];
        if (m && (typeof m === 'object' || typeof m === 'function')) HOOK_NAMES.forEach(function (n) { hookFn(m, n, 'WPP.whatsapp.' + mod); });
      });
    } catch (e) { log('scan failed', e); }
    updateBadge();
    if (state.hooks.length) log('hooks active:', state.hooks.join(', '));
    else log('WARNING: no hooks found. Stealth NOT reliable.');
  }
  function waitForWPP(tries) {
    tries = tries || 0;
    if (window.WPP && (window.WPP.isReady || window.WPP.chat)) {
      if (window.WPP.loader && window.WPP.loader.onReady) window.WPP.loader.onReady(installHooks);
      else installHooks();
      setTimeout(installHooks, 5000); setTimeout(installHooks, 20000); setInterval(function(){ if(state.hooks.length<6) installHooks(); updateBadge(); }, 60000);
    } else if (tries < 60) setTimeout(function () { waitForWPP(tries + 1); }, 1000);
    else { log('WARNING: WA-JS never ready'); updateBadge(); }
  }

  // ---------- Badge ----------
  var badgeEl = null;
  function updateBadge() {
    if (!document.body) return;
    if (!badgeEl) {
      badgeEl = document.createElement('div');
      badgeEl.id = 'wa-stealth-badge';
      badgeEl.title = 'WA Stealth - click for status, double-click to toggle badge';
      badgeEl.style.cssText = 'position:relative;margin:6px auto;z-index:99999;width:40px;height:40px;flex:none;border-radius:50%;cursor:pointer;color:#fff;background:#555;pointer-events:auto;display:flex;align-items:center;justify-content:center;font:600 13px system-ui;box-shadow:0 1px 4px rgba(0,0,0,.25)';
      badgeEl.title = 'Stealth - drag to move, click for history';
      idb.getSetting('badgePos').then(function (r) {
        if (r && r.v) { badgeEl.style.position = 'fixed'; badgeEl.style.left = r.v.x + 'px'; badgeEl.style.top = r.v.y + 'px'; badgeEl.style.margin = '0'; document.body.appendChild(badgeEl); }
      });
      var drag = null, dragged = false;
      badgeEl.addEventListener('pointerdown', function (e) {
        var r = badgeEl.getBoundingClientRect();
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY };
        dragged = false; badgeEl.setPointerCapture(e.pointerId);
      });
      badgeEl.addEventListener('pointermove', function (e) {
        if (!drag) return;
        if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 5) dragged = true;
        if (!dragged) return;
        badgeEl.style.position = 'fixed'; badgeEl.style.margin = '0';
        badgeEl.style.left = Math.max(0, Math.min(innerWidth - 44, e.clientX - drag.dx)) + 'px';
        badgeEl.style.top = Math.max(0, Math.min(innerHeight - 44, e.clientY - drag.dy)) + 'px';
        document.body.appendChild(badgeEl);
      });
      badgeEl.addEventListener('pointerup', function () {
        if (drag && dragged) {
          var r = badgeEl.getBoundingClientRect();
          idb.putSetting('badgePos', { x: Math.round(r.left), y: Math.round(r.top) });
          log('badge position saved', Math.round(r.left), Math.round(r.top));
        }
        drag = null;
      });
      badgeEl.addEventListener('click', function () { if (dragged) { dragged = false; return; } window.waStealth.status(); showPanel(); });
      badgeEl.addEventListener('dblclick', function () { badgeEl.style.display = 'none'; });
      var nav = document.querySelector('header');
      if (nav && nav.getBoundingClientRect().width < 90) nav.appendChild(badgeEl);
      else { badgeEl.style.position = 'fixed'; badgeEl.style.left = '12px'; badgeEl.style.top = '38%'; document.body.appendChild(badgeEl); }
    }
    if (!state.badge) { badgeEl.style.display = 'none'; return; }
    badgeEl.style.display = 'flex';
    var ok = state.on && state.hooks.length > 0;
    badgeEl.style.background = !state.on ? '#666' : (ok ? '#128c4a' : '#c62828');
    badgeEl.textContent = 'S'; badgeEl.title = !state.on ? 'Stealth OFF - click for history' : (ok ? 'Stealth ON v6.2.0, ' + state.hooks.length + ' hooks, blocked ' + state.blocked + ' - click for history' : 'Stealth WARNING no hooks - click for history');
  }

  // ---------- Panel: history + import/export ----------
  var panelEl = null, nameCache = {};
  function resolveName(jid) {
    if (!jid) return '';
    if (nameCache[jid]) return Promise.resolve(nameCache[jid]);
    var done = function (n) { nameCache[jid] = n || jid; return nameCache[jid]; };
    try {
      if (window.WPP && window.WPP.contact && window.WPP.contact.get) {
        return window.WPP.contact.get(jid).then(function (c) {
          return done(c && (c.name || c.pushname || c.verifiedName || c.formattedName));
        }).catch(function () { return done(null); });
      }
    } catch (e) {}
    return Promise.resolve(done(null));
  }
  function showPanel() {
    if (panelEl) { panelEl.remove(); panelEl = null; return; }
    panelEl = document.createElement('div');
    panelEl.style.cssText = 'position:fixed;left:64px;top:64px;z-index:99999;width:440px;max-width:92vw;max-height:80vh;overflow:auto;background:#111;color:#eee;font:12px system-ui;padding:12px;border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,.5)';
    panelEl.innerHTML = '<div id="was-drag" style="cursor:move;user-select:none"><b>WA Stealth history</b></div>' + '<span style="float:right;cursor:pointer;margin-top:-18px" id="was-close">x</span>' +
      '<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap">' +
      '<input id="was-q" placeholder="Search name, group, text" style="flex:1;min-width:160px;padding:5px;border-radius:6px;border:1px solid #444;background:#222;color:#eee">' +
      '<select id="was-type" style="padding:5px;border-radius:6px;background:#222;color:#eee"><option value="">All</option><option value="deleted">Deleted</option><option value="edited">Edited</option><option value="all">All captured</option></select><select id="was-chat" style="padding:5px;border-radius:6px;background:#222;color:#eee"><option value="">Groups + 1:1</option><option value="group">Groups only</option><option value="direct">1:1 only</option></select><label style="align-self:center"><input type="checkbox" id="was-show-ignored"> show ignored</label>' +
      '<input type="date" id="was-from" title="From date" style="padding:4px;border-radius:6px;background:#222;color:#eee">' +
      '<input type="date" id="was-to" title="To date" style="padding:4px;border-radius:6px;background:#222;color:#eee"></div>' +
      '<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap"><button id="was-export">Export filtered</button> <button id="was-import">Import</button> ' +
      '<button id="was-refresh">Refresh</button> <button id="was-del-filtered" style="color:#ff8a80">Delete filtered</button> <button id="was-clear" style="color:#ff8a80">Delete all</button>' +
      '<input type="file" id="was-file" accept=".json" style="display:none"></div>' +
      '<div id="was-count" style="color:#999;margin:4px 0"></div><div id="was-list">loading...</div>';
    document.body.appendChild(panelEl);
    idb.getSetting('panelPos').then(function (r) { if (r && r.v && panelEl) { panelEl.style.left = r.v.x + 'px'; panelEl.style.top = r.v.y + 'px'; } });
    var pdrag = null;
    panelEl.querySelector('#was-drag').addEventListener('pointerdown', function (e) {
      var r = panelEl.getBoundingClientRect(); pdrag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      e.target.setPointerCapture(e.pointerId);
    });
    panelEl.querySelector('#was-drag').addEventListener('pointermove', function (e) {
      if (!pdrag) return;
      panelEl.style.left = Math.max(0, e.clientX - pdrag.dx) + 'px';
      panelEl.style.top = Math.max(0, e.clientY - pdrag.dy) + 'px';
    });
    panelEl.querySelector('#was-drag').addEventListener('pointerup', function () {
      if (pdrag) { var r = panelEl.getBoundingClientRect(); idb.putSetting('panelPos', { x: Math.round(r.left), y: Math.round(r.top) }); }
      pdrag = null;
    });
    panelEl.querySelector('#was-close').onclick = showPanel;
    panelEl.querySelector('#was-refresh').onclick = renderHistory;
    ['#was-q', '#was-type', '#was-chat', '#was-show-ignored', '#was-from', '#was-to'].forEach(function (sel) {
      panelEl.querySelector(sel).addEventListener('input', renderHistory);
      panelEl.querySelector(sel).addEventListener('change', renderHistory);
    });
    panelEl.querySelector('#was-export').onclick = function () { exportFiltered(); };
    panelEl.querySelector('#was-del-filtered').onclick = function () {
      waConfirm('Delete filtered history entries?', function(){
      Promise.all((window.__wasFiltered || []).map(function (m) { return idb.del(m.id); })).then(renderHistory);
      });
    };
    panelEl.querySelector('#was-clear').onclick = function () {
      waConfirm('Delete ALL stealth history?', function(){
      idb.clear().then(renderHistory);
      });
    };
    var file = panelEl.querySelector('#was-file');
    panelEl.querySelector('#was-import').onclick = function () { file.click(); };
    file.onchange = function () { if (file.files[0]) window.waStealth.importHistory(file.files[0]).then(renderHistory); };
    renderHistory();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function exportFiltered() {
    var data = { app: 'wa-stealth', version: 3, exportedAt: nowISO(), messages: window.__wasFiltered || [] };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    blob.name = 'wa-stealth-history-filtered-' + Date.now() + '.json'; saveBlob(blob);
  }

  function waConfirm(msg, cb) {
    var old=document.getElementById('wa-stealth-confirm'); if(old) old.remove();
    var d=document.createElement('div'); d.id='wa-stealth-confirm';
    d.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:2147483647;display:flex;align-items:center;justify-content:center';
    d.innerHTML='<div style="background:#1f2c34;color:#e9edef;padding:20px;border-radius:12px;max-width:320px;font:14px sans-serif"><div style="margin-bottom:16px">'+msg+'</div><button id="was-ok" style="background:#f15c6d;color:#fff;border:0;padding:8px 16px;border-radius:8px;margin-right:8px;cursor:pointer">OK</button><button id="was-cancel" style="background:#2a3942;color:#e9edef;border:0;padding:8px 16px;border-radius:8px;cursor:pointer">Cancel</button></div>';
    document.body.appendChild(d);
    d.querySelector('#was-ok').onclick=function(){d.remove();cb();};
    d.querySelector('#was-cancel').onclick=function(){d.remove();};
    d.onclick=function(e){if(e.target===d)d.remove();};
  }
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
        if (type === 'deleted' && !m.deletedAt) return false;
        if (type === 'edited' && !m.editedAt) return false;
        if (!showIgnored && (ignoreList.indexOf(m.chatId) > -1 || ignoreList.indexOf(m.author) > -1)) return false;
        var isGroup = /@g\.us/.test(m.chatId || '');
        if (chatType === 'group' && !isGroup) return false;
        if (chatType === 'direct' && isGroup) return false;
        if (String(m.id).indexOf('media:')===0) return true; if (!type && !m.deletedAt && !m.editedAt && !(m.versions && m.versions.length > 1)) return false;
        var d = new Date(m.deletedAt || m.editedAt || m.ts).toISOString().slice(0, 10);
        if (from && d < from) return false;
        if (to && d > to) return false;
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
        msgs.sort(function (a, b) { return (b.deletedAt || b.editedAt || b.ts || '') < (a.deletedAt || a.editedAt || a.ts || '') ? -1 : 1; });
        window.__wasFiltered = msgs;
        var countEl = panelEl.querySelector('#was-count');
        if (countEl) countEl.textContent = msgs.length + ' entries';
        var html = msgs.length ? '' : 'No entries match. Only messages seen while script runs are captured.';
        msgs.slice(0, 200).forEach(function (m, i) {
          var who = nameCache[m.author] || nameCache[m.chatId] || m.chatId || 'Unknown';
          var chatLabel = m.chatId === 'status@broadcast' ? 'Status' : nameCache[m.chatId];
          var where = chatLabel && chatLabel !== who ? ' in ' + chatLabel : '';
          html += '<div style="border-top:1px solid #333;padding:6px 0">' +
            '<b>' + esc(who) + esc(where) + '</b> <span style="float:right"><span style="cursor:pointer;color:#ffd180" data-ignore="' + i + '">' + ((window.__wasIgnoreList||[]).indexOf(m.chatId)>-1||(window.__wasIgnoreList||[]).indexOf(m.author)>-1 ? 'unignore' : 'ignore') + '</span> <span style="cursor:pointer;color:#8ab4f8" data-media="' + i + '">view/play</span> <span style="cursor:pointer;color:#ff8a80" data-del="' + i + '">delete</span></span><br>' +
            (m.deletedAt ? '<b style="color:#ff8a80">Deleted ' + esc(fmt(m.deletedAt)) + '</b><br>' : '') +
            (m.editedAt ? '<b style="color:#ffd180">Edited ' + esc(fmt(m.editedAt)) + '</b><br>' : '') +
            '<span style="color:#999">sent ' + esc(fmt(m.ts)) + '</span><br>';
          (m.versions || []).forEach(function (v) { var vt=String(v.text||''); if(vt.length>300) vt=vt.slice(0,300)+'...'; html += '<div>' + esc(v.kind) + ' ' + esc(fmt(v.at)) + ': ' + esc(vt) + '</div>'; }); if(String(m.text||'').indexOf('data:')===0) html += '<div>media captured</div>';
          html += '</div>';
        });
        var el = panelEl && panelEl.querySelector('#was-list');
        if (el) {
          el.innerHTML = html;
          el.querySelectorAll('[data-ignore]').forEach(function (btn) {
            btn.onclick = function () {
              var m = msgs[Number(btn.getAttribute('data-ignore'))]; if (!m) return;
              var list = window.__wasIgnoreList || [];
              var already = list.indexOf(m.chatId) > -1 || list.indexOf(m.author) > -1;
              if (already) list = list.filter(function (j) { return j !== m.chatId && j !== m.author; });
              else [m.chatId, m.author].forEach(function (j) { if (j && list.indexOf(j) < 0) list.push(j); });
              idb.putSetting('ignoreList', list).then(renderHistory);
            };
          });
          el.querySelectorAll('[data-media]').forEach(function (btn) {
            btn.onclick = function () {
              var m = msgs[Number(btn.getAttribute('data-media'))]; if (!m) return;
              if(String(m.text||'').indexOf('data:')===0){ fetch(m.text).then(function(r){return r.blob();}).then(function(b){ if(/^audio/.test(b.type)) playBlob(b); else viewBlob(b); }); return; } downloadBlob(m.id, m.chatId).then(function (b) {
                if (/^audio/.test(b.type)) playBlob(b); else viewBlob(b);
              }).catch(function (e) { waConfirm('Media unavailable (deleted or not downloaded): ' + e.message, function(){}); });
            };
          });
          el.querySelectorAll('[data-del]').forEach(function (btn) {
            btn.onclick = function () { var m = msgs[Number(btn.getAttribute('data-del'))]; if (m) waConfirm('Delete this entry?', function(){ idb.del(m.id).then(renderHistory); }); };
          });
        }
      });
    });
  }

  // ---------- Media buttons ----------
  function findMsgId(el) {
    var node = el;
    for (var i = 0; i < 8 && node; i++) {
      var id = node.getAttribute && (node.getAttribute('data-id') || node.getAttribute('data-msg-id'));
      if (id) return id;
      node = node.parentElement;
    }
    return null;
  }
  function downloadBlob(messageId, chatId) { return downloadBlobRaw(messageId, chatId).then(function(b){ try{ var r=new FileReader(); r.onload=function(){ idb.put({id:'media:'+messageId,text:String(r.result).slice(0,2000000),type:b.type,seenAt:nowISO(),versions:[{text:'media captured '+b.type+' '+b.size,at:nowISO(),kind:'media'}]}); }; r.readAsDataURL(b);}catch(e){} return b; }); } function downloadBlobRaw(messageId, chatId) {
    if (!window.WPP || !window.WPP.chat || !window.WPP.chat.downloadMedia) return Promise.reject(new Error('downloadMedia unavailable'));
    if (messageId && messageId.indexOf('@') > -1 && !chatId) return window.WPP.chat.downloadMedia(messageId);
    var chat = window.WPP.chat.getActiveChat && window.WPP.chat.getActiveChat();
    var jid = chatId || (chat && chat.id._serialized);
    if (!jid) return Promise.reject(new Error('no active chat'));
    return window.WPP.chat.getMessages(jid, { count: 100 }).then(function (ms) {
      var hit = (ms || []).filter(function (m) { return m.id && m.id._serialized && m.id._serialized.indexOf(messageId) > -1; })[0];
      var full = hit ? hit.id._serialized : ('false_' + jid + '_' + messageId);
      log('downloadMedia', messageId, '->', full, hit ? hit.type : 'not in last 100');
      return window.WPP.chat.downloadMedia(full);
    });
  }
  function saveBlob(blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = blob.name || ('wa-media-' + Date.now());
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function playBlob(blob) {
    var old = document.getElementById('wa-stealth-player'); if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'wa-stealth-player';
    wrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:2147483647;display:flex;align-items:center;justify-content:center'; // = 'position:fixed;left:50%;bottom:48px;transform:translateX(-50%);z-index:99999;background:#111;padding:8px;border-radius:10px;display:flex;gap:8px;align-items:center';
    var audio = document.createElement('audio');
    audio.controls = true; audio.autoplay = true; audio.src = URL.createObjectURL(blob);
    var close = document.createElement('button'); close.textContent = '\u00d7'; close.title='Close'; close.style.cssText='background:#333;color:#fff;border:0;border-radius:50%;width:28px;height:28px;font-size:18px;line-height:1;cursor:pointer;flex:none';
    close.onclick = function () { audio.pause(); URL.revokeObjectURL(audio.src); wrap.remove(); };
    wrap.appendChild(audio); wrap.appendChild(close); document.body.appendChild(wrap);
    setTimeout(function () {
      document.addEventListener('click', function handler(e) {
        if (!wrap.contains(e.target)) { audio.pause(); URL.revokeObjectURL(audio.src); wrap.remove(); document.removeEventListener('click', handler); }
      });
    }, 50);
  }
  function viewBlob(blob, directUrl) {
    var url = directUrl || URL.createObjectURL(blob);
    var old = document.getElementById('wa-stealth-viewer'); if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'wa-stealth-viewer';
    wrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:2147483647;display:flex;align-items:center;justify-content:center'; // = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;cursor:pointer';
    var media;
    if (/^video/.test(blob.type)) { media = document.createElement('video'); media.controls = true; media.autoplay = true; }
    else if (/^audio/.test(blob.type)) { media = document.createElement('audio'); media.controls = true; media.autoplay = true; }
    else if (/pdf/.test(blob.type)) { media = document.createElement('embed'); media.type='application/pdf'; media.style.width='92vw'; media.style.height='92vh'; } else { media = document.createElement('img'); }
    media.src = url; media.style.maxWidth = '92vw'; media.style.maxHeight = '92vh';
    wrap.appendChild(media);
    wrap.onclick = function () { URL.revokeObjectURL(url); wrap.remove(); }; wrap.tabIndex=-1; wrap.focus(); document.addEventListener('keydown',function escH(e){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();wrap.remove();document.removeEventListener('keydown',escH,true);}},true);
    document.body.appendChild(wrap);
  }
  function addBtn(container, label, title, fn) {
    if (container.querySelector('[data-was="' + label + '"]') || (container.getAttribute('data-id')||'').indexOf('true_')===0) return;
    var b = document.createElement('button');
    b.textContent = label; b.title = title; b.setAttribute('data-was', label);
    b.style.cssText = 'font:10px system-ui;margin:2px;padding:2px 6px;border-radius:8px;border:0;background:#128c4a;color:#fff;cursor:pointer;opacity:.9';
    container.style.position = container.style.position || 'relative'; container.style.overflow='visible';
    var off = container.querySelectorAll('[data-was]').length * 50;
    b.style.cssText += ';position:absolute;top:2px;left:calc(' + (container.dataset.wasLeft||'100%') + ' + ' + (50 + off) + 'px);z-index:99999;white-space:nowrap';
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); fn(b); });
    container.appendChild(b);
  }
  function decorate() {
    // Voice messages: elements with audio-ish testids / play buttons
    document.querySelectorAll('[data-testid*="audio"], [data-testid*="ptt"], [data-testid*="voice"]').forEach(function (el) {
      var host = el.closest('[data-id]') || el.parentElement; if (!host) return;
      var id = findMsgId(host); if (!id) return;
      var bubble = host.querySelector('div') || host;
      host.dataset.wasLeft = (el.getBoundingClientRect().right - host.getBoundingClientRect().left) + 'px'; addBtn(host, 'Listen', 'Download and play here, no played receipt', function () { downloadBlob(id).then(playBlob).catch(function (e) { log('rich_response, using captured audio'); var pb = host.querySelector('button[aria-label*="Play" i], button[aria-label*="play" i], [data-testid*="play" i]'); var cap=capturedBlobs.filter(function(c){return /audio|ogg|opus|mpeg/.test(c.blob.type);}).pop(); if (cap && cap.blob) { log('playing captured blob', cap.blob.type, cap.blob.size); playBlob(cap.blob); } else if (pb) { pb.click(); log('native play clicked, markPlayed hook active'); } else waConfirm('Stealth play failed: ' + e.message, function(){}); }); });
    });
    // Media thumbnails
    document.querySelectorAll('img[src^="blob:"], video, [data-testid*="document"], [data-testid*="doc-"], [data-testid*="media-download"], [data-testid*="download"]').forEach(function (el) {
      var host = el.closest('[data-id]') || el.parentElement; if (!host) return;
      var id = findMsgId(host); if (!id) return;
      if (host.querySelector('[data-testid*="audio"], [data-testid*="ptt"], [data-testid*="voice"]')) return;
      host.dataset.wasLeft = (el.getBoundingClientRect().right - host.getBoundingClientRect().left) + 'px'; addBtn(host, 'View', 'Download-first viewer, no open/read mark', function () { var imgEl=(el.tagName==='IMG'?el:host.querySelector('img')); if(/\.pdf/i.test(host.textContent||'')) downloadBlob(id).then(viewBlob).catch(function(e){waConfirm('View failed: '+e.message,function(){});}); else if(imgEl && imgEl.src) viewBlob(new Blob([],{type:'image/png'}), imgEl.src); else downloadBlob(id).then(viewBlob).catch(function (e) { var cap=null; if(cap) viewBlob(cap.blob); else waConfirm('View failed: ' + e.message + ' - open native once to cache, or single attachment test', function(){}); }); });
      addBtn(host, 'Download', 'Download without opening', function () { downloadBlob(id).then(saveBlob).catch(function (e) { var cap=capturedBlobs.filter(function(c){return /image/.test(c.blob.type);}).pop(); if(cap) saveBlob(cap.blob); else waConfirm('Download failed: ' + e.message, function(){}); }); });
    });
    try{ document.querySelectorAll('[data-testid="msg-container"]').forEach(function(host){ var t=host.textContent||''; if(!/This message was deleted|Edited/i.test(t)) return; host.dataset.wasLeft=host.getBoundingClientRect().width+'px'; addBtn(host,'History','Prior if captured',function(){ idb.all().then(function(ms){ var hid=findMsgId(host); var rel=(ms||[]).filter(function(m){return m.id===hid||String(m.id).indexOf(hid)>=0;}); if(!rel.length) rel=(ms||[]).filter(function(m){return m.deletedAt||m.editedAt;}).slice(-1); var txt=rel.slice(-5).map(function(m){var v=((m.versions&&m.versions.map(function(x){return x.text;}).join(' -> '))||m.originalText||m.text||m.body||'(no prior captured)'); if(v.length>200||/^[A-Za-z0-9+/=]{100,}$/.test(v)) v='(media/base64 omitted)'; return (m.senderName||m.sender||'Unknown')+': '+v;}).join('\n'); waConfirm('History (recent captured):\n'+(txt||'No prior captured.'),function(){}); }); }); }); }catch(e){}
    // View-once placeholders: explain, never bypass
    document.querySelectorAll('[data-testid*="view-once"], [data-testid*="view_once"]').forEach(function (el) {
      var host = el.parentElement; if (!host) return;
      addBtn(host, 'view-once?', 'Why this cannot open on web', function () { waConfirm('View-once media cannot be opened on WhatsApp Web, phone only. Stealth does not bypass this.', function(){}); });
    });
  }
  var decorateTimer = null;
  function observe() {
    if (!document.body) { setTimeout(observe, 500); return; }
    updateBadge(); decorate();
    new MutationObserver(function () {
      clearTimeout(decorateTimer);
      decorateTimer = setTimeout(function () { decorate(); }, 800);
    }).observe(document.body, { childList: true, subtree: true });
  }
  // DOM fallback: remember visible message text by data-id, detect edits/deleted placeholders
  var domSeen = {};
  function domScan() {
    document.querySelectorAll('[data-id]').forEach(function (el) {
      var id = el.getAttribute('data-id'); if (!id) return;
      var clone=el.cloneNode(true); clone.querySelectorAll('[data-was]').forEach(function(n){n.remove();}); var txt = (clone.innerText || '').trim().replace(/\b(View|Download|Listen|History)\b/g,'').trim().slice(0, 2000);
      if (/this message was deleted/i.test(txt)) {
        if (!domSeen[id + ':deleted']) { domSeen[id + ':deleted'] = 1; recordRevoke({ refId: id, type: 'dom-observed' }); }
        return;
      }
      if (txt && domSeen[id] !== txt) {
        var first = !(id in domSeen); domSeen[id] = txt;
        recordMessage({ id: id, body: txt, type: 'chat' });
        if (!first) log('DOM edit observed', id);
      }
    });
  }

  // ---------- Public API ----------
  window.waStealth = {
    on: function () { state.on = true; updateBadge(); return this.status(); },
    off: function () { state.on = false; updateBadge(); log('OFF'); return this.status(); },
    badge: function (show) { state.badge = show !== false; updateBadge(); return state.badge; },
    status: function () {
      var s = { on: state.on, wppReady: state.wppReady, hooks: state.hooks.slice(), blocked: state.blocked, eventsBound: eventsBound, db: DB_NAME };
      log('status', s);
      if (!s.hooks.length) log('WARNING: no hooks = do not trust stealth.');
      return s;
    },
    history: function () { showPanel(); return idb.all(); },
    exportHistory: function () {
      return Promise.all([idb.all(), idb.events()]).then(function (r) {
        var data = { app: 'wa-stealth', version: 2, exportedAt: nowISO(), messages: r[0] || [], events: r[1] || [] };
        var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        blob.name = 'wa-stealth-history-' + Date.now() + '.json';
        saveBlob(blob); log('exported', data.messages.length, 'messages');
        return data;
      });
    },
    importHistory: function (fileOrData) {
      var read = (fileOrData && fileOrData.text) ? fileOrData.text() : Promise.resolve(typeof fileOrData === 'string' ? fileOrData : JSON.stringify(fileOrData));
      return read.then(function (txt) {
        var data = JSON.parse(txt), n = 0;
        var jobs = (data.messages || []).map(function (m) { n++; return idb.put(m); });
        (data.events || []).forEach(function (ev) { delete ev.eid; jobs.push(idb.event(ev)); });
        return Promise.all(jobs).then(function () { log('imported', n, 'messages'); return n; });
      });
    },
    download: function (messageId) { return downloadBlob(messageId).then(function (b) { saveBlob(b); return b; }); },
    play: function (messageId) { return downloadBlob(messageId).then(playBlob); },
    view: function (messageId) { return downloadBlob(messageId).then(viewBlob); }
  };

  waitForWPP(); observe();
  setInterval(updateBadge, 5000);
  log('loaded v2, stealth ON. waStealth.status() to verify. Badge bottom-right, click for history.');
})();
