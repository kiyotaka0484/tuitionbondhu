-- TuitionBondhu database seed reference
--
-- The complete demonstration dataset is maintained in prisma/seed.ts.
-- It creates related tenants, users, profiles, tuition circulars,
-- applications, placements, notifications, and audit records.
--
-- To load the complete demo dataset into a LOCAL development database:
--   1. Configure ALLOW_DEMO_SEED=true in your local environment.
--   2. Run: npm run db:seed
--
-- Safety:
--   - Do not run the demonstration seed against production.
--   - Do not store plaintext passwords or production credentials here.
--   - Demo accounts and records are for local evaluation only.
--
-- This SQL file intentionally does not insert partial or fabricated
-- records. Use prisma/seed.ts for schema-aware, relational seed data.

BEGIN;

SELECT
    'TuitionBondhu seed instructions: use npm run db:seed to load the complete demo dataset.'
    AS seed_instructions;

COMMIT;
