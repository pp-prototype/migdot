-- Executioner shifts (202612240004_execution_shifts.sql).
begin;
insert into auth.users(id, email) values
  ('e4000000-0000-4000-8000-000000000001', 'shift-one@example.invalid'), ('e4000000-0000-4000-8000-000000000002', 'shift-two@example.invalid');
insert into public.app_members(user_id, role, active) values
  ('e4000000-0000-4000-8000-000000000001', 'member', true), ('e4000000-0000-4000-8000-000000000002', 'member', true);
insert into public.app_module_grants(user_id, module_id) values ('e4000000-0000-4000-8000-000000000001', 'execution-tracker');

do $$ begin
  assert app_private.workday('2026-12-24T03:59:00+09:00') = date '2026-12-23', 'before four it is still yesterday';
  assert app_private.workday('2026-12-24T04:00:00+09:00') = date '2026-12-24';
  assert app_private.shift_due(date '2026-12-24', '18:00') = timestamptz '2026-12-24T18:00:00+09:00';
  assert app_private.shift_due(date '2026-12-24', '01:30') = timestamptz '2026-12-25T01:30:00+09:00', 'after midnight is the same working day';
end $$;

create function pg_temp.refused(command text, payload jsonb) returns boolean language plpgsql as $$
begin
  perform public.change_execution_shift(command, payload);
  return false;
exception when invalid_parameter_value or check_violation or not_null_violation then return true;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000002', true);
do $$ begin
  begin perform public.get_execution_shift(); raise exception 'no access, yet read'; exception when insufficient_privilege then null; end;
  assert not has_table_privilege(current_user, 'public.execution_charges', 'select');
  assert not has_function_privilege(current_user, 'public.claim_execution_shift_batch(timestamptz)', 'execute');
end $$;

select set_config('request.jwt.claim.sub', 'e4000000-0000-4000-8000-000000000001', true);
do $$
declare
  w jsonb; a text := 'e4a00000-0000-4000-8000-00000000000'; three jsonb;
begin
  assert pg_temp.refused('clock_in', '{"charges":[]}'), 'a day needs a deadline';
  assert pg_temp.refused('seal', jsonb_build_object('id', a || '1')), 'nothing before clocking in';
  three := jsonb_build_object('charges', jsonb_build_array(
    jsonb_build_object('id', a || '1', 'title', '기획안', 'due', '12:00'),
    jsonb_build_object('id', a || '2', 'title', '메일 회신', 'due', '18:00')));
  assert pg_temp.refused('clock_in', jsonb_set(three, '{charges,0,due}', '"25:00"')), 'bad time';
  w := public.change_execution_shift('clock_in', three);
  assert jsonb_array_length(w->'charges') = 2;
  assert jsonb_array_length(public.change_execution_shift('clock_in', three)->'charges') = 2, 'sent twice';
  assert pg_temp.refused('clock_in', jsonb_set(three, '{charges,0,id}', to_jsonb(a || '9'))), 'one shift a day';
  perform public.change_execution_shift('add_charge', jsonb_build_object('id', a || '3', 'title', '검토', 'due', '17:00'));
  assert pg_temp.refused('add_charge', jsonb_build_object('id', a || '4', 'title', '넷째', 'due', '17:00')), 'three at most';
  assert pg_temp.refused('cancel', jsonb_build_object('id', a || '3', 'reason', ' ')), 'cancelling needs a reason';
  perform public.change_execution_shift('cancel', jsonb_build_object('id', a || '3', 'reason', '회의가 취소됨'));
  assert pg_temp.refused('seal', jsonb_build_object('id', a || '3')), 'a cancelled deadline stays cancelled';

  perform public.change_execution_shift('start', jsonb_build_object('id', 'e4b00000-0000-4000-8000-000000000001', 'charge_id', a || '1', 'minutes', 50));
  w := public.change_execution_shift('block', '{"id":"e4c00000-0000-4000-8000-000000000001","state":"구성이 안 잡힘","remedy":"목차만 다시","minutes":15}');
  assert w->'sittings'->0->>'ended_at' is not null, 'parking stops the timer';
  assert pg_temp.refused('block', '{"id":"e4c00000-0000-4000-8000-000000000002","state":"x","remedy":"y"}'), 'parked already';
  w := public.change_execution_shift('return', '{"id":"e4c00000-0000-4000-8000-000000000001"}');
  assert w->'blocks'->0->>'returned_at' is not null;
  perform public.change_execution_shift('seal', jsonb_build_object('id', a || '1'));
  w := public.change_execution_shift('idea', '{"id":"e4d00000-0000-4000-8000-000000000001","body":"단축키 만들기"}');
  assert jsonb_array_length(w->'ideas') = 1;
  assert pg_temp.refused('settings', '{"playlist_url":"javascript:alert(1)"}'), 'https links only';

  assert pg_temp.refused('clock_out', jsonb_build_object('day', w->>'today')), 'open deadlines need a resolution';
  w := public.change_execution_shift('clock_out', jsonb_build_object('day', w->>'today', 'resolutions', jsonb_build_object(a || '2', 'carried')));
  assert w->'shifts'->0->>'clock_out' is not null and not (w->'shifts'->0->>'late')::boolean;
  perform public.change_execution_shift('clock_out', jsonb_build_object('day', w->>'today'));
  assert pg_temp.refused('seal', jsonb_build_object('id', a || '2')), 'a judged day is closed';
