import { PREVIEW_LOCATION_ID } from '../api/local-preview';

export const PRIME_MOTION_IPOH_NAME = 'Prime Motion Ipoh';

const PRIME_MOTION_BUSINESS_ALIASES = new Set([
  'healing care plt',
  'prime motion ipoh',
  'primemotion ipoh',
]);

export function normalizeOperationsLocationName(locationId: string | null | undefined, label?: string | null) {
  const normalized = (label || '').trim().toLowerCase();
  if (locationId === PREVIEW_LOCATION_ID || PRIME_MOTION_BUSINESS_ALIASES.has(normalized)) {
    return PRIME_MOTION_IPOH_NAME;
  }
  return label || PRIME_MOTION_IPOH_NAME;
}

export function normalizePersonName(value: string | null | undefined) {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}
