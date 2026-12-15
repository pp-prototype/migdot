insert into auth.users(id,email) values ('abababab-abab-4bab-8bab-abababababa9','wear-member@example.invalid');
set role anon;
do $$ begin
  begin
    perform * from public.wear_and_out_wardrobes;
    raise exception 'anonymous wardrobe read unexpectedly allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_app_member('abababab-abab-4bab-8bab-abababababa9',true);
select public.admin_set_module_access('abababab-abab-4bab-8bab-abababababa9','wear-and-out',true);
insert into public.wear_and_out_wardrobes(revision,wardrobe) values
 ('11111111-1111-4111-8111-111111111120','{"items":[],"wears":[],"presets":[],"profile":{}}');
insert into storage.objects(bucket_id,name) values ('wear-and-out','11111111-1111-4111-8111-111111111111/item/a.webp');

select set_config('request.jwt.claim.sub','abababab-abab-4bab-8bab-abababababa9',false);
do $$ declare modified int; begin
  assert (select count(*) from public.wear_and_out_wardrobes)=0, 'another account can read owner wardrobe';
  assert (select count(*) from storage.objects)=0, 'another account can read owner photos';
  begin
    insert into storage.objects(bucket_id,name) values ('wear-and-out','11111111-1111-4111-8111-111111111111/item/b.webp');
    raise exception 'writing into another account folder unexpectedly allowed';
  exception when insufficient_privilege then null; end;
  insert into storage.objects(bucket_id,name) values ('wear-and-out','abababab-abab-4bab-8bab-abababababa9/item/b.webp');
  delete from storage.objects where name like '11111111%';
  get diagnostics modified=row_count; assert modified=0, 'another account can delete owner photos';
  begin
    insert into public.wear_and_out_wardrobes(revision,wardrobe) values ('abababab-abab-4bab-8bab-abababababa0','{"items":[]}');
    raise exception 'a wardrobe without wears, presets and profile unexpectedly saved';
  exception when check_violation then null; end;
  insert into public.wear_and_out_wardrobes(revision,wardrobe) values
   ('abababab-abab-4bab-8bab-abababababa0','{"items":[],"wears":[],"presets":[],"profile":{}}');
  update public.wear_and_out_wardrobes set wardrobe='{"items":[],"wears":[],"presets":[],"profile":{}}'
   where owner_id='11111111-1111-4111-8111-111111111111';
  get diagnostics modified=row_count; assert modified=0, 'another account can overwrite owner wardrobe';
  update public.wear_and_out_wardrobes set revision='abababab-abab-4bab-8bab-abababababa1'
   where revision='abababab-abab-4bab-8bab-abababababa0';
  get diagnostics modified=row_count; assert modified=1, 'own revision must save';
  update public.wear_and_out_wardrobes set revision='abababab-abab-4bab-8bab-abababababa2'
   where revision='abababab-abab-4bab-8bab-abababababa0';
  get diagnostics modified=row_count; assert modified=0, 'a stale update must not match';
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
select public.admin_set_module_access('abababab-abab-4bab-8bab-abababababa9','wear-and-out',false);
select set_config('request.jwt.claim.sub','abababab-abab-4bab-8bab-abababababa9',false);
do $$ begin
  assert (select count(*) from public.wear_and_out_wardrobes)=0, 'revoked access must not read an existing wardrobe';
  assert (select count(*) from storage.objects)=0, 'revoked access must not read existing photos';
end $$;
reset role;
