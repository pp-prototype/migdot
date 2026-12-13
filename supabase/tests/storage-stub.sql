-- Temporary local test cluster only: the few parts of Supabase Storage the policies touch.
-- Hosted Supabase already owns the storage schema, with row level security on storage.objects.
create schema storage;
create table storage.buckets(id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null, owner_id text default (auth.uid())::text, created_at timestamptz not null default now(), unique (bucket_id, name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select on storage.buckets to authenticated;
grant select, insert, delete on storage.objects to authenticated;
-- Supabase's folder helper: the path segments before the file name ('<owner>/<item>/a.webp' -> {owner,item}).
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1];
$$;
grant execute on function storage.foldername(text) to authenticated;
