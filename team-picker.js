/* =========================================================
   TCP Cricket — Master Player Pool & Match-Day Team Picker
   (Persisted attendance, admin-guarded edits, bridge-native
    team handoff, toast/confirm UX, zero duplicate hooks)
   ========================================================= */
(function () {
  if (window.__TCP_PICKER_LOADED__) return;
  window.__TCP_PICKER_LOADED__ = true;

  const POOL_KEY = 'tcp_cricket_player_pool_v1';
  const DRAFT_KEY = 'tcp_cricket_picker_draft_v1';
  const STATE_KEY = 'tcp_cricket_state_v3';
  const TEAMS_KEY = 'tcp_cricket_teams_v3';

  let isPickerOpen = false;
  let isAdminUser = false;
  let manageMode = false;
  let searchQuery = '';
  let playerPool = [];
  let assignments = {}; // { "Player Name": "A" | "B" | "P" }
  let teamAName = 'Team A';
  let teamBName = 'Team B';
  let bootAttempts = 0;
  let poolFetched = false;
  let renderHooked = false;
  const MAX_BOOT_RETRIES = 25;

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
    else if (isErr && typeof window.alert === 'function') window.alert(msg);
  }

  async function askConfirm(msg, opts) {
    const b = getBridge();
    if (b && typeof b.confirm === 'function') return await b.confirm(msg, opts);
    return typeof window.confirm === 'function' ? window.confirm(msg) : true;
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

  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
      if (d && typeof d === 'object') {
        if (d.assignments && typeof d.assignments === 'object') assignments = d.assignments;
        if (d.teamAName) teamAName = String(d.teamAName);
        if (d.teamBName) teamBName = String(d.teamBName);
      }
    } catch (_) {}
  }

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ assignments, teamAName, teamBName }));
    } catch (_) {}
  }

  const style = document.createElement('style');
  style.textContent = `
    #tcppick-view {
      max-width: 820px; margin: 0 auto; padding: 12px 10px calc(104px + env(safe-area-inset-bottom, 0px));
      display: none; font-family: system-ui, -apple-system, sans-serif;
    }
    #tcppick-view.open { display: block; }
    .tcppick-card {
      background: var(--card); border: 1px solid var(--border); border-radius: 18px;
      color: var(--text); overflow: hidden; box-shadow: var(--shadow-md);
    }
    .tcppick-head {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      padding: 13px 15px; border-bottom: 1px solid var(--border); background: var(--card-2);
    }
    .tcppick-title { font-weight: 800; font-size: 15px; color: var(--emerald-bright); display: inline-flex; align-items: center; gap: 7px; }
    .tcppick-body { padding: 12px 14px 18px; display: flex; flex-direction: column; gap: 12px; }
    .tcppick-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .tcppick-inp {
      width: 100%; background: var(--input); border: 1px solid var(--border-light);
      border-radius: 10px; padding: 8px 10px; color: var(--text); font-size: 16px; font-weight: 700;
    }
    .tcppick-inp:focus { outline: none; border-color: var(--emerald); }
    .tcppick-stats {
      display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; text-align: center;
    }
    .tcppick-stat-box {
      background: var(--card-2); border: 1px solid var(--border); border-radius: 11px; padding: 7px 6px;
    }
    .tcppick-stat-num { font-size: 16px; font-weight: 900; font-variant-numeric: tabular-nums; }
    .tcppick-stat-lbl { font-size: 10px; font-weight: 700; color: var(--muted); text-transform: uppercase; }
    .tcppick-actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .tcppick-btn {
      padding: 8px 11px; border-radius: 10px; border: 1px solid var(--border-light);
      background: var(--subtle); color: var(--text); font-size: 12px; font-weight: 800; cursor: pointer;
    }
    .tcppick-btn-green { background: var(--emerald-dark); color: #ffffff; border-color: var(--emerald); }
    .tcppick-btn-amber { background: var(--amber-bg); color: var(--amber-bright); border-color: var(--amber-border); }
    .tcppick-btn-wa { background: var(--wa-green); color: #052e16; border-color: var(--wa-green); text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
    .tcppick-list { display: flex; flex-direction: column; gap: 6px; max-height: 52vh; overflow-y: auto; }
    .tcppick-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 10px; border-radius: 11px; background: var(--card-2); border: 1px solid var(--border);
    }
    .tcppick-row.state-A { border-color: var(--emerald); background: var(--emerald-bg); }
    .tcppick-row.state-B { border-color: var(--sky); background: var(--sky-bg); }
    .tcppick-row.state-P { border-color: var(--amber); background: var(--amber-bg); }
    .tcppick-name {
      flex: 1; font-size: 13.5px; font-weight: 700; color: var(--text); cursor: pointer;
      display: flex; align-items: center; gap: 6px; user-select: none; background: none; border: none; padding: 0; text-align: left;
    }
    .tcppick-pills { display: flex; gap: 5px; align-items: center; }
    .tcppick-pill {
      min-width: 34px; max-width: 82px; padding: 5px 8px; border-radius: 8px; border: 1px solid var(--border-light);
      background: var(--subtle); color: var(--text-sec); font-size: 11px; font-weight: 800; cursor: pointer;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .tcppick-pill.active-A { background: var(--emerald-dark); border-color: var(--emerald); color: #ffffff; }
    .tcppick-pill.active-B { background: var(--sky); border-color: var(--sky); color: #ffffff; }
    .tcppick-del {
      padding: 5px 8px; border-radius: 8px; border: 1px solid var(--rose-border);
      background: var(--rose-bg); color: var(--rose-bright); font-size: 11px; font-weight: 800; cursor: pointer;
    }
    .tcppick-add-row { display: flex; gap: 6px; }
  `;
  document.head.appendChild(style);

  const view = document.createElement('section');
  view.id = 'tcppick-view';
  view.setAttribute('aria-label', 'Match-Day Team Picker');
  view.innerHTML = `
    <div class="tcppick-card">
      <div class="tcppick-head">
        <span class="tcppick-title">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
          Match-Day Team Picker
        </span>
        <button type="button" class="tcppick-btn" id="tcppick-manage-btn" style="padding:5px 9px;font-size:11px;display:none;">Edit Pool</button>
      </div>
      <div class="tcppick-body">
        <div class="tcppick-grid-2">
          <input id="tcppick-name-A" class="tcppick-inp" value="Team A" placeholder="Team A Name" />
          <input id="tcppick-name-B" class="tcppick-inp" value="Team B" placeholder="Team B Name" />
        </div>

        <div class="tcppick-stats">
          <div class="tcppick-stat-box">
            <div class="tcppick-stat-num" id="tcppick-cnt-A" style="color:var(--emerald-bright);">0</div>
            <div class="tcppick-stat-lbl" id="tcppick-lbl-A">Team A</div>
          </div>
          <div class="tcppick-stat-box">
            <div class="tcppick-stat-num" id="tcppick-cnt-B" style="color:var(--sky);">0</div>
            <div class="tcppick-stat-lbl" id="tcppick-lbl-B">Team B</div>
          </div>
          <div class="tcppick-stat-box">
            <div class="tcppick-stat-num" id="tcppick-cnt-P" style="color:var(--amber-bright);">0</div>
            <div class="tcppick-stat-lbl">Present</div>
          </div>
        </div>

        <div class="tcppick-actions">
          <button type="button" class="tcppick-btn tcppick-btn-amber" id="tcppick-shuffle" style="flex:1;">Auto-Shuffle</button>
          <button type="button" class="tcppick-btn" id="tcppick-clear">Clear</button>
        </div>

        <div class="tcppick-add-row" id="tcppick-add-row">
          <input id="tcppick-new-player" class="tcppick-inp" placeholder="+ Add player(s) (comma separated)..." />
          <button type="button" class="tcppick-btn tcppick-btn-green" id="tcppick-add-btn">Add</button>
        </div>

        <input id="tcppick-search" class="tcppick-inp" placeholder="Search master player pool..." style="padding:7px 10px;font-size:14px;" />

        <div style="font-size:11px;color:var(--muted);">
          Tip: Tap a team button to assign directly, or tap a <strong>player's name</strong> to mark Present and hit <strong>Auto-Shuffle</strong>.
        </div>

        <div class="tcppick-list" id="tcppick-list"></div>

        <div class="tcppick-grid-2" style="margin-top:4px;">
          <button type="button" class="tcppick-btn tcppick-btn-green" id="tcppick-load-match" style="padding:11px;">Load into New Match</button>
          <a href="#" target="_blank" rel="noopener" class="tcppick-btn tcppick-btn-wa" id="tcppick-wa-share" style="padding:11px;">Share to WhatsApp</a>
        </div>
      </div>
    </div>
  `;

  function mountView() {
    const main = document.getElementById('app-main');
    if (main && !document.getElementById('tcppick-view')) {
      main.insertAdjacentElement('afterend', view);
      document.getElementById('tcppick-name-A').value = teamAName;
      document.getElementById('tcppick-name-B').value = teamBName;
    }
  }

  function dedupeSort(list) {
    const map = new Map();
    (list || []).forEach(n => {
      const clean = String(n || '').trim().replace(/\s+/g, ' ');
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }

  function harvestExistingPlayers() {
    const found = [];
    const b = getBridge();
    const teams = (b && b.getTeams ? b.getTeams() : (() => {
      try { return JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]'); } catch (_) { return []; }
    })()) || [];
    teams.forEach(t => (t.players || []).forEach(p => found.push(p)));

    const matches = (b && b.getMatches ? b.getMatches() : (() => {
      try { return (JSON.parse(localStorage.getItem(STATE_KEY) || '{}').matches) || []; } catch (_) { return []; }
    })()) || [];
    matches.forEach(m => {
      if (m.squads) {
        (m.squads.A || []).forEach(p => found.push(p));
        (m.squads.B || []).forEach(p => found.push(p));
      }
      (m.innings || []).forEach(inn => {
        (inn.batters || []).forEach(bt => found.push(bt.name));
        (inn.bowlers || []).forEach(bw => found.push(bw.name));
      });
    });
    return dedupeSort(found);
  }

  function loadPool(forceCloud) {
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

    const b = getBridge();
    const info = b && b.getInfo ? b.getInfo() : null;
    const db = (info && info.db) || null;
    if (db && (!poolFetched || forceCloud)) {
      poolFetched = true;
      db.collection('tcp_cricket').doc('player_pool').get().then(snap => {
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
    const b = getBridge();
    const info = b && b.getInfo ? b.getInfo() : null;
    if (isAdminUser && info && info.db) {
      try {
        await info.db.collection('tcp_cricket').doc('player_pool').set({
          players: playerPool,
          updatedAt: Date.now()
        });
      } catch (err) {
        notifyToast('Could not sync player pool: ' + (err.message || err), true);
      }
    }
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

    const manageBtn = document.getElementById('tcppick-manage-btn');
    if (manageBtn) manageBtn.style.display = isAdminUser ? 'inline-block' : 'none';
    const addRow = document.getElementById('tcppick-add-row');
    if (addRow) addRow.style.display = isAdminUser ? 'flex' : 'none';
    const loadBtn = document.getElementById('tcppick-load-match');
    loadBtn.style.display = isAdminUser ? 'inline-block' : 'none';
  }

  function renderList() {
    const listEl = document.getElementById('tcppick-list');
    if (!listEl) return;
    const q = searchQuery.trim().toLowerCase();
    const filtered = playerPool.filter(p => !q || p.toLowerCase().includes(q));

    if (!filtered.length) {
      listEl.innerHTML = `<div style="text-align:center;color:var(--muted);font-size:12.5px;padding:18px;">No players found. Add players above to build your TCP master list.</div>`;
      updateSummary();
      return;
    }

    listEl.innerHTML = filtered.map(name => {
      const st = assignments[name] || '';
      const badge = st === 'P' ? '<span style="font-size:10px;color:var(--amber-bright);">✓ Present</span>' : '';
      const safe = esc(name);
      return `
        <div class="tcppick-row ${st ? 'state-' + st : ''}" data-player="${safe}">
          <button type="button" class="tcppick-name" data-act="toggle-P"><span>${safe}</span> ${badge}</button>
          <div class="tcppick-pills">
            <button type="button" class="tcppick-pill ${st === 'A' ? 'active-A' : ''}" data-act="set-A">${esc(teamAName || 'Team A')}</button>
            <button type="button" class="tcppick-pill ${st === 'B' ? 'active-B' : ''}" data-act="set-B">${esc(teamBName || 'Team B')}</button>
            ${manageMode && isAdminUser ? `<button type="button" class="tcppick-del" data-act="del" aria-label="Remove ${safe}">✕</button>` : ''}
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
      notifyToast('Assign at least a few players to Team A and Team B first.', true);
      return;
    }

    const b = getBridge();
    if (b && typeof b.loadSetupTeams === 'function') {
      closePickerTab();
      b.loadSetupTeams({
        teamA: teamAName || 'Team A',
        playersA: teamA,
        teamB: teamBName || 'Team B',
        playersB: teamB
      });
      notifyToast('Match-day teams loaded into Setup!');
      return;
    }

    // Fallback if bridge helper unavailable
    let teams = (b && b.getTeams ? b.getTeams().slice() : []);
    const upsertTeam = (name, players) => {
      const idx = teams.findIndex(t => t && t.name && t.name.toLowerCase() === name.toLowerCase());
      if (idx >= 0) {
        teams[idx] = Object.assign({}, teams[idx], { players, updatedAt: Date.now() });
        return teams[idx].id;
      }
      const id = 'team_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      teams.unshift({ id, name, players, updatedAt: Date.now() });
      return id;
    };
    const idA = upsertTeam(teamAName || 'Team A', teamA);
    const idB = upsertTeam(teamBName || 'Team B', teamB);
    if (b && typeof b.applyExternalTeamsUpdate === 'function') await b.applyExternalTeamsUpdate(teams);
    closePickerTab();
    const setupTab = document.getElementById('nav-setup');
    if (setupTab && !setupTab.classList.contains('hidden')) {
      setupTab.click();
      setTimeout(() => {
        const sA = document.querySelector('select[data-setup-load-team="A"]');
        if (sA) { sA.value = idA; sA.dispatchEvent(new Event('change', { bubbles: true })); }
        const sB = document.querySelector('select[data-setup-load-team="B"]');
        if (sB) { sB.value = idB; sB.dispatchEvent(new Event('change', { bubbles: true })); }
      }, 80);
    }
  }

  function syncPickerActive() {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.id === 'nav-more'));
    const tabBtn = document.getElementById('nav-picker');
    if (tabBtn) tabBtn.classList.add('active');
  }

  function openPickerTab() {
    mountView();
    loadPool(false);
    syncAdminFlag();
    isPickerOpen = true;
    const b = getBridge();
    if (b && typeof b.openView === 'function') {
      b.openView('picker');
    } else {
      const sheet = document.getElementById('more-sheet-backdrop');
      if (sheet) sheet.classList.remove('open');
      const main = document.getElementById('app-main');
      if (main) main.style.display = 'none';
      const tossView = document.getElementById('tcptoss-view');
      if (tossView) tossView.classList.remove('open');
    }
    view.classList.add('open');
    syncPickerActive();
    renderList();
    scrollTopSafe();
  }

  function closePickerTab() {
    isPickerOpen = false;
    manageMode = false;
    const mBtn = document.getElementById('tcppick-manage-btn');
    if (mBtn) mBtn.textContent = 'Edit Pool';
    view.classList.remove('open');
    const main = document.getElementById('app-main');
    if (main) main.style.display = '';
    const tabBtn = document.getElementById('nav-picker');
    if (tabBtn) tabBtn.classList.remove('active');
  }

  view.addEventListener('input', (e) => {
    if (e.target.id === 'tcppick-name-A') { teamAName = e.target.value.trim() || 'Team A'; saveDraft(); updateSummary(); }
    else if (e.target.id === 'tcppick-name-B') { teamBName = e.target.value.trim() || 'Team B'; saveDraft(); updateSummary(); }
    else if (e.target.id === 'tcppick-search') { searchQuery = e.target.value; renderList(); }
  });

  view.addEventListener('click', async (e) => {
    const id = e.target.id;
    if (id === 'tcppick-manage-btn') {
      if (!syncAdminFlag()) return;
      manageMode = !manageMode;
      e.target.textContent = manageMode ? 'Done' : 'Edit Pool';
      renderList();
      return;
    }
    if (id === 'tcppick-add-btn') {
      if (!syncAdminFlag()) {
        notifyToast('Admin sign-in required to add players to master pool', true);
        return;
      }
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
        saveDraft();
        savePool();
        renderList();
      }
      return;
    }
    if (id === 'tcppick-clear') {
      assignments = {};
      saveDraft();
      renderList();
      return;
    }
    if (id === 'tcppick-shuffle') {
      const active = playerPool.filter(p => assignments[p]);
      if (active.length < 2) {
        notifyToast('Tap at least 2 players to mark them Present before shuffling.', true);
        return;
      }
      for (let i = active.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [active[i], active[j]] = [active[j], active[i]];
      }
      const half = Math.ceil(active.length / 2);
      active.forEach((p, idx) => { assignments[p] = idx < half ? 'A' : 'B'; });
      saveDraft();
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
      if (!syncAdminFlag()) return;
      const ok = await askConfirm(`Remove "${player}" from the master player pool?`, { title: 'Remove Player', confirmText: 'Remove', danger: true });
      if (!ok) return;
      playerPool = playerPool.filter(p => p !== player);
      delete assignments[player];
      savePool();
    }
    saveDraft();
    renderList();
  });

  function injectPickerNav() {
    mountView();
    const grid = document.getElementById('more-sheet-grid');
    if (!grid) return;
    if (!document.getElementById('nav-picker')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'nav-picker';
      btn.className = 'more-tile';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg><span>Picker</span>';
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPickerTab();
      };
      const anchor = document.getElementById('nav-toss') || document.getElementById('tcppr-nav-btn') || document.getElementById('nav-setup');
      if (anchor) grid.insertBefore(btn, anchor);
      else grid.appendChild(btn);
    }
    if (isPickerOpen) syncPickerActive();
  }

  function onBridgeRender() {
    syncAdminFlag();
    injectPickerNav();
    if (isPickerOpen) updateSummary();
  }

  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('.nav-tab, .more-tile, .brand-btn');
    if (!navBtn || navBtn.id === 'nav-picker' || navBtn.id === 'nav-more' || navBtn.id === 'tcp-stats-nav-btn' || navBtn.id === 'tcppr-nav-btn' || navBtn.id === 'tcpr-manage-btn') return;
    if (isPickerOpen) closePickerTab();
  }, true);

  function boot() {
    const b = getBridge();
    if (b && typeof b.onRender === 'function') {
      if (!renderHooked) {
        syncAdminFlag();
        b.onRender(onBridgeRender);
        if (typeof b.registerView === 'function') {
          b.registerView('picker', closePickerTab);
        }
        renderHooked = true;
      }
      injectPickerNav();
      return;
    }
    if (++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 200);
    }
  }

  loadDraft();
  loadPool(false);
  injectPickerNav();
  boot();
})();