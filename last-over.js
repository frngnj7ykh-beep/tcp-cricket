/* =========================================================
   TCP Cricket — Last Completed Over Summary Strip (v6 Safe)
   Disconnect-on-write + rAF batching (zero loop, zero flicker)
   ========================================================= */
(function () {
  if (window.__TCP_LAST_OVER_LOADED__) return;
  window.__TCP_LAST_OVER_LOADED__ = true;

  const STATE_KEY = 'tcp_cricket_state_v3';
  const CACHE_KEY = 'tcp_last_over_cache_v5';

  let rafId = null;
  let lastRenderedHtml = '';
  let lastCacheStr = '';

  const style = document.createElement('style');
  style.textContent = `
    #tcplo-row {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 8px 12px; margin-top: 6px; border-top: 1px solid rgba(51, 65, 85, 0.55);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .tcplo-left { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
    .tcplo-lbl {
      font-size: 10.5px; font-weight: 800; letter-spacing: 0.05em;
      color: #94a3b8; text-transform: uppercase; white-space: nowrap;
    }
    .tcplo-balls { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .tcplo-ball {
      min-width: 22px; height: 22px; padding: 0 5px; border-radius: 999px;
      background: #1e293b; border: 1px solid #334155; color: #e2e8f0;
      font-size: 10.5px; font-weight: 800; display: inline-flex; align-items: center; justify-content: center;
    }
    .tcplo-ball.four { background: rgba(16, 185, 129, 0.2); border-color: #10b981; color: #34d399; }
    .tcplo-ball.six { background: rgba(139, 92, 246, 0.25); border-color: #8b5cf6; color: #c4b5fd; }
    .tcplo-ball.wkt { background: rgba(225, 29, 72, 0.25); border-color: #e11d48; color: #fda4af; }
    .tcplo-ball.ext { background: rgba(245, 158, 11, 0.2); border-color: #f59e0b; color: #fcd34d; }
    .tcplo-total {
      font-size: 11.5px; font-weight: 900; color: #34d399;
      background: rgba(16, 185, 129, 0.14); border: 1px solid rgba(16, 185, 129, 0.35);
      padding: 3px 8px; border-radius: 999px; white-space: nowrap; flex-shrink: 0;
    }
  `;
  document.head.appendChild(style);

  function readState() {
    try { return JSON.parse(localStorage.getItem(STATE_KEY) || '{}'); } catch (_) { return {}; }
  }
  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}'); } catch (_) { return {}; }
  }
  function writeCache(obj) {
    try {
      const str = JSON.stringify(obj);
      if (str === lastCacheStr) return;
      lastCacheStr = str;
      localStorage.setItem(CACHE_KEY, str);
    } catch (_) {}
  }

  function ballRuns(b) {
    if (typeof b === 'number') return b;
    if (b && typeof b === 'object') {
      if (typeof b.totalRuns === 'number') return b.totalRuns;
      if (typeof b.runs === 'number') return b.runs + (b.extraRuns || 0);
      if (typeof b.r === 'number') return b.r;
      b = b.label || b.text || b.sym || '';
    }
    const s = String(b || '').trim().toUpperCase();
    if (!s || s === '•' || s === '.') return 0;
    const num = parseInt(s.replace(/[^0-9]/g, ''), 10);
    if (s.includes('WD') || s.includes('NB')) return isNaN(num) ? 1 : (num === 0 ? 1 : num);
    return isNaN(num) ? 0 : num;
  }

  function ballLabel(b) {
    if (b && typeof b === 'object') return String(b.label || b.text || b.sym || b.runs || '0');
    return String(b);
  }

  function ballClass(lbl) {
    const u = String(lbl || '').toUpperCase();
    if (u.includes('W') && !u.includes('WD')) return 'wkt';
    if (u === '6') return 'six';
    if (u === '4') return 'four';
    if (u.includes('WD') || u.includes('NB') || u.includes('B') || u.includes('LB')) return 'ext';
    return '';
  }

  function getLastOverFromState(inn) {
    if (!inn) return null;

    if (inn.lastOver && Array.isArray(inn.lastOver.balls) && inn.lastOver.balls.length) {
      const runs = typeof inn.lastOver.runs === 'number'
        ? inn.lastOver.runs
        : inn.lastOver.balls.reduce((s, b) => s + ballRuns(b), 0);
      return { overNum: inn.lastOver.overNum || Math.floor((inn.balls || 0) / 6), balls: inn.lastOver.balls.map(ballLabel), runs };
    }

    const overArrays = [inn.completedOvers, inn.overHistory, inn.oversLog, inn.oversHistory, inn.overs];
    for (const arr of overArrays) {
      if (Array.isArray(arr) && arr.length) {
        const last = arr[arr.length - 1];
        const balls = Array.isArray(last) ? last : (last && (last.balls || last.deliveries));
        if (Array.isArray(balls) && balls.length) {
          const runs = (last && typeof last.runs === 'number') ? last.runs : balls.reduce((s, b) => s + ballRuns(b), 0);
          return { overNum: arr.length, balls: balls.map(ballLabel), runs };
        }
      }
    }

    const ballArrays = [inn.recentBalls, inn.ballHistory, inn.ballLog, inn.ballsLog, inn.timeline, inn.events, inn.allBalls, inn.deliveries];
    for (const arr of ballArrays) {
      if (Array.isArray(arr) && arr.length >= 6) {
        const overs = [];
        let cur = [];
        let legal = 0;
        arr.forEach(b => {
          cur.push(b);
          const lbl = ballLabel(b).toUpperCase();
          const isExtra = (b && (b.isWide || b.isNoBall || b.extra === 'wd' || b.extra === 'nb')) || lbl.includes('WD') || lbl.includes('NB');
          if (!isExtra) legal++;
          if (legal === 6) {
            overs.push(cur);
            cur = [];
            legal = 0;
          }
        });
        if (overs.length) {
          const last = overs[overs.length - 1];
          const runs = last.reduce((s, b) => s + ballRuns(b), 0);
          return { overNum: overs.length, balls: last.map(ballLabel), runs };
        }
      }
    }

    return null;
  }

  function findThisOverContainer() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue || '').trim();
      if (!/^THIS OVER$/i.test(txt)) continue;
      const el = node.parentElement;
      if (!el || el.closest('#tcplo-row')) continue;
      if (el.parentElement && (el.textContent || '').trim().toUpperCase() === 'THIS OVER') {
        return el.parentElement;
      }
      return el;
    }
    return null;
  }

  const observer = new MutationObserver((mutations) => {
    const relevant = mutations.some((m) => {
      const el = m.target && m.target.nodeType === 1 ? m.target : (m.target && m.target.parentElement);
      if (!el) return false;
      if (el.closest('#tcplo-row, #sync-status-pill, #tcpsg-bar')) return false;
      return true;
    });
    if (relevant) scheduleUpdate();
  });

  function startObserving() {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function updateLastOver() {
    rafId = null;
    observer.disconnect();
    try {
      const thisOverEl = findThisOverContainer();
      if (!thisOverEl) return;

      const data = readState();
      const m = (data.matches || []).find(x => x.id === data.activeMatchId) || (data.matches || [])[0];
      if (!m || !m.innings) return;
      const inn = m.innings[m.currentInnings];
      if (!inn) return;

      const stateBalls = typeof inn.balls === 'number' ? inn.balls : (typeof inn.legalBalls === 'number' ? inn.legalBalls : 0);
      const completedOvers = Math.floor(stateBalls / 6);
      const currentRuns = typeof inn.runs === 'number' ? inn.runs : 0;
      const currentWickets = typeof inn.wickets === 'number' ? inn.wickets : 0;

      const key = `${m.id || 'm'}_${m.currentInnings || 0}`;
      const cache = readCache();

      if (!cache[key]) {
        cache[key] = {
          liveBalls: [],
          lastOver: null,
          lastCompletedOvers: completedOvers,
          runsAtLastOver: currentRuns,
          prevRuns: currentRuns,
          prevWickets: currentWickets,
          prevBalls: stateBalls
        };
        writeCache(cache);
      }
      const c = cache[key];

      const rawText = (thisOverEl.textContent || '').replace(/THIS OVER/i, '').trim();
      const isWaiting = /waiting for ball/i.test(rawText) || !rawText;
      const tokens = isWaiting ? [] : rawText.split(/\s+/).filter(Boolean);

      if (completedOvers > c.lastCompletedOvers) {
        const diffRuns = Math.max(0, currentRuns - (typeof c.prevRuns === 'number' ? c.prevRuns : currentRuns));
        const isWkt = currentWickets > (typeof c.prevWickets === 'number' ? c.prevWickets : currentWickets);
        const sixthBall = isWkt ? (diffRuns > 0 ? `W+${diffRuns}` : 'W') : String(diffRuns);

        const balls = (c.liveBalls || []).slice();
        balls.push(sixthBall);

        const overRuns = Math.max(0, currentRuns - (typeof c.runsAtLastOver === 'number' ? c.runsAtLastOver : 0));
        c.lastOver = { overNum: completedOvers, balls, runs: overRuns };
        c.lastCompletedOvers = completedOvers;
        c.runsAtLastOver = currentRuns;
        c.liveBalls = tokens;
        c.prevRuns = currentRuns;
        c.prevWickets = currentWickets;
        c.prevBalls = stateBalls;
        writeCache(cache);
      } else {
        let changed = false;
        if (completedOvers < c.lastCompletedOvers) {
          c.lastCompletedOvers = completedOvers;
          changed = true;
        }
        if (tokens.length && tokens.join(',') !== (c.liveBalls || []).join(',')) {
          c.liveBalls = tokens;
          changed = true;
        }
        if (currentRuns !== c.prevRuns || currentWickets !== c.prevWickets || stateBalls !== c.prevBalls) {
          c.prevRuns = currentRuns;
          c.prevWickets = currentWickets;
          c.prevBalls = stateBalls;
          changed = true;
        }
        if (changed) writeCache(cache);
      }

      const fromState = getLastOverFromState(inn);
      const lastOver = fromState || (completedOvers > 0 ? c.lastOver : null);

      let row = document.getElementById('tcplo-row');
      if (!lastOver) {
        if (row) { row.remove(); lastRenderedHtml = ''; }
        return;
      }

      const ballsHtml = (lastOver.balls || []).map(b => `<span class="tcplo-ball ${ballClass(b)}">${b}</span>`).join('');
      const nextHtml = `
        <div class="tcplo-left">
          <span class="tcplo-lbl">Last Over${lastOver.overNum ? ` (Ov ${lastOver.overNum})` : ''}</span>
          ${ballsHtml ? `<div class="tcplo-balls">${ballsHtml}</div>` : ''}
        </div>
        <span class="tcplo-total">${lastOver.runs} ${lastOver.runs === 1 ? 'run' : 'runs'}</span>
      `;

      if (row && row.parentNode && nextHtml === lastRenderedHtml) return;

      if (!row) {
        row = document.createElement('div');
        row.id = 'tcplo-row';
        thisOverEl.insertAdjacentElement('afterend', row);
      }
      row.innerHTML = nextHtml;
      lastRenderedHtml = nextHtml;
    } finally {
      startObserving();
    }
  }

  function scheduleUpdate() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(updateLastOver);
  }

  updateLastOver();
})();