-- ============================================================
-- ACTIAPP (Supabase) — student_profiles para sa Control Center (Phase 2)
-- ============================================================
-- PAANO: Supabase project "ACTIAPP" -> SQL Editor -> New query
--        -> i-paste ito -> Run. (One-time lang, para kay IT.)
-- Hindi ito awtomatikong tumatakbo. Ang staff login ang gatekeeper:
-- publiko ay makakabasa lang ng mga pumasa (exam_result='passed'
-- at deleted_at is null). Ang password ay naka-HASH dito (hindi plain).
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.student_profiles (
  id                  uuid primary key default gen_random_uuid(),
  qr_token            text not null unique default gen_random_uuid()::text,
  page_slug           text unique,                         -- hal. 'ncb/batch-154/juan-dela-cruz' (page URL; QR ay dito nakaturo)
  full_name           text not null,
  program_code        text not null default 'OTHER',
  program_other       text,
  batch               text,
  -- Exam result: lahat ng nasa exam list ay may record + QR muna
  exam_result         text not null default 'pending'
                        check (exam_result in ('passed','failed','pending')),
  address             text,                                -- para sa QR verification
  email               text,                                -- internal lang
  membership_number   text,                                -- Cert. No.
  final_grade         text,
  date_of_membership  date,
  valid_until         date,                                -- computed: +2 years
  membership_status   text not null default 'Pending',
  password_hash       text,                                -- hash lang, HINDI plain password
  photo_url           text,                                -- public Drive/Storage URL
  deleted_at          timestamptz,                         -- soft-delete (Basura) ng bumagsak/nabura
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists student_profiles_result_idx
  on public.student_profiles (exam_result, deleted_at);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists student_profiles_touch on public.student_profiles;
create trigger student_profiles_touch
  before update on public.student_profiles
  for each row execute function public.touch_updated_at();

alter table public.student_profiles enable row level security;

-- Publiko: makikita lang via QR ang mga PUMASA na hindi nabura
drop policy if exists "public can view passed profiles" on public.student_profiles;
create policy "public can view passed profiles"
  on public.student_profiles for select
  using (exam_result = 'passed' and deleted_at is null);

-- Staff (naka-login): full access
drop policy if exists "logged-in staff can manage students" on public.student_profiles;
create policy "logged-in staff can manage students"
  on public.student_profiles for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');
