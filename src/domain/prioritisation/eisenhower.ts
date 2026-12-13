/**
 * Eisenhower prioritisation, ruleset v1 (skill grc-domain). The answers are saved with the ruleset version;
 * urgency and importance are DERIVED from them (and from an authorised person's adjustment) every time, so a
 * quadrant is never stored without the criteria that produced it.
 *
 * The questions, their hints and the quadrant guidance are the reference app's wording (the owner's own
 * product, matched to its screens on 2026-12-13); the thresholds in them (90 days, 500 data subjects) are
 * reference defaults, not legal rules. Only the prose is reference text: keys and the ruleset version are
 * what answers are stored under, so changing wording never changes a saved answer.
 */

export const RULESET_VERSION = 1;

export interface Question {
  key: string;
  /** The question a person ticks (Yes) or leaves unticked (No). */
  text: string;
  /** Why a Yes matters, shown under the question once it is ticked. */
  rationale: string;
}

export const URGENCY_QUESTIONS = [
  {
    key: 'manual_handling',
    text: 'Is personal data currently being processed or handled manually (e.g., paper forms, spreadsheets, email)?',
    rationale:
      'Manual handling elevates breach risk and reduces auditability — requires immediate attention.',
  },
  {
    key: 'no_controls',
    text: 'Are there currently NO documented controls or policies covering this area?',
    rationale: 'Absence of controls means immediate non-compliance exposure.',
  },
  {
    key: 'regulator_deadline',
    text: 'Is there a regulatory deadline, audit, or enforcement action pending within 90 days?',
    rationale: 'Imminent regulatory pressure requires expedited remediation.',
  },
  {
    key: 'active_breach',
    text: 'Has a breach, incident, or data subject complaint been reported related to this area?',
    rationale: 'Post-incident areas require urgent remediation to prevent recurrence.',
  },
  {
    key: 'third_party_access',
    text: 'Do third parties or external vendors have access to personal data in this area without a formal agreement?',
    // The reference hint named four statutes; the list is dropped so no framework set is hard-coded.
    rationale:
      'Uncontrolled third-party access is an immediate compliance risk under the data-protection frameworks that apply.',
  },
] as const satisfies readonly Question[];

export const IMPORTANCE_QUESTIONS = [
  {
    key: 'sensitive_data',
    text: 'Does this area involve special/sensitive categories of personal data (health, biometric, financial, minors)?',
    rationale:
      'Special categories carry elevated legal obligations under all applicable frameworks.',
  },
  {
    key: 'high_volume',
    text: 'Does this area process data for a large number of individuals (>500 data subjects)?',
    rationale: 'Scale of processing amplifies potential harm and regulatory scrutiny.',
  },
  {
    key: 'cross_border',
    text: 'Does this area involve cross-border data transfers or international data flows?',
    rationale:
      'Cross-border flows require additional safeguards under most data protection frameworks.',
  },
  {
    key: 'core_business',
    text: 'Is this governance area directly linked to a core business process or revenue-generating activity?',
    rationale:
      'Strategic alignment makes remediation a business priority, not just a compliance exercise.',
  },
  {
    key: 'regulatory_obligation',
    text: 'Is there a specific legal or regulatory obligation (e.g., DSAR fulfilment, breach notification) tied to this area?',
    rationale: 'Legal obligations elevate the importance of proper control implementation.',
  },
] as const satisfies readonly Question[];

export type UrgencyKey = (typeof URGENCY_QUESTIONS)[number]['key'];
export type ImportanceKey = (typeof IMPORTANCE_QUESTIONS)[number]['key'];
export type QuestionKey = UrgencyKey | ImportanceKey;

export const QUESTION_KEYS: readonly QuestionKey[] = [
  ...URGENCY_QUESTIONS.map((question) => question.key),
  ...IMPORTANCE_QUESTIONS.map((question) => question.key),
];

/** `true` = Yes, `false` = No, a missing key = NOT ANSWERED (which is never the same as No). */
export type Answers = Partial<Record<QuestionKey, boolean>>;

export const QUADRANTS = ['DO_NOW', 'PLAN', 'DELEGATE', 'ELIMINATE'] as const;
export type Quadrant = (typeof QUADRANTS)[number];

/**
 * Yes to any question of the group makes it true; No to every question of the group makes it false;
 * anything else (no Yes, some unanswered) is unknown (null).
 */
function groupFlag(answers: Answers, keys: readonly QuestionKey[]): boolean | null {
  if (keys.some((key) => answers[key] === true)) return true;
  if (keys.every((key) => answers[key] === false)) return false;
  return null;
}

