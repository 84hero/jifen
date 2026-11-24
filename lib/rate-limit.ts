/**
 * 轻量进程内限流：单容器部署足够用。
 * 只记录失败次数；成功会清空对应 bucket。
 * 多实例部署时需要换成 Redis/数据库实现。
 */
type Bucket = { count: number; resetAt: number; blockedUntil: number };

const MAX_BUCKETS = 5000;
const buckets = new Map<string, Bucket>();

function prune(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.blockedUntil <= now && bucket.resetAt <= now) buckets.delete(key);
  }
  // 极端情况下仍然过多，丢掉最早的一批，避免内存无上限增长
  if (buckets.size >= MAX_BUCKETS) {
    const extra = buckets.size - MAX_BUCKETS + 1;
    let i = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      if (++i >= extra) break;
    }
  }
}

function ensure(key: string, now: number, windowMs: number): Bucket {
  const existing = buckets.get(key);
  if (existing && now < existing.resetAt) return existing;
  const fresh: Bucket = { count: 0, resetAt: now + windowMs, blockedUntil: 0 };
  buckets.set(key, fresh);
  return fresh;
}

export type RateLimitState = { limited: boolean; retryAfterSeconds: number };

export function checkRateLimit(key: string, windowMs: number): RateLimitState {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (bucket && bucket.blockedUntil > now) {
    return { limited: true, retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000) };
  }
  return { limited: false, retryAfterSeconds: 0 };
}

/** 记录一次失败；达到 limit 后封锁 blockMs */
export function recordRateLimitFailure(
  key: string,
  limit: number,
  windowMs: number,
  blockMs: number,
): RateLimitState {
  const now = Date.now();
  prune(now);
  const bucket = ensure(key, now, windowMs);
  if (bucket.blockedUntil > now) {
    return { limited: true, retryAfterSeconds: Math.ceil((bucket.blockedUntil - now) / 1000) };
  }
  bucket.count += 1;
  if (bucket.count >= limit) {
    bucket.count = 0;
    bucket.blockedUntil = now + blockMs;
    bucket.resetAt = now + blockMs;
    return { limited: true, retryAfterSeconds: Math.ceil(blockMs / 1000) };
  }
  return { limited: false, retryAfterSeconds: 0 };
}

/** 消费一次（用于创建家庭、孩子选择等没有“成功/失败密码”概念的接口） */
export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  blockMs: number,
): RateLimitState {
  return recordRateLimitFailure(key, limit, windowMs, blockMs);
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}
