/* =========================================================
   TCP Cricket — Sync Guard, 1-Scorer Lock & Rollback Shield
   (Zero MutationObserver, zero setItem monkey-patching,
    zero duplicate writes — works with native sync bridge)
   ========================================================= */
(function () {
  if (window.__TCP_SYNC_GUARD_LOADED__) return;
  window.__TCP_SYNC_GUARD_LOADED__ = true;

  const DEVICE_KEY = 'tcp_sync_device_id_v1';
  const LOCK_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
  const LOCK_HEARTBEAT_MS = 30 * 1000; // Throttle lock writes to once per 30s
  const MAX_BOOT_RETRIES = 25; // ~10s max retry window if offline

  let deviceId = '';
  try {
    deviceId = localStorage.getItem(DEVICE_KEY) || '';
    if (!deviceId) {
      deviceId = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
      localStorage.setItem(DEVICE_KEY, deviceId);
    }
  } catch (_) {
    deviceId = 'dev_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now();
  }

  let lockData = null;
  let lastLockWriteAt = 0;
  let hiddenAt = 0;
  let lockUnsub = null;
  let bootAttempts = 0;
  let fallbackResetTimer = null;

  // --- 1. Styles & Admin Lock Banner (pure CSS class toggle on <body>) ---
  const style = document.createElement('style');
  style.textContent = `
    #tcpsg-bar {
      position: sticky; top: 0; z-index: 9998; display: none;
      align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 14px; background: #451a03; border-bottom: 1px solid #b45309;
      color: #fef3c7; font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px; font-weight: 600;
    }
    body.tcpsg-is-locked #tcpsg-bar { display: flex; }
    body.tcpsg-is-locked .keypad-card {
      pointer-events: none !important;
      opacity: 0.42 !important;
      filter: grayscale(0.5);
    }
    #tcpsg-takeover {
      background: #f59e0b; color: #1c1917; border: none; border-radius: 8px;
      padding: 6px 10px; font-size: 12px; font-weight: 800; cursor: pointer;
      white-space: nowrap; flex-shrink: 0;
    }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'tcpsg-bar';
  bar.innerHTML = `<span id="tcpsg-msg">🔒 Another admin is scoring live (locked to prevent overwrite)</span><button type="button" id="tcpsg-takeover">Take Over</button>`;
  document.body.prepend(bar);

  function getBridge() {
    return window.__TCP_SYNC_BRIDGE__ || null;
  }

  function getInfo() {
    const bridge = getBridge();
    if (bridge && typeof bridge.getInfo === 'function') return bridge.getInfo();
    return { mode: 'local', enabled: false, user: null, isAdmin: false, db: null, auth: null };
  }

  function setPillSafe(phase) {
    const bridge = getBridge();
    if (bridge && typeof bridge.setPill === 'function') {
      bridge.setPill(phase);
      return;
    }
    // Fallback only if main bridge isn't initialized yet — never wipe child spans
    const pill = document.getElementById('sync-status-pill');
    const pillText = document.getElementById('sync-status-text');
    if (!pill || !pillText) return;
    clearTimeout(fallbackResetTimer);
    if (phase === 'saving') {
      pill.className = 'sync-pill sync-working';
      pillText.textContent = 'Saving...';
      fallbackResetTimer = setTimeout(() => {
        pill.className = 'sync-pill sync-cloud';
        pillText.textContent = 'Live Cloud';
      }, 4000);
    } else if (phase === 'saved') {
      pill.className = 'sync-pill sync-saved';
      pillText.textContent = 'Saved ✓';
      fallbackResetTimer = setTimeout(() => {
        pill.className = 'sync-pill sync-cloud';
        pillText.textContent = 'Live Cloud';
      }, 1500);
    } else if (phase === 'cloud') {
      pill.className = 'sync-pill sync-cloud';
      pillText.textContent = 'Live Cloud';
    }
  }

  function getLockRef() {
    const info = getInfo();
    if (!info.db) return null;
    return info.db.collection('tcp_cricket').doc('admin_lock');
  }

  function isActiveAdmin(info) {
    const cur = info || getInfo();
    return !!(cur.mode === 'cloud' && cur.enabled && cur.user && cur.user.email && cur.isAdmin);
  }

  function isLockHeldByOther() {
    if (!isActiveAdmin()) return false;
    if (!lockData || !lockData.deviceId) return false;
    if (lockData.deviceId === deviceId) return false;
    return (Date.now() - (lockData.updatedAt || 0)) < LOCK_TIMEOUT_MS;
  }

  function applyLockUI() {
    const locked = isLockHeldByOther();
    document.body.classList.toggle('tcpsg-is-locked', locked);
    if (locked && lockData) {
      const who = lockData.userName || lockData.email || 'Another admin';
      const nextMsg = `🔒 ${who} is scoring live (locked to prevent overwrite)`;
      const msg = document.getElementById('tcpsg-msg');
      if (msg && msg.textContent !== nextMsg) msg.textContent = nextMsg;
    }
  }

  async function claimLock(force) {
    const info = getInfo();
    if (!isActiveAdmin(info)) return;
    const ref = getLockRef();
    if (!ref) return;

    const now = Date.now();
    const alreadyOwned = lockData && lockData.deviceId === deviceId;
    if (!force && alreadyOwned && (now - lastLockWriteAt) < LOCK_HEARTBEAT_MS) {
      return;
    }

    const payload = {
      deviceId: deviceId,
      email: info.user.email || '',
      userName: info.user.displayName || (info.user.email ? info.user.email.split('@')[0] : 'Admin'),
      updatedAt: now
    };
    lockData = payload;
    lastLockWriteAt = now;
    applyLockUI();
    try { await ref.set(payload); } catch (_) {}
  }

  // Expose tiny API used directly by index.html (no MutationObserver needed)
  window.TCPSyncGuard = {
    isLockedByOther: isLockHeldByOther,
    onStateChange: function () {
      attachLockListener();
      applyLockUI();
      const info = getInfo();
      if (isActiveAdmin(info) && !isLockHeldByOther()) {
        const bridge = getBridge();
        if (bridge && typeof bridge.reconcile === 'function') {
          bridge.reconcile();
        }
      }
    }
  };

  // --- 2. Click Handlers (Take Over + Pill Refresh) ---
  const takeoverBtn = document.getElementById('tcpsg-takeover');
  if (takeoverBtn) {
    takeoverBtn.addEventListener('click', () => {
      claimLock(true);
    });
  }

  document.addEventListener('click', (e) => {
    // Capture click on #sync-status-pill before parent .brand-btn navigates
    if (e.target.closest('#sync-status-pill')) {
      e.preventDefault();
      e.stopPropagation();
      const bridge = getBridge();
      if (bridge && bridge.hasUnsavedChanges && bridge.hasUnsavedChanges()) {
        bridge.flush().finally(() => window.location.reload());
      } else {
        window.location.reload();
      }
      return;
    }

    // Claim/refresh scorer lock on keypad button taps (throttled every 30s)
    if (isActiveAdmin() && !isLockHeldByOther() && e.target.closest('.keypad-card button')) {
      claimLock(false);
    }
  }, true);

  // --- 3. iOS Safari & PWA Rollback Shield ---
  document.addEventListener('visibilitychange', () => {
    const bridge = getBridge();
    const info = getInfo();

    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      if (bridge && bridge.hasUnsavedChanges && bridge.hasUnsavedChanges()) {
        bridge.flush();
      }
    } else if (document.visibilityState === 'visible') {
      if (isActiveAdmin(info) && !isLockHeldByOther()) {
        if (bridge && typeof bridge.reconcile === 'function') {
          bridge.reconcile();
        } else {
          setPillSafe('cloud');
        }
      } else if (info.mode === 'cloud' && !info.user && hiddenAt && (Date.now() - hiddenAt) > 15000) {
        if (bridge && typeof bridge.refreshViewer === 'function') {
          bridge.refreshViewer();
        }
      } else if (info.mode === 'cloud') {
        setPillSafe('cloud');
      }
    }
  });

  window.addEventListener('pagehide', () => {
    const bridge = getBridge();
    if (bridge && bridge.hasUnsavedChanges && bridge.hasUnsavedChanges()) {
      bridge.flush();
    }
  });

  // iOS Safari bfcache restore: re-sync live state when tab is restored from memory
  window.addEventListener('pageshow', (e) => {
    if (!e || !e.persisted) return;
    const bridge = getBridge();
    const info = getInfo();
    if (isActiveAdmin(info) && !isLockHeldByOther()) {
      if (bridge && typeof bridge.reconcile === 'function') bridge.reconcile();
    } else if (info.mode === 'cloud' && bridge && typeof bridge.refreshViewer === 'function') {
      bridge.refreshViewer();
    }
  });

  function attachLockListener() {
    if (lockUnsub) return;
    const ref = getLockRef();
    if (!ref) return;
    try {
      lockUnsub = ref.onSnapshot((snap) => {
        lockData = snap.exists ? snap.data() : null;
        applyLockUI();
      }, () => {});
    } catch (_) {}
  }

  function boot() {
    const info = getInfo();
    if (info.db && info.enabled) {
      attachLockListener();
      applyLockUI();
      return;
    }
    if (++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 400);
    }
  }

  boot();
})();