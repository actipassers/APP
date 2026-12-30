-- ============================================================
-- ACTIAPP (Supabase) — Table para sa Student Profiles (Phase 3)
-- ============================================================
-- PAANO GAMITIN (para kay IT, one-time lang):
--   1. Buksan ang Supabase project na "ACTIAPP".
--   2. Pumunta sa SQL Editor -> New query.
--   3. I-paste ang file na ito -> Run.
-- Hindi ito awtomatikong tumatakbo sa existing system.
-- Ang staff login (Supabase Auth) ang magiging gatekeeper:
-- basahin lang ng publiko ang mga status = 'posted'.
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.student_profiles (
  id              uuid primary key default gen_random_uuid(),
  passer_id       text,                                   -- mula sa Google Sheets `passers.passer_id` (optional)
  full_name       text not null,
  program_code    text not null default 'OTHER',          -- NCB | CJB | CFRS | CPS | OTHER
  program_other   text,                                   -- pangalan kung "Iba pa"
  batch           text,                                   -- hal. 'Batch 154'
  headline        text,
  bio             text,
  testimonial     text,
  skills          text[] not null default '{}',
  photo_url       text,                                   -- public URL lang (Drive/Blogger/Storage)
  lms_url         text,
  labels          text[] not null default '{}',
  status          text not null default 'draft'
                    check (status in ('draft','ready','posted')),
  blogger_post_id text,                                   -- id ng post sa Blogger (g mula sa API)
  blogger_url     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Isa lang na profile per passer (kung may passer_id)
create unique index if not exists student_profiles_passer_unique
  on public.student_profiles (passer_id)
  where passer_id is not null;

create index if not exists student_profiles_status_idx
  on public.student_profiles (status);

-- Panatilihing updated ang updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists student_profiles_touch on public.student_profiles;
create trigger student_profiles_touch
  before update on public.student_profiles
  for each row execute function public.touch_updated_at();

-- ============================================================
-- Row Level Security: staff (naka-login) ang makakapag-edit;
-- ang publiko ay makakabasa lang ng mga 'posted'.
-- ============================================================
alter table public.student_profiles enable row level security;

drop policy if exists "public can view posted profiles" on public.student_profiles;
create policy "public can view posted profiles"
  on public.student_profiles for select
  using (status = 'posted');

drop policy if exists "logged-in staff can manage profiles" on public.student_profiles;
create policy "logged-in staff can manage profiles"
  on public.student_profiles for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');
