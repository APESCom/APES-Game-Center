(() => {
  "use strict";
  const client = window.apesSupabaseClient;
  if (!client) { console.error("APES pages: Supabase client is unavailable."); return; }
  const $ = id => document.getElementById(id);
  const IMAGE_TYPES=["image/jpeg","image/png","image/webp"];
  const VIDEO_TYPES=["video/mp4","video/webm"];
  const MAX_FILES=5,MAX_IMAGE_BYTES=5*1024*1024,MAX_VIDEO_BYTES=50*1024*1024,MAX_VIDEO_SECONDS=60;
  let user=null,activePage=null,pageDetail=null,pageList=null,selectedMedia=[];
  let lightbox=null;
  const el=(tag,cls,value)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!==undefined&&value!==null)n.textContent=String(value);
    return n;
  };

  function bangkokNowValue() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date());
    const v = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${v.year}-${v.month}-${v.day}T${v.hour}:${v.minute}`;
  }
  function scheduledAtFromInput(input) {
    if (!input || !input.value) return null;
    const value = new Date(input.value + ":00+07:00");
    if (!Number.isFinite(value.getTime())) throw new Error("วันและเวลาที่ตั้งไว้ไม่ถูกต้อง");
    if (value.getTime() <= Date.now()) throw new Error("กรุณาเลือกเวลาในอนาคตตามเวลาไทย");
    return value.toISOString();
  }
  function setupScheduleInput(input) {
    if (input) input.min = bangkokNowValue();
  }
  function scheduledPostLabel(value) {
    return value
      ? "🕒 ตั้งเวลาเผยแพร่ " + new Intl.DateTimeFormat("th-TH", {
          timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short"
        }).format(new Date(value))
      : "";
  }

  const toast=message=>{
    const n=$("toast");
    if(!n){window.alert(message);return;}
    n.textContent=message;n.classList.add("show");
    clearTimeout(toast.timer);toast.timer=setTimeout(()=>n.classList.remove("show"),3500);
  };
  const initials=value=>String(value||"AP").trim().split(/\s+/).slice(0,2)
    .map(part=>Array.from(part)[0]||"").join("").toUpperCase()||"AP";
  const formatDate=value=>new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
  const profileName=map=>id=>map.get(id)?.display_name||"สมาชิก APES";
  function ensureLightbox(){
    if(lightbox)return;
    lightbox=el("div","apes-feed-lightbox");lightbox.hidden=true;
    lightbox.innerHTML='<button type="button" aria-label="ปิดภาพ">×</button><img alt="">';
    document.body.append(lightbox);
    lightbox.querySelector("button").addEventListener("click",()=>{lightbox.hidden=true;});
    lightbox.addEventListener("click",event=>{if(event.target===lightbox)lightbox.hidden=true;});
  }
  function showImage(url,alt){
    ensureLightbox();
    lightbox.querySelector("img").src=url;
    lightbox.querySelector("img").alt=alt||"ภาพจากเพจ APES";
    lightbox.hidden=false;
  }
  function getVideoDuration(file){
    return new Promise(resolve=>{
      const url=URL.createObjectURL(file),video=document.createElement("video");
      video.preload="metadata";
      const finish=value=>{URL.revokeObjectURL(url);video.onloadedmetadata=null;video.onerror=null;resolve(value);};
      video.onloadedmetadata=()=>finish(Number.isFinite(video.duration)?video.duration:0);
      video.onerror=()=>finish(0);video.src=url;
    });
  }
  function setPageVisible(open){
    if(pageList)pageList.hidden=open;
    if(pageDetail)pageDetail.hidden=!open;
  }
  function closePage(){
    activePage=null;selectedMedia.forEach(item=>URL.revokeObjectURL(item.previewUrl));selectedMedia=[];
    if(pageDetail){pageDetail.replaceChildren();pageDetail.hidden=true;}
    if(pageList)pageList.hidden=false;
    if(location.hash.startsWith("#community-page="))history.replaceState(null,"",location.pathname+location.search);
  }
  async function openPage(pageId,updateHash=true){
    if(!pageDetail||!pageList)return;
    activePage=pageId;setPageVisible(true);
    if(updateHash)history.replaceState(null,"",location.pathname+location.search+"#community-page="+encodeURIComponent(pageId));
    pageDetail.replaceChildren(el("p","community-loading","กำลังเปิดเพจ..."));
    const {data:page,error}=await client.from("community_pages")
      .select("id,name,description,category,created_by,follower_count,created_at")
      .eq("id",pageId).maybeSingle();
    if(error||!page){pageDetail.replaceChildren(el("p","community-empty","เปิดเพจไม่สำเร็จ"+(error?": "+error.message:"")));return;}
    const [{data:posts,error:postError},{data:followRow,error:followError},{data:profileRows,error:profileError}] = await Promise.all([
      client.from("community_page_posts").select("id,page_id,author_id,body,is_pinned,status,scheduled_at,created_at,updated_at")
        .eq("page_id",pageId).order("is_pinned",{ascending:false}).order("created_at",{ascending:false}).limit(60),
      client.from("community_page_followers").select("page_id").eq("page_id",pageId).eq("user_id",user.id).maybeSingle(),
      client.from("profiles").select("id,display_name,avatar_url").eq("id",page.created_by).maybeSingle()
    ]);
    if(activePage!==pageId)return;
    if(followError)console.warn("APES page follow status:",followError);
    const pagePosts=posts||[];
    if(postError) {
      pageDetail.replaceChildren(el("p","community-empty","โหลดโพสต์ของเพจไม่สำเร็จ: "+postError.message));
      return;
    }
    const ids=pagePosts.map(post=>post.id);
    let mediaRows=[],reactionRows=[],commentRows=[];
    if(ids.length){
      const [media,reactions,comments]=await Promise.all([
        client.from("community_page_post_media").select("id,page_id,post_id,uploaded_by,object_path,mime_type,byte_size,created_at").in("post_id",ids).order("created_at"),
        client.from("community_page_post_reactions").select("post_id,user_id,reaction").in("post_id",ids),
        client.from("community_page_post_comments").select("id,post_id,parent_id,author_id,body,created_at,updated_at").in("post_id",ids).order("created_at")
      ]);
      if(media.error)console.warn("APES page media:",media.error);else mediaRows=media.data||[];
      if(reactions.error)console.warn("APES page reactions:",reactions.error);else reactionRows=reactions.data||[];
      if(comments.error)console.warn("APES page comments:",comments.error);else commentRows=comments.data||[];
    }
    const commentIds=commentRows.map(comment=>comment.id);
    const commentAuthors=[...new Set([page.created_by,...commentRows.map(comment=>comment.author_id),user.id])];
    const [commentReactionResult,authorResult]=await Promise.all([
      commentIds.length
        ?client.from("community_page_post_comment_reactions").select("comment_id,user_id,reaction").in("comment_id",commentIds)
        :Promise.resolve({data:[],error:null}),
      client.from("profiles").select("id,display_name,avatar_url").in("id",commentAuthors)
    ]);
    if(commentReactionResult.error)console.warn("APES page comment reactions:",commentReactionResult.error);
    if(authorResult.error)console.warn("APES page commenter profiles:",authorResult.error);
    const commentReactionRows=commentReactionResult.data||[];
    const authors=new Map((authorResult.data||[]).map(row=>[row.id,row]));
    const paths=mediaRows.map(row=>row.object_path);
    const signed=paths.length?await client.storage.from("apes-page-media").createSignedUrls(paths,3600):{data:[],error:null};
    if(signed.error)console.warn("APES page signed media:",signed.error);
    const urlMap=new Map((signed.data||[]).map(row=>[row.path,row.signedUrl]));
    const mediaMap=new Map();
    mediaRows.forEach(row=>{
      const signedUrl=urlMap.get(row.object_path);if(!signedUrl)return;
      if(!mediaMap.has(row.post_id))mediaMap.set(row.post_id,[]);
      mediaMap.get(row.post_id).push({...row,signedUrl});
    });
    if(activePage!==pageId)return;
    renderPage(page,pagePosts,mediaMap,reactionRows,commentRows,commentReactionRows,authors,Boolean(followRow),profileRows);
  }
  function renderPage(page,posts,mediaMap,reactions,comments,commentReactions,authors,following,ownerProfile){
    pageDetail.replaceChildren();
    const owner=user.id===page.created_by;
    const header=el("section","apes-page-hero");
    const mark=el("div","apes-page-hero-logo",initials(page.name));
    const identity=el("div","apes-page-hero-copy");
    identity.append(el("span","community-type",page.category||"ทั่วไป"),el("h2","",page.name),
      el("p","",page.description||"เพจชุมชน APES"),
      el("small","",(Number(page.follower_count||0)).toLocaleString("th-TH")+" ผู้ติดตาม · สร้างเมื่อ "+new Intl.DateTimeFormat("th-TH",{dateStyle:"medium"}).format(new Date(page.created_at))));
    const topActions=el("div","apes-page-hero-actions");
    const back=el("button","soft-button","← กลับไปหน้าเพจ");back.type="button";back.addEventListener("click",closePage);
    topActions.append(back);
    if(owner){
      topActions.append(el("span","apes-page-owner-label","ผู้ดูแลเพจ"));
    }else{
      const follow=el("button",following?"soft-button":"primary-button",following?"กำลังติดตาม · เลิกติดตาม":"＋ ติดตามเพจ");
      follow.type="button";
      follow.addEventListener("click",async()=>{
        follow.disabled=true;
        const response=following
          ?await client.from("community_page_followers").delete().eq("page_id",page.id).eq("user_id",user.id)
          :await client.from("community_page_followers").insert({page_id:page.id,user_id:user.id});
        if(response.error){toast("เปลี่ยนสถานะติดตามไม่สำเร็จ: "+response.error.message);follow.disabled=false;return;}
        toast(following?"เลิกติดตามเพจแล้ว":"ติดตามเพจแล้ว");
        await openPage(page.id,false);
      });
      topActions.append(follow);
    }
    header.append(mark,identity,topActions);pageDetail.append(header);

    const heading=el("div","community-feed-heading");
    heading.append(el("div","community-type","PAGE POSTS"),el("h3","","โพสต์ของเพจ"));
    pageDetail.append(heading);
    if(owner)pageDetail.append(renderComposer(page));
    else pageDetail.append(el("p","community-note","โพสต์ในเพจเผยแพร่โดยเจ้าของเพจ · คุณสามารถแสดงความรู้สึกและแสดงความคิดเห็นได้"));
    const list=el("div","apes-member-feed-list");
    posts.forEach(post=>list.append(renderPost(page,post,mediaMap.get(post.id)||[],
      reactions.filter(row=>row.post_id===post.id),comments.filter(row=>row.post_id===post.id),
      commentReactions,authors,owner)));
    if(!posts.length)list.append(el("p","apes-feed-empty",owner
      ?"เพจนี้ยังไม่มีโพสต์ เริ่มประกาศแรกของเพจได้เลย"
      :"เพจนี้ยังไม่มีโพสต์"));
    pageDetail.append(list);
  }
  function renderComposer(page){
    const form=el("form","composer card apes-feed-composer apes-page-composer");
    const top=el("div","composer-top");
    top.append(el("span","apes-feed-avatar",initials(page.name)));
    const textarea=el("textarea");textarea.rows=3;textarea.maxLength=3000;textarea.placeholder="เขียนประกาศหรือแบ่งปันเรื่องราวในเพจ...";
    top.append(textarea);
    const preview=el("div","apes-feed-preview-grid");preview.hidden=true;
    const imageInput=el("input");imageInput.type="file";imageInput.accept=IMAGE_TYPES.join(",");imageInput.multiple=true;imageInput.hidden=true;
    const videoInput=el("input");videoInput.type="file";videoInput.accept=VIDEO_TYPES.join(",");videoInput.multiple=true;videoInput.hidden=true;
    const tools=el("div","apes-page-composer-tools");
    const imageButton=el("button","soft-button","📷 แนบรูป");imageButton.type="button";imageButton.addEventListener("click",()=>imageInput.click());
    const videoButton=el("button","soft-button","🎬 แนบคลิป");videoButton.type="button";videoButton.addEventListener("click",()=>videoInput.click());
    const scheduleLabel=el("label","apes-schedule-field","🕒 ตั้งเวลาโพสต์ (เวลาไทย)");
    const scheduleInput=el("input","apes-schedule-input");scheduleInput.type="datetime-local";setupScheduleInput(scheduleInput);scheduleLabel.append(scheduleInput);
    const submit=el("button","primary-button","โพสต์ในเพจ");submit.type="submit";
    const hint=el("small","","สูงสุด 5 ไฟล์ · รูป 5 MB/ไฟล์ · วิดีโอ 1 คลิป 50 MB / 60 วินาที");
    tools.append(imageButton,videoButton,submit,hint);
    const chosen=[];
    const refresh=()=>{
      preview.replaceChildren();preview.hidden=!chosen.length;
      chosen.forEach((item,index)=>{
        const frame=el("div","apes-feed-preview-item");
        if(item.kind==="video"){const v=el("video");v.src=item.previewUrl;v.controls=true;v.muted=true;frame.append(v);}
        else{const img=el("img");img.src=item.previewUrl;img.alt="ภาพตัวอย่าง "+(index+1);frame.append(img);}
        const remove=el("button","apes-feed-preview-remove","×");remove.type="button";
        remove.addEventListener("click",()=>{URL.revokeObjectURL(item.previewUrl);chosen.splice(index,1);refresh();});
        frame.append(remove);preview.append(frame);
      });
      imageButton.disabled=chosen.length>=MAX_FILES;
      videoButton.disabled=chosen.length>=MAX_FILES||chosen.some(x=>x.kind==="video");
    };
    const add=async(files,kind)=>{
      for(const file of files){
        if(chosen.length>=MAX_FILES){toast("แนบได้สูงสุด 5 ไฟล์ต่อโพสต์");break;}
        if(kind==="video"&&chosen.some(item=>item.kind==="video")){toast("หนึ่งโพสต์แนบวิดีโอได้ 1 คลิป");continue;}
        const allowed=kind==="video"?VIDEO_TYPES:IMAGE_TYPES;
        const max=kind==="video"?MAX_VIDEO_BYTES:MAX_IMAGE_BYTES;
        if(!allowed.includes(file.type)){toast("ชนิดไฟล์ไม่รองรับ");continue;}
        if(file.size<1||file.size>max){toast(kind==="video"?"วิดีโอจำกัด 50 MB":"รูปภาพจำกัด 5 MB");continue;}
        if(kind==="video"){
          const duration=await getVideoDuration(file);
          if(!duration||duration>MAX_VIDEO_SECONDS){toast("คลิปต้องยาวไม่เกิน 60 วินาที");continue;}
        }
        chosen.push({file,kind,previewUrl:URL.createObjectURL(file)});
      }
      refresh();
    };
    imageInput.addEventListener("change",async()=>{const files=Array.from(imageInput.files||[]);imageInput.value="";await add(files,"image");});
    videoInput.addEventListener("change",async()=>{const files=Array.from(videoInput.files||[]);videoInput.value="";await add(files,"video");});
    form.append(top,preview,imageInput,videoInput,scheduleLabel,tools);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      const body=textarea.value.trim();
      if(!body&&!chosen.length){toast("เขียนข้อความหรือแนบไฟล์ก่อนโพสต์");return;}
      let scheduledAt;
      try{scheduledAt=scheduledAtFromInput(scheduleInput);}catch(error){toast(error.message);return;}
      submit.disabled=true;submit.textContent=scheduledAt?"กำลังตั้งเวลา...":"กำลังเผยแพร่...";
      let postId=null;const uploaded=[];
      try{
        const {data:post,error}=await client.from("community_page_posts")
          .insert({page_id:page.id,author_id:user.id,body,scheduled_at:scheduledAt,publish_ready:!(scheduledAt && chosen.length)}).select("id").single();
        if(error)throw error;postId=post.id;
        const mediaRows=[];
        for(let i=0;i<chosen.length;i++){
          const item=chosen[i],file=item.file;
          const ext=file.type==="image/jpeg"?"jpg":file.type==="image/png"?"png":file.type==="image/webp"?"webp":file.type==="video/mp4"?"mp4":"webm";
          const path=page.id+"/"+postId+"/"+crypto.randomUUID()+"."+ext;
          const {error:uploadError}=await client.storage.from("apes-page-media").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
          if(uploadError)throw uploadError;uploaded.push(path);
          mediaRows.push({page_id:page.id,post_id:postId,uploaded_by:user.id,object_path:path,mime_type:file.type,byte_size:file.size});
        }
        if(mediaRows.length){
          const {error:insertMediaError}=await client.from("community_page_post_media").insert(mediaRows);
          if(insertMediaError)throw insertMediaError;
          if(scheduledAt){
            const {data:readyRow,error:readyError}=await client.from("community_page_posts")
              .update({publish_ready:true}).eq("id",postId).eq("author_id",user.id).select("id").single();
            if(readyError||!readyRow)throw readyError||new Error("ยืนยันไฟล์แนบของโพสต์ตามเวลาไม่สำเร็จ");
          }
        }
        chosen.forEach(item=>URL.revokeObjectURL(item.previewUrl));chosen.splice(0,chosen.length);
        scheduleInput.value="";setupScheduleInput(scheduleInput);
        toast(scheduledAt?"บันทึกโพสต์แล้ว จะเผยแพร่ตามเวลาที่ตั้งไว้":"เผยแพร่โพสต์ของเพจแล้ว");
        await openPage(page.id,false);
      }catch(error){
        console.error("APES page post:",error);
        if(uploaded.length)await client.storage.from("apes-page-media").remove(uploaded);
        if(postId)await client.from("community_page_posts").delete().eq("id",postId).eq("author_id",user.id);
        toast("เผยแพร่โพสต์ไม่สำเร็จ: "+(error.message||"เกิดข้อผิดพลาด"));
      }finally{submit.disabled=false;submit.textContent="โพสต์ในเพจ";}
    });
    return form;
  }
  function renderPost(page,post,media,reactions,comments,commentReactions,authors,owner){
    const card=el("article","apes-feed-post-card community-post-card");
    card.dataset.postId=post.id;
    const head=el("header","apes-feed-post-head");
    const avatar=el("span","apes-feed-avatar",initials(page.name));
    const pageProfile=authors.get(page.created_by);
    if(pageProfile?.avatar_url){const img=el("img");img.src=pageProfile.avatar_url;img.alt="";avatar.replaceChildren(img);}
    const copy=el("div","apes-feed-author");
    copy.append(el("b","",page.name),el("small","",formatDate(post.created_at)));
    if(post.status==="scheduled")copy.append(el("small","apes-scheduled-post-label",scheduledPostLabel(post.scheduled_at)));
    head.append(avatar,copy);
    if(post.is_pinned)head.append(el("span","community-pinned-label","📌 ปักหมุด"));
    if(owner){
      const remove=el("button","apes-feed-delete","ลบ");remove.type="button";
      remove.addEventListener("click",()=>deletePost(page,post,card));head.append(remove);
    }
    card.append(head);
    if(post.body)card.append(el("p","apes-feed-post-body",post.body));
    if(media.length){
      const grid=el("div","apes-feed-post-media");
      media.forEach((item,index)=>{
        if(item.mime_type.startsWith("video/")){
          const video=el("video","apes-feed-post-video");video.src=item.signedUrl;video.controls=true;video.playsInline=true;video.preload="metadata";grid.append(video);
        }else{
          const button=el("button","apes-feed-image-button");button.type="button";
          const img=el("img");img.src=item.signedUrl;img.alt="ภาพโพสต์ "+(index+1);img.loading="lazy";button.append(img);
          button.addEventListener("click",()=>showImage(item.signedUrl,img.alt));grid.append(button);
        }
      });
      card.append(grid);
    }
    const actions=el("div","apes-feed-post-actions community-post-actions");
    const reactionControl=window.apesPostInteractions?.createReactionControl({
      client,
      tableName:"community_page_post_reactions",
      entityColumn:"post_id",
      entityId:post.id,
      rows:reactions,
      userId:user?.id,
      notifyUser:toast
    });
    if(reactionControl)actions.append(reactionControl);
    const commentButton=el("button","apes-feed-comment-button","💬 ความคิดเห็น "+comments.length);
    commentButton.type="button";
    let commentPanel=null;
    commentButton.addEventListener("click",()=>{
      if(commentPanel){commentPanel.remove();commentPanel=null;return;}
      commentPanel=renderComments(page,post,comments,commentReactions,authors,
        count=>commentButton.textContent="💬 ความคิดเห็น "+count);
      card.append(commentPanel);
    });
    if(owner){
      const pin=el("button","community-pin-button",post.is_pinned?"📌 เลิกปักหมุด":"📌 ปักหมุด");
      pin.type="button";
      pin.addEventListener("click",async()=>{
        pin.disabled=true;
        const {error}=await client.from("community_page_posts").update({is_pinned:!post.is_pinned})
          .eq("id",post.id).eq("author_id",user.id);
        if(error){toast("เปลี่ยนสถานะปักหมุดไม่สำเร็จ: "+error.message);pin.disabled=false;}
        else await openPage(page.id,false);
      });
      actions.append(pin);
    }
    const share=el("button","", "↗ แชร์");share.type="button";share.addEventListener("click",async()=>{
      const url=location.origin+location.pathname+location.search+"#community-page="+encodeURIComponent(page.id);
      try{await navigator.clipboard.writeText(url);toast("คัดลอกลิงก์เพจแล้ว");}catch(_){toast("คัดลอกลิงก์ไม่สำเร็จ");}
    });
    actions.append(commentButton,share);card.append(actions);
    return card;
  }
  function renderComments(page,post,initial,commentReactions,authors,onCount){
    const thread=window.apesPostInteractions?.createCommentThread({
      client,
      tableName:"community_page_post_comments",
      reactionTable:"community_page_post_comment_reactions",
      postId:post.id,
      user,
      initialComments:initial,
      initialReactions:commentReactions,
      profileLookup:id=>authors.get(id)||{display_name:"สมาชิก APES"},
      notifyUser:toast,
      onCountChange:onCount,
      maxLength:1500
    });
    return thread?.element||el("p","community-empty","ระบบความคิดเห็นยังโหลดไม่พร้อม");
  }
  async function deletePost(page,post,card){
    if(!window.confirm("ต้องการลบโพสต์นี้และไฟล์แนบทั้งหมดหรือไม่?"))return;
    const {data:media,error:mediaError}=await client.from("community_page_post_media").select("object_path").eq("post_id",post.id);
    if(mediaError){toast("ตรวจสอบไฟล์แนบไม่สำเร็จ: "+mediaError.message);return;}
    const paths=(media||[]).map(item=>item.object_path);
    if(paths.length){
      const {error}=await client.storage.from("apes-page-media").remove(paths);
      if(error){toast("ลบไฟล์แนบไม่สำเร็จ: "+error.message);return;}
    }
    const {error}=await client.from("community_page_posts").delete().eq("id",post.id).eq("author_id",user.id);
    if(error)toast("ลบโพสต์ไม่สำเร็จ: "+error.message);else{card.remove();toast("ลบโพสต์แล้ว");}
  }
  async function init(){
    pageDetail=$("communityPageDetail");pageList=$("communityPageList");
    if(!pageDetail||!pageList)return;
    const verifiedUser = typeof window.apesGetVerifiedUser === "function"
      ? await window.apesGetVerifiedUser()
      : (await client.auth.getUser()).data?.user;
    if(!verifiedUser)return;
    user=verifiedUser;
    pageList.addEventListener("click",event=>{
      const card=event.target.closest("[data-page-id]");
      if(!card||event.target.closest("button,a,input"))return;
      openPage(card.dataset.pageId,true);
    });
    pageList.addEventListener("keydown",event=>{
      const card=event.target.closest("[data-page-id]");
      if(!card||event.target!==card||!["Enter"," "].includes(event.key))return;
      event.preventDefault();
      openPage(card.dataset.pageId,true);
    });
    if(location.hash.startsWith("#community-page=")){
      const id=decodeURIComponent(location.hash.slice(6).split("&")[0]);
      if(id)openPage(id,false);
    }
  }
  init().catch(error=>{console.error("APES page posts init:",error);toast("เปิดระบบโพสต์เพจไม่สำเร็จ: "+error.message);});
})();