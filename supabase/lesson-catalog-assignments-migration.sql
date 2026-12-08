-- Expand the assignment allowlist to match the published lesson catalog.
-- Run in the project's Supabase SQL Editor. Existing assignments and RLS are unchanged.
BEGIN;
ALTER TABLE public.webilang_lesson_assignments
  DROP CONSTRAINT IF EXISTS webilang_lesson_assignments_lesson_id_check;
ALTER TABLE public.webilang_lesson_assignments
  ADD CONSTRAINT webilang_lesson_assignments_lesson_id_check
  CHECK (lesson_id IN (
    'video-games-a2',
    'gender-roles-b2',
    'ai-c1',
    'art-lab-a2b1',
    'russian-a1',
    'happiness-c1',
    'jobs-money-a2',
    'russian-transportation-a1a2'
  ));
COMMIT;
