/* =========================================================
   TCP Cricket — Realistic 3D Coin Toss Add-On
   Add 'toss.js' to the auto-loader array in index.html
   ========================================================= */
(function () {
  if (window.__TCP_TOSS_LOADED__) return;
  window.__TCP_TOSS_LOADED__ = true;

  const style = document.createElement('style');
  style.textContent = `
    .tcptoss-trigger {
      width: 100%; padding: 10px 14px; border-radius: 12px;
      background: linear-gradient(135deg, rgba(234, 179, 8, 0.22), rgba(180, 83, 9, 0.18));
      border: 1px solid rgba(250, 204, 21, 0.45);
      color: #fde047; font-size: 13px; font-weight: 800;
      display: flex; align-items: center; justify-content: center; gap: 8px;
      cursor: pointer; box-shadow: 0 4px 14px rgba(234, 179, 8, 0.14);
    }
    .tcptoss-trigger:active { transform: scale(0.98); }

    #tcptoss-modal {
      position: fixed; inset: 0; z-index: 10030;
      background: rgba(2, 6, 23, 0.92); backdrop-filter: blur(8px);
      display: none; align-items: center; justify-content: center; padding: 14px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #tcptoss-modal.open { display: flex; }

    .tcptoss-box {
      width: 100%; max-width: 420px; background: radial-gradient(circle at top, #17253e 0%, #0b1120 75%);
      border: 1px solid #334155; border-radius: 20px; color: #f8fafc;
      overflow: hidden; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
    }
    .tcptoss-head {
      display: flex; justify-content: space-between; align-items: center;
      padding: 13px 16px; border-bottom: 1px solid rgba(51, 65, 85, 0.7);
      font-weight: 900; font-size: 15px; color: #fde047;
    }
    .tcptoss-close {
      background: #1f2937; color: #f8fafc; border: none; border-radius: 8px;
      width: 30px; height: 30px; font-size: 15px; cursor: pointer;
    }
    .tcptoss-body { padding: 14px 16px 18px; display: flex; flex-direction: column; gap: 12px; }
    .tcptoss-label { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #94a3b8; margin-bottom: 5px; }

    .tcptoss-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .tcptoss-opt {
      padding: 9px 10px; border-radius: 11px; background: #0d1526;
      border: 1px solid #334155; color: #cbd5e1; font-size: 12.5px; font-weight: 800;
      cursor: pointer; text-align: center; transition: all 0.15s ease;
    }
    .tcptoss-opt.active {
      background: rgba(234, 179, 8, 0.18); border-color: #facc15; color: #fef08a;
      box-shadow: 0 0 0 1px rgba(250, 204, 21, 0.35);
    }

    /* 3D Coin Stage */
    .tcptoss-stage {
      position: relative; height: 220px; display: flex; flex-direction: column;
      align-items: center; justify-content: flex-end; padding-bottom: 24px;
      perspective: 1100px; overflow: visible;
    }
    .tcptoss-arc {
      position: relative; width: 132px; height: 132px;
      transform-style: preserve-3d;
    }
    .tcptoss-coin {
      position: relative; width: 132px; height: 132px;
      transform-style: preserve-3d;
      transform: rotateX(18deg) rotateY(-12deg);
    }

    /* 3D Metallic Faces */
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

    /* True 3D Coin Thickness (Stacked Metallic Edge Layers) */
    .tcptoss-edge {
      position: absolute; inset: 0; border-radius: 50%;
      background: linear-gradient(90deg, #78350f, #d97706, #fef08a, #b45309, #78350f);
      border: 2px solid #92400e; pointer-events: none;
    }

    .tcptoss-emblem { font-size: 34px; line-height: 1; margin-bottom: 3px; filter: drop-shadow(0 1px 1px rgba(254,249,195,0.65)); }
    .tcptoss-face-title { font-size: 16px; font-weight: 900; letter-spacing: 0.14em; }
    .tcptoss-face-sub { font-size: 9px; font-weight: 900; letter-spacing: 0.12em; opacity: 0.8; margin-top: 2px; }

    /* Dynamic Ground Shadow */
    .tcptoss-shadow {
      width: 112px; height: 18px; border-radius: 50%; margin-top: 14px;
      background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.7) 0%, rgba(0, 0, 0, 0) 72%);
      transform: scale(1); opacity: 0.85;
    }

    /* Realistic Upward Toss + Bounce Animations */
    @keyframes tcptoss-launch {
      0%   { transform: translateY(0) scale(1); }
      38%  { transform: translateY(-108px) scale(1.22); }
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

    .tcptoss-result-card {
      background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.4);
      border-radius: 13px; padding: 12px; text-align: center;
      display: flex; flex-direction: column; gap: 10px;
    }
    .tcptoss-flip-btn {
      width: 100%; padding: 12px; border-radius: 12px; border: none;
      background: linear-gradient(135deg, #facc15, #d97706); color: #1c1917;
      font-size: 14px; font-weight: 900; cursor: pointer;
      box-shadow: 0 6px 18px rgba(234, 179, 8, 0.35);
    }
    .tcptoss-flip-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .tcptoss-act-btn {
      padding: 10px; border-radius: 10px; border: none; font-size: 13px; font-weight: 900; cursor: pointer;
    }
    .tcptoss-bat { background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; }
    .tcptoss-bowl { background: linear-gradient(135deg, #0284c7, #0369a1); color: #ffffff; }
    .tcptoss-again { background: #1f2937; color: #cbd5e1; border: 1px solid #334155; padding: 7px; border-radius: 9px; font-size: 11.5px; font-weight: 700; cursor: pointer; }
  `;
  document.head.appendChild(style);

  // Build 11 stacked edge layers for realistic 3D coin thickness
  let edgeLayersHtml = '';
  for (let z = -5; z <= 5; z++) {
    edgeLayersHtml += `<div class="tcptoss-edge" style="transform: translateZ(${z}px);"></div>`;
  }

  const modal = document.createElement('div');
  modal.id = 'tcptoss-modal';
  modal.innerHTML = `
    <div class="tcptoss-box">
      <div class="tcptoss-head">
        <span>🪙 TCP Official 3D Coin Toss</span>
        <button type="button" class="tcptoss-close" id="tcptoss-close">✕</button>
      </div>
      <div class="tcptoss-body">
        <div>
          <div class="tcptoss-label">1. Who is Calling the Toss?</div>
          <div class="tcptoss-grid-2">
            <button type="button" class="tcptoss-opt active" id="tcptoss-caller-A">Team A</button>
            <button type="button" class="tcptoss-opt" id="tcptoss-caller-B">Team B</button>
          </div>
        </div>
        <div>
          <div class="tcptoss-label">2. Captain's Call</div>
          <div class="tcptoss-grid-2">
            <button type="button" class="tcptoss-opt active" id="tcptoss-call-H">👑 HEADS</button>
            <button type="button" class="tcptoss-opt" id="tcptoss-call-T">🏏 TAILS</button>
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

        <button type="button" class="tcptoss-flip-btn" id="tcptoss-flip-btn">🪙 FLIP COIN</button>
        <div id="tcptoss-result-wrap" style="display:none;"></div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  let callerSide = 'A';
  let calledFace = 'heads';
  let isFlipping = false;
  let teamAName = 'Team A';
  let teamBName = 'Team B';

  // Synthesized realistic metallic coin ping & clink (works offline)
  function playCoinSound(type) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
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

  function closeToss() {
    if (isFlipping) return;
    modal.classList.remove('open');
  }

  document.getElementById('tcptoss-close').onclick = closeToss;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeToss(); });

  function updateToggleUI() {
    document.getElementById('tcptoss-caller-A').classList.toggle('active', callerSide === 'A');
    document.getElementById('tcptoss-caller-B').classList.toggle('active', callerSide === 'B');
    document.getElementById('tcptoss-call-H').classList.toggle('active', calledFace === 'heads');
    document.getElementById('tcptoss-call-T').classList.toggle('active', calledFace === 'tails');
  }

  document.getElementById('tcptoss-caller-A').onclick = () => { if (!isFlipping) { callerSide = 'A'; updateToggleUI(); } };
  document.getElementById('tcptoss-caller-B').onclick = () => { if (!isFlipping) { callerSide = 'B'; updateToggleUI(); } };
  document.getElementById('tcptoss-call-H').onclick = () => { if (!isFlipping) { calledFace = 'heads'; updateToggleUI(); } };
  document.getElementById('tcptoss-call-T').onclick = () => { if (!isFlipping) { calledFace = 'tails'; updateToggleUI(); } };

  function openTossModal() {
    const inpA = document.querySelector('[data-setup-field="teamA"]');
    const inpB = document.querySelector('[data-setup-field="teamB"]');
    teamAName = (inpA && inpA.value.trim()) || 'Team A';
    teamBName = (inpB && inpB.value.trim()) || 'Team B';

    document.getElementById('tcptoss-caller-A').textContent = teamAName;
    document.getElementById('tcptoss-caller-B').textContent = teamBName;

    resetCoinVisual();
    document.getElementById('tcptoss-result-wrap').style.display = 'none';
    document.getElementById('tcptoss-flip-btn').style.display = 'block';
    document.getElementById('tcptoss-flip-btn').disabled = false;
    updateToggleUI();
    modal.classList.add('open');
  }

  function resetCoinVisual() {
    const arc = document.getElementById('tcptoss-arc');
    const coin = document.getElementById('tcptoss-coin');
    const shadow = document.getElementById('tcptoss-shadow');
    arc.classList.remove('flipping');
    shadow.classList.remove('flipping');
    coin.classList.remove('flip-heads', 'flip-tails');
    void coin.offsetWidth; // Force reflow for clean replay
  }

  function applyTossToSetup(winnerSide, decision) {
    const winSel = document.querySelector('select[data-setup-field="tossWinner"]');
    if (winSel) {
      winSel.value = winnerSide;
      winSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    // Re-query because index.html re-renders the setup form on change
    const decSel = document.querySelector('select[data-setup-field="tossDecision"]');
    if (decSel) {
      decSel.value = decision;
      decSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    modal.classList.remove('open');
  }

  document.getElementById('tcptoss-flip-btn').onclick = () => {
    if (isFlipping) return;
    isFlipping = true;

    const btn = document.getElementById('tcptoss-flip-btn');
    const resWrap = document.getElementById('tcptoss-result-wrap');
    btn.disabled = true;
    resWrap.style.display = 'none';

    resetCoinVisual();
    playCoinSound('launch');
    if (navigator.vibrate) navigator.vibrate(25);

    // Cryptographically fair 50/50 random outcome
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

    setTimeout(() => {
      playCoinSound('land');
      if (navigator.vibrate) navigator.vibrate([18, 40, 12]);
    }, 1220);

    setTimeout(() => {
      isFlipping = false;
      const callerWon = (outcome === calledFace);
      const winnerSide = callerWon ? callerSide : (callerSide === 'A' ? 'B' : 'A');
      const winnerName = winnerSide === 'A' ? teamAName : teamBName;

      btn.style.display = 'none';
      resWrap.style.display = 'block';
      resWrap.innerHTML = `
        <div class="tcptoss-result-card">
          <div>
            <div style="font-size:11.5px;font-weight:800;color:#fde047;letter-spacing:0.06em;">IT'S ${outcome.toUpperCase()}!</div>
            <div style="font-size:16px;font-weight:900;color:#34d399;margin-top:2px;">🏆 ${winnerName} won the toss!</div>
            <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">Select their decision to auto-fill Match Setup:</div>
          </div>
          <div class="tcptoss-grid-2">
            <button type="button" class="tcptoss-act-btn tcptoss-bat" id="tcptoss-choose-bat">🏏 Bat First</button>
            <button type="button" class="tcptoss-act-btn tcptoss-bowl" id="tcptoss-choose-bowl">⚾ Bowl First</button>
          </div>
          <button type="button" class="tcptoss-again" id="tcptoss-again">↻ Flip Again</button>
        </div>
      `;

      document.getElementById('tcptoss-choose-bat').onclick = () => applyTossToSetup(winnerSide, 'bat');
      document.getElementById('tcptoss-choose-bowl').onclick = () => applyTossToSetup(winnerSide, 'bowl');
      document.getElementById('tcptoss-again').onclick = () => {
        resWrap.style.display = 'none';
        btn.style.display = 'block';
        btn.disabled = false;
        resetCoinVisual();
      };
    }, 1680);
  };

  function injectTossButton() {
    const tossSel = document.querySelector('#new-match-form select[data-setup-field="tossWinner"]');
    if (!tossSel) return;
    const grid = tossSel.closest('.form-grid-2');
    if (!grid || document.getElementById('tcptoss-open-btn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'tcptoss-open-btn';
    btn.className = 'tcptoss-trigger';
    btn.innerHTML = '🪙 Flip 3D Coin for Toss';
    btn.onclick = openTossModal;
    grid.parentNode.insertBefore(btn, grid);
  }

  injectTossButton();
  new MutationObserver(injectTossButton).observe(document.body, { childList: true, subtree: true });
})();