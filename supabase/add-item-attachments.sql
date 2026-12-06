-- Run once in the Supabase SQL editor BEFORE using the app version that syncs multiple files per item.
-- Safe for older app versions: they never send this column, so it stays at its default.
--
-- Each element describes one file of the item:
--   { "id": "<uuid>", "name": "report.pdf", "size": 12345, "mime_type": "application/pdf",
--     "path": "<user_id>/<item_id>/<id>-report.pdf" }   -- path inside the "item-files" bucket, null until uploaded
-- The first element is the same file as file_path / file_name / file_size / mime_type.

alter table public.items
  add column if not exists attachments jsonb not null default '[]'::jsonb;

alter table public.items
  drop constraint if exists items_attachments_is_array;

alter table public.items
  add constraint items_attachments_is_array check (jsonb_typeof(attachments) = 'array');
