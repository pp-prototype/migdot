-- AI connection (roadmap R8): one shared budget, a daily cap per account, a ledger of every call,
-- and a queue for things written ahead overnight (docs/development/mig-dot/ai-gateway.md).
-- Only the ai-gateway Edge Function (service_role) touches these. Browsers get no access at all.
-- Needs 202612130004_today_push.sql (app_private.user_can_access).
begin;

-- One row. Change it in the SQL Editor; the hard limit is the spend limit in the Anthropic Console.
create table public.ai_limits (
  only_row boolean primary key default true check (only_row),
  enabled boolean not null default true,
  daily_calls int not null default 30 check (daily_calls >= 0),
  monthly_micros bigint not null default 5000000 check (monthly_micros >= 0)
);
comment on column public.ai_limits.monthly_micros is 'Millionths of a US dollar, all apps and accounts together. 5000000 = $5.';
insert into public.ai_limits default values;

-- What was asked of whom and what it cost. Never the text itself.
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  -- Kept when an account is deleted: the money was still spent.
  owner_id uuid references auth.users(id) on delete set null,
  module_id text,
  job text not null,
  model text not null,
  day date not null,
  status text not null default 'reserved' check (status in ('reserved', 'done', 'refused', 'failed')),
  -- The worst case while reserved, the real cost afterwards.
  cost_micros bigint not null check (cost_micros >= 0),
  input_tokens int, output_tokens int, cache_read_tokens int, cache_write_tokens int,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index ai_calls_day on public.ai_calls(day, owner_id);

create table public.ai_queue (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  -- Null for an owner-only job, as in claim_ai_call.
  module_id text,
  job text not null,
  input jsonb not null,
  for_day date not null,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'done', 'refused', 'failed')),
  call_id uuid references public.ai_calls(id),
  batch_id text,
  answer jsonb,
  reason text,
  touched_at timestamptz not null default now(),
  unique (owner_id, job, for_day)
);
create index ai_queue_open on public.ai_queue(status) where status in ('queued', 'sending', 'sent');

alter table public.ai_limits enable row level security;
alter table public.ai_calls enable row level security;
alter table public.ai_queue enable row level security;
revoke all on public.ai_limits, public.ai_calls, public.ai_queue from public, anon, authenticated;

