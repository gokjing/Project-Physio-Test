export type AssignmentScenario =
  | 'new_center_generated'
  | 'returning_patient'
  | 'package_conversion'
  | 'renewal_continuation'
  | 'patient_preference'
  | 'temporary_handover';

export type DecisionPathStatus = 'pass' | 'review' | 'stop';

export interface ChannelingPractitioner {
  id: string;
  name: string;
  centerAssignedBacklog: number;
  therapistEarnedBacklog: number;
  availableSlots: number;
  clinicallySuitable: boolean;
  acceptsNewClients: boolean;
  rotationRank?: number;
}

export interface ChannelingContext {
  scenario: AssignmentScenario;
  requestedPractitionerId?: string;
  currentPractitionerId?: string;
  clinicalRequiredPractitionerId?: string;
  similarBacklogThreshold?: number;
}

export interface ChannelingDecisionStep {
  label: string;
  outcome: string;
  status: DecisionPathStatus;
}

export interface ChannelingRecommendation {
  practitioner: ChannelingPractitioner;
  reason: string;
}

export interface ChannelingDecision {
  status: 'recommended' | 'approval_required' | 'blocked';
  title: string;
  summary: string;
  recommendedPractitionerId: string | null;
  recommendedPractitionerName: string | null;
  fairnessGap: number;
  fairnessStatus: 'balanced' | 'mild_imbalance' | 'high_imbalance' | 'no_data';
  pausedPractitionerIds: string[];
  alternates: ChannelingRecommendation[];
  decisionPath: ChannelingDecisionStep[];
}

const DEFAULT_SIMILAR_BACKLOG_THRESHOLD = 5;

