/* =========================================================
   TCP Cricket — Stats, Awards, H2H, Aliases & CSV Export (v3)
   ========================================================= */
(function () {
  if (window.__TCP_STATS_LOADED__) return;
  window.__TCP_STATS_LOADED__ = true;

  const ALIAS_KEY = 'tcp_player_aliases_v1';

  // --- 1. Inject Styles (Theme-aware CSS vars) ---
  const style = document.createElement('style');
  style.textContent = `
    #tcp-stats-overlay {
      position: fixed;
      inset: 0;
      z-index: 35;
      background: var(--bg);
      color: var(--text);
      display: none;
      flex-direction: column;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #tcp-stats-overlay.open { display: flex; }

    .tcps-header {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: calc(12px + env(safe-area-inset-top, 0px)) 14px 12px;
      background: var(--header-bg);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--border);
      gap: 8px;
    }
    .tcps-title { font-size: 16px; font-weight: 800; display: flex; align-items: center; gap: 7px; color: var(--text); }
    .tcps-actions { display: flex; gap: 6px; align-items: center; }
    .tcps-btn {
      background: var(--subtle);
      color: var(--text-sec);
      border: 1px solid var(--border-light);
      border-radius: 10px;
      padding: 6px 10px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .tcps-btn-green { background: var(--emerald-dark); border-color: var(--emerald); color: #ffffff; }
    .tcps-close {
      background: var(--subtle);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 10px;
      width: 34px;
      height: 34px;
      font-size: 16px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .tcps-toolbar {
      flex-shrink: 0;
      display: flex;
      gap: 7px;
      padding: 10px 14px;
      background: var(--card);
      border-bottom: 1px solid var(--border);
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
    }
    .tcps-toolbar::-webkit-scrollbar { display: none; }
    .tcps-tab {
      background: var(--subtle);
      color: var(--muted);
      border: 1px solid var(--border-light);
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
      cursor: pointer;
    }
    .tcps-tab.active {
      background: var(--emerald-dark);
      color: #ffffff;
      border-color: var(--emerald);
    }

    .tcps-filter-row {
      flex-shrink: 0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      padding: 9px 14px;
      background: var(--bg);
      font-size: 12px;
      color: var(--muted);
      gap: 8px;
    }
    .tcps-filter-controls { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
    .tcps-select {
      background: var(--card);
      color: var(--text);
      border: 1px solid var(--border-light);
      border-radius: 9px;
      padding: 5px 9px;
      font-size: 12px;
      font-weight: 700;
    }
    .tcps-toggle-chip {
      display: inline-flex; align-items: center; gap: 5px;
      background: var(--card); border: 1px solid var(--border-light);
      border-radius: 9px; padding: 5px 9px; font-size: 11.5px; font-weight: 700;
      color: var(--text-sec); cursor: pointer;
    }
    .tcps-toggle-chip.active {
      background: var(--emerald-bg); border-color: var(--emerald-border); color: var(--emerald-bright);
    }

    .tcps-body {
      flex: 1;
      overflow-y: auto;
      padding: 12px 14px calc(96px + env(safe-area-inset-bottom, 0px));
    }

    .tcps-caps {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .tcps-cap-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 11px 9px;
      text-align: center;
      cursor: pointer;
      box-shadow: var(--shadow-sm);
      color: var(--text);
      width: 100%;
    }
    .tcps-cap-card.orange { border-color: rgba(249,115,22,0.5); background: linear-gradient(180deg, rgba(249,115,22,0.14), var(--card)); }
    .tcps-cap-card.purple { border-color: rgba(168,85,247,0.5); background: linear-gradient(180deg, rgba(168,85,247,0.14), var(--card)); }
    .tcps-cap-card.gold   { border-color: var(--amber-border); background: linear-gradient(180deg, var(--amber-bg), var(--card)); }
    .tcps-cap-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.45px; font-weight: 800; }
    .tcps-cap-label-bat { color: #fb923c; }
    body.theme-light .tcps-cap-label-bat { color: #c2410c; }
    .tcps-cap-label-bowl { color: #c084fc; }
    body.theme-light .tcps-cap-label-bowl { color: #7e22ce; }
    .tcps-cap-label-mvp { color: var(--amber-bright); }
    .tcps-cap-name { font-size: 13px; font-weight: 800; color: var(--text); margin: 4px 0 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tcps-cap-val { font-size: 14px; font-weight: 900; color: var(--emerald-bright); font-variant-numeric: tabular-nums; }

    .tcps-table-wrap {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow-x: auto;
      box-shadow: var(--shadow-sm);
    }
    .tcps-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .tcps-table th {
      text-align: right;
      padding: 10px 8px;
      color: var(--muted);
      font-weight: 700;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
      text-transform: uppercase;
      font-size: 10.5px;
      letter-spacing: 0.04em;
    }
    .tcps-table th:first-child, .tcps-table td:first-child { text-align: left; padding-left: 12px; }
    .tcps-table td {
      text-align: right;
      padding: 10px 8px;
      color: var(--text);
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    .tcps-table tr:last-child td { border-bottom: none; }
    .tcps-player-link {
      background: none;
      border: none;
      padding: 0;
      color: var(--sky);
      font-weight: 700;
      font-size: inherit;
      cursor: pointer;
      text-decoration: none;
      text-align: left;
    }
    .tcps-rank {
      display: inline-block;
      width: 20px;
      color: var(--muted);
      font-weight: 700;
    }

    .tcps-award-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px;
      margin-bottom: 10px;
      box-shadow: var(--shadow-sm);
    }
    .tcps-award-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .tcps-award-match { font-size: 13px; font-weight: 700; color: var(--text); }
    .tcps-award-date { font-size: 11px; color: var(--muted); }
    .tcps-award-winner {
      margin-top: 8px;
      width: 100%;
      text-align: left;
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: var(--amber-bg);
      border: 1px solid var(--amber-border);
      border-radius: 10px;
      padding: 9px 11px;
      cursor: pointer;
      color: var(--text);
    }

    .tcps-profile-modal {
      position: fixed;
      inset: 0;
      z-index: 10005;
      background: rgba(2, 6, 23, 0.72);
      backdrop-filter: blur(4px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .tcps-profile-modal.open { display: flex; }
    .tcps-profile-box {
      width: 100%;
      max-width: 440px;
      max-height: 85dvh;
      max-height: 85vh;
      overflow-y: auto;
      background: var(--card);
      border: 1px solid var(--border-light);
      border-radius: 18px;
      padding: 16px;
      color: var(--text);
      box-shadow: var(--shadow-lg);
    }
    .tcps-stat-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin: 10px 0;
    }
    .tcps-stat-tile {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 9px 7px;
      text-align: center;
    }
    .tcps-stat-tile b { display: block; font-size: 14.5px; color: var(--text); font-variant-numeric: tabular-nums; }
    .tcps-stat-tile span { font-size: 9.5px; color: var(--muted); text-transform: uppercase; font-weight: 700; }
    .tcps-form-row {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 7px 9px; border-radius: 9px; background: var(--card-2); border: 1px solid var(--border);
      font-size: 11.5px; margin-bottom: 6px;
    }
    .tcps-alias-row {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 8px 10px; border-radius: 10px; background: var(--card-2); border: 1px solid var(--border);
      font-size: 12px; margin-bottom: 6px;
    }
    .tcps-inp {
      width: 100%; background: var(--input); border: 1px solid var(--border-light);
      border-radius: 9px; padding: 8px 10px; color: var(--text); font-size: 14px;
    }
    .tcps-empty {
      text-align: center;
      padding: 40px 16px;
      color: var(--muted);
      font-size: 14px;
    }
    .tcps-h2h-card {
      background: var(--card); border: 1px solid var(--border); border-radius: 14px;
      padding: 12px; margin-bottom: 10px; box-shadow: var(--shadow-sm);
    }
    .tcps-section-lbl {
      font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em;
      color: var(--muted); margin: 12px 0 6px;
    }
  `;
  document.head.appendChild(style);

  // --- 2. State & Helpers ---
  let activeTab = 'batting';
  let activeFilter = 'all';
  let includeLive = false;
  let cachedMatches = [];
  let aliasMap = {}; // { "alias_lowercase": "Canonical Name" }
  let renderHooked = false;

  try {
    aliasMap = JSON.parse(localStorage.getItem(ALIAS_KEY) || '{}') || {};
  } catch (_) { aliasMap = {}; }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getBridge() {
    return window.__TCP_SYNC_BRIDGE__ || null;
  }

  function notifyToast(msg, isErr) {
    const b = getBridge();
    if (b && typeof b.toast === 'function') b.toast(msg, Boolean(isErr));
  }

  function isAdminUI() {
    const b = getBridge();
    return Boolean(b && b.getInfo && b.getInfo().isAdminUI);
  }

  function parseMatchTimestamp(m) {
    const candidates = [m && m.date, m && m.createdAt, m && m.updatedAt];
    for (const raw of candidates) {
      if (raw == null || raw === '') continue;
      if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
      const s = String(raw).trim();
      if (/^\d{10,13}$/.test(s)) {
        const n = Number(s);
        return s.length === 10 ? n * 1000 : n;
      }
      const ym = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (ym) return new Date(Number(ym[1]), Number(ym[2]) - 1, Number(ym[3])).getTime();
      const t = Date.parse(s);
      if (Number.isFinite(t)) return t;
    }
    return 0;
  }

  function formatMatchDate(m) {
    const raw = m && m.date;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
    const ts = parseMatchTimestamp(m);
    if (!ts) return '';
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // --- 3. Smart Match Discovery ---
  function isMatchObject(obj) {
    if (!obj || typeof obj !== 'object') return false;
    return Array.isArray(obj.innings) && obj.innings.length > 0 && (obj.teamA || obj.team1 || obj.teams);
  }

  function extractMatchesFromAny(val, out, seen) {
    if (!val || typeof val !== 'object') return;
    if (Array.isArray(val)) {
      val.forEach(item => extractMatchesFromAny(item, out, seen));
      return;
    }
    if (isMatchObject(val)) {
      const id = val.id || JSON.stringify([val.teamA || val.team1, val.teamB || val.team2, val.date || val.createdAt, val.innings[0]?.runs]);
      if (!seen.has(id)) {
        seen.add(id);
        out.push(val);
      }
      return;
    }
    ['history', 'matches', 'savedMatches', 'currentMatch', 'activeMatch', 'match'].forEach(k => {
      if (val[k]) extractMatchesFromAny(val[k], out, seen);
    });
  }

  async function loadAliasesFromCloud() {
    const b = getBridge();
    const db = b && b.getInfo ? b.getInfo().db : null;
    if (!db) return;
    try {
      const snap = await db.collection('tcp_cricket').doc('player_aliases').get();
      if (snap.exists && snap.data().aliases) {
        aliasMap = snap.data().aliases;
        try { localStorage.setItem(ALIAS_KEY, JSON.stringify(aliasMap)); } catch (_) {}
      }
    } catch (_) {}
  }

  async function saveAliases(nextMap) {
    aliasMap = nextMap || {};
    try { localStorage.setItem(ALIAS_KEY, JSON.stringify(aliasMap)); } catch (_) {}
    const b = getBridge();
    const info = b && b.getInfo ? b.getInfo() : null;
    if (info && info.mode === 'cloud' && info.isAdmin && info.db) {
      try {
        await info.db.collection('tcp_cricket').doc('player_aliases').set({
          aliases: aliasMap,
          updatedAt: Date.now()
        });
      } catch (err) {
        notifyToast('Could not sync aliases: ' + (err.message || err), true);
      }
    }
  }

  async function loadAllMatches() {
    const out = [];
    const seen = new Set();

    const b = getBridge();
    if (b && typeof b.getMatches === 'function') {
      extractMatchesFromAny(b.getMatches(), out, seen);
    }

    if (!out.length) {
      try {
        const raw = localStorage.getItem('tcp_cricket_state_v3');
        if (raw) extractMatchesFromAny(JSON.parse(raw), out, seen);
      } catch (_) {}
    }

    if (!out.length) {
      try {
        const db = (b && b.getInfo && b.getInfo().db) || (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore ? firebase.firestore() : null);
        if (db) {
          const snap = await db.collection('tcp_cricket').doc('state').get();
          if (snap.exists) extractMatchesFromAny(snap.data(), out, seen);
        }
      } catch (_) {}
    }

    out.sort((a, b2) => parseMatchTimestamp(b2) - parseMatchTimestamp(a));
    cachedMatches = out;
    return out;
  }

  // --- 4. Flexible Cricket Stats Engine ---
  function normName(n) {
    return String(n || '').trim().replace(/\s+/g, ' ');
  }

  function resolveCanonicalName(rawName, aliases) {
    const clean = normName(rawName);
    if (!clean) return '';
    const map = aliases || aliasMap;
    const mapped = map[clean.toLowerCase()];
    return mapped ? normName(mapped) : clean;
  }

  function toArray(collection) {
    if (!collection) return [];
    if (Array.isArray(collection)) return collection;
    if (typeof collection === 'object') {
      return Object.entries(collection).map(([k, v]) =>
        typeof v === 'object' ? Object.assign({ name: v.name || k }, v) : { name: k }
      );
    }
    return [];
  }

  function parseOversToBalls(b) {
    if (typeof b.balls === 'number' && b.balls > 0) return b.balls;
    if (typeof b.legalBalls === 'number' && b.legalBalls > 0) return b.legalBalls;
    const ov = parseFloat(b.overs || b.o || 0);
    if (!ov) return 0;
    const whole = Math.floor(ov);
    const rem = Math.round((ov - whole) * 10);
    return whole * 6 + rem;
  }

  function ballsToOvers(balls) {
    return `${Math.floor(balls / 6)}.${balls % 6}`;
  }

  function extractFieldingCredits(dismissalText, explicitFielder) {
    const credits = [];
    const txt = String(dismissalText || '');
    if (explicitFielder) {
      String(explicitFielder).split(/\s*[\/,&]\s*/).forEach(part => {
        const clean = normName(part);
        if (clean) credits.push({ name: clean, type: /\bst\b/i.test(txt) ? 'stumping' : (/run\s*out/i.test(txt) ? 'runout' : 'catch') });
      });
      return credits;
    }
    let m = txt.match(/\bc\s+([A-Za-z0-9 ._-]+?)(?:\s+b\s+|$)/i);
    if (m && m[1] && !/^&\s*b$/i.test(m[1].trim())) {
      credits.push({ name: normName(m[1]), type: 'catch' });
      return credits;
    }
    m = txt.match(/\bst\s+([A-Za-z0-9 ._-]+?)(?:\s+b\s+|$)/i);
    if (m && m[1]) {
      credits.push({ name: normName(m[1]), type: 'stumping' });
      return credits;
    }
    m = txt.match(/run\s*out\s*\(([^)]+)\)/i);
    if (m && m[1]) {
      m[1].split(/\s*[\/,&]\s*/).forEach(part => {
        const clean = normName(part);
        if (clean) credits.push({ name: clean, type: 'runout' });
      });
    }
    return credits;
  }

  function isBatterOut(bt) {
    const howOut = String(bt.dismissal || bt.howOut || bt.status || '');
    const isRetiredOut = Boolean(bt.retiredOut || /retired\s*out/i.test(howOut));
    if (isRetiredOut) return true;
    const isRetiredHurt = Boolean(bt.retiredHurt || /retired\s*(hurt|\(not out\))/i.test(howOut));
    if (isRetiredHurt) return false;
    return Boolean(bt.out || bt.isOut || (howOut && !/not\s*out|batting/i.test(howOut)));
  }

  function detectMatchWinner(match) {
    if (!match || match.status !== 'completed') return null;
    const tA = normName(match.teamA?.name || match.teamA || match.team1 || 'Team A');
    const tB = normName(match.teamB?.name || match.teamB || match.team2 || 'Team B');
    const res = String(match.result || '');
    if (/tied/i.test(res)) return { winner: null, tie: true, nr: false, tA, tB };
    if (/no result|abandoned/i.test(res)) return { winner: null, tie: false, nr: true, tA, tB };
    const mWon = res.match(/^(.+?)\s+won\b/i);
    if (mWon) {
      const wName = normName(mWon[1]).toLowerCase();
      if (wName === tA.toLowerCase()) return { winner: tA, tie: false, nr: false, tA, tB };
      if (wName === tB.toLowerCase()) return { winner: tB, tie: false, nr: false, tA, tB };
    }
    return { winner: null, tie: false, nr: true, tA, tB };
  }

  function computeMatchMvp(match, aliases) {
    if (!match) return null;
    const mPts = {};
    const addPts = (rawName, pts, summary) => {
      const name = resolveCanonicalName(rawName, aliases);
      const key = name.toLowerCase();
      if (!key || key === 'unknown' || key === '-') return;
      if (!mPts[key]) mPts[key] = { name, pts: 0, parts: [] };
      mPts[key].pts += pts;
      if (summary) mPts[key].parts.push(summary);
    };

    (match.innings || []).forEach(inn => {
      toArray(inn.batters || inn.batsmen || inn.batting).forEach(bt => {
        const runs = Number(bt.runs ?? bt.r ?? 0);
        const balls = Number(bt.balls ?? bt.b ?? 0);
        const fours = Number(bt.fours ?? bt['4s'] ?? 0);
        const sixes = Number(bt.sixes ?? bt['6s'] ?? 0);
        const howOut = String(bt.dismissal || bt.howOut || bt.status || '');
        const isOut = isBatterOut(bt);
        if (balls === 0 && runs === 0 && !isOut) return;

        let batPts = runs + fours * 1 + sixes * 2;
        if (runs >= 100) batPts += 25;
        else if (runs >= 50) batPts += 15;
        else if (runs >= 30) batPts += 8;
        if (balls >= 10 && (runs / balls) * 100 >= 150) batPts += 6;
        addPts(bt.name, batPts, `${runs}${!isOut ? '*' : ''}(${balls})`);

        extractFieldingCredits(howOut, bt.fielder).forEach(fc => {
          addPts(fc.name, fc.type === 'runout' ? 8 : 10, fc.type === 'stumping' ? 'st' : (fc.type === 'runout' ? 'ro' : 'ct'));
        });
      });

      toArray(inn.bowlers || inn.bowling).forEach(bw => {
        const bBalls = parseOversToBalls(bw);
        const bRuns = Number(bw.runs ?? bw.r ?? 0);
        const wkts = Number(bw.wickets ?? bw.w ?? 0);
        const maidens = Number(bw.maidens ?? bw.m ?? 0);
        if (bBalls === 0 && wkts === 0 && bRuns === 0) return;

        let bowlPts = wkts * 22 + maidens * 6;
        if (wkts >= 5) bowlPts += 22;
        else if (wkts >= 3) bowlPts += 12;
        const econ = bBalls >= 6 ? (bRuns / (bBalls / 6)) : 99;
        if (econ <= 6) bowlPts += 8;
        else if (econ <= 8) bowlPts += 4;
        addPts(bw.name, bowlPts, `${wkts}/${bRuns}`);
      });
    });

    const ranked = Object.values(mPts).sort((a, b) => b.pts - a.pts);
    return ranked.length ? { name: ranked[0].name, pts: Math.round(ranked[0].pts), summary: ranked[0].parts.join(' & ') } : null;
  }

  function computeStats(matches, opts) {
    const aliases = (opts && opts.aliases) || aliasMap;
    const players = {};
    const matchAwards = [];
    const teamsMap = {};
    const h2hMap = {};

    const getP = (rawName) => {
      const name = resolveCanonicalName(rawName, aliases);
      if (!name || name === 'Unknown' || name === '-') return null;
      const key = name.toLowerCase();
      if (!players[key]) {
        players[key] = {
          name, matches: new Set(), innings: 0, notOuts: 0, runs: 0, balls: 0,
          fours: 0, sixes: 0, hs: 0, hsNotOut: false, ducks: 0, thirties: 0, fifties: 0, hundreds: 0,
          bowlInnings: 0, bowlBalls: 0, bowlRuns: 0, wickets: 0, maidens: 0,
          threeW: 0, fiveW: 0, bestW: -1, bestR: 999,
          catches: 0, stumpings: 0, runOuts: 0,
          mvps: 0, totalMvpPts: 0, recentForm: []
        };
      }
      return players[key];
    };

    const getT = (name) => {
      const key = name.toLowerCase();
      if (!teamsMap[key]) teamsMap[key] = { name, played: 0, won: 0, lost: 0, tied: 0, nr: 0 };
      return teamsMap[key];
    };

    matches.forEach((match, mIdx) => {
      const matchId = match.id || `m_${mIdx}`;
      const matchTitle = `${match.teamA?.name || match.teamA || match.team1 || 'Team A'} vs ${match.teamB?.name || match.teamB || match.team2 || 'Team B'}`;
      const matchDate = formatMatchDate(match);
      const perMatchBat = {};
      const perMatchBowl = {};

      (match.innings || []).forEach(inn => {
        toArray(inn.batters || inn.batsmen || inn.batting).forEach(bt => {
          const runs = Number(bt.runs ?? bt.r ?? 0);
          const balls = Number(bt.balls ?? bt.b ?? 0);
          const fours = Number(bt.fours ?? bt['4s'] ?? 0);
          const sixes = Number(bt.sixes ?? bt['6s'] ?? 0);
          const howOut = String(bt.dismissal || bt.howOut || bt.status || '');
          const isOut = isBatterOut(bt);

          if (balls === 0 && runs === 0 && !isOut) return;
          const p = getP(bt.name);
          if (!p) return;

          p.matches.add(matchId);
          p.innings += 1;
          if (!isOut) p.notOuts += 1;
          p.runs += runs;
          p.balls += balls;
          p.fours += fours;
          p.sixes += sixes;
          if (runs === 0 && isOut) p.ducks += 1;
          if (runs > p.hs || (runs === p.hs && !isOut && !p.hsNotOut)) {
            p.hs = runs;
            p.hsNotOut = !isOut;
          }
          if (runs >= 100) p.hundreds += 1;
          else if (runs >= 50) p.fifties += 1;
          else if (runs >= 30) p.thirties += 1;

          const pk = p.name.toLowerCase();
          perMatchBat[pk] = `${runs}${!isOut ? '*' : ''}(${balls})`;

          extractFieldingCredits(howOut, bt.fielder).forEach(fc => {
            const fp = getP(fc.name);
            if (!fp) return;
            fp.matches.add(matchId);
            if (fc.type === 'stumping') fp.stumpings += 1;
            else if (fc.type === 'runout') fp.runOuts += 1;
            else fp.catches += 1;
          });
        });

        toArray(inn.bowlers || inn.bowling).forEach(bw => {
          const bBalls = parseOversToBalls(bw);
          const bRuns = Number(bw.runs ?? bw.r ?? 0);
          const wkts = Number(bw.wickets ?? bw.w ?? 0);
          const maidens = Number(bw.maidens ?? bw.m ?? 0);
          if (bBalls === 0 && wkts === 0 && bRuns === 0) return;

          const p = getP(bw.name);
          if (!p) return;

          p.matches.add(matchId);
          p.bowlInnings += 1;
          p.bowlBalls += bBalls;
          p.bowlRuns += bRuns;
          p.wickets += wkts;
          p.maidens += maidens;
          if (wkts >= 5) p.fiveW += 1;
          else if (wkts >= 3) p.threeW += 1;
          if (wkts > p.bestW || (wkts === p.bestW && bRuns < p.bestR)) {
            p.bestW = wkts;
            p.bestR = bRuns;
          }

          perMatchBowl[p.name.toLowerCase()] = `${wkts}/${bRuns}`;
        });
      });

      const matchPlayers = new Set([...Object.keys(perMatchBat), ...Object.keys(perMatchBowl)]);
      matchPlayers.forEach(pk => {
        const p = players[pk];
        if (!p) return;
        p.recentForm.push({
          title: matchTitle,
          date: matchDate,
          bat: perMatchBat[pk] || '',
          bowl: perMatchBowl[pk] || ''
        });
      });

      const mvp = computeMatchMvp(match, aliases);
      if (mvp) {
        const wp = getP(mvp.name);
        if (wp) {
          wp.mvps += 1;
          wp.totalMvpPts += mvp.pts;
        }
        matchAwards.push({
          title: matchTitle,
          date: matchDate,
          result: match.result || match.status || '',
          status: match.status || '',
          mvpName: mvp.name,
          mvpPts: mvp.pts,
          summary: mvp.summary
        });
      }

      const outcome = detectMatchWinner(match);
      if (outcome) {
        const A = getT(outcome.tA);
        const B = getT(outcome.tB);
        A.played += 1;
        B.played += 1;
        const pair = [outcome.tA, outcome.tB].sort((x, y) => x.localeCompare(y));
        const hk = pair[0].toLowerCase() + '||' + pair[1].toLowerCase();
        if (!h2hMap[hk]) h2hMap[hk] = { team1: pair[0], team2: pair[1], w1: 0, w2: 0, tied: 0, nr: 0, matches: 0 };
        h2hMap[hk].matches += 1;

        if (outcome.tie) {
          A.tied += 1; B.tied += 1; h2hMap[hk].tied += 1;
        } else if (outcome.nr || !outcome.winner) {
          A.nr += 1; B.nr += 1; h2hMap[hk].nr += 1;
        } else if (outcome.winner.toLowerCase() === outcome.tA.toLowerCase()) {
          A.won += 1; B.lost += 1;
          if (outcome.winner.toLowerCase() === pair[0].toLowerCase()) h2hMap[hk].w1 += 1;
          else h2hMap[hk].w2 += 1;
        } else {
          B.won += 1; A.lost += 1;
          if (outcome.winner.toLowerCase() === pair[0].toLowerCase()) h2hMap[hk].w1 += 1;
          else h2hMap[hk].w2 += 1;
        }
      }
    });

    const list = Object.values(players).map(p => {
      const outs = p.innings - p.notOuts;
      p.matchCount = p.matches.size;
      p.totalFielding = p.catches + p.stumpings + p.runOuts;
      p.avg = outs > 0 ? (p.runs / outs).toFixed(1) : (p.runs > 0 ? '∞' : '0.0');
      p.sr = p.balls > 0 ? ((p.runs / p.balls) * 100).toFixed(1) : '0.0';
      p.econ = p.bowlBalls > 0 ? (p.bowlRuns / (p.bowlBalls / 6)).toFixed(2) : '-';
      p.bestFig = p.bestW >= 0 ? `${p.bestW}/${p.bestR}` : '-';
      return p;
    });

    const teams = Object.values(teamsMap).sort((a, b) => b.won - a.won || (b.won / Math.max(1, b.played)) - (a.won / Math.max(1, a.played)));
    const h2h = Object.values(h2hMap).sort((a, b) => b.matches - a.matches);
    return { players: list, matchAwards, teams, h2h };
  }

  function filterMatches(matches) {
    let list = includeLive ? matches.slice() : matches.filter(m => m && m.status !== 'live' && m.status !== 'break');
    if (activeFilter === 'last5') return list.slice(0, 5);
    if (activeFilter === 'month') {
      const now = new Date();
      return list.filter(m => {
        const ts = parseMatchTimestamp(m);
        if (!ts) return false;
        const d = new Date(ts);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      });
    }
    return list;
  }

  function exportCsv() {
    const { players } = latestStats;
    if (!players.length) {
      notifyToast('No stats to export', true);
      return;
    }
    const headers = ['Player', 'Matches', 'Innings', 'NotOuts', 'Runs', 'Balls', 'HS', 'Avg', 'SR', '4s', '6s', '30s', '50s', '100s', 'Ducks', 'Overs', 'Maidens', 'BowlRuns', 'Wickets', 'Best', 'Econ', '3W', '5W', 'Catches', 'Stumpings', 'RunOuts', 'MVPs'];
    const escCsv = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = players.slice().sort((a, b) => b.runs - a.runs).map(p => [
      p.name, p.matchCount, p.innings, p.notOuts, p.runs, p.balls,
      `${p.hs}${p.hsNotOut ? '*' : ''}`, p.avg, p.sr, p.fours, p.sixes,
      p.thirties, p.fifties, p.hundreds, p.ducks,
      ballsToOvers(p.bowlBalls), p.maidens, p.bowlRuns, p.wickets, p.bestFig, p.econ,
      p.threeW, p.fiveW, p.catches, p.stumpings, p.runOuts, p.mvps
    ].map(escCsv).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tcp_cricket_stats_${activeFilter}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notifyToast('CSV stats exported!');
  }

  // Expose helper for tests and index.html WhatsApp sharing
  window.__TCP_STATS_API__ = {
    computeMatchMvp,
    computeStats,
    parseMatchTimestamp,
    formatMatchDate,
    extractFieldingCredits,
    isBatterOut,
    getAliases: () => Object.assign({}, aliasMap)
  };

  // --- 5. Build Overlay & Modals ---
  const overlay = document.createElement('div');
  overlay.id = 'tcp-stats-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Stats and Awards');
  overlay.innerHTML = `
    <div class="tcps-header">
      <div class="tcps-title">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="var(--emerald-bright)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>
        <span>Stats &amp; Awards</span>
      </div>
      <div class="tcps-actions">
        <button type="button" class="tcps-btn" id="tcps-csv" title="Export CSV">CSV</button>
        <button type="button" class="tcps-btn" id="tcps-aliases" title="Merge Player Names">Aliases</button>
        <button type="button" class="tcps-btn tcps-btn-green" id="tcps-share-wa">WA</button>
        <button type="button" class="tcps-btn" id="tcps-refresh" aria-label="Refresh">↻</button>
        <button type="button" class="tcps-close" id="tcps-close" aria-label="Close">✕</button>
      </div>
    </div>
    <div class="tcps-toolbar">
      <button type="button" class="tcps-tab active" data-tab="batting">Orange Cap</button>
      <button type="button" class="tcps-tab" data-tab="bowling">Purple Cap</button>
      <button type="button" class="tcps-tab" data-tab="mvp">MVP Awards</button>
      <button type="button" class="tcps-tab" data-tab="fielding">Sixes &amp; Field</button>
      <button type="button" class="tcps-tab" data-tab="teams">Teams &amp; H2H</button>
    </div>
    <div class="tcps-filter-row">
      <span id="tcps-match-count">Loading matches...</span>
      <div class="tcps-filter-controls">
        <button type="button" class="tcps-toggle-chip" id="tcps-live-toggle" aria-pressed="false">Include Live</button>
        <select class="tcps-select" id="tcps-filter" aria-label="Filter matches">
          <option value="all">All Matches</option>
          <option value="month">This Month</option>
          <option value="last5">Last 5 Matches</option>
        </select>
      </div>
    </div>
    <div class="tcps-body" id="tcps-body"></div>
  `;
  document.body.appendChild(overlay);

  const profileModal = document.createElement('div');
  profileModal.className = 'tcps-profile-modal';
  profileModal.setAttribute('role', 'dialog');
  profileModal.setAttribute('aria-modal', 'true');
  profileModal.innerHTML = `<div class="tcps-profile-box" id="tcps-profile-box"></div>`;
  document.body.appendChild(profileModal);

  let latestStats = { players: [], matchAwards: [], teams: [], h2h: [] };

  let isStatsOpen = false;
  let prevActiveTabId = 'nav-live';

  function syncStatsActive() {
    if (!isStatsOpen) return;
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.id === 'tcp-stats-nav-btn'));
  }

  function closeStats() {
    isStatsOpen = false;
    profileModal.classList.remove('open');
    overlay.classList.remove('open');
    const main = document.getElementById('app-main');
    if (main) main.style.display = '';
    const statsBtn = document.getElementById('tcp-stats-nav-btn');
    if (statsBtn) statsBtn.classList.remove('active');
  }

  function closeTopOverlay() {
    if (profileModal.classList.contains('open')) {
      profileModal.classList.remove('open');
      return;
    }
    closeStats();
    if (!document.querySelector('.nav-tab.active')) {
      const restore = document.getElementById(prevActiveTabId) || document.getElementById('nav-live');
      if (restore) restore.classList.add('active');
    }
  }

  async function openStats() {
    if (!isStatsOpen) {
      const curActive = document.querySelector('.nav-tab.active');
      if (curActive && curActive.id && curActive.id !== 'tcp-stats-nav-btn') {
        prevActiveTabId = curActive.id;
      }
    }
    const b = getBridge();
    if (b && typeof b.openView === 'function') {
      b.openView('stats');
    } else {
      const sheet = document.getElementById('more-sheet-backdrop');
      if (sheet) sheet.classList.remove('open');
      const main = document.getElementById('app-main');
      if (main) main.style.display = 'none';
    }
    isStatsOpen = true;
    overlay.classList.add('open');
    syncStatsActive();
    await Promise.all([loadAllMatches(), loadAliasesFromCloud()]);
    render();
  }

  function mountNavButton() {
    if (!document.getElementById('tcp-stats-nav-btn')) {
      const anchor = document.getElementById('nav-scorecard') || document.getElementById('nav-history');
      if (!anchor || !anchor.parentElement) return;

      const btn = document.createElement('button');
      btn.id = 'tcp-stats-nav-btn';
      btn.type = 'button';
      btn.className = 'nav-tab';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg><span>Stats</span>';
      btn.onclick = openStats;
      anchor.insertAdjacentElement('afterend', btn);
    }
    if (isStatsOpen) syncStatsActive();
  }

  mountNavButton();
  (function hookStatsMount(tries) {
    const b = getBridge();
    if (b && typeof b.onRender === 'function') {
      if (!renderHooked) {
        b.onRender(mountNavButton);
        if (typeof b.registerOverlay === 'function') {
          b.registerOverlay('tcp-stats-overlay', closeTopOverlay);
        }
        if (typeof b.registerView === 'function') {
          b.registerView('stats', closeStats);
        }
        renderHooked = true;
      }
      mountNavButton();
    } else if (tries < 25) {
      setTimeout(() => hookStatsMount(tries + 1), 200);
    }
  })(0);

  function openAliasModal() {
    const box = document.getElementById('tcps-profile-box');
    const canEdit = isAdminUI();
    const entries = Object.entries(aliasMap);
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <div style="font-size:17px;font-weight:800;">Player Alias Merger</div>
          <div style="font-size:11.5px;color:var(--muted);">Combine duplicate spellings in leaderboards</div>
        </div>
        <button type="button" class="tcps-close" id="tcps-prof-close" aria-label="Close">✕</button>
      </div>
      ${canEdit ? `
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          <input class="tcps-inp" id="tcps-alias-from" placeholder="Duplicate / typo name (e.g. Rahul K)" />
          <input class="tcps-inp" id="tcps-alias-to" placeholder="Merge into canonical name (e.g. Rahul)" />
          <button type="button" class="tcps-btn tcps-btn-green" id="tcps-alias-add" style="padding:9px;">Add Alias Rule</button>
        </div>
      ` : '<div style="font-size:12px;color:var(--muted);margin-bottom:10px;">Admin login required to modify alias rules.</div>'}
      <div id="tcps-alias-list">
        ${entries.length ? entries.map(([from, to]) => `
          <div class="tcps-alias-row">
            <span><b>${esc(from)}</b> → <span style="color:var(--emerald-bright);font-weight:700;">${esc(to)}</span></span>
            ${canEdit ? `<button type="button" class="tcps-btn" data-del-alias="${esc(from)}">✕</button>` : ''}
          </div>
        `).join('') : '<div style="font-size:12.5px;color:var(--muted);padding:12px 0;">No alias rules yet.</div>'}
      </div>
    `;
    profileModal.classList.add('open');
    document.getElementById('tcps-prof-close').onclick = () => profileModal.classList.remove('open');
    const addBtn = document.getElementById('tcps-alias-add');
    if (addBtn) {
      addBtn.onclick = async () => {
        const from = normName(document.getElementById('tcps-alias-from').value).toLowerCase();
        const to = normName(document.getElementById('tcps-alias-to').value);
        if (!from || !to || from === to.toLowerCase()) {
          notifyToast('Enter two different player names', true);
          return;
        }
        const next = Object.assign({}, aliasMap, { [from]: to });
        await saveAliases(next);
        render();
        openAliasModal();
        notifyToast(`Merged "${from}" → "${to}"`);
      };
    }
    box.querySelectorAll('[data-del-alias]').forEach(btn => {
      btn.onclick = async () => {
        const key = btn.getAttribute('data-del-alias');
        const next = Object.assign({}, aliasMap);
        delete next[key];
        await saveAliases(next);
        render();
        openAliasModal();
      };
    });
  }

  function openProfile(playerName) {
    const p = latestStats.players.find(x => x.name.toLowerCase() === playerName.toLowerCase());
    if (!p) return;
    const recent = p.recentForm.slice(0, 6);
    const box = document.getElementById('tcps-profile-box');
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-size:18px;font-weight:800;color:var(--text);">${esc(p.name)}</div>
          <div style="font-size:12px;color:var(--muted);">TCP Career Profile • ${p.matchCount} Matches</div>
        </div>
        <button type="button" class="tcps-close" id="tcps-prof-close" aria-label="Close">✕</button>
      </div>
      <div class="tcps-section-lbl tcps-cap-label-bat">Batting</div>
      <div class="tcps-stat-grid">
        <div class="tcps-stat-tile"><b>${p.runs}</b><span>Runs</span></div>
        <div class="tcps-stat-tile"><b>${p.hs}${p.hsNotOut ? '*' : ''}</b><span>High Score</span></div>
        <div class="tcps-stat-tile"><b>${p.sr}</b><span>Strike Rate</span></div>
        <div class="tcps-stat-tile"><b>${p.avg}</b><span>Average</span></div>
        <div class="tcps-stat-tile"><b>${p.fours} / ${p.sixes}</b><span>4s / 6s</span></div>
        <div class="tcps-stat-tile"><b>${p.thirties}/${p.fifties}/${p.hundreds}</b><span>30/50/100</span></div>
        <div class="tcps-stat-tile"><b>${p.ducks}</b><span>Ducks</span></div>
        <div class="tcps-stat-tile"><b>${p.innings}</b><span>Innings</span></div>
        <div class="tcps-stat-tile"><b>${p.notOuts}</b><span>Not Outs</span></div>
      </div>
      <div class="tcps-section-lbl tcps-cap-label-bowl">Bowling &amp; Fielding</div>
      <div class="tcps-stat-grid">
        <div class="tcps-stat-tile"><b>${p.wickets}</b><span>Wickets</span></div>
        <div class="tcps-stat-tile"><b>${esc(p.bestFig)}</b><span>Best Fig</span></div>
        <div class="tcps-stat-tile"><b>${esc(p.econ)}</b><span>Economy</span></div>
        <div class="tcps-stat-tile"><b>${ballsToOvers(p.bowlBalls)}</b><span>Overs</span></div>
        <div class="tcps-stat-tile"><b>${p.threeW} / ${p.fiveW}</b><span>3W / 5W</span></div>
        <div class="tcps-stat-tile"><b>${p.catches}/${p.stumpings}/${p.runOuts}</b><span>Ct/St/RO</span></div>
        <div class="tcps-stat-tile"><b style="color:var(--amber-bright);">${p.mvps}</b><span>MVP Awards</span></div>
        <div class="tcps-stat-tile"><b>${p.maidens}</b><span>Maidens</span></div>
        <div class="tcps-stat-tile"><b>${Math.round(p.totalMvpPts)}</b><span>MVP Pts</span></div>
      </div>
      ${recent.length ? `
        <div class="tcps-section-lbl">Recent Form</div>
        ${recent.map(r => `
          <div class="tcps-form-row">
            <div><div style="font-weight:700;">${esc(r.title)}</div><div style="font-size:10.5px;color:var(--muted);">${esc(r.date)}</div></div>
            <div style="text-align:right;font-variant-numeric:tabular-nums;">
              ${r.bat ? `<div style="font-weight:800;color:var(--emerald-bright);">🏏 ${esc(r.bat)}</div>` : ''}
              ${r.bowl ? `<div style="font-weight:700;color:var(--sky);">🎯 ${esc(r.bowl)}</div>` : ''}
            </div>
          </div>
        `).join('')}
      ` : ''}
    `;
    profileModal.classList.add('open');
    document.getElementById('tcps-prof-close').onclick = () => profileModal.classList.remove('open');
  }

  profileModal.addEventListener('click', (e) => {
    if (e.target === profileModal) profileModal.classList.remove('open');
  });

  function render() {
    const filtered = filterMatches(cachedMatches);
    const liveCount = cachedMatches.filter(m => m && (m.status === 'live' || m.status === 'break')).length;
    document.getElementById('tcps-match-count').textContent =
      `${filtered.length} match${filtered.length === 1 ? '' : 'es'} analyzed` +
      (!includeLive && liveCount ? ` (${liveCount} live hidden)` : '');

    const body = document.getElementById('tcps-body');
    if (!filtered.length) {
      body.innerHTML = `<div class="tcps-empty">${
        cachedMatches.length
          ? 'No completed matches match this filter.<br><br>Try switching filter to <b>All Matches</b> or toggle <b>Include Live</b>.'
          : 'No saved matches found yet.<br><br>Score or save a match in TCP and tap <b>↻</b> to see leaderboards and MVP awards!'
      }</div>`;
      latestStats = { players: [], matchAwards: [], teams: [], h2h: [] };
      return;
    }

    latestStats = computeStats(filtered);
    const { players, matchAwards, teams, h2h } = latestStats;

    const byRuns = [...players].filter(p => p.innings > 0).sort((a, b) => b.runs - a.runs || parseFloat(b.sr) - parseFloat(a.sr));
    const byWkts = [...players].filter(p => p.bowlBalls > 0).sort((a, b) => b.wickets - a.wickets || parseFloat(a.econ) - parseFloat(b.econ));
    const byMvp = [...players].filter(p => p.mvps > 0).sort((a, b) => b.mvps - a.mvps || b.totalMvpPts - a.totalMvpPts);
    const bySix = [...players].filter(p => p.sixes > 0 || p.fours > 0 || p.totalFielding > 0).sort((a, b) => b.sixes - a.sixes || b.totalFielding - a.totalFielding);

    const orange = byRuns[0];
    const purple = byWkts[0];
    const mvpTop = byMvp[0];

    let html = `
      <div class="tcps-caps">
        <button type="button" class="tcps-cap-card orange" data-player="${orange ? esc(orange.name) : ''}" ${orange ? '' : 'disabled'}>
          <div class="tcps-cap-label tcps-cap-label-bat">Orange Cap</div>
          <div class="tcps-cap-name">${orange ? esc(orange.name) : '-'}</div>
          <div class="tcps-cap-val">${orange ? orange.runs + ' runs' : '-'}</div>
        </button>
        <button type="button" class="tcps-cap-card purple" data-player="${purple ? esc(purple.name) : ''}" ${purple ? '' : 'disabled'}>
          <div class="tcps-cap-label tcps-cap-label-bowl">Purple Cap</div>
          <div class="tcps-cap-name">${purple ? esc(purple.name) : '-'}</div>
          <div class="tcps-cap-val">${purple ? purple.wickets + ' wkts' : '-'}</div>
        </button>
        <button type="button" class="tcps-cap-card gold" data-player="${mvpTop ? esc(mvpTop.name) : ''}" ${mvpTop ? '' : 'disabled'}>
          <div class="tcps-cap-label tcps-cap-label-mvp">Top MVP</div>
          <div class="tcps-cap-name">${mvpTop ? esc(mvpTop.name) : '-'}</div>
          <div class="tcps-cap-val">${mvpTop ? mvpTop.mvps + (mvpTop.mvps === 1 ? ' award' : ' awards') : '-'}</div>
        </button>
      </div>
    `;

    if (activeTab === 'batting') {
      html += `
        <div class="tcps-table-wrap">
          <table class="tcps-table">
            <thead><tr><th>Player</th><th>Inn</th><th>Runs</th><th>HS</th><th>Avg</th><th>SR</th><th>4s/6s</th></tr></thead>
            <tbody>
              ${byRuns.map((p, i) => `
                <tr>
                  <td><span class="tcps-rank">${i + 1}</span><button type="button" class="tcps-player-link" data-player="${esc(p.name)}">${esc(p.name)}</button></td>
                  <td>${p.innings}</td>
                  <td><b>${p.runs}</b></td>
                  <td>${p.hs}${p.hsNotOut ? '*' : ''}</td>
                  <td>${esc(p.avg)}</td>
                  <td>${esc(p.sr)}</td>
                  <td>${p.fours}/${p.sixes}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'bowling') {
      html += `
        <div class="tcps-table-wrap">
          <table class="tcps-table">
            <thead><tr><th>Player</th><th>Ov</th><th>Wkts</th><th>Runs</th><th>Best</th><th>Econ</th></tr></thead>
            <tbody>
              ${byWkts.map((p, i) => `
                <tr>
                  <td><span class="tcps-rank">${i + 1}</span><button type="button" class="tcps-player-link" data-player="${esc(p.name)}">${esc(p.name)}</button></td>
                  <td>${ballsToOvers(p.bowlBalls)}</td>
                  <td><b>${p.wickets}</b></td>
                  <td>${p.bowlRuns}</td>
                  <td>${esc(p.bestFig)}</td>
                  <td>${esc(p.econ)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'fielding') {
      html += `
        <div class="tcps-table-wrap">
          <table class="tcps-table">
            <thead><tr><th>Player</th><th>6s</th><th>4s</th><th>Ct</th><th>St</th><th>RO</th></tr></thead>
            <tbody>
              ${bySix.map((p, i) => `
                <tr>
                  <td><span class="tcps-rank">${i + 1}</span><button type="button" class="tcps-player-link" data-player="${esc(p.name)}">${esc(p.name)}</button></td>
                  <td><b>${p.sixes}</b></td>
                  <td>${p.fours}</td>
                  <td>${p.catches}</td>
                  <td>${p.stumpings}</td>
                  <td>${p.runOuts}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (activeTab === 'mvp') {
      html += matchAwards.map(a => `
        <div class="tcps-award-card">
          <div class="tcps-award-top">
            <div class="tcps-award-match">${esc(a.title)}</div>
            <div class="tcps-award-date">${esc(a.date)}</div>
          </div>
          ${a.result ? `<div style="font-size:11px;color:var(--emerald-bright);margin-top:2px;font-weight:700;">${esc(a.result)}</div>` : ''}
          <button type="button" class="tcps-award-winner" data-player="${esc(a.mvpName)}">
            <div>
              <div style="font-size:10.5px;color:var(--amber-bright);font-weight:800;letter-spacing:0.04em;">PLAYER OF THE MATCH${a.status === 'live' ? ' (LIVE)' : ''}</div>
              <div style="font-size:14px;font-weight:800;color:var(--text);">${esc(a.mvpName)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:13px;font-weight:800;color:var(--amber-bright);">${a.mvpPts} pts</div>
              <div style="font-size:11px;color:var(--text-sec);">${esc(a.summary)}</div>
            </div>
          </button>
        </div>
      `).join('');
    } else if (activeTab === 'teams') {
      html += `
        <div class="tcps-section-lbl" style="margin-top:0;">Team Standings</div>
        <div class="tcps-table-wrap" style="margin-bottom:14px;">
          <table class="tcps-table">
            <thead><tr><th>Team</th><th>P</th><th>W</th><th>L</th><th>T/NR</th><th>Win%</th></tr></thead>
            <tbody>
              ${teams.length ? teams.map((t, i) => {
                const decided = t.won + t.lost;
                const pct = decided ? Math.round((t.won / decided) * 100) + '%' : '-';
                return `<tr>
                  <td><span class="tcps-rank">${i + 1}</span><b>${esc(t.name)}</b></td>
                  <td>${t.played}</td>
                  <td style="color:var(--emerald-bright);font-weight:800;">${t.won}</td>
                  <td style="color:var(--rose-bright);">${t.lost}</td>
                  <td>${t.tied}/${t.nr}</td>
                  <td>${pct}</td>
                </tr>`;
              }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px;">No completed matches yet.</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="tcps-section-lbl">Head-to-Head Rivalries</div>
        ${h2h.length ? h2h.map(r => `
          <div class="tcps-h2h-card">
            <div style="display:flex;justify-content:space-between;align-items:center;font-weight:800;font-size:13.5px;">
              <span>${esc(r.team1)}</span>
              <span style="color:var(--muted);font-size:11px;">${r.matches} match${r.matches === 1 ? '' : 'es'}</span>
              <span>${esc(r.team2)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;font-size:15px;font-weight:900;font-variant-numeric:tabular-nums;">
              <span style="color:var(--emerald-bright);">${r.w1} wins</span>
              <span style="font-size:11px;color:var(--muted);font-weight:700;">${r.tied ? r.tied + ' tie' : ''}${r.tied && r.nr ? ' • ' : ''}${r.nr ? r.nr + ' NR' : ''}</span>
              <span style="color:var(--sky);">${r.w2} wins</span>
            </div>
          </div>
        `).join('') : '<div class="tcps-empty" style="padding:18px;">Complete matches between teams to unlock Head-to-Head stats.</div>'}
      `;
    }

    body.innerHTML = html;

    body.querySelectorAll('[data-player]').forEach(el => {
      const name = el.getAttribute('data-player');
      if (name) el.onclick = () => openProfile(name);
    });
  }

  function shareWhatsApp() {
    const { players } = latestStats;
    if (!players.length) return;
    const topBat = [...players].filter(p => p.innings > 0).sort((a, b) => b.runs - a.runs).slice(0, 5);
    const topBowl = [...players].filter(p => p.bowlBalls > 0).sort((a, b) => b.wickets - a.wickets).slice(0, 5);
    const topMvp = [...players].filter(p => p.mvps > 0).sort((a, b) => b.mvps - a.mvps).slice(0, 3);

    const lines = [
      `🏏 *TAMARIND CRICKET PLAYERS (TCP)*`,
      `🏆 *Season Leaderboard (${activeFilter === 'all' ? 'All Time' : activeFilter === 'month' ? 'This Month' : 'Last 5 Matches'})*`,
      ``,
      `🧡 *ORANGE CAP (Top Runs)*`,
      ...topBat.map((p, i) => `${i + 1}. ${p.name} — *${p.runs}* (${p.innings} inn, SR ${p.sr})`),
      ``,
      `💜 *PURPLE CAP (Top Wickets)*`,
      ...topBowl.map((p, i) => `${i + 1}. ${p.name} — *${p.wickets}w* (Best ${p.bestFig}, Econ ${p.econ})`),
      ``,
      `🌟 *MOST MVP AWARDS*`,
      ...topMvp.map((p, i) => `${i + 1}. ${p.name} — *${p.mvps}*`),
      ``,
      `📲 Live Scores: ${window.location.href.split('?')[0]}`
    ];

    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  }

  // --- 7. Events ---
  document.getElementById('tcps-close').onclick = () => {
    profileModal.classList.remove('open');
    closeTopOverlay();
  };
  document.getElementById('tcps-refresh').onclick = async () => {
    await Promise.all([loadAllMatches(), loadAliasesFromCloud()]);
    render();
  };
  document.getElementById('tcps-csv').onclick = exportCsv;
  document.getElementById('tcps-aliases').onclick = openAliasModal;
  document.getElementById('tcps-share-wa').onclick = shareWhatsApp;
  document.getElementById('tcps-filter').onchange = (e) => {
    activeFilter = e.target.value;
    render();
  };
  document.getElementById('tcps-live-toggle').onclick = (e) => {
    includeLive = !includeLive;
    e.currentTarget.classList.toggle('active', includeLive);
    e.currentTarget.setAttribute('aria-pressed', String(includeLive));
    render();
  };
  overlay.querySelectorAll('.tcps-tab').forEach(btn => {
    btn.onclick = () => {
      overlay.querySelectorAll('.tcps-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeTab = btn.getAttribute('data-tab');
      render();
    };
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (profileModal.classList.contains('open') || overlay.classList.contains('open'))) {
      closeTopOverlay();
    }
  });
})();
