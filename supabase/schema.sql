-- Relic: relational schema for Supabase (PostgreSQL 15+)
-- Run in the Supabase SQL editor, or save as supabase/migrations/<timestamp>_init.sql.
-- Mirrors src/types/models.ts plus the AsyncStorage data (items, collections,
-- item links, graph positions, recent searches).

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.item_category as enum ('link', 'note', 'file');
create type public.item_type as enum ('link', 'note', 'file', 'article', 'website', 'image', 'video');

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user (Menu screen: profile card, dark mode,
-- notifications, cloud sync toggle)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  display_name       text,
  avatar_url         text,
  dark_mode          boolean not null default false,
  notifications      boolean not null default true,
  cloud_sync_enabled boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create the profile automatically when someone registers
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- collections: folders, nestable via parent_id (soft delete = Recently Deleted)
-- ---------------------------------------------------------------------------
create table public.collections (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) > 0),
  color        text not null default '#6366F1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  parent_id    uuid,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  -- the folder whose deletion removed this one; they are restored together
  deleted_with uuid,
  -- (user_id, id) lets child tables prove they point at the same user's row
  unique (user_id, id),
  foreign key (user_id, parent_id)
    references public.collections (user_id, id) on delete set null (parent_id),
  foreign key (user_id, deleted_with)
    references public.collections (user_id, id) on delete set null (deleted_with),
  check (parent_id is distinct from id)
);

create index collections_user_parent_idx on public.collections (user_id, parent_id);
create index collections_deleted_idx on public.collections (user_id, deleted_at)
  where deleted_at is not null;

create trigger collections_set_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- items: links, notes and files
-- saved_at is not stored; the app derives "2 hours ago" / "Dec 1" from created_at
-- ---------------------------------------------------------------------------
create table public.items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category      public.item_category not null,
  type          public.item_type not null,
  title         text not null check (char_length(btrim(title)) > 0),
  source        text,
  url           text,
  note          text,
  image_url     text,
  -- files: path inside the private "item-files" storage bucket ("<user_id>/<item_id>/<file>")
  file_path     text,
  thumbnail_path text,
  file_name     text,
  file_size     bigint check (file_size is null or file_size >= 0),
  mime_type     text,
  -- every file of the item, first one included: [{ id, name, size, mime_type, path }]
  -- (file_path/file_name/file_size/mime_type above always describe the first)
  attachments   jsonb not null default '[]'::jsonb check (jsonb_typeof(attachments) = 'array'),
  collection_id uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  -- set when deleted together with a folder: that folder's id
  deleted_with  uuid,
  -- set while the item is hidden from Home and folders (website only so far)
  hidden_at     timestamptz,
  unique (user_id, id),
  foreign key (user_id, collection_id)
    references public.collections (user_id, id) on delete set null (collection_id),
  foreign key (user_id, deleted_with)
    references public.collections (user_id, id) on delete set null (deleted_with),
  -- the app requires a URL for links
  check (category <> 'link' or url is not null),
  -- full-text search for the Search screen
  search_vector tsvector generated always as (
    to_tsvector(
      'simple',
      coalesce(title, '') || ' ' || coalesce(note, '') || ' ' || coalesce(url, '') || ' ' ||
      coalesce(file_name, '') || ' ' || coalesce(source, '')
    )
  ) stored
);

create index items_user_created_idx on public.items (user_id, created_at desc);
create index items_user_collection_idx on public.items (user_id, collection_id);
create index items_user_category_idx on public.items (user_id, category);
create index items_deleted_idx on public.items (user_id, deleted_at) where deleted_at is not null;
create index items_deleted_with_idx on public.items (user_id, deleted_with) where deleted_with is not null;
create index items_search_idx on public.items using gin (search_vector);

create trigger items_set_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- tags + item_tags (Item detail tags, Search "Suggested Tags", Menu "Manage Tags")
-- Names are stored lowercase without "#", matching the app.
-- ---------------------------------------------------------------------------
create table public.tags (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (name = lower(btrim(name)) and char_length(name) > 0),
  created_at timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, name)
);