export interface Derived {
  urgent: boolean | null;
  important: boolean | null;
}

export function derive(answers: Answers): Derived {
  return {
    urgent: groupFlag(
      answers,
      URGENCY_QUESTIONS.map((question) => question.key),
    ),
    important: groupFlag(
      answers,
      IMPORTANCE_QUESTIONS.map((question) => question.key),
    ),
  };
}

export interface Adjustment {
  urgent: boolean | null;
  important: boolean | null;
}

export interface Effective extends Derived {
  quadrant: Quadrant | null;
  /** True when an adjustment decided urgency or importance. */
  adjusted: boolean;
}

/** The quadrant from the saved answers, with an adjustment (if any) taking precedence over a derived flag. */
export function classify(answers: Answers, adjustment: Adjustment | null): Effective {
  const derived = derive(answers);
  const urgent = adjustment?.urgent ?? derived.urgent;
  const important = adjustment?.important ?? derived.important;
  return {
    urgent,
    important,
    quadrant: quadrantOf(urgent, important),
    adjusted: adjustment?.urgent != null || adjustment?.important != null,
  };
}

/** No quadrant until BOTH flags are known: an unanswered questionnaire is not "Eliminate". */
export function quadrantOf(urgent: boolean | null, important: boolean | null): Quadrant | null {
  if (urgent === null || important === null) return null;
  if (urgent) return important ? 'DO_NOW' : 'DELEGATE';
  return important ? 'PLAN' : 'ELIMINATE';
}

export interface QuadrantInfo {
  label: string;
  /** The two flags in capitals, for a heading: "URGENT + IMPORTANT". */
  criteria: string;
  /** One sentence on what the quadrant means. */
  purpose: string;
  /** The quadrant as a full statement: its criteria and what it says about the area. */
  description: string;
  defaultScheduling: string;
  recommendedAction: string;
  suggestedOwner: string;
}

export const QUADRANT_INFO: Readonly<Record<Quadrant, QuadrantInfo>> = {
  DO_NOW: {
    label: 'Do Now',
    criteria: 'Urgent + Important',
    purpose: 'Urgent and important: deal with it straight away.',
    description:
      'URGENT + IMPORTANT: This area poses an immediate and strategically significant compliance risk.',
    defaultScheduling: 'Start immediately',
    recommendedAction:
      'Immediate action required — assign to a senior compliance officer and escalate.',
    suggestedOwner: 'Senior Compliance Officer / DPO',
  },
  PLAN: {
    label: 'Plan',
    criteria: 'Not Urgent + Important',
    purpose: 'Important but not urgent: schedule it before it becomes urgent.',
    description:
      'NOT URGENT + IMPORTANT: Strategically important — schedule dedicated resources and milestones.',
    defaultScheduling: 'Schedule within the planning window',
    recommendedAction: 'Schedule and plan this within your next compliance cycle (30–90 days).',
    suggestedOwner: 'Compliance Officer / Business Unit Head',
  },
  DELEGATE: {
    label: 'Delegate',
    criteria: 'Urgent + Not Important',
    purpose: 'Urgent but not important: hand it to the right owner.',
    description:
      'URGENT + NOT IMPORTANT: Operationally pressing but lower strategic weight — delegate with a deadline.',
    defaultScheduling: 'Assign an owner now',
    recommendedAction:
      'Assign to a responsible team member or operational lead to address promptly.',
    suggestedOwner: 'IT Support / Operations Lead',
  },
  ELIMINATE: {
    label: 'Eliminate',
    criteria: 'Not Urgent + Not Important',
    purpose: 'Neither urgent nor important: review whether it is needed at all.',
    description:
      'NOT URGENT + NOT IMPORTANT: Low priority — review for elimination, automation, or deferral.',
    defaultScheduling: 'Review at the next cycle',
    recommendedAction:
      'Evaluate whether this area adds compliance value. Consider automation or decommissioning.',
    suggestedOwner: 'Intern / Junior Analyst',
  },
};

/** Reference default for the Plan quadrant, in days (an organisation can change it). */
export const DEFAULT_PLAN_WINDOW = { minDays: 30, maxDays: 90 } as const;

/** Answers from untrusted JSON: only known keys with boolean values survive. */
export function cleanAnswers(raw: unknown): Answers {
  const result: Answers = {};
  if (typeof raw !== 'object' || raw === null) return result;
  for (const key of QUESTION_KEYS) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === 'boolean') result[key] = value;
  }
  return result;
}
