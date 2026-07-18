export const PREVIEW_LOCATION_ID = 'd3b07384-d113-4956-a5d6-ec24d36ef5c3';

export function shouldUseLocalPreviewData() {
  return process.env.NODE_ENV !== 'production'
    && process.env.ALLOW_UI_PREVIEW_WITHOUT_LOGIN === 'true'
    && process.env.LOCAL_PREVIEW_DATA === 'true';
}

export function isLocalPreviewMode() {
  return process.env.NODE_ENV !== 'production'
    && process.env.ALLOW_UI_PREVIEW_WITHOUT_LOGIN === 'true';
}

export function isSupabaseNetworkError(error: unknown) {
  const text = error instanceof Error
    ? `${error.message}\n${error.stack || ''}`
    : JSON.stringify(error);

  return text.includes('fetch failed') || text.includes('EACCES');
}

export function canUseLocalPreviewFallback(error: unknown) {
  if (
    process.env.NODE_ENV === 'production'
    || process.env.ALLOW_UI_PREVIEW_WITHOUT_LOGIN !== 'true'
    || process.env.LOCAL_PREVIEW_DATA !== 'true'
  ) {
    return false;
  }

  return isSupabaseNetworkError(error);
}
