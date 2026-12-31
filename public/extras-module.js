// public/extras-module.js
// Self-contained Historical Playback Toolbar + Compare Mode Modal (Index vs Index & Time A vs Time B)

(function () {
  if (window.__LTP_EXTRAS_LOADED__) return;
  window.__LTP_EXTRAS_LOADED__ = true;

  const HIST = {
    open: false,
    playing: false,
    playTimer: null,
    speedMs: 1200,
    wasLiveBeforeHistory: false,
    sessions: [],
    activeSession: null,
    times: [],
    currentIndex: 0,
    cache: new Map()
  };

  const inFmt = new Intl.NumberFormat("en-IN");
  const fmtInt = (n) => inFmt.format(Math.round(Number(n) || 0));
  const fmtSigned = (n) => {
    const v = Math.round(Number(n) || 0);
    return (v > 0 ? "+" : "") + inFmt.format(v);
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
      .hb-btn.hb-live { background: #e11d48; border-color: #f43f5e; }
      .hb-slider {
        width: 190px;
        accent-color: #f59e0b;
        cursor: pointer;
      }
      .hb-status {
        font-weight: 700;
        color: #fde047;
        font-size: 11px;
      }

      /* COMPARE MODAL EXTRAS */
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
      table.cmp-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11.5px;
      }
      table.cmp-table th, table.cmp-table td {
        border: 1px solid #d4d7dc;
        padding: 6px 8px;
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
    if (!HIST.times.length) return;
    if (HIST.currentIndex >= HIST.times.length - 1) {
      HIST.currentIndex = 0;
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

  function applySnapshotToUi(snap, session) {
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
        istTime: `${snap.istTime || snap.istHm || ""} (REPLAY)`
      },
      storage: {
        enabled: true,
        saved: true,
        istTime: `REPLAY ${snap.istHm || ""}`
      }
    };

    if (typeof window.renderAll === "function") {
      window.renderAll(payload);
    }
    if (window.LtpChartModule && typeof window.LtpChartModule.updateLtpData === "function") {
      window.LtpChartModule.updateLtpData(payload);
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
    if (stText) stText.textContent = `${timeKey} (${safeIdx + 1}/${HIST.times.length})`;

    const cacheKey = `${HIST.activeSession.key}|${timeKey}`;
    if (HIST.cache.has(cacheKey)) {
      applySnapshotToUi(HIST.cache.get(cacheKey), HIST.activeSession);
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
        applySnapshotToUi(json.snapshot, HIST.activeSession);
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

      if (!HIST.sessions.length || !HIST.times.length) {
        if (sessSel) sessSel.innerHTML = `<option value="">No recorded sessions</option>`;
        if (timeSel) timeSel.innerHTML = `<option value="">--:--</option>`;
        if (slider) {
          slider.min = "0";
          slider.max = "0";
          slider.value = "0";
        }
        if (statusEl) {
          statusEl.textContent = json.storageEnabled === false
            ? "Add Upstash Redis keys in Vercel"
            : "No snapshots yet (run cron-snapshot)";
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

    // Pause live polling while replaying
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

    if (HIST.wasLiveBeforeHistory && liveBtn && !liveBtn.classList.contains("live-active")) {
      liveBtn.click();
    }
    if (typeof window.fetchLtp === "function") {
      window.fetchLtp();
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
          <!-- TAB 1: INDEX VS INDEX -->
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

          <!-- TAB 2: TIME A VS TIME B -->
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

    // If user switches symbol while in Historical mode, reload sessions for that symbol
    const symSel = document.getElementById("symbolSelect");
    if (symSel) {
      symSel.addEventListener("change", () => {
        if (HIST.open) {
          stopPlayback();
          loadHistorySession();
        }
      });
    }

    // If user clicks Live manually while in Historical mode, exit Historical mode
    const liveBtn = document.getElementById("liveToggleBtn");
    if (liveBtn) {
      liveBtn.addEventListener("click", () => {
        setTimeout(() => {
          if (HIST.open && liveBtn.classList.contains("live-active")) {
            stopPlayback();
            HIST.open = false;
            document.getElementById("historicalBtn")?.classList.remove("tab-active");
            document.getElementById("histBar")?.classList.remove("open");
            if (typeof window.fetchLtp === "function") window.fetchLtp();
          }
        }, 30);
      });
    }
  }

  function boot() {
    injectStyles();
    buildHistoricalBar();
    buildCompareModal();
    wireButtons();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
