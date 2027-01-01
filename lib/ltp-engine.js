// lib/ltp-engine.js
// Pure NSE LTP Calculator Math Engine
// Accurate Live LTP Vertical-Spread / Greeks Reversal Engine + COA 1.0 + Color Coding + 6 Magical Lines

function round2(n) {
  return Number((Number(n) || 0).toFixed(2));
}

function detectStrikeStep(strikes) {
  if (!strikes || strikes.length < 2) return 50;
  const diffs = [];
  for (let i = 1; i < strikes.length; i++) {
    const d = Math.abs(strikes[i].strike - strikes[i - 1].strike);
    if (d > 0) diffs.push(d);
  }
  return diffs.length ? Math.min(...diffs) : 50;
}

function analyzeMetric(rows, side, field) {
  const sorted = [...rows]
    .map((r) => ({ strike: r.strike, value: Number(r[side]?.[field]) || 0 }))
    .sort((a, b) => b.value - a.value);

  const first = sorted[0] || { strike: 0, value: 0 };
  const second = sorted[1] || { strike: 0, value: 0 };
  const maxVal = first.value;
  const secondPct = maxVal > 0 ? round2((second.value / maxVal) * 100) : 0;

  let status = "STRONG";
  let targetStrike = null;
  let direction = "NEUTRAL";

  if (maxVal > 0 && secondPct >= 75 && second.strike !== first.strike) {
    if (second.strike > first.strike) {
      status = "WTT";
      targetStrike = second.strike;
      direction = "BULLISH";
    } else {
      status = "WTB";
      targetStrike = second.strike;
      direction = "BEARISH";
    }
  }

  return {
    firstStrike: first.strike,
    firstValue: first.value,
    secondStrike: second.strike,
    secondValue: second.value,
    secondPct,
    status,
    targetStrike,
    direction
  };
}

function resolveSideAnchor(volMeta, oiMeta, spotPrice, prevSideState) {
  let anchorStrike = volMeta.firstStrike || oiMeta.firstStrike || 0;
  let status = "STRONG";
  let targetStrike = null;
  let weakPct = 0;
  let reason = "VOL_OI_ALIGNED";

  if (
    volMeta.firstStrike > 0 &&
    oiMeta.firstStrike > 0 &&
    volMeta.firstStrike !== oiMeta.firstStrike
  ) {
    const volDist = Math.abs(volMeta.firstStrike - spotPrice);
    const oiDist = Math.abs(oiMeta.firstStrike - spotPrice);

    if (volDist <= oiDist) {
      anchorStrike = volMeta.firstStrike;
      targetStrike = oiMeta.firstStrike;
      weakPct = 100;
      reason = "OI_100_PULL";
    } else {
      anchorStrike = oiMeta.firstStrike;
      targetStrike = volMeta.firstStrike;
      weakPct = 100;
      reason = "VOL_100_PULL";
    }

    status = targetStrike > anchorStrike ? "WTT" : "WTB";
  } else {
    const candidates = [];
    if (volMeta.status !== "STRONG") {
      candidates.push({
        source: "VOL",
        status: volMeta.status,
        targetStrike: volMeta.targetStrike,
        pct: volMeta.secondPct
      });
    }
    if (oiMeta.status !== "STRONG") {
      candidates.push({
        source: "OI",
        status: oiMeta.status,
        targetStrike: oiMeta.targetStrike,
        pct: oiMeta.secondPct
      });
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.pct - a.pct);
      const lead = candidates[0];
      status = lead.status;
      targetStrike = lead.targetStrike;
      weakPct = lead.pct;
      reason = `${lead.source}_${lead.status}`;
    }
  }

  let pressureTag = "STABLE STRONG";
  let pressureDirection = "NEUTRAL";

  if (status === "WTT") {
    pressureTag = `WTT (${targetStrike} @ ${weakPct.toFixed(2)}%)`;
    pressureDirection = "BULLISH";
  } else if (status === "WTB") {
    pressureTag = `WTB (${targetStrike} @ ${weakPct.toFixed(2)}%)`;
    pressureDirection = "BEARISH";
  } else if (prevSideState) {
    if (prevSideState.anchorStrike && prevSideState.anchorStrike !== anchorStrike) {
      if (anchorStrike > prevSideState.anchorStrike) {
        pressureTag = "SHIFTED BOTTOM TO TOP";
        pressureDirection = "BULLISH";
      } else {
        pressureTag = "SHIFTED TOP TO BOTTOM";
        pressureDirection = "BEARISH";
      }
    } else if (prevSideState.status === "WTT") {
      pressureTag = "WTT TO STRONG";
      pressureDirection = "BEARISH";
    } else if (prevSideState.status === "WTB") {
      pressureTag = "WTB TO STRONG";
      pressureDirection = "BULLISH";
    } else if (prevSideState.pressureTag && prevSideState.pressureTag !== "STABLE STRONG") {
      pressureTag = prevSideState.pressureTag;
      pressureDirection = prevSideState.pressureDirection || "NEUTRAL";
    }
  }

  return {
    strike: anchorStrike,
    status,
    targetStrike,
    weakPct,
    pressureTag,
    pressureDirection,
    reason,
    volume: volMeta,
    oi: oiMeta
  };
}

