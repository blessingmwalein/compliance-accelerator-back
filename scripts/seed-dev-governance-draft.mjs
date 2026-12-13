// The Governance Assessment page of the DEMO company, as the owner's reference screenshots show it (called by
// seed-dev.mjs after the mapping rows, inside its transaction): one DRAFT cycle holding three governance areas
// whose ratings give the numbers on those screens, so the page, its charts and the Generate Remediation Tasks
// dialog can be compared with the reference side by side.
//
//   Data Classification              CDPA  5/5  4x4x5 = 80  High      answers: all No          -> Eliminate
//   Encryption for Sensitive Fields  CDPA  4/5  4x4x3 = 48  Medium    urgent + important Yes   -> Do Now
//   Breach notification              CDPA  4/5  4x5x5 = 100 Critical  urgent + important Yes   -> Do Now, has a task
//
// The Priority Matrix reference reads 2 Do Now / 0 Plan / 0 Delegate / 1 Eliminate over these three rows, and
// the Remediation Tasks reference lists one task for each of the two gaps (both "Task already exists" in the
// Generate dialog), so both tasks are seeded below.
//
// Averages over the three read 4.3/5 maturity, 76 exposure, 2 high/critical and a 0.7 gap, which is what the
// reference's chart view shows. The first two alone read 4.5/5, 64, 1 and 0.5 (the reference's table view).
//
// It is a DRAFT on purpose: a draft can be edited, so the owner can walk the Add Assessment stepper, the edit
// pencil and the trash icon against it. The approved cycle `id(600)` made by seed-dev-records.mjs is untouched.
// Derived values (gap, exposure, band) are computed here with the arithmetic the services use, because the
// database CHECK refuses a row whose numbers disagree. Every row is invented and says so.
//
// Safe to run again: the cycle is created once; an existing row is left alone, so edits made in the app survive.

const EXPOSURE_BANDS = [
  { key: 'LOW', label: 'Low', min: 1, max: 25 },
  { key: 'MEDIUM', label: 'Medium', min: 26, max: 60 },
  { key: 'HIGH', label: 'High', min: 61, max: 90 },
  { key: 'CRITICAL', label: 'Critical', min: 91, max: 125 },
];
const exposureLevel = (score) =>
  EXPOSURE_BANDS.find((band) => score >= band.min && score <= band.max).key;

/** A calendar day `offset` days from today in the demo company's zone (offsets are literals in this file). */
const on = (offset) => `(timezone('Africa/Harare', now())::date + ${String(Math.trunc(offset))})`;

// governance areas: 480 (Encryption) and 482 (Data Classification) come from seed-dev-mapping-sheets.mjs,
// 502 is the demo area "Breach notification" from seed-dev.mjs
const ITEMS = [
  // n, area, framework, current, target, sensitivity, severity, likelihood, answers
  [630, 482, 'CDPA', 5, 5, 4, 4, 5, { none: true }],
  [631, 480, 'CDPA', 4, 5, 4, 4, 3, { urgent: 'manual_handling', important: 'sensitive_data' }],
  [
    632,
    502,
    'CDPA',
    4,
    5,
    4,
    5,
    5,
    { urgent: 'regulator_deadline', important: 'regulatory_obligation' },
  ],
];

// n, item, title, description, priority, assignee membership, due in N days
const TASKS = [
  [
    640,
    632,
    'Remediate: Breach Notification',
    'Improve maturity from level 4 to 5 (gap: 1) for the "Breach Notification" governance area under CDPA. Current risk exposure: 100 (Critical).',
    'CRITICAL',
    112,
    14,
  ],
  [
    641,
    631,
    'Remediate: Encryption for Sensitive Fields',
    'Improve maturity from level 4 to 5 (gap: 1) for the "Encryption for Sensitive Fields" governance area under CDPA. Current risk exposure: 48 (Medium).',
    'MEDIUM',
    111,
    22,
  ],
];

const QUESTION_KEYS = [
  'manual_handling',
  'no_controls',
  'regulator_deadline',
  'active_breach',
  'third_party_access',
  'sensitive_data',
  'high_volume',
  'cross_border',
  'core_business',
  'regulatory_obligation',
];

