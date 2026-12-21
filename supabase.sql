-- Tableau Maths : chaque professeur ne voit et ne modifie QUE ses propres tableaux.
-- À coller une seule fois dans Supabase > SQL Editor > New query > Run.

create table if not exists public.boards (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null default 'Sans titre',
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists boards_owner_updated_idx on public.boards (owner, updated_at desc);

-- Sécurité au niveau des lignes : sans ces règles, personne ne peut rien lire.
alter table public.boards enable row level security;

drop policy if exists "lire ses tableaux" on public.boards;
drop policy if exists "creer ses tableaux" on public.boards;
drop policy if exists "modifier ses tableaux" on public.boards;
drop policy if exists "supprimer ses tableaux" on public.boards;

create policy "lire ses tableaux" on public.boards
  for select to authenticated using (auth.uid() = owner);

create policy "creer ses tableaux" on public.boards
  for insert to authenticated with check (auth.uid() = owner);

create policy "modifier ses tableaux" on public.boards
  for update to authenticated using (auth.uid() = owner) with check (auth.uid() = owner);

create policy "supprimer ses tableaux" on public.boards
  for delete to authenticated using (auth.uid() = owner);
