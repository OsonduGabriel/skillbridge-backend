-- Adds three opportunity types and the eligibility column.
-- Safe to run more than once. Run BEFORE deploying the matching backend code.
--
-- Run the three ALTER TYPE lines first, on their own (select them and run),
-- then run the ALTER TABLE line. Values added to an ENUM cannot be removed.
ALTER TYPE "enum_opportunities_type" ADD VALUE IF NOT EXISTS 'apprenticeship';
ALTER TYPE "enum_opportunities_type" ADD VALUE IF NOT EXISTS 'volunteer';
ALTER TYPE "enum_opportunities_type" ADD VALUE IF NOT EXISTS 'project';

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS "eligibility" VARCHAR(20);

-- Check the enum name first if the first line fails:
--   SELECT typname FROM pg_type WHERE typname LIKE '%opportunities%type%';
-- Rollback (column only):
-- ALTER TABLE opportunities DROP COLUMN IF EXISTS "eligibility";
