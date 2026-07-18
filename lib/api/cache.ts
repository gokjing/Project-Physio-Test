import { unstable_cache } from 'next/cache';

export const ANALYTICS_CACHE_TTL_SECONDS = 5 * 60;
export const CRM_CACHE_TTL_SECONDS = 60;

type CacheKeyPart = string | number | boolean | null | undefined;

function normalizeCacheKeyPart(part: CacheKeyPart): string {
  return part === null || part === undefined ? 'none' : String(part);
}

export async function cachedAnalytics<T>(
  keyParts: CacheKeyPart[],
  loader: () => Promise<T>,
  revalidate = ANALYTICS_CACHE_TTL_SECONDS
): Promise<T> {
  const normalizedKey = ['analytics', ...keyParts.map(normalizeCacheKeyPart)];
  const route = normalizedKey[1] || 'route';

  return unstable_cache(loader, normalizedKey, {
    revalidate,
    tags: ['analytics', `analytics:${route}`],
  })();
}

export const cachedQuery = cachedAnalytics;
