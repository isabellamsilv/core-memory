-- Optional pgvector acceleration for 1536-dimensional embedding spaces.
--
-- Run after 0001_core_memory.sql only when pgvector 0.5+ is available.
-- The portable real[] representation remains the source of truth.

begin;

create extension if not exists vector;

alter table core_memory.memory_embeddings
  add column if not exists vector_1536 vector(1536);

create or replace function core_memory.sync_vector_1536()
returns trigger
language plpgsql
as $$
begin
  if new.dimensions = 1536 then
    new.vector_1536 := new.vector_data::vector(1536);
  else
    new.vector_1536 := null;
  end if;
  return new;
end;
$$;

drop trigger if exists memory_embeddings_sync_vector_1536
  on core_memory.memory_embeddings;
create trigger memory_embeddings_sync_vector_1536
before insert or update
on core_memory.memory_embeddings
for each row execute function core_memory.sync_vector_1536();

update core_memory.memory_embeddings
set vector_1536 = vector_data::vector(1536)
where dimensions = 1536
  and vector_1536 is null;

create index if not exists memory_embeddings_vector_1536_hnsw_idx
  on core_memory.memory_embeddings
  using hnsw (vector_1536 vector_cosine_ops)
  where vector_1536 is not null;

create or replace function core_memory.match_memory_revisions_1536(
  query_embedding vector(1536),
  requested_profile_id uuid,
  requested_embedding_space text,
  match_limit integer default 8,
  minimum_score real default 0
)
returns table (
  memory_revision_id uuid,
  score real
)
language sql
stable
security invoker
set search_path = core_memory, pg_temp
as $$
  select
    e.memory_revision_id,
    (1 - (e.vector_1536 <=> query_embedding))::real as score
  from core_memory.memory_embeddings e
  where e.profile_id = requested_profile_id
    and e.owner_id = core_memory.current_actor_id()
    and e.embedding_space = requested_embedding_space
    and e.vector_1536 is not null
    and (1 - (e.vector_1536 <=> query_embedding)) >= minimum_score
  order by e.vector_1536 <=> query_embedding
  limit greatest(1, least(coalesce(match_limit, 8), 100));
$$;

commit;

