-- Run once in the Supabase SQL editor to turn on "Hide" in the app and on the website.
-- Run it before using an app version that has Hide: that version can't sync without this column.
-- A hidden item is kept off Home and out of folders until it is unhidden. Nothing is deleted.
-- Safe for older app versions: they never send this column, so syncing leaves it as it is.

alter table public.items
  add column if not exists hidden_at timestamptz;