create table public.item_tags (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  tag_id  uuid not null,
  primary key (item_id, tag_id),
  foreign key (user_id, item_id) references public.items (user_id, id) on delete cascade,
  foreign key (user_id, tag_id)  references public.tags  (user_id, id) on delete cascade
);

create index item_tags_tag_idx on public.item_tags (tag_id);
create index item_tags_user_idx on public.item_tags (user_id);

-- ---------------------------------------------------------------------------
-- item_links: two-way "related items" connection, stored once
-- ---------------------------------------------------------------------------
create table public.item_links (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_id    uuid not null,
  to_id      uuid not null,
  created_at timestamptz not null default now(),
  foreign key (user_id, from_id) references public.items (user_id, id) on delete cascade,
  foreign key (user_id, to_id)   references public.items (user_id, id) on delete cascade,
  check (from_id <> to_id)
);

-- A pair can be linked only once, whichever order it was added in
create unique index item_links_pair_idx
  on public.item_links (user_id, least(from_id, to_id), greatest(from_id, to_id));
create index item_links_from_idx on public.item_links (from_id);
create index item_links_to_idx on public.item_links (to_id);

-- ---------------------------------------------------------------------------
-- graph_positions: where each node sits in the full screen graph
-- ---------------------------------------------------------------------------
create table public.graph_positions (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id    uuid not null,
  x          double precision not null,
  y          double precision not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id),
  foreign key (user_id, item_id) references public.items (user_id, id) on delete cascade
);

create trigger graph_positions_set_updated_at
  before update on public.graph_positions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- recent_searches: the Search screen keeps the latest 6 per user
-- ---------------------------------------------------------------------------
create table public.recent_searches (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  query       text not null check (char_length(btrim(query)) > 0),
  searched_at timestamptz not null default now()
);

create unique index recent_searches_user_query_idx
  on public.recent_searches (user_id, lower(query));
create index recent_searches_user_time_idx
  on public.recent_searches (user_id, searched_at desc);

-- Keep only the 6 newest per user
create or replace function public.trim_recent_searches()
returns trigger
language plpgsql
as $$
begin
  delete from public.recent_searches
  where user_id = new.user_id
    and id not in (
      select id from public.recent_searches
      where user_id = new.user_id
      order by searched_at desc
      limit 6
    );
  return null;
end;
$$;

create trigger recent_searches_trim
  after insert on public.recent_searches
  for each row execute function public.trim_recent_searches();

-- ---------------------------------------------------------------------------
-- Recently Deleted: permanently remove entries older than 30 days
-- (schedule with pg_cron, or call from an Edge Function / the app)
-- ---------------------------------------------------------------------------
create or replace function public.purge_expired_trash(retention interval default interval '30 days')
returns void
language plpgsql
security invoker
as $$
begin
  delete from public.items       where deleted_at is not null and deleted_at < now() - retention;
  delete from public.collections where deleted_at is not null and deleted_at < now() - retention;
end;
$$;

-- Needs the pg_cron extension (Database > Extensions). Uncomment to enable:
-- select cron.schedule('relic-purge-trash', '0 3 * * *',
--   $$ select public.purge_expired_trash() $$);
-- Note: pg_cron runs as postgres and bypasses RLS, which is what the purge needs.

-- ---------------------------------------------------------------------------
-- Row Level Security: every row is private to its owner
-- ---------------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.collections     enable row level security;
alter table public.items           enable row level security;
alter table public.tags            enable row level security;
alter table public.item_tags       enable row level security;
alter table public.item_links      enable row level security;
alter table public.graph_positions enable row level security;
alter table public.recent_searches enable row level security;

create policy "profiles: own row" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "collections: own rows" on public.collections
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "items: own rows" on public.items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "tags: own rows" on public.tags
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "item_tags: own rows" on public.item_tags
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "item_links: own rows" on public.item_links
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "graph_positions: own rows" on public.graph_positions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "recent_searches: own rows" on public.recent_searches
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Storage: private bucket for attached files and images ("<user_id>/<file>")
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('item-files', 'item-files', false)
on conflict (id) do nothing;

create policy "item-files: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'item-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "item-files: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'item-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "item-files: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'item-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "item-files: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'item-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
