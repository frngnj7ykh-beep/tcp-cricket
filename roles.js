/* =========================================================
   TCP Cricket — Super Admin & Admin (Scorer) Roles Add-On
   (Zero MutationObserver, preserves #auth-header-text span,
    no duplicate onRender hooks, safe error state, Escape/a11y)
   ========================================================= */
(function () {
  if (window.__TCP_ROLES_LOADED__) return;
  window.__TCP_ROLES_LOADED__ = true;

  const MAX_BOOT_RETRIES = 25;
  let bootAttempts = 0;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function getBridge() {
    return window.__TCP_SYNC_BRIDGE__ || null;
  }

  function notifyToast(msg, isErr) {
    const b = getBridge();
    if (b && typeof b.toast === 'function') b.toast(msg, Boolean(isErr));
    else if (typeof window.alert === 'function') window.alert(msg);
  }

  // --- 1. Styles ---
  const style = document.createElement('style');
  style.textContent = `
    .tcpr-hidden { display: none !important; }
    #tcpr-banner {
      background: var(--amber-bg);
      border-bottom: 1px solid var(--amber-border);
      color: var(--amber-bright);
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 700;
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #tcpr-banner.show { display: flex; }
    .tcpr-btn {
      background: #eab308;
      color: #1c1917;
      border: none;
      border-radius: 9px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }
    .tcpr-btn-dark { background: var(--subtle); color: var(--text); border: 1px solid var(--border-light); }
    .tcpr-btn-red { background: var(--rose-bg); color: var(--rose-bright); border: 1px solid var(--rose-border); }
    #tcpr-manage-btn { display: none; }
    #tcpr-manage-btn.show {
      display: flex;
      color: var(--amber-bright);
      border-color: var(--amber-border);
      background: var(--amber-bg);
    }
    #tcpr-modal {
      position: fixed;
      inset: 0;
      z-index: 10010;
      background: rgba(2, 6, 23, 0.72);
      backdrop-filter: blur(4px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      font-family: system-ui, -apple-system, sans-serif;
    }
    #tcpr-modal.open { display: flex; }
    .tcpr-box {
      width: 100%;
      max-width: 430px;
      max-height: 85dvh;
      max-height: 85vh;
      overflow-y: auto;
      background: var(--card);
      border: 1px solid var(--border-light);
      border-radius: 18px;
      padding: 16px 16px calc(16px + env(safe-area-inset-bottom, 0px));
      color: var(--text);
      box-shadow: var(--shadow-lg);
    }
    .tcpr-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px;
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 11px;
      margin-bottom: 8px;
    }
    .tcpr-email { font-size: 13px; font-weight: 700; color: var(--text); word-break: break-all; }
    .tcpr-tag {
      font-size: 10px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      display: inline-block;
      margin-top: 3px;
    }
    .tcpr-tag-super { background: var(--amber-bg); color: var(--amber-bright); border: 1px solid var(--amber-border); }
    .tcpr-tag-scorer { background: var(--emerald-bg); color: var(--emerald-bright); border: 1px solid var(--emerald-border); }
    .tcpr-input-row { display: flex; gap: 8px; margin: 12px 0; }
    .tcpr-input {
      flex: 1;
      background: var(--input);
      border: 1px solid var(--border-light);
      border-radius: 9px;
      padding: 8px 10px;
      color: var(--text);
      font-size: 16px;
    }
    .tcpr-note { font-size: 11px; color: var(--muted); line-height: 1.45; margin-top: 8px; }
  `;
  document.head.appendChild(style);

  // --- 2. State ---
  let currentEmail = '';
  let superAdmins = [];
  let rolesLoaded = false;
  let rolesError = false;
  let allKnownAdmins = [];
  let rolesUnsub = null;
  let renderHooked = false;

  const norm = (e) => String(e || '').trim().toLowerCase();

  function isAppAdmin() {
    const b = getBridge();
    if (b && typeof b.getInfo === 'function') {
      const info = b.getInfo();
      return Boolean(info.mode === 'cloud' && info.isAdminUI);
    }
    return false;
  }

  function isSuperAdmin() {
    if (!currentEmail) return false;
    return superAdmins.includes(norm(currentEmail));
  }

  function isScorerOnly() {
    return rolesLoaded && !rolesError && superAdmins.length > 0 && isAppAdmin() && !isSuperAdmin();
  }

  // --- 3. Claim Banner & Role Manager Modal ---
  const banner = document.createElement('div');
  banner.id = 'tcpr-banner';
  banner.setAttribute('role', 'status');
  banner.innerHTML = `
    <span>👑 No Super Admin set yet. Claim Super Admin for your account?</span>
    <button type="button" class="tcpr-btn" id="tcpr-claim-btn">Claim Super Admin</button>
  `;
  document.body.prepend(banner);

  const modal = document.createElement('div');
  modal.id = 'tcpr-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'TCP Role Manager');
  modal.innerHTML = `
    <div class="tcpr-box">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <div style="font-size:17px;font-weight:800;color:var(--text);">TCP Role Manager</div>
          <div style="font-size:11px;color:var(--muted);">Promote or demote Super Admins</div>
        </div>
        <button type="button" class="tcpr-btn tcpr-btn-dark" id="tcpr-close" aria-label="Close">✕</button>
      </div>
      <div class="tcpr-input-row">
        <input class="tcpr-input" id="tcpr-add-email" type="email" placeholder="Add Super Admin email..." />
        <button type="button" class="tcpr-btn" id="tcpr-add-btn">+ Add</button>
      </div>
      <div id="tcpr-list"></div>
      <div class="tcpr-note">
        <b>Super Admin:</b> Full access (Edit/Reopen completed matches, Delete history, Manage Saved Teams &amp; Admins).<br>
        <b>Admin (Scorer):</b> Can start &amp; score live matches, add late players, end innings/match, and fix live typos. Cannot delete history, reopen finished matches, or alter master teams.
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  function closeModal() {
    modal.classList.remove('open');
  }

  // --- 4. Firestore Sync ---
  async function saveSuperAdmins(nextList) {
    if (!isAppAdmin()) {
      notifyToast('Admin sign-in required to change roles', true);
      return;
    }
    const clean = Array.from(new Set(nextList.map(norm).filter(Boolean)));
    if (!clean.length) {
      notifyToast('At least one Super Admin is required.', true);
      return;
    }
    try {
      const b = getBridge();
      const db = b && b.getInfo ? b.getInfo().db : (window.firebase && firebase.firestore ? firebase.firestore() : null);
      if (!db) return;
      await db.collection('tcp_cricket').doc('roles').set({
        superAdmins: clean,
        updatedAt: new Date().toISOString()
      }, { merge: true });
      notifyToast('Roles updated');
    } catch (err) {
      notifyToast('Could not save roles: ' + (err.message || err), true);
    }
  }

  async function loadKnownAdmins() {
    const set = new Set(superAdmins);
    try {
      const b = getBridge();
      const db = b && b.getInfo ? b.getInfo().db : (window.firebase && firebase.firestore ? firebase.firestore() : null);
      if (db) {
        const snap = await db.collection('tcp_cricket').doc('admins').get();
        if (snap.exists) {
          const d = snap.data() || {};
          const arr = d.admins || [];
          if (Array.isArray(arr)) arr.forEach(e => set.add(norm(e)));
          if (d.primaryAdmin) set.add(norm(d.primaryAdmin));
        }
      }
    } catch (_) {}
    allKnownAdmins = Array.from(set).filter(Boolean).sort();
  }

  function renderModalList() {
    const listEl = document.getElementById('tcpr-list');
    const emails = Array.from(new Set([...superAdmins, ...allKnownAdmins])).filter(Boolean);
    if (!emails.length) {
      listEl.innerHTML = `<div style="color:var(--muted);font-size:13px;padding:12px 0;">No admins found yet.</div>`;
      return;
    }
    listEl.innerHTML = emails.map(email => {
      const isSup = superAdmins.includes(email);
      const isMe = email === norm(currentEmail);
      const safe = esc(email);
      return `
        <div class="tcpr-row">
          <div>
            <div class="tcpr-email">${safe} ${isMe ? '(You)' : ''}</div>
            <span class="tcpr-tag ${isSup ? 'tcpr-tag-super' : 'tcpr-tag-scorer'}">
              ${isSup ? 'Super Admin' : 'Admin (Scorer)'}
            </span>
          </div>
          ${isSup
            ? (superAdmins.length > 1 && !isMe
                ? `<button type="button" class="tcpr-btn tcpr-btn-red" data-demote="${safe}">Make Scorer</button>`
                : `<span style="font-size:11px;color:var(--muted);">Primary</span>`)
            : `<button type="button" class="tcpr-btn" data-promote="${safe}">Make Super</button>`
          }
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-promote]').forEach(b => {
      b.onclick = () => saveSuperAdmins([...superAdmins, b.getAttribute('data-promote')]);
    });
    listEl.querySelectorAll('[data-demote]').forEach(b => {
      b.onclick = () => saveSuperAdmins(superAdmins.filter(e => e !== b.getAttribute('data-demote')));
    });
  }

  // --- 5. Enforce Permissions & Update UI (without clobbering #auth-header-text) ---
  function applyRolesToUI() {
    const loggedInAsAdmin = isAppAdmin();

    // Never show Claim banner if roles failed to load due to a transient error
    if (rolesLoaded && !rolesError && superAdmins.length === 0 && currentEmail && loggedInAsAdmin) {
      banner.classList.add('show');
    } else {
      banner.classList.remove('show');
    }

    const authText = document.getElementById('auth-header-text');
    if (authText && loggedInAsAdmin && rolesLoaded && !rolesError && superAdmins.length > 0) {
      const targetText = isSuperAdmin() ? 'Super Admin' : 'Scorer';
      if (authText.textContent !== targetText) {
        authText.textContent = targetText;
      }
    }

    let manageBtn = document.getElementById('tcpr-manage-btn');
    if (!manageBtn) {
      const grid = document.getElementById('more-sheet-grid');
      const anchor = document.getElementById('nav-admins');
      if (grid) {
        manageBtn = document.createElement('button');
        manageBtn.id = 'tcpr-manage-btn';
        manageBtn.type = 'button';
        manageBtn.className = 'more-tile';
        manageBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20"></path><path d="M4 18L2 7l5.5 4L12 4l4.5 7L22 7l-2 11H4z"></path></svg><span>Access</span>';
        manageBtn.onclick = async () => {
          const sheet = document.getElementById('more-sheet-backdrop');
          if (sheet) sheet.classList.remove('open');
          modal.classList.add('open');
          await loadKnownAdmins();
          renderModalList();
        };
        if (anchor) anchor.insertAdjacentElement('afterend', manageBtn);
        else grid.appendChild(manageBtn);
      }
    }
    if (manageBtn) {
      manageBtn.classList.toggle('show', isSuperAdmin() && loggedInAsAdmin);
    }

    const scorer = isScorerOnly();
    const adminsTab = document.getElementById('nav-admins');
    if (adminsTab) adminsTab.classList.toggle('tcpr-hidden', scorer);

    const main = document.getElementById('app-main');
    if (!main) return;
    main.querySelectorAll('button').forEach(btn => {
      const action = btn.dataset.action || '';
      const guard = btn.dataset.roleGuard || '';
      const txt = btn.textContent.trim();
      if (
        guard === 'super' ||
        ['confirm-delete', 'do-delete', 'team-delete', 'remove-admin', 'team-new', 'team-edit', 'team-ed-save', 'load-sample-teams'].includes(action) ||
        /^edit \/ reopen$/i.test(txt)
      ) {
        btn.classList.toggle('tcpr-hidden', scorer);
      }
    });
  }

  function onBridgeRender() {
    const b = getBridge();
    if (!b) return;
    const info = b.getInfo();
    currentEmail = info.user && info.user.email ? norm(info.user.email) : '';
    applyRolesToUI();
  }

  // Expose helper for programmatic guard checks in index.html
  window.TCPRoles = {
    isSuperAdmin,
    isScorerOnly,
    closeModal
  };

  // --- 6. Events & Init ---
  document.getElementById('tcpr-claim-btn').onclick = () => {
    if (currentEmail) saveSuperAdmins([currentEmail]);
  };
  document.getElementById('tcpr-close').onclick = closeModal;
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('tcpr-add-btn').onclick = () => {
    const inp = document.getElementById('tcpr-add-email');
    const email = norm(inp.value);
    if (!email || !email.includes('@')) {
      notifyToast('Enter a valid email address', true);
      return;
    }
    inp.value = '';
    saveSuperAdmins([...superAdmins, email]);
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
  });

  function boot() {
    const b = getBridge();
    if (!b || typeof b.onRender !== 'function') {
      if (++bootAttempts < MAX_BOOT_RETRIES) setTimeout(boot, 200);
      return;
    }
    if (!renderHooked) {
      b.onRender(onBridgeRender);
      if (typeof b.registerOverlay === 'function') {
        b.registerOverlay('tcpr-modal', closeModal);
      }
      renderHooked = true;
    }

    const info = b.getInfo();
    currentEmail = info.user && info.user.email ? norm(info.user.email) : '';
    if (info.db && !rolesUnsub) {
      rolesUnsub = info.db.collection('tcp_cricket').doc('roles').onSnapshot((snap) => {
        rolesLoaded = true;
        rolesError = false;
        superAdmins = snap.exists && Array.isArray(snap.data().superAdmins)
          ? snap.data().superAdmins.map(norm)
          : [];
        applyRolesToUI();
        if (modal.classList.contains('open')) renderModalList();
      }, () => {
        rolesLoaded = true;
        rolesError = true;
        applyRolesToUI();
      });
    } else if (!info.enabled && ++bootAttempts < MAX_BOOT_RETRIES) {
      setTimeout(boot, 300);
    }
    applyRolesToUI();
  }

  boot();
})();
