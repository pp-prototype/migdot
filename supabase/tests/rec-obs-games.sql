-- Per-game boards: the backfill copies the board on air, and each account sees only its own games.
do $$ begin
  assert (select count(*) from public.rec_obs_games where owner_id='11111111-1111-4111-8111-111111111111' and game='owner game')=1,
    'the board on air must be copied as the first game';
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',false);
do $$ declare modified int; begin
  assert (select count(*) from public.rec_obs_games where owner_id<>'99999999-9999-4999-8999-999999999999')=0, 'another account can read owner games';
  insert into public.rec_obs_games(game,run,next_note) values ('포켓몬','12','보스 전 레벨 확인');
  update public.rec_obs_games set run='99' where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner games';
  begin
    insert into public.rec_obs_games(game) values ('   ');
    raise exception 'blank game name unexpectedly saved';
  exception when check_violation then null; end;
  update public.rec_obs_games set milestones='[{"id":"m1","text":"50층 수문장 격파","at":"2026-12-24T12:00:00Z"}]' where game='포켓몬';
  update public.rec_obs_overlays set milestones='[{"id":"m1","text":"50층 수문장 격파","at":"2026-12-24T12:00:00Z"}]';
  begin
    update public.rec_obs_games set milestones='[{"id":"m2","text":"   ","at":"2026-12-24T12:00:00Z"}]' where game='포켓몬';
    raise exception 'blank milestone unexpectedly saved';
  exception when check_violation then null; end;
  begin
    update public.rec_obs_overlays set milestones='{"id":"m1"}';
    raise exception 'non-array milestones unexpectedly saved';
  exception when check_violation then null; end;
  begin
    insert into public.rec_obs_games(owner_id,game) values ('11111111-1111-4111-8111-111111111111','x');
    raise exception 'game saved for another owner';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role anon;
do $$ begin
  begin
    perform * from public.rec_obs_games;
    raise exception 'anonymous game read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- The device reads the milestones on air with the rest of the overlay.
set role authenticated;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',false);
delete from rec_keys;
insert into rec_keys select public.rec_obs_create_device('마일스톤 PC');
reset role;
set role anon;
do $$ declare pulled jsonb; begin
  pulled := public.rec_obs_pull((select k.key from rec_keys k));
  assert pulled->'overlay'->'milestones'->0->>'text' = '50층 수문장 격파', 'milestones must reach the device';
end $$;
reset role;

-- 202612240003: the device reports when OBS went live; the owner marks a game cleared and plays the finale.
set role anon;
do $$ declare key text := (select k.key from rec_keys k); pulled jsonb; begin
  assert public.rec_obs_report_live(key, now() - interval '42 minutes', true), 'a linked device reports going live';
  pulled := public.rec_obs_pull(key);
  assert (pulled->'overlay'->>'live_active')::boolean, 'live state reaches the device';
  assert (pulled->'overlay'->>'live_since')::timestamptz < now() - interval '41 minutes', 'live start is kept';
  assert public.rec_obs_report_live(key, null, false), 'stopping keeps the start';
  assert (public.rec_obs_pull(key)->'overlay'->>'live_since') is not null, 'stop does not erase the start';
  assert not public.rec_obs_report_live(key, now() + interval '1 hour', true), 'a start in the future is refused';
  assert not public.rec_obs_report_live('recobs_unknown', now(), true), 'unknown key is refused';
  begin
    update public.rec_obs_overlays set live_active = false;
    raise exception 'anonymous overlay write unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','99999999-9999-4999-8999-999999999999',false);
do $$ begin
  update public.rec_obs_games set cleared_at = now() where game = '포켓몬';
  update public.rec_obs_overlays set finale_at = now();
  assert (select cleared_at is not null from public.rec_obs_games where game = '포켓몬'), 'a game can be cleared';
  update public.rec_obs_games set cleared_at = null where game = '포켓몬';
  assert (select cleared_at is null from public.rec_obs_games where game = '포켓몬'), 'and reopened';
end $$;
reset role;
