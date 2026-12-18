-- ORATO schema. Run in Supabase SQL editor or `supabase db push`.
create extension if not exists "pgcrypto";

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  recording_consent boolean not null default false,
  daily_goal_minutes int not null default 5 check (daily_goal_minutes between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  format text not null,
  topic text not null,
  duration_seconds int not null check (duration_seconds >= 0),
  status text not null default 'completed' check (status in ('recording','processing','completed','failed')),
  created_at timestamptz not null default now()
);
create index on public.practice_sessions (user_id, created_at desc);

create table public.recordings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null,           -- bucket: recordings, path: {user_id}/{file}
  mime_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);

create table public.transcripts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  text text not null,
  words jsonb,                           -- [{word,start,end}] from STT when available
  source text not null check (source in ('stt','browser','typed')),
  created_at timestamptz not null default now()
);

create table public.speech_analyses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  measured jsonb not null,               -- directly measured metrics (wpm, pauses, fillers)
  ai_report jsonb not null,              -- AI qualitative assessment
  model text not null,
  created_at timestamptz not null default now()
);

create table public.performance_scores (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  score int not null check (score between 0 and 100),
  basis text not null check (basis in ('measured','transcript','ai')),
  explanation text not null,
  created_at timestamptz not null default now()
);
create index on public.performance_scores (user_id, category, created_at desc);
create index on public.performance_scores (session_id);

create table public.detailed_feedback (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.practice_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('strength','weakness','suggestion','exercise')),
  issue text not null,
  evidence text,
  fix text,
  example text,
  created_at timestamptz not null default now()
);
create index on public.detailed_feedback (session_id);

create table public.speaking_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  metric text,
  target numeric,
  done boolean not null default false,
  due_date date,
  created_at timestamptz not null default now()
);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  code text not null,
  unlocked_at timestamptz not null default now(),
  unique (user_id, code)
);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  format text not null,
  difficulty text not null check (difficulty in ('Easy','Medium','Hard')),
  time_limit_seconds int not null,
  prompt text
);

create table public.user_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id uuid not null references public.challenges(id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  best_score int check (best_score between 0 and 100),
  updated_at timestamptz not null default now(),
  unique (user_id, challenge_id)
);

create table public.coach_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index on public.coach_conversations (user_id, created_at);

-- Auto-create a profile on signup
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row Level Security: every private table is owner-only.
do $$
declare t text;
begin
  foreach t in array array['practice_sessions','recordings','transcripts','speech_analyses',
    'performance_scores','detailed_feedback','speaking_goals','achievements',
    'user_challenges','coach_conversations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s_owner" on public.%1$I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy profiles_owner on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

alter table public.challenges enable row level security;
create policy challenges_read on public.challenges for select to authenticated using (true);

-- Private recordings bucket; objects live under {user_id}/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recordings','recordings', false, 26214400,
  array['audio/webm','audio/mp4','audio/mpeg','audio/wav','audio/ogg','audio/x-m4a'])
on conflict (id) do nothing;

create policy recordings_owner_rw on storage.objects for all to authenticated
  using (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text);
