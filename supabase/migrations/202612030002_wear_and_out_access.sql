insert into public.app_modules (module_id) values ('wear-and-out')
on conflict (module_id) do nothing;
