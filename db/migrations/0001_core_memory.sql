-- Core Memory: portable PostgreSQL schema
--
-- This migration creates structure only. It contains no profiles, memories,
-- prompts, embeddings, or example content.
--
-- Authentication:
--   * Supabase sessions are detected through auth.uid() when available.
--   * Other PostgreSQL applications can set a transaction-local actor:
--       select set_config('app.user_id', '<uuid>', true);

begin;

create extension if not exists pgcrypto;
create schema if not exists core_memory;

create or replace function core_memory.current_actor_id()
returns uuid
language plpgsql
stable
as $$
declare
  actor uuid;
  configured text;
begin
  -- Resolve Supabase auth without making this schema depend on Supabase.
  if to_regprocedure('auth.uid()') is not null then
    begin
      execute 'select auth.uid()' into actor;
      return actor;
    exception
      when others then
        return null;
    end;
  end if;

  configured := nullif(current_setting('app.user_id', true), '');
  if configured is null then
    return null;
  end if;

  begin
    return configured::uuid;
  exception
    when invalid_text_representation then
      return null;
  end;
end;
$$;

create or replace function core_memory.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create or replace function core_memory.reject_memory_revision_update()
returns trigger
language plpgsql
as $$
begin
  raise exception 'memory revisions are immutable; create a new revision instead'
    using errcode = '55000';
end;
$$;

create table if not exists core_memory.profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default core_memory.current_actor_id(),
  slug text not null,
  display_name text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_slug_format check (slug ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  constraint profiles_settings_object check (jsonb_typeof(settings) = 'object'),
  constraint profiles_owner_slug_unique unique (owner_id, slug),
  constraint profiles_id_owner_unique unique (id, owner_id)
);

create table if not exists core_memory.source_documents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  source_kind text not null,
  external_ref text,
  title text,
  content_sha256 text not null,
  captured_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint source_documents_profile_fk
    foreign key (profile_id, owner_id)
    references core_memory.profiles (id, owner_id)
    on delete cascade,
  constraint source_documents_sha256 check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint source_documents_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint source_documents_id_tenant_unique unique (id, profile_id, owner_id)
);

create table if not exists core_memory.memory_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  memory_key text not null,
  zone text not null default 'general',
  lifecycle text not null default 'active',
  protected boolean not null default false,
  current_revision_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memory_items_profile_fk
    foreign key (profile_id, owner_id)
    references core_memory.profiles (id, owner_id)
    on delete cascade,
  constraint memory_items_key_format
    check (memory_key ~ '^[a-z0-9][a-z0-9._/-]{1,159}$'),
  constraint memory_items_lifecycle
    check (lifecycle in ('active', 'superseded', 'retired')),
  constraint memory_items_profile_key_unique unique (profile_id, memory_key),
  constraint memory_items_id_tenant_unique unique (id, profile_id, owner_id)
);

create table if not exists core_memory.memory_revisions (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null,
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  revision_number integer not null,
  title text not null,
  summary text,
  content text not null,
  memory_type text not null default 'fact',
  truth_status text not null default 'stated',
  topics text[] not null default '{}'::text[],
  content_sha256 text not null,
  valid_from timestamptz,
  valid_until timestamptz,
  recorded_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  constraint memory_revisions_memory_fk
    foreign key (memory_id, profile_id, owner_id)
    references core_memory.memory_items (id, profile_id, owner_id)
    on delete cascade,
  constraint memory_revisions_number_positive check (revision_number > 0),
  constraint memory_revisions_content_present check (length(btrim(content)) > 0),
  constraint memory_revisions_sha256 check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint memory_revisions_truth_status
    check (truth_status in ('stated', 'observed', 'derived', 'uncertain', 'disputed')),
  constraint memory_revisions_valid_window
    check (valid_until is null or valid_from is null or valid_until > valid_from),
  constraint memory_revisions_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint memory_revisions_number_unique unique (memory_id, revision_number),
  constraint memory_revisions_id_tenant_unique unique (id, memory_id, profile_id, owner_id),
  constraint memory_revisions_id_profile_owner_unique unique (id, profile_id, owner_id)
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'memory_items_current_revision_fk'
      and conrelid = 'core_memory.memory_items'::regclass
  ) then
    alter table core_memory.memory_items
      add constraint memory_items_current_revision_fk
      foreign key (current_revision_id, id, profile_id, owner_id)
      references core_memory.memory_revisions (id, memory_id, profile_id, owner_id)
      deferrable initially deferred;
  end if;
