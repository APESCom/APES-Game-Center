create or replace function public.accept_hidden_realm_chat_request(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_admin_id uuid:=auth.uid(); v_conversation_id uuid;
begin
 if v_admin_id is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 select conversation_id into v_conversation_id from public.hidden_realm_access_requests
 where id=p_request_id and status in ('requested','info_collected','terms_sent');
 if v_conversation_id is null then raise exception 'hidden_realm_request_not_found_or_closed'; end if;
 update public.apes_conversations set request_status='accepted',requester_id=null
 where id=v_conversation_id and request_status='pending';
 return pg_catalog.jsonb_build_object('ok',true,'conversation_id',v_conversation_id);
end;
$$;

create or replace function public.send_hidden_realm_terms(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_admin_id uuid:=auth.uid(); v_request public.hidden_realm_access_requests%rowtype;
 v_terms text:=
 '🌌 ยินดีต้อนรับสู่แดนลับแล' || E'\n\n' ||
 'แดนลับแลสร้างขึ้นเพื่อความบันเทิงและการพักผ่อนหย่อนใจ เราเก็บเพียงค่าเช่าสถานที่ตามระยะเวลาการใช้งานเท่านั้น' || E'\n\n' ||
 'เราไม่มีการเก็บเงินเดิมพันของผู้เล่น เงินเดิมพันเป็นเรื่องระหว่างเพื่อนร่วมวง เมื่อเลิกเล่นแล้ว ผู้เล่นตกลงคืนหรือแบ่งปันเงินให้กันเองตามความสมัครใจ' || E'\n\n' ||
 'เราเน้นความสนุก คลายเครียด และมิตรภาพ อย่าเล่นจนเพื่อนหมดตัว หากได้มากกว่าเพื่อนก็แบ่งปันคืนให้เพื่อนบ้าง เพื่อให้ทุกคนมีความสุข' || E'\n\n' ||
 'กรุณาอ่านและทำความเข้าใจ หากเข้าใจแล้วโปรดตอบกลับแอดมินว่า “อ่านและเข้าใจแล้ว”';
begin
 if v_admin_id is null or not apes_internal.is_hidden_realm_admin() then raise exception 'hidden_realm_admin_required'; end if;
 select * into v_request from public.hidden_realm_access_requests where id=p_request_id for update;
 if not found then raise exception 'hidden_realm_request_not_found'; end if;
 if v_request.status='terms_sent' then
  update public.apes_conversations set request_status='accepted',requester_id=null
  where id=v_request.conversation_id and request_status='pending';
  return pg_catalog.jsonb_build_object('ok',true,'status','terms_sent','reused',true);
 end if;
 if v_request.status<>'info_collected' or v_request.applicant_age<35 or v_request.purpose is null or char_length(v_request.purpose)<2 then
  raise exception 'hidden_realm_applicant_info_incomplete';
 end if;
 update public.apes_conversations set request_status='accepted',requester_id=null
 where id=v_request.conversation_id and request_status='pending';
 insert into public.apes_messages(conversation_id,sender_id,body) values(v_request.conversation_id,v_admin_id,v_terms);
 update public.hidden_realm_access_requests set status='terms_sent',terms_sent_at=pg_catalog.clock_timestamp(),
  updated_at=pg_catalog.clock_timestamp() where id=p_request_id;
 return pg_catalog.jsonb_build_object('ok',true,'status','terms_sent','reused',false);
end;
$$;
revoke all on function public.accept_hidden_realm_chat_request(uuid) from public,anon;
grant execute on function public.accept_hidden_realm_chat_request(uuid) to authenticated;
