-- 갈피 thumbnails: one picked photo per place, found through Kakao image search (galpi-photos Edge Function).
-- photo_url is the full image, photo_thumb the Kakao CDN thumbnail the card falls back to. Both are https or empty.
alter table public.galpi_places
  add column if not exists photo_url text not null default ''
    constraint galpi_places_photo_url_check check (photo_url = '' or (photo_url like 'https://%' and length(photo_url) <= 2000)),
  add column if not exists photo_thumb text not null default ''
    constraint galpi_places_photo_thumb_check check (photo_thumb = '' or (photo_thumb like 'https://%' and length(photo_thumb) <= 2000));

grant update (photo_url, photo_thumb) on public.galpi_places to authenticated;
