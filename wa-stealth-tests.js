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
  var BUNDLE_VERSION = '1.2.0';
  var SUITES = [
    ['live', 'Live: hooks & loader'], ['rules', 'Rules engine'], ['migration', 'Legacy migration'], ['capture', 'Capture'],
    ['panel', 'History panel & list'], ['exports', 'Exports'], ['io', 'Imports / exports'], ['prune', 'Pruning'], ['settings', 'Settings & status UI']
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
        return fn.checkLastSeen(J.grp).then(function () { t.check('lastSeen rejects groups', false); }, function (e) { t.check('lastSeen rejects groups', /1:1/.test(e.message), e.message); });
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

      // ---------------------------------------------------------------- settings ----------------------------------------------------------------
      settings: { run: function (t) {
        kit.config = null;
        fn.showSettingsPanel();
        return t.waitFor(function () { return document.getElementById('wa-stealth-settings'); }, 2000).then(function () {
          var box = document.getElementById('wa-stealth-settings'), txt = box.textContent;
          t.check('sections: general, presence, global, kinds, settings file, chats, backup', ['General', 'Presence & last seen', 'Global defaults', 'Defaults by chat kind', 'Settings file', 'Single chats & status contacts', 'Backup & reset'].every(function (s) { return txt.indexOf(s) > -1; }));
          var labels = t.qa('label', box).map(function (l) { return l.textContent; });
          t.check('General shows stealth, badge, debug, export option', ['Stealth on', 'Show the', 'Debug mode', 'HTML exports: embed'].every(function (k) { return labels.some(function (l) { return l.indexOf(k) > -1; }); }), labels.slice(0, 8));
          t.check('General shows history filters and snippets', /History filters: Show:/.test(txt) && /Debug JS snippets:/.test(txt));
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
  window.__wasTestBundle = { version: BUNDLE_VERSION, minWas: '6.13.0', suiteNames: SUITES, create: create };
})();
