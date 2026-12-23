// ==UserScript==
// @name         WAS - WhatsApp Stealth
// @namespace    https://github.com/kaerez/unshort/wa-stealth.user.js
// @supportURL   https://github.com/kaerez/unshort/wa-stealth.user.js
// @version      6.21.1
// @updateURL    https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @downloadURL  https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth.user.js
// @description  WAS - WhatsApp Stealth
// @author       Erez Kalman
// @match        https://web.whatsapp.com/*
// @run-at       document-start
// @grant        none
// @require      https://raw.githubusercontent.com/kaerez/unshort/main/wppconnect-wa.js
// @require      https://raw.githubusercontent.com/kaerez/unshort/main/wa-stealth-tests.js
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
  var VERSION = '6.21.1';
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
  // wa-js 4.8.x builds link previews through third-party servers (<host>/v1/link-preview/...): every link you type is
  // loaded from them as an image to get around WhatsApp's page rules. WAS blocks those requests (and asks wa-js for an
  // empty server list): wa-js then drops the servers and falls back to WhatsApp's own preview fetcher, so your links
  // stay between you and WhatsApp.
  var lpLeak = { blocked: 0, hosts: {}, active: false, configCleared: false };
  (function blockLinkPreviewServers() {
    var RE = /^https?:\/\/[^/]+\/v1\/link-preview\//i;
    function hit(u) {
      try {
        u = String(u && u.url || u || ''); if (!RE.test(u)) return false;
        var h = u.split('/')[2] || '?';
        if (!/\.invalid(:\d+)?$/i.test(h)) { // .invalid = WAS's own tests, not counted
          lpLeak.blocked++; lpLeak.hosts[h] = (lpLeak.hosts[h] || 0) + 1;
          if (lpLeak.blocked <= 3) try { console.warn('[wa-stealth] blocked wa-js third-party link preview request to ' + h); } catch (e) {}
        }
        return true;
      } catch (e) { return false; }
    }
    lpLeak.test = hit;
    try { var cf = window.WPPConfig; if (cf && typeof cf === 'object') cf.linkPreviewApiServers = []; else window.WPPConfig = { linkPreviewApiServers: [] }; lpLeak.configCleared = true; } catch (e) {}
    try {
      var fail = function (img) { setTimeout(function () { try { img.dispatchEvent(new Event('error')); } catch (e) {} }, 0); };
      var d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      if (d && d.set) {
        var setSrc = function (v) { if (hit(v)) { fail(this); return; } return d.set.call(this, v); };
        setSrc.__waStealth = true;
        Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: d.enumerable, get: d.get, set: setSrc });
      }
      var sa = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (n, v) { if (this instanceof HTMLImageElement && String(n).toLowerCase() === 'src' && hit(v)) { fail(this); return; } return sa.apply(this, arguments); };
      var of = window.fetch;
      if (typeof of === 'function') window.fetch = function (input) { if (hit(input)) return Promise.reject(new TypeError('blocked by WAS: third-party link preview server')); return of.apply(this, arguments); };
      var xo = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (m, u) { if (hit(u)) throw new TypeError('blocked by WAS: third-party link preview server'); return xo.apply(this, arguments); };
      lpLeak.active = true;
    } catch (e) { lpLeak.error = String(e && e.message || e); }
  })();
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
  var MEDIA_TYPES = ['image', 'video', 'audio', 'ptt', 'ptv', 'document', 'sticker', 'gif'];
  var state = { on: true, hooks: [], hookRefs: [], blocked: 0, presenceBlocked: 0, testing: false, wppReady: false, badge: true, debug: false, theme: 'light', waMarkers: {}, counts: { new: 0, edit: 0, revoke: 0 }, stanzaSend: null, pendingRead: null, playedMod: null, lru: null, blobCache: null };
  var OUR_SEL = '#wa-stealth-panel, #wa-stealth-badge, #wa-stealth-confirm, #wa-stealth-viewer, #wa-stealth-player, #wa-stealth-debug, #wa-stealth-pick-hl, #wa-stealth-toast, #wa-stealth-status, #wa-stealth-settings, #wa-stealth-chatovr, #wa-stealth-kindovr, #wa-stealth-msg, #wa-stealth-menu, #wa-stealth-selbar, #wa-stealth-styled, [data-was-bar], [data-was-sty], #wa-stealth-card, [data-was-card], [data-was-hdr], [data-was-stdl], [data-was-strules]';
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
    L + ' [style*="rgb(123, 216, 143)"]{color:#1e7e34!important}',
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
    put: function (rec) { return tx('messages', 'readwrite', function (s) { return s.put(rec); }).then(function (r) { histNote(rec); mediaNote(rec); return r; }); },
    all: function () { return tx('messages', 'readonly', function (s) { return s.getAll(); }); },
    event: function (ev) { return tx('events', 'readwrite', function (s) { return s.add(ev); }); },
    events: function () { return tx('events', 'readonly', function (s) { return s.getAll(); }); },
    del: function (id) { return tx('messages', 'readwrite', function (s) { return s.delete(id); }).then(function (r) { histForget(id); delete mediaIdx[id]; return r; }); },
    clear: function () { return tx('messages', 'readwrite', function (s) { return s.clear(); }).then(function (r) { histIdx = {}; mediaIdx = {}; fhIdx = {}; scheduleDecorate(); return r; }); },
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
      var src = v.overrides[j], sk = src && typeof src === 'object' ? Object.keys(src) : [];
      if (sk.length && sk.every(function (k) { return k === 'hideDelivered'; })) return; // rule only held the removed 6.16 hide-delivered setting
      overrides[j] = cleanLayer(src);
    });
    // Pre-6.9 configs had Status / Channels as capture categories; they are chat kinds now.
    if (gcap.status === false && kinds.status.disabled == null) kinds.status.disabled = true;
    if (gcap.channel === false && kinds.channel.disabled == null) kinds.channel.disabled = true;
    var cap = defaultCapture(); CATS.forEach(function (k) { if (gcap[k] != null) cap[k] = !!gcap[k]; });
    var pr = v.presence || {};
    return {
      global: { retentionDays: Math.max(0, +g.retentionDays || 0), maxMediaMB: Math.max(0, +g.maxMediaMB || 0), capture: cap },
      kinds: kinds,
      overrides: overrides,
      // Presence: never announce "online" from Web (ghost) and hide typing / recording. Defaults on; both follow the stealth switch.
      presence: { ghost: pr.ghost !== false, hideTyping: pr.hideTyping !== false }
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
    var mk = mediaKeysOf(m); if (mk) snap.media = mk; // keys to fetch the media later (never for view-once)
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
        if (snap.media && !old.media) { old.media = snap.media; changed = true; }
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
        return idb.put(old).then(function () { return idb.event({ kind: 'delete', id: id, at: at, type: old.revokeType }); }).then(function () { if (old.media) rescueMedia(old); });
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
  // Retention (days) and media size caps. planPrune() only looks; pruneRetention() applies the plan.
  function planPrune() {
    return idb.all().then(function (all) {
      var now = Date.now(), plan = { records: [], blobs: [], freedBytes: 0, byKind: {} };
      (all || []).forEach(function (m) {
        fillFromId(m);
        var e = recCfg(m), k = recordKind(m) || 'unknown';
        if (e.retentionDays > 0) {
          var age = now - (recordSortKey(m) || toMs(m.seenAt));
          if (age > e.retentionDays * 86400000) {
            plan.records.push(m.id); plan.byKind[k] = (plan.byKind[k] || 0) + 1;
            if (m.blob instanceof Blob) plan.freedBytes += m.blob.size;
            return;
          }
        }
        if (m.blob instanceof Blob && e.maxMediaMB > 0 && m.blob.size > e.maxMediaMB * 1024 * 1024) { plan.blobs.push(m.id); plan.freedBytes += m.blob.size; }
      });
      return plan;
    });
  }
  function planText(plan) {
    var kinds = Object.keys(plan.byKind).map(function (k) { return (KIND_LABELS[k] || k) + ': ' + plan.byKind[k]; }).join(', ');
    return plan.records.length + ' entr' + (plan.records.length === 1 ? 'y' : 'ies') + ' past their retention' + (kinds ? ' (' + kinds + ')' : '') +
      '\n' + plan.blobs.length + ' stored attachment' + (plan.blobs.length === 1 ? '' : 's') + ' over the size cap (text kept, file dropped)' +
      '\nFrees about ' + fmtBytes(plan.freedBytes) + ' of stored media';
  }
  function pruneRetention(plan) {
    // Only a real plan is used; anything else (e.g. a value passed along a promise chain) means "plan it now".
    var given = plan && Array.isArray(plan.records) && Array.isArray(plan.blobs);
    return (given ? Promise.resolve(plan) : planPrune()).then(function (p) {
      var blobJobs = p.blobs.map(function (id) {
        return withLock(id, function () {
          return idb.get(id).then(function (rec) { if (!rec || !(rec.blob instanceof Blob)) return; var mb = recCfg(rec).maxMediaMB; if (mb > 0 && rec.blob.size > mb * 1024 * 1024) { rec.versions = (rec.versions || []).concat([{ text: 'blob dropped - over ' + mb + ' MB limit', at: nowISO(), kind: 'media-skipped' }]); rec.blob = null; return idb.put(rec); } });
        });
      });
      return Promise.all([Promise.all(p.records.map(function (id) { return idb.del(id); })), Promise.all(blobJobs)])
        .then(function () { return p.records.length ? idb.delEventsFor(p.records) : 0; })
        .then(function () {
          if (p.records.length || p.blobs.length) log('retention pruned', p.records.length, 'records,', p.blobs.length, 'oversize blobs');
          if (panelEl && (p.records.length || p.blobs.length)) renderHistory();
          return { deleted: p.records.length, blobsDropped: p.blobs.length, freedBytes: p.freedBytes };
        });
    });
  }
  // Manual "apply rules now": preview, confirm, prune, report.
  function pruneNowInteractive(intro) {
    return planPrune().then(function (plan) {
      if (!plan.records.length && !plan.blobs.length) { waInfo((intro ? intro + '\n\n' : '') + 'Nothing to prune: every stored entry is within your retention and size rules.'); return null; }
      return new Promise(function (res) {
        waConfirm((intro ? intro + '\n\n' : '') + 'Apply retention and size rules now?\n\n' + planText(plan) + '\n\nThis cannot be undone. Export first if you want a copy.', function () {
          pruneRetention(plan).then(function (r) { toast('Pruned ' + r.deleted + ' entries, dropped ' + r.blobsDropped + ' attachments'); res(r); });
        });
      });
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
  // Any read / played receipt that travels through it is caught at the stanza level instead (Layer 3).
  var HOOK_NAMES = ['sendSeen', 'markSeen', 'markChatRead', 'markIsRead', 'markMessageAsRead', 'sendPlayedReceipt', 'markPlayed'];
  // WhatsApp's own internal modules (not wa-js's wrappers) that send read / seen / played / status-view receipts.
  // Each is identified by sibling exports so an unrelated module that happens to share a name is never touched.
  // The tests mirror the conditions wa-js 4.x itself uses to locate these modules (markUnread+sendSeen,
  // markChatRead+markStatusRead+sendAddOnReadReceipts, markPlayed+canMarkPlayed); older marker names are kept as fallbacks.
  // wa-js resolves its own exports by reading these module properties live, so hooking here also covers WPP.chat.markIsRead etc.
  function isFn(m, k) { try { return typeof m[k] === 'function'; } catch (e) { return false; } }
  function hasKey(m, k) { try { return k in m; } catch (e) { return false; } }
  // Receipt targets block while stealth is on. Presence targets (prefix PRES.) block only when their own setting is on too.
  function presenceGate(k) { return function () { return state.on && !!(config.presence && config.presence[k]); }; }
  var WA_TARGETS = [
    { id: 'chatRead', test: function (m) { return isFn(m, 'markChatRead') && (isFn(m, 'markStatusRead') || isFn(m, 'sendAddOnReadReceipts') || hasKey(m, 'prepareChatReadReceiptOrigins')); },
      fns: ['markChatRead', 'markEditedMsgsRead', 'markStatusRead', 'sendAddOnReadReceipts'] },
    { id: 'seen', test: function (m) { return isFn(m, 'sendSeen') && (isFn(m, 'markUnread') || hasKey(m, 'markUnseen')); },
      fns: ['sendSeen', 'sendSeenDebounced', 'markSeen'] },
    { id: 'played', test: function (m) { return isFn(m, 'markPlayed') && hasKey(m, 'canMarkPlayed'); },
      fns: ['markPlayed'], tap: function (m) { state.playedMod = m; } },
    // WhatsApp's Stream model announces "online" (markAvailable). Same condition wa-js uses (module exporting Stream).
    { id: 'online', presence: true, test: function (m) { return !!m.Stream && isFn(m.Stream, 'markAvailable') && isFn(m.Stream, 'markUnavailable'); },
      obj: function (m) { return m.Stream; }, fns: ['markAvailable'], gate: presenceGate('ghost') },
    // ChatPresence: "typing..." and "recording audio..." indicators (wa-js finds it by markComposing).
    { id: 'typing', presence: true, test: function (m) { return isFn(m, 'markComposing') && isFn(m, 'markRecording') && isFn(m, 'markPaused'); },
      fns: ['markComposing', 'markRecording'], gate: presenceGate('hideTyping') },
    // Receipt stanza filter (delivered / read / played), see Layer 3. Same condition wa-js uses for this module.
    { id: 'stanza', extra: true, test: function (m) { return isFn(m, 'encodeStanza') && isFn(m, 'decodeStanza'); }, tap: function (m) { hookStanzaEncoder(m); } },
    // Not hooked, only kept: the stanza sender (Mark read / played) and WhatsApp's list of pending read receipts.
    { id: 'stanzaSend', extra: true, optional: true, test: function (m) { return isFn(m, 'deprecatedSendStanzaAndReturnAck'); }, tap: function (m) { state.stanzaSend = m; } },
    { id: 'pendingRead', extra: true, optional: true, test: function (m) { return isFn(m, 'queryPendingReadReceiptMsgRows'); }, tap: function (m) { state.pendingRead = m; } },
    // Read-only taps on WhatsApp's media caches: what WhatsApp downloads is copied into history.
    { id: 'mediaLru', extra: true, optional: true, test: function (m) { var o = safeProp(m, 'LruMediaStore'); return !!o && isFn(o, 'get') && isFn(o, 'put') && isFn(o, 'del'); },
      tap: function (m) { state.lru = m.LruMediaStore; hookTap(m.LruMediaStore, 'put', 'TAP.lru', onWaMediaPutLive); } },
    { id: 'mediaCache', extra: true, optional: true, test: function (m) { var o = safeProp(m, 'InMemoryMediaBlobCache') || safeProp(m, 'MediaBlobCache'); return !!o && typeof o === 'object' && isFn(o, 'put') && isFn(o, 'get') && isFn(o, 'has'); },
      tap: function (m) { var o = safeProp(m, 'InMemoryMediaBlobCache') || safeProp(m, 'MediaBlobCache'); state.blobCache = o; hookTap(o, 'put', 'TAP.blobcache', onWaMediaPutLive); } }
  ];
  function safeProp(m, k) { try { return m[k]; } catch (e) { return undefined; } }
  var RECEIPT_TARGETS = WA_TARGETS.filter(function (t) { return !t.presence && !t.extra; });
  var waScanned = false, waScanCount = 0, WA_SCAN_MAX = 10;
  function waTargetsMissing() { return WA_TARGETS.some(function (t) { return !t.optional && !state.waMarkers[t.id]; }); }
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
        var obj = t.obj ? t.obj(m) : m;
        (t.fns || []).forEach(function (n) { hookFn(obj, n, (t.presence ? 'PRES.' : 'WA.') + t.id, t.gate); });
        if (t.tap) { try { t.tap(m); } catch (e) { logE('module tap failed', t.id, e); } }
      });
    });
    waScanned = true;
    var hit = RECEIPT_TARGETS.filter(function (t) { return state.waMarkers[t.id] > 0; }).length;
    if (hit < RECEIPT_TARGETS.length) logW('WARNING: only ' + hit + '/' + RECEIPT_TARGETS.length + ' internal WhatsApp receipt modules found (scan ' + waScanCount + '/' + WA_SCAN_MAX + ')', state.waMarkers);
    var presMissing = WA_TARGETS.filter(function (t) { return t.presence && !state.waMarkers[t.id]; }).map(function (t) { return t.id; });
    var extraMissing = WA_TARGETS.filter(function (t) { return t.extra && !state.waMarkers[t.id]; }).map(function (t) { return t.id; });
    if (extraMissing.length) logW('optional WhatsApp modules not found: ' + extraMissing.join(', ') + (extraMissing.indexOf('stanza') > -1 ? ' (receipt filter / delivered control inactive)' : ''));
    if (presMissing.length) logW('presence modules not found: ' + presMissing.join(', ') + ' (ghost / hide typing may not work)');
    applyPresence();
  }
  function waHookCount() { return state.hooks.filter(function (h) { return h.indexOf('WA.') === 0; }).length; }
  function presHookCount() { return state.hooks.filter(function (h) { return h.indexOf('PRES.') === 0; }).length; }
  // When ghost is active, drop any "online" state WhatsApp Web already announced (markUnavailable itself is never blocked).
  function applyPresence() {
    if (!(state.on && config.presence && config.presence.ghost)) return;
    try { var ref = state.hookRefs.filter(function (h) { return h.path === 'PRES.online'; })[0]; if (ref && typeof ref.obj.markUnavailable === 'function') ref.obj.markUnavailable(); } catch (e) { logW('markUnavailable failed', e); }
  }
  function hookFn(obj, name, path, gate) {
    try {
      if (!obj || (typeof obj !== 'object' && typeof obj !== 'function')) return;
      // `in` first: reading an absent name on a wa-js namespace runs its lazy module search (and logs "not found").
      if (!(name in obj)) return;
      if (typeof obj[name] !== 'function' || obj[name].__waStealth) return;
      var orig = obj[name], isPres = path.indexOf('PRES.') === 0;
      var block = gate || function () { return state.on; };
      var wrapped = function () {
        if (block() && (isPres || !(hookAllowUntil > Date.now())) && (isPres || !isSelfTarget(arguments[0]))) {
          if (isPres) { state.presenceBlocked++; if (state.presenceBlocked < 20 || state.presenceBlocked % 50 === 0) log('presence blocked', path + '.' + name, '(#' + state.presenceBlocked + ')'); }
          else { state.blocked++; log('blocked', path + '.' + name); }
          return Promise.resolve({ unreadCount: 0, wid: arguments[0] });
        }
        return orig.apply(this, arguments);
      };
      wrapped.__waStealth = true;
      try { obj[name] = wrapped; } catch (e) {}
      if (obj[name] !== wrapped) { try { Object.defineProperty(obj, name, { value: wrapped, writable: true, configurable: true, enumerable: true }); } catch (e) {} }
      if (obj[name] !== wrapped) { logW('hook not writable', path + '.' + name); return; }
      if (state.hooks.indexOf(path + '.' + name) < 0) { state.hooks.push(path + '.' + name); state.hookRefs.push({ obj: obj, name: name, path: path }); }
    } catch (e) { logE('hook failed', path, name, e); }
  }
  var eventsBound = false;
  function bindEvents() {
    if (eventsBound || !window.WPP || typeof window.WPP.on !== 'function') return;
    eventsBound = true;
    try {
      window.WPP.on('chat.new_message', function (m) { liveEvent('new', m); });
      window.WPP.on('chat.msg_edited', function (ev) { liveEvent('edit', ev); });
      window.WPP.on('chat.msg_revoke', function (ev) { liveEvent('revoke', ev); });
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

  // ---------- Layer 3: receipt stanzas (delivered / read / played) ----------
  // Every stanza WhatsApp Web sends goes through its encoder (encodeStanza). WAS looks only at <receipt> nodes:
  //  - read / played while stealth is on -> sent as type="inactive" instead. A safety net under the function hooks above,
  //    for any path that sends a receipt without going through them.
  //  - delivered, where the rules say hide (global / chat kind / chat) -> type="inactive". WhatsApp Web sends that type itself
  //    when it is in the background: the server counts the message as received (so it is not resent), but the sender's app
  //    shows no double tick. Your phone and other linked devices still send their own delivery receipts.
  // A copy of each real delivery receipt is kept in memory as a template, so Mark read / played can send the exact receipt later.
  var rcpt = { seen: 0, byType: {}, rewritten: { read: 0, played: 0, delivery: 0 }, sentOwn: 0, ownFailed: 0, lastError: '', selfPassed: 0 };
  // Your own chat ("Message yourself"): receipts there only reach your own devices, so stealth never touches it.
  // Both forms of your id count (phone number and LID); cached for a minute.
  var meCache = { at: 0, ids: [] };
  function meIds() {
    if (meCache.ids.length && Date.now() - meCache.at < 60000) return meCache.ids;
    var out = [], W = window.WPP;
    try { if (W && W.conn && typeof W.conn.getMyUserId === 'function') { var a = waJid(serialize(W.conn.getMyUserId())); if (a) out.push(a); } } catch (e) {}
    try { if (W && W.conn && typeof W.conn.getMyUserLid === 'function') { var b = waJid(serialize(W.conn.getMyUserLid())); if (b && out.indexOf(b) < 0) out.push(b); } } catch (e) {}
    if (out.length) meCache = { at: Date.now(), ids: out };
    return out;
  }
  function isMeJid(j) { j = waJid(j); return !!j && meIds().indexOf(j) > -1; }
  // The chat a hooked WhatsApp call is about: a chat, a message, a message key, a wid or an id string.
  function targetChatId(x) {
    try {
      if (Array.isArray(x)) x = x[0];
      if (!x) return '';
      if (typeof x === 'string') { var p = x.indexOf('_') > -1 ? parseId(x) : null; return p && p.chat ? p.chat : x; }
      if (x.id && x.id.remote) return serialize(x.id.remote);
      if (x.remote) return serialize(x.remote);
      if (x.id) return serialize(x.id);
      return serialize(x);
    } catch (e) { return ''; }
  }
  function isSelfTarget(x) { var c = targetChatId(x); return !!c && isMeJid(c); }
  // Every outbound stanza, tallied by <tag>[:type]. `sends` counts content messages / call offers (things a contact receives),
  // so you can confirm nothing leaves while you're idle. `recent` keeps the last few for forensics.
  var outbound = { total: 0, byTag: {}, sends: 0, recent: [] };
  function noteOutbound(node, mine) {
    try {
      var tag = node.tag, ty = attrStr(node.attrs && node.attrs.type);
      outbound.total++;
      var key = tag + (ty ? ':' + ty : '');
      outbound.byTag[key] = (outbound.byTag[key] || 0) + 1;
      if (tag === 'message' || tag === 'call') { // a real content send (to a contact / group)
        outbound.sends++;
        outbound.recent.push({ tag: tag, type: ty || '', to: waJid(attrStr(node.attrs.to)), id: attrStr(node.attrs.id), was: !!mine, at: nowISO() });
        if (outbound.recent.length > 50) outbound.recent.shift();
      }
    } catch (e) {}
  }
  var rcptTpl = {}, rcptTplOrder = [], RCPT_TPL_MAX = 4000;   // message hash -> { node, rec, at }
  var rcptState = {};                                          // message hash -> { held, d, r, p } (d/r/p = delivered/read/played sent)
  var rcptAllowUntil = {};                                     // chat key -> ms: our own Mark read / played calls pass the filters
  var ownNodes = typeof WeakSet === 'function' ? new WeakSet() : null;
  var hookAllowUntil = 0;                                      // function hooks pass while WAS itself marks something read / played
  function attrStr(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number') return String(v);
    var s = serialize(v); if (s) return s;
    try { if (v.user && v.server) return v.user + '@' + v.server; } catch (e) {}
    return '';
  }
  // Protocol jids (user:device@s.whatsapp.net) -> WhatsApp Web style (user@c.us), the form rules and records use.
  function waJid(s) {
    s = String(s || ''); if (!s) return '';
    var at = s.indexOf('@'); if (at < 0) return s;
    var user = s.slice(0, at).split(':')[0], server = s.slice(at + 1);
    if (server === 's.whatsapp.net') server = 'c.us';
    return user + '@' + server;
  }
  function rcptRec(a) {
    var to = waJid(attrStr(a.to)), part = waJid(attrStr(a.participant));
    if (to === STATUS_JID) return { chatId: STATUS_JID, author: part };
    return { chatId: to, author: part || to };
  }
  function rcptChatKey(rec) { return rec.chatId === STATUS_JID ? 'status:' + rec.author : rec.chatId; }
  function rcptIds(node) {
    var ids = [], a = node.attrs || {}, first = attrStr(a.id);
    if (first) ids.push(first);
    try {
      (Array.isArray(node.content) ? node.content : []).forEach(function (c) {
        if (c && c.tag === 'list' && Array.isArray(c.content)) c.content.forEach(function (it) { var i = it && it.attrs && attrStr(it.attrs.id); if (i && ids.indexOf(i) < 0) ids.push(i); });
      });
    } catch (e) {}
    return ids;
  }
  // Pure decision, also used by the self-test: 'pass' or 'inactive'.
  function receiptDecision(type, ctx) {
    if (!ctx.on || ctx.allowed) return 'pass';
    if (type === 'read' || type === 'played') return 'inactive';
    return 'pass'; // delivered always goes through: hiding it is pointless (your phone sends it anyway)
  }
  function sameAttrs(x, y) { try { var kx = Object.keys(x || {}), ky = Object.keys(y || {}); return kx.length === ky.length && kx.every(function (k) { return x[k] === y[k]; }); } catch (e) { return false; } }
  // A copy of a WapNode with new attrs (and optionally new content), keeping WhatsApp's own node class.
  function nodeWith(node, attrs, content) {
    var c = arguments.length > 2 ? content : node.content;
    try { var C = node.constructor; if (typeof C === 'function' && C !== Object) { var n = new C(node.tag, attrs, c); if (n && n.tag === node.tag && sameAttrs(n.attrs, attrs)) return n; } } catch (e) {}
    try { var o = Object.create(Object.getPrototypeOf(node)); Object.keys(node).forEach(function (k) { o[k] = node[k]; }); o.attrs = attrs; o.content = c; if (o.tag === node.tag && o.attrs === attrs) return o; } catch (e) {}
    return { tag: node.tag, attrs: attrs, content: c };
  }
  function rsGet(h) { return rcptState[h] || (rcptState[h] = {}); }
  function rememberTpl(id, node, rec) {
    if (!rcptTpl[id]) { rcptTplOrder.push(id); if (rcptTplOrder.length > RCPT_TPL_MAX) { var old = rcptTplOrder.shift(); delete rcptTpl[old]; } }
    rcptTpl[id] = { node: node, rec: rec, at: Date.now() };
  }
  function markSent(id, type) {
    var s = rsGet(id);
    if (type === 'read') s.r = 1; else if (type === 'played') { s.p = 1; s.r = 1; }
    saveRcptSentSoon();
  }
  function rcptAllowed(rec) { return (rcptAllowUntil[rcptChatKey(rec)] || 0) > Date.now(); }
  function onStanza(node) {
    if (!node || !node.attrs || typeof node.attrs !== 'object' || typeof node.tag !== 'string') return node;
    noteOutbound(node, ownNodes && ownNodes.has(node));
    if (node.tag !== 'receipt') return node;
    if (ownNodes && ownNodes.has(node)) return node;
    var a = node.attrs, type = attrStr(a.type), tk = type || 'delivery', rec = rcptRec(a), ids = rcptIds(node);
    rcpt.seen++; rcpt.byType[tk] = (rcpt.byType[tk] || 0) + 1;
    if (type && type !== 'read' && type !== 'played') return node; // inactive, read-self, played-self, sender, retry...
    if (!type) { ids.forEach(function (id) { rememberTpl(id, node, rec); }); return node; } // delivered always sent, kept only as a template for Mark read / played
    if (isMeJid(attrStr(a.to)) && !attrStr(a.participant)) { rcpt.selfPassed++; ids.forEach(function (id) { markSent(id, type); }); return node; } // your own chat: only your devices see it
    var d = receiptDecision(type, { on: state.on, allowed: rcptAllowed(rec) });
    if (d === 'pass') { ids.forEach(function (id) { markSent(id, type); }); return node; }
    var na = Object.assign({}, a); na.type = 'inactive';
    rcpt.rewritten[tk]++;
    var n = rcpt.rewritten[tk]; if (n < 20 || n % 50 === 0) log('blocked ' + type + ' receipt \u2192 inactive', rcptChatKey(rec), ids.length + ' msg' + (ids.length > 1 ? 's' : ''), '(#' + n + ')');
    return nodeWith(node, na);
  }
  function setFn(obj, name, wrapped) {
    try { obj[name] = wrapped; } catch (e) {}
    if (obj[name] !== wrapped) { try { Object.defineProperty(obj, name, { value: wrapped, writable: true, configurable: true, enumerable: true }); } catch (e) {} }
    return obj[name] === wrapped;
  }
  function noteHook(obj, name, path) { if (state.hooks.indexOf(path + '.' + name) < 0) { state.hooks.push(path + '.' + name); state.hookRefs.push({ obj: obj, name: name, path: path }); } }
  function hookStanzaEncoder(m) {
    var name = 'encodeStanza';
    if (!isFn(m, name) || m[name].__waStealth) return;
    var orig = m[name];
    var w = function (node) {
      var n2 = node;
      try { n2 = onStanza(node); } catch (e) {
        logE('receipt filter error', e); n2 = node;
        // Fail closed: a read / played receipt never leaves unchanged because of a WAS error while stealth is on.
        try { var ty = node && node.tag === 'receipt' && node.attrs && attrStr(node.attrs.type); if (state.on && (ty === 'read' || ty === 'played')) n2 = nodeWith(node, Object.assign({}, node.attrs, { type: 'inactive' })); } catch (e2) {}
      }
      if (n2 === node) return orig.apply(this, arguments);
      var args = [].slice.call(arguments); args[0] = n2; return orig.apply(this, args);
    };
    w.__waStealth = true;
    if (setFn(m, name, w)) noteHook(m, name, 'RCPT.stanza'); else logW('receipt filter not writable');
  }
  // Read-only taps: WhatsApp's own function runs unchanged, WAS looks at what it was given afterwards.
  function hookTap(obj, name, path, after) {
    try {
      if (!obj || !isFn(obj, name) || obj[name].__waStealth) return;
      var orig = obj[name];
      var w = function () { var r = orig.apply(this, arguments); try { after(arguments, r); } catch (e) { logE('tap error', path, e); } return r; };
      w.__waStealth = true;
      if (setFn(obj, name, w)) noteHook(obj, name, path);
    } catch (e) { logE('tap failed', path, e); }
  }
  function rcptFilterActive() { return state.hooks.indexOf('RCPT.stanza.encodeStanza') > -1; }

  // ----- Sending receipts WAS chooses to send (Mark read / played) -----
  function withTimeout(p, ms, what) { return Promise.race([Promise.resolve(p), new Promise(function (res) { setTimeout(function () { res({ timeout: what || true }); }, ms); })]); }
  // WhatsApp does not ack receipts through this call, so WAS never waits for one: the receipt is on the wire once the
  // call returns. State is updated at once (the \u2713 hides immediately, no second click, no duplicate receipt) and
  // rolled back if the send fails, even late.
  var ownInFlight = {};
  function sendOwnReceipt(id, type) {
    var tpl = rcptTpl[id], S = state.stanzaSend, key = id + '|' + (type || 'delivery');
    if (!tpl) return Promise.reject(new Error('no receipt on hand for this message'));
    if (!S || !isFn(S, 'deprecatedSendStanzaAndReturnAck')) return Promise.reject(new Error('WhatsApp\u2019s stanza sender was not found in this build'));
    if (ownInFlight[key]) return ownInFlight[key]; // double click / overlapping bulk action: one receipt only
    var a = Object.assign({}, tpl.node.attrs); delete a.type; a.id = id;
    if (type) { a.type = type; a.t = String(Math.floor(Date.now() / 1000)); }
    var n = nodeWith(tpl.node, a, null);
    if (ownNodes) ownNodes.add(n);
    var prev = Object.assign({}, rcptState[id] || {}), failed = false;
    markSent(id, type); scheduleDecorate();
    var rollback = function (e) {
      if (failed) return; failed = true;
      rcptState[id] = prev; saveRcptSentSoon(); scheduleDecorate();
      rcpt.ownFailed++; rcpt.lastError = String(e && e.message || e); logW('receipt send failed, state restored', id, rcpt.lastError);
    };
    var sendP = Promise.resolve().then(function () { return S.deprecatedSendStanzaAndReturnAck(n); });
    sendP.then(null, rollback); // also catches a late failure
    var out = withTimeout(sendP, 1500, 'dispatched').then(function (r) {
      rcpt.sentOwn++;
      log('sent ' + (type || 'delivered') + ' receipt', rcptChatKey(tpl.rec), id, r && r.timeout ? '(dispatched)' : '(acked)');
      return r;
    }, function (e) { rollback(e); throw e; });
    ownInFlight[key] = out;
    var clear = function () { delete ownInFlight[key]; };
    out.then(clear, clear);
    return out;
  }
  // No receipt on hand (message arrived before WAS was watching): let WhatsApp itself mark the chat read up to this message.
  function allowWhile(key, fn) {
    rcptAllowUntil[key] = Date.now() + 8000; hookAllowUntil = Date.now() + 8000; // safety cap if WhatsApp's call hangs
    var close = function () { hookAllowUntil = 0; rcptAllowUntil[key] = Date.now() + 1500; }; // short grace for the stanza encoded right after
    return Promise.resolve().then(fn).then(function (r) { close(); return r; }, function (e) { close(); throw e; });
  }
  function waMarkReadUpTo(full) {
    var W = window.WPP, p = parseId(full) || {};
    if (!W || !W.chat || typeof W.chat.markMessageAsRead !== 'function') return Promise.reject(new Error('WhatsApp\u2019s mark-read function is unavailable'));
    return allowWhile(p.chat, function () { return W.chat.markMessageAsRead(full); }).then(function (r) { var c = pendingRows[p.chat]; if (c) c.at = 0; return r; });
  }
  function waMarkPlayed(full) {
    var W = window.WPP, p = parseId(full) || {};
    if (!W || !W.chat || typeof W.chat.markPlayed !== 'function') return Promise.reject(new Error('WhatsApp\u2019s mark-played function is unavailable'));
    var h = bareId(full), prev = Object.assign({}, rcptState[h] || {});
    markSent(h, 'played'); scheduleDecorate();
    return allowWhile(p.chat, function () { return W.chat.markPlayed(full); }).then(null, function (e) { rcptState[h] = prev; saveRcptSentSoon(); scheduleDecorate(); throw e; });
  }
  // Read state from WhatsApp itself: messages whose read receipt is still pending (cached per chat for a few seconds).
  var pendingRows = {};
  function refreshPending(chat) {
    var P = state.pendingRead; if (!P || !chat) return;
    var c = pendingRows[chat] || (pendingRows[chat] = { at: 0, ids: null, busy: false });
    if (c.busy || Date.now() - c.at < 4000) return;
    c.busy = true;
    Promise.resolve().then(function () { return P.queryPendingReadReceiptMsgRows(chat); }).then(function (rows) {
      var ids = {}; (rows || []).forEach(function (r) { var i = serialize(r && r.id); if (i) ids[i] = 1; });
      var changed = JSON.stringify(Object.keys(ids).sort()) !== JSON.stringify(Object.keys(c.ids || {}).sort());
      c.ids = ids; c.at = Date.now(); c.busy = false;
      if (changed) scheduleDecorate();
    }, function () { c.busy = false; c.at = Date.now(); });
  }
  function readPending(chat, full) {
    if (!state.pendingRead) return null; // unknown in this build
    refreshPending(chat);
    var c = pendingRows[chat];
    return c && c.ids ? !!c.ids[full] : false;
  }
  function canPlayMark(m) {
    try { var P = state.playedMod; if (P && isFn(P, 'canMarkPlayed')) return !!P.canMarkPlayed(m); } catch (e) {}
    return true;
  }
  // Which receipts WAS can still send for this message: read, played.
  function rcptAvail(domId) {
    var full = fullId(domId); if (!full || isOwnId(full)) return null;
    var m = msgModel(domId); if (m && m.id && m.id.fromMe) return null;
    var chat = (parseId(full) || {}).chat; if (!chat || jidKind(chat) === 'channel' || chat === STATUS_JID) return null;
    var h = bareId(full), s = rcptState[h] || {};
    var pend = readPending(chat, full);
    return {
      full: full, hash: h, chat: chat, model: m,
      read: !s.r && (pend === null ? true : pend),
      played: !!(m && PLAYED_TYPES[m.type]) && !s.p && canPlayMark(m)
    };
  }
  // Bulk actions. Each takes availability objects and acts only on those that still need the receipt.
  function bulkRead(list) {
    var todo = list.filter(function (x) { return x && x.read; }), ok = 0, fail = [], viaWa = {};
    return todo.reduce(function (p, x) {
      return p.then(function () {
        if (rcptTpl[x.hash]) return sendOwnReceipt(x.hash, 'read').then(function () { ok++; }, function (e) { fail.push(e.message); });
        var cur = viaWa[x.chat]; if (!cur || (x.model && cur.model && (x.model.t || 0) > (cur.model.t || 0))) viaWa[x.chat] = x;
      });
    }, Promise.resolve()).then(function () {
      // Without a receipt on hand, WhatsApp marks the chat read up to the newest selected message.
      return Object.keys(viaWa).reduce(function (p, chat) {
        var x = viaWa[chat];
        return p.then(function () {
          var mine = todo.filter(function (y) { return y.chat === chat && !rcptTpl[y.hash]; });
          var prevs = mine.map(function (y) { return [y.hash, Object.assign({}, rcptState[y.hash] || {})]; });
          mine.forEach(function (y) { markSent(y.hash, 'read'); }); scheduleDecorate();
          return waMarkReadUpTo(x.full).then(function () { ok += mine.length; }, function (e) { prevs.forEach(function (pv) { rcptState[pv[0]] = pv[1]; }); saveRcptSentSoon(); scheduleDecorate(); fail.push(e.message); });
        });
      }, Promise.resolve());
    }).then(function () { scheduleDecorate(); return { ok: ok, fail: fail, total: todo.length, upTo: Object.keys(viaWa).length }; });
  }
  function bulkPlayed(list) {
    var todo = list.filter(function (x) { return x && x.played; }), ok = 0, fail = [];
    return todo.reduce(function (p, x) {
      return p.then(function () {
        var go = rcptTpl[x.hash] ? sendOwnReceipt(x.hash, 'played') : waMarkPlayed(x.full);
        return go.then(function () { ok++; }, function (e) { fail.push(e.message); });
      });
    }, Promise.resolve()).then(function () { scheduleDecorate(); return { ok: ok, fail: fail, total: todo.length }; });
  }
  function bulkReport(what, r) {
    var t = what + ': ' + r.ok + ' of ' + r.total + ' done';
    if (r.upTo) t += ' (WhatsApp marked ' + r.upTo + ' chat' + (r.upTo > 1 ? 's' : '') + ' read up to the newest selected message)';
    if (r.fail.length) { waInfo(t + '.\n\nFailed: ' + r.fail.slice(0, 3).join('; ')); } else toast(t);
  }
  function receiptMenu(anchor, av) {
    var items = [];
    var oops = function (e) { waInfo('Receipt failed: ' + (e && e.message || e)); };
    if (av.read) items.push(['r', rcptTpl[av.hash] ? 'Mark read' : 'Mark read (WhatsApp marks the chat read up to here)', function () { bulkRead([av]).then(function (r) { bulkReport('Read', r); }, oops); }]);
    if (av.played) items.push(['p', 'Mark played', function () { bulkPlayed([av]).then(function (r) { bulkReport('Played', r); }, oops); }]);
    if (!items.length) { toast('Nothing left to send for this message'); return; }
    popMenu(anchor, 'Send receipt for this message', items);
  }
  // Remember which receipts WAS sent (read / played) across reloads, so buttons stay hidden for them.
  var rcptSaveTimer = null;
  function saveRcptSentSoon() {
    clearTimeout(rcptSaveTimer);
    rcptSaveTimer = setTimeout(function () {
      if (state.testing) return;
      var out = {}, keys = Object.keys(rcptState).filter(function (h) { var s = rcptState[h]; return s.r || s.p; }).slice(-3000);
      keys.forEach(function (h) { var s = rcptState[h]; out[h] = (s.r ? 'r' : '') + (s.p ? 'p' : ''); });
      idb.putSetting('rcptSent', out);
    }, 1500);
  }
  function loadRcptSent() {
    return idb.getSetting('rcptSent').then(function (r) {
      var v = (r && r.v) || {};
      Object.keys(v).forEach(function (h) { var s = rsGet(h), f = String(v[h]); if (f.indexOf('r') > -1) s.r = 1; if (f.indexOf('p') > -1) s.p = 1; });
    });
  }

  // ----- Messages selected with WhatsApp's own "Select messages" -----
  var SEL_CHECKED = 'input[type="checkbox"]:checked, [role="checkbox"][aria-checked="true"], [data-icon="checkbox-checked"], [data-icon="checkbox-round-checked"], [data-testid="visual-checkbox-checked"]';
  function isSelectedMsg(node) {
    if (node.getAttribute('aria-selected') === 'true') return true;
    var row = node.closest('[role="row"], [role="listitem"]');
    if (!row || row.querySelectorAll('[data-id]').length > 1 + node.querySelectorAll('[data-id]').length) row = node;
    if (row !== node && row.getAttribute('aria-selected') === 'true') return true;
    // WhatsApp's select-mode checkbox sits beside the bubble; checkboxes INSIDE a bubble (poll options) never count.
    return [].some.call(row.querySelectorAll(SEL_CHECKED), function (c) { return !isOurs(c) && !c.closest('[data-was]') && !c.closest('.message-in, .message-out, [data-testid="msg-container"]'); });
  }
  function selectedMsgNodes() {
    return [].filter.call(document.querySelectorAll('[data-id]'), function (node) {
      if (isOurs(node) || (node.parentElement && node.parentElement.closest('[data-id]'))) return false;
      var id = node.getAttribute('data-id'); if (!id || /\s/.test(id)) return false;
      return isSelectedMsg(node);
    });
  }
  function updateSelBar() {
    var bar = document.getElementById('wa-stealth-selbar');
    var nodes = state.on && prefs.chatButtons.receipts !== false ? selectedMsgNodes() : [];
    if (!nodes.length) { if (bar) bar.remove(); return; }
    var av = nodes.map(function (n) { return rcptAvail(n.getAttribute('data-id')); }).filter(Boolean);
    var nr = av.filter(function (x) { return x.read; }).length, np = av.filter(function (x) { return x.played; }).length;
    var sig = nodes.length + '|' + nr + '|' + np;
    if (bar && bar.__sig === sig) return;
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'wa-stealth-selbar'; bar.className = 'was-root';
      bar.style.cssText = 'position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:2147483646;display:flex;gap:6px;align-items:center;background:#111b21;color:#e9edef;border:1px solid #2a3942;border-radius:10px;padding:6px 8px;font:12px system-ui;box-shadow:0 6px 24px rgba(0,0,0,.4)';
      document.body.appendChild(bar); shieldKeys(bar);
    }
    bar.__sig = sig; bar.textContent = '';
    var lab = document.createElement('span'); lab.textContent = '\uD83D\uDE0E ' + nodes.length + ' selected'; lab.style.cssText = 'color:#8696a0;margin-right:4px'; bar.appendChild(lab);
    var mk = function (t, fn) { var b = document.createElement('button'); b.textContent = t; b.style.cssText = UI_B + ';background:#128c4a;color:#fff'; b.onclick = function (e) { e.stopPropagation(); fn(); }; bar.appendChild(b); };
    var fresh = function () { return selectedMsgNodes().map(function (n) { return rcptAvail(n.getAttribute('data-id')); }).filter(Boolean); };
    var done = function (what) { return function (r) { bulkReport(what, r); bar.__sig = ''; setTimeout(updateSelBar, 300); }; };
    var oops = function (e) { waInfo('Receipt failed: ' + (e && e.message || e)); bar.__sig = ''; setTimeout(updateSelBar, 300); };
    if (nr) mk('Mark read (' + nr + ')', function () { bulkRead(fresh()).then(done('Read'), oops); });
    if (np) mk('Mark played (' + np + ')', function () { bulkPlayed(fresh()).then(done('Played'), oops); });
    if (!nr && !np) { var x = document.createElement('span'); x.textContent = 'all receipts already sent'; x.style.color = '#8696a0'; bar.appendChild(x); }
  }
  document.addEventListener('click', function () { setTimeout(function () { try { updateSelBar(); } catch (e) {} }, 120); }, true);
  document.addEventListener('keyup', function () { setTimeout(function () { try { updateSelBar(); } catch (e) {} }, 120); }, true);

  // ---------- Media WhatsApp downloads -> history ----------
  // WhatsApp keeps downloaded media in two caches (an in-memory blob cache and a persistent LRU store). WAS taps both:
  // whatever WhatsApp downloads (auto-download, opening it, playing a voice note) lands in history, following the capture
  // rules and size limits. Media WhatsApp never downloaded, or has since dropped, comes from the keys saved with each message.
  var mediaIdx = {};   // 'media:<id>' -> stored bytes (0 = note only)
  var fhIdx = {};      // filehash -> message record id (records that carry media keys)
  var mediaStats = { stored: {}, skippedRules: 0, skippedSize: 0, fetchFail: 0, lastError: '' };
  var MEDIA_KEY_FIELDS = ['directPath', 'mediaKey', 'filehash', 'encFilehash', 'mimetype', 'size', 'mediaKeyTimestamp', 'filename', 'duration', 'deprecatedMms3Url'];
  function isViewOnceModel(m) { try { return !!(m && (m.isViewOnce || m.viewOnce || (m.mediaData && m.mediaData.isViewOnce))); } catch (e) { return false; } }
  function bytesToB64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function b64ToBytes(s) { s = String(s || '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  // The keys needed to download and decrypt a message's media later. View-once media is never kept.
  function mediaKeysOf(m) {
    try {
      if (!m || MEDIA_TYPES.indexOf(m.type) < 0 || isViewOnceModel(m)) return null;
      var md = m.mediaData || {}, o = {};
      MEDIA_KEY_FIELDS.forEach(function (k) {
        var v = m[k] != null ? m[k] : md[k];
        if (v == null || v === '') return;
        if (v instanceof Uint8Array) v = bytesToB64(v);
        else if (typeof v === 'object') v = typeof v.toNumber === 'function' ? v.toNumber() : String(v);
        o[k === 'deprecatedMms3Url' ? 'url' : k] = v;
      });
      if (!o.mediaKey || !(o.directPath || o.url)) return null;
      o.type = m.type;
      return o;
    } catch (e) { return null; }
  }
  function toBlobMaybe(d, mime) {
    try {
      if (!d) return null;
      if (d instanceof Blob) return d.type || !mime ? d : new Blob([d], { type: mime });
      if (d instanceof ArrayBuffer || ArrayBuffer.isView(d)) return new Blob([d], mime ? { type: mime } : undefined);
      if (typeof d.forceToBlob === 'function') return d.forceToBlob();
      if (d.blob) return toBlobMaybe(d.blob, mime);
      if (d.data) return toBlobMaybe(d.data, mime);
    } catch (e) {}
    return null;
  }
  function mediaNote(rec) {
    var id = String(rec && rec.id || '');
    if (id.indexOf('media:') === 0) mediaIdx[id] = rec.blob ? (rec.blob.size || 1) : 0;
    else if (rec && rec.media && rec.media.filehash) fhIdx[rec.media.filehash] = id;
  }
  function mediaStored(full) { return (mediaIdx['media:' + full] || 0) > 0; }
  // Store media for a message (one record 'media:<id>', as the View / Download buttons always did).
  function storeMedia(full, blob, model, how, hint) {
    if (!full || !blob) return Promise.resolve(null);
    if (isOwnId(full, model) || (hint && hint.fromMe === true)) return Promise.resolve(null);
    if (model && isViewOnceModel(model)) return Promise.resolve(null);
    var id = 'media:' + full;
    return withLock(id, function () {
      if (mediaStored(full)) return null;
      var p = parseId(full) || {}, hm = (hint && hint.media) || {};
      var rec = { id: id, chatId: p.chat || (hint && hint.chatId) || '', type: blob.type || hm.mimetype || '', waType: (model && model.type) || hm.type || (hint && MEDIA_TYPES.indexOf(hint.type) > -1 && hint.type) || mimeToWaType(blob.type),
        blob: blob, ts: Date.now(), seenAt: nowISO(), source: how || 'was', versions: [{ text: 'media captured ' + (blob.type || 'file') + ' ' + blob.size + ' bytes (' + (how || 'was') + ')', at: nowISO(), kind: 'media' }] };
      if (model) { rec.author = serialize(model.author || model.from); rec.pushname = msgPushname(model); if (model.duration) rec.duration = +model.duration || undefined; if (model.filename) rec.filename = String(model.filename); }
      else if (hint) { if (hint.author) rec.author = hint.author; if (hint.pushname) rec.pushname = hint.pushname; if (hm.duration) rec.duration = +hm.duration || undefined; if (hm.filename) rec.filename = String(hm.filename); }
      fillFromId(rec);
      if (!captureAllowed(rec)) { mediaStats.skippedRules++; return null; }
      var cap = mediaCapBytes(rec);
      if (cap && blob.size > cap) {
        if (id in mediaIdx) return null; // note already there
        mediaStats.skippedSize++;
        rec.blob = null;
        rec.versions = [{ text: 'not stored - over ' + recCfg(rec).maxMediaMB + ' MB limit (' + blob.type + ', ' + Math.round(blob.size / 1024) + ' kB). Re-download any time.', at: nowISO(), kind: 'media-skipped' }];
      }
      return idb.put(rec).then(function () {
        if (rec.blob) { mediaStats.stored[how || 'was'] = (mediaStats.stored[how || 'was'] || 0) + 1; log('media saved to history (' + (how || 'was') + ')', rec.waType, Math.round(blob.size / 1024) + ' kB', full); }
        return rec;
      });
    });
  }
  function msgsByFilehash(fh) {
    var out = [];
    try {
      var store = window.WPP && window.WPP.whatsapp && window.WPP.whatsapp.MsgStore;
      (store && (store.getModelsArray ? store.getModelsArray() : store.models) || []).forEach(function (m) {
        try { var f = m && (m.filehash || (m.mediaData && m.mediaData.filehash)); if (f && f === fh) out.push(m); } catch (e) {}
      });
    } catch (e) {}
    return out;
  }
  // Tap on WhatsApp's media caches: (filehash, data).
  // While the test sandbox is open, real downloads wait in the live queue (like new messages) and are saved afterwards.
  function onWaMediaPutLive(args) {
    if (!state.testing) return onWaMediaPut(args);
    var b = toBlobMaybe(args[1]); if (typeof args[0] === 'string' && b) pendingLive.push(['mediaput', [args[0], b]]);
  }
  function onWaMediaPut(args) {
    if (prefs.autoMedia === 'off') return;
    var fh = args[0]; if (typeof fh !== 'string' || !fh) return;
    var raw = toBlobMaybe(args[1]); if (!raw || !raw.size) return; // copy now; everything else after WhatsApp's call returns
    setTimeout(function () {
      var models = msgsByFilehash(fh), mime = models[0] && models[0].mimetype;
      var blob = mime && !raw.type ? new Blob([raw], { type: mime }) : raw;
      models.forEach(function (m) { var id = serialize(m.id); if (id && !mediaStored(id)) storeMedia(id, blob, m, 'wa-download'); });
      var rid = fhIdx[fh];
      if (rid && !mediaStored(rid) && !models.some(function (m) { return serialize(m.id) === rid; })) idb.get(rid).then(function (r) { if (r) storeMedia(rid, blob, null, 'wa-download', r); });
    }, 0);
  }
  // A loaded message whose media WhatsApp has already downloaded (mediaStage RESOLVED).
  function grabResolved(m, how, force) {
    try {
      if (!m || prefs.autoMedia === 'off' || (state.testing && !force)) return;
      var md = m.mediaData; if (!md || md.mediaStage !== 'RESOLVED' || !md.mediaBlob) return;
      var id = serialize(m.id); if (!id || mediaStored(id)) return;
      var b = toBlobMaybe(md.mediaBlob, m.mimetype);
      if (b && b.size) storeMedia(id, b, m, how || 'wa-download');
    } catch (e) {}
  }
  var watchedModels = typeof WeakSet === 'function' ? new WeakSet() : null, cacheTried = {};
  function watchModel(m) {
    try {
      if (!m || !m.id || m.id.fromMe || MEDIA_TYPES.indexOf(m.type) < 0 || isViewOnceModel(m) || state.testing) return;
      grabResolved(m, 'wa-cache');
      if (watchedModels && !watchedModels.has(m) && typeof m.on === 'function') {
        watchedModels.add(m);
        m.on('change:mediaData.mediaStage', function () { grabResolved(m, 'wa-download'); });
      }
      // Already in WhatsApp's cache from before WAS was watching: copy it, no network.
      var id = serialize(m.id), fh = m.filehash || (m.mediaData && m.mediaData.filehash);
      if (prefs.autoMedia !== 'off' && fh && id && !mediaStored(id) && !cacheTried[id]) {
        cacheTried[id] = 1;
        fromWaCache(fh, m.mimetype).then(function (b) { if (b && b.size) storeMedia(id, b, m, 'wa-cache'); });
      }
    } catch (e) {}
  }
  function fromWaCache(fh, mime) {
    if (!fh) return Promise.resolve(null);
    return Promise.resolve().then(function () {
      var c = state.blobCache; if (c && isFn(c, 'has') && c.has(fh)) return toBlobMaybe(c.get(fh), mime);
      return null;
    }).catch(function () { return null; }).then(function (b) {
      if (b) return b;
      var l = state.lru; if (!l || !isFn(l, 'get')) return null;
      return Promise.resolve(l.get(fh)).then(function (d) { return toBlobMaybe(d, mime); }, function () { return null; });
    });
  }
  // WhatsApp media encryption (HKDF-SHA256 -> AES-256-CBC + truncated HMAC-SHA256), done with WebCrypto.
  var MEDIA_INFO = { image: 'WhatsApp Image Keys', sticker: 'WhatsApp Image Keys', video: 'WhatsApp Video Keys', gif: 'WhatsApp Video Keys', ptv: 'WhatsApp Video Keys', ptt: 'WhatsApp Audio Keys', audio: 'WhatsApp Audio Keys', document: 'WhatsApp Document Keys' };
  function mediaKeysExpand(mediaKeyB64, type) {
    var subtle = crypto.subtle, info = new TextEncoder().encode(MEDIA_INFO[type] || MEDIA_INFO.document);
    return subtle.importKey('raw', b64ToBytes(mediaKeyB64), 'HKDF', false, ['deriveBits']).then(function (k) {
      return subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: info }, k, 112 * 8);
    }).then(function (bits) { var x = new Uint8Array(bits); return { iv: x.slice(0, 16), cipherKey: x.slice(16, 48), macKey: x.slice(48, 80) }; });
  }
  function decryptMedia(enc, mediaKeyB64, type, filehash) {
    var subtle = crypto.subtle, data = new Uint8Array(enc);
    if (data.length < 26) return Promise.reject(new Error('media file too short'));
    var file = data.slice(0, -10), mac = data.slice(-10);
    return mediaKeysExpand(mediaKeyB64, type).then(function (k) {
      return subtle.importKey('raw', k.macKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']).then(function (mk) {
        var signed = new Uint8Array(16 + file.length); signed.set(k.iv, 0); signed.set(file, 16);
        return subtle.sign('HMAC', mk, signed);
      }).then(function (sig) {
        var s = new Uint8Array(sig).slice(0, 10);
        for (var i = 0; i < 10; i++) if (s[i] !== mac[i]) throw new Error('media integrity check failed (wrong key or damaged file)');
        return subtle.importKey('raw', k.cipherKey, { name: 'AES-CBC' }, false, ['decrypt']);
      }).then(function (ck) { return subtle.decrypt({ name: 'AES-CBC', iv: k.iv }, ck, file); });
    }).then(function (plain) {
      if (!filehash) return plain;
      return subtle.digest('SHA-256', plain).then(function (h) { if (bytesToB64(new Uint8Array(h)) !== filehash) throw new Error('decrypted media does not match its hash'); return plain; });
    });
  }
  // Test helper: encrypt like WhatsApp does (used by the self-test and the test bundle; never sent anywhere).
  function encryptMedia(plain, mediaKeyB64, type) {
    var subtle = crypto.subtle;
    return mediaKeysExpand(mediaKeyB64, type).then(function (k) {
      return subtle.importKey('raw', k.cipherKey, { name: 'AES-CBC' }, false, ['encrypt']).then(function (ck) { return subtle.encrypt({ name: 'AES-CBC', iv: k.iv }, ck, plain); }).then(function (c) {
        var file = new Uint8Array(c);
        return subtle.importKey('raw', k.macKey, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']).then(function (mk) {
          var signed = new Uint8Array(16 + file.length); signed.set(k.iv, 0); signed.set(file, 16); return subtle.sign('HMAC', mk, signed);
        }).then(function (sig) { var out = new Uint8Array(file.length + 10); out.set(file, 0); out.set(new Uint8Array(sig).slice(0, 10), file.length); return out; });
      });
    });
  }
  var MEDIA_HOSTS = ['https://mmg.whatsapp.net'];
  var mediaFetcher = function (url) { return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); }; // swappable in tests
  function fetchByKeys(mk) {
    if (!mk || !mk.mediaKey || !(mk.directPath || mk.url)) return Promise.reject(new Error('no download keys were saved for this message'));
    var urls = [];
    if (mk.directPath) MEDIA_HOSTS.forEach(function (h) { urls.push(h + (mk.directPath.charAt(0) === '/' ? '' : '/') + mk.directPath); });
    if (mk.url && /^https:\/\/[^/]*whatsapp\.net\//.test(mk.url)) urls.push(mk.url);
    var lastStatus = 0;
    var tryUrl = function (i) {
      if (i >= urls.length) return Promise.reject(new Error(lastStatus === 404 || lastStatus === 410 || lastStatus === 403 ? 'This media has expired on WhatsApp\u2019s servers and can no longer be downloaded.' : 'download failed' + (lastStatus ? ' (HTTP ' + lastStatus + ')' : '')));
      return Promise.resolve(mediaFetcher(urls[i])).then(function (r) {
        if (!r || !r.ok) { lastStatus = r ? r.status : 0; return tryUrl(i + 1); }
        return r.arrayBuffer();
      }, function () { return tryUrl(i + 1); });
    };
    return tryUrl(0).then(function (buf) { return decryptMedia(buf, mk.mediaKey, mk.type, mk.filehash); })
      .then(function (plain) { return new Blob([plain], { type: String(mk.mimetype || '').split(';')[0] ? mk.mimetype : '' }); });
  }
  // Best way to get a message's media: stored copy -> WhatsApp's cache -> WhatsApp's own download -> saved keys.
  function getMediaFor(full, rec, how) {
    full = String(full || '').replace(/^media:/, '');
    return idb.get('media:' + full).then(function (st) {
      if (st && st.blob instanceof Blob) return st.blob;
      var model = msgModel(full), mk = (rec && rec.media) || mediaKeysOf(model);
      var revoked = model && (model.type === 'revoked' || /revoke/.test(model.subtype || ''));
      var save = function (b) { if (!b || !b.size) return b; return storeMedia(full, b, revoked ? null : model, how || 'was', rec || { media: mk, chatId: (parseId(full) || {}).chat }).then(function () { return b; }, function () { return b; }); };
      return fromWaCache(mk && mk.filehash || (model && model.filehash), mk && mk.mimetype).then(function (b) {
        if (b && b.size) return save(b);
        // Keys path first: a direct fetch from WhatsApp's media CDN that never involves the sender.
        var keyErr = null;
        var byKeys = mk ? fetchByKeys(mk).then(save, function (e) { if (model && !revoked) { keyErr = e; return null; } throw e; }) : Promise.resolve(null);
        return byKeys.then(function (bk) {
          if (bk && bk.size) return bk;
          // Fall back to wa-js's downloadMedia only when we have no usable keys (an old message WAS never captured).
          // This can make wa-js send a media-retry to the sender if the file is off the CDN; the outbound monitor shows it.
          if (model && !revoked) return downloadBlobRaw(full).then(save);
          throw mk ? (keyErr || new Error('This media could not be downloaded.')) : new Error('This message isn\u2019t loaded in WhatsApp and no download keys were saved for it.');
        });
      });
    });
  }
  // Deleted for everyone: rescue the media before it disappears (cache first, then WhatsApp's servers with the saved keys).
  function rescueMedia(rec) {
    if (!rec || !rec.media || !prefs.rescueDeleted || mediaStored(rec.id)) return Promise.resolve(null);
    if (!captureAllowed({ chatId: rec.chatId, author: rec.author, type: rec.media.type || rec.type })) return Promise.resolve(null); // rules say don't keep it: don't fetch it
    return getMediaFor(rec.id, rec, 'rescued').then(function (b) { log('rescued media of a deleted message', rec.id, b && Math.round(b.size / 1024) + ' kB'); return b; }, function (e) {
      mediaStats.fetchFail++; mediaStats.lastError = e.message; logW('could not rescue media of deleted message', rec.id, e.message); return null;
    });
  }
  // "Download everything" mode: fetch what WhatsApp didn't auto-download, one at a time.
  var autoQueue = [], autoBusy = false;
  function queueAutoFetch(full, rec) {
    if (prefs.autoMedia !== 'all' || mediaStored(full) || autoQueue.some(function (x) { return x[0] === full; })) return;
    if (rec && !captureAllowed({ chatId: rec.chatId, author: rec.author, type: rec.type })) return; // excluded by the rules: no download
    autoQueue.push([full, rec]); if (!autoBusy) runAutoQueue();
  }
  function runAutoQueue() {
    var job = autoQueue.shift(); if (!job) { autoBusy = false; return; }
    autoBusy = true;
    var go = mediaStored(job[0]) ? Promise.resolve() : getMediaFor(job[0], job[1], 'was-fetch').catch(function (e) { mediaStats.fetchFail++; mediaStats.lastError = e.message; });
    go.then(function () { setTimeout(runAutoQueue, 400); });
  }
  function afterNewMessage(m) {
    try {
      if (!m || !m.id || m.id.fromMe || MEDIA_TYPES.indexOf(m.type) < 0 || isViewOnceModel(m)) return;
      watchModel(m);
      if (prefs.autoMedia === 'all') {
        var full = serialize(m.id), mk = mediaKeysOf(m);
        // give WhatsApp's own auto-download a moment first
        setTimeout(function () { if (!mediaStored(full)) queueAutoFetch(full, { media: mk, chatId: (parseId(full) || {}).chat, author: serialize(m.author || m.from), type: m.type }); }, 8000);
      }
    } catch (e) {}
  }
  // History rows that have keys but no stored media.
  function missingMedia(recs) { return (recs || []).filter(function (r) { var id = String(r.id || ''); return id.indexOf('media:') !== 0 && r.media && !mediaStored(id); }); }
  function fetchMissing(recs) {
    var todo = missingMedia(recs), ok = 0, fail = [];
    return todo.reduce(function (p, r) { return p.then(function () { return getMediaFor(r.id, r, 'was-fetch').then(function () { ok++; }, function (e) { fail.push(e.message); }); }); }, Promise.resolve())
      .then(function () { return { ok: ok, fail: fail, total: todo.length }; });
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
  // Dialog with several choices: [[label, colour, fn], ...]. Escape / backdrop / \u2715 = no choice.
  function waChoice(msg, choices) {
    var old = document.getElementById('wa-stealth-confirm'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'wa-stealth-confirm';
    d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:2147483647;display:flex;align-items:center;justify-content:center';
    var box = document.createElement('div'); box.className = 'was-root';
    box.style.cssText = 'position:relative;background:#1f2c34;color:#e9edef;padding:20px;border-radius:12px;max-width:440px;max-height:80vh;overflow:auto;font:14px sans-serif';
    var text = document.createElement('div'); text.style.cssText = 'margin-bottom:16px;white-space:pre-wrap;word-break:break-word'; text.textContent = msg;
    box.appendChild(text);
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    function close() { d.remove(); document.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    choices.forEach(function (c) {
      var b = document.createElement('button'); b.textContent = c[0]; b.setAttribute('data-choice', c[0]);
      b.style.cssText = 'background:' + c[1] + ';color:#fff;border:0;padding:8px 14px;border-radius:8px;cursor:pointer';
      b.onclick = function () { close(); c[2](); };
      row.appendChild(b);
    });
    box.appendChild(row); d.appendChild(box); document.body.appendChild(d);
    d.__close = close; document.addEventListener('keydown', onKey, true);
    d.onclick = function (e) { if (e.target === d) close(); };
  }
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
      badgeEl.addEventListener('dblclick', function () { clearTimeout(clickTimer); setBadge(false); log('badge hidden - Ctrl+Alt+W or waStealth.badge(true) to show'); });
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
    badgeEl.title = 'WAS - WhatsApp Stealth\n' + (!state.on ? 'Stealth OFF' : (ok ? 'Stealth ON v' + VERSION + ' \u2014 ' + waHookCount() + ' WhatsApp + ' + (state.hooks.length - waHookCount()) + ' wa-js hooks, ' + state.blocked + ' receipts blocked' + (presHookCount() ? '\nPresence: ' + (config.presence.ghost ? 'ghost' : 'normal') + (config.presence.hideTyping ? ', typing hidden' : '') : '') : 'WARNING: WhatsApp receipt functions NOT hooked')) + (instance.duplicates ? '\nWARNING: ' + (instance.duplicates + 1) + ' copies of WAS are installed - remove the extra one in Tampermonkey' : '') + '\nClick: history \u00b7 Drag: move \u00b7 Double-click: hide';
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
  var hf = defaultFilters(), hfLoaded = false, histToken = 0;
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
      '<button id="was-export" title="Export every entry matching the current filters (JSON, HTML, Markdown, Excel)" style="' + PBTN + '">Export filtered \u25BE</button><button id="was-export-all" style="' + PBTN + '">Export all</button><button id="was-import" style="' + PBTN + '">Import</button>' +
      '<button id="was-refresh" style="' + PBTN + '">Refresh</button><button id="was-prune" title="Apply retention and size rules now (shows what would be removed first)" style="' + PBTN + '">Prune\u2026</button><button id="was-fetch-missing" title="Download the attachments of filtered entries that aren\u2019t saved yet (while WhatsApp\u2019s servers keep them)" style="' + PBTN + '">Fetch missing media</button><button id="was-del-filtered" title="Deletes every entry matching the current filters" style="' + PBTN + ';background:#5a1f26;color:#ffb3ba">Delete filtered</button><button id="was-clear" style="' + PBTN + ';background:#5a1f26;color:#ffb3ba">Delete all</button>' +
      '<label style="align-self:center;margin-left:auto;color:#8696a0" title="Console, DOM inspector, JS"><input type="checkbox" id="was-debug"> Debug</label>' +
      '<input type="file" id="was-file" accept=".json,application/json" style="display:none"></div>' +
      '<div style="color:#667;margin:2px 0 6px">Click a chat name to open the chat \u00b7 click a message to jump to it \u00b7 \u2699 rules for that chat \u00b7 export = that whole chat.</div>' +
      '<div id="was-count" style="color:#8696a0;margin:4px 0"></div><div id="was-list">loading\u2026</div></div>';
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
    panelEl.querySelector('#was-prune').onclick = function () { pruneNowInteractive(); };
    panelEl.querySelector('#was-fetch-missing').onclick = function () {
      var list = missingMedia((virt && virt.msgs) || []);
      if (!list.length) { toast('Every filtered entry with an attachment is already saved'); return; }
      waConfirm('Fetch ' + list.length + ' missing attachment' + (list.length > 1 ? 's' : '') + ' for the filtered entries?\n\nWAS downloads them from WhatsApp\u2019s servers with the keys saved when each message arrived. Nothing is sent to the senders.', function () {
        toast('Fetching ' + list.length + '\u2026');
        fetchMissing(list).then(function (r) { renderHistory(); if (r.fail.length) waInfo('Fetched ' + r.ok + ' of ' + r.total + '.\n\nFailed: ' + r.fail.slice(0, 3).join('; ')); else toast('Fetched ' + r.ok + ' attachment' + (r.ok === 1 ? '' : 's')); });
      });
    };
    updateThemeChips();
    window.addEventListener('resize', clampPanel);
    var dcb = panelEl.querySelector('#was-debug');
    dcb.checked = state.debug;
    dcb.onchange = function () { setDebug(dcb.checked); };
    var qTimer = null;
    var changed = function (persist) { if (persist) saveFilters(); clearTimeout(qTimer); qTimer = setTimeout(renderHistory, 150); };
    panelEl.querySelector('#was-list').addEventListener('click', onListClick);
    panelEl.addEventListener('scroll', virtSchedule, { passive: true });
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
      var btn = this;
      exportMenu(btn, 'Export filtered entries', function () { return filterRecords().then(function (r) { return r.msgs; }); }, 'filtered', filterSummary());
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
      if (f) importHistory(f).then(function (r) { renderHistory(); return offerPruneAfterImport('Import done: ' + r.summary + '.'); }).catch(function (e) { waInfo('Import failed: ' + e.message); });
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

  // ---------- Readable exports: HTML, Markdown, Excel (xlsx) ----------
  // Everything here is dependency-free. Message text is attacker-controlled: HTML escapes all of it and ships a CSP that
  // blocks scripts; xlsx stores every text value as an inline string (never a formula), with invalid XML characters removed.
  function plain(s) { return String(s == null ? '' : s).replace(/[\u2066-\u2069]/g, ''); }
  function fmtStamp(ms) { var d = new Date(toMs(ms)); if (isNaN(d) || !toMs(ms)) return ''; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); }
  function fmtBytes(n) { n = +n || 0; return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function textVersions(m) { return (m.versions || []).filter(function (v) { return v && v.kind !== 'media' && v.kind !== 'media-skipped'; }); }
  // One plain object per record, grouped and labelled, shared by every readable format.
  function entryViews(msgs) {
    var jids = {};
    msgs.forEach(function (m) { fillFromId(m); if (m.chatId) jids[m.chatId] = 1; if (m.author) jids[m.author] = 1; });
    return Promise.all(Object.keys(jids).map(resolveInfo)).then(function () {
      var groups = {}, order = [];
      msgs.forEach(function (m) {
        var key = recordKey(m) || m.chatId || '(unknown chat)', kind = recordKind(m);
        if (!groups[key]) { groups[key] = { key: key, kind: kind, title: plain(m.chatId ? keyLabel(key) : 'Unknown chat'), items: [] }; order.push(key); }
        var L = recordLabels(m), vs = textVersions(m), skip = (m.versions || []).filter(function (v) { return v && v.kind === 'media-skipped'; })[0];
        var authorJid = m.author || (kind === 'dm' ? m.chatId : '');
        groups[key].items.push({
          id: String(m.id), kind: kind, chat: groups[key].title, who: plain(L.who), number: authorJid ? (infoOf(authorJid).number || '') : '',
          sent: toMs(m.ts), seen: toMs(m.seenAt), deleted: toMs(m.deletedAt), edited: toMs(m.editedAt),
          type: msgCategory(m), waType: m.waType || m.type || '', ignored: isIgnored(m),
          text: plain(m.text || (vs.length ? vs[vs.length - 1].text : '')), original: plain(vs.length ? vs[0].text : ''),
          versions: vs.map(function (v) { return { kind: v.kind, at: toMs(v.at), text: plain(v.text) }; }),
          blob: m.blob instanceof Blob ? m.blob : null, mime: (m.blob && m.blob.type) || (isMediaRecord(m) ? m.type : '') || '',
          mediaNote: m.blob instanceof Blob ? fmtBytes(m.blob.size) : (skip ? plain(skip.text) : (isMediaRecord(m) ? 'media not stored' : ''))
        });
      });
      var out = order.map(function (k) { var g = groups[k]; g.items.sort(function (a, b) { return (a.sent || a.seen) - (b.sent || b.seen); }); return g; });
      out.sort(function (a, b) { return a.title.localeCompare(b.title); });
      return out;
    });
  }
  function flagText(e) { return [e.deleted ? 'deleted ' + fmtStamp(e.deleted) : '', e.edited ? 'edited ' + fmtStamp(e.edited) : '', e.ignored ? 'ignored' : ''].filter(Boolean).join(', '); }

  // --- Markdown ---
  function mdEsc(s) { return plain(s).replace(/([\\`*_{}\[\]<>#|])/g, '\\$1').replace(/\r?\n/g, '  \n'); }
  function buildMarkdown(groups, meta) {
    var out = ['# ' + mdEsc(meta.title), '', '_' + mdEsc(meta.count + ' entries \u00b7 exported ' + fmtStamp(Date.now()) + ' \u00b7 WAS v' + VERSION) + '_', ''];
    if (meta.filters) out.push('<details><summary>Filters</summary>', '', '```', plain(meta.filters).replace(/```/g, "'''"), '```', '', '</details>', '');
    groups.forEach(function (g) {
      out.push('## ' + mdEsc(g.title) + ' \u2014 ' + (KIND_LABELS[g.kind] || 'unknown') + ' (' + g.items.length + ')', '');
      g.items.forEach(function (e) {
        var head = '- **' + mdEsc(e.who) + '** \u00b7 ' + (e.sent ? fmtStamp(e.sent) : 'time unknown') + (flagText(e) ? ' \u00b7 _' + mdEsc(flagText(e)) + '_' : '');
        out.push(head);
        if (e.versions.length > 1) e.versions.forEach(function (v) { out.push('  - ' + mdEsc(v.kind) + ' ' + fmtStamp(v.at) + ': ' + mdEsc(v.text)); });
        else if (e.text) out.push('  > ' + mdEsc(e.text));
        if (e.mediaNote) out.push('  - ' + mdEsc(e.type) + (e.mime ? ' (' + mdEsc(e.mime) + ')' : '') + ': ' + mdEsc(e.mediaNote));
      });
      out.push('');
    });
    return out.join('\n');
  }

  // --- HTML (self-contained, script-free) ---
  function buildHtml(groups, meta, opts) {
    opts = opts || {};
    var jobs = [];
    groups.forEach(function (g) { g.items.forEach(function (e) { if (opts.embed && e.blob) jobs.push(blobToDataURL(e.blob).then(function (u) { e._data = u; }, function () { e._data = ''; })); }); });
    return Promise.all(jobs).then(function () {
      var h = [];
      h.push('<!doctype html><html lang="en"><head><meta charset="utf-8">',
        '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; media-src data:; style-src \'unsafe-inline\'">',
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(meta.title) + '</title><style>',
        ':root{color-scheme:light dark;--bg:#fff;--fg:#111b21;--mut:#667781;--card:#f6f8fa;--bd:#d7dde3;--del:#c0392b;--ed:#9a6a00;--ign:#fff7d1;--acc:#128c4a}',
        '@media(prefers-color-scheme:dark){:root{--bg:#0b141a;--fg:#e9edef;--mut:#8696a0;--card:#111b21;--bd:#2a3942;--del:#ff8a80;--ed:#ffd180;--ign:rgba(255,214,90,.10)}}',
        'body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif}main{max-width:900px;margin:0 auto;padding:16px}',
        'header{border-bottom:1px solid var(--bd);margin-bottom:12px;padding-bottom:8px}h1{font-size:20px;margin:0 0 4px}.mut{color:var(--mut)}',
        'nav ul{columns:2;padding-left:18px}nav a{color:var(--acc)}h2{font-size:16px;margin:24px 0 8px;padding-top:8px;border-top:1px solid var(--bd)}',
        'article{background:var(--card);border:1px solid var(--bd);border-radius:8px;padding:8px 10px;margin:6px 0}article.ign{background:var(--ign)}',
        '.meta{font-size:12px;color:var(--mut)}.meta b{color:var(--fg)}.del{color:var(--del);font-weight:600}.ed{color:var(--ed);font-weight:600}',
        '.v{white-space:pre-wrap;word-break:break-word;margin:4px 0}.vk{font-size:11px;color:var(--mut)}img,video{max-width:100%;max-height:480px;border-radius:6px;display:block;margin-top:6px}',
        'details pre{white-space:pre-wrap;background:var(--card);padding:8px;border-radius:6px}',
        '</style></head><body><main>');
      h.push('<header><h1>' + esc(meta.title) + '</h1><div class="mut">' + esc(meta.count + ' entries \u00b7 ' + groups.length + ' chats \u00b7 exported ' + fmtStamp(Date.now()) + ' \u00b7 WAS v' + VERSION) + '</div>' +
        (meta.filters ? '<details><summary class="mut">Filters</summary><pre>' + esc(meta.filters) + '</pre></details>' : '') + '</header>');
      if (groups.length > 1) h.push('<nav><ul>' + groups.map(function (g, i) { return '<li><a href="#c' + i + '" dir="auto">' + esc(g.title) + '</a> <span class="mut">(' + g.items.length + ')</span></li>'; }).join('') + '</ul></nav>');
      groups.forEach(function (g, i) {
        h.push('<section id="c' + i + '"><h2 dir="auto">' + esc(g.title) + ' <span class="mut">\u00b7 ' + esc(KIND_LABELS[g.kind] || 'unknown') + ' \u00b7 ' + g.items.length + '</span></h2>');
        g.items.forEach(function (e) {
          var media = '';
          if (e._data) {
            if (/^image\//.test(e.mime)) media = '<img alt="' + esc(e.type) + '" src="' + e._data + '">';
            else if (/^video\//.test(e.mime)) media = '<video controls src="' + e._data + '"></video>';
            else if (/^audio\//.test(e.mime)) media = '<audio controls src="' + e._data + '"></audio>';
            else media = '<a download="' + esc(e.id.replace(/[^\w.-]/g, '_')) + '" href="' + e._data + '">Download ' + esc(e.type) + ' (' + esc(e.mime) + ')</a>';
          } else if (e.mediaNote) media = '<div class="mut">' + esc(e.type + (e.mime ? ' (' + e.mime + ')' : '') + ': ' + e.mediaNote + (e.blob && !opts.embed ? ' \u2014 not embedded' : '')) + '</div>';
          var body = e.versions.length > 1
            ? e.versions.map(function (v) { return '<div class="v" dir="auto"><span class="vk">' + esc(v.kind + ' ' + fmtStamp(v.at)) + '</span><br>' + esc(v.text) + '</div>'; }).join('')
            : (e.text ? '<div class="v" dir="auto">' + esc(e.text) + '</div>' : '');
          h.push('<article class="' + (e.ignored ? 'ign' : '') + '"><div class="meta"><b dir="auto">' + esc(e.who) + '</b>' + (e.number ? ' \u00b7 +' + esc(e.number) : '') +
            ' \u00b7 ' + esc(e.sent ? fmtStamp(e.sent) : 'time unknown') +
            (e.deleted ? ' \u00b7 <span class="del">Deleted ' + esc(fmtStamp(e.deleted)) + '</span>' : '') +
            (e.edited ? ' \u00b7 <span class="ed">Edited ' + esc(fmtStamp(e.edited)) + '</span>' : '') +
            (e.ignored ? ' \u00b7 ignored' : '') + '</div>' + body + media + '</article>');
        });
        h.push('</section>');
      });
      h.push('</main></body></html>');
      return h.join('\n');
    });
  }

  // --- XLSX writer (stored zip, inline strings, real date cells) ---
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) { CRC_TABLE = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC_TABLE[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF; for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(files) { // files: [{name, data: string|Uint8Array}] -> Blob (method 0 = stored)
    var enc = new TextEncoder(), parts = [], central = [], offset = 0, d = new Date();
    var dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
      ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
      ch.setUint16(28, name.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true); ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (a, p) { return a + p.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function xmlText(s) {
    s = String(s == null ? '' : s).replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\uD800-\uDBFF\uDC00-\uDFFF]/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1');
    if (s.length > 32760) s = s.slice(0, 32760) + '\u2026'; // Excel's per-cell limit is 32767
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function excelDate(ms) { var d = new Date(ms); return (ms - d.getTimezoneOffset() * 60000) / 86400000 + 25569; } // local time serial
  // sheets: [{ name, cols: [{h, w, t: 'date'|'num'|'text'}], rows: [[...]] }]
  function buildXlsxBlob(sheets) {
    var files = [];
    var sheetXml = function (sh) {
      var x = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>',
        '<cols>' + sh.cols.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.w || 14) + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>'];
      x.push('<row r="1">' + sh.cols.map(function (c, i) { return '<c r="' + colName(i) + '1" t="inlineStr" s="1"><is><t>' + xmlText(c.h) + '</t></is></c>'; }).join('') + '</row>');
      sh.rows.forEach(function (row, ri) {
        var r = ri + 2, cells = [];
        row.forEach(function (v, ci) {
          var ref = colName(ci) + r, t = sh.cols[ci].t;
          if (v === '' || v == null) return;
          if (t === 'date') { if (+v > 0) cells.push('<c r="' + ref + '" s="2"><v>' + excelDate(+v).toFixed(8) + '</v></c>'); return; }
          if (t === 'num' && isFinite(v)) { cells.push('<c r="' + ref + '"><v>' + (+v) + '</v></c>'); return; }
          cells.push('<c r="' + ref + '" t="inlineStr" s="3"><is><t xml:space="preserve">' + xmlText(v) + '</t></is></c>');
        });
        x.push('<row r="' + r + '">' + cells.join('') + '</row>');
      });
      x.push('</sheetData>');
      if (sh.rows.length) x.push('<autoFilter ref="A1:' + colName(sh.cols.length - 1) + (sh.rows.length + 1) + '"/>');
      x.push('<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>');
      return x.join('');
    };
    files.push({ name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' });
    files.push({ name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' });
    files.push({ name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>WAS export</dc:title><dc:creator>WAS - WhatsApp Stealth ' + VERSION + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</dcterms:created></cp:coreProperties>' });
    files.push({ name: 'xl/workbook.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' +
      sheets.map(function (s, i) { return '<sheet name="' + xmlText(s.name.replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31)).replace(/"/g, '&quot;') + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
      '<definedNames>' + sheets.map(function (s, i) { return s.rows.length ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + xmlText(s.name.slice(0, 31)).replace(/'/g, "''") + '\'!$A$1:$' + colName(s.cols.length - 1) + '$' + (s.rows.length + 1) + '</definedName>' : ''; }).join('') + '</definedNames></workbook>' });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' });
    files.push({ name: 'xl/styles.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts>' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7EBEF"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' });
    sheets.forEach(function (s, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: sheetXml(s) }); });
    return zipStore(files);
  }
  function buildXlsx(groups) {
    var msgs = [], vers = [];
    groups.forEach(function (g) {
      g.items.forEach(function (e) {
        msgs.push([e.chat, KIND_LABELS[e.kind] || '', e.who, e.number ? '+' + e.number : '', e.sent, e.deleted, e.edited, e.type, e.text, e.original, e.versions.length,
          e.mediaNote ? (e.mime ? e.mime + ' \u00b7 ' : '') + e.mediaNote : '', e.ignored ? 'yes' : '', e.id]);
        e.versions.forEach(function (v, i) { vers.push([e.id, e.chat, e.who, i + 1, v.kind, v.at, v.text]); });
      });
    });
    return buildXlsxBlob([
      { name: 'Messages', rows: msgs, cols: [{ h: 'Chat', w: 26 }, { h: 'Kind', w: 10 }, { h: 'Sender', w: 26 }, { h: 'Sender number', w: 16 }, { h: 'Sent', w: 19, t: 'date' },
        { h: 'Deleted at', w: 19, t: 'date' }, { h: 'Edited at', w: 19, t: 'date' }, { h: 'Type', w: 10 }, { h: 'Current text', w: 50 }, { h: 'Original text', w: 50 },
        { h: 'Versions', w: 9, t: 'num' }, { h: 'Media', w: 24 }, { h: 'Ignored', w: 8 }, { h: 'Record ID', w: 40 }] },
      { name: 'Versions', rows: vers, cols: [{ h: 'Record ID', w: 40 }, { h: 'Chat', w: 26 }, { h: 'Sender', w: 26 }, { h: '#', w: 5, t: 'num' }, { h: 'Kind', w: 14 }, { h: 'At', w: 19, t: 'date' }, { h: 'Text', w: 60 }] }
    ]);
  }
  function exportEventsFor(msgs) {
    var ids = {}; msgs.forEach(function (m) { ids[m.id] = 1; ids[String(m.id).replace(/^media:/, '')] = 1; });
    return idb.events().then(function (evs) { return (evs || []).filter(function (e) { return ids[e.id]; }); });
  }
  var EXPORT_FORMATS = [['json', 'JSON (backup, re-importable)'], ['html', 'HTML transcript'], ['md', 'Markdown transcript'], ['xlsx', 'Excel (.xlsx)']];
  // Export a set of records in one format. label goes into the file name; meta.title/filters into the document.
  function exportAs(fmt, msgs, label, meta, opts) {
    meta = meta || {}; opts = opts || {};
    if (!msgs.length) { toast('Nothing to export'); return Promise.resolve(null); }
    var name = 'wa-stealth-' + (label || 'export').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) + '-' + Date.now();
    if (fmt === 'json') return exportEventsFor(msgs).then(function (evs) { return exportRecords(msgs, evs, label); });
    return entryViews(msgs).then(function (groups) {
      meta.count = msgs.length; meta.title = meta.title || 'WAS export';
      if (fmt === 'md') { saveBlob(new Blob([buildMarkdown(groups, meta)], { type: 'text/markdown;charset=utf-8' }), name + '.md'); return groups; }
      if (fmt === 'xlsx') { saveBlob(buildXlsx(groups), name + '.xlsx'); return groups; }
      return buildHtml(groups, meta, opts).then(function (html) { saveBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), name + '.html'); return groups; });
    }).then(function (r) { log('exported', msgs.length, 'entries as', fmt); return r; });
  }
  // Small anchored menu (closes on outside click or Escape).
  function popMenu(anchor, title, items, extra) {
    var old = document.getElementById('wa-stealth-menu'); if (old && old.__close) old.__close();
    var m = document.createElement('div'); m.id = 'wa-stealth-menu'; m.className = 'was-root';
    m.style.cssText = 'position:fixed;z-index:2147483647;background:#111b21;color:#e9edef;border:1px solid #2a3942;border-radius:8px;padding:6px;min-width:220px;box-shadow:0 6px 24px rgba(0,0,0,.4);font:12px system-ui';
    if (title) { var t = document.createElement('div'); t.style.cssText = 'color:#8696a0;padding:2px 6px 6px'; t.textContent = title; m.appendChild(t); }
    items.forEach(function (it) {
      var b = document.createElement('div'); b.textContent = it[1]; b.style.cssText = 'padding:6px 8px;border-radius:6px;cursor:pointer';
      b.onmouseenter = function () { b.style.background = '#2a3942'; }; b.onmouseleave = function () { b.style.background = ''; };
      b.onclick = function () { close(); it[2](); };
      m.appendChild(b);
    });
    if (extra) m.appendChild(extra);
    document.body.appendChild(m); shieldKeys(m);
    var r = anchor.getBoundingClientRect(), mr = m.getBoundingClientRect();
    m.style.left = Math.max(6, Math.min(innerWidth - mr.width - 6, r.left)) + 'px';
    m.style.top = (r.bottom + 4 + mr.height > innerHeight ? Math.max(6, r.top - mr.height - 4) : r.bottom + 4) + 'px';
    function outside(e) { if (!m.contains(e.target) && e.target !== anchor) close(); }
    function key(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
    function close() { m.remove(); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', key, true); }
    m.__close = close;
    setTimeout(function () { document.addEventListener('mousedown', outside, true); }, 0);
    document.addEventListener('keydown', key, true);
    return m;
  }
  function exportMenu(anchor, title, getRecords, label, filtersText) {
    var wrap = document.createElement('label'); wrap.style.cssText = 'display:flex;gap:6px;align-items:center;padding:6px 8px;border-top:1px solid #2a3942;margin-top:4px;color:#8696a0';
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = prefs.exportEmbed !== false;
    wrap.appendChild(cb); wrap.appendChild(document.createTextNode('HTML: embed stored media (larger file)'));
    popMenu(anchor, title, EXPORT_FORMATS.map(function (f) {
      return [f[0], f[1], function () {
        Promise.resolve(getRecords()).then(function (msgs) {
          return exportAs(f[0], msgs, label, { title: title.replace(/^Export /, 'WAS \u2014 '), filters: filtersText }, { embed: cb.checked })
            .then(function (r) { if (r) toast('Exported ' + msgs.length + ' entries (' + f[0].toUpperCase() + ')'); });
        }).catch(function (e) { logE('export failed', e); waInfo('Export failed: ' + (e && e.message || e)); });
      }];
    }), wrap);
  }
  // Every captured record of one chat (or one contact's statuses), regardless of the current filters.
  function chatRecords(key) { return idb.all().then(function (all) { (all || []).forEach(fillFromId); return (all || []).filter(function (m) { return (recordKey(m) || m.chatId) === key; }).sort(function (a, b) { return recordSortKey(a) - recordSortKey(b); }); }); }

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
  // opts.filters / opts.records let the self-test run the exact same engine on synthetic data.
  function filterRecords(opts) {
    opts = opts || {};
    var f = opts.filters || hf;
    var show = f.show, kinds = f.kind, cats = f.cat, ign = f.ignored;
    var q = String(f.q || '').trim().toLowerCase(), from = f.from, to = f.to;
    var allKinds = kinds.length === KINDS.length, allCats = cats.length === CATS.length;
    return (opts.records ? Promise.resolve(opts.records) : idb.all()).then(function (all) {
      (all || []).forEach(fillFromId); // display-time repair; backfillAll() persists it
      var msgs = (all || []).filter(function (m) {
        var fl = recordFlags(m);
        if (!show.some(function (k) { return fl[k]; })) return false;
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
  // ----- Virtualized history list: only rows near the viewport are in the DOM; heights are measured and cached. -----
  var virt = null, virtRaf = 0;
  function rowHtml(m, L, i) {
    var ignored = isIgnored(m);
    var h = '<div class="was-row' + (ignored ? ' was-ign' : '') + '" data-i="' + i + '" style="border-top:1px solid #333;padding:6px 6px">' +
      '<span style="float:right;margin-left:8px">' + (ignored ? '<span style="color:#ffd180;font-weight:600;margin-right:4px">ignored</span>' : '') +
      '<span style="cursor:pointer;color:#ffd180" data-act="ignore">' + (ignored ? 'unignore' : 'ignore') + '</span> ' +
      '<span style="cursor:pointer;color:#8ab4f8" data-act="rules" title="Capture / ignore rules for this chat">\u2699</span> ' +
      '<span style="cursor:pointer;color:#8ab4f8" data-act="export" title="Export this whole chat (all captured entries)">export</span> ' +
      (isMediaRecord(m) ? '<span style="cursor:pointer;color:#8ab4f8" data-act="media">view/play</span> <span style="cursor:pointer;color:#8ab4f8" data-act="dl">download</span> ' : '') +
      (m.media && String(m.id).indexOf('media:') !== 0 ? (mediaStored(m.id) ? '<span style="color:#7fd99a" title="The attachment is saved in WAS history">\u2714 saved</span> ' : '<span style="color:#ffd180" title="Not saved yet; view/play or download fetches it while WhatsApp\u2019s servers keep it">not saved</span> ') : '') +
      '<span style="cursor:pointer;color:#8ab4f8" data-act="copy">copy</span> ' +
      '<span style="cursor:pointer;color:#ff8a80" data-act="del">delete</span></span>' +
      '<b><bdi>' + esc(L.who) + '</bdi></b> \u00b7 ' +
      (L.canOpen ? '<span style="' + LINK + '" data-act="jump-chat" title="Open this chat"><bdi>' + esc(L.where) + '</bdi></span>' : '<span style="color:#999"><bdi>' + esc(L.where) + '</bdi></span>') + '<br>' +
      (m.deletedAt ? '<b style="color:#ff8a80">Deleted ' + esc(fmt(m.deletedAt)) + '</b><br>' : '') +
      (m.editedAt ? '<b style="color:#ffd180">Edited ' + esc(fmt(m.editedAt)) + '</b><br>' : '') +
      (m.ts ? '<span style="color:#999">sent ' + esc(fmt(m.ts)) + '</span><br>' : '') +
      '<div ' + (L.canOpen ? 'data-act="jump-msg" style="cursor:pointer" title="Jump to this message in WhatsApp"' : '') + '>';
    (m.versions || []).forEach(function (v) { var vt = String(v.text || ''); if (vt.length > 300) vt = vt.slice(0, 300) + '...'; h += '<div>' + esc(v.kind) + ' ' + esc(fmt(v.at)) + ': ' + esc(vt) + '</div>'; });
    return h + '</div><div style="clear:both"></div></div>';
  }
  function virtSchedule() { if (virtRaf) return; virtRaf = requestAnimationFrame(function () { virtRaf = 0; virtUpdate(false); }); }
  function virtUpdate(force) {
    if (!panelEl || !virt) return;
    var list = panelEl.querySelector('#was-list'); if (!list) return;
    var n = virt.msgs.length;
    if (!n) { list.textContent = 'No entries match. Only messages seen while the script runs are captured.'; return; }
    var top = list.querySelector('[data-vtop]'), rows = list.querySelector('[data-vrows]'), bot = list.querySelector('[data-vbot]');
    if (!rows) { list.innerHTML = '<div data-vtop></div><div data-vrows></div><div data-vbot></div>'; top = list.firstChild; rows = top.nextSibling; bot = rows.nextSibling; force = true; }
    var est = virt.est, hs = virt.h;
    var vt = panelEl.scrollTop - list.offsetTop, vh = panelEl.clientHeight || 600;
    var lo = vt - 800, hi = vt + vh + 800, y = 0, start = 0;
    while (start < n - 1 && y + (hs[start] || est) < lo) { y += hs[start] || est; start++; }
    var topPad = y, end = start;
    while (end < n && (y < hi || end - start < 20)) { y += hs[end] || est; end++; }
    if (!force && start === virt.start && end === virt.end) return;
    virt.start = start; virt.end = end;
    var html = '';
    for (var i = start; i < end; i++) html += rowHtml(virt.msgs[i], virt.labels[i], i);
    top.style.height = topPad + 'px';
    rows.innerHTML = html;
    // measure what was rendered, refine the estimate for the rest
    var kids = rows.children, sum = 0, cnt = 0;
    for (var k = 0; k < kids.length; k++) { var hh = kids[k].offsetHeight; if (hh) { hs[start + k] = hh; sum += hh; cnt++; } }
    if (cnt) { virt.measured += cnt; virt.mSum += sum; virt.est = Math.max(40, Math.round(virt.mSum / virt.measured)); }
    var rest = 0; for (var j = end; j < n; j++) rest += hs[j] || virt.est;
    bot.style.height = rest + 'px';
  }
  function renderHistory() {
    if (!panelEl || !hfLoaded) return;
    var token = ++histToken;
    filterRecords().then(function (r) {
      if (!panelEl || token !== histToken) return; // a newer render superseded this one
      var msgs = r.msgs, labels = r.labels;
      window.__wasFiltered = msgs;
      var countEl = panelEl.querySelector('#was-count');
      if (countEl) countEl.textContent = msgs.length + ' entries match';
      var ex = panelEl.querySelector('#was-export'), dl = panelEl.querySelector('#was-del-filtered');
      if (ex) ex.textContent = 'Export filtered (' + msgs.length + ') \u25BE';
      if (dl) dl.textContent = 'Delete filtered (' + msgs.length + ')';
      var fm = panelEl.querySelector('#was-fetch-missing'), nMiss = missingMedia(msgs).length;
      if (fm) { fm.textContent = 'Fetch missing media (' + nMiss + ')'; fm.disabled = !nMiss; fm.style.opacity = nMiss ? '' : '.5'; }
      var keepScroll = virt && virt.msgs.length && panelEl.scrollTop;
      virt = { msgs: msgs, labels: labels, h: new Array(msgs.length), est: (virt && virt.est) || 90, measured: 0, mSum: 0, start: -1, end: -1 };
      var list = panelEl.querySelector('#was-list'); if (list) list.textContent = '';
      if (!keepScroll) panelEl.scrollTop = Math.min(panelEl.scrollTop, list ? list.offsetTop : 0);
      virtUpdate(true);
    });
  }
  // One delegated handler for every row action (rows come and go as you scroll).
  function onListClick(e) {
    var act = e.target.closest && e.target.closest('[data-act]'); if (!act || !virt) return;
    var row = act.closest('[data-i]'); if (!row) return;
    var i = +row.getAttribute('data-i'), m = virt.msgs[i]; if (!m) return;
    var what = act.getAttribute('data-act');
    var mediaBlob = function () {
      if (m.blob instanceof Blob) return Promise.resolve(m.blob);
      if (String(m.text || '').indexOf('data:') === 0) return dataURLToBlob(m.text); // records from v6.2
      var base = String(m.id).replace(/^media:/, '');
      if (!isSerializedId(base)) return downloadBlob(base, m.chatId);
      return idb.get(base).then(function (r) { return getMediaFor(base, r || m, 'manual'); });
    };
    if (what === 'ignore') toggleIgnore(m).then(renderHistory);
    else if (what === 'rules') { var key = recordKey(m); if (key) showChatOverride(key); else if (recordKind(m)) showKindOverride(recordKind(m)); else toast('This entry has no chat to attach rules to'); }
    else if (what === 'export') { var ck = recordKey(m) || m.chatId; if (!ck) return toast('This entry has no chat'); resolveKey(ck).then(function () { exportMenu(act, 'Export ' + plain(keyLabel(ck)), function () { return chatRecords(ck); }, 'chat-' + plain(keyLabel(ck)), 'Whole chat: ' + plain(keyLabel(ck)) + ' (all captured entries, filters not applied)'); }); }
    else if (what === 'jump-chat') jumpToChat(m.chatId);
    else if (what === 'jump-msg') { var sel = window.getSelection && window.getSelection(); if (sel && String(sel).length) return; jumpToMsg(m); }
    else if (what === 'media') mediaBlob().then(openBlob).catch(function (er) { waInfo('Media unavailable (deleted or never downloaded): ' + er.message); });
    else if (what === 'dl') mediaBlob().then(function (b) { saveBlob(b); }).catch(function (er) { waInfo('Media unavailable: ' + er.message); });
    else if (what === 'copy') copyRecord(m, mediaBlob);
    else if (what === 'del') waConfirm('Delete this entry?', function () { idb.del(m.id).then(function () { return idb.delEventsFor([m.id]); }).then(renderHistory); });
  }

  // ---------- Edited / deleted index ----------
  // Which messages WAS captured as edited or deleted, keyed by the bare message hash (what WhatsApp puts in data-id).
  // Lets the chat "History" button work in any WhatsApp language and DOM version, without reading WhatsApp's labels.
  var histIdx = {}, histDecorateTimer = null;
  function histKey(id) { id = String(id || ''); return id.indexOf('media:') === 0 ? '' : bareId(id); }
  function histFlags(rec) {
    if (!rec || !rec.id) return null;
    var vs = (rec.versions || []).filter(function (v) { return v && v.kind !== 'media' && v.kind !== 'media-skipped'; });
    var e = !!rec.editedAt || vs.length > 1, d = !!rec.deletedAt;
    return e || d ? { id: rec.id, e: e, d: d, n: vs.length } : null;
  }
  function histNote(rec) {
    var k = histKey(rec && rec.id); if (!k) return;
    var f = histFlags(rec), had = histIdx[k];
    if (f) histIdx[k] = f; else delete histIdx[k];
    if (f || had) scheduleDecorate();
  }
  function histForget(id) { var k = histKey(id); if (k && histIdx[k] && histIdx[k].id === id) { delete histIdx[k]; scheduleDecorate(); } }
  function rebuildHistIdx() {
    return idb.all().then(function (all) {
      var idx = {}; mediaIdx = {}; fhIdx = {};
      (all || []).forEach(function (r) { var k = histKey(r.id), f = histFlags(r); if (k && f) idx[k] = f; mediaNote(r); });
      histIdx = idx; scheduleDecorate(); return Object.keys(idx).length;
    });
  }
  function scheduleDecorate() { clearTimeout(histDecorateTimer); histDecorateTimer = setTimeout(function () { try { if (document.body) decorate(); } catch (e) { logE('decorate error', e); } }, 250); }
  // WhatsApp's own model, as a fallback for messages WAS did not capture (button then explains nothing was captured).
  function modelEditState(m) {
    try {
      if (!m) return '';
      if (m.type === 'revoked' || m.subtype === 'sender_revoke' || m.subtype === 'admin_revoke') return 'deleted';
      if (m.latestEditMsgKey || m.latestEditSenderTimestampMs || m.editMsgType) return 'edited';
    } catch (e) {}
    return '';
  }
  var EDITED_RE = /(^|[^\w])Edited([^\w]|$)|\u05e0\u05e2\u05e8\u05db/; // "Edited" / Hebrew "\u05e0\u05e2\u05e8\u05db\u05d4"
  // All WAS buttons for a message live in one flex bar, placed clear of WhatsApp's own hover controls
  // (the react + \u25BE menu that appear just outside the bubble), so nothing overlaps - ours or WhatsApp's.
  var WA_CTRL_CLEAR = 56; // px of clearance past the bubble edge
  function placeButtons(node, bubble) {
    // Guard: if someone passes a tiny inner control, measure the real message bubble instead.
    var realBubble = node.querySelector('.message-in, .message-out, [data-testid="msg-container"]');
    if (realBubble && (!bubble || (bubble !== realBubble && bubble.getBoundingClientRect().width < realBubble.getBoundingClientRect().width * 0.6))) bubble = realBubble;
    var bar = node.querySelector(':scope > [data-was-bar]');
    if (!bar) {
      bar = document.createElement('div'); bar.setAttribute('data-was-bar', '1');
      bar.style.cssText = 'position:absolute;top:2px;display:flex;gap:4px;z-index:99999;white-space:nowrap';
      if (!node.style.position) node.style.position = 'relative';
      node.style.overflow = 'visible';
      node.appendChild(bar);
    }
    var nr = node.getBoundingClientRect(), br = (bubble || node).getBoundingClientRect();
    var roomRight = Math.min(innerWidth, nr.right) - br.right, roomLeft = br.left - Math.max(0, nr.left);
    if (roomRight >= WA_CTRL_CLEAR + 70 || roomRight >= roomLeft) { bar.style.left = Math.round(br.right - nr.left + WA_CTRL_CLEAR) + 'px'; bar.style.right = 'auto'; node.dataset.wasSide = 'right'; }
    else { bar.style.right = Math.round(nr.right - br.left + WA_CTRL_CLEAR) + 'px'; bar.style.left = 'auto'; node.dataset.wasSide = 'left'; }
    return bar;
  }

  // ---------- Voice / media detection + native play guard ----------
  var PLAYED_TYPES = { ptt: 1, ptv: 1 };                  // messages that send a "played" receipt (voice notes, round video notes)
  function msgMediaKind(node, domId) {
    var m = msgModel(domId), t = m && m.type;
    if (t) {
      if (t === 'ptt' || t === 'audio') return 'audio';
      if (t === 'image' || t === 'video' || t === 'gif' || t === 'ptv' || t === 'document' || t === 'sticker') return 'media';
      if (t !== 'unknown') return '';
    }
    if (node.querySelector(AUDIO_SEL + ', audio, [data-icon="audio-play"], [data-icon="audio-pause"], [data-icon^="ptt"]')) return 'audio';
    var med = node.querySelector(MEDIA_SEL);
    return med && !isOurs(med) && !med.closest('[data-was]') ? 'media' : '';
  }
  function playedHooked() { return state.hooks.indexOf('WA.played.markPlayed') > -1; }
  var PLAY_LABEL_RE = /play|\u05d4\u05e4\u05e2\u05dc|reproduc|lire|abspielen|riprodu|\u0432\u043e\u0441\u043f\u0440\u043e\u0438\u0437\u0432|\u062a\u0634\u063a\u064a\u0644|oynat|putar/i;
  function looksLikePlay(ctl) {
    if (!ctl || !ctl.getAttribute) return false;
    var icon = ctl.getAttribute('data-icon') || (ctl.querySelector && ctl.querySelector('[data-icon]') && ctl.querySelector('[data-icon]').getAttribute('data-icon')) || '';
    if (/pause/i.test(icon)) return false;
    return PLAY_LABEL_RE.test((ctl.getAttribute('aria-label') || '') + ' ' + (ctl.getAttribute('title') || '') + ' ' + icon) || !!(ctl.matches && ctl.matches(PLAY_SEL));
  }
  function findNativePlay(node) {
    return [].filter.call(node.querySelectorAll('button, [role="button"], [aria-label], [data-icon]'), function (el) { return !isOurs(el) && !el.closest('[data-was]') && looksLikePlay(el); })[0] || null;
  }
  function isPlayedTypeNode(node) {
    var m = msgModel(node.getAttribute('data-id'));
    if (m && m.type && m.type !== 'unknown') return !!PLAYED_TYPES[m.type];
    return !!node.querySelector(AUDIO_SEL + ', [data-icon="audio-play"], [data-icon^="ptt"]');
  }
  var guardBypass = false;
  function nativeClick(el) { guardBypass = true; try { el.click(); } finally { guardBypass = false; } }
  // Stealth on + "played" receipt not blocked (still loading, or a WhatsApp update broke the hook): ask before
  // WhatsApp's own player starts a voice note / round video note.
  function onNativePlayClick(e) {
    if (guardBypass || !state.on || !prefs.guardNativePlay || playedHooked()) return;
    var t = e.target; if (!t || !t.closest || isOurs(t) || t.closest('[data-was]')) return;
    var node = t.closest('[data-id]'); if (!node || isOurs(node)) return;
    var ctl = t.closest('button, [role="button"], [aria-label], [data-icon]');
    if (!ctl || !node.contains(ctl) || !looksLikePlay(ctl) || !isPlayedTypeNode(node)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var id = node.getAttribute('data-id');
    log('native play intercepted (played receipt not blocked right now)');
    waChoice('The \u201cplayed\u201d receipt is not blocked right now (WAS is still loading, or a WhatsApp update broke the hook).\n\nPlaying this in WhatsApp\u2019s own player may tell the sender you played it.', [
      ['Listen with WAS (no receipt)', '#128c4a', function () { downloadBlob(id).then(playBlob).catch(function (er) { waInfo('Stealth play failed: ' + er.message); }); }],
      ['Play in WhatsApp anyway', '#f15c6d', function () { nativeClick(ctl); }],
      ['Cancel', '#2a3942', noop]
    ]);
  }
  document.addEventListener('click', onNativePlayClick, true);

  // ---------- Media ----------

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
        var arr = function (c) { return c ? (c.getModelsArray ? c.getModelsArray() : (c.models || [])) : []; };
        var add = function (m) { var k = m && m.id && (m.id.id || bareId(serialize(m.id))); if (k && !msgIndex[k]) msgIndex[k] = m; };
        arr(store).forEach(add);
        // Statuses live in WhatsApp's status store (one entry per contact, each with its own message list), not always in MsgStore.
        var sv = window.WPP.whatsapp.StatusV3Store;
        if (sv) arr(sv).forEach(function (st) { arr(st && st.msgs).forEach(add); });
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
  // Media for a message (View / Download / Listen and the API): the copy in history first, then WhatsApp (its cache or its
  // own download), then the keys WAS saved with the message (works after deletion, or when the chat isn't loaded).
  // In-chat Listen / View / Download. Resolves through the stealth chain (stored -> WhatsApp cache -> keys -> wa-js),
  // so captured media never touches the sender. For a serialized id this is getMediaFor; otherwise fall back to wa-js.
  function downloadBlob(messageId, chatId) {
    var full = fullId(messageId) || messageId;
    if (isSerializedId(full)) return idb.get(full).then(function (rec) { return getMediaFor(full, rec, 'manual'); }).catch(function (e) { throw /^This /.test(e && e.message) ? e : mediaErr(messageId, e); });
    return downloadBlobRaw(messageId, chatId).catch(function (e) { throw mediaErr(messageId, e); });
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
  var CONFIG_FORMAT = 3; // 1 = pre-6.9 (status/channel as capture categories, separate ignore list); 2 = rules only; 3 = rules + every other setting
  // Preferences (settings key 'prefs'): switches and tunables that are not capture rules.
  var PREF_LIMITS = { logMax: [50, 5000, 400], sweepMinutes: [0, 1440, 60], rescanMax: [0, 50, 10], autorunDelaySec: [0, 600, 30] };
  var CHAT_BUTTONS = ['listen', 'media', 'history', 'receipts', 'styled', 'card'];
  var AUTO_MEDIA = ['wa', 'all', 'off'];
  function defaultPrefs() { return { exportEmbed: true, stealthOn: true, badge: true, guardNativePlay: true, chatButtons: { listen: true, media: true, history: true, receipts: true, styled: true, card: true }, styledText: { preset: 1, opts: {}, heading: '' }, autoMedia: 'wa', rescueDeleted: true, logMax: 400, sweepMinutes: 60, rescanMax: 10, autorunDelaySec: 30 }; }
  function normalizePrefs(v) {
    var p = defaultPrefs(); v = v && typeof v === 'object' ? v : {};
    ['exportEmbed', 'stealthOn', 'badge', 'guardNativePlay', 'rescueDeleted'].forEach(function (k) { if (typeof v[k] === 'boolean') p[k] = v[k]; });
    if (v.chatButtons && typeof v.chatButtons === 'object') CHAT_BUTTONS.forEach(function (k) { if (typeof v.chatButtons[k] === 'boolean') p.chatButtons[k] = v.chatButtons[k]; });
    if (AUTO_MEDIA.indexOf(v.autoMedia) > -1) p.autoMedia = v.autoMedia;
    p.styledText = normalizeStyled(v.styledText);
    Object.keys(PREF_LIMITS).forEach(function (k) { var L = PREF_LIMITS[k], n = Math.round(+v[k]); if (v[k] != null && v[k] !== '' && isFinite(n)) p[k] = Math.max(L[0], Math.min(L[1], n)); });
    return p;
  }
  var prefs = defaultPrefs();
  function loadPrefs() { return idb.getSetting('prefs').then(function (r) { prefs = normalizePrefs(r && r.v); return prefs; }); }
  function savePrefs() { return idb.putSetting('prefs', prefs); }
  // Runtime effect of the tunables (safe to call any time).
  var sweepTimer = null;
  function applyPrefs() {
    LOG_MAX = prefs.logMax; if (logBuf.length > LOG_MAX) logBuf.splice(0, logBuf.length - LOG_MAX);
    WA_SCAN_MAX = prefs.rescanMax;
    clearInterval(sweepTimer); sweepTimer = null;
    if (prefs.sweepMinutes > 0) sweepTimer = setInterval(function () { if (config) pruneRetention(); }, prefs.sweepMinutes * 60000);
  }
  function setPref(k, v) { var o = {}; o[k] = v; prefs = normalizePrefs(Object.assign({}, prefs, o)); applyPrefs(); if (k === 'chatButtons') scheduleDecorate(); return savePrefs(); }
  function setStealth(on) { state.on = !!on; prefs.stealthOn = state.on; savePrefs(); if (state.on) applyPresence(); updateBadge(); log(state.on ? 'stealth ON' : 'stealth OFF (saved)'); }
  function setBadge(show) { state.badge = !!show; prefs.badge = state.badge; savePrefs(); updateBadge(); if (!state.badge) toast('Badge hidden \u2014 Ctrl+Alt+W brings WAS back'); }
  // Everything that is a setting, besides the rules config. Kept in one place so Settings, export and import agree.
  function collectSettings() {
    return idb.getSetting('snippets').then(function (r) {
      return {
        theme: state.theme, debug: state.debug,
        historyFilters: { show: hf.show.slice(), kind: hf.kind.slice(), cat: hf.cat.slice(), ignored: hf.ignored },
        exportEmbed: prefs.exportEmbed !== false,
        stealthOn: state.on, badge: state.badge, guardNativePlay: prefs.guardNativePlay, chatButtons: Object.assign({}, prefs.chatButtons),
        media: { auto: prefs.autoMedia, rescueDeleted: prefs.rescueDeleted },
        styledText: normalizeStyled(prefs.styledText),
        advanced: { logMax: prefs.logMax, sweepMinutes: prefs.sweepMinutes, rescanMax: prefs.rescanMax, autorunDelaySec: prefs.autorunDelaySec },
        snippets: ((r && r.v) || []).map(function (x) { return { name: x.name, code: x.code, autorun: !!x.autorun, updatedAt: x.updatedAt }; })
      };
    });
  }
  // Apply imported settings. Snippets arrive with autorun OFF, so importing a file never runs code by itself.
  function applySettings(st) {
    if (!st || typeof st !== 'object') return Promise.resolve({ snippets: 0 });
    var jobs = [], out = { snippets: 0, autorunDisabled: 0 };
    if (st.theme === 'light' || st.theme === 'dark') { applyTheme(st.theme); jobs.push(idb.putSetting('theme', st.theme)); }
    if (typeof st.debug === 'boolean' && st.debug !== state.debug) setDebug(st.debug);
    if (st.historyFilters && typeof st.historyFilters === 'object') {
      var keep = function (arr, allowed) { return Array.isArray(arr) ? arr.filter(function (x) { return allowed.indexOf(x) > -1; }) : null; };
      var f = st.historyFilters;
      hf.show = keep(f.show, SHOW_OPTS.map(function (o) { return o[0]; })) || hf.show;
      hf.kind = keep(f.kind, KINDS) || hf.kind; hf.cat = keep(f.cat, CATS) || hf.cat;
      if (/^(hide|show|only)$/.test(f.ignored)) hf.ignored = f.ignored;
      hfLoaded = true; saveFilters();
    }
    if (typeof st.exportEmbed === 'boolean') prefs.exportEmbed = st.exportEmbed;
    if (typeof st.guardNativePlay === 'boolean' || (st.chatButtons && typeof st.chatButtons === 'object')) { prefs = normalizePrefs(Object.assign({}, prefs, { guardNativePlay: st.guardNativePlay, chatButtons: Object.assign({}, prefs.chatButtons, st.chatButtons || {}) })); scheduleDecorate(); }
    if (st.media && typeof st.media === 'object') prefs = normalizePrefs(Object.assign({}, prefs, { autoMedia: st.media.auto, rescueDeleted: st.media.rescueDeleted }));
    if (st.styledText && typeof st.styledText === 'object') prefs = normalizePrefs(Object.assign({}, prefs, { styledText: st.styledText }));
    if (st.advanced && typeof st.advanced === 'object') { prefs = normalizePrefs(Object.assign({}, prefs, st.advanced)); applyPrefs(); }
    jobs.push(savePrefs());
    if (typeof st.stealthOn === 'boolean' && st.stealthOn !== state.on) { setStealth(st.stealthOn); out.stealthChanged = st.stealthOn ? 'on' : 'off'; }
    if (typeof st.badge === 'boolean' && st.badge !== state.badge) setBadge(st.badge);
    if (Array.isArray(st.snippets) && st.snippets.length) {
      jobs.push(idb.getSetting('snippets').then(function (r) {
        var list = (r && r.v) || [];
        st.snippets.forEach(function (x) {
          if (!x || typeof x.name !== 'string' || typeof x.code !== 'string') return;
          if (x.autorun) out.autorunDisabled++;
          var ex = list.filter(function (y) { return y.name === x.name; })[0];
          if (ex) { ex.code = x.code; ex.autorun = false; ex.updatedAt = nowISO(); } else list.push({ name: x.name, code: x.code, autorun: false, updatedAt: nowISO() });
          out.snippets++;
        });
        dbg.snippets = list;
        return idb.putSetting('snippets', list);
      }));
    }
    return Promise.all(jobs).then(function () { if (panelEl) { showPanel(); showPanel(); } return out; });
  }
  function exportConfig() {
    return collectSettings().then(function (st) {
      var data = { app: 'wa-stealth-config', version: CONFIG_FORMAT, scriptVersion: VERSION, exportedAt: nowISO(), config: config, settings: st };
      saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'was-config-' + Date.now() + '.json');
      toast('Settings exported');
      return data;
    });
  }
  // Accepts a config export (v1 or v2), a bare config object, or a File of either. Rejects history/cache files.
  function parseConfigInput(d) {
    if (typeof d === 'string') d = JSON.parse(d);
    if (!d || typeof d !== 'object') throw new Error('not a WAS config file');
    if (d.app === 'wa-stealth' || Array.isArray(d.messages)) throw new Error('this is a history/cache export - use Import cache');
    if (d.app && d.app !== 'wa-stealth-config') throw new Error('not a WAS config file (app: ' + d.app + ')');
    var c = d.config || d;
    if (!c.global && !c.overrides && !c.kinds) throw new Error('not a WAS config file (no global/kinds/overrides)');
    return { config: normalizeConfig(c), settings: d.app === 'wa-stealth-config' && d.settings && typeof d.settings === 'object' ? d.settings : null };
  }
  // Resolves to the new config; result.imported tells what else came in (settings, snippets, autorun switched off).
  function importConfig(fileOrObj) {
    var read = (fileOrObj && typeof fileOrObj.text === 'function') ? fileOrObj.text() : Promise.resolve(fileOrObj);
    var parsed;
    return read.then(function (d) { parsed = parseConfigInput(d); config = parsed.config; return saveConfig(); })
      .then(function () { configChanged(true); applyPresence(); updateBadge(); return applySettings(parsed.settings); })
      .then(function (extra) { lastConfigImport = { settings: !!parsed.settings, snippets: extra.snippets, autorunDisabled: extra.autorunDisabled, stealthChanged: extra.stealthChanged }; return config; });
  }
  var lastConfigImport = null;
  function configImportSummary() {
    var r = lastConfigImport || {};
    return 'Settings imported' + (r.stealthChanged === 'off' ? '. WARNING: the file turned stealth OFF \u2014 receipts will be sent until you turn it back on' : '') + (r.settings ? ' (rules, presence, theme, debug, stealth, badge, in-chat buttons, play guard, advanced, history filters, export option' + (r.snippets ? ', ' + r.snippets + ' snippet' + (r.snippets === 1 ? '' : 's') : '') + ')' : ' (rules only: older file)') +
      (r.autorunDisabled ? '. ' + r.autorunDisabled + ' snippet' + (r.autorunDisabled === 1 ? ' was' : 's were') + ' set to autorun in the file; autorun is off here until you turn it on in Debug > JS.' : '.');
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
      hf = defaultFilters(); hfLoaded = true; prefs = defaultPrefs(); applyPrefs(); state.on = true; applyPresence();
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
        inp.onchange = function () { if (inp.value === '') delete o[field]; else o[field] = Math.max(0, +inp.value || 0); save(false); offerPruneAfterRuleChange(); };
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

  // ----- General: stealth switch, badge, debug, history filters, export option, snippets -----
  function renderGeneralSection(sec, btn) {
    var gs = sec('General');
    var chk = function (label, val, hint, onChange) {
      var l = document.createElement('label'); l.style.cssText = 'display:flex;gap:8px;align-items:flex-start;margin:4px 0;color:#d1d7db';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !!val; cb.style.marginTop = '2px';
      cb.onchange = function () { onChange(cb.checked); };
      var t = document.createElement('span'); t.textContent = label; if (hint) { var h = document.createElement('div'); h.style.cssText = 'color:#8696a0;font-size:11px'; h.textContent = hint; t.appendChild(h); }
      l.appendChild(cb); l.appendChild(t); return l;
    };
    gs.appendChild(chk('Stealth on (block read / seen / played receipts; ghost and typing rules apply)', state.on, 'Remembered across reloads. While off, WAS reminds you at every page load.', function (v) { setStealth(v); toast(v ? 'Stealth on' : 'Stealth OFF \u2014 receipts will be sent'); }));
    gs.appendChild(chk('Show the \uD83D\uDE0E badge', state.badge, 'Remembered. Double-clicking the badge also hides it. Ctrl+Alt+W always brings it back and opens WAS.', function (v) { setBadge(v); }));
    var ib = document.createElement('div'); ib.style.cssText = 'margin:6px 0 2px;color:#d1d7db'; ib.textContent = 'In-chat buttons (next to messages, and in the message bar):'; gs.appendChild(ib);
    var ibg = document.createElement('div'); ibg.style.cssText = 'display:flex;gap:14px;flex-wrap:wrap;margin:0 0 4px 22px';
    [['listen', 'Listen (voice notes)'], ['media', 'View / Download (media)'], ['history', 'History (edited / deleted)'], ['receipts', '\u2713 Receipts (mark read / played)'], ['styled', 'Stylized text (message bar, left of the mic)'], ['card', 'Link card (message bar, left of Stylized text)']].forEach(function (p) {
      var l = document.createElement('label'); l.style.cssText = 'display:flex;gap:6px;align-items:center;color:#d1d7db';
      var c = document.createElement('input'); c.type = 'checkbox'; c.checked = prefs.chatButtons[p[0]] !== false;
      c.onchange = function () { var o = Object.assign({}, prefs.chatButtons); o[p[0]] = c.checked; setPref('chatButtons', o).then(function () { toast('Saved'); }); };
      l.appendChild(c); l.appendChild(document.createTextNode(p[1])); ibg.appendChild(l);
    });
    gs.appendChild(ibg);
    var ibh = document.createElement('div'); ibh.style.cssText = 'color:#8696a0;font-size:11px;margin:0 0 4px 22px'; ibh.textContent = 'None of these is needed for stealth: WhatsApp\u2019s own player and viewer are covered by the receipt hooks and the receipt filter, and media WhatsApp downloads is saved automatically (Media capture below). Listen / View / Download open the saved copy, or fetch it if WhatsApp never downloaded it. \u2713 appears only on messages with a receipt still unsent; select several messages in WhatsApp to mark them in bulk. Stylized text turns formatted text into an image and adds it to your draft; its last preset and options are remembered. Link card fetches a link\u2019s preview (optionally with another click destination / domain label) and sends it to the open chat only after you confirm.'; gs.appendChild(ibh);
    gs.appendChild(chk('Ask before WhatsApp\u2019s own play button on voice notes when the \u201cplayed\u201d receipt isn\u2019t blocked', prefs.guardNativePlay !== false, 'Only kicks in while WAS is still loading or if a WhatsApp update broke the hook; otherwise WhatsApp\u2019s player is already covered.', function (v) { setPref('guardNativePlay', v).then(function () { toast('Saved'); }); }));
    gs.appendChild(renderMediaCapture(chk));
    gs.appendChild(chk('Debug mode (console, DOM inspector, JS runner, tests)', state.debug, null, function (v) { setDebug(v); }));
    gs.appendChild(chk('HTML exports: embed stored media by default', prefs.exportEmbed !== false, 'The checkbox in each export menu starts from this.', function (v) { prefs.exportEmbed = v; savePrefs(); toast('Saved'); }));
    var fl = document.createElement('div'); fl.style.cssText = 'display:flex;gap:8px;align-items:center;margin:6px 0;color:#d1d7db;flex-wrap:wrap';
    var ft = document.createElement('span'); ft.style.cssText = 'flex:1;min-width:200px'; ft.textContent = 'History filters: ' + filterSummary().replace(/\n/g, ' \u00b7 ');
    fl.appendChild(ft);
    fl.appendChild(btn('Reset filters', function () { hf = defaultFilters(); hfLoaded = true; saveFilters(); ft.textContent = 'History filters: ' + filterSummary().replace(/\n/g, ' \u00b7 '); if (panelEl) { showPanel(); showPanel(); } toast('Filters reset'); }));
    gs.appendChild(fl);
    var sn = document.createElement('div'); sn.style.cssText = 'display:flex;gap:8px;align-items:center;margin:6px 0;color:#d1d7db';
    var stx = document.createElement('span'); stx.style.cssText = 'flex:1'; stx.textContent = 'Debug JS snippets: loading\u2026';
    idb.getSetting('snippets').then(function (r) { var l = (r && r.v) || []; var a = l.filter(function (x) { return x.autorun; }); stx.textContent = 'Debug JS snippets: ' + l.length + (l.length ? ' (' + a.length + ' autorun' + (a.length ? ': ' + a.map(function (x) { return x.name; }).join(', ') : '') + ')' : ''); });
    sn.appendChild(stx);
    sn.appendChild(btn('Manage in Debug \u2192', function () { var o = document.getElementById('wa-stealth-settings'); if (o && o.__close) o.__close(); if (!state.debug) setDebug(true); setTimeout(function () { dbg.tab = 'js'; renderDebugTab(); }, 50); }));
    gs.appendChild(sn);
    return gs;
  }
  // ----- Media capture + receipt filter status -----
  function renderMediaCapture(chk) {
    var box = document.createElement('div'); box.style.cssText = 'margin:8px 0 4px';
    var row = document.createElement('label'); row.style.cssText = 'display:flex;gap:8px;align-items:center;color:#d1d7db';
    var sp = document.createElement('span'); sp.style.cssText = 'flex:1'; sp.textContent = 'Media capture (voice notes, video notes, photos, videos, documents, stickers)';
    var sel = document.createElement('select'); sel.style.cssText = UI_S;
    [['wa', 'Save what WhatsApp downloads'], ['all', 'Save everything (download what WhatsApp didn\u2019t)'], ['off', 'Off (only when I click View / Download / Listen)']].forEach(function (p) { var o = document.createElement('option'); o.value = p[0]; o.textContent = p[1]; sel.appendChild(o); });
    sel.value = prefs.autoMedia; sel.onchange = function () { setPref('autoMedia', sel.value).then(function () { toast('Saved'); }); };
    row.appendChild(sp); row.appendChild(sel); box.appendChild(row);
    var h = document.createElement('div'); h.style.cssText = 'color:#8696a0;font-size:11px;margin:2px 0 4px 0';
    h.textContent = 'Follows the capture rules and size limits (global, per chat kind, per chat). Downloading media sends nothing to the sender. View-once media is never saved. The download keys of each captured message are kept, so media WhatsApp never downloaded or has dropped from its cache can still be fetched while WhatsApp\u2019s servers keep it (usually a few weeks).';
    box.appendChild(h);
    box.appendChild(chk('Rescue media of deleted messages (fetch it right away if it wasn\u2019t saved yet)', prefs.rescueDeleted !== false, null, function (v) { setPref('rescueDeleted', v).then(function () { toast('Saved'); }); }));
    var st = document.createElement('div'); st.style.cssText = 'color:#8696a0;font-size:11px;margin:4px 0 0';
    st.textContent = 'Receipt filter: ' + (rcptFilterActive() ? 'active' : 'not found yet') + ' \u00b7 media taps: ' + (state.lru || state.blobCache ? [state.lru && 'WhatsApp media store', state.blobCache && 'blob cache'].filter(Boolean).join(' + ') : 'not found yet') +
      ' \u00b7 outbound messages (this session): ' + outbound.sends;
    box.appendChild(st);
    return box;
  }
  // ----- Advanced tunables -----
  function renderAdvancedSection(sec) {
    var as = sec('Advanced', 'Fine-tuning. Defaults suit almost everyone.');
    var rows = [
      ['logMax', 'Log lines kept (Debug console, survives reloads)', 'lines'],
      ['sweepMinutes', 'Run retention / size rules every (0 = only manually)', 'minutes'],
      ['rescanMax', 'Retries to find WhatsApp\u2019s receipt modules after load', 'scans'],
      ['autorunDelaySec', 'Run autorun snippets after (if wa-js never reports ready)', 'seconds']
    ];
    rows.forEach(function (r) {
      var L = PREF_LIMITS[r[0]];
      var row = document.createElement('label'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:4px 0';
      var sp = document.createElement('span'); sp.style.cssText = 'flex:1;color:#d1d7db'; sp.textContent = r[1];
      var inp = document.createElement('input'); inp.type = 'number'; inp.min = String(L[0]); inp.max = String(L[1]); inp.value = prefs[r[0]]; inp.style.cssText = UI_S + ';width:90px'; inp.title = L[0] + '\u2013' + L[1] + ' ' + r[2] + ', default ' + L[2];
      var unit = document.createElement('span'); unit.style.cssText = 'color:#8696a0;width:56px'; unit.textContent = r[2];
      inp.onchange = function () { setPref(r[0], inp.value === '' ? L[2] : inp.value).then(function () { inp.value = prefs[r[0]]; toast('Saved'); }); };
      row.appendChild(sp); row.appendChild(inp); row.appendChild(unit); as.appendChild(row);
    });
    var rd = document.createElement('div'); rd.style.cssText = 'margin-top:4px';
    var b = document.createElement('button'); b.textContent = 'Restore advanced defaults'; b.style.cssText = UI_B;
    b.onclick = function () { var d = defaultPrefs(); ['logMax', 'sweepMinutes', 'rescanMax', 'autorunDelaySec'].forEach(function (k) { prefs[k] = d[k]; }); applyPrefs(); savePrefs().then(function () { var o = document.getElementById('was-set-body'); if (o) renderSettings(o); toast('Advanced defaults restored'); }); };
    rd.appendChild(b); as.appendChild(rd);
    return as;
  }
  // ----- Presence & last seen -----
  function presenceStatusText() {
    var on = state.on, p = config.presence || {};
    var online = state.waMarkers.online ? (on && p.ghost ? 'never shown online from Web' : 'normal') : 'online module not found';
    var typing = state.waMarkers.typing ? (on && p.hideTyping ? 'hidden' : 'shown') : 'typing module not found';
    return 'Online: ' + online + ' \u00b7 Typing / recording: ' + typing + ' \u00b7 ' + state.presenceBlocked + ' presence updates blocked';
  }
  function setPresence(patch) {
    config.presence = Object.assign({ ghost: true, hideTyping: true }, config.presence || {}, patch || {});
    configChanged(true); applyPresence(); updateBadge();
    return Object.assign({}, config.presence);
  }
  // Last seen of a chat as WhatsApp gives it to you (respects their setting and WhatsApp's reciprocity rule).
  function checkLastSeen(jid) {
    var C = window.WPP && window.WPP.chat;
    if (!jid) return Promise.reject(new Error('Open a 1:1 chat first'));
    if (jidKind(jid) !== 'dm') return Promise.reject(new Error('Last seen exists only for 1:1 chats'));
    if (!C || !C.getLastSeen) return Promise.reject(new Error('wa-js getLastSeen unavailable'));
    return Promise.resolve(C.getLastSeen(jid)).then(function (t) {
      var ch = C.get && C.get(jid), pres = ch && ch.presence, online = !!(pres && (pres.isOnline || (pres.chatstate && pres.chatstate.type === 'available')));
      return { jid: jid, online: online, lastSeen: typeof t === 'number' && t > 0 ? t * 1000 : 0 };
    });
  }
  function renderPresenceSection(sec, btn) {
    var ps = sec('Presence & last seen', 'WhatsApp\u2019s servers hide other people\u2019s last seen and online from you while yours is set to Nobody, and no add-on can unlock that. To see theirs again: on your phone open Settings \u2192 Privacy \u2192 Last seen & online, choose My contacts (or Everyone) and set \u201cWho can see when I\u2019m online\u201d to Same as last seen. With ghost mode on, WhatsApp Web then never announces you online, so your last seen stays frozen at the last time you were online elsewhere. Using the phone app still updates it.');
    var p = config.presence || {};
    var row = function (label, key, hint) {
      var l = document.createElement('label'); l.style.cssText = 'display:flex;gap:8px;align-items:flex-start;margin:4px 0;color:#d1d7db';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = p[key] !== false; cb.style.marginTop = '2px';
      cb.onchange = function () { var o = {}; o[key] = cb.checked; setPresence(o); st.textContent = presenceStatusText(); toast('Saved'); };
      var t = document.createElement('span'); t.textContent = label; if (hint) { var h = document.createElement('div'); h.style.cssText = 'color:#8696a0;font-size:11px'; h.textContent = hint; t.appendChild(h); }
      l.appendChild(cb); l.appendChild(t); return l;
    };
    ps.appendChild(row('Ghost mode: never show me online from WhatsApp Web', 'ghost', 'Blocks WhatsApp Web\u2019s \u201conline\u201d announcements while stealth is on. You can still read and send.'));
    ps.appendChild(row('Hide \u201ctyping\u2026\u201d and \u201crecording audio\u2026\u201d', 'hideTyping'));
    var st = document.createElement('div'); st.style.cssText = 'color:#8696a0;margin:6px 0'; st.textContent = presenceStatusText(); ps.appendChild(st);
    var r2 = document.createElement('div'); r2.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;align-items:center';
    var out = document.createElement('span'); out.style.cssText = 'color:#8696a0'; out.setAttribute('dir', 'auto');
    r2.appendChild(btn('Check last seen of the open chat', function () {
      var ac = window.WPP && window.WPP.chat && window.WPP.chat.getActiveChat && window.WPP.chat.getActiveChat();
      out.textContent = 'checking\u2026';
      checkLastSeen(ac && serialize(ac.id)).then(function (r) {
        out.textContent = r.online ? 'Online now' : r.lastSeen ? 'Last seen ' + fmt(r.lastSeen) : 'Not visible to you (their setting, or yours is Nobody)';
      }).catch(function (e) { out.textContent = e.message; });
    }));
    r2.appendChild(out); ps.appendChild(r2);
    return ps;
  }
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
    trow.appendChild(tl); trow.appendChild(light); trow.appendChild(dark); ap.appendChild(trow);
    var prow = document.createElement('div'); prow.style.cssText = 'display:flex;gap:6px;align-items:center;margin-top:6px';
    var pl = document.createElement('span'); pl.style.cssText = 'flex:1;color:#d1d7db'; pl.textContent = 'Badge, history panel and Debug window positions';
    prow.appendChild(pl);
    prow.appendChild(btn('Reset window positions', function () {
      Promise.all(['badgePos', 'panelPos', 'debugGeom'].map(function (k) { return tx('settings', 'readwrite', function (st) { return st.delete(k); }); })).then(function () {
        if (badgeEl) { badgeEl.style.left = '12px'; badgeEl.style.top = '38%'; }
        if (panelEl) { panelEl.style.left = '64px'; panelEl.style.top = '56px'; }
        if (dbg.el) { dbg.el.style.left = 'auto'; dbg.el.style.right = '12px'; dbg.el.style.top = '12px'; dbg.el.style.width = '620px'; dbg.el.style.height = '460px'; }
        toast('Window positions reset');
      });
    }));
    ap.appendChild(prow); body.appendChild(ap);
    // General
    body.appendChild(renderGeneralSection(sec, btn));
    // Presence
    body.appendChild(renderPresenceSection(sec, btn));
    // Advanced
    body.appendChild(renderAdvancedSection(sec));
    // Global
    var g = config.global, gs = sec('Global defaults', 'Apply everywhere unless a chat kind or a single chat says otherwise.');
    gs.appendChild(numField('Keep history for (days, 0 = forever)', g.retentionDays, function (v) { g.retentionDays = v; persist(); offerPruneAfterRuleChange(); }));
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
    var ioSec = sec('Settings file', 'Export / import every setting on this page: rules, presence, theme, stealth switch, badge, in-chat buttons, stylized-text options, play guard, media capture, debug mode, history filters, export option, advanced values and Debug JS snippets (imported with autorun off). Window positions are not included. Captured history is separate (Backup & reset).');
    body.appendChild(ioSec);
    var io = document.createElement('div'); io.style.cssText = 'display:flex;gap:6px;margin:0 0 14px;flex-wrap:wrap';
    io.appendChild(btn('Export settings', function () { exportConfig(); }));
    var fin = document.createElement('input'); fin.type = 'file'; fin.accept = '.json,application/json'; fin.style.display = 'none';
    fin.onchange = function () { var f = fin.files[0]; fin.value = ''; if (f) importConfig(f).then(function () { renderSettings(body); waInfo(configImportSummary()); }).catch(function (e) { waInfo('Settings import failed: ' + e.message); }); };
    io.appendChild(btn('Import settings', function () { fin.click(); })); io.appendChild(fin);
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
    cfin.onchange = function () { var f = cfin.files[0]; cfin.value = ''; if (f) importHistory(f).then(function (r) { if (panelEl) renderHistory(); return offerPruneAfterImport('Cache import done: ' + r.summary + '.'); }).catch(function (e) { waInfo('Cache import failed: ' + e.message); }); };
    cacheRow.appendChild(btn('Import cache', function () { cfin.click(); })); cacheRow.appendChild(cfin);
    bz.appendChild(cacheRow);
    var pruneNote = document.createElement('div'); pruneNote.style.cssText = 'color:#8696a0;margin-bottom:6px'; pruneNote.textContent = 'Retention and size rules run hourly. Apply them now to see and remove what is out of bounds.'; bz.appendChild(pruneNote);
    var pruneRow = document.createElement('div'); pruneRow.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px';
    pruneRow.appendChild(btn('Apply retention & size rules now\u2026', function () { pruneNowInteractive(); })); bz.appendChild(pruneRow);
    var resetNote = document.createElement('div'); resetNote.style.cssText = 'color:#8696a0;margin-bottom:6px'; resetNote.textContent = 'Reset = clear every WAS setting (rules incl. ignored, presence, theme, debug, filters, export option, snippets, window positions, logs). History/cache is kept. Full reset wipes everything.'; bz.appendChild(resetNote);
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
      var waType = rec.waType || (rec.media && rec.media.type) || rec.type;
      var getBlob = function () {
        if (rec.blob instanceof Blob) return Promise.resolve(rec.blob);
        return getMediaFor(mediaId, rec, 'manual'); // stored -> WhatsApp cache -> keys -> wa-js (last resort)
      };
      var buildMedia = function () {
        md.style.display = ''; md.textContent = '';
        var lbl = document.createElement('div'); lbl.style.cssText = 'color:#8696a0;margin-bottom:6px';
        lbl.textContent = 'Attachment' + (waType && waType !== 'chat' ? ' (' + waType + ')' : '') + ':'; md.appendChild(lbl);
        var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
        row.appendChild(uiBtn('View / Play', 'Open without a receipt', function () { getBlob().then(openBlob).catch(function (e) { toast('Media: ' + e.message); }); }));
        row.appendChild(uiBtn('\u2193 Download', 'Save the file', function () { getBlob().then(function (b) { saveBlob(b); }).catch(function (e) { toast('Media: ' + e.message); }); }, '#2a3942'));
        row.appendChild(uiBtn('\u29C9 Copy', 'Copy to clipboard', function () { copyRecord(rec, getBlob); }, '#2a3942'));
        md.appendChild(row);
      };
      md.style.display = 'none';
      // Any media type: a stored blob, saved download keys, a media record, or a separate media:<id> copy in history.
      if (rec.blob instanceof Blob || isMediaRecord(rec) || MEDIA_TYPES.indexOf(waType) > -1 || rec.media) buildMedia();
      else idb.get('media:' + mediaId).then(function (mr) { if (mr) { if (!rec.waType && mr.waType) waType = mr.waType; buildMedia(); } });
    });
  }

  function addBtn(container, label, title, fn) {
    if (!(container.dataset && container.dataset.wasAllowOwn) && isOwnMsg(container, container.getAttribute('data-id'))) return; // before any DOM change
    var bar = container.querySelector(':scope > [data-was-bar]') || placeButtons(container, container);
    if (bar.querySelector('[data-was="' + label + '"]')) return;
    var b = document.createElement('button');
    b.textContent = label; b.title = title; b.setAttribute('data-was', label);
    b.style.cssText = 'font:10px system-ui;padding:2px 6px;border-radius:8px;border:0;background:#128c4a;color:#fff;cursor:pointer;opacity:.95;box-shadow:0 1px 2px rgba(0,0,0,.45);flex:none';
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); fn(b); });
    bar.appendChild(b);
  }
  var AUDIO_SEL = '[data-testid*="audio"], [data-testid*="ptt"], [data-testid*="voice"]';
  // Image thumbnails are data: URLs on current WhatsApp Web, so match by testid rather than img[src^="blob:"].
  var MEDIA_SEL = '[data-testid="image-thumb"], [data-testid*="video"], [data-testid="document-thumb"], [data-testid*="sticker"], [data-testid*="media-download"], [data-testid*="download"], img[src^="blob:"], video';
  var VIEW_ONCE_SEL = '[data-testid*="view-once"], [data-testid*="view_once"]';
  var PLAY_SEL = 'button[aria-label*="play" i], [data-testid*="play" i]';
  var TEXT_SEL = '[data-testid="selectable-text"], .selectable-text';
  var DELETED_RE = /This message was deleted|You deleted this message/i;
  // ---------- quoteImage(): supplied by Erez, included verbatim ----------
/**
 * Draws a stylized text image and returns it as a base64 PNG data URL.
 * @param {string|string[]} LINES  Text rows (array, or one string with \n). Long rows wrap.
 * @param {string} [NAME='You']
 * @param {number|object} OPTIONS  One of:
 *   1 or 2                       a preset as is
 *   { preset: 1, radius: 12 }    a preset with specific changes
 *   { bg: ..., text: ..., ... }  no preset: every option below must be given
 *
 *   Presets:  1 = green: wide box, 2 rows, small corners
 *             2 = pink: narrow box, 3 rows, large corners, bigger name, darker text
 *
 *   Colors (any CSS color)                              preset 1   preset 2
 *     bar, name     also 'green' | 'teal' | 'pink'        green      pink
 *     bg                                                  #f6f5f4    #f5f5f5
 *     text                                                #626262    #393939
 *     codeBg        behind `code`                         black 5.5% black 5.5%
 *     quoteBar      beside "> " quotes                    black 20%  black 20%
 *
 *   Sizes (CSS px; the PNG is this times scale)
 *     maxWidth      the box width (fixed)                  563        291
 *     shrink        true: narrow the box to fit the text   false      false
 *     maxRows       then cut with "…"; Infinity = all     2          3
 *     fontSize                                            13.6       13
 *     lineHeight                                          20         18
 *     nameSize                                            12.8       15
 *     nameWeight                                          500        600
 *     nameY         top of box to name baseline           20.5       26.33
 *     textTop       top of box to first row               27         33.4
 *     bottom        space under the last row              6.5        12.6
 *     paddingLeft                                         12         16
 *     paddingRight                                        12         8
 *     radius                                              7.5        16
 *     barWidth                                            4          4
 *     scale         image pixels per CSS px               2          3
 *     font          CSS font-family list
 *
 *   Shortcuts, each also counts as giving the options it replaces:
 *     accent        bar + name
 *     padding       paddingLeft + paddingRight
 *     width         fixed box width, instead of maxWidth
 *     height        fixed box height showing the rows that fit, instead of maxRows
 *
 *   With a preset, changing fontSize also scales lineHeight, and changing nameSize
 *   also scales nameY and textTop, unless those are given too.
 * @returns {string} "data:image/png;base64,..."
 *
 * Formatting in LINES: *bold* _italic_ ~strike~ `code` ```mono```, "- " or "* " bullets, "1. " numbers, "> " quotes
 */
function quoteImage(LINES, NAME = 'You', OPTIONS) {
  const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
  const PRESETS = {
    1: { // green
      bar: 'green', name: 'green', bg: '#f6f5f4', text: '#626262',
      codeBg: 'rgba(0, 0, 0, 0.055)', quoteBar: 'rgba(0, 0, 0, 0.2)',
      maxWidth: 563, maxRows: 2, fontSize: 13.6, lineHeight: 20,
      nameSize: 12.8, nameWeight: 500, nameY: 20.5, textTop: 27, bottom: 6.5,
      paddingLeft: 12, paddingRight: 12, radius: 7.5, barWidth: 4, scale: 2,
      font: `Roboto, "Segoe UI", "Helvetica Neue", Helvetica, Arial, ${EMOJI}, sans-serif`,
    },
    2: { // pink
      bar: 'pink', name: 'pink', bg: '#f5f5f5', text: '#393939',
      codeBg: 'rgba(0, 0, 0, 0.055)', quoteBar: 'rgba(0, 0, 0, 0.2)',
      maxWidth: 291, maxRows: 3, fontSize: 13, lineHeight: 18,
      nameSize: 15, nameWeight: 600, nameY: 26.33, textTop: 33.4, bottom: 12.6,
      paddingLeft: 16, paddingRight: 8, radius: 16, barWidth: 4, scale: 3,
      font: `-apple-system, BlinkMacSystemFont, Inter, Roboto, "Helvetica Neue", Arial, ${EMOJI}, sans-serif`,
    },
  };
  const ACCENTS = { green: '#1d8755', teal: '#028377', pink: '#d42966' };
  const COLOR_KEYS = ['bar', 'name', 'bg', 'text', 'codeBg', 'quoteBar'];
  const ALL_KEYS = Object.keys(PRESETS[1]);
  const SHORTCUTS = {
    accent: ['bar', 'name'], padding: ['paddingLeft', 'paddingRight'],
    width: ['maxWidth'], height: ['maxRows'],
  };

  // ---- Options: given values, then shortcuts, then the preset ----
  const { preset: presetId, ...given } = Object.fromEntries(
    Object.entries(typeof OPTIONS === 'object' ? OPTIONS ?? {} : { preset: OPTIONS })
      .filter(([, value]) => value != null));
  if (presetId != null && !Object.hasOwn(PRESETS, presetId)) {
    throw new Error(`Unknown preset "${presetId}". Use 1 or 2`);
  }
  const preset = PRESETS[presetId];

  for (const [key, value] of Object.entries(given)) {
    if (!ALL_KEYS.includes(key) && !Object.hasOwn(SHORTCUTS, key) && key !== 'shrink') {
      throw new Error(`Unknown option "${key}"`);
    }
    if (COLOR_KEYS.includes(key) || key === 'accent') {
      const named = ['bar', 'name', 'accent'].includes(key) && Object.hasOwn(ACCENTS, value);
      if (!named && !CSS.supports('color', value)) throw new Error(`Invalid color for ${key}: "${value}"`);
    } else if (key === 'font') {
      if (!CSS.supports('font-family', value)) throw new Error(`Invalid font: "${value}"`);
    } else if (key === 'shrink') {
      if (typeof value !== 'boolean') throw new Error(`shrink must be true or false`);
    } else {
      const zeroOk = /^(padding|radius|barWidth|bottom|nameY|textTop)/.test(key);
      const ok = typeof value === 'number' && (zeroOk ? value >= 0 : value > 0) &&
        (Number.isFinite(value) || key === 'maxRows');
      if (!ok) throw new Error(`Invalid size for ${key}: ${value}`);
    }
  }

  const cfg = { ...given };
  for (const [shortcut, keys] of Object.entries(SHORTCUTS)) {
    if (given[shortcut] == null) continue;
    for (const key of keys) cfg[key] ??= shortcut === 'height' ? Infinity : given[shortcut];
  }
  if (preset) {
    cfg.lineHeight ??= Math.round(
      preset.lineHeight * (cfg.fontSize ?? preset.fontSize) / preset.fontSize);
    const nameScale = (cfg.nameSize ?? preset.nameSize) / preset.nameSize;
    cfg.nameY ??= preset.nameY * nameScale;
    cfg.textTop ??= preset.textTop * nameScale;
    for (const key of ALL_KEYS) cfg[key] ??= preset[key];
  } else {
    const missing = ALL_KEYS.filter((key) => cfg[key] == null);
    if (missing.length) {
      throw new Error(Object.keys(given).length
        ? `Without a preset every option is required. Missing: ${missing.join(', ')}`
        : 'Choose a preset (1 or 2), or give every option');
    }
  }

  const color = Object.fromEntries(COLOR_KEYS.map((key) => {
    const named = (key === 'bar' || key === 'name') && Object.hasOwn(ACCENTS, cfg[key]);
    return [key, named ? ACCENTS[cfg[key]] : cfg[key]];
  }));
  const SCALE = cfg.scale, BAR = cfg.barWidth, RADIUS = cfg.radius;
  const PAD_L = cfg.paddingLeft, PAD_R = cfg.paddingRight;
  const TEXT_SIZE = cfg.fontSize, LINE_H = cfg.lineHeight;
  const NAME_Y = cfg.nameY, TEXT_TOP = cfg.textTop, BOTTOM = cfg.bottom;
  const MAX_W = cfg.width ?? cfg.maxWidth;
  if (MAX_W < PAD_L + PAD_R + TEXT_SIZE) throw new Error(`Width ${MAX_W} is too small for the text`);
  const rowsThatFit = cfg.height == null
    ? Infinity : Math.floor((cfg.height - TEXT_TOP - BOTTOM) / LINE_H + 0.001);
  const MAX_ROWS = Math.max(1, Math.floor(Math.min(cfg.maxRows, rowsThatFit)));

  const SANS = cfg.font;
  const MONO = `SFMono-Regular, Menlo, Consolas, "Liberation Mono", ${EMOJI}, monospace`;
  const NAME_FONT = `${cfg.nameWeight} ${cfg.nameSize}px ${SANS}`;
  const MAX_TEXT_W = MAX_W - PAD_L - PAD_R;

  const fontOf = (s) =>
    `${s.italic ? 'italic ' : ''}${s.bold ? 600 : 400} ${TEXT_SIZE}px ${s.mono ? MONO : SANS}`;

  // Direction = first real letter (emoji, digits and punctuation are neutral)
  const dirOf = (text) => {
    const letter = text.match(/\p{L}/u)?.[0];
    if (!letter) return null;
    return /[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(letter) ? 'rtl' : 'ltr';
  };

  // User-visible characters, so emoji sequences are never cut in half
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const chars = (text) => [...segmenter.segment(text)].map((s) => s.segment);

  // ---- 1. Formatting -> styled runs ----
  // Markers count only at word edges and touching the text: 2*3*4 and a_b_c stay as typed
  const pair = (m) =>
    `(?<![\\p{L}\\p{N}${m}])${m}(?![\\s${m}])([^${m}\\n]*[^\\s${m}])${m}(?![\\p{L}\\p{N}${m}])`;
  const MARKS = new RegExp(
    '```([\\s\\S]+?)```|`([^`\\n]+)`|' + ['\\*', '_', '~'].map(pair).join('|'), 'gu');

  const parse = (text, style = {}) => {
    const runs = [];
    let last = 0;
    for (const m of text.matchAll(MARKS)) {
      if (m.index > last) runs.push({ text: text.slice(last, m.index), style });
      const [, block, code, bold, italic, strike] = m;
      if (block) runs.push({ text: block.replace(/^\n|\n$/g, ''), style: { ...style, mono: true } });
      else if (code) runs.push({ text: code, style: { ...style, mono: true, code: true } });
      else if (bold) runs.push(...parse(bold, { ...style, bold: true }));
      else if (italic) runs.push(...parse(italic, { ...style, italic: true }));
      else runs.push(...parse(strike, { ...style, strike: true }));
      last = m.index + m[0].length;
    }
    if (last < text.length) runs.push({ text: text.slice(last), style });
    return runs;
  };

  // ---- 2. Runs -> paragraphs and characters ----
  const paras = [{ runs: [] }];
  for (const { text, style } of parse([LINES].flat().join('\n').replace(/\r\n?/g, '\n'))) {
    text.split('\n').forEach((part, i) => {
      if (i) paras.push({ runs: [] });
      if (part) paras.at(-1).runs.push({ text: part, style });
    });
  }
  for (const p of paras) {
    const first = p.runs[0];
    if (first && !first.style.mono) {
      if (/^> /.test(first.text)) { p.quote = true; first.text = first.text.slice(2); }
      first.text = first.text.replace(/^[-*] /, '• ');
      p.marker = first.text.match(/^(?:•|\d+\.) /)?.[0];
    }
    p.dir = dirOf(p.runs.map((r) => r.text).join(''));
  }
  const fallbackDir = paras.find((p) => p.dir)?.dir ?? 'ltr';
  const all = paras.flatMap((para) =>
    para.runs.flatMap(({ text, style }) => chars(text).map((ch) => ({ ch, style, para }))),
  ).slice(0, MAX_ROWS * 750); // far more than MAX_ROWS can show

  // ---- 3. Let the browser do wrapping and bidi in a hidden element ----
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;left:0;top:0;visibility:hidden;pointer-events:none';
  const box = document.createElement('div');
  box.style.cssText = `width:max-content;max-width:${MAX_TEXT_W}px;line-height:${LINE_H}px;` +
    'white-space:pre-wrap;overflow-wrap:break-word;text-align:start';
  host.attachShadow({ mode: 'open' }).append(box); // page CSS can't leak in
  document.documentElement.append(host);

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const markerWidth = (marker) => {
    ctx.font = fontOf({});
    return ctx.measureText(marker).width;
  };

  const layout = (items) => {
    box.replaceChildren();
    const nodes = [];
    const shown = paras.slice(0, items.length ? paras.indexOf(items.at(-1).para) + 1 : 1);
    if (items.length === all.length) shown.push(...paras.slice(shown.length));
    let n = 0;
    for (const para of shown) {
      const indent = para.marker ? markerWidth(para.marker) : 0; // wrapped rows align with the text
      const div = document.createElement('div');
      div.dir = para.dir ?? fallbackDir;
      div.style.cssText = `min-height:${LINE_H}px;font:${fontOf({})};line-height:${LINE_H}px;` +
        `padding-inline-start:${(para.quote ? 9 : 0) + indent}px;text-indent:${-indent}px`;
      while (n < items.length && items[n].para === para) {
        const { style } = items[n];
        const span = document.createElement('span');
        span.style.font = fontOf(style);
        span.style.lineHeight = `${LINE_H}px`;
        span.style.verticalAlign = 'top'; // mixed fonts must not alter the row height
        const node = document.createTextNode('');
        let text = '';
        for (; n < items.length && items[n].para === para && items[n].style === style; n++) {
          nodes.push([node, text.length, (text += items[n].ch).length]);
        }
        node.data = text;
        span.append(node);
        div.append(span);
      }
      box.append(div);
    }
    const base = box.getBoundingClientRect();
    const range = document.createRange();
    const glyphs = items.map((item, i) => {
      const [node, from, to] = nodes[i];
      range.setStart(node, from);
      range.setEnd(node, to);
      const r = range.getBoundingClientRect();
      return {
        ...item, left: r.left - base.left, right: r.right - base.left, width: r.width,
        row: Math.floor(((r.top + r.bottom) / 2 - base.top) / LINE_H),
      };
    });
    return { glyphs, width: base.width, rows: Math.round(base.height / LINE_H) };
  };

  let view, rows;
  try {
    view = layout(all);
    rows = Math.min(view.rows, MAX_ROWS);
    if (view.rows > MAX_ROWS) {
      const { width } = view;
      let end = view.glyphs.findLastIndex((g) => g.row < MAX_ROWS) + 1;
      do {
        const kept = all.slice(0, end);
        while (kept.length > 1 && /^\s+$/.test(kept.at(-1).ch)) kept.pop();
        const { style, para } = kept.at(-1) ?? { style: {}, para: paras[0] };
        view = layout([...kept, { ch: '…', style, para }]);
      } while (view.rows > MAX_ROWS && --end > 0);
      if (width >= MAX_TEXT_W - 1) view.width = Math.max(view.width, width);
    }
  } finally {
    host.remove();
  }

  // ---- 4. Draw ----
  ctx.font = NAME_FONT;
  let name = NAME;
  for (let c = chars(NAME); c.length && ctx.measureText(name).width > MAX_TEXT_W;) {
    c.pop();
    name = c.join('').trimEnd() + '…';
  }

  // Fixed width by default, so every quote image is the same size and displays
  // consistently when sent (a sent image is scaled to the bubble, so a narrow
  // shrink-to-fit card would balloon). shrink:true restores fit-to-text.
  const contentW = cfg.shrink
    ? Math.min(MAX_TEXT_W, Math.ceil(Math.max(view.width, ctx.measureText(name).width)))
    : MAX_TEXT_W;
  const W = contentW + PAD_L + PAD_R;
  const H = cfg.height ?? TEXT_TOP + rows * LINE_H + BOTTOM;
  canvas.width = Math.round(W * SCALE); // resets the context, so styles are set after this
  canvas.height = Math.round(H * SCALE);
  ctx.scale(SCALE, SCALE);

  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, RADIUS);
  ctx.clip();
  ctx.fillStyle = color.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = color.bar;
  ctx.fillRect(0, 0, BAR, H);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color.name;
  ctx.font = NAME_FONT;
  ctx.textAlign = 'left';
  ctx.direction = dirOf(name) ?? 'ltr';
  ctx.fillText(name, PAD_L, NAME_Y);

  // Join neighbouring characters with the same row, style and direction, so
  // kerning and Arabic letter joining survive
  const near = (a, b) => Math.abs(a - b) < 0.6;
  const groups = [];
  for (const g of view.glyphs) {
    if (!g.width || g.row >= MAX_ROWS) continue;
    const cur = groups.at(-1);
    if (cur && cur.row === g.row && cur.style === g.style && cur.para === g.para) {
      if (cur.dir !== 'rtl' && near(g.left, cur.right)) {
        cur.text += g.ch; cur.right = g.right; cur.dir = 'ltr';
        continue;
      }
      if (cur.dir !== 'ltr' && near(g.right, cur.left)) {
        cur.text += g.ch; cur.left = g.left; cur.dir = 'rtl';
        continue;
      }
    }
    groups.push({ text: g.ch, row: g.row, style: g.style, para: g.para, left: g.left, right: g.right });
  }

  // Right-to-left rows hug the right edge even when the name is the widest part
  const shift = contentW - view.width;
  const isRtl = (para) => (para.dir ?? fallbackDir) === 'rtl';
  const xOf = (g) => PAD_L + g.left + (isRtl(g.para) ? shift : 0);
  const quoteRows = new Map();
  ctx.fillStyle = color.codeBg; // one background per code span and row, behind the text
  const pills = [];
  for (const g of groups.filter((g) => g.style.code)) {
    const cur = pills.at(-1);
    if (cur && cur.row === g.row && cur.style === g.style) {
      cur.left = Math.min(cur.left, g.left);
      cur.right = Math.max(cur.right, g.right);
    } else pills.push({ ...g });
  }
  for (const p of pills) {
    ctx.beginPath();
    ctx.roundRect(xOf(p) - 2, TEXT_TOP + 1.5 + p.row * LINE_H, p.right - p.left + 4, LINE_H - 3, 3);
    ctx.fill();
  }
  for (const g of groups) {
    const { text, row, style, para, left, right, dir } = g;
    const x = xOf(g);
    const y = TEXT_TOP + (row + 0.5) * LINE_H + TEXT_SIZE * 4.5 / 13.6; // baseline
    ctx.fillStyle = color.text;
    ctx.font = fontOf(style);
    ctx.direction = dir ?? para.dir ?? fallbackDir;
    ctx.fillText(text, x, y);
    if (style.strike) ctx.fillRect(x, y - TEXT_SIZE * 0.35, right - left, TEXT_SIZE / 13.6);
    if (para.quote) quoteRows.set(row, para);
  }
  ctx.fillStyle = color.quoteBar;
  for (const [row, para] of quoteRows) {
    ctx.fillRect(isRtl(para) ? W - PAD_R - 3 : PAD_L, TEXT_TOP + row * LINE_H, 3, LINE_H);
  }

  return canvas.toDataURL('image/png');
}

  // ---------- Stylized text: a button left of the mic that drafts an image made by quoteImage() ----------
  // The image goes into WhatsApp's own image editor (as a pasted picture), so you can add a caption and send it
  // yourself. Nothing is sent by WAS.
  var STY_COLORS = ['accent', 'bar', 'name', 'bg', 'text', 'codeBg', 'quoteBar'];
  var STY_FIELDS = [
    // [key, label, group]
    ['accent', 'accent (bar + name)', 'Colors'], ['bar', 'bar', 'Colors'], ['name', 'name', 'Colors'], ['bg', 'background', 'Colors'],
    ['text', 'text', 'Colors'], ['codeBg', '`code` background', 'Colors'], ['quoteBar', '> quote bar', 'Colors'],
    ['maxWidth', 'box width', 'Sizes (CSS px)'], ['width', 'width (shortcut for box width)', 'Sizes (CSS px)'], ['shrink', 'shrink box to fit text (true / false)', 'Sizes (CSS px)'], ['maxRows', 'max rows (Infinity = all)', 'Sizes (CSS px)'],
    ['height', 'fixed height', 'Sizes (CSS px)'], ['fontSize', 'font size', 'Sizes (CSS px)'], ['lineHeight', 'line height', 'Sizes (CSS px)'],
    ['nameSize', 'name size', 'Sizes (CSS px)'], ['nameWeight', 'name weight', 'Sizes (CSS px)'], ['nameY', 'name baseline', 'Sizes (CSS px)'],
    ['textTop', 'first row top', 'Sizes (CSS px)'], ['bottom', 'space under text', 'Sizes (CSS px)'], ['padding', 'padding (both)', 'Sizes (CSS px)'],
    ['paddingLeft', 'padding left', 'Sizes (CSS px)'], ['paddingRight', 'padding right', 'Sizes (CSS px)'], ['radius', 'corner radius', 'Sizes (CSS px)'],
    ['barWidth', 'bar width', 'Sizes (CSS px)'], ['scale', 'scale (image px per CSS px)', 'Sizes (CSS px)'], ['font', 'font family', 'Font']
  ];
  var STY_KEYS = STY_FIELDS.map(function (f) { return f[0]; });
  var STY_SHORTCUTS = ['accent', 'padding', 'width', 'height', 'shrink']; // optional even without a preset (shrink is not a shortcut, just optional)
  // Shown as placeholders and used by "Fill from preset" (the same values quoteImage() uses).
  var STY_PRESETS = {
    1: { bar: 'green', name: 'green', bg: '#f6f5f4', text: '#626262', codeBg: 'rgba(0, 0, 0, 0.055)', quoteBar: 'rgba(0, 0, 0, 0.2)', maxWidth: '563', maxRows: '2', fontSize: '13.6', lineHeight: '20',
      nameSize: '12.8', nameWeight: '500', nameY: '20.5', textTop: '27', bottom: '6.5', paddingLeft: '12', paddingRight: '12', radius: '7.5', barWidth: '4', scale: '2',
      font: 'Roboto, "Segoe UI", "Helvetica Neue", Helvetica, Arial, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' },
    2: { bar: 'pink', name: 'pink', bg: '#f5f5f5', text: '#393939', codeBg: 'rgba(0, 0, 0, 0.055)', quoteBar: 'rgba(0, 0, 0, 0.2)', maxWidth: '291', maxRows: '3', fontSize: '13', lineHeight: '18',
      nameSize: '15', nameWeight: '600', nameY: '26.33', textTop: '33.4', bottom: '12.6', paddingLeft: '16', paddingRight: '8', radius: '16', barWidth: '4', scale: '3',
      font: '-apple-system, BlinkMacSystemFont, Inter, Roboto, "Helvetica Neue", Arial, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' }
  };
  function styParse(k, v) {
    if (STY_COLORS.indexOf(k) > -1 || k === 'font') return v;
    if (k === 'shrink') return /^(true|yes|1|on)$/i.test(v) ? true : /^(false|no|0|off)$/i.test(v) ? false : v;
    if (/^(infinity|inf|all|\u221e)$/i.test(v)) return Infinity;
    var n = Number(v);
    return v !== '' && !isNaN(n) ? n : v; // anything else stays text, so quoteImage() names the bad field
  }
  // OPTIONS for quoteImage(): a preset number plus overrides, or (preset 0 = none) every option given.
  function styOptions(preset, opts) {
    var o = {};
    Object.keys(opts || {}).forEach(function (k) { if (STY_KEYS.indexOf(k) < 0) return; var v = String(opts[k] == null ? '' : opts[k]).trim(); if (v !== '') o[k] = styParse(k, v); });
    if (preset === 1 || preset === 2) o.preset = preset;
    return o;
  }
  // Heading is optional: empty -> undefined, so quoteImage() uses its default name.
  function styRender(text, heading, preset, opts) {
    var h = String(heading == null ? '' : heading).trim();
    return quoteImage(String(text == null ? '' : text), h ? h : undefined, styOptions(preset, opts));
  }
  function normalizeStyled(v) {
    var o = { preset: 1, opts: {}, heading: '' };
    if (!v || typeof v !== 'object') return o;
    if (v.preset === 0 || v.preset === 1 || v.preset === 2) o.preset = v.preset;
    if (typeof v.heading === 'string') o.heading = v.heading.slice(0, 200);
    if (v.opts && typeof v.opts === 'object') STY_KEYS.forEach(function (k) { if (v.opts[k] != null && String(v.opts[k]).trim() !== '') o.opts[k] = String(v.opts[k]).slice(0, 300); });
    return o;
  }

  // ----- the composer button -----
  var STY_MIC_SEL = '[data-icon="ptt"], [data-icon="mic-outlined"], [data-icon="wds-ic-mic"], [data-icon="ic-mic"], [data-icon="audio-record"], button[aria-label="Voice message"], [role="button"][aria-label="Voice message"], ' +
    '[data-icon="send"], [data-icon="wds-ic-send-filled"], [data-icon="send-light"], button[aria-label="Send"], [role="button"][aria-label="Send"]';
  function composerParts() {
    var foot = document.querySelector('#main footer');
    if (!foot) return null;
    var inputs = [].filter.call(foot.querySelectorAll('div[contenteditable="true"]'), function (x) { return !isOurs(x); });
    var input = inputs.filter(function (x) { return x.getAttribute('data-tab') === '10' || x.getAttribute('role') === 'textbox'; })[0] || inputs[0];
    var micIcon = [].filter.call(foot.querySelectorAll(STY_MIC_SEL), function (x) { return !isOurs(x); })[0];
    if (!input || !micIcon) return null;
    var mic = micIcon.closest('button, [role="button"]') || micIcon;
    if (mic.contains(input)) return null;
    var row = mic.parentElement;
    while (row && !row.contains(input)) row = row.parentElement;
    if (!row || !foot.contains(row)) return null;
    var cellOf = function (el) { while (el && el.parentElement !== row) el = el.parentElement; return el; };
    var inputCell = cellOf(input), micCell = cellOf(mic);
    if (!inputCell || !micCell || inputCell === micCell) return null;
    return { foot: foot, input: input, mic: mic, row: row, inputCell: inputCell, micCell: micCell };
  }
  var STY_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style="display:block">' +
    '<rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
    '<rect x="3" y="5" width="3.2" height="14" rx="1.4" fill="currentColor"/>' +
    '<path d="M9.5 10h7.5M9.5 14h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  function makeStyledBtn() {
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('data-was-sty', '1'); b.title = 'Stylized text (WAS): make an image of formatted text and add it to your draft';
    b.setAttribute('aria-label', 'Stylized text');
    b.innerHTML = STY_ICON;
    b.style.cssText = 'flex:none;display:flex;align-items:center;justify-content:center;width:40px;height:40px;margin:0 2px;padding:0;border:0;border-radius:50%;background:transparent;cursor:pointer;color:#8696a0;align-self:center';
    b.onmouseenter = function () { b.style.background = 'rgba(134,150,160,.15)'; };
    b.onmouseleave = function () { b.style.background = 'transparent'; };
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); showStyledText(); });
    return b;
  }
  // Sits right after the message box, so it is left of the mic and of every other icon on that side: icons WhatsApp
  // adds later between the box and the mic push it further left instead of being covered.



  // ---------- Link card: fetchLinkPreview() / LinkPreviewData supplied by Erez, included verbatim ----------
/**
 * Website link-preview data for WhatsApp Web (via wa-js / WPP).
 *
 *   fetchLinkPreview(url, overrides?, WPP?)  -> Promise<LinkPreviewData>
 *   new LinkPreviewData(url, raw)            -> getters for a modal (title, image, …)
 *
 * Call fetchLinkPreview only after wa-js has finished loading.
 *
 * USAGE
 * -----
 *   // 1. Basic: fetch the preview WhatsApp would show for a link
 *   const p = await fetchLinkPreview('https://www.youtube.com/');
 *   console.log(p.toJSON());            // { title, description, thumbnailDataUrl, … }
 *
 *   // 2. Override the click destination (e.g. a redirect / shortener target),
 *   //    keeping the fetched title + thumbnail
 *   const p = await fetchLinkPreview('https://example.com/', {
 *     clickUrl: 'https://example.com/landing',
 *   });
 *   console.log(p.url);                 // "https://example.com/landing"
 *
 *   // 3. Override the domain label shown in the modal
 *   const p = await fetchLinkPreview('https://example.com/', { domain: 'example.com' });
 *   console.log(p.domain);              // "example.com"
 *
 *   // 4. Both at once
 *   const p = await fetchLinkPreview('https://example.com/', {
 *     clickUrl: 'https://example.com/go',
 *     domain:   'example.com',
 *   });
 *
 *   // 5. Pass an explicit WPP handle (e.g. Tampermonkey @grant unsafeWindow)
 *   const p = await fetchLinkPreview('https://example.com/', {}, unsafeWindow.WPP);
 *
 *   // Always guard the call — some sites return no preview:
 *   try { const p = await fetchLinkPreview(url); }
 *   catch (e) { console.warn('No preview:', e.message); }
 */

// ---- Fetch: thin wrapper over wa-js ----
// overrides: { clickUrl?: string, domain?: string }  (both optional)
async function fetchLinkPreview(url, overrides = {}, WPP = globalThis.WPP) {
  const { clickUrl, domain } = overrides;

  const fns = WPP?.whatsapp?.functions;
  if (!fns?.fetchLinkPreview || !fns?.findFirstWebLink) {
    throw new Error('wa-js (WPP) is not loaded, or its link-preview functions are unavailable');
  }
  if (!isHttpUrl(url)) throw new Error(`Not an http(s) URL: "${url}"`);
  if (clickUrl != null && !isHttpUrl(clickUrl)) throw new Error(`Not an http(s) clickUrl: "${clickUrl}"`);

  // WhatsApp expects its own parsed link object, not a string
  const link = fns.findFirstWebLink(url);
  if (!link) throw new Error(`WhatsApp did not recognise a link in "${url}"`);

  // Resolves to null or { url, data: { title, description, thumbnail, … } }
  const result = await fns.fetchLinkPreview(link);
  if (!result?.data) throw new Error(`No preview returned for ${url}`);

  const raw = domain != null ? { ...result.data, domain } : result.data;
  return new LinkPreviewData(clickUrl ?? url, raw);
}

// ---- Data holder with getters (for a modal, etc.) ----
class LinkPreviewData {
  #url; #raw;
  constructor(url, raw) {
    if (!isHttpUrl(url)) throw new Error(`Not an http(s) URL: "${url}"`);
    this.#url = url;
    this.#raw = raw ?? {};
  }
  get url() { return this.#url; }                         // click destination
  get domain() { return this.#raw.domain ?? domainOf(this.#url); }
  get canonicalUrl() { return this.#raw.canonicalUrl ?? null; }
  get matchedText() { return this.#raw.matchedText ?? null; }
  get title() { return this.#raw.title ?? null; }
  get description() { return this.#raw.description ?? null; }
  get type() { return this.#raw.richPreviewType ?? this.#raw.previewType ?? null; }
  get thumbnailWidth() { return this.#raw.thumbnailWidth ?? null; }
  get thumbnailHeight() { return this.#raw.thumbnailHeight ?? null; }
  // base64 jpeg (or already a data URL) -> usable as <img src>
  get thumbnailDataUrl() {
    const t = this.#raw.thumbnailHQ || this.#raw.thumbnail || this.#raw.jpegThumbnail;
    if (!t || typeof t !== 'string') return null;
    return t.startsWith('data:') ? t : `data:image/jpeg;base64,${t}`;
  }
  get raw() { return this.#raw; }                         // untouched preview data
  // plain object a modal can bind to
  toJSON() {
    return {
      url: this.url, domain: this.domain, canonicalUrl: this.canonicalUrl,
      matchedText: this.matchedText, title: this.title, description: this.description,
      type: this.type, thumbnailDataUrl: this.thumbnailDataUrl,
      thumbnailWidth: this.thumbnailWidth, thumbnailHeight: this.thumbnailHeight,
    };
  }
}

// ---- helpers ----
function isHttpUrl(u) {
  try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:'; }
  catch { return false; }
}
function domainOf(u) { return new URL(u).hostname.replace(/^www\./, ''); }

  // ----- link card: button (left of Stylized text), dialog, send -----
  var CARD_THUMB_KEYS = ['thumbnail', 'thumbnailHQ', 'thumbnailDirectPath', 'thumbnailSha256', 'thumbnailEncSha256', 'mediaKey', 'mediaKeyTimestamp', 'thumbnailWidth', 'thumbnailHeight'];
  function makeCardBtn() {
    var b = document.createElement('div');
    b.setAttribute('data-was-card', '1'); b.setAttribute('role', 'button'); b.tabIndex = 0;
    b.title = 'Link card (WAS) \u2014 make a link preview card (fetched or your own) and send it';
    b.setAttribute('aria-label', 'Link card (WAS)');
    b.style.cssText = 'width:40px;height:40px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:50%;cursor:pointer;color:#8696a0;margin:0 2px';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="5.5" y="6.5" width="6" height="5" rx="1" fill="currentColor" opacity=".55"/><path d="M13.5 7.5h5M13.5 10.5h4M5.5 14.5h13M5.5 17h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    b.onmouseenter = function () { b.style.background = 'rgba(134,150,160,.15)'; };
    b.onmouseleave = function () { b.style.background = ''; };
    var open = function (e) { e.preventDefault(); e.stopPropagation(); showLinkCard(); };
    b.addEventListener('click', open, true);
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') open(e); }, true);
    b.addEventListener('mousedown', function (e) { e.preventDefault(); }, true); // keep the message box's focus / draft
    return b;
  }
  // Both message-bar buttons, in order, right after the message box: [box][link card][stylized text][WhatsApp's icons…][mic].
  // A new WhatsApp icon on that side therefore pushes them left instead of being covered.
  function ensureComposerBtns() {
    var cb = prefs.chatButtons || {};
    var specs = [['card', 'data-was-card', makeCardBtn], ['styled', 'data-was-sty', makeStyledBtn]];
    var p = composerParts();
    var prev = p && p.inputCell, color = null;
    if (p) try { var c = getComputedStyle(p.mic).color; if (c && c !== 'rgba(0, 0, 0, 0)') color = c; } catch (e) {}
    specs.forEach(function (s) {
      var all = [].slice.call(document.querySelectorAll('[' + s[1] + ']'));
      if (cb[s[0]] === false || !p) { if (cb[s[0]] === false) all.forEach(function (b) { b.remove(); }); return; }
      var btn = all.filter(function (b) { return b.parentElement === p.row; })[0];
      all.forEach(function (b) { if (b !== btn) b.remove(); });
      if (!btn) btn = s[2]();
      if (btn.parentElement !== p.row || btn.previousElementSibling !== prev) p.row.insertBefore(btn, prev.nextSibling);
      if (color) btn.style.color = color;
      prev = btn;
    });
  }
  function ensureStyledBtn() { ensureComposerBtns(); }
  function activeChatInfo() {
    try {
      var ac = window.WPP && window.WPP.chat && window.WPP.chat.getActiveChat && window.WPP.chat.getActiveChat();
      if (!ac) return null;
      var id = serialize(ac.id);
      return { id: id, name: String(ac.formattedTitle || ac.name || (ac.contact && (ac.contact.name || ac.contact.pushname)) || id) };
    } catch (e) { return null; }
  }
  // The preview the attached fetchLinkPreview() would give for these overrides, built from an already fetched preview
  // (same checks, same result), so changing the click link / domain needs no second fetch.
  // A card has two links. click = the link in the message (matchedText): where the card leads.
  // shown = the link on the card (canonicalUrl): any link or domain; empty = the click destination.
  function cardNormUrl(u) { u = String(u == null ? '' : u).trim(); return u && !/^[a-z][a-z0-9+.-]*:/i.test(u) ? 'https://' + u.replace(/^\/+/, '') : u; }
  function cardShownUrl(shown, click) { var v = String(shown == null ? '' : shown).trim(); return v ? cardNormUrl(v) : click; }
  function cardShownDomain(shown, click) {
    var v = String(shown == null ? '' : shown).trim();
    if (!v) return domainOf(click);
    // the host part as typed (any text, even one that isn't a valid host name), like domainOf() without URL parsing
    var h = v.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0].replace(/^[^@]*@/, '');
    return h.replace(/^www\./i, '') || v;
  }
  // Dialog fields -> the attached LinkPreviewData, so its getters / toJSON() describe exactly what is sent.
  // s: { click, shown, title, description, image: { thumb, hq, w, h, keys, custom } | null, richPreviewType, doNotPlayInline }
  function cardModel(s) {
    var click = cardNormUrl(s.click);
    if (!click) throw new Error('Enter the click destination, or fetch a link');
    if (!isHttpUrl(click)) throw new Error('Not an http(s) URL: "' + click + '"');
    var img = s.image || {}, raw = {
      title: s.title ? String(s.title) : null, description: s.description ? String(s.description) : null,
      canonicalUrl: cardShownUrl(s.shown, click), matchedText: click, domain: cardShownDomain(s.shown, click),
      richPreviewType: typeof s.richPreviewType === 'number' ? s.richPreviewType : 0, doNotPlayInline: s.doNotPlayInline != null ? !!s.doNotPlayInline : true,
      thumbnail: img.thumb || null, thumbnailHQ: img.hq || null, thumbnailWidth: img.hq && img.w || null, thumbnailHeight: img.hq && img.h || null
    };
    if (img.keys) Object.keys(img.keys).forEach(function (k) { raw[k] = img.keys[k]; });
    if (img.custom) raw.customImage = true;
    return new LinkPreviewData(click, raw);
  }
  function cardFetch(url) {
    url = cardNormUrl(url);
    var t = new Promise(function (res, rej) { setTimeout(function () { rej(new Error('No preview within 15 s for ' + url)); }, 15000); });
    return Promise.race([fetchLinkPreview(url, {}, window.WPP), t]);
  }
  var CARD_MEDIA_KEYS = ['thumbnailDirectPath', 'thumbnailSha256', 'thumbnailEncSha256', 'mediaKey', 'mediaKeyTimestamp'];
  // Fetched preview -> image the dialog can show / send (WhatsApp's own upload keys kept with their image).
  function cardImageFromRaw(raw) {
    raw = raw || {};
    var strip = function (v) { return typeof v === 'string' && v ? v.replace(/^data:[^,]*,/, '') : null; };
    var thumb = strip(raw.thumbnail) || strip(raw.jpegThumbnail), hq = strip(raw.thumbnailHQ);
    if (!thumb && !hq) return null;
    var keys = null;
    if (hq && raw.mediaKey && raw.thumbnailDirectPath) { keys = {}; CARD_MEDIA_KEYS.forEach(function (k) { if (raw[k] != null) keys[k] = raw[k]; }); }
    return { thumb: thumb || null, hq: hq, w: raw.thumbnailWidth || null, h: raw.thumbnailHeight || null, keys: keys, custom: false };
  }
  // Your own image -> the two JPEGs wa-js makes for a preview: a 140 x 140 centre crop (always sent) and a larger
  // one (sent as the HQ image when it is at least 140 x 100 and WhatsApp accepts the upload).
  function cardImageFromBlob(blob) {
    return new Promise(function (res, rej) {
      if (!blob || !/^image\//i.test(blob.type || '')) return rej(new Error('That is not an image'));
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        try {
          var W0 = im.naturalWidth, H0 = im.naturalHeight; if (!W0 || !H0) throw new Error('The image is empty');
          var S = 140, c = document.createElement('canvas'); c.width = S; c.height = S;
          var x = c.getContext('2d'), m = Math.min(W0, H0);
          x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); x.drawImage(im, (W0 - m) / 2, (H0 - m) / 2, m, m, 0, 0, S, S);
          var k = Math.min(1, 1280 / Math.max(W0, H0)), w = Math.max(1, Math.round(W0 * k)), h = Math.max(1, Math.round(H0 * k));
          var c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
          var x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, w, h); x2.drawImage(im, 0, 0, w, h);
          res({ thumb: c.toDataURL('image/jpeg', 0.9).replace(/^data:image\/jpeg;base64,/, ''), hq: c2.toDataURL('image/jpeg', 0.85).replace(/^data:image\/jpeg;base64,/, ''), w: w, h: h, keys: null, custom: true });
        } catch (e) { rej(e); } finally { URL.revokeObjectURL(u); }
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Could not read that image')); };
      im.src = u;
    });
  }
  function cardImageFromUrl(u) {
    u = String(u || '').trim();
    if (!/^data:image\//i.test(u)) u = cardNormUrl(u);
    if (!/^(https?:|data:image\/)/i.test(u)) return Promise.reject(new Error('Not an http(s) image link'));
    return fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }).then(null, function (e) {
      throw new Error('Could not load the image from that link (' + String(e && e.message || e) + '). WhatsApp\u2019s page blocks many other sites: save the image and choose the file instead.');
    }).then(cardImageFromBlob);
  }
  // HQ image of your own: uploaded to WhatsApp's media servers exactly as wa-js does for its previews. Only on Send.
  function cardUploadHQ(img) {
    var wa = window.WPP && window.WPP.whatsapp, fns = wa && wa.functions;
    if (!img || !img.custom || !img.hq || img.w < 140 || img.h < 100) return Promise.resolve(null);
    if (!fns || typeof fns.uploadThumbnail !== 'function' || !wa.OpaqueData || typeof wa.OpaqueData.createFromBase64Jpeg !== 'function') return Promise.resolve(null);
    var key = new Uint8Array(32); crypto.getRandomValues(key);
    var kb = ''; for (var i = 0; i < key.length; i++) kb += String.fromCharCode(key[i]);
    var info = { key: btoa(kb), timestamp: Math.floor(Date.now() / 1000) }, ctl = new AbortController();
    return Promise.resolve(wa.OpaqueData.createFromBase64Jpeg(img.hq)).then(function (od) {
      return fns.uploadThumbnail({ thumbnail: od, mediaType: 'thumbnail-link', mediaKeyInfo: info, uploadOrigin: 1, forwardedFromWeb: false, signal: ctl.signal, timeout: 15000, isViewOnce: false });
    }).then(function (y) {
      var e = y && y.mediaEntry; if (!e || !e.directPath) return null;
      return { mediaKey: e.mediaKey, mediaKeyTimestamp: e.mediaKeyTimestamp, thumbnailDirectPath: e.directPath, thumbnailSha256: y.filehash, thumbnailEncSha256: e.encFilehash };
    }).then(null, function (e) { logW('link card: HQ image upload failed, sending the small image only', e); return null; });
  }
  // The card comes only from its own fields; the message text is yours and never feeds it. The click destination goes
  // into the text only when you ask for it (includeLink === true).
  function buildCardMessage(p, text, includeLink, uploaded) {
    var url = p.url, raw = p.raw || {};
    var body = String(text == null ? '' : text).replace(/\s+$/, '');
    if (includeLink === true && body.indexOf(url) < 0) body = body ? body + '\n' + url : url;
    if (!body.trim()) throw new Error('The message is empty: type some text (or tick \u201cAlso put the click destination in the text\u201d)');
    var lp = { title: p.title || '', description: p.description || '', canonicalUrl: raw.canonicalUrl || url, matchedText: url,
      richPreviewType: typeof raw.richPreviewType === 'number' ? raw.richPreviewType : 0, doNotPlayInline: raw.doNotPlayInline != null ? !!raw.doNotPlayInline : true };
    CARD_THUMB_KEYS.forEach(function (k) { lp[k] = raw[k] != null && raw[k] !== '' ? raw[k] : undefined; });
    if (uploaded) Object.keys(uploaded).forEach(function (k) { lp[k] = uploaded[k]; });
    if (typeof lp.thumbnail === 'string') lp.thumbnail = lp.thumbnail.replace(/^data:[^,]*,/, '');
    if (typeof lp.thumbnailHQ === 'string') lp.thumbnailHQ = lp.thumbnailHQ.replace(/^data:[^,]*,/, '');
    // The HQ image only travels with its upload keys (as wa-js sends it); without them just the small image goes.
    if (!lp.mediaKey || !lp.thumbnailDirectPath) ['thumbnailHQ', 'thumbnailWidth', 'thumbnailHeight'].concat(CARD_MEDIA_KEYS).forEach(function (k) { lp[k] = undefined; });
    if (!lp.thumbnail && lp.thumbnailHQ) lp.thumbnail = lp.thumbnailHQ;
    // The message wa-js's sendTextMessage would build (type chat, subtype url, preview fields on the message), minus
    // its prepareLinkPreview step, which would fetch the text's first link and merge that preview underneath.
    var msg = { body: body, type: 'chat', subtype: 'url', urlText: null, urlNumber: null };
    Object.keys(lp).forEach(function (k) { if (lp[k] !== undefined) msg[k] = lp[k]; });
    return { text: body, linkPreview: lp, raw: msg };
  }
  function sendLinkCard(chatId, p, text, includeLink, img) {
    var W = window.WPP;
    // sendRawMessage, not sendTextMessage: the latter would derive a preview from the message text's first link.
    if (!W || !W.chat || typeof W.chat.sendRawMessage !== 'function') return Promise.reject(new Error('wa-js sendRawMessage is unavailable'));
    buildCardMessage(p, text, includeLink); // validate before any upload
    return cardUploadHQ(img).then(function (up) {
      var m = buildCardMessage(p, text, includeLink, up);
      // markIsRead: false - sending must not also mark the chat read (that would send read receipts).
      return Promise.resolve(W.chat.sendRawMessage(chatId, m.raw, { markIsRead: false, createChat: false }))
        .then(function (r) { log('sent link card', chatId, m.linkPreview.matchedText, 'shown', m.linkPreview.canonicalUrl, up ? '(HQ image uploaded)' : ''); return { result: r, hq: !!(up || m.linkPreview.mediaKey) }; });
    });
  }
  function showLinkCard() {
    var box = document.createElement('div'); box.className = 'was-root';
    box.style.cssText = 'background:#0b141a;color:#e9edef;width:660px;max-width:95vw;max-height:92vh;overflow:auto;border-radius:12px;border:1px solid #2a3942;font:12px system-ui';
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:12px;background:#111b21;border-bottom:1px solid #2a3942;border-radius:12px 12px 0 0"><span style="font-size:15px">\uD83D\uDD17</span><b style="flex:1">Link card</b></div>' +
      '<div id="was-card-body" style="padding:12px;display:flex;flex-direction:column;gap:8px"></div>';
    var body = box.querySelector('#was-card-body');
    var lab = function (t) { var d = document.createElement('div'); d.style.cssText = 'color:#8696a0'; d.textContent = t; return d; };
    var inp = function (id, ph) { var i = document.createElement('input'); i.id = id; i.placeholder = ph; i.spellcheck = false; i.style.cssText = UI_S + ';width:100%;box-sizing:border-box'; return i; };
    var mkb = function (t, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = UI_B; b.onclick = fn; return b; };
    var field = function (title, el) { var l = document.createElement('label'); l.style.cssText = 'display:flex;flex-direction:column;gap:3px;color:#8696a0;min-width:0'; l.appendChild(document.createTextNode(title)); l.appendChild(el); return l; };
    var hint = function (t) { var d = document.createElement('div'); d.style.cssText = 'color:#8696a0;font-size:11px'; d.textContent = t; return d; };

    // 1. optional fetch
    body.appendChild(lab('Fetch a link\u2019s preview (optional)'));
    var urlRow = document.createElement('div'); urlRow.style.cssText = 'display:flex;gap:6px';
    var fUrl = inp('was-card-url', 'https://\u2026  (leave empty to make the card yourself)'); fUrl.style.flex = '1';
    var bFetch = mkb('Fetch', function () { doFetch(); }); bFetch.id = 'was-card-fetch'; bFetch.style.cssText = UI_B + ';background:#128c4a;color:#fff;flex:none';
    urlRow.appendChild(fUrl); urlRow.appendChild(bFetch); body.appendChild(urlRow);
    body.appendChild(hint('Fetch fills the title, description and image (and the click destination if it is empty), using WhatsApp\u2019s own preview fetch; wa-js\u2019s third-party preview servers stay blocked. Everything below stays editable.'));

    // 2. the card
    var grid = document.createElement('div'); grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:8px';
    var fClick = inp('was-card-click', 'https://\u2026 (required)');
    var fShown = inp('was-card-shown', 'empty = the click destination\u2019s domain');
    var fTitle = inp('was-card-title-in', 'optional'); fTitle.dir = 'auto';
    var fDesc = document.createElement('textarea'); fDesc.id = 'was-card-desc-in'; fDesc.rows = 2; fDesc.placeholder = 'optional'; fDesc.dir = 'auto';
    fDesc.style.cssText = UI_S + ';width:100%;box-sizing:border-box;resize:vertical;font:12px system-ui';
    grid.appendChild(field('Click destination \u2014 the link in the message (matchedText)', fClick));
    grid.appendChild(field('Card domain / shown link \u2014 any; separate from the fetched link and the click destination (canonicalUrl)', fShown));
    var tl = field('Title', fTitle); tl.style.gridColumn = '1 / span 2'; grid.appendChild(tl);
    var dl = field('Description', fDesc); dl.style.gridColumn = '1 / span 2'; grid.appendChild(dl);
    body.appendChild(grid);

    // 3. image
    body.appendChild(lab('Image'));
    var imgRow = document.createElement('div'); imgRow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    var imgPrev = document.createElement('img'); imgPrev.id = 'was-card-imgprev'; imgPrev.alt = '';
    imgPrev.style.cssText = 'width:56px;height:56px;object-fit:cover;border-radius:6px;background:#111b21;border:1px solid #2a3942;flex:none';
    var file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.id = 'was-card-file'; file.style.display = 'none';
    var bFile = mkb('Choose file\u2026', function () { file.click(); }); bFile.id = 'was-card-choose';
    var fImgUrl = inp('was-card-imgurl', 'or an image link'); fImgUrl.style.cssText = UI_S + ';flex:1;min-width:160px';
    var bImgUrl = mkb('Load', function () { loadImgUrl(); }); bImgUrl.id = 'was-card-imgload';
    var bNoImg = mkb('No image', function () { image = null; imgInfo.textContent = ''; render(); }); bNoImg.id = 'was-card-noimg';
    [imgPrev, bFile, file, fImgUrl, bImgUrl, bNoImg].forEach(function (e) { imgRow.appendChild(e); });
    body.appendChild(imgRow);
    var imgInfo = hint(''); imgInfo.id = 'was-card-imginfo'; body.appendChild(imgInfo);
    body.appendChild(hint('Or paste an image here (Ctrl+V). Your own image is sent as a 140\u00d7140 thumbnail plus, when at least 140\u00d7100, a larger version uploaded to WhatsApp on Send (as wa-js does for its previews).'));
    var err = document.createElement('div'); err.id = 'was-card-err'; err.style.cssText = 'color:#ff8a8a;white-space:pre-wrap';
    body.appendChild(err);

    // 4. preview
    body.appendChild(lab('Preview'));
    var pv = document.createElement('div'); pv.style.cssText = 'background:#e7e2dc;border-radius:8px;padding:10px;display:flex;justify-content:center';
    var card = document.createElement('div'); card.id = 'was-card-preview';
    card.style.cssText = 'width:330px;max-width:100%;background:#d9fdd3;border-radius:8px;padding:4px;color:#111b21;font:13px system-ui;box-shadow:0 1px .5px rgba(11,20,26,.13)';
    card.innerHTML = '<div style="background:rgba(11,20,26,.05);border-radius:6px;overflow:hidden;display:flex;gap:0">' +
      '<img id="was-card-thumb" alt="" style="width:88px;height:88px;object-fit:cover;flex:none;display:none">' +
      '<div style="padding:6px 8px;min-width:0;display:flex;flex-direction:column;gap:2px;justify-content:center">' +
      '<div id="was-card-title" dir="auto" style="font-weight:600;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical"></div>' +
      '<div id="was-card-desc" dir="auto" style="color:#54656f;font-size:12px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical"></div>' +
      '<div id="was-card-domain-out" style="color:#667781;font-size:12px"></div></div></div>' +
      '<div id="was-card-opens" style="padding:5px 4px 1px;color:#027eb5;font-size:12px;word-break:break-all"></div>';
    pv.appendChild(card); body.appendChild(pv);
    var empty = document.createElement('div'); empty.id = 'was-card-empty'; empty.style.cssText = 'color:#8696a0;text-align:center'; empty.textContent = 'Enter a click destination, or fetch a link.';
    body.appendChild(empty);
    var det = document.createElement('details'); det.style.cssText = 'border:1px solid #2a3942;border-radius:8px;padding:6px 10px';
    var ds = document.createElement('summary'); ds.textContent = 'Details (toJSON)'; ds.style.cssText = 'cursor:pointer;color:#d1d7db'; det.appendChild(ds);
    var pre = document.createElement('pre'); pre.id = 'was-card-json'; pre.style.cssText = 'white-space:pre-wrap;word-break:break-all;margin:6px 0 0;font:11px ui-monospace,Menlo,Consolas,monospace;color:#d1d7db;max-height:220px;overflow:auto';
    det.appendChild(pre); body.appendChild(det);

    // 5. message + send
    body.appendChild(lab('Message text \u2014 yours; links in it never change the card'));
    var ta = document.createElement('textarea'); ta.id = 'was-card-text'; ta.dir = 'auto'; ta.rows = 2;
    ta.style.cssText = UI_S + ';width:100%;box-sizing:border-box;resize:vertical;font:13px system-ui'; body.appendChild(ta);
    var incl = document.createElement('label'); incl.style.cssText = 'display:flex;gap:6px;align-items:center;color:#d1d7db';
    var fIncl = document.createElement('input'); fIncl.type = 'checkbox'; fIncl.id = 'was-card-inclink'; fIncl.checked = false;
    incl.appendChild(fIncl); incl.appendChild(document.createTextNode('Also put the click destination in the message text (off: the card\u2019s link comes only from the field above)'));
    body.appendChild(incl);
    var acts = document.createElement('div'); acts.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px';
    var bCancel = mkb('Cancel', function () { close(); });
    var bJson = mkb('Copy JSON', function () { if (cur) copyText(JSON.stringify(cur.toJSON(), null, 2)).then(function () { toast('Preview JSON copied'); }); }); bJson.id = 'was-card-copyjson';
    var bLink = mkb('Copy link', function () { if (cur) copyText(cur.url).then(function () { toast('Link copied'); }); }); bLink.id = 'was-card-copylink';
    var bThumb = mkb('Download image', function () {
      if (!cur || !cur.thumbnailDataUrl) return;
      dataURLToBlob(cur.thumbnailDataUrl).then(function (b) { saveBlob(b, 'link-card-' + Date.now() + '.jpg'); toast('Downloaded'); });
    }); bThumb.id = 'was-card-dlthumb';
    var bSend = mkb('Send to this chat\u2026', function () { doSend(); }); bSend.id = 'was-card-send'; bSend.style.cssText = UI_B + ';background:#128c4a;color:#fff';
    [bCancel, bJson, bLink, bThumb, bSend].forEach(function (b) { acts.appendChild(b); });
    body.appendChild(acts);

    var image = null, extra = {}, cur = null, busy = false, actErr = ''; // actErr: last fetch / image / message problem, kept until the next action
    var en = function (b, on) { b.disabled = !on; b.style.opacity = on ? '' : '.5'; b.style.cursor = on ? 'pointer' : 'not-allowed'; };
    function state() { return { click: fClick.value, shown: fShown.value, title: fTitle.value, description: fDesc.value, image: image, richPreviewType: extra.richPreviewType, doNotPlayInline: extra.doNotPlayInline }; }
    function render() {
      cur = null;
      var hasClick = !!fClick.value.trim();
      var modelErr = '';
      if (hasClick) { try { cur = cardModel(state()); } catch (e) { modelErr = String(e && e.message || e); } }
      err.textContent = [modelErr, actErr].filter(Boolean).join('\n');
      card.style.display = cur ? '' : 'none'; empty.style.display = cur ? 'none' : '';
      var tu = cur ? cur.thumbnailDataUrl : (image ? 'data:image/jpeg;base64,' + (image.hq || image.thumb) : null);
      if (tu) imgPrev.src = tu; else imgPrev.removeAttribute('src');
      if (cur) {
        var th = card.querySelector('#was-card-thumb');
        if (tu) { th.src = tu; th.style.display = ''; } else { th.removeAttribute('src'); th.style.display = 'none'; }
        card.querySelector('#was-card-title').textContent = cur.title || '';
        card.querySelector('#was-card-desc').textContent = cur.description || '';
        card.querySelector('#was-card-domain-out').textContent = cur.domain || '';
        card.querySelector('#was-card-opens').textContent = 'Link in message: ' + cur.url + (cur.canonicalUrl !== cur.url ? '\nShown link: ' + cur.canonicalUrl : '');
        card.querySelector('#was-card-opens').style.whiteSpace = 'pre-wrap';
        var j = cur.toJSON(); if (j.thumbnailDataUrl) j.thumbnailDataUrl = j.thumbnailDataUrl.slice(0, 60) + '\u2026 (' + j.thumbnailDataUrl.length + ' chars)';
        pre.textContent = JSON.stringify(j, null, 2);
      } else pre.textContent = '';
      en(bJson, !!cur); en(bLink, !!cur); en(bThumb, !!(cur && cur.thumbnailDataUrl)); en(bSend, !!cur && !busy); en(bFetch, !busy);
    }
    function setImage(p, what) {
      actErr = ''; render();
      return p.then(function (im) { image = im; imgInfo.textContent = what + ': ' + im.w + '\u00d7' + im.h + (im.custom && (im.w < 140 || im.h < 100) ? ' (small: only the thumbnail is sent)' : ''); render(); },
        function (e) { actErr = String(e && e.message || e); render(); });
    }
    function loadImgUrl() { var u = fImgUrl.value.trim(); if (!u) { actErr = 'Enter an image link first.'; render(); return; } setImage(cardImageFromUrl(u), 'Image from link'); }
    file.onchange = function () { var f = file.files && file.files[0]; if (f) setImage(cardImageFromBlob(f), 'Your image'); file.value = ''; };
    box.addEventListener('paste', function (e) {
      var items = e.clipboardData && e.clipboardData.files, f = null;
      for (var i = 0; items && i < items.length; i++) if (/^image\//.test(items[i].type)) { f = items[i]; break; }
      e.stopPropagation(); // never reaches WhatsApp's own paste handling
      if (!f) return;
      e.preventDefault(); setImage(cardImageFromBlob(f), 'Pasted image');
    }, true);
    function doFetch() {
      var u = fUrl.value.trim();
      if (!u) { actErr = 'Enter a link to fetch, or fill in the card yourself.'; render(); return; }
      u = cardNormUrl(u); fUrl.value = u;
      busy = true; actErr = ''; empty.textContent = 'Fetching the preview\u2026'; render();
      cardFetch(u).then(function (p) {
        fTitle.value = p.title || ''; fDesc.value = p.description || '';
        var im = cardImageFromRaw(p.raw); image = im; imgInfo.textContent = im ? 'Fetched image' + (im.w ? ': ' + im.w + '\u00d7' + im.h : '') : 'The fetched preview has no image';
        extra = { richPreviewType: p.raw && p.raw.richPreviewType, doNotPlayInline: p.raw && p.raw.doNotPlayInline };
        if (!fClick.value.trim()) fClick.value = p.url;
      }, function (e) { actErr = 'No preview: ' + String(e && e.message || e); })
        .then(function () { busy = false; empty.textContent = 'Enter a click destination, or fetch a link.'; render(); });
    }
    function doSend() {
      if (!cur) return;
      var chat = activeChatInfo();
      if (!chat) { waInfo('Open the chat you want to send the card to first.'); return; }
      var m;
      try { m = buildCardMessage(cur, ta.value, fIncl.checked); actErr = ''; render(); } catch (e) { actErr = String(e && e.message || e); render(); return; }
      var sentImg = image;
      waConfirm('Send this link card to \u201c' + chat.name + '\u201d?\n\nEveryone in this chat receives it.\n\nText:\n' + m.text + '\n\nCard: ' + (m.linkPreview.title || '(no title)') +
        '\nLink in message: ' + m.linkPreview.matchedText + (m.linkPreview.canonicalUrl !== m.linkPreview.matchedText ? '\nShown link: ' + m.linkPreview.canonicalUrl : '') +
        '\nImage: ' + (sentImg ? (sentImg.custom ? 'yours' + (sentImg.w >= 140 && sentImg.h >= 100 ? ' (larger version uploaded to WhatsApp on Send)' : '') : 'fetched') : 'none'), function () {
        busy = true; render();
        sendLinkCard(chat.id, cur, ta.value, fIncl.checked, sentImg).then(function (r) { toast('Link card sent' + (sentImg && sentImg.custom && !r.hq ? ' (small image only)' : '')); close(); },
          function (e) { busy = false; render(); waInfo('Sending failed: ' + String(e && e.message || e)); });
      });
    }
    var later = null;
    [fClick, fShown, fTitle, fDesc].forEach(function (el) { el.addEventListener('input', function () { clearTimeout(later); later = setTimeout(render, 120); }); });
    var msgEdit = function () { if (/^The message is empty/.test(actErr)) { actErr = ''; render(); } };
    ta.addEventListener('input', msgEdit); fIncl.addEventListener('change', msgEdit);
    fUrl.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doFetch(); } });
    fImgUrl.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); loadImgUrl(); } });
    var w = overlay('wa-stealth-card', box, function () { clearTimeout(later); });
    shieldKeys(box);
    function close() { if (w.__close) w.__close(); }
    render();
    setTimeout(function () { try { fUrl.focus(); } catch (e) {} }, 0);
    return w;
  }

  // ----- putting the image into the draft -----
  function captionBoxes() { return [].filter.call(document.querySelectorAll('div[contenteditable="true"]'), function (x) { return !isOurs(x) && !x.closest('#main footer'); }); }
  function copyImage(blob) {
    try {
      if (!navigator.clipboard || typeof ClipboardItem !== 'function') return Promise.reject(new Error('clipboard unavailable'));
      return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    } catch (e) { return Promise.reject(e); }
  }
  // Pastes the PNG into the message box, which opens WhatsApp's image editor (caption + send). Resolves 'editor'
  // when the editor's caption box shows up, else copies the image so you can paste it with Ctrl+V.
  function insertImageIntoDraft(blob) {
    var p = composerParts();
    if (!p) return Promise.reject(new Error('Open a chat first'));
    var before = captionBoxes();
    var file;
    try { file = new File([blob], 'stylized-' + Date.now() + '.png', { type: 'image/png' }); } catch (e) { return Promise.reject(e); }
    try {
      var dt = new DataTransfer(); dt.items.add(file);
      p.input.focus();
      p.input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    } catch (e) { logW('paste into the message box failed', e && e.message); }
    var t0 = Date.now();
    return new Promise(function (res) {
      (function poll() {
        var now = captionBoxes();
        if (now.some(function (x) { return before.indexOf(x) < 0; })) return res('editor');
        if (Date.now() - t0 > 2000) return res('unknown');
        setTimeout(poll, 120);
      })();
    }).then(function (how) {
      if (how === 'editor') return how;
      return copyImage(blob).then(function () { return 'copied'; }, function () { return 'unknown'; });
    });
  }

  // ----- the dialog -----
  function showStyledText() {
    var cfg = normalizeStyled(prefs.styledText);
    var box = document.createElement('div'); box.className = 'was-root';
    box.style.cssText = 'background:#0b141a;color:#e9edef;width:620px;max-width:95vw;max-height:92vh;overflow:auto;border-radius:12px;border:1px solid #2a3942;font:12px system-ui';
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:12px;background:#111b21;border-bottom:1px solid #2a3942;border-radius:12px 12px 0 0"><span style="font-size:15px">\uD83D\uDE0E</span><b style="flex:1">Stylized text</b></div>' +
      '<div id="was-sty-body" style="padding:12px;display:flex;flex-direction:column;gap:8px"></div>';
    var body = box.querySelector('#was-sty-body');
    var lab = function (t) { var d = document.createElement('div'); d.style.cssText = 'color:#8696a0'; d.textContent = t; return d; };
    body.appendChild(lab('Heading (optional \u2014 a default name is used when empty)'));
    var head = document.createElement('input'); head.id = 'was-sty-heading'; head.dir = 'auto'; head.value = cfg.heading; head.placeholder = 'You';
    head.style.cssText = UI_S + ';width:100%;box-sizing:border-box'; body.appendChild(head);
    body.appendChild(lab('Text'));
    var ta = document.createElement('textarea'); ta.id = 'was-sty-text'; ta.dir = 'auto'; ta.rows = 5;
    ta.placeholder = '*bold* _italic_ ~strike~ `code` ```mono```\n- bullet   1. number   > quote';
    ta.style.cssText = UI_S + ';width:100%;box-sizing:border-box;resize:vertical;font:13px system-ui'; body.appendChild(ta);

    // Advanced (collapsed)
    var adv = document.createElement('details'); adv.id = 'was-sty-adv'; adv.style.cssText = 'border:1px solid #2a3942;border-radius:8px;padding:6px 10px';
    var sum = document.createElement('summary'); sum.textContent = 'Advanced'; sum.style.cssText = 'cursor:pointer;color:#d1d7db'; adv.appendChild(sum);
    var prow = document.createElement('div'); prow.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0';
    prow.appendChild(document.createTextNode('Preset'));
    var psel = document.createElement('select'); psel.id = 'was-sty-preset'; psel.style.cssText = UI_S;
    [['1', '1 \u2014 green (default)'], ['2', '2 \u2014 pink'], ['0', 'None \u2014 set every option']].forEach(function (x) { var o = document.createElement('option'); o.value = x[0]; o.textContent = x[1]; psel.appendChild(o); });
    psel.value = String(cfg.preset); prow.appendChild(psel);
    var mkb = function (t, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = UI_B; b.onclick = fn; return b; };
    var fields = {};
    var fill = function (n) { STY_KEYS.forEach(function (k) { fields[k].value = STY_SHORTCUTS.indexOf(k) > -1 ? '' : (STY_PRESETS[n][k] || ''); }); refresh(); };
    prow.appendChild(mkb('Fill from preset 1', function () { fill(1); }));
    prow.appendChild(mkb('Fill from preset 2', function () { fill(2); }));
    prow.appendChild(mkb('Clear all', function () { STY_KEYS.forEach(function (k) { fields[k].value = ''; }); refresh(); }));
    adv.appendChild(prow);
    var hint = document.createElement('div'); hint.id = 'was-sty-hint'; hint.style.cssText = 'color:#8696a0;font-size:11px;margin:0 0 6px'; adv.appendChild(hint);
    var groups = {};
    STY_FIELDS.forEach(function (f) {
      var g = groups[f[2]];
      if (!g) {
        var gt = document.createElement('div'); gt.textContent = f[2]; gt.style.cssText = 'color:#d1d7db;margin:6px 0 2px'; adv.appendChild(gt);
        g = groups[f[2]] = document.createElement('div'); g.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px'; adv.appendChild(g);
      }
      var l = document.createElement('label'); l.style.cssText = 'display:flex;flex-direction:column;gap:2px;color:#aebac1;font-size:11px' + (f[0] === 'font' ? ';grid-column:1/-1' : '');
      var lt = document.createElement('span'); lt.setAttribute('data-sty-label', f[0]); lt.textContent = f[1];
      var row = document.createElement('span'); row.style.cssText = 'display:flex;gap:4px;align-items:center';
      var inp = document.createElement('input'); inp.setAttribute('data-sty-key', f[0]); inp.value = cfg.opts[f[0]] || ''; inp.style.cssText = UI_S + ';flex:1;min-width:0';
      row.appendChild(inp);
      if (STY_COLORS.indexOf(f[0]) > -1) { var sw = document.createElement('span'); sw.setAttribute('data-sty-swatch', f[0]); sw.style.cssText = 'width:16px;height:16px;border-radius:4px;border:1px solid rgba(127,127,127,.55);flex:none'; /* not #2a3942: the light theme repaints that */ row.appendChild(sw); }
      l.appendChild(lt); l.appendChild(row); g.appendChild(l); fields[f[0]] = inp;
    });
    body.appendChild(adv);

    // Preview + actions
    var pv = document.createElement('div'); pv.style.cssText = 'background:#e7e2dc;border-radius:8px;padding:10px;min-height:40px;display:flex;align-items:center;justify-content:center';
    var img = document.createElement('img'); img.id = 'was-sty-img'; img.alt = 'preview'; img.style.cssText = 'max-width:100%;display:none'; pv.appendChild(img);
    var err = document.createElement('div'); err.id = 'was-sty-err'; err.style.cssText = 'color:#ff8a8a;white-space:pre-wrap';
    var meta = document.createElement('div'); meta.id = 'was-sty-meta'; meta.style.cssText = 'color:#8696a0;font-size:11px';
    body.appendChild(lab('Preview')); body.appendChild(pv); body.appendChild(err); body.appendChild(meta);
    var acts = document.createElement('div'); acts.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:4px';
    var bIns = mkb('Add to draft', function () { act('insert'); }); bIns.id = 'was-sty-insert'; bIns.style.cssText = UI_B + ';background:#128c4a;color:#fff';
    var bCopy = mkb('Copy image', function () { act('copy'); }); bCopy.id = 'was-sty-copy';
    var bDl = mkb('Download PNG', function () { act('download'); }); bDl.id = 'was-sty-download';
    var bCancel = mkb('Cancel', function () { close(); });
    acts.appendChild(bCancel); acts.appendChild(bDl); acts.appendChild(bCopy); acts.appendChild(bIns);
    body.appendChild(acts);

    var current = { url: '', err: '' };
    var readOpts = function () { var o = {}; STY_KEYS.forEach(function (k) { var v = fields[k].value.trim(); if (v) o[k] = v; }); return o; };
    var presetNow = function () { return +psel.value; };
    function syncHints() {
      var p = presetNow();
      hint.textContent = p ? 'Preset ' + p + ': leave a field empty to keep the preset value (shown faded). Shortcuts: accent = bar + name, padding = both paddings, width = box width, height = fixed height. The box is fixed-width unless shrink is true.'
        : 'No preset: every option is required (shortcuts count for the options they replace). Tip: "Fill from preset" then edit.';
      STY_KEYS.forEach(function (k) {
        var sc = STY_SHORTCUTS.indexOf(k) > -1;
        fields[k].placeholder = p ? (sc ? (k === 'shrink' ? 'false' : 'optional') : (STY_PRESETS[p][k] || '')) : (sc ? (k === 'shrink' ? 'false (optional)' : 'optional shortcut') : 'required');
        var lt = adv.querySelector('[data-sty-label="' + k + '"]'); var f = STY_FIELDS.filter(function (x) { return x[0] === k; })[0];
        lt.textContent = f[1] + (!p && !sc ? ' *' : '');
        var sw = adv.querySelector('[data-sty-swatch="' + k + '"]');
        if (sw) { var v = fields[k].value.trim() || (p ? (STY_PRESETS[p][k] || '') : ''); var named = { green: '#1d8755', teal: '#028377', pink: '#d42966' }[v]; sw.style.background = named || (v && CSS.supports('color', v) ? v : 'transparent'); }
      });
    }
    function refresh() {
      syncHints();
      try {
        current.url = styRender(ta.value, head.value, presetNow(), readOpts()); current.err = '';
        img.src = current.url; img.style.display = '';
        img.onload = function () { meta.textContent = img.naturalWidth + ' \u00d7 ' + img.naturalHeight + ' px PNG \u00b7 text past \u201cmax rows\u201d is cut with \u2026 (preset 1: 2 rows, preset 2: 3; Infinity = all)'; };
        err.textContent = '';
      } catch (e) {
        current.url = ''; current.err = String(e && e.message || e);
        img.style.display = 'none'; meta.textContent = ''; err.textContent = current.err;
      }
      var ok = !!current.url && !!ta.value.trim();
      [bIns, bCopy, bDl].forEach(function (b) { b.disabled = !ok; b.style.opacity = ok ? '' : '.5'; b.style.cursor = ok ? 'pointer' : 'not-allowed'; });
    }
    var timer = null;
    var later = function () { clearTimeout(timer); timer = setTimeout(refresh, 150); };
    [head, ta].concat(STY_KEYS.map(function (k) { return fields[k]; })).forEach(function (el) { el.addEventListener('input', later); });
    psel.onchange = refresh;
    function remember() { prefs.styledText = normalizeStyled({ preset: presetNow(), opts: readOpts(), heading: head.value }); return savePrefs(); }
    function act(kind) {
      refresh();
      if (!current.url || !ta.value.trim()) { if (!ta.value.trim()) err.textContent = 'Type some text first.'; return; }
      remember();
      dataURLToBlob(current.url).then(function (blob) {
        if (kind === 'download') { saveBlob(blob, 'stylized-' + Date.now() + '.png'); toast('Downloaded'); return; }
        if (kind === 'copy') return copyImage(blob).then(function () { toast('Image copied \u2014 paste it anywhere with Ctrl+V'); }, function (e) { waInfo('Copy failed: ' + (e && e.message || e) + '\n\nUse Download PNG instead.'); });
        close();
        return insertImageIntoDraft(blob).then(function (how) {
          if (how === 'editor') toast('Added to your draft \u2014 add a caption if you like, then send');
          else if (how === 'copied') toast('If WhatsApp\u2019s image editor didn\u2019t open, click the message box and press Ctrl+V (the image is on your clipboard)');
          else toast('If WhatsApp\u2019s image editor didn\u2019t open, use Copy image or Download PNG');
        }, function (e) { waInfo(String(e && e.message || e)); });
      });
    }
    var w = overlay('wa-stealth-styled', box, function () { clearTimeout(timer); remember(); });
    shieldKeys(box);
    function close() { if (w.__close) w.__close(); }
    if (cfg.preset === 0 || Object.keys(cfg.opts).length) adv.open = true;
    refresh();
    setTimeout(function () { try { ta.focus(); } catch (e) {} }, 0);
    return w;
  }

  function decorate() {
    // Voice notes and media: decided from WhatsApp's message data first, page markup as a fallback.
    // Which buttons appear follows Settings > General > In-chat buttons.
    var cb = prefs.chatButtons || {};
    document.querySelectorAll('[data-id]').forEach(function (node) {
      if (isOurs(node) || (node.parentElement && node.parentElement.closest('[data-id]'))) return;
      var id = node.getAttribute('data-id'); if (!id || /\s/.test(id)) return;
      var kind = msgMediaKind(node, id);
      var drop = function (label) { var x = node.querySelector('[data-was="' + label + '"]'); if (x) x.remove(); };
      if (kind !== 'audio' || !cb.listen) drop('Listen');
      if (kind !== 'media' || !cb.media) { drop('View'); drop('Download'); }
      if (kind) { var mdl = msgModel(id); if (mdl) watchModel(mdl); } // media WhatsApp already has -> history
      // \u2713 receipts: only while stealth is on, only when something is still unsent for this message.
      var av = state.on && cb.receipts !== false ? rcptAvail(id) : null;
      if (av && (av.read || av.played)) {
        var rt = 'Send a receipt for this message: ' + [av.read && 'read', av.played && 'played'].filter(Boolean).join(' / ');
        var ex = node.querySelector('[data-was="\u2713"]');
        if (ex) ex.title = rt;
        else { placeButtons(node, node.querySelector('.message-in, .message-out, [data-testid="msg-container"]')); addBtn(node, '\u2713', rt, function (b) { var fresh = rcptAvail(id); if (fresh) receiptMenu(b, fresh); }); }
      } else drop('\u2713');
      if (!kind || isOwnMsg(node, id)) return; // your own media gets no buttons (and no injected bar)
      placeButtons(node, node.querySelector('.message-in, .message-out, [data-testid="msg-container"]')); // anchor to the bubble, not the tiny play/media icon
      if (kind === 'audio' && cb.listen) {
        addBtn(node, 'Listen', 'Download and play here, no played receipt', function () {
          downloadBlob(id).then(playBlob).catch(function (e) {
            var pb = findNativePlay(node);
            var warn = playedHooked() ? '' : '\n\nWARNING: the "played" receipt is not blocked right now, so WhatsApp\u2019s player WILL send it.';
            if (pb) waConfirm('Stealth download failed: ' + e.message + '\n\nUse WhatsApp\u2019s own player instead?' + warn, function () { nativeClick(pb); });
            else waInfo('Stealth play failed: ' + e.message);
          });
        });
      }
      if (kind === 'media' && cb.media) {
        addBtn(node, 'View', 'Download-first viewer, no open/read mark', function () {
          downloadBlob(id).then(viewBlob).catch(function (e) {
            var imgEl = node.querySelector('[data-testid="image-thumb"] img, img[src^="blob:"], img[src^="data:"]');
            if (imgEl && imgEl.src) viewBlob(new Blob([], { type: 'image/jpeg' }), imgEl.src); // low-res thumbnail fallback
            else waInfo('View failed: ' + e.message);
          });
        });
        addBtn(node, 'Download', 'Download without opening', function () {
          downloadBlob(id).then(function (b) { saveBlob(b); }).catch(function (e) { waInfo('Download failed: ' + e.message); });
        });
      }
    });
    // Edited / deleted messages: a History button. Decided by what WAS captured (any language, any DOM), then by
    // WhatsApp's message model, then by the visible label as a last resort.
    document.querySelectorAll('[data-id]').forEach(function (node) {
      if (isOurs(node) || (node.parentElement && node.parentElement.closest('[data-id]'))) return;
      var domId = node.getAttribute('data-id'); if (!domId || /\s/.test(domId)) return;
      var f = histIdx[bareId(domId)], why = f ? (f.d ? 'deleted' : 'edited') : '';
      if (!why) why = modelEditState(msgModel(domId));
      if (!why) {
        var c = node.cloneNode(true); c.querySelectorAll('[data-was]').forEach(function (n) { n.remove(); });
        var t = c.textContent || '';
        why = DELETED_RE.test(t) ? 'deleted' : EDITED_RE.test(t) ? 'edited' : '';
      }
      var btnEl = node.querySelector('[data-was="History"]');
      if (!why || !cb.history) { if (btnEl) btnEl.remove(); return; }
      var title = f ? 'Captured ' + (f.d && f.e ? 'edits + deletion' : f.d ? 'before deletion' : f.n + ' versions') + ' \u2014 show text, versions and attachment' : 'WhatsApp marks this ' + why + '; open to see what WAS captured';
      if (btnEl) { btnEl.title = title; return; }
      if (!f && isOwnMsg(node, domId)) return; // WAS never records your own messages
      placeButtons(node, node.querySelector('.message-in, .message-out, [data-testid="msg-container"]'));
      node.dataset.wasAllowOwn = '1';
      addBtn(node, 'History', title, function () {
        (f ? idb.get(f.id) : Promise.resolve(null)).then(function (r) { return r || findRecord(domId); }).then(function (m) {
          if (!m) { waInfo('Nothing was captured for this message before it was ' + why + '. WAS records messages it sees while it runs.'); return; }
          showMessageHistory(m);
        });
      });
    });
    try { updateSelBar(); } catch (e) {}
    try { ensureStyledBtn(); } catch (e) { logE('stylized-text button', e); }
    // An emptied bar (buttons switched off, nothing left to send) is removed with its layout tweak.
    document.querySelectorAll('[data-was-bar]').forEach(function (b) { if (!b.children.length) b.remove(); });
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
    if (state.testing) return; // test sandbox open: live DOM is rescanned when it closes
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
  // ---------- Self-test (Debug > Tests, waStealth.selfTest(), included in diagnostics) ----------
  // Non-destructive: never writes history; uses one scratch settings key; swaps in a config fixture only for
  // synchronous checks (so a live message can never be judged against test rules).
  var lastSelfTest = null;
  function unzipEntries(buf) { // minimal reader for our own stored (method 0) zips; verifies CRCs
    var dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder(), out = {}, eocd = -1;
    for (var i = u8.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('no end-of-central-directory record');
    var n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
    for (var k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad central directory entry ' + k);
      var method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      if (dv.getUint32(off, true) !== 0x04034b50) throw new Error('bad local header for ' + name);
      var start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u8.subarray(start, start + size);
      if (method !== 0) throw new Error(name + ': unexpected compression');
      if (crc32(data) !== crc) throw new Error(name + ': CRC mismatch');
      out[name] = dec.decode(data);
      p += 46 + nl + el + cl;
    }
    return out;
  }
  function selfTestFixtureRecords() {
    var t = Date.now(), iso = new Date(t).toISOString();
    var v = function (txt) { return [{ text: txt, at: iso, kind: 'original' }]; };
    return [
      { id: 'false_10000000001@c.us_STA', chatId: '10000000001@c.us', type: 'chat', text: 'dm edited <b>&"x"</b> =1+1', ts: t, seenAt: iso, editedAt: iso, versions: v('dm original').concat([{ text: 'dm edited <b>&"x"</b> =1+1', at: iso, kind: 'edit' }]) },
      { id: 'false_10000000002@c.us_STB', chatId: '10000000002@c.us', type: 'chat', text: 'dm deleted \u05e9\u05dc\u05d5\u05dd', ts: t, seenAt: iso, deletedAt: iso, versions: v('dm deleted \u05e9\u05dc\u05d5\u05dd') },
      { id: 'false_100000000099@g.us_STC_10000000003@c.us', chatId: '100000000099@g.us', author: '10000000003@c.us', type: 'chat', text: 'group plain', ts: t, seenAt: iso, versions: v('group plain') },
      { id: 'false_status@broadcast_STD_10000000001@c.us', chatId: 'status@broadcast', author: '10000000001@c.us', type: 'chat', text: 'status deleted', ts: t, seenAt: iso, deletedAt: iso, versions: v('status deleted') },
      { id: 'media:false_10000000004@c.us_STE', chatId: '10000000004@c.us', type: 'image/png', waType: 'image', blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), ts: t, seenAt: iso, versions: [{ text: 'media captured', at: iso, kind: 'media' }] },
      { id: 'false_100000000077@newsletter_STF', chatId: '100000000077@newsletter', type: 'chat', text: 'channel \u0001 ctrl', ts: t, seenAt: iso, versions: v('channel \u0001 ctrl') }
    ];
  }
  function selfTest() {
    var results = [], started = Date.now();
    var add = function (name, status, info) { results.push({ name: name, status: status, info: info == null ? '' : (typeof info === 'string' ? info : safeStringify(info, 3, 0)).slice(0, 600) }); };
    var steps = [];
    var step = function (name, fn) { steps.push(function () { return Promise.resolve().then(fn).then(function (r) { if (r && r.status) add(name, r.status, r.info); else add(name, 'pass', r); }, function (e) { add(name, 'fail', (e && e.message) || String(e)); }); }); };
    var W = window.WPP;
    step('wa-js loaded and ready', function () {
      if (!W) throw new Error('window.WPP missing');
      return { status: (W.isFullReady || W.isReady) ? 'pass' : 'warn', info: { version: W.version, isReady: !!W.isReady, isFullReady: !!W.isFullReady, loaderType: W.loader && W.loader.loaderType } };
    });
    step('internal receipt modules hooked', function () {
      var missing = RECEIPT_TARGETS.filter(function (t) { return !state.waMarkers[t.id]; }).map(function (t) { return t.id; });
      if (!waHookCount()) return { status: (W && W.isFullReady) ? 'fail' : 'warn', info: 'no internal hooks yet' + (W && W.isFullReady ? '' : ' (WhatsApp not fully loaded)') };
      return { status: missing.length ? 'warn' : 'pass', info: { hooks: waHookCount(), missing: missing, markers: state.waMarkers, blockedSoFar: state.blocked } };
    });
    step('presence hooks (ghost / hide typing)', function () {
      var missing = WA_TARGETS.filter(function (t) { return t.presence && !state.waMarkers[t.id]; }).map(function (t) { return t.id; });
      if (!presHookCount()) return { status: (W && W.isFullReady) ? 'warn' : 'info', info: 'no presence hooks' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : '') };
      return { status: missing.length ? 'warn' : 'pass', info: { hooks: presHookCount(), missing: missing, ghost: config.presence.ghost, hideTyping: config.presence.hideTyping, blocked: state.presenceBlocked } };
    });
    step('stealth switch and visibility spoof agree', function () {
      if (document.hidden !== state.on || (document.visibilityState === 'hidden') !== state.on) throw new Error('hidden=' + document.hidden + ' visibilityState=' + document.visibilityState + ' on=' + state.on);
      return { on: state.on };
    });
    step('WhatsApp module loader intact (__d / require)', function () {
      var meta = W && W.loader && W.loader.loaderType === 'meta';
      if (typeof window.__d === 'function' && typeof window.require === 'function') return { __d: 'function', guard: instance.loader };
      return { status: meta ? 'fail' : 'warn', info: { __d: typeof window.__d, require: typeof window.require, loaderType: W && W.loader && W.loader.loaderType, guard: instance.loader } };
    });
    step('single WAS instance', function () { if (instance.duplicates) throw new Error((instance.duplicates + 1) + ' copies running: ' + instance.duplicateVersions.join(', ')); return 'ok'; });
    step('wa-js APIs used by WAS', function () {
      var need = { 'chat.openChatAt': W && W.chat && W.chat.openChatAt, 'chat.openChatBottom': W && W.chat && W.chat.openChatBottom, 'chat.downloadMedia': W && W.chat && W.chat.downloadMedia,
        'chat.getActiveChat': W && W.chat && W.chat.getActiveChat, 'contact.get': W && W.contact && W.contact.get, 'contact.getProfilePictureUrl': W && W.contact && W.contact.getProfilePictureUrl,
        'whatsapp.MsgStore': W && W.whatsapp && W.whatsapp.MsgStore, 'whatsapp.StatusV3Store': W && W.whatsapp && W.whatsapp.StatusV3Store, 'on (events)': W && W.on };
      var missing = Object.keys(need).filter(function (k) { return !need[k]; });
      return { status: missing.length ? 'warn' : 'pass', info: missing.length ? { missing: missing } : 'all present' };
    });
    step('history events bound', function () { return { status: eventsBound ? 'pass' : 'warn', info: { bound: eventsBound, seen: state.counts } }; });
    step('IndexedDB read/write (scratch key)', function () {
      var token = 'st-' + Date.now();
      return idb.putSetting('__selftest', token).then(function () { return idb.getSetting('__selftest'); }).then(function (r) {
        if (!r || r.v !== token) throw new Error('read back mismatch');
        return tx('settings', 'readwrite', function (s) { return s.delete('__selftest'); });
      }).then(function () { return Promise.all([idb.all(), idb.events()]); }).then(function (rr) { return { records: (rr[0] || []).length, events: (rr[1] || []).length }; });
    });
    step('rules engine (global \u2192 kind \u2192 chat / status contact)', function () {
      var saved = config, problems = [];
      try {
        config = normalizeConfig({ global: { retentionDays: 30, capture: { sticker: false } }, kinds: { status: { retentionDays: 2, capture: { video: false } }, group: { ignored: true } },
          overrides: { 'status:10000000001@c.us': { retentionDays: 7, ignored: true }, '100000000099@g.us': { ignored: false }, '10000000003@c.us': { disabled: true } } });
        var exp = function (name, got, want) { if (got !== want) problems.push(name + ': got ' + got + ', want ' + want); };
        exp('status contact retention', recCfg({ chatId: STATUS_JID, author: '10000000001@c.us' }).retentionDays, 7);
        exp('status contact ignored', recCfg({ chatId: STATUS_JID, author: '10000000001@c.us' }).ignored, true);
        exp('other status uses kind', recCfg({ chatId: STATUS_JID, author: '10000000002@c.us' }).retentionDays, 2);
        exp('group explicit unignore', recCfg({ chatId: '100000000099@g.us', author: '10000000002@c.us' }).ignored, false);
        exp('other group kind-ignored', recCfg({ chatId: '100000000088@g.us', author: '10000000002@c.us' }).ignored, true);
        exp('group sender override stricter', recCfg({ chatId: '100000000088@g.us', author: '10000000003@c.us' }).disabled, true);
        exp('dm inherits global', recCfg({ chatId: '10000000002@c.us' }).retentionDays, 30);
        exp('status video capture off', captureAllowed({ chatId: STATUS_JID, author: '10000000002@c.us', type: 'video' }), false);
        exp('global sticker off', captureAllowed({ chatId: '10000000002@c.us', type: 'sticker' }), false);
      } finally { config = saved; }
      if (problems.length) throw new Error(problems.join('; '));
      return '9 checks';
    });
    step('legacy (6.8.x) config migration', function () {
      var c = normalizeConfig({ global: { capture: { status: false, channel: false, image: false } }, overrides: { 'status@broadcast': { retentionDays: 3 }, 'x@c.us': { capture: { status: false } } } });
      var ok = c.kinds.status.retentionDays === 3 && c.kinds.channel.disabled === true && c.global.capture.image === false && !c.overrides['status@broadcast'] && !('status' in c.global.capture) && !(c.overrides['x@c.us'].capture);
      if (!ok) throw new Error(safeStringify(c, 3, 0));
      return 'ok';
    });
    step('history filter engine', function () {
      var base = { show: ['deleted', 'edited', 'media', 'other'], kind: KINDS.slice(), cat: CATS.slice(), ignored: 'show', q: '', from: '', to: '' };
      var cases = [
        [{}, 6], [{ show: ['deleted', 'edited', 'media'] }, 4], [{ show: ['deleted'] }, 2], [{ kind: ['status'] }, 1], [{ kind: ['dm'] }, 3],
        [{ kind: ['dm'], cat: ['image'] }, 1], [{ kind: [] }, 0], [{ q: 'channel' }, 1], [{ show: ['other'], kind: ['group', 'channel'] }, 2]
      ];
      return cases.reduce(function (p, cs) {
        return p.then(function (bad) {
          return filterRecords({ records: selfTestFixtureRecords(), filters: Object.assign({}, base, cs[0]) }).then(function (r) { if (r.msgs.length !== cs[1]) bad.push(JSON.stringify(cs[0]) + ' -> ' + r.msgs.length + ' (want ' + cs[1] + ')'); return bad; });
        });
      }, Promise.resolve([])).then(function (bad) { if (bad.length) throw new Error(bad.join('; ')); return cases.length + ' cases'; });
    });
    step('exports: Excel (.xlsx) structure', function () {
      return entryViews(selfTestFixtureRecords()).then(function (groups) {
        return buildXlsx(groups).arrayBuffer().then(function (buf) {
          var files = unzipEntries(buf), need = ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'docProps/core.xml'];
          var missing = need.filter(function (n) { return !(n in files); });
          if (missing.length) throw new Error('missing parts: ' + missing.join(', '));
          Object.keys(files).forEach(function (n) { var d = new DOMParser().parseFromString(files[n], 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error(n + ' is not well-formed XML'); });
          var rows = (files['xl/worksheets/sheet1.xml'].match(/<row /g) || []).length;
          if (rows !== 7) throw new Error('Messages sheet has ' + rows + ' rows, want 7');
          if (/<f>/.test(files['xl/worksheets/sheet1.xml'])) throw new Error('formula found - text must be inline strings');
          if (/\u0001/.test(files['xl/worksheets/sheet1.xml'])) throw new Error('control character not stripped');
          return { bytes: buf.byteLength, parts: Object.keys(files).length, rows: rows };
        });
      });
    });
    step('exports: HTML transcript', function () {
      return entryViews(selfTestFixtureRecords()).then(function (groups) { return buildHtml(groups, { title: 'self-test', count: 6 }, { embed: true }); }).then(function (html) {
        var d = new DOMParser().parseFromString(html, 'text/html');
        if (d.querySelectorAll('script').length) throw new Error('script element present');
        if (!d.querySelector('meta[http-equiv="Content-Security-Policy"]')) throw new Error('CSP meta missing');
        var arts = d.querySelectorAll('article').length; if (arts !== 6) throw new Error(arts + ' entries, want 6');
        if (d.querySelector('article b b')) throw new Error('message HTML was not escaped');
        if (!d.querySelector('img[src^="data:image/png"]')) throw new Error('embedded image missing');
        return { bytes: html.length, entries: arts, chats: d.querySelectorAll('section').length };
      });
    });
    step('exports: Markdown transcript', function () {
      return entryViews(selfTestFixtureRecords()).then(function (groups) {
        var md = buildMarkdown(groups, { title: 'self-test', count: 6 });
        var heads = (md.match(/^## /gm) || []).length; if (heads !== groups.length) throw new Error(heads + ' chat headings, want ' + groups.length);
        if (md.indexOf('\\<b\\>') < 0) throw new Error('markdown special characters not escaped');
        return { chars: md.length, chats: heads };
      });
    });
    step('data: URL decoder (no fetch)', function () {
      return dataURLToBlob('data:text/plain;base64,V0FTIG9r').then(function (b) { return b.text(); }).then(function (t) { if (t !== 'WAS ok') throw new Error('decoded ' + JSON.stringify(t)); return 'ok'; });
    });
    step('retention preview (read-only, your real data)', function () { return planPrune().then(function (p) { return { status: 'pass', info: { wouldDelete: p.records.length, wouldDropMedia: p.blobs.length, frees: fmtBytes(p.freedBytes) } }; }); });
    step('history list virtualization', function () {
      if (!panelEl || !virt) return { status: 'info', info: 'history panel not open' };
      var inDom = panelEl.querySelectorAll('#was-list .was-row').length;
      return { status: inDom <= Math.max(60, virt.end - virt.start + 1) ? 'pass' : 'fail', info: { matching: virt.msgs.length, inDom: inDom } };
    });
    step('native voice-note play guard', function () {
      var would = state.on && prefs.guardNativePlay && !playedHooked();
      return { status: prefs.guardNativePlay || playedHooked() ? 'pass' : 'warn', info: { guard: prefs.guardNativePlay, playedReceiptBlocked: playedHooked(), promptsNow: would, buttons: prefs.chatButtons } };
    });
    step('receipt filter (read / played blocked, delivered passes)', function () {
      var on = { on: true, allowed: false };
      var cases = [['read', on, 'inactive'], ['played', on, 'inactive'], ['', on, 'pass'], ['read', { on: false }, 'pass'], ['read', { on: true, allowed: true }, 'pass'], ['read-self', on, 'pass']];
      var bad = cases.filter(function (c) { return receiptDecision(c[0], c[1]) !== c[2]; });
      var n = { tag: 'receipt', attrs: { id: 'X', to: 'a@s.whatsapp.net', type: 'read' }, content: null }, c = nodeWith(n, Object.assign({}, n.attrs, { type: 'inactive' }));
      if (bad.length || c.attrs.type !== 'inactive' || n.attrs.type !== 'read') throw new Error('decision table mismatch: ' + JSON.stringify(bad));
      var info = { filter: rcptFilterActive() ? 'active' : 'not found', sender: !!state.stanzaSend, pendingQuery: !!state.pendingRead, seen: rcpt.seen, rewritten: rcpt.rewritten };
      return { status: rcptFilterActive() || !(W && W.isFullReady) ? 'pass' : 'warn', info: info };
    });
    step('stylized text renderer (presets 1 / 2, none needs every option)', function () {
      var a = styRender('WAS *self-test* \u05e9\u05dc\u05d5\u05dd', '', 1, {}), b = styRender('WAS self-test', 'Test', 2, {});
      if (!/^data:image\/png;base64,/.test(a) || !/^data:image\/png;base64,/.test(b) || a === b) throw new Error('renderer did not return two different PNGs');
      var noneErr = ''; try { styRender('x', '', 0, {}); } catch (e) { noneErr = e.message; }
      if (!/preset/i.test(noneErr)) throw new Error('none without options was accepted');
      var full = styRender('x', '', 0, STY_PRESETS[1]);
      return { info: { preset1: Math.round(a.length / 1024) + ' kB', preset2: Math.round(b.length / 1024) + ' kB', noneComplete: /^data:image\/png/.test(full), button: !!document.querySelector('[data-was-sty]') } };
    });
    step('wa-js third-party link-preview servers blocked', function () {
      var img = new Image(), u = 'https://was-selftest.invalid/v1/link-preview/fetch-data.png?url=x';
      img.src = u; var viaProp = !img.getAttribute('src');
      img.setAttribute('src', u); var viaAttr = !img.getAttribute('src');
      var other = lpLeak.test('https://example.com/a.png') === false;
      return { status: lpLeak.active && viaProp && viaAttr && other ? 'pass' : 'fail', info: { active: !!lpLeak.active, configCleared: !!lpLeak.configCleared, blockedThisSession: lpLeak.blocked, hosts: lpLeak.hosts, error: lpLeak.error || '' } };
    });
    step('own chat is exempt from stealth (receipts to yourself)', function () {
      var ids = meIds();
      return { status: ids.length || !(W && W.isFullReady) ? 'pass' : 'warn', info: { ownIdsKnown: ids.length, passedThisSession: rcpt.selfPassed || 0 } };
    });
    step('outbound monitor (nothing sent to contacts on its own)', function () {
      // Every stanza WhatsApp Web emits is tallied. `sends` counts content messages / calls - things a contact receives.
      // It only grows when you actually send; wa-js never adds to it on its own.
      return { status: rcptFilterActive() || !(W && W.isFullReady) ? 'pass' : 'info', info: { stanzasSeen: outbound.total, contentSends: outbound.sends, byTag: outbound.byTag, note: outbound.sends ? 'includes your own sends this session' : 'no content sent this session' } };
    });
    step('media download keys: decrypt round trip', function () {
      var key = bytesToB64(crypto.getRandomValues(new Uint8Array(32))), plain = new TextEncoder().encode('WAS media self-test \u2714');
      return crypto.subtle.digest('SHA-256', plain).then(function (h) {
        var fh = bytesToB64(new Uint8Array(h));
        return encryptMedia(plain, key, 'ptt').then(function (enc) { return decryptMedia(enc, key, 'ptt', fh).then(function (out) {
          if (new TextDecoder().decode(out) !== 'WAS media self-test \u2714') throw new Error('round trip mismatch');
          enc[3] ^= 1;
          return decryptMedia(enc, key, 'ptt', fh).then(function () { throw new Error('tampered file was accepted'); }, function (e) { if (/integrity/.test(e.message)) return { auto: prefs.autoMedia, taps: { lru: !!state.lru, blobCache: !!state.blobCache }, stored: mediaStats.stored }; throw e; });
        }); });
      });
    });
    step('chat History buttons (edited / deleted)', function () {
      var nodes = [].filter.call(document.querySelectorAll('[data-id]'), function (el) { return !isOurs(el) && !(el.parentElement && el.parentElement.closest('[data-id]')); });
      if (!nodes.length) return { status: 'info', info: 'no chat open' };
      var captured = nodes.filter(function (el) { return histIdx[bareId(el.getAttribute('data-id'))]; });
      var withBtn = captured.filter(function (el) { return el.querySelector('[data-was="History"]'); });
      if (prefs.chatButtons && prefs.chatButtons.history === false) return { status: 'info', info: 'History buttons are turned off in Settings' };
      return { status: withBtn.length === captured.length ? 'pass' : 'warn', info: { onScreen: nodes.length, capturedEditedOrDeleted: captured.length, withButton: withBtn.length, indexSize: Object.keys(histIdx).length } };
    });
    step('WhatsApp DOM (open chat)', function () {
      var nodes = [].filter.call(document.querySelectorAll('[data-id]'), function (el) { return !isOurs(el) && !(el.parentElement && el.parentElement.closest('[data-id]')); });
      if (!nodes.length) return { status: 'info', info: 'no chat open' };
      var sample = nodes.slice(0, 40), resolved = sample.filter(function (el) { return !!fullId(el.getAttribute('data-id')); }).length;
      return { status: resolved ? 'pass' : 'warn', info: { messageNodes: nodes.length, idsResolved: resolved + '/' + sample.length } };
    });
    step('storage', function () {
      if (!navigator.storage || !navigator.storage.estimate) return { status: 'info', info: 'estimate unavailable' };
      return navigator.storage.estimate().then(function (e) { var pct = e.quota ? Math.round(e.usage / e.quota * 100) : 0; return { status: pct > 80 ? 'warn' : 'pass', info: { used: fmtBytes(e.usage), quota: fmtBytes(e.quota), pct: pct + '%' } }; });
    });
    return steps.reduce(function (p, s) { return p.then(s); }, Promise.resolve()).then(function () {
      var c = { pass: 0, warn: 0, fail: 0, info: 0 }; results.forEach(function (r) { c[r.status] = (c[r.status] || 0) + 1; });
      lastSelfTest = { version: VERSION, at: nowISO(), ms: Date.now() - started, summary: c, results: results };
      log('self-test:', c.pass + ' pass, ' + c.warn + ' warn, ' + c.fail + ' fail, ' + c.info + ' info');
      return lastSelfTest;
    });
  }
  function selfTestText(r) {
    var icon = { pass: '\u2714', warn: '!', fail: '\u2716', info: '\u00b7' };
    return 'WAS self-test v' + r.version + ' \u00b7 ' + r.at + ' \u00b7 ' + r.ms + ' ms\n' + r.summary.pass + ' pass, ' + r.summary.warn + ' warn, ' + r.summary.fail + ' fail, ' + r.summary.info + ' info\n\n' +
      r.results.map(function (x) { return icon[x.status] + ' ' + x.status.toUpperCase().padEnd(4) + ' ' + x.name + (x.info ? '\n        ' + x.info : ''); }).join('\n');
  }
  function renderTestsTab(body) {
    body.innerHTML =
      '<div style="font-weight:700;margin:2px 0 6px">Quick self-test <span style="color:#8696a0;font-weight:400">\u00b7 built in, read-only, ~1 s</span></div>' +
      '<div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap"><button data-t="run" style="' + ACC + '">Run self-test</button><button data-t="copy" style="' + BTN + '">Copy report</button></div>' +
      '<div data-t="out" style="' + MONO + ';margin-bottom:12px"></div>' +
      '<div style="font-weight:700;margin:8px 0 6px;border-top:1px solid #2a3942;padding-top:8px">Full test suites <span data-t="bver" style="color:#8696a0;font-weight:400"></span></div>' +
      '<div data-t="bnote" style="color:#8696a0;margin-bottom:6px"></div>' +
      '<div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap"><button data-t="brun" style="' + ACC + '">Run all suites</button><button data-t="bcopy" style="' + BTN + '">Copy suite report</button>' +
      '<button data-t="bfile" style="' + BTN + '">Load bundle from file\u2026</button><input type="file" data-t="bfin" accept=".js,text/javascript" style="display:none"></div>' +
      '<div data-t="blist" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px"></div>' +
      '<div data-t="bout" style="' + MONO + '"></div>';
    var $ = function (k) { return body.querySelector('[data-t="' + k + '"]'); };
    var out = $('out'), bout = $('bout');
    var showQuick = function (r) {
      out.textContent = '';
      if (!r) { out.textContent = 'Not run yet.'; out.style.color = '#8696a0'; return; }
      out.style.color = '';
      var head = document.createElement('div'); head.style.cssText = 'margin-bottom:6px;font-weight:700'; head.textContent = r.summary.pass + ' pass \u00b7 ' + r.summary.warn + ' warn \u00b7 ' + r.summary.fail + ' fail \u00b7 ' + r.summary.info + ' info (' + r.ms + ' ms)'; out.appendChild(head);
      r.results.forEach(function (x) {
        var d = document.createElement('div'); d.style.cssText = 'padding:2px 0;border-bottom:1px solid #1b252b;color:' + ({ pass: '#7bd88f', warn: '#ffd180', fail: '#ff8a80', info: '#8696a0' }[x.status]);
        d.textContent = x.status.toUpperCase() + '  ' + x.name + (x.info ? '  \u2014  ' + x.info : ''); out.appendChild(d);
      });
    };
    var showBundle = function (r, running) {
      bout.textContent = '';
      if (!r) { bout.textContent = 'Not run yet.'; bout.style.color = '#8696a0'; return; }
      bout.style.color = '';
      var head = document.createElement('div'); head.style.cssText = 'margin-bottom:6px;font-weight:700';
      head.textContent = running ? 'Running\u2026 ' + r.suites.length + ' suite(s) started' : r.pass + ' passed \u00b7 ' + r.fail + ' failed (' + r.ms + ' ms' + (r.replayedLiveEvents ? ', ' + r.replayedLiveEvents + ' live events recorded after' : '') + ')';
      bout.appendChild(head);
      r.suites.forEach(function (sx) {
        var d = document.createElement('div'); d.style.cssText = 'padding:2px 0;border-bottom:1px solid #1b252b;color:' + (sx.fail ? '#ff8a80' : (sx.ms || !running ? '#7bd88f' : '#8696a0'));
        d.textContent = (sx.fail ? 'FAIL ' : 'PASS ') + sx.name + ' \u2014 ' + sx.pass + '/' + (sx.pass + sx.fail) + (sx.ms ? ' (' + sx.ms + ' ms)' : '');
        bout.appendChild(d);
        sx.checks.filter(function (c) { return !c.ok; }).forEach(function (c) { var e = document.createElement('div'); e.style.cssText = 'color:#ff8a80;padding-left:14px'; e.textContent = c.name + (c.info ? ' :: ' + c.info : ''); bout.appendChild(e); });
      });
      if (!running && r.pageErrors.length) { var pe = document.createElement('div'); pe.style.cssText = 'color:#ffd180;margin-top:4px'; pe.textContent = 'Page errors during run: ' + r.pageErrors.slice(0, 5).join(' | '); bout.appendChild(pe); }
    };
    var refreshBundle = function () {
      var b = testBundle || (state.debug ? loadTestBundle() : null);
      $('bver').textContent = b ? '\u00b7 bundle v' + b.version + ' \u00b7 ' + (b.suiteNames || []).length + ' suites' : '\u00b7 bundle not loaded';
      $('bnote').textContent = b ? 'Sandboxed suites use a temporary database and swapped settings; your history is never touched. Live capture is queued during the run and recorded afterwards. Panels open and close while it runs (about 10 s).'
        : 'The suites ship as the wa-stealth-tests.js @require. If Tampermonkey could not load it, check the script\u2019s @require lines, or load the file here.';
      $('brun').disabled = !b; var list = $('blist'); list.textContent = '';
      if (b) (b.suiteNames || []).forEach(function (sn) {
        var x = document.createElement('button'); x.textContent = sn[1]; x.title = 'Run only: ' + sn[1]; x.style.cssText = BTN;
        x.onclick = function () { runOne([sn[0]]); }; list.appendChild(x);
      });
    };
    var runOne = function (only) {
      bout.textContent = 'starting\u2026';
      runBundle(only, function (r) { showBundle(r, true); }).then(function (r) { showBundle(r, false); }).catch(function (e) { bout.textContent = 'Run failed: ' + (e && e.message || e); });
    };
    showQuick(lastSelfTest); showBundle(lastBundleRun, false); refreshBundle();
    $('run').onclick = function () { out.textContent = 'running\u2026'; selfTest().then(showQuick).catch(function (e) { out.textContent = 'self-test crashed: ' + (e && e.message || e); }); };
    $('copy').onclick = function () { (lastSelfTest ? Promise.resolve(lastSelfTest) : selfTest()).then(function (r) { showQuick(r); return copyText(selfTestText(r)); }).then(function () { toast('Self-test report copied'); }); };
    $('brun').onclick = function () { runOne(null); };
    $('bcopy').onclick = function () { if (!lastBundleRun) return toast('Run the suites first'); copyText(bundleReportText(lastBundleRun)).then(function () { toast('Suite report copied'); }); };
    $('bfile').onclick = function () { $('bfin').click(); };
    $('bfin').onchange = function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      f.text().then(function (src) { return runCode(src); }).then(function () { testBundle = null; if (loadTestBundle()) toast('Test bundle loaded from file'); else toast('That file did not register a WAS test bundle'); refreshBundle(); })
        .catch(function (e) { waInfo('Could not load the bundle file: ' + (e && e.message || e) + (/unsafe-eval|Content Security Policy/i.test(String(e && e.message)) ? '\n\nWhatsApp blocks running code from a file here; use the @require instead.' : '')); });
    };
  }


  // ---------- Test sandbox + bundle runner (full suites live in the wa-stealth-tests.js @require, activated by Debug) ----------
  // While a sandboxed suite runs: history/settings go to a throw-away IndexedDB, rules and filters are swapped, live
  // WhatsApp events are queued and recorded into the real history afterwards, and DOM capture pauses.
  var SANDBOX_DB = 'wa-stealth-test-sandbox', sandboxSaved = null, pendingLive = [];
  function dispatchLive(ev) {
    try {
      if (ev[0] === 'new') { recordMessage(ev[1]); afterNewMessage(ev[1]); }
      else if (ev[0] === 'edit') recordEdit(ev[1]);
      else if (ev[0] === 'revoke') recordRevoke(ev[1]);
      else if (ev[0] === 'mediaput') onWaMediaPut(ev[1]);
    } catch (e) { logE('replay failed', ev[0], e); }
  }
  function liveEvent(kind, payload) {
    state.counts[kind === 'new' ? 'new' : kind]++;
    if (state.testing) { pendingLive.push([kind, payload]); return; }
    dispatchLive([kind, payload]);
  }
  function deleteDb(name) { return new Promise(function (res) { var r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = function () { res(); }; }); }
  function closeWasUi(keepDebug) {
    var m = document.getElementById('wa-stealth-menu'); if (m && m.__close) m.__close();
    MODAL_IDS.forEach(function (id) {
      if (keepDebug && id === 'wa-stealth-debug') return;
      var el = document.getElementById(id); if (!el) return;
      if (id === 'wa-stealth-panel') { showPanel(); return; }
      if (id === 'wa-stealth-debug') { setDebug(false); return; }
      if (el.__close) el.__close(); else el.remove();
    });
  }
  // Entering while already inside starts a fresh sandbox (empty database, default rules), so suites never see each other's data.
  function sandboxEnter() {
    if (sandboxSaved) {
      closeWasUi(true);
      var cur = dbPromise;
      return (cur || Promise.resolve()).then(function (d) { try { if (d && d.close) d.close(); } catch (e) {} }, noop).then(function () {
        dbPromise = null; return deleteDb(SANDBOX_DB);
      }).then(function () { config = normalizeConfig({ presence: sandboxSaved.config.presence }); hf = defaultFilters(); hfLoaded = true; prefs = normalizePrefs(sandboxSaved.prefs); dbg.snippets = []; histIdx = {}; sandboxResetMem(); if (state.theme !== sandboxSaved.theme) applyTheme(sandboxSaved.theme); });
    }
    closeWasUi(true);
    flushLogs();
    sandboxSaved = { dbName: DB_NAME, dbPromise: dbPromise, config: config, hf: hf, hfLoaded: hfLoaded, prefs: prefs, theme: state.theme, snippets: dbg.snippets, on: state.on, badge: state.badge,
      rc: { rcpt: JSON.parse(JSON.stringify(rcpt)), outbound: JSON.parse(JSON.stringify(outbound)), rcptState: rcptState, rcptTpl: rcptTpl, rcptTplOrder: rcptTplOrder, pendingRows: pendingRows, rcptAllowUntil: rcptAllowUntil, mediaIdx: mediaIdx, fhIdx: fhIdx, mediaStats: mediaStats, cacheTried: cacheTried, mediaFetcher: mediaFetcher, autoQueue: autoQueue,
        mods: { stanzaSend: state.stanzaSend, pendingRead: state.pendingRead, playedMod: state.playedMod, lru: state.lru, blobCache: state.blobCache } } };
    sandboxResetMem();
    state.testing = true;
    return deleteDb(SANDBOX_DB).then(function () {
      DB_NAME = SANDBOX_DB; dbPromise = null;
      // keep the user's presence choice in the sandbox: presence hooks read config, and a test must never switch ghost off
      config = normalizeConfig({ presence: sandboxSaved.config.presence }); hf = defaultFilters(); hfLoaded = true; prefs = normalizePrefs(sandboxSaved.prefs); dbg.snippets = [];
      histIdx = {};
      log('test sandbox opened (live capture queued)');
    });
  }
  // Fresh in-memory receipt / media state for the sandbox (the real one is restored on exit).
  function sandboxResetMem() {
    rcpt = { seen: 0, byType: {}, rewritten: { read: 0, played: 0, delivery: 0 }, sentOwn: 0, ownFailed: 0, lastError: '', selfPassed: 0 };
    outbound = { total: 0, byTag: {}, sends: 0, recent: [] };
    rcptState = {}; rcptTpl = {}; rcptTplOrder = []; pendingRows = {}; rcptAllowUntil = {};
    mediaIdx = {}; fhIdx = {}; mediaStats = { stored: {}, skippedRules: 0, skippedSize: 0, fetchFail: 0, lastError: '' }; cacheTried = {}; autoQueue = [];
  }
  function sandboxExit() {
    if (!sandboxSaved) return Promise.resolve(0);
    closeWasUi(true);
    var sb = dbPromise;
    return (sb || Promise.resolve()).then(function (d) { try { if (d && d.close) d.close(); } catch (e) {} }, noop).then(function () {
      DB_NAME = sandboxSaved.dbName; dbPromise = sandboxSaved.dbPromise;
      config = sandboxSaved.config; hf = sandboxSaved.hf; hfLoaded = sandboxSaved.hfLoaded; prefs = sandboxSaved.prefs; dbg.snippets = sandboxSaved.snippets;
      applyPrefs(); state.on = sandboxSaved.on; state.badge = sandboxSaved.badge; updateBadge();
      if (state.theme !== sandboxSaved.theme) applyTheme(sandboxSaved.theme);
      var rc = sandboxSaved.rc;
      rcpt = rc.rcpt; outbound = rc.outbound; rcptState = rc.rcptState; rcptTpl = rc.rcptTpl; rcptTplOrder = rc.rcptTplOrder; pendingRows = rc.pendingRows; rcptAllowUntil = rc.rcptAllowUntil;
      mediaIdx = rc.mediaIdx; fhIdx = rc.fhIdx; mediaStats = rc.mediaStats; cacheTried = rc.cacheTried; mediaFetcher = rc.mediaFetcher; autoQueue = rc.autoQueue; Object.assign(state, rc.mods);
      var sb2 = document.getElementById('wa-stealth-selbar'); if (sb2) sb2.remove();
      meCache = { at: 0, ids: [] };
      sandboxSaved = null; state.testing = false;
      return deleteDb(SANDBOX_DB);
    }).then(function () {
      var q = pendingLive.splice(0);
      rebuildHistIdx();
      q.forEach(dispatchLive);
      try { domScan(); } catch (e) {}
      log('test sandbox closed; recorded', q.length, 'live events that arrived during the run');
      return q.length;
    });
  }
  // Everything a test bundle may use. Getters/setters keep it pointed at live state (and at the sandbox while it is open).
  function testKit() {
    return {
      version: VERSION, api: window.waStealth, state: state, instance: instance,
      get config() { return config; }, set config(c) { config = normalizeConfig(c); },
      get hf() { return hf; }, set hf(v) { hf = Object.assign(defaultFilters(), v || {}); hfLoaded = true; },
      get panel() { return panelEl; }, get virt() { return virt; }, get dbName() { return DB_NAME; },
      consts: { KINDS: KINDS, CATS: CATS, KIND_LABELS: KIND_LABELS, STATUS_JID: STATUS_JID, EXPORT_FORMATS: EXPORT_FORMATS, SANDBOX_DB: SANDBOX_DB },
      sandbox: { enter: sandboxEnter, exit: sandboxExit, get active() { return !!sandboxSaved; } },
      fn: { recordMessage: recordMessage, recordEdit: recordEdit, recordRevoke: recordRevoke, idb: idb, tx: tx, filterRecords: filterRecords, recordFlags: recordFlags,
        entryViews: entryViews, buildXlsx: buildXlsx, buildHtml: buildHtml, buildMarkdown: buildMarkdown, unzipEntries: unzipEntries, crc32: crc32, exportAs: exportAs,
        exportRecords: exportRecords, chatRecords: chatRecords, planPrune: planPrune, pruneRetention: pruneRetention, importHistory: importHistory, importConfig: importConfig,
        parseConfigInput: parseConfigInput, toggleIgnore: toggleIgnore, isIgnored: isIgnored, recCfg: recCfg, effCfg: effCfg, kindCfg: kindCfg, captureAllowed: captureAllowed,
        normalizeConfig: normalizeConfig, loadConfig: loadConfig, saveConfig: saveConfig, showPanel: showPanel, renderHistory: renderHistory, showSettingsPanel: showSettingsPanel,
        showChatOverride: showChatOverride, showKindOverride: showKindOverride, showStatusPanel: showStatusPanel, dataURLToBlob: dataURLToBlob, keyLabel: keyLabel,
        jidKind: jidKind, recordKind: recordKind, recordKey: recordKey, msgCategory: msgCategory, layerSummary: layerSummary, selfTest: selfTest, setPresence: setPresence,
        presenceGate: presenceGate, hookFn: hookFn, checkLastSeen: checkLastSeen, fillFromId: fillFromId, parseId: parseId, isOwnId: isOwnId, closeWasUi: closeWasUi,
        waHookCount: waHookCount, presHookCount: presHookCount, filterSummary: filterSummary, exportConfig: exportConfig, collectSettings: collectSettings,
        applySettings: applySettings, configImportSummary: configImportSummary, normalizePrefs: normalizePrefs, setPref: setPref,
        decorate: decorate, rebuildHistIdx: rebuildHistIdx, histFlags: histFlags, placeButtons: placeButtons, msgMediaKind: msgMediaKind, playedHooked: playedHooked, showMessageHistory: showMessageHistory,
        quoteImage: quoteImage, styRender: styRender, styOptions: styOptions, normalizeStyled: normalizeStyled, composerParts: composerParts, ensureStyledBtn: ensureStyledBtn,
        insertImageIntoDraft: insertImageIntoDraft, showStyledText: showStyledText, showLinkCard: showLinkCard, fetchLinkPreview: fetchLinkPreview, LinkPreviewData: LinkPreviewData, cardModel: cardModel, cardShownUrl: cardShownUrl, cardShownDomain: cardShownDomain, cardImageFromRaw: cardImageFromRaw, cardImageFromBlob: cardImageFromBlob, cardImageFromUrl: cardImageFromUrl, cardUploadHQ: cardUploadHQ, cardFetch: cardFetch, buildCardMessage: buildCardMessage, sendLinkCard: sendLinkCard, ensureComposerBtns: ensureComposerBtns, lpLeak: lpLeak, isMeJid: isMeJid, isSelfTarget: isSelfTarget, setMeIds: function (a) { meCache = { at: Date.now() + 1e12, ids: (a || []).slice() }; },
        onStanza: onStanza, receiptDecision: receiptDecision, nodeWith: nodeWith, rcptAvail: rcptAvail, bulkRead: bulkRead, bulkPlayed: bulkPlayed, sendOwnReceipt: sendOwnReceipt,
        selectedMsgNodes: selectedMsgNodes, updateSelBar: updateSelBar, waJid: waJid, storeMedia: storeMedia, getMediaFor: getMediaFor, fetchByKeys: fetchByKeys, decryptMedia: decryptMedia, encryptMedia: encryptMedia,
        mediaKeysOf: mediaKeysOf, onWaMediaPut: onWaMediaPut, grabResolved: grabResolved, watchModel: watchModel, rescueMedia: rescueMedia, missingMedia: missingMedia, fetchMissing: fetchMissing,
        mediaStored: mediaStored, bytesToB64: bytesToB64, setMediaFetcher: function (f) { var o = mediaFetcher; mediaFetcher = f || function (url) { return fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' }); }; return o; } },
      rcpt: { get stats() { return rcpt; }, get state() { return rcptState; }, get tpl() { return rcptTpl; }, get pending() { return pendingRows; }, get outbound() { return outbound; }, reset: function () { rcptState = {}; rcptTpl = {}; rcptTplOrder = []; pendingRows = {}; rcptAllowUntil = {}; outbound.total = 0; outbound.sends = 0; outbound.byTag = {}; outbound.recent = []; } },
      get mediaIdx() { return mediaIdx; },
      get histIdx() { return histIdx; },
      get tunables() { return { LOG_MAX: LOG_MAX, WA_SCAN_MAX: WA_SCAN_MAX, sweepOn: !!sweepTimer }; },
      get prefs() { return prefs; }
    };
  }
  var testBundle = null, lastBundleRun = null, bundleRunning = false;
  // Debug on -> activate the bundle that the second @require registered (it does nothing until then).
  function loadTestBundle() {
    var b = window.__wasTestBundle;
    if (!b || typeof b.create !== 'function') { testBundle = null; logW('test bundle not loaded: check the wa-stealth-tests.js @require line (or load it from a file in Debug > Tests)'); return null; }
    if (b.minWas && cmpVer(VERSION, b.minWas) < 0) { testBundle = null; logW('test bundle v' + b.version + ' needs WAS ' + b.minWas + '+'); return null; }
    if (!testBundle || testBundle.version !== b.version) log('test bundle v' + b.version + ' activated (' + (b.suiteNames || []).length + ' suites)');
    testBundle = b;
    return b;
  }
  function cmpVer(a, b) { a = String(a).split('.').map(Number); b = String(b).split('.').map(Number); for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0) ? -1 : 1; } return 0; }
  function runBundle(only, onProgress) {
    if (bundleRunning) return Promise.reject(new Error('a run is already in progress'));
    var b = testBundle || loadTestBundle(); if (!b) return Promise.reject(new Error('test bundle not loaded'));
    bundleRunning = true;
    var kit = testKit(), suites = b.create(kit).filter(function (s) { return !only || !only.length || only.indexOf(s.id) > -1; });
    var report = { bundle: b.version, was: VERSION, at: nowISO(), suites: [], pageErrors: [] }, t0 = Date.now();
    // capture downloads and page errors for the duration of the run
    var downloads = [], origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (this.download && /^blob:/.test(this.href)) { downloads.push({ name: this.download, href: this.href }); return; } return origClick.apply(this, arguments); };
    var onErr = function (e) { report.pageErrors.push(String((e.error && e.error.message) || e.message || e)); };
    var onRej = function (e) { report.pageErrors.push('rejection: ' + String((e.reason && e.reason.message) || e.reason)); };
    window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej);
    var chain = Promise.resolve();
    suites.forEach(function (s) {
      chain = chain.then(function () {
        var res = { id: s.id, name: s.name, sandbox: !s.live, pass: 0, fail: 0, checks: [], ms: 0 }, st = Date.now();
        report.suites.push(res);
        if (onProgress) onProgress(report, s);
        var t = makeTestCtx(res, downloads);
        return (s.live ? sandboxExit() : sandboxEnter()).then(function () { return s.run(t, kit); })
          .catch(function (e) { res.fail++; res.checks.push({ name: 'suite crashed', ok: false, info: (e && (e.stack || e.message)) || String(e) }); })
          .then(function () { res.ms = Date.now() - st; closeWasUi(true); });
      });
    });
    return chain.then(function () { return sandboxExit(); }, function (e) { return sandboxExit().then(function () { throw e; }); }).then(function (replayed) {
      HTMLAnchorElement.prototype.click = origClick;
      window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej);
      downloads.forEach(function (d) { try { URL.revokeObjectURL(d.href); } catch (e) {} });
      report.ms = Date.now() - t0; report.replayedLiveEvents = replayed || 0;
      report.pass = report.suites.reduce(function (a, s) { return a + s.pass; }, 0); report.fail = report.suites.reduce(function (a, s) { return a + s.fail; }, 0);
      lastBundleRun = report; bundleRunning = false;
      log('test suites: ' + report.pass + ' passed, ' + report.fail + ' failed in ' + report.ms + ' ms (bundle v' + b.version + ')');
      return report;
    }, function (e) {
      HTMLAnchorElement.prototype.click = origClick; window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej);
      bundleRunning = false; throw e;
    });
  }
  // Per-suite helpers handed to every test.
  function makeTestCtx(res, downloads) {
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var q = function (sel, root) { return typeof sel === 'string' ? (root || document).querySelector(sel) : sel; };
    var t = {
      check: function (name, cond, info) { var ok = !!cond; res[ok ? 'pass' : 'fail']++; res.checks.push({ name: name, ok: ok, info: ok ? '' : (info === undefined ? '' : safeStringify(info, 3, 0)).slice(0, 600) }); return ok; },
      note: function (name, info) { res.checks.push({ name: name, ok: true, note: true, info: info == null ? '' : String(info).slice(0, 300) }); },
      sleep: sleep,
      waitFor: function (fn, ms) { var end = Date.now() + (ms || 3000); return new Promise(function (r) { (function poll() { var v; try { v = fn(); } catch (e) {} if (v || Date.now() > end) return r(v); setTimeout(poll, 50); })(); }); },
      q: q, qa: function (sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); },
      click: function (sel, root) { var el = q(sel, root); if (!el) throw new Error('not found: ' + sel); el.click(); return el; },
      outside: function () { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); },
      esc: function () { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); },
      set: function (el, v, evt) { el = q(el); el.value = v; el.dispatchEvent(new Event(evt || 'change', { bubbles: true })); return el; },
      text: function (sel) { var el = q(sel); return el ? el.textContent : ''; },
      confirmText: function () { var d = document.getElementById('wa-stealth-confirm'); return d ? d.textContent : ''; },
      confirmOK: function () { var b = [].slice.call(document.querySelectorAll('#wa-stealth-confirm button')).filter(function (x) { return x.textContent === 'OK'; })[0]; if (!b) throw new Error('no confirm dialog'); b.click(); },
      menuPick: function (label) { var it = [].slice.call(document.querySelectorAll('#wa-stealth-menu > div')).filter(function (d) { return d.textContent === label; })[0]; if (!it) throw new Error('menu item not found: ' + label); it.click(); },
      downloads: downloads,
      lastDownload: function () { return downloads[downloads.length - 1] || null; },
      downloadBlob: function (d) { d = d || downloads[downloads.length - 1]; return fetch(d.href).then(function (r) { return r.blob(); }); }
    };
    return t;
  }
  function bundleReportText(r) {
    var lines = ['WAS test suites \u00b7 bundle v' + r.bundle + ' \u00b7 WAS v' + r.was + ' \u00b7 ' + r.at + ' \u00b7 ' + r.ms + ' ms', r.pass + ' passed, ' + r.fail + ' failed' + (r.replayedLiveEvents ? ' \u00b7 ' + r.replayedLiveEvents + ' live events recorded after the run' : ''), ''];
    r.suites.forEach(function (s) {
      lines.push((s.fail ? '\u2716 ' : '\u2714 ') + s.name + ' \u2014 ' + s.pass + ' passed, ' + s.fail + ' failed (' + s.ms + ' ms' + (s.sandbox ? ', sandbox' : ', live') + ')');
      s.checks.forEach(function (c) { if (!c.ok || c.note) lines.push('    ' + (c.note ? '\u00b7 ' : 'FAIL ') + c.name + (c.info ? ' :: ' + c.info : '')); });
    });
    if (r.pageErrors.length) { lines.push('', 'Page errors during the run:'); r.pageErrors.slice(0, 20).forEach(function (e) { lines.push('  ' + e); }); }
    return lines.join('\n');
  }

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
        stealth: { on: state.on, presence: Object.assign({}, config.presence), presenceHooks: presHookCount(), presenceBlocked: state.presenceBlocked, testing: state.testing, internalHooks: waHookCount(), wajsHooks: state.hooks.length - waHookCount(), hooks: state.hooks.slice(), blocked: state.blocked,
          eventsBound: eventsBound, events: Object.assign({}, state.counts), waModuleMarkers: Object.assign({}, state.waMarkers),
          spoof: { visibilityState: document.visibilityState, hidden: document.hidden } },
        linkPreviewServers: { blockActive: !!lpLeak.active, configCleared: !!lpLeak.configCleared, blocked: lpLeak.blocked, hosts: Object.assign({}, lpLeak.hosts), error: lpLeak.error || '' },
        receipts: { filterActive: rcptFilterActive(), stanzaSender: !!state.stanzaSend, pendingReadQuery: !!state.pendingRead, seen: rcpt.seen, byType: Object.assign({}, rcpt.byType), rewritten: Object.assign({}, rcpt.rewritten), ownChatKnown: meIds().length > 0, ownChatPassed: rcpt.selfPassed || 0,
          receiptsOnHand: rcptTplOrder.length, sentByWas: rcpt.sentOwn, sendFailed: rcpt.ownFailed, lastError: rcpt.lastError },
        outbound: { total: outbound.total, sends: outbound.sends, byTag: Object.assign({}, outbound.byTag), recent: outbound.recent.slice(-10) },
        media: { auto: prefs.autoMedia, rescueDeleted: prefs.rescueDeleted, taps: { lru: !!state.lru, blobCache: !!state.blobCache }, storedThisSession: Object.assign({}, mediaStats.stored), skippedByRules: mediaStats.skippedRules, skippedBySize: mediaStats.skippedSize,
          fetchFailed: mediaStats.fetchFail, lastError: mediaStats.lastError, queue: autoQueue.length, withKeys: all.filter(function (m) { return m.media; }).length, withKeysNotSaved: missingMedia(all).length },
        dom: { chatOpen: !!active, selectedMessages: selectedMsgNodes().length, messageNodes: nodes.length, domIdsResolved: resolved + '/' + sample.length, deletedPlaceholdersVisible: deletedVisible, msgStoreModels: storeN, selectors: selectorCounts() },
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
        recentLog: logBuf.slice(-40).map(function (l) { return fmtLine(l).slice(0, 300); }),
        testBundle: { loaded: !!window.__wasTestBundle, version: window.__wasTestBundle && window.__wasTestBundle.version, active: !!testBundle,
          lastRun: lastBundleRun ? { at: lastBundleRun.at, bundle: lastBundleRun.bundle, pass: lastBundleRun.pass, fail: lastBundleRun.fail, ms: lastBundleRun.ms,
            suites: lastBundleRun.suites.map(function (x) { return x.id + ' ' + x.pass + '/' + (x.pass + x.fail); }),
            failures: lastBundleRun.suites.reduce(function (a, x) { return a.concat(x.checks.filter(function (c) { return !c.ok; }).map(function (c) { return x.id + ': ' + c.name + (c.info ? ' :: ' + c.info : ''); })); }, []).slice(0, 40),
            pageErrors: lastBundleRun.pageErrors.slice(0, 10) } : null },
        selfTest: lastSelfTest ? { at: lastSelfTest.at, summary: lastSelfTest.summary, problems: lastSelfTest.results.filter(function (r) { return r.status === 'fail' || r.status === 'warn'; }), all: lastSelfTest.results.map(function (r) { return r.status + ' ' + r.name; }) } : null
      };
    });
  }
  function diagnosticsText() {
    var fresh = lastSelfTest && Date.now() - toMs(lastSelfTest.at) < 60000;
    return (fresh ? Promise.resolve() : selfTest().catch(function (e) { logE('self-test crashed', e); })).then(diagnostics).then(function (d) { return redact(JSON.stringify(d, null, 2)); });
  }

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
    if (state.debug) { loadTestBundle(); whenBody(showDebug); } else { hideDebug(); testBundle = null; }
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
        '<button data-tab="console" style="' + BTN + '">Console</button><button data-tab="dom" style="' + BTN + '">DOM</button><button data-tab="js" style="' + BTN + '">JS</button><button data-tab="tests" style="' + BTN + '">Tests</button></div>' +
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
    else if (dbg.tab === 'tests') renderTestsTab(body);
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
  var MODAL_IDS = ['wa-stealth-confirm', 'wa-stealth-viewer', 'wa-stealth-player', 'wa-stealth-status', 'wa-stealth-settings', 'wa-stealth-chatovr', 'wa-stealth-kindovr', 'wa-stealth-msg', 'wa-stealth-styled', 'wa-stealth-card', 'wa-stealth-debug', 'wa-stealth-panel'];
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
    // Ctrl+Alt+W: show the badge (if hidden) and toggle the WAS panel - the way back when the badge is hidden.
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey && (e.key === 'w' || e.key === 'W' || e.code === 'KeyW'))) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (!state.badge) setBadge(true);
      showPanel();
    }, true);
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
              ['chatId', 'author', 'pushname', 'waType', 'ts', 'media', 'source', 'duration', 'filename'].forEach(function (k) { if (!old[k] && rec[k]) old[k] = rec[k]; });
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

  // After a retention / size change: if stored entries are now out of bounds, show them and ask (instead of silently deleting).
  var rulePruneTimer = null;
  function offerPruneAfterRuleChange() {
    clearTimeout(rulePruneTimer);
    rulePruneTimer = setTimeout(function () {
      planPrune().then(function (plan) {
        if (!plan.records.length && !plan.blobs.length) return;
        if (document.getElementById('wa-stealth-confirm')) return;
        waConfirm('Rules changed. With the new rules:\n\n' + planText(plan) + '\n\nPrune now? (If you cancel, the hourly sweep will apply the rules later.)', function () {
          pruneRetention(plan).then(function (r) { toast('Pruned ' + r.deleted + ' entries, dropped ' + r.blobsDropped + ' attachments'); });
        });
      });
    }, 600);
  }
  // After an import, imported entries may already be past retention: say so and offer to prune now.
  function offerPruneAfterImport(summary) {
    return planPrune().then(function (plan) {
      if (!plan.records.length && !plan.blobs.length) { waInfo(summary); return; }
      waConfirm(summary + '\n\nSome stored entries are outside your retention / size rules (the hourly sweep would remove them):\n\n' + planText(plan) + '\n\nPrune them now?', function () {
        pruneRetention(plan).then(function (r) { toast('Pruned ' + r.deleted + ' entries, dropped ' + r.blobsDropped + ' attachments'); });
      });
    });
  }

  // ---------- Public API ----------
  window.waStealth = {
    version: VERSION,
    on: function () { setStealth(true); return this.status(); },
    off: function () { setStealth(false); return this.status(); },
    badge: function (show) { setBadge(show !== false); return state.badge; },
    debug: function (on) { return setDebug(on !== false); },
    diagnostics: diagnostics,
    copyDiagnostics: function () { return diagnosticsText().then(copyText); },
    logs: function () { return logBuf.map(fmtLine).join('\n'); },
    status: function () {
      var s = { version: VERSION, waJs: window.WPP && window.WPP.version, duplicates: instance.duplicates, on: state.on, wppReady: state.wppReady, internalHooks: waHookCount(), presenceHooks: presHookCount(), presence: Object.assign({}, config.presence), presenceBlocked: state.presenceBlocked, hooks: state.hooks.slice(), blocked: state.blocked, eventsBound: eventsBound, events: Object.assign({}, state.counts), db: DB_NAME };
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
    selfTest: selfTest,
    runTests: function (only) { if (!testBundle) loadTestBundle(); return runBundle(only ? [].concat(only) : null); },
    testReport: function () { return lastBundleRun ? bundleReportText(lastBundleRun) : 'No suite run yet: waStealth.runTests()'; },
    selfTestReport: function () { return (lastSelfTest ? Promise.resolve(lastSelfTest) : selfTest()).then(selfTestText); },
    prune: pruneRetention,
    planPrune: planPrune,
    presence: function (patch) { return patch ? setPresence(patch) : Object.assign({ status: presenceStatusText() }, config.presence); },
    lastSeen: function (jid) { return checkLastSeen(normJid(jid)); },
    receipts: function () { return { filterActive: rcptFilterActive(), seen: rcpt.seen, byType: Object.assign({}, rcpt.byType), rewritten: Object.assign({}, rcpt.rewritten), receiptsOnHand: rcptTplOrder.length, sentByWas: rcpt.sentOwn }; },
    outbound: function () { return JSON.parse(JSON.stringify(outbound)); },
    me: function () { return meIds().slice(); },
    stylizedText: function () { return showStyledText(); },
    linkCard: function () { return showLinkCard(); },
    markRead: function (ids) { return bulkRead([].concat(ids).map(rcptAvail).filter(Boolean)); },
    markPlayed: function (ids) { return bulkPlayed([].concat(ids).map(rcptAvail).filter(Boolean)); },
    fetchMedia: function (messageId) { var f = fullId(messageId) || messageId; return idb.get(f).then(function (r) { return getMediaFor(f, r, 'manual'); }); },
    _test: { recordMessage: recordMessage, recordEdit: recordEdit, recordRevoke: recordRevoke, idb: idb, domScan: domScan, decorate: decorate, renderHistory: renderHistory, installHooks: installHooks, parseId: parseId, fillFromId: fillFromId, resolveInfo: resolveInfo, recordLabels: recordLabels, runCode: runCode, showPanel: showPanel, inspectEl: inspectEl, renderDebugTab: renderDebugTab, dbg: dbg, uniqueSel: uniqueSel, genericSel: genericSel,
      testKit: testKit, sandboxEnter: sandboxEnter, sandboxExit: sandboxExit,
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
  rebuildHistIdx();
  loadRcptSent();
  applyTheme('light'); // user default = white; overridden below by the stored choice
  idb.getSetting('theme').then(function (r) { applyTheme((r && r.v) || 'light'); });
  idb.getSetting('debug').then(function (r) { state.debug = !!(r && r.v); if (state.debug) { loadTestBundle(); whenBody(showDebug); } });
  // saved switches + tunables: stealth / badge state, log size, rescans, sweep interval, autorun delay
  loadPrefs().then(function (p) {
    applyPrefs();
    if (p.stealthOn === false) { state.on = false; logW('stealth is OFF (saved setting) - receipts are being sent'); whenBody(function () { setTimeout(function () { toast('WAS: stealth is OFF (your saved setting) \u2014 receipts are being sent'); }, 1500); }); }
    if (p.badge === false) { state.badge = false; whenBody(function () { setTimeout(function () { toast('WAS badge hidden \u2014 Ctrl+Alt+W shows it'); }, 2500); }); }
    updateBadge();
    setTimeout(runAutoSnippets, p.autorunDelaySec * 1000); // fallback if wa-js never reports ready
  });
  bindEsc();
  waitForWPP(); observe();
  setInterval(updateBadge, 5000);
  // retention / size sweep: scheduled by applyPrefs() (default hourly)
  instance.onDuplicate = function (msg) { logE(msg); whenBody(function () { updateBadge(); waInfo(msg); }); };
  log('WAS - WhatsApp Stealth loaded v' + VERSION + ', stealth ON. waStealth.status() to verify. Badge on the left edge; click it for history.');
})();
