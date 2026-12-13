-- ============================================================================
-- KUPIDO — Schema completo para Supabase (Auth + Perfis + Matches + Chat + Fotos)
-- Cole este script no Supabase Dashboard -> SQL Editor -> New Query e execute.
-- ============================================================================

-- 1. Extensão para geração de UUIDs
create extension if not exists "pgcrypto";

-- 2. Tabela de perfis (ligada 1:1 com auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  display_name text not null default '',
  dob date not null default '1999-05-14',
  gender text not null default 'Feminino' check (gender in ('Masculino', 'Feminino', 'Outro')),
  country text not null default 'MZ',
  city text not null default '',
  phone text not null default '',
  email text not null default '',

  profile_photo_url text,
  gallery_photos text[] not null default '{}',
  bio text not null default '',
  profession text not null default '',
  education text not null default '',
  languages text[] not null default array['Português'],

  looking_for text not null default 'Namoro sério' check (
    looking_for in (
      'Namoro sério',
      'Relacionamento casual',
      'Amizade',
      'Conhecer pessoas novas',
      'Casamento'
    )
  ),
  interested_in text not null default 'Homens' check (interested_in in ('Homens', 'Mulheres', 'Ambos')),
  min_age integer not null default 22 check (min_age >= 18 and min_age <= 99),
  max_age integer not null default 35 check (max_age >= 18 and max_age <= 99),
  max_distance_km integer not null default 30 check (max_distance_km >= 5 and max_distance_km <= 150),

  interests text[] not null default '{}',
  personality text not null default 'Equilibrado' check (
    personality in ('Introvertido', 'Extrovertido', 'Equilibrado')
  ),
  has_children text not null default 'Não' check (has_children in ('Sim', 'Não')),
  smokes text not null default 'Não' check (smokes in ('Sim', 'Não')),
  drinks text not null default 'Socialmente' check (drinks in ('Socialmente', 'Não')),

  accepted_terms boolean not null default false,
  accepted_privacy boolean not null default false,
  allow_chat_images boolean not null default false,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists last_seen_at timestamptz not null default now();
alter table public.profiles add column if not exists allow_chat_images boolean not null default false;

-- 3. Tabela de gostos / passes (swipes)
create table if not exists public.swipes (
  id uuid primary key default gen_random_uuid(),
  swiper_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  liked boolean not null,
  is_super boolean not null default false,
  created_at timestamptz not null default now(),
  constraint swipes_no_self check (swiper_id <> target_id),
  constraint swipes_unique_pair unique (swiper_id, target_id)
);

alter table public.swipes add column if not exists is_super boolean not null default false;

-- 4. Tabela de matches mútuos
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint matches_ordered_pair check (user_a < user_b),
  constraint matches_unique_pair unique (user_a, user_b)
);

-- 5. Tabela de mensagens do chat
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0),
  media_url text,
  media_expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.messages add column if not exists media_url text;
alter table public.messages add column if not exists media_expires_at timestamptz;

-- 5.1. Tabela de utilizadores bloqueados
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint blocks_no_self check (blocker_id <> blocked_id),
  constraint blocks_unique_pair unique (blocker_id, blocked_id)
);

-- 5.2. Tabela de denúncias de segurança
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text not null default '',
  created_at timestamptz not null default now(),
  constraint reports_no_self check (reporter_id <> reported_id)
);

-- 5.3. Tabela de sessões do jogo de sintonia
create table if not exists public.game_sessions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  played_at timestamptz not null default now()
);

-- 5.4. Momentos Kupido (publicações com duração de 24h, reações, comentários e desafios diários)
create table if not exists public.moments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'thought' check (kind in ('photo', 'video', 'thought', 'question_answer')),
  content text not null default '' check (char_length(content) <= 800),
  media_url text,
  media_type text check (media_type is null or media_type in ('image', 'video')),
  mood text not null default '',
  question_key text,
  question_prompt text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint moments_non_empty check (char_length(trim(content)) > 0 or media_url is not null)
);

alter table public.moments
  add column if not exists expires_at timestamptz not null default (now() + interval '24 hours');

create table if not exists public.moment_reactions (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references public.moments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (reaction in ('heart', 'fire', 'laugh', 'spark')),
  created_at timestamptz not null default now(),
  constraint moment_reactions_unique unique (moment_id, user_id)
);

create table if not exists public.moment_comments (
  id uuid primary key default gen_random_uuid(),
  moment_id uuid not null references public.moments(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_comment_id uuid references public.moment_comments(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_challenge_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  challenge_date date not null default current_date,
  challenge_id text not null,
  completed_at timestamptz not null default now(),
  constraint daily_challenge_claims_unique unique (user_id, challenge_date, challenge_id)
);

-- 6. Índices para performance
create index if not exists idx_profiles_gender_city on public.profiles (gender, city);
create index if not exists idx_profiles_last_seen on public.profiles (last_seen_at desc);
create index if not exists idx_swipes_swiper on public.swipes (swiper_id);
create index if not exists idx_swipes_target on public.swipes (target_id, liked);
create index if not exists idx_matches_users on public.matches (user_a, user_b);
create index if not exists idx_messages_match_created on public.messages (match_id, created_at);
create index if not exists idx_blocks_pair on public.blocks (blocker_id, blocked_id);
create index if not exists idx_reports_reporter on public.reports (reporter_id);
create index if not exists idx_game_sessions_active_played on public.game_sessions (is_active, played_at desc);
create index if not exists idx_moments_created on public.moments (created_at desc);
create index if not exists idx_moments_expires_at on public.moments (expires_at);
create index if not exists idx_moments_author_created on public.moments (author_id, created_at desc);
create index if not exists idx_moment_reactions_moment on public.moment_reactions (moment_id);
create index if not exists idx_moment_comments_moment_created on public.moment_comments (moment_id, created_at asc);
create index if not exists idx_daily_challenges_user_date on public.daily_challenge_claims (user_id, challenge_date desc);

-- 5.5. Salas de Conversa públicas e Eventos
create table if not exists public.chat_rooms (
  id text primary key,
  name text not null,
  description text not null default '',
  category text not null default 'Social',
  emoji text not null default '💬',
  is_event boolean not null default false,
  host_id uuid references public.profiles(id) on delete set null,
  starts_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.chat_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 800),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_room_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.chat_room_messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null check (reaction in ('heart', 'laugh', 'fire', 'clap')),
  created_at timestamptz not null default now(),
  constraint chat_room_message_reactions_unique unique (message_id, user_id)
);

-- 5.6. Sistema de Kupido Points, Níveis e Recompensas
create table if not exists public.user_points_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_type text not null check (
    action_type in (
      'daily_checkin',
      'join_room',
      'moment_post',
      'tod_round',
      'quiz',
      'speed_date',
      'win_game',
      'host_event',
      'positive_reaction'
    )
  ),
  points integer not null check (points > 0),
  dedup_key text not null,
  created_at timestamptz not null default now(),
  constraint user_points_events_unique unique (user_id, dedup_key)
);

alter table public.user_points_events
  drop constraint if exists user_points_events_action_type_check;

alter table public.user_points_events
  add constraint user_points_events_action_type_check check (
    action_type in (
      'daily_checkin',
      'join_room',
      'moment_post',
      'tod_round',
      'quiz',
      'speed_date',
      'win_game',
      'host_event',
      'positive_reaction'
    )
  );

create table if not exists public.user_rewards (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  points integer not null default 0,
  equipped_badge text not null default 'curioso',
  equipped_frame text not null default 'none',
  equipped_title text not null default 'Novo por aqui',
  room_highlight boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists idx_chat_room_messages_room_created on public.chat_room_messages (room_id, created_at desc);
create index if not exists idx_chat_room_reactions_msg on public.chat_room_message_reactions (message_id);
create index if not exists idx_user_points_events_user on public.user_points_events (user_id, created_at desc);

-- 5.7. Speed Dating (fila em tempo real, sessões de 2 minutos e decisão mútua)
create table if not exists public.speed_dating_queue (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  my_gender text not null check (my_gender in ('Masculino', 'Feminino', 'Outro')),
  looking_for_gender text not null check (looking_for_gender in ('Homens', 'Mulheres', 'Ambos')),
  status text not null default 'waiting' check (status in ('waiting', 'matched', 'left')),
  session_id uuid,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists public.speed_dating_sessions (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'deciding', 'matched', 'ended')),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null default (now() + interval '2 minutes'),
  decision_a text check (decision_a in ('like', 'pass')),
  decision_b text check (decision_b in ('like', 'pass')),
  created_match_id uuid references public.matches(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint speed_dating_distinct_users check (user_a <> user_b)
);

create table if not exists public.speed_dating_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.speed_dating_sessions(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 800),
  created_at timestamptz not null default now()
);

create index if not exists idx_speed_dating_queue_status_seen on public.speed_dating_queue (status, last_seen_at desc);
create index if not exists idx_speed_dating_sessions_users on public.speed_dating_sessions (user_a, user_b, created_at desc);
create index if not exists idx_speed_dating_messages_session on public.speed_dating_messages (session_id, created_at asc);

insert into public.chat_rooms (id, name, description, category, emoji, is_event)
values
  ('amor', 'Conversas sobre Amor', 'Relacionamentos, sentimentos e histórias do coração.', 'Amor', '❤️', false),
  ('musica', 'Amantes de Música', 'Música, playlists, concertos e artistas favoritos.', 'Música', '🎵', false),
  ('futebol', 'Futebol', 'Clubes, jogos ao vivo, golos e resenha desportiva.', 'Futebol', '⚽', false),
  ('viagens', 'Viagens', 'Lugares incríveis, praias, roteiros e experiências.', 'Viagens', '✈️', false),
  ('humor', 'Humor', 'Piadas, memes, histórias engraçadas e boa disposição.', 'Humor', '😂', false),
  ('noite', 'Conversas da Noite', 'Conversas livres para relaxar e partilhar ideias.', 'Noite', '🌙', false),
  ('conhecer', 'Conhecer Pessoas', 'Apresente-se, faça amizades e encontre sintonia.', 'Social', '💬', false)
on conflict (id) do nothing;

