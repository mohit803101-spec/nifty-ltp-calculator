// lib/ltp-state.js
// Upstash Redis Intraday State, 9:15 AM Shift Logger, Live % Velocity,
// 2026 Accretion Engine & 30-Day Clean 1-Minute Backtest Recorder
import { Redis } from "@upstash/redis";

const STATE_TTL_SEC = 172800;     // 48 hours for active day rolling state
const TIMELINE_TTL_SEC = 2592000; // 30 days for Historical Replay & Backtesting

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

export function getIstDateAndTime(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(date);

  const map = {};
  for (const p of parts) map[p.type] = p.value;

  const hh = Number(map.hour) || 0;
  const mm = Number(map.minute) || 0;
  const mins = hh * 60 + mm;
  const isWeekday = map.weekday !== "Sat" && map.weekday !== "Sun";
  const isMarketOpen = isWeekday && mins >= 555 && mins <= 930; // 09:15 to 15:30 IST

  return {
    istDate: `${map.year}-${map.month}-${map.day}`,
    istTime: `${map.hour}:${map.minute}:${map.second}`,
    istHm: `${map.hour}:${map.minute}`,
    isMarketOpen
  };
}

function getRedisClient() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

function buildKeys(istDate, symbol, expiry) {
  const base = `nifty_ltp:${istDate}:${symbol}:${expiry}`;
  return {
    stateKey: `${base}:state`,
    timelineKey: `${base}:timeline`
  };
}

export async function loadDayState(symbol, expiry) {
  const { istDate } = getIstDateAndTime();
  const redis = getRedisClient();

  if (!redis) {
    return {
      redis: null,
      istDate,
      storage: {
        enabled: false,
        reason: "Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel"
      },
      prevState: null
    };
  }

  const { stateKey } = buildKeys(istDate, symbol, expiry);
  try {
    const raw = await redis.get(stateKey);
    const prevState =
      typeof raw === "string"
        ? JSON.parse(raw)
        : raw && typeof raw === "object"
        ? raw
        : null;

    return {
      redis,
      istDate,
      storage: { enabled: true, istDate },
      prevState
    };
  } catch (err) {
    return {
      redis: null,
      istDate,
      storage: { enabled: false, reason: err.message || "Redis read error" },
      prevState: null
    };
  }
}

function computeAccretionRankings(strikes, prevStrikesMap, side, field) {
  const deltas = [];
  let totalAdded = 0;

  for (const row of strikes) {
    const prev = prevStrikesMap?.[String(row.strike)]?.[side];
    const currVal = Number(row[side]?.[field]) || 0;
    const prevVal = prev ? Number(prev[field]) || 0 : currVal;
    const added = Math.max(0, currVal - prevVal);

    if (added > 0) {
      totalAdded += added;
      const pctGrowth = prevVal > 0 ? round2((added / prevVal) * 100) : 100;
      deltas.push({
        strike: row.strike,
        added,
        pctGrowth
      });
    }
  }

  if (deltas.length === 0) return null;

  deltas.sort((a, b) => b.added - a.added);
  const rankings = {};

  deltas.slice(0, 2).forEach((item, idx) => {
    const sharePct = totalAdded > 0 ? round2((item.added / totalAdded) * 100) : 0;
    rankings[String(item.strike)] = {
      rank: idx + 1,
      label: idx === 0 ? "1st Highest" : "2nd Highest",
      added: item.added,
      pctGrowth: item.pctGrowth,
      sharePct
    };
  });

  return rankings;
}