-- Reserves the worst-case cost before anything is sent. Returns {"id": …} or {"blocked": reason}.
-- A null module means an owner-only job.
create function public.claim_ai_call(target_owner uuid, target_module text, call_job text, call_model text, reserve_micros bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  limits public.ai_limits%rowtype;
  today date := (now() at time zone 'Asia/Seoul')::date;
  new_id uuid;
begin
  if reserve_micros is null or reserve_micros < 0 then raise exception 'Reserve required' using errcode = '22023'; end if;
  -- One claim at a time, so two calls cannot both take the last of the budget.
  perform pg_catalog.pg_advisory_xact_lock(261226001);
  select * into limits from public.ai_limits;
  if not coalesce(limits.enabled, false) then return jsonb_build_object('blocked', 'off'); end if;
  if not exists (select 1 from public.app_members m where m.user_id = target_owner and m.active
      and (target_module is not null or m.role = 'owner'))
    or (target_module is not null and not coalesce(app_private.user_can_access(target_owner, target_module), false)) then
    return jsonb_build_object('blocked', 'no-grant');
  end if;
  -- A call that failed for free does not use up the day.
  if (select count(*) from public.ai_calls c where c.owner_id = target_owner and c.day = today
      and not (c.status = 'failed' and c.cost_micros = 0)) >= limits.daily_calls then
    return jsonb_build_object('blocked', 'daily-limit');
  end if;
  if (select coalesce(sum(c.cost_micros), 0) from public.ai_calls c
      where c.day >= date_trunc('month', today)::date) + reserve_micros > limits.monthly_micros then
    return jsonb_build_object('blocked', 'monthly-limit');
  end if;
  insert into public.ai_calls(owner_id, module_id, job, model, day, cost_micros)
    values (target_owner, target_module, call_job, call_model, today, reserve_micros) returning id into new_id;
  return jsonb_build_object('id', new_id);
end;
$$;

-- Replaces the reservation with what happened. A null cost keeps the reservation: the call may have been billed.
create function public.finish_ai_call(target_call uuid, new_status text, served_model text default null, real_micros bigint default null,
  tokens_in int default null, tokens_out int default null, tokens_read int default null, tokens_write int default null)
returns void language sql security definer set search_path = '' as $$
  update public.ai_calls set status = new_status, model = coalesce(served_model, model), cost_micros = coalesce(real_micros, cost_micros),
    input_tokens = tokens_in, output_tokens = tokens_out, cache_read_tokens = tokens_read, cache_write_tokens = tokens_write, finished_at = now()
  where id = target_call and status = 'reserved';
$$;

-- An app's server side asks for something to be written for a day. Asking twice keeps the first.
create function public.queue_ai_job(target_owner uuid, target_module text, queue_job text, queue_input jsonb, target_day date)
returns uuid language sql security definer set search_path = '' as $$
  insert into public.ai_queue(owner_id, module_id, job, input, for_day)
    values (target_owner, target_module, queue_job, queue_input, target_day)
    on conflict (owner_id, job, for_day) do nothing returning id;
$$;

-- Takes queued items to send. One stuck in 'sending' may already be with Anthropic, so it is given up, never sent twice.
create function public.claim_ai_queue(max_items int default 100)
returns table (id uuid, owner_id uuid, module_id text, job text, input jsonb)
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_queue q set status = 'failed', reason = 'lost', touched_at = now()
    where q.status = 'sending' and q.touched_at < now() - interval '1 hour';
  update public.ai_queue q set status = 'failed', reason = 'too-late', touched_at = now()
    where q.status = 'queued' and q.for_day < (now() at time zone 'Asia/Seoul')::date;
  return query
    with due as (
      select q.id from public.ai_queue q where q.status = 'queued'
      order by q.for_day, q.id limit max_items for update skip locked
    )
    update public.ai_queue q set status = 'sending', touched_at = now()
      from due where q.id = due.id
      returning q.id, q.owner_id, q.module_id, q.job, q.input;
end;
$$;

create function public.mark_ai_queue(target_item uuid, new_status text, new_call uuid default null, new_batch text default null,
  new_answer jsonb default null, new_reason text default null)
returns void language sql security definer set search_path = '' as $$
  update public.ai_queue set status = new_status, call_id = coalesce(new_call, call_id), batch_id = coalesce(new_batch, batch_id),
    answer = new_answer, reason = new_reason, touched_at = now()
  where id = target_item;
$$;

create function public.open_ai_queue()
returns table (id uuid, call_id uuid, batch_id text, job text)
language sql stable security definer set search_path = '' as $$
  select q.id, q.call_id, q.batch_id, q.job from public.ai_queue q where q.status = 'sent' order by q.touched_at, q.id;
$$;

revoke all on function public.claim_ai_call(uuid, text, text, text, bigint),
  public.finish_ai_call(uuid, text, text, bigint, int, int, int, int),
  public.queue_ai_job(uuid, text, text, jsonb, date), public.claim_ai_queue(int),
  public.mark_ai_queue(uuid, text, uuid, text, jsonb, text), public.open_ai_queue() from public, anon, authenticated;
grant execute on function public.claim_ai_call(uuid, text, text, text, bigint),
  public.finish_ai_call(uuid, text, text, bigint, int, int, int, int),
  public.queue_ai_job(uuid, text, text, jsonb, date), public.claim_ai_queue(int),
  public.mark_ai_queue(uuid, text, uuid, text, jsonb, text), public.open_ai_queue() to service_role;

commit;