-- 7. Trigger para atualizar updated_at automaticamente
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 8. Trigger para gravar o perfil em public.profiles logo no momento do registo (auth.users)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb;
begin
  meta := coalesce(new.raw_user_meta_data->'kupido_profile', '{}'::jsonb);

  insert into public.profiles (
    id,
    full_name,
    display_name,
    dob,
    gender,
    country,
    city,
    phone,
    email,
    bio,
    profession,
    education,
    languages,
    looking_for,
    interested_in,
    min_age,
    max_age,
    max_distance_km,
    interests,
    personality,
    has_children,
    smokes,
    drinks,
    accepted_terms,
    accepted_privacy
  )
  values (
    new.id,
    coalesce(nullif(meta->>'fullName', ''), nullif(new.raw_user_meta_data->>'full_name', ''), ''),
    coalesce(nullif(meta->>'displayName', ''), nullif(new.raw_user_meta_data->>'display_name', ''), split_part(coalesce(new.email, 'Kupido'), '@', 1)),
    coalesce(nullif(meta->>'dob', '')::date, '1999-05-14'::date),
    case when meta->>'gender' in ('Masculino', 'Feminino', 'Outro') then meta->>'gender' else 'Feminino' end,
    coalesce(nullif(meta->>'country', ''), 'MZ'),
    coalesce(meta->>'city', ''),
    coalesce(nullif(meta->>'phone', ''), coalesce(new.phone, '')),
    coalesce(nullif(meta->>'email', ''), coalesce(new.email, '')),
    coalesce(meta->>'bio', ''),
    coalesce(meta->>'profession', ''),
    coalesce(meta->>'education', ''),
    coalesce((select array_agg(x) from jsonb_array_elements_text(meta->'languages') as x), array['Português']),
    case when meta->>'lookingFor' in ('Namoro sério', 'Relacionamento casual', 'Amizade', 'Conhecer pessoas novas', 'Casamento') then meta->>'lookingFor' else 'Namoro sério' end,
    case when meta->>'interestedIn' in ('Homens', 'Mulheres', 'Ambos') then meta->>'interestedIn' else 'Homens' end,
    greatest(18, least(99, coalesce((meta->>'minAge')::integer, 22))),
    greatest(18, least(99, coalesce((meta->>'maxAge')::integer, 35))),
    greatest(5, least(150, coalesce((meta->>'maxDistanceKm')::integer, 30))),
    coalesce((select array_agg(x) from jsonb_array_elements_text(meta->'interests') as x), '{}'::text[]),
    case when meta->>'personality' in ('Introvertido', 'Extrovertido', 'Equilibrado') then meta->>'personality' else 'Equilibrado' end,
    case when meta->>'hasChildren' in ('Sim', 'Não') then meta->>'hasChildren' else 'Não' end,
    case when meta->>'smokes' in ('Sim', 'Não') then meta->>'smokes' else 'Não' end,
    case when meta->>'drinks' in ('Socialmente', 'Não') then meta->>'drinks' else 'Socialmente' end,
    coalesce((meta->>'acceptTerms')::boolean, false),
    coalesce((meta->>'acceptPrivacy')::boolean, false)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 9. Trigger para criar match automaticamente quando há gosto mútuo
create or replace function public.handle_mutual_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  u1 uuid;
  u2 uuid;
begin
  if new.liked = true then
    if exists (
      select 1
      from public.swipes s
      where s.swiper_id = new.target_id
        and s.target_id = new.swiper_id
        and s.liked = true
    ) then
      if new.swiper_id < new.target_id then
        u1 := new.swiper_id;
        u2 := new.target_id;
      else
        u1 := new.target_id;
        u2 := new.swiper_id;
      end if;

      insert into public.matches (user_a, user_b)
      values (u1, u2)
      on conflict (user_a, user_b) do nothing;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_handle_mutual_like on public.swipes;
create trigger trg_handle_mutual_like
  after insert or update on public.swipes
  for each row execute function public.handle_mutual_like();

-- 10. Permissões de schema e tabelas (GRANT) + Row Level Security (RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.swipes to authenticated;
grant select, delete on table public.matches to authenticated;
grant select, insert, delete on table public.messages to authenticated;
grant select, insert, delete on table public.blocks to authenticated;
grant select, insert on table public.reports to authenticated;
grant select, insert, update, delete on table public.game_sessions to authenticated;
grant select, insert, update, delete on table public.moments to authenticated;
grant select, insert, update, delete on table public.moment_reactions to authenticated;
grant select, insert, delete on table public.moment_comments to authenticated;
grant select, insert, delete on table public.daily_challenge_claims to authenticated;
grant select, insert, delete on table public.chat_rooms to authenticated;
grant select, insert, delete on table public.chat_room_messages to authenticated;
grant select, insert, update, delete on table public.chat_room_message_reactions to authenticated;
grant select on table public.user_points_events to authenticated;
grant select, insert, update on table public.user_rewards to authenticated;
grant select, delete on table public.speed_dating_queue to authenticated;
grant select on table public.speed_dating_sessions to authenticated;
grant select, insert on table public.speed_dating_messages to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.profiles enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.game_sessions enable row level security;
alter table public.moments enable row level security;
alter table public.moment_reactions enable row level security;
alter table public.moment_comments enable row level security;
alter table public.daily_challenge_claims enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.chat_room_messages enable row level security;
alter table public.chat_room_message_reactions enable row level security;
alter table public.user_points_events enable row level security;
alter table public.user_rewards enable row level security;
alter table public.speed_dating_queue enable row level security;
alter table public.speed_dating_sessions enable row level security;
alter table public.speed_dating_messages enable row level security;

-- Políticas de segurança para PROFILES
drop policy if exists "Perfis visíveis para utilizadores autenticados" on public.profiles;
create policy "Perfis visíveis para utilizadores autenticados"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Utilizador cria apenas o próprio perfil" on public.profiles;
create policy "Utilizador cria apenas o próprio perfil"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Utilizador atualiza apenas o próprio perfil" on public.profiles;
create policy "Utilizador atualiza apenas o próprio perfil"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Utilizador apaga apenas o próprio perfil" on public.profiles;
create policy "Utilizador apaga apenas o próprio perfil"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- Políticas de segurança para SWIPES (vê os próprios gostos enviados e quem gostou de si)
drop policy if exists "Utilizador vê os próprios swipes" on public.swipes;
create policy "Utilizador vê os próprios swipes"
  on public.swipes for select
  to authenticated
  using (auth.uid() = swiper_id or auth.uid() = target_id);

drop policy if exists "Utilizador regista apenas os próprios swipes" on public.swipes;
create policy "Utilizador regista apenas os próprios swipes"
  on public.swipes for insert
  to authenticated
  with check (auth.uid() = swiper_id);

drop policy if exists "Utilizador atualiza apenas os próprios swipes" on public.swipes;
create policy "Utilizador atualiza apenas os próprios swipes"
  on public.swipes for update
  to authenticated
  using (auth.uid() = swiper_id)
  with check (auth.uid() = swiper_id);

drop policy if exists "Utilizador apaga apenas os próprios passes" on public.swipes;
create policy "Utilizador apaga apenas os próprios passes"
  on public.swipes for delete
  to authenticated
  using (auth.uid() = swiper_id and liked = false);

-- Políticas de segurança para MATCHES
drop policy if exists "Utilizador vê apenas os seus matches" on public.matches;
create policy "Utilizador vê apenas os seus matches"
  on public.matches for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Utilizador pode desfazer os próprios matches" on public.matches;
create policy "Utilizador pode desfazer os próprios matches"
  on public.matches for delete
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

-- Políticas de segurança para MESSAGES
drop policy if exists "Utilizador lê mensagens dos seus matches" on public.messages;
create policy "Utilizador lê mensagens dos seus matches"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "Utilizador envia mensagens nos seus matches" on public.messages;
create policy "Utilizador envia mensagens nos seus matches"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

drop policy if exists "Utilizador pode limpar mensagens dos seus matches" on public.messages;
create policy "Utilizador pode limpar mensagens dos seus matches"
  on public.messages for delete
  to authenticated
  using (
    exists (
      select 1 from public.matches m
      where m.id = messages.match_id
        and (m.user_a = auth.uid() or m.user_b = auth.uid())
    )
  );

-- Políticas de segurança para BLOCKS
drop policy if exists "Utilizador vê bloqueios que envolvem a própria conta" on public.blocks;
create policy "Utilizador vê bloqueios que envolvem a própria conta"
  on public.blocks for select
  to authenticated
  using (auth.uid() = blocker_id or auth.uid() = blocked_id);

drop policy if exists "Utilizador cria apenas os próprios bloqueios" on public.blocks;
create policy "Utilizador cria apenas os próprios bloqueios"
  on public.blocks for insert
  to authenticated
  with check (auth.uid() = blocker_id);

drop policy if exists "Utilizador remove apenas os próprios bloqueios" on public.blocks;
create policy "Utilizador remove apenas os próprios bloqueios"
  on public.blocks for delete
  to authenticated
  using (auth.uid() = blocker_id);

-- Políticas de segurança para REPORTS
drop policy if exists "Utilizador vê apenas as próprias denúncias" on public.reports;
create policy "Utilizador vê apenas as próprias denúncias"
  on public.reports for select
  to authenticated
  using (auth.uid() = reporter_id);

drop policy if exists "Utilizador envia denúncias pela própria conta" on public.reports;
create policy "Utilizador envia denúncias pela própria conta"
  on public.reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

-- Políticas de segurança para GAME_SESSIONS
drop policy if exists "Sessões do jogo visíveis para utilizadores autenticados" on public.game_sessions;
create policy "Sessões do jogo visíveis para utilizadores autenticados"
  on public.game_sessions for select
  to authenticated
  using (true);

drop policy if exists "Utilizador cria apenas a própria sessão do jogo" on public.game_sessions;
create policy "Utilizador cria apenas a própria sessão do jogo"
  on public.game_sessions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador atualiza apenas a própria sessão do jogo" on public.game_sessions;
create policy "Utilizador atualiza apenas a própria sessão do jogo"
  on public.game_sessions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador apaga apenas a própria sessão do jogo" on public.game_sessions;
create policy "Utilizador apaga apenas a própria sessão do jogo"
  on public.game_sessions for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de segurança para MOMENTS (apenas publicações dentro das 24h ficam visíveis)
drop policy if exists "Momentos visíveis para utilizadores autenticados" on public.moments;
create policy "Momentos visíveis para utilizadores autenticados"
  on public.moments for select
  to authenticated
  using (expires_at > now() and created_at > now() - interval '24 hours');

drop policy if exists "Utilizador publica apenas pela própria conta" on public.moments;
create policy "Utilizador publica apenas pela própria conta"
  on public.moments for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Utilizador atualiza apenas as próprias publicações" on public.moments;
create policy "Utilizador atualiza apenas as próprias publicações"
  on public.moments for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "Utilizador apaga apenas as próprias publicações" on public.moments;
create policy "Utilizador apaga apenas as próprias publicações"
  on public.moments for delete
  to authenticated
  using (auth.uid() = author_id);

-- Políticas de segurança para MOMENT_REACTIONS
drop policy if exists "Reações visíveis para utilizadores autenticados" on public.moment_reactions;
create policy "Reações visíveis para utilizadores autenticados"
  on public.moment_reactions for select
  to authenticated
  using (
    exists (
      select 1 from public.moments m
      where m.id = moment_reactions.moment_id
        and m.expires_at > now()
        and m.created_at > now() - interval '24 hours'
    )
  );

drop policy if exists "Utilizador regista apenas a própria reação" on public.moment_reactions;
create policy "Utilizador regista apenas a própria reação"
  on public.moment_reactions for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.moments m
      where m.id = moment_reactions.moment_id
        and m.expires_at > now()
        and m.created_at > now() - interval '24 hours'
    )
  );

drop policy if exists "Utilizador atualiza apenas a própria reação" on public.moment_reactions;
create policy "Utilizador atualiza apenas a própria reação"
  on public.moment_reactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador remove apenas a própria reação" on public.moment_reactions;
create policy "Utilizador remove apenas a própria reação"
  on public.moment_reactions for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de segurança para MOMENT_COMMENTS
drop policy if exists "Comentários visíveis para utilizadores autenticados" on public.moment_comments;
create policy "Comentários visíveis para utilizadores autenticados"
  on public.moment_comments for select
  to authenticated
  using (
    exists (
      select 1 from public.moments m
      where m.id = moment_comments.moment_id
        and m.expires_at > now()
        and m.created_at > now() - interval '24 hours'
    )
  );

drop policy if exists "Utilizador comenta apenas pela própria conta" on public.moment_comments;
create policy "Utilizador comenta apenas pela própria conta"
  on public.moment_comments for insert
  to authenticated
  with check (
    auth.uid() = author_id
    and exists (
      select 1 from public.moments m
      where m.id = moment_comments.moment_id
        and m.expires_at > now()
        and m.created_at > now() - interval '24 hours'
    )
  );