export function recommendNextPractitioner(
  practitioners: ChannelingPractitioner[],
  context: ChannelingContext
): ChannelingDecision {
  const similarBacklogThreshold = context.similarBacklogThreshold ?? DEFAULT_SIMILAR_BACKLOG_THRESHOLD;
  const normalized = practitioners.map(normalizePractitioner).filter(practitioner => practitioner.name.trim());
  const eligible = normalized.filter(isEligible);
  const fairness = getFairness(normalized);
  const path: ChannelingDecisionStep[] = [];

  path.push({
    label: 'Classify patient source',
    outcome: getScenarioLabel(context.scenario),
    status: 'pass',
  });

  const clinicalOverride = context.clinicalRequiredPractitionerId
    ? normalized.find(practitioner => practitioner.id === context.clinicalRequiredPractitionerId)
    : null;

  if (clinicalOverride) {
    return practitionerSpecificDecision({
      approvalStatus: isEligible(clinicalOverride) ? 'recommended' : 'approval_required',
      fairness,
      path,
      practitioner: clinicalOverride,
      reason: isEligible(clinicalOverride)
        ? 'Clinical suitability points to this practitioner and an available slot exists.'
        : 'Clinical suitability points to this practitioner, but Operations Manager review is needed before booking.',
      stopLabel: 'Apply clinical suitability override',
      stopOutcome: 'Use the clinically required practitioner if the slot is safe and timely.',
    });
  }

  const requested = context.requestedPractitionerId
    ? normalized.find(practitioner => practitioner.id === context.requestedPractitionerId)
    : null;

  if (context.scenario === 'patient_preference' || requested) {
    if (requested) {
      return practitionerSpecificDecision({
        approvalStatus: isEligible(requested) ? 'recommended' : 'approval_required',
        fairness,
        path,
        practitioner: requested,
        reason: isEligible(requested)
          ? 'Patient preference is honored because the practitioner is suitable and has an available slot.'
          : 'Patient preference exists, but Operations Manager review is needed before booking.',
        stopLabel: 'Check patient preference',
        stopOutcome: 'Preference may override rotation when availability and clinical suitability are acceptable.',
      });
    }

    return blockedDecision(fairness, path, 'Select the requested practitioner before confirming the assignment.');
  }

  if (
    context.scenario === 'returning_patient' ||
    context.scenario === 'package_conversion' ||
    context.scenario === 'renewal_continuation'
  ) {
    const owner = context.currentPractitionerId
      ? normalized.find(practitioner => practitioner.id === context.currentPractitionerId)
      : null;

    if (!owner) {
      return blockedDecision(fairness, path, 'Select the current or package owner practitioner.');
    }

    return practitionerSpecificDecision({
      approvalStatus: isEligible(owner) ? 'recommended' : 'approval_required',
      fairness,
      path,
      practitioner: owner,
      reason: isEligible(owner)
        ? 'Continuity and therapist-earned ownership are protected by the SOP.'
        : 'Continuity stays preferred, but handover or reassignment needs Operations Manager approval.',
      stopLabel: 'Preserve continuity and ownership',
      stopOutcome: 'Keep the patient with the existing or package owner practitioner where practical.',
    });
  }

  if (context.scenario === 'temporary_handover') {
    path.push({
      label: 'Confirm handover condition',
      outcome: 'Temporary handover requires Operations Manager approval and does not transfer ownership.',
      status: 'review',
    });
  }

  if (!eligible.length) {
    path.push({
      label: 'Check suitable available practitioners',
      outcome: 'No practitioner has both suitability and available slots.',
      status: 'stop',
    });
    return {
      status: 'blocked',
      title: 'No eligible practitioner',
      summary: 'Add an available suitable slot, choose an approved exception, or escalate to Operations Manager.',
      recommendedPractitionerId: null,
      recommendedPractitionerName: null,
      fairnessGap: fairness.gap,
      fairnessStatus: fairness.status,
      pausedPractitionerIds: fairness.pausedIds,
      alternates: [],
      decisionPath: path,
    };
  }

  path.push({
    label: 'Filter for suitability and slots',
    outcome: `${eligible.length} practitioner${eligible.length === 1 ? '' : 's'} can receive a center-assigned client.`,
    status: 'pass',
  });

  let candidatePool = eligible;
  if (fairness.status === 'high_imbalance') {
    candidatePool = eligible.filter(practitioner => !fairness.pausedIds.includes(practitioner.id));
    path.push({
      label: 'Apply fairness guardrail',
      outcome: 'Routine assignment is paused for highest Center-Assigned Backlog practitioners.',
      status: 'review',
    });
  } else if (fairness.status === 'mild_imbalance') {
    path.push({
      label: 'Apply fairness guardrail',
      outcome: 'Prioritize the lower Center-Assigned Backlog practitioner until the gap improves.',
      status: 'review',
    });
  } else {
    path.push({
      label: 'Apply fairness guardrail',
      outcome: 'Backlog gap is within the 5-session target; use rotation or earliest suitable slot.',
      status: 'pass',
    });
  }

  if (!candidatePool.length) {
    candidatePool = eligible;
  }

  const minBacklog = Math.min(...candidatePool.map(practitioner => practitioner.centerAssignedBacklog));
  const rankedPool = fairness.status === 'balanced'
    ? candidatePool.filter(practitioner => practitioner.centerAssignedBacklog <= minBacklog + similarBacklogThreshold)
    : candidatePool.filter(practitioner => practitioner.centerAssignedBacklog === minBacklog);

  const ranked = [...(rankedPool.length ? rankedPool : candidatePool)].sort(comparePractitioners);
  const recommended = ranked[0];

  path.push({
    label: 'Select next practitioner',
    outcome: `${recommended.name} is the next practitioner for a new center-generated client.`,
    status: 'pass',
  });

  return {
    status: context.scenario === 'temporary_handover' ? 'approval_required' : 'recommended',
    title: recommended.name,
    summary: buildRecommendationSummary(recommended, fairness.status),
    recommendedPractitionerId: recommended.id,
    recommendedPractitionerName: recommended.name,
    fairnessGap: fairness.gap,
    fairnessStatus: fairness.status,
    pausedPractitionerIds: fairness.pausedIds,
    alternates: ranked.slice(1, 4).map(practitioner => ({
      practitioner,
      reason: buildRecommendationSummary(practitioner, fairness.status),
    })),
    decisionPath: path,
  };
}

function normalizePractitioner(practitioner: ChannelingPractitioner): ChannelingPractitioner {
  return {
    ...practitioner,
    availableSlots: cleanNumber(practitioner.availableSlots),
    centerAssignedBacklog: cleanNumber(practitioner.centerAssignedBacklog),
    therapistEarnedBacklog: cleanNumber(practitioner.therapistEarnedBacklog),
  };
}