end $$;
reset role;

-- Move that day back, clock in again and forget to clock out.
alter table public.execution_charges disable trigger all;
alter table public.execution_sittings disable trigger all;
alter table public.execution_blocks disable trigger all;
alter table public.execution_shifts disable trigger all;
update public.execution_shifts set day = day - 2;
update public.execution_charges set day = day - 2;
update public.execution_sittings set day = day - 2;
update public.execution_blocks set day = day - 2;
alter table public.execution_charges enable trigger all;
alter table public.execution_sittings enable trigger all;
alter table public.execution_blocks enable trigger all;
alter table public.execution_shifts enable trigger all;
set local role authenticated;
do $$
declare w jsonb; b text := 'e4a00000-0000-4000-8000-00000000001';
begin
  w := public.change_execution_shift('clock_in', jsonb_build_object('charges', jsonb_build_array(
    jsonb_build_object('id', b || '1', 'title', '메일 회신', 'due', '10:00', 'carried_from', 'e4a00000-0000-4000-8000-000000000002'))));
  assert (select count(*) from jsonb_array_elements(w->'charges') c where c->>'carried_from' is not null) = 1;
  perform public.change_execution_shift('start', jsonb_build_object('id', 'e4b00000-0000-4000-8000-000000000002', 'charge_id', b || '1', 'minutes', 25));
  perform public.change_execution_shift('block', '{"id":"e4c00000-0000-4000-8000-000000000003","state":"졸림","remedy":"첫 문장만","minutes":10}');
end $$;
reset role;

-- Nags: 0, 5, 10, 15, then every 15 minutes, last at 120. One row per step, however often the sender runs.
do $$
declare until_at timestamptz; day0 date; m integer; hits integer[] := '{}'; n integer;
begin
  select parked_until, day into until_at, day0 from public.execution_blocks where id = 'e4c00000-0000-4000-8000-000000000003';
  -- Keep the whole run inside one working day whatever time the test runs.
  until_at := (day0 + time '10:00') at time zone 'Asia/Seoul';
  update public.execution_blocks set parked_until = until_at where id = 'e4c00000-0000-4000-8000-000000000003';
  assert (select count(*) from public.claim_execution_shift_batch(until_at - interval '1 minute') where kind = 'park') = 0;
  for m in 0..200 loop
    select count(*) into n from public.claim_execution_shift_batch(until_at + make_interval(mins => m)) where kind = 'park' and over_minutes = m;
    if n > 0 then hits := hits || m; end if;
  end loop;
  assert hits = array[0,5,10,15,30,45,60,75,90,105,120], hits::text;
  update public.execution_blocks set nags = 0 where id = 'e4c00000-0000-4000-8000-000000000003';
  assert (select count(*) from public.claim_execution_shift_batch(until_at + interval '40 minutes') where kind = 'park') = 1, 'a late sender nags once, not four times';