function resolveCoaScenario(support, resistance) {
  const s = support.status;
  const r = resistance.status;

  const MATRIX = {
    "STRONG|STRONG": {
      id: 1,
      name: "CONSOLIDATION",
      bannerColor: "blue",
      bias: "RANGE_BOUND",
      rule: "Buy CE at EOS & Buy PE at EOR"
    },
    "STRONG|WTB": {
      id: 2,
      name: "BEARISH",
      bannerColor: "red",
      bias: "BEARISH",
      rule: "Buy PE at EOR (No CE)"
    },
    "STRONG|WTT": {
      id: 3,
      name: "BULLISH",
      bannerColor: "green",
      bias: "BULLISH",
      rule: "Buy CE at EOS (No PE)"
    },
    "WTB|STRONG": {
      id: 4,
      name: "BEARISH",
      bannerColor: "red",
      bias: "BEARISH",
      rule: "Buy PE at EOR (No CE)"
    },
    "WTT|STRONG": {
      id: 5,
      name: "BULLISH",
      bannerColor: "green",
      bias: "BULLISH",
      rule: "Buy CE at EOS (No PE)"
    },
    "WTB|WTB": {
      id: 6,
      name: "BLOOD BATH",
      bannerColor: "red",
      bias: "STRONG_BEARISH",
      rule: "Buy PE from every EOR / Top (Never CE)"
    },
    "WTT|WTT": {
      id: 7,
      name: "BULL RUN",
      bannerColor: "green",
      bias: "STRONG_BULLISH",
      rule: "Buy CE from every EOS / Bottom (Never PE)"
    },
    "WTB|WTT": {
      id: 8,
      name: "BOTH SIDE RISKY",
      bannerColor: "yellow",
      bias: "RISKY",
      rule: "COA 1.0 8th Scenario — Strict Wait / Avoid"
    },
    "WTT|WTB": {
      id: 9,
      name: "BOTH SIDE RISKY",
      bannerColor: "yellow",
      bias: "RISKY",
      rule: "COA 1.0 9th Scenario — Strict Wait / Avoid"
    }
  };

  const base = MATRIX[`${s}|${r}`] || MATRIX["STRONG|STRONG"];

  let bannerText = base.name;
  let bannerColor = base.bannerColor;

  if (base.id === 1) {
    const sp = support.pressureDirection;
    const rp = resistance.pressureDirection;
    if (sp === "BULLISH" && rp === "BULLISH") {
      bannerText = "BULLISH (SHIFT PRESSURE)";
      bannerColor = "green";
    } else if (sp === "BEARISH" && rp === "BEARISH") {
      bannerText = "BEARISH (SHIFT PRESSURE)";
      bannerColor = "red";
    } else if (sp === "BULLISH" || rp === "BULLISH") {
      if (sp !== "BEARISH" && rp !== "BEARISH") {
        bannerText = "SLIGHT BULLISH";
        bannerColor = "green";
      }
    } else if (sp === "BEARISH" || rp === "BEARISH") {
      if (sp !== "BULLISH" && rp !== "BULLISH") {
        bannerText = "SLIGHT BEARISH";
        bannerColor = "red";
      }
    }
  } else if (base.id === 3 || base.id === 5) {
    bannerText = "SLIGHT BULLISH";
  } else if (base.id === 2 || base.id === 4) {
    bannerText = "SLIGHT BEARISH";
  } else if (base.id === 8 || base.id === 9) {
    bannerText = `BOTH SIDE RISKY (COA 1.0 #${base.id})`;
  }

  return {
    ...base,
    bannerText,
    bannerColor,
    supportStatus: s,
    resistanceStatus: r
  };
}

