-- Module access requests: a signed-in account asks for an app from its introduction page; the owner sees the
-- requests on the access page and grants or dismisses them. Granting a module closes its request.
-- Requires 202611170001_common_auth_access.sql. Run as project database owner.
begin;

create table public.app_access_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id text not null references public.app_modules(module_id) on delete cascade,
  requested_at timestamptz not null default now(),
  primary key (user_id, module_id)
);
alter table public.app_access_requests enable row level security;
revoke all on public.app_access_requests from anon, authenticated;
grant select on public.app_access_requests to authenticated;
create policy read_own_access_requests on public.app_access_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select app_private.is_owner()));

create function public.request_module_access(target_module text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not exists(select 1 from public.app_modules where module_id = target_module and enabled) then
    raise exception 'Unknown or disabled module' using errcode = '22023';
  end if;
  if public.can_access_module(target_module) then
    raise exception 'Module already open to this account' using errcode = '22023';
  end if;
  insert into public.app_access_requests(user_id, module_id) values (actor, target_module) on conflict do nothing;
end;
$$;

create function public.cancel_module_access_request(target_module text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  delete from public.app_access_requests where user_id = auth.uid() and module_id = target_module;
end;
$$;

create function public.admin_list_access_requests()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not app_private.is_owner() then raise exception 'Owner required' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'email', coalesce(u.email, ''),
    'module_id', r.module_id, 'requested_at', r.requested_at,
    'approved', coalesce(m.active, false)) order by r.requested_at, r.user_id, r.module_id)
    from public.app_access_requests r
    join auth.users u on u.id = r.user_id
    left join public.app_members m on m.user_id = r.user_id), '[]'::jsonb);
end;
$$;

create function public.admin_dismiss_access_request(target_user uuid, target_module text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app_private.is_owner() then raise exception 'Owner required' using errcode = '42501'; end if;
  delete from public.app_access_requests where user_id = target_user and module_id = target_module;
end;
$$;

create function app_private.close_access_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.app_access_requests where user_id = new.user_id and module_id = new.module_id;
  return new;
end;
$$;
create trigger close_access_request after insert on public.app_module_grants
  for each row execute function app_private.close_access_request();

revoke all on function public.request_module_access(text), public.cancel_module_access_request(text),
  public.admin_list_access_requests(), public.admin_dismiss_access_request(uuid, text),
  app_private.close_access_request() from public, anon, authenticated;
grant execute on function public.request_module_access(text), public.cancel_module_access_request(text),
  public.admin_list_access_requests(), public.admin_dismiss_access_request(uuid, text) to authenticated;
commit;