end $$;

-- Unstarted deadline and a sitting that ran out.
do $$
declare due timestamptz; s public.execution_shifts;
begin
  select * into s from public.execution_shifts where clock_out is null and owner_id = 'e4000000-0000-4000-8000-000000000001';
  due := (s.day + time '15:00') at time zone 'Asia/Seoul';
  insert into public.execution_charges(id, owner_id, day, title, due_at) values ('e4a00000-0000-4000-8000-000000000021', s.owner_id, s.day, '보고서', due);
  assert not exists(select 1 from public.claim_execution_shift_batch(due - interval '61 minutes') where kind = 'due');
  assert (select due_minutes from public.claim_execution_shift_batch(due - interval '60 minutes') where kind = 'due') = 60;
  assert not exists(select 1 from public.claim_execution_shift_batch(due - interval '30 minutes') where kind = 'due'), 'once';
  update public.execution_sittings set ended_at = null, started_at = due - interval '50 minutes', ends_at = due where id = 'e4b00000-0000-4000-8000-000000000002';
  assert (select count(*) from public.claim_execution_shift_batch(due) where kind = 'sitting') = 1;
  assert (select count(*) from public.claim_execution_shift_batch(due + interval '1 minute') where kind = 'sitting') = 0;
  assert (select open_tasks from public.push_context(array[s.owner_id], s.day)) = 2, 'the evening notice counts unsealed deadlines';
end $$;

-- A forgotten clock-out can only be judged.
alter table public.execution_charges disable trigger all;
alter table public.execution_sittings disable trigger all;
alter table public.execution_blocks disable trigger all;
alter table public.execution_shifts disable trigger all;
update public.execution_shifts set day = day - 1, clock_in = clock_in - interval '1 day' where clock_out is null;
update public.execution_charges set day = day - 1 where id in ('e4a00000-0000-4000-8000-000000000011', 'e4a00000-0000-4000-8000-000000000021');
update public.execution_sittings set day = day - 1 where id = 'e4b00000-0000-4000-8000-000000000002';
update public.execution_blocks set day = day - 1 where id = 'e4c00000-0000-4000-8000-000000000003';
alter table public.execution_charges enable trigger all;
alter table public.execution_sittings enable trigger all;
alter table public.execution_blocks enable trigger all;
alter table public.execution_shifts enable trigger all;
do $$ begin assert not exists(select 1 from public.claim_execution_shift_batch(now())), 'a forgotten day is not nagged'; end $$;
set local role authenticated;
do $$
declare w jsonb := public.get_execution_shift(); old date;
begin
  old := (select (s->>'day')::date from jsonb_array_elements(w->'shifts') s where s->>'clock_out' is null);
  assert pg_temp.refused('add_charge', '{"id":"e4a00000-0000-4000-8000-000000000031","title":"늦음","due":"17:00"}');
  perform public.change_execution_shift('seal', '{"id":"e4a00000-0000-4000-8000-000000000021"}');
  w := public.change_execution_shift('clock_out', jsonb_build_object('day', old, 'resolutions', '{"e4a00000-0000-4000-8000-000000000011":"dropped"}'::jsonb));
  assert (select (s->>'late')::boolean from jsonb_array_elements(w->'shifts') s where (s->>'day')::date = old);
  assert (select (b->>'left_open')::boolean from jsonb_array_elements(w->'blocks') b where b->>'id' = 'e4c00000-0000-4000-8000-000000000003');
  assert (select 'execution-tracker' = any(array(select jsonb_array_elements_text(d->'modules'))) from jsonb_array_elements(public.get_activity_days()) d limit 1), 'counts for the daily dots';
end $$;
reset role;
rollback;
