// public/chart-module.js
// Right-Side 5-Min Candlestick Chart (4/6 Magical SPOT Lines + AI LTP + SET D)
// Synced with Historical Bar-by-Bar Rewind & COA 1.0 Backtest Trade Markers

(function () {
  if (window.__LTP_CHART_MODULE_LOADED__) return;
  window.__LTP_CHART_MODULE_LOADED__ = true;

  const CHART_STATE = {
    symbol: "NIFTY",
    tf: "5",
    days: "1",
    mode: "LIVE",       // LIVE | AI_LTP
    lineCount: 6,       // 4 | 6
    setD: 0,            // 0 | 1 | 2 | 3
    allCandles: [],
    sessionDates: [],
    lastLtpData: null,
    replayCutoff: null, // { date: "YYYY-MM-DD", hm: "HH:MM", cutoffSec: number, spotPrice: number }
    backtestMarkers: [],
    chart: null,
    series: null,
    priceLines: [],
    candleTimer: null,
    liveEnabled: true,
    showChain: true,
    libReady: false
  };

  function injectStyles() {
    if (document.getElementById("ltp-chart-module-css")) return;
    const style = document.createElement("style");
    style.id = "ltp-chart-module-css";
    style.textContent = `
      .chain-container.ch-hidden { display: none !important; }
      #chartPanel {
        width: 450px !important;
        position: sticky;
        top: 42px;
      }
      #chartPanel.ch-full {
        width: 100% !important;
        flex: 1 !important;
        position: static !important;
      }
      .cm-head {
        padding: 6px 8px;
        border-bottom: 1px solid #d4d7dc;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        background: #f8fafc;
        flex-wrap: wrap;
      }
      .cm-title {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        font-weight: 800;
        color: #111827;
      }
      .cm-btn {
        height: 22px;
        padding: 0 8px;
        border-radius: 4px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #111827;
        font-size: 10.5px;
        font-weight: 800;
        cursor: pointer;
      }
      .cm-btn:hover { background: #f1f5f9; }
      .cm-btn.cm-dark { background: #111827; border-color: #000; color: #fff; }
      .cm-btn.cm-live { background: #16a34a; border-color: #15803d; color: #fff; }
      .cm-btn.cm-ai { background: #7c3aed; border-color: #6d28d9; color: #fff; }
      .cm-subbar {
        padding: 5px 8px;
        border-bottom: 1px solid #d4d7dc;
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        background: #ffffff;
      }
      .cm-select {
        height: 23px;
        padding: 0 6px;
        border-radius: 4px;
        border: 1px solid #9ca3af;
        background: #f9fafb;
        color: #111;
        font-size: 10.5px;
        font-weight: 700;
        cursor: pointer;
      }
      .cm-tag {
        margin-left: auto;
        font-size: 10px;
        font-weight: 800;
        padding: 2px 6px;
        border-radius: 3px;
        background: #eff6ff;
        color: #1d4ed8;
      }
      .cm-tag.cm-tag-replay {
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #f59e0b;
      }
      .cm-canvas-wrap {
        position: relative;
        width: 100%;
        height: 465px;
        background: #ffffff;
      }
      #cmChartCanvas {
        width: 100%;
        height: 100%;
      }
      .cm-ai-overlay {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 10;
        padding: 4px 9px;
        border-radius: 4px;
        font-size: 10.5px;
        font-weight: 800;
        display: none;
        pointer-events: none;
        box-shadow: 0 1px 4px rgba(0,0,0,0.16);
      }
      .cm-ov-red { background: #fee2e2; color: #991b1b; border: 1px solid #dc2626; }
      .cm-ov-green { background: #dcfce7; color: #166534; border: 1px solid #16a34a; }
      .cm-ov-yellow { background: #fef9c3; color: #854d0e; border: 1px solid #ca8a04; }
      .cm-legend {
        padding: 6px 8px;
        border-top: 1px solid #d4d7dc;
        background: #f8fafc;
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
        font-size: 10px;
        font-weight: 700;
      }
      .cm-leg-item {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        padding: 2px 6px;
        border-radius: 3px;
        color: #111827;
      }
      .cm-leg-dot {
        width: 9px;
        height: 3px;
        display: inline-block;
      }
      @media (max-width: 1180px) {
        #chartPanel { width: 100% !important; position: static !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function loadLightweightCharts() {
    if (window.LightweightCharts) {
      CHART_STATE.libReady = true;
      return Promise.resolve(window.LightweightCharts);
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js";
      s.onload = () => {
        CHART_STATE.libReady = true;
        resolve(window.LightweightCharts);
      };
      s.onerror = () => reject(new Error("Failed to load LightweightCharts CDN"));
      document.head.appendChild(s);
    });
  }

  function formatDateLabel(iso) {
    if (!iso || !iso.includes("-")) return iso || "";
    const [y, m, d] = iso.split("-");
    return `${d}-${m}-${y}`;
  }

  function toIstChartSec(dateStr, hmStr, sec = 59) {
    const [y, m, d] = String(dateStr || "").split("-").map(Number);
    const [hh, mm] = String(hmStr || "").split(":").map(Number);
    if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
    // Matches api/candles.js +19800s IST-shifted timestamps
    return Math.floor(Date.UTC(y, m - 1, d, hh, mm, sec) / 1000);
  }

  function buildChartPanelDom() {
    const panel = document.getElementById("chartPanel");
    if (!panel) return false;

    panel.innerHTML = `
      <div class="cm-head">
        <span class="cm-title">
          <button id="cmLineCountBtn" class="cm-btn cm-dark" title="Switch 4 vs 6 Magical SPOT Lines">6 Lines</button>
          Magical SPOT Lines
        </span>
        <div style="display:flex;gap:4px;">
          <button id="cmLiveBtn" class="cm-btn cm-live">Live</button>
          <button id="cmAiBtn" class="cm-btn">AI LTP</button>
        </div>
      </div>

      <div class="cm-subbar">
        <select id="cmTfSelect" class="cm-select" title="Candle Timeframe">
          <option value="1">1Min</option>
          <option value="3">3Min</option>
          <option value="5" selected>5Min</option>
          <option value="15">15Min</option>
          <option value="30">30Min</option>
        </select>

        <select id="cmDaysSelect" class="cm-select" title="Sessions">
          <option value="1" selected>1D</option>
          <option value="2">2D</option>
          <option value="5">5D</option>
        </select>

        <select id="cmSetDSelect" class="cm-select" title="SET D Diversion-to-Diversion Scalping">
          <option value="0" selected>SET D: OFF</option>
          <option value="1">SET D: D1</option>
          <option value="2">SET D: D2</option>
          <option value="3">SET D: D3</option>
        </select>

        <span id="cmSessionTag" class="cm-tag">Loading...</span>
      </div>

      <div class="cm-canvas-wrap">
        <div id="cmAiOverlay" class="cm-ai-overlay"></div>
        <div id="cmChartCanvas"></div>
      </div>

      <div id="cmLegend" class="cm-legend"></div>
      <div id="magicalSlot" style="display:none;"></div>
    `;

    document.getElementById("cmLineCountBtn").addEventListener("click", (e) => {
      CHART_STATE.lineCount = CHART_STATE.lineCount === 6 ? 4 : 6;
      e.target.textContent = `${CHART_STATE.lineCount} Lines`;
      drawOverlayLines();
    });

    document.getElementById("cmLiveBtn").addEventListener("click", () => {
      CHART_STATE.mode = "LIVE";
      document.getElementById("cmLiveBtn").classList.add("cm-live");
      document.getElementById("cmAiBtn").classList.remove("cm-ai");
      drawOverlayLines();
    });

    document.getElementById("cmAiBtn").addEventListener("click", () => {
      CHART_STATE.mode = "AI_LTP";
      document.getElementById("cmAiBtn").classList.add("cm-ai");
      document.getElementById("cmLiveBtn").classList.remove("cm-live");
      drawOverlayLines();
    });

    document.getElementById("cmTfSelect").addEventListener("change", (e) => {
      CHART_STATE.tf = e.target.value;
      fetchCandles();
    });

    document.getElementById("cmDaysSelect").addEventListener("change", (e) => {
      CHART_STATE.days = e.target.value;
      fetchCandles();
    });

    document.getElementById("cmSetDSelect").addEventListener("change", (e) => {
      CHART_STATE.setD = Number(e.target.value) || 0;
      drawOverlayLines();
    });

    return true;
  }

  function initChartInstance() {
    const container = document.getElementById("cmChartCanvas");
    if (!container || CHART_STATE.chart || !window.LightweightCharts) return;

    const LC = window.LightweightCharts;
    CHART_STATE.chart = LC.createChart(container, {
      width: container.clientWidth || 440,
      height: container.clientHeight || 465,
      layout: {
        background: { color: "#ffffff" },
        textColor: "#111827",
        fontSize: 11
      },
      grid: {
        vertLines: { color: "#f1f5f9" },
        horzLines: { color: "#f1f5f9" }
      },
      crosshair: {
        mode: LC.CrosshairMode.Normal
      },
      rightPriceScale: {
        borderColor: "#cbd5e1"
      },
      timeScale: {
        borderColor: "#cbd5e1",
        timeVisible: true,
        secondsVisible: false
      }
    });

    CHART_STATE.series = CHART_STATE.chart.addCandlestickSeries({
      upColor: "#16a34a",
      downColor: "#dc2626",
      borderVisible: false,
      wickUpColor: "#16a34a",
      wickDownColor: "#dc2626"
    });

    const ro = new ResizeObserver(() => resizeChart());
    ro.observe(container);
  }

  function resizeChart() {
    const container = document.getElementById("cmChartCanvas");
    if (!CHART_STATE.chart || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w > 20 && h > 20) {
      CHART_STATE.chart.applyOptions({ width: w, height: h });
    }
  }

  function clearLines() {
    if (!CHART_STATE.series) return;
    for (const pl of CHART_STATE.priceLines) {
      try { CHART_STATE.series.removePriceLine(pl); } catch (_) {}
    }
    CHART_STATE.priceLines = [];
  }

  function plotLine(price, title, color, lineWidth, lineStyle) {
    const num = Number(price);
    if (!CHART_STATE.series || !Number.isFinite(num) || num <= 0) return null;
    const pl = CHART_STATE.series.createPriceLine({
      price: num,
      color,
      lineWidth,
      lineStyle,
      axisLabelVisible: true,
      title
    });
    CHART_STATE.priceLines.push(pl);
    return { price: num, title, color };
  }

  function applyVisibleCandles() {
    if (!CHART_STATE.series || !CHART_STATE.allCandles.length) return;
    const tag = document.getElementById("cmSessionTag");
    const rc = CHART_STATE.replayCutoff;

    let visible = CHART_STATE.allCandles;

    if (rc && rc.cutoffSec) {
      const dayStartSec = toIstChartSec(rc.date, "09:00", 0);
      const sameDayBars = CHART_STATE.allCandles.filter(
        (c) => (!dayStartSec || c.time >= dayStartSec) && c.time <= rc.cutoffSec
      );

      if (sameDayBars.length > 0) {
        visible = sameDayBars.map((c) => ({ ...c }));
        const tfSec = (Number(CHART_STATE.tf) || 5) * 60;
        const last = visible[visible.length - 1];
        const spot = Number(rc.spotPrice) || 0;
        // Adjust only the forming bar close/high/low to exact replay minute spot
        if (spot > 0 && rc.cutoffSec - last.time < tfSec) {
          last.close = spot;
          last.high = Math.max(last.high, spot);
          last.low = Math.min(last.low, spot);
        }
      } else {
        // Fallback when testing after-hours / holiday date with no candles on that calendar day
        const priorBars = CHART_STATE.allCandles.filter((c) => c.time <= rc.cutoffSec);
        visible = priorBars.length ? priorBars : CHART_STATE.allCandles;
      }

      if (tag) {
        tag.classList.add("cm-tag-replay");
        tag.textContent = `REPLAY ${rc.hm} • ${visible.length} bars`;
      }
    } else if (tag) {
      tag.classList.remove("cm-tag-replay");
      const lastDate = CHART_STATE.sessionDates[CHART_STATE.sessionDates.length - 1] || "";
      tag.textContent = lastDate
        ? `${formatDateLabel(lastDate)} • ${visible.length} bars`
        : `${visible.length} bars`;
    }

    CHART_STATE.series.setData(visible);

    // Re-apply Backtest markers filtered to visible bar range
    if (CHART_STATE.backtestMarkers.length && visible.length) {
      const maxT = visible[visible.length - 1].time;
      const minT = visible[0].time;
      const filteredMarkers = CHART_STATE.backtestMarkers
        .filter((m) => m.time >= minT && m.time <= maxT)
        .sort((a, b) => a.time - b.time);
      CHART_STATE.series.setMarkers(filteredMarkers);
    } else {
      CHART_STATE.series.setMarkers([]);
    }

    CHART_STATE.chart.timeScale().fitContent();
    drawOverlayLines();
  }

  function drawOverlayLines() {
    if (!CHART_STATE.series || !CHART_STATE.lastLtpData || !window.LightweightCharts) return;
    clearLines();

    const { magicalLines, riskStrip, scenario, diversions, meta } = CHART_STATE.lastLtpData;
    const LS = window.LightweightCharts.LineStyle;
    const ov = document.getElementById("cmAiOverlay");
    const legend = [];

    const add = (price, title, color, w = 2, st = LS.Solid) => {
      const item = plotLine(price, title, color, w, st);
      if (item) legend.push(item);
    };

    if (CHART_STATE.mode === "LIVE") {
      ov.style.display = "none";
      add(magicalLines.eor, "EOR", "#dc2626", 2, LS.Solid);
      add(magicalLines.eorPlus1, "EOR+1", "#ef4444", 1, LS.Dashed);
      if (CHART_STATE.lineCount === 6) {
        add(magicalLines.eorPlus2, "EOR+2", "#991b1b", 1, LS.Dotted);
      }
      add(magicalLines.eos, "EOS", "#16a34a", 2, LS.Solid);
      add(magicalLines.eosMinus1, "EOS-1", "#22c55e", 1, LS.Dashed);
      if (CHART_STATE.lineCount === 6) {
        add(magicalLines.eosMinus2, "EOS-2", "#166534", 1, LS.Dotted);
      }
    } else {
      const id = scenario?.id || 1;
      const isBearish = id === 2 || id === 4 || id === 6;
      const isBullish = id === 3 || id === 5 || id === 7;
      const isRisky = id === 8 || id === 9;

      if (isBearish) {
        ov.className = "cm-ai-overlay cm-ov-red";
        ov.textContent = `AI LTP: ${scenario.name} — PE ONLY (Support Lines Hidden)`;
        ov.style.display = "block";
        add(riskStrip.resistance.risky, "R Risky (PE)", "#dc2626", 2, LS.Solid);
        add(riskStrip.resistance.moderate, "R Moderate", "#ef4444", 2, LS.Dashed);
        add(riskStrip.resistance.maxPain, "R Max Pain (SL)", "#7f1d1d", 2, LS.Dotted);
      } else if (isBullish) {
        ov.className = "cm-ai-overlay cm-ov-green";
        ov.textContent = `AI LTP: ${scenario.name} — CE ONLY (Resistance Lines Hidden)`;
        ov.style.display = "block";
        add(riskStrip.support.risky, "S Risky (CE)", "#16a34a", 2, LS.Solid);
        add(riskStrip.support.moderate, "S Moderate", "#22c55e", 2, LS.Dashed);
        add(riskStrip.support.maxPain, "S Max Pain (SL)", "#14532d", 2, LS.Dotted);
      } else if (isRisky) {
        ov.className = "cm-ai-overlay cm-ov-yellow";
        ov.textContent = `AI LTP: COA 1.0 #${id} BOTH SIDE RISKY — NO TRADE`;
        ov.style.display = "block";
        add(magicalLines.eor, "EOR (Watch)", "#9ca3af", 1, LS.Dotted);
        add(magicalLines.eos, "EOS (Watch)", "#9ca3af", 1, LS.Dotted);
      } else {
        ov.className = "cm-ai-overlay cm-ov-green";
        ov.textContent = `AI LTP: CONSOLIDATION — CE @ EOS & PE @ EOR`;
        ov.style.display = "block";
        add(riskStrip.resistance.risky, "R Risky (PE)", "#dc2626", 2, LS.Solid);
        add(riskStrip.resistance.moderate, "R Moderate", "#ef4444", 1, LS.Dashed);
        add(riskStrip.support.risky, "S Risky (CE)", "#16a34a", 2, LS.Solid);
        add(riskStrip.support.moderate, "S Moderate", "#22c55e", 1, LS.Dashed);
      }
    }

    if (CHART_STATE.setD > 0 && Array.isArray(diversions) && diversions.length) {
      const spot = Number(meta?.spotPrice) || 0;
      const above = diversions
        .filter((d) => d.rDiversion > spot)
        .sort((a, b) => a.rDiversion - b.rDiversion)
        .slice(0, CHART_STATE.setD);
      const below = diversions
        .filter((d) => d.sDiversion <= spot)
        .sort((a, b) => b.sDiversion - a.sDiversion)
        .slice(0, CHART_STATE.setD);

      above.forEach((d, idx) => {
        add(d.rDiversion, `D${idx + 1} Up (${d.strike})`, "#9333ea", 1, LS.LargeDashed);
      });
      below.forEach((d, idx) => {
        add(d.sDiversion, `D${idx + 1} Dn (${d.strike})`, "#ea580c", 1, LS.LargeDashed);
      });
    }

    const legEl = document.getElementById("cmLegend");
    if (legEl) {
      legEl.innerHTML = legend
        .map(
          (item) =>
            `<span class="cm-leg-item"><span class="cm-leg-dot" style="background:${item.color};"></span>${item.title}: <strong>${item.price.toFixed(2)}</strong></span>`
        )
        .join("");
    }
  }

  async function fetchCandles() {
    const tag = document.getElementById("cmSessionTag");
    try {
      await loadLightweightCharts();
      initChartInstance();

      const params = new URLSearchParams({
        symbol: CHART_STATE.symbol,
        interval: CHART_STATE.tf,
        days: CHART_STATE.days
      });
      const res = await fetch(`/api/candles?${params.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || `HTTP ${res.status}`);

      CHART_STATE.allCandles = Array.isArray(json.candles) ? json.candles : [];
      CHART_STATE.sessionDates = Array.isArray(json.sessionDates) ? json.sessionDates : [];
      applyVisibleCandles();
    } catch (err) {
      if (tag) tag.textContent = "Chart Err";
    }
  }

  async function setReplayCutoff(dateStr, hmStr, spotPrice) {
    const cutoffSec = toIstChartSec(dateStr, hmStr, 59);
    CHART_STATE.replayCutoff = { date: dateStr, hm: hmStr, cutoffSec, spotPrice };

    // If replaying a session from an earlier day not yet loaded, pull 5D candles once
    if (
      dateStr &&
      !CHART_STATE.sessionDates.includes(dateStr) &&
      Number(CHART_STATE.days) < 5
    ) {
      CHART_STATE.days = "5";
      const daysSel = document.getElementById("cmDaysSelect");
      if (daysSel) daysSel.value = "5";
      await fetchCandles();
      return;
    }
    applyVisibleCandles();
  }

  function clearReplayCutoff() {
    CHART_STATE.replayCutoff = null;
    CHART_STATE.backtestMarkers = [];
    applyVisibleCandles();
  }

  function snapToNearestBarTime(targetSec) {
    if (!CHART_STATE.allCandles.length || !targetSec) return null;
    let best = null;
    for (const c of CHART_STATE.allCandles) {
      if (c.time <= targetSec) best = c.time;
      else break;
    }
    return best;
  }

  function setBacktestMarkers(trades, dateStr) {
    if (!Array.isArray(trades) || !dateStr) {
      CHART_STATE.backtestMarkers = [];
      applyVisibleCandles();
      return;
    }

    const markers = [];
    for (const t of trades) {
      const entrySec = toIstChartSec(dateStr, t.entryTime, 59);
      const entryBar = snapToNearestBarTime(entrySec);
      if (entryBar) {
        markers.push({
          time: entryBar,
          position: t.side === "CE" ? "belowBar" : "aboveBar",
          color: t.side === "CE" ? "#16a34a" : "#dc2626",
          shape: t.side === "CE" ? "arrowUp" : "arrowDown",
          text: `${t.side} @${t.entryPrice}`
        });
      }

      const exitSec = toIstChartSec(dateStr, t.exitTime, 59);
      const exitBar = snapToNearestBarTime(exitSec);
      if (exitBar) {
        markers.push({
          time: exitBar,
          position: t.side === "CE" ? "aboveBar" : "belowBar",
          color: t.pnlPts >= 0 ? "#2563eb" : "#b91c1c",
          shape: "circle",
          text: `${t.exitReason} (${t.pnlPts >= 0 ? "+" : ""}${t.pnlPts})`
        });
      }
    }

    CHART_STATE.backtestMarkers = markers;
    applyVisibleCandles();
  }

  function clearBacktestMarkers() {
    CHART_STATE.backtestMarkers = [];
    applyVisibleCandles();
  }

  function handleLtpUpdate(data) {
    if (!data || !data.ok) return;
    const prevSym = CHART_STATE.symbol;
    CHART_STATE.lastLtpData = data;
    if (data.meta?.symbol) CHART_STATE.symbol = data.meta.symbol;

    if (prevSym !== CHART_STATE.symbol) {
      fetchCandles();
    } else {
      drawOverlayLines();
    }
  }

  function interceptLtpFetch() {
    const origFetch = window.fetch;
    window.fetch = async function (...args) {
      const response = await origFetch.apply(this, args);
      try {
        const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
        if (url.includes("/api/ltp")) {
          response
            .clone()
            .json()
            .then((json) => handleLtpUpdate(json))
            .catch(() => {});
        }
      } catch (_) {}
      return response;
    };
  }

  function wirePageControls() {
    const symSel = document.getElementById("symbolSelect");
    if (symSel) {
      CHART_STATE.symbol = symSel.value || "NIFTY";
      symSel.addEventListener("change", (e) => {
        CHART_STATE.symbol = e.target.value || "NIFTY";
        fetchCandles();
      });
    }

    const refBtn = document.getElementById("refreshBtn");
    if (refBtn) {
      refBtn.addEventListener("click", () => fetchCandles());
    }

    const liveBtn = document.getElementById("liveToggleBtn");
    if (liveBtn) {
      liveBtn.addEventListener("click", () => {
        setTimeout(() => {
          CHART_STATE.liveEnabled = liveBtn.classList.contains("live-active");
          restartCandlePolling();
        }, 20);
      });
    }

    const chainBtn = document.getElementById("chainBtn");
    const chainBox = document.getElementById("chainContainer");
    const chartPanel = document.getElementById("chartPanel");
    const candleBtn = document.getElementById("candleBtn");

    if (chainBtn && chainBox && chartPanel) {
      chainBtn.addEventListener("click", () => {
        const chartOpen = chartPanel.classList.contains("open");
        if (CHART_STATE.showChain && !chartOpen) return;
        CHART_STATE.showChain = !CHART_STATE.showChain;
        chainBox.classList.toggle("ch-hidden", !CHART_STATE.showChain);
        chainBtn.classList.toggle("tab-active", CHART_STATE.showChain);
        chartPanel.classList.toggle("ch-full", !CHART_STATE.showChain);
        setTimeout(() => {
          resizeChart();
          if (CHART_STATE.chart) CHART_STATE.chart.timeScale().fitContent();
        }, 40);
      });
    }

    if (chartPanel) {
      const mo = new MutationObserver(() => {
        if (chartPanel.classList.contains("open")) {
          setTimeout(() => {
            resizeChart();
            if (!CHART_STATE.allCandles.length) fetchCandles();
            else applyVisibleCandles();
          }, 40);
        } else if (!CHART_STATE.showChain && chainBox && chainBtn) {
          CHART_STATE.showChain = true;
          chainBox.classList.remove("ch-hidden");
          chainBtn.classList.add("tab-active");
          chartPanel.classList.remove("ch-full");
        }
      });
      mo.observe(chartPanel, { attributes: true, attributeFilter: ["class"] });

      if (window.innerWidth >= 1180 && !chartPanel.classList.contains("open")) {
        chartPanel.classList.add("open");
        if (candleBtn) candleBtn.classList.add("tab-active");
      }
    }
  }

  function restartCandlePolling() {
    if (CHART_STATE.candleTimer) clearInterval(CHART_STATE.candleTimer);
    if (CHART_STATE.liveEnabled && !CHART_STATE.replayCutoff) {
      CHART_STATE.candleTimer = setInterval(fetchCandles, 15000);
    }
  }

  function boot() {
    injectStyles();
    interceptLtpFetch();
    if (!buildChartPanelDom()) return;
    wirePageControls();
    fetchCandles();
    restartCandlePolling();

    setTimeout(() => {
      if (!CHART_STATE.lastLtpData) {
        fetch(`/api/ltp?symbol=${encodeURIComponent(CHART_STATE.symbol)}`, { cache: "no-store" })
          .then((r) => r.json())
          .then((json) => handleLtpUpdate(json))
          .catch(() => {});
      }
    }, 900);
  }

  window.LtpChartModule = {
    updateLtpData: handleLtpUpdate,
    refreshCandles: fetchCandles,
    resize: resizeChart,
    setReplayCutoff,
    clearReplayCutoff,
    setBacktestMarkers,
    clearBacktestMarkers
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
