-- Up to four photo files on one post-it, in the owner's own folder. Runs after learning-quick-notes.sql.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
insert into public.learning_topics(id, owner_id, name)
values ('d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0dd', auth.uid(), 'Photos');
do $$ declare
  topic uuid := 'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0dd';
  note uuid := 'd0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d0d1';
  mine text := '11111111-1111-4111-8111-111111111111/';
  file text := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee';
  bad text[];
begin
  insert into public.learning_notes(id, owner_id, topic_id, photo_paths)
  values (note, auth.uid(), topic, array[mine||file||'1.webp', mine||file||'2.jpg', mine||file||'3.webp', mine||file||'4.webp']);
  begin
    update public.learning_notes set photo_paths = photo_paths || (mine||file||'5.webp') where id = note;
    raise exception 'five photos accepted';
  exception when check_violation then null; end;
  begin
    update public.learning_notes set photo_jpeg = '/9j/AQ==' where id = note;
    raise exception 'an earlier photo must count toward the four';
  exception when check_violation then null; end;
  begin
    update public.learning_notes set photo_paths = '{}' where id = note;
    raise exception 'removing the only content accepted';
  exception when check_violation then null; end;
  foreach bad slice 1 in array array[
    ['22222222-2222-4222-8222-222222222222/'||file||'1.webp'], [mine||'../x.webp'], [mine||file||'1.svg'], [null]
  ] loop
    begin
      update public.learning_notes set photo_paths = bad where id = note;
      raise exception 'bad path accepted: %', bad;
    exception when check_violation then null; end;
  end loop;
  update public.learning_notes set photo_paths = array[mine||file||'1.webp'], photo_jpeg = '/9j/AQ==' where id = note;

  assert (select not public and file_size_limit = 307200 from storage.buckets where id = 'post-it-learner-photos');
  insert into storage.objects(bucket_id,name) values ('post-it-learner-photos', mine||file||'1.webp');
  assert (select count(*) from storage.objects where bucket_id = 'post-it-learner-photos') = 1;
end $$;

reset role;
insert into public.app_module_grants(user_id, module_id)
values ('d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8', 'post-it-learner');
set role authenticated;
select set_config('request.jwt.claim.sub','d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8',false);
do $$ begin
  assert public.can_access_module('post-it-learner'), 'the other account must hold the module for this test to mean anything';
  assert (select count(*) from storage.objects where bucket_id = 'post-it-learner-photos') = 0, 'another account can read photos';
  begin
    insert into storage.objects(bucket_id,name) values ('post-it-learner-photos','11111111-1111-4111-8111-111111111111/b.webp');
    raise exception 'writing into another account folder allowed';
  exception when insufficient_privilege then null; end;
  delete from storage.objects where bucket_id = 'post-it-learner-photos';
  assert not found, 'another account can delete photos';
end $$;

select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
do $$ begin
  delete from storage.objects where bucket_id = 'post-it-learner-photos';
  assert found, 'own photo must be removable';
end $$;
reset role;
delete from public.app_module_grants
where user_id = 'd1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d8' and module_id = 'post-it-learner';
