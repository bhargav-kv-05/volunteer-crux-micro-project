export interface RateLimitResult {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
}

interface RateLimitEntry {
    count: number;
    resetAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
    __vcRateLimitStore?: Map<string, RateLimitEntry>;
};

const rateLimitStore =
    globalForRateLimit.__vcRateLimitStore ?? new Map<string, RateLimitEntry>();

if (!globalForRateLimit.__vcRateLimitStore) {
    globalForRateLimit.__vcRateLimitStore = rateLimitStore;
}

const SAFE_EMAIL_REGEX =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const UNSAFE_EMAIL_CHARS_REGEX = /[\r\n\0"'<>();,]/;

/**
 * Extract the client IP address from reverse-proxy headers (`x-forwarded-for`, `x-real-ip`).
 */
export function getClientIp(req: Request): string {
    const forwardedFor = req.headers.get("x-forwarded-for");
    if (forwardedFor) {
        const firstIp = forwardedFor.split(",")[0]?.trim();
        if (firstIp) {
            return firstIp;
        }
    }

    const realIp = req.headers.get("x-real-ip")?.trim();
    return realIp || "unknown";
}

/**
 * Strictly validate an email address and reject characters used in SMTP/RFC 5322 parser exploits.
 */
export function isValidSafeEmail(email: unknown): email is string {
    if (typeof email !== "string") {
        return false;
    }

    const trimmed = email.trim();
    if (trimmed.length === 0 || trimmed.length > 254) {
        return false;
    }

    if (UNSAFE_EMAIL_CHARS_REGEX.test(trimmed)) {
        return false;
    }

    return SAFE_EMAIL_REGEX.test(trimmed);
}

/**
 * Enforce a fixed-window rate limit keyed by caller/resource identifier.
 */
export function checkRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number
): RateLimitResult {
    const now = Date.now();

    if (rateLimitStore.size > 1000) {
        for (const [entryKey, entryValue] of rateLimitStore.entries()) {
            if (entryValue.resetAt <= now) {
                rateLimitStore.delete(entryKey);
            }
        }
    }

    const existing = rateLimitStore.get(key);
    if (!existing || existing.resetAt <= now) {
        rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
        return {
            allowed: true,
            remaining: Math.max(0, maxRequests - 1),
            retryAfterSeconds: 0,
        };
    }

    if (existing.count >= maxRequests) {
        return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
    }

    existing.count += 1;
    return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.count),
        retryAfterSeconds: 0,
    };
}
