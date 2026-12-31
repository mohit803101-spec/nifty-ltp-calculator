// api/cron-snapshot.js
// Background 1-minute NSE snapshot & Shift Logger for cron-job.org (Mon–Fri, 09:15–15:30 IST)
import { calculateLtpEngine } from "../lib/ltp-engine.js";
import { loadDayState, applyStateAndAccretion, getIstDateAndTime } from "../lib/ltp-state.js";

const INDEX_KEYS = {
  NIFTY: "NSE_INDEX|Nifty 50",
  BANKNIFTY: "NSE_INDEX|Nifty Bank",
  FINNIFTY: "NSE_INDEX|Nifty Fin Service",
  MIDCPNIFTY: "NSE_INDEX|NIFTY MID SELECT",
  SENSEX: "BSE_INDEX|SENSEX"
};

function isNseMarketOpen(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);

  const map = {};
  for (const p of parts) map[p.type] = p.value;

  const weekday = map.weekday; // Mon, Tue, Wed, Thu, Fri, Sat, Sun
  if (weekday === "Sat" || weekday === "Sun") return false;

  const hh = Number(map.hour) || 0;
  const mm = Number(map.minute) || 0;
  const mins = hh * 60 + mm;

  // 09:15 IST (555) to 15:30 IST (930)
  return mins >= 555 && mins <= 930;
}

