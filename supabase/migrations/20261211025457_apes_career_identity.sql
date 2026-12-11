alter table public.profiles
  add column if not exists occupation_key text,
  add column if not exists occupation_label text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_occupation_fields_valid'
  ) then
    alter table public.profiles
      add constraint profiles_occupation_fields_valid
      check (
        (occupation_key is null and occupation_label is null)
        or (
          occupation_key in (
            'doctor','nurse','village_health_volunteer','teacher','farmer',
            'computer_technician','electrician','mechanic','programmer',
            'designer','merchant','other'
          )
          and occupation_label is not null
          and char_length(btrim(occupation_label)) between 1 and 60
        )
      );
  end if;
end
$$;

comment on column public.profiles.occupation_key is
  'Member-selected profession category; self-reported and not a professional credential verification.';
comment on column public.profiles.occupation_label is
  'Public display label for the member-selected profession; self-reported.';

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

  insert into public.member_private_details (user_id, birth_date)
  values (new.id, v_birth_date)
  on conflict (user_id) do update set birth_date = excluded.birth_date, updated_at = now();

  return new;
end;
$function$;
