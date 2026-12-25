-- Grant direct Hidden Realm access to every currently appointable APES website executive crown.
-- Age 35+ remains mandatory. Existing coin-admin exemptions are preserved.
create or replace function apes_internal.is_hidden_realm_pass_exempt()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and (
    exists (
      select 1
      from public.coin_admins a
      where a.user_id = auth.uid()
        and a.admin_role in ('owner','finance','moderator')
    )
    or exists (
      select 1
      from public.apes_web_roles r
      where r.user_id = auth.uid()
        and r.role_key in (
          'executive',
          'web_auditor',
          'web_marketing',
          'web_accounting',
          'web_developer'
        )
    )
  );
$function$;

revoke all on function apes_internal.is_hidden_realm_pass_exempt() from public, anon;
grant execute on function apes_internal.is_hidden_realm_pass_exempt() to authenticated;

create or replace function public.create_hidden_realm_access_request()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_birth_date date;
  v_age integer;
  v_admin_id uuid;
  v_conversation_id uuid;
  v_request public.hidden_realm_access_requests%rowtype;
  v_name text;
begin
  if v_user_id is null then
    raise exception 'authentication_required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text, 884211)
  );

  select d.birth_date
    into v_birth_date
  from public.member_private_details d
  where d.user_id = v_user_id;

  if v_birth_date is null then
    raise exception 'birth_date_required';
  end if;

  v_age := extract(year from pg_catalog.age(
    (pg_catalog.timezone('Asia/Bangkok', pg_catalog.clock_timestamp()))::date,
    v_birth_date
  ))::integer;

  if v_age < 35 then
    raise exception 'minimum_age_35_required';
  end if;

  -- Executive crowns are an access exemption, not an age exemption or a paid lifetime pass.
  if apes_internal.is_hidden_realm_pass_exempt() then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'pass_granted', true,
      'pass_exempt', true
    );
  end if;

  if exists (
    select 1
    from public.hidden_realm_passes p
    where p.user_id = v_user_id and p.is_active = true
  ) then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'pass_granted', true,
      'pass_exempt', false
    );
  end if;

  select *
    into v_request
  from public.hidden_realm_access_requests r
  where r.user_id = v_user_id
    and r.status in ('requested','info_collected','terms_sent')
  order by r.created_at desc
  limit 1;

  if found then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'request_id', v_request.id,
      'conversation_id', v_request.conversation_id,
      'status', v_request.status,
      'reused', true
    );
  end if;

  select a.user_id
    into v_admin_id
  from public.hidden_realm_admins a
  where a.is_active = true
  order by a.created_at asc
  limit 1;

  if v_admin_id is null then
    raise exception 'hidden_realm_admin_not_configured';
  end if;

  v_conversation_id := public.apes_get_or_create_direct_conversation(v_admin_id);

  select coalesce(
    nullif(pg_catalog.btrim(p.display_name), ''),
    nullif(p.username, ''),
    'สมาชิก APES'
  )
    into v_name
  from public.profiles p
  where p.id = v_user_id;

  v_name := coalesce(v_name, 'สมาชิก APES');

  insert into public.hidden_realm_access_requests(
    user_id, conversation_id, applicant_name, applicant_age, status
  )
  values (
    v_user_id, v_conversation_id, v_name, v_age, 'requested'
  )
  returning * into v_request;

  insert into public.apes_messages(conversation_id, sender_id, body)
  values (
    v_conversation_id,
    v_user_id,
    'สวัสดีครับ ผมต้องการขอบัตรผ่านเข้าแดนลับแล'
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'request_id', v_request.id,
    'conversation_id', v_request.conversation_id,
    'status', v_request.status,
    'reused', false
  );
end;
$function$;
