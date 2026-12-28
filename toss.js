/* =========================================================
   TCP Cricket — Standalone 3D Coin Toss Tab with Team Picker
   (Reduced-motion support, bridge-first teams, safe async)
   ========================================================= */
(function () {
  if (window.__TCP_TOSS_LOADED__) return;
  window.__TCP_TOSS_LOADED__ = true;

  const TEAMS_KEY = 'tcp_cricket_teams_v3';
  let savedTeams = [];
  let teamsFetched = false;
  let userChangedTeams = false;
  let isTossOpen = false;
  let isFlipping = false;
  let renderHooked = false;

  let teamAVal = 'Team A';
  let teamBVal = 'Team B';
  let teamAId = '';
  let teamBId = '';
  let customA = false;
  let customB = false;
  let callerSide = 'A';
  let calledFace = 'heads';
  let lastOutcome = null;
  let lastWinnerSide = null;
  let lastDecision = null;

  const style = document.createElement('style');
  style.textContent = `
    #tcptoss-view {
      max-width: 820px; margin: 0 auto; padding: 12px 10px calc(104px + env(safe-area-inset-bottom, 0px));
      display: none; font-family: system-ui, -apple-system, sans-serif;
    }
    #tcptoss-view.open { display: block; }

    .tcptoss-card {
      background: var(--card);
      border: 1px solid var(--border); border-radius: 20px; color: var(--text);
      overflow: hidden; box-shadow: var(--shadow-md);
    }
    .tcptoss-head {
      display: flex; justify-content: space-between; align-items: center;
      padding: 14px 16px; border-bottom: 1px solid var(--border);
      background: var(--card-2);
      font-weight: 800; font-size: 15px; color: var(--amber-bright);
    }
    .tcptoss-body { padding: 14px 16px 20px; display: flex; flex-direction: column; gap: 14px; }
    .tcptoss-label {
      font-size: 11px; font-weight: 800; text-transform: uppercase;
      letter-spacing: 0.06em; color: var(--muted); margin-bottom: 6px;
    }
    .tcptoss-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .tcptoss-select, .tcptoss-input {
      width: 100%; background: var(--input); border: 1px solid var(--border-light);
      border-radius: 10px; padding: 9px 10px; color: var(--text); font-size: 16px;
      font-weight: 700; outline: none;
    }
    .tcptoss-select:focus, .tcptoss-input:focus { border-color: var(--amber); }
    .tcptoss-input { margin-top: 6px; }

    .tcptoss-opt {
      padding: 10px; border-radius: 11px; background: var(--card-2);
      border: 1px solid var(--border-light); color: var(--text-sec); font-size: 12.5px; font-weight: 800;
      cursor: pointer; text-align: center; transition: all 0.15s ease;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .tcptoss-opt.active {
      background: var(--amber-bg); border-color: var(--amber); color: var(--amber-bright);
      box-shadow: 0 0 0 1px var(--amber-border);
    }

    /* 3D Coin Stage */
    .tcptoss-stage {
      position: relative; height: 225px; display: flex; flex-direction: column;
      align-items: center; justify-content: flex-end; padding-bottom: 22px;
      perspective: 1100px; overflow: visible;
    }
    .tcptoss-arc { position: relative; width: 136px; height: 136px; transform-style: preserve-3d; }
    .tcptoss-coin {
      position: relative; width: 136px; height: 136px;
      transform-style: preserve-3d;
      transform: rotateX(18deg) rotateY(-12deg);
    }
    .tcptoss-face {
      position: absolute; inset: 0; border-radius: 50%;
      backface-visibility: hidden; -webkit-backface-visibility: hidden;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background:
        radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.72) 0%, rgba(255, 255, 255, 0) 38%),
        conic-gradient(from 45deg, #ca8a04, #fef08a, #eab308, #a16207, #fde047, #ca8a04);
      border: 5px solid #b45309;
      box-shadow:
        inset 0 0 0 4px rgba(254, 240, 138, 0.75),
        inset 0 0 14px rgba(120, 53, 15, 0.85),
        0 2px 6px rgba(0, 0, 0, 0.45);
      color: #451a03; text-shadow: 0 1px 0 rgba(254, 249, 195, 0.75);
      user-select: none;
    }
    .tcptoss-face::before {
      content: ""; position: absolute; inset: 8px; border-radius: 50%;
      border: 2px dashed rgba(120, 53, 15, 0.55); pointer-events: none;
    }
    .tcptoss-heads { transform: translateZ(6px); }
    .tcptoss-tails { transform: rotateX(180deg) translateZ(6px); }
    .tcptoss-edge {
      position: absolute; inset: 0; border-radius: 50%;
      background: linear-gradient(90deg, #78350f, #d97706, #fef08a, #b45309, #78350f);
      border: 2px solid #92400e; pointer-events: none;
    }
    .tcptoss-emblem { font-size: 36px; line-height: 1; margin-bottom: 3px; }
    .tcptoss-face-title { font-size: 16px; font-weight: 900; letter-spacing: 0.14em; }
    .tcptoss-face-sub { font-size: 9px; font-weight: 900; letter-spacing: 0.12em; opacity: 0.8; margin-top: 2px; }
    .tcptoss-shadow {
      width: 116px; height: 18px; border-radius: 50%; margin-top: 14px;
      background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.55) 0%, rgba(0, 0, 0, 0) 72%);
      transform: scale(1); opacity: 0.85;
    }

    @keyframes tcptoss-launch {
      0%   { transform: translateY(0) scale(1); }
      38%  { transform: translateY(-110px) scale(1.22); }
      74%  { transform: translateY(0) scale(1); }
      84%  { transform: translateY(-16px) scale(1.04); }
      92%  { transform: translateY(0) scale(1); }
      96%  { transform: translateY(-5px) scale(1.01); }
      100% { transform: translateY(0) scale(1); }
    }
    @keyframes tcptoss-shadow-anim {
      0%   { transform: scale(1); opacity: 0.85; }
      38%  { transform: scale(0.45); opacity: 0.25; }
      74%  { transform: scale(1); opacity: 0.85; }
      84%  { transform: scale(0.82); opacity: 0.6; }
      100% { transform: scale(1); opacity: 0.85; }
    }
    @keyframes tcptoss-spin-heads {
      0%   { transform: rotateX(18deg) rotateY(-12deg) rotateZ(0deg); }
      74%  { transform: rotateX(1818deg) rotateY(8deg) rotateZ(4deg); }
      100% { transform: rotateX(1814deg) rotateY(-6deg) rotateZ(0deg); }
    }
    @keyframes tcptoss-spin-tails {
      0%   { transform: rotateX(18deg) rotateY(-12deg) rotateZ(0deg); }
      74%  { transform: rotateX(1998deg) rotateY(8deg) rotateZ(-4deg); }
      100% { transform: rotateX(1994deg) rotateY(-6deg) rotateZ(0deg); }
    }

    .tcptoss-arc.flipping { animation: tcptoss-launch 1.65s cubic-bezier(0.28, 0.84, 0.42, 1) forwards; }
    .tcptoss-shadow.flipping { animation: tcptoss-shadow-anim 1.65s cubic-bezier(0.28, 0.84, 0.42, 1) forwards; }
    .tcptoss-coin.flip-heads { animation: tcptoss-spin-heads 1.65s cubic-bezier(0.2, 0.78, 0.25, 1) forwards; }
    .tcptoss-coin.flip-tails { animation: tcptoss-spin-tails 1.65s cubic-bezier(0.2, 0.78, 0.25, 1) forwards; }

    @media (prefers-reduced-motion: reduce) {
      .tcptoss-arc.flipping, .tcptoss-shadow.flipping { animation: none !important; }
      .tcptoss-coin.flip-heads { animation: none !important; transform: rotateX(0deg); }
      .tcptoss-coin.flip-tails { animation: none !important; transform: rotateX(180deg); }
    }

    .tcptoss-flip-btn {
      width: 100%; padding: 13px; border-radius: 13px; border: none;
      background: linear-gradient(135deg, #facc15, #d97706); color: #1c1917;
      font-size: 14.5px; font-weight: 900; cursor: pointer;
      box-shadow: 0 6px 18px rgba(234, 179, 8, 0.35);
    }
    .tcptoss-flip-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .tcptoss-result-card {
      background: var(--emerald-bg); border: 1px solid var(--emerald-border);
      border-radius: 14px; padding: 14px; text-align: center;
      display: flex; flex-direction: column; gap: 10px;
    }
    .tcptoss-act-btn {
      padding: 10px; border-radius: 10px; border: none; font-size: 13px; font-weight: 900; cursor: pointer;
    }
    .tcptoss-bat { background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; }
    .tcptoss-bowl { background: linear-gradient(135deg, #0284c7, #0369a1); color: #ffffff; }
    .tcptoss-wa { background: var(--wa-green); color: #052e16; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
    .tcptoss-again { background: var(--subtle); color: var(--text-sec); border: 1px solid var(--border-light); padding: 8px; border-radius: 9px; font-size: 12px; font-weight: 700; cursor: pointer; }
  `;
  document.head.appendChild(style);

  let edgeLayersHtml = '';
  for (let z = -5; z <= 5; z++) {
    edgeLayersHtml += `<div class="tcptoss-edge" style="transform: translateZ(${z}px);"></div>`;
  }

  const view = document.createElement('section');
  view.id = 'tcptoss-view';
  view.setAttribute('aria-label', '3D Coin Toss');
  view.innerHTML = `
    <div class="tcptoss-card">
      <div class="tcptoss-head">
        <span style="display:inline-flex;align-items:center;gap:7px;">
          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v10M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-5 2-5 4a2.5 2.5 0 0 0 5 0"></path></svg>
          TCP Official 3D Coin Toss
        </span>
        <span style="font-size:11px;color:var(--muted);font-weight:700;">Fair 50/50 Random</span>
      </div>
      <div class="tcptoss-body">
        <div>
          <div class="tcptoss-label">1. Select Teams</div>
          <div class="tcptoss-grid-2">
            <div>
              <select id="tcptoss-sel-A" class="tcptoss-select" aria-label="Team A"></select>
              <input id="tcptoss-inp-A" class="tcptoss-input" placeholder="Team 1 Name" style="display:none;" />
            </div>
            <div>
              <select id="tcptoss-sel-B" class="tcptoss-select" aria-label="Team B"></select>
              <input id="tcptoss-inp-B" class="tcptoss-input" placeholder="Team 2 Name" style="display:none;" />
            </div>
          </div>
        </div>

        <div>
          <div class="tcptoss-label">2. Who is Calling the Toss?</div>
          <div class="tcptoss-grid-2">
            <button type="button" class="tcptoss-opt active" id="tcptoss-caller-A">Team A</button>
            <button type="button" class="tcptoss-opt" id="tcptoss-caller-B">Team B</button>
          </div>
        </div>

        <div>
          <div class="tcptoss-label">3. Captain's Call</div>
          <div class="tcptoss-grid-2">
            <button type="button" class="tcptoss-opt active" id="tcptoss-call-H">HEADS</button>
            <button type="button" class="tcptoss-opt" id="tcptoss-call-T">TAILS</button>
          </div>
        </div>

        <div class="tcptoss-stage">
          <div class="tcptoss-arc" id="tcptoss-arc">
            <div class="tcptoss-coin" id="tcptoss-coin">
              ${edgeLayersHtml}
              <div class="tcptoss-face tcptoss-heads">
                <div class="tcptoss-emblem">👑</div>
                <div class="tcptoss-face-title">HEADS</div>
                <div class="tcptoss-face-sub">TCP CRICKET</div>
              </div>
              <div class="tcptoss-face tcptoss-tails">
                <div class="tcptoss-emblem">🏏</div>
                <div class="tcptoss-face-title">TAILS</div>
                <div class="tcptoss-face-sub">TCP CRICKET</div>
              </div>
            </div>
          </div>
          <div class="tcptoss-shadow" id="tcptoss-shadow"></div>
        </div>

        <button type="button" class="tcptoss-flip-btn" id="tcptoss-flip-btn">FLIP COIN</button>
        <div id="tcptoss-result-wrap" style="display:none;"></div>
      </div>
    </div>
  `;

  function mountView() {
    const main = document.getElementById('app-main');
    if (main && !document.getElementById('tcptoss-view')) {
      main.insertAdjacentElement('afterend', view);
    }
  }

  let coinAudioCtx = null;
  let coinTimers = [];
  function clearCoinTimers() {
    coinTimers.forEach(id => clearTimeout(id));
    coinTimers = [];
  }
  function scrollTopSafe() {
    try { window.scrollTo(0, 0); } catch (_) {}
  }
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function getBridge() {
    return window.__TCP_SYNC_BRIDGE__ || null;
  }
  function prefersReducedMotion() {
    try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
  }

  function playCoinSound(type) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!coinAudioCtx || coinAudioCtx.state === 'closed') coinAudioCtx = new AudioCtx();
      if (coinAudioCtx.state === 'suspended') coinAudioCtx.resume().catch(() => {});
      const ctx = coinAudioCtx;
      const now = ctx.currentTime;
      const freqs = type === 'launch' ? [2900, 4850, 7100] : [2100, 3600];
      const dur = type === 'launch' ? 0.55 : 0.18;
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime((type === 'launch' ? 0.08 : 0.06) / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur);
      });
    } catch (_) {}
  }

  function loadSavedTeams() {
    const b = getBridge();
    const fromBridge = b && typeof b.getTeams === 'function' ? b.getTeams() : null;
    if (Array.isArray(fromBridge) && fromBridge.length) {
      savedTeams = fromBridge.slice();
      return;
    }
    try {
      const local = JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]');
      if (Array.isArray(local) && local.length) savedTeams = local;
    } catch (_) {}

    // One-time Firestore fallback only if bridge & localStorage are empty
    const db = b && b.getInfo ? b.getInfo().db : null;
    if (!savedTeams.length && db && !teamsFetched) {
      teamsFetched = true;
      db.collection('tcp_cricket').doc('teams').get().then((snap) => {
        if (snap.exists && Array.isArray(snap.data().teams) && snap.data().teams.length) {
          savedTeams = snap.data().teams;
          if (isTossOpen && !userChangedTeams) populateTeamDropdowns();
        }
      }).catch(() => {});
    }
  }

  function populateTeamDropdowns() {
    const selA = document.getElementById('tcptoss-sel-A');
    const selB = document.getElementById('tcptoss-sel-B');
    const inpA = document.getElementById('tcptoss-inp-A');
    const inpB = document.getElementById('tcptoss-inp-B');
    if (!selA || !selB) return;

    function buildOpts(selectedId, isCustom) {
      let html = savedTeams.map(t =>
        `<option value="${esc(t.id)}" ${!isCustom && t.id === selectedId ? 'selected' : ''}>${esc(t.name)}</option>`
      ).join('');
      html += `<option value="__CUSTOM__" ${isCustom || !savedTeams.length ? 'selected' : ''}>Custom team...</option>`;
      return html;
    }

    if (teamAId && !savedTeams.some(t => t.id === teamAId)) teamAId = '';
    if (teamBId && !savedTeams.some(t => t.id === teamBId)) teamBId = '';

    if (savedTeams.length && !teamAId && !customA) {
      teamAId = savedTeams[0].id;
      teamAVal = savedTeams[0].name;
    }
    if (savedTeams.length > 1 && !teamBId && !customB) {
      teamBId = savedTeams[1].id;
      teamBVal = savedTeams[1].name;
    } else if (!savedTeams.length) {
      customA = true;
      customB = true;
    }

    selA.innerHTML = buildOpts(teamAId, customA);
    selB.innerHTML = buildOpts(teamBId, customB);

    inpA.style.display = (customA || !savedTeams.length) ? 'block' : 'none';
    inpB.style.display = (customB || !savedTeams.length) ? 'block' : 'none';
    if (!inpA.value) inpA.value = teamAVal;
    if (!inpB.value) inpB.value = teamBVal;

    syncCallerButtons();
  }

  function syncCallerButtons() {
    const btnA = document.getElementById('tcptoss-caller-A');
    const btnB = document.getElementById('tcptoss-caller-B');
    if (btnA) {
      btnA.textContent = teamAVal || 'Team A';
      btnA.classList.toggle('active', callerSide === 'A');
    }
    if (btnB) {
      btnB.textContent = teamBVal || 'Team B';
      btnB.classList.toggle('active', callerSide === 'B');
    }
    const btnH = document.getElementById('tcptoss-call-H');
    const btnT = document.getElementById('tcptoss-call-T');
    if (btnH) btnH.classList.toggle('active', calledFace === 'heads');
    if (btnT) btnT.classList.toggle('active', calledFace === 'tails');
  }

  function resetCoinVisual() {
    const arc = document.getElementById('tcptoss-arc');
    const coin = document.getElementById('tcptoss-coin');
    const shadow = document.getElementById('tcptoss-shadow');
    if (!arc || !coin || !shadow) return;
    arc.classList.remove('flipping');
    shadow.classList.remove('flipping');
    coin.classList.remove('flip-heads', 'flip-tails');
    void coin.offsetWidth;
  }

  function syncTossActive() {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.id === 'nav-more'));
    const tabBtn = document.getElementById('nav-toss');
    if (tabBtn) tabBtn.classList.add('active');
  }

  function openTossTab() {
    mountView();
    loadSavedTeams();
    isTossOpen = true;
    const b = getBridge();
    if (b && typeof b.openView === 'function') {
      b.openView('toss');
    } else {
      const sheet = document.getElementById('more-sheet-backdrop');
      if (sheet) sheet.classList.remove('open');
      const main = document.getElementById('app-main');
      if (main) main.style.display = 'none';
      const pickerView = document.getElementById('tcppick-view');
      if (pickerView) pickerView.classList.remove('open');
    }
    view.classList.add('open');
    syncTossActive();
    populateTeamDropdowns();
    scrollTopSafe();
  }

  function closeTossTab() {
    clearCoinTimers();
    isFlipping = false;
    isTossOpen = false;
    view.classList.remove('open');
    const main = document.getElementById('app-main');
    if (main) main.style.display = '';
    const tabBtn = document.getElementById('nav-toss');
    if (tabBtn) tabBtn.classList.remove('active');
  }

  function applyToNewMatch(winnerSide, decision) {
    closeTossTab();
    const b = getBridge();
    const tA = !customA && teamAId ? savedTeams.find(t => t.id === teamAId) : null;
    const tB = !customB && teamBId ? savedTeams.find(t => t.id === teamBId) : null;
    if (b && typeof b.loadSetupTeams === 'function') {
      b.loadSetupTeams({
        teamA: tA ? tA.name : teamAVal,
        playersA: tA && Array.isArray(tA.players) ? tA.players.slice() : null,
        teamB: tB ? tB.name : teamBVal,
        playersB: tB && Array.isArray(tB.players) ? tB.players.slice() : null,
        tossWinner: winnerSide,
        tossDecision: decision
      });
      return;
    }

    const setupTab = document.getElementById('nav-setup');
    if (!setupTab || setupTab.classList.contains('hidden')) return;
    setupTab.click();
    setTimeout(() => {
      if (tA) {
        const sA = document.querySelector('select[data-setup-load-team="A"]');
        if (sA) { sA.value = teamAId; sA.dispatchEvent(new Event('change', { bubbles: true })); }
      } else {
        const iA = document.querySelector('input[data-setup-field="teamA"]');
        if (iA) { iA.value = teamAVal; iA.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      if (tB) {
        const sB = document.querySelector('select[data-setup-load-team="B"]');
        if (sB) { sB.value = teamBId; sB.dispatchEvent(new Event('change', { bubbles: true })); }
      } else {
        const iB = document.querySelector('input[data-setup-field="teamB"]');
        if (iB) { iB.value = teamBVal; iB.dispatchEvent(new Event('input', { bubbles: true })); }
      }
      const winSel = document.querySelector('select[data-setup-field="tossWinner"]');
      if (winSel) { winSel.value = winnerSide; winSel.dispatchEvent(new Event('change', { bubbles: true })); }
      const decSel = document.querySelector('select[data-setup-field="tossDecision"]');
      if (decSel) { decSel.value = decision; decSel.dispatchEvent(new Event('change', { bubbles: true })); }
    }, 80);
  }

  function renderResultCard() {
    const resWrap = document.getElementById('tcptoss-result-wrap');
    const winnerName = lastWinnerSide === 'A' ? teamAVal : teamBVal;
    const isAdminVisible = (() => {
      const el = document.getElementById('nav-setup');
      return el && !el.classList.contains('hidden');
    })();

    if (!lastDecision) {
      resWrap.innerHTML = `
        <div class="tcptoss-result-card">
          <div>
            <div style="font-size:11.5px;font-weight:800;color:var(--amber-bright);letter-spacing:0.06em;">IT'S ${esc(lastOutcome.toUpperCase())}!</div>
            <div style="font-size:17px;font-weight:900;color:var(--emerald-bright);margin-top:2px;">${esc(winnerName)} won the toss!</div>
            <div style="font-size:12px;color:var(--text-sec);margin-top:3px;">What did ${esc(winnerName)} choose?</div>
          </div>
          <div class="tcptoss-grid-2">
            <button type="button" class="tcptoss-act-btn tcptoss-bat" id="tcptoss-choose-bat">Bat First</button>
            <button type="button" class="tcptoss-act-btn tcptoss-bowl" id="tcptoss-choose-bowl">Bowl First</button>
          </div>
          <button type="button" class="tcptoss-again" id="tcptoss-again">↻ Flip Again</button>
        </div>
      `;
      document.getElementById('tcptoss-choose-bat').onclick = () => { lastDecision = 'bat'; renderResultCard(); };
      document.getElementById('tcptoss-choose-bowl').onclick = () => { lastDecision = 'bowl'; renderResultCard(); };
    } else {
      const decLabel = lastDecision === 'bat' ? 'Bat First' : 'Bowl First';
      const waText = `🪙 *TCP Official Toss Update*\n*${teamAVal}* vs *${teamBVal}*\n\n🏆 *${winnerName}* won the toss (${lastOutcome.toUpperCase()}) and elected to *${decLabel}*!`;
      const waUrl = 'https://wa.me/?text=' + encodeURIComponent(waText);

      resWrap.innerHTML = `
        <div class="tcptoss-result-card">
          <div>
            <div style="font-size:11.5px;font-weight:800;color:var(--amber-bright);letter-spacing:0.06em;">TOSS OFFICIAL</div>
            <div style="font-size:16px;font-weight:900;color:var(--emerald-bright);margin-top:2px;">${esc(winnerName)} won the toss</div>
            <div style="font-size:13px;font-weight:800;color:var(--text);margin-top:3px;">Elected to ${decLabel}</div>
          </div>
          ${isAdminVisible ? `<button type="button" class="tcptoss-act-btn tcptoss-bat" id="tcptoss-use-match">Start New Match with This Toss</button>` : ''}
          <div class="tcptoss-grid-2">
            <a href="${waUrl}" target="_blank" rel="noopener" class="tcptoss-act-btn tcptoss-wa">Share on WhatsApp</a>
            <button type="button" class="tcptoss-again" id="tcptoss-again">↻ New Toss</button>
          </div>
        </div>
      `;
      if (isAdminVisible) {
        document.getElementById('tcptoss-use-match').onclick = () => applyToNewMatch(lastWinnerSide, lastDecision);
      }
    }

    document.getElementById('tcptoss-again').onclick = () => {
      clearCoinTimers();
      lastOutcome = null;
      lastWinnerSide = null;
      lastDecision = null;
      resWrap.style.display = 'none';
      const btn = document.getElementById('tcptoss-flip-btn');
      btn.style.display = 'block';
      btn.disabled = false;
      resetCoinVisual();
    };
  }

  view.addEventListener('change', (e) => {
    const id = e.target.id;
    userChangedTeams = true;
    if (id === 'tcptoss-sel-A') {
      if (e.target.value === '__CUSTOM__') {
        customA = true; teamAId = '';
        document.getElementById('tcptoss-inp-A').style.display = 'block';
        teamAVal = document.getElementById('tcptoss-inp-A').value.trim() || 'Team A';
      } else {
        customA = false; teamAId = e.target.value;
        const found = savedTeams.find(t => t.id === teamAId);
        teamAVal = found ? found.name : 'Team A';
        document.getElementById('tcptoss-inp-A').style.display = 'none';
      }
      syncCallerButtons();
    } else if (id === 'tcptoss-sel-B') {
      if (e.target.value === '__CUSTOM__') {
        customB = true; teamBId = '';
        document.getElementById('tcptoss-inp-B').style.display = 'block';
        teamBVal = document.getElementById('tcptoss-inp-B').value.trim() || 'Team B';
      } else {
        customB = false; teamBId = e.target.value;
        const found = savedTeams.find(t => t.id === teamBId);
        teamBVal = found ? found.name : 'Team B';
        document.getElementById('tcptoss-inp-B').style.display = 'none';
      }
      syncCallerButtons();
    }
  });

  view.addEventListener('input', (e) => {
    userChangedTeams = true;
    if (e.target.id === 'tcptoss-inp-A') {
      teamAVal = e.target.value.trim() || 'Team A';
      syncCallerButtons();
    } else if (e.target.id === 'tcptoss-inp-B') {
      teamBVal = e.target.value.trim() || 'Team B';
      syncCallerButtons();
    }
  });

  view.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || isFlipping) return;
    if (btn.id === 'tcptoss-caller-A') { callerSide = 'A'; syncCallerButtons(); }
    else if (btn.id === 'tcptoss-caller-B') { callerSide = 'B'; syncCallerButtons(); }
    else if (btn.id === 'tcptoss-call-H') { calledFace = 'heads'; syncCallerButtons(); }
    else if (btn.id === 'tcptoss-call-T') { calledFace = 'tails'; syncCallerButtons(); }
    else if (btn.id === 'tcptoss-flip-btn') {
      clearCoinTimers();
      isFlipping = true;
      lastDecision = null;
      btn.disabled = true;
      const resWrap = document.getElementById('tcptoss-result-wrap');
      resWrap.style.display = 'none';

      resetCoinVisual();
      playCoinSound('launch');
      try { if (navigator.vibrate) navigator.vibrate(25); } catch (_) {}

      let outcome = 'heads';
      if (window.crypto && crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        crypto.getRandomValues(buf);
        outcome = (buf[0] % 2 === 0) ? 'heads' : 'tails';
      } else {
        outcome = Math.random() < 0.5 ? 'heads' : 'tails';
      }

      document.getElementById('tcptoss-arc').classList.add('flipping');
      document.getElementById('tcptoss-shadow').classList.add('flipping');
      document.getElementById('tcptoss-coin').classList.add(outcome === 'heads' ? 'flip-heads' : 'flip-tails');

      const reduced = prefersReducedMotion();
      if (!reduced) {
        coinTimers.push(setTimeout(() => {
          playCoinSound('land');
          try { if (navigator.vibrate) navigator.vibrate([18, 40, 12]); } catch (_) {}
        }, 1220));
      }

      coinTimers.push(setTimeout(() => {
        isFlipping = false;
        lastOutcome = outcome;
        const callerWon = (outcome === calledFace);
        lastWinnerSide = callerWon ? callerSide : (callerSide === 'A' ? 'B' : 'A');
        btn.style.display = 'none';
        resWrap.style.display = 'block';
        renderResultCard();
      }, reduced ? 120 : 1680));
    }
  });

  function injectTossNav() {
    mountView();
    const grid = document.getElementById('more-sheet-grid');
    if (!grid) return;

    if (!document.getElementById('nav-toss')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'nav-toss';
      btn.className = 'more-tile';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v10M9.5 9.5a2.5 2.5 0 0 1 5 0c0 2-5 2-5 4a2.5 2.5 0 0 0 5 0"></path></svg><span>Coin Toss</span>';
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openTossTab();
      };
      const anchor = document.getElementById('tcppr-nav-btn') || document.getElementById('nav-setup');
      if (anchor) grid.insertBefore(btn, anchor);
      else grid.appendChild(btn);
    }

    if (isTossOpen) syncTossActive();
  }

  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('.nav-tab, .more-tile, .brand-btn');
    if (!navBtn || navBtn.id === 'nav-toss' || navBtn.id === 'nav-more' || navBtn.id === 'tcp-stats-nav-btn' || navBtn.id === 'tcppr-nav-btn' || navBtn.id === 'tcpr-manage-btn') return;
    if (isTossOpen) closeTossTab();
  }, true);

  loadSavedTeams();
  injectTossNav();
  (function hookTossMount(tries) {
    const b = getBridge();
    if (b && typeof b.onRender === 'function') {
      if (!renderHooked) {
        b.onRender(injectTossNav);
        if (typeof b.registerView === 'function') {
          b.registerView('toss', closeTossTab);
        }
        renderHooked = true;
      }
      injectTossNav();
    } else if (tries < 25) {
      setTimeout(() => hookTossMount(tries + 1), 200);
    }
  })(0);
})();