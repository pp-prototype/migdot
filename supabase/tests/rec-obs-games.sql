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
