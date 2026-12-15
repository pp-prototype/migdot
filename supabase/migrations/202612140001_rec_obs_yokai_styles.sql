-- REC-OBS overlay styles: add yokai (월하 요괴담). Keep the list in sync with local/rec-obs/core.mjs STYLES and public/_rec-obs/styles/.
-- Includes every earlier style, so a database that already ran 202612040003 only needs this file.
alter table public.rec_obs_overlays drop constraint rec_obs_overlays_style_check;
alter table public.rec_obs_overlays
  add constraint rec_obs_overlays_style_check check (style in ('journal', 'tape', 'mmo', 'lab', 'rts', 'dot', 'fancy', 'yokai'));
