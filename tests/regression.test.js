/* =========================================================
   TCP Cricket — Automated Regression Test Suite
   Run: node --test tests/regression.test.js
   Zero external dependencies (uses Node built-in test runner & vm)
   ========================================================= */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function makeFakeElement(tag = 'div') {
  const classes = new Set();
  const children = [];
  const attrs = {};
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    innerHTML: '',
    value: '',
    title: '',
    href: '',
    disabled: false,
    dataset: {},
    style: { display: '', width: '' },
    children,
    childNodes: [],
    parentElement: null,
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return force;
      },
      contains: (c) => classes.has(c)
    },
    setAttribute: (k, v) => { attrs[k] = String(v); if (k === 'id') el.id = String(v); },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    appendChild: (child) => { child.parentElement = el; children.push(child); return child; },
    prepend: (child) => { child.parentElement = el; children.unshift(child); return child; },
    insertBefore: (child) => { child.parentElement = el; children.unshift(child); return child; },
    insertAdjacentElement: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    addEventListener: () => {},
    remove: () => {},
    click: () => {}
  };
  return el;
}

function createDomSandbox(extraGlobals = {}) {
  const elementsById = new Map();
  const storage = new Map();
  const body = makeFakeElement('body');
  const head = makeFakeElement('head');
  const listeners = {};

  const doc = {
    head,
    body,
    visibilityState: 'visible',
    createElement: (tag) => makeFakeElement(tag),
    getElementById: (id) => {
      if (!elementsById.has(id)) {
        const el = makeFakeElement();
        el.id = id;
        elementsById.set(id, el);
      }
      return elementsById.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    }
  };

  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  };

  const win = {
    document: doc,
    localStorage,
    location: { protocol: 'http:', hostname: 'localhost', href: 'http://localhost:8080/', reload: () => {} },
    navigator: {},
    addEventListener: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
    scrollTo: () => {},
    open: () => {},
    alert: () => {},
    confirm: () => true,
    matchMedia: () => ({ matches: false }),
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
    Blob: class FakeBlob { constructor(parts) { this.parts = parts; } },
    Event: class FakeEvent { constructor(t) { this.type = t; } },
    FormData: class FakeFormData {},
    FileReader: class FakeFileReader {},
    console
  };
  Object.assign(win, extraGlobals);
  win.window = win;
  win.self = win;
  return { win, doc, storage, listeners, elementsById };
}

function loadStatsApi() {
  const { win } = createDomSandbox();
  vm.runInNewContext(loadFile('stats.js'), win, { filename: 'stats.js' });
  return win.__TCP_STATS_API__;
}

function loadIndexEngine() {
  const html = loadFile('index.html');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scriptMatches.length >= 1, 'index.html must contain main inline script');
  const mainScript = scriptMatches[0][1];

  // Expose internal engine functions inside the IIFE for direct verification
  const instrumented = mainScript.replace(
    'initFirebaseAsync();',
    `window.__TEST_ENGINE__ = {
      state, fb, syncMeta,
      hasRealAdminRights, isAdmin, normalizeMatch,
      createInnings, createNewMatch, createSuperOverMatch,
      scoreBall, undoLastBall, computeResult,
      fmtOvers, calcRR, calcSR,
      writeSplitMatchesToCloud, mergeSplitMatchesFromCloud,
      flushStateToCloud, applyRemoteState, saveAdminsCloud,
      markMatchDirty, dirtyMatchIds, closeTopMostOverlay,
      setRender: (fn) => { render = fn; }
    };
    initFirebaseAsync();`
  );
  const { win, storage, elementsById } = createDomSandbox();
  vm.runInNewContext(instrumented, win, { filename: 'index.html' });
  // Silence render DOM rewriting during pure engine tests
  win.__TEST_ENGINE__.setRender(() => {});
  return { eng: win.__TEST_ENGINE__, win, storage, elementsById };
}

