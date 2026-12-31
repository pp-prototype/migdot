begin;
set role anon;
do $$ begin
  begin
    perform * from public.lens_explore();
    raise exception 'anonymous browsing allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',true);
select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
update public.lens_workspaces set workspace='{"version":1,"profile":{"name":"PRIVATE"},"projects":[
  {"goal":"PRIVATE"},{"showcase":{"visible":false,"goal":"PRIVATE","subject":"숨김"}},
  {"goal":"PRIVATE","analysis":{"raw":"PRIVATE"},"showcase":{"visible":true,"alias_name":"달빛","subject":"기타","goal":"한 곡 완주","intro":"첫 녹음","tier":"실버","completed":2,"total":7,"highlights":["첫 소리",{"private":"PRIVATE"}],"upcoming":["완곡"],"photo":"PRIVATE","published":"2026-12-31"}}
]}';
do $$ begin assert (select count(*) from public.lens_explore())=0; end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ begin
  assert (select count(*) from public.lens_explore())=1;
  assert (select count(*) from public.lens_explore('기타'))=1;
  assert (select count(*) from public.lens_explore('PRIVATE'))=0;
  assert (select count(*) from public.lens_explore('',1))=0;
  assert (select highlights=array['첫 소리'] and completed=2 and total=7 and row_to_json(r)::text not like '%PRIVATE%' from public.lens_explore() r);
  assert not exists(select 1 from public.lens_workspaces where owner_id <> auth.uid());
end $$;
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',false);
do $$ begin assert (select count(*) from public.lens_explore())=0; end $$;
update public.lens_workspaces set workspace='{"version":1,"projects":[{"showcase":{"visible":true,"subject":"책","goal":"완독"}}]}';
select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
do $$ begin assert (select count(*) from public.lens_explore())=0; end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8','lens',true);
select set_config('request.jwt.claim.sub','f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f8',false);
do $$ begin assert (select count(*) from public.lens_explore())=1; end $$;
update public.lens_workspaces set workspace='{"version":1,"projects":[]}';
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ begin assert (select count(*) from public.lens_explore())=0; end $$;
rollback;
