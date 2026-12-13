-- 갈피: a fourth kind, 쉼갈피 (places to rest and stay).
begin;

alter table public.galpi_places drop constraint galpi_places_kind_check;
alter table public.galpi_places add constraint galpi_places_kind_check check (kind in ('mat', 'bol', 'nol', 'swim'));
alter table public.galpi_tags drop constraint galpi_tags_kind_check;
alter table public.galpi_tags add constraint galpi_tags_kind_check check (kind in ('mat', 'bol', 'nol', 'swim'));

commit;
