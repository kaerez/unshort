// ==UserScript==
// @name         WAS - WhatsApp Stealth
// @namespace    https://github.com/kaerez/unshort/wa-stealth.user.js
// @supportURL   https://github.com/kaerez/unshort/wa-stealth.user.js
// @version      6.9.0
// @updateURL    https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @downloadURL  https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @description  WAS - WhatsApp Stealth
// @author       Erez Kalman
// @match        https://web.whatsapp.com/*
// @run-at       document-start
// @grant        none
// @require      https://raw.githubusercontent.com/kaerez/unshort/main/wppconnect-wa.js
// @license      Custom Source-Available & Commercial Dual License (see license notice below)
// @copyright    2026, Erez Kalman
// ==/UserScript==

/*
 * WAS - WhatsApp Stealth
 * Copyright (c) 2026 Erez Kalman. All Rights Reserved.
 * SPDX-License-Identifier: LicenseRef-KSEC-Source-Available OR LicenseRef-KSEC-Commercial
 *
 * SOURCE-AVAILABLE & COMMERCIAL DUAL LICENSE
 * This software is source-available (not open-source) and is licensed under:
 *   (A) The Personal & Private Non-Commercial License (terms below), OR
 *   (B) A separate proprietary Commercial License issued exclusively by Erez Kalman.
 *
 * 1. Personal & Private Non-Commercial Use Only + Zero-Barrier Copyleft (Option A):
 *    - You may use, copy, modify, fork, or share this software—or any derivative,
 *      rework, port, or standalone version (including versions where third-party
 *      dependencies are removed or replaced)—SOLELY for your own personal,
 *      private, non-commercial use, and ONLY if ALL of the following conditions
 *      are strictly met:
 *      (a) Strictly Personal & Private Non-Commercial: Any business, corporate,
 *          organizational, government, institutional, or commercial use—whether
 *          internal, client-facing, or revenue-generating—is strictly prohibited
 *          without a separate Commercial License from Erez Kalman.
 *      (b) Complete Source Exposure: If you share, publish, fork, or host any
 *          modified or unmodified version, the full source code—including all
 *          modifications, enhancements, wrappers, and integrations—must be
 *          published online in a public, unauthenticated repository with a
 *          prominent, direct link visible to all users.
 *      (c) No Network or SaaS Loopholes: Operating, hosting, or exposing this
 *          software or its functionality over a network—including as SaaS, a web
 *          service, API, proxy, cloud automation, hosted bot, or browser extension—
 *          for anyone other than your sole private self triggers full source-disclosure
 *          and zero-barrier access obligations (and requires a Commercial License
 *          for any non-personal/commercial purpose).
 *      (d) No Access Barriers: Any shared or hosted source code or instance must
 *          be 100% free of charge and accessible without login, account
 *          registration, email capture, paywall, API key gating, or any other
 *          access restriction.
 *      (e) Sticky License & Sole Licensor: Every copy, fork, rework, and derivative
 *          work must retain this exact license and copyright notice intact. Only
 *          Erez Kalman is authorized to grant commercial or proprietary licenses.
 *
 * 2. Cascading Contributor License Agreement (CLA) — Inbound & Downstream:
 *    - A mandatory CLA applies to all contributions, forks, modifications, and
 *      derivative works at every level.
 *    - By submitting a contribution OR creating, hosting, or distributing any
 *      fork, rework, or derivative work of this software, you irrevocably assign
 *      and grant to Erez Kalman a perpetual, worldwide, royalty-free, exclusive
 *      commercial right and sublicensable license to use, modify, distribute,
 *      and re-license your changes under any license, including proprietary
 *      Commercial Licenses.
 *    - Mandatory Downstream Propagation: If you maintain or host a fork or
 *      derivative repository, you MUST prominently post this exact CLA requirement
 *      in your repository and enforce that all downstream contributors to your
 *      fork are bound by these exact same CLA terms—granting the identical
 *      irrevocable commercial and re-licensing rights directly to Erez Kalman—
 *      prior to accepting or merging any third-party changes.
 *
 * ---------------------------------------------------------------------------
 * Third-Party Notices:
 * This script loads wppconnect-team/wa-js (v4.8.6), licensed under the
 * Apache License, Version 2.0 (https://apache.org).
 * Copyright (c) WPPConnect Team.
 * (Removing or replacing this third-party library does not alter, limit, or
 * waive the source-available, copyright, or CLA terms governing WAS - WhatsApp Stealth.)
 * ---------------------------------------------------------------------------
 */


