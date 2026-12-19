/* =========================================================
   TCP Cricket — Active Scorer Lock & Auto-Sync Guard
   Add <script src="sync-guard.js?v=1"></script> before </body>
   ========================================================= */
(function () {
  if (window.__TCP_SYNC_GUARD_LOADED__) return;
  window.__TCP_SYNC_GUARD_LOADED__ = true;

  const DEVICE_ID = sessionStorage.getItem('tcp_dev_id') || ('dev_' + Math.random().toString(36).slice(2, 10));
  sessionStorage.setItem('tcp_dev_id', DEVICE_ID);

  let currentUser = null;
  let lockData = null;
  let hiddenAt = 0;

  // --- 1. Styles ---
  const style = document.createElement('style');
  style.textContent = `
    #tcpsg-bar {
      position: sticky;
      top: 0;
      z-index: 9998;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 14px;
      background: #451a03;
      border-bottom: 1px solid #f59e0b;
      color: #fef3c7;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      font-weight: 600;
    }
    #tcpsg-bar.open { display: flex; }
    #tcpsg-takeover {
      background: #f59e0b;
      color: #1c1917;
      border: none;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }
    .tcpsg-locked-pad {
      pointer-events: none !important;
      opacity: 0.45 !important;
      filter: grayscale(0.4);
    }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.id = 'tcpsg-bar';
  bar.innerHTML = `
    <span id="tcpsg-msg">🔒 Another admin is currently scoring</span>
    <button id="tcpsg-takeover" type="button">Take Over</button>
  `;
  document.body.prepend(bar);

  function getDocRef() {
    return firebase.firestore().collection('tcp_cricket').doc('scorer_lock');
  }

  function isLockHeldByOther() {
    if (!currentUser || !lockData || !lockData.deviceId) return false;
    const ageMs = Date.now() - (lockData.updatedAt || 0);
    if (ageMs > 10 * 60 * 1000) return false; // Auto-expire after 10 min idle
    return lockData.deviceId !== DEVICE_ID;
  }

  function toggleScoringPad(locked) {
    // Lock/unlock scoring keypad buttons (0-6, WD, NB, B, LB, WICKET, Swap, Bowler, Undo)
    const padLabels = /^(0|1|2|3|4|6|WD|NB|B|LB|WICKET|Swap|Bowler|Undo)$/i;
    document.querySelectorAll('button').forEach(btn => {
      if (btn.id === 'tcpsg-takeover') return;
      const txt = (btn.textContent || '').replace(/[^\w]/g, '').trim();
      if (padLabels.test(txt)) {
        btn.classList.toggle('tcpsg-locked-pad', locked);
      }
    });
  }

  function refreshUI() {
    if (isLockHeldByOther()) {
      const who = (lockData.email || 'Another admin').split('@')[0];
      document.getElementById('tcpsg-msg').textContent = `🔒 ${who} is scoring live (locked to prevent overwrite)`;
      bar.classList.add('open');
      toggleScoringPad(true);
    } else {
      bar.classList.remove('open');
      toggleScoringPad(false);
    }
  }

  async function claimLock() {
    if (!currentUser) return;
    try {
      await getDocRef().set({
        email: currentUser.email,
        deviceId: DEVICE_ID,
        updatedAt: Date.now()
      });
    } catch (_) {}
  }

  // Claim lock automatically whenever this device taps a scoring button
  document.addEventListener('click', (e) => {
    if (!currentUser || isLockHeldByOther()) return;
    const btn = e.target.closest('button');
    if (!btn || btn.id === 'tcpsg-takeover') return;
    const txt = (btn.textContent || '').replace(/[^\w]/g, '').trim();
    if (/^(0|1|2|3|4|6|WD|NB|B|LB|WICKET|Undo)$/i.test(txt)) {
      claimLock();
    }
  }, true);

  document.getElementById('tcpsg-takeover').onclick = async () => {
    const btn = document.getElementById('tcpsg-takeover');
    btn.textContent = 'Syncing...';
    await claimLock();
    btn.textContent = 'Take Over';
    refreshUI();
  };

  // --- 2. Auto-Sync When Returning from Background / WhatsApp ---
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
    } else if (hiddenAt && (Date.now() - hiddenAt) > 45000) {
      // Phone slept or was in another app > 45s: reload to guarantee fresh Firestore state
      window.location.reload();
    }
  });

  // --- 3. Boot Firebase Listener ---
  function boot() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) {
      setTimeout(boot, 500);
      return;
    }
    firebase.auth().onAuthStateChanged((user) => {
      currentUser = (user && user.email) ? user : null;
      refreshUI();
    });
    getDocRef().onSnapshot((snap) => {
      lockData = snap.exists ? snap.data() : null;
      refreshUI();
    }, () => {});
  }

  boot();
  new MutationObserver(() => refreshUI()).observe(document.body, { childList: true, subtree: true });
})();