// Demo RECORDS for the seeded test company (called by seed-dev.mjs, inside its transaction): one approved
// assessment over the six governance areas, the Eisenhower answers for some of its items, RoPA activities
// across the business units (one overdue, one due soon, one never reviewed), risks spread over the 5 x 5
// grid, three data subject requests and one breach. It exists so the Executive Dashboard has something to
// draw; every row is invented and says so ("demo" in the text).
//
// What it deliberately does NOT do:
//   - no deadline policy: the software ships no statutory number, so the requests and the breach carry no
//     due date and the dashboard shows them as "not configured", exactly as a real organisation would see
//     until someone states its own windows;
//   - no framework requirements or mappings (those need a verified content pack, `frameworks:load`);
//   - no derived value is invented: scores, gaps and bands are computed below with the same arithmetic the
//     services use, because the database CHECKs refuse a row whose numbers disagree.
//
// Safe to run again: the assessment is created once (an approved assessment cannot be edited), everything
// else is keyed by a fixed id and left alone, except the RoPA review dates, which are re-based on today so
// "overdue" stays overdue.

/** Reference bands (src/domain/scoring/methodologies.ts): exposure_v1 for items, risk_matrix_v1 for risks. */
const EXPOSURE_BANDS = [
  { key: 'LOW', label: 'Low', min: 1, max: 25 },
  { key: 'MEDIUM', label: 'Medium', min: 26, max: 60 },
  { key: 'HIGH', label: 'High', min: 61, max: 90 },
  { key: 'CRITICAL', label: 'Critical', min: 91, max: 125 },
];
const exposureLevel = (score) =>
  EXPOSURE_BANDS.find((band) => score >= band.min && score <= band.max).key;
const matrixLevel = (score) =>
  score <= 5 ? 'LOW' : score <= 11 ? 'MEDIUM' : score <= 19 ? 'HIGH' : 'CRITICAL';

/** A calendar day `offset` days from today in the demo company's zone (offsets are literals in this file). */
const on = (offset) => `(timezone('Africa/Harare', now())::date + ${String(Math.trunc(offset))})`;

// governance areas 500-505 and business units 400-405 come from seed-dev.mjs; memberships are 110 + n
const ITEMS = [
  // n, area, unit (null = the whole organisation), framework, current, target, sensitivity, severity, likelihood, urgent?, important?
  [610, 500, null, 'GDPR', 3, 4, 3, 3, 3, false, true],
  [611, 501, 401, 'GDPR', 2, 4, 5, 4, 3, null, null],
  [612, 502, 402, 'CDPA', 2, 4, 4, 5, 4, true, true],
  [613, 503, 402, 'CDPA', 3, 5, 4, 4, 3, false, true],
  [614, 504, 400, 'GDPR', 4, 4, 4, 3, 2, null, null],
  [615, 505, 400, 'CDPA', 1, 3, 4, 4, 5, true, false],
  [616, 503, 401, 'GDPR', 3, 4, 5, 4, 4, null, null],
  [617, 500, 403, 'CDPA', 4, 4, 2, 2, 2, false, false],
];

/** The ten Eisenhower answers behind a quadrant: urgent = any urgency "yes", important = any importance "yes". */
function answersFor(urgent, important) {
  return {
    manual_handling: false,
    no_controls: false,
    regulator_deadline: urgent,
    active_breach: false,
    third_party_access: false,
    sensitive_data: false,
    high_volume: false,
    cross_border: false,
    core_business: false,
    regulatory_obligation: important,
  };
}

const RISKS = [
  // n, title, category, area, unit, status, inherent L, S, residual L, S, review-by offset (days)
  [
    700,
    'Unencrypted laptops hold HR files (demo)',
    'CYBERSECURITY',
    503,
    401,
    'OPEN',
    4,
    5,
    3,
    5,
    30,
  ],
  [
    701,
    'Payroll data is shared by email (demo)',
    'DATA_PRIVACY',
    505,
    405,
    'IN_TREATMENT',
    5,
    4,
    3,
    4,
    14,
  ],
  [702, 'No tested breach response plan (demo)', 'REGULATORY', 502, 402, 'OPEN', 4, 4, 4, 4, -5],
  [
    703,
    'A supplier has no processing agreement (demo)',
    'THIRD_PARTY',
    505,
    400,
    'OPEN',
    3,
    4,
    3,
    4,
    60,
  ],
  [
    704,
    'Consent records are incomplete (demo)',
    'REGULATORY',
    500,
    403,
    'IN_TREATMENT',
    3,
    3,
    2,
    3,
    45,
  ],
  [
    705,
    'Retention is not enforced on old files (demo)',
    'DATA_PRIVACY',
    504,
    400,
    'OPEN',
    4,
    3,
    4,
    3,
    90,
  ],
  [
    706,
    'The visitor log is left at reception (demo)',
    'PHYSICAL',
    503,
    403,
    'OPEN',
    2,
    2,
    2,
    2,
    120,
  ],
  [
    707,
    'The privacy notice is out of date (demo)',
    'REGULATORY',
    500,
    null,
    'OPEN',
    3,
    2,
    2,
    2,
    20,
  ],
  [
    708,
    'An admin account is shared on the HR system (demo)',
    'CYBERSECURITY',
    503,
    401,
    'OPEN',
    5,
    5,
    4,
    5,
    7,
  ],
  [709, 'A leak would damage trust (demo)', 'REPUTATIONAL', null, null, 'OPEN', 2, 5, 2, 4, 180],
  [710, 'Old backup tapes (demo, closed)', 'OPERATIONAL', 503, 402, 'CLOSED', 3, 3, 1, 3, null],
];

