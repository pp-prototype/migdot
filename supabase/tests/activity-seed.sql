\set ON_ERROR_STOP on
-- Records that exist before the daily-dots migration, for its backfill.
select set_config('request.jwt.claim.sub','',false);
insert into auth.users(id, email) values ('66666666-6666-4666-8666-666666666666','dots@example.invalid');
insert into public.execution_days(owner_id, day) values
 ('66666666-6666-4666-8666-666666666666','2026-12-01'), ('66666666-6666-4666-8666-666666666666','2026-12-02');
-- 16:00 UTC is already the next day in Korea.
insert into public.learning_topics(id, owner_id, name, created_at) values
 ('66666666-0000-4000-8000-000000000001','66666666-6666-4666-8666-666666666666','Seed topic','2026-12-02T16:00:00Z');
