begin;

-- A post-it may be just a line, just a passage or just a capture (service card, item 3).
-- Title and body may be empty, but a note must carry at least one of title, body or photo.
alter table public.learning_notes
  drop constraint learning_notes_title_check,
  drop constraint learning_notes_body_check,
  alter column title set default '',
  alter column body set default '',
  add constraint learning_notes_title_length check (char_length(btrim(title)) <= 120),
  add constraint learning_notes_body_length check (char_length(btrim(body)) <= 10000),
  add constraint learning_notes_has_content check (btrim(title) <> '' or btrim(body) <> '' or photo_jpeg is not null);

commit;