drop policy if exists "Utilizador apaga apenas os próprios comentários" on public.moment_comments;
create policy "Utilizador apaga apenas os próprios comentários"
  on public.moment_comments for delete
  to authenticated
  using (auth.uid() = author_id);

-- Políticas de segurança para DAILY_CHALLENGE_CLAIMS
drop policy if exists "Utilizador vê apenas os próprios desafios" on public.daily_challenge_claims;
create policy "Utilizador vê apenas os próprios desafios"
  on public.daily_challenge_claims for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Utilizador regista apenas os próprios desafios" on public.daily_challenge_claims;
create policy "Utilizador regista apenas os próprios desafios"
  on public.daily_challenge_claims for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador remove apenas os próprios desafios" on public.daily_challenge_claims;
create policy "Utilizador remove apenas os próprios desafios"
  on public.daily_challenge_claims for delete
  to authenticated
  using (auth.uid() = user_id);

-- Políticas de segurança para SALAS DE CONVERSA E KUPIDO POINTS
drop policy if exists "Salas visíveis para utilizadores autenticados" on public.chat_rooms;
create policy "Salas visíveis para utilizadores autenticados"
  on public.chat_rooms for select
  to authenticated
  using (true);

drop policy if exists "Utilizador autenticado pode criar sala de evento" on public.chat_rooms;
create policy "Utilizador autenticado pode criar sala de evento"
  on public.chat_rooms for insert
  to authenticated
  with check (auth.uid() = host_id and is_event = true);

drop policy if exists "Anfitrião pode apagar o próprio evento" on public.chat_rooms;
create policy "Anfitrião pode apagar o próprio evento"
  on public.chat_rooms for delete
  to authenticated
  using (auth.uid() = host_id and is_event = true);

drop policy if exists "Mensagens das salas visíveis para autenticados" on public.chat_room_messages;
create policy "Mensagens das salas visíveis para autenticados"
  on public.chat_room_messages for select
  to authenticated
  using (true);

drop policy if exists "Utilizador envia mensagens na sala apenas pela própria conta" on public.chat_room_messages;
create policy "Utilizador envia mensagens na sala apenas pela própria conta"
  on public.chat_room_messages for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "Utilizador apaga apenas as próprias mensagens na sala" on public.chat_room_messages;
create policy "Utilizador apaga apenas as próprias mensagens na sala"
  on public.chat_room_messages for delete
  to authenticated
  using (auth.uid() = sender_id);

drop policy if exists "Reações das salas visíveis para autenticados" on public.chat_room_message_reactions;
create policy "Reações das salas visíveis para autenticados"
  on public.chat_room_message_reactions for select
  to authenticated
  using (true);

drop policy if exists "Utilizador regista apenas a própria reação na sala" on public.chat_room_message_reactions;
create policy "Utilizador regista apenas a própria reação na sala"
  on public.chat_room_message_reactions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador atualiza apenas a própria reação na sala" on public.chat_room_message_reactions;
create policy "Utilizador atualiza apenas a própria reação na sala"
  on public.chat_room_message_reactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador remove apenas a própria reação na sala" on public.chat_room_message_reactions;
create policy "Utilizador remove apenas a própria reação na sala"
  on public.chat_room_message_reactions for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Utilizador vê apenas o próprio histórico de pontos" on public.user_points_events;
create policy "Utilizador vê apenas o próprio histórico de pontos"
  on public.user_points_events for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Recompensas e emblemas visíveis para autenticados" on public.user_rewards;
create policy "Recompensas e emblemas visíveis para autenticados"
  on public.user_rewards for select
  to authenticated
  using (true);

drop policy if exists "Utilizador inicializa apenas as próprias recompensas" on public.user_rewards;
create policy "Utilizador inicializa apenas as próprias recompensas"
  on public.user_rewards for insert
  to authenticated
  with check (auth.uid() = user_id and points = 0);

drop policy if exists "Utilizador atualiza apenas escolhas estéticas próprias" on public.user_rewards;
create policy "Utilizador atualiza apenas escolhas estéticas próprias"
  on public.user_rewards for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Políticas de segurança para SPEED DATING
drop policy if exists "Utilizador vê apenas a própria entrada na fila de Speed Dating" on public.speed_dating_queue;
create policy "Utilizador vê apenas a própria entrada na fila de Speed Dating"
  on public.speed_dating_queue for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Utilizador remove apenas a própria entrada da fila de Speed Dating" on public.speed_dating_queue;
create policy "Utilizador remove apenas a própria entrada da fila de Speed Dating"
  on public.speed_dating_queue for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Participantes veem apenas as próprias sessões de Speed Dating" on public.speed_dating_sessions;
create policy "Participantes veem apenas as próprias sessões de Speed Dating"
  on public.speed_dating_sessions for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Participantes leem mensagens da própria sessão de Speed Dating" on public.speed_dating_messages;
create policy "Participantes leem mensagens da própria sessão de Speed Dating"
  on public.speed_dating_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.speed_dating_sessions s
      where s.id = speed_dating_messages.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
    )
  );

drop policy if exists "Participantes enviam mensagens durante os 2 minutos ativos" on public.speed_dating_messages;
create policy "Participantes enviam mensagens durante os 2 minutos ativos"
  on public.speed_dating_messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.speed_dating_sessions s
      where s.id = speed_dating_messages.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
        and s.status = 'active'
        and s.ends_at > now()
    )
  );

-- 11. Bucket de armazenamento para fotos de perfil e galeria
insert into storage.buckets (id, name, public)
values ('kupido-photos', 'kupido-photos', true)
on conflict (id) do nothing;

drop policy if exists "Leitura pública das fotos do Kupido" on storage.objects;
create policy "Leitura pública das fotos do Kupido"
  on storage.objects for select
  to public
  using (bucket_id = 'kupido-photos');

drop policy if exists "Utilizador autenticado carrega fotos na própria pasta" on storage.objects;
create policy "Utilizador autenticado carrega fotos na própria pasta"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'kupido-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Utilizador autenticado atualiza as próprias fotos" on storage.objects;
create policy "Utilizador autenticado atualiza as próprias fotos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'kupido-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Utilizador autenticado apaga as próprias fotos" on storage.objects;
create policy "Utilizador autenticado apaga as próprias fotos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'kupido-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 12. Ativar Realtime para mensagens, matches e sessões do jogo
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.profiles;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.matches;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.game_sessions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.moments;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.moment_reactions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.moment_comments;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.chat_rooms;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.chat_room_messages;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.chat_room_message_reactions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.user_rewards;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.speed_dating_queue;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.speed_dating_sessions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.speed_dating_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- 13. Função RPC para o próprio utilizador apagar permanentemente a conta e todos os dados associados
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  delete from auth.users where id = uid;
end;
$$;

grant execute on function public.delete_my_account() to authenticated;

-- 14. Função RPC para criar match automático a partir do jogo de sintonia
create or replace function public.create_game_match(partner_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  u1 uuid;
  u2 uuid;
  resulting_match_id uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  if partner_id is null or partner_id = uid then
    raise exception 'Parceiro inválido para match no jogo.';
  end if;

  if not exists (select 1 from public.profiles where id = partner_id) then
    raise exception 'O perfil selecionado já não está disponível.';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = uid and b.blocked_id = partner_id)
       or (b.blocker_id = partner_id and b.blocked_id = uid)
  ) then
    raise exception 'Não é possível criar match com este utilizador.';
  end if;

  if uid < partner_id then
    u1 := uid;
    u2 := partner_id;
  else
    u1 := partner_id;
    u2 := uid;
  end if;

  insert into public.matches (user_a, user_b)
  values (u1, u2)
  on conflict (user_a, user_b) do nothing;

  select m.id
  into resulting_match_id
  from public.matches m
  where m.user_a = u1 and m.user_b = u2;

  return resulting_match_id;
end;
$$;

grant execute on function public.create_game_match(uuid) to authenticated;

-- 15. Limpeza automática de Momentos após 24 horas (apaga registos expirados + cascata em reações e comentários)
create or replace function public.purge_expired_moments()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer := 0;
begin
  delete from public.moments
  where expires_at <= now()
     or created_at <= now() - interval '24 hours';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

grant execute on function public.purge_expired_moments() to authenticated;

create or replace function public.trg_fn_purge_expired_moments()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.purge_expired_moments();
  return null;
end;
$$;

drop trigger if exists trg_purge_expired_moments_on_insert on public.moments;
create trigger trg_purge_expired_moments_on_insert
  after insert on public.moments
  for each statement execute function public.trg_fn_purge_expired_moments();

-- Limpeza horária automática caso a extensão pg_cron esteja disponível no projeto
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule('kupido-purge-expired-moments');
    exception when others then null;
    end;
    begin
      perform cron.schedule(
        'kupido-purge-expired-moments',
        '0 * * * *',
        'select public.purge_expired_moments();'
      );
    exception when others then null;
    end;
  end if;
end $$;

