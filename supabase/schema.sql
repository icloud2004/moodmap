create table if not exists public.moods (
  id uuid primary key default gen_random_uuid(),
  zone text not null check (zone in ('auditorium', 'workshop', 'cafeteria', 'entrance', 'outdoor')),
  emotion text not null check (emotion in ('excited', 'calm', 'motivated', 'nervous', 'stressed')),
  created_at timestamptz not null default now()
);

alter table public.moods enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert on table public.moods to anon, authenticated;

drop policy if exists "Anyone can read moods" on public.moods;
create policy "Anyone can read moods"
on public.moods
for select
to anon, authenticated
using (true);

drop policy if exists "Anyone can insert moods" on public.moods;
create policy "Anyone can insert moods"
on public.moods
for insert
to anon, authenticated
with check (true);

do $$
begin
  alter publication supabase_realtime add table public.moods;
exception
  when duplicate_object then null;
end $$;
