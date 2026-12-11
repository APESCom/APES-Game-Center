(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "");
  const storageUrl = path => path ? client.storage.from("apes-sticker-assets").getPublicUrl(path).data.publicUrl : "";
  let activeMarket = "official";
  let currentUser = null;

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  async function loadPacks() {
    const grid = $("stickerPackGrid");
    if (!grid) return;
    grid.replaceChildren(make("div","market-empty","กำลังโหลดร้านค้าสติกเกอร์…"));
    const source = activeMarket === "official" ? "apes_official" : "creator";
    const { data, error } = await client.from("sticker_packs")
      .select("id,creator_id,source,title,slug,description,cover_path,price_gold,status,created_at")
      .eq("source", source).eq("status","approved").order("created_at",{ascending:false});
    if (error) {
      grid.replaceChildren(make("div","market-empty","โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
      console.error("APES sticker catalog:", error);
      return;
    }
    if (!data?.length) {
      grid.replaceChildren(make("div","market-empty",activeMarket === "official"
        ? "กำลังเตรียมสติกเกอร์ชุดใหม่จาก APES ONE\nเราจะเปิดให้ดาวน์โหลดเมื่อไฟล์ภาพคมชัดแยกเป็นตัว ๆ พร้อมแล้ว"
        : "ยังไม่มีชุดสติกเกอร์จากครีเอเตอร์ที่ผ่านการตรวจสอบ\nคุณสามารถสมัครเป็นครีเอเตอร์และส่งผลงานได้ที่นี่"));
      return;
    }
    grid.replaceChildren();
    const creatorIds = [...new Set(data.map(x=>x.creator_id).filter(Boolean))];
    let profiles = {};
    if (creatorIds.length) {
      const {data: rows} = await client.from("profiles").select("id,display_name,username").in("id",creatorIds);
      (rows || []).forEach(p => profiles[p.id] = p);
    }
    for (const pack of data) {
      const card = make("article","sticker-card");
      const cover = make("div","sticker-cover");
      const coverUrl = storageUrl(pack.cover_path);
      if (coverUrl) { const img = document.createElement("img"); img.src=coverUrl; img.alt=esc(pack.title); img.loading="lazy"; cover.append(img); }
      else cover.textContent = activeMarket === "official" ? "🐵" : "🎨";
      const body = make("div","sticker-card-body");
      body.append(make("h3","",pack.title),make("p","",pack.description || "ชุดสติกเกอร์จาก APES"));
      const meta = make("div","sticker-meta");
      const profile = profiles[pack.creator_id];
      meta.append(make("span","",profile ? "โดย "+(profile.display_name || profile.username || "ครีเอเตอร์") : "APES ONE"));
      meta.append(make("strong","sticker-price",activeMarket === "official" ? "ฟรี" : Number(pack.price_gold).toLocaleString("th-TH")+" Gold"));
      const actions = make("div","sticker-actions");
      if (activeMarket === "official") {
        const btn = make("button","","ดูและดาวน์โหลด");
        btn.type="button";
        btn.addEventListener("click",()=>openPack(pack));
        actions.append(btn);
      } else {
        const btn = make("button","disabled","เปิดขายเร็ว ๆ นี้");
        btn.type="button"; btn.disabled=true;
        actions.append(btn);
      }
      body.append(meta,actions); card.append(cover,body); grid.append(card);
    }
  }

  async function openPack(pack) {
    const {data,error} = await client.from("sticker_pack_items")
      .select("id,object_path,sticker_name,sort_order").eq("pack_id",pack.id).order("sort_order");
    if(error || !data?.length) { alert("ชุดนี้ยังไม่มีไฟล์สติกเกอร์ให้ดาวน์โหลด"); return; }
    const modal=document.createElement("dialog");
    modal.style.cssText="max-width:min(760px,94vw);width:94vw;background:#0d2016;color:#eef8ef;border:1px solid #49674f;border-radius:18px;padding:18px";
    const close=make("button","","ปิด"); close.style.cssText="float:right;padding:8px 14px;border-radius:9px;border:1px solid #47634c;background:#1a3824;color:white";
    close.addEventListener("click",()=>modal.close());
    const heading=make("h2","",pack.title);
    const intro=make("p","","เลือกดาวน์โหลดสติกเกอร์แต่ละภาพได้เลย");
    const items=make("div",""); items.style.cssText="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px;clear:both";
    data.forEach(item=>{
      const wrap=make("div",""); wrap.style.cssText="background:#132b1c;border:1px solid #35533d;border-radius:12px;padding:8px;text-align:center";
      const img=document.createElement("img"); img.src=storageUrl(item.object_path); img.alt=item.sticker_name || pack.title; img.loading="lazy"; img.style.cssText="width:100%;aspect-ratio:1;object-fit:contain";
      const link=make("a","","ดาวน์โหลด PNG"); link.href=img.src; link.download=(item.sticker_name || "apes-sticker")+".png"; link.style.cssText="display:block;padding:8px;color:#e9c96d;font-size:12px";
      wrap.append(img,link); items.append(wrap);
    });
    modal.append(close,heading,intro,items); document.body.append(modal); modal.addEventListener("close",()=>modal.remove()); modal.showModal();
  }

  document.querySelectorAll("[data-market]").forEach(button=>{
    button.addEventListener("click",()=>{
      activeMarket=button.dataset.market;
      document.querySelectorAll("[data-market]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
      $("marketEyebrow").textContent=activeMarket==="official"?"FREE COLLECTION":"CREATOR MARKET";
      $("marketHeading").textContent=activeMarket==="official"?"สติกเกอร์ฟรีจาก APES ONE":"สติกเกอร์จากครีเอเตอร์";
      $("marketDescription").textContent=activeMarket==="official"?"ดาวน์โหลดและใช้งานได้ฟรีตามเงื่อนไขของแต่ละชุด":"สนับสนุนผลงานจากครีเอเตอร์ในชุมชน APES";
      loadPacks();
    });
  });

  async function initCreatorForm() {
    const form=$("creatorApplicationForm");
    if(!form) return;
    const {data:{user},error:authError}=await client.auth.getUser();
    currentUser=user || null;
    if(authError || !currentUser) {
      $("creatorApplicationState").innerHTML='<div class="application-status">กรุณา <a href="login.html?next=sticker-creator.html" target="_top">เข้าสู่ระบบ APES ONE</a> ก่อนส่งใบสมัครครีเอเตอร์</div>';
      form.hidden=true; return;
    }
    const [{data:profile},{data:existing,error}] = await Promise.all([
      client.from("profiles").select("display_name").eq("id",currentUser.id).maybeSingle(),
      client.from("sticker_creator_applications").select("id,creator_name,status,review_note,created_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(1).maybeSingle()
    ]);
    if(profile?.display_name) $("creatorName").value=profile.display_name;
    if(currentUser.email) $("creatorEmail").value=currentUser.email;
    if(existing) {
      const labels={pending_review:"กำลังรอตรวจสอบ",approved:"อนุมัติแล้ว",rejected:"ยังไม่ผ่านการอนุมัติ"};
      const state=make("div","application-status");
      state.append(make("strong","",labels[existing.status] || existing.status),document.createTextNode(" · ชื่อครีเอเตอร์: "+existing.creator_name));
      if(existing.review_note) state.append(make("p","", "หมายเหตุจากทีมงาน: "+existing.review_note));
      $("creatorApplicationState").replaceChildren(state);
      if(existing.status!=="rejected") { form.hidden=true; return; }
    }
    if(error) console.warn("Creator application lookup:",error);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const button=$("creatorApplicationSubmit"),message=$("creatorApplicationMessage");
      button.disabled=true; message.textContent="กำลังส่งใบสมัคร…";
      const payload={
        user_id:currentUser.id,
        creator_name:$("creatorName").value.trim(),
        contact_email:$("creatorEmail").value.trim(),
        contact_phone:$("creatorPhone").value.trim() || null,
        line_id:$("creatorLine").value.trim() || null,
        portfolio_url:$("creatorPortfolio").value.trim() || null,
        sample_work_url:$("creatorSample").value.trim() || null,
        introduction:$("creatorIntro").value.trim(),
        accepted_creator_terms:$("creatorTerms").checked,
        status:"pending_review"
      };
      const {error}=await client.from("sticker_creator_applications").insert(payload);
      if(error) {
        message.textContent=error.code==="23505"?"มีใบสมัครที่กำลังรอตรวจสอบอยู่แล้ว":(error.message || "ส่งใบสมัครไม่สำเร็จ");
        button.disabled=false; return;
      }
      form.hidden=true;
      $("creatorApplicationState").replaceChildren(make("div","application-status","ส่งใบสมัครเรียบร้อยแล้ว ทีมงาน APES จะตรวจสอบข้อมูลและแจ้งผลผ่านช่องทางติดต่อที่ให้ไว้"));
    });
  }

  if($("stickerPackGrid")) loadPacks();
  if($("creatorApplicationForm")) initCreatorForm();
})();