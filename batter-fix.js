/* =========================================================
   TCP Cricket — Batter Change, Retire & Full Squad Add-On
   Add <script src="batter-fix.js?v=1"></script> before </body>
   ========================================================= */
(function () {
  if (window.__TCP_BATTER_FIX_LOADED__) return;
  window.__TCP_BATTER_FIX_LOADED__ = true;

  const STATE_KEY = 'tcp_cricket_state_v3';
  const TEAMS_KEY = 'tcp_cricket_teams_v3';
  let isAdminUser = false;

  const style = document.createElement('style');
  style.textContent = `
    .tcpbf-btn { margin-left: auto; padding: 4px 8px; font-size: 11px; font-weight: 700; border-radius: 7px; background: #1f2937; color: #f8fafc; border: 1px solid #334155; cursor: pointer; flex-shrink: 0; }
    #tcpbf-modal { position: fixed; inset: 0; z-index: 10020; background: rgba(2,6,23,0.88); display: none; align-items: center; justify-content: center; padding: 14px; font-family: system-ui, -apple-system, sans-serif; }
    #tcpbf-modal.open { display: flex; }
    .tcpbf-box { width: 100%; max-width: 440px; max-height: 86vh; display: flex; flex-direction: column; background: #111827; border: 1px solid #334155; border-radius: 16px; color: #f8fafc; overflow: hidden; }
    .tcpbf-head { display: flex; justify-content: space-between; align-items: center; padding: 13px 16px; border-bottom: 1px solid #1f2937; font-weight: 800; font-size: 15px; }
    .tcpbf-close { background: #1f2937; color: #f8fafc; border: none; border-radius: 8px; width: 30px; height: 30px; font-size: 15px; cursor: pointer; }
    .tcpbf-body { padding: 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .tcpbf-banner { background: rgba(245,158,11,0.16); border: 1px solid rgba(245,158,11,0.36); border-radius: 10px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 700; color: #fef3c7; }
    .tcpbf-retire-btn { background: #10b981; color: #022c22; border: none; border-radius: 8px; padding: 6px 10px; font-size: 11.5px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .tcpbf-row { width: 100%; padding: 9px 12px; border-radius: 10px; background: #0d1526; border: 1px solid #334155; display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; color: #f8fafc; cursor: pointer; }
    .tcpbf-row:hover { border-color: #10b981; }
    .tcpbf-tag { font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
    .tcpbf-add { display: flex; gap: 6px; margin-top: 4px; }
    .tcpbf-inp { flex: 1; background: #0d1526; border: 1px solid #334155; border-radius: 9px; padding: 8px 10px; color: #f8fafc; font-size: 13px; }
    .tcpbf-add-btn { background: #10b981; color: #022c22; border: none; border-radius: 9px; padding: 8px 12px; font-size: 12px; font-weight: 800; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const modal = document.createElement('div');
  modal.id = 'tcpbf-modal';
  modal.innerHTML = `<div class="tcpbf-box"><div class="tcpbf-head"><span id="tcpbf-title">Change Batter</span><button class="tcpbf-close" id="tcpbf-close">✕</button></div><div class="tcpbf-body" id="tcpbf-body"></div></div>`;
  document.body.appendChild(modal);

  document.getElementById('tcpbf-close').onclick = () => modal.classList.remove('open');
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

  function readState() {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || '{}'); } catch (_) { return {}; }
  }

  function getSavedTeamPlayers(teamName) {
    try {
      const teams = JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]');
      const found = teams.find(t => t.name && t.name.toLowerCase() === String(teamName || '').toLowerCase());
      return found && Array.isArray(found.players) ? found.players : [];
    } catch (_) { return []; }
  }

  async function saveState(data) {
    const now = Date.now();
    const active = (data.matches || []).find(m => m.id === data.activeMatchId) || (data.matches || [])[0];
    if (active) active.updatedAt = now;
    try { localStorage.setItem(STATE_KEY, JSON.stringify(data)); } catch (_) {}
    try {
      if (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) {
        await firebase.firestore().collection('tcp_cricket').doc('state').set({
          matches: data.matches || [],
          activeMatchId: data.activeMatchId || null,
          updatedAt: now
        });
      } else {
        window.location.reload();
      }
    } catch (_) {}
  }

  function openBatterPicker(role) {
    const data = readState();
    const m = (data.matches || []).find(x => x.id === data.activeMatchId) || (data.matches || [])[0];
    if (!m) return;
    const inn = m.innings[m.currentInnings];
    const targetIdx = role === 'nonstriker' ? inn.nonStrikerIdx : inn.strikerIdx;
    const otherIdx = role === 'nonstriker' ? inn.strikerIdx : inn.nonStrikerIdx;
    const curBat = inn.batters[targetIdx] || { name: 'Batter' };
    const otherName = inn.batters[otherIdx] ? inn.batters[otherIdx].name.toLowerCase() : '';

    // Combine match squad + saved team roster + batters already in innings
    const rawNames = []
      .concat((m.squads && m.squads[inn.battingSide]) || [])
      .concat(getSavedTeamPlayers(inn.battingTeam))
      .concat((inn.batters || []).map(b => b.name));

    const seen = new Set();
    const allNames = [];
    rawNames.forEach(n => {
      const clean = String(n || '').trim();
      if (clean && !seen.has(clean.toLowerCase())) {
        seen.add(clean.toLowerCase());
        allNames.push(clean);
      }
    });

    document.getElementById('tcpbf-title').textContent = `Change / Retire (${curBat.name})`;
    const body = document.getElementById('tcpbf-body');
    body.innerHTML = `
      <div class="tcpbf-banner">
        <span>Step off & return later?</span>
        <button type="button" class="tcpbf-retire-btn" id="tcpbf-retire-now">Retire (Not Out)</button>
      </div>
      <div style="font-size:11.5px;color:#94a3b8;">Tap any player from <strong>${inn.battingTeam}</strong> to bat or return:</div>
      <div id="tcpbf-list" style="display:flex;flex-direction:column;gap:6px;"></div>
      <div class="tcpbf-add">
        <input id="tcpbf-late-inp" class="tcpbf-inp" placeholder="+ Add late player..." />
        <button type="button" class="tcpbf-add-btn" id="tcpbf-late-btn">Add & Bat</button>
      </div>
    `;

    const listEl = document.getElementById('tcpbf-list');
    allNames.forEach(name => {
      if (name.toLowerCase() === otherName) return;
      const ex = inn.batters.find(b => b.name.toLowerCase() === name.toLowerCase());
      let tagText = 'Yet to Bat', tagStyle = 'background:rgba(16,185,129,0.16);color:#34d399;';
      let sub = '0 (0b)';
      if (ex) {
        sub = `${ex.runs} (${ex.balls}b)`;
        if (ex.retiredHurt) { tagText = 'Retired — Return'; tagStyle = 'background:rgba(245,158,11,0.18);color:#fbbf24;'; }
        else if (ex.out) { tagText = 'Out'; tagStyle = 'background:rgba(225,29,72,0.18);color:#fb7185;'; }
        else if (name.toLowerCase() === curBat.name.toLowerCase()) { tagText = 'Current'; tagStyle = 'background:rgba(56,189,248,0.18);color:#38bdf8;'; }
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tcpbf-row';
      btn.innerHTML = `<div><div style="font-weight:700;font-size:13.5px;">${name}</div><div style="font-size:11px;color:#94a3b8;">${sub}</div></div><span class="tcpbf-tag" style="${tagStyle}">${tagText}</span>`;
      btn.onclick = () => selectBatter(role, name);
      listEl.appendChild(btn);
    });

    document.getElementById('tcpbf-retire-now').onclick = async () => {
      const d = readState();
      const mm = (d.matches || []).find(x => x.id === d.activeMatchId) || (d.matches || [])[0];
      if (!mm) return;
      const ii = mm.innings[mm.currentInnings];
      const idx = role === 'nonstriker' ? ii.nonStrikerIdx : ii.strikerIdx;
      if (ii.batters[idx]) {
        ii.batters[idx].out = true;
        ii.batters[idx].retiredHurt = true;
        ii.batters[idx].dismissal = 'retired hurt';
      }
      await saveState(d);
      openBatterPicker(role);
    };

    document.getElementById('tcpbf-late-btn').onclick = () => {
      const val = (document.getElementById('tcpbf-late-inp').value || '').trim();
      if (val) selectBatter(role, val);
    };

    modal.classList.add('open');
  }

  async function selectBatter(role, playerName) {
    const data = readState();
    const m = (data.matches || []).find(x => x.id === data.activeMatchId) || (data.matches || [])[0];
    if (!m) return;
    const inn = m.innings[m.currentInnings];
    const clean = String(playerName || '').trim();
    if (!clean) return;

    if (!m.squads) m.squads = { A: [], B: [] };
    if (!Array.isArray(m.squads[inn.battingSide])) m.squads[inn.battingSide] = [];
    if (!m.squads[inn.battingSide].some(p => p.toLowerCase() === clean.toLowerCase())) {
      m.squads[inn.battingSide].push(clean);
    }

    let exIdx = inn.batters.findIndex(b => b.name.toLowerCase() === clean.toLowerCase());
    if (exIdx >= 0) {
      inn.batters[exIdx].out = false;
      inn.batters[exIdx].retiredHurt = false;
      inn.batters[exIdx].dismissal = '';
    } else {
      inn.batters.push({ name: clean, runs: 0, balls: 0, fours: 0, sixes: 0, out: false, retiredHurt: false, dismissal: '' });
      exIdx = inn.batters.length - 1;
    }

    if (role === 'nonstriker') inn.nonStrikerIdx = exIdx;
    else inn.strikerIdx = exIdx;

    modal.classList.remove('open');
    await saveState(data);
  }

  function injectButtons() {
    if (!isAdminUser) return;
    ['striker', 'nonstriker'].forEach(role => {
      const nameBtn = document.querySelector(`[data-action="rename-player"][data-role="${role}"]`);
      if (!nameBtn) return;
      const cell = nameBtn.closest('.player-cell');
      if (!cell || cell.querySelector('.tcpbf-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tcpbf-btn';
      btn.textContent = 'Change';
      btn.onclick = (e) => { e.stopPropagation(); openBatterPicker(role); };
      cell.style.width = '100%';
      cell.appendChild(btn);
    });
  }

  function boot() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) {
      setTimeout(boot, 500);
      return;
    }
    firebase.auth().onAuthStateChanged((user) => {
      isAdminUser = Boolean(user && user.email);
      injectButtons();
    });
  }

  boot();
  new MutationObserver(injectButtons).observe(document.body, { childList: true, subtree: true });
})();