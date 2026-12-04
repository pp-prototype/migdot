-- REC-OBS overlay styles: add rts, dot and fancy. Keep the list in sync with local/rec-obs/core.mjs STYLES and public/_rec-obs/styles/.
alter table public.rec_obs_overlays drop constraint rec_obs_overlays_style_check;
alter table public.rec_obs_overlays
  add constraint rec_obs_overlays_style_check check (style in ('journal', 'tape', 'mmo', 'lab', 'rts', 'dot', 'fancy'));
