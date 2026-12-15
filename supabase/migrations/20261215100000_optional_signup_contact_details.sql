-- Allow members to omit phone and address during registration while keeping
-- private details editable later. Phone numbers are saved as private contacts.
alter table public.member_private_details
  add column if not exists address text;

do $migration$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'member_private_details_address_length'
      and conrelid = 'public.member_private_details'::regclass
  ) then
    alter table public.member_private_details
      add constraint member_private_details_address_length
      check (address is null or length(btrim(address)) <= 500);
  end if;
end
$migration$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_birth_date date;
  v_occupation_key text;
  v_occupation_label text;
  v_display_name text;
  v_phone text;
  v_address text;
begin
  if coalesce(new.raw_user_meta_data ->> 'birth_date','') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Birth date is required to create an APES account';
  end if;

  begin
    v_birth_date := (new.raw_user_meta_data ->> 'birth_date')::date;
  exception when others then
    raise exception 'A valid birth date is required to create an APES account';
  end;

  if v_birth_date < date '1900-01-01' or v_birth_date > current_date then
    raise exception 'Birth date must be a valid date and cannot be in the future';
  end if;

  v_phone := nullif(
    regexp_replace(
      btrim(coalesce(new.raw_user_meta_data ->> 'phone','')),
      '[[:space:]()\-]', '', 'g'
    ),
    ''
  );
  if v_phone is not null and v_phone !~ '^\+?\d{8,15}$' then
    raise exception 'Phone number is invalid';
  end if;

  v_address := nullif(
    left(
      regexp_replace(
        btrim(coalesce(new.raw_user_meta_data ->> 'address','')),
        '[[:cntrl:]]', '', 'g'
      ),
      500
    ),
    ''
  );

  v_occupation_key := lower(nullif(btrim(new.raw_user_meta_data ->> 'occupation_key'), ''));

  v_occupation_label := case v_occupation_key
    when 'doctor' then 'แพทย์'
    when 'nurse' then 'พยาบาล'
    when 'village_health_volunteer' then 'อาสาสมัครสาธารณสุขประจำหมู่บ้าน (อสม.)'
    when 'teacher' then 'ครู / อาจารย์'
    when 'farmer' then 'เกษตรกร'
    when 'computer_technician' then 'ช่างคอมพิวเตอร์'
    when 'electrician' then 'ช่างไฟฟ้า'
    when 'mechanic' then 'ช่างยนต์ / ช่างเครื่อง'
    when 'programmer' then 'โปรแกรมเมอร์ / นักพัฒนาซอฟต์แวร์'
    when 'designer' then 'นักออกแบบ / กราฟิก'
    when 'merchant' then 'ค้าขาย / ธุรกิจส่วนตัว'
    when 'other' then nullif(left(regexp_replace(btrim(coalesce(new.raw_user_meta_data ->> 'occupation_label','')), '[[:cntrl:]]', '', 'g'), 60), '')
    else null
  end;

  if v_occupation_key not in (
    'doctor','nurse','village_health_volunteer','teacher','farmer',
    'computer_technician','electrician','mechanic','programmer',
    'designer','merchant','other'
  ) then
    v_occupation_key := null;
    v_occupation_label := null;
  end if;

  if v_occupation_key = 'other' and v_occupation_label is null then
    v_occupation_key := null;
  end if;

  insert into public.profiles (id, display_name, occupation_key, occupation_label)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Player'
    ),
    v_occupation_key,
    v_occupation_label
  )
  on conflict (id) do nothing;

  insert into public.wallets (user_id, balance)
  values (new.id, 0)
  on conflict (user_id) do nothing;

  insert into public.member_private_details (user_id, birth_date, address)
  values (new.id, v_birth_date, v_address)
  on conflict (user_id) do update
    set birth_date = excluded.birth_date,
        address = coalesce(excluded.address, public.member_private_details.address),
        updated_at = now();

  if v_phone is not null then
    insert into public.profile_contact_items (user_id, contact_type, contact_value, visibility)
    values (new.id, 'phone', v_phone, 'private')
    on conflict (user_id, contact_type) do update
      set contact_value = excluded.contact_value,
          visibility = 'private',
          updated_at = now();
  end if;

  select left(regexp_replace(coalesce(display_name, ''), '[[:cntrl:]]', '', 'g'), 80)
    into v_display_name
  from public.profiles
  where id = new.id;

  insert into public.apes_notifications (
    recipient_id, actor_id, notification_type, title, body, target_url
  )
  values (
    '619d5c69-c170-485b-917e-3fbdab96db39'::uuid,
    new.id,
    'new_member_registration',
    'มีสมาชิกใหม่สมัคร APES',
    'สมาชิกใหม่: ' || coalesce(nullif(v_display_name, ''), 'สมาชิกใหม่'),
    'owner.html'
  );

  return new;
end;
$function$;