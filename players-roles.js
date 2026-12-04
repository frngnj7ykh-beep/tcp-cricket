/* =========================================================
   TCP Cricket — Player Roles (BAT / BOWL / AR / WK) Add-On
   Add <script src="player-roles.js?v=1"></script> before </body>
   ========================================================= */
(function () {
  if (window.__TCP_PLAYER_ROLES_LOADED__) return;
  window.__TCP_PLAYER_ROLES_LOADED__ = true;

  const ROLES = {
    BAT:  { label: 'BAT',  full: 'Batsman',       icon: '🏏', bg: 'rgba(56,189,248,0.18)',  color: '#38bdf8', border: 'rgba(56,189,248,0.45)' },
    BOWL: { label: 'BOWL', full: 'Bowler',        icon: '⚾', bg: 'rgba(168,85,247,0.18)',  color: '#c084fc', border: 'rgba(168,85,247,0.45)' },
    AR:   { label: 'AR',   full: 'All-Rounder',   icon: '⚡', bg: 'rgba(16,185,129,0.18)',  color: '#34d399', border: 'rgba(16,185,129,0.45)' },
    WK:   { label: 'WK',   full: 'Wicket Keeper', icon: '🧤', bg: 'rgba(234,179,8,0.18)',   color: '#fde047', border: 'rgba(234,179,8,0.45)' }
  };

  const LOCAL_KEY = 'tcp_player_roles_v1';
  let roleMap = {};
  let isAdminUser = false;

  try {
    roleMap = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') || {};
  } catch (_) { roleMap = {}; }

  const norm = (n) => String(n || '').replace(/\*$/, '').trim().replace(/\s+/g, ' ').toLowerCase();

  // --- 1. Styles ---
  const style = document.createElement('style');
  style.textContent = `
    .tcppr-badge {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      font-size: 9px;
      font-weight: 800;
      padding: 1px 5px;
      border-radius: 999px;
      margin-left: 5px;
      vertical-align: middle;
      letter-spacing: 0.3px;
      line-height: 1.3;
      pointer-events: none;
    }
    #tcppr-nav-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: transparent;
      color: #cbd5e1;
      border: none;
      border-radius: 10px;
      padding: 7px 11px;
      font-weight: 600;
      font-size: 13px;
      white-space: nowrap;
      cursor: pointer;
      flex-shrink: 0;
      font-family: inherit;
    }
    #tcppr-nav-btn:hover, #tcppr-nav-btn:active {
      background: rgba(56, 189, 248, 0.15);
      color: #38bdf8;
    }
    #tcppr-modal {
      position: fixed;
      inset: 0;
      z-index: 10012;
      background: rgba(2, 6, 23, 0.88);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 14px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #tcppr-modal.open { display: flex; }
    .tcppr-box {
      width: 100%;
      max-width: 440px;
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      background: #111827;
      border: 1px solid #334155;
      border-radius: 16px;
      color: #f8fafc;
      overflow: hidden;
    }
    .tcppr-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 14px 16px;
      border-bottom: 1px solid #1f2937;
    }
    .tcppr-close {
      background: #1f2937;
      color: #f8fafc;
      border: none;
      border-radius: 8px;
      width: 32px;
      height: 32px;
      font-size: 16px;
      cursor: pointer;
    }
    .tcppr-add-bar {
      display: flex;
      gap: 6px;
      padding: 10px 14px;
      background: #0f172a;
      border-bottom: 1px solid #1e293b;
    }
    .tcppr-input {
      flex: 1;
      background: #111827;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 7px 10px;
      color: #f8fafc;
      font-size: 13px;
    }
    .tcppr-select {
      background: #111827;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 7px 6px;
      color: #f8fafc;
      font-size: 12px;
      font-weight: 700;
    }
    .tcppr-save-btn {
      background: #10b981;
      color: #022c22;
      border: none;
      border-radius: 8px;
      padding: 7px 11px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .tcppr-list {
      flex: 1;
      overflow-y: auto;
      padding: 10px 14px 18px;
    }
    .tcppr-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 9px 10px;
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 10px;
      margin-bottom: 8px;
    }
    .tcppr-name {
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tcppr-pills {
      display: flex;
      gap: 4px;
      flex-shrink: 0;
    }
    .tcppr-pill {
      background: #1e293b;
      color: #94a3b8;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 4px 7px;
      font-size: 11px;
      font-weight: 800;
      cursor: pointer;
    }
    .tcppr-pill:disabled { opacity: 0.6; cursor: default; }
  `;
  document.head.appendChild(style);

  // --- 2. Save & Sync ---
  async function setPlayerRole(rawName, roleCode) {
    const key = norm(rawName);
    if (!key) return;
    if (roleMap[key] === roleCode) {
      delete roleMap[key]; // tap again to clear
    } else {
      roleMap[key] = roleCode;
    }
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(roleMap)); } catch (_) {}
    renderModalList();
    applyBadgesToDOM();

    try {
      if (window.firebase && firebase.apps && firebase.apps.length && firebase.firestore) {
        await firebase.firestore().collection('tcp_cricket').doc('player_roles').set({
          roles: roleMap,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      }
    } catch (_) {}
  }

  // --- 3. Discover All Known Squad & Match Players ---
  function collectAllPlayerNames() {
    const names = new Map();
    const add = (n) => {
      const clean = String(n || '').trim().replace(/\s+/g, ' ');
      const k = norm(clean);
      if (k && k !== 'unknown' && k !== '-' && !names.has(k)) names.set(k, clean);
    };

    Object.keys(roleMap).forEach(k => add(k.replace(/\b\w/g, c => c.toUpperCase())));

    const walk = (val) => {
      if (!val || typeof val !== 'object') return;
      if (Array.isArray(val)) {
        val.forEach(item => {
          if (typeof item === 'string' && item.length > 1 && item.length < 35) add(item);
          else walk(item);
        });
        return;
      }
      if (Array.isArray(val.players)) val.players.forEach(p => add(typeof p === 'string' ? p : p?.name));
      if (Array.isArray(val.squad)) val.squad.forEach(p => add(typeof p === 'string' ? p : p?.name));
      if (Array.isArray(val.batters)) val.batters.forEach(p => add(p?.name));
      if (Array.isArray(val.bowlers)) val.bowlers.forEach(p => add(p?.name));
      ['teams', 'savedTeams', 'history', 'matches', 'innings', 'currentMatch'].forEach(k => {
        if (val[k]) walk(val[k]);
      });
    };

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const raw = localStorage.getItem(localStorage.key(i));
        if (!raw || (raw[0] !== '{' && raw[0] !== '[')) continue;
        try { walk(JSON.parse(raw)); } catch (_) {}
      }
    } catch (_) {}

    return Array.from(names.values()).sort((a, b) => a.localeCompare(b));
  }

  // --- 4. Modal UI ---
  const modal = document.createElement('div');
  modal.id = 'tcppr-modal';
  modal.innerHTML = `
    <div class="tcppr-box">
      <div class="tcppr-head">
        <div>
          <div style="font-size:16px;font-weight:800;">🏷️ Player Roles</div>
          <div style="font-size:11px;color:#94a3b8;">🏏 BAT • ⚾ BOWL • ⚡ AR • 🧤 WK</div>
        </div>
        <button class="tcppr-close" id="tcppr-close">✕</button>
      </div>
      <div class="tcppr-add-bar" id="tcppr-add-bar">
        <input class="tcppr-input" id="tcppr-new-name" placeholder="Player name..." />
        <select class="tcppr-select" id="tcppr-new-role">
          <option value="BAT">🏏 BAT</option>
          <option value="BOWL">⚾ BOWL</option>
          <option value="AR">⚡ AR</option>
          <option value="WK">🧤 WK</option>
        </select>
        <button class="tcppr-save-btn" id="tcppr-add-save">Set</button>
      </div>
      <div class="tcppr-list" id="tcppr-list"></div>
    </div>
  `;
  document.body.appendChild(modal);

  function renderModalList() {
    const listEl = document.getElementById('tcppr-list');
    const addBar = document.getElementById('tcppr-add-bar');
    if (addBar) addBar.style.display = isAdminUser ? 'flex' : 'none';

    const players = collectAllPlayerNames();
    if (!players.length) {
      listEl.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:24px;font-size:13px;">No players found yet. Add players to a team or type a name above.</div>`;
      return;
    }

    listEl.innerHTML = players.map(name => {
      const cur = roleMap[norm(name)] || '';
      return `
        <div class="tcppr-row">
          <div class="tcppr-name">${name}</div>
          <div class="tcppr-pills">
            ${Object.keys(ROLES).map(code => {
              const r = ROLES[code];
              const active = cur === code;
              const styleStr = active ? `background:${r.bg};color:${r.color};border-color:${r.border};` : '';
              return `<button class="tcppr-pill" data-p="${name.replace(/"/g, '&quot;')}" data-r="${code}" style="${styleStr}" ${isAdminUser ? '' : 'disabled'}>${code}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    if (isAdminUser) {
      listEl.querySelectorAll('.tcppr-pill').forEach(btn => {
        btn.onclick = () => setPlayerRole(btn.getAttribute('data-p'), btn.getAttribute('data-r'));
      });
    }
  }

  // --- 5. Mount Nav Button & Auto-Badge Players ---
  function mountNavButton() {
    if (document.getElementById('tcppr-nav-btn')) return;
    const btns = Array.from(document.querySelectorAll('button'));
    const anchor = btns.find(b => /teams/i.test(b.textContent) && !b.closest('#tcppr-modal'));
    if (!anchor || !anchor.parentElement) return;

    const btn = document.createElement('button');
    btn.id = 'tcppr-nav-btn';
    btn.type = 'button';
    btn.innerHTML = '🏷️ Player Tags';
    btn.onclick = () => {
      modal.classList.add('open');
      renderModalList();
    };
    anchor.insertAdjacentElement('afterend', btn);
  }

  let badgeTimer = null;
  function applyBadgesToDOM() {
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(() => {
      if (!Object.keys(roleMap).length) return;
      const candidates = document.querySelectorAll('td, span, div, li, a');
      candidates.forEach(el => {
        if (el.closest('#tcppr-modal') || el.children.length > 1) return;
        const existing = el.querySelector('.tcppr-badge');
        const rawText = Array.from(el.childNodes)
          .filter(n => n.nodeType === 3)
          .map(n => n.textContent)
          .join('')
          .replace(/^[•●]\s*/, '')
          .trim();

        const key = norm(rawText);
        const code = roleMap[key];
        if (!code) {
          if (existing) existing.remove();
          return;
        }
        const r = ROLES[code];
        if (existing && existing.dataset.role === code) return;
        if (existing) existing.remove();

        const badge = document.createElement('span');
        badge.className = 'tcppr-badge';
        badge.dataset.role = code;
        badge.style.background = r.bg;
        badge.style.color = r.color;
        badge.style.border = `1px solid ${r.border}`;
        badge.textContent = r.label;
        el.appendChild(badge);
      });
    }, 120);
  }

  // --- 6. Events & Firebase Sync ---
  document.getElementById('tcppr-close').onclick = () => modal.classList.remove('open');
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  document.getElementById('tcppr-add-save').onclick = () => {
    const nameInp = document.getElementById('tcppr-new-name');
    const roleSel = document.getElementById('tcppr-new-role');
    if (!nameInp.value.trim()) return;
    setPlayerRole(nameInp.value.trim(), roleSel.value);
    nameInp.value = '';
  };

  function bootFirebase() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) {
      setTimeout(bootFirebase, 500);
      return;
    }
    firebase.auth().onAuthStateChanged((user) => {
      isAdminUser = Boolean(user && user.email);
      if (modal.classList.contains('open')) renderModalList();
    });
    firebase.firestore().collection('tcp_cricket').doc('player_roles').onSnapshot((snap) => {
      if (snap.exists && snap.data().roles) {
        roleMap = snap.data().roles;
        try { localStorage.setItem(LOCAL_KEY, JSON.stringify(roleMap)); } catch (_) {}
        applyBadgesToDOM();
        if (modal.classList.contains('open')) renderModalList();
      }
    }, () => {});
  }

  bootFirebase();
  mountNavButton();
  applyBadgesToDOM();
  new MutationObserver(() => {
    mountNavButton();
    applyBadgesToDOM();
  }).observe(document.body, { childList: true, subtree: true });
})();