end;
$$;

create table if not exists core_memory.memory_evidence (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  memory_revision_id uuid not null,
  source_document_id uuid not null,
  evidence_role text not null default 'supports',
  source_locator text,
  excerpt_sha256 text,
  confidence real,
  created_at timestamptz not null default now(),
  constraint memory_evidence_revision_fk
    foreign key (memory_revision_id, profile_id, owner_id)
    references core_memory.memory_revisions (id, profile_id, owner_id)
    on delete cascade,
  constraint memory_evidence_source_fk
    foreign key (source_document_id, profile_id, owner_id)
    references core_memory.source_documents (id, profile_id, owner_id)
    on delete cascade,
  constraint memory_evidence_role
    check (evidence_role in ('supports', 'contradicts', 'derives_from', 'supersedes')),
  constraint memory_evidence_excerpt_sha256
    check (excerpt_sha256 is null or excerpt_sha256 ~ '^[0-9a-f]{64}$'),
  constraint memory_evidence_confidence
    check (confidence is null or confidence between 0 and 1),
  constraint memory_evidence_unique
    unique (memory_revision_id, source_document_id, evidence_role)
);

create table if not exists core_memory.memory_links (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  source_memory_id uuid not null,
  target_memory_id uuid not null,
  relation_type text not null,
  weight real not null default 1,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memory_links_source_fk
    foreign key (source_memory_id, profile_id, owner_id)
    references core_memory.memory_items (id, profile_id, owner_id)
    on delete cascade,
  constraint memory_links_target_fk
    foreign key (target_memory_id, profile_id, owner_id)
    references core_memory.memory_items (id, profile_id, owner_id)
    on delete cascade,
  constraint memory_links_distinct check (source_memory_id <> target_memory_id),
  constraint memory_links_weight check (weight between 0 and 1),
  constraint memory_links_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint memory_links_unique
    unique (profile_id, source_memory_id, target_memory_id, relation_type)
);

-- Portable embedding storage. The optional pgvector migration adds an indexed
-- vector column while retaining this provider-neutral representation.
create table if not exists core_memory.memory_embeddings (
  memory_revision_id uuid not null,
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  embedding_space text not null,
  embedding_model text not null,
  dimensions integer not null,
  vector_data real[] not null,
  vector_sha256 text not null,
  embedded_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  primary key (memory_revision_id, embedding_space),
  constraint memory_embeddings_revision_fk
    foreign key (memory_revision_id, profile_id, owner_id)
    references core_memory.memory_revisions (id, profile_id, owner_id)
    on delete cascade,
  constraint memory_embeddings_dimensions check (dimensions between 1 and 4096),
  constraint memory_embeddings_vector_length check (cardinality(vector_data) = dimensions),
  constraint memory_embeddings_sha256 check (vector_sha256 ~ '^[0-9a-f]{64}$'),
  constraint memory_embeddings_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create table if not exists core_memory.presence_bundles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  bundle_key text not null,
  version text not null,
  status text not null default 'draft',
  effective_at timestamptz,
  source_document_id uuid,
  manifest_sha256 text not null,
  created_at timestamptz not null default now(),
  activated_at timestamptz,
  retired_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  constraint presence_bundles_profile_fk
    foreign key (profile_id, owner_id)
    references core_memory.profiles (id, owner_id)
    on delete cascade,
  constraint presence_bundles_source_fk
    foreign key (source_document_id, profile_id, owner_id)
    references core_memory.source_documents (id, profile_id, owner_id),
  constraint presence_bundles_key_format
    check (bundle_key ~ '^[a-z0-9][a-z0-9._/-]{1,119}$'),
  constraint presence_bundles_version_present check (length(btrim(version)) > 0),
  constraint presence_bundles_status check (status in ('draft', 'active', 'retired')),
  constraint presence_bundles_sha256 check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  constraint presence_bundles_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint presence_bundles_version_unique unique (profile_id, bundle_key, version),
  constraint presence_bundles_id_tenant_unique unique (id, profile_id, owner_id)
);