function buildShiftEntry(sideName, currentSide, prevSide, spotPrice, magicalLines, istTime) {
  const isSupport = sideName === "SUPPORT";
  const spotReversal = isSupport
    ? `EOS ${magicalLines.eos} / EOS-1 ${magicalLines.eosMinus1}`
    : `EOR ${magicalLines.eor} / EOR+1 ${magicalLines.eorPlus1}`;

  const strikeStatus =
    currentSide.status === "STRONG"
      ? `${currentSide.strike} STRONG`
      : `${currentSide.strike} ${currentSide.status} (${currentSide.targetStrike} @ ${currentSide.weakPct.toFixed(2)}%)`;

  if (!prevSide) {
    return {
      time: istTime,
      spotPrice,
      spotReversal,
      strikeStatus,
      description: `${isSupport ? "Support" : "Resistance"} Initialized — ${currentSide.pressureTag}`,
      direction: currentSide.pressureDirection
    };
  }

  const strikeChanged = prevSide.strike !== currentSide.strike;
  const statusChanged = prevSide.status !== currentSide.status;
  const targetChanged =
    currentSide.status !== "STRONG" && prevSide.targetStrike !== currentSide.targetStrike;

  if (!strikeChanged && !statusChanged && !targetChanged) {
    return null;
  }

  let description = "";
  if (strikeChanged) {
    const dirWord = currentSide.strike > prevSide.strike ? "Bottom to Top" : "Top to Bottom";
    description = `${isSupport ? "Support" : "Resistance"} Shifted ${dirWord}: ${prevSide.strike} → ${currentSide.strike} (${currentSide.status})`;
  } else if (currentSide.status === "STRONG" && prevSide.status !== "STRONG") {
    description = `${isSupport ? "Support" : "Resistance"} ${prevSide.status} to Strong at ${currentSide.strike}`;
  } else {
    description = `${isSupport ? "Support" : "Resistance"} became ${currentSide.status} from ${currentSide.strike} towards ${currentSide.targetStrike} (${currentSide.weakPct.toFixed(2)}%)`;
  }

  return {
    time: istTime,
    spotPrice,
    spotReversal,
    strikeStatus,
    description,
    direction: currentSide.pressureDirection
  };
}

