/* =========================================================
   TCP Cricket — Sync Guard, 1-Scorer Lock & Rollback Shield
   ========================================================= */
(function () {
  if (window.__TCP_SYNC_GUARD_LOADED__) return;
  window.__TCP_SYNC_GUARD_LOADED__ = true;

  const STATE_KEY = 'tcp_cricket_state_v3';
  const DEVICE_KEY = 'tcp_sync_device_id_v1';
  const LOCK_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

  let deviceId = localStorage.getItem(DEVICE_KEY);
  if (!deviceId) {
    deviceId = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
    try { localStorage.setItem(DEVICE_KEY, deviceId); } catch (_) {}
  }

  let currentUser = null;
  let lockData = null;
  let hiddenAt = 0;
  let hasUnsavedChanges = false;
  let isSaving = false;
  let saveTimer = null;
  let pillResetTimer = null;
  let lastSavedFingerprint = '';

  function getFingerprint(rawStr) {
    if (!rawStr) return '';
    return String(rawStr).replace(/"updatedAt":\s*\d+/g, '"updatedAt":0');
  }

  try { lastSavedFingerprint = getFingerprint(localStorage.getItem(STATE_KEY) || ''); } catch (_) {}

  // --- 1. Styles & Admin Lock Banner ---
  const style = document.createElement('style');
  style.textContent = `
    #tcpsg-bar {
      position: sticky; top: 0; z-index: 9998; display: none;
      align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 14px; background: #451a03; border-bottom: 1px solid #b45309;
      color: #fef3c7; font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px; font-weight: 600;
    }
    #tcpsg-bar.open { display: flex; }
    #tcpsg-takeover {
      background: #f59e0b; color: #1c1917; border: none; border-radius: 8px;
      padding: 6px 10px; font-size: 12px; font-weight: 800; cursor: pointer;
      white-space: nowrap; flex-shrink: 0;
    }
    .tcpsg-locked-pad { pointer-events: none !important; opacity: 0.42 !important; filter: grayscale(0.5); }
    #sync-status-pill { cursor: pointer; font-size: 11.5px; }
    #sync-status-pill::after { content: " ↻"; font-size: 12px; opacity: 0.9; }
    #sync-status-pill.tcpsg-saving { border-color: #f59e0b !important; color: #fde68a !important; }
    #sync-status-pill.tcpsg-saved { border-color: #10b981 !important; color: #6ee7b7 !important; }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'tcpsg-bar';
  bar.innerHTML = `<span id="tcpsg-msg">🔒 Another admin is scoring live (locked to prevent overwrite)</span><button type="button" id="tcpsg-takeover">Take Over</button>`;
  document.body.prepend(bar);

  document.addEventListener('click', (e) => {
    if (e.target.closest('#sync-status-pill')) {
      if (hasUnsavedChanges) {
        flushLocalToCloud(true).finally(() => window.location.reload());
      } else {
        window.location.reload();
      }
    }
  });

  function setPillStatus(mode) {
    const pill = document.getElementById('sync-status-pill');
    if (!pill) return;
    clearTimeout(pillResetTimer);
    pill.classList.remove('tcpsg-saving', 'tcpsg-saved');
    if (mode === 'saving') {
      pill.classList.add('tcpsg-saving');
      pill.textContent = '• Saving...';
      // Failsafe: never let the pill stay stuck on "Saving..." if iOS pauses the network
      pillResetTimer = setTimeout(() => {
        isSaving = false;
        pill.classList.remove('tcpsg-saving', 'tcpsg-saved');
        pill.textContent = '• Live Cloud';
      }, 4000);
    } else if (mode === 'saved') {
      pill.classList.add('tcpsg-saved');
      pill.textContent = '• Saved ✓';
      pillResetTimer = setTimeout(() => {
        pill.classList.remove('tcpsg-saved');
        pill.textContent = '• Live Cloud';
      }, 1500);
    } else {
      pill.textContent = '• Live Cloud';
    }
  }

  function getLockRef() {
    return firebase.firestore().collection('tcp_cricket').doc('admin_lock');
  }

  function getStateRef() {
    return firebase.firestore().collection('tcp_cricket').doc('state');
  }

  function readLocalState() {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || 'null'); } catch (_) { return null; }
  }

  function getMatchProgressScore(stateObj) {
    if (!stateObj || !Array.isArray(stateObj.matches)) return { updatedAt: 0, balls: 0, runs: 0 };
    const m = stateObj.matches.find(x => x.id === stateObj.activeMatchId) || stateObj.matches[0];
    if (!m) return { updatedAt: stateObj.updatedAt || 0, balls: 0, runs: 0 };
    const inn = (m.innings && m.innings[m.currentInnings]) || {};
    const balls = (m.currentInnings || 0) * 1000 + (inn.balls || inn.legalBalls || 0);
    const runs = inn.runs || 0;
    return { updatedAt: m.updatedAt || stateObj.updatedAt || 0, balls, runs, matchId: m.id };
  }

  function isLockHeldByOther() {
    if (!currentUser || !lockData || !lockData.deviceId) return false;
    if (lockData.deviceId === deviceId) return false;
    return (Date.now() - (lockData.updatedAt || 0)) < LOCK_TIMEOUT_MS;
  }

  function applyLockUI() {
    const locked = isLockHeldByOther();
    bar.classList.toggle('open', locked);
    if (locked && lockData) {
      const who = lockData.userName || lockData.email || 'Another admin';
      const msg = document.getElementById('tcpsg-msg');
      if (msg) msg.textContent = `🔒 ${who} is scoring live (locked to prevent overwrite)`;
    }
    const pad = document.querySelector('.keypad-card');
    if (pad) pad.classList.toggle('tcpsg-locked-pad', locked);
  }

  async function claimLock() {
    if (!currentUser || !window.firebase || !firebase.firestore) return;
    const payload = {
      deviceId: deviceId,
      email: currentUser.email || '',
      userName: currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Admin'),
      updatedAt: Date.now()
    };
    lockData = payload;
    applyLockUI();
    try { await getLockRef().set(payload); } catch (_) {}
  }

  document.getElementById('tcpsg-takeover').onclick = () => {
    claimLock();
  };

  // --- 2. Auto-Save & Rollback Shield ---
  async function flushLocalToCloud(force) {
    if (!currentUser || isLockHeldByOther() || isSaving) return;
    if (!force && !hasUnsavedChanges) return;
    const local = readLocalState();
    if (!local || !Array.isArray(local.matches)) return;

    isSaving = true;
    const now = Date.now();
    const active = local.matches.find(m => m.id === local.activeMatchId) || local.matches[0];
    if (active) active.updatedAt = now;
    local.updatedAt = now;

    const serialized = JSON.stringify(local);
    lastSavedFingerprint = getFingerprint(serialized);
    try { origSetItem.call(localStorage, STATE_KEY, serialized); } catch (_) {}

    setPillStatus('saving');
    try {
      await getStateRef().set({
        matches: local.matches,
        activeMatchId: local.activeMatchId || null,
        updatedAt: now
      });
      hasUnsavedChanges = false;
      setPillStatus('saved');
    } catch (_) {
      setPillStatus('idle');
    } finally {
      isSaving = false;
    }
  }

  async function reconcileLocalVsCloud() {
    if (!currentUser || isLockHeldByOther() || !window.firebase || !firebase.firestore) return;
    const local = readLocalState();
    if (!local || !Array.isArray(local.matches) || !local.matches.length) return;

    try {
      const snap = await getStateRef().get();
      if (!snap.exists) return;
      const cloud = snap.data() || {};
      const locInfo = getMatchProgressScore(local);
      const cldInfo = getMatchProgressScore(cloud);

      const isRecent = (Date.now() - locInfo.updatedAt) < 2 * 60 * 60 * 1000;
      const localIsAhead =
        locInfo.matchId &&
        locInfo.matchId === cldInfo.matchId &&
        isRecent &&
        (locInfo.updatedAt > cldInfo.updatedAt || locInfo.balls > cldInfo.balls);

      if (localIsAhead) {
        hasUnsavedChanges = true;
        await flushLocalToCloud(true);
      } else {
        lastSavedFingerprint = getFingerprint(JSON.stringify(local));
        setPillStatus('idle');
      }
    } catch (_) {
      setPillStatus('idle');
    }
  }

  const origSetItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    origSetItem.apply(this, arguments);
    if (key === STATE_KEY && currentUser && !isLockHeldByOther()) {
      const fp = getFingerprint(value);
      if (fp === lastSavedFingerprint) return;
      hasUnsavedChanges = true;
      setPillStatus('saving');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        flushLocalToCloud(true);
      }, 400);
    }
  };

  document.addEventListener('click', (e) => {
    if (!currentUser || isLockHeldByOther()) return;
    if (e.target.closest('.keypad-card button')) {
      claimLock();
    }
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      if (hasUnsavedChanges) flushLocalToCloud(true);
    } else if (document.visibilityState === 'visible') {
      // Clear any hung "Saving..." state from before switching apps
      isSaving = false;
      setPillStatus('idle');
      if (currentUser && !isLockHeldByOther()) {
        reconcileLocalVsCloud();
      } else if (hiddenAt && (Date.now() - hiddenAt) > 15000) {
        window.location.reload();
      }
    }
  });

  window.addEventListener('pagehide', () => {
    if (hasUnsavedChanges) flushLocalToCloud(true);
  });

  function boot() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length || !firebase.auth) {
      setTimeout(boot, 400);
      return;
    }

    firebase.auth().onAuthStateChanged((user) => {
      currentUser = (user && user.email) ? user : null;
      applyLockUI();
      if (currentUser) {
        reconcileLocalVsCloud();
      }
    });

    getLockRef().onSnapshot((snap) => {
      lockData = snap.exists ? snap.data() : null;
      applyLockUI();
    }, () => {});

    setInterval(() => {
      if (document.visibilityState === 'visible' && !currentUser) {
        getStateRef().get().catch(() => {});
      }
    }, 15000);
  }

  boot();
  new MutationObserver(applyLockUI).observe(document.body, { childList: true, subtree: true });
})();