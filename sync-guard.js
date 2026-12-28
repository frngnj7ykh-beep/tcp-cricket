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
  let claimInFlight = false;
  let takeoverInFlight = false;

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
    #tcpsg-takeover:disabled { opacity: 0.65; cursor: wait; }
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

  function getServerTimestampValue() {
    try {
      if (window.firebase && firebase.firestore && firebase.firestore.FieldValue && firebase.firestore.FieldValue.serverTimestamp) {
        return firebase.firestore.FieldValue.serverTimestamp();
      }
    } catch (_) {}
    return null;
  }

  function getLockTimestampMs(data) {
    if (!data) return 0;
    const sv = data.serverUpdatedAt;
    if (sv && typeof sv.toMillis === 'function') {
      const ms = sv.toMillis();
      if (Number.isFinite(ms) && ms > 0) return ms;
    }
    if (sv && typeof sv.seconds === 'number') {
      return sv.seconds * 1000;
    }
    return Number(data.updatedAt) || 0;
  }

  function getLockHolderName(data) {
    return (data && (data.userName || data.email)) || 'Another admin';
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

  function isDataLockedByOther(data, nowMs) {
    if (!data || !data.deviceId || data.released) return false;
    if (data.deviceId === deviceId) return false;
    const ts = getLockTimestampMs(data);
    if (!ts) return false;
    const now = typeof nowMs === 'number' ? nowMs : Date.now();
    return (now - ts) < LOCK_TIMEOUT_MS;
  }

  function isLockHeldByOther() {
    if (!isActiveAdmin()) return false;
    return isDataLockedByOther(lockData);
  }

  function applyLockUI() {
    const locked = isLockHeldByOther();
    document.body.classList.toggle('tcpsg-is-locked', locked);
    if (locked && lockData) {
      const who = getLockHolderName(lockData);
      const nextMsg = `🔒 ${who} is scoring live (locked to prevent overwrite)`;
      const msg = document.getElementById('tcpsg-msg');
      if (msg && msg.textContent !== nextMsg) msg.textContent = nextMsg;
    }
  }

  function buildLockPayload(info, now) {
    const payload = {
      deviceId: deviceId,
      email: info.user.email || '',
      userName: info.user.displayName || (info.user.email ? info.user.email.split('@')[0] : 'Admin'),
      updatedAt: now,
      released: false
    };
    const sv = getServerTimestampValue();
    if (sv) payload.serverUpdatedAt = sv;
    return payload;
  }

  async function claimLock(force) {
    const info = getInfo();
    if (!isActiveAdmin(info)) return { claimed: false, reason: 'not-admin' };
    const ref = getLockRef();
    if (!ref) return { claimed: false, reason: 'no-db' };

    const now = Date.now();
    const alreadyOwned = lockData && lockData.deviceId === deviceId && !lockData.released;
    if (!force && alreadyOwned && (now - lastLockWriteAt) < LOCK_HEARTBEAT_MS) {
      return { claimed: true, throttled: true };
    }
    if (!force && claimInFlight) {
      return { claimed: false, reason: 'in-flight' };
    }

    const payload = buildLockPayload(info, now);

    if (force) {
      lockData = Object.assign({}, payload, { serverUpdatedAt: null });
      lastLockWriteAt = now;
      applyLockUI();
      try {
        await ref.set(payload);
        return { claimed: true };
      } catch (err) {
        return { claimed: false, error: err };
      }
    }

    claimInFlight = true;
    try {
      if (info.db && typeof info.db.runTransaction === 'function') {
        const result = await info.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          const cur = snap && snap.exists ? snap.data() : null;
          if (isDataLockedByOther(cur, Date.now())) {
            return { claimed: false, holder: cur };
          }
          tx.set(ref, payload);
          return { claimed: true };
        });

        if (result && result.claimed) {
          lockData = Object.assign({}, payload, { serverUpdatedAt: null });
          lastLockWriteAt = now;
          applyLockUI();
          return { claimed: true };
        }
        if (result && result.holder) {
          lockData = result.holder;
          applyLockUI();
          return { claimed: false, holder: result.holder };
        }
      } else {
        // Fallback when runTransaction is unavailable
        if (isDataLockedByOther(lockData, now)) {
          applyLockUI();
          return { claimed: false, holder: lockData };
        }
        lockData = Object.assign({}, payload, { serverUpdatedAt: null });
        lastLockWriteAt = now;
        applyLockUI();
        await ref.set(payload);
        return { claimed: true };
      }
    } catch (_) {
      // Transient offline error: do not override another holder's lock
      if (isDataLockedByOther(lockData, Date.now())) {
        applyLockUI();
        return { claimed: false, holder: lockData };
      }
    } finally {
      claimInFlight = false;
    }
    return { claimed: false };
  }

  async function releaseLock() {
    const info = getInfo();
    if (!isActiveAdmin(info)) return false;
    if (!lockData || lockData.deviceId !== deviceId || lockData.released) return false;
    const ref = getLockRef();
    if (!ref) return false;

    const releasePayload = {
      deviceId: '',
      email: '',
      userName: '',
      updatedAt: 0,
      serverUpdatedAt: null,
      released: true
    };
    lockData = releasePayload;
    lastLockWriteAt = 0;
    applyLockUI();
    try {
      await ref.set(releasePayload);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function takeOverFlow() {
    if (takeoverInFlight) return false;
    const info = getInfo();
    if (!isActiveAdmin(info)) return false;

    const who = getLockHolderName(lockData);
    const ok = typeof window.confirm === 'function'
      ? window.confirm(`Take over live scoring from ${who}?\n\nLatest scores will load from Cloud first so nothing gets overwritten.`)
      : true;
    if (!ok) return false;

    takeoverInFlight = true;
    const takeoverBtn = document.getElementById('tcpsg-takeover');
    if (takeoverBtn) {
      takeoverBtn.disabled = true;
      takeoverBtn.textContent = 'Syncing...';
    }

    try {
      const bridge = getBridge();
      if (bridge && typeof bridge.pullLatest === 'function') {
        const pullRes = await bridge.pullLatest();
        if (!pullRes || !pullRes.ok) {
          if (typeof window.alert === 'function') {
            window.alert('Could not load the latest scores from Cloud. Check your connection and try again.');
          }
          return false;
        }
      }
      const claimRes = await claimLock(true);
      return !!(claimRes && claimRes.claimed);
    } finally {
      takeoverInFlight = false;
      if (takeoverBtn) {
        takeoverBtn.disabled = false;
        takeoverBtn.textContent = 'Take Over';
      }
    }
  }

  // Expose tiny API used directly by index.html (no MutationObserver needed)
  window.TCPSyncGuard = {
    isLockedByOther: isLockHeldByOther,
    claimLock: claimLock,
    releaseLock: releaseLock,
    takeOver: takeOverFlow,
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
      takeOverFlow();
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

    // Claim/refresh scorer lock on keypad button taps (atomic tx + 30s throttle)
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
      } else if (info.enabled && info.db && (!hiddenAt || (Date.now() - hiddenAt) > 2000)) {
        if (bridge && typeof bridge.refreshViewer === 'function') {
          bridge.refreshViewer();
        }
      } else if (info.mode === 'cloud') {
        setPillSafe('cloud');
      }
    }
  });

  window.addEventListener('online', () => {
    const bridge = getBridge();
    const info = getInfo();
    if (!info.enabled || !info.db) return;
    if (isActiveAdmin(info) && !isLockHeldByOther()) {
      if (bridge && typeof bridge.reconcile === 'function') bridge.reconcile();
    } else if (bridge && typeof bridge.refreshViewer === 'function') {
      bridge.refreshViewer();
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
    } else if (info.enabled && info.db && bridge && typeof bridge.refreshViewer === 'function') {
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