/**
 * Accurate Intraday Reversal Price Calculation (Zero Artificial Clamps):
 * - Resistance Reversal (Call Side / EOR):
 *   Uses exact adjacent-strike Call LTP spread: Call_LTP(K) - Call_LTP(K + step)
 *   (Black-Scholes strike-derivative equivalent of step * Call_Delta, naturally tightening on expiry).
 * - Support Reversal (Put Side / EOS):
 *   Uses exact adjacent-strike Put LTP spread: Put_LTP(K) - Put_LTP(K - step)
 *   (Black-Scholes strike-derivative equivalent of step * |Put_Delta|).
 * - Fallback if boundary/illiquid: step * |Delta| -> Time-Value ratio * step.
 */
function calcStrikeReversals(row, strikeMap, spotPrice, step, atmStrike) {
  const k = row.strike;
  const prevRow = strikeMap.get(k - step) || null;
  const nextRow = strikeMap.get(k + step) || null;

  const callLtp = Number(row.call?.ltp) || 0;
  const nextCallLtp = nextRow ? Number(nextRow.call?.ltp) || 0 : null;
  const putLtp = Number(row.put?.ltp) || 0;
  const prevPutLtp = prevRow ? Number(prevRow.put?.ltp) || 0 : null;

  const callDelta = Math.abs(Number(row.call?.delta) || 0);
  const putDelta = Math.abs(Number(row.put?.delta) || 0);
  const callTv = Math.max(0, Number(row.call?.tv) || 0);
  const putTv = Math.max(0, Number(row.put?.tv) || 0);

  // 1. Resistance Reversal Offset (Call Side = K + rOffset)
  let rOffset = 0;
  if (nextCallLtp !== null && callLtp > 0) {
    const callSpread = callLtp - nextCallLtp;
    if (callSpread > 0 && callSpread < step) {
      rOffset = callSpread;
    }
  }
  if (rOffset <= 0) {
    if (callDelta > 0 && callDelta < 1) {
      rOffset = step * callDelta;
    } else if (callTv + putTv > 0) {
      rOffset = step * (callTv / (callTv + putTv));
    } else {
      rOffset = Math.min(step * 0.9, callTv);
    }
  }

  // 2. Support Reversal Offset (Put Side = K - sOffset)
  let sOffset = 0;
  if (prevPutLtp !== null && putLtp > 0) {
    const putSpread = putLtp - prevPutLtp;
    if (putSpread > 0 && putSpread < step) {
      sOffset = putSpread;
    }
  }
  if (sOffset <= 0) {
    if (putDelta > 0 && putDelta < 1) {
      sOffset = step * putDelta;
    } else if (callTv + putTv > 0) {
      sOffset = step * (putTv / (callTv + putTv));
    } else {
      sOffset = Math.min(step * 0.9, putTv);
    }
  }

  const rReversalVal = round2(k + rOffset);
  const sReversalVal = round2(k - sOffset);

  const isAtm = k === atmStrike;
  // Exact AI LTP rule:
  // - ATM strike always displays BOTH Call (R-Reversal) and Put (S-Reversal) values.
  // - Call side shows "Break Out" once Spot has crossed above that strike's R-Reversal.
  // - Put side shows "Break Down" once Spot has crossed below that strike's S-Reversal.
  const isBreakOut = !isAtm && rReversalVal < spotPrice;
  const isBreakDown = !isAtm && sReversalVal > spotPrice;

  return {
    rOffset: round2(rOffset),
    sOffset: round2(sOffset),
    rReversalVal,
    sReversalVal,
    isBreakOut,
    isBreakDown,
    rReversalLabel: isBreakOut ? "Break Out" : rReversalVal.toFixed(2),
    sReversalLabel: isBreakDown ? "Break Down" : sReversalVal.toFixed(2)
  };
}

