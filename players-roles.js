/* =========================================================
   TCP Cricket — Player Roles (BAT / BOWL / AR / WK) Add-On
   (Zero MutationObserver loop, scoped to #app-main, real
    admin check, preserves casing, XSS-safe)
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

  // --- 1. Styles ---
  const style = document.createElement('style');
  style.textContent = `
    .tcppr-badge {
      display: inline-flex; align-items: center; gap: 2px;
      font-size: 9px; font-weight: 800; padding: 1px 5px;
      border-radius: 999px; margin-left: 5px; vertical-align: middle;
      letter-spacing: 0.3px; line-height: 1.3; pointer-events: none;
    }
    #tcppr-nav-btn {
      display: inline-flex; align-items: center; gap: 5px;
      background: transparent; color: #cbd5e1; border: none;
      border-radius: 10px; padding: 7px 11px; font-weight: 600;
      font-size: 11.5px; white-space: nowrap; cursor: pointer;
      flex-shrink: 0; font-family: inherit;
    }
    #tcppr-nav-btn:hover, #tcppr-nav-btn:active { background: rgba(56, 189, 248, 0.15); color: #38bdf8; }
    #tcppr-modal {
      position: fixed; inset: 0; z-index: 10012; background: rgba(2, 6, 23, 0.88);
      display: none; align-items: center; justify-content: center;
      padding: 14px; font-family: system-ui, -apple-system, sans-serif;
    }
    #tcppr-modal.open { display: flex; }
    .tcppr-box {
      width: 100%; max-width: 440px; max-height: 86dvh; max-height: 86vh;
      display: flex; flex-direction: column; background: #111827;
      border: 1px solid #334155; border-radius: 16px; color: #f8fafc; overflow: hidden;
    }
    .tcppr-head { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid #1f2937; }
    .tcppr-close { background: #1f2937; color: #f8fafc; border: none; border-radius: 8px; width: 32px; height: 32px; font-size: 16px; cursor: pointer; }
    .tcppr-add-bar { display: flex; gap: 6px; padding: 10px 14px; background: #0f172a; border-bottom: 1px solid #1e293b; }
    .tcppr-input { flex: 1; background: #111827; border: 1px solid #334155; border-radius: 8px; padding: 7px 10px; color: #f8fafc; font-size: 16px; }
    .tcppr-select { background: #111827; border: 1px solid #334155; border-radius: 8px; padding: 7px 6px; color: #f8fafc; font-size: 14px; font-weight: 700; }
    .tcppr-save-btn { background: #10b981; color: #022c22; border: none; border-radius: 8px; padding: 7px 11px; font-size: 12px; font-weight: 800; cursor: pointer; }
    .tcppr-list { flex: 1; overflow-y: auto; padding: 10px 14px calc(18px + env(safe-area-inset-bottom, 0px)); }
    .tcppr-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 9px 10px; background: #0f172a; border: 1px solid #1e293b;
      border-radius: 10px; margin-bottom: 8px;
    }
    .tcppr-name { font-size: 13px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tcppr-pills { display: flex; gap: 4px; flex-shrink: 0; }
    .tcppr-pill {
      background: #1e293b; color: #94a3b8; border: 1px solid #334155;
      border-radius: 6px; padding: 4px 7px; font-size: 11px; font-weight: 800; cursor: pointer;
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
        }, { merge: true });
      } catch (_) {}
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

    // Fallback for players tagged manually who aren't in a squad/match yet
    Object.keys(roleMap).forEach(k => {
      if (!names.has(k)) names.set(k, k.replace(/\b\w/g, c => c.toUpperCase()));
    });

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
        <button type="button" class="tcppr-close" id="tcppr-close">✕</button>
      </div>
      <div class="tcppr-add-bar" id="tcppr-add-bar">
        <input class="tcppr-input" id="tcppr-new-name" placeholder="Player name..." />
        <select class="tcppr-select" id="tcppr-new-role">
          <option value="BAT">🏏 BAT</option>
          <option value="BOWL">⚾ BOWL</option>
          <option value="AR">⚡ AR</option>
          <option value="WK">🧤 WK</option>
        </select>
        <button type="button" class="tcppr-save-btn" id="tcppr-add-save">Set</button>
      </div>
      <div class="tcppr-list" id="tcppr-list"></div>
    </div>
  `;
  document.body.appendChild(modal);

  function renderModalList() {
    const canEdit = isAdminUI();
    const listEl = document.getElementById('tcppr-list');
    const addBar = document.getElementById('tcppr-add-bar');
    if (addBar) addBar.style.display = canEdit ? 'flex' : 'none';

    const players = collectAllPlayerNames();
    if (!players.length) {
      listEl.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:24px;font-size:13px;">No players found yet. Add players to a team or type a name above.</div>`;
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

  // --- 5. Mount Nav Button & Scoped Player Badges ---
  function mountNavButton() {
    if (document.getElementById('tcppr-nav-btn')) return;
    const nav = document.querySelector('.nav-tabs');
    if (!nav) return;
    const anchor = document.getElementById('nav-teams') || document.getElementById('nav-history') || nav.lastElementChild;
    if (!anchor) return;

    const btn = document.createElement('button');
    btn.id = 'tcppr-nav-btn';
    btn.type = 'button';
    btn.textContent = '🏷️ Player Tags';
    btn.onclick = () => {
      modal.classList.add('open');
      renderModalList();
    };
    anchor.insertAdjacentElement('afterend', btn);
  }

  function applyBadgesToDOM() {
    if (!Object.keys(roleMap).length) return;
    const main = document.getElementById('app-main');
    if (!main) return;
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
      if (!code) {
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

  // --- 6. Events & Init ---
  document.getElementById('tcppr-close').onclick = () => modal.classList.remove('open');
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  document.getElementById('tcppr-add-save').onclick = () => {
    const nameInp = document.getElementById('tcppr-new-name');
    const roleSel = document.getElementById('tcppr-new-role');
    if (!nameInp.value.trim()) return;
    setPlayerRole(nameInp.value.trim(), roleSel.value);
    nameInp.value = '';
  };

  function boot() {
    mountNavButton();
    const b = getBridge();
    if (!b || typeof b.onRender !== 'function') {
      if (++bootAttempts < MAX_BOOT_RETRIES) setTimeout(boot, 200);
      return;
    }
    b.onRender(() => {
      mountNavButton();
      applyBadgesToDOM();
      if (modal.classList.contains('open')) renderModalList();
    });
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
      }, () => {});
    } else if (!info.enabled && ++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 300);
    }
  }

  boot();
})();