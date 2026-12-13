// Fills the DEMO company's Compliance Mapping table with the sample product's own rows, so the screen can be
// compared with the sample side by side (called by seed-dev.mjs, inside its transaction).
//
// What this text is, and is not:
//   - It is copied verbatim from the sample product (`smaple/src/pages/ComplianceMapping.jsx`, its
//     `defaultMappings`). Nobody has compared it with the laws and standards it cites, so it is NOT verified
//     content and must not be read as a statement of what any law requires.
//   - It is written as the demo organisation's OWN reference text (governance_areas.category and one
//     area_framework_notes cell per framework), which is exactly what a person typing into Add Mapping would
//     store. It is not a content pack, creates no verified link (organisation_mappings) and is never offered
//     to another organisation: "Load Default Mappings" still loads only verified packs.
//   - The sample's "Refresh BDPA References" button, which overwrote a column from a hard-coded constant, is
//     not reproduced; here the column is filled once and then belongs to whoever edits it.
//
// Safe to run again: an existing area or cell is left exactly as it is, so edits made in the app survive.

/** The sample's columns, mapped to the catalogue's codes (the catalogue is seeded by a migration). */
const COLUMNS = [
  ['cdpa', 'CDPA'],
  ['popia', 'POPIA'],
  ['gdpr', 'GDPR'],
  ['iso27701', 'ISO 27701'],
  ['bdpa', 'BDPA'],
  ['nist', 'NIST CSF'],
];