const ACTIVITIES = [
  // n, name, unit, status, last review offset, next review offset, interval days
  [800, 'Payroll processing (demo)', 405, 'ACTIVE', -200, -20, 180],
  [801, 'Recruitment and onboarding (demo)', 401, 'ACTIVE', -30, 150, 180],
  [802, 'Customer billing (demo)', 400, 'ACTIVE', -170, 10, 180],
  [803, 'Staff system access logs (demo)', 402, 'ACTIVE', null, null, null],
  [804, 'Visitor register (demo)', 403, 'ACTIVE', -10, 170, 180],
  [805, 'CCTV at the depot (demo, draft)', 403, 'DRAFT', null, null, null],
];

/**
 * @param client a connected pg client inside the caller's transaction
 * @param context { id: (n) => uuid, organisationId } as seed-dev.mjs builds them
 */
export async function seedDemoRecords(client, { id, organisationId }) {
  const manager = id(12);
  const managerMembership = id(112);

  // ---- one approved assessment (an approved one cannot be edited, so it is created once)
  const assessmentId = id(600);
  const existing = await client.query('SELECT 1 FROM assessments WHERE id = $1', [assessmentId]);
  if (existing.rowCount === 0) {
    // items are inserted while the assessment is a DRAFT (the database refuses them afterwards), then it is
    // submitted and approved with the attribution the CHECK requires
    await client.query(
      `INSERT INTO assessments (id, organisation_id, title, description, status, methodology_id, methodology_version,
                                exposure_bands, created_by_user_id, updated_at)
       VALUES ($1, $2, 'Demo governance assessment', 'Invented ratings so the dashboard has data to show.', 'DRAFT',
               'exposure_v1', 1, $3::jsonb, $4, now())`,
      [assessmentId, organisationId, JSON.stringify(EXPOSURE_BANDS), id(10)],
    );
    for (const [
      n,
      area,
      unit,
      framework,
      current,
      target,
      sens,
      sev,
      lik,
      urgent,
      important,
    ] of ITEMS) {
      const itemId = id(n);
      await client.query(
        `INSERT INTO assessment_items (id, organisation_id, assessment_id, governance_area_id, business_unit_id,
                                       framework_id, current_maturity, target_maturity, sensitivity, severity,
                                       likelihood, gap, exposure, risk_level, owner_membership_id, updated_at)
         VALUES ($1, $2, $3, $4::uuid, $5::uuid, (SELECT f.id FROM frameworks f WHERE f.code = $6),
                 $7::int, $8::int, $9::int, $10::int, $11::int, $12::int, $13::int, $14::"RiskLevel", $15::uuid, now())`,
        [
          itemId,
          organisationId,
          assessmentId,
          id(area),
          unit === null ? null : id(unit),
          framework,
          current,
          target,
          sens,
          sev,
          lik,
          Math.max(0, target - current),
          sens * sev * lik,
          exposureLevel(sens * sev * lik),
          managerMembership,
        ],
      );
      if (urgent !== null) {
        await client.query(
          `INSERT INTO item_priorities (id, organisation_id, assessment_item_id, answers, ruleset_version, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, 1, now())
           ON CONFLICT (organisation_id, assessment_item_id) DO NOTHING`,
          [id(n + 300), organisationId, itemId, JSON.stringify(answersFor(urgent, important))],
        );
      }
    }
    await client.query(
      `UPDATE assessments
         SET status = 'APPROVED', submitted_at = now(), submitted_by_user_id = $2,
             approved_at = now(), approved_by_user_id = $3, review_comment = 'Approved (demo data).', updated_at = now()
       WHERE id = $1`,
      [assessmentId, manager, id(10)],
    );
  }

  // ---- risks spread over the grid (score and band are derived exactly as the service derives them)
  for (const [n, title, category, area, unit, status, il, is, rl, rs, reviewBy] of RISKS) {
    await client.query(
      `INSERT INTO risks (id, organisation_id, title, category, governance_area_id, business_unit_id, status,
                          owner_membership_id, inherent_likelihood, inherent_severity, inherent_score, inherent_level,
                          residual_likelihood, residual_severity, residual_score, residual_level,
                          review_by_date, identified_on, created_by_user_id, updated_at)
       VALUES ($1, $2, $3, $4::"RiskCategory", $5::uuid, $6::uuid, $7::"RiskStatus", $8::uuid,
               $9::int, $10::int, $11::int, $12::"RiskLevel", $13::int, $14::int, $15::int, $16::"RiskLevel",
               ${reviewBy === null ? 'NULL' : on(reviewBy)}, ${on(-60)}, $17, now())
       ON CONFLICT (id) DO NOTHING`,
      [
        id(n),
        organisationId,
        title,
        category,
        area === null ? null : id(area),
        unit === null ? null : id(unit),
        status,
        managerMembership,
        il,
        is,
        il * is,
        matrixLevel(il * is),
        rl,
        rs,
        rl * rs,
        matrixLevel(rl * rs),
        id(10),
      ],
    );
  }

  // ---- RoPA activities over the business units; the review dates are re-based on today every run
  for (const [n, name, unit, status, last, next, interval] of ACTIVITIES) {
    await client.query(
      `INSERT INTO ropa_activities (id, organisation_id, name, business_unit_id, purpose, data_subjects, status,
                                    owner_membership_id, review_interval_days, last_review_date, next_review_date, updated_at)
       VALUES ($1, $2, $3, $4::uuid, 'Invented for the demo company.', 'Employees and customers (demo)',
               $5::"RopaActivityStatus", $6::uuid, $7::int,
               ${last === null ? 'NULL' : on(last)}, ${next === null ? 'NULL' : on(next)}, now())
       ON CONFLICT (id) DO UPDATE
         SET last_review_date = EXCLUDED.last_review_date, next_review_date = EXCLUDED.next_review_date, updated_at = now()`,
      [id(n), organisationId, name, id(unit), status, managerMembership, interval],
    );
  }

  // ---- three data subject requests: no policy, so no due date and no deadline state (see the header)
  const requests = [
    [900, 'ACCESS', 'RECEIVED', -5, false, null],
    [901, 'ERASURE', 'IN_PROGRESS', -12, true, null],
    [902, 'ACCESS', 'COMPLETED', -40, true, -30],
  ];
  for (const [n, type, status, received, verified, completed] of requests) {
    await client.query(
      `INSERT INTO dsar_requests (id, organisation_id, request_type, summary, subject_name, subject_email, received_on,
                                  status, owner_membership_id, identity_state, identity_verified_on,
                                  identity_verified_by_user_id, closure_note, completed_on, completed_by_user_id,
                                  created_by_user_id, updated_at)
       VALUES ($1, $2, $3::"DsarRequestType", 'An invented request for the demo company.', $4, $5, ${on(received)},
               $6::"DsarStatus", $7::uuid, $8::"DsarIdentityState", ${verified ? on(received + 2) : 'NULL'},
               $9::uuid, $10, ${completed === null ? 'NULL' : on(completed)}, $11::uuid, $12, now())
       ON CONFLICT (id) DO NOTHING`,
      [
        id(n),
        organisationId,
        type,
        `Demo Requester ${String(n - 899)}`,
        `requester${String(n - 899)}@demo.example.test`,
        status,
        managerMembership,
        verified ? 'VERIFIED' : 'NOT_STARTED',
        verified ? manager : null,
        completed === null ? null : 'Records provided to the requester (demo).',
        completed === null ? null : manager,
        id(10),
      ],
    );
  }

  // ---- one breach under investigation (no notification decision yet, so it stays UNDECIDED)
  await client.query(
    `INSERT INTO breaches (id, organisation_id, title, description, status, detected_on, affected_data,
                           affected_subject_count, severity, business_unit_id, owner_membership_id,
                           created_by_user_id, updated_at)
     VALUES ($1, $2, 'Misdirected email with a payroll attachment (demo)', 'An invented incident for the demo company.',
             'INVESTIGATING', ${on(-3)}, 'Names and salaries (demo)', 12, 'HIGH', $3::uuid, $4::uuid, $5, now())
     ON CONFLICT (id) DO NOTHING`,
    [id(950), organisationId, id(400), managerMembership, id(10)],
  );
}
