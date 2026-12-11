import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS",
  "Content-Type":"application/json; charset=utf-8"
};
const out=(body:Record<string,unknown>,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const MAX_FILE_BYTES=8*1024*1024,MAX_TOTAL_BYTES=12*1024*1024,MAX_FILES=4;
const imageTypes=new Set(["image/jpeg","image/png","image/webp"]);
const documentTypes=new Set(["application/pdf","text/plain","text/csv","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);

async function verifyMember(req:Request,supabaseUrl:string):Promise<string|null>{
  const authorization=req.headers.get("authorization");
  const apiKey=req.headers.get("apikey");
  if(!authorization?.startsWith("Bearer ")||!apiKey)return null;
  const response=await fetch(supabaseUrl+"/auth/v1/user",{
    method:"GET",
    headers:{apikey:apiKey,Authorization:authorization}
  });
  if(!response.ok)return null;
  const user=await response.json();
  return typeof user?.id==="string"?user.id:null;
}

async function callWalletRpc(name:string,body:Record<string,unknown>,supabaseUrl:string):Promise<any>{
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey)throw new Error("wallet_service_not_ready");
  const response=await fetch(supabaseUrl+"/rest/v1/rpc/"+name,{
    method:"POST",
    headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},
    body:JSON.stringify(body)
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw new Error("wallet_rpc_failed_"+response.status);
  return data;
}

 
async function loadNeoHistory(userId:string,supabaseUrl:string):Promise<any[]>{
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey)throw new Error("neo_history_service_not_ready");
  const query=new URLSearchParams({
    select:"role,content",
    user_id:"eq."+userId,
    order:"created_at.desc,id.desc",
    limit:"10"
  });
  const response=await fetch(supabaseUrl+"/rest/v1/neo_chat_history?"+query.toString(),{
    headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey}
  });
  if(!response.ok)throw new Error("neo_history_read_failed_"+response.status);
  const rows=await response.json();
  return Array.isArray(rows)?rows.reverse():[];
}

async function saveNeoTurn(userId:string,userMessage:string,assistantMessage:string,page:string,supabaseUrl:string):Promise<void>{
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey)throw new Error("neo_history_service_not_ready");
  const response=await fetch(supabaseUrl+"/rest/v1/neo_chat_history",{
    method:"POST",
    headers:{
      apikey:serviceKey,
      Authorization:"Bearer "+serviceKey,
      "Content-Type":"application/json",
      Prefer:"return=minimal"
    },
    body:JSON.stringify([
      {user_id:userId,role:"user",content:userMessage.slice(0,6000),page_context:page.slice(0,120)},
      {user_id:userId,role:"assistant",content:assistantMessage.slice(0,6000),page_context:page.slice(0,120)}
    ])
  });
  if(!response.ok)throw new Error("neo_history_write_failed_"+response.status);
}

