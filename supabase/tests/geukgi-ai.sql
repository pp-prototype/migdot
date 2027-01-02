begin;
insert into auth.users(id,email) values ('ab000000-0000-4000-8000-000000000001','geukgi@example.invalid');
insert into public.app_members(user_id,role) values ('ab000000-0000-4000-8000-000000000001','owner');
update public.ai_limits set daily_calls=30,monthly_micros=5000000,geukgi_micros=500,meal_calls=5;
do $$
declare
  u uuid := 'ab000000-0000-4000-8000-000000000001';
  r jsonb;
  id uuid;
begin
  perform set_config('request.jwt.claim.sub',u::text,true);
  for i in 1..5 loop
    r:=public.claim_geukgi_ai(u,'hangjeok-meal','test',90,i::text);
    assert r ? 'id', r::text;
    id:=(r->>'id')::uuid;
    assert public.claim_geukgi_ai(u,'hangjeok-meal','test',90,i::text)->>'blocked'='pending';
    perform public.finish_ai_call(id,'done','test',80,1,1);
    perform public.cache_geukgi_ai(id,'{"veg":true}');
  end loop;
  assert public.claim_geukgi_ai(u,'hangjeok-meal','test',90,'1') ? 'answer';
  assert public.claim_geukgi_ai(u,'hangjeok-meal','test',90,'6')->>'blocked'='daily-limit';
  assert public.claim_geukgi_ai(u,'hangjeok-report','test',101,'7')->>'blocked'='monthly-limit';
  assert public.claim_geukgi_ai(u,'hangjeok-report','test',100,'8') ? 'id';
  assert (public.ai_budget_summary()->>'warnings')::int=1;
  perform set_config('request.jwt.claim.sub','',true);
  begin perform public.ai_budget_summary(); raise exception 'non-owner read costs';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