/* ==================== 1. SYNTAX & STATIC CHECKS ==================== */
test('All JS files and inline scripts parse cleanly with valid JS syntax', () => {
  const jsFiles = ['stats.js', 'roles.js', 'players-roles.js', 'sync-guard.js', 'batter-fix.js', 'toss.js', 'team-picker.js', 'sw.js'];
  for (const f of jsFiles) {
    assert.doesNotThrow(() => new vm.Script(loadFile(f), { filename: f }), `${f} has syntax error`);
  }
  const html = loadFile('index.html');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 2, 'Expected main + loader inline scripts in index.html');
  scripts.forEach((m, i) => {
    assert.doesNotThrow(() => new vm.Script(m[1], { filename: `index.html#script${i}` }), `index.html script #${i} has syntax error`);
  });
});

test('manifest.json is valid JSON and all referenced icons & SW files exist', () => {
  const manifest = JSON.parse(loadFile('manifest.json'));
  assert.ok(manifest.icons.length >= 3, 'Expected PNG + maskable + SVG icons');
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), `Missing icon file: ${icon.src}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'sw.js')), 'Missing sw.js');
  assert.ok(fs.existsSync(path.join(ROOT, 'firestore.rules')), 'Missing firestore.rules');
  assert.ok(fs.existsSync(path.join(ROOT, 'README.md')), 'Missing README.md');
});

test('index.html loader version matches sw.js cache version', () => {
  const html = loadFile('index.html');
  const sw = loadFile('sw.js');
  const hv = html.match(/var v = '([^']+)'/);
  const sv = sw.match(/const CACHE_NAME = 'tcp-cricket-shell-v([^']+)'/);
  assert.ok(hv && sv, 'Could not extract version strings');
  assert.equal(hv[1], sv[1], 'index.html JS version and sw.js CACHE_NAME should stay in sync');
});

/* ==================== 2. CRICKET ENGINE REGRESSION TESTS ==================== */
test('No-ball increments striker.balls faced (ICC law) and sets Free Hit', () => {
  const { eng } = loadIndexEngine();
  const m = eng.createNewMatch({
    teamA: 'A', teamB: 'B',
    playersA: ['S1', 'S2', 'S3'], playersB: ['B1', 'B2'],
    oversLimit: 5, wicketsLimit: 2, tossWinner: 'A', tossDecision: 'bat',
    striker: 'S1', nonStriker: 'S2', bowler: 'B1'
  });
  eng.state.matches = [m];
  eng.state.activeMatchId = m.id;

  eng.scoreBall('nb', 4);
  const inn = m.innings[0];
  assert.equal(inn.runs, 5);
  assert.equal(inn.balls, 0, 'No-ball must not count as legal ball');
  assert.equal(inn.batters[0].runs, 4);
  assert.equal(inn.batters[0].balls, 1, 'No-ball MUST count as ball faced by batter');
  assert.equal(inn.batters[0].fours, 1);
  assert.equal(inn.freeHit, true, 'No-ball must set freeHit = true');

  // Wide preserves Free Hit
  eng.scoreBall('wd', 0);
  assert.equal(inn.freeHit, true, 'Wide must preserve Free Hit');
  assert.equal(inn.runs, 6);

  // Bowler wicket on Free Hit is blocked without corrupting state
  eng.scoreBall('wicket', 0, { kind: 'Bowled', deliveryType: 'legal', outRole: 'striker', newBatter: 'S3' });
  assert.equal(inn.wickets, 0, 'Bowled must be blocked on Free Hit');
  assert.equal(inn.freeHit, true, 'Blocked Free Hit wicket must preserve Free Hit');

  // Run Out on Free Hit IS allowed and clears Free Hit
  eng.scoreBall('wicket', 1, { kind: 'Run Out', deliveryType: 'legal', outRole: 'striker', newBatter: 'S3', crossed: true });
  assert.equal(inn.wickets, 1);
  assert.equal(inn.bowlers[0].wickets, 0, 'Run Out does not credit bowler');
  assert.equal(inn.freeHit, false, 'Legal ball clears Free Hit');
});

test('Byes and Leg-Byes do NOT deny a bowler a maiden over', () => {
  const { eng } = loadIndexEngine();
  const m = eng.createNewMatch({
    teamA: 'A', teamB: 'B',
    playersA: ['S1', 'S2', 'S3'], playersB: ['B1', 'B2'],
    oversLimit: 5, wicketsLimit: 2, tossWinner: 'A', tossDecision: 'bat',
    striker: 'S1', nonStriker: 'S2', bowler: 'B1'
  });
  eng.state.matches = [m];
  eng.state.activeMatchId = m.id;

  eng.scoreBall('run', 0);
  eng.scoreBall('b', 4);
  eng.scoreBall('lb', 2);
  eng.scoreBall('run', 0);
  eng.scoreBall('run', 0);
  eng.scoreBall('run', 0);

  const inn = m.innings[0];
  assert.equal(inn.runs, 6);
  assert.equal(inn.extras.b, 4);
  assert.equal(inn.extras.lb, 2);
  assert.equal(inn.bowlers[0].maidens, 1, 'Over with only dots, byes, and leg-byes MUST be a maiden');
  assert.equal(inn.oversLog[0].runs, 6, 'Team over total still records 6 runs');
});

test('Wicket off Wide/No-Ball logs accurate FOW overs and bowler wicket rules', () => {
  const { eng } = loadIndexEngine();
  const m = eng.createNewMatch({
    teamA: 'A', teamB: 'B',
    playersA: ['S1', 'S2', 'S3', 'S4'], playersB: ['B1', 'B2'],
    oversLimit: 5, wicketsLimit: 3, tossWinner: 'A', tossDecision: 'bat',
    striker: 'S1', nonStriker: 'S2', bowler: 'B1'
  });
  eng.state.matches = [m];
  eng.state.activeMatchId = m.id;

  // Stumping off a Wide: legal = false, bowler gets wicket, FOW at 0.0
  eng.scoreBall('wicket', 0, { kind: 'Stumped', deliveryType: 'wd', outRole: 'striker', dismissalText: 'st WK b B1', newBatter: 'S3' });
  const inn = m.innings[0];
  assert.equal(inn.balls, 0, 'Stumping on wide is not a legal ball');
  assert.equal(inn.wickets, 1);
  assert.equal(inn.bowlers[0].wickets, 1);
  assert.equal(inn.extras.wd, 1);
  assert.ok(inn.fow[0].includes('(0.0,'), `Expected FOW at 0.0, got ${inn.fow[0]}`);

  // Retired Out increments wickets without crediting bowler
  eng.scoreBall('wicket', 0, { kind: 'Retired Out', outRole: 'nonstriker', newBatter: 'S4' });
  assert.equal(inn.wickets, 2);
  assert.equal(inn.bowlers[0].wickets, 1, 'Retired Out does not credit bowler');
  assert.equal(inn.batters.find(b => b.name === 'S2').retiredOut, true);
  assert.equal(inn.batters.find(b => b.name === 'S2').retiredHurt, false);
});

test('Cross-innings undo returns to 1st innings and clears stale target', () => {
  const { eng } = loadIndexEngine();
  const m = eng.createNewMatch({
    teamA: 'A', teamB: 'B',
    playersA: ['S1', 'S2'], playersB: ['B1', 'B2'],
    oversLimit: 1, wicketsLimit: 1, tossWinner: 'A', tossDecision: 'bat',
    striker: 'S1', nonStriker: 'S2', bowler: 'B1'
  });
  eng.state.matches = [m];
  eng.state.activeMatchId = m.id;

  eng.scoreBall('run', 6);
  eng.scoreBall('wicket', 0, { kind: 'Bowled', deliveryType: 'legal', outRole: 'striker' });
  assert.equal(m.status, 'break');
  assert.equal(m.target, 7);

  // Simulate moving into 2nd innings with 0 balls bowled
  m.currentInnings = 1;
  m.status = 'live';

  eng.undoLastBall();
  assert.equal(m.currentInnings, 0, 'Undo with 0 balls in 2nd inn should return to 1st inn');
  assert.equal(m.target, null, 'Stale target must be cleared');
  assert.equal(m.innings[0].wickets, 0);
  assert.equal(m.status, 'live');
});

test('createSuperOverMatch creates a 1-over, 2-wicket linked match with ICC batting order', () => {
  const { eng } = loadIndexEngine();
  const parent = eng.createNewMatch({
    teamA: 'TCP Strikers', teamB: 'TCP Warriors',
    playersA: ['A1', 'A2', 'A3'], playersB: ['B1', 'B2', 'B3'],
    oversLimit: 2, wicketsLimit: 2, tossWinner: 'A', tossDecision: 'bat',
    striker: 'A1', nonStriker: 'A2', bowler: 'B1'
  });
  parent.status = 'completed';
  parent.result = 'Match Tied';

  const so = eng.createSuperOverMatch(parent);
  assert.equal(so.oversLimit, 1);
  assert.equal(so.wicketsLimit, 2);
  assert.equal(so.isSuperOver, true);
  assert.equal(so.parentMatchId, parent.id);
  assert.equal(so.innings[0].battingTeam, 'TCP Warriors', 'Team that batted 2nd must bat 1st in Super Over');
});

test('Last Batter Stands allows final remaining batter to continue solo', () => {
  const { eng } = loadIndexEngine();
  const m = eng.createNewMatch({
    teamA: 'A', teamB: 'B',
    playersA: ['P1', 'P2'], playersB: ['B1', 'B2'],
    oversLimit: 2, wicketsLimit: 1, lastBatterStands: true,
    tossWinner: 'A', tossDecision: 'bat',
    striker: 'P1', nonStriker: 'P2', bowler: 'B1'
  });
  eng.state.matches = [m];
  eng.state.activeMatchId = m.id;
  assert.equal(m.wicketsLimit, 2, 'Last Batter Stands bumps wicketsLimit to squad size');

  eng.scoreBall('wicket', 0, { kind: 'Bowled', deliveryType: 'legal', outRole: 'striker', newBatter: '' });
  assert.equal(m.status, 'live', 'Match must stay live with 1 solo batter remaining');
  assert.equal(m.innings[0].strikerIdx, m.innings[0].nonStrikerIdx, 'Surviving batter keeps strike solo');
});

/* ==================== 3. VIEWER SECURITY, LOCK & SPLIT SYNC ==================== */
test('Disconnected cloud viewer NEVER escalates to local admin rights', () => {
  const { eng } = loadIndexEngine();
  eng.fb.enabled = true;
  eng.state.mode = 'cloud';
  eng.state.user = null;
  assert.equal(eng.hasRealAdminRights(), false);
  // Even if something erroneously set mode = 'local' while fb.enabled is true:
  eng.state.mode = 'local';
  assert.equal(eng.hasRealAdminRights(), false, 'fb.enabled=true must block unauthenticated local admin escalation');
});

test('scoreBall and undoLastBall refuse mutations when locked by another device', () => {
  const { eng, win } = loadIndexEngine();
  const m = eng.createNewMatch({
    teamA: 'A', teamB: 'B',
    playersA: ['P1', 'P2'], playersB: ['B1', 'B2'],
    oversLimit: 5, wicketsLimit: 1, tossWinner: 'A', tossDecision: 'bat',
    striker: 'P1', nonStriker: 'P2', bowler: 'B1'
  });
  eng.state.matches = [m];
  eng.state.activeMatchId = m.id;
  win.TCPSyncGuard = { isLockedByOther: () => true };

  eng.scoreBall('run', 4);
  assert.equal(m.innings[0].runs, 0, 'scoreBall must not mutate state while locked by another device');

  win.TCPSyncGuard = { isLockedByOther: () => false };
  eng.scoreBall('run', 4);
  assert.equal(m.innings[0].runs, 4);

  win.TCPSyncGuard = { isLockedByOther: () => true };
  eng.undoLastBall();
  assert.equal(m.innings[0].runs, 4, 'undoLastBall must not mutate state while locked by another device');
});

test('writeSplitMatchesToCloud writes active match doc and mergeSplitMatchesFromCloud merges newer subcollection docs', async () => {
  const { eng } = loadIndexEngine();
  const store = new Map();
  eng.fb.db = {
    collection: (c) => ({
      doc: (d) => ({
        collection: (sc) => ({
          doc: (id) => ({
            set: async (val) => { store.set(`${c}/${d}/${sc}/${id}`, val); }
          }),
          get: async () => ({
            forEach: (cb) => {
              for (const [k, v] of store.entries()) {
                if (k.startsWith(`${c}/${d}/${sc}/`)) cb({ data: () => v });
              }
            }
          })
        })
      })
    })
  };

  const m1 = eng.createNewMatch({ teamA: 'A', teamB: 'B', playersA: ['P1', 'P2'], playersB: ['B1', 'B2'], tossWinner: 'A', tossDecision: 'bat', striker: 'P1', nonStriker: 'P2', bowler: 'B1' });
  m1.updatedAt = 2000;
  const m2 = eng.createNewMatch({ teamA: 'C', teamB: 'D', playersA: ['P3', 'P4'], playersB: ['B3', 'B4'], tossWinner: 'A', tossDecision: 'bat', striker: 'P3', nonStriker: 'P4', bowler: 'B3' });
  m2.updatedAt = 1000;
  await eng.writeSplitMatchesToCloud([m1, m2], m1.id);
  assert.equal(store.size, 1, 'Only active/dirty match should be written to subcollection');
  assert.ok(store.has(`tcp_cricket/state/matches/${m1.id}`));

  const merged = await eng.mergeSplitMatchesFromCloud({
    storageMode: 'split',
    matchIds: [m1.id, m2.id],
    matches: [{ ...m1, updatedAt: 1000 }, m2]
  });
  const gotM1 = merged.find(x => x.id === m1.id);
  assert.equal(gotM1.updatedAt, 2000, 'Newer subcollection match doc must win over stale embedded doc');
});

/* ==================== 4. STATS.JS REGRESSION TESTS ==================== */
test('stats.js handles numeric epoch dates, retired out vs hurt, split run-outs, 100s/5Ws/ducks, aliases, and H2H', () => {
  const api = loadStatsApi();
  const epoch = new Date(2026, 11, 20).getTime();
  assert.equal(api.parseMatchTimestamp({ createdAt: epoch }), epoch);
  assert.equal(api.formatMatchDate({ createdAt: epoch }), '2026-12-20');

  assert.equal(api.isBatterOut({ dismissal: 'retired hurt', out: true, retiredHurt: true }), false);
  assert.equal(api.isBatterOut({ dismissal: 'retired out', out: true }), true);

  const credits = api.extractFieldingCredits('run out (Arjun / Vikram)', '');
  assert.deepEqual(JSON.parse(JSON.stringify(credits)), [
    { name: 'Arjun', type: 'runout' },
    { name: 'Vikram', type: 'runout' }
  ]);

  const matches = [
    {
      id: 'm1',
      status: 'completed',
      result: 'Alpha won by 20 runs',
      date: '2026-12-10',
      teamA: 'Alpha', teamB: 'Beta',
      innings: [
        {
          battingTeam: 'Alpha',
          batters: [
            { name: 'Rahul K', runs: 105, balls: 55, fours: 10, sixes: 6, out: false },
            { name: 'Zero', runs: 0, balls: 2, fours: 0, sixes: 0, out: true, dismissal: 'c Arjun b B1' }
          ],
          bowlers: [{ name: 'B1', balls: 24, maidens: 1, runs: 20, wickets: 5 }]
        },
        {
          battingTeam: 'Beta',
          batters: [{ name: 'X1', runs: 50, balls: 30, fours: 4, sixes: 2, out: true, dismissal: 'st WK b Rahul' }],
          bowlers: []
        }
      ]
    }
  ];

  const stats = api.computeStats(matches, { aliases: { 'rahul k': 'Rahul' } });
  const rahul = stats.players.find(p => p.name === 'Rahul');
  assert.ok(rahul, 'Alias Rahul K should merge into Rahul');
  assert.equal(rahul.runs, 105);
  assert.equal(rahul.hundreds, 1);
  const zero = stats.players.find(p => p.name === 'Zero');
  assert.equal(zero.ducks, 1);
  const b1 = stats.players.find(p => p.name === 'B1');
  assert.equal(b1.fiveW, 1);
  const wk = stats.players.find(p => p.name === 'WK');
  assert.equal(wk.stumpings, 1);
  const arjun = stats.players.find(p => p.name === 'Arjun');
  assert.equal(arjun.catches, 1);

  assert.equal(stats.teams[0].name, 'Alpha');
  assert.equal(stats.teams[0].won, 1);
  assert.equal(stats.h2h[0].w1, 1);
});

/* ==================== 5. SYNC-GUARD CLOCK & LOCK TESTS ==================== */
test('sync-guard expires locks accurately using server-adjusted timestamp', () => {
  const { win } = createDomSandbox({
    firebase: { apps: [], firestore: { FieldValue: { serverTimestamp: () => 'SERVER_TS' } } }
  });
  vm.runInNewContext(loadFile('sync-guard.js'), win, { filename: 'sync-guard.js' });
  const sg = win.TCPSyncGuard;
  const now = 1_700_000_000_000;
  const activeLock = {
    deviceId: 'other_dev',
    released: false,
    serverUpdatedAt: { toMillis: () => now - 5 * 60 * 1000 }
  };
  const expiredLock = {
    deviceId: 'other_dev',
    released: false,
    serverUpdatedAt: { toMillis: () => now - 11 * 60 * 1000 }
  };
  assert.equal(sg.isDataLockedByOther(activeLock, now), true);
  assert.equal(sg.isDataLockedByOther(expiredLock, now), false);
});

test('roles.js does NOT show Claim Super Admin banner on Firestore listener error', () => {
  let onErr = null;
  const mockDb = {
    collection: () => ({
      doc: () => ({
        onSnapshot: (_ok, err) => { onErr = err; return () => {}; },
        get: async () => ({ exists: false })
      })
    })
  };
  let onRenderCount = 0;
  const { win, doc } = createDomSandbox();
  win.__TCP_SYNC_BRIDGE__ = {
    getInfo: () => ({ mode: 'cloud', enabled: false, isAdminUI: true, isAdmin: true, user: { email: 'a@b.com' }, db: mockDb }),
    onRender: () => { onRenderCount++; },
    registerOverlay: () => {},
    toast: () => {}
  };
  vm.runInNewContext(loadFile('roles.js'), win, { filename: 'roles.js' });
  assert.equal(onRenderCount, 1, 'roles.js must register onRender exactly once');
  assert.equal(typeof onErr, 'function');
  onErr(new Error('offline'));
  const banner = doc.body.children.find(c => c.id === 'tcpr-banner');
  assert.ok(banner, 'tcpr-banner should be mounted');
  assert.equal(banner.classList.contains('show'), false, 'Claim banner must stay hidden on listener error');
});

test('players-roles.js removes stale badges when roleMap becomes empty', () => {
  let removed = false;
  const staleBadge = { remove: () => { removed = true; } };
  const mainEl = makeFakeElement('main');
  mainEl.id = 'app-main';
  mainEl.querySelectorAll = (sel) => (sel === '.tcppr-badge' ? [staleBadge] : []);

  const { win, elementsById } = createDomSandbox();
  elementsById.set('app-main', mainEl);
  win.__TCP_SYNC_BRIDGE__ = {
    getInfo: () => ({ mode: 'local', enabled: false, isAdminUI: true, db: null }),
    onRender: () => {},
    registerOverlay: () => {},
    getTeams: () => [],
    getMatches: () => []
  };
  vm.runInNewContext(loadFile('players-roles.js'), win, { filename: 'players-roles.js' });
  assert.equal(removed, true, 'Stale .tcppr-badge elements must be cleared even when roleMap is empty');
});