async function upstoxGet(url, token) {
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`
    }
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.status === "error") {
    const msg =
      json?.errors?.[0]?.message ||
      json?.message ||
      `Upstox API HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

async function recordSymbolSnapshot(symbol, token) {
  const instrumentKey = INDEX_KEYS[symbol] || INDEX_KEYS.NIFTY;
  const encodedKey = encodeURIComponent(instrumentKey);

  const contractsJson = await upstoxGet(
    `https://api.upstox.com/v2/option/contract?instrument_key=${encodedKey}`,
    token
  );
  const contracts = Array.isArray(contractsJson.data) ? contractsJson.data : [];
  const expiries = [...new Set(contracts.map((c) => c.expiry).filter(Boolean))].sort();
  if (!expiries.length) {
    throw new Error(`No active expiries for ${symbol}`);
  }

  const selectedExpiry = expiries[0];
  const lotSize =
    Number(contracts.find((c) => c.expiry === selectedExpiry)?.minimum_lot) || 75;

  const [stateCtx, chainJson, quoteJson] = await Promise.all([
    loadDayState(symbol, selectedExpiry),
    upstoxGet(
      `https://api.upstox.com/v2/option/chain?instrument_key=${encodedKey}&expiry_date=${encodeURIComponent(selectedExpiry)}`,
      token
    ),
    upstoxGet(
      `https://api.upstox.com/v2/market-quote/quotes?instrument_key=${encodedKey}`,
      token
    ).catch(() => null)
  ]);

  const rawRows = Array.isArray(chainJson.data) ? chainJson.data : [];
  const spotQuote = quoteJson?.data ? Object.values(quoteJson.data)[0] : null;
  const spotPrice =
    Number(rawRows[0]?.underlying_spot_price) ||
    Number(spotQuote?.last_price) ||
    0;
  const spotClose = Number(spotQuote?.ohlc?.close) || spotPrice;
  const spotChg = Number((spotPrice - spotClose).toFixed(2));
  const spotChgPct =
    spotClose > 0 ? Number(((spotChg / spotClose) * 100).toFixed(2)) : 0;

  const strikes = rawRows
    .map((row) => {
      const strike = Number(row.strike_price);
      const ceM = row.call_options?.market_data || {};
      const ceG = row.call_options?.option_greeks || {};
      const peM = row.put_options?.market_data || {};
      const peG = row.put_options?.option_greeks || {};

      const ceLtp = Number(ceM.ltp) || 0;
      const ceClose = Number(ceM.close_price) || 0;
      const ceOi = Number(ceM.oi) || 0;
      const cePrevOi = Number(ceM.prev_oi) || 0;
      const ceVol = Number(ceM.volume) || 0;

      const peLtp = Number(peM.ltp) || 0;
      const peClose = Number(peM.close_price) || 0;
      const peOi = Number(peM.oi) || 0;
      const pePrevOi = Number(peM.prev_oi) || 0;
      const peVol = Number(peM.volume) || 0;

      return {
        strike,
        pcrOi: ceOi > 0 ? Number((peOi / ceOi).toFixed(2)) : 0,
        pcrVol: ceVol > 0 ? Number((peVol / ceVol).toFixed(2)) : 0,
        call: {
          ltp: ceLtp,
          close: ceClose,
          chg: Number((ceLtp - ceClose).toFixed(2)),
          chgPct:
            ceClose > 0
              ? Number((((ceLtp - ceClose) / ceClose) * 100).toFixed(2))
              : 0,
          volume: ceVol,
          oi: ceOi,
          prevOi: cePrevOi,
          oiChg: ceOi - cePrevOi,
          iv: Number(ceG.iv) || 0,
          delta: Number(ceG.delta) || 0,
          tv: Number(Math.max(0, ceLtp - Math.max(0, spotPrice - strike)).toFixed(2))
        },
        put: {
          ltp: peLtp,
          close: peClose,
          chg: Number((peLtp - peClose).toFixed(2)),
          chgPct:
            peClose > 0
              ? Number((((peLtp - peClose) / peClose) * 100).toFixed(2))
              : 0,
          volume: peVol,
          oi: peOi,
          prevOi: pePrevOi,
          oiChg: peOi - pePrevOi,
          iv: Number(peG.iv) || 0,
          delta: Number(peG.delta) || 0,
          tv: Number(Math.max(0, peLtp - Math.max(0, strike - spotPrice)).toFixed(2))
        }
      };
    })
    .sort((a, b) => a.strike - b.strike);

  let atmStrike = strikes[0]?.strike || 0;
  let minDiff = Infinity;
  for (const s of strikes) {
    const diff = Math.abs(s.strike - spotPrice);
    if (diff < minDiff) {
      minDiff = diff;
      atmStrike = s.strike;
    }
  }

  const baseResult = calculateLtpEngine(
    {
      timestamp: new Date().toISOString(),
      symbol,
      expiry: selectedExpiry,
      expiries,
      lotSize,
      spotPrice,
      spotOhlc: {
        open: Number(spotQuote?.ohlc?.open) || spotPrice,
        high: Number(spotQuote?.ohlc?.high) || spotPrice,
        low: Number(spotQuote?.ohlc?.low) || spotPrice,
        close: spotClose,
        ltp: spotPrice,
        chg: spotChg,
        chgPct: spotChgPct
      },
      atmStrike,
      strikes
    },
    {
      prevSupportState: stateCtx.prevState?.prevSupportState || null,
      prevResistanceState: stateCtx.prevState?.prevResistanceState || null
    }
  );

  const savedResult = await applyStateAndAccretion(baseResult, stateCtx, {
    saveSnapshot: true
  });

  return {
    symbol,
    expiry: selectedExpiry,
    spotPrice,
    scenario: `#${savedResult.scenario.id} ${savedResult.scenario.bannerText}`,
    support: `${savedResult.support.strike} ${savedResult.support.status}`,
    resistance: `${savedResult.resistance.strike} ${savedResult.resistance.status}`,
    storage: savedResult.storage
  };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  // Optional CRON_SECRET protection (active only if you set CRON_SECRET in Vercel)
  const expectedSecret = process.env.CRON_SECRET;
  if (expectedSecret) {
    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const querySecret = String(req.query.secret || "").trim();
    if (bearer !== expectedSecret && querySecret !== expectedSecret) {
      return res.status(401).json({ ok: false, error: "Unauthorized cron secret." });
    }
  }

  const token = process.env.UPSTOX_ANALYTICS_TOKEN;
  if (!token) {
    return res.status(500).json({
      ok: false,
      error: "Missing UPSTOX_ANALYTICS_TOKEN in Vercel Environment Variables."
    });
  }

  const { istDate, istTime } = getIstDateAndTime();
  const marketOpen = isNseMarketOpen();
  const force = req.query.force === "1";

  if (!marketOpen && !force) {
    return res.status(200).json({
      ok: true,
      skipped: true,
      reason: "Outside NSE market hours (Mon-Fri 09:15-15:30 IST). Use ?force=1 to test manually.",
      istDate,
      istTime
    });
  }

  try {
    const rawSymbols = String(req.query.symbols || "NIFTY")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s) => Boolean(INDEX_KEYS[s]));

    const symbols = rawSymbols.length ? rawSymbols : ["NIFTY"];
    const results = [];

    for (const sym of symbols) {
      const item = await recordSymbolSnapshot(sym, token);
      results.push(item);
    }

    return res.status(200).json({
      ok: true,
      skipped: false,
      forced: force,
      marketOpen,
      istDate,
      istTime,
      results
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || "Cron snapshot failed."
    });
  }
}
