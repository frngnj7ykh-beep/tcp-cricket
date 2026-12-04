/* =========================================================
   TCP Cricket — Super Admin & Admin (Scorer) Roles Add-On
   Add <script src="roles.js?v=1"></script> before </body>
   ========================================================= */
(function () {
  if (window.__TCP_ROLES_LOADED__) return;
  window.__TCP_ROLES_LOADED__ = true;

  // --- 1. Styles ---
  const style = document.createElement('style');
  style.textContent = `
    .tcpr-hidden { display: none !important; }
    #tcpr-banner {
      background: linear-gradient(90deg, rgba(234,179,8,0.16), rgba(16,185,129,0.12));
      border-bottom: 1px solid rgba(234,179,8,0.35);
      color: #fde047;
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
      color: #020617;
      border: none;
      border-radius: 8px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }
    .tcpr-btn-dark {
      background: #1e293b;
      color: #f8fafc;
      border: 1px solid #334155;
    }
    .tcpr-btn-red {
      background: #7f1d1d;
      color: #fecaca;
      border: 1px solid #ef4444;
    }
    #tcpr-manage-btn {
      display: none;
      align-items: center;
      gap: 5px;
      background: rgba(234, 179, 8, 0.14);
      color: #fde047;
      border: 1px solid rgba(234, 179, 8, 0.45);
      border-radius: 10px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    }
    #tcpr-manage-btn.show { display: inline-flex; }

    #tcpr-modal {
      position: fixed;
      inset: 0;
      z-index: 10010;
      background: rgba(2, 6, 23, 0.86);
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
      max-height: 85vh;
      overflow-y: auto;
      background: #111827;
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 16px;
      color: #f8fafc;
    }
    .tcpr-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px;
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 10px;
      margin-bottom: 8px;
    }
    .tcpr-email {
      font-size: 13px;
      font-weight: 700;
      word-break: break-all;
    }
    .tcpr-tag {
      font-size: 10px;
      font-weight: 800;
      padding: 2px 7px;
      border-radius: 999px;
      display: inline-block;
      margin-top: 3px;
    }
    .tcpr-tag-super { background: rgba(234,179,8,0.2); color: #fde047; }
    .tcpr-tag-scorer { background: rgba(16,185,129,0.2); color: #34d399; }
    .tcpr-input-row {
      display: flex;
      gap: 8px;
      margin: 12px 0;
    }
    .tcpr-input {
      flex: 1;
      background: #0f172a;
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 8px 10px;
      color: #f8fafc;
      font-size: 13px;
    }
    .tcpr-note {
      font-size: 11px;
      color: #94a3b8;
      line-height: 1.45;
      margin-top: 8px;
    }
  `;
  document.head.appendChild(style);

  // --- 2. State ---
  let currentEmail = '';
  let superAdmins = [];
  let rolesLoaded = false;
  let allKnownAdmins = [];

  const norm = (e) => String(e || '').trim().toLowerCase();

  function isAppAdminUI() {
    const btns = Array.from(document.querySelectorAll('button'));
    return btns.some(b => /admin\s*✓/i.test(b.textContent) || /👑\s*super/i.test(b.textContent) || /🏏\s*scorer/i.test(b.textContent));
  }

  function isSuperAdmin() {
    if (!currentEmail) return false;
    return superAdmins.includes(norm(currentEmail));
  }

  function isScorerOnly() {
    return rolesLoaded && superAdmins.length > 0 && isAppAdminUI() && !isSuperAdmin();
  }

  // --- 3. Claim Banner & Role Manager Modal ---
  const banner = document.createElement('div');
  banner.id = 'tcpr-banner';
  banner.innerHTML = `
    <span>👑 No Super Admin set yet. Claim Super Admin for your account?</span>
    <button class="tcpr-btn" id="tcpr-claim-btn">Claim Super Admin</button>
  `;
  document.body.prepend(banner);

  const modal = document.createElement('div');
  modal.id = 'tcpr-modal';
  modal.innerHTML = `
    <div class="tcpr-box">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div>
          <div style="font-size:17px;font-weight:800;">👑 TCP Role Manager</div>
          <div style="font-size:11px;color:#94a3b8;">Promote or demote Super Admins</div>
        </div>
        <button class="tcpr-btn tcpr-btn-dark" id="tcpr-close">✕</button>
      </div>

      <div class="tcpr-input-row">
        <input class="tcpr-input" id="tcpr-add-email" type="email" placeholder="Add Super Admin email..." />
        <button class="tcpr-btn" id="tcpr-add-btn">+ Add</button>
      </div>

      <div id="tcpr-list"></div>

      <div class="tcpr-note">
        <b>👑 Super Admin:</b> Full access (Edit/Reopen completed matches, Delete history, Manage Saved Teams & Admins).<br>
        <b>🏏 Admin (Scorer):</b> Can start & score live matches, add late players, end innings/match, and fix live typos. Cannot delete history, edit finished matches, or alter master teams.
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  // --- 4. Firestore Sync ---
  async function saveSuperAdmins(nextList) {
    const clean = Array.from(new Set(nextList.map(norm).filter(Boolean)));
    if (!clean.length) {
      alert('At least one Super Admin is required.');
      return;
    }
    try {
      const db = firebase.firestore();
      await db.collection('tcp_cricket').doc('roles').set({
        superAdmins: clean,
        updatedAt: new Date().toISOString()
      }, { merge: true });
    } catch (err) {
      alert('Could not save roles: ' + (err.message || err));
    }
  }

  async function loadKnownAdmins() {
    const set = new Set(superAdmins);
    try {
      const db = firebase.firestore();
      const tryDocs = [['tcp_cricket', 'admins'], ['tcp_cricket', 'config'], ['tcp_cricket', 'state']];
      for (const [col, id] of tryDocs) {
        const snap = await db.collection(col).doc(id).get();
        if (!snap.exists) continue;
        const d = snap.data() || {};
        const arr = d.admins || d.adminEmails || d.list || [];
        if (Array.isArray(arr)) arr.forEach(e => set.add(norm(e)));
        if (d.primaryAdmin) set.add(norm(d.primaryAdmin));
      }
    } catch (_) {}
    allKnownAdmins = Array.from(set).filter(Boolean).sort();
  }

  function renderModalList() {
    const listEl = document.getElementById('tcpr-list');
    const emails = Array.from(new Set([...superAdmins, ...allKnownAdmins])).filter(Boolean);
    if (!emails.length) {
      listEl.innerHTML = `<div style="color:#94a3b8;font-size:13px;padding:12px 0;">No admins found yet.</div>`;
      return;
    }
    listEl.innerHTML = emails.map(email => {
      const isSup = superAdmins.includes(email);
      const isMe = email === norm(currentEmail);
      return `
        <div class="tcpr-row">
          <div>
            <div class="tcpr-email">${email} ${isMe ? '(You)' : ''}</div>
            <span class="tcpr-tag ${isSup ? 'tcpr-tag-super' : 'tcpr-tag-scorer'}">
              ${isSup ? '👑 Super Admin' : '🏏 Admin (Scorer)'}
            </span>
          </div>
          ${isSup
            ? (superAdmins.length > 1 && !isMe
                ? `<button class="tcpr-btn tcpr-btn-red" data-demote="${email}">Make Scorer</button>`
                : `<span style="font-size:11px;color:#64748b;">Primary</span>`)
            : `<button class="tcpr-btn" data-promote="${email}">Make Super</button>`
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

  // --- 5. Enforce Permissions & Update UI ---
  function applyRolesToUI() {
    const loggedInAsAdmin = isAppAdminUI();

    // Show 1-tap claim banner only if no Super Admin exists yet
    if (rolesLoaded && superAdmins.length === 0 && currentEmail && loggedInAsAdmin) {
      banner.classList.add('show');
    } else {
      banner.classList.remove('show');
    }

    // Update top-right Admin badge text
    const allBtns = Array.from(document.querySelectorAll('button')).filter(b => !b.closest('#tcpr-modal') && !b.closest('#tcpr-banner'));
    const adminBadge = allBtns.find(b => /admin\s*✓|👑\s*super|🏏\s*scorer/i.test(b.textContent));
    if (adminBadge && rolesLoaded && superAdmins.length > 0) {
      const targetText = isSuperAdmin() ? '👑 Super Admin' : '🏏 Scorer';
      if (adminBadge.textContent.trim() !== targetText) {
        adminBadge.textContent = targetText;
      }
    }

    // Mount "👑 Roles" button in top nav for Super Admins
    let manageBtn = document.getElementById('tcpr-manage-btn');
    if (!manageBtn) {
      const anchor = allBtns.find(b => /admins|teams/i.test(b.textContent));
      if (anchor && anchor.parentElement) {
        manageBtn = document.createElement('button');
        manageBtn.id = 'tcpr-manage-btn';
        manageBtn.type = 'button';
        manageBtn.textContent = '👑 Access';
        manageBtn.onclick = async () => {
          modal.classList.add('open');
          await loadKnownAdmins();
          renderModalList();
        };
        anchor.insertAdjacentElement('afterend', manageBtn);
      }
    }
    if (manageBtn) {
      manageBtn.classList.toggle('show', isSuperAdmin());
    }

    // Enforce Scorer-only restrictions
    const scorer = isScorerOnly();
    allBtns.forEach(btn => {
      const txt = btn.textContent.trim();

      // 1. Hide "Admins" tab & "Teams" tab management for Scorers
      if (/^admins$/i.test(txt) || /add admin|remove admin/i.test(txt)) {
        btn.classList.toggle('tcpr-hidden', scorer);
      }

      // 2. Hide Delete Match / Delete Team buttons for Scorers
      if (/delete/i.test(txt) && !/undo/i.test(txt)) {
        btn.classList.toggle('tcpr-hidden', scorer);
      }

      // 3. Hide Reopen Completed Match buttons for Scorers
      if (/reopen/i.test(txt)) {
        btn.classList.toggle('tcpr-hidden', scorer);
      }

      // 4. Lock Saved Teams creation/editing for Scorers
      if (/new team|create team|save team|edit team|load sample/i.test(txt)) {
        btn.classList.toggle('tcpr-hidden', scorer);
      }
    });
  }

  // --- 6. Events & Init ---
  document.getElementById('tcpr-claim-btn').onclick = () => {
    if (currentEmail) saveSuperAdmins([currentEmail]);
  };
  document.getElementById('tcpr-close').onclick = () => modal.classList.remove('open');
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
  document.getElementById('tcpr-add-btn').onclick = () => {
    const inp = document.getElementById('tcpr-add-email');
    const email = norm(inp.value);
    if (!email || !email.includes('@')) return;
    inp.value = '';
    saveSuperAdmins([...superAdmins, email]);
  };

  function bootFirebaseListener() {
    if (!window.firebase || !firebase.apps || !firebase.apps.length) {
      setTimeout(bootFirebaseListener, 500);
      return;
    }
    firebase.auth().onAuthStateChanged((user) => {
      currentEmail = user && user.email ? norm(user.email) : '';
      applyRolesToUI();
    });
    firebase.firestore().collection('tcp_cricket').doc('roles').onSnapshot((snap) => {
      rolesLoaded = true;
      superAdmins = snap.exists && Array.isArray(snap.data().superAdmins)
        ? snap.data().superAdmins.map(norm)
        : [];
      applyRolesToUI();
      if (modal.classList.contains('open')) renderModalList();
    }, () => {
      rolesLoaded = true;
    });
  }

  bootFirebaseListener();
  const obs = new MutationObserver(() => applyRolesToUI());
  obs.observe(document.body, { childList: true, subtree: true });
})();
