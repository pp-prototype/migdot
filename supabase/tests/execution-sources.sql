-- Fixtures are local only; never run this test file in a hosted project.
reset role;
insert into auth.users(id,email) values ('abababab-abab-4bab-8bab-abababababab','sender@example.invalid');
insert into public.app_members(user_id,role,active) values ('abababab-abab-4bab-8bab-abababababab','member',true);
insert into public.app_module_grants(user_id,module_id) values
  ('abababab-abab-4bab-8bab-abababababab','execution-tracker'),
  ('abababab-abab-4bab-8bab-abababababab','goal-keeper');
set role anon;
do $$ begin
  begin perform public.send_execution_task('forged','{"module":"goal-keeper","ref":"p1"}'); raise exception 'anonymous send allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','abababab-abab-4bab-8bab-abababababab',false);
do $$ declare sent uuid; before bigint; w jsonb; t public.execution_tasks; today date := (now() at time zone 'Asia/Seoul')::date; begin
  before := (public.get_execution_workspace()->>'revision')::bigint;
  sent := public.send_execution_task('  출시 체크리스트 정리  ','{"module":"goal-keeper","ref":"project-1","label":"출시 준비"}');
  w := public.get_execution_workspace();
  assert (w->>'revision')::bigint = before + 1;
  select * into t from public.execution_tasks where id = sent;
  assert t.title = '출시 체크리스트 정리' and t.status = 'open' and t.scheduled_date = today and t.original_date = today;
  assert t.source_module = 'goal-keeper' and t.source_ref = 'project-1' and t.source_label = '출시 준비';
  assert exists(select 1 from jsonb_array_elements(w->'tasks') x where x->>'id' = sent::text and x->>'source_label' = '출시 준비');
  assert exists(select 1 from public.execution_task_events e where e.task_id = sent and e.action = 'create_task' and e.snapshot->>'source_ref' = 'project-1');

  begin perform public.send_execution_task('x','{"module":"goal-keeper"}'); raise exception 'missing ref accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.send_execution_task('x','{"module":"Bad Module","ref":"a"}'); raise exception 'bad module accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.send_execution_task('x','{"module":"execution-tracker","ref":"a"}'); raise exception 'self source accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.send_execution_task(repeat('x',101),'{"module":"goal-keeper","ref":"a"}'); raise exception 'long title accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.send_execution_task('   ','{"module":"goal-keeper","ref":"a"}'); raise exception 'blank title accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.send_execution_task('x','{"module":"meta-wallet","ref":"a"}'); raise exception 'source without access accepted'; exception when insufficient_privilege then null; end;

  w := public.change_execution_workspace((w->>'revision')::bigint,'close_day','{}');
  begin perform public.send_execution_task('late','{"module":"goal-keeper","ref":"a"}'); raise exception 'closed day accepted'; exception when invalid_parameter_value then null; end;
  w := public.change_execution_workspace((w->>'revision')::bigint,'reopen_day','{}');

  w := public.change_execution_workspace((w->>'revision')::bigint,'create_task','{"title":"plain task"}');
  assert (select source_module from public.execution_tasks where title = 'plain task') is null;
  w := public.change_execution_workspace((w->>'revision')::bigint,'complete_task',jsonb_build_object('id',sent));
  assert (select status from public.execution_tasks where id = sent) = 'completed';

  begin update public.execution_tasks set source_ref = 'tampered' where id = sent; raise exception 'direct write accepted'; exception when insufficient_privilege then null; end;
  perform set_config('test.sent_task', sent::text, false);
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ begin
  assert (select count(*) from public.execution_tasks where id = current_setting('test.sent_task')::uuid) = 0;
end $$;
reset role;
