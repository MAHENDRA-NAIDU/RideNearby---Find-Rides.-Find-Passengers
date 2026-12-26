import { Request, Response, NextFunction } from 'express';

interface RateLimitStore {
  hits: number;
  resetTime: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message: string;
  forceInTest?: boolean;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const store = new Map<string, RateLimitStore>();

  // Cleanup old keys every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [key, value] of store.entries()) {
      if (now > value.resetTime) {
        store.delete(key);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    // In test environment, bypass IP rate limiting unless explicitly forced for rate-limit testing
    if (process.env.NODE_ENV === 'test' && !options.forceInTest) {
      return next();
    }

    const clientKey = req.ip || req.socket.remoteAddress || 'unknown-client';
    const now = Date.now();

    const record = store.get(clientKey);

    if (!record || now > record.resetTime) {
      store.set(clientKey, {
        hits: 1,
        resetTime: now + options.windowMs,
      });
      res.setHeader('X-RateLimit-Limit', options.max);
      res.setHeader('X-RateLimit-Remaining', options.max - 1);
      next();
      return;
    }

    if (record.hits >= options.max) {
      const retryAfterSeconds = Math.ceil((record.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfterSeconds);
      res.setHeader('X-RateLimit-Remaining', 0);
      res.status(429).json({
        success: false,
        error: options.message,
      });
      return;
    }

    record.hits += 1;
    res.setHeader('X-RateLimit-Limit', options.max);
    res.setHeader('X-RateLimit-Remaining', options.max - record.hits);
    next();
  };
}

// ─── Pre-configured Rate Limiters ─────────────────────────────────────────────

// 1. Phone OTP generation rate limit (10 requests per 10 minutes)
export const otpRequestRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Too many OTP requests from this IP. Please try again later.',
});

// 2. Phone OTP verification rate limit (15 attempts per 5 minutes)
export const otpVerifyRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 15,
  message: 'Too many OTP verification attempts from this IP. Please try again later.',
});

// 3. Token refresh rate limit (30 refreshes per 15 minutes)
export const tokenRefreshRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many token refresh attempts. Please try again later.',
});

// 4. GPS location updates (up to 60 updates per minute = 1/sec max sustained)
export const locationUpdateRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many location updates. Please throttle GPS updates.',
});

// 5. Waiting pin placement (up to 10 pins per 10 minutes)
export const pinCreateRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Too many waiting pin requests. Please wait before placing another pin.',
});

// 6. Public search / discovery rate limit (120 requests per minute)
export const publicDiscoveryRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'Too many requests. Please slow down.',
});
