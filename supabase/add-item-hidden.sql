-- Run once in the Supabase SQL editor to turn on "Hide" on the website.
-- A hidden item is kept off Home and out of folders until it is unhidden. Nothing is deleted.
-- Safe for the phone app: it never sends this column, so syncing leaves it as it is.

alter table public.items
  add column if not exists hidden_at timestamptz;
