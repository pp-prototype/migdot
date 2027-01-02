begin;
-- 500 KRW at the planning rate of 1330 KRW/USD, rounded down.
alter table public.ai_limits add column geukgi_micros bigint not null default 375939 check (geukgi_micros >= 0);
alter table public.ai_limits add column meal_calls int not null default 5 check (meal_calls >= 0);

-- Store only the digest and validated answer, never the image. No client table access.
create table app_private.geukgi_answers (
  owner_id uuid references auth.users(id) on delete cascade,
  job text not null,
  digest text not null,
  call_id uuid not null references public.ai_calls(id) on delete cascade,
  answer jsonb,
  expires_at timestamptz not null,
  primary key(owner_id,job,digest)
);
create index on app_private.geukgi_answers(expires_at);
create unique index on app_private.geukgi_answers(call_id);
revoke all on app_private.geukgi_answers from public, anon, authenticated;

create function public.claim_geukgi_ai(target_owner uuid, call_job text, call_model text, reserve_micros bigint, input_digest text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  limits public.ai_limits%rowtype;
  today date := (now() at time zone 'Asia/Seoul')::date;
  cached app_private.geukgi_answers%rowtype;
  result jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(261226001);
  select * into limits from public.ai_limits;
  if not coalesce(limits.enabled,false) then return jsonb_build_object('blocked','off'); end if;
  if not coalesce(app_private.user_can_access(target_owner,'hangjeok'),false)
    or not exists(select from public.app_members where user_id=target_owner and active) then
    return jsonb_build_object('blocked','no-grant');
  end if;
  delete from app_private.geukgi_answers where expires_at <= now();
  select * into cached from app_private.geukgi_answers
    where owner_id=target_owner and job=call_job and digest=input_digest;
  if found then
    if cached.answer is not null then return jsonb_build_object('answer',cached.answer); end if;
    if exists(select from public.ai_calls where id=cached.call_id and status='reserved') then
      return jsonb_build_object('blocked','pending');
    end if;
    delete from app_private.geukgi_answers where call_id=cached.call_id;
  end if;
  if call_job='hangjeok-meal' and (select count(*) from public.ai_calls
    where owner_id=target_owner and job=call_job and day=today
    and not (status='failed' and cost_micros=0)) >= limits.meal_calls then
    return jsonb_build_object('blocked','daily-limit');
  end if;
  if (select coalesce(sum(cost_micros),0) from public.ai_calls where owner_id=target_owner
    and module_id='hangjeok' and day>=date_trunc('month',today)::date) + reserve_micros > limits.geukgi_micros then
    return jsonb_build_object('blocked','monthly-limit');
  end if;
  result := public.claim_ai_call(target_owner,'hangjeok',call_job,call_model,reserve_micros);
  if result ? 'id' then
    insert into app_private.geukgi_answers values(target_owner,call_job,input_digest,(result->>'id')::uuid,null,now()+interval '3 minutes');
  end if;
  return result;
end $$;

create function public.cache_geukgi_ai(target_call uuid, result jsonb)
returns void language sql security definer set search_path = '' as $$
  update app_private.geukgi_answers set answer=result, expires_at=now()+interval '21 days' where call_id=target_call;
$$;
revoke all on function public.claim_geukgi_ai(uuid,text,text,bigint,text), public.cache_geukgi_ai(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.claim_geukgi_ai(uuid,text,text,bigint,text), public.cache_geukgi_ai(uuid,jsonb) to service_role;

create function public.ai_budget_summary() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not exists(select from public.app_members where user_id=auth.uid() and active and role='owner') then
    raise insufficient_privilege;
  end if;
  return (
    with ledger as (select * from public.ai_calls where day>=date_trunc('month',today)::date),
    services as (select coalesce(module_id,'admin') as service, count(*) as calls,
      coalesce(sum(cost_micros) filter(where input_tokens is not null),0) as billed,
      coalesce(sum(cost_micros) filter(where input_tokens is null),0) as reserved
      from ledger group by module_id)
    select jsonb_build_object('limit',monthly_micros,'cap',geukgi_micros,
      'used',(select coalesce(sum(cost_micros),0) from ledger),
      'warnings',(select count(*) from (select owner_id from ledger where module_id='hangjeok' and owner_id is not null
        group by owner_id having sum(cost_micros)*5 >= geukgi_micros*4) near_cap),
      'services',coalesce((select jsonb_agg(services order by service) from services),'[]'::jsonb))
    from public.ai_limits
  );
end $$;
revoke all on function public.ai_budget_summary() from public,anon;
grant execute on function public.ai_budget_summary() to authenticated;
commit;
