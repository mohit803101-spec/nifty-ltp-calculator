// api/ltp.js
import { calculateLtpEngine } from "../lib/ltp-engine.js";
import { loadDayState, applyStateAndAccretion } from "../lib/ltp-state.js";

const INDEX_KEYS = {
  NIFTY: "NSE_INDEX|Nifty 50",
  BANKNIFTY: "NSE_INDEX|Nifty Bank",
  FINNIFTY: "NSE_INDEX|Nifty Fin Service",
  MIDCPNIFTY: "NSE_INDEX|NIFTY MID SELECT",
  SENSEX: "BSE_INDEX|SENSEX"
};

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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const token = process.env.UPSTOX_ANALYTICS_TOKEN;
  if (!token) {
    return res.status(500).json({
      ok: false,
      error: "Missing UPSTOX_ANALYTICS_TOKEN in Vercel Environment Variables."
    });
  }

  try {
    const symbol = (req.query.symbol || "NIFTY").toUpperCase();
    const instrumentKey = INDEX_KEYS[symbol] || INDEX_KEYS.NIFTY;
    const encodedKey = encodeURIComponent(instrumentKey);

    const contractsJson = await upstoxGet(
      `https://api.upstox.com/v2/option/contract?instrument_key=${encodedKey}`,
      token
    );
    const contracts = Array.isArray(contractsJson.data) ? contractsJson.data : [];
    const expiries = [...new Set(contracts.map((c) => c.expiry).filter(Boolean))].sort();
    const selectedExpiry =
      req.query.expiry && expiries.includes(req.query.expiry)
        ? req.query.expiry
        : expiries[0];

    const lotSize =
      Number(contracts.find((c) => c.expiry === selectedExpiry)?.minimum_lot) || 75;

    // Load previous Redis intraday state + live Upstox option chain & Spot quote in parallel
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

    const finalResult = await applyStateAndAccretion(baseResult, stateCtx, {
      saveSnapshot: req.query.saveSnapshot === "1"
    });

    return res.status(200).json({ ok: true, ...finalResult });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || "Failed to calculate LTP Engine."
    });
  }
}