-- 16. Função RPC autoritativa para atribuir Kupido Points com proteção anti-spam
create or replace function public.award_kupido_points(
  p_action text,
  p_dedup_key text,
  p_target_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid;
  recipient_id uuid;
  pts integer := 0;
  inserted_id uuid;
  new_total integer := 0;
begin
  actor_id := auth.uid();
  if actor_id is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  if p_dedup_key is null or char_length(trim(p_dedup_key)) = 0 then
    raise exception 'Chave de atividade inválida.';
  end if;

  if p_action = 'daily_checkin' then
    pts := 5;
    recipient_id := actor_id;
  elsif p_action = 'join_room' then
    pts := 5;
    recipient_id := actor_id;
  elsif p_action = 'moment_post' then
    pts := 8;
    recipient_id := actor_id;
  elsif p_action = 'tod_round' then
    pts := 8;
    recipient_id := actor_id;
  elsif p_action = 'quiz' then
    pts := 10;
    recipient_id := actor_id;
  elsif p_action = 'speed_date' then
    pts := 10;
    recipient_id := actor_id;
  elsif p_action = 'win_game' then
    pts := 20;
    recipient_id := actor_id;
  elsif p_action = 'host_event' then
    pts := 30;
    recipient_id := actor_id;
  elsif p_action = 'positive_reaction' then
    if p_target_user_id is null or p_target_user_id = actor_id then
      return jsonb_build_object('awarded_points', 0, 'total_points', 0);
    end if;
    pts := 2;
    recipient_id := p_target_user_id;
  else
    raise exception 'Tipo de atividade desconhecido.';
  end if;

  insert into public.user_points_events (user_id, action_type, points, dedup_key)
  values (recipient_id, p_action, pts, trim(p_dedup_key))
  on conflict (user_id, dedup_key) do nothing
  returning id into inserted_id;

  insert into public.user_rewards (user_id, points)
  values (recipient_id, case when inserted_id is not null then pts else 0 end)
  on conflict (user_id) do update
    set points = public.user_rewards.points + case when inserted_id is not null then pts else 0 end,
        updated_at = now()
  returning points into new_total;

  return jsonb_build_object(
    'awarded_points', case when inserted_id is not null then pts else 0 end,
    'total_points', coalesce(new_total, 0)
  );
end;
$$;

grant execute on function public.award_kupido_points(text, text, uuid) to authenticated;

-- Proteção para impedir manipulação direta da coluna points em user_rewards via UPDATE do cliente
create or replace function public.protect_user_rewards_points()
returns trigger
language plpgsql
as $$
begin
  if current_setting('role', true) = 'authenticated' and auth.uid() is not null then
    new.points := old.points;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_protect_user_rewards_points on public.user_rewards;
create trigger trg_protect_user_rewards_points
  before update on public.user_rewards
  for each row execute function public.protect_user_rewards_points();

-- Trigger automático: quando um participante reage positivamente numa sala, o autor recebe +2 Kupido Points
create or replace function public.trg_fn_reward_room_reaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  msg_author uuid;
begin
  select sender_id into msg_author
  from public.chat_room_messages
  where id = new.message_id;

  if msg_author is not null and msg_author <> new.user_id then
    insert into public.user_points_events (user_id, action_type, points, dedup_key)
    values (msg_author, 'positive_reaction', 2, 'room_rx:' || new.message_id::text || ':' || new.user_id::text)
    on conflict (user_id, dedup_key) do nothing;

    if found then
      insert into public.user_rewards (user_id, points)
      values (msg_author, 2)
      on conflict (user_id) do update
        set points = public.user_rewards.points + 2,
            updated_at = now();
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_reward_room_reaction on public.chat_room_message_reactions;
create trigger trg_reward_room_reaction
  after insert on public.chat_room_message_reactions
  for each row execute function public.trg_fn_reward_room_reaction();

-- 17. Funções RPC autoritativas para Speed Dating em tempo real (fila, chat de 2 minutos e match)
create or replace function public.get_speed_dating_waiting_count(p_looking_for text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_my_gender text;
  v_looking_for text;
  v_count integer := 0;
begin
  uid := auth.uid();
  if uid is null then
    return 0;
  end if;

  select gender, interested_in
  into v_my_gender, v_looking_for
  from public.profiles
  where id = uid;

  if p_looking_for in ('Homens', 'Mulheres', 'Ambos') then
    v_looking_for := p_looking_for;
  end if;

  select count(*)::integer
  into v_count
  from public.speed_dating_queue q
  where q.user_id <> uid
    and q.status = 'waiting'
    and q.last_seen_at >= now() - interval '90 seconds'
    and (
      v_looking_for = 'Ambos'
      or (v_looking_for = 'Homens' and q.my_gender = 'Masculino')
      or (v_looking_for = 'Mulheres' and q.my_gender = 'Feminino')
    )
    and (
      q.looking_for_gender = 'Ambos'
      or (q.looking_for_gender = 'Homens' and v_my_gender = 'Masculino')
      or (q.looking_for_gender = 'Mulheres' and v_my_gender = 'Feminino')
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = uid and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = uid)
    );

  return coalesce(v_count, 0);
end;
$$;

grant execute on function public.get_speed_dating_waiting_count(text) to authenticated;

create or replace function public.join_speed_dating_queue(p_looking_for text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_my_gender text;
  v_looking_for text;
  v_existing_session_id uuid;
  v_candidate record;
  v_session_id uuid;
  v_u1 uuid;
  v_u2 uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  select gender, interested_in
  into v_my_gender, v_looking_for
  from public.profiles
  where id = uid;

  if v_my_gender is null then
    raise exception 'Complete o seu perfil antes de entrar no Speed Dating.';
  end if;

  if p_looking_for in ('Homens', 'Mulheres', 'Ambos') then
    v_looking_for := p_looking_for;
  elsif v_looking_for not in ('Homens', 'Mulheres', 'Ambos') then
    v_looking_for := 'Ambos';
  end if;

  -- Limpar entradas antigas na fila (> 90s sem atividade) e marcar sessões expiradas para decisão
  delete from public.speed_dating_queue
  where last_seen_at < now() - interval '90 seconds';

  update public.speed_dating_sessions
  set status = 'deciding'
  where status = 'active'
    and ends_at <= now();

  -- Verificar se já existe uma sessão ativa ou em decisão para este utilizador
  select s.id
  into v_existing_session_id
  from public.speed_dating_sessions s
  where (s.user_a = uid or s.user_b = uid)
    and (
      s.status = 'active'
      or (s.status = 'deciding' and (
        (s.user_a = uid and s.decision_a is null)
        or (s.user_b = uid and s.decision_b is null)
      ))
    )
  order by s.created_at desc
  limit 1;

  if v_existing_session_id is not null then
    return jsonb_build_object('status', 'matched', 'session_id', v_existing_session_id);
  end if;

  -- Procurar outro participante compatível na fila com lock atómico
  select q.user_id, q.my_gender, q.looking_for_gender
  into v_candidate
  from public.speed_dating_queue q
  where q.user_id <> uid
    and q.status = 'waiting'
    and q.last_seen_at >= now() - interval '90 seconds'
    and (
      v_looking_for = 'Ambos'
      or (v_looking_for = 'Homens' and q.my_gender = 'Masculino')
      or (v_looking_for = 'Mulheres' and q.my_gender = 'Feminino')
    )
    and (
      q.looking_for_gender = 'Ambos'
      or (q.looking_for_gender = 'Homens' and v_my_gender = 'Masculino')
      or (q.looking_for_gender = 'Mulheres' and v_my_gender = 'Feminino')
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = uid and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = uid)
    )
    and not exists (
      select 1 from public.matches m
      where (m.user_a = least(uid, q.user_id) and m.user_b = greatest(uid, q.user_id))
    )
    and not exists (
      select 1 from public.speed_dating_sessions s2
      where (
        (s2.user_a = uid and s2.user_b = q.user_id)
        or (s2.user_a = q.user_id and s2.user_b = uid)
      )
      and s2.created_at >= now() - interval '15 minutes'
    )
  order by q.joined_at asc
  limit 1
  for update of q skip locked;

  if v_candidate.user_id is not null then
    v_u1 := least(uid, v_candidate.user_id);
    v_u2 := greatest(uid, v_candidate.user_id);

    insert into public.speed_dating_sessions (user_a, user_b, status, started_at, ends_at)
    values (v_u1, v_u2, 'active', now(), now() + interval '2 minutes')
    returning id into v_session_id;

    insert into public.speed_dating_queue (user_id, my_gender, looking_for_gender, status, session_id, joined_at, last_seen_at)
    values (uid, v_my_gender, v_looking_for, 'matched', v_session_id, now(), now())
    on conflict (user_id) do update
      set my_gender = excluded.my_gender,
          looking_for_gender = excluded.looking_for_gender,
          status = 'matched',
          session_id = v_session_id,
          last_seen_at = now();

    update public.speed_dating_queue
    set status = 'matched',
        session_id = v_session_id,
        last_seen_at = now()
    where user_id = v_candidate.user_id;

    return jsonb_build_object('status', 'matched', 'session_id', v_session_id);
  end if;

  -- Ninguém compatível disponível no instante -> ficar em espera na fila
  insert into public.speed_dating_queue (user_id, my_gender, looking_for_gender, status, session_id, joined_at, last_seen_at)
  values (uid, v_my_gender, v_looking_for, 'waiting', null, now(), now())
  on conflict (user_id) do update
    set my_gender = excluded.my_gender,
        looking_for_gender = excluded.looking_for_gender,
        status = 'waiting',
        session_id = null,
        last_seen_at = now();

  return jsonb_build_object('status', 'waiting', 'session_id', null);
end;
$$;

grant execute on function public.join_speed_dating_queue(text) to authenticated;

create or replace function public.submit_speed_dating_decision(p_session_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_session record;
  v_dec_a text;
  v_dec_b text;
  v_next_status text;
  v_match_id uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  if p_decision not in ('like', 'pass') then
    raise exception 'Decisão inválida.';
  end if;

  select *
  into v_session
  from public.speed_dating_sessions
  where id = p_session_id
  for update;

  if v_session.id is null then
    raise exception 'Sessão de Speed Dating não encontrada.';
  end if;

  if uid <> v_session.user_a and uid <> v_session.user_b then
    raise exception 'Sem permissão para decidir nesta sessão.';
  end if;

  v_dec_a := v_session.decision_a;
  v_dec_b := v_session.decision_b;

  if uid = v_session.user_a then
    v_dec_a := p_decision;
  else
    v_dec_b := p_decision;
  end if;

  if v_dec_a = 'pass' or v_dec_b = 'pass' then
    v_next_status := 'ended';
    v_match_id := null;
  elsif v_dec_a = 'like' and v_dec_b = 'like' then
    v_next_status := 'matched';

    insert into public.matches (user_a, user_b)
    values (least(v_session.user_a, v_session.user_b), greatest(v_session.user_a, v_session.user_b))
    on conflict (user_a, user_b) do nothing;

    select m.id
    into v_match_id
    from public.matches m
    where m.user_a = least(v_session.user_a, v_session.user_b)
      and m.user_b = greatest(v_session.user_a, v_session.user_b);

    -- Registar gostos positivos para consistência com o sistema de swipes
    insert into public.swipes (swiper_id, target_id, liked)
    values (v_session.user_a, v_session.user_b, true),
           (v_session.user_b, v_session.user_a, true)
    on conflict (swiper_id, target_id) do update set liked = true;

    -- Transferir mensagens dos 2 minutos para o chat privado caso seja um match novo sem mensagens
    if v_match_id is not null and not exists (select 1 from public.messages where match_id = v_match_id) then
      insert into public.messages (match_id, sender_id, content, created_at)
      select v_match_id, sm.sender_id, sm.content, sm.created_at
      from public.speed_dating_messages sm
      where sm.session_id = p_session_id
      order by sm.created_at asc;
    end if;
  else
    v_next_status := 'deciding';
    v_match_id := null;
  end if;

  update public.speed_dating_sessions
  set decision_a = v_dec_a,
      decision_b = v_dec_b,
      status = v_next_status,
      created_match_id = coalesce(v_match_id, created_match_id)
  where id = p_session_id;

  -- Limpar a fila do utilizador quando termina ou passa
  delete from public.speed_dating_queue
  where user_id = uid and session_id = p_session_id;

  return jsonb_build_object(
    'session_id', p_session_id,
    'status', v_next_status,
    'decision_a', v_dec_a,
    'decision_b', v_dec_b,
    'match_id', v_match_id
  );
end;
$$;

grant execute on function public.submit_speed_dating_decision(uuid, text) to authenticated;

create or replace function public.leave_speed_dating(p_session_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    return;
  end if;

  delete from public.speed_dating_queue where user_id = uid;

  if p_session_id is not null then
    update public.speed_dating_sessions
    set status = case when status = 'matched' then 'matched' else 'ended' end,
        decision_a = case when user_a = uid and decision_a is null then 'pass' else decision_a end,
        decision_b = case when user_b = uid and decision_b is null then 'pass' else decision_b end
    where id = p_session_id
      and (user_a = uid or user_b = uid);
  end if;
end;
$$;

grant execute on function public.leave_speed_dating(uuid) to authenticated;

-- 18. Verdade ou Consequência Multiplayer (apenas diversão, sem match)
create table if not exists public.tod_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null check (char_length(trim(title)) between 2 and 60),
  host_id uuid not null references public.profiles(id) on delete cascade,
  category text not null default 'Misto' check (category in ('Misto', 'Descontraído', 'Romântico', 'Ousado Leve', 'Criativo')),
  is_private boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'ended')),
  current_player_id uuid references public.profiles(id) on delete set null,
  current_choice text check (current_choice is null or current_choice in ('truth', 'dare')),
  current_prompt_id text,
  current_prompt_text text,
  current_prompt_category text,
  round_number integer not null default 0,
  used_prompt_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tod_rooms_status_updated_idx
  on public.tod_rooms (status, updated_at desc);

create table if not exists public.tod_participants (
  room_id uuid not null references public.tod_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  completed_count integer not null default 0,
  skipped_count integer not null default 0,
  primary key (room_id, user_id)
);

create index if not exists tod_participants_user_idx
  on public.tod_participants (user_id);

create table if not exists public.tod_events (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.tod_rooms(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in ('join', 'leave', 'choose', 'answer', 'complete', 'skip', 'cheer', 'chat')),
  choice text check (choice is null or choice in ('truth', 'dare')),
  content text not null default '' check (char_length(content) <= 600),
  created_at timestamptz not null default now()
);

create index if not exists tod_events_room_created_idx
  on public.tod_events (room_id, created_at desc);

alter table public.tod_rooms enable row level security;
alter table public.tod_participants enable row level security;
alter table public.tod_events enable row level security;

grant select on public.tod_rooms to authenticated;
grant select on public.tod_participants to authenticated;
grant select, insert on public.tod_events to authenticated;

create or replace function public.is_tod_participant(p_room_id uuid, p_user_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.tod_participants
    where room_id = p_room_id
      and user_id = p_user_id
  );
$$;

grant execute on function public.is_tod_participant(uuid, uuid) to authenticated;

drop policy if exists "Mesas públicas ou em que participa são visíveis" on public.tod_rooms;
create policy "Mesas públicas ou em que participa são visíveis"
  on public.tod_rooms for select
  to authenticated
  using (
    status <> 'ended'
    and (
      not is_private
      or host_id = auth.uid()
      or public.is_tod_participant(id, auth.uid())
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = tod_rooms.host_id)
         or (b.blocker_id = tod_rooms.host_id and b.blocked_id = auth.uid())
    )
  );

