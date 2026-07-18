/** Stage enum values (match DB) */
export const OPPORTUNITY_STAGES = [
  'prospect',
  'first_contact',
  'discussion',
  'agreement_pending',
  'active_referrer',
  'inactive',
] as const;

export type OpportunityStage = typeof OPPORTUNITY_STAGES[number];

/** Display labels for UI rendering */
export const OPPORTUNITY_STAGE_LABELS: Record<OpportunityStage, string> = {
  prospect: 'Prospect',
  first_contact: 'First Contact',
  discussion: 'Discussion',
  agreement_pending: 'Agreement Pending',
  active_referrer: 'Active Partner',
  inactive: 'Inactive Partner',
};