(function () {
  'use strict';
  var VERSION = '6.9.0';
  // ---------- Single instance + loader protection ----------
  // Two installs of this script (e.g. one from the GitHub URL and one pasted by hand) also load wa-js twice. wa-js traps
  // window.__d / window.require with an accessor seeded from descriptor.value; a second wa-js that loads after WhatsApp
  // has set __d copies `undefined` from the first copy's accessor, and WhatsApp's own bundles then fail with
  // "__d is not a function" (WhatsApp breaks, every hook fails). The copy that runs first fixes this below, without
  // touching wa-js: once WhatsApp has set __d/require, the accessors become plain data properties, so any later wa-js
  // copies the real function. It also pins window.WPP so a later wa-js cannot swap it. Duplicate bodies stop here.
  var prior = window.__wasInstance || (window.waStealth && { version: window.waStealth.version || '?', legacy: true });
  if (prior) {
    if (!prior.legacy) {
      prior.duplicates = (prior.duplicates || 0) + 1;
      prior.duplicateVersions = (prior.duplicateVersions || []).concat([VERSION]);
    }
    var dupMsg = 'WAS: a second copy of this userscript is installed (running v' + prior.version + ', duplicate v' + VERSION +
      '). Disable or delete one in Tampermonkey.' + (prior.legacy
        ? ' The running copy is older than 6.8.8 and cannot protect WhatsApp\u2019s module loader, so WhatsApp Web may break ("__d is not a function") until the extra copy is removed.'
        : ' WAS kept WhatsApp\u2019s module loader intact, but two copies of wa-js are still loaded.');
    try { console.error('[wa-stealth] ' + dupMsg); } catch (e) {}
    if (typeof prior.onDuplicate === 'function') { try { prior.onDuplicate(dupMsg); } catch (e) {} }
    else if (prior.legacy) { var showDup = function () { if (!document.body) return setTimeout(showDup, 500); try { alert(dupMsg); } catch (e) {} }; setTimeout(showDup, 3000); }
    return;
  }
  var instance = { version: VERSION, at: Date.now(), duplicates: 0, duplicateVersions: [], ignoredWPP: 0, loader: {}, onDuplicate: null };
  try { Object.defineProperty(window, '__wasInstance', { value: instance, writable: false, configurable: false }); } catch (e) { window.__wasInstance = instance; }
  (function protectLoader() {
    function toData(key, v) { try { Object.defineProperty(window, key, { value: v, writable: true, configurable: true, enumerable: true }); instance.loader[key] = 'data'; return true; } catch (e) { return false; } }
    function guard(key) {
      var d; try { d = Object.getOwnPropertyDescriptor(window, key); } catch (e) { return; }
      if (!d) { instance.loader[key] = 'absent'; return; }
      if (!d.get && !d.set) { instance.loader[key] = 'data'; return; }
      if (d.configurable === false) { instance.loader[key] = 'locked'; return; }
      var cur; try { cur = d.get ? d.get.call(window) : undefined; } catch (e) {}
      if (cur != null) { toData(key, cur); return; }           // already set by WhatsApp: freeze it as a value
      if (d.get && d.get.__wasGuard) return;                   // our wrapper is in place, still waiting for WhatsApp
      var get = d.get, set = d.set;
      var g = function () { return get ? get.call(window) : undefined; };
      g.__wasGuard = true;
      try {
        Object.defineProperty(window, key, { configurable: true, enumerable: true, get: g,
          set: function (v) { if (set) { try { set.call(window, v); } catch (e) {} } toData(key, v); } }); // wa-js's setter still fires first
        instance.loader[key] = 'trapped';
      } catch (e) {}
    }
    function pass() { guard('__d'); guard('require'); }
    pass();
    var t0 = Date.now(), iv = setInterval(function () { pass(); if (Date.now() - t0 > 60000 || (instance.loader.__d === 'data' && instance.loader.require === 'data')) clearInterval(iv); }, 200);
    var first = window.WPP;
    if (first) {
      try {
        Object.defineProperty(window, 'WPP', { configurable: true, enumerable: true, get: function () { return first; },
          set: function (v) { if (v && v !== first) instance.ignoredWPP++; } });
      } catch (e) {}
    }
  })();
  var MEDIA_TYPES = ['image', 'video', 'audio', 'ptt', 'document', 'sticker', 'gif'];
  var state = { on: true, hooks: [], blocked: 0, wppReady: false, badge: true, debug: false, theme: 'light', waMarkers: {}, counts: { new: 0, edit: 0, revoke: 0 } };
  var OUR_SEL = '#wa-stealth-panel, #wa-stealth-badge, #wa-stealth-confirm, #wa-stealth-viewer, #wa-stealth-player, #wa-stealth-debug, #wa-stealth-pick-hl, #wa-stealth-toast, #wa-stealth-status, #wa-stealth-settings, #wa-stealth-chatovr, #wa-stealth-kindovr, #wa-stealth-msg, [data-was-hdr], [data-was-stdl], [data-was-strules]';
  function noop() {}
  function nowISO() { return new Date().toISOString(); }
  function fmt(ts) { var d = new Date(ts); return isNaN(d) ? String(ts) : d.toLocaleString('en-GB', { hour12: false }); }
  function toMs(v) { if (v == null || v === '') return 0; var n = typeof v === 'number' ? v : Date.parse(v); return isNaN(n) ? 0 : n; }
  function localDay(ms) { var d = new Date(ms); if (isNaN(d)) return ''; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function serialize(id) { if (!id) return ''; if (typeof id === 'string') return id; if (id._serialized) return String(id._serialized); try { var s = id.toString(); if (s && s !== '[object Object]') return s; } catch (e) {} return ''; }
  function whenBody(fn) { if (document.body) fn(); else setTimeout(function () { whenBody(fn); }, 300); }

  // ---------- Theme (light / dark). Light overrides the dark inline styles via !important on .was-root surfaces. ----------
  var L = 'html[data-was-theme="light"] .was-root';
  var THEME_CSS = [
    // Surfaces
    L + '{background:#ffffff!important;color:#111b21!important;border-color:#d7dde3!important;box-shadow:0 10px 40px rgba(0,0,0,.18)!important}',
    // Every text dark by default (fixes faint grey-on-white); colours below are restored at higher specificity.
    L + ' *{color:#111b21!important}',
    L + ' [style*="#0b141a"]{background-color:#ffffff!important}',
    L + ' [style*="#111b21"]{background-color:#f6f8fa!important}',
    L + ' [style*="#202c33"]{background-color:#eef1f4!important}',
    L + ' [style*="#1f2c34"]{background-color:#ffffff!important}',
    L + ' [style*="#2a3942"]{background-color:#e7ebef!important;border-color:#d7dde3!important}',
    L + ' [style*="#5a1f26"]{background-color:#fbe3e5!important}',
    L + ' input,' + L + ' select,' + L + ' textarea,' + L + ' pre{background:#f0f2f5!important;color:#111b21!important;border-color:#cfd8dd!important}',
    L + ' ::placeholder{color:#7a8894!important}',
    // Muted text: readable but still secondary
    L + ' [style*="#8696a0"],' + L + ' [style*="#667"],' + L + ' [style*="#777"],' + L + ' [style*="#999"],' + L + ' [style*="#aebac1"]{color:#44515a!important}',
    // Semantic colours, darkened for white
    L + ' [style*="#8ab4f8"]{color:#1a66c9!important}',
    L + ' [style*="#ff8a80"]{color:#c0392b!important}',
    L + ' [style*="#ffd180"]{color:#9a6a00!important}',
    L + ' [style*="#ffb3ba"]{color:#b3261e!important}',
    // Keep white text on the coloured (green/red) accent surfaces (buttons, active tabs)
    L + ' [style*="#128c4a"],' + L + ' [style*="#005c4b"],' + L + ' [style*="#f15c6d"]{color:#ffffff!important}',
    // Colours set via element.style (buttons, tabs, cards) serialize to rgb(), so the hex rules above miss them.
    // These match the rgb() forms Chrome produces, so .style-built surfaces theme correctly too.
    L + ' [style*="rgb(11, 20, 26)"],' + L + ' [style*="rgb(31, 44, 52)"]{background-color:#ffffff!important}',
    L + ' [style*="rgb(17, 27, 33)"]{background-color:#f6f8fa!important}',
    L + ' [style*="rgb(32, 44, 51)"]{background-color:#eef1f4!important}',
    L + ' [style*="rgb(42, 57, 66)"]{background-color:#e7ebef!important;border-color:#d7dde3!important}',
    L + ' [style*="rgb(90, 31, 38)"]{background-color:#fbe3e5!important}',
    L + ' [style*="rgb(134, 150, 160)"],' + L + ' [style*="rgb(102, 102, 119)"]{color:#44515a!important}',
    L + ' [style*="rgb(138, 180, 248)"]{color:#1a66c9!important}',
    L + ' [style*="rgb(255, 138, 128)"]{color:#c0392b!important}',
    L + ' [style*="rgb(255, 209, 128)"]{color:#9a6a00!important}',
    L + ' [style*="rgb(255, 179, 186)"]{color:#b3261e!important}',
    // accent surfaces (green/red) keep white text
    L + ' [style*="rgb(18, 140, 74)"],' + L + ' [style*="rgb(0, 92, 75)"],' + L + ' [style*="rgb(241, 92, 109)"]{color:#ffffff!important}',
    // Ignored history rows: faint yellow in both themes
    '.was-root .was-ign{background-color:rgba(255,214,90,.10)!important;border-radius:6px}',
    L + ' .was-ign{background-color:#fff7d1!important}'
  ].join('\n');
  function injectTheme() { if (document.getElementById('wa-stealth-theme')) return; var st = document.createElement('style'); st.id = 'wa-stealth-theme'; st.textContent = THEME_CSS; (document.head || document.documentElement).appendChild(st); }
  function applyTheme(t) { state.theme = t === 'dark' ? 'dark' : 'light'; injectTheme(); document.documentElement.setAttribute('data-was-theme', state.theme); updateThemeChips(); }
  function toggleTheme() { applyTheme(state.theme === 'light' ? 'dark' : 'light'); idb.putSetting('theme', state.theme); }
  function updateThemeChips() { [].forEach.call(document.querySelectorAll('[data-was-themechip]'), function (c) { c.textContent = state.theme === 'light' ? '\u263C Light' : '\u263E Dark'; }); }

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
    clearEvents: function () { return tx('events', 'readwrite', function (s) { return s.clear(); }); },
    // Remove edit/delete events belonging to these message ids (bare or media: form).
    delEventsFor: function (ids) {
      var set = {}; (ids || []).forEach(function (id) { set[id] = 1; set[String(id).replace(/^media:/, '')] = 1; });
      if (!Object.keys(set).length) return Promise.resolve(0);
      return tx('events', 'readwrite', function (s) {
        var n = 0, req = s.openCursor();
        req.onsuccess = function () { var c = req.result; if (!c) return; if (set[c.value && c.value.id]) { c.delete(); n++; } c.continue(); };
        return { get result() { return n; } };
      });
    },
    getSetting: function (k) { return tx('settings', 'readonly', function (s) { return s.get(k); }); },
    putSetting: function (k, v) { return tx('settings', 'readwrite', function (s) { return s.put({ k: k, v: v }); }); }
  };

  // ---------- Config: retention, size caps, capture rules ----------
  // Three layers, most specific wins: global -> chat kind (DM / group / status / channel) -> one chat or status contact.
  // Override keys: a chat jid (DM, group, channel) or 'status:<contact jid>' for one contact's statuses.
  var CATS = ['text', 'image', 'video', 'voice', 'document', 'sticker'];          // content types
  var KINDS = ['dm', 'group', 'status', 'channel'];                              // where a message came from
  var KIND_LABELS = { dm: 'DMs (1:1)', group: 'Groups', status: 'Status', channel: 'Channels' };
  var KIND_PLURAL = { dm: 'DMs', group: 'groups', status: 'statuses', channel: 'channels' };
  var STATUS_JID = 'status@broadcast';
  function defaultCapture() { var c = {}; CATS.forEach(function (k) { c[k] = true; }); return c; }
  function cleanLayer(o) {
    o = o && typeof o === 'object' ? o : {};
    var out = {};
    if (o.disabled != null) out.disabled = !!o.disabled;
    if (o.ignored != null) out.ignored = !!o.ignored;   // hidden from history (still recorded)
    if (o.retentionDays != null && o.retentionDays !== '') out.retentionDays = Math.max(0, +o.retentionDays || 0);
    if (o.maxMediaMB != null && o.maxMediaMB !== '') out.maxMediaMB = Math.max(0, +o.maxMediaMB || 0);
    if (o.capture && typeof o.capture === 'object') {
      var c = {}; CATS.forEach(function (k) { if (o.capture[k] != null) c[k] = !!o.capture[k]; });
      if (Object.keys(c).length) out.capture = c;
    }
    return out;
  }
  function normalizeConfig(v) {
    v = v || {};
    var g = v.global || {}, gcap = g.capture || {};
    var kinds = {}; KINDS.forEach(function (k) { kinds[k] = cleanLayer(v.kinds && v.kinds[k]); });
    var overrides = {};
    Object.keys(v.overrides && typeof v.overrides === 'object' ? v.overrides : {}).forEach(function (j) {
      if (j === STATUS_JID) { if (!Object.keys(kinds.status).length) kinds.status = cleanLayer(v.overrides[j]); return; } // pre-6.9 "all statuses" override
      overrides[j] = cleanLayer(v.overrides[j]);
    });
    // Pre-6.9 configs had Status / Channels as capture categories; they are chat kinds now.
    if (gcap.status === false && kinds.status.disabled == null) kinds.status.disabled = true;
    if (gcap.channel === false && kinds.channel.disabled == null) kinds.channel.disabled = true;
    var cap = defaultCapture(); CATS.forEach(function (k) { if (gcap[k] != null) cap[k] = !!gcap[k]; });
    return {
      global: { retentionDays: Math.max(0, +g.retentionDays || 0), maxMediaMB: Math.max(0, +g.maxMediaMB || 0), capture: cap },
      kinds: kinds,
      overrides: overrides
    };
  }
  var config = normalizeConfig(null); // defaults until the stored config loads (capture everything)
  function loadConfig() {
    return Promise.all([idb.getSetting('config'), idb.getSetting('ignoreList')]).then(function (rr) {
      config = normalizeConfig(rr[0] && rr[0].v);
      var legacy = (rr[1] && Array.isArray(rr[1].v)) ? rr[1].v : null;
      if (!legacy) return config;
      // Pre-6.9 kept "ignored" as a separate list; it is an override setting now.
      legacy.forEach(function (j) {
        if (!j) return;
        if (j === STATUS_JID) { config.kinds.status.ignored = true; return; }
        (config.overrides[j] = config.overrides[j] || {}).ignored = true;
      });
      return saveConfig().then(function () { return tx('settings', 'readwrite', function (s) { return s.delete('ignoreList'); }); })
        .then(function () { log('migrated', legacy.length, 'ignored chats into overrides'); return config; });
    });
  }
  // Effective "ignored" for a record and the row toggle. Unignoring under an ignored kind sets an explicit false.
  function isIgnored(m) { return !!recCfg(m).ignored; }
  function pruneOverride(key) { var o = config.overrides[key]; if (o && !Object.keys(o).length) delete config.overrides[key]; }
  function toggleIgnore(m) {
    var key = recordKey(m) || (recordKind(m) === 'status' ? '' : m.chatId);
    var now = isIgnored(m);
    if (key) {
      var o = config.overrides[key] = config.overrides[key] || {};
      if (now) { delete o.ignored; if (effCfg(key).ignored) o.ignored = false; }
      else o.ignored = true;
      pruneOverride(key);
    } else if (recordKind(m)) config.kinds[recordKind(m)].ignored = !now;
    if (now && recordKind(m) === 'group' && m.author && config.overrides[m.author] && config.overrides[m.author].ignored) { delete config.overrides[m.author].ignored; pruneOverride(m.author); }
    return saveConfig();
  }
  function saveConfig() { return idb.putSetting('config', config); }
  // Kind of a chat jid or override key. '' when unknown (record without a chat).
  function jidKind(jid) {
    jid = String(jid || '');
    if (!jid) return '';
    if (jid === STATUS_JID || jid.indexOf('status:') === 0) return 'status';
    if (/@newsletter$/.test(jid)) return 'channel';
    if (isGroupJid(jid)) return 'group';
    return 'dm';
  }
  function recordKind(m) { return jidKind(m.chatId); }
  // Content type of a record (independent of where it came from).
  function msgCategory(m) {
    var t = m.waType || m.type;
    if (t === 'image') return 'image';
    if (t === 'video' || t === 'gif' || t === 'ptv') return 'video';
    if (t === 'ptt' || t === 'audio') return 'voice';
    if (t === 'document') return 'document';
    if (t === 'sticker') return 'sticker';
    return 'text';
  }
  // Override key for a record's most specific layer: one status contact, or the chat.
  function recordKey(m) { return recordKind(m) === 'status' ? (m.author ? 'status:' + m.author : '') : (m.chatId || ''); }
  function applyLayer(e, o) {
    if (!o) return e;
    if (o.disabled != null) e.disabled = !!o.disabled;
    if (o.ignored != null) e.ignored = !!o.ignored;
    if (o.retentionDays != null && o.retentionDays !== '') e.retentionDays = +o.retentionDays;
    if (o.maxMediaMB != null && o.maxMediaMB !== '') e.maxMediaMB = +o.maxMediaMB;
    if (o.capture) Object.assign(e.capture, o.capture);
    return e;
  }
  function globalCfg() { var g = config.global; return { disabled: false, ignored: false, retentionDays: g.retentionDays, maxMediaMB: g.maxMediaMB, capture: Object.assign({}, g.capture) }; }
  function kindCfg(kind) { return applyLayer(globalCfg(), kind && config.kinds[kind]); }
  // Effective settings for a chat jid or override key (global -> kind -> this key).
  function effCfg(key) {
    key = String(key || '');
    if (!key || key === STATUS_JID) return kindCfg(jidKind(key));
    return applyLayer(kindCfg(jidKind(key)), config.overrides[key]);
  }
  // Effective settings for a record. In groups an override on the sender also applies, and the stricter value wins.
  function recCfg(m) {
    var key = recordKey(m), kind = recordKind(m);
    var e = key ? effCfg(key) : kindCfg(kind);
    if (kind === 'group' && m.author && m.author !== m.chatId && config.overrides[m.author]) {
      var a = effCfg(m.author);
      e.disabled = e.disabled || a.disabled;
      e.ignored = e.ignored || a.ignored;
      CATS.forEach(function (k) { if (a.capture[k] === false) e.capture[k] = false; });
      if (a.retentionDays && (!e.retentionDays || a.retentionDays < e.retentionDays)) e.retentionDays = a.retentionDays;
      if (a.maxMediaMB && (!e.maxMediaMB || a.maxMediaMB < e.maxMediaMB)) e.maxMediaMB = a.maxMediaMB;
    }
    return e;
  }
  function captureAllowed(m) {
    var e = recCfg(m); if (e.disabled) return false;
    return e.capture[msgCategory(m)] !== false;
  }
  // Max stored bytes for one media blob of this record (0 = unlimited).
  function mediaCapBytes(m) { var mb = recCfg(m).maxMediaMB; return mb > 0 ? mb * 1024 * 1024 : 0; }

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
  // Outgoing (own) messages are never recorded. An id tells us: "true_..." or the parsed fromMe flag.
  function isOwnId(id, model) {
    if (/^(media:)?true_/.test(String(id || ''))) return true;
    var p = parseId(id); if (p && p.fromMe) return true;
    if (model && model.id && typeof model.id.fromMe === 'boolean') return model.id.fromMe;
    return false;
  }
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
    if (snap.fromMe === true || isOwnId(snap.id, m)) return Promise.resolve(); // record incoming only
    if (!captureAllowed(snap)) return Promise.resolve();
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
    if (!id || isOwnId(id, m)) return Promise.resolve(); // incoming only
    var ep = parseId(id); if (ep && recCfg({ chatId: ep.chat, author: ep.participant }).disabled) return Promise.resolve();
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
    if (!id || isOwnId(id, ev.msg || ev)) return Promise.resolve(); // incoming only
    var rp = parseId(id); if (rp && recCfg({ chatId: rp.chat, author: rp.participant }).disabled) return Promise.resolve();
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
  // Repair old records keyed only by the bare hash (no chat): look the full id up in WhatsApp's own message store.
  function openWADb(name) { return new Promise(function (res, rej) { var r = indexedDB.open(name); r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function legacyBackfill() {
    return idb.all().then(function (all) {
      var need = (all || []).filter(function (m) { return !m.chatId && !parseId(m.id) && String(m.id).indexOf('media:') !== 0 && /^[0-9A-Za-z._-]{6,}$/.test(m.id); });
      if (!need.length) return 0;
      return openWADb('model-storage').then(function (d) {
        if (!d.objectStoreNames.contains('message')) { d.close(); return 0; }
        return new Promise(function (res) { var q = d.transaction('message').objectStore('message').getAllKeys(); q.onsuccess = function () { res(q.result || []); }; q.onerror = function () { res([]); }; })
          .then(function (keys) {
            d.close();
            var map = {}; keys.forEach(function (k) { var p = parseId(String(k)); if (p) map[p.hash] = String(k); });
            var done = 0;
            return need.reduce(function (ch, m) {
              var full = map[bareId(m.id)]; if (!full || full === m.id) return ch;
              return ch.then(function () {
                return withLock(m.id, function () {
                  return idb.get(m.id).then(function (rec) {
                    if (!rec) return;
                    return idb.get(full).then(function (exists) {
                      if (exists) { // merge versions into the existing full-id record, then drop the stray
                        var seen = {}, merged = [];
                        (exists.versions || []).concat(rec.versions || []).forEach(function (v) { var k = v.kind + '|' + v.at + '|' + v.text; if (!seen[k]) { seen[k] = 1; merged.push(v); } });
                        exists.versions = merged.sort(function (a, b) { return toMs(a.at) - toMs(b.at); });
                        exists.deletedAt = exists.deletedAt || rec.deletedAt || null;
                        exists.editedAt = exists.editedAt || rec.editedAt || null;
                        return idb.put(exists).then(function () { return idb.del(m.id); }).then(function () { done++; });
                      }
                      rec.id = full; fillFromId(rec);
                      return idb.put(rec).then(function () { return idb.del(m.id); }).then(function () { done++; });
                    });
                  });
                });
              });
            }, Promise.resolve()).then(function () { if (done) log('legacy-backfilled', done, 'records to full ids'); return done; });
          });
      }).catch(function (e) { logE('legacyBackfill failed', e); return 0; });
    });
  }
  // One-off cleanups (guarded by a flag): remove outgoing records, strip speculative "edit-observed" noise.
  function purgeOwnRecords() {
    return idb.all().then(function (all) {
      var own = (all || []).filter(function (m) { return m.fromMe === true || isOwnId(m.id); });
      return Promise.all(own.map(function (m) { return idb.del(m.id); })).then(function () { if (own.length) log('removed', own.length, 'outgoing records'); return own.length; });
    });
  }
  function stripFakeEdits() {
    return idb.all().then(function (all) {
      var cleaned = 0, jobs = [];
      (all || []).forEach(function (m) {
        var v = m.versions || []; if (!v.some(function (x) { return x.kind === 'edit-observed'; })) return;
        cleaned++;
        jobs.push(withLock(m.id, function () {
          return idb.get(m.id).then(function (rec) {
            if (!rec) return;
            var vv = (rec.versions || []).filter(function (x) { return x.kind !== 'edit-observed'; });
            if (!vv.length) vv = [{ text: rec.text || '', at: rec.seenAt || nowISO(), kind: 'original' }];
            rec.versions = vv;
            if (!vv.some(function (x) { return x.kind === 'edit'; })) rec.editedAt = null;
            return idb.put(rec);
          });
        }));
      });
      return Promise.all(jobs).then(function () { if (cleaned) log('stripped speculative edits from', cleaned, 'records'); return cleaned; });
    });
  }
  // Enforce retention (days) and media size caps across stored history.
  function pruneRetention() {
    return idb.all().then(function (all) {
      var now = Date.now(), delIds = [], blobJobs = [];
      (all || []).forEach(function (m) {
        var e = recCfg(m);
        if (e.retentionDays > 0) {
          var age = now - (recordSortKey(m) || toMs(m.seenAt));
          if (age > e.retentionDays * 86400000) { delIds.push(m.id); return; }
        }
        if (m.blob instanceof Blob && e.maxMediaMB > 0 && m.blob.size > e.maxMediaMB * 1024 * 1024) {
          blobJobs.push(withLock(m.id, function () {
            return idb.get(m.id).then(function (rec) { if (!rec || !(rec.blob instanceof Blob)) return; var mb = recCfg(rec).maxMediaMB; if (mb > 0 && rec.blob.size > mb * 1024 * 1024) { rec.versions = (rec.versions || []).concat([{ text: 'blob dropped - over ' + mb + ' MB limit', at: nowISO(), kind: 'media-skipped' }]); rec.blob = null; return idb.put(rec); } });
          }));
        }
      });
      return Promise.all([Promise.all(delIds.map(function (id) { return idb.del(id); })), Promise.all(blobJobs)])
        .then(function () { if (delIds.length) log('retention pruned', delIds.length, 'records'); });
    });
  }
  var MAINT_FLAG = 'maint_v66', maintenanceDone = false;
  function maintenance() {
    if (maintenanceDone) return; maintenanceDone = true;
    backfillAll();
    legacyBackfill().then(function () {
      return idb.getSetting(MAINT_FLAG).then(function (r) {
        var done = (r && r.v) || {}, chain = Promise.resolve();
        if (!done.purgeOwn) chain = chain.then(purgeOwnRecords).then(function () { done.purgeOwn = 1; });
        if (!done.stripEdits) chain = chain.then(stripFakeEdits).then(function () { done.stripEdits = 1; });
        return chain.then(function () { return idb.putSetting(MAINT_FLAG, done); });
      });
    }).then(pruneRetention).then(function () { if (panelEl) renderHistory(); });
  }

  // ---------- Layer 1: visibility / focus spoof ----------
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return state.on ? 'hidden' : 'visible'; } });
    Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return state.on; } });
    var origHasFocus = document.hasFocus.bind(document);
    document.hasFocus = function () { return state.on ? false : origHasFocus(); };
    // Only swallow page-level events. focus/blur on inputs also travel through window in the capture phase;
    // stopping those would break focus handling in WhatsApp's composer and in our own panels.
    ['visibilitychange', 'focus', 'blur'].forEach(function (e) {
      window.addEventListener(e, function (ev) { if (state.on && (ev.target === window || ev.target === document)) ev.stopImmediatePropagation(); }, true);
    });
  } catch (e) { logE('visibility spoof failed', e); }

  // ---------- Layer 2: function hooks ----------
  // 'sendReceipt' is intentionally NOT hooked: in WhatsApp it is the generic sender that also sends delivery receipts.
  var HOOK_NAMES = ['sendSeen', 'markSeen', 'markChatRead', 'markIsRead', 'markMessageAsRead', 'sendPlayedReceipt', 'markPlayed'];
  // WhatsApp's own internal modules (not wa-js's wrappers) that send read / seen / played / status-view receipts.
  // Each is identified by sibling exports so an unrelated module that happens to share a name is never touched.
  // The tests mirror the conditions wa-js 4.x itself uses to locate these modules (markUnread+sendSeen,
  // markChatRead+markStatusRead+sendAddOnReadReceipts, markPlayed+canMarkPlayed); older marker names are kept as fallbacks.
  // wa-js resolves its own exports by reading these module properties live, so hooking here also covers WPP.chat.markIsRead etc.
  function isFn(m, k) { try { return typeof m[k] === 'function'; } catch (e) { return false; } }
  function hasKey(m, k) { try { return k in m; } catch (e) { return false; } }
  var WA_TARGETS = [
    { id: 'chatRead', test: function (m) { return isFn(m, 'markChatRead') && (isFn(m, 'markStatusRead') || isFn(m, 'sendAddOnReadReceipts') || hasKey(m, 'prepareChatReadReceiptOrigins')); },
      fns: ['markChatRead', 'markEditedMsgsRead', 'markStatusRead', 'sendAddOnReadReceipts'] },
    { id: 'seen', test: function (m) { return isFn(m, 'sendSeen') && (isFn(m, 'markUnread') || hasKey(m, 'markUnseen')); },
      fns: ['sendSeen', 'sendSeenDebounced', 'markSeen'] },
    { id: 'played', test: function (m) { return isFn(m, 'markPlayed') && hasKey(m, 'canMarkPlayed'); },
      fns: ['markPlayed'] }
  ];
  var waScanned = false, waScanCount = 0, WA_SCAN_MAX = 10;
  function waTargetsMissing() { return WA_TARGETS.some(function (t) { return !state.waMarkers[t.id]; }); }
  function hookWhatsAppModules() {
    var L = window.WPP && window.WPP.loader, req = L && L.moduleRequire;
    if (!req || !req.m) return;
    waScanCount++;
    WA_TARGETS.forEach(function (t) { state.waMarkers[t.id] = 0; });
    Object.keys(req.m).forEach(function (id) {
      var m; try { m = req(id); } catch (e) { return; }
      if (!m || (typeof m !== 'object' && typeof m !== 'function')) return;
      WA_TARGETS.forEach(function (t) {
        if (!t.test(m)) return;
        state.waMarkers[t.id]++;
        t.fns.forEach(function (n) { hookFn(m, n, 'WA.' + t.id); });
      });
    });
    waScanned = true;
    var hit = WA_TARGETS.filter(function (t) { return state.waMarkers[t.id] > 0; }).length;
    if (hit < WA_TARGETS.length) logW('WARNING: only ' + hit + '/' + WA_TARGETS.length + ' internal WhatsApp receipt modules found (scan ' + waScanCount + '/' + WA_SCAN_MAX + ')', state.waMarkers);
  }
  function waHookCount() { return state.hooks.filter(function (h) { return h.indexOf('WA.') === 0; }).length; }
  function hookFn(obj, name, path) {
    try {
      if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return;
      // `in` first: reading an absent name on a wa-js namespace runs its lazy module search (and logs "not found").
      if (!(name in obj)) return;
      if (typeof obj[name] !== 'function' || obj[name].__waStealth) return;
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
  var lastHookSig = '', warnedUnhooked = false;
  function installHooks() {
    if (!window.WPP) return;
    bindEvents();
    var full = !!(window.WPP.isFullReady || window.WPP.isReady);
    if (full) state.wppReady = true;
    HOOK_NAMES.forEach(function (n) { hookFn(window.WPP.chat, n, 'WPP.chat'); });
    // WPP.whatsapp (including .functions) is deliberately NOT touched: every key is a wa-js lazy getter that runs a full
    // module search when read and logs "Module X was not found" when this WhatsApp build lacks it. wa-js reads the
    // internal module properties live, so the WA.* hooks below already cover WPP's own receipt calls.
    try { var stat = window.WPP.status; if (stat) ['sendReadStatus', 'sendReadStatusMsgs', 'markStatusRead'].forEach(function (n) { hookFn(stat, n, 'WPP.status'); }); } catch (e) {}
    // Rescan internal modules while any target is missing (WhatsApp can load bundles late), with a cap: each scan initialises every WA module.
    if (full && (!waScanned || (waTargetsMissing() && waScanCount < WA_SCAN_MAX))) { try { hookWhatsAppModules(); } catch (e) { logE('internal hook scan failed', e); } }
    updateBadge();
    var sig = state.hooks.join(',');
    if (waHookCount()) { if (sig !== lastHookSig) log('hooks active:', state.hooks.join(', ')); warnedUnhooked = false; }
    else if (full && !warnedUnhooked) { logW('WARNING: WhatsApp receipt functions not hooked. Stealth NOT reliable.'); warnedUnhooked = true; }
    lastHookSig = sig;
    if (full) { runAutoSnippets(); maintenance(); }
  }
  function retryHooksIfNeeded() { if (!waHookCount() || (waTargetsMissing() && waScanCount < WA_SCAN_MAX)) installHooks(); }
  function waitForWPP(tries) {
    tries = tries || 0;
    if (window.WPP && window.WPP.loader && typeof window.WPP.loader.onFullReady === 'function') {
      bindEvents();
      window.WPP.loader.onFullReady(installHooks);
      setTimeout(installHooks, 20000);
      setInterval(retryHooksIfNeeded, 60000);
    } else if (window.WPP && (window.WPP.isReady || window.WPP.chat)) {
      installHooks(); setTimeout(installHooks, 5000); setTimeout(installHooks, 20000);
      setInterval(retryHooksIfNeeded, 60000);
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
    box.className = 'was-root';
    box.style.cssText = 'position:relative;background:#1f2c34;color:#e9edef;padding:20px;border-radius:12px;max-width:420px;max-height:80vh;overflow:auto;font:14px sans-serif';
    var xb = document.createElement('span'); xb.textContent = '\u2715'; xb.title = 'Close';
    xb.style.cssText = 'position:absolute;top:8px;right:10px;cursor:pointer;color:#8696a0;font:16px system-ui;padding:2px 6px';
    box.appendChild(xb);
    var text = document.createElement('div');
    text.style.cssText = 'margin-bottom:16px;white-space:pre-wrap;word-break:break-word;padding-right:16px';
    text.textContent = msg; // textContent, never innerHTML: message text is attacker-controlled
    var ok = document.createElement('button'); ok.textContent = info ? 'Close' : 'OK';
    ok.style.cssText = 'background:' + (info ? '#2a3942' : '#f15c6d') + ';color:#fff;border:0;padding:8px 16px;border-radius:8px;margin-right:8px;cursor:pointer';
    box.appendChild(text); box.appendChild(ok);
    var cancel = null;
    if (!info) { cancel = document.createElement('button'); cancel.textContent = 'Cancel'; cancel.style.cssText = 'background:#2a3942;color:#e9edef;border:0;padding:8px 16px;border-radius:8px;cursor:pointer'; box.appendChild(cancel); }
    d.appendChild(box); document.body.appendChild(d);
    function close() { d.remove(); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    d.__close = close;
    document.addEventListener('keydown', onKey, true);
    xb.onclick = close;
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
  // Re-encode an image blob to PNG (the one raster type the clipboard reliably accepts across apps).
  function blobToPng(blob) {
    if (/^image\/png/.test(blob.type)) return Promise.resolve(blob);
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { try { var c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; c.getContext('2d').drawImage(img, 0, 0); c.toBlob(function (b) { URL.revokeObjectURL(url); b ? res(b) : rej(new Error('encode failed')); }, 'image/png'); } catch (e) { URL.revokeObjectURL(url); rej(e); } };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode failed')); };
      img.src = url;
    });
  }
  // Grab a representative frame from a video blob as PNG (so "copy" on a video yields a pasteable image).
  function videoFrameToPng(blob) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), v = document.createElement('video'), done = false;
      v.muted = true; v.preload = 'auto';
      function fail(e) { if (done) return; done = true; URL.revokeObjectURL(url); rej(e || new Error('frame failed')); }
      function grab() { if (done) return; try { var c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; if (!c.width) return fail(new Error('no frame')); c.getContext('2d').drawImage(v, 0, 0); c.toBlob(function (b) { done = true; URL.revokeObjectURL(url); b ? res(b) : rej(new Error('encode failed')); }, 'image/png'); } catch (e) { fail(e); } }
      v.onloadeddata = function () { try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch (e) { grab(); } };
      v.onseeked = grab; v.onerror = function () { fail(new Error('video decode failed')); };
      v.src = url; setTimeout(function () { if (!done) grab(); }, 3000);
    });
  }
  // Copy a blob to the OS clipboard. Images/stickers and a video frame become image/png; other types the clipboard can't carry.
  function copyBlobToClipboard(blob) {
    if (!navigator.clipboard || !window.ClipboardItem) return Promise.reject(new Error('clipboard unavailable here'));
    var t = String(blob.type || '');
    var png = /^image\//.test(t) ? blobToPng(blob) : /^video\//.test(t) ? videoFrameToPng(blob) : null;
    if (!png) return Promise.reject(new Error('UNSUPPORTED'));
    return png.then(function (p) { return navigator.clipboard.write([new ClipboardItem({ 'image/png': p })]); });
  }
  // A record's who/where/when + all text versions, as plain text (isolate marks stripped for clean paste).
  function recordAsText(rec) {
    var L = recordLabels(rec), lines = [L.who + ' \u00b7 ' + L.where];
    if (rec.ts) lines.push('sent ' + fmt(rec.ts));
    if (rec.editedAt) lines.push('edited ' + fmt(rec.editedAt));
    if (rec.deletedAt) lines.push('deleted ' + fmt(rec.deletedAt));
    (rec.versions || []).filter(function (v) { return v.kind !== 'media' && v.kind !== 'media-skipped'; }).forEach(function (v) { lines.push(v.kind + ' ' + fmt(v.at) + ': ' + String(v.text || '')); });
    return lines.join('\n').replace(/[\u2066\u2069]/g, '');
  }
  // Copy a history record: media -> image on clipboard (falls back to its text); text -> text.
  function copyRecord(rec, getBlob) {
    var isMedia = isMediaRecord(rec) || MEDIA_TYPES.indexOf(rec.waType || rec.type) > -1;
    var hasText = (rec.versions || []).some(function (v) { return v.kind !== 'media' && v.kind !== 'media-skipped' && v.text; });
    if (isMedia && getBlob) {
      return getBlob().then(copyBlobToClipboard).then(function () { toast('Copied to clipboard'); }).catch(function (e) {
        if (e && e.message === 'UNSUPPORTED') { if (hasText) return copyText(recordAsText(rec)).then(function () { toast('Copied text (this media type can\u2019t go on the clipboard \u2014 use Download)'); }); return toast('This media type can\u2019t be copied \u2014 use Download'); }
        return toast('Copy failed: ' + (e && e.message || e));
      });
    }
    return copyText(recordAsText(rec)).then(function (ok) { toast(ok === false ? 'Copy failed' : 'Copied'); });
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
    // Emoji face on a status-coloured ring: green = stealth active, red = receipts not hooked, grey = stealth off.
    var ring = !state.on ? '#666' : (ok && !instance.duplicates ? '#128c4a' : '#c62828');
    badgeEl.style.background = '#111b21';
    badgeEl.style.border = '2px solid ' + ring;
    badgeEl.style.fontSize = '20px';
    badgeEl.textContent = '\uD83D\uDE0E';
    badgeEl.title = 'WAS - WhatsApp Stealth\n' + (!state.on ? 'Stealth OFF' : (ok ? 'Stealth ON v' + VERSION + ' \u2014 ' + waHookCount() + ' WhatsApp + ' + (state.hooks.length - waHookCount()) + ' wa-js hooks, ' + state.blocked + ' receipts blocked' : 'WARNING: WhatsApp receipt functions NOT hooked')) + (instance.duplicates ? '\nWARNING: ' + (instance.duplicates + 1) + ' copies of WAS are installed - remove the extra one in Tampermonkey' : '') + '\nClick: history \u00b7 Drag: move \u00b7 Double-click: hide';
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
  // Isolate a run (phone number, bare id) so bidi doesn't reorder it inside Hebrew/Arabic text. Survives esc() and textContent.
  function iso(x) { return '\u2066' + x + '\u2069'; } // LRI ... PDI
  // "Saved name (WhatsApp name) · +972..."; the part in () is the display name the person set in WhatsApp.
  function personText(jid, pushname) {
    var i = infoOf(jid), pn = i.pushname || pushname || '';
    var num = i.number ? iso('+' + i.number) : '';
    var primary = i.name || i.verifiedName || pn || num || (jid ? iso(jidUser(jid)) : '') || 'Unknown sender';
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
    else if (isGroupJid(m.chatId)) { var g = infoOf(m.chatId); where = 'in ' + (g.name || 'group ' + iso(jidUser(m.chatId))); }
    else if (/@newsletter$/.test(m.chatId)) where = 'channel ' + (infoOf(m.chatId).name || iso(jidUser(m.chatId)));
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
  function clampPanel() {
    if (!panelEl) return;
    var r = panelEl.getBoundingClientRect();
    var left = Math.max(6, Math.min(r.left, innerWidth - r.width - 6));
    var top = Math.max(6, Math.min(r.top, innerHeight - Math.min(r.height, 80) - 6));
    panelEl.style.left = left + 'px'; panelEl.style.top = top + 'px';
  }
  function isMediaRecord(m) { return String(m.id).indexOf('media:') === 0 || MEDIA_TYPES.indexOf(m.waType || m.type) > -1; }
  // History filters (kept across panel opens and reloads).
  var SHOW_OPTS = [['deleted', 'Deleted'], ['edited', 'Edited'], ['media', 'Saved media'], ['other', 'Other captured']];
  var CAT_OPTS = [['text', 'Text'], ['image', 'Images'], ['video', 'Video'], ['voice', 'Voice / audio'], ['document', 'Documents'], ['sticker', 'Stickers']];
  var KIND_OPTS = KINDS.map(function (k) { return [k, KIND_LABELS[k]]; });
  function defaultFilters() { return { show: ['deleted', 'edited', 'media'], kind: KINDS.slice(), cat: CATS.slice(), ignored: 'hide', q: '', from: '', to: '' }; }
  var hf = defaultFilters(), hfLoaded = false, histLimit = 200, histToken = 0;
  function saveFilters() { idb.putSetting('historyFilters', { show: hf.show, kind: hf.kind, cat: hf.cat, ignored: hf.ignored }); }
  function loadFilters() {
    if (hfLoaded) return Promise.resolve(hf);
    return idb.getSetting('historyFilters').then(function (r) {
      var v = r && r.v; hfLoaded = true;
      if (v) {
        var keep = function (arr, allowed) { return Array.isArray(arr) ? arr.filter(function (x) { return allowed.indexOf(x) > -1; }) : null; };
        hf.show = keep(v.show, SHOW_OPTS.map(function (o) { return o[0]; })) || hf.show;
        hf.kind = keep(v.kind, KINDS) || hf.kind;
        hf.cat = keep(v.cat, CATS) || hf.cat;
        if (/^(hide|show|only)$/.test(v.ignored)) hf.ignored = v.ignored;
      }
      return hf;
    });
  }
  // A compact dropdown with checkboxes (one or more), plus All / None.
  function multiDropdown(label, options, get, set, onChange) {
    var wrap = document.createElement('span'); wrap.style.cssText = 'position:relative;display:inline-block';
    var btn = document.createElement('button'); btn.type = 'button';
    btn.style.cssText = 'padding:5px 7px;border-radius:7px;border:1px solid #2a3942;background:#111b21;color:#e9edef;font:12px system-ui;cursor:pointer;white-space:nowrap';
    var pop = document.createElement('div');
    pop.style.cssText = 'display:none;position:absolute;top:calc(100% + 4px);left:0;z-index:5;min-width:180px;background:#111b21;border:1px solid #2a3942;border-radius:8px;padding:6px 8px;box-shadow:0 6px 20px rgba(0,0,0,.35)';
    function summary() {
      var sel = get(), n = sel.length;
      var names = options.filter(function (o) { return sel.indexOf(o[0]) > -1; }).map(function (o) { return o[1]; });
      btn.textContent = label + ': ' + (n === options.length ? 'All' : !n ? 'None' : n <= 2 ? names.join(', ') : n + ' of ' + options.length) + ' \u25BE';
    }
    function fill() {
      pop.textContent = '';
      options.forEach(function (o) {
        var l = document.createElement('label'); l.style.cssText = 'display:flex;align-items:center;gap:6px;padding:3px 0;cursor:pointer;white-space:nowrap';
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = get().indexOf(o[0]) > -1;
        cb.onchange = function () {
          var cur = get().filter(function (x) { return x !== o[0]; });
          if (cb.checked) cur.push(o[0]);
          set(options.map(function (x) { return x[0]; }).filter(function (x) { return cur.indexOf(x) > -1; })); summary(); onChange();
        };
        l.appendChild(cb); l.appendChild(document.createTextNode(o[1])); pop.appendChild(l);
      });
      var f = document.createElement('div'); f.style.cssText = 'display:flex;gap:10px;margin-top:4px;padding-top:4px;border-top:1px solid #2a3942';
      [['All', function () { return options.map(function (x) { return x[0]; }); }], ['None', function () { return []; }]].forEach(function (p) {
        var a = document.createElement('span'); a.textContent = p[0]; a.style.cssText = 'cursor:pointer;color:#8ab4f8';
        a.onclick = function () { set(p[1]()); summary(); fill(); onChange(); };
        f.appendChild(a);
      });
      pop.appendChild(f);
    }
    function outside(e) { if (!wrap.contains(e.target)) close(); }
    function close() { pop.style.display = 'none'; document.removeEventListener('mousedown', outside, true); }
    btn.onclick = function () {
      if (pop.style.display === 'block') return close();
      fill(); pop.style.display = 'block'; document.addEventListener('mousedown', outside, true);
    };
    wrap.appendChild(btn); wrap.appendChild(pop); summary();
    wrap.__close = close;
    return wrap;
  }
  function showPanel() {
    if (panelEl) { panelEl.querySelectorAll('span').forEach(function (s) { if (s.__close) s.__close(); }); panelEl.remove(); panelEl = null; return; }
    panelEl = document.createElement('div');
    panelEl.id = 'wa-stealth-panel';
    panelEl.className = 'was-root';
    panelEl.style.cssText = 'position:fixed;left:64px;top:56px;z-index:99999;width:min(540px,94vw);max-height:84vh;overflow:auto;background:#0b141a;color:#e9edef;font:12px system-ui;padding:0;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.6);border:1px solid #2a3942';
    var PINP = 'padding:5px 7px;border-radius:7px;border:1px solid #2a3942;background:#111b21;color:#e9edef;font:12px system-ui';
    var PBTN = 'padding:5px 9px;border-radius:7px;border:0;background:#2a3942;color:#e9edef;font:12px system-ui;cursor:pointer';
    panelEl.innerHTML =
      '<div id="was-drag" style="cursor:move;user-select:none;touch-action:none;display:flex;align-items:center;gap:8px;padding:10px 12px;background:#111b21;border-radius:12px 12px 0 0;border-bottom:1px solid #2a3942">' +
        '<span style="font-size:16px">\uD83D\uDE0E</span><b style="flex:1">WAS \u2014 WhatsApp Stealth <span style="color:#667;font-weight:400">v' + VERSION + '</span></b>' +
        '<span id="was-theme" data-was-themechip="1" title="Switch light / dark" style="cursor:pointer;padding:2px 6px;border-radius:6px;background:#2a3942">\u263C Light</span>' +
        '<span id="was-settings" title="Retention, size limits, capture and ignore rules" style="cursor:pointer;padding:2px 6px;border-radius:6px;background:#2a3942">\u2699 Settings</span>' +
        '<span id="was-statuspanel" title="Statuses & profile photos" style="cursor:pointer;padding:2px 6px;border-radius:6px;background:#2a3942">Statuses</span>' +
        '<span id="was-close" title="Close" style="cursor:pointer;padding:2px 8px;border-radius:6px;background:#2a3942;font-weight:700">\u2715</span></div>' +
      '<div style="padding:10px 12px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">' +
      '<input id="was-q" placeholder="Search name, number, group, text" style="' + PINP + ';flex:1;min-width:150px">' +
      '<input type="date" id="was-from" title="From date" style="' + PINP + '">' +
      '<input type="date" id="was-to" title="To date" style="' + PINP + '"></div>' +
      '<div id="was-dd" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;align-items:center"></div>' +
      '<div id="was-ign" style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:8px;color:#8696a0;align-items:center">Ignored:' +
        '<label><input type="radio" name="was-ign" value="hide"> hide</label>' +
        '<label><input type="radio" name="was-ign" value="show"> show</label>' +
        '<label><input type="radio" name="was-ign" value="only"> only ignored</label></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
      '<button id="was-export" title="Exports every entry matching the current filters" style="' + PBTN + '">Export filtered</button><button id="was-export-all" style="' + PBTN + '">Export all</button><button id="was-import" style="' + PBTN + '">Import</button>' +
      '<button id="was-refresh" style="' + PBTN + '">Refresh</button><button id="was-del-filtered" title="Deletes every entry matching the current filters" style="' + PBTN + ';background:#5a1f26;color:#ffb3ba">Delete filtered</button><button id="was-clear" style="' + PBTN + ';background:#5a1f26;color:#ffb3ba">Delete all</button>' +
      '<label style="align-self:center;margin-left:auto;color:#8696a0" title="Console, DOM inspector, JS"><input type="checkbox" id="was-debug"> Debug</label>' +
      '<input type="file" id="was-file" accept=".json,application/json" style="display:none"></div>' +
      '<div style="color:#667;margin:2px 0 6px">Click a chat name to open the chat \u00b7 click a message to jump to it \u00b7 \u2699 edits the capture / ignore rules for that chat.</div>' +
      '<div id="was-count" style="color:#8696a0;margin:4px 0"></div><div id="was-list">loading\u2026</div><div id="was-more" style="margin-top:8px"></div></div>';
    document.body.appendChild(panelEl);
    shieldKeys(panelEl);
    idb.getSetting('panelPos').then(function (r) {
      if (r && r.v && panelEl) { panelEl.style.left = r.v.x + 'px'; panelEl.style.top = r.v.y + 'px'; }
      clampPanel();
    });
    clampPanel();
    var pdrag = null, dragEl = panelEl.querySelector('#was-drag');
    dragEl.addEventListener('pointerdown', function (e) {
      if (/was-close|was-theme|was-settings|was-statuspanel/.test(e.target.id)) return;
      var r = panelEl.getBoundingClientRect(); pdrag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      try { dragEl.setPointerCapture(e.pointerId); } catch (er) {}
    });
    dragEl.addEventListener('pointermove', function (e) {
      if (!pdrag) return;
      var w = panelEl.getBoundingClientRect().width;
      panelEl.style.left = Math.max(0, Math.min(innerWidth - w, e.clientX - pdrag.dx)) + 'px';
      panelEl.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - pdrag.dy)) + 'px';
    });
    dragEl.addEventListener('pointerup', function () {
      if (pdrag && panelEl) { var r = panelEl.getBoundingClientRect(); idb.putSetting('panelPos', { x: Math.round(r.left), y: Math.round(r.top) }); }
      pdrag = null;
    });
    panelEl.querySelector('#was-close').onclick = showPanel;
    panelEl.querySelector('#was-theme').onclick = toggleTheme;
    panelEl.querySelector('#was-settings').onclick = showSettingsPanel;
    panelEl.querySelector('#was-statuspanel').onclick = showStatusPanel;
    panelEl.querySelector('#was-refresh').onclick = renderHistory;
    updateThemeChips();
    window.addEventListener('resize', clampPanel);
    var dcb = panelEl.querySelector('#was-debug');
    dcb.checked = state.debug;
    dcb.onchange = function () { setDebug(dcb.checked); };
    var qTimer = null;
    var changed = function (persist) { histLimit = 200; if (persist) saveFilters(); clearTimeout(qTimer); qTimer = setTimeout(renderHistory, 150); };
    var host = panelEl;
    loadFilters().then(function () {
      if (panelEl !== host) return;
      var dd = panelEl.querySelector('#was-dd');
      dd.appendChild(multiDropdown('Show', SHOW_OPTS, function () { return hf.show; }, function (v) { hf.show = v; }, function () { changed(true); }));
      dd.appendChild(multiDropdown('From', KIND_OPTS, function () { return hf.kind; }, function (v) { hf.kind = v; }, function () { changed(true); }));
      dd.appendChild(multiDropdown('Type', CAT_OPTS, function () { return hf.cat; }, function (v) { hf.cat = v; }, function () { changed(true); }));
      var reset = document.createElement('span'); reset.textContent = 'reset filters'; reset.style.cssText = 'cursor:pointer;color:#8ab4f8;margin-left:4px';
      reset.onclick = function () { var q = hf.q, f = hf.from, t = hf.to; hf = defaultFilters(); hf.q = q; hf.from = f; hf.to = t; saveFilters(); showPanel(); showPanel(); };
      dd.appendChild(reset);
      panelEl.querySelector('#was-q').value = hf.q; panelEl.querySelector('#was-from').value = hf.from; panelEl.querySelector('#was-to').value = hf.to;
      [].forEach.call(panelEl.querySelectorAll('input[name="was-ign"]'), function (r) {
        r.checked = r.value === hf.ignored;
        r.onchange = function () { if (r.checked) { hf.ignored = r.value; changed(true); } };
      });
      [['#was-q', 'q'], ['#was-from', 'from'], ['#was-to', 'to']].forEach(function (p) {
        var el = panelEl.querySelector(p[0]);
        el.addEventListener('input', function () { hf[p[1]] = p[1] === 'q' ? el.value : el.value; changed(false); });
      });
      renderHistory();
    });
    // Bulk actions always recompute the filter at click time, so they act on exactly what the list shows (all matches).
    panelEl.querySelector('#was-export').onclick = function () {
      filterRecords().then(function (r) {
        if (!r.msgs.length) return toast('Nothing matches the current filters');
        var ids = {}; r.msgs.forEach(function (m) { ids[m.id] = 1; });
        return idb.events().then(function (evs) {
          return exportRecords(r.msgs, (evs || []).filter(function (e) { return ids[e.id] || ids['media:' + e.id]; }), 'filtered');
        }).then(function () { toast('Exported ' + r.msgs.length + ' filtered entries'); });
      });
    };
    panelEl.querySelector('#was-export-all').onclick = function () { window.waStealth.exportHistory(); };
    panelEl.querySelector('#was-del-filtered').onclick = function () {
      filterRecords().then(function (r) {
        if (!r.msgs.length) return toast('Nothing matches the current filters');
        waConfirm('Delete the ' + r.msgs.length + ' history entries matching the current filters?\n\n' + filterSummary() + '\n\nThis cannot be undone.', function () {
          var ids = r.msgs.map(function (m) { return m.id; });
          Promise.all(ids.map(function (id) { return idb.del(id); })).then(function () { return idb.delEventsFor(ids); })
            .then(function () { toast('Deleted ' + ids.length + ' entries'); renderHistory(); });
        });
      });
    };
    panelEl.querySelector('#was-clear').onclick = function () {
      waConfirm('Delete ALL stealth history (messages, media and edit/delete events)?\n\nSettings are kept. This cannot be undone.', function () {
        Promise.all([idb.clear(), idb.clearEvents()]).then(renderHistory);
      });
    };
    var file = panelEl.querySelector('#was-file');
    panelEl.querySelector('#was-import').onclick = function () { file.click(); };
    file.onchange = function () {
      var f = file.files[0]; file.value = '';
      if (f) importHistory(f).then(function (r) { waInfo('Import done: ' + r.summary + '.'); renderHistory(); }).catch(function (e) { waInfo('Import failed: ' + e.message); });
    };
  }
  function filterSummary() {
    var name = function (opts, sel) { return sel.length === opts.length ? 'all' : !sel.length ? 'none' : opts.filter(function (o) { return sel.indexOf(o[0]) > -1; }).map(function (o) { return o[1]; }).join(', '); };
    return 'Show: ' + name(SHOW_OPTS, hf.show) + '\nFrom: ' + name(KIND_OPTS, hf.kind) + '\nType: ' + name(CAT_OPTS, hf.cat) +
      '\nIgnored: ' + hf.ignored + (hf.q ? '\nSearch: "' + hf.q + '"' : '') + (hf.from || hf.to ? '\nDates: ' + (hf.from || '\u2026') + ' \u2192 ' + (hf.to || '\u2026') : '');
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function blobToDataURL(b) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsDataURL(b); }); }
  // Decode a data: URL without fetch() (WhatsApp's CSP may block fetching data: URLs).
  function dataURLToBlob(u) {
    return new Promise(function (res, rej) {
      try {
        u = String(u || ''); var i = u.indexOf(',');
        if (u.slice(0, 5) !== 'data:' || i < 0) throw new Error('not a data URL');
        var meta = u.slice(5, i), mime = meta.split(';')[0] || 'application/octet-stream', body = u.slice(i + 1), bytes;
        if (/;base64$/i.test(meta)) {
          var bin = atob(body); bytes = new Uint8Array(bin.length);
          for (var k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
        } else bytes = new TextEncoder().encode(decodeURIComponent(body));
        res(new Blob([bytes], { type: mime }));
      } catch (e) { rej(e); }
    });
  }
  // Blobs can't go through JSON.stringify, so media is converted to a data URL for export.
  function exportRecords(msgs, events, label) {
    return Promise.all((msgs || []).map(function (m) {
      var copy = {}; Object.keys(m).forEach(function (k) { if (k !== 'blob') copy[k] = m[k]; });
      if (!(m.blob instanceof Blob)) return copy;
      return blobToDataURL(m.blob).then(function (u) { copy.dataUrl = u; return copy; }, function (e) {
        logW('export: could not read media for', m.id, e); copy.versions = (copy.versions || []).concat([{ text: 'media not exported (unreadable blob)', at: nowISO(), kind: 'media-skipped' }]); return copy;
      });
    })).then(function (out) {
      var data = { app: 'wa-stealth', version: 4, scriptVersion: VERSION, exportedAt: nowISO(), messages: out };
      if (events) data.events = (events || []).map(function (e) { var c = Object.assign({}, e); delete c.eid; return c; });
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      saveBlob(blob, 'wa-stealth-history-' + (label ? label + '-' : '') + Date.now() + '.json');
      log('exported', out.length, 'messages', events ? '+ ' + data.events.length + ' events' : '');
      return data;
    });
  }

  function recordDay(m) { return localDay(toMs(m.deletedAt) || toMs(m.editedAt) || toMs(m.ts) || toMs(m.seenAt)); }
  function recordSortKey(m) { return toMs(m.deletedAt) || toMs(m.editedAt) || toMs(m.ts) || toMs(m.seenAt); }
  // What a record is, for the "Show" filter. A record can be several (an edited message later deleted).
  function recordFlags(m) {
    var media = String(m.id).indexOf('media:') === 0;
    var f = { deleted: !!m.deletedAt, edited: !media && !!(m.editedAt || (m.versions && m.versions.length > 1)), media: media };
    f.other = !f.deleted && !f.edited && !f.media;
    return f;
  }
  // The single source of truth for "what the list shows": used by the list and by every bulk action.
  function filterRecords() {
    var show = hf.show, kinds = hf.kind, cats = hf.cat, ign = hf.ignored;
    var q = String(hf.q || '').trim().toLowerCase(), from = hf.from, to = hf.to;
    var allKinds = kinds.length === KINDS.length, allCats = cats.length === CATS.length;
    return idb.all().then(function (all) {
      (all || []).forEach(fillFromId); // display-time repair; backfillAll() persists it
      var msgs = (all || []).filter(function (m) {
        var f = recordFlags(m);
        if (!show.some(function (k) { return f[k]; })) return false;
        var k = recordKind(m);
        if (!allKinds && (!k || kinds.indexOf(k) < 0)) return false;
        if (!allCats && cats.indexOf(msgCategory(m)) < 0) return false;
        var ig = isIgnored(m);
        if (ign === 'hide' && ig) return false;
        if (ign === 'only' && !ig) return false;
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
        return { msgs: order.map(function (i) { return msgs[i]; }), labels: order.map(function (i) { return labels[i]; }) };
      });
    });
  }
  var LINK = 'cursor:pointer;color:#8ab4f8;text-decoration:underline dotted';
  function renderHistory() {
    if (!panelEl || !hfLoaded) return;
    var token = ++histToken;
    filterRecords().then(function (r) {
      if (!panelEl || token !== histToken) return; // a newer render superseded this one
      var msgs = r.msgs, labels = r.labels;
      window.__wasFiltered = msgs;
      var shown = Math.min(msgs.length, histLimit);
      var countEl = panelEl.querySelector('#was-count');
      if (countEl) countEl.textContent = msgs.length + ' entries match' + (shown < msgs.length ? ' \u2014 showing newest ' + shown : '');
      var ex = panelEl.querySelector('#was-export'), dl = panelEl.querySelector('#was-del-filtered');
      if (ex) ex.textContent = 'Export filtered (' + msgs.length + ')';
      if (dl) dl.textContent = 'Delete filtered (' + msgs.length + ')';
      var html = msgs.length ? '' : 'No entries match. Only messages seen while the script runs are captured.';
      msgs.slice(0, shown).forEach(function (m, i) {
        var L = labels[i];
        var ignored = isIgnored(m);
        html += '<div class="was-row' + (ignored ? ' was-ign' : '') + '" style="border-top:1px solid #333;padding:6px 6px">' +
          '<span style="float:right;margin-left:8px">' + (ignored ? '<span style="color:#ffd180;font-weight:600;margin-right:4px">ignored</span>' : '') +
          '<span style="cursor:pointer;color:#ffd180" data-ignore="' + i + '">' + (ignored ? 'unignore' : 'ignore') + '</span> ' +
          '<span style="cursor:pointer;color:#8ab4f8" data-rules="' + i + '" title="Capture / ignore rules for this chat">\u2699</span> ' +
          (isMediaRecord(m) ? '<span style="cursor:pointer;color:#8ab4f8" data-media="' + i + '">view/play</span> <span style="cursor:pointer;color:#8ab4f8" data-dl="' + i + '">download</span> ' : '') +
          '<span style="cursor:pointer;color:#8ab4f8" data-copy="' + i + '">copy</span> ' +
          '<span style="cursor:pointer;color:#ff8a80" data-del="' + i + '">delete</span></span>' +
          '<b><bdi>' + esc(L.who) + '</bdi></b> \u00b7 ' +
          (L.canOpen ? '<span style="' + LINK + '" data-jump-chat="' + i + '" title="Open this chat"><bdi>' + esc(L.where) + '</bdi></span>' : '<span style="color:#999"><bdi>' + esc(L.where) + '</bdi></span>') + '<br>' +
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
      var more = panelEl.querySelector('#was-more');
      if (more) {
        more.textContent = '';
        if (shown < msgs.length) {
          var mb = document.createElement('button'); mb.textContent = 'Show ' + Math.min(200, msgs.length - shown) + ' more (' + (msgs.length - shown) + ' not shown)';
          mb.style.cssText = 'padding:5px 9px;border-radius:7px;border:0;background:#2a3942;color:#e9edef;font:12px system-ui;cursor:pointer';
          mb.onclick = function () { histLimit += 200; renderHistory(); };
          more.appendChild(mb);
        }
      }
      var pick = function (n, attr) { return msgs[Number(n.getAttribute(attr))]; };
      var mediaBlob = function (m) {
        if (m.blob instanceof Blob) return Promise.resolve(m.blob);
        if (String(m.text || '').indexOf('data:') === 0) return dataURLToBlob(m.text); // records from v6.2
        return downloadBlob(String(m.id).replace(/^media:/, ''), m.chatId);
      };
      el.querySelectorAll('[data-ignore]').forEach(function (btn) {
        btn.onclick = function () { var m = pick(btn, 'data-ignore'); if (m) toggleIgnore(m).then(renderHistory); };
      });
      el.querySelectorAll('[data-rules]').forEach(function (btn) {
        btn.onclick = function () { var m = pick(btn, 'data-rules'); if (!m) return; var key = recordKey(m); if (key) showChatOverride(key); else if (recordKind(m)) showKindOverride(recordKind(m)); else toast('This entry has no chat to attach rules to'); };
      });
      el.querySelectorAll('[data-jump-chat]').forEach(function (n) {
        n.onclick = function () { var m = pick(n, 'data-jump-chat'); if (m) jumpToChat(m.chatId); };
      });
      el.querySelectorAll('[data-jump-msg]').forEach(function (n) {
        n.onclick = function () {
          var sel = window.getSelection && window.getSelection();
          if (sel && String(sel).length) return; // user is selecting text to copy, not clicking
          var m = pick(n, 'data-jump-msg'); if (m) jumpToMsg(m);
        };
      });
      el.querySelectorAll('[data-media]').forEach(function (btn) {
        btn.onclick = function () { var m = pick(btn, 'data-media'); if (m) mediaBlob(m).then(openBlob).catch(function (e) { waInfo('Media unavailable (deleted or never downloaded): ' + e.message); }); };
      });
      el.querySelectorAll('[data-dl]').forEach(function (btn) {
        btn.onclick = function () { var m = pick(btn, 'data-dl'); if (m) mediaBlob(m).then(function (b) { saveBlob(b); }).catch(function (e) { waInfo('Media unavailable: ' + e.message); }); };
      });
      el.querySelectorAll('[data-copy]').forEach(function (btn) {
        btn.onclick = function () { var m = pick(btn, 'data-copy'); if (m) copyRecord(m, function () { return mediaBlob(m); }); };
      });
      el.querySelectorAll('[data-del]').forEach(function (btn) {
        btn.onclick = function () { var m = pick(btn, 'data-del'); if (m) waConfirm('Delete this entry?', function () { idb.del(m.id).then(function () { return idb.delEventsFor([m.id]); }).then(renderHistory); }); };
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
    if (isSerializedId(messageId)) {
      return Promise.resolve().then(function () { return window.WPP.chat.downloadMedia(messageId); }).catch(function (e) {
        // Message not loaded in memory: try to load it, then retry once. If it can't be loaded, keep the original error.
        if (window.WPP.chat.getMessageById) return Promise.resolve(window.WPP.chat.getMessageById(messageId)).catch(function () { return null; }).then(function (m) { if (!m) throw e; return window.WPP.chat.downloadMedia(messageId); });
        throw e;
      });
    }
    var chat = window.WPP.chat.getActiveChat && window.WPP.chat.getActiveChat();
    var jid = chatId || (chat && serialize(chat.id));
    if (!jid) return Promise.reject(new Error('no active chat'));
    return Promise.resolve(window.WPP.chat.getMessages(jid, { count: 100 })).then(function (ms) {
      var hit = (ms || []).filter(function (m) { var s = serialize(m.id); return s && s.indexOf(messageId) > -1; })[0];
      if (!hit) throw new Error('message not in the last 100 of this chat');
      return window.WPP.chat.downloadMedia(serialize(hit.id));
    });
  }
  // Turn wa-js's blunt errors into clear reasons: expired on the server, or the message not loaded in WhatsApp.
  function mediaErr(messageId, e) {
    var msg = String(e && e.message || e);
    try {
      var id = fullId(messageId) || messageId;
      var m = msgModel(id) || (window.WPP && window.WPP.whatsapp && window.WPP.whatsapp.MsgStore && window.WPP.whatsapp.MsgStore.get && window.WPP.whatsapp.MsgStore.get(id));
      var st = m && m.mediaData && m.mediaData.mediaStage;
      if (st && /ERROR|MISSING|EXPIRED/i.test(st) || /media not found|not found/i.test(msg))
        return new Error('This media has expired on WhatsApp\u2019s servers and can no longer be downloaded. Only the original sender\u2019s phone may still have it.');
      // Chat/message not loaded in memory: downloadMedia can't decrypt it. Already-saved copies still open from history.
      if (!m || /reading ['"]?msgs|cannot read propert|undefined \(reading/i.test(msg))
        return new Error('This message isn\u2019t loaded in WhatsApp right now, so it can\u2019t be fetched. Open its chat and scroll to the message, then try again. (Anything already saved still opens from WAS history.)');
    } catch (_) {}
    return e instanceof Error ? e : new Error(String(e));
  }
  function mimeToWaType(mime) { mime = String(mime || ''); if (/^image\/webp/.test(mime)) return 'sticker'; if (/^image/.test(mime)) return 'image'; if (/^video/.test(mime)) return 'video'; if (/^audio/.test(mime)) return 'audio'; return 'document'; }
  function downloadBlob(messageId, chatId) {
    return downloadBlobRaw(messageId, chatId).catch(function (e) { throw mediaErr(messageId, e); }).then(function (b) {
      // Store the Blob itself (IndexedDB supports Blobs). v6.2 stored a data URL cut at 2 MB, which corrupted larger files.
      var full = fullId(messageId) || messageId;
      var model = msgModel(full);
      var rec = { id: 'media:' + full, chatId: (parseId(full) || {}).chat || chatId || '', type: b.type, waType: (model && model.type) || mimeToWaType(b.type), blob: b, ts: Date.now(), seenAt: nowISO(),
        versions: [{ text: 'media captured ' + b.type + ' ' + b.size + ' bytes', at: nowISO(), kind: 'media' }] };
      if (model) { rec.author = serialize(model.author || model.from); rec.pushname = msgPushname(model); }
      fillFromId(rec);
      if (captureAllowed(rec) && !isOwnId(rec.id)) { // honour per-chat/category capture settings for on-demand saves too
        var cap = mediaCapBytes(rec);
        if (cap && b.size > cap) { // over the size limit: keep a note, not the bytes
          rec.blob = null;
          rec.versions = [{ text: 'not stored - over ' + recCfg(rec).maxMediaMB + ' MB limit (' + b.type + ', ' + Math.round(b.size / 1024) + ' kB). Re-download any time.', at: nowISO(), kind: 'media-skipped' }];
        }
        idb.put(rec);
      }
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
  function overlay(id, child, onClose, opts) {
    opts = opts || {};
    var old = document.getElementById(id); if (old && old.__close) old.__close();
    var wrap = document.createElement('div');
    wrap.id = id;
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:2147483647;display:flex;align-items:center;justify-content:center;gap:8px';
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    function close() { if (!wrap.parentNode) return; document.removeEventListener('keydown', onKey, true); wrap.remove(); if (onClose) onClose(); }
    wrap.__close = close;
    wrap.onclick = function (e) { if (e.target === wrap) close(); };
    document.addEventListener('keydown', onKey, true);
    wrap.appendChild(child);
    if (!opts.noX) {
      var btn = document.createElement('button'); btn.textContent = '\u00d7'; btn.title = 'Close (Esc)';
      btn.style.cssText = 'position:absolute;top:16px;right:16px;background:#333;color:#fff;border:0;border-radius:50%;width:32px;height:32px;font-size:20px;line-height:1;cursor:pointer';
      btn.onclick = close;
      wrap.appendChild(btn);
    }
    document.body.appendChild(wrap);
    return wrap;
  }
  // A Download button pinned top-left of a media overlay (clear of the × and of the media controls).
  function addDownloadBar(wrap, blob, name) {
    if (!wrap || !(blob instanceof Blob) || !blob.size) return;
    var bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;top:16px;left:16px;display:flex;gap:8px;z-index:3';
    function mk(label, bg, fn) { var b = document.createElement('button'); b.textContent = label; b.style.cssText = 'background:' + bg + ';color:#fff;border:0;padding:8px 14px;border-radius:8px;cursor:pointer;font:13px system-ui;box-shadow:0 2px 8px rgba(0,0,0,.4)'; b.onclick = function (e) { e.stopPropagation(); fn(); }; return b; }
    bar.appendChild(mk('\u2193 Download', '#128c4a', function () { saveBlob(blob, name); }));
    var t = String(blob.type || '');
    if (/^image\//.test(t) || /^video\//.test(t)) bar.appendChild(mk('\u29C9 Copy', '#2a3942', function () { copyBlobToClipboard(blob).then(function () { toast('Copied image to clipboard'); }).catch(function (e) { toast(e && e.message === 'UNSUPPORTED' ? 'Can\u2019t copy this type \u2014 use Download' : ('Copy: ' + (e && e.message || e))); }); }));
    else if (/^text\/|json|xml/.test(t)) bar.appendChild(mk('\u29C9 Copy', '#2a3942', function () { blob.text().then(function (s) { return copyText(s); }).then(function () { toast('Copied text'); }); }));
    wrap.appendChild(bar);
  }
  function playBlob(blob) {
    var audio = document.createElement('audio');
    audio.controls = true; audio.autoplay = true; audio.src = URL.createObjectURL(blob);
    var w = overlay('wa-stealth-player', audio, function () { audio.pause(); URL.revokeObjectURL(audio.src); });
    addDownloadBar(w, blob);
  }
  // directUrl is a URL owned by WhatsApp (e.g. a thumbnail): shown but never revoked.
  function viewBlob(blob, directUrl) {
    var owned = !directUrl, url = directUrl || URL.createObjectURL(blob), media;
    var t = String(blob && blob.type || '');
    if (/pdf/.test(t) && !directUrl) { if (owned) URL.revokeObjectURL(url); return viewPdf(blob); }
    if (/^video/.test(t)) { media = document.createElement('video'); media.controls = true; media.autoplay = true; }
    else if (/^audio/.test(t)) { media = document.createElement('audio'); media.controls = true; media.autoplay = true; }
    else if (/^image/.test(t) || directUrl) { media = document.createElement('img'); }
    else if (/^text\/|json|xml/.test(t)) { // .txt / .md / .csv / .json: show as plain text
      if (owned) URL.revokeObjectURL(url);
      var pre = document.createElement('pre');
      pre.style.cssText = 'max-width:92vw;max-height:88vh;overflow:auto;background:#111;color:#eee;padding:16px;border-radius:8px;font:13px/1.45 ui-monospace,monospace;white-space:pre-wrap;word-break:break-word;margin:0';
      pre.textContent = 'loading...';
      blob.text().then(function (s) { pre.textContent = s.length > 500000 ? s.slice(0, 500000) + '\n\n... (truncated; use Download for the full file)' : s; });
      addDownloadBar(overlay('wa-stealth-viewer', pre), blob);
      return;
    }
    else { if (owned) URL.revokeObjectURL(url); saveBlob(blob); return; } // unknown type: just download it
    media.src = url; media.style.maxWidth = '92vw'; media.style.maxHeight = '92vh';
    var w = overlay('wa-stealth-viewer', media, function () { if (media.pause) media.pause(); if (owned) URL.revokeObjectURL(url); });
    if (!directUrl) addDownloadBar(w, blob); // real bytes only (thumbnails are not downloadable)
  }
  // PDF in a framed window with its own title bar, so the plugin can't swallow the Escape key and the close button never overlaps the page.
  function viewPdf(blob) {
    var url = URL.createObjectURL(blob);
    var box = document.createElement('div');
    box.style.cssText = 'display:flex;flex-direction:column;width:94vw;height:92vh;background:#111b21;border-radius:10px;overflow:hidden;box-shadow:0 8px 40px rgba(0,0,0,.6)';
    var bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;align-items:center;padding:8px 12px;background:#202c33;color:#e9edef;flex:none;font:13px system-ui';
    var title = document.createElement('span'); title.textContent = 'PDF'; title.style.cssText = 'flex:1;font-weight:600';
    var dl = document.createElement('button'); dl.textContent = 'Download'; dl.style.cssText = BTN; dl.onclick = function () { saveBlob(blob); };
    var cl = document.createElement('button'); cl.textContent = 'Close \u2715'; cl.style.cssText = BTN + ';background:#f15c6d';
    var emb = document.createElement('embed'); emb.type = 'application/pdf'; emb.src = url; emb.style.cssText = 'flex:1;width:100%;border:0;background:#333';
    bar.appendChild(title); bar.appendChild(dl); bar.appendChild(cl);
    box.appendChild(bar); box.appendChild(emb);
    var w = overlay('wa-stealth-viewer', box, function () { URL.revokeObjectURL(url); }, { noX: true });
    cl.onclick = function () { if (w.__close) w.__close(); };
  }
  function openBlob(b) { if (/^audio/.test(b.type)) playBlob(b); else viewBlob(b); }

  // ---------- Profile photos & statuses (no "viewed" receipt) ----------
  function normJid(s) { s = String(s || '').trim(); if (!s) return ''; if (s.indexOf('@') > -1) return s; return s.replace(/[^\d]/g, '') + '@c.us'; }
  function profilePicBlob(jid) {
    var C = window.WPP && window.WPP.contact;
    if (!C || !C.getProfilePictureUrl) return Promise.reject(new Error('wa-js not ready'));
    return Promise.resolve(C.getProfilePictureUrl(jid, true)).then(function (url) {
      if (!url) throw new Error('no profile photo (private, not set, or not a contact)');
      return fetch(url).then(function (r) { if (!r.ok) throw new Error('fetch ' + r.status); return r.blob(); });
    });
  }
  function viewProfilePic(jid) { return profilePicBlob(jid).then(viewBlob).catch(function (e) { toast('Profile photo: ' + e.message); }); }
  // The media element currently shown in WhatsApp's native status viewer. The viewer stacks a tiny blurred data:
  // placeholder under the real blob: image, so prefer blob: over data:, then the highest ACTUAL resolution.
  function currentStatusMedia() {
    var c = [].map.call(document.querySelectorAll('video[src^="blob:"], img[src^="blob:"], img[src^="data:"]'), function (e) {
      var r = e.getBoundingClientRect(), nw = e.naturalWidth || e.videoWidth || 0, nh = e.naturalHeight || e.videoHeight || 0;
      return { el: e, disp: r.width * r.height, nat: nw * nh, blob: e.src.indexOf('blob:') === 0, vis: r.width > 150 && r.height > 150 };
    }).filter(function (x) { return x.vis; });
    c.sort(function (a, b) {
      if (a.blob !== b.blob) return a.blob ? -1 : 1;     // real media is a blob: URL; data: is the blur placeholder
      if (b.nat !== a.nat) return b.nat - a.nat;         // highest real pixel resolution
      return b.disp - a.disp;
    });
    return c[0] && c[0].el;
  }
  function downloadCurrentStatus() {
    var el = currentStatusMedia();
    if (!el) { toast('No status media to download (text status?)'); return; }
    fetch(el.src).then(function (r) { return r.blob(); }).then(function (b) { saveBlob(b); toast('Status downloaded'); })
      .catch(function (e) { toast('Status download failed: ' + e.message); });
  }
  // The status viewer's control bar: the ancestor of its Pause/Play button that also holds Menu/Mute/More.
  // (Image statuses have no Mute button, so Menu/More must count too.)
  function statusControlBar() {
    var p = [].find.call(document.querySelectorAll('[aria-label]'), function (e) { return /^(pause|play)$/i.test(e.getAttribute('aria-label') || '') && e.getBoundingClientRect().top < 140; });
    if (!p) return null;
    for (var i = 0, n = p; i < 6 && n; i++, n = n.parentElement) {
      if ([].some.call(n.querySelectorAll('[aria-label]'), function (x) { return /^(menu|mute|unmute|more)$/i.test(x.getAttribute('aria-label') || ''); })) return n;
    }
    return p.parentElement; // fallback: at least attach next to Pause
  }
  function downloadProfilePic(jid) { return profilePicBlob(jid).then(function (b) { saveBlob(b, 'wa-dp-' + jidUser(jid) + '.jpg'); }).catch(function (e) { toast('Profile photo: ' + e.message); }); }
  // Other people's status updates from wa-js's StatusV3Store (own status excluded).
  function statusContacts() {
    var S = window.WPP && window.WPP.whatsapp && window.WPP.whatsapp.StatusV3Store;
    if (!S) return [];
    var me = myJid();
    return (S.getModelsArray ? S.getModelsArray() : (S.models || [])).map(function (s) {
      var jid = serialize(s.id); if (!jid || jid === me) return null;
      var arr = (s.msgs && (s.msgs.getModelsArray ? s.msgs.getModelsArray() : (s.msgs._models || s.msgs.models))) || [];
      var items = arr.filter(function (m) { return m && m.id; }).map(function (m) {
        return { id: serialize(m.id), type: m.type, text: msgText(m), ts: m.t ? m.t * 1000 : 0, media: MEDIA_TYPES.indexOf(m.type) > -1 };
      });
      if (!items.length) return null;
      items.sort(function (a, b) { return a.ts - b.ts; });
      return { jid: jid, unread: s.unreadCount || 0, items: items };
    }).filter(Boolean).sort(function (a, b) { return (b.items[b.items.length - 1].ts) - (a.items[a.items.length - 1].ts); });
  }
  function uiBtn(label, title, fn, color) {
    var b = document.createElement('button'); b.textContent = label; if (title) b.title = title;
    b.style.cssText = 'font:11px system-ui;margin:0 2px;padding:3px 8px;border-radius:6px;border:0;background:' + (color || '#128c4a') + ';color:#fff;cursor:pointer';
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); fn(); });
    return b;
  }
  var statusBox = null;
  function showStatusPanel() {
    var box = document.createElement('div');
    box.className = 'was-root';
    box.style.cssText = 'background:#111b21;color:#e9edef;width:540px;max-width:94vw;max-height:88vh;overflow:auto;border-radius:12px;padding:14px;font:12px system-ui';
    box.innerHTML = '<b>Statuses &amp; profile photos</b> <span style="color:#777">v' + VERSION + '</span>' +
      '<div style="color:#8696a0;margin:6px 0">Viewing or downloading here sends no "viewed"/"seen" receipt.</div>' +
      '<div style="display:flex;gap:6px;margin:8px 0;flex-wrap:wrap"><input id="was-dp-jid" placeholder="Number or name@lid \u2192 profile photo" style="padding:4px 6px;border-radius:6px;border:1px solid #3b4a54;background:#0b141a;color:#e9edef;flex:1;min-width:160px">' +
      '<button id="was-dp-view" style="font:11px system-ui;padding:3px 8px;border-radius:6px;border:0;background:#128c4a;color:#fff;cursor:pointer">View photo</button>' +
      '<button id="was-dp-dl" style="font:11px system-ui;padding:3px 8px;border-radius:6px;border:0;background:#2a3942;color:#e9edef;cursor:pointer">Download</button></div>' +
      '<div style="border-top:1px solid #2a3942;margin:6px 0;padding-top:6px;display:flex;gap:8px;align-items:center"><b>Statuses</b> <span id="was-st-sub" style="color:#8696a0;flex:1"></span>' +
        '<button id="was-st-rules" title="Capture / ignore rules for every status" style="font:11px system-ui;padding:3px 8px;border-radius:6px;border:0;background:#2a3942;color:#e9edef;cursor:pointer">\u2699 Rules for all statuses</button></div>' +
      '<div id="was-st-kind" style="color:#8696a0;margin:0 0 4px"></div>' +
      '<div id="was-status-list">loading\u2026</div>';
    statusBox = overlay('wa-stealth-status', box, function () { statusBox = null; });
    shieldKeys(box);
    var jin = box.querySelector('#was-dp-jid');
    box.querySelector('#was-dp-view').onclick = function () { var j = normJid(jin.value); if (j) viewProfilePic(j); };
    box.querySelector('#was-dp-dl').onclick = function () { var j = normJid(jin.value); if (j) downloadProfilePic(j); };
    jin.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var j = normJid(jin.value); if (j) viewProfilePic(j); } });
    box.querySelector('#was-st-rules').onclick = function () { showKindOverride('status'); };
    renderStatusList(box);
  }
  function renderStatusList(box) {
    var ks = box.querySelector('#was-st-kind'); if (ks) ks.textContent = 'All statuses: ' + (layerSummary(config.kinds.status) || 'follow global defaults');
    var cs = statusContacts();
    var sub = box.querySelector('#was-st-sub'); if (sub) sub.textContent = cs.length ? '(' + cs.length + ' contacts)' : '';
    var list = box.querySelector('#was-status-list'); if (!list) return;
    if (!cs.length) { list.textContent = 'No status updates are loaded right now. Open WhatsApp\u2019s Status tab once, then reopen this.'; list.style.color = '#8696a0'; return; }
    var jids = {}; cs.forEach(function (c) { jids[c.jid] = 1; });
    Promise.all(Object.keys(jids).map(resolveInfo)).then(function () {
      if (!statusBox) return;
      list.textContent = ''; list.style.color = '';
      cs.forEach(function (c) {
        var wrap = document.createElement('div'); wrap.style.cssText = 'border-top:1px solid #2a3942;padding:8px 0';
        var h = document.createElement('div'); h.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:4px';
        var nm = document.createElement('b'); nm.style.cssText = 'flex:1'; nm.setAttribute('dir', 'auto'); nm.textContent = personText(c.jid) + (c.unread ? '  \u2022 ' + c.unread + ' new' : '');
        h.appendChild(nm);
        var sum = layerSummary(config.overrides['status:' + c.jid]);
        if (sum) { var tag = document.createElement('span'); tag.style.cssText = 'color:#ffd180;font-size:11px'; tag.textContent = sum; h.appendChild(tag); }
        h.appendChild(uiBtn('\u2699', 'Capture / ignore rules for this contact\u2019s statuses', function () { showChatOverride('status:' + c.jid); }, '#2a3942'));
        h.appendChild(uiBtn('Profile photo', 'View this contact\u2019s profile photo', function () { viewProfilePic(c.jid); }));
        h.appendChild(uiBtn('\u2193', 'Download profile photo', function () { downloadProfilePic(c.jid); }, '#2a3942'));
        wrap.appendChild(h);
        c.items.forEach(function (it) {
          var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;align-items:center;padding:2px 0';
          var lab = document.createElement('span'); lab.style.cssText = 'flex:1;color:#d1d7db'; lab.setAttribute('dir', 'auto');
          lab.textContent = (it.media ? it.type : (it.text ? '\u201C' + String(it.text).slice(0, 90) + '\u201D' : it.type)) + (it.ts ? '  \u00b7 ' + fmt(it.ts) : '');
          row.appendChild(lab);
          if (it.media) {
            row.appendChild(uiBtn('View', 'View/play without a receipt', function () { downloadBlob(it.id, STATUS_JID).then(openBlob).catch(function (e) { toast('Status: ' + e.message); }); }));
            row.appendChild(uiBtn('\u2193', 'Download', function () { downloadBlob(it.id, STATUS_JID).then(function (b) { saveBlob(b); }).catch(function (e) { toast('Status: ' + e.message); }); }, '#2a3942'));
            row.appendChild(uiBtn('\u29C9', 'Copy to clipboard', function () { downloadBlob(it.id, STATUS_JID).then(copyBlobToClipboard).then(function () { toast('Copied to clipboard'); }).catch(function (e) { toast(e && e.message === 'UNSUPPORTED' ? 'This type can\u2019t be copied \u2014 use Download' : ('Copy: ' + (e && e.message || e))); }); }, '#2a3942'));
          } else if (it.text) {
            row.appendChild(uiBtn('\u29C9 Copy', 'Copy text', function () { copyText(String(it.text)).then(function (ok) { toast(ok === false ? 'Copy failed' : 'Copied'); }); }, '#2a3942'));
          }
          wrap.appendChild(row);
        });
        list.appendChild(wrap);
      });
    });
  }

  // ---------- Settings: retention, size caps, capture + ignore rules (global -> kind -> chat/contact), config import/export ----------
  var CAT_LABELS = { text: 'Text', image: 'Images', video: 'Video', voice: 'Voice', document: 'Docs', sticker: 'Stickers' };
  var CONFIG_FORMAT = 2; // 1 = pre-6.9 (status/channel as capture categories, separate ignore list)
  function exportConfig() {
    var data = { app: 'wa-stealth-config', version: CONFIG_FORMAT, scriptVersion: VERSION, exportedAt: nowISO(), config: config };
    saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'was-config-' + Date.now() + '.json');
    toast('Config exported');
  }
  // Accepts a config export (v1 or v2), a bare config object, or a File of either. Rejects history/cache files.
  function parseConfigInput(d) {
    if (typeof d === 'string') d = JSON.parse(d);
    if (!d || typeof d !== 'object') throw new Error('not a WAS config file');
    if (d.app === 'wa-stealth' || Array.isArray(d.messages)) throw new Error('this is a history/cache export - use Import cache');
    if (d.app && d.app !== 'wa-stealth-config') throw new Error('not a WAS config file (app: ' + d.app + ')');
    var c = d.config || d;
    if (!c.global && !c.overrides && !c.kinds) throw new Error('not a WAS config file (no global/kinds/overrides)');
    return normalizeConfig(c);
  }
  function importConfig(fileOrObj) {
    var read = (fileOrObj && typeof fileOrObj.text === 'function') ? fileOrObj.text() : Promise.resolve(fileOrObj);
    return read.then(function (d) { config = parseConfigInput(d); return saveConfig(); }).then(function () { configChanged(true); return config; });
  }
  // After any rule change: persist, and refresh what depends on it (history list "ignored", retention).
  function configChanged(quiet) {
    var p = saveConfig();
    if (!quiet) toast('Saved');
    if (panelEl) renderHistory();
    return p;
  }
  // Reset: wipe stored SETTINGS only (config, theme, debug flag, badge/panel/debug positions, snippets, history filters,
  // logs, maintenance flags) - captured history/media is kept.
  function resetSettings() {
    return tx('settings', 'readwrite', function (s) { return s.clear(); }).then(function () {
      config = normalizeConfig(null);
      hf = defaultFilters(); hfLoaded = true;
      state.theme = 'light'; applyTheme('light');
      state.badge = true; state.debug = false; hideDebug();
      dbg.snippets = [];
      infoCache = {};
      if (badgeEl) { badgeEl.style.left = '12px'; badgeEl.style.top = '38%'; }
      updateBadge();
      if (panelEl) { showPanel(); showPanel(); }
      log('settings reset (history kept)');
    });
  }
  // Full reset: delete the whole IndexedDB database (settings + all history/media/events), then reload fresh.
  function fullReset() {
    var closeDb = (dbPromise || Promise.resolve()).then(function (d) { try { if (d && d.close) d.close(); } catch (e) {} });
    return closeDb.then(function () {
      dbPromise = null;
      return new Promise(function (res) { var r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = function () { res(); }; });
    }).then(function () { location.reload(); });
  }
  // Cache backup = all captured messages + media + events, WITHOUT any settings. Import merges (never deletes current cache).
  function exportCache() { return Promise.all([idb.all(), idb.events()]).then(function (r) { return exportRecords(r[0] || [], r[1] || [], 'cache'); }); }

  // ----- Layer editor -----
  // A target is { kind: 'dm'|'group'|'status'|'channel' } (defaults for that kind) or { key: '<jid>' | 'status:<jid>' }.
  function keyLabel(key) {
    key = String(key || '');
    if (key.indexOf('status:') === 0) return 'Status \u00b7 ' + personText(key.slice(7));
    if (key === STATUS_JID) return 'All statuses';
    var k = jidKind(key);
    if (k === 'group') return (infoOf(key).name || 'Group ' + iso(jidUser(key)));
    if (k === 'channel') return 'Channel \u00b7 ' + (infoOf(key).name || iso(jidUser(key)));
    return personText(key);
  }
  function resolveKey(key) { key = String(key || ''); return resolveInfo(key.indexOf('status:') === 0 ? key.slice(7) : key); }
  function targetLabel(t) { return t.kind ? 'All ' + KIND_PLURAL[t.kind] : keyLabel(t.key); }
  function targetLayer(t, create) {
    if (t.kind) return config.kinds[t.kind];
    if (!config.overrides[t.key] && create) config.overrides[t.key] = {};
    return config.overrides[t.key] || null;
  }
  function parentCfg(t) { return t.kind ? globalCfg() : kindCfg(jidKind(t.key)); }
  function parentName(t) { return t.kind ? 'global' : (jidKind(t.key) ? 'all ' + KIND_PLURAL[jidKind(t.key)] : 'global'); }
  function layerSummary(o) {
    if (!o) return '';
    var bits = [];
    if (o.disabled === true) bits.push('record nothing'); else if (o.disabled === false) bits.push('records');
    if (o.ignored === true) bits.push('ignored'); else if (o.ignored === false) bits.push('not ignored');
    if (o.retentionDays != null) bits.push('keep ' + (o.retentionDays ? o.retentionDays + 'd' : 'forever'));
    if (o.maxMediaMB != null) bits.push('max ' + (o.maxMediaMB ? o.maxMediaMB + ' MB' : 'unlimited'));
    if (o.capture) { var off = CATS.filter(function (k) { return o.capture[k] === false; }); if (off.length) bits.push('no ' + off.map(function (k) { return CAT_LABELS[k].toLowerCase(); }).join('/')); }
    return bits.join(' \u00b7 ');
  }
  var UI_S = 'padding:5px 7px;border-radius:7px;border:1px solid #2a3942;background:#111b21;color:#e9edef;font:12px system-ui';
  var UI_B = 'padding:5px 9px;border-radius:7px;border:0;background:#2a3942;color:#e9edef;font:12px system-ui;cursor:pointer';
  function renderLayerEditor(body, t, opts) {
    opts = opts || {};
    body.textContent = '';
    var o = targetLayer(t, false), inh = parentCfg(t), pn = parentName(t);
    var rerender = function () { renderLayerEditor(body, t, opts); if (opts.onChange) opts.onChange(); };
    var save = function (redraw) { if (t.key) pruneOverride(t.key); configChanged(); if (redraw) rerender(); };
    if (t.key) {
      var mt = document.createElement('label'); mt.style.cssText = 'display:flex;gap:8px;align-items:flex-start;margin-bottom:8px';
      var mcb = document.createElement('input'); mcb.type = 'checkbox'; mcb.checked = !!o; mcb.style.marginTop = '2px';
      mcb.onchange = function () { if (mcb.checked) targetLayer(t, true); else delete config.overrides[t.key]; configChanged(); rerender(); };
      mt.appendChild(mcb); mt.appendChild(document.createTextNode(' Custom rules for this ' + (jidKind(t.key) === 'status' ? 'contact\u2019s statuses' : 'chat') + ' (otherwise it follows ' + pn + ')'));
      body.appendChild(mt);
      if (!o) { var hint = document.createElement('div'); hint.style.cssText = 'color:#8696a0'; hint.textContent = 'Currently follows ' + pn + ': ' + (layerSummary(effSummaryLayer(inh)) || 'records everything'); body.appendChild(hint); }
    }
    if (o || t.kind) {
      if (!o) o = targetLayer(t, true);
      var tri = function (label, field, onTxt, offTxt, onVal, color) {
        var row = document.createElement('label'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:4px 0' + (color ? ';color:' + color : '');
        var sp = document.createElement('span'); sp.style.cssText = 'flex:1'; sp.textContent = label;
        var sel = document.createElement('select'); sel.style.cssText = UI_S;
        var inhOn = inh[field] === onVal;
        [['', 'Inherit (' + (inhOn ? onTxt : offTxt) + ')'], ['on', onTxt], ['off', offTxt]].forEach(function (p) { var op = document.createElement('option'); op.value = p[0]; op.textContent = p[1]; sel.appendChild(op); });
        sel.value = o[field] == null ? '' : (o[field] === onVal ? 'on' : 'off');
        sel.onchange = function () { if (sel.value === '') delete o[field]; else o[field] = sel.value === 'on' ? onVal : !onVal; save(true); };
        row.appendChild(sp); row.appendChild(sel); return row;
      };
      body.appendChild(tri('Recording', 'disabled', 'Record nothing', 'Record', true, '#ffb3ba'));
      body.appendChild(tri('History list', 'ignored', 'Ignored (hidden unless shown)', 'Shown', true, '#ffd180'));
      var num = function (label, field, unitZero) {
        var row = document.createElement('label'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:4px 0';
        var sp = document.createElement('span'); sp.style.cssText = 'flex:1;color:#8696a0'; sp.textContent = label;
        var inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.style.cssText = UI_S + ';width:140px';
        inp.placeholder = 'inherit (' + (inh[field] ? inh[field] : unitZero) + ')';
        inp.value = o[field] != null ? o[field] : '';
        inp.onchange = function () { if (inp.value === '') delete o[field]; else o[field] = Math.max(0, +inp.value || 0); save(false); };
        row.appendChild(sp); row.appendChild(inp); return row;
      };
      body.appendChild(num('Keep history for (days, 0 = forever)', 'retentionDays', 'forever'));
      body.appendChild(num('Max attachment to store (MB, 0 = unlimited)', 'maxMediaMB', 'unlimited'));
      var cl = document.createElement('div'); cl.style.cssText = 'color:#8696a0;margin:6px 0 2px;display:flex;gap:8px'; cl.appendChild(document.createTextNode('Record these (bold = set here, others follow ' + pn + '):'));
      if (o.capture) { var rs = document.createElement('span'); rs.textContent = '\u21BA inherit all'; rs.style.cssText = 'cursor:pointer;color:#8ab4f8'; rs.onclick = function () { delete o.capture; save(true); }; cl.appendChild(rs); }
      body.appendChild(cl);
      var grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:4px';
      CATS.forEach(function (k) {
        var explicit = !!(o.capture && o.capture[k] != null);
        var l = document.createElement('label'); l.style.cssText = 'display:flex;align-items:center;gap:6px' + (explicit ? ';font-weight:700' : ';color:#8696a0');
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = explicit ? o.capture[k] : inh.capture[k] !== false;
        cb.onchange = function () { o.capture = o.capture || {}; if (cb.checked === (inh.capture[k] !== false)) delete o.capture[k]; else o.capture[k] = cb.checked; if (!Object.keys(o.capture).length) delete o.capture; save(true); };
        l.appendChild(cb); l.appendChild(document.createTextNode(CAT_LABELS[k])); grid.appendChild(l);
      });
      body.appendChild(grid);
    }
    var links = document.createElement('div'); links.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-top:10px';
    var mk = function (label, fn, extra) { var b = document.createElement('button'); b.textContent = label; b.style.cssText = UI_B + (extra || ''); b.onclick = fn; links.appendChild(b); };
    if (t.kind && Object.keys(config.kinds[t.kind]).length) mk('Reset to global', function () { config.kinds[t.kind] = {}; configChanged(); rerender(); }, ';background:#5a1f26;color:#ffb3ba');
    if (opts.parentLinks !== false && t.key && jidKind(t.key)) mk('Rules for all ' + KIND_PLURAL[jidKind(t.key)] + ' \u2192', function () { if (opts.close) opts.close(); showKindOverride(jidKind(t.key)); });
    if (opts.parentLinks !== false) mk('All WAS settings \u2192', function () { if (opts.close) opts.close(); showSettingsPanel(); });
    if (links.childNodes.length) body.appendChild(links);
  }
  // Effective config shown as a pseudo-layer, for the "currently follows" hint.
  function effSummaryLayer(e) { var o = {}; if (e.disabled) o.disabled = true; if (e.ignored) o.ignored = true; if (e.retentionDays) o.retentionDays = e.retentionDays; if (e.maxMediaMB) o.maxMediaMB = e.maxMediaMB; var off = {}; CATS.forEach(function (k) { if (e.capture[k] === false) off[k] = false; }); if (Object.keys(off).length) o.capture = off; return o; }
  function layerPopup(id, t) {
    var p = t.key ? resolveKey(t.key) : Promise.resolve();
    return p.then(function () {
      var box = document.createElement('div'); box.className = 'was-root';
      box.style.cssText = 'background:#0b141a;color:#e9edef;width:480px;max-width:94vw;max-height:88vh;overflow:auto;border-radius:12px;border:1px solid #2a3942;font:12px system-ui';
      box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:12px;background:#111b21;border-bottom:1px solid #2a3942;border-radius:12px 12px 0 0"><span style="font-size:15px">\uD83D\uDE0E</span><b style="flex:1" dir="auto"></b></div><div style="padding:12px"></div>';
      box.querySelector('b').textContent = 'WAS rules \u2014 ' + targetLabel(t);
      var w = overlay(id, box); shieldKeys(box);
      renderLayerEditor(box.lastChild, t, { close: function () { if (w.__close) w.__close(); } });
      return w;
    });
  }
  // Rules for one chat or one status contact ('status:<jid>'), openable from a chat header, the history list or the status UI.
  function showChatOverride(key) {
    if (!key) { toast('Open a chat first'); return; }
    if (key === STATUS_JID) return showKindOverride('status');
    return layerPopup('wa-stealth-chatovr', { key: key });
  }
  function showKindOverride(kind) { if (KINDS.indexOf(kind) < 0) return; return layerPopup('wa-stealth-kindovr', { kind: kind }); }

  function showSettingsPanel() {
    var box = document.createElement('div');
    box.className = 'was-root';
    box.style.cssText = 'background:#0b141a;color:#e9edef;width:600px;max-width:94vw;max-height:88vh;overflow:auto;border-radius:12px;font:12px system-ui;border:1px solid #2a3942';
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:12px;background:#111b21;border-bottom:1px solid #2a3942;border-radius:12px 12px 0 0"><b style="flex:1">\u2699 WAS settings <span style="color:#667;font-weight:400">v' + VERSION + '</span></b></div><div id="was-set-body" style="padding:12px"></div>';
    overlay('wa-stealth-settings', box);
    shieldKeys(box);
    renderSettings(box.querySelector('#was-set-body'));
  }
  function renderSettings(body) {
    var S = UI_S, B = UI_B;
    var persist = function () { configChanged(true); toast('Settings saved'); };
    function sec(t, note) { var d = document.createElement('div'); d.style.cssText = 'margin:0 0 14px'; var h = document.createElement('div'); h.style.cssText = 'font-weight:700;color:#aebac1;margin:6px 0;padding-bottom:4px;border-bottom:1px solid #2a3942'; h.textContent = t; d.appendChild(h); if (note) { var n = document.createElement('div'); n.style.cssText = 'color:#8696a0;margin-bottom:6px'; n.textContent = note; d.appendChild(n); } return d; }
    function btn(t, fn, extra) { var b = document.createElement('button'); b.textContent = t; b.style.cssText = B + (extra || ''); b.onclick = fn; return b; }
    function numField(label, val, onSet) {
      var row = document.createElement('label'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:6px 0';
      var sp = document.createElement('span'); sp.style.cssText = 'flex:1;color:#d1d7db'; sp.textContent = label;
      var inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.value = (val === 0 || val) ? val : ''; inp.style.cssText = S + ';width:90px';
      inp.onchange = function () { onSet(inp.value === '' ? 0 : Math.max(0, +inp.value || 0)); };
      row.appendChild(sp); row.appendChild(inp); return row;
    }
    function capGrid(getVal, onToggle) {
      var g = document.createElement('div'); g.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:4px;margin:6px 0';
      CATS.forEach(function (k) {
        var l = document.createElement('label'); l.style.cssText = 'display:flex;align-items:center;gap:6px;color:#d1d7db';
        var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = getVal(k) !== false;
        cb.onchange = function () { onToggle(k, cb.checked); };
        l.appendChild(cb); l.appendChild(document.createTextNode(CAT_LABELS[k])); g.appendChild(l);
      });
      return g;
    }
    function collapsible(title, sub, open, fill) {
      var card = document.createElement('div'); card.style.cssText = 'border:1px solid #2a3942;border-radius:8px;margin:6px 0;background:#111b21';
      var h = document.createElement('div'); h.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px;cursor:pointer';
      var ar = document.createElement('span'); ar.textContent = open ? '\u25BE' : '\u25B8';
      var nm = document.createElement('b'); nm.setAttribute('dir', 'auto'); nm.textContent = title;
      var sb = document.createElement('span'); sb.style.cssText = 'flex:1;color:#8696a0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; sb.textContent = sub || '';
      h.appendChild(ar); h.appendChild(nm); h.appendChild(sb);
      var inner = document.createElement('div'); inner.style.cssText = 'padding:0 8px 8px;display:' + (open ? 'block' : 'none');
      h.onclick = function (e) { if (e.target.tagName === 'BUTTON') return; var on = inner.style.display === 'none'; inner.style.display = on ? 'block' : 'none'; ar.textContent = on ? '\u25BE' : '\u25B8'; if (on && !inner.__filled) { inner.__filled = true; fill(inner, h, sb); } };
      if (open) { inner.__filled = true; fill(inner, h, sb); }
      card.appendChild(h); card.appendChild(inner); return card;
    }
    body.innerHTML = '';
    // Appearance
    var ap = sec('Appearance');
    var trow = document.createElement('div'); trow.style.cssText = 'display:flex;gap:6px;align-items:center';
    var tl = document.createElement('span'); tl.style.cssText = 'flex:1;color:#d1d7db'; tl.textContent = 'Theme';
    var light = btn('\u263C White', function () { applyTheme('light'); idb.putSetting('theme', 'light'); mark(); });
    var dark = btn('\u263E Black', function () { applyTheme('dark'); idb.putSetting('theme', 'dark'); mark(); });
    // Selected theme = solid green (accent) button; unselected = neutral. Avoids an accent-coloured outline,
    // which would otherwise trip the "white text on accent" rule and wash the button out.
    function mark() {
      [[light, 'light'], [dark, 'dark']].forEach(function (p) {
        var on = state.theme === p[1];
        p[0].style.background = on ? '#128c4a' : '#2a3942';
        p[0].style.color = on ? '#fff' : '';
      });
    }
    mark();
    trow.appendChild(tl); trow.appendChild(light); trow.appendChild(dark); ap.appendChild(trow); body.appendChild(ap);
    // Global
    var g = config.global, gs = sec('Global defaults', 'Apply everywhere unless a chat kind or a single chat says otherwise.');
    gs.appendChild(numField('Keep history for (days, 0 = forever)', g.retentionDays, function (v) { g.retentionDays = v; persist(); pruneRetention(); }));
    gs.appendChild(numField('Max attachment to store (MB, 0 = unlimited)', g.maxMediaMB, function (v) { g.maxMediaMB = v; persist(); }));
    var cl = document.createElement('div'); cl.style.cssText = 'color:#8696a0;margin-top:6px'; cl.textContent = 'Record these (unchecked = don\u2019t keep in history):'; gs.appendChild(cl);
    gs.appendChild(capGrid(function (k) { return g.capture[k]; }, function (k, v) { g.capture[k] = v; persist(); }));
    body.appendChild(gs);
    // Kind defaults
    var ks = sec('Defaults by chat kind', 'Override the global defaults for every DM, group, status or channel. A single chat or status contact can still override these.');
    KINDS.forEach(function (k) {
      ks.appendChild(collapsible(KIND_LABELS[k], layerSummary(config.kinds[k]) || 'follows global', false, function (inner, h, sb) {
        renderLayerEditor(inner, { kind: k }, { parentLinks: false, onChange: function () { sb.textContent = layerSummary(config.kinds[k]) || 'follows global'; } });
      }));
    });
    body.appendChild(ks);
    // Config IO
    var io = document.createElement('div'); io.style.cssText = 'display:flex;gap:6px;margin:0 0 14px;flex-wrap:wrap';
    io.appendChild(btn('Export config', exportConfig));
    var fin = document.createElement('input'); fin.type = 'file'; fin.accept = '.json,application/json'; fin.style.display = 'none';
    fin.onchange = function () { var f = fin.files[0]; fin.value = ''; if (f) importConfig(f).then(function () { toast('Config imported'); renderSettings(body); }).catch(function (e) { waInfo('Config import failed: ' + e.message); }); };
    io.appendChild(btn('Import config', function () { fin.click(); })); io.appendChild(fin);
    body.appendChild(io);
    // Overrides
    var os = sec('Single chats & status contacts', 'Rules for one DM, group, channel, or one contact\u2019s statuses. Ignoring an entry in the history list also lands here.');
    var add = document.createElement('div'); add.style.cssText = 'display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap';
    var akind = document.createElement('select'); akind.style.cssText = S;
    [['chat', 'Chat'], ['status', 'Statuses of']].forEach(function (p) { var op = document.createElement('option'); op.value = p[0]; op.textContent = p[1]; akind.appendChild(op); });
    var ain = document.createElement('input'); ain.placeholder = 'Number, or paste a group / @lid / @newsletter id'; ain.style.cssText = S + ';flex:1;min-width:180px';
    akind.onchange = function () { ain.placeholder = akind.value === 'status' ? 'Contact number or @lid id' : 'Number, or paste a group / @lid / @newsletter id'; };
    add.appendChild(akind); add.appendChild(ain);
    add.appendChild(btn('Add', function () {
      var j = normJid(ain.value); if (!j) return;
      if (akind.value === 'status') { if (jidKind(j) !== 'dm') return toast('Statuses belong to a contact - enter a number or @lid id'); j = 'status:' + j; }
      if (!config.overrides[j]) config.overrides[j] = {};
      ain.value = ''; persist(); renderSettings(body);
    }));
    os.appendChild(add);
    var keys = Object.keys(config.overrides);
    if (!keys.length) { var e = document.createElement('div'); e.style.cssText = 'color:#8696a0'; e.textContent = 'None yet. Add one above, use \u2699 in a chat header, the history list, or the Statuses panel.'; os.appendChild(e); }
    body.appendChild(os);
    Promise.all(keys.map(resolveKey)).then(function () {
      var order = { dm: 0, group: 1, status: 2, channel: 3 };
      keys.sort(function (a, b) { return (order[jidKind(a)] - order[jidKind(b)]) || keyLabel(a).localeCompare(keyLabel(b)); });
      keys.forEach(function (key) {
        if (!config.overrides[key]) return;
        var card = collapsible(keyLabel(key), (KIND_LABELS[jidKind(key)] || '') + (layerSummary(config.overrides[key]) ? ' \u00b7 ' + layerSummary(config.overrides[key]) : ' \u00b7 no changes'), false, function (inner, h, sb) {
          renderLayerEditor(inner, { key: key }, { parentLinks: false, onChange: function () {
            if (!config.overrides[key]) { card.remove(); return; }
            sb.textContent = (KIND_LABELS[jidKind(key)] || '') + (layerSummary(config.overrides[key]) ? ' \u00b7 ' + layerSummary(config.overrides[key]) : ' \u00b7 no changes');
          } });
        });
        var rm = btn('Remove', function (ev) { ev.stopPropagation(); delete config.overrides[key]; persist(); card.remove(); }, ';background:#5a1f26;color:#ffb3ba;padding:3px 8px');
        card.firstChild.appendChild(rm);
        os.appendChild(card);
      });
    });
    // Backup & reset
    var bz = sec('Backup & reset');
    var cacheNote = document.createElement('div'); cacheNote.style.cssText = 'color:#8696a0;margin-bottom:6px'; cacheNote.textContent = 'Cache = captured messages, voice, media, attachments and edit/delete events (no settings). Import merges and never deletes your current cache.'; bz.appendChild(cacheNote);
    var cacheRow = document.createElement('div'); cacheRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px';
    cacheRow.appendChild(btn('Export cache', function () { exportCache().then(function (d) { toast('Exported ' + d.messages.length + ' cache entries'); }); }));
    var cfin = document.createElement('input'); cfin.type = 'file'; cfin.accept = '.json,application/json'; cfin.style.display = 'none';
    cfin.onchange = function () { var f = cfin.files[0]; cfin.value = ''; if (f) importHistory(f).then(function (r) { waInfo('Cache import done: ' + r.summary + '.'); if (panelEl) renderHistory(); }).catch(function (e) { waInfo('Cache import failed: ' + e.message); }); };
    cacheRow.appendChild(btn('Import cache', function () { cfin.click(); })); cacheRow.appendChild(cfin);
    bz.appendChild(cacheRow);
    var resetNote = document.createElement('div'); resetNote.style.cssText = 'color:#8696a0;margin-bottom:6px'; resetNote.textContent = 'Reset = clear WAS settings (globals, kind defaults, chat rules incl. ignored, theme, positions, filters, snippets, logs). History/cache is kept. Full reset wipes everything.'; bz.appendChild(resetNote);
    var dzr = document.createElement('div'); dzr.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
    dzr.appendChild(btn('Reset settings', function () { waConfirm('Reset all WAS settings to defaults?\n\nThis clears global and kind defaults, chat / status rules (including ignored), theme, positions, filters, snippets and logs. Your captured history and media are KEPT.', function () { resetSettings().then(function () { renderSettings(body); }); }); }, ';background:#5a1f26;color:#ffb3ba'));
    dzr.appendChild(btn('Full reset (wipe everything)', function () { waConfirm('FULL RESET \u2014 delete EVERYTHING WAS has stored?\n\nThis permanently deletes all captured history, voice, media and attachments AND all settings, then reloads the page. This cannot be undone.', function () { fullReset(); }); }, ';background:#5a1f26;color:#ffb3ba'));
    bz.appendChild(dzr);
    body.appendChild(bz);
  }

  // Rich popup for a captured message: who/where/when, every text version, and any attachment to view/play/download.
  function showMessageHistory(rec) {
    fillFromId(rec);
    resolveRecordInfo(rec).then(function () {
      var L = recordLabels(rec);
      var box = document.createElement('div');
      box.className = 'was-root';
      box.style.cssText = 'background:#0b141a;color:#e9edef;width:520px;max-width:94vw;max-height:88vh;overflow:auto;border-radius:12px;border:1px solid #2a3942;font:13px system-ui';
      box.innerHTML = '<div style="padding:12px;background:#111b21;border-bottom:1px solid #2a3942;border-radius:12px 12px 0 0">' +
        '<b dir="auto">' + esc(L.who) + '</b> <span style="color:#8696a0" dir="auto">\u00b7 ' + esc(L.where) + '</span>' +
        (rec.deletedAt ? '<div style="color:#ff8a80">Deleted ' + esc(fmt(rec.deletedAt)) + '</div>' : '') +
        (rec.editedAt ? '<div style="color:#ffd180">Edited ' + esc(fmt(rec.editedAt)) + '</div>' : '') +
        (rec.ts ? '<div style="color:#8696a0">sent ' + esc(fmt(rec.ts)) + '</div>' : '') + '</div>' +
        '<div id="was-mh-media" style="padding:10px 12px"></div><div id="was-mh-ver" style="padding:0 12px 12px"></div>';
      overlay('wa-stealth-msg', box);
      shieldKeys(box);
      var vd = box.querySelector('#was-mh-ver');
      if ((rec.versions || []).some(function (v) { return v.kind !== 'media' && v.kind !== 'media-skipped' && v.text; })) {
        var ct = uiBtn('\u29C9 Copy text', 'Copy the message text to clipboard', function () { copyText(recordAsText(rec)).then(function (ok) { toast(ok === false ? 'Copy failed' : 'Copied'); }); }, '#2a3942');
        ct.style.margin = '0 0 8px'; vd.appendChild(ct);
      }
      (rec.versions || []).filter(function (v) { return v.kind !== 'media' && v.kind !== 'media-skipped'; }).forEach(function (v) {
        var d = document.createElement('div'); d.style.cssText = 'border-top:1px solid #2a3942;padding:6px 0'; d.setAttribute('dir', 'auto');
        d.textContent = v.kind + ' ' + fmt(v.at) + ': ' + String(v.text || ''); vd.appendChild(d);
      });
      if (!vd.childNodes.length) { vd.textContent = '(no text versions captured)'; vd.style.color = '#8696a0'; }
      var md = box.querySelector('#was-mh-media');
      var mediaId = String(rec.id).indexOf('media:') === 0 ? String(rec.id).slice(6) : rec.id;
      var isMedia = isMediaRecord(rec) || MEDIA_TYPES.indexOf(rec.waType || rec.type) > -1;
      if (!isMedia && !(rec.blob instanceof Blob)) { md.style.display = 'none'; return; }
      var getBlob = function () {
        if (rec.blob instanceof Blob) return Promise.resolve(rec.blob);
        return idb.get('media:' + mediaId).then(function (mr) { if (mr && mr.blob instanceof Blob) return mr.blob; return downloadBlob(mediaId, rec.chatId); });
      };
      var lbl = document.createElement('div'); lbl.style.cssText = 'color:#8696a0;margin-bottom:6px';
      lbl.textContent = 'Attachment' + (rec.waType && rec.waType !== 'chat' ? ' (' + rec.waType + ')' : '') + ':'; md.appendChild(lbl);
      var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
      row.appendChild(uiBtn('View / Play', 'Open without a receipt', function () { getBlob().then(openBlob).catch(function (e) { toast('Media: ' + e.message); }); }));
      row.appendChild(uiBtn('\u2193 Download', 'Save the file', function () { getBlob().then(function (b) { saveBlob(b); }).catch(function (e) { toast('Media: ' + e.message); }); }, '#2a3942'));
      row.appendChild(uiBtn('\u29C9 Copy', 'Copy to clipboard', function () { copyRecord(rec, getBlob); }, '#2a3942'));
      md.appendChild(row);
    });
  }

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
      addBtn(host, 'History', 'Show captured text + attachment (view/play/download)', function () {
        findRecord(hid).then(function (m) {
          if (!m) { waInfo('Nothing was captured for this message before it was edited/deleted.'); return; }
          showMessageHistory(m);
        });
      });
    });
    // View-once placeholders: explain, never bypass
    document.querySelectorAll(VIEW_ONCE_SEL).forEach(function (el) {
      var host = el.parentElement; if (!host) return;
      addBtn(host, 'view-once?', 'Why this cannot open on web', function () { waInfo('View-once media cannot be opened on WhatsApp Web, phone only. Stealth does not bypass this.'); });
    });
    // WAS buttons in the open chat's header: profile photo + per-chat capture settings.
    // Each reads the current chat on click, so they survive chat switches.
    try {
      var header = document.querySelector('#main header');
      if (header && !header.querySelector('[data-was-hdr]')) {
        var grp = document.createElement('div'); grp.setAttribute('data-was-hdr', '1');
        grp.style.cssText = 'display:flex;gap:6px;align-items:center;margin:0 8px;flex:none';
        function activeJid() { var ac = window.WPP && window.WPP.chat && window.WPP.chat.getActiveChat && window.WPP.chat.getActiveChat(); return ac && serialize(ac.id); }
        function hbtn(label, title, fn) {
          var b = document.createElement('button'); b.textContent = label; b.title = title;
          b.style.cssText = 'font:11px system-ui;padding:3px 10px;border-radius:8px;border:0;background:#128c4a;color:#fff;cursor:pointer';
          b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); var j = activeJid(); if (!j) { toast('Open a chat first'); return; } fn(j); });
          return b;
        }
        grp.appendChild(hbtn('\uD83D\uDE0E Photo', 'View / download this chat\u2019s profile photo (no receipts)', function (j) { profilePicBlob(j).then(function (bl) { viewBlob(bl); }).catch(function (err) { toast('Profile photo: ' + err.message); }); }));
        grp.appendChild(hbtn('\uD83D\uDE0E', 'Per-chat WAS capture settings (retention, size, what to record)', function (j) { showChatOverride(j); }));
        header.insertBefore(grp, header.firstChild);
      }
    } catch (e) {}
    // Native status viewer: a "😎 Download" button in the pause/mute control bar, grabbing the current media (no receipt).
    try {
      var sbar = statusControlBar();
      if (sbar && !sbar.querySelector('[data-was-stdl]')) {
        var sdl = document.createElement('button'); sdl.setAttribute('data-was-stdl', '1');
        sdl.textContent = '\uD83D\uDE0E Download'; sdl.title = 'Download this status without a receipt';
        sdl.style.cssText = 'background:#128c4a;color:#fff;border:0;padding:4px 10px;border-radius:8px;cursor:pointer;font:12px system-ui;margin-right:6px;white-space:nowrap;flex:none';
        sdl.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); downloadCurrentStatus(); });
        sbar.insertBefore(sdl, sbar.firstChild);
      }
      if (sbar && !sbar.querySelector('[data-was-strules]')) {
        var srl = document.createElement('button'); srl.setAttribute('data-was-strules', '1');
        srl.textContent = '\uD83D\uDE0E \u2699'; srl.title = 'WAS capture / ignore rules for this contact\u2019s statuses';
        srl.style.cssText = 'background:#2a3942;color:#fff;border:0;padding:4px 10px;border-radius:8px;cursor:pointer;font:12px system-ui;margin-right:6px;white-space:nowrap;flex:none';
        srl.addEventListener('click', function (e) {
          e.stopPropagation(); e.preventDefault();
          currentStatusJid().then(function (j) {
            if (j) showChatOverride('status:' + j);
            else { toast('Couldn\u2019t tell whose status this is \u2014 pick the contact here'); showStatusPanel(); }
          });
        });
        var after = sbar.querySelector('[data-was-stdl]');
        sbar.insertBefore(srl, after ? after.nextSibling : sbar.firstChild);
      }
    } catch (e) {}
  }
  // Whose status is open in WhatsApp's viewer: match the viewer header's name against contacts that have statuses.
  function currentStatusJid() {
    var cs = statusContacts(); if (!cs.length) return Promise.resolve('');
    var bar = statusControlBar(), limit = bar ? bar.getBoundingClientRect().bottom + 80 : 200;
    var texts = {};
    [].forEach.call(document.querySelectorAll('[title], span[dir="auto"], div[dir="auto"]'), function (e) {
      if (isOurs(e)) return;
      var r = e.getBoundingClientRect(); if (!r.width || r.top > limit || r.bottom < 0) return;
      [e.getAttribute('title'), e.textContent].forEach(function (t) { t = String(t || '').replace(/[\u2066-\u2069\u200e\u200f]/g, '').trim(); if (t && t.length < 80) texts[t.toLowerCase()] = 1; });
    });
    return Promise.all(cs.map(function (c) { return resolveInfo(c.jid); })).then(function () {
      var hits = cs.filter(function (c) {
        var i = infoOf(c.jid);
        return [i.name, i.pushname, i.verifiedName, i.number && '+' + i.number, i.number].some(function (n) { return n && texts[String(n).toLowerCase()]; });
      });
      return hits.length === 1 ? hits[0].jid : '';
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
      var ownDeleted = /^you deleted this message/i.test((el.textContent || '').trim());
      if (/^(this message was deleted|you deleted this message)/i.test((el.textContent || '').trim()) || /this message was deleted/i.test(txt)) {
        if (!ownDeleted && !domSeen[domId + ':deleted']) { // "You deleted this message" is outgoing: skip
          domSeen[domId + ':deleted'] = 1;
          findRecord(domId).then(function (rec) {
            var rid = (rec && rec.id) || fullId(domId);
            if (rid && !isOwnId(rid)) recordRevoke({ refId: rid, type: 'dom-observed' });
          });
        }
        return;
      }
      var id = fullId(domId);
      if (!id || isOwnId(id)) return; // can't key it reliably yet, or outgoing - skip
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
  // These selectors are only meaningful inside a message node; count them there so chrome/navbar elements don't inflate the number.
  var INMSG_SEL = { 'message text': 1, 'msg-meta': 1, 'outgoing markers': 1, 'voice / audio': 1, 'media': 1, 'image-thumb': 1, 'view-once': 1, 'native play button': 1 };
  function selectorCounts() {
    var out = {};
    SCRIPT_SELECTORS.forEach(function (s) {
      try { out[s[0]] = [].filter.call(document.querySelectorAll(s[1]), function (n) { return !n.closest(OUR_SEL) && (!INMSG_SEL[s[0]] || n.closest('[data-id]')); }).length; } catch (e) { out[s[0]] = 'invalid selector'; }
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
        instances: { duplicates: instance.duplicates, duplicateVersions: instance.duplicateVersions.slice(), ignoredSecondWPP: instance.ignoredWPP },
        metaLoader: { __d: typeof window.__d, require: typeof window.require, guard: Object.assign({}, instance.loader), loaderType: (W && W.loader && W.loader.loaderType) || null },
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
        rules: { global: { retentionDays: config.global.retentionDays, maxMediaMB: config.global.maxMediaMB, captureOff: CATS.filter(function (k) { return config.global.capture[k] === false; }) },
          kinds: (function () { var o = {}; KINDS.forEach(function (k) { o[k] = layerSummary(config.kinds[k]) || 'follows global'; }); return o; })(),
          overrides: (function () { var o = { total: 0, ignored: 0, disabled: 0 }; KINDS.forEach(function (k) { o[k] = 0; }); Object.keys(config.overrides).forEach(function (key) { var v = config.overrides[key]; o.total++; o[jidKind(key)]++; if (v.ignored) o.ignored++; if (v.disabled) o.disabled++; }); return o; })() },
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
  // Accent buttons: clean styles with NO #2a3942 base, so the light-theme grey-bg rule can't override their colour.
  // One green everywhere (#128c4a) - the lighter "Copy diagnostics" green.
  var ACC = 'background:#128c4a;color:#fff;border:0;padding:3px 8px;border-radius:6px;cursor:pointer;font:11px system-ui';
  var ACC2 = ACC;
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
    var el = document.createElement('div'); el.id = 'wa-stealth-debug'; el.className = 'was-root';
    el.style.cssText = 'position:fixed;right:12px;top:12px;width:620px;height:460px;min-width:320px;min-height:180px;max-width:98vw;max-height:96vh;resize:both;overflow:hidden;z-index:2147483646;background:#111b21;color:#e9edef;font:12px system-ui;border-radius:10px;box-shadow:0 6px 30px rgba(0,0,0,.6);display:flex;flex-direction:column;border:1px solid #2a3942';
    el.innerHTML =
      '<div data-dbg="drag" style="cursor:move;padding:6px 8px;display:flex;gap:6px;align-items:center;background:#202c33;user-select:none;touch-action:none">' +
        '<b style="flex:1">\uD83D\uDE0E WAS debug v' + VERSION + '</b>' +
        '<button data-dbg="diag" style="' + ACC + '">Copy diagnostics</button>' +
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
    dbg.el.querySelectorAll('[data-tab]').forEach(function (b) { b.style.background = b.getAttribute('data-tab') === dbg.tab ? '#128c4a' : '#2a3942'; });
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
      '<button data-d="pick" style="' + ACC2 + '">Pick element</button>' +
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
      '<div style="display:flex;gap:6px;margin:6px 0;flex-wrap:wrap"><button data-j="run" style="' + ACC2 + '">Run</button>' +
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

  // Escape closes the top-most open WAS surface (one per press). Works whatever has focus, except inside the PDF
  // plugin, which swallows keys - its title-bar Close covers that.
  var MODAL_IDS = ['wa-stealth-confirm', 'wa-stealth-viewer', 'wa-stealth-player', 'wa-stealth-status', 'wa-stealth-settings', 'wa-stealth-chatovr', 'wa-stealth-kindovr', 'wa-stealth-msg', 'wa-stealth-debug', 'wa-stealth-panel'];
  function closeTopModal() {
    if (dbg.picking) { stopPicker(); return true; } // Esc cancels element-picking first
    var cands = MODAL_IDS.map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!cands.length) return false;
    cands.sort(function (a, b) {
      var za = +getComputedStyle(a).zIndex || 0, zb = +getComputedStyle(b).zIndex || 0;
      if (za !== zb) return za - zb;
      return (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
    });
    var top = cands[cands.length - 1];
    if (top.__close) top.__close();
    else if (top.id === 'wa-stealth-panel') showPanel();
    else if (top.id === 'wa-stealth-debug') setDebug(false);
    else top.remove();
    return true;
  }
  var escBound = false;
  function bindEsc() {
    if (escBound) return; escBound = true;
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (closeTopModal()) { e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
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

  // Import a history / cache export (any version). Merges into what is stored; never deletes. Skips outgoing records
  // (WAS keeps incoming only). Processes in batches so very large exports don't open thousands of transactions at once.
  function importHistory(fileOrData) {
    var read = (fileOrData && typeof fileOrData.text === 'function') ? fileOrData.text() : Promise.resolve(typeof fileOrData === 'string' ? fileOrData : JSON.stringify(fileOrData));
    return read.then(function (txt) {
      var data; try { data = JSON.parse(txt); } catch (e) { throw new Error('file is not valid JSON'); }
      if (data && data.app === 'wa-stealth-config') throw new Error('this is a config export - use Import config in Settings');
      if (!data || !Array.isArray(data.messages)) throw new Error('not a WAS history/cache export (no messages list)');
      var res = { added: 0, merged: 0, skippedOwn: 0, skippedBad: 0, mediaFailed: 0, events: 0 };
      var list = data.messages.filter(function (m) { if (m && typeof m.id === 'string' && m.id) return true; res.skippedBad++; return false; });
      function one(m) {
        var rec = Object.assign({}, m);
        if (rec.fromMe === true || isOwnId(rec.id)) { res.skippedOwn++; return Promise.resolve(); }
        var prep = rec.dataUrl ? dataURLToBlob(rec.dataUrl).then(function (b) { rec.blob = b; }, function () { res.mediaFailed++; }) : Promise.resolve();
        return prep.then(function () {
          delete rec.dataUrl;
          if (!Array.isArray(rec.versions)) rec.versions = [];
          fillFromId(rec);
          return withLock(rec.id, function () {
            return idb.get(rec.id).then(function (old) {
              if (!old) { res.added++; return idb.put(rec); }
              res.merged++;
              // merge: keep every distinct version, keep deletion/edit markers from either side
              var seen = {}, merged = [];
              (old.versions || []).concat(rec.versions).forEach(function (v) { if (!v) return; var k = v.kind + '|' + v.at + '|' + v.text; if (!seen[k]) { seen[k] = 1; merged.push(v); } });
              merged.sort(function (a, b) { return toMs(a.at) - toMs(b.at); });
              old.versions = merged;
              old.deletedAt = old.deletedAt || rec.deletedAt || null;
              old.editedAt = old.editedAt || rec.editedAt || null;
              ['chatId', 'author', 'pushname', 'waType', 'ts'].forEach(function (k) { if (!old[k] && rec[k]) old[k] = rec[k]; });
              if (!(old.blob instanceof Blob) && rec.blob instanceof Blob) old.blob = rec.blob;
              return idb.put(old);
            });
          });
        });
      }
      var chain = Promise.resolve();
      for (var i = 0; i < list.length; i += 50) (function (batch) { chain = chain.then(function () { return Promise.all(batch.map(one)); }); })(list.slice(i, i + 50));
      return chain.then(function () {
        return idb.events().then(function (existing) {
          var have = {}; (existing || []).forEach(function (e) { have[e.kind + '|' + e.id + '|' + e.at] = 1; });
          var add = (Array.isArray(data.events) ? data.events : []).filter(function (ev) { var k = ev && ev.kind + '|' + ev.id + '|' + ev.at; if (!ev || !ev.id || have[k]) return false; have[k] = 1; return true; });
          res.events = add.length;
          return Promise.all(add.map(function (ev) { var c = Object.assign({}, ev); delete c.eid; return idb.event(c); }));
        });
      }).then(function () {
        res.summary = res.added + ' added, ' + res.merged + ' merged' + (res.events ? ', ' + res.events + ' events' : '') +
          (res.skippedOwn ? ', ' + res.skippedOwn + ' outgoing skipped' : '') + (res.skippedBad ? ', ' + res.skippedBad + ' invalid skipped' : '') +
          (res.mediaFailed ? ', ' + res.mediaFailed + ' media could not be decoded' : '');
        log('imported:', res.summary);
        return res;
      });
    });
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
      var s = { version: VERSION, waJs: window.WPP && window.WPP.version, duplicates: instance.duplicates, on: state.on, wppReady: state.wppReady, internalHooks: waHookCount(), hooks: state.hooks.slice(), blocked: state.blocked, eventsBound: eventsBound, events: Object.assign({}, state.counts), db: DB_NAME };
      log('status', s);
      if (!s.internalHooks) logW('WARNING: WhatsApp receipt functions not hooked = do not trust stealth.');
      if (instance.duplicates) logW('WARNING: ' + (instance.duplicates + 1) + ' copies of WAS are installed. Remove the extra one in Tampermonkey.');
      return s;
    },
    history: function () { if (!panelEl) showPanel(); return idb.all(); },
    openChat: jumpToChat,
    openMessage: function (id) { return jumpToMsg({ id: id }); },
    exportHistory: function () {
      return Promise.all([idb.all(), idb.events()]).then(function (r) { return exportRecords(r[0] || [], r[1] || [], ''); });
    },
    importHistory: function (fileOrData) { return importHistory(fileOrData).then(function (r) { return r.added + r.merged; }); },
    download: function (messageId) { return downloadBlob(messageId).then(function (b) { saveBlob(b); return b; }); },
    play: function (messageId) { return downloadBlob(messageId).then(playBlob); },
    view: function (messageId) { return downloadBlob(messageId).then(viewBlob); },
    statuses: function () { showStatusPanel(); },
    settings: function () { showSettingsPanel(); },
    profilePic: function (jid) { return viewProfilePic(normJid(jid)); },
    downloadProfilePic: function (jid) { return downloadProfilePic(normJid(jid)); },
    config: function () { return JSON.parse(JSON.stringify(config)); },
    exportConfig: exportConfig,
    exportCache: exportCache,
    resetSettings: resetSettings,
    fullReset: fullReset,
    importConfig: importConfig,
    importHistoryDetailed: importHistory,
    prune: pruneRetention,
    _test: { recordMessage: recordMessage, recordEdit: recordEdit, recordRevoke: recordRevoke, idb: idb, domScan: domScan, decorate: decorate, renderHistory: renderHistory, installHooks: installHooks, parseId: parseId, fillFromId: fillFromId, resolveInfo: resolveInfo, recordLabels: recordLabels, runCode: runCode, showPanel: showPanel, inspectEl: inspectEl, renderDebugTab: renderDebugTab, dbg: dbg, uniqueSel: uniqueSel, genericSel: genericSel,
      captureAllowed: captureAllowed, effCfg: effCfg, recCfg: recCfg, msgCategory: msgCategory, normalizeConfig: normalizeConfig, setConfig: function (c) { config = normalizeConfig(c); }, getConfig: function () { return config; }, pruneRetention: pruneRetention, legacyBackfill: legacyBackfill, purgeOwnRecords: purgeOwnRecords, stripFakeEdits: stripFakeEdits, isOwnId: isOwnId, showSettingsPanel: showSettingsPanel, showStatusPanel: showStatusPanel, showMessageHistory: showMessageHistory, statusContacts: statusContacts, mimeToWaType: mimeToWaType, showChatOverride: showChatOverride, resetSettings: resetSettings, exportCache: exportCache }
  };

  // Pin the API: copies older than 6.8.8 have no duplicate check, but every version assigns window.waStealth, so a
  // later assignment means another copy is running. Keep ours and raise the duplicate warning.
  (function pinApi() {
    var api = window.waStealth;
    try {
      Object.defineProperty(window, 'waStealth', { configurable: true, enumerable: true, get: function () { return api; },
        set: function (v) {
          if (!v || v === api) return;
          var ver = (v && v.version) || '?';
          instance.duplicates++; instance.duplicateVersions.push(ver);
          var msg = 'WAS: another copy of this userscript (v' + ver + ') is also running next to v' + VERSION + '. Disable or delete it in Tampermonkey.';
          if (typeof instance.onDuplicate === 'function') instance.onDuplicate(msg); else logE(msg);
        } });
    } catch (e) {}
  })();
  loadLogs();
  loadConfig();
  applyTheme('light'); // user default = white; overridden below by the stored choice
  idb.getSetting('theme').then(function (r) { applyTheme((r && r.v) || 'light'); });
  idb.getSetting('debug').then(function (r) { state.debug = !!(r && r.v); if (state.debug) whenBody(showDebug); });
  setTimeout(runAutoSnippets, 30000); // fallback if wa-js never reports ready
  bindEsc();
  waitForWPP(); observe();
  setInterval(updateBadge, 5000);
  setInterval(function () { if (config) pruneRetention(); }, 3600000); // hourly retention/size sweep
  instance.onDuplicate = function (msg) { logE(msg); whenBody(function () { updateBadge(); waInfo(msg); }); };
  log('WAS - WhatsApp Stealth loaded v' + VERSION + ', stealth ON. waStealth.status() to verify. Badge on the left edge; click it for history.');
})();