drop policy if exists "Participantes da mesa visíveis para autenticados" on public.tod_participants;
create policy "Participantes da mesa visíveis para autenticados"
  on public.tod_participants for select
  to authenticated
  using (
    exists (
      select 1 from public.tod_rooms r
      where r.id = tod_participants.room_id
        and r.status <> 'ended'
        and (
          not r.is_private
          or r.host_id = auth.uid()
          or public.is_tod_participant(r.id, auth.uid())
        )
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = tod_participants.user_id)
         or (b.blocker_id = tod_participants.user_id and b.blocked_id = auth.uid())
    )
  );

drop policy if exists "Participantes leem eventos da própria mesa" on public.tod_events;
create policy "Participantes leem eventos da própria mesa"
  on public.tod_events for select
  to authenticated
  using (
    public.is_tod_participant(room_id, auth.uid())
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = tod_events.actor_id)
         or (b.blocker_id = tod_events.actor_id and b.blocked_id = auth.uid())
    )
  );

drop policy if exists "Participantes enviam mensagens ou reações na mesa" on public.tod_events;
create policy "Participantes enviam mensagens ou reações na mesa"
  on public.tod_events for insert
  to authenticated
  with check (
    auth.uid() = actor_id
    and event_type in ('chat', 'cheer', 'answer')
    and public.is_tod_participant(room_id, auth.uid())
  );

create or replace function public.create_tod_room(
  p_title text,
  p_category text default 'Misto',
  p_is_private boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_title text;
  v_category text;
  v_code text;
  v_room_id uuid;
  v_attempt integer := 0;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  v_title := coalesce(nullif(trim(p_title), ''), 'Mesa de Verdade ou Consequência');
  if char_length(v_title) < 2 or char_length(v_title) > 60 then
    raise exception 'O nome da mesa deve ter entre 2 e 60 caracteres.';
  end if;

  v_category := case
    when p_category in ('Misto', 'Descontraído', 'Romântico', 'Ousado Leve', 'Criativo') then p_category
    else 'Misto'
  end;

  loop
    v_attempt := v_attempt + 1;
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.tod_rooms where code = v_code) or v_attempt >= 8;
  end loop;

  insert into public.tod_rooms (
    code,
    title,
    host_id,
    category,
    is_private,
    status,
    current_player_id,
    round_number
  )
  values (
    v_code,
    v_title,
    uid,
    v_category,
    coalesce(p_is_private, false),
    'waiting',
    uid,
    0
  )
  returning id into v_room_id;

  insert into public.tod_participants (room_id, user_id)
  values (v_room_id, uid)
  on conflict (room_id, user_id) do update set last_seen_at = now();

  insert into public.tod_events (room_id, actor_id, event_type, content)
  values (v_room_id, uid, 'join', 'Abriu a mesa e está à espera de jogadores.');

  return jsonb_build_object('room_id', v_room_id, 'code', v_code);
end;
$$;

grant execute on function public.create_tod_room(text, text, boolean) to authenticated;

