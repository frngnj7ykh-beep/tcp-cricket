/* =========================================================
   TCP Cricket — Player Roles (BAT / BOWL / AR / WK) Add-On
   (Zero MutationObserver loop, scoped to #app-main, real
    admin check, removes stale badges, no duplicate hooks)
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
  const STATE_KEY = 'tcp_cricket_state_v3';
  const TEAMS_KEY = 'tcp_cricket_teams_v3';
  const POOL_KEY = 'tcp_cricket_player_pool_v1';
  const MAX_BOOT_RETRIES = 25;

  let roleMap = {};
  let bootAttempts = 0;
  let rolesUnsub = null;
  let renderHooked = false;

  try {
    roleMap = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}') || {};
  } catch (_) { roleMap = {}; }

  const norm = (n) => String(n || '').replace(/\*$/, '').trim().replace(/\s+/g, ' ').toLowerCase();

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

  function notifyToast(msg, isErr) {
    const b = getBridge();
    if (b && typeof b.toast === 'function') b.toast(msg, Boolean(isErr));
  }

  // --- 1. Styles ---
  const style = document.createElement('style');
  style.textContent = `
    .tcppr-badge {
      display: inline-flex; align-items: center; gap: 2px;
      font-size: 9px; font-weight: 800; padding: 1px 5px;
      border-radius: 999px; margin-left: 5px; vertical-align: middle;
      letter-spacing: 0.3px; line-height: 1.3; pointer-events: none;
    }
    body.theme-light .tcppr-badge[data-role="BAT"]  { background: #e0f2fe !important; color: #0369a1 !important; border-color: rgba(2,132,199,0.35) !important; }
    body.theme-light .tcppr-badge[data-role="BOWL"] { background: #f3e8ff !important; color: #7e22ce !important; border-color: rgba(126,34,206,0.32) !important; }
    body.theme-light .tcppr-badge[data-role="AR"]   { background: #d1fae5 !important; color: #047857 !important; border-color: rgba(5,150,105,0.35) !important; }
    body.theme-light .tcppr-badge[data-role="WK"]   { background: #fef3c7 !important; color: #92400e !important; border-color: rgba(217,119,6,0.35) !important; }
    #tcppr-modal {
      position: fixed; inset: 0; z-index: 10012; background: rgba(2, 6, 23, 0.72);
      backdrop-filter: blur(4px);
      display: none; align-items: center; justify-content: center;
      padding: 14px; font-family: system-ui, -apple-system, sans-serif;
    }
    #tcppr-modal.open { display: flex; }
    .tcppr-box {
      width: 100%; max-width: 440px; max-height: 86dvh; max-height: 86vh;
      display: flex; flex-direction: column; background: var(--card);
      border: 1px solid var(--border-light); border-radius: 18px; color: var(--text);
      overflow: hidden; box-shadow: var(--shadow-lg);
    }
    .tcppr-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--border); }
    .tcppr-close { background: var(--subtle); color: var(--text); border: 1px solid var(--border); border-radius: 9px; width: 32px; height: 32px; font-size: 15px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
    .tcppr-add-bar { display: flex; gap: 6px; padding: 10px 14px; background: var(--card-2); border-bottom: 1px solid var(--border); }
    .tcppr-input { flex: 1; background: var(--input); border: 1px solid var(--border-light); border-radius: 9px; padding: 7px 10px; color: var(--text); font-size: 16px; }
    .tcppr-select { background: var(--input); border: 1px solid var(--border-light); border-radius: 9px; padding: 7px 6px; color: var(--text); font-size: 14px; font-weight: 700; }
    .tcppr-save-btn { background: var(--emerald-dark); color: #ffffff; border: none; border-radius: 9px; padding: 7px 12px; font-size: 12px; font-weight: 800; cursor: pointer; }
    .tcppr-list { flex: 1; overflow-y: auto; padding: 10px 14px calc(18px + env(safe-area-inset-bottom, 0px)); }
    .tcppr-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 9px 10px; background: var(--card-2); border: 1px solid var(--border);
      border-radius: 11px; margin-bottom: 8px;
    }
    .tcppr-name { font-size: 13px; font-weight: 700; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tcppr-pills { display: flex; gap: 4px; flex-shrink: 0; }
    .tcppr-pill {
      background: var(--subtle); color: var(--muted); border: 1px solid var(--border-light);
      border-radius: 7px; padding: 4px 7px; font-size: 11px; font-weight: 800; cursor: pointer;
    }
    .tcppr-pill:disabled { opacity: 0.6; cursor: default; }
  `;
  document.head.appendChild(style);

  // --- 2. Save & Sync ---
  async function setPlayerRole(rawName, roleCode) {
    if (!isAdminUI()) return;
    const key = norm(rawName);
    if (!key) return;
    if (roleMap[key] === roleCode) {
      delete roleMap[key];
    } else {
      roleMap[key] = roleCode;
    }
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(roleMap)); } catch (_) {}
    renderModalList();
    applyBadgesToDOM();

    const b = getBridge();
    const info = b && b.getInfo ? b.getInfo() : null;
    if (info && info.mode === 'cloud' && info.isAdmin && info.db) {
      try {
        await info.db.collection('tcp_cricket').doc('player_roles').set({
          roles: roleMap,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        notifyToast('Could not sync player roles: ' + (err.message || err), true);
      }
    }
  }

  // --- 3. Discover Known Players (preserving original casing, only known keys) ---
  function collectAllPlayerNames() {
    const names = new Map();
    const add = (n) => {
      const clean = String(n || '').trim().replace(/\s+/g, ' ');
      const k = norm(clean);
      if (k && k !== 'unknown' && k !== '-' && !names.has(k)) names.set(k, clean);
    };

    const b = getBridge();
    const teams = b && b.getTeams ? b.getTeams() : (() => {
      try { return JSON.parse(localStorage.getItem(TEAMS_KEY) || '[]'); } catch (_) { return []; }
    })();
    (teams || []).forEach(t => (t.players || []).forEach(add));

    const matches = b && b.getMatches ? b.getMatches() : (() => {
      try { return (JSON.parse(localStorage.getItem(STATE_KEY) || '{}').matches) || []; } catch (_) { return []; }
    })();
    (matches || []).forEach(m => {
      if (m && m.squads) {
        (m.squads.A || []).forEach(add);
        (m.squads.B || []).forEach(add);
      }
      ((m && m.innings) || []).forEach(inn => {
        (inn.batters || []).forEach(bt => add(bt && bt.name));
        (inn.bowlers || []).forEach(bw => add(bw && bw.name));
      });
    });

    try {
      const pool = JSON.parse(localStorage.getItem(POOL_KEY) || '[]');
      if (Array.isArray(pool)) pool.forEach(add);
    } catch (_) {}

    Object.keys(roleMap).forEach(k => {
      if (!names.has(k)) names.set(k, k.replace(/\b\w/g, c => c.toUpperCase()));
    });

    return Array.from(names.values()).sort((a, b) => a.localeCompare(b));
  }

  // --- 4. Modal UI ---
  const modal = document.createElement('div');
  modal.id = 'tcppr-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Player Roles');
  modal.innerHTML = `
    <div class="tcppr-box">
      <div class="tcppr-head">
        <div>
          <div style="font-size:16px;font-weight:800;color:var(--text);">Player Roles</div>
          <div style="font-size:11px;color:var(--muted);">BAT • BOWL • AR • WK</div>
        </div>
        <button type="button" class="tcppr-close" id="tcppr-close" aria-label="Close">✕</button>
      </div>
      <div class="tcppr-add-bar" id="tcppr-add-bar">
        <input class="tcppr-input" id="tcppr-new-name" placeholder="Player name..." />
        <select class="tcppr-select" id="tcppr-new-role" aria-label="Role">
          <option value="BAT">BAT</option>
          <option value="BOWL">BOWL</option>
          <option value="AR">AR</option>
          <option value="WK">WK</option>
        </select>
        <button type="button" class="tcppr-save-btn" id="tcppr-add-save">Set</button>
      </div>
      <div class="tcppr-list" id="tcppr-list"></div>
    </div>
  `;
  document.body.appendChild(modal);

  function closeModal() {
    modal.classList.remove('open');
  }

  function renderModalList() {
    const canEdit = isAdminUI();
    const listEl = document.getElementById('tcppr-list');
    const addBar = document.getElementById('tcppr-add-bar');
    if (addBar) addBar.style.display = canEdit ? 'flex' : 'none';

    const players = collectAllPlayerNames();
    if (!players.length) {
      listEl.innerHTML = `<div style="text-align:center;color:var(--muted);padding:24px;font-size:13px;">No players found yet. Add players to a team or type a name above.</div>`;
      return;
    }

    listEl.innerHTML = players.map(name => {
      const cur = roleMap[norm(name)] || '';
      const safe = esc(name);
      return `
        <div class="tcppr-row">
          <div class="tcppr-name">${safe}</div>
          <div class="tcppr-pills">
            ${Object.keys(ROLES).map(code => {
              const r = ROLES[code];
              const active = cur === code;
              const styleStr = active ? `background:${r.bg};color:${r.color};border-color:${r.border};` : '';
              return `<button type="button" class="tcppr-pill" data-p="${safe}" data-r="${code}" style="${styleStr}" ${canEdit ? '' : 'disabled'}>${code}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    if (canEdit) {
      listEl.querySelectorAll('.tcppr-pill').forEach(btn => {
        btn.onclick = () => setPlayerRole(btn.getAttribute('data-p'), btn.getAttribute('data-r'));
      });
    }
  }

  // --- 5. Mount Tags tile inside More sheet & Scoped Player Badges ---
  function mountNavButton() {
    if (document.getElementById('tcppr-nav-btn')) return;
    const grid = document.getElementById('more-sheet-grid');
    if (!grid) return;
    const anchor = document.getElementById('nav-setup');

    const btn = document.createElement('button');
    btn.id = 'tcppr-nav-btn';
    btn.type = 'button';
    btn.className = 'more-tile';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg><span>Tags</span>';
    btn.onclick = () => {
      const sheet = document.getElementById('more-sheet-backdrop');
      if (sheet) sheet.classList.remove('open');
      modal.classList.add('open');
      renderModalList();
    };
    if (anchor) grid.insertBefore(btn, anchor);
    else grid.appendChild(btn);
  }

  function applyBadgesToDOM() {
    const main = document.getElementById('app-main');
    if (!main) return;
    // Always clear stale badges even when roleMap is empty
    const hasAnyRoles = Object.keys(roleMap).length > 0;
    if (!hasAnyRoles) {
      main.querySelectorAll('.tcppr-badge').forEach(el => el.remove());
      return;
    }
    const candidates = main.querySelectorAll('.player-name, .player-name-btn, .player-chip');
    candidates.forEach(el => {
      const existing = el.querySelector('.tcppr-badge');
      const rawText = Array.from(el.childNodes)
        .filter(n => n.nodeType === 3)
        .map(n => n.textContent)
        .join('')
        .replace(/^\d+\.\s*/, '')
        .trim();

      const key = norm(rawText);
      const code = roleMap[key];
      if (!code || !ROLES[code]) {
        if (existing) existing.remove();
        return;
      }
      if (existing && existing.dataset.role === code) return;
      if (existing) existing.remove();

      const r = ROLES[code];
      const badge = document.createElement('span');
      badge.className = 'tcppr-badge';
      badge.dataset.role = code;
      badge.style.background = r.bg;
      badge.style.color = r.color;
      badge.style.border = `1px solid ${r.border}`;
      badge.textContent = r.label;
      el.appendChild(badge);
    });
  }

  function onBridgeRender() {
    mountNavButton();
    applyBadgesToDOM();
    if (modal.classList.contains('open')) renderModalList();
  }

  // --- 6. Events & Init ---
  document.getElementById('tcppr-close').onclick = closeModal;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('tcppr-add-save').onclick = () => {
    const nameInp = document.getElementById('tcppr-new-name');
    const roleSel = document.getElementById('tcppr-new-role');
    if (!nameInp.value.trim()) return;
    setPlayerRole(nameInp.value.trim(), roleSel.value);
    nameInp.value = '';
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  function boot() {
    mountNavButton();
    const b = getBridge();
    if (!b || typeof b.onRender !== 'function') {
      if (++bootAttempts < MAX_BOOT_RETRIES) setTimeout(boot, 200);
      return;
    }
    if (!renderHooked) {
      b.onRender(onBridgeRender);
      if (typeof b.registerOverlay === 'function') {
        b.registerOverlay('tcppr-modal', closeModal);
      }
      renderHooked = true;
    }
    applyBadgesToDOM();

    const info = b.getInfo();
    if (info.db && !rolesUnsub) {
      rolesUnsub = info.db.collection('tcp_cricket').doc('player_roles').onSnapshot((snap) => {
        if (snap.exists && snap.data().roles) {
          roleMap = snap.data().roles;
          try { localStorage.setItem(LOCAL_KEY, JSON.stringify(roleMap)); } catch (_) {}
          applyBadgesToDOM();
          if (modal.classList.contains('open')) renderModalList();
        }
      }, () => {
        if (rolesUnsub) {
          try { rolesUnsub(); } catch (_) {}
          rolesUnsub = null;
        }
      });
    } else if (!info.enabled && ++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 300);
    }
  }

  boot();
})();