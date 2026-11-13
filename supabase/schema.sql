-- ============================================================
-- 同行 · 毕业旅行拼团规划 —— Supabase 后端结构
--
-- 使用方式：
--   1. 在 https://supabase.com 新建一个免费项目（区域建议 Singapore / Tokyo）
--   2. 左侧打开 SQL Editor，粘贴本文件全部内容并 Run
--   3. Authentication → Providers → 打开 Anonymous sign-ins
--   4. Settings → API 复制 Project URL 与 anon public key 给前端
--
-- 设计说明：
--   - 每趟旅行是一份 JSONB 文档（trips.data），与当前前端状态结构一致；
--   - trip_members 负责访问控制，成员只能读写自己加入的旅行；
--   - 所有写入通过 security definer 函数完成，避免前端绕过邀请码校验；
--   - 版本号用于多人同时编辑时的冲突检测，冲突时返回最新文档。
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- 表结构 ----------

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  invite_code text unique not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trip_members (
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('organizer', 'member')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index if not exists trip_members_user_idx on public.trip_members(user_id);
create index if not exists trips_invite_code_idx on public.trips(upper(invite_code));

-- ---------- 权限 ----------

alter table public.trips enable row level security;
alter table public.trip_members enable row level security;

-- 判断当前用户是否为某趟旅行的成员
create or replace function public.is_trip_member(p_trip uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = auth.uid()
  );
$$;

grant execute on function public.is_trip_member(uuid) to authenticated;

-- 旅行：只有成员可读；写入只允许通过下面的函数
drop policy if exists "trips_select_members" on public.trips;
create policy "trips_select_members" on public.trips
  for select using (public.is_trip_member(id));

-- 成员关系：成员之间可见；写入只允许通过下面的函数
drop policy if exists "trip_members_select" on public.trip_members;
create policy "trip_members_select" on public.trip_members
  for select using (public.is_trip_member(trip_id));

-- ---------- 协作函数 ----------

-- 创建旅行：写入 trips + 组织者成员关系，并把组织者写进 data.members
create or replace function public.create_trip(
  p_name text,
  p_invite_code text,
  p_data jsonb,
  p_member jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips;
  v_data jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  v_data := coalesce(p_data, '{}'::jsonb);
  v_data := jsonb_set(
    v_data,
    '{members}',
    coalesce(v_data -> 'members', '[]'::jsonb) || jsonb_build_array(jsonb_set(p_member, '{id}', to_jsonb(v_uid))),
    true
  );
  v_data := jsonb_set(v_data, '{ownerId}', to_jsonb(v_uid), true);

  insert into public.trips (invite_code, owner_id, name, data, version)
  values (upper(p_invite_code), v_uid, p_name, v_data, 1)
  returning * into v_trip;

  insert into public.trip_members (trip_id, user_id, role)
  values (v_trip.id, v_uid, 'organizer')
  on conflict do nothing;

  return to_jsonb(v_trip);
end;
$$;

grant execute on function public.create_trip(text, text, jsonb, jsonb) to authenticated;

-- 通过邀请码加入：校验邀请码，写入成员关系，并把成员合并进 data.members
create or replace function public.join_trip(
  p_code text,
  p_member jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_trip public.trips;
  v_data jsonb;
  v_members jsonb;
  v_exists boolean;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_trip
  from public.trips
  where upper(invite_code) = upper(trim(p_code))
  limit 1;

  if v_trip.id is null then
    raise exception 'invite_not_found';
  end if;

  insert into public.trip_members (trip_id, user_id, role)
  values (v_trip.id, v_uid, 'member')
  on conflict (trip_id, user_id) do nothing;

  v_members := coalesce(v_trip.data -> 'members', '[]'::jsonb);
  select exists (
    select 1 from jsonb_array_elements(v_members) m
    where m ->> 'id' = v_uid::text
  ) into v_exists;

  if not v_exists then
    v_data := jsonb_set(
      v_trip.data,
      '{members}',
      v_members || jsonb_build_array(jsonb_set(p_member, '{id}', to_jsonb(v_uid))),
      true
    );
    update public.trips
      set data = v_data, version = version + 1, updated_at = now()
      where id = v_trip.id
      returning * into v_trip;
  end if;

  return to_jsonb(v_trip);
end;
$$;

grant execute on function public.join_trip(text, jsonb) to authenticated;

-- 保存旅行：乐观锁，版本不一致时返回最新数据供前端合并
create or replace function public.save_trip(
  p_trip_id uuid,
  p_data jsonb,
  p_version integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_trip public.trips;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_trip_member(p_trip_id) then
    raise exception 'not_member';
  end if;

  update public.trips
    set data = p_data, version = p_version + 1, updated_at = now()
    where id = p_trip_id and version = p_version
    returning * into v_trip;

  if v_trip.id is null then
    select * into v_trip from public.trips where id = p_trip_id;
    return jsonb_build_object('conflict', true, 'trip', to_jsonb(v_trip));
  end if;

  return jsonb_build_object('conflict', false, 'trip', to_jsonb(v_trip));
end;
$$;

grant execute on function public.save_trip(uuid, jsonb, integer) to authenticated;

-- 组织者移除成员：先由前端保存移除后的账目数据，再调用此函数删除成员关系
create or replace function public.remove_trip_member(
  p_trip uuid,
  p_member uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not exists (
    select 1 from public.trip_members
    where trip_id = p_trip and user_id = auth.uid() and role = 'organizer'
  ) then
    raise exception 'not_organizer';
  end if;
  delete from public.trip_members
  where trip_id = p_trip and user_id = p_member;
end;
$$;

grant execute on function public.remove_trip_member(uuid, uuid) to authenticated;

-- 主动退出旅行
create or replace function public.leave_trip(p_trip uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  delete from public.trip_members
  where trip_id = p_trip and user_id = auth.uid();
end;
$$;

grant execute on function public.leave_trip(uuid) to authenticated;

-- ---------- 实时同步 ----------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trips'
  ) then
    alter publication supabase_realtime add table public.trips;
  end if;
end $$;