create or replace function public.join_tod_room(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_room record;
  v_count integer;
  v_inserted boolean := false;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  select *
  into v_room
  from public.tod_rooms
  where id = p_room_id
  for update;

  if v_room.id is null or v_room.status = 'ended' then
    raise exception 'Mesa não encontrada ou já encerrada.';
  end if;

  if exists (
    select 1 from public.tod_participants tp
    join public.blocks b
      on (b.blocker_id = uid and b.blocked_id = tp.user_id)
      or (b.blocker_id = tp.user_id and b.blocked_id = uid)
    where tp.room_id = p_room_id
  ) then
    raise exception 'Não é possível entrar nesta mesa.';
  end if;

  v_inserted := not exists (
    select 1 from public.tod_participants
    where room_id = p_room_id and user_id = uid
  );

  insert into public.tod_participants (room_id, user_id, joined_at, last_seen_at)
  values (p_room_id, uid, now(), now())
  on conflict (room_id, user_id) do update set last_seen_at = now();

  select count(*)::integer
  into v_count
  from public.tod_participants
  where room_id = p_room_id;

  update public.tod_rooms
  set status = case when v_count >= 2 then 'playing' else 'waiting' end,
      current_player_id = coalesce(current_player_id, uid),
      updated_at = now()
  where id = p_room_id;

  if v_inserted then
    insert into public.tod_events (room_id, actor_id, event_type, content)
    values (p_room_id, uid, 'join', 'Entrou na mesa.');
  end if;

  return jsonb_build_object('room_id', p_room_id, 'code', v_room.code);
end;
$$;

grant execute on function public.join_tod_room(uuid) to authenticated;

create or replace function public.join_tod_room_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_room_id uuid;
  v_clean_code text;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  v_clean_code := upper(trim(coalesce(p_code, '')));
  if char_length(v_clean_code) < 4 then
    raise exception 'Código de mesa inválido.';
  end if;

  select id
  into v_room_id
  from public.tod_rooms
  where upper(code) = v_clean_code
    and status <> 'ended'
  limit 1;

  if v_room_id is null then
    raise exception 'Nenhuma mesa ativa encontrada com esse código.';
  end if;

  return public.join_tod_room(v_room_id);
end;
$$;

grant execute on function public.join_tod_room_by_code(text) to authenticated;

create or replace function public.tod_choose_prompt(
  p_room_id uuid,
  p_choice text,
  p_prompt_id text,
  p_prompt_text text,
  p_prompt_category text default 'Descontraído'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_room record;
  v_count integer;
  v_used text[];
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  if p_choice not in ('truth', 'dare') then
    raise exception 'Escolha inválida.';
  end if;

  if char_length(trim(coalesce(p_prompt_text, ''))) < 4 or char_length(p_prompt_text) > 360 then
    raise exception 'Carta inválida.';
  end if;

  select *
  into v_room
  from public.tod_rooms
  where id = p_room_id
  for update;

  if v_room.id is null or v_room.status = 'ended' then
    raise exception 'Mesa encerrada.';
  end if;

  if not exists (
    select 1 from public.tod_participants
    where room_id = p_room_id and user_id = uid
  ) then
    raise exception 'Entre na mesa primeiro para jogar.';
  end if;

  select count(*)::integer
  into v_count
  from public.tod_participants
  where room_id = p_room_id;

  if v_count < 2 then
    raise exception 'É preciso pelo menos 2 jogadores na mesa para começar a ronda.';
  end if;

  if v_room.current_player_id is not null and v_room.current_player_id <> uid then
    raise exception 'Agora é a vez de outro jogador.';
  end if;

  if v_room.current_prompt_text is not null then
    raise exception 'Conclua ou salte a carta atual antes de tirar outra.';
  end if;

  v_used := array_append(coalesce(v_room.used_prompt_ids, '{}'), left(coalesce(p_prompt_id, ''), 40));
  if coalesce(array_length(v_used, 1), 0) > 160 then
    v_used := v_used[41:array_length(v_used, 1)];
  end if;

  update public.tod_rooms
  set status = 'playing',
      current_player_id = uid,
      current_choice = p_choice,
      current_prompt_id = left(coalesce(p_prompt_id, ''), 40),
      current_prompt_text = trim(p_prompt_text),
      current_prompt_category = left(coalesce(p_prompt_category, 'Descontraído'), 30),
      round_number = v_room.round_number + 1,
      used_prompt_ids = v_used,
      updated_at = now()
  where id = p_room_id;

  insert into public.tod_events (room_id, actor_id, event_type, choice, content)
  values (p_room_id, uid, 'choose', p_choice, trim(p_prompt_text));

  return jsonb_build_object('ok', true, 'round_number', v_room.round_number + 1);
end;
$$;

grant execute on function public.tod_choose_prompt(uuid, text, text, text, text) to authenticated;

create or replace function public.tod_finish_turn(
  p_room_id uuid,
  p_outcome text,
  p_answer text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_room record;
  v_next_player uuid;
  v_clean_answer text;
  v_participants uuid[];
  v_idx integer;
  v_total integer;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  if p_outcome not in ('complete', 'skip') then
    raise exception 'Ação de ronda inválida.';
  end if;

  select *
  into v_room
  from public.tod_rooms
  where id = p_room_id
  for update;

  if v_room.id is null or v_room.status = 'ended' then
    raise exception 'Mesa encerrada.';
  end if;

  if v_room.current_player_id <> uid then
    raise exception 'Apenas o jogador da vez pode concluir ou saltar esta ronda.';
  end if;

  v_clean_answer := left(trim(coalesce(p_answer, '')), 500);
  if char_length(v_clean_answer) > 0 then
    insert into public.tod_events (room_id, actor_id, event_type, choice, content)
    values (p_room_id, uid, 'answer', v_room.current_choice, v_clean_answer);
  end if;

  if p_outcome = 'complete' then
    update public.tod_participants
    set completed_count = completed_count + 1,
        last_seen_at = now()
    where room_id = p_room_id and user_id = uid;

    insert into public.tod_events (room_id, actor_id, event_type, choice, content)
    values (
      p_room_id,
      uid,
      'complete',
      v_room.current_choice,
      case when v_room.current_choice = 'truth' then 'Respondeu à Verdade!' else 'Cumpriu a Consequência!' end
    );
  else
    update public.tod_participants
    set skipped_count = skipped_count + 1,
        last_seen_at = now()
    where room_id = p_room_id and user_id = uid;

    insert into public.tod_events (room_id, actor_id, event_type, choice, content)
    values (p_room_id, uid, 'skip', v_room.current_choice, 'Saltou a vez desta ronda.');
  end if;

  select array_agg(user_id order by joined_at asc, user_id asc)
  into v_participants
  from public.tod_participants
  where room_id = p_room_id;

  v_total := coalesce(array_length(v_participants, 1), 0);
  v_next_player := uid;

  if v_total >= 2 then
    v_idx := array_position(v_participants, uid);
    if v_idx is null or v_idx >= v_total then
      v_next_player := v_participants[1];
    else
      v_next_player := v_participants[v_idx + 1];
    end if;
  end if;

  update public.tod_rooms
  set status = case when v_total >= 2 then 'playing' else 'waiting' end,
      current_player_id = v_next_player,
      current_choice = null,
      current_prompt_id = null,
      current_prompt_text = null,
      current_prompt_category = null,
      updated_at = now()
  where id = p_room_id;

  return jsonb_build_object('next_player_id', v_next_player);
end;
$$;

grant execute on function public.tod_finish_turn(uuid, text, text) to authenticated;

create or replace function public.leave_tod_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_room record;
  v_remaining uuid[];
  v_next_player uuid;
  v_total integer;
begin
  uid := auth.uid();
  if uid is null then
    return;
  end if;

  select *
  into v_room
  from public.tod_rooms
  where id = p_room_id
  for update;

  if v_room.id is null then
    return;
  end if;

  delete from public.tod_participants
  where room_id = p_room_id and user_id = uid;

  if found then
    insert into public.tod_events (room_id, actor_id, event_type, content)
    values (p_room_id, uid, 'leave', 'Saiu da mesa.');
  end if;

  select array_agg(user_id order by joined_at asc, user_id asc)
  into v_remaining
  from public.tod_participants
  where room_id = p_room_id;

  v_total := coalesce(array_length(v_remaining, 1), 0);

  if v_total = 0 then
    update public.tod_rooms
    set status = 'ended',
        current_player_id = null,
        current_choice = null,
        current_prompt_id = null,
        current_prompt_text = null,
        current_prompt_category = null,
        updated_at = now()
    where id = p_room_id;
    return;
  end if;

  v_next_player := v_room.current_player_id;
  if v_next_player is null or v_next_player = uid or not (v_next_player = any(v_remaining)) then
    v_next_player := v_remaining[1];
  end if;

  update public.tod_rooms
  set status = case when v_total >= 2 then 'playing' else 'waiting' end,
      host_id = case when v_room.host_id = uid then v_remaining[1] else v_room.host_id end,
      current_player_id = v_next_player,
      current_choice = case when v_room.current_player_id = uid then null else v_room.current_choice end,
      current_prompt_id = case when v_room.current_player_id = uid then null else v_room.current_prompt_id end,
      current_prompt_text = case when v_room.current_player_id = uid then null else v_room.current_prompt_text end,
      current_prompt_category = case when v_room.current_player_id = uid then null else v_room.current_prompt_category end,
      updated_at = now()
  where id = p_room_id;
end;
$$;

grant execute on function public.leave_tod_room(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.tod_rooms;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.tod_participants;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.tod_events;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ============================================================================
-- 16. MODO AMIZADE (Pedidos de amizade, Amizades e Chat Personalizado)
-- ============================================================================

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  vibe text not null default '☕ Café & Conversa',
  note text not null default '' check (char_length(note) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_no_self check (sender_id <> receiver_id),
  constraint friend_requests_unique_pair unique (sender_id, receiver_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  vibe text not null default '☕ Café & Conversa',
  chat_theme text not null default 'ocean' check (chat_theme in ('ocean', 'mint', 'sunset', 'lavender', 'midnight')),
  created_at timestamptz not null default now(),
  constraint friendships_ordered_pair check (user_a < user_b),
  constraint friendships_unique_pair unique (user_a, user_b)
);

create table if not exists public.friend_messages (
  id uuid primary key default gen_random_uuid(),
  friendship_id uuid not null references public.friendships(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'activity', 'icebreaker')),
  content text not null check (char_length(trim(content)) > 0 and char_length(content) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_friend_requests_receiver on public.friend_requests (receiver_id, status, created_at desc);
create index if not exists idx_friend_requests_sender on public.friend_requests (sender_id, status, created_at desc);
create index if not exists idx_friendships_users on public.friendships (user_a, user_b);
create index if not exists idx_friend_messages_friendship_created on public.friend_messages (friendship_id, created_at asc);

create or replace function public.handle_friend_request_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  u1 uuid;
  u2 uuid;
  v_vibe text;
begin
  if new.sender_id < new.receiver_id then
    u1 := new.sender_id;
    u2 := new.receiver_id;
  else
    u1 := new.receiver_id;
    u2 := new.sender_id;
  end if;

  if new.status = 'accepted' then
    v_vibe := coalesce(nullif(trim(new.vibe), ''), '☕ Café & Conversa');
    insert into public.friendships (user_a, user_b, vibe)
    values (u1, u2, v_vibe)
    on conflict (user_a, user_b) do nothing;
  elsif new.status = 'pending' then
    if exists (
      select 1
      from public.friend_requests fr
      where fr.sender_id = new.receiver_id
        and fr.receiver_id = new.sender_id
        and fr.status = 'pending'
    ) then
      update public.friend_requests
      set status = 'accepted', updated_at = now()
      where (sender_id = new.sender_id and receiver_id = new.receiver_id)
         or (sender_id = new.receiver_id and receiver_id = new.sender_id);

      v_vibe := coalesce(nullif(trim(new.vibe), ''), '☕ Café & Conversa');
      insert into public.friendships (user_a, user_b, vibe)
      values (u1, u2, v_vibe)
      on conflict (user_a, user_b) do nothing;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_friend_request_sync on public.friend_requests;
create trigger trg_friend_request_sync
  after insert or update on public.friend_requests
  for each row execute function public.handle_friend_request_sync();

grant select, insert, update, delete on table public.friend_requests to authenticated;
grant select, insert, update, delete on table public.friendships to authenticated;
grant select, insert, delete on table public.friend_messages to authenticated;

alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_messages enable row level security;

drop policy if exists "Utilizador vê os próprios pedidos de amizade" on public.friend_requests;
create policy "Utilizador vê os próprios pedidos de amizade"
  on public.friend_requests for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Utilizador envia pedidos de amizade" on public.friend_requests;
create policy "Utilizador envia pedidos de amizade"
  on public.friend_requests for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "Utilizador atualiza pedidos de amizade recebidos ou enviados" on public.friend_requests;
create policy "Utilizador atualiza pedidos de amizade recebidos ou enviados"
  on public.friend_requests for update
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id)
  with check (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Utilizador apaga os próprios pedidos de amizade" on public.friend_requests;
create policy "Utilizador apaga os próprios pedidos de amizade"
  on public.friend_requests for delete
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Utilizador vê as suas amizades" on public.friendships;
create policy "Utilizador vê as suas amizades"
  on public.friendships for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Utilizador cria amizade se participar" on public.friendships;
create policy "Utilizador cria amizade se participar"
  on public.friendships for insert
  to authenticated
  with check (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Utilizador personaliza as suas amizades" on public.friendships;
create policy "Utilizador personaliza as suas amizades"
  on public.friendships for update
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b)
  with check (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Utilizador desfaz as suas amizades" on public.friendships;
create policy "Utilizador desfaz as suas amizades"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Utilizador lê mensagens das suas amizades" on public.friend_messages;
create policy "Utilizador lê mensagens das suas amizades"
  on public.friend_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.friendships f
      where f.id = friend_messages.friendship_id
        and (f.user_a = auth.uid() or f.user_b = auth.uid())
    )
  );

drop policy if exists "Utilizador envia mensagens nas suas amizades" on public.friend_messages;
create policy "Utilizador envia mensagens nas suas amizades"
  on public.friend_messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.friendships f
      where f.id = friend_messages.friendship_id
        and (f.user_a = auth.uid() or f.user_b = auth.uid())
    )
  );

drop policy if exists "Utilizador apaga as próprias mensagens de amizade" on public.friend_messages;
create policy "Utilizador apaga as próprias mensagens de amizade"
  on public.friend_messages for delete
  to authenticated
  using (auth.uid() = sender_id);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.friend_requests;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.friendships;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.friend_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ============================================================================
-- 17. ADMIN BROADCASTS & MENSAGENS OFICIAIS (Suporte, Avisos, Alertas)
-- ============================================================================

create table if not exists public.admin_users (
  id uuid not null default gen_random_uuid(),
  username text not null unique,
  full_name text not null default 'Administrador Kupido'::text,
  role text not null default 'superadmin'::text,
  password_hash text not null,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now(),
  last_login_at timestamp with time zone,
  constraint admin_users_pkey primary key (id)
);

create table if not exists public.admin_sessions (
  token text not null,
  admin_id uuid not null,
  created_at timestamp with time zone not null default now(),
  expires_at timestamp with time zone not null default (now() + '12:00:00'::interval),
  constraint admin_sessions_pkey primary key (token),
  constraint admin_sessions_admin_id_fkey foreign key (admin_id) references public.admin_users(id) on delete cascade
);

create table if not exists public.admin_broadcasts (
  id uuid not null default gen_random_uuid(),
  title text not null,
  content text not null,
  message_type text not null default 'aviso'::text check (
    message_type = any (array['suporte'::text, 'aviso'::text, 'alerta'::text, 'novidade'::text, 'promocao'::text, 'manutencao'::text])
  ),
  audience text not null default 'all'::text check (
    audience = any (array['all'::text, 'women'::text, 'men'::text, 'user'::text])
  ),
  target_user_id uuid,
  recipient_count integer not null default 0,
  sent_by_admin_id uuid,
  sent_by_username text not null default 'admin'::text,
  is_active boolean not null default true,
  expires_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint admin_broadcasts_pkey primary key (id),
  constraint admin_broadcasts_target_user_id_fkey foreign key (target_user_id) references public.profiles(id) on delete set null,
  constraint admin_broadcasts_sent_by_admin_id_fkey foreign key (sent_by_admin_id) references public.admin_users(id) on delete set null
);

create table if not exists public.admin_broadcast_reads (
  broadcast_id uuid not null,
  user_id uuid not null,
  read_at timestamp with time zone not null default now(),
  constraint admin_broadcast_reads_pkey primary key (broadcast_id, user_id),
  constraint admin_broadcast_reads_broadcast_id_fkey foreign key (broadcast_id) references public.admin_broadcasts(id) on delete cascade,
  constraint admin_broadcast_reads_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade
);

grant select on table public.admin_broadcasts to authenticated;
grant select, insert, update on table public.admin_broadcast_reads to authenticated;

alter table public.admin_broadcasts enable row level security;
alter table public.admin_broadcast_reads enable row level security;

drop policy if exists "Utilizador lê comunicados destinados ao seu perfil" on public.admin_broadcasts;
create policy "Utilizador lê comunicados destinados ao seu perfil"
  on public.admin_broadcasts for select
  to authenticated
  using (
    is_active = true
    and (expires_at is null or expires_at > now())
    and (
      audience = 'all'
      or (audience = 'user' and target_user_id = auth.uid())
      or (
        audience = 'women'
        and exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.gender = 'Feminino'
        )
      )
      or (
        audience = 'men'
        and exists (
          select 1 from public.profiles p
          where p.id = auth.uid() and p.gender = 'Masculino'
        )
      )
    )
  );

drop policy if exists "Utilizador lê as próprias confirmações de leitura" on public.admin_broadcast_reads;
create policy "Utilizador lê as próprias confirmações de leitura"
  on public.admin_broadcast_reads for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Utilizador marca comunicados como lidos" on public.admin_broadcast_reads;
create policy "Utilizador marca comunicados como lidos"
  on public.admin_broadcast_reads for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador atualiza as próprias confirmações de leitura" on public.admin_broadcast_reads;
create policy "Utilizador atualiza as próprias confirmações de leitura"
  on public.admin_broadcast_reads for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.admin_broadcasts;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.admin_broadcast_reads;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ============================================================================
-- 18. STATUS KUPIDO 24H (Humor, Intenção, Voz até 30s, Secreto, Anónimo)
-- ============================================================================

create table if not exists public.user_statuses (
  id uuid not null default gen_random_uuid(),
  author_id uuid not null,
  mood_id text not null default 'feliz'::text,
  mood_label text not null default 'Feliz'::text,
  mood_emoji text not null default '😊'::text,
  availability text not null default 'Estou disponível para conversar'::text,
  content text not null default ''::text,
  voice_url text,
  voice_duration_sec integer not null default 0 check (voice_duration_sec >= 0 and voice_duration_sec <= 30),
  visibility text not null default 'public'::text check (visibility = any (array['public'::text, 'secret'::text])),
  allowed_viewer_ids uuid[] not null default '{}'::uuid[],
  challenge_id text,
  challenge_prompt text,
  created_at timestamp with time zone not null default now(),
  expires_at timestamp with time zone not null default (now() + '24:00:00'::interval),
  constraint user_statuses_pkey primary key (id),
  constraint user_statuses_author_id_fkey foreign key (author_id) references public.profiles(id) on delete cascade
);

create index if not exists idx_user_statuses_expires_at on public.user_statuses (expires_at desc);
create index if not exists idx_user_statuses_author_id on public.user_statuses (author_id, created_at desc);

create table if not exists public.status_reactions (
  id uuid not null default gen_random_uuid(),
  status_id uuid not null,
  user_id uuid not null,
  reaction text not null check (reaction = any (array['interest'::text, 'curiosity'::text, 'affection'::text, 'talk'::text])),
  created_at timestamp with time zone not null default now(),
  constraint status_reactions_pkey primary key (id),
  constraint status_reactions_unique unique (status_id, user_id),
  constraint status_reactions_status_id_fkey foreign key (status_id) references public.user_statuses(id) on delete cascade,
  constraint status_reactions_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade
);

create table if not exists public.status_replies (
  id uuid not null default gen_random_uuid(),
  status_id uuid not null,
  responder_id uuid not null,
  recipient_id uuid not null,
  content text not null check (char_length(trim(both from content)) > 0),
  is_anonymous boolean not null default false,
  started_conversation boolean not null default false,
  created_at timestamp with time zone not null default now(),
  constraint status_replies_pkey primary key (id),
  constraint status_replies_status_id_fkey foreign key (status_id) references public.user_statuses(id) on delete cascade,
  constraint status_replies_responder_id_fkey foreign key (responder_id) references public.profiles(id) on delete cascade,
  constraint status_replies_recipient_id_fkey foreign key (recipient_id) references public.profiles(id) on delete cascade
);

create index if not exists idx_status_replies_status_id on public.status_replies (status_id, created_at asc);

grant select, insert, delete on table public.user_statuses to authenticated;
grant select, insert, update, delete on table public.status_reactions to authenticated;
grant select, insert, update, delete on table public.status_replies to authenticated;

alter table public.user_statuses enable row level security;
alter table public.status_reactions enable row level security;
alter table public.status_replies enable row level security;

drop policy if exists "Utilizador vê Status ativos de 24h permitidos" on public.user_statuses;
create policy "Utilizador vê Status ativos de 24h permitidos"
  on public.user_statuses for select
  to authenticated
  using (
    expires_at > now()
    and created_at > (now() - interval '24 hours')
    and (
      visibility = 'public'
      or author_id = auth.uid()
      or auth.uid() = any(allowed_viewer_ids)
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = user_statuses.author_id)
         or (b.blocker_id = user_statuses.author_id and b.blocked_id = auth.uid())
    )
  );

drop policy if exists "Utilizador cria apenas os próprios Status" on public.user_statuses;
create policy "Utilizador cria apenas os próprios Status"
  on public.user_statuses for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "Utilizador apaga apenas os próprios Status" on public.user_statuses;
create policy "Utilizador apaga apenas os próprios Status"
  on public.user_statuses for delete
  to authenticated
  using (auth.uid() = author_id);

drop policy if exists "Utilizador lê reações em Status visíveis" on public.status_reactions;
create policy "Utilizador lê reações em Status visíveis"
  on public.status_reactions for select
  to authenticated
  using (
    exists (
      select 1 from public.user_statuses s
      where s.id = status_reactions.status_id
        and s.expires_at > now()
        and (s.visibility = 'public' or s.author_id = auth.uid() or auth.uid() = any(s.allowed_viewer_ids))
    )
  );

drop policy if exists "Utilizador reage aos Status" on public.status_reactions;
create policy "Utilizador reage aos Status"
  on public.status_reactions for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador altera a própria reação no Status" on public.status_reactions;
create policy "Utilizador altera a própria reação no Status"
  on public.status_reactions for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Utilizador remove a própria reação no Status" on public.status_reactions;
create policy "Utilizador remove a própria reação no Status"
  on public.status_reactions for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Utilizador lê respostas públicas ou anónimas direcionadas a si" on public.status_replies;
create policy "Utilizador lê respostas públicas ou anónimas direcionadas a si"
  on public.status_replies for select
  to authenticated
  using (
    (
      is_anonymous = false
      and exists (
        select 1 from public.user_statuses s
        where s.id = status_replies.status_id
          and s.expires_at > now()
          and (s.visibility = 'public' or s.author_id = auth.uid() or auth.uid() = any(s.allowed_viewer_ids))
      )
    )
    or responder_id = auth.uid()
    or recipient_id = auth.uid()
  );

drop policy if exists "Utilizador envia resposta ao Status" on public.status_replies;
create policy "Utilizador envia resposta ao Status"
  on public.status_replies for insert
  to authenticated
  with check (
    auth.uid() = responder_id
    and exists (
      select 1 from public.user_statuses s
      where s.id = status_replies.status_id
        and s.expires_at > now()
        and (s.visibility = 'public' or s.author_id = auth.uid() or auth.uid() = any(s.allowed_viewer_ids))
    )
  );

drop policy if exists "Utilizador pode revelar a própria identidade anónima" on public.status_replies;
create policy "Utilizador pode revelar a própria identidade anónima"
  on public.status_replies for update
  to authenticated
  using (auth.uid() = responder_id)
  with check (auth.uid() = responder_id);

drop policy if exists "Utilizador apaga a própria resposta de Status" on public.status_replies;
create policy "Utilizador apaga a própria resposta de Status"
  on public.status_replies for delete
  to authenticated
  using (auth.uid() = responder_id);

create or replace function public.purge_expired_statuses()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer := 0;
begin
  delete from public.user_statuses
  where expires_at <= now()
     or created_at <= now() - interval '24 hours';

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

grant execute on function public.purge_expired_statuses() to authenticated;

create or replace function public.trg_fn_purge_expired_statuses()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.purge_expired_statuses();
  return null;
end;
$$;

drop trigger if exists trg_purge_expired_statuses_on_insert on public.user_statuses;
create trigger trg_purge_expired_statuses_on_insert
  after insert on public.user_statuses
  for each statement execute function public.trg_fn_purge_expired_statuses();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.user_statuses;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.status_reactions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.status_replies;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ============================================================================
-- 19. CONHECER ÀS CEGAS (Chat anónimo sem fotografia + Revelação mútua)
-- ============================================================================

create table if not exists public.blind_date_queue (
  user_id uuid not null,
  my_gender text not null default 'Outro'::text,
  looking_for_gender text not null default 'Ambos'::text check (looking_for_gender = any (array['Homens'::text, 'Mulheres'::text, 'Ambos'::text])),
  status text not null default 'waiting'::text check (status = any (array['waiting'::text, 'matched'::text])),
  session_id uuid,
  joined_at timestamp with time zone not null default now(),
  last_seen_at timestamp with time zone not null default now(),
  constraint blind_date_queue_pkey primary key (user_id),
  constraint blind_date_queue_user_id_fkey foreign key (user_id) references public.profiles(id) on delete cascade
);

create table if not exists public.blind_date_sessions (
  id uuid not null default gen_random_uuid(),
  user_a uuid not null,
  user_b uuid not null,
  status text not null default 'chatting'::text check (status = any (array['chatting'::text, 'revealed'::text, 'ended'::text])),
  reveal_a boolean not null default false,
  reveal_b boolean not null default false,
  created_match_id uuid,
  created_at timestamp with time zone not null default now(),
  revealed_at timestamp with time zone,
  constraint blind_date_sessions_pkey primary key (id),
  constraint blind_date_sessions_user_a_fkey foreign key (user_a) references public.profiles(id) on delete cascade,
  constraint blind_date_sessions_user_b_fkey foreign key (user_b) references public.profiles(id) on delete cascade,
  constraint blind_date_sessions_created_match_id_fkey foreign key (created_match_id) references public.matches(id) on delete set null
);

create index if not exists idx_blind_date_sessions_users on public.blind_date_sessions (user_a, user_b, created_at desc);

create table if not exists public.blind_date_messages (
  id uuid not null default gen_random_uuid(),
  session_id uuid not null,
  sender_id uuid not null,
  content text not null check (char_length(trim(both from content)) > 0),
  created_at timestamp with time zone not null default now(),
  constraint blind_date_messages_pkey primary key (id),
  constraint blind_date_messages_session_id_fkey foreign key (session_id) references public.blind_date_sessions(id) on delete cascade,
  constraint blind_date_messages_sender_id_fkey foreign key (sender_id) references public.profiles(id) on delete cascade
);

create index if not exists idx_blind_date_messages_session_id on public.blind_date_messages (session_id, created_at asc);

grant select, delete on table public.blind_date_queue to authenticated;
grant select on table public.blind_date_sessions to authenticated;
grant select, insert on table public.blind_date_messages to authenticated;

alter table public.blind_date_queue enable row level security;
alter table public.blind_date_sessions enable row level security;
alter table public.blind_date_messages enable row level security;

drop policy if exists "Utilizador vê apenas a própria entrada às cegas" on public.blind_date_queue;
create policy "Utilizador vê apenas a própria entrada às cegas"
  on public.blind_date_queue for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Utilizador remove apenas a própria entrada às cegas" on public.blind_date_queue;
create policy "Utilizador remove apenas a própria entrada às cegas"
  on public.blind_date_queue for delete
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Participantes veem apenas as próprias sessões às cegas" on public.blind_date_sessions;
create policy "Participantes veem apenas as próprias sessões às cegas"
  on public.blind_date_sessions for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

drop policy if exists "Participantes leem mensagens da própria sessão às cegas" on public.blind_date_messages;
create policy "Participantes leem mensagens da própria sessão às cegas"
  on public.blind_date_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.blind_date_sessions s
      where s.id = blind_date_messages.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
    )
  );

