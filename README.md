# MoodMap

> ¿Cómo se siente este lugar? Un mapa emocional anónimo y en tiempo real para eventos.

Built with React, Vite and Supabase Realtime for Supabase Builder Day.

## Local setup

```bash
npm install
copy .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_ANON_KEY` in `.env.local` with the public `anon` key from Supabase. Never use or commit a `service_role` key.

## Database setup

Run this in the Supabase SQL Editor:

```sql
create table moods (
  id uuid primary key default gen_random_uuid(),
  zone text not null,
  emotion text not null,
  created_at timestamptz default now()
);

alter table moods enable row level security;

create policy "Anyone can read moods"
on moods for select to anon, authenticated using (true);

create policy "Anyone can insert moods"
on moods for insert to anon, authenticated with check (true);

alter publication supabase_realtime add table moods;
```
