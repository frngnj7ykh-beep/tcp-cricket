/* =========================================================
   TCP Cricket — Hand Over Bat, Batter Change & Full Squad
   (Zero MutationObserver, sync-bridge & lock aware, XSS-safe,
    real admin check, undo snapshot, Escape/ARIA)
   ========================================================= */
(function () {
  if (window.__TCP_BATTER_FIX_LOADED__) return;
  window.__TCP_BATTER_FIX_LOADED__ = true;

  const STATE_KEY = 'tcp_cricket_state_v3';
  const TEAMS_KEY = 'tcp_cricket_teams_v3';
  const MAX_BOOT_RETRIES = 25;
  let bootAttempts = 0;
  let renderHooked = false;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getBridge() {
    return window.__TCP_SYNC_BRIDGE__ || null;
  }

  function isAdminUI() {
    const b = getBridge();
    if (b && typeof b.getInfo === 'function') return Boolean(b.getInfo().isAdminUI);
    return false;
  }

  function isLockedByOther() {
    return Boolean(window.TCPSyncGuard && typeof window.TCPSyncGuard.isLockedByOther === 'function' && window.TCPSyncGuard.isLockedByOther());
  }

  function notifyToast(msg, isErr) {
    const b = getBridge();
    if (b && typeof b.toast === 'function') b.toast(msg, Boolean(isErr));
  }

  const style = document.createElement('style');
  style.textContent = `
    .tcpbf-btn {
      margin-left: auto; padding: 3px 8px; font-size: 10.5px; font-weight: 800;
      border-radius: 999px; background: var(--subtle); color: var(--text-sec);
      border: 1px solid var(--border-light); cursor: pointer; flex-shrink: 0;
      transition: border-color 0.15s ease, color 0.15s ease;
    }
    .tcpbf-btn:hover { border-color: var(--emerald); color: var(--emerald-bright); }
    .tcpbf-handover-btn {
      width: 100%; padding: 9px 12px; border-radius: 11px;
      background: var(--amber-bg); border: 1px solid var(--amber-border);
      color: var(--amber-bright); font-size: 12.5px; font-weight: 800;
      display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer;
    }
    .tcpbf-handover-btn svg { width: 15px; height: 15px; flex-shrink: 0; }
    #tcpbf-modal { position: fixed; inset: 0; z-index: 10020; background: rgba(2,6,23,0.72); backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; padding: 14px; font-family: system-ui, -apple-system, sans-serif; }
    #tcpbf-modal.open { display: flex; }
    .tcpbf-box { width: 100%; max-width: 440px; max-height: 86dvh; max-height: 86vh; display: flex; flex-direction: column; background: var(--card); border: 1px solid var(--border-light); border-radius: 18px; color: var(--text); overflow: hidden; box-shadow: var(--shadow-lg); }
    .tcpbf-head { display: flex; justify-content: space-between; align-items: center; padding: 13px 16px; border-bottom: 1px solid var(--border); font-weight: 800; font-size: 15px; }
    .tcpbf-close { background: var(--subtle); color: var(--text); border: 1px solid var(--border); border-radius: 9px; width: 30px; height: 30px; font-size: 14px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .tcpbf-body { padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px)); overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
    .tcpbf-banner { background: var(--amber-bg); border: 1px solid var(--amber-border); border-radius: 11px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 700; color: var(--amber-bright); }
    .tcpbf-retire-btn { background: var(--emerald-dark); color: #ffffff; border: none; border-radius: 8px; padding: 6px 10px; font-size: 11.5px; font-weight: 800; cursor: pointer; white-space: nowrap; }
    .tcpbf-toggle-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .tcpbf-toggle { padding: 8px; border-radius: 10px; background: var(--card-2); border: 1px solid var(--border-light); color: var(--text-sec); font-size: 12px; font-weight: 700; cursor: pointer; text-align: center; }
    .tcpbf-toggle.active { background: var(--amber-bg); border-color: var(--amber); color: var(--amber-bright); }
    .tcpbf-row { width: 100%; padding: 9px 12px; border-radius: 11px; background: var(--card-2); border: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; color: var(--text); cursor: pointer; }
    .tcpbf-row:hover:not(:disabled) { border-color: var(--emerald); }
    .tcpbf-row:disabled { opacity: 0.45; cursor: not-allowed; }
    .tcpbf-tag { font-size: 10px; font-weight: 800; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
    .tcpbf-add { display: flex; gap: 6px; margin-top: 4px; }
    .tcpbf-inp { flex: 1; background: var(--input); border: 1px solid var(--border-light); border-radius: 10px; padding: 8px 10px; color: var(--text); font-size: 16px; }
    .tcpbf-add-btn { background: var(--emerald-dark); color: #ffffff; border: none; border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: 800; cursor: pointer; }
  `;
  document.head.appendChild(style);

  const modal = document.createElement('div');
  modal.id = 'tcpbf-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Change Batter');
  modal.innerHTML = `<div class="tcpbf-box"><div class="tcpbf-head"><span id="tcpbf-title">Change Batter</span><button type="button" class="tcpbf-close" id="tcpbf-close" aria-label="Close">✕</button></div><div class="tcpbf-body" id="tcpbf-body"></div></div>`;
  document.body.appendChild(modal);

  function closeModal() {
    modal.classList.remove('open');
  }

  document.getElementById('tcpbf-close').onclick = closeModal;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  function readState() {
    const b = getBridge();
    if (b && typeof b.getStateSnapshot === 'function') return b.getStateSnapshot();
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || '{}'); } catch (_) { return {}; }
  }

  function getSavedTeamPlayers(teamName) {
    const b = getBridge();
    let teams = [];
    if (b && typeof b.getTeams === 'function') teams = b.getTeams();
    else {
      try { teams = JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]'); } catch (_) { teams = []; }
    }
    const found = (teams || []).find(t => t && t.name && t.name.toLowerCase() === String(teamName || '').toLowerCase());
    return found && Array.isArray(found.players) ? found.players : [];
  }

  function getFullBattingSquad(m, inn) {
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
    return allNames;
  }

  async function saveState(data, toastMsg) {
    const b = getBridge();
    if (b && typeof b.applyExternalMatchUpdate === 'function') {
      await b.applyExternalMatchUpdate(data.matches || [], data.activeMatchId || null, toastMsg ? { toast: toastMsg } : undefined);
      return;
    }
    const now = Date.now();
    const active = (data.matches || []).find(m => m.id === data.activeMatchId) || (data.matches || [])[0];
    if (active) active.updatedAt = now;
    try { localStorage.setItem(STATE_KEY, JSON.stringify(data)); } catch (_) {}
  }

  function openHandOverModal(selectedRole) {
    if (!isAdminUI()) return;
    if (isLockedByOther()) {
      notifyToast('Another admin is scoring live — tap Take Over first', true);
      return;
    }
    const role = selectedRole || 'striker';
    const data = readState();
    const m = (data.matches || []).find(x => x.id === data.activeMatchId) || (data.matches || [])[0];
    if (!m || m.status !== 'live') return;
    const inn = m.innings[m.currentInnings];
    const striker = inn.batters[inn.strikerIdx] || { name: 'Striker', runs: 0 };
    const nonStriker = inn.batters[inn.nonStrikerIdx] || { name: 'Non-Striker', runs: 0 };
    const activeNames = [striker.name.toLowerCase(), nonStriker.name.toLowerCase()];
    const allNames = getFullBattingSquad(m, inn);

    document.getElementById('tcpbf-title').textContent = 'Hand Over Bat';
    const body = document.getElementById('tcpbf-body');
    body.innerHTML = `
      <div style="font-size:11.5px;color:var(--muted);">1. Who is stepping off (Not Out)?</div>
      <div class="tcpbf-toggle-row">
        <button type="button" class="tcpbf-toggle ${role === 'striker' ? 'active' : ''}" id="tcpbf-ho-str">${esc(striker.name)} * (${Number(striker.runs) || 0})</button>
        <button type="button" class="tcpbf-toggle ${role === 'nonstriker' ? 'active' : ''}" id="tcpbf-ho-non">${esc(nonStriker.name)} (${Number(nonStriker.runs) || 0})</button>
      </div>
      <div style="font-size:11.5px;color:var(--muted);margin-top:4px;">2. Tap next player coming in to bat:</div>
      <div id="tcpbf-list" style="display:flex;flex-direction:column;gap:6px;"></div>
      <div class="tcpbf-add">
        <input id="tcpbf-late-inp" class="tcpbf-inp" placeholder="+ Add new player..." />
        <button type="button" class="tcpbf-add-btn" id="tcpbf-late-btn">Add &amp; Bat</button>
      </div>
    `;

    document.getElementById('tcpbf-ho-str').onclick = () => openHandOverModal('striker');
    document.getElementById('tcpbf-ho-non').onclick = () => openHandOverModal('nonstriker');

    const listEl = document.getElementById('tcpbf-list');
    allNames.forEach(name => {
      if (activeNames.includes(name.toLowerCase())) return;
      const ex = inn.batters.find(b => b.name.toLowerCase() === name.toLowerCase());
      const isDismissed = Boolean(ex && ex.out && !ex.retiredHurt);
      let tagText = 'Yet to Bat', tagStyle = 'background:var(--emerald-bg);color:var(--emerald-bright);';
      let sub = '0 (0b)';
      if (ex) {
        sub = `${Number(ex.runs) || 0} (${Number(ex.balls) || 0}b)`;
        if (ex.retiredHurt) { tagText = 'Retired — Return'; tagStyle = 'background:var(--amber-bg);color:var(--amber-bright);'; }
        else if (isDismissed) { tagText = 'Out'; tagStyle = 'background:var(--rose-bg);color:var(--rose-bright);'; }
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tcpbf-row';
      btn.disabled = isDismissed;
      btn.innerHTML = `<div><div style="font-weight:700;font-size:13.5px;">${esc(name)}</div><div style="font-size:11px;color:var(--muted);">${esc(sub)}</div></div><span class="tcpbf-tag" style="${tagStyle}">${esc(tagText)}</span>`;
      if (!isDismissed) btn.onclick = () => selectBatter(role, name, true);
      listEl.appendChild(btn);
    });

    document.getElementById('tcpbf-late-btn').onclick = () => {
      const val = (document.getElementById('tcpbf-late-inp').value || '').trim();
      if (val) selectBatter(role, val, true);
    };

    modal.classList.add('open');
  }

  function openBatterPicker(role) {
    if (!isAdminUI()) return;
    if (isLockedByOther()) {
      notifyToast('Another admin is scoring live — tap Take Over first', true);
      return;
    }
    const data = readState();
    const m = (data.matches || []).find(x => x.id === data.activeMatchId) || (data.matches || [])[0];
    if (!m || m.status !== 'live') return;
    const inn = m.innings[m.currentInnings];
    const targetIdx = role === 'nonstriker' ? inn.nonStrikerIdx : inn.strikerIdx;
    const otherIdx = role === 'nonstriker' ? inn.strikerIdx : inn.nonStrikerIdx;
    const curBat = inn.batters[targetIdx] || { name: 'Batter' };
    const otherName = inn.batters[otherIdx] ? inn.batters[otherIdx].name.toLowerCase() : '';
    const allNames = getFullBattingSquad(m, inn);

    document.getElementById('tcpbf-title').textContent = `Change Batter (${curBat.name})`;
    const body = document.getElementById('tcpbf-body');
    body.innerHTML = `
      <div class="tcpbf-banner">
        <span>Stepping off so someone else can bat?</span>
        <button type="button" class="tcpbf-retire-btn" id="tcpbf-retire-now">Hand Over Bat</button>
      </div>
      <div style="font-size:11.5px;color:var(--muted);">Or fix wrong batter from <strong>${esc(inn.battingTeam)}</strong>:</div>
      <div id="tcpbf-list" style="display:flex;flex-direction:column;gap:6px;"></div>
      <div class="tcpbf-add">
        <input id="tcpbf-late-inp" class="tcpbf-inp" placeholder="+ Add late player..." />
        <button type="button" class="tcpbf-add-btn" id="tcpbf-late-btn">Add &amp; Bat</button>
      </div>
    `;

    const listEl = document.getElementById('tcpbf-list');
    allNames.forEach(name => {
      if (name.toLowerCase() === otherName) return;
      const ex = inn.batters.find(b => b.name.toLowerCase() === name.toLowerCase());
      const isDismissed = Boolean(ex && ex.out && !ex.retiredHurt);
      let tagText = 'Yet to Bat', tagStyle = 'background:var(--emerald-bg);color:var(--emerald-bright);';
      let sub = '0 (0b)';
      if (ex) {
        sub = `${Number(ex.runs) || 0} (${Number(ex.balls) || 0}b)`;
        if (ex.retiredHurt) { tagText = 'Retired — Return'; tagStyle = 'background:var(--amber-bg);color:var(--amber-bright);'; }
        else if (isDismissed) { tagText = 'Out'; tagStyle = 'background:var(--rose-bg);color:var(--rose-bright);'; }
        else if (name.toLowerCase() === curBat.name.toLowerCase()) { tagText = 'Current'; tagStyle = 'background:var(--sky-bg);color:var(--sky);'; }
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tcpbf-row';
      btn.disabled = isDismissed;
      btn.innerHTML = `<div><div style="font-weight:700;font-size:13.5px;">${esc(name)}</div><div style="font-size:11px;color:var(--muted);">${esc(sub)}</div></div><span class="tcpbf-tag" style="${tagStyle}">${esc(tagText)}</span>`;
      if (!isDismissed) btn.onclick = () => selectBatter(role, name, false);
      listEl.appendChild(btn);
    });

    document.getElementById('tcpbf-retire-now').onclick = () => openHandOverModal(role);
    document.getElementById('tcpbf-late-btn').onclick = () => {
      const val = (document.getElementById('tcpbf-late-inp').value || '').trim();
      if (val) selectBatter(role, val, false);
    };

    modal.classList.add('open');
  }

  async function selectBatter(role, playerName, retireOutgoing) {
    if (!isAdminUI()) return;
    if (isLockedByOther()) {
      notifyToast('Another admin is scoring live — tap Take Over first', true);
      return;
    }
    const data = readState();
    const m = (data.matches || []).find(x => x.id === data.activeMatchId) || (data.matches || [])[0];
    if (!m || m.status !== 'live') return;
    const inn = m.innings[m.currentInnings];
    const clean = String(playerName || '').replace(/\s+/g, ' ').trim();
    if (!clean) return;

    const outIdx = role === 'nonstriker' ? inn.nonStrikerIdx : inn.strikerIdx;
    const otherIdx = role === 'nonstriker' ? inn.strikerIdx : inn.nonStrikerIdx;
    const otherName = inn.batters[otherIdx] ? inn.batters[otherIdx].name.toLowerCase() : '';
    const outName = inn.batters[outIdx] ? inn.batters[outIdx].name.toLowerCase() : '';
    if (clean.toLowerCase() === otherName) return;
    if (retireOutgoing && clean.toLowerCase() === outName) return;

    let exIdx = inn.batters.findIndex(b => b.name.toLowerCase() === clean.toLowerCase());
    if (exIdx >= 0 && inn.batters[exIdx].out && !inn.batters[exIdx].retiredHurt) {
      return;
    }

    if (window.TCPSyncGuard && typeof window.TCPSyncGuard.claimLock === 'function') {
      window.TCPSyncGuard.claimLock(false);
    }

    const bridge = getBridge();
    if (bridge && typeof bridge.pushUndoSnapshot === 'function') {
      bridge.pushUndoSnapshot(inn);
    }

    if (retireOutgoing) {
      if (inn.batters[outIdx] && !inn.batters[outIdx].out) {
        inn.batters[outIdx].out = true;
        inn.batters[outIdx].retiredHurt = true;
        inn.batters[outIdx].dismissal = 'retired (not out)';
      }
      inn.partnershipRuns = 0;
      inn.partnershipBalls = 0;
    }

    if (!m.squads) m.squads = { A: [], B: [] };
    if (!Array.isArray(m.squads[inn.battingSide])) m.squads[inn.battingSide] = [];
    if (!m.squads[inn.battingSide].some(p => p.toLowerCase() === clean.toLowerCase())) {
      m.squads[inn.battingSide].push(clean);
    }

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

    closeModal();
    await saveState(data, retireOutgoing ? `${clean} in (previous batter retired)` : `Batter changed to ${clean}`);
  }

  function injectButtons() {
    if (!isAdminUI()) return;
    const keypad = document.querySelector('.keypad-card');
    if (!keypad) return;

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

    if (!keypad.querySelector('.tcpbf-handover-btn')) {
      const hoBtn = document.createElement('button');
      hoBtn.type = 'button';
      hoBtn.className = 'tcpbf-handover-btn';
      hoBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"></path><path d="M4 20L21 3"></path><path d="M21 16v5h-5"></path><path d="M15 15l6 6"></path><path d="M4 4l5 5"></path></svg><span>Hand Over Bat (Retire &amp; Next Batter)</span>';
      hoBtn.onclick = () => openHandOverModal('striker');
      keypad.appendChild(hoBtn);
    }
  }

  function boot() {
    const b = getBridge();
    if (b && typeof b.onRender === 'function') {
      if (!renderHooked) {
        b.onRender(injectButtons);
        if (typeof b.registerOverlay === 'function') {
          b.registerOverlay('tcpbf-modal', closeModal);
        }
        renderHooked = true;
      }
      injectButtons();
      return;
    }
    if (++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 200);
    }
  }

  boot();
})();