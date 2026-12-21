// ==UserScript==
// @name         WA Stealth Read
// @namespace    https://web.whatsapp.com/
// @version      6.5.0
// @updateURL    https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @downloadURL  https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @description  Stealth read, edit/delete history in local IndexedDB, stealth media download/play, jump-to-message, debug window. No panic button.
// @match        https://web.whatsapp.com/*
// @run-at       document-start
// @grant        none
// @require      https://cdn.jsdelivr.net/npm/@wppconnect/wa-js@4.8.6/dist/wppconnect-wa.js
// ==/UserScript==
(function () {
  'use strict';
  var VERSION = '6.5.0';
  var MEDIA_TYPES = ['image', 'video', 'audio', 'ptt', 'document', 'sticker', 'gif'];
  var state = { on: true, hooks: [], blocked: 0, wppReady: false, badge: true, debug: false, waMarkers: {}, counts: { new: 0, edit: 0, revoke: 0 } };
  var OUR_SEL = '#wa-stealth-panel, #wa-stealth-badge, #wa-stealth-confirm, #wa-stealth-viewer, #wa-stealth-player, #wa-stealth-debug, #wa-stealth-pick-hl, #wa-stealth-toast';
  function noop() {}
  function nowISO() { return new Date().toISOString(); }
  function fmt(ts) { var d = new Date(ts); return isNaN(d) ? String(ts) : d.toLocaleString('en-GB', { hour12: false }); }
  function toMs(v) { if (v == null || v === '') return 0; var n = typeof v === 'number' ? v : Date.parse(v); return isNaN(n) ? 0 : n; }
  function localDay(ms) { var d = new Date(ms); if (isNaN(d)) return ''; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function serialize(id) { if (!id) return ''; if (typeof id === 'string') return id; if (id._serialized) return String(id._serialized); try { var s = id.toString(); if (s && s !== '[object Object]') return s; } catch (e) {} return ''; }
  function whenBody(fn) { if (document.body) fn(); else setTimeout(function () { whenBody(fn); }, 300); }

  // ---------- Logging (kept across reloads in IndexedDB) ----------
  var LOG_MAX = 400, logBuf = [], logsLoaded = false, logTimer = null;
  function safeStringify(v, depth, indent) {
    var seen = [];
    function walk(x, d) {
      if (x === null || typeof x !== 'object') {
        if (typeof x === 'function') return '[fn ' + (x.name || 'anonymous') + ']';
        if (typeof x === 'bigint' || typeof x === 'symbol') return String(x);
        return x;
      }
      if (typeof Element !== 'undefined' && x instanceof Element) return '<' + x.tagName.toLowerCase() + '>';
      if (x instanceof Error) return x.name + ': ' + x.message;
      if (typeof x._serialized === 'string') return x._serialized; // Wid / MsgKey
      if (seen.indexOf(x) > -1) return '[circular]';
      if (d >= depth) return Array.isArray(x) ? '[Array(' + x.length + ')]' : '[Object]';
      seen.push(x);
      var out;
      if (Array.isArray(x)) out = x.slice(0, 100).map(function (y) { return walk(y, d + 1); });
      else {
        out = {}; var keys; try { keys = Object.keys(x); } catch (e) { keys = []; }
        keys.slice(0, 200).forEach(function (k) { try { out[k] = walk(x[k], d + 1); } catch (e) { out[k] = '[unreadable]'; } });
      }
      seen.pop();
      return out;
    }
    try { return JSON.stringify(walk(v, 0), null, indent); } catch (e) { return String(v); }
  }
  function fmtArg(a) {
    if (a instanceof Error) return a.name + ': ' + a.message + (a.stack ? '\n' + String(a.stack).split('\n').slice(1, 4).join('\n') : '');
    if (a && typeof a === 'object') return String(safeStringify(a, 3, 0)).slice(0, 1500);
    return String(a);
  }
  function logAt(level, args) {
    args = [].slice.call(args);
    try { (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log).apply(console, ['[wa-stealth]'].concat(args)); } catch (e) {}
    var line = { t: Date.now(), l: level, m: args.map(fmtArg).join(' ').slice(0, 4000) };
    logBuf.push(line);
    if (logBuf.length > LOG_MAX) logBuf.splice(0, logBuf.length - LOG_MAX);
    scheduleLogFlush();
    try { debugAppendLog(line); } catch (e) {}
  }
  function log() { logAt('info', arguments); }
  function logW() { logAt('warn', arguments); }
  function logE() { logAt('error', arguments); }
  function scheduleLogFlush() { if (!logsLoaded || logTimer) return; logTimer = setTimeout(flushLogs, 2000); }
  function flushLogs() {
    clearTimeout(logTimer); logTimer = null;
    if (!logsLoaded) return;
    var copy = logBuf.slice();
    tx('settings', 'readwrite', function (s) { return s.put({ k: 'logs', v: copy }); }, true);
  }
  function loadLogs() {
    return tx('settings', 'readonly', function (s) { return s.get('logs'); }, true).then(function (r) {
      var prev = (r && Array.isArray(r.v)) ? r.v : [];
      logBuf = prev.concat([{ t: Date.now(), l: 'sep', m: '---- page load, v' + VERSION + ' ----' }], logBuf);
      if (logBuf.length > LOG_MAX) logBuf = logBuf.slice(-LOG_MAX);
      logsLoaded = true; flushLogs();
      if (dbg.el && dbg.tab === 'console') renderDebugTab();
    });
  }
  function fmtLine(l) {
    var d = new Date(l.t), p = function (n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()) + '.' + p(d.getMilliseconds(), 3) + ' ' + (l.l === 'sep' ? '' : l.l.toUpperCase() + ' ') + l.m;
  }
  // Page errors (WhatsApp's and ours), rate-limited so a noisy page can't flood the log.
  var pageErrCount = 0, pageErrWindow = 0;
  function pageErr(msg) {
    var now = Date.now();
    if (now - pageErrWindow > 60000) { pageErrWindow = now; pageErrCount = 0; }
    if (++pageErrCount > 20) return;
    logAt('error', ['[page] ' + msg]);
  }
  window.addEventListener('error', function (e) {
    if (typeof ErrorEvent === 'undefined' || !(e instanceof ErrorEvent)) return; // resource load errors carry no message
    pageErr((e.message || 'error') + (e.filename ? ' @ ' + String(e.filename).split('/').pop() + ':' + e.lineno : '') +
      (e.error && e.error.stack ? '\n' + String(e.error.stack).split('\n').slice(1, 3).join('\n') : ''));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    pageErr('unhandled rejection: ' + String((r && (r.stack || r.message)) || fmtArg(r)).slice(0, 600));
  });
  window.addEventListener('pagehide', flushLogs);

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
  function tx(store, mode, fn, quiet) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), req = fn(t.objectStore(store));
        t.oncomplete = function () { res(req && req.result); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error); };
      });
    }).catch(function (e) { if (!quiet) logE('idb error', store, e); });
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

  // ---------- Message ids ----------
  // Fully serialized ids: "false_972...@c.us_3EB0..." (1:1) or "false_1203...@g.us_3EB0..._972...@c.us|@lid" (group, incoming).
  function isSerializedId(id) { return /^(true|false)_[^_]+@[^_]+_.+/.test(id || ''); }
  function bareId(id) { id = String(id || ''); if (!isSerializedId(id)) return id; return id.split('_')[2] || id; }
  function parseId(id) {
    var m = /^(true|false)_([^_]+@[^_]+)_([^_]+)(?:_(.+))?$/.exec(String(id || '').replace(/^media:/, ''));
    return m ? { fromMe: m[1] === 'true', chat: m[2], hash: m[3], participant: m[4] || '' } : null;
  }
  function isGroupJid(j) { return /@g\.us$/.test(j || ''); }
  var myJidCache = '';
  function myJid() {
    if (myJidCache) return myJidCache;
    try { var W = window.WPP; if (W && W.conn && W.conn.getMyUserId) myJidCache = serialize(W.conn.getMyUserId()); } catch (e) {}
    return myJidCache;
  }
  // Fill chat / sender / direction from the message id when the event or DOM didn't provide them.
  function fillFromId(rec) {
    if (!rec) return false;
    var p = parseId(rec.id); if (!p) return false;
    var ch = false;
    if (!rec.chatId) { rec.chatId = p.chat; ch = true; }
    if (rec.fromMe == null) { rec.fromMe = p.fromMe; ch = true; }
    if (!p.fromMe && p.participant && (!rec.author || (isGroupJid(rec.author) && rec.author === rec.chatId))) { rec.author = p.participant; ch = true; }
    else if (!rec.author) {
      var a = p.fromMe ? myJid() : (isGroupJid(p.chat) ? '' : p.chat);
      if (a) { rec.author = a; ch = true; }
    }
    return ch;
  }

  // Look up a record by full id; fall back to a legacy record keyed by the bare hash (older versions stored those)
  // and migrate it to the full id so later edit/delete events attach to it.
  function getRec(id) {
    return idb.get(id).then(function (r) {
      if (r || !isSerializedId(id)) return r;
      var bare = id.split('_')[2];
      return idb.get(bare).then(function (old) {
        if (!old) return old;
        old.id = id; fillFromId(old);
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
  function msgPushname(m) {
    if (!m) return '';
    var s = m.notifyName || (m.senderObj && m.senderObj.pushname) || (m.msg && m.msg.notifyName) || '';
    return typeof s === 'string' ? s : '';
  }
  function snapshot(m, chatId) {
    var id = m.id || {};
    var snap = {
      id: msgId(m),
      chatId: serialize(chatId) || serialize(id.remote) || serialize(m.chatId) || '',
      author: serialize(m.author) || serialize(m.from) || '',
      pushname: msgPushname(m),
      type: m.type || (m.msg && m.msg.type) || 'chat',
      text: msgText(m), ts: (m.t ? m.t * 1000 : (m.timestamp ? m.timestamp * 1000 : Date.now())),
      seenAt: nowISO(), versions: [], deletedAt: null, editedAt: null
    };
    if (typeof id.fromMe === 'boolean') snap.fromMe = id.fromMe;
    fillFromId(snap);
    if (!snap.chatId) snap.chatId = serialize(m.from) || serialize(m.to) || '';
    return snap;
  }
  function recordMessage(m, chatId, opts) {
    var snap = snapshot(m, chatId);
    if (!snap.id) return Promise.resolve();
    return withLock(snap.id, function () {
      return getRec(snap.id).then(function (old) {
        if (!old) { snap.versions = [{ text: snap.text, at: snap.seenAt, kind: 'original' }]; if (opts && opts.source) snap.source = opts.source; return idb.put(snap); }
        var changed = fillFromId(old);
        if (!old.pushname && snap.pushname) { old.pushname = snap.pushname; changed = true; }
        if (opts && opts.insertOnly) return changed ? idb.put(old) : undefined; // DOM fallback never overwrites richer event data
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
        if (!old) { old = snapshot(m, ev.chat); old.id = id; fillFromId(old); old.versions = [{ text: '(prior version not captured)', at: at, kind: 'unknown-prior' }]; }
        fillFromId(old);
        if (!old.pushname) old.pushname = msgPushname(m);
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
        if (!old) old = { id: id, chatId: '', author: serialize(ev.author) || '', type: 'revoked', text: '(content not captured before deletion)', ts: Date.now(), seenAt: at, versions: [] };
        fillFromId(old);
        if (!old.chatId) old.chatId = serialize(ev.from) || serialize(ev.to) || '';
        if (!old.author) old.author = serialize(ev.author) || serialize(ev.from) || '';
        old.deletedAt = at; old.revokeType = ev.type || 'revoke';
        return idb.put(old).then(function () { return idb.event({ kind: 'delete', id: id, at: at, type: old.revokeType }); });
      });
    });
  }
  // One-time repair of records saved by older versions without chat / sender.
  function backfillAll() {
    return idb.all().then(function (all) {
      var todo = (all || []).filter(function (r) { var c = { id: r.id, chatId: r.chatId, author: r.author, fromMe: r.fromMe }; return fillFromId(c); });
      return Promise.all(todo.map(function (r) {
        return withLock(r.id, function () { return idb.get(r.id).then(function (rec) { if (fillFromId(rec)) return idb.put(rec); }); });
      })).then(function () { if (todo.length) log('backfilled chat/sender on', todo.length, 'records'); });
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
  } catch (e) { logE('visibility spoof failed', e); }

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
    WA_TARGETS.forEach(function (t) { state.waMarkers[t.marker] = 0; });
    Object.keys(req.m).forEach(function (id) {
      var m; try { m = req(id); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      WA_TARGETS.forEach(function (t) {
        var has; try { has = Object.prototype.hasOwnProperty.call(m, t.marker); } catch (e) { return; }
        if (!has) return;
        found++; state.waMarkers[t.marker]++;
        t.fns.forEach(function (n) { hookFn(m, n, 'WA.' + t.marker); });
      });
    });
    waScanned = true;
    if (found < WA_TARGETS.length) logW('WARNING: only ' + found + '/' + WA_TARGETS.length + ' internal WhatsApp receipt modules found', state.waMarkers);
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
      if (obj[name] !== wrapped) { logW('hook not writable', path + '.' + name); return; }
      if (state.hooks.indexOf(path + '.' + name) < 0) state.hooks.push(path + '.' + name);
    } catch (e) { logE('hook failed', path, name, e); }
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
    } catch (e) { logE('event bind failed', e); eventsBound = false; }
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
    } catch (e) { logE('scan failed', e); }
    if (full && (!waScanned || !waHookCount())) { try { hookWhatsAppModules(); } catch (e) { logE('internal hook scan failed', e); } }
    updateBadge();
    if (waHookCount()) log('hooks active:', state.hooks.join(', '));
    else if (full) logW('WARNING: WhatsApp receipt functions not hooked. Stealth NOT reliable.');
    if (full) { runAutoSnippets(); backfillAll(); }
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
    else { logE('WARNING: WA-JS never loaded'); updateBadge(); }
  }

  // ---------- Small UI helpers ----------
  // Stop WhatsApp's global keyboard shortcuts from reacting to typing inside our UI.
  function shieldKeys(root) {
    ['keydown', 'keyup', 'keypress', 'paste', 'copy', 'cut'].forEach(function (t) { root.addEventListener(t, function (e) { e.stopPropagation(); }); });
  }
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
  var toastTimer = null;
  function toast(msg) {
    if (!document.body) return;
    var t = document.getElementById('wa-stealth-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'wa-stealth-toast';
      t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;background:#202c33;color:#e9edef;padding:8px 14px;border-radius:8px;font:13px system-ui;box-shadow:0 2px 10px rgba(0,0,0,.4);pointer-events:none';
      document.body.appendChild(t);
    }
    t.textContent = msg;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 2800);
  }
  function copyText(text) {
    var fallback = function () {
      var ta = document.createElement('textarea'); ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove(); return ok;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, fallback);
    return Promise.resolve(fallback());
  }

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

  // ---------- Names: saved name, WhatsApp display name, number, group subject ----------
  var infoCache = {};
  function jidUser(jid) { return String(jid || '').split('@')[0].split(':')[0]; }
  function resolveInfo(jid) {
    if (!jid) return Promise.resolve(null);
    var c = infoCache[jid];
    if (c && (c.done || Date.now() - c.at < 60000)) return Promise.resolve(c.info);
    var info = { jid: jid, isGroup: isGroupJid(jid), name: '', pushname: '', verifiedName: '', number: /@(c\.us|s\.whatsapp\.net)$/.test(jid) ? jidUser(jid) : '' };
    var W = window.WPP, jobs = [];
    if (jid === 'status@broadcast') info.name = 'Status';
    else if (W) {
      try {
        var ch = W.chat && W.chat.get && W.chat.get(jid);
        if (ch) {
          var gname = ch.name || ch.formattedTitle || (ch.groupMetadata && ch.groupMetadata.subject) || '';
          if (info.isGroup || /@newsletter$/.test(jid)) info.name = gname;
          else if (ch.name) info.name = ch.name;
        }
      } catch (e) {}
      if (!info.isGroup && W.contact && W.contact.get) {
        jobs.push(Promise.resolve().then(function () { return W.contact.get(jid); }).then(function (ct) {
          if (!ct) return;
          info.name = ct.name || info.name;
          info.pushname = ct.pushname || '';
          info.verifiedName = ct.verifiedName || '';
          if (!info.number && ct.phoneNumber) info.number = jidUser(serialize(ct.phoneNumber));
        }).catch(noop));
      }
      if (/@lid$/.test(jid) && W.contact && W.contact.getPnLidEntry) {
        jobs.push(Promise.resolve().then(function () { return W.contact.getPnLidEntry(jid); }).then(function (e) {
          if (!e) return;
          if (e.phoneNumber) info.number = jidUser(e.phoneNumber._serialized || e.phoneNumber.id);
          var cc = e.contact || {};
          info.name = info.name || cc.name || '';
          info.pushname = info.pushname || cc.pushname || '';
          info.verifiedName = info.verifiedName || cc.verifiedName || '';
        }).catch(noop));
      }
    }
    return Promise.all(jobs).then(function () {
      infoCache[jid] = { at: Date.now(), info: info, done: !!(info.name || info.pushname || info.verifiedName) };
      return info;
    });
  }
  function infoOf(jid) { var c = infoCache[jid]; return (c && c.info) || { jid: jid, number: /@(c\.us|s\.whatsapp\.net)$/.test(jid || '') ? jidUser(jid) : '' }; }
  function resolveRecordInfo(m) { return Promise.all([m.chatId, m.author].filter(Boolean).map(resolveInfo)); }
  // "Saved name (WhatsApp name) · +972..."; the part in () is the display name the person set in WhatsApp.
  function personText(jid, pushname) {
    var i = infoOf(jid), pn = i.pushname || pushname || '';
    var num = i.number ? '+' + i.number : '';
    var primary = i.name || i.verifiedName || pn || num || (jid ? jidUser(jid) : '') || 'Unknown sender';
    var s = primary;
    if (pn && pn !== primary) s += ' (' + pn + ')';
    if (num && primary !== num) s += ' \u00b7 ' + num;
    return s;
  }
  function recordLabels(m) {
    var who = m.fromMe ? 'You' : (m.author ? personText(m.author, m.pushname) : (m.chatId && !isGroupJid(m.chatId) ? personText(m.chatId, m.pushname) : 'Unknown sender'));
    var where, canOpen = !!m.chatId && m.chatId !== 'status@broadcast';
    if (!m.chatId) where = 'chat unknown';
    else if (m.chatId === 'status@broadcast') where = 'Status';
    else if (isGroupJid(m.chatId)) { var g = infoOf(m.chatId); where = 'in ' + (g.name || 'group ' + jidUser(m.chatId)); }
    else if (/@newsletter$/.test(m.chatId)) where = 'channel ' + (infoOf(m.chatId).name || jidUser(m.chatId));
    else where = m.fromMe ? 'DM to ' + personText(m.chatId) : 'DM';
    return { who: who, where: where, canOpen: canOpen };
  }

  // ---------- Jump to chat / message ----------
  function guardedOpen(fn) {
    if (state.on && !waHookCount()) { waConfirm('Receipt hooks are NOT active, so opening the chat will send read receipts. Open anyway?', fn); return; }
    fn();
  }
  function jumpToChat(chatId) {
    if (!chatId || chatId === 'status@broadcast') { waInfo('No chat to open for this entry.'); return; }
    var C = window.WPP && window.WPP.chat;
    if (!C || !C.openChatBottom) { waInfo('wa-js is not ready yet.'); return; }
    guardedOpen(function () {
      Promise.resolve().then(function () { return C.openChatBottom(chatId); }).catch(function (e) { logE('openChatBottom failed', chatId, e); waInfo('Could not open chat: ' + ((e && e.message) || e)); });
    });
  }
  function jumpToMsg(rec) {
    var id = String(rec.id || '').replace(/^media:/, ''), p = parseId(id), chat = rec.chatId || (p && p.chat);
    var C = window.WPP && window.WPP.chat;
    if (!p || !chat || !C || !C.openChatAt) return jumpToChat(chat);
    guardedOpen(function () {
      Promise.resolve().then(function () { return C.openChatAt(chat, id); }).then(function (ok) {
        if (ok === false) throw new Error('message not found');
      }).catch(function (e) {
        log('openChatAt failed, opening chat instead:', (e && e.message) || e);
        toast('Message not loadable (deleted or too old) - opened the chat instead');
        Promise.resolve().then(function () { return C.openChatBottom(chat); }).catch(noop);
      });
    });
  }

  // ---------- Panel: history + import/export ----------
  var panelEl = null;
  function isMediaRecord(m) { return String(m.id).indexOf('media:') === 0 || MEDIA_TYPES.indexOf(m.type) > -1; }
  function showPanel() {
    if (panelEl) { panelEl.remove(); panelEl = null; return; }
    panelEl = document.createElement('div');
    panelEl.id = 'wa-stealth-panel';
    panelEl.style.cssText = 'position:fixed;left:64px;top:64px;z-index:99999;width:480px;max-width:92vw;max-height:80vh;overflow:auto;background:#111;color:#eee;font:12px system-ui;padding:12px;border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,.5)';
    panelEl.innerHTML = '<div id="was-drag" style="cursor:move;user-select:none;touch-action:none"><b>WA Stealth history</b> <span style="color:#777">v' + VERSION + '</span><span style="float:right;cursor:pointer;padding:0 4px" id="was-close">x</span></div>' +
      '<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap">' +
      '<input id="was-q" placeholder="Search name, number, group, text" style="flex:1;min-width:160px;padding:5px;border-radius:6px;border:1px solid #444;background:#222;color:#eee">' +
      '<select id="was-type" style="padding:5px;border-radius:6px;background:#222;color:#eee"><option value="">Edited + deleted + media</option><option value="deleted">Deleted</option><option value="edited">Edited</option><option value="all">All captured</option></select>' +
      '<select id="was-chat" style="padding:5px;border-radius:6px;background:#222;color:#eee"><option value="">Groups + 1:1</option><option value="group">Groups only</option><option value="direct">1:1 only</option></select>' +
      '<label style="align-self:center"><input type="checkbox" id="was-show-ignored"> show ignored</label>' +
      '<input type="date" id="was-from" title="From date" style="padding:4px;border-radius:6px;background:#222;color:#eee">' +
      '<input type="date" id="was-to" title="To date" style="padding:4px;border-radius:6px;background:#222;color:#eee"></div>' +
      '<div style="margin:8px 0;display:flex;gap:6px;flex-wrap:wrap"><button id="was-export">Export filtered</button> <button id="was-export-all">Export all</button> <button id="was-import">Import</button> ' +
      '<button id="was-refresh">Refresh</button> <button id="was-del-filtered" style="color:#c62828">Delete filtered</button> <button id="was-clear" style="color:#c62828">Delete all</button>' +
      '<label style="align-self:center;margin-left:auto" title="Show the debug window (console, DOM inspector, JS)"><input type="checkbox" id="was-debug"> Debug</label>' +
      '<input type="file" id="was-file" accept=".json,application/json" style="display:none"></div>' +
      '<div style="color:#777;margin:2px 0">Click a chat name to open the chat, click a message to jump to it.</div>' +
      '<div id="was-count" style="color:#999;margin:4px 0"></div><div id="was-list">loading...</div>';
    document.body.appendChild(panelEl);
    shieldKeys(panelEl);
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
    var dcb = panelEl.querySelector('#was-debug');
    dcb.checked = state.debug;
    dcb.onchange = function () { setDebug(dcb.checked); };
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
  var LINK = 'cursor:pointer;color:#8ab4f8;text-decoration:underline dotted';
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
      (all || []).forEach(fillFromId); // display-time repair; backfillAll() persists it
      var msgs = (all || []).filter(function (m) {
        var media = String(m.id).indexOf('media:') === 0;
        if (type === 'deleted' && !m.deletedAt) return false;
        if (type === 'edited' && !m.editedAt) return false;
        if (!type && !media && !m.deletedAt && !m.editedAt && !(m.versions && m.versions.length > 1)) return false;
        if (!showIgnored && (ignoreList.indexOf(m.chatId) > -1 || ignoreList.indexOf(m.author) > -1)) return false;
        var isGroup = isGroupJid(m.chatId);
        if (chatType === 'group' && !isGroup) return false;
        if (chatType === 'direct' && isGroup) return false;
        var d = recordDay(m);
        if (from && d && d < from) return false;
        if (to && d && d > to) return false;
        return true;
      });
      var jids = {};
      msgs.forEach(function (m) { if (m.chatId) jids[m.chatId] = 1; if (m.author) jids[m.author] = 1; });
      return Promise.all(Object.keys(jids).map(resolveInfo)).then(function () {
        var labels = msgs.map(recordLabels);
        if (q) {
          var keep = [], keepL = [];
          msgs.forEach(function (m, i) {
            var hay = [labels[i].who, labels[i].where, m.chatId, m.author, m.pushname, m.text,
              (m.versions || []).map(function (v) { return v.text; }).join(' ')].join(' ').toLowerCase();
            if (hay.indexOf(q) > -1) { keep.push(m); keepL.push(labels[i]); }
          });
          msgs = keep; labels = keepL;
        }
        var order = msgs.map(function (m, i) { return i; }).sort(function (a, b) { return recordSortKey(msgs[b]) - recordSortKey(msgs[a]); });
        msgs = order.map(function (i) { return msgs[i]; }); labels = order.map(function (i) { return labels[i]; });
        window.__wasFiltered = msgs;
        if (!panelEl) return;
        var countEl = panelEl.querySelector('#was-count');
        if (countEl) countEl.textContent = msgs.length + ' entries' + (msgs.length > 200 ? ' (showing newest 200)' : '');
        var html = msgs.length ? '' : 'No entries match. Only messages seen while the script runs are captured.';
        msgs.slice(0, 200).forEach(function (m, i) {
          var L = labels[i];
          var ignored = ignoreList.indexOf(m.chatId) > -1 || ignoreList.indexOf(m.author) > -1;
          html += '<div style="border-top:1px solid #333;padding:6px 0">' +
            '<span style="float:right;margin-left:8px"><span style="cursor:pointer;color:#ffd180" data-ignore="' + i + '">' + (ignored ? 'unignore' : 'ignore') + '</span> ' +
            (isMediaRecord(m) ? '<span style="cursor:pointer;color:#8ab4f8" data-media="' + i + '">view/play</span> ' : '') +
            '<span style="cursor:pointer;color:#ff8a80" data-del="' + i + '">delete</span></span>' +
            '<b>' + esc(L.who) + '</b> \u00b7 ' +
            (L.canOpen ? '<span style="' + LINK + '" data-jump-chat="' + i + '" title="Open this chat">' + esc(L.where) + '</span>' : '<span style="color:#999">' + esc(L.where) + '</span>') + '<br>' +
            (m.deletedAt ? '<b style="color:#ff8a80">Deleted ' + esc(fmt(m.deletedAt)) + '</b><br>' : '') +
            (m.editedAt ? '<b style="color:#ffd180">Edited ' + esc(fmt(m.editedAt)) + '</b><br>' : '') +
            (m.ts ? '<span style="color:#999">sent ' + esc(fmt(m.ts)) + '</span><br>' : '') +
            '<div ' + (L.canOpen ? 'data-jump-msg="' + i + '" style="cursor:pointer" title="Jump to this message in WhatsApp"' : '') + '>';
          (m.versions || []).forEach(function (v) { var vt = String(v.text || ''); if (vt.length > 300) vt = vt.slice(0, 300) + '...'; html += '<div>' + esc(v.kind) + ' ' + esc(fmt(v.at)) + ': ' + esc(vt) + '</div>'; });
          html += '</div></div>';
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
        el.querySelectorAll('[data-jump-chat]').forEach(function (n) {
          n.onclick = function () { var m = msgs[Number(n.getAttribute('data-jump-chat'))]; if (m) jumpToChat(m.chatId); };
        });
        el.querySelectorAll('[data-jump-msg]').forEach(function (n) {
          n.onclick = function () {
            var sel = window.getSelection && window.getSelection();
            if (sel && String(sel).length) return; // user is selecting text to copy, not clicking
            var m = msgs[Number(n.getAttribute('data-jump-msg'))]; if (m) jumpToMsg(m);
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
  // Current WhatsApp Web puts only the bare hash ("3EB0...") in the DOM data-id, so DOM ids are resolved to full ids through wa-js's MsgStore.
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
  var OWN_SEL = '[data-testid="tail-out"], [data-icon^="msg-check"], [data-icon^="msg-dblcheck"], [data-icon="msg-time"]';
  // Own (outgoing) messages: from the model if available, else from the delivery-status label only outgoing bubbles have.
  function isOwnMsg(host, domId) {
    if (/^true_/.test(domId || '')) return true;
    var m = msgModel(domId); if (m && m.id) return !!m.id.fromMe;
    if (host.querySelector(OWN_SEL)) return true;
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
      var rec = { id: 'media:' + full, chatId: chatId || '', type: b.type, blob: b, ts: Date.now(), seenAt: nowISO(),
        versions: [{ text: 'media captured ' + b.type + ' ' + b.size + ' bytes', at: nowISO(), kind: 'media' }] };
      var model = msgModel(full);
      if (model) { rec.author = serialize(model.author || model.from); rec.pushname = msgPushname(model); }
      fillFromId(rec);
      idb.put(rec);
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
  var VIEW_ONCE_SEL = '[data-testid*="view-once"], [data-testid*="view_once"]';
  var PLAY_SEL = 'button[aria-label*="play" i], [data-testid*="play" i]';
  var TEXT_SEL = '[data-testid="selectable-text"], .selectable-text';
  var DELETED_RE = /This message was deleted|You deleted this message/i;
  function decorate() {
    // Voice messages
    document.querySelectorAll(AUDIO_SEL).forEach(function (el) {
      var host = el.closest('[data-id]'); if (!host) return;
      var id = findMsgId(host); if (!id) return;
      if (!host.dataset.wasLeft) host.dataset.wasLeft = Math.round(el.getBoundingClientRect().right - host.getBoundingClientRect().left) + 'px';
      addBtn(host, 'Listen', 'Download and play here, no played receipt', function () {
        downloadBlob(id).then(playBlob).catch(function (e) {
          var pb = host.querySelector(PLAY_SEL);
          var warn = waHookCount() ? '' : '\n\nWARNING: no receipt hooks are active, so native playback WILL send a "played" receipt.';
          if (pb) waConfirm('Stealth download failed: ' + e.message + '\n\nUse WhatsApp\'s own player instead?' + warn, function () { pb.click(); });
          else waInfo('Stealth play failed: ' + e.message);
        });
      });
    });
    // Images, videos, documents
    document.querySelectorAll(MEDIA_SEL).forEach(function (el) {
      if (el.closest('[data-was]') || el.closest(OUR_SEL)) return;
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
      if (!DELETED_RE.test(t) && !/\bEdited\b/i.test(t)) return;
      var hid = findMsgId(host); if (!hid) return;
      host.dataset.wasLeft = '100%'; host.dataset.wasAllowOwn = '1';
      addBtn(host, 'History', 'Show captured prior versions', function () {
        findRecord(hid).then(function (m) {
          if (!m) { waInfo('Nothing was captured for this message before it was edited/deleted.'); return; }
          fillFromId(m);
          return resolveRecordInfo(m).then(function () {
            var L = recordLabels(m);
            var lines = (m.versions || []).map(function (v) {
              var s = String(v.text || ''); if (s.length > 500) s = s.slice(0, 500) + '...';
              return v.kind + ' ' + fmt(v.at) + ':\n' + s;
            });
            waInfo(L.who + ' \u00b7 ' + L.where + (m.deletedAt ? '\nDeleted ' + fmt(m.deletedAt) : '') + '\n\n' + (lines.join('\n\n') || '(no prior version captured)'));
          });
        });
      });
    });
    // View-once placeholders: explain, never bypass
    document.querySelectorAll(VIEW_ONCE_SEL).forEach(function (el) {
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
      var textEl = el.querySelector(TEXT_SEL);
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
          t: model && model.t, author: model && serialize(model.author || model.from), notifyName: model && model.notifyName },
          model && serialize(model.id && model.id.remote), { insertOnly: true, source: 'dom' });
      }
    });
  }

  // ---------- Debug window: console, DOM inspector, JS runner ----------
  var SCRIPT_SELECTORS = [
    ['message nodes [data-id]', '[data-id]'],
    ['msg-container', '[data-testid="msg-container"]'],
    ['message text', TEXT_SEL],
    ['msg-meta', '[data-testid="msg-meta"]'],
    ['outgoing markers', OWN_SEL],
    ['voice / audio', AUDIO_SEL],
    ['media', MEDIA_SEL],
    ['image-thumb', '[data-testid="image-thumb"]'],
    ['view-once', VIEW_ONCE_SEL],
    ['native play button', PLAY_SEL],
    ['our injected buttons', '[data-was]']
  ];
  function selectorCounts() {
    var out = {};
    SCRIPT_SELECTORS.forEach(function (s) {
      try { out[s[0]] = [].filter.call(document.querySelectorAll(s[1]), function (n) { return !n.closest(OUR_SEL); }).length; } catch (e) { out[s[0]] = 'invalid selector'; }
    });
    return out;
  }
  function redact(s) { return String(s).replace(/\d{6,}/g, function (m) { return m.slice(0, 3) + '\u2026' + m.slice(-2); }); }
  function diagnostics() {
    var W = window.WPP;
    return Promise.all([idb.all(), idb.getSetting('snippets')]).then(function (rr) {
      var all = rr[0] || [], snips = (rr[1] && rr[1].v) || [];
      var nodes = [].filter.call(document.querySelectorAll('[data-id]'), function (el) { return !(el.parentElement && el.parentElement.closest('[data-id]')); });
      var sample = nodes.slice(0, 60);
      var resolved = sample.filter(function (el) { return !!fullId(el.getAttribute('data-id')); }).length;
      var deletedVisible = nodes.filter(function (el) { return DELETED_RE.test(el.textContent || ''); }).length;
      var storeN = null; try { var st = W && W.whatsapp && W.whatsapp.MsgStore; if (st) storeN = (st.getModelsArray ? st.getModelsArray() : (st.models || [])).length; } catch (e) {}
      var active = null; try { active = W && W.chat && W.chat.getActiveChat && W.chat.getActiveChat(); } catch (e) {}
      var modCount = null; try { modCount = Object.keys(W.loader.moduleRequire.m).length; } catch (e) {}
      return {
        script: VERSION, waJs: (W && W.version) || null, time: nowISO(), ua: navigator.userAgent, page: location.origin + location.pathname,
        wpp: { present: !!W, loader: !!(W && W.loader), isReady: !!(W && W.isReady), isFullReady: !!(W && W.isFullReady), webpackModules: modCount,
          apis: { openChatAt: !!(W && W.chat && W.chat.openChatAt), openChatBottom: !!(W && W.chat && W.chat.openChatBottom), downloadMedia: !!(W && W.chat && W.chat.downloadMedia), getPnLidEntry: !!(W && W.contact && W.contact.getPnLidEntry), MsgStore: !!(W && W.whatsapp && W.whatsapp.MsgStore) } },
        stealth: { on: state.on, internalHooks: waHookCount(), wajsHooks: state.hooks.length - waHookCount(), hooks: state.hooks.slice(), blocked: state.blocked,
          eventsBound: eventsBound, events: Object.assign({}, state.counts), waModuleMarkers: Object.assign({}, state.waMarkers),
          spoof: { visibilityState: document.visibilityState, hidden: document.hidden } },
        dom: { chatOpen: !!active, messageNodes: nodes.length, domIdsResolved: resolved + '/' + sample.length, deletedPlaceholdersVisible: deletedVisible, msgStoreModels: storeN, selectors: selectorCounts() },
        history: {
          records: all.length,
          deleted: all.filter(function (m) { return m.deletedAt; }).length,
          edited: all.filter(function (m) { return m.editedAt; }).length,
          media: all.filter(function (m) { return String(m.id).indexOf('media:') === 0; }).length,
          missingChat: all.filter(function (m) { return !m.chatId && !parseId(m.id); }).length,
          missingSender: all.filter(function (m) { return !m.author && !m.fromMe && !(parseId(m.id) || {}).participant && isGroupJid(m.chatId); }).length
        },
        debug: state.debug,
        snippets: snips.map(function (s) { return { name: s.name, autorun: !!s.autorun, chars: (s.code || '').length }; }),
        recentErrors: logBuf.filter(function (l) { return l.l === 'error' || l.l === 'warn'; }).slice(-30).map(function (l) { return fmtLine(l).slice(0, 600); }),
        recentLog: logBuf.slice(-40).map(function (l) { return fmtLine(l).slice(0, 300); })
      };
    });
  }
  function diagnosticsText() { return diagnostics().then(function (d) { return redact(JSON.stringify(d, null, 2)); }); }

  function runCode(code) {
    return new Promise(function (res, rej) {
      var r;
      try { r = (0, eval)(code); } // indirect eval: runs in page global scope, like the DevTools console
      catch (e) {
        if (e instanceof SyntaxError && /\bawait\b/.test(code)) {
          try { r = (0, eval)('(async function () {\n' + code + '\n})()'); } catch (e2) { return rej(e2); } // top-level await: use `return x` to see a value
        } else return rej(e);
      }
      Promise.resolve(r).then(res, rej);
    });
  }
  function inspectVal(v) {
    if (v === undefined) return 'undefined';
    if (v === null) return 'null';
    if (typeof v === 'function') return String(v).slice(0, 800);
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v !== 'object') return String(v);
    if (typeof Element !== 'undefined' && v instanceof Element) return v.outerHTML.slice(0, 3000);
    if (typeof NodeList !== 'undefined' && v instanceof NodeList) return 'NodeList(' + v.length + ')\n' + [].slice.call(v, 0, 30).map(function (n) { return n.outerHTML ? n.outerHTML.slice(0, 160) : String(n); }).join('\n');
    return String(safeStringify(v, 4, 2)).slice(0, 30000);
  }
  var autorunDone = false;
  function runAutoSnippets() {
    if (autorunDone) return; autorunDone = true;
    idb.getSetting('snippets').then(function (r) {
      ((r && r.v) || []).filter(function (s) { return s.autorun; }).forEach(function (s) {
        runCode(s.code).then(function (v) { log('autorun ok:', s.name, '->', inspectVal(v).slice(0, 200)); })
          .catch(function (e) { logE('autorun failed:', s.name, e); });
      });
    });
  }

  var dbg = { el: null, tab: 'console', picked: null, picking: false, hover: null, hl: null, code: '', filter: '', level: 'all', snippets: [] };
  var BTN = 'background:#2a3942;color:#e9edef;border:0;padding:3px 8px;border-radius:6px;cursor:pointer;font:11px system-ui';
  var INP = 'padding:3px 6px;border-radius:6px;border:1px solid #3b4a54;background:#0b141a;color:#e9edef;font:11px system-ui';
  var MONO = 'font:11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;white-space:pre-wrap;word-break:break-word';
  function setDebug(on) {
    state.debug = !!on;
    idb.putSetting('debug', state.debug);
    if (state.debug) whenBody(showDebug); else hideDebug();
    var cb = document.getElementById('was-debug'); if (cb) cb.checked = state.debug;
    log('debug window', state.debug ? 'ON' : 'OFF');
    return state.debug;
  }
  function hideDebug() { stopPicker(); if (dbg.el) { dbg.el.remove(); dbg.el = null; } }
  function saveDebugGeom() {
    if (!dbg.el) return;
    var r = dbg.el.getBoundingClientRect();
    if (r.width && r.height) idb.putSetting('debugGeom', { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
  }
  function showDebug() {
    if (dbg.el || !document.body) return;
    var el = document.createElement('div'); el.id = 'wa-stealth-debug';
    el.style.cssText = 'position:fixed;right:12px;top:12px;width:620px;height:460px;min-width:320px;min-height:180px;max-width:98vw;max-height:96vh;resize:both;overflow:hidden;z-index:2147483646;background:#111b21;color:#e9edef;font:12px system-ui;border-radius:10px;box-shadow:0 6px 30px rgba(0,0,0,.6);display:flex;flex-direction:column;border:1px solid #2a3942';
    el.innerHTML =
      '<div data-dbg="drag" style="cursor:move;padding:6px 8px;display:flex;gap:6px;align-items:center;background:#202c33;user-select:none;touch-action:none">' +
        '<b style="flex:1">WA Stealth debug v' + VERSION + '</b>' +
        '<button data-dbg="diag" style="' + BTN + ';background:#128c4a">Copy diagnostics</button>' +
        '<button data-dbg="close" title="Close (turns debug off)" style="' + BTN + '">\u00d7</button></div>' +
      '<div style="display:flex;gap:4px;padding:5px 8px;border-bottom:1px solid #2a3942">' +
        '<button data-tab="console" style="' + BTN + '">Console</button><button data-tab="dom" style="' + BTN + '">DOM</button><button data-tab="js" style="' + BTN + '">JS</button></div>' +
      '<div data-dbg="body" style="flex:1;overflow:auto;padding:8px;min-height:0"></div>';
    document.body.appendChild(el);
    dbg.el = el;
    shieldKeys(el);
    idb.getSetting('debugGeom').then(function (r) {
      if (!r || !r.v || !dbg.el) return;
      var g = r.v, w = Math.min(g.w || 620, innerWidth - 8), h = Math.min(g.h || 460, innerHeight - 8);
      dbg.el.style.width = w + 'px'; dbg.el.style.height = h + 'px';
      dbg.el.style.left = Math.max(0, Math.min(innerWidth - 100, g.x)) + 'px';
      dbg.el.style.top = Math.max(0, Math.min(innerHeight - 40, g.y)) + 'px';
      dbg.el.style.right = 'auto';
    });
    var drag = null, head = el.querySelector('[data-dbg="drag"]');
    head.addEventListener('pointerdown', function (e) {
      if (e.target.tagName === 'BUTTON') return;
      var r = el.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      el.style.left = r.left + 'px'; el.style.top = r.top + 'px'; el.style.right = 'auto';
      try { head.setPointerCapture(e.pointerId); } catch (er) {}
    });
    head.addEventListener('pointermove', function (e) {
      if (!drag) return;
      el.style.left = Math.max(0, Math.min(innerWidth - 100, e.clientX - drag.dx)) + 'px';
      el.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - drag.dy)) + 'px';
    });
    head.addEventListener('pointerup', function () { if (drag) saveDebugGeom(); drag = null; });
    if (typeof ResizeObserver !== 'undefined') {
      var rt = null;
      new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(saveDebugGeom, 400); }).observe(el);
    }
    el.querySelector('[data-dbg="close"]').onclick = function () { setDebug(false); };
    var diagBtn = el.querySelector('[data-dbg="diag"]');
    diagBtn.onclick = function () {
      diagnosticsText().then(copyText).then(function (ok) {
        diagBtn.textContent = ok === false ? 'Copy failed' : 'Copied \u2713';
        setTimeout(function () { diagBtn.textContent = 'Copy diagnostics'; }, 1800);
      }).catch(function (e) { logE('diagnostics failed', e); diagBtn.textContent = 'Failed (see console)'; });
    };
    el.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { dbg.tab = b.getAttribute('data-tab'); renderDebugTab(); }; });
    renderDebugTab();
  }
  function dbgBody() { return dbg.el && dbg.el.querySelector('[data-dbg="body"]'); }
  function renderDebugTab() {
    var body = dbgBody(); if (!body) return;
    if (dbg.tab !== 'dom') stopPicker();
    dbg.el.querySelectorAll('[data-tab]').forEach(function (b) { b.style.background = b.getAttribute('data-tab') === dbg.tab ? '#005c4b' : '#2a3942'; });
    if (dbg.tab === 'console') renderConsoleTab(body);
    else if (dbg.tab === 'dom') renderDomTab(body);
    else renderJsTab(body);
  }

  // Console tab
  function logMatches(l) {
    if (dbg.level === 'error' && l.l !== 'error') return false;
    if (dbg.level === 'warn' && l.l !== 'error' && l.l !== 'warn') return false;
    return !dbg.filter || l.m.toLowerCase().indexOf(dbg.filter) > -1;
  }
  function logRow(l) {
    var d = document.createElement('div');
    d.style.cssText = 'padding:1px 0;border-bottom:1px solid #1b252b;color:' + (l.l === 'error' ? '#ff8a80' : l.l === 'warn' ? '#ffd180' : l.l === 'sep' ? '#53bdeb' : '#d1d7db');
    d.textContent = fmtLine(l);
    return d;
  }
  function renderConsoleTab(body) {
    body.innerHTML = '<div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;position:sticky;top:-8px;background:#111b21;padding:4px 0">' +
      '<input data-c="filter" placeholder="Filter" style="' + INP + ';flex:1;min-width:120px">' +
      '<select data-c="level" style="' + INP + '"><option value="all">All</option><option value="warn">Warnings + errors</option><option value="error">Errors</option></select>' +
      '<button data-c="copy" style="' + BTN + '">Copy shown</button><button data-c="clear" style="' + BTN + '">Clear</button>' +
      '<span data-c="count" style="color:#8696a0;align-self:center"></span></div><div data-c="list" style="' + MONO + '"></div>';
    var f = body.querySelector('[data-c="filter"]'), lv = body.querySelector('[data-c="level"]');
    f.value = dbg.filter; lv.value = dbg.level;
    f.oninput = function () { dbg.filter = f.value.toLowerCase(); fillConsole(); };
    lv.onchange = function () { dbg.level = lv.value; fillConsole(); };
    body.querySelector('[data-c="copy"]').onclick = function () {
      copyText(logBuf.filter(logMatches).map(fmtLine).join('\n')).then(function () { toast('Log copied'); });
    };
    body.querySelector('[data-c="clear"]').onclick = function () { logBuf = []; flushLogs(); fillConsole(); };
    fillConsole();
  }
  function fillConsole() {
    var body = dbgBody(); if (!body) return;
    var list = body.querySelector('[data-c="list"]'); if (!list) return;
    list.textContent = '';
    var shown = logBuf.filter(logMatches);
    shown.forEach(function (l) { list.appendChild(logRow(l)); });
    var c = body.querySelector('[data-c="count"]'); if (c) c.textContent = shown.length + '/' + logBuf.length + ' lines';
    body.scrollTop = body.scrollHeight;
  }
  function debugAppendLog(l) {
    if (!dbg.el || dbg.tab !== 'console' || !logMatches(l)) return;
    var body = dbgBody(), list = body && body.querySelector('[data-c="list"]'); if (!list) return;
    var atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
    list.appendChild(logRow(l));
    while (list.childNodes.length > LOG_MAX) list.removeChild(list.firstChild);
    var c = body.querySelector('[data-c="count"]'); if (c) c.textContent = list.childNodes.length + '/' + logBuf.length + ' lines';
    if (atBottom) body.scrollTop = body.scrollHeight;
  }

  // DOM tab
  var GOOD_ATTRS = ['data-testid', 'data-icon', 'aria-label', 'role', 'data-tab', 'title', 'contenteditable', 'data-id'];
  function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'); }
  function attrSel(el) {
    var tag = el.tagName.toLowerCase();
    if (el.id && !/\d{3,}/.test(el.id)) return '#' + cssEsc(el.id);
    for (var i = 0; i < GOOD_ATTRS.length; i++) {
      var a = GOOD_ATTRS[i], v = el.getAttribute(a);
      if (v != null && v.length < 80 && !/[\n"]/.test(v)) return tag + '[' + a + '="' + v + '"]';
    }
    return '';
  }
  function countSel(sel) { try { return document.querySelectorAll(sel).length; } catch (e) { return -1; } }
  function uniqueSel(el) {
    var parts = [], node = el;
    for (var i = 0; i < 8 && node && node.nodeType === 1 && node !== document.body && node !== document.documentElement; i++) {
      var p = attrSel(node);
      if (!p) {
        p = node.tagName.toLowerCase();
        var par = node.parentElement;
        if (par) { var sibs = [].filter.call(par.children, function (c) { return c.tagName === node.tagName; }); if (sibs.length > 1) p += ':nth-of-type(' + (sibs.indexOf(node) + 1) + ')'; }
      }
      parts.unshift(p);
      var sel = parts.join(' > ');
      if (countSel(sel) === 1) return sel;
      if (p.charAt(0) === '#') break;
      node = node.parentElement;
    }
    return parts.join(' > ');
  }
  function genericSel(el) { // stable, attribute-only selector: what the script itself should rely on
    var node = el;
    for (var i = 0; i < 6 && node && node.nodeType === 1; i++) {
      var p = attrSel(node);
      if (p && p.indexOf('[data-id=') < 0 && p.indexOf('[title=') < 0 && p.indexOf('[aria-label=') < 0) return node === el ? p : p + ' ' + el.tagName.toLowerCase();
      node = node.parentElement;
    }
    return el.tagName.toLowerCase();
  }
  function isOurs(n) { var e = n && (n.nodeType === 1 ? n : n.parentElement); return !!(e && e.closest && e.closest(OUR_SEL)); }
  function renderDomTab(body) {
    body.innerHTML = '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">' +
      '<button data-d="pick" style="' + BTN + ';background:#005c4b">Pick element</button>' +
      '<button data-d="parent" style="' + BTN + '">Parent</button><button data-d="child" style="' + BTN + '">First child</button>' +
      '<button data-d="copysel" style="' + BTN + '">Copy selector</button><button data-d="copyhtml" style="' + BTN + '">Copy HTML</button>' +
      '<span style="color:#8696a0;align-self:center">picked element = $was</span></div>' +
      '<div style="display:flex;gap:6px;margin-bottom:6px"><input data-d="sel" placeholder="Test a CSS selector" style="' + INP + ';flex:1"><button data-d="test" style="' + BTN + '">Test</button><span data-d="testres" style="color:#8696a0;align-self:center"></span></div>' +
      '<div data-d="info" style="color:#8696a0">Click "Pick element", then click anything in WhatsApp (the click is not passed to WhatsApp). Esc cancels.</div>' +
      '<details style="margin-top:10px"><summary style="cursor:pointer">Selectors this script relies on (match counts)</summary><div data-d="sels" style="' + MONO + ';margin-top:4px"></div></details>';
    var q = function (s) { return body.querySelector('[data-d="' + s + '"]'); };
    q('pick').onclick = function () { if (dbg.picking) stopPicker(); else startPicker(); };
    q('parent').onclick = function () { if (dbg.picked && dbg.picked.parentElement && dbg.picked.parentElement !== document.documentElement) inspectEl(dbg.picked.parentElement); };
    q('child').onclick = function () { if (dbg.picked && dbg.picked.firstElementChild) inspectEl(dbg.picked.firstElementChild); };
    q('copysel').onclick = function () { if (dbg.picked) copyText(uniqueSel(dbg.picked)).then(function () { toast('Selector copied'); }); };
    q('copyhtml').onclick = function () { if (dbg.picked) copyText(dbg.picked.outerHTML.slice(0, 20000)).then(function () { toast('HTML copied'); }); };
    var sel = q('sel'), res = q('testres');
    var test = function () {
      var s = sel.value.trim(); if (!s) return;
      var nodes; try { nodes = [].filter.call(document.querySelectorAll(s), function (n) { return !isOurs(n); }); } catch (e) { res.textContent = 'invalid selector'; return; }
      res.textContent = nodes.length + ' match' + (nodes.length === 1 ? '' : 'es') + (nodes.length ? ' (outlined; first picked)' : '');
      flash(nodes.slice(0, 50));
      if (nodes[0]) inspectEl(nodes[0], true);
    };
    q('test').onclick = test;
    sel.addEventListener('keydown', function (e) { if (e.key === 'Enter') test(); });
    var sd = q('sels');
    body.querySelector('details').addEventListener('toggle', function () {
      var c = selectorCounts();
      sd.textContent = SCRIPT_SELECTORS.map(function (s) { return (c[s[0]] + '').padStart(4) + '  ' + s[0] + '\n      ' + s[1]; }).join('\n');
    });
    if (dbg.picked && document.contains(dbg.picked)) renderInspect();
  }
  function flash(nodes) {
    nodes.forEach(function (n) {
      var o = n.style.outline; n.style.outline = '2px solid #ff00c8';
      setTimeout(function () { n.style.outline = o; }, 1500);
    });
  }
  function inspectEl(el, keepSel) {
    dbg.picked = el; window.$was = el;
    if (dbg.tab !== 'dom') { dbg.tab = 'dom'; renderDebugTab(); }
    var body = dbgBody(), sel = body && body.querySelector('[data-d="sel"]');
    if (sel && !keepSel) sel.value = '';
    renderInspect();
    flash([el]);
  }
  function kv(parent, k, v, mono) {
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;padding:2px 0;border-bottom:1px solid #1b252b';
    var a = document.createElement('div'); a.style.cssText = 'color:#8696a0;min-width:110px;flex:none'; a.textContent = k;
    var b = document.createElement('div'); b.style.cssText = (mono ? MONO : 'word-break:break-word') + ';flex:1'; b.textContent = v;
    row.appendChild(a); row.appendChild(b); parent.appendChild(row);
    return b;
  }
  function renderInspect() {
    var body = dbgBody(), info = body && body.querySelector('[data-d="info"]'); if (!info || !dbg.picked) return;
    var el = dbg.picked; info.textContent = ''; info.style.color = '#e9edef';
    var u = uniqueSel(el), g = genericSel(el), r = el.getBoundingClientRect();
    var useSel = function (node, s) { node.style.cursor = 'pointer'; node.title = 'Click to test this selector'; node.onclick = function () { var i = body.querySelector('[data-d="sel"]'); i.value = s; body.querySelector('[data-d="test"]').click(); }; };
    useSel(kv(info, 'unique selector', u + '   (' + countSel(u) + ')', true), u);
    useSel(kv(info, 'stable selector', g + '   (' + countSel(g) + ' matches)', true), g);
    kv(info, 'element', '<' + el.tagName.toLowerCase() + '>  ' + Math.round(r.width) + '\u00d7' + Math.round(r.height) + ' at ' + Math.round(r.left) + ',' + Math.round(r.top) + '  children: ' + el.children.length);
    var host = el.closest('[data-id]');
    if (host) kv(info, 'message node', 'data-id=' + host.getAttribute('data-id') + '  full id: ' + (fullId(host.getAttribute('data-id')) || 'not resolved'), true);
    [].forEach.call(el.attributes, function (a) { kv(info, '@' + a.name, a.value.length > 400 ? a.value.slice(0, 400) + '\u2026' : a.value, true); });
    var t = (el.innerText || el.textContent || '').trim();
    if (t) kv(info, 'text', t.length > 300 ? t.slice(0, 300) + '\u2026' : t);
    var pre = document.createElement('pre'); pre.style.cssText = MONO + ';background:#0b141a;padding:6px;border-radius:6px;max-height:220px;overflow:auto;margin-top:6px';
    pre.textContent = el.outerHTML.length > 3000 ? el.outerHTML.slice(0, 3000) + '\n\u2026 (' + el.outerHTML.length + ' chars; Copy HTML for all)' : el.outerHTML;
    info.appendChild(pre);
  }
  function pickMove(e) {
    var t = e.target;
    if (!dbg.hl) return;
    if (isOurs(t)) { dbg.hl.style.display = 'none'; dbg.hover = null; return; }
    dbg.hover = t;
    var r = t.getBoundingClientRect();
    dbg.hl.style.cssText += ';display:block;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
  }
  function pickBlock(e) {
    if (isOurs(e.target)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === 'click') { var t = dbg.hover || e.target; stopPicker(); inspectEl(t); }
  }
  function pickKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stopPicker(); } }
  var PICK_EVENTS = ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick', 'contextmenu'];
  function startPicker() {
    if (dbg.picking || !document.body) return;
    dbg.picking = true;
    var hl = document.createElement('div'); hl.id = 'wa-stealth-pick-hl';
    hl.style.cssText = 'position:fixed;display:none;pointer-events:none;z-index:2147483645;border:2px solid #ff00c8;background:rgba(255,0,200,.12);border-radius:3px';
    document.body.appendChild(hl); dbg.hl = hl;
    document.addEventListener('mousemove', pickMove, true);
    PICK_EVENTS.forEach(function (t) { document.addEventListener(t, pickBlock, true); });
    document.addEventListener('keydown', pickKey, true);
    var b = dbgBody() && dbgBody().querySelector('[data-d="pick"]'); if (b) b.textContent = 'Picking\u2026 (Esc)';
  }
  function stopPicker() {
    if (!dbg.picking) return;
    dbg.picking = false;
    document.removeEventListener('mousemove', pickMove, true);
    PICK_EVENTS.forEach(function (t) { document.removeEventListener(t, pickBlock, true); });
    document.removeEventListener('keydown', pickKey, true);
    if (dbg.hl) { dbg.hl.remove(); dbg.hl = null; }
    var b = dbgBody() && dbgBody().querySelector('[data-d="pick"]'); if (b) b.textContent = 'Pick element';
  }

  // JS tab
  function loadSnippets() { return idb.getSetting('snippets').then(function (r) { dbg.snippets = (r && r.v) || []; return dbg.snippets; }); }
  function saveSnippets() { return idb.putSetting('snippets', dbg.snippets); }
  function renderJsTab(body) {
    body.innerHTML = '<textarea data-j="code" spellcheck="false" placeholder="JavaScript, runs in the page (like the DevTools console). Globals: WPP, waStealth, $was. Ctrl/Cmd+Enter runs. With await, use return to show a value." style="width:100%;height:130px;box-sizing:border-box;resize:vertical;' + MONO + ';background:#0b141a;color:#e9edef;border:1px solid #2a3942;border-radius:6px;padding:6px"></textarea>' +
      '<div style="display:flex;gap:6px;margin:6px 0;flex-wrap:wrap"><button data-j="run" style="' + BTN + ';background:#005c4b">Run</button>' +
      '<input data-j="name" placeholder="Snippet name" style="' + INP + '"><button data-j="save" style="' + BTN + '">Save snippet</button></div>' +
      '<pre data-j="out" style="' + MONO + ';background:#0b141a;padding:6px;border-radius:6px;max-height:200px;overflow:auto;margin:0 0 8px;min-height:1.5em"></pre>' +
      '<div style="color:#8696a0;margin-bottom:4px">Saved snippets. Autorun ones run on every page load once WhatsApp is ready (results go to the Console tab).</div><div data-j="list"></div>';
    var code = body.querySelector('[data-j="code"]'), out = body.querySelector('[data-j="out"]'), name = body.querySelector('[data-j="name"]');
    code.value = dbg.code;
    code.oninput = function () { dbg.code = code.value; };
    var run = function (src, label) {
      out.style.color = '#8696a0'; out.textContent = 'running\u2026';
      runCode(src).then(function (v) { out.style.color = '#d1d7db'; out.textContent = inspectVal(v); log('js ok', label || '(editor)'); })
        .catch(function (e) {
          out.style.color = '#ff8a80';
          out.textContent = (e && e.name ? e.name + ': ' + e.message : String(e)) + (e && e.stack ? '\n' + String(e.stack).split('\n').slice(1, 5).join('\n') : '') +
            (e instanceof EvalError || /unsafe-eval|Content Security Policy/i.test(String(e && e.message)) ? '\n\nThe page blocks eval here; use DevTools instead.' : '');
          logE('js error', label || '(editor)', e);
        });
    };
    body.querySelector('[data-j="run"]').onclick = function () { run(code.value); };
    code.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(code.value); }
      else if (e.key === 'Tab') { e.preventDefault(); var s = code.selectionStart; code.value = code.value.slice(0, s) + '  ' + code.value.slice(code.selectionEnd); code.selectionStart = code.selectionEnd = s + 2; dbg.code = code.value; }
    });
    body.querySelector('[data-j="save"]').onclick = function () {
      var n = name.value.trim(); if (!n) { name.focus(); toast('Give the snippet a name'); return; }
      loadSnippets().then(function (list) {
        var ex = list.filter(function (s) { return s.name === n; })[0];
        if (ex) { ex.code = code.value; ex.updatedAt = nowISO(); } else list.push({ name: n, code: code.value, autorun: false, updatedAt: nowISO() });
        return saveSnippets();
      }).then(function () { toast('Saved "' + n + '"'); fillSnippets(); });
    };
    dbg.runSnippet = run;
    fillSnippets();
  }
  function fillSnippets() {
    var body = dbgBody(), list = body && body.querySelector('[data-j="list"]'); if (!list) return;
    loadSnippets().then(function (snips) {
      list.textContent = '';
      if (!snips.length) { list.textContent = 'None yet.'; list.style.color = '#8696a0'; return; }
      list.style.color = '';
      snips.forEach(function (s, i) {
        var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid #1b252b';
        var nm = document.createElement('span'); nm.style.cssText = 'flex:1;word-break:break-all'; nm.textContent = s.name; nm.title = s.code.slice(0, 500);
        var lab = document.createElement('label'); lab.style.cssText = 'color:#8696a0;white-space:nowrap';
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!s.autorun;
        cb.onchange = function () { dbg.snippets[i].autorun = cb.checked; saveSnippets(); log('snippet', s.name, 'autorun', cb.checked); };
        lab.appendChild(cb); lab.appendChild(document.createTextNode(' autorun'));
        var mk = function (t, fn, color) { var b = document.createElement('button'); b.textContent = t; b.style.cssText = BTN + (color ? ';color:' + color : ''); b.onclick = fn; return b; };
        row.appendChild(nm); row.appendChild(lab);
        row.appendChild(mk('Load', function () { var c = body.querySelector('[data-j="code"]'); c.value = s.code; dbg.code = s.code; body.querySelector('[data-j="name"]').value = s.name; }));
        row.appendChild(mk('Run', function () { dbg.runSnippet(s.code, s.name); }));
        row.appendChild(mk('Delete', function () { waConfirm('Delete snippet "' + s.name + '"?', function () { dbg.snippets.splice(i, 1); saveSnippets().then(fillSnippets); }); }, '#ff8a80'));
        list.appendChild(row);
      });
    });
  }

  var decorateTimer = null;
  function observe() {
    if (!document.body) { setTimeout(observe, 500); return; }
    updateBadge(); decorate(); domScan();
    if (state.debug) showDebug();
    new MutationObserver(function (muts) {
      // ignore mutations caused only by our own UI
      var ours = muts.every(function (mu) {
        if (isOurs(mu.target)) return true;
        var nodes = [].slice.call(mu.addedNodes).concat([].slice.call(mu.removedNodes));
        return nodes.length > 0 && nodes.every(function (n) { return n.nodeType === 1 && (n.matches(OUR_SEL) || isOurs(n)); });
      });
      if (ours) return;
      clearTimeout(decorateTimer);
      decorateTimer = setTimeout(function () { try { decorate(); domScan(); } catch (e) { logE('decorate error', e); } }, 800);
    }).observe(document.body, { childList: true, subtree: true });
  }

  // ---------- Public API ----------
  window.waStealth = {
    version: VERSION,
    on: function () { state.on = true; updateBadge(); return this.status(); },
    off: function () { state.on = false; updateBadge(); log('OFF'); return this.status(); },
    badge: function (show) { state.badge = show !== false; updateBadge(); return state.badge; },
    debug: function (on) { return setDebug(on !== false); },
    diagnostics: diagnostics,
    copyDiagnostics: function () { return diagnosticsText().then(copyText); },
    logs: function () { return logBuf.map(fmtLine).join('\n'); },
    status: function () {
      var s = { version: VERSION, waJs: window.WPP && window.WPP.version, on: state.on, wppReady: state.wppReady, internalHooks: waHookCount(), hooks: state.hooks.slice(), blocked: state.blocked, eventsBound: eventsBound, events: Object.assign({}, state.counts), db: DB_NAME };
      log('status', s);
      if (!s.internalHooks) logW('WARNING: WhatsApp receipt functions not hooked = do not trust stealth.');
      return s;
    },
    history: function () { if (!panelEl) showPanel(); return idb.all(); },
    openChat: jumpToChat,
    openMessage: function (id) { return jumpToMsg({ id: id }); },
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
            fillFromId(rec);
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
                ['chatId', 'author', 'pushname'].forEach(function (k) { if (!old[k] && rec[k]) old[k] = rec[k]; });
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
    _test: { recordMessage: recordMessage, recordEdit: recordEdit, recordRevoke: recordRevoke, idb: idb, domScan: domScan, decorate: decorate, renderHistory: renderHistory, installHooks: installHooks, parseId: parseId, fillFromId: fillFromId, resolveInfo: resolveInfo, recordLabels: recordLabels, runCode: runCode, showPanel: showPanel, inspectEl: inspectEl, renderDebugTab: renderDebugTab, dbg: dbg, uniqueSel: uniqueSel, genericSel: genericSel }
  };

  loadLogs();
  idb.getSetting('debug').then(function (r) { state.debug = !!(r && r.v); if (state.debug) whenBody(showDebug); });
  setTimeout(runAutoSnippets, 30000); // fallback if wa-js never reports ready
  waitForWPP(); observe();
  setInterval(updateBadge, 5000);
  log('loaded v' + VERSION + ', stealth ON. waStealth.status() to verify. Badge on the left edge; click it for history.');
})();
