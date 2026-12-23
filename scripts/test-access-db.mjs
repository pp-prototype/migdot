import { URL } from 'node:url'
import console from 'node:console'
import process from 'node:process'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

// Ephemeral PostgreSQL engine. No network, credentials or existing databases.
const db = await PGlite.create()
try {
  for (const name of ['../supabase/tests/bootstrap.sql', '../supabase/migrations/202611170001_common_auth_access.sql', '../supabase/tests/access.sql', '../supabase/migrations/202611170002_executioner_workspace.sql', '../supabase/tests/execution.sql', '../supabase/migrations/202611180001_learning_records.sql', '../supabase/migrations/202611180002_learning_topic_thumbnails.sql', '../supabase/migrations/202611180003_learning_note_photos.sql', '../supabase/migrations/202611270001_learning_note_registration.sql', '../supabase/tests/learning.sql', '../supabase/migrations/202611220003_execution_push.sql', '../supabase/tests/execution-push.sql', '../supabase/migrations/202612030001_exp_essay_workspaces.sql', '../supabase/tests/exp-essay.sql', '../supabase/migrations/202612040001_rec_obs.sql', '../supabase/migrations/202612040002_rec_obs_styles.sql', '../supabase/migrations/202612040003_rec_obs_more_styles.sql', '../supabase/tests/rec-obs.sql', '../supabase/migrations/202612050001_goal_keeper.sql', '../supabase/tests/goal-keeper.sql', '../supabase/migrations/202612070001_galpi.sql', '../supabase/migrations/202612070002_galpi_photos.sql', '../supabase/tests/galpi.sql', '../supabase/migrations/202612080001_galpi_courses.sql', '../supabase/tests/galpi-courses.sql', '../supabase/tests/storage-stub.sql', '../supabase/migrations/202612080002_galpi_review_photos.sql', '../supabase/tests/galpi-photos.sql', '../supabase/migrations/202612080003_galpi_swim.sql', '../supabase/tests/galpi-swim.sql', '../supabase/migrations/202612080004_galpi_visit_companions.sql', '../supabase/tests/galpi-companions.sql', '../supabase/migrations/202612080005_galpi_shares.sql', '../supabase/tests/galpi-shares.sql', '../supabase/migrations/202612080006_galpi_review_save.sql', '../supabase/tests/galpi-review-upsert.sql', '../supabase/migrations/202612030002_wear_and_out_access.sql', '../supabase/migrations/202612130001_wear_and_out_wardrobes.sql', '../supabase/tests/wear-and-out.sql', '../supabase/migrations/202612160001_hangjeok.sql', '../supabase/tests/hangjeok.sql', '../supabase/migrations/202612160002_hangjeok_photos.sql', '../supabase/tests/hangjeok-photos.sql', '../supabase/migrations/202612220002_app_access_requests.sql', '../supabase/tests/access-requests.sql', '../supabase/tests/activity-seed.sql', '../supabase/migrations/202612220003_app_activity_days.sql', '../supabase/tests/activity-days.sql']) {
    const sql = (await readFile(new URL(name, import.meta.url), 'utf8')).replace(/^\\.*$/gm, '')
    await db.exec(sql)
  }
  console.log('PASS: auth access + executioner ownership, commands, stale-write rejection, day close/reopen, routines, immutable plans/events, revocation + personal learning records + scheduled push and subscription isolation + personal exp=essay workspaces + REC-OBS overlays, styles and device keys + personal goal keeper workspaces + shared galpi spaces, courses and review photos + personal Wear & Out wardrobes and photo folders + personal 항적 health logbooks and photo folders + module access requests + daily dots activity')
} catch (error) {
  console.error('FAIL:', error.code, error.message, error.where ?? '')
  process.exitCode = 1
} finally { await db.close() }