// Ids ascend in the order the sample's screenshot lists the rows (the matrix is ordered by id), and all sit below
// the demo areas 500-505 so these rows come first. "Breach Notification" already exists as the demo area 502
// ("Breach notification": an organisation cannot have two active areas whose names differ only in case), so
// that row's text goes onto it instead.
const ROWS = [
  {
    n: 480,
    area: 'Encryption for Sensitive Fields',
    category: 'Encryption',
    cdpa: 'Sec. 25 – Extra safeguards for sensitive data',
    popia: 'Sec. 26 – Special categories',
    gdpr: 'Art. 32 – Encryption & pseudonymization',
    iso27701: 'Clause 7.4.8 – Cryptographic controls',
    bdpa: 'Sec. 22(2)(a) – Encryption as a required technical measure for sensitive personal data; Sec. 19(1) – Special categories require heightened protection including pseudonymisation and encryption; Sec. 22(3) – Risk-proportionate security controls',
    nist: 'PR.DS-1 (Protect → Data-at-rest encryption)',
  },
  {
    n: 481,
    area: 'Logging & Audit Trail Retention',
    category: 'Logging & Audit',
    cdpa: 'Sec. 19 – Organizational measures',
    popia: 'Sec. 19 – Safeguards',
    gdpr: 'Art. 30 – Records processing & accountability',
    iso27701: 'Clause 7.5.1 – Logging',
    bdpa: 'Sec. 22(2)(c) – Organisational measures including logging and monitoring; Sec. 26(1) – Records of processing activities must be maintained; Sec. 26(2) – Records must include purposes, categories of data subjects, recipients, and retention periods',
    nist: 'DE.AE-3 (Detect → Audit logging)',
  },
  {
    n: 482,
    area: 'Data Classification',
    category: 'Data Classification',
    cdpa: 'Sec. 25 – Sensitive data categories',
    popia: 'Sec. 26 – Special personal information',
    gdpr: 'Art. 9 – Special categories of data',
    iso27701: 'Clause 7.2 – Information classification',
    bdpa: 'Sec. 19(1) – Special categories of personal data (health, race, ethnicity, religion, sexual orientation, biometric/genetic data); Sec. 19(2) – Prohibition on processing special categories without explicit consent or legal basis; Sec. 19(3) – Conditions for lawful processing of special categories',
    nist: 'ID.AM-3 (Identify → Asset management)',
  },
  {
    n: 483,
    area: 'Endpoint DLP Enforcement',
    category: 'Security Measures',
    cdpa: 'Sec. 19 – Security Measures',
    popia: 'Sec. 19 – Safeguards',
    gdpr: 'Art. 32 – Security measures',
    iso27701: 'Clause 7.5 – Technical controls',
    bdpa: 'Sec. 22(1) – Appropriate technical and organisational security measures; Sec. 22(2)(b) – Measures to prevent unauthorised disclosure or access; Sec. 22(3) – Measures proportionate to risk',
    nist: 'PR.PT (Protect → Protective technology)',
  },
  {
    n: 484,
    area: 'Obsolete Data Cleanup',
    category: 'Data Retention',
    cdpa: 'Sec. 12 – Data Minimization & Retention',
    popia: 'Sec. 10 – Information Quality',
    gdpr: 'Art. 5(1)(c-e) – Minimization & storage limitation',
    iso27701: 'Clause 7.4.9 – Records retention',
    bdpa: 'Sec. 15(1) – Retention limitation principle; Sec. 15(2) – Personal data must be deleted or anonymised once the purpose of collection is fulfilled; Sec. 15(3) – Retention schedules required',
    nist: 'PR.DS-5 (Protect → Data retention)',
  },
  {
    n: 485,
    area: 'Data Subject Rights Fulfillment',
    category: 'Data Subject Rights',
    cdpa: 'Sec. 23-25 – Rights of access, rectification, erasure',
    popia: 'Ch. 3 – Rights of data subjects',
    gdpr: 'Art. 15-20 – Rights of data subjects',
    iso27701: 'Clause 7.3.3 – Data subject rights',
    bdpa: 'Sec. 28 – Right of access; Sec. 29 – Right to rectification; Sec. 30 – Right to erasure; Sec. 31 – Right to restriction of processing; Sec. 32 – Right to data portability; Sec. 33 – Right to object',
    nist: 'ID.GV-3 (Identify Governance)',
  },
  {
    n: 502,
    existing: true,
    area: 'Breach Notification',
    category: 'Breach Notification',
    cdpa: 'Sec. 22 – Notify authority & subjects',
    popia: 'Sec. 22 – Notification of security compromises',
    gdpr: 'Art. 33 & 34 – Breach notification',
    iso27701: 'Clause 6.13 – Incident Response',
    bdpa: 'Sec. 24(1) – Notification to Commissioner within 48 hours; Sec. 24(2) – Notification to data subjects without undue delay; Sec. 24(3) – Content of breach notification',
    nist: 'DE.CM & RS.CO (Detect & Respond)',
  },
  {
    n: 486,
    area: 'File Access Control',
    category: 'Access Control',
    cdpa: 'Sec. 19 – Security Measures',
    popia: 'Sec. 19 – Safeguards',
    gdpr: 'Art. 32 – Security of Processing',
    iso27701: 'Clause 7.4 – Access Control',
    bdpa: 'Sec. 22(1) – Security measures; Sec. 22(2)(a) – Access controls to prevent unauthorised access to personal data',
    nist: 'PR.AC (Protect → Access Control)',
  },
];

/**
 * @param client a connected pg client inside the caller's transaction
 * @param context { id: (n) => uuid, organisationId } as seed-dev.mjs builds them
 */
export async function seedMappingSheets(client, { id, organisationId }) {
  for (const [index, row] of ROWS.entries()) {
    if (row.existing) {
      // a category the person has already set is theirs: only an empty one is filled
      await client.query(
        `UPDATE governance_areas SET category = COALESCE(category, $3), updated_at = now()
         WHERE id = $1 AND organisation_id = $2`,
        [id(row.n), organisationId, row.category],
      );
    } else {
      await client.query(
        `INSERT INTO governance_areas (id, organisation_id, name, category, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (id) DO NOTHING`,
        [id(row.n), organisationId, row.area, row.category],
      );
    }
    for (const [position, [column, code]] of COLUMNS.entries()) {
      await client.query(
        `INSERT INTO area_framework_notes (id, organisation_id, area_id, framework_id, note, updated_at)
         SELECT $1::uuid, $2::uuid, $3::uuid, f.id, $5, now() FROM frameworks f WHERE f.code = $4
         ON CONFLICT (organisation_id, area_id, framework_id) DO NOTHING`,
        [id(1000 + index * 10 + position), organisationId, id(row.n), code, row[column]],
      );
    }
  }
}