drop policy if exists "Participantes enviam mensagens na conversa às cegas ativa" on public.blind_date_messages;
create policy "Participantes enviam mensagens na conversa às cegas ativa"
  on public.blind_date_messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.blind_date_sessions s
      where s.id = blind_date_messages.session_id
        and (s.user_a = auth.uid() or s.user_b = auth.uid())
        and s.status in ('chatting', 'revealed')
    )
  );

create or replace function public.get_blind_date_waiting_count(p_looking_for text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_my_gender text;
  v_looking_for text;
  v_count integer := 0;
begin
  uid := auth.uid();
  if uid is null then
    return 0;
  end if;

  select gender, interested_in
  into v_my_gender, v_looking_for
  from public.profiles
  where id = uid;

  if p_looking_for in ('Homens', 'Mulheres', 'Ambos') then
    v_looking_for := p_looking_for;
  end if;

  select count(*)::integer
  into v_count
  from public.blind_date_queue q
  where q.user_id <> uid
    and q.status = 'waiting'
    and q.last_seen_at >= now() - interval '90 seconds'
    and (
      v_looking_for = 'Ambos'
      or (v_looking_for = 'Homens' and q.my_gender = 'Masculino')
      or (v_looking_for = 'Mulheres' and q.my_gender = 'Feminino')
    )
    and (
      q.looking_for_gender = 'Ambos'
      or (q.looking_for_gender = 'Homens' and v_my_gender = 'Masculino')
      or (q.looking_for_gender = 'Mulheres' and v_my_gender = 'Feminino')
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = uid and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = uid)
    );

  return coalesce(v_count, 0);
