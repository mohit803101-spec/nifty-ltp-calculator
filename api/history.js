// api/history.js
// Serves clean intraday timelines from Upstash Redis + Full-Session COA 1.0 Backtest Simulator
import { Redis } from "@upstash/redis";

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

function getIstDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const m = {};
  for (const p of parts) m[p.type] = p.value;
  return `${m.year}-${m.month}-${m.day}`;
}

function isMarketHm(hm) {
  const [h, m] = String(hm || "").split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return false;
  const mins = h * 60 + m;
  return mins >= 555 && mins <= 930; // 09:15 to 15:30 IST
}

function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

function safeParse(val) {
  if (!val) return null;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

/**
 * Pure COA 1.0 Session Backtest Simulator
 * Rules:
 * - Scenario 1 (Consolidation): Buy CE at EOS, Buy PE at EOR
 * - Scenarios 2, 4, 6 (Bearish / Blood Bath): Buy PE at EOR only (No CE)
 * - Scenarios 3, 5, 7 (Bullish / Bull Run): Buy CE at EOS only (No PE)
 * - Scenarios 8, 9 (Both Side Risky): No new entries; close open trade if exitOnFlip is true
 */
function runCoaBacktest(frames, opts = {}) {
  const buffer = Math.max(0, Number(opts.buffer) || 5);
  const slMode = opts.slMode === "maxPain" ? "maxPain" : "moderate"; // moderate = EOS-1/EOR+1, maxPain = EOS-2/EOR+2
  const exitOnFlip = opts.exitOnFlip !== false;

  const trades = [];
  const timeline = [];
  let openTrade = null;

  const ceAllowed = (id) => id === 1 || id === 3 || id === 5 || id === 7;
  const peAllowed = (id) => id === 1 || id === 2 || id === 4 || id === 6;

  for (let i = 0; i < frames.length; i++) {
    const { hm, snap } = frames[i];
    if (!snap || !snap.meta || !snap.magicalLines || !snap.scenario) continue;

    const spot = Number(snap.meta.spotPrice) || 0;
    const step = Number(snap.meta.strikeStep) || 50;
    const lotSize = Number(snap.meta.lotSize) || 65;
    const scId = Number(snap.scenario.id) || 1;
    const scName = snap.scenario.bannerText || snap.scenario.name || `Scenario #${scId}`;

    const ml = snap.magicalLines;
    const eos = Number(ml.eos) || 0;
    const eos1 = Number(ml.eosMinus1) || round2(eos - step);
    const eos2 = Number(ml.eosMinus2) || round2(eos - step * 2);
    const eor = Number(ml.eor) || 0;
    const eor1 = Number(ml.eorPlus1) || round2(eor + step);
    const eor2 = Number(ml.eorPlus2) || round2(eor + step * 2);

    timeline.push({
      time: hm,
      spot,
      eos,
      eor,
      scenarioId: scId,
      scenarioName: scName,
      support: snap.support?.strike || 0,
      resistance: snap.resistance?.strike || 0
    });

    if (spot <= 0 || eos <= 0 || eor <= 0) continue;

    // 1. Manage existing open trade
    if (openTrade) {
      let exitReason = null;
      let exitPrice = spot;

      if (openTrade.side === "CE") {
        if (spot >= openTrade.target) {
          exitReason = "TARGET";
          exitPrice = openTrade.target;
        } else if (spot <= openTrade.sl) {
          exitReason = "SL";
          exitPrice = openTrade.sl;
        } else if (exitOnFlip && !ceAllowed(scId)) {
          exitReason = `FLIP (#${scId})`;
          exitPrice = spot;
        }
      } else {
        if (spot <= openTrade.target) {
          exitReason = "TARGET";
          exitPrice = openTrade.target;
        } else if (spot >= openTrade.sl) {
          exitReason = "SL";
          exitPrice = openTrade.sl;
        } else if (exitOnFlip && !peAllowed(scId)) {
          exitReason = `FLIP (#${scId})`;
          exitPrice = spot;
        }
      }

      if (exitReason) {
        const pnlPts =
          openTrade.side === "CE"
            ? round2(exitPrice - openTrade.entryPrice)
            : round2(openTrade.entryPrice - exitPrice);

        trades.push({
          ...openTrade,
          exitTime: hm,
          exitPrice: round2(exitPrice),
          exitReason,
          pnlPts,
          estOptionPnl: Math.round(pnlPts * 0.5 * openTrade.lotSize)
        });
        openTrade = null;
        continue; // Wait for next minute before checking new entry
      }
    }

    // 2. Check new COA 1.0 entry (skip last minute of session)
    if (!openTrade && i < frames.length - 1) {
      if (ceAllowed(scId) && spot <= eos + buffer && spot >= eos1) {
        const rawTarget = eor > spot + 10 ? eor : round2(spot + step);
        const rawSl = slMode === "maxPain" ? eos2 : eos1;
        const safeSl = rawSl < spot - 5 ? rawSl : round2(spot - step * 0.6);

        openTrade = {
          side: "CE",
          entryTime: hm,
          entryPrice: round2(spot),
          scenarioId: scId,
          scenarioName: scName,
          levelUsed: `EOS (${eos.toFixed(2)})`,
          target: round2(rawTarget),
          sl: round2(safeSl),
          lotSize
        };
      } else if (peAllowed(scId) && spot >= eor - buffer && spot <= eor1) {
        const rawTarget = eos < spot - 10 ? eos : round2(spot - step);
        const rawSl = slMode === "maxPain" ? eor2 : eor1;
        const safeSl = rawSl > spot + 5 ? rawSl : round2(spot + step * 0.6);

        openTrade = {
          side: "PE",
          entryTime: hm,
          entryPrice: round2(spot),
          scenarioId: scId,
          scenarioName: scName,
          levelUsed: `EOR (${eor.toFixed(2)})`,
          target: round2(rawTarget),
          sl: round2(safeSl),
          lotSize
        };
      }
    }
  }

  // 3. Close any remaining open position at End of Session
  if (openTrade && frames.length > 0) {
    const last = frames[frames.length - 1];
    const lastSpot = Number(last.snap?.meta?.spotPrice) || openTrade.entryPrice;
    const pnlPts =
      openTrade.side === "CE"
        ? round2(lastSpot - openTrade.entryPrice)
        : round2(openTrade.entryPrice - lastSpot);

    trades.push({
      ...openTrade,
      exitTime: last.hm,
      exitPrice: round2(lastSpot),
      exitReason: "EOD_CLOSE",
      pnlPts,
      estOptionPnl: Math.round(pnlPts * 0.5 * openTrade.lotSize)
    });
  }

  // 4. Compute summary stats & max drawdown
  let equity = 0;
  let peak = 0;
  let maxDrawdownPts = 0;
  let grossProfitPts = 0;
  let grossLossPts = 0;
  let wins = 0;
  let losses = 0;
  let totalEstOptionPnl = 0;

  for (const t of trades) {
    equity = round2(equity + t.pnlPts);
    totalEstOptionPnl += t.estOptionPnl;
    if (t.pnlPts > 0) {
      wins++;
      grossProfitPts = round2(grossProfitPts + t.pnlPts);
    } else if (t.pnlPts < 0) {
      losses++;
      grossLossPts = round2(grossLossPts + Math.abs(t.pnlPts));
    }
    if (equity > peak) peak = equity;
    const dd = round2(peak - equity);
    if (dd > maxDrawdownPts) maxDrawdownPts = dd;
  }

  const totalTrades = trades.length;
  const winRate = totalTrades > 0 ? round2((wins / totalTrades) * 100) : 0;

  return {
    config: { buffer, slMode, exitOnFlip },
    summary: {
      framesAnalyzed: frames.length,
      startTime: frames[0]?.hm || "--",
      endTime: frames[frames.length - 1]?.hm || "--",
      totalTrades,
      wins,
      losses,
      winRate,
      netPoints: equity,
      grossProfitPts,
      grossLossPts,
      maxDrawdownPts,
      estOptionPnl: totalEstOptionPnl
    },
    trades,
    timeline
  };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const redis = getRedis();
  if (!redis) {
    return res.status(200).json({
      ok: true,
      storageEnabled: false,
      message:
        "Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel to enable Historical Playback & Backtesting.",
      sessions: [],
      times: [],
      snapshot: null
    });
  }

  try {
    const symbol = (req.query.symbol || "NIFTY").toUpperCase();
    const requestedDate = req.query.date || "";
    const requestedExpiry = req.query.expiry || "";
    const requestedTime = req.query.time || "";
    const includeAfterHours = req.query.includeAfterHours === "1";
    const mode = String(req.query.mode || "snapshot").toLowerCase();

    // 1. Discover all recorded timeline sessions for this symbol
    const pattern = `nifty_ltp:*:${symbol}:*:timeline`;
    const keys = await redis.keys(pattern);

    const sessions = (Array.isArray(keys) ? keys : [])
      .map((k) => {
        const parts = String(k).split(":");
        return {
          key: k,
          date: parts[1] || "",
          symbol: parts[2] || symbol,
          expiry: parts[3] || ""
        };
      })
      .filter((s) => s.date && s.expiry)
      .sort((a, b) => b.date.localeCompare(a.date) || a.expiry.localeCompare(b.expiry));

    if (sessions.length === 0) {
      return res.status(200).json({
        ok: true,
        storageEnabled: true,
        symbol,
        todayIst: getIstDate(),
        sessions: [],
        activeSession: null,
        times: [],
        snapshot: null,
        message:
          "No snapshots recorded yet. Run cron-snapshot during NSE hours (09:15–15:30 IST) to build backtesting sessions."
      });
    }

    // 2. Pick matching session
    const activeSession =
      sessions.find(
        (s) =>
          (!requestedDate || s.date === requestedDate) &&
          (!requestedExpiry || s.expiry === requestedExpiry)
      ) ||
      sessions.find((s) => !requestedDate || s.date === requestedDate) ||
      sessions[0];

    // 3. Full-Session COA 1.0 Backtest Mode
    if (mode === "backtest") {
      const allMap = await redis.hgetall(activeSession.key);
      const rawEntries = allMap && typeof allMap === "object" ? Object.entries(allMap) : [];
      const allKeys = rawEntries.map(([hm]) => hm).sort();
      const marketKeys = allKeys.filter(isMarketHm);
      const useKeys =
        !includeAfterHours && marketKeys.length > 0 ? marketKeys : allKeys;
      const isTestOnly = marketKeys.length === 0 && allKeys.length > 0;

      const frames = useKeys
        .map((hm) => ({ hm, snap: safeParse(allMap[hm]) }))
        .filter((f) => Boolean(f.snap));

      const backtest = runCoaBacktest(frames, {
        buffer: req.query.buffer,
        slMode: req.query.slMode,
        exitOnFlip: req.query.exitOnFlip !== "0"
      });

      return res.status(200).json({
        ok: true,
        mode: "backtest",
        storageEnabled: true,
        symbol,
        sessions,
        activeSession,
        isTestOnly,
        totalRawCount: allKeys.length,
        snapshotCount: frames.length,
        backtest
      });
    }

    // 4. Standard Snapshot Playback Mode
    const rawTimes = await redis.hkeys(activeSession.key);
    const allTimes = (Array.isArray(rawTimes) ? rawTimes : []).sort();
    const marketTimes = allTimes.filter(isMarketHm);
    const times =
      !includeAfterHours && marketTimes.length > 0 ? marketTimes : allTimes;
    const isTestOnly = marketTimes.length === 0 && allTimes.length > 0;

    if (times.length === 0) {
      return res.status(200).json({
        ok: true,
        storageEnabled: true,
        symbol,
        sessions,
        activeSession,
        times: [],
        snapshot: null
      });
    }

    const selectedTime =
      requestedTime && times.includes(requestedTime)
        ? requestedTime
        : times[times.length - 1];

    const rawSnap = await redis.hget(activeSession.key, selectedTime);
    const snapshot = safeParse(rawSnap);

    return res.status(200).json({
      ok: true,
      mode: "snapshot",
      storageEnabled: true,
      symbol,
      sessions,
      activeSession,
      isTestOnly,
      totalRawCount: allTimes.length,
      times,
      selectedTime,
      snapshotCount: times.length,
      snapshot
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || "Failed to load Historical / Backtest data."
    });
  }
}
