/*
 * WAS - WhatsApp Stealth: test bundle
 * Copyright (c) 2026 Erez Kalman. All Rights Reserved.
 * SPDX-License-Identifier: LicenseRef-KSEC-Source-Available OR LicenseRef-KSEC-Commercial
 * Same source-available / commercial dual license and CLA as WAS - WhatsApp Stealth (see wa-stealth.user.js).
 *
 * Loaded by WAS as an @require. It only registers itself here; nothing runs until Debug is turned on and a suite is
 * started from Debug > Tests (or waStealth.runTests()). Suites marked live only read state and call WAS's own blocking
 * wrappers; every other suite runs inside WAS's test sandbox (temporary database, swapped rules), so real history,
 * settings and WhatsApp are never touched.
 */
(function () {
  'use strict';
  var BUNDLE_VERSION = '1.10.0';
  var SUITES = [
    ['live', 'Live: hooks & loader'], ['rules', 'Rules engine'], ['migration', 'Legacy migration'], ['capture', 'Capture'],
    ['panel', 'History panel & list'], ['exports', 'Exports'], ['io', 'Imports / exports'], ['prune', 'Pruning'], ['settings', 'Settings & status UI'], ['chat', 'Chat buttons & play guard'], ['receipts', 'Receipts: read / played, own chat'], ['media', 'Media capture & download keys'], ['compose', 'Stylized text (message bar)'], ['card', 'Link card & preview-server block']
  ];

  // Synthetic chats only: these jids never belong to real people.
  var J = {
    a: '10000000001@c.us', b: '10000000002@c.us', c: '10000000003@c.us', d: '10000000004@c.us',
    grp: '100000000099@g.us', grp2: '100000000088@g.us', chan: '100000000077@newsletter', st: 'status@broadcast'
  };
  function msg(id, remote, author, type, body, t) {
    return { id: { _serialized: id, fromMe: /^true_/.test(id), remote: { _serialized: remote } }, body: body, type: type || 'chat', t: t || Math.floor(Date.now() / 1000), author: author || undefined, notifyName: 'test' };
  }
  function rid(remote, hash, author) { return 'false_' + remote + '_' + hash + (author ? '_' + author : ''); }
  function seedBasic(fn) {
    return Promise.resolve()
      .then(function () { return fn.recordMessage(msg(rid(J.a, 'A1'), J.a, '', 'chat', 'dm text a')); })
      .then(function () { return fn.recordMessage(msg(rid(J.b, 'B1'), J.b, '', 'chat', 'dm text b')); })
      .then(function () { return fn.recordMessage(msg(rid(J.grp, 'G1', J.c), J.grp, J.c, 'chat', 'group text')); })
      .then(function () { return fn.recordMessage(msg(rid(J.st, 'S1', J.a), J.st, J.a, 'chat', 'status text')); })
      .then(function () { return fn.recordMessage(msg(rid(J.chan, 'N1'), J.chan, '', 'chat', 'channel post')); })
      .then(function () { return fn.recordMessage(msg('true_' + J.a + '_OWN', J.a, '', 'chat', 'own message')); })
      .then(function () { return fn.recordEdit({ id: rid(J.a, 'A1'), msg: { body: 'dm text a EDITED' } }); })
      .then(function () { return fn.recordRevoke({ refId: rid(J.b, 'B1') }); })
      .then(function () { return fn.recordEdit({ id: rid(J.grp, 'G1', J.c), msg: { body: 'group text edited' } }); })
      .then(function () { return fn.recordRevoke({ refId: rid(J.st, 'S1', J.a) }); })
      .then(function () {
        var now = Date.now(), iso = new Date(now).toISOString();
        return Promise.all([
          fn.idb.put({ id: 'media:' + rid(J.c, 'M1'), chatId: J.c, type: 'image/png', waType: 'image', blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }), ts: now, seenAt: iso, versions: [{ text: 'media captured', at: iso, kind: 'media' }] }),
          fn.idb.put({ id: 'media:' + rid(J.st, 'SV1', J.c), chatId: J.st, author: J.c, type: 'video/mp4', waType: 'video', blob: new Blob([new Uint8Array([1])], { type: 'video/mp4' }), ts: now, seenAt: iso, versions: [{ text: 'media captured', at: iso, kind: 'media' }] })
        ]);
      });
  }
  function bulkSeed(fn, n) {
    // direct IndexedDB writes in one transaction (fast); goes to the sandbox database
    return fn.tx('messages', 'readwrite', function (st) {
      var now = Date.now();
      for (var i = 0; i < n; i++) {
        var k = i % 4, at = new Date(now - i * 60000).toISOString();
        var chat = k === 0 ? '1000000001' + (i % 5) + '@c.us' : k === 1 ? J.grp : k === 2 ? J.st : J.chan;
        var author = k === 1 ? J.c : k === 2 ? J.a : undefined;
        st.put({ id: rid(chat, 'V' + i, author), chatId: chat, author: author, type: 'chat', text: 'bulk ' + i, ts: now - i * 60000, seenAt: at,
          deletedAt: i % 3 === 0 ? at : null, editedAt: i % 3 === 1 ? at : null,
          versions: [{ text: 'bulk ' + i, at: at, kind: 'original' }].concat(i % 3 === 1 ? [{ text: 'bulk ' + i + ' edited', at: at, kind: 'edit' }] : []) });
      }
      return null;
    }, true);
  }
  function rows(t) { return t.qa('#was-list .was-row'); }
  function dd(t, idx) { return t.qa('#was-dd > span')[idx]; }
  function ddSet(t, idx, labels) {
    var wrap = dd(t, idx); t.click('button', wrap);
    var pop = wrap.querySelector('div');
    t.qa('span', pop).filter(function (s) { return s.textContent === 'None'; })[0].click();
    labels.forEach(function (l) { var lab = t.qa('label', pop).filter(function (x) { return x.textContent === l; })[0]; if (!lab) throw new Error('no option ' + l); lab.querySelector('input').click(); });
    t.outside();
  }
  function panelReady(t, kit) {
    if (!kit.panel) kit.fn.showPanel();
    return t.waitFor(function () { return kit.panel && kit.panel.querySelector('#was-dd > span') && /entries match/.test(t.text('#was-count')); }, 4000);
  }
  function rerender(t, kit) { kit.fn.renderHistory(); return t.sleep(350); }

  function create(kit) {
    var fn = kit.fn, C = kit.consts;
    var suites = {
      // ---------------------------------------------------------------- live (read-only) ----------------------------------------------------------------
      live: { live: true, run: function (t) {
        var W = window.WPP, st = kit.api.status();
        t.check('wa-js present and ready', W && (W.isFullReady || W.isReady), { version: W && W.version });
        t.check('stealth is on', st.on === true);
        t.check('receipt hooks attached (seen / chat read / played)', st.internalHooks >= 3, st.hooks);
        t.check('single WAS instance', kit.instance.duplicates === 0, kit.instance.duplicateVersions);
        t.check('visibility spoof matches stealth', document.hidden === st.on && (document.visibilityState === 'hidden') === st.on);
        var meta = W && W.loader && W.loader.loaderType === 'meta';
        if (meta) t.check('WhatsApp module loader intact (__d / require)', typeof window.__d === 'function' && typeof window.require === 'function', { d: typeof window.__d });
        else t.note('module loader check skipped', 'loader type: ' + (W && W.loader && W.loader.loaderType));
        // Each receipt wrapper must block while stealth is on (the wrapper returns before WhatsApp's function runs).
        var before = kit.state.blocked, refs = kit.state.hookRefs.filter(function (h) { return h.path.indexOf('WA.') === 0; });
        var calls = 0;
        if (st.on) refs.forEach(function (h) { try { var r = h.obj[h.name]({}); calls++; if (r && r.catch) r.catch(function () {}); } catch (e) {} });
        t.check('every receipt wrapper blocks while on (' + calls + ' called)', kit.state.blocked - before === calls && calls === refs.length, { before: before, after: kit.state.blocked, calls: calls, refs: refs.length });
        kit.state.blocked = before;
        // Presence wrappers: only exercised in the blocking direction, never letting WhatsApp's function run.
        var pres = kit.state.hookRefs.filter(function (h) { return h.path.indexOf('PRES.') === 0; });
        t.check('presence hooks attached (online + typing)', pres.length >= 2 || !(W && W.isFullReady), pres.map(function (h) { return h.path + '.' + h.name; }));
        var pb = kit.state.presenceBlocked, pc = 0, p = kit.config.presence;
        pres.forEach(function (h) { var key = h.path === 'PRES.online' ? 'ghost' : 'hideTyping'; if (st.on && p[key]) { try { var r = h.obj[h.name](); pc++; if (r && r.catch) r.catch(function () {}); } catch (e) {} } });
        t.check('presence wrappers block when their setting is on (' + pc + ' called)', kit.state.presenceBlocked - pb === pc, { pb: pb, after: kit.state.presenceBlocked });
        kit.state.presenceBlocked = pb;
        // Gate mechanism on a fake object (never touches WhatsApp).
        var fake = { calls: 0, ping: function () { this.calls++; return 'real'; } }, gateOn = true;
        fn.hookFn(fake, 'ping', 'PRES.selftest', function () { return gateOn; });
        var r1 = fake.ping(); gateOn = false; var r2 = fake.ping();
        t.check('gated hook: blocks when gate on, passes through when off', fake.calls === 1 && r2 === 'real' && r1 && typeof r1.then === 'function', { calls: fake.calls, r2: r2 });
        kit.state.hooks = kit.state.hooks.filter(function (h) { return h.indexOf('PRES.selftest') !== 0; });
        kit.state.hookRefs = kit.state.hookRefs.filter(function (h) { return h.path !== 'PRES.selftest'; });
        kit.state.presenceBlocked = pb;
        return fn.checkLastSeen(J.grp).then(function () { t.check('lastSeen rejects groups', false); }, function (e) { t.check('lastSeen rejects groups', /1:1/.test(e.message), e.message); })
          .then(function () { return kit.api.selfTest(); }).then(function (r) {
            var bad = r.results.filter(function (x) { return x.status === 'fail'; }).map(function (x) { return x.name + ': ' + x.info; });
            t.check('built-in self-test: no failures (' + r.results.length + ' checks)', !bad.length, bad);
          });
      } },

      // ---------------------------------------------------------------- rules ----------------------------------------------------------------
      rules: { run: function (t) {
        kit.config = { global: { retentionDays: 30, maxMediaMB: 10, capture: { sticker: false } }, kinds: { status: { retentionDays: 2, capture: { video: false } }, group: { ignored: true } },
          overrides: { ['status:' + J.a]: { retentionDays: 7, ignored: true }, [J.grp]: { ignored: false }, [J.c]: { disabled: true } } };
        var st1 = fn.recCfg({ chatId: J.st, author: J.a }), st2 = fn.recCfg({ chatId: J.st, author: J.b });
        t.check('status contact override wins (7d, ignored)', st1.retentionDays === 7 && st1.ignored === true, st1);
        t.check('other statuses use kind (2d)', st2.retentionDays === 2 && !st2.ignored, st2);
        t.check('group kind ignored, one group explicitly not', fn.recCfg({ chatId: J.grp, author: J.b }).ignored === false && fn.recCfg({ chatId: J.grp2, author: J.b }).ignored === true);
        t.check('group sender override applies, stricter wins', fn.recCfg({ chatId: J.grp2, author: J.c }).disabled === true);
        t.check('DM sender override does not leak into their statuses', fn.recCfg({ chatId: J.st, author: J.c }).disabled === false);
        t.check('DM inherits global', fn.recCfg({ chatId: J.b }).retentionDays === 30);
        t.check('capture: status video off at kind', fn.captureAllowed({ chatId: J.st, author: J.b, type: 'video' }) === false);
        t.check('capture: global sticker off, text on', fn.captureAllowed({ chatId: J.b, type: 'sticker' }) === false && fn.captureAllowed({ chatId: J.b, type: 'chat' }) === true);
        t.check('jidKind', fn.jidKind(J.a) === 'dm' && fn.jidKind(J.grp) === 'group' && fn.jidKind(J.st) === 'status' && fn.jidKind('status:' + J.a) === 'status' && fn.jidKind(J.chan) === 'channel' && fn.jidKind('') === '');
        t.check('layerSummary', /ignored/.test(fn.layerSummary({ ignored: true })) && /keep 7d/.test(fn.layerSummary({ retentionDays: 7 })));
        kit.config = null;
        t.check('defaults capture everything, presence on', fn.captureAllowed({ chatId: J.st, author: J.a, type: 'video' }) && kit.config.presence.ghost === true && kit.config.presence.hideTyping === true);
      } },

      // ---------------------------------------------------------------- migration ----------------------------------------------------------------
      migration: { run: function (t) {
        return fn.idb.putSetting('config', { global: { maxMediaMB: 5, capture: { sticker: false, status: true, channel: false } },
          overrides: { 'status@broadcast': { retentionDays: 3 }, [J.b]: { disabled: true, capture: { status: false, image: false } } } })
          .then(function () { return fn.idb.putSetting('ignoreList', [J.grp, 'status@broadcast']); })
          .then(function () { return fn.loadConfig(); })
          .then(function (c) {
            t.check('status@broadcast override -> kinds.status', c.kinds.status.retentionDays === 3 && !c.overrides['status@broadcast'], c.kinds.status);
            t.check('channel capture=false -> kinds.channel.disabled', c.kinds.channel.disabled === true);
            t.check('ignoreList status -> kinds.status.ignored', c.kinds.status.ignored === true);
            t.check('ignoreList group -> override.ignored', c.overrides[J.grp] && c.overrides[J.grp].ignored === true);
            t.check('status/channel removed from capture categories', !('status' in c.global.capture) && c.global.capture.sticker === false);
            t.check('override keeps image=false, drops status cat', c.overrides[J.b].capture.image === false && !('status' in c.overrides[J.b].capture));
            return fn.idb.getSetting('ignoreList');
          }).then(function (r) { t.check('legacy ignoreList setting removed', !r); });
      } },

      // ---------------------------------------------------------------- capture ----------------------------------------------------------------
      capture: { run: function (t) {
        return seedBasic(fn).then(function () { return fn.idb.all(); }).then(function (all) {
          var ids = all.map(function (r) { return r.id; });
          t.check('7 records stored, own message skipped', all.length === 7 && ids.indexOf('true_' + J.a + '_OWN') < 0, ids);
          var a1 = all.filter(function (r) { return r.id === rid(J.a, 'A1'); })[0];
          t.check('edit recorded with versions', a1 && a1.editedAt && a1.versions.length === 2 && a1.text === 'dm text a EDITED', a1);
          var b1 = all.filter(function (r) { return r.id === rid(J.b, 'B1'); })[0];
          t.check('delete recorded', b1 && b1.deletedAt);
          var s1 = all.filter(function (r) { return r.id === rid(J.st, 'S1', J.a); })[0];
          t.check('status record: chat status@broadcast, author kept', s1 && s1.chatId === J.st && s1.author === J.a, s1);
          kit.config = { kinds: { channel: { disabled: true } }, overrides: { ['status:' + J.c]: { disabled: true } } };
          return fn.recordMessage(msg(rid(J.chan, 'N2'), J.chan, '', 'chat', 'blocked channel'))
            .then(function () { return fn.recordMessage(msg(rid(J.st, 'S9', J.c), J.st, J.c, 'chat', 'blocked status contact')); })
            .then(function () { return fn.recordMessage(msg(rid(J.st, 'S8', J.b), J.st, J.b, 'chat', 'allowed status')); })
            .then(function () { return fn.idb.all(); });
        }).then(function (all) {
          var ids = all.map(function (r) { return r.id; });
          t.check('kind "record nothing" honoured', ids.indexOf(rid(J.chan, 'N2')) < 0);
          t.check('status-contact "record nothing" honoured', ids.indexOf(rid(J.st, 'S9', J.c)) < 0);
          t.check('other status still captured', ids.indexOf(rid(J.st, 'S8', J.b)) > -1);
          kit.config = null;
        });
      } },

      // ---------------------------------------------------------------- panel ----------------------------------------------------------------
      panel: { run: function (t) {
        kit.hf = {};
        return seedBasic(fn).then(function () { return panelReady(t, kit); }).then(function () {
          t.check('default view: 6 (deleted/edited/media)', rows(t).length === 6 && /^Export filtered \(6\)/.test(t.text('#was-export')) && t.text('#was-del-filtered') === 'Delete filtered (6)', t.text('#was-count'));
          ddSet(t, 1, ['Status', 'Channels']); return rerender(t, kit);
        }).then(function () {
          t.check('From: Status + Channels -> 2', rows(t).length === 2, t.text('#was-count'));
          var wrap = dd(t, 0); t.click('button', wrap);
          t.qa('label', wrap.querySelector('div')).filter(function (x) { return x.textContent === 'Other captured'; })[0].querySelector('input').click(); t.outside();
          return rerender(t, kit);
        }).then(function () {
          t.check('Show + Other -> channel post appears (3)', rows(t).length === 3);
          ddSet(t, 2, ['Video']); return rerender(t, kit);
        }).then(function () {
          t.check('Type: Video -> 1', rows(t).length === 1);
          t.check('dropdown summaries', /^From: Status, Channels/.test(dd(t, 1).querySelector('button').textContent) && /^Type: Video/.test(dd(t, 2).querySelector('button').textContent));
          return fn.idb.getSetting('historyFilters');
        }).then(function (r) {
          t.check('filters persisted', r && r.v && r.v.kind.join() === 'status,channel' && r.v.cat.join() === 'video', r && r.v);
          t.qa('#was-dd span').filter(function (s) { return s.textContent === 'reset filters'; })[0].click();
          return t.waitFor(function () { return kit.panel && /entries match/.test(t.text('#was-count')) && rows(t).length === 6; }, 3000);
        }).then(function (ok) {
          t.check('reset filters -> 6', ok);
          var r = rows(t).filter(function (x) { return /dm text a/.test(x.textContent); })[0];
          r.querySelector('[data-act="ignore"]').click();
          return t.sleep(500);
        }).then(function () {
          t.check('ignore hides row (hide radio)', rows(t).length === 5);
          t.check('ignore stored as a rule', kit.config.overrides[J.a] && kit.config.overrides[J.a].ignored === true, kit.config.overrides);
          t.click('input[name="was-ign"][value="show"]'); return t.sleep(450);
        }).then(function () {
          var ign = t.qa('#was-list .was-row.was-ign');
          t.check('show radio: 6 rows, 1 yellow', rows(t).length === 6 && ign.length === 1);
          var bg = ign[0] && getComputedStyle(ign[0]).backgroundColor;
          t.check('ignored row has a yellow tint', bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== getComputedStyle(rows(t).filter(function (x) { return !x.classList.contains('was-ign'); })[0]).backgroundColor, bg);
          t.click('input[name="was-ign"][value="only"]'); return t.sleep(450);
        }).then(function () {
          t.check('only-ignored radio: 1 row', rows(t).length === 1);
          t.q('.was-row.was-ign [data-act="ignore"]').click(); return t.sleep(450);
        }).then(function () {
          t.check('unignore removes the rule when empty', !kit.config.overrides[J.a]);
          kit.config.kinds.group.ignored = true;
          t.click('input[name="was-ign"][value="show"]'); return t.sleep(450);
        }).then(function () {
          var g = rows(t).filter(function (x) { return /group text/.test(x.textContent); })[0];
          g.querySelector('[data-act="ignore"]').click(); return t.sleep(450);
        }).then(function () {
          t.check('unignore under ignored kind -> explicit not-ignored', kit.config.overrides[J.grp] && kit.config.overrides[J.grp].ignored === false, kit.config.overrides[J.grp]);
          kit.config = null; kit.hf = {};
          return bulkSeed(fn, 2000);
        }).then(function () { return rerender(t, kit).then(function () { return t.sleep(400); }); }).then(function () {
          var p = kit.panel, n = rows(t).length;
          t.check('virtual list: window of rows only', n > 5 && n < 140, { inDom: n, count: t.text('#was-count') });
          p.scrollTop = p.scrollHeight; return t.sleep(250).then(function () { p.scrollTop = p.scrollHeight; return t.sleep(250); });
        }).then(function () {
          var rs = rows(t), last = rs.length ? +rs[rs.length - 1].getAttribute('data-i') : -1, total = kit.virt ? kit.virt.msgs.length : 0;
          t.check('virtual list: bottom renders the last row', last === total - 1 && rs.length < 140, { last: last, total: total, inDom: rs.length });
          var idx = rs.map(function (r) { return +r.getAttribute('data-i'); });
          t.check('virtual list: rendered window contiguous', idx.every(function (x, i) { return i === 0 || x === idx[i - 1] + 1; }));
          rs[rs.length - 1].querySelector('[data-act="del"]').click();
          return t.sleep(150).then(function () { t.confirmOK(); return t.waitFor(function () { return kit.virt && kit.virt.msgs.length === total - 1; }, 3000); }).then(function (ok) { t.check('virtual list: action on the last row (delete)', ok); });
        });
      } },

      // ---------------------------------------------------------------- exports ----------------------------------------------------------------
      exports: { run: function (t) {
        kit.hf = {};
        var visible;
        return seedBasic(fn).then(function () { return fn.recordMessage(msg(rid(J.d, 'X1'), J.d, '', 'chat', 'markup <script>alert(1)</script> \u05e9\u05dc\u05d5\u05dd =SUM(A1) \u0001')); })
          .then(function () { return fn.recordRevoke({ refId: rid(J.d, 'X1') }); })
          .then(function () { return panelReady(t, kit); }).then(function () {
            visible = kit.virt.msgs.map(function (m) { return m.id; });
            t.click('#was-export');
            var items = t.qa('#wa-stealth-menu > div').map(function (d) { return d.textContent; });
            t.check('export menu offers JSON, HTML, Markdown, Excel', C.EXPORT_FORMATS.every(function (f) { return items.indexOf(f[1]) > -1; }), items);
            t.menuPick('Excel (.xlsx)');
            return t.waitFor(function () { return t.downloads.length >= 1; }, 4000);
          }).then(function () {
            var d = t.lastDownload();
            t.check('xlsx file name', d && /\.xlsx$/.test(d.name), d && d.name);
            return t.downloadBlob(d).then(function (b) { return b.arrayBuffer(); });
          }).then(function (buf) {
            var files = fn.unzipEntries(buf), sheet = files['xl/worksheets/sheet1.xml'] || '';
            t.check('xlsx: 8 parts, CRCs valid', Object.keys(files).length === 8, Object.keys(files));
            t.check('xlsx: all parts well-formed XML', Object.keys(files).every(function (n) { return !new DOMParser().parseFromString(files[n], 'application/xml').getElementsByTagName('parsererror').length; }));
            t.check('xlsx: one row per visible entry (+ header)', (sheet.match(/<row /g) || []).length === visible.length + 1, { rows: (sheet.match(/<row /g) || []).length, visible: visible.length });
            t.check('xlsx: text never becomes a formula, control chars stripped', !/<f>/.test(sheet) && /=SUM\(A1\)/.test(sheet) && !/\u0001/.test(sheet));
            t.check('xlsx: dates are real date cells', /s="2"><v>\d+\.\d+<\/v>/.test(sheet));
            t.click('#was-export'); t.menuPick('HTML transcript');
            return t.waitFor(function () { return t.downloads.length >= 2; }, 4000);
          }).then(function () { return t.downloadBlob().then(function (b) { return b.text(); }); }).then(function (html) {
            var d = new DOMParser().parseFromString(html, 'text/html');
            t.check('html: no scripts, CSP present', !d.querySelectorAll('script').length && !!d.querySelector('meta[http-equiv="Content-Security-Policy"]'));
            t.check('html: markup escaped, RTL kept', html.indexOf('&lt;script&gt;') > -1 && html.indexOf('\u05e9\u05dc\u05d5\u05dd') > -1);
            t.check('html: one entry per visible row, media embedded', d.querySelectorAll('article').length === visible.length && !!d.querySelector('img[src^="data:image/png"]'), d.querySelectorAll('article').length);
            t.click('#was-export'); t.menuPick('Markdown transcript');
            return t.waitFor(function () { return t.downloads.length >= 3; }, 4000);
          }).then(function () { return t.downloadBlob().then(function (b) { return b.text(); }); }).then(function (md) {
            t.check('markdown: chat headings, escaped', /^## /m.test(md) && md.indexOf('\\<script\\>') > -1);
            t.click('#was-export'); t.menuPick('JSON (backup, re-importable)');
            return t.waitFor(function () { return t.downloads.length >= 4; }, 4000);
          }).then(function () { return t.downloadBlob().then(function (b) { return b.text(); }); }).then(function (txt) {
            var j = JSON.parse(txt);
            t.check('json: exactly the visible entries', j.messages.length === visible.length && j.messages.every(function (m) { return visible.indexOf(m.id) > -1; }));
            t.check('json: media as data URL, no raw blob', j.messages.some(function (m) { return /^data:image\/png/.test(m.dataUrl || ''); }) && j.messages.every(function (m) { return !('blob' in m); }));
            var r = rows(t).filter(function (x) { return /dm text a/.test(x.textContent); })[0];
            r.querySelector('[data-act="export"]').click();
            return t.waitFor(function () { return document.getElementById('wa-stealth-menu'); }, 2000);
          }).then(function () {
            t.check('per-chat export menu', /^Export /.test(t.text('#wa-stealth-menu > div')));
            t.menuPick('JSON (backup, re-importable)');
            return t.waitFor(function () { return t.downloads.length >= 5; }, 4000);
          }).then(function () { return t.downloadBlob().then(function (b) { return b.text(); }); }).then(function (txt) {
            var j = JSON.parse(txt), chats = j.messages.map(function (m) { return m.chatId; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
            t.check('per-chat export: only that chat', chats.length === 1 && chats[0] === J.a, chats);
          });
      } },

      // ---------------------------------------------------------------- io ----------------------------------------------------------------
      io: { run: function (t) {
        var hist;
        return seedBasic(fn).then(function () { return kit.api.exportHistory(); }).then(function (data) {
          hist = data;
          t.check('export all: messages + events, no internal ids', data.messages.length === 7 && data.events.length >= 2 && data.events.every(function (e) { return !('eid' in e); }), { m: data.messages.length, e: data.events.length });
          return Promise.all([fn.idb.clear(), fn.idb.clearEvents()]);
        }).then(function () { return fn.importHistory(JSON.stringify(hist)); }).then(function (r) {
          t.check('import restores everything', r.added === 7 && r.events === hist.events.length, r);
          return fn.idb.get('media:' + rid(J.c, 'M1'));
        }).then(function (m) {
          t.check('import restores media bytes', m && m.blob instanceof Blob && m.blob.size === 4);
          return fn.importHistory(hist);
        }).then(function (r) {
          t.check('re-import merges, no duplicate events', r.added === 0 && r.merged === 7 && r.events === 0, r);
          return fn.importHistory({ app: 'wa-stealth', version: 4, messages: [{ id: 'true_' + J.a + '_X', text: 'own' }, { id: 5 }, null,
            { id: rid(J.a, 'NEW'), text: 'new', versions: [], dataUrl: 'data:image/png;base64,@@@' }] });
        }).then(function (r) {
          t.check('import skips own + invalid, reports undecodable media', r.skippedOwn === 1 && r.skippedBad === 2 && r.added === 1 && r.mediaFailed === 1, r);
          return fn.importHistory({ app: 'wa-stealth-config', config: {} }).then(function () { return 'no error'; }, function (e) { return e.message; });
        }).then(function (m) {
          t.check('config file into history import -> clear error', /config export/.test(m), m);
          return fn.importHistory('not json').then(function () { return 'no error'; }, function (e) { return e.message; });
        }).then(function (m) {
          t.check('bad JSON -> clear error', /not valid JSON/.test(m), m);
          kit.config = { global: { retentionDays: 9, capture: { voice: false } }, kinds: { channel: { ignored: true } }, overrides: { ['status:' + J.c]: { disabled: true } } };
          var exported = JSON.parse(JSON.stringify({ app: 'wa-stealth-config', version: 2, config: kit.config }));
          kit.config = null;
          return fn.importConfig(exported);
        }).then(function () {
          var c = kit.config;
          t.check('config roundtrip', c.global.retentionDays === 9 && c.global.capture.voice === false && c.kinds.channel.ignored === true && c.overrides['status:' + J.c].disabled === true);
          return fn.importConfig(hist).then(function () { return 'no error'; }, function (e) { return e.message; });
        }).then(function (m) {
          t.check('history file into config import -> clear error', /history\/cache export/.test(m), m);
          return fn.importConfig({ app: 'wa-stealth-config', version: 1, config: { global: { capture: { status: false } }, overrides: { 'status@broadcast': { maxMediaMB: 2 } } } });
        }).then(function () {
          var c = kit.config;
          t.check('v1 (6.8.x) config import migrates', c.kinds.status.disabled === true && c.kinds.status.maxMediaMB === 2 && !c.overrides['status@broadcast']);
          return fn.dataURLToBlob('data:text/plain;base64,V0FTIG9r').then(function (b) { return b.text(); });
        }).then(function (txt) {
          t.check('data: URL decoder', txt === 'WAS ok');
          // full settings file (v3): rules + every other setting
          kit.config = { global: { retentionDays: 4 }, presence: { ghost: true, hideTyping: true } };
          kit.hf = { show: ['deleted'], kind: ['status'], cat: ['image'], ignored: 'only' };
          kit.prefs.exportEmbed = false;
          return fn.idb.putSetting('snippets', [{ name: 'hello', code: '1+1', autorun: true }]).then(function () { return fn.exportConfig(); });
        }).then(function (data) {
          var st = data.settings || {};
          t.check('settings file has in-chat buttons and play guard', st.chatButtons && st.chatButtons.listen === true && typeof st.guardNativePlay === 'boolean', { chatButtons: st.chatButtons, guard: st.guardNativePlay });
          t.check('settings file has stealth, badge and advanced values', typeof st.stealthOn === 'boolean' && typeof st.badge === 'boolean' && st.advanced && st.advanced.logMax >= 50 && 'sweepMinutes' in st.advanced && 'rescanMax' in st.advanced && 'autorunDelaySec' in st.advanced, st.advanced);
          t.check('settings file v3 carries rules + all settings', data.version === 3 && data.config.global.retentionDays === 4 && data.config.presence.ghost === true &&
            st.theme && typeof st.debug === 'boolean' && st.historyFilters.kind.join() === 'status' && st.historyFilters.ignored === 'only' && st.exportEmbed === false &&
            st.snippets.length === 1 && st.snippets[0].autorun === true, { version: data.version, settings: st });
          var d = t.lastDownload();
          t.check('settings export downloads a file', d && /^was-config-\d+\.json$/.test(d.name), d && d.name);
          kit.config = null; kit.hf = {}; kit.prefs.exportEmbed = true;
          var file = JSON.parse(JSON.stringify(data)); delete file.settings.debug; delete file.settings.stealthOn; delete file.settings.badge; file.settings.theme = kit.state.theme; // never flip live stealth / badge / debug / theme mid-run
          file.settings.advanced = { logMax: 999999, sweepMinutes: 15, rescanMax: 3, autorunDelaySec: -5 };
          file.settings.snippets.push({ name: 'evil', code: 'alert(1)', autorun: true });
          return fn.idb.putSetting('snippets', []).then(function () { return fn.importConfig(file); });
        }).then(function () {
          t.check('import v3 restores rules', kit.config.global.retentionDays === 4);
          t.check('import v3 restores history filters', kit.hf.kind.join() === 'status' && kit.hf.ignored === 'only', kit.hf);
          t.check('import v3 restores export option', kit.prefs.exportEmbed === false);
          t.check('import v3 applies advanced values, clamped to their limits', kit.prefs.logMax === 5000 && kit.prefs.sweepMinutes === 15 && kit.prefs.rescanMax === 3 && kit.prefs.autorunDelaySec === 0 && kit.tunables.LOG_MAX === 5000 && kit.tunables.WA_SCAN_MAX === 3, { prefs: kit.prefs, live: kit.tunables });
          var np = fn.normalizePrefs({ logMax: 'x', sweepMinutes: 0, badge: 'yes', stealthOn: false });
          t.check('normalizePrefs: defaults for junk, 0 sweep = manual only, booleans only', np.logMax === 400 && np.sweepMinutes === 0 && np.badge === true && np.stealthOn === false, np);
          return fn.idb.getSetting('snippets');
        }).then(function (r) {
          var l = (r && r.v) || [];
          t.check('import v3 brings snippets with autorun OFF (no code runs on import)', l.length === 2 && l.every(function (x) { return x.autorun === false; }), l);
          t.check('import summary explains autorun was switched off', /2 snippets were set to autorun/.test(fn.configImportSummary()), fn.configImportSummary());
          kit.config = null; kit.hf = {};
        });
      } },

      // ---------------------------------------------------------------- prune ----------------------------------------------------------------
      prune: { run: function (t) {
        var old = Date.now() - 5 * 86400000, oldIso = new Date(old).toISOString();
        return seedBasic(fn).then(function () {
          return Promise.all([
            fn.idb.put({ id: rid(J.st, 'OLD1', J.c), chatId: J.st, author: J.c, type: 'chat', text: 'old', ts: old, seenAt: oldIso, versions: [] }),
            fn.idb.put({ id: rid(J.st, 'OLD2', J.a), chatId: J.st, author: J.a, type: 'chat', text: 'old2', ts: old, seenAt: oldIso, versions: [] }),
            fn.idb.put({ id: 'media:' + rid(J.b, 'BIG'), chatId: J.b, type: 'image/png', waType: 'image', blob: new Blob([new Uint8Array(2 * 1024 * 1024)], { type: 'image/png' }), ts: Date.now(), seenAt: new Date().toISOString(), versions: [] })
          ]);
        }).then(function () {
          kit.config = { global: { maxMediaMB: 1 }, kinds: { status: { retentionDays: 10 } }, overrides: { ['status:' + J.c]: { retentionDays: 2 } } };
          return fn.planPrune();
        }).then(function (plan) {
          t.check('plan: status-contact 2d prunes, kind 10d keeps', plan.records.indexOf(rid(J.st, 'OLD1', J.c)) > -1 && plan.records.indexOf(rid(J.st, 'OLD2', J.a)) < 0, plan.records);
          t.check('plan: oversize attachment flagged', plan.blobs.indexOf('media:' + rid(J.b, 'BIG')) > -1 && plan.freedBytes >= 2 * 1024 * 1024, plan);
          return panelReady(t, kit);
        }).then(function () {
          t.click('#was-prune');
          return t.waitFor(function () { return /past their retention/.test(t.confirmText()); }, 3000);
        }).then(function () {
          var txt = t.confirmText();
          t.check('prune preview shows counts and size', /1 entry past their retention/.test(txt) && /Status: 1/.test(txt) && /1 stored attachment/.test(txt), txt.slice(0, 300));
          t.confirmOK();
          return t.waitFor(function () { return fn.idb.get(rid(J.st, 'OLD1', J.c)).then(function (r) { return !r; }); }, 3000).then(function () { return t.sleep(300); });
        }).then(function () { return Promise.all([fn.idb.get(rid(J.st, 'OLD1', J.c)), fn.idb.get(rid(J.st, 'OLD2', J.a)), fn.idb.get('media:' + rid(J.b, 'BIG'))]); }).then(function (r) {
          t.check('prune applied: old entry gone, other kept', !r[0] && !!r[1]);
          t.check('prune applied: blob dropped, text kept', r[2] && !r[2].blob && r[2].versions.some(function (v) { return v.kind === 'media-skipped'; }));
          return fn.pruneRetention('not a plan');
        }).then(function (res) {
          t.check('pruneRetention ignores a non-plan argument', res && res.deleted === 0, res);
          t.click('#was-prune');
          return t.waitFor(function () { return /Nothing to prune/.test(t.confirmText()); }, 3000);
        }).then(function (ok) {
          t.check('nothing to prune is reported', ok);
          t.esc();
          var f = new File([JSON.stringify({ app: 'wa-stealth', version: 4, messages: [{ id: rid(J.b, 'OLDIMP'), chatId: J.b, type: 'chat', text: 'old', ts: old - 30 * 86400000, seenAt: oldIso, versions: [] }] })], 'x.json', { type: 'application/json' });
          kit.config.global.retentionDays = 1;
          var inp = kit.panel.querySelector('#was-file'), dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change'));
          return t.waitFor(function () { return /Prune them now\?/.test(t.confirmText()); }, 4000);
        }).then(function (ok) {
          t.check('import with old entries offers prune', ok && /Import done: 1 added/.test(t.confirmText()), t.confirmText().slice(0, 200));
          t.esc(); kit.config = null;
        });
      } },

      // ---------------------------------------------------------------- chat buttons ----------------------------------------------------------------
      chat: { run: function (t) {
        var fx = document.createElement('div'); fx.id = 'was-test-fixture';
        fx.style.cssText = 'position:fixed;left:0;top:0;width:800px;z-index:1;background:transparent;pointer-events:none;opacity:0.01';
        var node = function (hash, text, rtl) {
          var n = document.createElement('div'); n.setAttribute('data-id', hash); n.style.cssText = 'display:block;width:800px;padding:4px 0;pointer-events:auto' + (rtl ? ';direction:rtl' : '');
          var b = document.createElement('div'); b.className = 'message-in'; b.style.cssText = 'width:300px' + (rtl ? ';margin-left:auto' : '');
          b.textContent = text; n.appendChild(b); fx.appendChild(n); return n;
        };
        var N = {};
        return fn.recordMessage(msg(rid(J.a, 'FIXE1'), J.a, '', 'chat', 'first text'))
          .then(function () { return fn.recordEdit({ id: rid(J.a, 'FIXE1'), msg: { body: 'second text' } }); })
          .then(function () { return fn.recordMessage(msg(rid(J.b, 'FIXD1'), J.b, '', 'chat', 'soon deleted')); })
          .then(function () { return fn.recordRevoke({ refId: rid(J.b, 'FIXD1') }); })
          .then(function () { return fn.recordMessage(msg(rid(J.a, 'FIXP1'), J.a, '', 'chat', 'plain captured')); })
          .then(function () { return fn.recordMessage(msg(rid(J.a, 'FIXR1'), J.a, '', 'chat', 'rtl original')); })
          .then(function () { return fn.recordEdit({ id: rid(J.a, 'FIXR1'), msg: { body: '\u05e9\u05dc\u05d5\u05dd edited' } }); })
          .then(function () {
            t.check('index tracks captured edits / deletions', kit.histIdx.FIXE1 && kit.histIdx.FIXE1.e && kit.histIdx.FIXD1 && kit.histIdx.FIXD1.d && !kit.histIdx.FIXP1, Object.keys(kit.histIdx));
            N.e = node('FIXE1', 'second text 12:00'); N.d = node('FIXD1', 'This message was deleted'); N.p = node('FIXP1', 'plain captured');
            N.n = node('FIXN1', 'never captured, no label'); N.h = node('FIXH1', 'uncaptured \u05e0\u05e2\u05e8\u05db\u05d4 12:01'); N.r = node('FIXR1', '\u05e9\u05dc\u05d5\u05dd edited', true);
            document.body.appendChild(fx);
            fn.decorate(); return t.sleep(100);
          }).then(function () {
            var has = function (n) { return !!n.querySelector('[data-was="History"]'); };
            t.check('button on captured edited message (no English label needed)', has(N.e));
            t.check('button on captured deleted message', has(N.d));
            t.check('no button on plain captured message', !has(N.p));
            t.check('no button on uncaptured unlabelled message', !has(N.n));
            t.check('button from WhatsApp\u2019s label when not captured (Hebrew)', has(N.h));
            var rb = N.r.querySelector('[data-was="History"]'), bub = N.r.querySelector('.message-in');
            var br = rb && rb.getBoundingClientRect(), bb = bub.getBoundingClientRect();
            t.check('RTL bubble at the right edge: button bar placed left of it, on screen', rb && N.r.dataset.wasSide === 'left' && br.right <= bb.left + 1 && br.left >= 0, { side: N.r.dataset.wasSide, btn: br && [br.left, br.right], bubble: [bb.left, bb.right] });
            var lb = N.e.querySelector('[data-was="History"]').getBoundingClientRect(), eb = N.e.querySelector('.message-in').getBoundingClientRect();
            t.check('LTR bubble: button bar right of it, clear of WhatsApp controls', N.e.dataset.wasSide === 'right' && lb.left >= eb.right - 1, { btn: [lb.left, lb.right], bubble: [eb.left, eb.right] });
            t.check('tooltip says what was captured', /2 versions/.test(N.e.querySelector('[data-was="History"]').title) && /deletion/.test(N.d.querySelector('[data-was="History"]').title));
            fn.decorate();
            t.check('decorating again adds no duplicates', N.e.querySelectorAll('[data-was="History"]').length === 1);
            t.check('all WAS buttons live in one bar (no stacking overlap)', N.e.querySelectorAll('[data-was-bar]').length === 1 && N.e.querySelector('[data-was-bar]').contains(N.e.querySelector('[data-was="History"]')));
            N.e.querySelector('[data-was="History"]').click();
            return t.waitFor(function () { return document.getElementById('wa-stealth-msg'); }, 2000);
          }).then(function (pop) {
            var txt = pop ? pop.textContent : '';
            t.check('History popup shows every version', /first text/.test(txt) && /second text/.test(txt) && /Edited/.test(txt), txt.slice(0, 200));
            t.esc(); return t.sleep(100);
          }).then(function () {
            N.h.querySelector('[data-was="History"]').click();
            return t.waitFor(function () { return /Nothing was captured/.test(t.confirmText()); }, 2000);
          }).then(function (ok) {
            t.check('uncaptured message: explains nothing was captured', ok, t.confirmText().slice(0, 120));
            t.esc(); return t.sleep(60);
          }).then(function () {
            // History modal shows an attachment for ANY media type (voice / video / document), not just images
            var now = new Date().toISOString();
            var mkRec = function (hash, wt, mt) { return { id: rid(J.a, hash), chatId: J.a, type: wt, waType: wt, ts: Date.now(), seenAt: now, deletedAt: now, versions: [{ text: '(content not captured before deletion)', at: now, kind: 'unknown-prior' }], media: { directPath: '/x', mediaKey: fn.bytesToB64(new Uint8Array(32)), filehash: 'FH' + hash, type: wt, mimetype: mt } }; };
            var checkModal = function (rec) {
              return fn.idb.put(rec).then(function () { fn.showMessageHistory(rec); return t.waitFor(function () { return document.getElementById('wa-stealth-msg'); }, 2000); }).then(function (pop) {
                var md = pop && pop.querySelector('#was-mh-media');
                t.check('history modal shows attachment controls for ' + rec.waType, !!md && md.style.display !== 'none' && /View \/ Play/.test(md.textContent) && md.textContent.indexOf(rec.waType) > -1, md && md.textContent.slice(0, 50));
                t.esc(); return t.sleep(60);
              });
            };
            return checkModal(mkRec('MV1', 'ptt', 'audio/ogg')).then(function () { return checkModal(mkRec('MV2', 'video', 'video/mp4')); }).then(function () { return checkModal(mkRec('MV3', 'document', 'application/pdf')); });
          }).then(function () {
            return fn.idb.del(rid(J.a, 'FIXE1'));
          }).then(function () { return t.sleep(450); }).then(function () {
            t.check('deleting the captured entry removes its button', !N.e.querySelector('[data-was="History"]') && !kit.histIdx.FIXE1);
            return fn.setPref('chatButtons', { listen: true, media: true, history: false });
          }).then(function () { fn.decorate(); return t.sleep(50); }).then(function () {
            t.check('History buttons off -> removed', !N.d.querySelector('[data-was="History"]') && !N.h.querySelector('[data-was="History"]'));
            return fn.setPref('chatButtons', { listen: true, media: true, history: true });
          }).then(function () { fn.decorate(); return t.sleep(50); }).then(function () {
            t.check('History buttons on -> back', !!N.d.querySelector('[data-was="History"]'));
            // voice note + media fixtures (page-markup fallback: synthetic ids have no WhatsApp model)
            N.v = node('FIXV1', ''); var pb = document.createElement('button'); pb.setAttribute('aria-label', 'Play voice message'); pb.innerHTML = '<span data-icon="audio-play"></span>';
            N.v.querySelector('.message-in').appendChild(pb); N.v.__plays = 0; pb.addEventListener('click', function () { N.v.__plays++; });
            N.m = node('FIXM1', ''); N.m.querySelector('.message-in').appendChild(document.createElement('video'));
            fn.decorate(); return t.sleep(50);
          }).then(function () {
            t.check('voice note detected -> Listen button', fn.msgMediaKind(N.v, 'FIXV1') === 'audio' && !!N.v.querySelector('[data-was="Listen"]'));
            t.check('media detected -> View + Download', fn.msgMediaKind(N.m, 'FIXM1') === 'media' && !!N.m.querySelector('[data-was="View"]') && !!N.m.querySelector('[data-was="Download"]'));
            t.check('plain message: no media buttons', !N.p.querySelector('[data-was="View"], [data-was="Listen"]'));
            var own = document.createElement('div'); own.setAttribute('data-id', 'true_' + J.a + '_OWNM1'); own.innerHTML = '<div class="message-out" style="width:300px"><video></video></div>'; fx.appendChild(own);
            var stray = node('FIXS1', 'stray'); var sb = document.createElement('div'); sb.setAttribute('data-was-bar', '1'); stray.appendChild(sb);
            fn.decorate();
            t.check('your own media message gets no injected bar (WhatsApp\u2019s row untouched)', !own.querySelector('[data-was-bar]') && !own.style.position, own.innerHTML.slice(0, 80));
            t.check('an emptied button bar is removed', !stray.querySelector('[data-was-bar]'));
            return fn.setPref('chatButtons', { listen: false, media: false, history: true });
          }).then(function () { fn.decorate(); return t.sleep(50); }).then(function () {
            t.check('Listen / View / Download off -> removed', !N.v.querySelector('[data-was="Listen"]') && !N.m.querySelector('[data-was="View"], [data-was="Download"]'));
            return fn.setPref('chatButtons', { listen: true, media: true, history: true });
          }).then(function () {
            var pb = N.v.querySelector('button[aria-label]');
            if (fn.playedHooked()) { pb.click(); t.check('played hook active: native play passes through, no prompt', N.v.__plays === 1 && !document.getElementById('wa-stealth-confirm')); }
            else t.note('played hook not attached in this page; pass-through case skipped');
            // Simulate a missing hook (the wrapper itself stays installed, so nothing can leak).
            var saved = kit.state.hooks.slice(), before;
            kit.state.hooks = saved.filter(function (h) { return h !== 'WA.played.markPlayed'; });
            try {
              before = N.v.__plays;
              pb.click();
              var dlg = document.getElementById('wa-stealth-confirm');
              t.check('hook missing: native play intercepted with a prompt', N.v.__plays === before && dlg && /not blocked right now/.test(dlg.textContent));
              t.check('prompt offers Listen with WAS / Play anyway / Cancel', dlg && ['Listen with WAS (no receipt)', 'Play in WhatsApp anyway', 'Cancel'].every(function (l) { return !!dlg.querySelector('[data-choice="' + l + '"]'); }));
              dlg.querySelector('[data-choice="Cancel"]').click();
              t.check('Cancel: nothing plays', N.v.__plays === before && !document.getElementById('wa-stealth-confirm'));
              pb.click(); document.querySelector('#wa-stealth-confirm [data-choice="Play in WhatsApp anyway"]').click();
              t.check('Play anyway: WhatsApp\u2019s player runs once', N.v.__plays === before + 1);
              return fn.setPref('guardNativePlay', false).then(function () {
                pb.click();
                t.check('guard off: native play passes', N.v.__plays === before + 2 && !document.getElementById('wa-stealth-confirm'));
                return fn.setPref('guardNativePlay', true);
              }).then(function () {
                var pm = N.m.querySelector('video'), mc = 0; pm.addEventListener('click', function () { mc++; }); pm.setAttribute('aria-label', 'Play video'); pm.click();
                t.check('media without a played receipt is never intercepted', mc === 1 && !document.getElementById('wa-stealth-confirm'));
                kit.state.hooks = saved;
              }, function (e) { kit.state.hooks = saved; throw e; });
            } catch (e) { kit.state.hooks = saved; throw e; }
          }).then(function () { fx.remove(); var d = document.getElementById('wa-stealth-confirm'); if (d) d.remove(); }, function (e) { fx.remove(); throw e; });
      } },


      // ---------------------------------------------------------------- receipts ----------------------------------------------------------------
      receipts: { run: function (t) {
        var R = kit.rcpt, st = kit.state;
        var ref = st.hookRefs.filter(function (h) { return h.path === 'RCPT.stanza'; })[0];
        t.check('receipt filter installed on WhatsApp\u2019s stanza encoder', !!ref, st.hooks);
        if (!ref) return;
        var Ctor = window.WapNode || function WapNode(tag, attrs, content) { this.tag = tag; this.attrs = attrs; this.content = content; };
        var N = function (attrs, content) { return new Ctor('receipt', attrs, content || null); };
        var enc = function (n) { return ref.obj.encodeStanza(n); };
        var useMockLog = Array.isArray(window.__encoded);
        var out = function (n) { enc(n); if (useMockLog) { var e = window.__encoded[window.__encoded.length - 1]; return { id: e.attrs.id, type: e.attrs.type, to: e.attrs.to, participant: e.attrs.participant, cls: e.cls }; } return null; };
        var savedOn = st.on, savedSend = st.stanzaSend, savedPend = st.pendingRead;
        R.reset(); st.on = true; kit.config = { global: {} };
        // decision table (delivered always passes now)
        t.check('decision: read / played blocked, delivered + off + allowed pass', fn.receiptDecision('read', { on: true }) === 'inactive' && fn.receiptDecision('played', { on: true }) === 'inactive' &&
          fn.receiptDecision('', { on: true }) === 'pass' && fn.receiptDecision('read', { on: false }) === 'pass' && fn.receiptDecision('read', { on: true, allowed: true }) === 'pass');
        t.check('protocol jids map to WhatsApp Web jids', fn.waJid('10000000001:7@s.whatsapp.net') === J.a && fn.waJid(J.grp) === J.grp && fn.waJid('') === '');
        if (!useMockLog) { t.note('live page: encoder-level checks need the test mock'); st.on = savedOn; kit.config = null; return; }
        var o1 = out(N({ id: 'D1', to: '10000000001@s.whatsapp.net' }));
        t.check('delivered always passes, kept as a template (not held, not rewritten)', o1.type === undefined && !!R.tpl.D1 && !(R.state.D1 && R.state.D1.held), o1);
        var o2 = out(N({ id: 'R1', to: J.a, type: 'read', t: '1' }));
        t.check('read -> inactive while stealth is on', o2.type === 'inactive' && R.stats.rewritten.read === 1, o2);
        var o3 = out(N({ id: 'P1', to: J.a, type: 'played' }));
        t.check('played -> inactive while stealth is on', o3.type === 'inactive', o3);
        var o4 = out(N({ id: 'RS1', to: J.a, type: 'read-self' }));
        t.check('read-self (your own devices) passes unchanged', o4.type === 'read-self');
        t.check('rewritten node keeps WhatsApp\u2019s node class', o2.cls === o1.cls && o1.cls && o1.cls !== 'Object', [o1.cls, o2.cls]);
        // delivered no longer configurable to hide: a chat kind / chat rule never changes delivered
        kit.config = { global: {}, kinds: { status: {} }, overrides: {} };
        t.check('no hideDelivered anywhere in config / rcptAvail', !('hideDelivered' in fn.recCfg({ chatId: J.a })) && o1.type === undefined);
        // outbound monitor: a content message counts as a send; a receipt does not
        var sBefore = R.outbound.sends, tBefore = R.outbound.total;
        out(N({ id: 'RX', to: J.a, type: 'read' }));
        t.check('receipt stanza is not counted as a content send', R.outbound.sends === sBefore && R.outbound.total > tBefore);
        enc(new Ctor('message', { id: 'MSG1', to: J.a, type: 'text' }, null));
        t.check('a real message stanza increments outbound.sends', R.outbound.sends === sBefore + 1 && R.outbound.recent.slice(-1)[0].to === J.a, R.outbound.recent.slice(-1));
        // your own chat ("Message yourself"): receipts there only reach your own devices -> never rewritten
        var ME = '10000000009@c.us', MELID = '100000000099999@lid';
        fn.setMeIds([ME, MELID]);
        var sp0 = R.stats.selfPassed || 0;
        var oS1 = out(N({ id: 'SELF1', to: '10000000009:3@s.whatsapp.net', type: 'read' }));
        var oS2 = out(N({ id: 'SELF2', to: '100000000099999:7@lid', type: 'played' }));
        var oS3 = out(N({ id: 'NOTSELF', to: J.a, type: 'read' }));
        t.check('own chat: read / played to yourself pass unchanged (phone-number and LID forms)', oS1.type === 'read' && oS2.type === 'played' && (R.stats.selfPassed || 0) === sp0 + 2, [oS1, oS2]);
        t.check('own chat exemption does not leak to other chats', oS3.type === 'inactive', oS3);
        var fake = { calls: 0, sendSeen: function () { this.calls++; return 'real'; } };
        fn.hookFn(fake, 'sendSeen', 'WA.selftest', function () { return true; });
        var r1 = fake.sendSeen({ id: { _serialized: ME } }), r2 = fake.sendSeen('false_' + ME + '_ABC'), r3 = fake.sendSeen({ id: { _serialized: J.a } });
        t.check('function hooks pass for your own chat (chat object or message id), still block others', fake.calls === 2 && r1 === 'real' && r2 === 'real' && r3 && typeof r3.then === 'function', fake.calls);
        st.hooks = st.hooks.filter(function (h) { return h.indexOf('WA.selftest') !== 0; }); st.hookRefs = st.hookRefs.filter(function (h) { return h.path !== 'WA.selftest'; });
        fn.setMeIds([]);
        st.on = false;
        var o11 = out(N({ id: 'R2', to: J.a, type: 'read' }));
        t.check('stealth off: read passes, marked sent', o11.type === 'read' && R.state.R2.r === 1);
        st.on = true;
        // send read via the kept template
        var sent = [];
        st.stanzaSend = { deprecatedSendStanzaAndReturnAck: function (n) { var e = out(n); sent.push({ id: n.attrs.id, type: n.attrs.type, encodedType: e.type, cls: n.constructor && n.constructor.name }); return Promise.resolve({ tag: 'ack' }); } };
        return fn.sendOwnReceipt('D1', 'read').then(function () {
          var s1 = sent[0];
          t.check('Mark read builds a read receipt from the delivery template, passes the filter', s1.id === 'D1' && s1.type === 'read' && s1.encodedType === 'read' && s1.cls === o1.cls && R.state.D1.r === 1, s1);
          return fn.sendOwnReceipt('NOPE', 'read').then(function () { t.check('no receipt on hand -> error', false); }, function (e) { t.check('no receipt on hand -> error', /no receipt on hand/.test(e.message)); });
        }).then(function () {
          // WhatsApp never acks receipts through this call: state must update at once, and a second click must not send again
          out(N({ id: 'NA1', to: J.a }));
          var calls = 0; st.stanzaSend = { deprecatedSendStanzaAndReturnAck: function (n) { calls++; out(n); return new Promise(function () {}); } };
          var p1 = fn.sendOwnReceipt('NA1', 'read');
          t.check('no ack: marked read immediately (no 15 s wait)', R.state.NA1 && R.state.NA1.r === 1);
          var p2 = fn.sendOwnReceipt('NA1', 'read');
          t.check('double click while in flight: same send, no duplicate receipt', p1 === p2);
          return Promise.all([p1, p2]).then(function () {
            t.check('no ack: exactly one receipt sent, resolved as dispatched', calls === 1, calls);
            out(N({ id: 'FL1', to: J.a }));
            st.stanzaSend = { deprecatedSendStanzaAndReturnAck: function () { return Promise.reject(new Error('socket down')); } };
            return fn.sendOwnReceipt('FL1', 'read').then(function () { t.check('failed send rolls back', false); }, function (e) {
              t.check('failed send: error surfaced, read state rolled back (\u2713 comes back)', /socket down/.test(e.message) && !(R.state.FL1 && R.state.FL1.r), R.state.FL1);
            });
          }).then(function () {
            st.stanzaSend = { deprecatedSendStanzaAndReturnAck: function () { throw new Error('sync boom'); } };
            out(N({ id: 'FL2', to: J.a }));
            return fn.sendOwnReceipt('FL2', 'read').then(function () { t.check('synchronous throw is a rejection, not an escape', false); }, function (e) { t.check('synchronous throw is a rejection, not an escape', /sync boom/.test(e.message) && !(R.state.FL2 && R.state.FL2.r)); });
          }).then(function () {
            // fail closed: a filter error on a read receipt still sends it as inactive
            var reads = 0, attrs = { id: 'FC1', type: 'read' };
            Object.defineProperty(attrs, 'to', { enumerable: true, get: function () { if (reads++ === 0) throw new Error('boom'); return J.a; } });
            enc(new Ctor('receipt', attrs, null));
            var last = window.__encoded[window.__encoded.length - 1];
            t.check('filter error on a read receipt: fails closed (sent as inactive)', last.attrs.id === 'FC1' && last.attrs.type === 'inactive', last.attrs);
            st.stanzaSend = { deprecatedSendStanzaAndReturnAck: function (n) { var e = out(n); sent.push({ id: n.attrs.id, type: n.attrs.type, encodedType: e.type, cls: n.constructor && n.constructor.name }); return Promise.resolve({ tag: 'ack' }); } };
          });
        }).then(function () {
          var fx = document.createElement('div'); fx.id = 'was-test-rcpt'; fx.style.cssText = 'position:fixed;left:-4000px;top:0;width:700px';
          var mk = function (hash, sel) {
            var row = document.createElement('div'); row.setAttribute('role', 'row');
            var cb = document.createElement('div'); cb.setAttribute('role', 'checkbox'); cb.setAttribute('aria-checked', sel ? 'true' : 'false'); row.appendChild(cb);
            var n = document.createElement('div'); n.setAttribute('data-id', 'false_' + J.a + '_' + hash); n.innerHTML = '<div class="message-in" style="width:200px">hi</div>'; row.appendChild(n);
            fx.appendChild(row); return n;
          };
          out(N({ id: 'U1', to: J.a })); // template for U1 only; U2 has no receipt on hand (tests the mark-up-to path)
          var nR = mk('D1', true), nU1 = mk('U1', true), nU2 = mk('U2', true);
          // a voted poll: a checked checkbox INSIDE the bubble must never count as "selected"
          var nPoll = mk('POLL1', false); nPoll.querySelector('.message-in').innerHTML = 'poll <span role="checkbox" aria-checked="true"></span><input type="checkbox" checked>';
          document.body.appendChild(fx);
          t.check('poll option checked inside a bubble is not a selection', fn.selectedMsgNodes().indexOf(nPoll) < 0 && fn.selectedMsgNodes().indexOf(nU1) > -1);
          st.pendingRead = { queryPendingReadReceiptMsgRows: function (chat) { return Promise.resolve(chat === J.a ? [{ id: 'false_' + J.a + '_U1' }, { id: 'false_' + J.a + '_U2' }] : []); } };
          fn.rcptAvail('false_' + J.a + '_U1');
          return t.sleep(80).then(function () {
            var aR = fn.rcptAvail('false_' + J.a + '_D1'), aU1 = fn.rcptAvail('false_' + J.a + '_U1');
            t.check('no delivered action exists any more', aR && !('delivered' in aR));
            t.check('availability: already-read D1 -> nothing; unread U1 -> read', aR && !aR.read && aU1 && aU1.read, { aR: aR, aU1: aU1 });
            t.check('own and channel messages have no receipt actions', fn.rcptAvail('true_' + J.a + '_X') === null && fn.rcptAvail('false_' + J.chan + '_X') === null);
            fn.decorate(); return t.sleep(30);
          }).then(function () {
            t.check('\u2713 shown only where a receipt is unsent', !!nU1.querySelector('[data-was="\u2713"]') && !!nU2.querySelector('[data-was="\u2713"]') && !nR.querySelector('[data-was="\u2713"]'));
            fn.updateSelBar();
            var bar = document.getElementById('wa-stealth-selbar'), labels = bar ? [].map.call(bar.querySelectorAll('button'), function (b) { return b.textContent; }) : [];
            t.check('bulk bar offers Mark read only (no Mark delivered)', bar && labels.join('|') === 'Mark read (2)', labels);
            var b0 = sent.length, chatReadBefore = window.__real ? window.__real.chatRead : 0;
            [].filter.call(bar.querySelectorAll('button'), function (b) { return /Mark read/.test(b.textContent); })[0].click();
            return t.sleep(250).then(function () {
              var reads = sent.slice(b0);
              t.check('bulk Mark read: exact receipt for the one with a template (U1)', reads.length === 1 && reads[0].id === 'U1' && reads[0].type === 'read', reads);
              if (window.__real) t.check('bulk Mark read: WhatsApp marks the chat read up to the other (U2), hook let it through once', window.__real.chatRead === chatReadBefore + 1, window.__real.chatRead);
              fn.decorate(); return t.sleep(30);
            }).then(function () {
              t.check('\u2713 disappears once read is sent', !nU1.querySelector('[data-was="\u2713"]') && !nU2.querySelector('[data-was="\u2713"]'));
              t.check('bar shows all sent', /all receipts already sent/.test((document.getElementById('wa-stealth-selbar') || {}).textContent || ''));
              var store = window.WPP && window.WPP.whatsapp && window.WPP.whatsapp.MsgStore, arr = store && (store.models || (store.getModelsArray && store.getModelsArray()));
              if (!arr || !Array.isArray(arr) || !window.__real) { t.note('played check needs the test mock'); return; }
              var full = 'false_' + J.a + '_PTT1', model = { id: { id: 'PTT1', _serialized: full, fromMe: false, remote: { _serialized: J.a } }, type: 'ptt', t: 1 };
              arr.push(model); mk('PTT1', false);
              return t.sleep(70).then(function () {
                var av = fn.rcptAvail('PTT1');
                t.check('voice note: Mark played offered', av && av.played, av);
                var p0 = window.__real.played;
                return fn.bulkPlayed([av]).then(function (r) {
                  t.check('Mark played via WhatsApp (hook let it through once)', r.ok === 1 && window.__real.played === p0 + 1, { r: r, played: window.__real.played });
                  t.check('after Mark played: not offered again', (function () { var a2 = fn.rcptAvail('PTT1'); return a2 && !a2.played; })());
                  arr.splice(arr.indexOf(model), 1);
                });
              });
            });
          }).then(function () { fx.remove(); var b = document.getElementById('wa-stealth-selbar'); if (b) b.remove(); }, function (e) { fx.remove(); throw e; });
        }).then(function () { st.on = savedOn; st.stanzaSend = savedSend; st.pendingRead = savedPend; kit.config = null; },
          function (e) { st.on = savedOn; st.stanzaSend = savedSend; st.pendingRead = savedPend; kit.config = null; throw e; });
      } },

      // ---------------------------------------------------------------- media ----------------------------------------------------------------
      media: { run: function (t) {
        var st = kit.state, B64 = fn.bytesToB64;
        var key = B64(crypto.getRandomValues(new Uint8Array(32))), plain = new TextEncoder().encode('voice note bytes \u05e9\u05dc\u05d5\u05dd'), fh, encBytes;
        var store = window.WPP && window.WPP.whatsapp && window.WPP.whatsapp.MsgStore, arr = store && (store.models || (store.getModelsArray && store.getModelsArray()));
        var added = [];
        var addModel = function (m) { if (arr) { arr.push(m); added.push(m); } return m; };
        var savedFetcher = null, savedLru = st.lru, savedCache = st.blobCache;
        kit.config = null;
        return crypto.subtle.digest('SHA-256', plain).then(function (h) {
          fh = B64(new Uint8Array(h));
          return fn.encryptMedia(plain, key, 'ptt');
        }).then(function (e) {
          encBytes = e;
          return fn.decryptMedia(e, key, 'ptt', fh);
        }).then(function (out) {
          t.check('decrypt: WhatsApp media encryption round trip', new TextDecoder().decode(out) === 'voice note bytes \u05e9\u05dc\u05d5\u05dd');
          var bad = encBytes.slice(); bad[5] ^= 1;
          return fn.decryptMedia(bad, key, 'ptt', fh).then(function () { t.check('decrypt: tampered file rejected', false); }, function (e) { t.check('decrypt: tampered file rejected', /integrity/.test(e.message)); });
        }).then(function () {
          return fn.decryptMedia(encBytes, key, 'ptt', 'AAAA').then(function () { t.check('decrypt: hash mismatch rejected', false); }, function (e) { t.check('decrypt: hash mismatch rejected', /hash/.test(e.message)); });
        }).then(function () {
          var mdl = { id: { _serialized: rid(J.a, 'VN1'), fromMe: false, remote: { _serialized: J.a } }, type: 'ptt', t: Math.floor(Date.now() / 1000), mimetype: 'audio/ogg; codecs=opus', directPath: '/v/t62/abc?oh=1', mediaKey: key, filehash: fh, size: plain.length, duration: 3 };
          var mk = fn.mediaKeysOf(mdl);
          t.check('download keys kept for a voice note', mk && mk.mediaKey === key && mk.directPath === '/v/t62/abc?oh=1' && mk.type === 'ptt' && mk.filehash === fh, mk);
          t.check('no keys for view-once media', fn.mediaKeysOf(Object.assign({}, mdl, { isViewOnce: true })) === null);
          t.check('round video notes (ptv) count as media', !!fn.mediaKeysOf(Object.assign({}, mdl, { type: 'ptv' })));
          return fn.recordMessage(mdl).then(function () { return fn.idb.get(rid(J.a, 'VN1')); });
        }).then(function (rec) {
          t.check('captured message record carries the keys', rec && rec.media && rec.media.mediaKey === key, rec && rec.media);
          // WhatsApp downloads it -> its cache put -> history
          addModel({ id: { _serialized: rid(J.a, 'VN1'), fromMe: false, remote: { _serialized: J.a } }, type: 'ptt', mimetype: 'audio/ogg; codecs=opus', filehash: fh, duration: 3 });
          fn.onWaMediaPut([fh, plain.buffer.slice(0)]);
          return t.waitFor(function () { return fn.mediaStored(rid(J.a, 'VN1')); }, 2000);
        }).then(function (ok) {
          t.check('what WhatsApp downloads is saved to history', ok);
          return fn.idb.get('media:' + rid(J.a, 'VN1'));
        }).then(function (m) {
          t.check('saved voice note: type, source, duration, bytes', m && m.waType === 'ptt' && m.source === 'wa-download' && m.duration === 3 && m.blob && m.blob.size === plain.length && /audio\/ogg/.test(m.blob.type), m && { w: m.waType, s: m.source, d: m.duration, t: m.blob && m.blob.type });
          return fn.idb.all();
        }).then(function (all) {
          var n = all.filter(function (r) { return r.id === 'media:' + rid(J.a, 'VN1'); }).length;
          fn.onWaMediaPut([fh, plain.buffer.slice(0)]);
          return t.sleep(100).then(function () { return fn.idb.all(); }).then(function (all2) { t.check('second cache put: no duplicate', n === 1 && all2.length === all.length); });
        }).then(function () {
          // capture rules: voice off for this chat -> not saved
          var c = { overrides: {} }; c.overrides[J.b] = { capture: { voice: false } }; kit.config = c;
          addModel({ id: { _serialized: rid(J.b, 'VN2'), fromMe: false, remote: { _serialized: J.b } }, type: 'ptt', mimetype: 'audio/ogg', filehash: 'FH-VN2' });
          fn.onWaMediaPut(['FH-VN2', new Uint8Array([1, 2, 3]).buffer]);
          // size cap: 1 byte over 0.000001 MB
          kit.config.overrides[J.c] = { maxMediaMB: 0.000001 };
          addModel({ id: { _serialized: rid(J.c, 'IMG1'), fromMe: false, remote: { _serialized: J.c } }, type: 'image', mimetype: 'image/jpeg', filehash: 'FH-IMG1' });
          fn.onWaMediaPut(['FH-IMG1', new Uint8Array(64).buffer]);
          // view-once / own
          addModel({ id: { _serialized: rid(J.a, 'VO1'), fromMe: false, remote: { _serialized: J.a } }, type: 'image', isViewOnce: true, mimetype: 'image/jpeg', filehash: 'FH-VO1' });
          fn.onWaMediaPut(['FH-VO1', new Uint8Array(4).buffer]);
          addModel({ id: { _serialized: 'true_' + J.a + '_OWN1', fromMe: true, remote: { _serialized: J.a } }, type: 'image', mimetype: 'image/jpeg', filehash: 'FH-OWN1' });
          fn.onWaMediaPut(['FH-OWN1', new Uint8Array(4).buffer]);
          return t.sleep(200).then(function () { return Promise.all(['media:' + rid(J.b, 'VN2'), 'media:' + rid(J.c, 'IMG1'), 'media:' + rid(J.a, 'VO1'), 'media:true_' + J.a + '_OWN1'].map(function (i) { return fn.idb.get(i); })); });
        }).then(function (r) {
          t.check('capture rule (voice off for this chat) respected', !r[0]);
          t.check('size limit: note kept, bytes not stored', r[1] && !r[1].blob && /over .* MB limit/.test(r[1].versions[0].text), r[1] && r[1].versions);
          t.check('view-once never saved', !r[2]);
          t.check('own media never saved', !r[3]);
          kit.config = null;
          // already-downloaded model (mediaStage RESOLVED)
          var m2 = addModel({ id: { _serialized: rid(J.a, 'PTV1'), fromMe: false, remote: { _serialized: J.a } }, type: 'ptv', mimetype: 'video/mp4', mediaData: { mediaStage: 'RESOLVED', mediaBlob: { forceToBlob: function () { return new Blob([new Uint8Array([9, 9, 9])], { type: 'video/mp4' }); } } } });
          fn.grabResolved(m2, 'wa-cache', true);
          return t.waitFor(function () { return fn.mediaStored(rid(J.a, 'PTV1')); }, 1500);
        }).then(function (ok) {
          t.check('round video note WhatsApp already downloaded is saved', ok);
          // keys download (network replaced by a fake that serves the encrypted file)
          var calls = [];
          savedFetcher = fn.setMediaFetcher(function (url) { calls.push(url); return Promise.resolve({ ok: true, status: 200, arrayBuffer: function () { return Promise.resolve(encBytes.buffer.slice(0)); } }); });
          return fn.fetchByKeys({ directPath: '/v/t62/abc?oh=1', mediaKey: key, filehash: fh, mimetype: 'audio/ogg; codecs=opus', type: 'ptt' }).then(function (b) {
            return b.arrayBuffer().then(function (ab) {
              t.check('download with saved keys: decrypted and verified', new TextDecoder().decode(ab) === 'voice note bytes \u05e9\u05dc\u05d5\u05dd' && /audio\/ogg/.test(b.type) && calls[0] === 'https://mmg.whatsapp.net/v/t62/abc?oh=1', calls);
            });
          });
        }).then(function () {
          fn.setMediaFetcher(function () { return Promise.resolve({ ok: false, status: 404 }); });
          return fn.fetchByKeys({ directPath: '/x', mediaKey: key, type: 'ptt' }).then(function () { t.check('expired on server -> clear message', false); }, function (e) { t.check('expired on server -> clear message', /expired/.test(e.message), e.message); });
        }).then(function () {
          // deleted for everyone before WhatsApp downloaded it -> rescued with the keys
          fn.setMediaFetcher(function () { return Promise.resolve({ ok: true, status: 200, arrayBuffer: function () { return Promise.resolve(encBytes.buffer.slice(0)); } }); });
          var dm = { id: { _serialized: rid(J.d, 'DEL1'), fromMe: false, remote: { _serialized: J.d } }, type: 'ptt', t: 1, mimetype: 'audio/ogg', directPath: '/d', mediaKey: key, filehash: fh };
          return fn.recordMessage(dm).then(function () { return fn.recordRevoke({ refId: rid(J.d, 'DEL1') }); }).then(function () { return t.waitFor(function () { return fn.mediaStored(rid(J.d, 'DEL1')); }, 2000); });
        }).then(function (ok) {
          t.check('deleted message: media rescued with the saved keys', ok);
          var calls = 0; fn.setMediaFetcher(function () { calls++; return Promise.resolve({ ok: true, status: 200, arrayBuffer: function () { return Promise.resolve(encBytes.buffer.slice(0)); } }); });
          var c = { overrides: {} }; c.overrides[J.c] = { capture: { voice: false } }; kit.config = c;
          var dx = { id: { _serialized: rid(J.c, 'DEL2'), fromMe: false, remote: { _serialized: J.c } }, type: 'ptt', t: 1, mimetype: 'audio/ogg', directPath: '/d2', mediaKey: key, filehash: fh };
          return fn.recordMessage(dx).then(function () { return fn.idb.put({ id: rid(J.c, 'DEL2'), chatId: J.c, type: 'ptt', text: '', ts: 1, seenAt: 'x', versions: [], media: fn.mediaKeysOf(dx) }); })
            .then(function () { return fn.recordRevoke({ refId: rid(J.c, 'DEL2') }); }).then(function () { return t.sleep(250); })
            .then(function () { t.check('rescue skipped (no download) when capture rules exclude it', calls === 0 && !fn.mediaStored(rid(J.c, 'DEL2')), calls); kit.config = null; return fn.idb.del(rid(J.c, 'DEL2')); }).then(function () { return true; });
        }).then(function (ok) {
          return fn.idb.get('media:' + rid(J.d, 'DEL1')).then(function (m) { t.check('rescued copy marked as rescued', m && m.source === 'rescued', m && m.source); });
        }).then(function () {
          // WhatsApp's cache first, no network
          var calls = 0; fn.setMediaFetcher(function () { calls++; return Promise.resolve({ ok: false, status: 500 }); });
          st.blobCache = { _m: { 'FH-C1': new Blob([new Uint8Array([7, 7])], { type: 'image/jpeg' }) }, has: function (k) { return k in this._m; }, get: function (k) { return this._m[k]; } };
          var r = { id: rid(J.a, 'C1'), chatId: J.a, type: 'image', media: { directPath: '/c', mediaKey: key, filehash: 'FH-C1', type: 'image', mimetype: 'image/jpeg' } };
          return fn.idb.put(r).then(function () { return fn.getMediaFor(r.id, r, 'manual'); }).then(function (b) { t.check('media from WhatsApp\u2019s cache, no download', b.size === 2 && calls === 0, { size: b.size, calls: calls }); });
        }).then(function () {
          // history panel: not saved -> Fetch missing
          fn.setMediaFetcher(function () { return Promise.resolve({ ok: true, status: 200, arrayBuffer: function () { return Promise.resolve(encBytes.buffer.slice(0)); } }); });
          var r2 = { id: rid(J.b, 'M2'), chatId: J.b, type: 'ptt', text: '', ts: Date.now(), seenAt: new Date().toISOString(), versions: [{ text: '', at: new Date().toISOString(), kind: 'original' }], media: { directPath: '/m2', mediaKey: key, filehash: fh, type: 'ptt', mimetype: 'audio/ogg' } };
          return fn.idb.put(r2).then(function () { kit.hf = { show: ['deleted', 'edited', 'media', 'other'] }; fn.showPanel(); return panelReady(t, kit); }).then(function () {
            var btn = kit.panel.querySelector('#was-fetch-missing');
            t.check('panel: Fetch missing media counts unsaved attachments', btn && /\(1\)/.test(btn.textContent), btn && btn.textContent);
            t.check('row shows "not saved"', rows(t).some(function (x) { return /not saved/.test(x.textContent); }));
            return fn.fetchMissing(kit.virt.msgs);
          }).then(function (res) {
            t.check('Fetch missing: downloads with the saved keys', res.ok === 1 && res.total === 1 && fn.mediaStored(rid(J.b, 'M2')), res);
            return rerender(t, kit);
          }).then(function () {
            var btn = kit.panel.querySelector('#was-fetch-missing');
            t.check('panel updates: nothing missing, row shows saved', /\(0\)/.test(btn.textContent) && rows(t).some(function (x) { return /\u2714 saved/.test(x.textContent); }));
            fn.closeWasUi(true);
          });
        }).then(function () {
          // Live taps during a test run are queued, not written into the sandbox.
          var taps = st.hookRefs.filter(function (h) { return h.path === 'TAP.lru' || h.path === 'TAP.blobcache'; });
          t.check('taps on WhatsApp\u2019s media caches installed', taps.length >= 1 || !(window.WPP && window.WPP.isFullReady), st.hooks);
          var lruTap = taps.filter(function (h) { return h.path === 'TAP.lru'; })[0];
          if (lruTap && window.__modules) {
            var m3 = addModel({ id: { _serialized: rid(J.a, 'LIVE9'), fromMe: false, remote: { _serialized: J.a } }, type: 'image', mimetype: 'image/jpeg', filehash: 'FH-LIVE9' });
            lruTap.obj.put('FH-LIVE9', new Uint8Array([5]).buffer);
            return t.sleep(100).then(function () { t.check('real download during a test run is queued, not saved into the sandbox', !fn.mediaStored(rid(J.a, 'LIVE9'))); arr.splice(arr.indexOf(m3), 1); added.splice(added.indexOf(m3), 1); });
          }
        }).then(function () { cleanup(); }, function (e) { cleanup(); throw e; });
        function cleanup() { added.forEach(function (m) { var i = arr.indexOf(m); if (i > -1) arr.splice(i, 1); }); if (savedFetcher) fn.setMediaFetcher(savedFetcher); st.lru = savedLru; st.blobCache = savedCache; kit.config = null; }
      } },


      // ---------------------------------------------------------------- compose (stylized text) ----------------------------------------------------------------
      compose: { run: function (t) {
        var live = !!document.querySelector('#main footer div[contenteditable="true"]');
        var fx = null;
        // quoteImage through WAS's wrapper
        var a = fn.styRender('Hello *bold* _it_ `c`\n- one\n> \u05e9\u05dc\u05d5\u05dd', '', 1, {}), b2 = fn.styRender('Hello', 'Erez', 2, {});
        t.check('renderer: PNG data URLs, preset 1 and 2 differ', /^data:image\/png;base64,/.test(a) && /^data:image\/png;base64,/.test(b2) && a !== b2);
        t.check('empty heading -> quoteImage default name; preset 1 is the default', a === fn.quoteImage('Hello *bold* _it_ `c`\n- one\n> \u05e9\u05dc\u05d5\u05dd', undefined, { preset: 1 }));
        t.check('overrides pass through (preset 2 + accent teal + Infinity rows)', fn.styRender('x', '', 2, { accent: 'teal', maxRows: 'Infinity' }) === fn.quoteImage('x', undefined, { preset: 2, accent: 'teal', maxRows: Infinity }));
        var e1 = ''; try { fn.styRender('x', '', 0, {}); } catch (e) { e1 = e.message; }
        var e2 = ''; try { fn.styRender('x', '', 0, { bg: '#fff' }); } catch (e) { e2 = e.message; }
        t.check('preset None: nothing set -> "choose a preset", partial -> lists what is missing', /preset/i.test(e1) && /Missing:/.test(e2), [e1, e2]);
        var e3 = ''; try { fn.styRender('x', '', 1, { radius: '-2' }); } catch (e) { e3 = e.message; }
        t.check('invalid value: quoteImage\u2019s own message', /Invalid size for radius/.test(e3), e3);
        var ns = fn.normalizeStyled({ preset: 7, opts: { bg: '#fff', evil: 'x', radius: '' }, heading: 5 });
        t.check('saved options are cleaned (bad preset -> 1, unknown keys and empty values dropped)', ns.preset === 1 && ns.opts.bg === '#fff' && !('evil' in ns.opts) && !('radius' in ns.opts) && ns.heading === '', ns);
        if (!live) {
          fx = document.createElement('div'); fx.id = 'main'; fx.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:62px;opacity:.01';
          fx.innerHTML = '<footer><div style="display:flex;align-items:center;padding:10px"><div><button aria-label="Attach" style="width:40px;height:40px"><span data-icon="plus"></span></button></div>' +
            '<div class="pill" style="flex:1"><div><div contenteditable="true" role="textbox" data-tab="10" style="min-height:20px"></div></div></div>' +
            '<div class="m"><button aria-label="Voice message" style="width:40px;height:40px"><span data-icon="ptt"></span></button></div></div></footer>';
          document.body.appendChild(fx);
        }
        fn.decorate();
        var p = fn.composerParts(), btn = document.querySelector('[data-was-sty]');
        t.check('message bar found (box + mic)' + (live ? ' \u2014 your real one' : ''), !!p, live ? 'live' : 'fixture');
        if (!p) { if (fx) fx.remove(); return; }
        if (kit.prefs.chatButtons.styled === false) { t.note('stylized-text button is switched off in Settings; placement checks skipped'); }
        else {
          var prevB = btn && btn.previousElementSibling;
          t.check('button sits right after the message box (or the link card), left of the mic and every other icon on that side', !!btn && btn.parentElement === p.row && (prevB === p.inputCell || (prevB && prevB.hasAttribute('data-was-card') && prevB.previousElementSibling === p.inputCell)));
          var r = btn.getBoundingClientRect(), hits = [].filter.call(p.foot.querySelectorAll('button, [role="button"], [data-icon]'), function (x) { if (x === btn || btn.contains(x) || x.closest('[data-was-card]')) return false; var c = x.getBoundingClientRect(); return c.width && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom; });
          t.check('button overlaps no WhatsApp icon', hits.length === 0, hits.map(function (x) { return x.getAttribute('aria-label') || x.getAttribute('data-icon'); }));
          t.check('exactly one button', document.querySelectorAll('[data-was-sty]').length === 1);
        }
        return fn.setPref('chatButtons', Object.assign({}, kit.prefs.chatButtons, { styled: false })).then(function () {
          fn.decorate(); t.check('switch off -> removed', !document.querySelector('[data-was-sty]'));
          return fn.setPref('chatButtons', Object.assign({}, kit.prefs.chatButtons, { styled: true }));
        }).then(function () {
          fn.decorate(); t.check('switch on -> back', !!document.querySelector('[data-was-sty]'));
          fn.setPref('styledText', { preset: 2, opts: { accent: 'teal' }, heading: 'Erez' });
          document.querySelector('[data-was-sty]').click();
          return t.waitFor(function () { return document.getElementById('wa-stealth-styled'); }, 2000);
        }).then(function (dlg) {
          t.check('button opens the dialog', !!dlg);
          if (!dlg) return;
          var q = function (sel) { return dlg.querySelector(sel); };
          t.check('dialog: heading, text, collapsed-or-open Advanced, presets 1 / 2 / none', !!q('#was-sty-heading') && !!q('#was-sty-text') && !!q('#was-sty-adv') &&
            [].map.call(dlg.querySelectorAll('#was-sty-preset option'), function (o) { return o.value; }).join() === '1,2,0');
          t.check('remembered preset / options / heading are shown', q('#was-sty-preset').value === '2' && q('[data-sty-key="accent"]').value === 'teal' && q('#was-sty-heading').value === 'Erez' && q('#was-sty-adv').open === true);
          t.check('Add to draft disabled until there is text', q('#was-sty-insert').disabled === true);
          var ta = q('#was-sty-text'); ta.value = 'Hi *there*'; ta.dispatchEvent(new Event('input', { bubbles: true }));
          return t.sleep(350).then(function () {
            t.check('live preview renders the exact quoteImage() output', q('#was-sty-img').src === fn.quoteImage('Hi *there*', 'Erez', { preset: 2, accent: 'teal' }) && q('#was-sty-insert').disabled === false);
            var sel = q('#was-sty-preset'); sel.value = '0'; sel.dispatchEvent(new Event('change'));
            return t.sleep(200);
          }).then(function () {
            t.check('None: required fields marked, error shown, Add disabled', /Missing|preset/i.test(q('#was-sty-err').textContent) && q('#was-sty-insert').disabled === true &&
              [].filter.call(dlg.querySelectorAll('[data-sty-label]'), function (x) { return /\*$/.test(x.textContent); }).length === 21);
            [].filter.call(dlg.querySelectorAll('#was-sty-adv button'), function (x) { return x.textContent === 'Fill from preset 1'; })[0].click();
            return t.sleep(250);
          }).then(function () {
            t.check('None after "Fill from preset 1": renders', !q('#was-sty-err').textContent && q('#was-sty-insert').disabled === false, q('#was-sty-err').textContent);
            var ev = 0, h = function () { ev++; }; document.addEventListener('keydown', h);
            ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true })); document.removeEventListener('keydown', h);
            t.check('typing in the dialog never reaches WhatsApp', ev === 0);
            if (live) { t.note('live page: "Add to draft" not exercised (it would paste into your real message box)'); dlg.__close(); return; }
            var got = [], inp = p.input, onPaste = function (e) { var f = e.clipboardData && e.clipboardData.files[0]; got.push(f && { type: f.type, size: f.size });
              var ed = document.createElement('div'); ed.id = 'was-test-editor'; ed.innerHTML = '<div contenteditable="true"></div>'; document.body.appendChild(ed); };
            inp.addEventListener('paste', onPaste);
            q('#was-sty-insert').click();
            return t.waitFor(function () { return got.length && !document.getElementById('wa-stealth-styled'); }, 3000).then(function () {
              inp.removeEventListener('paste', onPaste); var ed = document.getElementById('was-test-editor'); if (ed) ed.remove();
              t.check('Add to draft: exactly one PNG pasted into the message box, dialog closed', got.length === 1 && got[0].type === 'image/png' && got[0].size > 200, got);
              t.check('options remembered after use (now None + filled values)', kit.prefs.styledText.preset === 0 && kit.prefs.styledText.opts.maxWidth === '563', kit.prefs.styledText);
            });
          });
        }).then(function () {
          return fn.exportConfig();
        }).then(function (data) {
          t.check('settings file carries stylized-text options and the button switch', data.settings.styledText && data.settings.styledText.preset === 0 && data.settings.chatButtons.styled === true);
          if (fx) fx.remove(); var d = document.getElementById('wa-stealth-styled'); if (d && d.__close) d.__close();
        }, function (e) { if (fx) fx.remove(); throw e; });
      } },


      // ---------------------------------------------------------------- link card ----------------------------------------------------------------
      card: { run: function (t) {
        var L = fn.lpLeak;
        // 1. wa-js third-party link-preview servers (safe on the live page: blocked requests never leave)
        var b0 = L.blocked, img = new Image();
        img.src = 'https://was-test.invalid/v1/link-preview/fetch-data.png?url=https%3A%2F%2Fprivate.example%2F';
        var img2 = document.createElement('img'); img2.setAttribute('src', 'https://was-test.invalid/v1/link-preview/download-image?url=x');
        t.check('preview-server block active', L.active === true, L);
        t.check('image requests to /v1/link-preview/ are never made (src and setAttribute)', img.getAttribute('src') === null && img2.getAttribute('src') === null && L.blocked === b0, { counted: L.blocked - b0 });
        t.check('other images are untouched', L.test('https://mmg.whatsapp.net/v/t62/x.enc') === false && L.test('https://example.com/v1/other') === false);
        var fr = fetch('https://was-test.invalid/v1/link-preview/fetch-data.png?url=x').then(function () { return 'resolved'; }, function (e) { return String(e && e.message); });
        // 2. card model: your fields -> the attached LinkPreviewData (no network)
        var M = function (o) { return fn.cardModel(Object.assign({ click: 'https://go.example.net/x', shown: '', title: 'T', description: 'D', image: { thumb: '/9j/AAAA', hq: null, w: null, h: null, keys: null, custom: false } }, o)); };
        var m1 = M({}), m2 = M({ shown: 'any.domain.you.like' }), m3 = M({ shown: 'https://shown.example/page' }), m4 = M({ shown: 'Any Label', click: 'go.example.net/y', image: null, title: '', description: '' });
        t.check('no fetch needed: click destination alone makes a card (https:// added)', m4.url === 'https://go.example.net/y' && m4.title === null && m4.thumbnailDataUrl === null, m4.toJSON());
        t.check('shown link defaults to the click destination', m1.canonicalUrl === m1.url && m1.domain === 'go.example.net' && m1.matchedText === m1.url, m1.toJSON());
        t.check('shown domain: any domain -> canonicalUrl https://<domain>, click destination unchanged', m2.canonicalUrl === 'https://any.domain.you.like' && m2.domain === 'any.domain.you.like' && m2.url === 'https://go.example.net/x' && m2.matchedText === m2.url, m2.toJSON());
        t.check('shown link: a full link as given; any text kept as the label', m3.canonicalUrl === 'https://shown.example/page' && m3.domain === 'shown.example' && m4.domain === 'Any Label', [m3.domain, m4.domain]);
        var e1 = ''; try { M({ click: 'javascript:alert(1)' }); } catch (e) { e1 = e.message; }
        var e0 = ''; try { M({ click: '' }); } catch (e) { e0 = e.message; }
        t.check('guard: non-http click destination refused; empty asks for one', /^Not an http\(s\) URL/.test(e1) && /click destination/.test(e0), [e1, e0]);
        var m = fn.buildCardMessage(m2, 'Hi', true);
        t.check('message: link in text = click destination (matchedText), card shows canonicalUrl, every preview key set', m.text === 'Hi\nhttps://go.example.net/x' && m.linkPreview.matchedText === 'https://go.example.net/x' && m.linkPreview.canonicalUrl === 'https://any.domain.you.like' && m.linkPreview.title === 'T' && m.linkPreview.thumbnail === '/9j/AAAA' && 'thumbnailHQ' in m.linkPreview && m.linkPreview.thumbnailHQ === undefined, m);
        var mh = fn.buildCardMessage(M({ image: { thumb: 'S', hq: 'H', w: 800, h: 400, keys: null, custom: true } }), 'x', true);
        var mk = fn.buildCardMessage(M({ image: { thumb: 'S', hq: 'H', w: 800, h: 400, keys: null, custom: true } }), 'x', true, { mediaKey: 'K', mediaKeyTimestamp: 1, thumbnailDirectPath: '/v/p', thumbnailSha256: 'a', thumbnailEncSha256: 'b' });
        t.check('HQ image only travels with its upload keys (as wa-js sends it)', mh.linkPreview.thumbnail === 'S' && mh.linkPreview.thumbnailHQ === undefined && mh.linkPreview.thumbnailWidth === undefined &&
          mk.linkPreview.thumbnailHQ === 'H' && mk.linkPreview.mediaKey === 'K' && mk.linkPreview.thumbnailDirectPath === '/v/p' && mk.linkPreview.thumbnailWidth === 800, [mh.linkPreview, mk.linkPreview]);
        var fr2 = fn.cardImageFromRaw({ thumbnail: 'data:image/jpeg;base64,QQ', thumbnailHQ: 'HH', mediaKey: 'K', thumbnailDirectPath: '/d', thumbnailWidth: 300, thumbnailHeight: 200 });
        t.check('fetched image keeps WhatsApp\u2019s own upload keys', fr2.thumb === 'QQ' && fr2.hq === 'HH' && fr2.keys.mediaKey === 'K' && fr2.custom === false && fn.cardImageFromRaw({}) === null, fr2);
        var md = fn.buildCardMessage(m2, 'See https://other.example/z');
        t.check('text is yours: link not added unless asked; raw message = chat / url, card fields only', md.text === 'See https://other.example/z' && md.raw.body === md.text && md.raw.type === 'chat' && md.raw.subtype === 'url' && md.raw.matchedText === 'https://go.example.net/x' && md.raw.canonicalUrl === 'https://any.domain.you.like' && Object.keys(md.raw).every(function (k) { return md.raw[k] !== undefined; }), md.raw);
        var e2 = ''; try { fn.buildCardMessage(m1, '', false); } catch (e) { e2 = e.message; }
        t.check('message: empty text without the link refused', /message is empty/.test(e2), e2);
        var cv = document.createElement('canvas'); cv.width = 300; cv.height = 150; cv.getContext('2d').fillRect(0, 0, 300, 150);
        var imgP = new Promise(function (res) { cv.toBlob(res, 'image/png'); }).then(fn.cardImageFromBlob).then(function (im) {
          return new Promise(function (res) { var i = new Image(); i.onload = function () { res({ im: im, tw: i.naturalWidth, th: i.naturalHeight }); }; i.onerror = function () { res({ im: im }); }; i.src = 'data:image/jpeg;base64,' + im.thumb; });
        });
        // 3. button placement (live bar if a chat is open, else a fixture)
        var live = !!document.querySelector('#main footer div[contenteditable="true"]'), fx = null;
        if (!live) {
          fx = document.createElement('div'); fx.id = 'main'; fx.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:62px;opacity:.01';
          fx.innerHTML = '<footer><div style="display:flex;align-items:center;padding:10px"><div><button aria-label="Attach" style="width:40px;height:40px"><span data-icon="plus"></span></button></div>' +
            '<div class="pill" style="flex:1"><div><div contenteditable="true" role="textbox" data-tab="10" style="min-height:20px"></div></div></div>' +
            '<div class="m"><button aria-label="Voice message" style="width:40px;height:40px"><span data-icon="ptt"></span></button></div></div></footer>';
          document.body.appendChild(fx);
        }
        fn.decorate();
        var p = fn.composerParts(), cb = kit.prefs.chatButtons || {}, cardB = document.querySelector('[data-was-card]'), styB = document.querySelector('[data-was-sty]');
        if (cb.card === false) t.note('link-card button switched off in Settings; placement skipped');
        else {
          t.check('link card right after the message box' + (cb.styled === false ? '' : ', directly left of Stylized text') + (live ? ' \u2014 your real bar' : ''), !!p && !!cardB && cardB.previousElementSibling === p.inputCell && (cb.styled === false || cardB.nextElementSibling === styB));
          var r = cardB.getBoundingClientRect(), hits = [].filter.call(p.foot.querySelectorAll('button, [role="button"], [data-icon]'), function (x) { if (x === cardB || cardB.contains(x)) return false; var c = x.getBoundingClientRect(); return c.width && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom; });
          t.check('link card overlaps no other icon', hits.length === 0, hits.map(function (x) { return x.getAttribute('aria-label') || x.getAttribute('data-icon'); }));
        }
        var w = fn.showLinkCard();
        var dlg = document.getElementById('wa-stealth-card');
        t.check('dialog: optional fetch, click destination, shown link, title, description, image; Send disabled while empty', !!dlg && ['#was-card-url', '#was-card-click', '#was-card-shown', '#was-card-title-in', '#was-card-desc-in', '#was-card-file', '#was-card-imgurl'].every(function (q) { return !!dlg.querySelector(q); }) && dlg.querySelector('#was-card-send').disabled === true);
        if (w && w.__close) w.__close();
        if (fx) fx.remove();
        return fr.then(function (msg) { t.check('fetch() to a preview server is refused locally', /blocked by WAS/.test(msg), msg); return imgP; }).then(function (r) {
          t.check('your image -> 140x140 JPEG thumbnail + larger JPEG (as wa-js makes them)', r.tw === 140 && r.th === 140 && r.im.w === 300 && r.im.h === 150 && r.im.custom === true && !!r.im.hq, { tw: r.tw, th: r.th, w: r.im.w, h: r.im.h });
        });
      } },

      // ---------------------------------------------------------------- settings ----------------------------------------------------------------
      settings: { run: function (t) {
        kit.config = null;
        fn.showSettingsPanel();
        return t.waitFor(function () { return document.getElementById('wa-stealth-settings'); }, 2000).then(function () {
          var box = document.getElementById('wa-stealth-settings'), txt = box.textContent;
          t.check('sections: general, presence, global, kinds, settings file, chats, backup', ['General', 'Presence & last seen', 'Global defaults', 'Defaults by chat kind', 'Settings file', 'Single chats & status contacts', 'Backup & reset'].every(function (s) { return txt.indexOf(s) > -1; }));
          var labels = t.qa('label', box).map(function (l) { return l.textContent; });
          t.check('General shows stealth, badge, debug, export option', ['Stealth on', 'Show the', 'Debug mode', 'HTML exports: embed'].every(function (k) { return labels.some(function (l) { return l.indexOf(k) > -1; }); }), labels.slice(0, 8));
          t.check('General shows in-chat buttons (3) and the play guard', /In-chat buttons/.test(txt) && ['Listen (voice notes)', 'View / Download (media)', 'History (edited / deleted)'].every(function (k) { return txt.indexOf(k) > -1; }) && /Ask before WhatsApp/.test(txt));
          t.check('General shows history filters and snippets', /History filters: Show:/.test(txt) && /Debug JS snippets:/.test(txt));
          t.check('General shows the stylized-text and link-card button switches', /Stylized text \(message bar, left of the mic\)/.test(txt) && /Link card \(message bar, left of Stylized text\)/.test(txt));
          t.check('General shows the receipts button switch and media capture', /\u2713 Receipts \(mark read \/ played\)/.test(txt) && /Media capture/.test(txt) && /Rescue media of deleted messages/.test(txt) && /Receipt filter:/.test(txt));
          var msel = t.qa('select', box).filter(function (s) { return [].some.call(s.options, function (o) { return o.value === 'all'; }); })[0];
          t.set(msel, 'all'); t.check('media capture choice saved', kit.prefs.autoMedia === 'all');
          t.check('Global defaults no longer offers hide-delivered', !/Hide delivered receipts/.test(txt));
          var stealth = t.qa('input[type=checkbox]', box).filter(function (c) { return /Stealth on/.test(c.parentElement.textContent); })[0];
          t.check('stealth checkbox reflects live state', stealth && stealth.checked === kit.state.on);
          var emb = t.qa('input[type=checkbox]', box).filter(function (c) { return /HTML exports: embed/.test(c.parentElement.textContent); })[0];
          emb.click(); t.check('export option toggles and is saved', kit.prefs.exportEmbed === false);
          t.check('Advanced section with 4 tunables', /Advanced/.test(txt) && ['Log lines kept', 'Run retention / size rules every', 'Retries to find', 'Run autorun snippets after'].every(function (k) { return txt.indexOf(k) > -1; }));
          t.check('Reset window positions button', t.qa('button', box).some(function (b) { return b.textContent === 'Reset window positions'; }));
          var logInp = t.qa('label', box).filter(function (l) { return /Log lines kept/.test(l.textContent); })[0].querySelector('input');
          t.set(logInp, '120');
          t.check('Export / Import settings buttons', t.qa('button', box).some(function (b) { return b.textContent === 'Export settings'; }) && t.qa('button', box).some(function (b) { return b.textContent === 'Import settings'; }));
          t.check('presence explains reciprocity and the phone caveat', /Nobody/.test(txt) && /Same as last seen/.test(txt) && /phone app still updates it/.test(txt));
          var ghost = t.qa('input[type=checkbox]', box).filter(function (c) { return /Ghost mode/.test(c.parentElement.textContent); })[0];
          t.check('ghost checkbox reflects config', ghost && ghost.checked === (kit.config.presence.ghost !== false));
          var cards = t.qa('b', box).filter(function (b) { return b.textContent === 'Status'; });
          cards[0].parentElement.click();
          var card = cards[0].parentElement.parentElement, sels = card.querySelectorAll('select');
          t.set(sels[1], 'on'); t.set(sels[0], 'on');
          return t.sleep(300).then(function () {
            t.check('advanced edit applies live (sandboxed)', kit.prefs.logMax === 120 && kit.tunables.LOG_MAX === 120, { prefs: kit.prefs.logMax, live: kit.tunables.LOG_MAX });
          t.check('kind editor writes status rules', kit.config.kinds.status.ignored === true && kit.config.kinds.status.disabled === true, kit.config.kinds.status);
            t.check('kind card summary updates', /record nothing/.test(cards[0].nextElementSibling.textContent));
            var sel = t.qa('select', box).filter(function (s) { return [].some.call(s.options, function (o) { return o.value === 'status'; }); })[0];
            t.set(sel, 'status'); var inp = sel.nextElementSibling; inp.value = '+1 000-000-0003'; inp.nextElementSibling.click();
            return t.sleep(400);
          });
        }).then(function () {
          t.check('add status-contact rule from Settings', !!kit.config.overrides['status:' + J.c], Object.keys(kit.config.overrides));
          t.esc(); return t.sleep(150);
        }).then(function () {
          t.check('Escape closes Settings', !document.getElementById('wa-stealth-settings'));
          return fn.showChatOverride('status:' + J.a);
        }).then(function () {
          var o = document.getElementById('wa-stealth-chatovr');
          t.check('status-contact rules popup', o && /^WAS rules \u2014 Status \u00b7 /.test(o.querySelector('b').textContent), o && o.querySelector('b').textContent);
          var link = t.qa('button', o).filter(function (b) { return /Rules for all statuses/.test(b.textContent); })[0];
          t.check('popup links to all-statuses rules', !!link);
          link.click(); return t.sleep(300);
        }).then(function () {
          var k = document.getElementById('wa-stealth-kindovr');
          t.check('all-statuses rules popup', k && k.querySelector('b').textContent === 'WAS rules \u2014 All statuses');
          t.esc(); return t.sleep(100);
        }).then(function () {
          fn.showStatusPanel(); return t.sleep(400);
        }).then(function () {
          var sp = document.getElementById('wa-stealth-status');
          t.check('Statuses panel has "Rules for all statuses"', sp && !!sp.querySelector('#was-st-rules'));
          t.esc(); kit.config = null;
        });
      } }
    };
    return SUITES.map(function (s) { var x = suites[s[0]]; return { id: s[0], name: s[1], live: !!x.live, run: x.run }; });
  }
  window.__wasTestBundle = { version: BUNDLE_VERSION, minWas: '6.21.0', suiteNames: SUITES, create: create };
})();