/** All ten answers, explicit: a ticked box is true and an unticked one false, as the stepper saves them. */
function answersFor({ urgent, important }) {
  return Object.fromEntries(QUESTION_KEYS.map((key) => [key, key === urgent || key === important]));
}

/**
 * @param client a connected pg client inside the caller's transaction
 * @param context { id: (n) => uuid, organisationId } as seed-dev.mjs builds them
 */
export async function seedGovernanceDraft(client, { id, organisationId }) {
  const owner = id(112);
  const assessmentId = id(620);

  const existing = await client.query('SELECT 1 FROM assessments WHERE id = $1', [assessmentId]);
  if (existing.rowCount === 0) {
    await client.query(
      `INSERT INTO assessments (id, organisation_id, title, description, status, methodology_id, methodology_version,
                                exposure_bands, created_by_user_id, updated_at)
       VALUES ($1, $2, 'Governance assessment (demo draft)',
               'Invented ratings so the Governance Assessment page has rows to show.', 'DRAFT',
               'exposure_v1', 1, $3::jsonb, $4, now())`,
      [assessmentId, organisationId, JSON.stringify(EXPOSURE_BANDS), id(10)],
    );
  }

  for (const [n, area, framework, current, target, sens, sev, lik, answers] of ITEMS) {
    const itemId = id(n);
    const exposure = sens * sev * lik;
    // an item of a cycle that has left DRAFT cannot be written, so a re-run after a submit simply skips them
    const draft = await client.query(
      "SELECT 1 FROM assessments WHERE id = $1 AND status = 'DRAFT'",
      [assessmentId],
    );
    if (draft.rowCount === 0) break;
    await client.query(
      `INSERT INTO assessment_items (id, organisation_id, assessment_id, governance_area_id, business_unit_id,
                                     framework_id, current_maturity, target_maturity, sensitivity, severity,
                                     likelihood, gap, exposure, risk_level, rationale, owner_membership_id,
                                     last_review_date, next_review_date, updated_at)
       VALUES ($1, $2, $3, $4::uuid, NULL, (SELECT f.id FROM frameworks f WHERE f.code = $5),
               $6::int, $7::int, $8::int, $9::int, $10::int, $11::int, $12::int, $13::"RiskLevel",
               'Invented for the demo company.', $14::uuid, ${on(0)}, ${on(180)}, now())
       ON CONFLICT (id) DO NOTHING`,
      [
        itemId,
        organisationId,
        assessmentId,
        id(area),
        framework,
        current,
        target,
        sens,
        sev,
        lik,
        Math.max(0, target - current),
        exposure,
        exposureLevel(exposure),
        owner,
      ],
    );
    await client.query(
      `INSERT INTO item_priorities (id, organisation_id, assessment_item_id, answers, ruleset_version, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, 1, now())
       ON CONFLICT (organisation_id, assessment_item_id) DO NOTHING`,
      [
        id(n + 300),
        organisationId,
        itemId,
        JSON.stringify(answersFor(answers.none ? {} : answers)),
      ],
    );
  }

  // the two gaps already have a task, as the Remediation Tasks reference shows, so the Generate dialog says
  // "Task already exists" on both. Wording is the reference's; the people are the demo company's own members.
  for (const [n, itemN, title, text, priority, assignee, dueOffset] of TASKS) {
    await client.query(
      `INSERT INTO remediation_tasks (id, organisation_id, assessment_item_id, governance_area_id, framework_id,
                                      title, description, priority, status, assignee_membership_id, due_date,
                                      auto_generated, snapshot_current_maturity, snapshot_target_maturity,
                                      snapshot_gap, snapshot_risk_level, created_by_user_id, updated_at)
       SELECT $1, $2, i.id, i.governance_area_id, i.framework_id, $6, $7, $8::"TaskPriority",
              'OPEN'::"TaskStatus", $4::uuid, ${on(dueOffset)},
              true, i.current_maturity, i.target_maturity, i.gap, i.risk_level, $5, now()
         FROM assessment_items i
        WHERE i.id = $3
          AND NOT EXISTS (SELECT 1 FROM remediation_tasks t
                           WHERE t.assessment_item_id = i.id
                             AND t.status IN ('OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED'))
       ON CONFLICT (id) DO NOTHING`,
      [id(n), organisationId, id(itemN), id(assignee), id(10), title, text, priority],
    );
  }
}
