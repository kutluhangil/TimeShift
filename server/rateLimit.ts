import type { NextFunction, Request, Response } from "express";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

interface Limits {
  /** Requests one visitor may make per hour. */
  perIp: number;
  /** Requests all visitors together may make per day: the ceiling on the Gemini bill. */
  perDay: number;
  reject: (res: Response) => void;
}

/** In-memory limiter; the site runs as a single process. Mount it before the body parser. */
export function rateLimit({ perIp, perDay, reject }: Limits) {
  const hits = new Map<string, number>();
  let hour = 0;
  let day = 0;
  let total = 0;

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const thisHour = Math.floor(now / HOUR);
    const thisDay = Math.floor(now / DAY);
    if (thisHour !== hour) {
      hour = thisHour;
      hits.clear();
    }
    if (thisDay !== day) {
      day = thisDay;
      total = 0;
    }

    // The container is reachable only through the Cloudflare tunnel, which sets this header itself.
    const ip = req.get("cf-connecting-ip") ?? req.ip ?? "";
    const used = hits.get(ip) ?? 0;
    if (used >= perIp || total >= perDay) {
      const resetsAt = total >= perDay ? (day + 1) * DAY : (hour + 1) * HOUR;
      res.setHeader("Retry-After", Math.ceil((resetsAt - now) / 1000));
      res.status(429);
      return reject(res);
    }

    hits.set(ip, used + 1);
    total += 1;
    // Invalid requests never reach Gemini, so they must not use up everyone's daily share.
    res.on("finish", () => {
      if (res.statusCode === 400) total -= 1;
    });
    next();
  };
}
