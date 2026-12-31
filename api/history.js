// api/history.js
// Reads saved intraday 1-minute LTP snapshots from Upstash Redis for Historical Playback
import { Redis } from "@upstash/redis";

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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const redis = getRedis();
  if (!redis) {
    return res.status(200).json({
      ok: true,
      storageEnabled: false,
      message: "Add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in Vercel to enable Historical Playback.",
      sessions: [],
      times: [],
      snapshot: null
    });
  }

  try {
    const symbol = (req.query.symbol || "NIFTY").toUpperCase();
    const requestedDate = req.query.date || "";
    const requestedExpiry = req.query.expiry || "";
    const requestedTime = req.query.time || ""; // e.g. "09:20"

    // 1. Discover all recorded timeline sessions for this symbol
    const pattern = `nifty_ltp:*:${symbol}:*:timeline`;
    const keys = await redis.keys(pattern);

    const sessions = (Array.isArray(keys) ? keys : [])
      .map((k) => {
        // Format: nifty_ltp:YYYY-MM-DD:SYMBOL:EXPIRY:timeline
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
        message: "No snapshots recorded yet. Once Redis is active during live market or cron runs, 1-minute snapshots will appear here."
      });
    }

    // 2. Pick matching session (exact date+expiry -> date match -> most recent)
    let activeSession =
      sessions.find(
        (s) =>
          (!requestedDate || s.date === requestedDate) &&
          (!requestedExpiry || s.expiry === requestedExpiry)
      ) ||
      sessions.find((s) => !requestedDate || s.date === requestedDate) ||
      sessions[0];

    // 3. Read all sorted HH:MM timestamps in that session
    const rawTimes = await redis.hkeys(activeSession.key);
    const times = (Array.isArray(rawTimes) ? rawTimes : []).sort();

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

    // 4. Fetch requested timestamp (or latest recorded minute by default)
    const selectedTime =
      requestedTime && times.includes(requestedTime)
        ? requestedTime
        : times[times.length - 1];

    const rawSnap = await redis.hget(activeSession.key, selectedTime);
    const snapshot = safeParse(rawSnap);

    return res.status(200).json({
      ok: true,
      storageEnabled: true,
      symbol,
      sessions,
      activeSession,
      times,
      selectedTime,
      snapshotCount: times.length,
      snapshot
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || "Failed to load Historical snapshots."
    });
  }
}