end;
$$;

grant execute on function public.get_blind_date_waiting_count(text) to authenticated;

create or replace function public.join_blind_date_queue(p_looking_for text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_my_gender text;
  v_looking_for text;
  v_existing_session_id uuid;
  v_candidate record;
  v_session_id uuid;
  v_u1 uuid;
  v_u2 uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  select gender, interested_in
  into v_my_gender, v_looking_for
  from public.profiles
  where id = uid;

  if v_my_gender is null then
    raise exception 'Complete o seu perfil antes de entrar em Conhecer às cegas.';
  end if;

  if p_looking_for in ('Homens', 'Mulheres', 'Ambos') then
    v_looking_for := p_looking_for;
  elsif v_looking_for not in ('Homens', 'Mulheres', 'Ambos') then
    v_looking_for := 'Ambos';
  end if;

  delete from public.blind_date_queue
  where last_seen_at < now() - interval '90 seconds';

  -- Retomar sessão às cegas ainda ativa
  select s.id
  into v_existing_session_id
  from public.blind_date_sessions s
  where (s.user_a = uid or s.user_b = uid)
    and s.status = 'chatting'
  order by s.created_at desc
  limit 1;

  if v_existing_session_id is not null then
    return jsonb_build_object('status', 'matched', 'session_id', v_existing_session_id);
  end if;

  -- Procurar participante compatível na fila às cegas
  select q.user_id, q.my_gender, q.looking_for_gender
  into v_candidate
  from public.blind_date_queue q
  where q.user_id <> uid
    and q.status = 'waiting'
    and q.last_seen_at >= now() - interval '90 seconds'
    and (
      v_looking_for = 'Ambos'
      or (v_looking_for = 'Homens' and q.my_gender = 'Masculino')
      or (v_looking_for = 'Mulheres' and q.my_gender = 'Feminino')
    )
    and (
      q.looking_for_gender = 'Ambos'
      or (q.looking_for_gender = 'Homens' and v_my_gender = 'Masculino')
      or (q.looking_for_gender = 'Mulheres' and v_my_gender = 'Feminino')
    )
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = uid and b.blocked_id = q.user_id)
         or (b.blocker_id = q.user_id and b.blocked_id = uid)
    )
    and not exists (
      select 1 from public.matches m
      where (m.user_a = least(uid, q.user_id) and m.user_b = greatest(uid, q.user_id))
    )
    and not exists (
      select 1 from public.blind_date_sessions s2
      where (
        (s2.user_a = uid and s2.user_b = q.user_id)
        or (s2.user_a = q.user_id and s2.user_b = uid)
      )
      and s2.created_at >= now() - interval '15 minutes'
    )
  order by q.joined_at asc
  limit 1
  for update of q skip locked;

  if v_candidate.user_id is not null then
    v_u1 := least(uid, v_candidate.user_id);
    v_u2 := greatest(uid, v_candidate.user_id);

    insert into public.blind_date_sessions (user_a, user_b, status)
    values (v_u1, v_u2, 'chatting')
    returning id into v_session_id;

    insert into public.blind_date_queue (user_id, my_gender, looking_for_gender, status, session_id, joined_at, last_seen_at)
    values (uid, v_my_gender, v_looking_for, 'matched', v_session_id, now(), now())
    on conflict (user_id) do update
      set my_gender = excluded.my_gender,
          looking_for_gender = excluded.looking_for_gender,
          status = 'matched',
          session_id = v_session_id,
          last_seen_at = now();

    update public.blind_date_queue
    set status = 'matched',
        session_id = v_session_id,
        last_seen_at = now()
    where user_id = v_candidate.user_id;

    return jsonb_build_object('status', 'matched', 'session_id', v_session_id);
  end if;

  insert into public.blind_date_queue (user_id, my_gender, looking_for_gender, status, session_id, joined_at, last_seen_at)
  values (uid, v_my_gender, v_looking_for, 'waiting', null, now(), now())
  on conflict (user_id) do update
    set my_gender = excluded.my_gender,
        looking_for_gender = excluded.looking_for_gender,
        status = 'waiting',
        session_id = null,
        last_seen_at = now();

  return jsonb_build_object('status', 'waiting', 'session_id', null);
end;
$$;

grant execute on function public.join_blind_date_queue(text) to authenticated;

create or replace function public.get_blind_date_session_view(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_session record;
  v_partner_id uuid;
  v_partner public.profiles%rowtype;
  v_is_revealed boolean := false;
  v_my_revealed boolean := false;
  v_partner_revealed boolean := false;
  v_partner_age integer := 24;
  v_total_msgs integer := 0;
  v_my_msgs integer := 0;
  v_partner_msgs integer := 0;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  select *
  into v_session
  from public.blind_date_sessions
  where id = p_session_id;

  if v_session.id is null or (v_session.user_a <> uid and v_session.user_b <> uid) then
    return null;
  end if;

  if v_session.user_a = uid then
    v_partner_id := v_session.user_b;
    v_my_revealed := v_session.reveal_a;
    v_partner_revealed := v_session.reveal_b;
  else
    v_partner_id := v_session.user_a;
    v_my_revealed := v_session.reveal_b;
    v_partner_revealed := v_session.reveal_a;
  end if;

  v_is_revealed := (v_session.status = 'revealed' and v_session.reveal_a = true and v_session.reveal_b = true);

  select
    count(*)::integer,
    count(*) filter (where sender_id = uid)::integer,
    count(*) filter (where sender_id = v_partner_id)::integer
  into v_total_msgs, v_my_msgs, v_partner_msgs
  from public.blind_date_messages
  where session_id = p_session_id;

  select *
  into v_partner
  from public.profiles
  where id = v_partner_id;

  if v_partner.id is null then
    return null;
  end if;

  v_partner_age := greatest(18, extract(year from age(current_date, v_partner.dob))::integer);

  return jsonb_build_object(
    'id', v_session.id,
    'user_a', v_session.user_a,
    'user_b', v_session.user_b,
    'status', v_session.status,
    'my_revealed', v_my_revealed,
    'partner_revealed', v_partner_revealed,
    'is_revealed', v_is_revealed,
    'created_match_id', v_session.created_match_id,
    'created_at', v_session.created_at,
    'revealed_at', v_session.revealed_at,
    'total_messages', coalesce(v_total_msgs, 0),
    'my_messages', coalesce(v_my_msgs, 0),
    'partner_messages', coalesce(v_partner_msgs, 0),
    'blind_clue', jsonb_build_object(
      'alias', 'Conexão Misteriosa',
      'age', v_partner_age,
      'city', coalesce(nullif(v_partner.city, ''), 'Perto de ti'),
      'looking_for', v_partner.looking_for,
      'personality', v_partner.personality,
      'interests', coalesce(v_partner.interests[1:4], '{}'::text[])
    ),
    'partner_profile', case when v_is_revealed then to_jsonb(v_partner) else null end
  );
end;
$$;

grant execute on function public.get_blind_date_session_view(uuid) to authenticated;

create or replace function public.submit_blind_date_reveal(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  v_session record;
  v_rev_a boolean;
  v_rev_b boolean;
  v_next_status text;
  v_match_id uuid;
  v_total_msgs integer := 0;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'Utilizador não autenticado.';
  end if;

  select *
  into v_session
  from public.blind_date_sessions
  where id = p_session_id
  for update;

  if v_session.id is null then
    raise exception 'Sessão às cegas não encontrada.';
  end if;

  if uid <> v_session.user_a and uid <> v_session.user_b then
    raise exception 'Sem permissão para revelar nesta sessão.';
  end if;

  if v_session.status = 'ended' then
    raise exception 'Esta conversa às cegas já foi encerrada.';
  end if;

  select count(*)::integer
  into v_total_msgs
  from public.blind_date_messages
  where session_id = p_session_id;

  if v_total_msgs < 4 then
    raise exception 'Troquem pelo menos 4 mensagens ou perguntas antes de revelar os perfis.';
  end if;

  v_rev_a := v_session.reveal_a;
  v_rev_b := v_session.reveal_b;

  if uid = v_session.user_a then
    v_rev_a := true;
  else
    v_rev_b := true;
  end if;

  if v_rev_a = true and v_rev_b = true then
    v_next_status := 'revealed';

    insert into public.matches (user_a, user_b)
    values (least(v_session.user_a, v_session.user_b), greatest(v_session.user_a, v_session.user_b))
    on conflict (user_a, user_b) do nothing;

    select m.id
    into v_match_id
    from public.matches m
    where m.user_a = least(v_session.user_a, v_session.user_b)
      and m.user_b = greatest(v_session.user_a, v_session.user_b);

    insert into public.swipes (swiper_id, target_id, liked)
    values (v_session.user_a, v_session.user_b, true),
           (v_session.user_b, v_session.user_a, true)
    on conflict (swiper_id, target_id) do update set liked = true;

    if v_match_id is not null and not exists (select 1 from public.messages where match_id = v_match_id) then
      insert into public.messages (match_id, sender_id, content, created_at)
      select v_match_id, bm.sender_id, bm.content, bm.created_at
      from public.blind_date_messages bm
      where bm.session_id = p_session_id
      order by bm.created_at asc;
    end if;

    delete from public.blind_date_queue
    where session_id = p_session_id;
  else
    v_next_status := 'chatting';
    v_match_id := v_session.created_match_id;
  end if;

  update public.blind_date_sessions
  set reveal_a = v_rev_a,
      reveal_b = v_rev_b,
      status = v_next_status,
      created_match_id = coalesce(v_match_id, created_match_id),
      revealed_at = case when v_next_status = 'revealed' and revealed_at is null then now() else revealed_at end
  where id = p_session_id;

  return jsonb_build_object(
    'session_id', p_session_id,
    'status', v_next_status,
    'reveal_a', v_rev_a,
    'reveal_b', v_rev_b,
    'match_id', v_match_id
  );
end;
$$;

grant execute on function public.submit_blind_date_reveal(uuid) to authenticated;

create or replace function public.leave_blind_date(p_session_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    return;
  end if;

  delete from public.blind_date_queue where user_id = uid;

  if p_session_id is not null then
    update public.blind_date_sessions
    set status = case when status = 'revealed' then 'revealed' else 'ended' end
    where id = p_session_id
      and (user_a = uid or user_b = uid);
  end if;
end;
$$;

grant execute on function public.leave_blind_date(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.blind_date_queue;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.blind_date_sessions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.blind_date_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;




