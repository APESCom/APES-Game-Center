(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  window.apesStickerMarketClient = client;
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "");
  const previewUrl = async path => { if(!path) return ""; const {data,error}=await client.storage.from("apes-sticker-previews").createSignedUrl(path,3600); return error?"":data?.signedUrl||""; };
  let activeMarket = "official";
  let currentUser = null;

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  async function loadFeaturedPacks() {
    const grid=$("featuredStickerGrid");
    if(!grid) return;
    const {data:official,error:officialError}=await client.from("sticker_packs")
      .select("id,creator_id,source,title,description,cover_path,price_gold,created_at")
      .eq("source","apes_official").eq("status","approved").order("created_at",{ascending:false}).limit(3);
    const {data:creator,error:creatorError}=await client.from("sticker_packs")
      .select("id,creator_id,source,title,description,cover_path,price_gold,created_at")
      .eq("source","creator").eq("status","approved").order("created_at",{ascending:false}).limit(3);
    if(officialError || creatorError) {
      grid.replaceChildren(make("div","market-empty","ยังโหลดผลงานแนะนำไม่ได้ กรุณาลองใหม่อีกครั้ง"));
      return;
    }
    const packs=[...(official||[]),...(creator||[])].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,6);
    if(!packs.length) {
      grid.replaceChildren(make("div","market-empty","กำลังเตรียมผลงานสติกเกอร์ชุดแรก\nเมื่อมีชุดที่ผ่านการตรวจสอบแล้ว ผลงานบางส่วนจะปรากฏในพื้นที่นี้"));
      return;
    }
    const ids=[...new Set(packs.map(p=>p.creator_id).filter(Boolean))];
    let profiles={};
    if(ids.length) {
      const {data}=await client.from("profiles").select("id,display_name,username").in("id",ids);
      (data||[]).forEach(p=>profiles[p.id]=p);
    }
    grid.replaceChildren();
    for(const pack of packs){
      const card=make("article","sticker-card featured-sticker-card");
      const cover=make("div","sticker-cover");
      const url=await previewUrl(pack.cover_path);
      if(url) {const img=document.createElement("img");img.src=url;img.alt=pack.title;img.loading="lazy";cover.append(img);}
      else cover.textContent=pack.source==="apes_official"?"✦":"🎨";
      const body=make("div","sticker-card-body");
      body.append(make("h3","",pack.title),make("p","",pack.description||"สติกเกอร์จากชุมชน APES"));
      const meta=make("div","sticker-meta");
      const profile=profiles[pack.creator_id];
      meta.append(make("span","",pack.source==="apes_official"?"APES ONE":"โดย "+(profile?.display_name||profile?.username||"ครีเอเตอร์")));
      meta.append(make("strong","sticker-price",pack.source==="apes_official"?"ฟรี":Number(pack.price_gold).toLocaleString("th-TH")+" Gold"));
      const actions=make("div","sticker-actions"),button=make("button","","ดูชุดสติกเกอร์");
      button.type="button";button.addEventListener("click",()=>openPack(pack));
      actions.append(button);body.append(meta,actions);card.append(cover,body);grid.append(card);
    }
  }

  async function loadPacks() {
    const grid = $("stickerPackGrid");
    if (!grid) return;
    grid.replaceChildren(make("div","market-empty","กำลังโหลดร้านค้าสติกเกอร์…"));
    const {data:{user}} = await client.auth.getUser();
    currentUser = user || null;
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
    let ownedPackIds = new Set();
    if (activeMarket === "creator" && currentUser) {
      const {data:owned,error:ownedError} = await client.from("sticker_purchases")
        .select("pack_id").eq("buyer_id",currentUser.id).eq("status","paid");
      if (!ownedError) ownedPackIds = new Set((owned || []).map(x=>x.pack_id));
      else console.warn("APES sticker ownership lookup:",ownedError);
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
      const coverUrl = await previewUrl(pack.cover_path);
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
        const btn = make("button","","ดูสติกเกอร์");
        btn.type="button";
        btn.addEventListener("click",()=>openPack(pack));
        actions.append(btn);
      } else {
        const owned = ownedPackIds.has(pack.id);
        const ownPack = Boolean(currentUser && pack.creator_id === currentUser.id);
        const btn = make("button","",ownPack ? "ผลงานของคุณ" : owned ? "ซื้อแล้ว · พร้อมใช้ในเว็บ" : "ซื้อชุด "+Number(pack.price_gold).toLocaleString("th-TH")+" Gold");
        btn.type="button";
        if (ownPack) {
          btn.disabled=true;
        } else if (owned) {
          btn.addEventListener("click",()=>openPack(pack));
        } else {
          btn.addEventListener("click",async()=>{
            if (!currentUser) {
              window.location.href="login.html?next=sticker-shop.html";
              return;
            }
            btn.disabled=true; btn.textContent="กำลังซื้อ…";
            const {data:purchase,error:purchaseError} = await client.rpc("purchase_creator_sticker_pack",{
              p_pack_id:pack.id,
              p_idempotency_key:"sticker-"+crypto.randomUUID()
            });
            if (purchaseError) {
              const reason=purchaseError.message || "";
              btn.textContent=reason.includes("insufficient_gold")?"Gold ไม่เพียงพอ":reason.includes("sticker_already_owned")?"ซื้อชุดนี้แล้ว":"ลองซื้ออีกครั้ง";
              btn.disabled=false;
              if (reason.includes("sticker_already_owned")) loadPacks();
              return;
            }
            if (!purchase?.ok) {
              btn.textContent="ซื้อไม่สำเร็จ"; btn.disabled=false; return;
            }
            alert("ซื้อสำเร็จ! ใช้ "+purchase.total_gold+" Gold\nชุดนี้ถูกเพิ่มในคลังสติกเกอร์ของคุณแล้ว\nพร้อมใช้ในโพสต์ คอมเมนต์ และ Messenger ได้ทันที โดยไม่ต้องดาวน์โหลดไฟล์\nครีเอเตอร์ได้รับ "+purchase.creator_share_gold+" Gold (70%) · APES ได้รับ "+purchase.apes_share_gold+" Gold (30%)");
            await openPack(pack);
            await loadPacks();
          });
        }
        actions.append(btn);
      }
      body.append(meta,actions); card.append(cover,body); grid.append(card);
    }
  }

  async function openPack(pack) {
    const {data,error}=await client.from("sticker_pack_items")
      .select("id,preview_path,sticker_name,sort_order").eq("pack_id",pack.id).order("sort_order");
    if(error||!data?.length){alert("ชุดนี้ยังไม่มีภาพสติกเกอร์ที่พร้อมแสดง");return;}
    let viewer=currentUser;
    if(!viewer){const {data:{user}}=await client.auth.getUser();viewer=user||null;currentUser=viewer;}
    let owned=Boolean(viewer&&pack.creator_id===viewer.id);
    if(viewer&&!owned&&pack.source==="creator"){
      const {data:purchase}=await client.from("sticker_purchases").select("id")
        .eq("buyer_id",viewer.id).eq("pack_id",pack.id).eq("status","paid").maybeSingle();
      owned=Boolean(purchase);
    }
    if(pack.source==="apes_official"&&Number(pack.price_gold)===0)owned=true;
    const modal=document.createElement("dialog");
    modal.setAttribute("aria-label",pack.title);
    modal.style.cssText="max-width:min(820px,96vw);width:96vw;max-height:90vh;overflow:auto;background:#fffdf7;color:#34280b;border:1px solid #e8d59a;border-radius:18px;padding:18px;box-shadow:0 18px 60px #24190033";
    const close=make("button","","ปิด");
    close.style.cssText="float:right;padding:8px 14px;border-radius:9px;border:1px solid #d7c58f;background:#fff5d8;color:#34280b;font-weight:800";
    close.addEventListener("click",()=>modal.close());
    const heading=make("h2","",pack.title);
    const intro=make("p","",owned
      ?"ชุดนี้อยู่ในคลังของคุณแล้ว · ใช้ได้ทันทีจากช่องสติ๊กเกอร์ในโพสต์ คอมเมนต์ และ Messenger"
      :"ดูตัวอย่างชุดสติกเกอร์ได้ที่นี่ · เมื่อซื้อแล้วจะเพิ่มสิทธิ์ใช้งานในคลัง APES ONE ทันที");
    intro.style.cssText="color:#756a50;font-size:13px;line-height:1.7;margin:8px 0 16px";
    const grid=make("div","");
    grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fill,minmax(135px,1fr));gap:12px;clear:both";
    for(const item of data){
      const card=make("article","");
      card.style.cssText="background:#fff9e9;border:1px solid #eadfbd;border-radius:12px;padding:9px;text-align:center;min-width:0";
      const preview=make("div","");
      preview.style.cssText="aspect-ratio:1;display:grid;place-items:center;background:#fff;border-radius:8px;overflow:hidden";
      const url=await previewUrl(item.preview_path);
      if(url){
        const img=document.createElement("img");img.src=url;img.alt=item.sticker_name||pack.title;
        img.loading="lazy";img.decoding="async";img.style.cssText="width:100%;height:100%;object-fit:contain";
        preview.append(img);
      }else preview.textContent="ภาพตัวอย่างไม่พร้อม";
      const name=make("div","",item.sticker_name||pack.title);
      name.style.cssText="font-size:12px;font-weight:800;color:#5a4714;margin:8px 0 2px;min-height:20px";
      card.append(preview,name);grid.append(card);
    }
    const hint=make("p","",owned
      ?"กลับไปที่โพสต์หรือเปิด Messenger แล้วแตะปุ่มสติ๊กเกอร์เพื่อส่งได้เลย"
      :"ดูตัวอย่างได้ครบทั้งชุด · ซื้อครั้งเดียวแล้วใช้ได้ใน APES CHAT โพสต์ และคอมเมนต์");
    hint.style.cssText="color:#756a50;font-size:12px;line-height:1.6;margin:14px 0 0";
    const actions=make("div","sticker-actions");
    actions.style.cssText="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px";
    if(pack.source==="creator" && !owned && (!viewer || pack.creator_id!==viewer.id)){
      const buy=make("button","","ซื้อชุดสติกเกอร์ · "+Number(pack.price_gold).toLocaleString("th-TH")+" Gold");
      buy.type="button";
      buy.style.cssText="flex:1;min-height:46px;border:1px solid #d4ae00;border-radius:11px;background:#f7cc05;color:#2b2107;font-weight:900;padding:10px 14px";
      buy.addEventListener("click",async()=>{
        if(!viewer){
          modal.close();
          window.location.href="login.html?next=sticker-shop.html";
          return;
        }
        buy.disabled=true;buy.textContent="กำลังซื้อชุดสติกเกอร์…";
        const {data:purchase,error:purchaseError}=await client.rpc("purchase_creator_sticker_pack",{
          p_pack_id:pack.id,
          p_idempotency_key:"sticker-"+crypto.randomUUID()
        });
        if(purchaseError || !purchase?.ok){
          const reason=purchaseError?.message||"";
          buy.textContent=reason.includes("insufficient_gold")?"Gold ไม่เพียงพอ":"ซื้อไม่สำเร็จ · ลองอีกครั้ง";
          buy.disabled=false;
          return;
        }
        modal.close();
        alert("ซื้อสำเร็จ! ชุดสติกเกอร์ถูกเพิ่มในคลังของคุณแล้ว ใช้ได้ทันทีใน APES CHAT โพสต์ และคอมเมนต์");
        await loadPacks();
        await openPack(pack);
      });
      actions.append(buy);
    }else{
      const state=make("div","",owned
        ?(pack.creator_id===viewer?.id?"ผลงานของคุณ · พร้อมใช้งาน":"ซื้อแล้ว · อยู่ในคลังสติ๊กเกอร์ของคุณ")
        :(pack.source==="apes_official"?"สติกเกอร์ฟรีจาก APES · พร้อมใช้งาน":"ชุดสติกเกอร์"));
      state.style.cssText="flex:1;padding:12px;border:1px solid #e5d7b1;border-radius:11px;background:#fff8e8;color:#5a4714;font-weight:850;text-align:center";
      actions.append(state);
    }
    modal.append(close,heading,intro,grid,hint,actions);
    document.body.append(modal);modal.addEventListener("close",()=>modal.remove());modal.showModal();
  }

  document.querySelectorAll("[data-market]").forEach(button=>{
    button.addEventListener("click",()=>{
      activeMarket=button.dataset.market;
      document.querySelectorAll("[data-market]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
      $("marketEyebrow").textContent=activeMarket==="official"?"FREE COLLECTION":"CREATOR MARKET";
      $("marketHeading").textContent=activeMarket==="official"?"สติกเกอร์ฟรีจาก APES ONE":"สติกเกอร์จากครีเอเตอร์";
      $("marketDescription").textContent=activeMarket==="official"?"สติกเกอร์ฟรี ใช้ในโพสต์ คอมเมนต์ และ Messenger ได้โดยตรง":"ซื้อแล้วเก็บในคลัง ใช้ในโพสต์ คอมเมนต์ และ Messenger ได้ทันที";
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
      if(existing.status==="approved") { const studio=make("a","market-button primary","เปิด Creator Studio ↗"); studio.href="sticker-creator-studio.html"; state.append(studio); }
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

  async function makeStickerPreview(file) {
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,512/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext("2d",{alpha:true});
    if(!ctx){bitmap.close?.();throw new Error("preview_canvas_unavailable");}
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
    const encode=quality=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("preview_encode_failed")),"image/webp",quality));
    for(const quality of [0.92,0.86,0.80,0.74]){
      const blob=await encode(quality);
      if(blob.size<=500*1024)return blob;
    }
    throw new Error("preview_too_large_after_optimization");
  }

  async function initCreatorStudio() {
    const form=$("creatorPackForm");
    if(!form) return;
    const {data:{user}}=await client.auth.getUser();
    if(!user) { $("creatorStudioNotice").textContent="กรุณาเข้าสู่ระบบ APES ONE ก่อนใช้งาน Creator Studio"; form.hidden=true; return; }
    const {data:application,error}=await client.from("sticker_creator_applications").select("status,creator_name").eq("user_id",user.id).eq("status","approved").maybeSingle();
    if(error || !application) { $("creatorStudioNotice").textContent="Creator Studio เปิดให้สมาชิกที่ผ่านการอนุมัติเป็นครีเอเตอร์แล้วเท่านั้น"; form.hidden=true; return; }
    $("creatorStudioNotice").textContent="ยินดีต้อนรับ "+application.creator_name+" · เมื่อชุดสติกเกอร์ผ่านการตรวจสอบ จะเปิดขายใน CREATOR MARKET อัตโนมัติ และผู้ซื้อใช้ในโพสต์ คอมเมนต์ และ Messenger ได้ทันที";
    let editingPackId=null, existingItemCount=0, existingNextSortOrder=0, editingCoverPath=null;
    const queue=$("creatorPackQueue");
    async function loadCreatorPacks(){
      if(!queue) return;
      const {data:packs,error}=await client.from("sticker_packs")
        .select("id,title,slug,description,cover_path,price_gold,status,review_note,created_at")
        .eq("creator_id",user.id).in("status",["draft","rejected","pending_review","approved"]).order("updated_at",{ascending:false});
      queue.replaceChildren();
      if(error){queue.append(make("div","application-status","โหลดรายการชุดที่ต้องแก้ไขไม่สำเร็จ"));return;}
      if(!packs?.length){queue.append(make("div","market-empty","ยังไม่มีชุดฉบับร่างหรือชุดที่ถูกส่งกลับแก้ไข"));return;}
      for(const pack of packs){
        const card=make("article","sticker-card"),body=make("div","sticker-card-body");
        const statusLabels={draft:"ฉบับร่าง",rejected:"ส่งกลับแก้ไข",pending_review:"รอตรวจสอบ",approved:"เปิดขายแล้ว"};
        body.append(make("h3","",pack.title),make("p","","สถานะ: "+(statusLabels[pack.status]||pack.status)+" · "+Number(pack.price_gold).toLocaleString("th-TH")+" Gold"));
        if(pack.review_note) body.append(make("div","application-status","หมายเหตุจากทีมงาน: "+pack.review_note));
        if(!["draft","rejected"].includes(pack.status)){
          body.append(make("div","application-status",pack.status==="approved"?"ชุดนี้เปิดขายแล้ว · ผู้ซื้อใช้งานได้ในโพสต์ คอมเมนต์ และ Messenger":"ส่งชุดแล้ว · กำลังรอทีมงานตรวจสอบก่อนเปิดขาย"));
          card.append(body);queue.append(card);continue;
        }
        const edit=make("button","","แก้ไขและส่งตรวจอีกครั้ง");edit.type="button";
        edit.addEventListener("click",async()=>{
          editingPackId=pack.id;editingCoverPath=pack.cover_path||null;
          $("creatorPackTitle").value=pack.title;$("creatorPackSlug").value=pack.slug;
          $("creatorPackPrice").value=pack.price_gold;$("creatorPackDescription").value=pack.description||"";
          const {data:existingItems,error:itemCountError}=await client.from("sticker_pack_items")
            .select("id,object_path,preview_path,sticker_name,sort_order").eq("pack_id",pack.id).order("sort_order");
          if(itemCountError){$("creatorPackMessage").textContent="ตรวจสอบไฟล์เดิมไม่สำเร็จ: "+itemCountError.message;return;}
          existingItemCount=(existingItems||[]).length;existingNextSortOrder=(existingItems||[]).reduce((max,item)=>Math.max(max,Number(item.sort_order)||0),-1)+1;
          const existingRoot=$("creatorExistingItems");
          if(existingRoot){
            existingRoot.replaceChildren();
            for(const item of existingItems||[]){
              const itemCard=make("article","sticker-card"),itemBody=make("div","sticker-card-body");
              const preview=await previewUrl(item.preview_path);
              if(preview){const img=document.createElement("img");img.src=preview;img.alt=item.sticker_name||"Sticker";img.style.cssText="width:100%;aspect-ratio:1;object-fit:contain;background:#fff9e9;border:1px solid #e8eee9;border-radius:10px";itemBody.append(img);}
              itemBody.append(make("p","","ภาพ: "+(item.sticker_name||"ไม่ระบุชื่อ")));
              const remove=make("button","","ลบภาพนี้");remove.type="button";remove.className="creator-submit";
              remove.addEventListener("click",async()=>{
                if(!confirm("ยืนยันลบภาพนี้ออกจากชุดสติกเกอร์?"))return;
                remove.disabled=true;
                const {error:deleteError}=await client.from("sticker_pack_items").delete().eq("id",item.id);
                if(deleteError){$("creatorPackMessage").textContent="ลบรายการภาพไม่สำเร็จ: "+deleteError.message;remove.disabled=false;return;}
                const [assetResult,previewResult]=await Promise.all([
                  client.storage.from("apes-sticker-assets").remove([item.object_path]),
                  client.storage.from("apes-sticker-previews").remove([item.preview_path])
                ]);
                existingItemCount=Math.max(0,existingItemCount-1);
                itemCard.remove();
                $("creatorPackMessage").textContent=assetResult.error||previewResult.error
                  ?"นำภาพออกจากชุดแล้ว แต่มีไฟล์บางส่วนค้างในพื้นที่จัดเก็บ"
                  :"ลบภาพออกจากชุดเรียบร้อยแล้ว · เหลือ "+existingItemCount+" ภาพ";
              });
              itemBody.append(remove);itemCard.append(itemBody);existingRoot.append(itemCard);
            }
          }
          $("creatorPackSubmit").textContent="บันทึกการแก้ไขและส่งตรวจอีกครั้ง";
          $("creatorPackMessage").textContent="กำลังแก้ไขชุดเดิม · มีภาพเดิม "+existingItemCount+" ภาพ · สามารถเพิ่มภาพใหม่ได้";
          form.hidden=false;form.scrollIntoView({behavior:"smooth",block:"start"});
        });
        const actions=make("div","sticker-actions");actions.append(edit);body.append(actions);card.append(body);queue.append(card);
      }
    }
    await loadCreatorPacks();

    const earnings=$("creatorEarnings");
    if(earnings) {
      const [{data:summary,error:summaryError},{data:wallet,error:walletError}] = await Promise.all([
        client.rpc("get_my_sticker_creator_sales_summary"),
        client.from("wallets").select("paid_balance").eq("user_id",user.id).maybeSingle()
      ]);
      if(summaryError || walletError) {
        earnings.textContent="ยังโหลดสรุปรายได้ไม่สำเร็จ กรุณาลองใหม่ภายหลัง";
      } else {
        const row=Array.isArray(summary)?summary[0]:summary;
        const stats=make("div","");
        stats.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin-top:10px";
        const metric=(label,value)=>{
          const box=make("div","");
          box.style.cssText="padding:12px;border:1px solid #e2c56b;border-radius:12px;background:#fff9e9";
          const small=make("div","",label);small.style.cssText="font-size:11px;color:#5b6e61";
          const strong=make("strong","",value);strong.style.cssText="display:block;margin-top:5px;font-size:20px;color:#b68a00";
          box.append(small,strong);stats.append(box);
        };
        metric("จำนวนยอดขาย",Number(row?.sales_count||0).toLocaleString("th-TH")+" ชุด");
        metric("ยอดขายรวม",Number(row?.gross_gold||0).toLocaleString("th-TH")+" Gold");
        metric("รายได้ครีเอเตอร์ 70%",Number(row?.creator_earnings_gold||0).toLocaleString("th-TH")+" Gold");
        metric("Gold ในกระเป๋า",Number(wallet?.paid_balance||0).toLocaleString("th-TH")+" Gold");
        earnings.replaceChildren(make("strong","","สรุปผลงานและรายได้"),stats);
        if(row?.latest_sale_at) {
          const latest=make("p","","ยอดขายล่าสุด: "+new Date(row.latest_sale_at).toLocaleString("th-TH"));
          latest.style.cssText="margin:10px 0 0;color:#5b6e61;font-size:12px";
          earnings.append(latest);
        }
      }
    }
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const submit=$("creatorPackSubmit"),message=$("creatorPackMessage");
      const files=[...$("creatorStickerFiles").files],cover=$("creatorPackCover").files[0];
      if((!files.length && !editingPackId) || files.length>40 || (editingPackId && existingItemCount+files.length>40)) { message.textContent="แต่ละชุดมีสติกเกอร์รวมได้ 1–40 ภาพเท่านั้น"; return; }
      if(files.some(file=>file.size>1048576 || !["image/png","image/webp","image/gif"].includes(file.type))) { message.textContent="ไฟล์ต้องเป็น PNG, WEBP หรือ GIF และไม่เกิน 1 MB ต่อภาพ"; return; }
      if(cover && (cover.size>1048576 || !["image/png","image/webp","image/gif"].includes(cover.type))) { message.textContent="ภาพปกต้องเป็น PNG, WEBP หรือ GIF และไม่เกิน 1 MB"; return; }
      const title=$("creatorPackTitle").value.trim(),slug=$("creatorPackSlug").value.trim().toLowerCase();
      if(!/^[a-z0-9][a-z0-9-]{2,79}$/.test(slug)) { message.textContent="รหัสชุดสติกเกอร์ใช้ a-z, 0-9 และขีดกลาง 3–80 ตัว"; return; }
      submit.disabled=true; message.textContent="กำลังสร้างชุดสติกเกอร์…";
      const price=Math.floor(Number($("creatorPackPrice").value)||0);
      if(price<10 || price>100000 || price%10!==0) { message.textContent="ราคาต้องตั้งแต่ 10 ถึง 100,000 Gold และเพิ่มครั้งละ 10 Gold เพื่อแบ่งรายได้ 70/30 ได้พอดี"; submit.disabled=false; return; }
      let packId=editingPackId;
      if(!packId){
        const {data:pack,error:createError}=await client.from("sticker_packs").insert({creator_id:user.id,source:"creator",title,slug,description:$("creatorPackDescription").value.trim()||null,price_gold:price,status:"draft"}).select("id").single();
        if(createError) { message.textContent="สร้างชุดไม่สำเร็จ: "+createError.message; submit.disabled=false; return; }
        packId=pack.id;
      }
      if(!files.length && existingItemCount===0){message.textContent="ชุดนี้ยังไม่มีภาพสติกเกอร์ กรุณาเพิ่มอย่างน้อย 1 ภาพ";submit.disabled=false;return;}
      const base=user.id+"/"+packId;
      let coverPath=editingCoverPath;
      if(cover) {
        try {
          const blob=await makeStickerPreview(cover),path=base+"/cover-"+crypto.randomUUID()+".webp";
          const {error}=await client.storage.from("apes-sticker-previews").upload(path,blob,{contentType:"image/webp",upsert:false});
          if(error) throw error; coverPath=path;
        } catch(error) { message.textContent="สร้างภาพปกตัวอย่างไม่สำเร็จ: "+error.message+" · บันทึกชุดเป็นฉบับร่างแล้ว"; submit.disabled=false; return; }
      }
      const items=[];
      for(let i=0;i<files.length;i++) {
        const file=files[i],ext=file.name.split(".").pop().toLowerCase(),path=base+"/"+String(i+1).padStart(2,"0")+"-"+crypto.randomUUID()+"."+ext;
        const previewPath=base+"/preview-"+String(i+1).padStart(2,"0")+"-"+crypto.randomUUID()+".webp";
        const {error:uploadError}=await client.storage.from("apes-sticker-assets").upload(path,file,{contentType:file.type,upsert:false});
        if(uploadError) { message.textContent="อัปโหลดไฟล์ต้นฉบับลำดับ "+(i+1)+" ไม่สำเร็จ: "+uploadError.message+" · ชุดยังคงเป็นฉบับร่าง"; submit.disabled=false; return; }
        try {
          const preview=await makeStickerPreview(file);
          const {error:previewError}=await client.storage.from("apes-sticker-previews").upload(previewPath,preview,{contentType:"image/webp",upsert:false});
          if(previewError) throw previewError;
        } catch(error) { message.textContent="สร้างภาพตัวอย่างลำดับ "+(i+1)+" ไม่สำเร็จ: "+error.message+" · ชุดยังคงเป็นฉบับร่าง"; submit.disabled=false; return; }
        items.push({pack_id:packId,object_path:path,preview_path:previewPath,sticker_name:file.name.replace(/\.[^.]+$/,""),sort_order:existingNextSortOrder+i});
      }
      const {error:itemError}=await client.from("sticker_pack_items").insert(items);
      if(itemError) { message.textContent="อัปโหลดไฟล์แล้ว แต่บันทึกรายการภาพไม่สำเร็จ: "+itemError.message; submit.disabled=false; return; }
      const {error:coverError}=await client.from("sticker_packs").update({title,slug,description:$("creatorPackDescription").value.trim()||null,price_gold:price,cover_path:coverPath,status:"pending_review",review_note:null,updated_at:new Date().toISOString()}).eq("id",packId);
      if(coverError) { message.textContent="ไฟล์ถูกอัปโหลดแล้ว แต่ส่งตรวจไม่สำเร็จ: "+coverError.message; submit.disabled=false; return; }
      form.reset(); editingPackId=null;existingItemCount=0;existingNextSortOrder=0;editingCoverPath=null;if($("creatorExistingItems"))$("creatorExistingItems").replaceChildren();$("creatorPackSubmit").textContent="ส่งชุดสติกเกอร์ให้ APES ตรวจสอบ";message.textContent="ส่งชุดสติกเกอร์ให้ APES ตรวจสอบแล้ว · เมื่อผ่านอนุมัติจะเปิดขายในร้านทันที และผู้ซื้อใช้ในโพสต์ คอมเมนต์ และ Messenger ได้โดยไม่ต้องดาวน์โหลดไฟล์";
      await loadCreatorPacks();submit.disabled=false;
    });
  }

  if($("stickerPackGrid")) { loadFeaturedPacks(); loadPacks(); }
  if($("creatorApplicationForm")) initCreatorForm();
  if($("creatorPackForm")) initCreatorStudio();
})();