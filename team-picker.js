/* =========================================================
   TCP Cricket — Master Player Pool & Match-Day Team Picker
   Add 'team-picker.js' to the auto-loader array in index.html
   ========================================================= */
(function () {
  if (window.__TCP_PICKER_LOADED__) return;
  window.__TCP_PICKER_LOADED__ = true;

  const POOL_KEY = 'tcp_cricket_player_pool_v1';
  const STATE_KEY = 'tcp_cricket_state_v3';
  const TEAMS_KEY = 'tcp_cricket_teams_v3';

  let isPickerOpen = false;
  let isAdminUser = false;
  let manageMode = false;
  let searchQuery = '';
  let playerPool = [];
  let assignments = {}; // { "Player Name": "A" | "B" | "P" (Present/Unassigned) }
  let teamAName = 'Team A';
  let teamBName = 'Team B';
  let bootAttempts = 0;
  const MAX_BOOT_RETRIES = 25;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getBridge() {
    return window.__TCP_SYNC_BRIDGE__ || null;
  }

  function scrollTopSafe() {
    try { window.scrollTo(0, 0); } catch (_) {}
  }

  function syncAdminFlag() {
    const b = getBridge();
    if (b && typeof b.getInfo === 'function') {
      isAdminUser = Boolean(b.getInfo().isAdminUI);
    }
    return isAdminUser;
  }

  const style = document.createElement('style');
  style.textContent = `
    #tcppick-view {
      max-width: 820px; margin: 0 auto; padding: 12px 10px 90px;
      display: none; font-family: system-ui, -apple-system, sans-serif;
    }
    #tcppick-view.open { display: block; }
    .tcppick-card {
      background: #0f172a; border: 1px solid #334155; border-radius: 18px;
      color: #f8fafc; overflow: hidden; box-shadow: 0 14px 36px rgba(0,0,0,0.45);
    }
    .tcppick-head {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 13px 15px; border-bottom: 1px solid #1e293b; background: #111827;
    }
    .tcppick-title { font-weight: 900; font-size: 15px; color: #34d399; }
    .tcppick-body { padding: 12px 14px 18px; display: flex; flex-direction: column; gap: 12px; }
    .tcppick-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .tcppick-inp {
      width: 100%; background: #0b1120; border: 1px solid #334155;
      border-radius: 10px; padding: 8px 10px; color: #f8fafc; font-size: 13px; font-weight: 700;
    }
    .tcppick-inp:focus { outline: none; border-color: #10b981; }
    .tcppick-stats {
      display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; text-align: center;
    }
    .tcppick-stat-box {
      background: #0b1120; border: 1px solid #1e293b; border-radius: 10px; padding: 7px 6px;
    }
    .tcppick-stat-num { font-size: 16px; font-weight: 900; }
    .tcppick-stat-lbl { font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase; }
    .tcppick-actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .tcppick-btn {
      padding: 8px 11px; border-radius: 10px; border: 1px solid #334155;
      background: #1e293b; color: #f8fafc; font-size: 12px; font-weight: 800; cursor: pointer;
    }
    .tcppick-btn-green { background: #10b981; color: #022c22; border-color: #10b981; }
    .tcppick-btn-amber { background: rgba(245,158,11,0.18); color: #fbbf24; border-color: rgba(245,158,11,0.45); }
    .tcppick-btn-wa { background: #25d366; color: #052e16; border-color: #25d366; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
    .tcppick-list { display: flex; flex-direction: column; gap: 6px; max-height: 52vh; overflow-y: auto; }
    .tcppick-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 10px; border-radius: 11px; background: #0b1120; border: 1px solid #1e293b;
    }
    .tcppick-row.state-A { border-color: #10b981; background: rgba(16,185,129,0.1); }
    .tcppick-row.state-B { border-color: #38bdf8; background: rgba(56,189,248,0.1); }
    .tcppick-row.state-P { border-color: #f59e0b; background: rgba(245,158,11,0.1); }
    .tcppick-name {
      flex: 1; font-size: 13.5px; font-weight: 700; cursor: pointer;
      display: flex; align-items: center; gap: 6px; user-select: none;
    }
    .tcppick-pills { display: flex; gap: 5px; align-items: center; }
    .tcppick-pill {
      min-width: 34px; max-width: 82px; padding: 5px 8px; border-radius: 8px; border: 1px solid #334155;
      background: #1e293b; color: #cbd5e1; font-size: 11px; font-weight: 800; cursor: pointer;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .tcppick-pill.active-A { background: #10b981; border-color: #10b981; color: #022c22; }
    .tcppick-pill.active-B { background: #38bdf8; border-color: #38bdf8; color: #082f49; }
    .tcppick-del {
      padding: 5px 8px; border-radius: 8px; border: 1px solid #7f1d1d;
      background: rgba(225,29,72,0.2); color: #fda4af; font-size: 11px; font-weight: 800; cursor: pointer;
    }
    .tcppick-add-row { display: flex; gap: 6px; }
  `;
  document.head.appendChild(style);

  const view = document.createElement('section');
  view.id = 'tcppick-view';
  view.innerHTML = `
    <div class="tcppick-card">
      <div class="tcppick-head">
        <span class="tcppick-title">👥 Match-Day Team Picker</span>
        <button type="button" class="tcppick-btn" id="tcppick-manage-btn" style="padding:5px 9px;font-size:11px;">Edit Pool</button>
      </div>
      <div class="tcppick-body">
        <div class="tcppick-grid-2">
          <input id="tcppick-name-A" class="tcppick-inp" value="Team A" placeholder="Team A Name" />
          <input id="tcppick-name-B" class="tcppick-inp" value="Team B" placeholder="Team B Name" />
        </div>

        <div class="tcppick-stats">
          <div class="tcppick-stat-box">
            <div class="tcppick-stat-num" id="tcppick-cnt-A" style="color:#34d399;">0</div>
            <div class="tcppick-stat-lbl" id="tcppick-lbl-A">Team A</div>
          </div>
          <div class="tcppick-stat-box">
            <div class="tcppick-stat-num" id="tcppick-cnt-B" style="color:#38bdf8;">0</div>
            <div class="tcppick-stat-lbl" id="tcppick-lbl-B">Team B</div>
          </div>
          <div class="tcppick-stat-box">
            <div class="tcppick-stat-num" id="tcppick-cnt-P" style="color:#fbbf24;">0</div>
            <div class="tcppick-stat-lbl">Present</div>
          </div>
        </div>

        <div class="tcppick-actions">
          <button type="button" class="tcppick-btn tcppick-btn-amber" id="tcppick-shuffle" style="flex:1;">🎲 Auto-Shuffle</button>
          <button type="button" class="tcppick-btn" id="tcppick-clear">Clear</button>
        </div>

        <div class="tcppick-add-row">
          <input id="tcppick-new-player" class="tcppick-inp" placeholder="+ Add player(s) (comma separated)..." />
          <button type="button" class="tcppick-btn tcppick-btn-green" id="tcppick-add-btn">Add</button>
        </div>

        <input id="tcppick-search" class="tcppick-inp" placeholder="🔍 Search master player pool..." style="padding:7px 10px;font-size:12px;" />

        <div style="font-size:11px;color:#94a3b8;">
          Tip: Tap a team button to assign directly, or tap a <strong>player's name</strong> to mark Present and hit <strong>Auto-Shuffle</strong>.
        </div>

        <div class="tcppick-list" id="tcppick-list"></div>

        <div class="tcppick-grid-2" style="margin-top:4px;">
          <button type="button" class="tcppick-btn tcppick-btn-green" id="tcppick-load-match" style="padding:11px;">▶ Load into New Match</button>
          <a href="#" target="_blank" rel="noopener" class="tcppick-btn tcppick-btn-wa" id="tcppick-wa-share" style="padding:11px;">Share to WhatsApp</a>
        </div>
      </div>
    </div>
  `;

  function mountView() {
    const main = document.getElementById('app-main');
    if (main && !document.getElementById('tcppick-view')) {
      main.insertAdjacentElement('afterend', view);
    }
  }

  function dedupeSort(list) {
    const map = new Map();
    (list || []).forEach(n => {
      const clean = String(n || '').trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  function harvestExistingPlayers() {
    const found = [];
    try {
      const teams = JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]');
      teams.forEach(t => (t.players || []).forEach(p => found.push(p)));
    } catch (_) {}
    try {
      const st = JSON.parse(localStorage.getItem(STATE_KEY) || '{}');
      (st.matches || []).forEach(m => {
        if (m.squads) {
          (m.squads.A || []).forEach(p => found.push(p));
          (m.squads.B || []).forEach(p => found.push(p));
        }
        (m.innings || []).forEach(inn => {
          (inn.batters || []).forEach(b => found.push(b.name));
          (inn.bowlers || []).forEach(b => found.push(b.name));
        });
      });
    } catch (_) {}
    return dedupeSort(found);
  }

  function loadPool() {
    try {
      const local = JSON.parse(localStorage.getItem(POOL_KEY) || '[]');
      if (Array.isArray(local) && local.length) playerPool = dedupeSort(local);
    } catch (_) {}

    if (!playerPool.length) {
      playerPool = harvestExistingPlayers();
      if (playerPool.length) {
        try { localStorage.setItem(POOL_KEY, JSON.stringify(playerPool)); } catch (_) {}
      }
    }

    if (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) {
      firebase.firestore().collection('tcp_cricket').doc('player_pool').get().then(snap => {
        if (snap.exists && Array.isArray(snap.data().players) && snap.data().players.length) {
          playerPool = dedupeSort(snap.data().players);
          try { localStorage.setItem(POOL_KEY, JSON.stringify(playerPool)); } catch (_) {}
          if (isPickerOpen) renderList();
        }
      }).catch(() => {});
    }
  }

  async function savePool() {
    playerPool = dedupeSort(playerPool);
    try { localStorage.setItem(POOL_KEY, JSON.stringify(playerPool)); } catch (_) {}
    try {
      if (isAdminUser && window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) {
        await firebase.firestore().collection('tcp_cricket').doc('player_pool').set({
          players: playerPool,
          updatedAt: Date.now()
        });
      }
    } catch (_) {}
  }

  function getSelectedLists() {
    const teamA = [], teamB = [], present = [];
    playerPool.forEach(p => {
      const st = assignments[p];
      if (st === 'A') teamA.push(p);
      else if (st === 'B') teamB.push(p);
      else if (st === 'P') present.push(p);
    });
    return { teamA, teamB, present };
  }

  function updateSummary() {
    const { teamA, teamB, present } = getSelectedLists();
    document.getElementById('tcppick-cnt-A').textContent = teamA.length;
    document.getElementById('tcppick-cnt-B').textContent = teamB.length;
    document.getElementById('tcppick-cnt-P').textContent = teamA.length + teamB.length + present.length;
    document.getElementById('tcppick-lbl-A').textContent = teamAName || 'Team A';
    document.getElementById('tcppick-lbl-B').textContent = teamBName || 'Team B';

    view.querySelectorAll('.tcppick-pill[data-act="set-A"]').forEach(el => { el.textContent = teamAName || 'Team A'; });
    view.querySelectorAll('.tcppick-pill[data-act="set-B"]').forEach(el => { el.textContent = teamBName || 'Team B'; });

    const waBtn = document.getElementById('tcppick-wa-share');
    const waText =
      `🏏 *TCP Match-Day Teams*\n\n` +
      `*${teamAName} (${teamA.length}):*\n${teamA.length ? teamA.map((p, i) => `${i + 1}. ${p}`).join('\n') : '—'}\n\n` +
      `*${teamBName} (${teamB.length}):*\n${teamB.length ? teamB.map((p, i) => `${i + 1}. ${p}`).join('\n') : '—'}`;
    waBtn.href = 'https://wa.me/?text=' + encodeURIComponent(waText);

    const loadBtn = document.getElementById('tcppick-load-match');
    loadBtn.style.display = isAdminUser ? 'inline-block' : 'none';
  }

  function renderList() {
    const listEl = document.getElementById('tcppick-list');
    if (!listEl) return;
    const q = searchQuery.trim().toLowerCase();
    const filtered = playerPool.filter(p => !q || p.toLowerCase().includes(q));

    if (!filtered.length) {
      listEl.innerHTML = `<div style="text-align:center;color:#94a3b8;font-size:12.5px;padding:18px;">No players found. Add players above to build your TCP master list.</div>`;
      updateSummary();
      return;
    }

    listEl.innerHTML = filtered.map(name => {
      const st = assignments[name] || '';
      const badge = st === 'P' ? '<span style="font-size:10px;color:#fbbf24;">✓ Present</span>' : '';
      const safe = esc(name);
      return `
        <div class="tcppick-row ${st ? 'state-' + st : ''}" data-player="${safe}">
          <div class="tcppick-name" data-act="toggle-P"><span>${safe}</span> ${badge}</div>
          <div class="tcppick-pills">
            <button type="button" class="tcppick-pill ${st === 'A' ? 'active-A' : ''}" data-act="set-A">${esc(teamAName || 'Team A')}</button>
            <button type="button" class="tcppick-pill ${st === 'B' ? 'active-B' : ''}" data-act="set-B">${esc(teamBName || 'Team B')}</button>
            ${manageMode ? `<button type="button" class="tcppick-del" data-act="del">✕</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
    updateSummary();
  }

  async function loadIntoNewMatch() {
    if (!syncAdminFlag()) return;
    const { teamA, teamB } = getSelectedLists();
    if (!teamA.length && !teamB.length) {
      alert('Assign at least a few players to Team A and Team B first.');
      return;
    }

    const b = getBridge();
    let teams = (b && b.getTeams ? b.getTeams().slice() : []);
    if (!teams.length) {
      try { teams = JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]'); } catch (_) {}
      if (!Array.isArray(teams)) teams = [];
    }

    const idA = 'tcp_picker_team_a';
    const idB = 'tcp_picker_team_b';
    teams = teams.filter(t => t.id !== idA && t.id !== idB);
    teams.unshift(
      { id: idA, name: teamAName || 'Team A', players: teamA },
      { id: idB, name: teamBName || 'Team B', players: teamB }
    );

    if (b && typeof b.applyExternalTeamsUpdate === 'function') {
      await b.applyExternalTeamsUpdate(teams);
    } else {
      try { localStorage.setItem(TEAMS_KEY, JSON.stringify(teams)); } catch (_) {}
    }

    closePickerTab();
    const setupTab = document.getElementById('nav-setup');
    if (setupTab && !setupTab.classList.contains('hidden')) {
      setupTab.click();
      setTimeout(() => {
        const sA = document.querySelector('select[data-setup-load-team="A"]');
        if (sA) { sA.value = idA; sA.dispatchEvent(new Event('change', { bubbles: true })); }
        const sB = document.querySelector('select[data-setup-load-team="B"]');
        if (sB) { sB.value = idB; sB.dispatchEvent(new Event('change', { bubbles: true })); }
      }, 120);
    }
  }

  function openPickerTab() {
    mountView();
    loadPool();
    syncAdminFlag();
    isPickerOpen = true;
    const main = document.getElementById('app-main');
    if (main) main.style.display = 'none';
    const tossView = document.getElementById('tcptoss-view');
    if (tossView) tossView.classList.remove('open');
    view.classList.add('open');

    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    const tabBtn = document.getElementById('nav-picker');
    if (tabBtn) tabBtn.classList.add('active');
    renderList();
    scrollTopSafe();
  }

  function closePickerTab() {
    isPickerOpen = false;
    view.classList.remove('open');
    const main = document.getElementById('app-main');
    if (main) main.style.display = '';
    const tabBtn = document.getElementById('nav-picker');
    if (tabBtn) tabBtn.classList.remove('active');
  }

  view.addEventListener('input', (e) => {
    if (e.target.id === 'tcppick-name-A') { teamAName = e.target.value.trim() || 'Team A'; updateSummary(); }
    else if (e.target.id === 'tcppick-name-B') { teamBName = e.target.value.trim() || 'Team B'; updateSummary(); }
    else if (e.target.id === 'tcppick-search') { searchQuery = e.target.value; renderList(); }
  });

  view.addEventListener('click', (e) => {
    const id = e.target.id;
    if (id === 'tcppick-manage-btn') {
      manageMode = !manageMode;
      e.target.textContent = manageMode ? 'Done' : 'Edit Pool';
      renderList();
      return;
    }
    if (id === 'tcppick-add-btn') {
      const inp = document.getElementById('tcppick-new-player');
      const raw = (inp.value || '').split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
      if (raw.length) {
        raw.forEach(n => {
          const existing = playerPool.find(p => p.toLowerCase() === n.toLowerCase());
          const key = existing || n;
          if (!existing) playerPool.push(key);
          assignments[key] = 'P';
        });
        inp.value = '';
        savePool();
        renderList();
      }
      return;
    }
    if (id === 'tcppick-clear') {
      assignments = {};
      renderList();
      return;
    }
    if (id === 'tcppick-shuffle') {
      const active = playerPool.filter(p => assignments[p]);
      if (active.length < 2) {
        alert('Tap at least 2 players to mark them Present before shuffling.');
        return;
      }
      for (let i = active.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [active[i], active[j]] = [active[j], active[i]];
      }
      const half = Math.ceil(active.length / 2);
      active.forEach((p, idx) => { assignments[p] = idx < half ? 'A' : 'B'; });
      renderList();
      return;
    }
    if (id === 'tcppick-load-match') {
      loadIntoNewMatch();
      return;
    }

    const row = e.target.closest('.tcppick-row');
    if (!row) return;
    const player = row.getAttribute('data-player');
    const actEl = e.target.closest('[data-act]');
    if (!actEl || !player) return;
    const act = actEl.getAttribute('data-act');

    if (act === 'set-A') assignments[player] = assignments[player] === 'A' ? '' : 'A';
    else if (act === 'set-B') assignments[player] = assignments[player] === 'B' ? '' : 'B';
    else if (act === 'toggle-P') assignments[player] = assignments[player] ? '' : 'P';
    else if (act === 'del') {
      playerPool = playerPool.filter(p => p !== player);
      delete assignments[player];
      savePool();
    }
    renderList();
  });

  function injectPickerNav() {
    mountView();
    const nav = document.querySelector('.nav-tabs');
    if (!nav) return;
    if (!document.getElementById('nav-picker')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'nav-picker';
      btn.className = 'nav-tab';
      btn.textContent = '👥 Picker';
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPickerTab();
      };
      const anchor = document.getElementById('nav-toss') || document.getElementById('nav-setup');
      if (anchor) nav.insertBefore(btn, anchor);
      else nav.appendChild(btn);
    }
    if (isPickerOpen) {
      document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.id === 'nav-picker'));
    }
  }

  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('.nav-tab, .brand-btn');
    if (!navBtn || navBtn.id === 'nav-picker') return;
    if (isPickerOpen) closePickerTab();
  }, true);

  function boot() {
    const b = getBridge();
    if (b && typeof b.onRender === 'function') {
      syncAdminFlag();
      b.onRender(() => {
        syncAdminFlag();
        injectPickerNav();
        if (isPickerOpen) updateSummary();
      });
      injectPickerNav();
      return;
    }
    if (++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 200);
    }
  }

  loadPool();
  injectPickerNav();
  boot();
})();