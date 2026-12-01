-- Adds the eligibility column to opportunities. Safe to run more than once.
-- Run BEFORE deploying the backend code that reads it.
--
-- The "type" column needs no change: on the SkillBridge Supabase database it
-- is plain text (no enum type, and the only constraint on the table is the
-- primary key), so the new types apprenticeship, volunteer and project can be
-- saved as they are.
ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS "eligibility" VARCHAR(20);

-- Rollback:
-- ALTER TABLE opportunities DROP COLUMN IF EXISTS "eligibility";