function cleanNumber(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function isEligible(practitioner: ChannelingPractitioner) {
  return practitioner.clinicallySuitable && practitioner.acceptsNewClients && practitioner.availableSlots > 0;
}

function comparePractitioners(a: ChannelingPractitioner, b: ChannelingPractitioner) {
  return (
    a.centerAssignedBacklog - b.centerAssignedBacklog ||
    (a.rotationRank ?? 999) - (b.rotationRank ?? 999) ||
    b.availableSlots - a.availableSlots ||
    a.name.localeCompare(b.name)
  );
}

function getFairness(practitioners: ChannelingPractitioner[]) {
  if (!practitioners.length) {
    return { gap: 0, status: 'no_data' as const, pausedIds: [] };
  }

  const backlogs = practitioners.map(practitioner => practitioner.centerAssignedBacklog);
  const highest = Math.max(...backlogs);
  const lowest = Math.min(...backlogs);
  const gap = highest - lowest;
  const status = gap > 10 ? 'high_imbalance' as const : gap > 5 ? 'mild_imbalance' as const : 'balanced' as const;
  const pausedIds = status === 'high_imbalance'
    ? practitioners.filter(practitioner => practitioner.centerAssignedBacklog === highest).map(practitioner => practitioner.id)
    : [];

  return { gap, status, pausedIds };
}

function buildRecommendationSummary(practitioner: ChannelingPractitioner, fairnessStatus: ChannelingDecision['fairnessStatus']) {
  const totalBacklog = practitioner.centerAssignedBacklog + practitioner.therapistEarnedBacklog;
  if (fairnessStatus === 'balanced') {
    return `${practitioner.centerAssignedBacklog} center-assigned sessions, ${totalBacklog} total backlog, ${practitioner.availableSlots} open slots.`;
  }
  return `${practitioner.centerAssignedBacklog} center-assigned sessions is the lower fairness load; ${practitioner.availableSlots} open slots.`;
}

function practitionerSpecificDecision({
  approvalStatus,
  fairness,
  path,
  practitioner,
  reason,
  stopLabel,
  stopOutcome,
}: {
  approvalStatus: 'recommended' | 'approval_required';
  fairness: ReturnType<typeof getFairness>;
  path: ChannelingDecisionStep[];
  practitioner: ChannelingPractitioner;
  reason: string;
  stopLabel: string;
  stopOutcome: string;
}): ChannelingDecision {
  path.push({
    label: stopLabel,
    outcome: stopOutcome,
    status: approvalStatus === 'recommended' ? 'pass' : 'review',
  });

  return {
    status: approvalStatus,
    title: practitioner.name,
    summary: reason,
    recommendedPractitionerId: practitioner.id,
    recommendedPractitionerName: practitioner.name,
    fairnessGap: fairness.gap,
    fairnessStatus: fairness.status,
    pausedPractitionerIds: fairness.pausedIds,
    alternates: [],
    decisionPath: path,
  };
}

function blockedDecision(
  fairness: ReturnType<typeof getFairness>,
  path: ChannelingDecisionStep[],
  summary: string
): ChannelingDecision {
  path.push({
    label: 'Stop and complete required selection',
    outcome: summary,
    status: 'stop',
  });

  return {
    status: 'blocked',
    title: 'Assignment incomplete',
    summary,
    recommendedPractitionerId: null,
    recommendedPractitionerName: null,
    fairnessGap: fairness.gap,
    fairnessStatus: fairness.status,
    pausedPractitionerIds: fairness.pausedIds,
    alternates: [],
    decisionPath: path,
  };
}

function getScenarioLabel(scenario: AssignmentScenario) {
  switch (scenario) {
    case 'new_center_generated':
      return 'New center-generated client';
    case 'returning_patient':
      return 'Returning patient';
    case 'package_conversion':
      return 'Single session converted into package';
    case 'renewal_continuation':
      return 'Renewal or continuation package';
    case 'patient_preference':
      return 'Patient preference';
    case 'temporary_handover':
      return 'Temporary handover';
    default:
      return 'Assignment review';
  }
}