create table if not exists core_memory.presence_sections (
  id uuid primary key default gen_random_uuid(),
  bundle_id uuid not null,
  profile_id uuid not null,
  owner_id uuid not null default core_memory.current_actor_id(),
  section_key text not null,
  revision integer not null default 1,
  content text not null,
  content_sha256 text not null,
  load_policy text not null default 'on_demand',
  ordinal integer not null default 0,
  created_at timestamptz not null default now(),
  constraint presence_sections_bundle_fk
    foreign key (bundle_id, profile_id, owner_id)
    references core_memory.presence_bundles (id, profile_id, owner_id)
    on delete cascade,
  constraint presence_sections_key_format
    check (section_key ~ '^[a-z0-9][a-z0-9._/-]{1,119}$'),
  constraint presence_sections_revision_positive check (revision > 0),
  constraint presence_sections_content_present check (length(btrim(content)) > 0),
  constraint presence_sections_sha256 check (content_sha256 ~ '^[0-9a-f]{64}$'),
  constraint presence_sections_load_policy check (load_policy in ('always', 'on_demand')),
  constraint presence_sections_ordinal check (ordinal between 0 and 10000),
  constraint presence_sections_key_unique unique (bundle_id, section_key)
);

create unique index if not exists presence_bundles_one_active_per_profile
  on core_memory.presence_bundles (profile_id)
  where status = 'active';
create index if not exists source_documents_profile_created_idx
  on core_memory.source_documents (profile_id, created_at desc);
create index if not exists memory_items_profile_zone_idx
  on core_memory.memory_items (profile_id, zone, lifecycle);
create index if not exists memory_revisions_memory_recorded_idx
  on core_memory.memory_revisions (memory_id, recorded_at desc);
create index if not exists memory_revisions_topics_gin_idx
  on core_memory.memory_revisions using gin (topics);
create index if not exists memory_evidence_source_idx
  on core_memory.memory_evidence (source_document_id);
create index if not exists memory_links_target_idx
  on core_memory.memory_links (profile_id, target_memory_id);
create index if not exists memory_embeddings_space_idx
  on core_memory.memory_embeddings (profile_id, embedding_space);
create index if not exists presence_sections_order_idx
  on core_memory.presence_sections (bundle_id, ordinal);

drop trigger if exists profiles_touch_updated_at on core_memory.profiles;
create trigger profiles_touch_updated_at
before update on core_memory.profiles
for each row execute function core_memory.touch_updated_at();

drop trigger if exists memory_items_touch_updated_at on core_memory.memory_items;
create trigger memory_items_touch_updated_at
before update on core_memory.memory_items
for each row execute function core_memory.touch_updated_at();

drop trigger if exists memory_links_touch_updated_at on core_memory.memory_links;
create trigger memory_links_touch_updated_at
before update on core_memory.memory_links
for each row execute function core_memory.touch_updated_at();

drop trigger if exists memory_revisions_reject_update on core_memory.memory_revisions;
create trigger memory_revisions_reject_update
before update on core_memory.memory_revisions
for each row execute function core_memory.reject_memory_revision_update();

-- Every tenant table carries owner_id directly. Composite foreign keys keep
-- child rows in the same tenant, while RLS remains simple and auditable.
alter table core_memory.profiles enable row level security;
alter table core_memory.source_documents enable row level security;
alter table core_memory.memory_items enable row level security;
alter table core_memory.memory_revisions enable row level security;
alter table core_memory.memory_evidence enable row level security;
alter table core_memory.memory_links enable row level security;
alter table core_memory.memory_embeddings enable row level security;
alter table core_memory.presence_bundles enable row level security;
alter table core_memory.presence_sections enable row level security;

drop policy if exists profiles_owner_access on core_memory.profiles;
create policy profiles_owner_access on core_memory.profiles
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists source_documents_owner_access on core_memory.source_documents;
create policy source_documents_owner_access on core_memory.source_documents
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists memory_items_owner_access on core_memory.memory_items;
create policy memory_items_owner_access on core_memory.memory_items
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists memory_revisions_owner_access on core_memory.memory_revisions;
create policy memory_revisions_owner_access on core_memory.memory_revisions
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists memory_evidence_owner_access on core_memory.memory_evidence;
create policy memory_evidence_owner_access on core_memory.memory_evidence
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists memory_links_owner_access on core_memory.memory_links;
create policy memory_links_owner_access on core_memory.memory_links
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists memory_embeddings_owner_access on core_memory.memory_embeddings;
create policy memory_embeddings_owner_access on core_memory.memory_embeddings
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists presence_bundles_owner_access on core_memory.presence_bundles;
create policy presence_bundles_owner_access on core_memory.presence_bundles
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

drop policy if exists presence_sections_owner_access on core_memory.presence_sections;
create policy presence_sections_owner_access on core_memory.presence_sections
for all
using (owner_id = core_memory.current_actor_id())
with check (owner_id = core_memory.current_actor_id());

commit;

