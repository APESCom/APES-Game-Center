create or replace function public.owner_hidden_realm_requests()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_result jsonb;
begin
 if auth.uid() is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',r.id,'user_id',r.user_id,'conversation_id',r.conversation_id,'applicant_name',r.applicant_name,
  'applicant_age',r.applicant_age,'purpose',r.purpose,'status',r.status,'terms_sent_at',r.terms_sent_at,
  'created_at',r.created_at,'updated_at',r.updated_at,
  'display_name',coalesce(nullif(p.display_name,''),p.username,'สมาชิก APES'),
  'username',coalesce(p.username,''),'avatar_url',p.avatar_url
 ) order by r.created_at desc),'[]'::jsonb)
 into v_result
 from public.hidden_realm_access_requests r
 left join public.profiles p on p.id=r.user_id
 where r.status in ('requested','info_collected','terms_sent')
 limit 100;
 return v_result;
end;
$$;
revoke all on function public.owner_hidden_realm_requests() from public,anon;
grant execute on function public.owner_hidden_realm_requests() to authenticated;