export function calculateLtpEngine(chainData, options = {}) {
  const {
    windowStrikes = 10,
    prevSupportState = null,
    prevResistanceState = null
  } = options;

  const allStrikes = Array.isArray(chainData?.strikes) ? chainData.strikes : [];
  const spotPrice = Number(chainData?.spotPrice) || 0;
  const step = detectStrikeStep(allStrikes);

  // Full strike lookup map so edge strikes still have exact adjacent-strike LTP spreads
  const strikeMap = new Map(allStrikes.map((r) => [r.strike, r]));

  let imaginaryIdx = allStrikes.findIndex((s) => s.strike > spotPrice) - 1;
  if (imaginaryIdx < 0) imaginaryIdx = Math.floor(allStrikes.length / 2);

  const startIdx = Math.max(0, imaginaryIdx - windowStrikes + 1);
  const endIdx = Math.min(allStrikes.length, imaginaryIdx + windowStrikes + 1);
  const activeRows = allStrikes.slice(startIdx, endIdx);

  const callVolMeta = analyzeMetric(activeRows, "call", "volume");
  const callOiMeta = analyzeMetric(activeRows, "call", "oi");
  const putVolMeta = analyzeMetric(activeRows, "put", "volume");
  const putOiMeta = analyzeMetric(activeRows, "put", "oi");

  const callOiChgVals = activeRows.map((r) => Number(r.call?.oiChg) || 0);
  const putOiChgVals = activeRows.map((r) => Number(r.put?.oiChg) || 0);
  const maxCallOiChg = Math.max(0, ...callOiChgVals);
  const minCallOiChg = Math.min(0, ...callOiChgVals);
  const maxPutOiChg = Math.max(0, ...putOiChgVals);
  const minPutOiChg = Math.min(0, ...putOiChgVals);

  const resistance = resolveSideAnchor(
    callVolMeta,
    callOiMeta,
    spotPrice,
    prevResistanceState
  );
  const support = resolveSideAnchor(
    putVolMeta,
    putOiMeta,
    spotPrice,
    prevSupportState
  );
  const scenario = resolveCoaScenario(support, resistance);

  const enrichedStrikes = activeRows.map((row) => {
    const cVolPct =
      callVolMeta.firstValue > 0
        ? round2((row.call.volume / callVolMeta.firstValue) * 100)
        : 0;
    const cOiPct =
      callOiMeta.firstValue > 0
        ? round2((row.call.oi / callOiMeta.firstValue) * 100)
        : 0;
    const pVolPct =
      putVolMeta.firstValue > 0
        ? round2((row.put.volume / putVolMeta.firstValue) * 100)
        : 0;
    const pOiPct =
      putOiMeta.firstValue > 0
        ? round2((row.put.oi / putOiMeta.firstValue) * 100)
        : 0;

    const getCellColor = (strike, firstStrike, pct) => {
      if (strike === firstStrike && pct > 0) return "blue";
      if (pct >= 75) return "yellow";
      return "none";
    };

    const getOiChgColor = (val, maxPos, minNeg) => {
      if (val > 0 && val === maxPos) return "green";
      if (val < 0 && val === minNeg) return "red";
      return "none";
    };

    const reversals = calcStrikeReversals(
      row,
      strikeMap,
      spotPrice,
      step,
      chainData.atmStrike
    );

    return {
      ...row,
      isAtm: row.strike === chainData.atmStrike,
      isAboveImaginary: row.strike <= spotPrice,
      isSupportStrike: row.strike === support.strike,
      isResistanceStrike: row.strike === resistance.strike,
      reversals,
      call: {
        ...row.call,
        volPct: cVolPct,
        oiPct: cOiPct,
        volColor: getCellColor(row.strike, callVolMeta.firstStrike, cVolPct),
        oiColor: getCellColor(row.strike, callOiMeta.firstStrike, cOiPct),
        oiChgColor: getOiChgColor(row.call.oiChg, maxCallOiChg, minCallOiChg)
      },
      put: {
        ...row.put,
        volPct: pVolPct,
        oiPct: pOiPct,
        volColor: getCellColor(row.strike, putVolMeta.firstStrike, pVolPct),
        oiColor: getCellColor(row.strike, putOiMeta.firstStrike, pOiPct),
        oiChgColor: getOiChgColor(row.put.oiChg, maxPutOiChg, minPutOiChg)
      }
    };
  });

  const getRevForStrike = (strikeVal) => {
    const inActive = enrichedStrikes.find((r) => r.strike === strikeVal);
    if (inActive) return inActive.reversals;
    const raw = strikeMap.get(strikeVal);
    if (raw) {
      return calcStrikeReversals(raw, strikeMap, spotPrice, step, chainData.atmStrike);
    }
    return null;
  };

  // 6 Magical SPOT Lines derived directly from live strike reversals
  const eos = getRevForStrike(support.strike)?.sReversalVal ?? round2(support.strike - step * 0.25);
  const eosMinus1 =
    getRevForStrike(support.strike - step)?.sReversalVal ?? round2(support.strike - step * 1.25);
  const eosMinus2 =
    getRevForStrike(support.strike - step * 2)?.sReversalVal ?? round2(support.strike - step * 2.25);

  const eor = getRevForStrike(resistance.strike)?.rReversalVal ?? round2(resistance.strike + step * 0.25);
  const eorPlus1 =
    getRevForStrike(resistance.strike + step)?.rReversalVal ?? round2(resistance.strike + step * 1.25);
  const eorPlus2 =
    getRevForStrike(resistance.strike + step * 2)?.rReversalVal ?? round2(resistance.strike + step * 2.25);

  const isBullRun = scenario.id === 7;
  const isBloodBath = scenario.id === 6;

  // Dual Risk Strip aligned directly with EOS/EOS-1/EOS-2 and EOR/EOR+1/EOR+2
  const riskStrip = {
    resistance: {
      risky: isBullRun ? "Break Out" : eor,
      moderate: isBullRun ? "NA" : eorPlus1,
      maxPain: isBullRun ? "NA" : eorPlus2,
      maxGain: isBloodBath ? "Break Down" : eos
    },
    support: {
      risky: isBloodBath ? "Break Down" : eos,
      moderate: isBloodBath ? "NA" : eosMinus1,
      maxPain: isBloodBath ? "NA" : eosMinus2,
      maxGain: isBullRun ? "Break Out" : eor
    }
  };

  const diversions = enrichedStrikes.map((r) => ({
    strike: r.strike,
    sDiversion: r.reversals.sReversalVal,
    rDiversion: r.reversals.rReversalVal
  }));

  const totals = enrichedStrikes.reduce(
    (acc, r) => {
      acc.callOi += r.call.oi;
      acc.putOi += r.put.oi;
      acc.callOiChg += r.call.oiChg;
      acc.putOiChg += r.put.oiChg;
      acc.callVol += r.call.volume;
      acc.putVol += r.put.volume;
      return acc;
    },
    { callOi: 0, putOi: 0, callOiChg: 0, putOiChg: 0, callVol: 0, putVol: 0 }
  );

  totals.diffOi = totals.putOi - totals.callOi;
  totals.diffOiChg = totals.putOiChg - totals.callOiChg;
  totals.diffVol = totals.putVol - totals.callVol;
  totals.pcrOi = totals.callOi > 0 ? round2(totals.putOi / totals.callOi) : 0;
  totals.pcrVol = totals.callVol > 0 ? round2(totals.putVol / totals.callVol) : 0;

  const imaginaryLine = {
    spotPrice,
    lowerStrike: enrichedStrikes.filter((r) => r.strike <= spotPrice).slice(-1)[0]?.strike || 0,
    upperStrike: enrichedStrikes.find((r) => r.strike > spotPrice)?.strike || 0,
    badges: {
      callOi: {
        pct: callOiMeta.secondPct,
        status: callOiMeta.status,
        strike: callOiMeta.secondStrike
      },
      callVol: {
        pct: callVolMeta.secondPct,
        status: callVolMeta.status,
        strike: callVolMeta.secondStrike
      },
      putVol: {
        pct: putVolMeta.secondPct,
        status: putVolMeta.status,
        strike: putVolMeta.secondStrike
      },
      putOi: {
        pct: putOiMeta.secondPct,
        status: putOiMeta.status,
        strike: putOiMeta.secondStrike
      }
    }
  };

  return {
    meta: {
      symbol: chainData.symbol,
      expiry: chainData.expiry,
      expiries: chainData.expiries,
      lotSize: chainData.lotSize,
      strikeStep: step,
      spotPrice,
      spotOhlc: chainData.spotOhlc,
      atmStrike: chainData.atmStrike,
      timestamp: chainData.timestamp
    },
    scenario,
    support,
    resistance,
    riskStrip,
    magicalLines: {
      eos,
      eosMinus1,
      eosMinus2,
      eor,
      eorPlus1,
      eorPlus2
    },
    diversions,
    imaginaryLine,
    totals,
    strikes: enrichedStrikes
  };
}
