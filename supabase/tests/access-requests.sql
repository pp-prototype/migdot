\set ON_ERROR_STOP on
-- Module access requests. Runs after every module migration, so app modules such as stilla and hangjeok exist.
insert into auth.users(id, email) values
 ('44444444-4444-4444-8444-444444444444','newcomer@example.invalid'),
 ('55555555-5555-4555-8555-555555555555','approved@example.invalid');

set role anon;
do $$ begin
 begin perform public.request_module_access('goal-keeper'); raise exception 'anon request unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin perform * from public.app_access_requests; raise exception 'anon requests unexpectedly readable'; exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
-- A signed-in account still waiting for approval may ask for an app; asking twice keeps one request.
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
select public.request_module_access('goal-keeper');
select public.request_module_access('goal-keeper');
select public.request_module_access('hangjeok');
do $$ begin
 assert (select count(*) from public.app_access_requests)=2, 'own requests must be readable and deduplicated';
 begin perform public.request_module_access('missing'); raise exception 'unknown module request unexpectedly allowed'; exception when invalid_parameter_value then null; end;
 begin insert into public.app_access_requests(user_id, module_id) values (auth.uid(), 'galpi'); raise exception 'direct insert unexpectedly allowed'; exception when insufficient_privilege then null; end;
 begin perform public.admin_list_access_requests(); raise exception 'request list unexpectedly allowed to a member'; exception when insufficient_privilege then null; end;
end $$;
select public.cancel_module_access_request('hangjeok');
do $$ begin assert (select array_agg(module_id) from public.app_access_requests)=array['goal-keeper'], 'cancel must remove only that request'; end $$;

-- Another account sees only its own requests.
select set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',false);
select public.request_module_access('galpi');
do $$ begin assert (select count(*) from public.app_access_requests)=1, 'requests of other accounts must stay private'; end $$;

-- The owner lists every request with the account e-mail, approves the newcomer and grants the app.
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ declare list jsonb := public.admin_list_access_requests(); begin
 assert jsonb_array_length(list)=2;
 assert list @> '[{"user_id":"44444444-4444-4444-8444-444444444444","email":"newcomer@example.invalid","module_id":"goal-keeper","approved":false}]'::jsonb;
 assert list @> '[{"module_id":"galpi","approved":false}]'::jsonb;
 assert (list->0) ? 'requested_at';
end $$;
select public.admin_set_app_member('44444444-4444-4444-8444-444444444444',true);
select public.admin_set_module_access('44444444-4444-4444-8444-444444444444','goal-keeper',true);
do $$ begin
 assert not exists(select 1 from public.app_access_requests where user_id='44444444-4444-4444-8444-444444444444'), 'a grant must close the request';
end $$;
-- Dismissing leaves no request and grants nothing.
select public.admin_dismiss_access_request('55555555-5555-4555-8555-555555555555','galpi');
do $$ begin
 assert (select count(*) from public.app_access_requests)=0;
 assert not exists(select 1 from public.app_module_grants where user_id='55555555-5555-4555-8555-555555555555');
end $$;

-- Asking for an app the account can already open is refused, so no stale request lingers.
select set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',false);
do $$ begin
 begin perform public.request_module_access('goal-keeper'); raise exception 'request for an open app unexpectedly allowed'; exception when invalid_parameter_value then null; end;
 begin perform public.admin_dismiss_access_request(auth.uid(),'goal-keeper'); raise exception 'dismiss unexpectedly allowed to a member'; exception when insufficient_privilege then null; end;
end $$;
reset role;
\echo PASS: access requests by signed-in accounts, dedupe, cancel, privacy, owner list, grant closes, dismiss, open apps refused
