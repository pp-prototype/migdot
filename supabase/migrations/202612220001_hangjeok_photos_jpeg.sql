-- 항적 항해 사진: also take JPEG. Safari, and every browser on iPhone, cannot encode WebP from a canvas,
-- so the page sends those photos as JPEG ("<owner_id>/<uuid>.jpg"). The 2MB limit and folder policies stay.
update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'hangjeok-photos';