export async function applyStateAndAccretion(ltpResult, ctx, options = {}) {
  const { redis, istDate, prevState } = ctx;
  const { saveSnapshot = false } = options;
  const { istTime, istHm, isMarketOpen } = getIstDateAndTime();
  const prevStrikesMap = prevState?.strikesMap || {};

  // 1. 2026 Accretion rankings
  const freshAccretion = {
    callVol: computeAccretionRankings(ltpResult.strikes, prevStrikesMap, "call", "volume"),
    callOi: computeAccretionRankings(ltpResult.strikes, prevStrikesMap, "call", "oi"),
    putVol: computeAccretionRankings(ltpResult.strikes, prevStrikesMap, "put", "volume"),
    putOi: computeAccretionRankings(ltpResult.strikes, prevStrikesMap, "put", "oi")
  };

  const activeAccretion = {
    callVol: freshAccretion.callVol || prevState?.lastAccretion?.callVol || {},
    callOi: freshAccretion.callOi || prevState?.lastAccretion?.callOi || {},
    putVol: freshAccretion.putVol || prevState?.lastAccretion?.putVol || {},
    putOi: freshAccretion.putOi || prevState?.lastAccretion?.putOi || {}
  };

  // 2. Attach Live % Velocity & Accretion pills
  const strikesWithState = ltpResult.strikes.map((row) => {
    const k = String(row.strike);
    const prev = prevStrikesMap[k];

    const cVolVel = prev ? round2(row.call.volPct - (prev.call?.volPct ?? row.call.volPct)) : 0;
    const cOiVel = prev ? round2(row.call.oiPct - (prev.call?.oiPct ?? row.call.oiPct)) : 0;
    const pVolVel = prev ? round2(row.put.volPct - (prev.put?.volPct ?? row.put.volPct)) : 0;
    const pOiVel = prev ? round2(row.put.oiPct - (prev.put?.oiPct ?? row.put.oiPct)) : 0;

    return {
      ...row,
      call: {
        ...row.call,
        volVel: cVolVel,
        oiVel: cOiVel,
        volAccretion: activeAccretion.callVol[k] || null,
        oiAccretion: activeAccretion.callOi[k] || null
      },
      put: {
        ...row.put,
        volVel: pVolVel,
        oiVel: pOiVel,
        volAccretion: activeAccretion.putVol[k] || null,
        oiAccretion: activeAccretion.putOi[k] || null
      }
    };
  });

  // 3. Continuous Shift Logger
  const shiftLogs = {
    support: Array.isArray(prevState?.shiftLogs?.support) ? [...prevState.shiftLogs.support] : [],
    resistance: Array.isArray(prevState?.shiftLogs?.resistance)
      ? [...prevState.shiftLogs.resistance]
      : []
  };

  const newSupportLog = buildShiftEntry(
    "SUPPORT",
    ltpResult.support,
    prevState?.prevSupportState || null,
    ltpResult.meta.spotPrice,
    ltpResult.magicalLines,
    istTime
  );
  if (newSupportLog) {
    shiftLogs.support.unshift(newSupportLog);
    shiftLogs.support = shiftLogs.support.slice(0, 150);
  }

  const newResistanceLog = buildShiftEntry(
    "RESISTANCE",
    ltpResult.resistance,
    prevState?.prevResistanceState || null,
    ltpResult.meta.spotPrice,
    ltpResult.magicalLines,
    istTime
  );
  if (newResistanceLog) {
    shiftLogs.resistance.unshift(newResistanceLog);
    shiftLogs.resistance = shiftLogs.resistance.slice(0, 150);
  }

  // 4. Compact strike map for next tick comparison
  const nextStrikesMap = {};
  for (const r of strikesWithState) {
    nextStrikesMap[String(r.strike)] = {
      call: {
        volume: r.call.volume,
        oi: r.call.oi,
        volPct: r.call.volPct,
        oiPct: r.call.oiPct
      },
      put: {
        volume: r.put.volume,
        oi: r.put.oi,
        volPct: r.put.volPct,
        oiPct: r.put.oiPct
      }
    };
  }

  // Preserve previous snapshot markers so 5s polling never overwrites the same minute repeatedly
  const prevSnapTs = Number(prevState?.lastSnapshotTs) || 0;
  const prevSnapHm = String(prevState?.lastSnapshotHm || "");
  const isNewMinute = istHm !== prevSnapHm && Date.now() - prevSnapTs >= 45000;
  const shouldSnap = saveSnapshot || (isMarketOpen && isNewMinute);

  const nextState = {
    updatedAt: Date.now(),
    istTime,
    lastSnapshotTs: shouldSnap ? Date.now() : prevSnapTs,
    lastSnapshotHm: shouldSnap ? istHm : prevSnapHm,
    prevSupportState: {
      anchorStrike: ltpResult.support.strike,
      strike: ltpResult.support.strike,
      status: ltpResult.support.status,
      targetStrike: ltpResult.support.targetStrike,
      pressureTag: ltpResult.support.pressureTag,
      pressureDirection: ltpResult.support.pressureDirection
    },
    prevResistanceState: {
      anchorStrike: ltpResult.resistance.strike,
      strike: ltpResult.resistance.strike,
      status: ltpResult.resistance.status,
      targetStrike: ltpResult.resistance.targetStrike,
      pressureTag: ltpResult.resistance.pressureTag,
      pressureDirection: ltpResult.resistance.pressureDirection
    },
    lastAccretion: activeAccretion,
    strikesMap: nextStrikesMap,
    shiftLogs
  };

  let storage = {
    ...ctx.storage,
    istTime,
    isMarketOpen,
    saved: false,
    snapshotTime: prevSnapHm || null
  };

  if (redis) {
    const { stateKey, timelineKey } = buildKeys(
      istDate,
      ltpResult.meta.symbol,
      ltpResult.meta.expiry
    );
    try {
      await redis.set(stateKey, JSON.stringify(nextState), { ex: STATE_TTL_SEC });
      storage.saved = true;

      if (shouldSnap) {
        const snapshotObj = {
          istDate,
          istTime,
          istHm,
          meta: {
            ...ltpResult.meta,
            istDate,
            istTime
          },
          scenario: ltpResult.scenario,
          support: ltpResult.support,
          resistance: ltpResult.resistance,
          riskStrip: ltpResult.riskStrip,
          magicalLines: ltpResult.magicalLines,
          diversions: ltpResult.diversions,
          imaginaryLine: ltpResult.imaginaryLine,
          totals: ltpResult.totals,
          strikes: strikesWithState,
          shiftLogs
        };

        await redis.hset(timelineKey, { [istHm]: JSON.stringify(snapshotObj) });
        await redis.expire(timelineKey, TIMELINE_TTL_SEC);
        storage.snapshotTime = istHm;
        storage.snapshotSaved = true;
      }
    } catch (err) {
      storage.saved = false;
      storage.writeError = err.message || "Redis write failed (check read-write token)";
    }
  }

  return {
    ...ltpResult,
    meta: {
      ...ltpResult.meta,
      istDate,
      istTime
    },
    strikes: strikesWithState,
    shiftLogs,
    accretionSummary: activeAccretion,
    storage
  };
}
