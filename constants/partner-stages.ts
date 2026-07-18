export const PARTNER_STAGES = [
  'Prospect',
  'Contacted',
  'Discussion',
  'Agreement Signed',
  'Active',
] as const;

export type PartnerStage = typeof PARTNER_STAGES[number];

export const PARTNER_STAGE_DESCRIPTIONS: Record<PartnerStage, string> = {
  Prospect: 'New referral partner or contact being evaluated.',
  Contacted: 'Initial outreach or introduction has happened.',
  Discussion: 'Fit, terms, or collaboration details are being discussed.',
  'Agreement Signed': 'Partnership agreement has been signed.',
  Active: 'Partner has sent clients.',
};

export function normalizePartnerStage(value: string | null | undefined): PartnerStage {
  if (value === 'First Contact') return 'Contacted';
  if (value === 'In Discussion') return 'Discussion';
  if (value === 'Partnership Agreement Pending') return 'Discussion';
  if (value === 'Partnership Agreement Signed') return 'Agreement Signed';
  if (PARTNER_STAGES.includes(value as PartnerStage)) return value as PartnerStage;
  return 'Prospect';
}
