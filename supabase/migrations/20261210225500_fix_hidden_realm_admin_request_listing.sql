create or replace function public.owner_hidden_realm_requests()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_result jsonb;
begin
 if auth.uid() is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb)
 into v_result
 from (
  select r.id,r.user_id,r.conversation_id,r.applicant_name,r.applicant_age,r.purpose,r.status,
   r.terms_sent_at,r.created_at,r.updated_at,
   coalesce(nullif(p.display_name,''),p.username,'สมาชิก APES') as display_name,
   coalesce(p.username,'') as username,p.avatar_url
  from public.hidden_realm_access_requests r
  left join public.profiles p on p.id=r.user_id
  where r.status in ('requested','info_collected','terms_sent')
  order by r.created_at desc
  limit 100
 ) q;
 return v_result;
end;
$$;
