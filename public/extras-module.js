// public/extras-module.js
// Synced Historical Playback + COA 1.0 Session Backtest Simulator + Compare Mode Modal

(function () {
  if (window.__LTP_EXTRAS_LOADED__) return;
  window.__LTP_EXTRAS_LOADED__ = true;

  const HIST = {
    open: false,
    playing: false,
    playTimer: null,
    speedMs: 800,
    wasLiveBeforeHistory: false,
    sessions: [],
    activeSession: null,
    times: [],
    currentIndex: 0,
    isTestOnly: false,
    lastBacktest: null,
    cache: new Map()
  };

  const inFmt = new Intl.NumberFormat("en-IN");
  const fmtInt = (n) => inFmt.format(Math.round(Number(n) || 0));
  const fmtSigned = (n) => {
    const v = Math.round(Number(n) || 0);
    return (v > 0 ? "+" : "") + inFmt.format(v);
  };
  const fmtSigned2 = (n) => {
    const v = Number(n) || 0;
    return (v > 0 ? "+" : "") + v.toFixed(2);
  };
  const fmt2 = (n) => (typeof n === "number" ? n.toFixed(2) : String(n ?? "--"));

  function formatDateLabel(iso) {
    if (!iso || !iso.includes("-")) return iso || "--";
    const [y, m, d] = iso.split("-");
    return `${d}-${m}-${y}`;
  }

  function injectStyles() {
    if (document.getElementById("ltp-extras-css")) return;
    const style = document.createElement("style");
    style.id = "ltp-extras-css";
    style.textContent = `
      /* HISTORICAL PLAYBACK BAR */
      #histBar {
        display: none;
        background: #1f2937;
        color: #f8fafc;
        padding: 6px 10px;
        border-bottom: 2px solid #f59e0b;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 11px;
      }
      #histBar.open { display: flex; }
      .hb-group {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .hb-badge {
        background: #f59e0b;
        color: #111827;
        font-weight: 900;
        padding: 2px 7px;
        border-radius: 3px;
        font-size: 10px;
        letter-spacing: 0.3px;
      }
      .hb-select {
        height: 24px;
        padding: 0 7px;
        border-radius: 4px;
        border: 1px solid #4b5563;
        background: #111827;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .hb-btn {
        height: 24px;
        padding: 0 9px;
        border-radius: 4px;
        border: 1px solid #4b5563;
        background: #374151;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }
      .hb-btn:hover { background: #4b5563; }
      .hb-btn.hb-play { background: #16a34a; border-color: #15803d; }
      .hb-btn.hb-pause { background: #dc2626; border-color: #b91c1c; }
      .hb-btn.hb-bt { background: #7c3aed; border-color: #6d28d9; color: #fff; }
      .hb-btn.hb-bt:hover { background: #6d28d9; }
      .hb-btn.hb-live { background: #e11d48; border-color: #f43f5e; }
      .hb-slider {
        width: 185px;
        accent-color: #f59e0b;
        cursor: pointer;
      }
      .hb-status {
        font-weight: 700;
        color: #fde047;
        font-size: 11px;
      }

      /* COMPARE & BACKTEST MODAL STYLES */
      .cmp-controls {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 12px;
        padding: 8px 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 5px;
      }
      .cmp-select {
        height: 28px;
        padding: 0 8px;
        border: 1px solid #94a3b8;
        border-radius: 4px;
        background: #fff;
        font-weight: 700;
        font-size: 11.5px;
      }
      .cmp-go {
        height: 28px;
        padding: 0 14px;
        border: none;
        border-radius: 4px;
        background: #f97316;
        color: #fff;
        font-weight: 800;
        font-size: 11.5px;
        cursor: pointer;
      }
      .cmp-go:hover { background: #ea580c; }
      .cmp-go.bt-run { background: #7c3aed; }
      .cmp-go.bt-run:hover { background: #6d28d9; }
      .cmp-go.bt-plot { background: #0d9488; }
      .cmp-go.bt-plot:hover { background: #0f766e; }

      .bt-kpi-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(125px, 1fr));
        gap: 8px;
        margin-bottom: 12px;
      }
      .bt-kpi {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 5px;
        padding: 8px 10px;
        text-align: center;
      }
      .bt-kpi-lbl {
        font-size: 10px;
        font-weight: 800;
        color: #64748b;
        text-transform: uppercase;
      }
      .bt-kpi-val {
        font-size: 14px;
        font-weight: 900;
        margin-top: 2px;
        color: #111827;
      }
      .bt-warn {
        margin-bottom: 10px;
        padding: 7px 10px;
        border-radius: 4px;
        background: #fef9c3;
        border: 1px solid #eab308;
        color: #854d0e;
        font-weight: 700;
        font-size: 11px;
      }

      table.cmp-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      table.cmp-table th, table.cmp-table td {
        border: 1px solid #d4d7dc;
        padding: 6px 6px;
        text-align: center;
        font-variant-numeric: tabular-nums;
      }
      table.cmp-table th {
        background: #1f2937;
        color: #ffffff;
        font-weight: 800;
      }
      table.cmp-table td.cmp-metric {
        text-align: left;
        font-weight: 800;
        background: #f3f4f6;
        color: #111827;
        width: 185px;
      }
      table.cmp-table td.cmp-strike {
        background: #f58220;
        color: #ffffff;
        font-weight: 800;
      }
      tr.bt-trade-row { cursor: pointer; }
      tr.bt-trade-row:hover td { background: #eff6ff !important; }
      .bt-side-ce {
        background: #dcfce7;
        color: #166534;
        font-weight: 900;
        padding: 2px 6px;
        border-radius: 3px;
      }
      .bt-side-pe {
        background: #fee2e2;
        color: #991b1b;
        font-weight: 900;
        padding: 2px 6px;
        border-radius: 3px;
      }
      .cmp-pos { color: #15803d; font-weight: 800; }
      .cmp-neg { color: #dc2626; font-weight: 800; }
      .cmp-note {
        padding: 16px;
        text-align: center;
        color: #52525b;
        font-weight: 700;
      }
    `;
    document.head.appendChild(style);
  }

  function buildHistoricalBar() {
    if (document.getElementById("histBar")) return;
    const statusRow = document.querySelector(".status-row");
    if (!statusRow) return;

    const bar = document.createElement("div");
    bar.id = "histBar";
    bar.innerHTML = `
      <div class="hb-group">
        <span class="hb-badge">HISTORICAL REPLAY</span>
        <select id="hbSessionSelect" class="hb-select" title="Recorded Session">
          <option value="">Loading sessions...</option>
        </select>
        <button id="hbPrevBtn" class="hb-btn" title="Previous Minute">⏮ Prev</button>
        <button id="hbPlayBtn" class="hb-btn hb-play" title="Play / Pause Replay">▶ Play</button>
        <button id="hbNextBtn" class="hb-btn" title="Next Minute">Next ⏭</button>
        <select id="hbSpeedSelect" class="hb-select" title="Replay Speed">
          <option value="1500">1x</option>
          <option value="800" selected>2x</option>
          <option value="350">4x</option>
        </select>
        <button id="hbBacktestBtn" class="hb-btn hb-bt" title="Run COA 1.0 Session Backtest">⚡ Backtest</button>
      </div>

      <div class="hb-group">
        <input id="hbSlider" class="hb-slider" type="range" min="0" max="0" value="0" />
        <select id="hbTimeSelect" class="hb-select" title="Jump to Minute">
          <option value="">--:--</option>
        </select>
        <span id="hbStatusText" class="hb-status">0 / 0</span>
        <button id="hbBackLiveBtn" class="hb-btn hb-live">● Back to Live</button>
      </div>
    `;

    statusRow.insertAdjacentElement("afterend", bar);

    document.getElementById("hbSessionSelect").addEventListener("change", (e) => {
      stopPlayback();
      if (window.LtpChartModule?.clearBacktestMarkers) {
        window.LtpChartModule.clearBacktestMarkers();
      }
      const [date, expiry] = String(e.target.value || "").split("|");
      loadHistorySession(date, expiry);
    });

    document.getElementById("hbPrevBtn").addEventListener("click", () => {
      stopPlayback();
      if (HIST.currentIndex > 0) jumpToIndex(HIST.currentIndex - 1);
    });

    document.getElementById("hbNextBtn").addEventListener("click", () => {
      stopPlayback();
      if (HIST.currentIndex < HIST.times.length - 1) jumpToIndex(HIST.currentIndex + 1);
    });

    document.getElementById("hbPlayBtn").addEventListener("click", () => {
      if (HIST.playing) stopPlayback();
      else startPlayback();
    });

    document.getElementById("hbSpeedSelect").addEventListener("change", (e) => {
      HIST.speedMs = Number(e.target.value) || 800;
      if (HIST.playing) {
        stopPlayback();
        startPlayback();
      }
    });

    document.getElementById("hbSlider").addEventListener("input", (e) => {
      stopPlayback();
      jumpToIndex(Number(e.target.value) || 0);
    });

    document.getElementById("hbTimeSelect").addEventListener("change", (e) => {
      stopPlayback();
      const idx = HIST.times.indexOf(e.target.value);
      if (idx >= 0) jumpToIndex(idx);
    });

    document.getElementById("hbBacktestBtn").addEventListener("click", openBacktestModal);
    document.getElementById("hbBackLiveBtn").addEventListener("click", exitHistoricalMode);
  }

  function stopPlayback() {
    HIST.playing = false;
    if (HIST.playTimer) {
      clearInterval(HIST.playTimer);
      HIST.playTimer = null;
    }
    const btn = document.getElementById("hbPlayBtn");
    if (btn) {
      btn.textContent = "▶ Play";
      btn.classList.remove("hb-pause");
      btn.classList.add("hb-play");
    }
  }

  function startPlayback() {
    const stText = document.getElementById("hbStatusText");
    if (!HIST.times.length) {
      if (stText) stText.textContent = "No snapshots saved yet";
      return;
    }
    if (HIST.times.length < 2) {
      if (stText) {
        stText.textContent = "Only 1 frame saved (need ≥2 mins from market hours)";
      }
      return;
    }

    if (HIST.currentIndex >= HIST.times.length - 1) {
      HIST.currentIndex = 0;
      jumpToIndex(0);
    }

    HIST.playing = true;
    const btn = document.getElementById("hbPlayBtn");
    if (btn) {
      btn.textContent = "❚❚ Pause";
      btn.classList.remove("hb-play");
      btn.classList.add("hb-pause");
    }

    HIST.playTimer = setInterval(() => {
      if (HIST.currentIndex >= HIST.times.length - 1) {
        stopPlayback();
        return;
      }
      jumpToIndex(HIST.currentIndex + 1);
    }, HIST.speedMs);
  }

  function getSelectedSymbol() {
    return document.getElementById("symbolSelect")?.value || "NIFTY";
  }

  function applySnapshotToUi(snap, session, timeKey) {
    if (!snap) return;

    const reconstructedDiversions =
      Array.isArray(snap.diversions) && snap.diversions.length
        ? snap.diversions
        : (snap.strikes || []).map((r) => ({
            strike: r.strike,
            sDiversion: r.reversals?.sReversalVal || 0,
            rDiversion: r.reversals?.rReversalVal || 0
          }));

    const payload = {
      ok: true,
      ...snap,
      diversions: reconstructedDiversions,
      meta: {
        ...(snap.meta || {}),
        istDate: session?.date || snap.meta?.istDate || "",
        istTime: `${snap.istTime || timeKey || ""} (REPLAY)`
      },
      storage: {
        enabled: true,
        saved: true,
        istTime: `REPLAY ${timeKey || snap.istHm || ""}`
      }
    };

    if (typeof window.renderAll === "function") {
      window.renderAll(payload);
    }
    if (window.LtpChartModule) {
      if (typeof window.LtpChartModule.updateLtpData === "function") {
        window.LtpChartModule.updateLtpData(payload);
      }
      // Rewind the 5-Min candlesticks strictly to this exact replay minute
      if (typeof window.LtpChartModule.setReplayCutoff === "function" && session?.date && timeKey) {
        window.LtpChartModule.setReplayCutoff(session.date, timeKey, payload.meta?.spotPrice);
      }
    }
  }

  async function jumpToIndex(idx) {
    if (!HIST.activeSession || !HIST.times.length) return;
    const safeIdx = Math.max(0, Math.min(HIST.times.length - 1, idx));
    HIST.currentIndex = safeIdx;
    const timeKey = HIST.times[safeIdx];

    const slider = document.getElementById("hbSlider");
    const timeSel = document.getElementById("hbTimeSelect");
    const stText = document.getElementById("hbStatusText");
    if (slider) slider.value = String(safeIdx);
    if (timeSel) timeSel.value = timeKey;
    if (stText) {
      const testTag = HIST.isTestOnly ? " [Test]" : "";
      stText.textContent = `${timeKey} (${safeIdx + 1}/${HIST.times.length})${testTag}`;
    }

    const cacheKey = `${HIST.activeSession.key}|${timeKey}`;
    if (HIST.cache.has(cacheKey)) {
      applySnapshotToUi(HIST.cache.get(cacheKey), HIST.activeSession, timeKey);
      return;
    }

    try {
      const params = new URLSearchParams({
        symbol: HIST.activeSession.symbol,
        date: HIST.activeSession.date,
        expiry: HIST.activeSession.expiry,
        time: timeKey
      });
      const res = await fetch(`/api/history?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (json?.ok && json.snapshot) {
        HIST.cache.set(cacheKey, json.snapshot);
        applySnapshotToUi(json.snapshot, HIST.activeSession, timeKey);
      }
    } catch (_) {}
  }

  async function loadHistorySession(date = "", expiry = "") {
    const sym = getSelectedSymbol();
    const statusEl = document.getElementById("hbStatusText");
    const sessSel = document.getElementById("hbSessionSelect");
    const timeSel = document.getElementById("hbTimeSelect");
    const slider = document.getElementById("hbSlider");

    if (statusEl) statusEl.textContent = "Loading...";

    try {
      const params = new URLSearchParams({ symbol: sym });
      if (date) params.set("date", date);
      if (expiry) params.set("expiry", expiry);

      const res = await fetch(`/api/history?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || `HTTP ${res.status}`);

      HIST.sessions = Array.isArray(json.sessions) ? json.sessions : [];
      HIST.activeSession = json.activeSession || null;
      HIST.times = Array.isArray(json.times) ? json.times : [];
      HIST.isTestOnly = Boolean(json.isTestOnly);

      if (!HIST.sessions.length || !HIST.times.length) {
        if (sessSel) sessSel.innerHTML = `<option value="">No recorded sessions</option>`;
        if (timeSel) timeSel.innerHTML = `<option value="">--:--</option>`;
        if (slider) {
          slider.min = "0";
          slider.max = "0";
          slider.value = "0";
        }
        if (statusEl) {
          statusEl.textContent =
            json.storageEnabled === false
              ? "Add Upstash Redis keys in Vercel"
              : "No snapshots yet (cron records 09:15–15:30 IST)";
        }
        return;
      }

      if (sessSel) {
        sessSel.innerHTML = HIST.sessions
          .map(
            (s) =>
              `<option value="${s.date}|${s.expiry}">${formatDateLabel(s.date)} • Exp ${formatDateLabel(s.expiry)}</option>`
          )
          .join("");
        sessSel.value = `${HIST.activeSession.date}|${HIST.activeSession.expiry}`;
      }

      if (timeSel) {
        timeSel.innerHTML = HIST.times
          .map((t) => `<option value="${t}">${t} IST</option>`)
          .join("");
      }

      if (slider) {
        slider.min = "0";
        slider.max = String(HIST.times.length - 1);
      }

      const startIdx = Math.max(0, HIST.times.indexOf(json.selectedTime));
      if (json.snapshot) {
        HIST.cache.set(`${HIST.activeSession.key}|${json.selectedTime}`, json.snapshot);
      }
      jumpToIndex(startIdx);
    } catch (err) {
      if (statusEl) statusEl.textContent = `Err: ${err.message}`;
    }
  }

  function enterHistoricalMode() {
    if (HIST.open) {
      exitHistoricalMode();
      return;
    }
    HIST.open = true;
    const histBtn = document.getElementById("historicalBtn");
    const liveBtn = document.getElementById("liveToggleBtn");
    const bar = document.getElementById("histBar");

    if (liveBtn && liveBtn.classList.contains("live-active")) {
      HIST.wasLiveBeforeHistory = true;
      liveBtn.click();
    } else {
      HIST.wasLiveBeforeHistory = false;
    }

    if (histBtn) histBtn.classList.add("tab-active");
    if (bar) bar.classList.add("open");

    loadHistorySession();
  }

  function exitHistoricalMode() {
    if (!HIST.open) return;
    stopPlayback();
    HIST.open = false;

    const histBtn = document.getElementById("historicalBtn");
    const liveBtn = document.getElementById("liveToggleBtn");
    const bar = document.getElementById("histBar");

    if (histBtn) histBtn.classList.remove("tab-active");
    if (bar) bar.classList.remove("open");

    if (window.LtpChartModule?.clearReplayCutoff) {
      window.LtpChartModule.clearReplayCutoff();
    }

    if (HIST.wasLiveBeforeHistory && liveBtn && !liveBtn.classList.contains("live-active")) {
      liveBtn.click();
    }
    if (typeof window.fetchLtp === "function") {
      window.fetchLtp();
    }
  }

  /* ================= COA 1.0 SESSION BACKTEST SIMULATOR MODAL ================= */
  function buildBacktestModal() {
    if (document.getElementById("backtestModal")) return;

    const modal = document.createElement("div");
    modal.id = "backtestModal";
    modal.className = "modal-bg";
    modal.innerHTML = `
      <div class="modal-box" style="max-width:960px;">
        <div class="modal-header">
          <div id="btModalTitle" class="modal-title" style="font-size:15px;">COA 1.0 Session Backtester</div>
          <button class="modal-x" id="btCloseX">×</button>
        </div>

        <div class="modal-content">
          <div class="cmp-controls">
            <label style="font-weight:800;">Buffer:</label>
            <select id="btBufferSel" class="cmp-select" title="Entry distance buffer from EOS/EOR">
              <option value="0">0 pts</option>
              <option value="5" selected>5 pts</option>
              <option value="10">10 pts</option>
              <option value="15">15 pts</option>
            </select>

            <label style="font-weight:800;">Stop-Loss:</label>
            <select id="btSlSel" class="cmp-select" title="Stop-Loss Level">
              <option value="moderate" selected>Moderate (EOS-1 / EOR+1)</option>
              <option value="maxPain">Max Pain (EOS-2 / EOR+2)</option>
            </select>

            <label style="font-weight:800;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
              <input id="btFlipChk" type="checkbox" checked />
              Exit on Scenario Flip
            </label>

            <button id="btRunBtn" class="cmp-go bt-run">⚡ Run Backtest</button>
            <button id="btPlotBtn" class="cmp-go bt-plot" style="display:none;">Plot Markers on Chart</button>
          </div>

          <div id="btResultArea">
            <div class="cmp-note">Click "Run Backtest" to simulate pure COA 1.0 entries/exits across this session.</div>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-close-blue" id="btCloseBtn">CLOSE</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => modal.classList.remove("open");
    document.getElementById("btCloseX").addEventListener("click", closeModal);
    document.getElementById("btCloseBtn").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    document.getElementById("btRunBtn").addEventListener("click", runSessionBacktest);
    document.getElementById("btPlotBtn").addEventListener("click", () => {
      if (!HIST.lastBacktest || !HIST.activeSession) return;
      if (window.LtpChartModule?.setBacktestMarkers) {
        window.LtpChartModule.setBacktestMarkers(
          HIST.lastBacktest.trades || [],
          HIST.activeSession.date
        );
      }
      // Ensure right chart panel is visible
      const chartPanel = document.getElementById("chartPanel");
      const candleBtn = document.getElementById("candleBtn");
      if (chartPanel && !chartPanel.classList.contains("open")) {
        chartPanel.classList.add("open");
        if (candleBtn) candleBtn.classList.add("tab-active");
      }
      closeModal();
    });
  }

  function openBacktestModal() {
    const modal = document.getElementById("backtestModal");
    if (!modal) return;
    const title = document.getElementById("btModalTitle");
    if (HIST.activeSession && title) {
      title.textContent = `COA 1.0 Backtest — ${HIST.activeSession.symbol} (${formatDateLabel(HIST.activeSession.date)})`;
    }
    modal.classList.add("open");
    runSessionBacktest();
  }

  async function runSessionBacktest() {
    const out = document.getElementById("btResultArea");
    const plotBtn = document.getElementById("btPlotBtn");
    if (plotBtn) plotBtn.style.display = "none";

    if (!HIST.activeSession) {
      out.innerHTML = `<div class="cmp-note">No recorded Redis session selected. Wait for 09:15–15:30 IST snapshots first.</div>`;
      return;
    }

    const buffer = document.getElementById("btBufferSel").value;
    const slMode = document.getElementById("btSlSel").value;
    const exitOnFlip = document.getElementById("btFlipChk").checked ? "1" : "0";

    out.innerHTML = `<div class="cmp-note">Simulating COA 1.0 rules across ${HIST.activeSession.symbol} (${formatDateLabel(HIST.activeSession.date)})...</div>`;

    try {
      const params = new URLSearchParams({
        mode: "backtest",
        symbol: HIST.activeSession.symbol,
        date: HIST.activeSession.date,
        expiry: HIST.activeSession.expiry,
        buffer,
        slMode,
        exitOnFlip
      });

      const res = await fetch(`/api/history?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || `HTTP ${res.status}`);

      if (!json.backtest) {
        throw new Error("Backtest engine missing in api/history.js — commit Fix 3B to api/history.js first.");
      }

      const bt = json.backtest;
      const s = bt.summary;
      const trades = bt.trades || [];
      HIST.lastBacktest = bt;

      if (plotBtn && trades.length > 0) {
        plotBtn.style.display = "inline-block";
      }

      let warnHtml = "";
      if (json.isTestOnly || s.framesAnalyzed < 5) {
        warnHtml = `
          <div class="bt-warn">
            Only ${s.framesAnalyzed} snapshot(s) found (${s.startTime}–${s.endTime} IST). Full-session COA 1.0 signals require continuous 1-minute snapshots recorded by cron-job.org during NSE market hours (09:15–15:30 IST).
          </div>
        `;
      }

      const kpiHtml = `
        <div class="bt-kpi-grid">
          <div class="bt-kpi">
            <div class="bt-kpi-lbl">Frames</div>
            <div class="bt-kpi-val">${s.framesAnalyzed} (${s.startTime}–${s.endTime})</div>
          </div>
          <div class="bt-kpi">
            <div class="bt-kpi-lbl">Trades (W / L)</div>
            <div class="bt-kpi-val">${s.totalTrades} (${s.wins}W / ${s.losses}L)</div>
          </div>
          <div class="bt-kpi">
            <div class="bt-kpi-lbl">Win Rate</div>
            <div class="bt-kpi-val ${s.winRate >= 50 ? "cmp-pos" : "cmp-neg"}">${s.winRate.toFixed(1)}%</div>
          </div>
          <div class="bt-kpi">
            <div class="bt-kpi-lbl">Net Spot Pts</div>
            <div class="bt-kpi-val ${s.netPoints >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned2(s.netPoints)}</div>
          </div>
          <div class="bt-kpi">
            <div class="bt-kpi-lbl">Est. 1-Lot Option P&amp;L</div>
            <div class="bt-kpi-val ${s.estOptionPnl >= 0 ? "cmp-pos" : "cmp-neg"}">₹${fmtSigned(s.estOptionPnl)}</div>
          </div>
          <div class="bt-kpi">
            <div class="bt-kpi-lbl">Max Drawdown</div>
            <div class="bt-kpi-val cmp-neg">-${s.maxDrawdownPts.toFixed(2)} pts</div>
          </div>
        </div>
      `;

      let tableHtml = "";
      if (trades.length === 0) {
        tableHtml = `<div class="cmp-note">No COA 1.0 trade triggers hit in this session (try increasing Buffer to 10–15 pts or wait for full market-hour data).</div>`;
      } else {
        tableHtml = `
          <div style="font-size:10.5px;color:#4b5563;margin-bottom:6px;font-weight:700;">
            Tip: Click any trade row below to jump the Option Chain &amp; 5-Min Chart directly to that entry minute.
          </div>
          <table class="cmp-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Side</th>
                <th>Entry</th>
                <th>COA Scenario</th>
                <th>Level Used</th>
                <th>Target / SL</th>
                <th>Exit</th>
                <th>Reason</th>
                <th>Spot Pts</th>
                <th>Est. ₹ P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              ${trades
                .map(
                  (t, i) => `
                <tr class="bt-trade-row" data-jump-time="${t.entryTime}">
                  <td><strong>${i + 1}</strong></td>
                  <td><span class="${t.side === "CE" ? "bt-side-ce" : "bt-side-pe"}">${t.side}</span></td>
                  <td><strong>${t.entryTime}</strong><br>${fmt2(t.entryPrice)}</td>
                  <td>#${t.scenarioId} ${t.scenarioName}</td>
                  <td>${t.levelUsed}</td>
                  <td>T: ${fmt2(t.target)}<br>SL: ${fmt2(t.sl)}</td>
                  <td><strong>${t.exitTime}</strong><br>${fmt2(t.exitPrice)}</td>
                  <td><strong>${t.exitReason}</strong></td>
                  <td class="${t.pnlPts >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned2(t.pnlPts)}</td>
                  <td class="${t.estOptionPnl >= 0 ? "cmp-pos" : "cmp-neg"}">₹${fmtSigned(t.estOptionPnl)}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>
        `;
      }

      out.innerHTML = warnHtml + kpiHtml + tableHtml;

      // Wire clickable trade rows to jump directly to entry time in Historical Replay
      out.querySelectorAll("[data-jump-time]").forEach((rowEl) => {
        rowEl.addEventListener("click", () => {
          const hm = rowEl.getAttribute("data-jump-time");
          const idx = HIST.times.indexOf(hm);
          if (idx >= 0) {
            stopPlayback();
            document.getElementById("backtestModal").classList.remove("open");
            jumpToIndex(idx);
          }
        });
      });
    } catch (err) {
      out.innerHTML = `<div class="cmp-note cmp-neg">Backtest Error: ${err.message}</div>`;
    }
  }

  /* ================= COMPARE MODE MODAL ================= */
  function buildCompareModal() {
    if (document.getElementById("compareModal")) return;

    const modal = document.createElement("div");
    modal.id = "compareModal";
    modal.className = "modal-bg";
    modal.innerHTML = `
      <div class="modal-box" style="max-width:920px;">
        <div class="modal-header">
          <div class="modal-title" style="font-size:15px;">LTP Calculator — Compare Mode</div>
          <button class="modal-x" id="cmpCloseX">×</button>
        </div>

        <div class="modal-tabs">
          <div class="tab-btns">
            <button class="mtab active" data-cmptab="cmpPaneIndex">INDEX vs INDEX (LIVE)</button>
            <button class="mtab" data-cmptab="cmpPaneTime">TIME A vs TIME B (SNAPSHOTS)</button>
          </div>
          <span style="font-size:10.5px;font-weight:700;color:#4b5563;">Side-by-Side Analytics</span>
        </div>

        <div class="modal-content">
          <div id="cmpPaneIndex" class="cmp-pane">
            <div class="cmp-controls">
              <label style="font-weight:800;">Index A:</label>
              <select id="cmpSymA" class="cmp-select">
                <option value="NIFTY" selected>NIFTY</option>
                <option value="BANKNIFTY">BANKNIFTY</option>
                <option value="FINNIFTY">FINNIFTY</option>
                <option value="MIDCPNIFTY">MIDCPNIFTY</option>
                <option value="SENSEX">SENSEX</option>
              </select>
              <label style="font-weight:800;">Index B:</label>
              <select id="cmpSymB" class="cmp-select">
                <option value="NIFTY">NIFTY</option>
                <option value="BANKNIFTY" selected>BANKNIFTY</option>
                <option value="FINNIFTY">FINNIFTY</option>
                <option value="MIDCPNIFTY">MIDCPNIFTY</option>
                <option value="SENSEX">SENSEX</option>
              </select>
              <button id="cmpRunIndexBtn" class="cmp-go">Compare Live</button>
            </div>
            <div id="cmpIndexResult"><div class="cmp-note">Click "Compare Live" to compare two NSE indices side-by-side.</div></div>
          </div>

          <div id="cmpPaneTime" class="cmp-pane" style="display:none;">
            <div class="cmp-controls">
              <label style="font-weight:800;">Time A:</label>
              <select id="cmpTimeA" class="cmp-select"><option value="">Loading...</option></select>
              <label style="font-weight:800;">Time B:</label>
              <select id="cmpTimeB" class="cmp-select"><option value="">Loading...</option></select>
              <button id="cmpRunTimeBtn" class="cmp-go">Compare Times</button>
            </div>
            <div id="cmpTimeResult"><div class="cmp-note">Pick two saved timestamps to see exact OI, Volume &amp; Scenario shifts.</div></div>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-close-blue" id="cmpCloseBtn">CLOSE</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => modal.classList.remove("open");
    document.getElementById("cmpCloseX").addEventListener("click", closeModal);
    document.getElementById("cmpCloseBtn").addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    modal.querySelectorAll("[data-cmptab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        modal.querySelectorAll("[data-cmptab]").forEach((b) => b.classList.remove("active"));
        modal.querySelectorAll(".cmp-pane").forEach((p) => (p.style.display = "none"));
        btn.classList.add("active");
        const target = btn.getAttribute("data-cmptab");
        document.getElementById(target).style.display = "block";
        if (target === "cmpPaneTime") populateCompareTimes();
      });
    });

    document.getElementById("cmpRunIndexBtn").addEventListener("click", runIndexCompare);
    document.getElementById("cmpRunTimeBtn").addEventListener("click", runTimeCompare);
  }

  async function runIndexCompare() {
    const symA = document.getElementById("cmpSymA").value;
    const symB = document.getElementById("cmpSymB").value;
    const out = document.getElementById("cmpIndexResult");
    out.innerHTML = `<div class="cmp-note">Fetching live ${symA} &amp; ${symB} option chains...</div>`;

    try {
      const [resA, resB] = await Promise.all([
        fetch(`/api/ltp?symbol=${encodeURIComponent(symA)}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/ltp?symbol=${encodeURIComponent(symB)}`, { cache: "no-store" }).then((r) => r.json())
      ]);
      if (!resA?.ok || !resB?.ok) {
        throw new Error(resA?.error || resB?.error || "Failed to load index data");
      }

      const fmtSide = (s) =>
        s.status === "STRONG"
          ? `${s.strike} STRONG`
          : `${s.strike} ${s.status} → ${s.targetStrike} (${Number(s.weakPct || 0).toFixed(1)}%)`;

      out.innerHTML = `
        <table class="cmp-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>${resA.meta.symbol} (${formatDateLabel(resA.meta.expiry)})</th>
              <th>${resB.meta.symbol} (${formatDateLabel(resB.meta.expiry)})</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="cmp-metric">Spot Price / Lot</td>
              <td><strong>${fmt2(resA.meta.spotPrice)}</strong> (Lot ${resA.meta.lotSize})</td>
              <td><strong>${fmt2(resB.meta.spotPrice)}</strong> (Lot ${resB.meta.lotSize})</td>
            </tr>
            <tr>
              <td class="cmp-metric">COA 1.0 Scenario</td>
              <td><strong>#${resA.scenario.id} ${resA.scenario.bannerText}</strong></td>
              <td><strong>#${resB.scenario.id} ${resB.scenario.bannerText}</strong></td>
            </tr>
            <tr>
              <td class="cmp-metric">Resistance (Call)</td>
              <td class="cmp-neg">${fmtSide(resA.resistance)}</td>
              <td class="cmp-neg">${fmtSide(resB.resistance)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">Support (Put)</td>
              <td class="cmp-pos">${fmtSide(resA.support)}</td>
              <td class="cmp-pos">${fmtSide(resB.support)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">EOR / EOR+1</td>
              <td>${fmt2(resA.magicalLines.eor)} / ${fmt2(resA.magicalLines.eorPlus1)}</td>
              <td>${fmt2(resB.magicalLines.eor)} / ${fmt2(resB.magicalLines.eorPlus1)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">EOS / EOS-1</td>
              <td>${fmt2(resA.magicalLines.eos)} / ${fmt2(resA.magicalLines.eosMinus1)}</td>
              <td>${fmt2(resB.magicalLines.eos)} / ${fmt2(resB.magicalLines.eosMinus1)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">Resistance Risky / Max Pain</td>
              <td>${fmt2(resA.riskStrip.resistance.risky)} / ${fmt2(resA.riskStrip.resistance.maxPain)}</td>
              <td>${fmt2(resB.riskStrip.resistance.risky)} / ${fmt2(resB.riskStrip.resistance.maxPain)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">Support Risky / Max Pain</td>
              <td>${fmt2(resA.riskStrip.support.risky)} / ${fmt2(resA.riskStrip.support.maxPain)}</td>
              <td>${fmt2(resB.riskStrip.support.risky)} / ${fmt2(resB.riskStrip.support.maxPain)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">Total PCR (OI / Vol)</td>
              <td>${Number(resA.totals.pcrOi || 0).toFixed(2)} / ${Number(resA.totals.pcrVol || 0).toFixed(2)}</td>
              <td>${Number(resB.totals.pcrOi || 0).toFixed(2)} / ${Number(resB.totals.pcrVol || 0).toFixed(2)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">PE - CE Net OI</td>
              <td class="${resA.totals.diffOi >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned(resA.totals.diffOi)}</td>
              <td class="${resB.totals.diffOi >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned(resB.totals.diffOi)}</td>
            </tr>
          </tbody>
        </table>
      `;
    } catch (err) {
      out.innerHTML = `<div class="cmp-note cmp-neg">Error: ${err.message}</div>`;
    }
  }

  let compareSessionMeta = null;

  async function populateCompareTimes() {
    const sym = getSelectedSymbol();
    const selA = document.getElementById("cmpTimeA");
    const selB = document.getElementById("cmpTimeB");
    const out = document.getElementById("cmpTimeResult");

    try {
      const res = await fetch(`/api/history?symbol=${encodeURIComponent(sym)}`, { cache: "no-store" });
      const json = await res.json();
      if (!json?.ok || !json.times?.length) {
        selA.innerHTML = `<option value="">No snapshots</option>`;
        selB.innerHTML = `<option value="">No snapshots</option>`;
        out.innerHTML = `<div class="cmp-note">No saved timestamps found in Redis for ${sym} yet.</div>`;
        return;
      }

      compareSessionMeta = json.activeSession;
      const opts = json.times.map((t) => `<option value="${t}">${t} IST</option>`).join("");
      selA.innerHTML = opts;
      selB.innerHTML = opts;
      selA.value = json.times[0];
      selB.value = json.times[json.times.length - 1];
    } catch (err) {
      out.innerHTML = `<div class="cmp-note cmp-neg">Error: ${err.message}</div>`;
    }
  }

  async function runTimeCompare() {
    const out = document.getElementById("cmpTimeResult");
    if (!compareSessionMeta) {
      out.innerHTML = `<div class="cmp-note">No saved session available to compare.</div>`;
      return;
    }

    const tA = document.getElementById("cmpTimeA").value;
    const tB = document.getElementById("cmpTimeB").value;
    if (!tA || !tB) return;

    out.innerHTML = `<div class="cmp-note">Comparing ${tA} IST vs ${tB} IST...</div>`;

    try {
      const base = `symbol=${encodeURIComponent(compareSessionMeta.symbol)}&date=${encodeURIComponent(compareSessionMeta.date)}&expiry=${encodeURIComponent(compareSessionMeta.expiry)}`;
      const [resA, resB] = await Promise.all([
        fetch(`/api/history?${base}&time=${encodeURIComponent(tA)}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/history?${base}&time=${encodeURIComponent(tB)}`, { cache: "no-store" }).then((r) => r.json())
      ]);

      const A = resA?.snapshot;
      const B = resB?.snapshot;
      if (!A || !B) throw new Error("Snapshot missing for selected time.");

      const spotDiff = Number((B.meta.spotPrice - A.meta.spotPrice).toFixed(2));
      const mapA = new Map((A.strikes || []).map((r) => [r.strike, r]));
      const commonRows = (B.strikes || []).filter((r) => mapA.has(r.strike));

      const strikeRowsHtml = commonRows
        .map((rB) => {
          const rA = mapA.get(rB.strike);
          const ceOiD = (rB.call?.oi || 0) - (rA.call?.oi || 0);
          const ceVolD = (rB.call?.volume || 0) - (rA.call?.volume || 0);
          const peVolD = (rB.put?.volume || 0) - (rA.put?.volume || 0);
          const peOiD = (rB.put?.oi || 0) - (rA.put?.oi || 0);

          return `
            <tr>
              <td class="${ceOiD >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned(ceOiD)}</td>
              <td class="${ceVolD >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned(ceVolD)}</td>
              <td class="cmp-strike">${rB.strike}</td>
              <td class="${peVolD >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned(peVolD)}</td>
              <td class="${peOiD >= 0 ? "cmp-pos" : "cmp-neg"}">${fmtSigned(peOiD)}</td>
            </tr>
          `;
        })
        .join("");

      out.innerHTML = `
        <table class="cmp-table" style="margin-bottom:12px;">
          <thead>
            <tr>
              <th>Summary (${compareSessionMeta.symbol})</th>
              <th>${tA} IST</th>
              <th>${tB} IST</th>
              <th>Change</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="cmp-metric">Spot Price</td>
              <td>${fmt2(A.meta.spotPrice)}</td>
              <td>${fmt2(B.meta.spotPrice)}</td>
              <td class="${spotDiff >= 0 ? "cmp-pos" : "cmp-neg"}">${spotDiff >= 0 ? "+" : ""}${spotDiff.toFixed(2)}</td>
            </tr>
            <tr>
              <td class="cmp-metric">COA 1.0 Scenario</td>
              <td>#${A.scenario.id} ${A.scenario.bannerText}</td>
              <td>#${B.scenario.id} ${B.scenario.bannerText}</td>
              <td>${A.scenario.id === B.scenario.id ? "Unchanged" : `#${A.scenario.id} → #${B.scenario.id}`}</td>
            </tr>
            <tr>
              <td class="cmp-metric">Resistance / EOR</td>
              <td>${A.resistance.strike} (${A.resistance.status}) / ${fmt2(A.magicalLines.eor)}</td>
              <td>${B.resistance.strike} (${B.resistance.status}) / ${fmt2(B.magicalLines.eor)}</td>
              <td>${fmt2(Number((B.magicalLines.eor - A.magicalLines.eor).toFixed(2)))}</td>
            </tr>
            <tr>
              <td class="cmp-metric">Support / EOS</td>
              <td>${A.support.strike} (${A.support.status}) / ${fmt2(A.magicalLines.eos)}</td>
              <td>${B.support.strike} (${B.support.status}) / ${fmt2(B.magicalLines.eos)}</td>
              <td>${fmt2(Number((B.magicalLines.eos - A.magicalLines.eos).toFixed(2)))}</td>
            </tr>
          </tbody>
        </table>

        <table class="cmp-table">
          <thead>
            <tr>
              <th>CE OI Δ</th>
              <th>CE VOL Δ</th>
              <th>STRIKE</th>
              <th>PE VOL Δ</th>
              <th>PE OI Δ</th>
            </tr>
          </thead>
          <tbody>${strikeRowsHtml}</tbody>
        </table>
      `;
    } catch (err) {
      out.innerHTML = `<div class="cmp-note cmp-neg">Error: ${err.message}</div>`;
    }
  }

  function wireButtons() {
    const histBtn = document.getElementById("historicalBtn");
    if (histBtn) {
      histBtn.addEventListener("click", enterHistoricalMode);
    }

    const cmpBtn = document.getElementById("compareBtn");
    if (cmpBtn) {
      cmpBtn.addEventListener("click", () => {
        const modal = document.getElementById("compareModal");
        if (modal) {
          modal.classList.add("open");
          runIndexCompare();
        }
      });
    }

    const symSel = document.getElementById("symbolSelect");
    if (symSel) {
      symSel.addEventListener("change", () => {
        if (HIST.open) {
          stopPlayback();
          if (window.LtpChartModule?.clearBacktestMarkers) {
            window.LtpChartModule.clearBacktestMarkers();
          }
          loadHistorySession();
        }
      });
    }

    const liveBtn = document.getElementById("liveToggleBtn");
    if (liveBtn) {
      liveBtn.addEventListener("click", () => {
        setTimeout(() => {
          if (HIST.open && liveBtn.classList.contains("live-active")) {
            stopPlayback();
            HIST.open = false;
            document.getElementById("historicalBtn")?.classList.remove("tab-active");
            document.getElementById("histBar")?.classList.remove("open");
            if (window.LtpChartModule?.clearReplayCutoff) {
              window.LtpChartModule.clearReplayCutoff();
            }
            if (typeof window.fetchLtp === "function") window.fetchLtp();
          }
        }, 30);
      });
    }
  }

  function boot() {
    injectStyles();
    buildHistoricalBar();
    buildBacktestModal();
    buildCompareModal();
    wireButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