async function consumeImageQuota(userId:string,supabaseUrl:string):Promise<boolean|null>{
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!serviceKey)return null;
  const response=await fetch(supabaseUrl+"/rest/v1/rpc/consume_neo_image_quota",{
    method:"POST",
    headers:{
      apikey:serviceKey,
      Authorization:"Bearer "+serviceKey,
      "Content-Type":"application/json"
    },
    body:JSON.stringify({p_user_id:userId,p_daily_limit:5})
  });
  if(!response.ok){
    console.error("NEO image quota check failed",response.status,(await response.text()).slice(0,500));
    return null;
  }
  return response.json();
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return out({error:"method_not_allowed"},405);

  try{
    const body=await req.json();
    const mode=String(body?.mode??"chat");
    const supabaseUrl=Deno.env.get("SUPABASE_URL")||"";
    if(mode==="history"){
      if(!supabaseUrl)return out({error:"neo_history_not_ready"},503);
      const userId=await verifyMember(req,supabaseUrl);
      if(!userId)return out({error:"login_required",detail:"กรุณาเข้าสู่ระบบสมาชิก APES เพื่อเรียกดูประวัติ NEO"},401);
      try{
        const messages=await loadNeoHistory(userId,supabaseUrl);
        return out({messages});
      }catch(error){
        console.error("NEO history load failed",String(error));
        return out({error:"neo_history_unavailable"},503);
      }
    }
    const key=Deno.env.get("GEMINI_API_KEY");
    if(!key)return out({error:"neo_ai_not_configured",detail:"ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Supabase"},503);
    const message=String(body?.message??"").trim().slice(0,1200);
    const attachments=Array.isArray(body?.attachments)?body.attachments.slice(0,MAX_FILES):[];

    if(mode==="image_generate"){
      const supabaseUrl=Deno.env.get("SUPABASE_URL");
      if(!supabaseUrl)return out({error:"image_service_not_ready",detail:"ระบบสร้างภาพยังไม่ได้ตั้งค่า Supabase URL"},503);
      const userId=await verifyMember(req,supabaseUrl);
      if(!userId)return out({error:"login_required",detail:"กรุณาเข้าสู่ระบบสมาชิก APES ก่อนใช้ระบบสร้างภาพ"},401);
      if(!message)return out({error:"empty_prompt",detail:"กรุณาอธิบายภาพที่ต้องการสร้างหรือสิ่งที่ต้องการแก้ไข"},400);
      if(attachments.length>2)return out({error:"too_many_reference_images",detail:"แนบภาพอ้างอิงได้ไม่เกิน 2 ภาพต่อครั้ง"},400);

      let total=0;
      const parts:any[]=[{text:message}];
      for(const file of attachments){
        const mime=String(file?.mimeType??""),name=String(file?.name??"ภาพอ้างอิง").slice(0,120);
        if(!imageTypes.has(mime))return out({error:"image_reference_only",detail:"โหมดสร้างภาพรับเฉพาะ JPG, PNG หรือ WebP"},415);
        const encoded=String(file?.data??"");
        const size=Math.floor(encoded.length*3/4);
        if(!encoded||size>MAX_FILE_BYTES)return out({error:"file_too_large",detail:"ภาพอ้างอิงแต่ละไฟล์ต้องไม่เกิน 8 MB"},413);
        total+=size;
        if(total>MAX_TOTAL_BYTES)return out({error:"attachments_too_large",detail:"ภาพอ้างอิงรวมต้องไม่เกิน 12 MB"},413);
        parts.push({text:"ภาพอ้างอิง: "+name},{inlineData:{mimeType:mime,data:encoded}});
      }

      const requestId=crypto.randomUUID();
      let charge:any;
      try{
        charge=await callWalletRpc("charge_neo_image_gold",{p_user_id:userId,p_request_id:requestId,p_amount:2},supabaseUrl);
      }catch(error){
        console.error("NEO Gold charge failed",String(error));
        return out({error:"gold_billing_unavailable",detail:"ระบบกระเป๋า Gold ขัดข้อง ยังไม่ได้ส่งคำขอไปสร้างภาพ กรุณาลองใหม่ภายหลัง"},503);
      }
      if(!charge?.ok){
        if(charge?.reason==="insufficient_gold")return out({error:"insufficient_gold",detail:"Gold ของคุณไม่เพียงพอครับ การสร้างภาพ 1 ครั้งใช้ 2 Gold กรุณาเติม Gold ก่อนใช้งาน"},402);
        return out({error:"wallet_not_found",detail:"ไม่พบกระเป๋า Gold ของสมาชิก กรุณาติดต่อผู้ดูแล APES"},400);
      }
      const refund=async()=>{
        try{
          await callWalletRpc("refund_neo_image_gold",{p_user_id:userId,p_request_id:requestId,p_amount:2},supabaseUrl);
        }catch(error){console.error("NEO Gold refund failed",requestId,String(error));}
      };

      const payload={
        contents:[{role:"user",parts}],
        generationConfig:{
          responseModalities:["TEXT","IMAGE"],
          imageConfig:{aspectRatio:"1:1",imageSize:"1K"}
        }
      };

      // One provider request per click: no retries or fallback models, to prevent surprise charges.
      let response:Response;
      let providerData:any;
      try{
        response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite-image:generateContent?key="+encodeURIComponent(key),{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(payload)
        });
        providerData=await response.json().catch(()=>({}));
      }catch(error){
        await refund();
        console.error("Gemini image network failure",String(error));
        return out({error:"image_provider_error",detail:"เชื่อมต่อบริการสร้างภาพไม่สำเร็จ ระบบคืน 2 Gold ให้แล้ว กรุณาลองใหม่"},503);
      }
      if(!response.ok){
        console.error("Gemini image generation failed",response.status,JSON.stringify(providerData).slice(0,900));
        await refund();
        if(response.status===403||response.status===429){
          return out({error:"image_billing_or_quota",detail:"Google ยังไม่อนุญาตให้ใช้โมเดลสร้างภาพกับ API key นี้ ตรวจสอบ Paid Tier, Billing และโควตา Gemini API ก่อนครับ"},503);
        }
        if(response.status===400){
          return out({error:"image_prompt_rejected",detail:"คำสั่งสร้างภาพนี้ไม่ผ่านการตรวจสอบของโมเดล ลองปรับคำบรรยายแล้วส่งใหม่ครับ"},400);
        }
        return out({error:"image_provider_error",detail:"บริการสร้างภาพของ Google ขัดข้องชั่วคราว กรุณาลองใหม่ภายหลัง"},503);
      }

      const responseParts=providerData?.candidates?.[0]?.content?.parts??[];
      let imageResult:any=null;
      const textParts:string[]=[];
      for(const part of responseParts){
        if(part?.text)textParts.push(String(part.text));
        const imageData=part?.inlineData??part?.inline_data;
        if(imageData?.data&&imageTypes.has(String(imageData.mimeType??imageData.mime_type??"image/png"))){
          imageResult={
            mimeType:String(imageData.mimeType??imageData.mime_type??"image/png"),
            data:String(imageData.data)
          };
        }
      }
      if(!imageResult){
        console.error("Gemini image response did not contain image data",JSON.stringify(providerData).slice(0,900));
        await refund();
        return out({error:"image_not_returned",detail:"โมเดลไม่ได้ส่งภาพกลับมา ระบบคืน 2 Gold ให้แล้ว ลองเปลี่ยนคำสั่งครับ"},502);
      }
      return out({
        reply:textParts.join("\n").trim()||"สร้างภาพให้แล้วครับ คุณสามารถดูและบันทึกภาพด้านล่างได้เลย",
        image:imageResult,
        model:"gemini-3.1-flash-lite-image",
        resolution:"1K",
        goldCharged:2,
        goldBalance:charge.balance
      });
    }

    if(!message&&!attachments.length)return out({error:"empty_message"},400);
    let total=0;
    const parts:any[]=[];
    for(const file of attachments){
      const mime=String(file?.mimeType??""),name=String(file?.name??"ไฟล์แนบ").slice(0,160);
      if(imageTypes.has(mime)||mime==="application/pdf"){
        const encoded=String(file?.data??""),size=Math.floor(encoded.length*3/4);
        if(!encoded||size>MAX_FILE_BYTES)return out({error:"file_too_large",detail:"ไฟล์ "+name+" ใหญ่เกิน 8 MB"},413);
        total+=size;if(total>MAX_TOTAL_BYTES)return out({error:"attachments_too_large",detail:"ไฟล์รวมใหญ่เกิน 12 MB"},413);
        parts.push({text:"ไฟล์แนบ: "+name},{inlineData:{mimeType:mime,data:encoded}});
      }else if(documentTypes.has(mime)){
        const extracted=String(file?.text??"").slice(0,100000);
        if(!extracted.trim())return out({error:"empty_document",detail:"ไม่พบข้อความในเอกสาร "+name},400);
        total+=new TextEncoder().encode(extracted).length;
        if(total>MAX_TOTAL_BYTES)return out({error:"attachments_too_large"},413);
        parts.push({text:"เนื้อหาจากเอกสาร "+name+":\n"+extracted});
      }else return out({error:"unsupported_file",detail:"ไม่รองรับไฟล์ "+name},415);
    }

    const chatUserId=supabaseUrl?await verifyMember(req,supabaseUrl):null;
    let history:any[]=[];
    if(chatUserId){
      try{history=await loadNeoHistory(chatUserId,supabaseUrl);}
      catch(error){console.error("NEO history read failed; continuing without history",String(error));}
    }
    const contents=history.map((v:any)=>({
      role:v?.role==="assistant"?"model":"user",
      parts:[{text:String(v?.content??"").slice(0,1500)}]
    })).filter((v:any)=>v.parts[0].text);
    const userPrompt=message||"โปรดวิเคราะห์ไฟล์แนบที่ส่งมาให้ละเอียด อธิบายสิ่งที่เห็นและข้อสังเกต";
    contents.push({role:"user",parts:[{text:userPrompt},...parts]});

    const system=`คุณคือ Neo ผู้ช่วย AI ประจำเว็บไซต์ APES GAME CENTER ตอบภาษาไทยเป็นหลัก เป็นมิตร กระชับ และเป็นมืออาชีพ
เว็บไซต์มีระบบสมาชิก เกม A-Math, Crossword, Othello, Pok Deng กระเป๋า Silver/Gold และซื้อ Gold ผ่าน PromptPay ผู้เล่นแนบสลิปและต้องรอแอดมินตรวจสอบก่อนรับ Gold
เมื่อได้รับภาพ ให้บรรยายสิ่งที่เห็น วิเคราะห์ตามหลักฐานในภาพ แยกสิ่งที่มองเห็นจริงออกจากข้อสันนิษฐาน หากเป็นภาพอุปกรณ์อิเล็กทรอนิกส์ให้ชี้ตำแหน่ง/อาการที่สังเกตได้ แต่ห้ามฟันธงสาเหตุเสียหายหากภาพไม่เพียงพอ หากได้รับเอกสารให้สรุปตามเนื้อหาที่แนบและแจ้งเมื่ออ่านข้อความไม่ได้
ห้ามขอรหัสผ่าน OTP เลขบัตรหรือข้อมูลลับ ห้ามอ้างว่าดูยอดเงินจริง อนุมัติรายการ หรือแก้ยอดเหรียญได้ ห้ามอ้างว่าดำเนินการแทนแอดมิน หากไม่ทราบข้อมูลเฉพาะให้บอกตรงๆ และแนะนำติดต่อผู้ดูแล APES
ตอบความรู้ทั่วไปจากความรู้ของโมเดลได้ แต่ห้ามแสร้งว่าค้นเว็บเรียลไทม์แล้ว หากเป็นข้อมูลปัจจุบันให้เตือนว่าอาจต้องตรวจสอบแหล่งข้อมูลล่าสุด
หน้าที่ผู้ใช้เปิด: ${String(body?.page??"/").slice(0,120)}`;
    const payload={
      systemInstruction:{parts:[{text:system}]},
      contents,
      generationConfig:{temperature:.65,maxOutputTokens:1100}
    };
    const models=["gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-3.5-flash"];
    let data:any=null,lastStatus=502,lastError:any=null;
    for(const model of models){
      for(let attempt=0;attempt<2;attempt++){
        try{
          const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent?key="+encodeURIComponent(key),{
            method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)
          });
          data=await response.json();
          if(response.ok)break;
          lastStatus=response.status;lastError=data;
          console.error("Gemini chat error",model,response.status,JSON.stringify(data).slice(0,700));
          if(response.status!==429&&response.status!==500&&response.status!==502&&response.status!==503&&response.status!==504)break;
        }catch(e){lastError=String(e);lastStatus=502;console.error("Gemini chat network error",String(e));}
        if(attempt===0)await new Promise(resolve=>setTimeout(resolve,500));
      }
      if(data?.candidates?.[0]?.content?.parts)break;
      if(lastStatus!==429&&lastStatus!==500&&lastStatus!==502&&lastStatus!==503&&lastStatus!==504)break;
    }
    if(!data?.candidates?.[0]?.content?.parts){
      console.error("All Gemini chat models failed",lastStatus,JSON.stringify(lastError).slice(0,700));
      return out({error:"ai_provider_error",detail:"ระบบ AI กำลังมีผู้ใช้งานหนาแน่น กรุณาลองใหม่อีกครั้งในอีกสักครู่"},503);
    }
    const answer=data?.candidates?.[0]?.content?.parts?.map((p:any)=>p.text??"").join("").trim()||"ขออภัยครับ ตอนนี้ผมยังสร้างคำตอบไม่ได้ ลองถามใหม่อีกครั้งนะครับ";
    if(chatUserId&&message&&answer){
      try{await saveNeoTurn(chatUserId,message,answer,String(body?.page??"/"),supabaseUrl);}
      catch(error){console.error("NEO history save failed",String(error));}
    }
    return out({reply:answer});
  }catch(e){
    console.error("Neo request error",e);
    return out({error:"request_failed"},400);
  }
});