-- Atomically save all APES contact fields for the signed-in profile.
-- A blank value is omitted, so it is removed from the member's contact profile.
create or replace function public.save_my_profile_contacts(p_contacts jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_saved integer := 0;
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_contacts is null or jsonb_typeof(p_contacts) <> 'array' then
    raise exception 'Contacts must be a JSON array';
  end if;

  if jsonb_array_length(p_contacts) > 4 then
    raise exception 'Too many contact entries';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_contacts) as x(contact_type text, contact_value text, visibility text)
    where contact_type not in ('phone','email','line','website')
       or visibility not in ('public','friends','private')
       or length(btrim(coalesce(contact_value,''))) > 200
  ) then
    raise exception 'Invalid contact data';
  end if;

  if exists (
    select contact_type
    from jsonb_to_recordset(p_contacts) as x(contact_type text, contact_value text, visibility text)
    where length(btrim(coalesce(contact_value,''))) > 0
    group by contact_type
    having count(*) > 1
  ) then
    raise exception 'Duplicate contact type';
  end if;

  delete from public.profile_contact_items
  where user_id = v_user_id;

  insert into public.profile_contact_items(user_id, contact_type, contact_value, visibility, updated_at)
  select v_user_id, x.contact_type, btrim(x.contact_value), x.visibility, now()
  from jsonb_to_recordset(p_contacts) as x(contact_type text, contact_value text, visibility text)
  where length(btrim(coalesce(x.contact_value,''))) > 0;

  get diagnostics v_saved = row_count;
  return v_saved;
end;
$function$;

revoke all on function public.save_my_profile_contacts(jsonb) from public;
grant execute on function public.save_my_profile_contacts(jsonb) to authenticated;
