-- KO'ZIM — PostgreSQL (Supabase) to'liq sxemasi
-- Spec 11.1 + Biznes-model 2.0 (M1-M8) jadvallari

create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint unique not null,
  telegram_username text,
  phone text unique,
  web_client_id text unique,
  link_code text,
  link_code_expires_at timestamptz,
  lang text not null default 'uz-latn',
  created_at timestamptz not null default now(),
  consent_at timestamptz,
  voice_train_consent boolean not null default false,
  large_font boolean not null default false
);

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  display_name text,
  birth_year int,
  uses_glasses boolean,
  created_at timestamptz not null default now()
);

create table if not exists organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,                         -- 'school' | 'mahalla' | 'policlinic' | 'company'
  region text not null,
  invite_code text unique not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists org_members (
  org_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null default 'operator',      -- 'admin' | 'operator'
  primary key (org_id, user_id)
);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  org_id uuid references organizations(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  distance_mm int,
  px_per_mm numeric,
  input_mode text not null default 'voice',   -- 'voice' | 'buttons' | 'mixed'
  overall text,                               -- 'green' | 'yellow' | 'red' | 'emergency'
  app_version text
);

create table if not exists test_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  test_code text not null,                    -- 'va' | 'va_letters' | 'color' | 'astig' | 'amsler' | 'near' | 'survey'
  eye text not null,                          -- 'OD' | 'OS' | 'OU'
  distance_mm int,
  payload jsonb not null,
  score jsonb,
  severity text,
  created_at timestamptz not null default now()
);

create table if not exists voice_trials (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  expected text,
  recognized text,
  confidence numeric,
  engine text,
  latency_ms int,
  fallback_used boolean not null default false,
  user_corrected boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists audio_samples (
  id uuid primary key default gen_random_uuid(),
  speaker_hash text not null,
  label text not null,
  storage_path text not null,
  age_group text,
  gender text,
  region text,
  device text,
  noise text,
  consent_version text not null,
  created_at timestamptz not null default now()
);

create table if not exists partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null,                         -- 'clinic' | 'optika' | 'public_policlinic'
  region text not null,
  address text not null,
  phone text,
  working_hours text,
  price_tier text,
  is_paid_partner boolean not null default false,
  telegram_chat_id bigint,
  created_at timestamptz not null default now()
);

create table if not exists referrals (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  partner_id uuid not null references partners(id) on delete cascade,
  status text not null default 'sent',        -- 'sent' | 'seen' | 'attended' | 'no_show' | 'cancelled'
  consent_share boolean not null default false,
  patient_name text,
  contact_phone text,
  confirm_code text unique not null,
  created_at timestamptz not null default now(),
  attended_at timestamptz
);

create table if not exists followups (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  due_at timestamptz not null,
  kind text not null,                         -- 'annual' | 'recheck_1m' | 'urgent_1w' | 'visit_feedback'
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists eye_exercise_logs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  exercise_code text not null,                -- '20_20_20' | 'palming' | 'figure8' | 'near_far' | 'blink_reset'
  duration_seconds int not null default 30,
  cycles_completed int not null default 1,
  completed_at timestamptz not null default now()
);

-- Indekslar
create index if not exists idx_profiles_user_id on profiles(user_id);
create index if not exists idx_sessions_profile_id on sessions(profile_id);
create index if not exists idx_sessions_org_id on sessions(org_id);
create index if not exists idx_test_results_session_id on test_results(session_id);
create index if not exists idx_voice_trials_session_id on voice_trials(session_id);
create index if not exists idx_referrals_session_id on referrals(session_id);
create index if not exists idx_referrals_partner_id on referrals(partner_id);
create index if not exists idx_followups_profile_id on followups(profile_id);

-- RLS
alter table users enable row level security;
alter table profiles enable row level security;
alter table sessions enable row level security;
alter table test_results enable row level security;
alter table voice_trials enable row level security;
alter table referrals enable row level security;
alter table followups enable row level security;
