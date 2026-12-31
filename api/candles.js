// api/candles.js
// Upstox V3 Intraday + Historical Candles with automatic last-session fallback

const INDEX_KEYS = {
  NIFTY: "NSE_INDEX|Nifty 50",
  BANKNIFTY: "NSE_INDEX|Nifty Bank",
  FINNIFTY: "NSE_INDEX|Nifty Fin Service",
  MIDCPNIFTY: "NSE_INDEX|NIFTY MID SELECT",
  SENSEX: "BSE_INDEX|SENSEX"
};

function formatIstDate(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date);
  const m = {};
  for (const p of parts) m[p.type] = p.value;
  return `${m.year}-${m.month}-${m.day}`;
}

async function fetchUpstox(url, token) {
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`
    }
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.status === "error") {
    return null;
  }
  return Array.isArray(json?.data?.candles) ? json.data.candles : [];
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

    const allowedIntervals = new Set(["1", "3", "5", "15", "30"]);
    const interval = allowedIntervals.has(String(req.query.interval))
      ? String(req.query.interval)
      : "5";

    const sessionsWanted = Math.min(5, Math.max(1, Number(req.query.days) || 1));

    const now = new Date();
    const toDate = formatIstDate(now);
    const fromObj = new Date(now.getTime() - 12 * 86400000);
    const fromDate = formatIstDate(fromObj);

    const [intradayRaw, historyRaw] = await Promise.all([
      fetchUpstox(
        `https://api.upstox.com/v3/historical-candle/intraday/${encodedKey}/minutes/${interval}`,
        token
      ),
      fetchUpstox(
        `https://api.upstox.com/v3/historical-candle/${encodedKey}/minutes/${interval}/${toDate}/${fromDate}`,
        token
      )
    ]);

    const mergedMap = new Map();
    const allRaw = [...(historyRaw || []), ...(intradayRaw || [])];

    for (const c of allRaw) {
      if (!Array.isArray(c) || c.length < 5) continue;
      const iso = String(c[0]);
      const tsMs = Date.parse(iso);
      if (Number.isNaN(tsMs)) continue;

      const istDay = iso.slice(0, 10);
      // Shift +19800s (IST +05:30) so chart X-axis displays exact IST clock times
      const chartTime = Math.floor(tsMs / 1000) + 19800;

      mergedMap.set(chartTime, {
        time: chartTime,
        istDay,
        open: Number(c[1]),
        high: Number(c[2]),
        low: Number(c[3]),
        close: Number(c[4])
      });
    }

    const sorted = [...mergedMap.values()].sort((a, b) => a.time - b.time);
    const uniqueDays = [...new Set(sorted.map((c) => c.istDay))].sort();
    const keepDays = new Set(uniqueDays.slice(-sessionsWanted));
    const filtered = sorted
      .filter((c) => keepDays.has(c.istDay))
      .map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));

    return res.status(200).json({
      ok: true,
      symbol,
      interval: `${interval}Min`,
      days: sessionsWanted,
      sessionDates: [...keepDays].sort(),
      count: filtered.length,
      candles: filtered
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || "Failed to fetch Upstox candles."
    });
  }
}
