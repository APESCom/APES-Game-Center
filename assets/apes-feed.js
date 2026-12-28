(() => {
  "use strict";
  const client = window.apesSupabaseClient;
  if (!client) { console.error("APES feed: Supabase client is unavailable."); return; }
  const $ = id => document.getElementById(id);
  const IMAGE_TYPES = ["image/jpeg","image/png","image/webp"];
  const VIDEO_TYPES = ["video/mp4","video/webm"];
  const MAX_FILES = 5, MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const MAX_VIDEO_BYTES = 50 * 1024 * 1024, MAX_VIDEO_SECONDS = 60;
  const reactions = { like:"♡", love:"❤️", care:"🤗", haha:"😂", angry:"😡", sad:"😢" };
  let user = null, profile = null, selectedMedia = [], activeLiveRoom = null;
  let postRows = [], profileMap = new Map(), mediaMap = new Map();
  let insigniaMap = { web: new Map(), trophies: new Map() };
  let lightbox = null, liveLayer = null;
  const byId = id => document.getElementById(id);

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

  const node = (tag, cls, value) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (value !== undefined && value !== null) element.textContent = String(value);
    return element;
  };
  const toast = message => {
    const box = byId("toast");
    if (!box) { window.alert(message); return; }
    box.textContent = message;
    box.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => box.classList.remove("show"), 3500);
  };
  const initials = value => String(value || "AP").trim().split(/\s+/).slice(0,2)
    .map(part => Array.from(part)[0] || "").join("").toUpperCase() || "AP";
  const profileName = id => profileMap.get(id)?.display_name || (id === user?.id
    ? (profile?.display_name || user?.email?.split("@")[0] || "สมาชิก APES") : "สมาชิก APES");
  function getDuration(file) {
    return new Promise(resolve => {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.preload = "metadata";
      const finish = value => { URL.revokeObjectURL(url); video.onloadedmetadata=null; video.onerror=null; resolve(value); };
      video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : 0);
      video.onerror = () => finish(0);
      video.src = url;
    });
  }
  function ensureLightbox() {
    if (lightbox) return;
    lightbox = node("div","apes-feed-lightbox");
    lightbox.hidden = true;
    lightbox.innerHTML = '<button type="button" aria-label="ปิดภาพ">×</button><img alt="">';
    document.body.append(lightbox);
    lightbox.querySelector("button").addEventListener("click",()=>{lightbox.hidden=true;});
    lightbox.addEventListener("click",event=>{if(event.target===lightbox)lightbox.hidden=true;});
  }
  function showImage(url,alt) {
    ensureLightbox();
    lightbox.querySelector("img").src=url;
    lightbox.querySelector("img").alt=alt||"ภาพโพสต์ APES";
    lightbox.hidden=false;
  }
  window.apesShowFeedImage = showImage;
  function ensureLiveLayer() {
    if (liveLayer) return;
    liveLayer = node("div","apes-live-layer");
    liveLayer.hidden=true;
    liveLayer.innerHTML = '<section class="apes-live-dialog" role="dialog" aria-modal="true" aria-labelledby="apesLiveTitle"><header><div><span class="apes-live-dot"></span><h2 id="apesLiveTitle">APES LIVE</h2></div><button type="button" id="apesLiveClose" class="apes-live-close" aria-label="ปิด">×</button></header><p id="apesLiveStatus" class="apes-live-status">กำลังเชื่อมต่อ...</p><div id="apesLiveVideoGrid" class="apes-live-video-grid"></div><div class="apes-live-controls"><button type="button" id="apesLiveAudioButton" class="soft-button">เปิดเสียง</button><button type="button" id="apesLiveStopButton" class="primary-button">จบไลฟ์</button></div></section>';
    document.body.append(liveLayer);
    byId("apesLiveClose").addEventListener("click",leaveLiveRoom);
    liveLayer.addEventListener("click",event=>{if(event.target===liveLayer)leaveLiveRoom();});
    byId("apesLiveAudioButton").addEventListener("click",async()=>{
      try { await activeLiveRoom?.startAudio(); byId("apesLiveAudioButton").hidden=true; }
      catch(error){toast("เปิดเสียงไม่ได้: "+error.message);}
    });
    byId("apesLiveStopButton").addEventListener("click",endLiveRoom);
  }
  function setLiveStatus(message) {
    if (byId("apesLiveStatus")) byId("apesLiveStatus").textContent=message;
  }
  function attachTrack(track, participant, isLocal=false) {
    if (!liveLayer || !track) return;
    const grid=byId("apesLiveVideoGrid");
    const id="live-track-"+participant.identity+"-"+track.kind;
    if (byId(id)) return;
    const wrap=node("div","apes-live-track");
    const media=track.attach();
    media.id=id; media.autoplay=true; media.playsInline=true;
    if(track.kind==="video") {media.muted=isLocal;media.classList.add("apes-live-video");}
    else {media.classList.add("apes-live-audio");}
    wrap.append(media,node("small","",isLocal?"คุณกำลังถ่ายทอด":(participant.name||"ผู้ชม/ผู้ถ่ายทอด")));
    grid.append(wrap);
    media.play?.().catch(()=>{if(track.kind==="audio")byId("apesLiveAudioButton").hidden=false;});
  }
  async function getLiveToken(postId) {
    const {data,error}=await client.functions.invoke("apes-livekit-token",{body:{postId}});
    if(error) {
      let detail=data?.error||error.message||"ไม่สามารถขอ LiveKit token ได้";
      try {
        const payload=await error.context?.clone?.().json();
        detail=payload?.error||payload?.message||detail;
      } catch (_) {}
      if(String(detail).toLowerCase().includes("not configured")||String(detail).toLowerCase().includes("livekit")) {
        throw new Error("ระบบไลฟ์สดยังไม่ได้เชื่อมบัญชี LiveKit กรุณาตั้งค่า LIVEKIT_API_KEY, LIVEKIT_API_SECRET และ LIVEKIT_URL ใน Supabase Edge Function Secrets ก่อน");
      }
      throw new Error(detail);
    }
    if(!data?.token||!data?.url) throw new Error(data?.error||"ระบบ LiveKit ยังไม่พร้อม");
    return data;
  }
  async function connectLive(post,isHost) {
    ensureLiveLayer();
    liveLayer.hidden=false;
    byId("apesLiveVideoGrid").replaceChildren();
    byId("apesLiveAudioButton").hidden=true;
    byId("apesLiveStopButton").hidden=!isHost;
    byId("apesLiveTitle").textContent=post.body||"APES LIVE";
    setLiveStatus("กำลังเชื่อมต่อห้องถ่ายทอดสด...");
    try {
      const credentials=await getLiveToken(post.id);
      const sdk=await import("https://esm.sh/livekit-client@2.26.2");
      const room=new sdk.Room({adaptiveStream:true,dynacast:true});
      activeLiveRoom={room,post,isHost,sdk};
      room.on(sdk.RoomEvent.TrackSubscribed,(track,publication,participant)=>attachTrack(track,participant,false));
      room.on(sdk.RoomEvent.TrackUnsubscribed,(track)=>{track.detach().forEach(element=>element.remove());});
      room.on(sdk.RoomEvent.ParticipantDisconnected,participant=>setLiveStatus((participant.name||"สมาชิก")+" ออกจากห้อง"));
      room.on(sdk.RoomEvent.Disconnected,async()=>{
        const session = activeLiveRoom?.room === room ? activeLiveRoom : null;
        if (!session) return;
        activeLiveRoom = null;
        if (session.isHost && !session.ending) {
          setLiveStatus("การเชื่อมต่อของผู้ถ่ายทอดสิ้นสุดลง");
          const {error} = await client.from("community_feed_posts")
            .update({live_status:"ended",updated_at:new Date().toISOString()})
            .eq("id",session.post.id).eq("author_id",user.id);
          if (error) console.warn("Could not mark disconnected live stream as ended:",error);
          await loadFeed();
        }
      });
      await room.connect(credentials.url,credentials.token);
      if(isHost) {
        await room.localParticipant.setCameraEnabled(true);
        await room.localParticipant.setMicrophoneEnabled(true);
        const publication=room.localParticipant.getTrackPublication(sdk.Track.Source.Camera);
        if(publication?.track) attachTrack(publication.track,room.localParticipant,true);
        setLiveStatus("กำลังถ่ายทอดสด · แชร์ลิงก์โพสต์นี้ให้สมาชิกเข้าชมได้");
      } else {
        setLiveStatus("กำลังรับชมไลฟ์สด");
      }
    } catch(error) {
      await activeLiveRoom?.room?.disconnect().catch(()=>{});
      activeLiveRoom=null;
      liveLayer.hidden=true;
      throw error;
    }
  }
  async function leaveLiveRoom() {
    if(activeLiveRoom?.isHost) return endLiveRoom();
    if(activeLiveRoom?.room) await activeLiveRoom.room.disconnect();
    activeLiveRoom=null;
    if(liveLayer)liveLayer.hidden=true;
  }
  async function endLiveRoom() {
    if(!activeLiveRoom?.isHost)return;
    const session=activeLiveRoom;
    const post=session.post;
    session.ending=true;
    byId("apesLiveStopButton").disabled=true;
    try {
      await session.room.disconnect();
      activeLiveRoom=null;
      const {error}=await client.from("community_feed_posts")
        .update({live_status:"ended",updated_at:new Date().toISOString()})
        .eq("id",post.id).eq("author_id",user.id);
      if(error)throw error;
      liveLayer.hidden=true;
      toast("จบการถ่ายทอดสดแล้ว");
      await loadFeed();
    } catch(error){toast("จบไลฟ์ไม่สำเร็จ: "+error.message);}
    finally{byId("apesLiveStopButton").disabled=false;}
  }
  async function startLive() {
    if(!user){toast("กรุณาเข้าสู่ระบบก่อนเริ่มไลฟ์");return;}
    const title=window.prompt("ตั้งชื่อไลฟ์สดของคุณ","ถ่ายทอดสดจาก APES");
    if(title===null)return;
    const text=title.trim();
    if(!text){toast("กรุณาตั้งชื่อไลฟ์สด");return;}
    const button=byId("feedGoLive");
    button.disabled=true;button.textContent="กำลังเตรียมห้องไลฟ์...";
    let postId=null;
    try {
      const {data,error}=await client.functions.invoke("apes-start-live-session",{body:{title:text}});
      if(error) {
        let detail=data?.error||error.message||"ไม่สามารถสร้างห้องไลฟ์ได้";
        try {
          const payload=await error.context?.clone?.().json();
          detail=payload?.error||payload?.message||detail;
        } catch (_) {}
        throw new Error(detail);
      }
      const post=data?.post;
      if(!post?.id)throw new Error("ระบบไม่สามารถสร้างโพสต์ไลฟ์ได้");
      postId=post.id;
      try { await connectLive(post,true); }
      catch(error) {
        await client.from("community_feed_posts").delete().eq("id",postId).eq("author_id",user.id);
        postId=null;
        throw error;
      }
      toast("เริ่มไลฟ์สดแล้ว");
      await loadFeed();
    } catch(error){toast(error.message||"เริ่มไลฟ์สดไม่สำเร็จ");}
    finally{button.disabled=false;button.textContent="🔴 ไลฟ์สด";}
  }
  async function joinLive(post,isHost=false) {
    try { await connectLive(post,isHost); }
    catch(error){toast(error.message||"เข้าร่วมไลฟ์ไม่สำเร็จ");}
  }
  function mediaDuration(file) { return getDuration(file); }
  function refreshPreviews() {
    const wrap=byId("feedAttachmentPreview");
    wrap.replaceChildren();
    wrap.hidden=selectedMedia.length===0;
    selectedMedia.forEach((item,index)=>{
      const preview=node("div","apes-feed-preview-item");
      if(item.kind==="video") {
        const video=node("video","");video.src=item.previewUrl;video.controls=true;video.muted=true;video.playsInline=true;preview.append(video);
      } else {
        const img=node("img");img.src=item.previewUrl;img.alt="ภาพที่เลือก "+(index+1);preview.append(img);
      }
      const remove=node("button","apes-feed-preview-remove","×");remove.type="button";remove.setAttribute("aria-label","นำไฟล์ออก");
      remove.addEventListener("click",()=>{URL.revokeObjectURL(item.previewUrl);selectedMedia.splice(index,1);refreshPreviews();});
      preview.append(remove);wrap.append(preview);
    });
    byId("feedAttachImages").disabled=selectedMedia.length>=MAX_FILES;
    byId("feedAttachVideo").disabled=selectedMedia.length>=MAX_FILES||selectedMedia.some(x=>x.kind==="video");
  }
  async function addFiles(files,kind) {
    for(const file of files) {
      if(selectedMedia.length>=MAX_FILES){toast("แนบได้สูงสุด 5 ไฟล์ต่อโพสต์");break;}
      const allowed=kind==="video"?VIDEO_TYPES:IMAGE_TYPES;
      if(!allowed.includes(file.type)){toast(kind==="video"?"รองรับวิดีโอ MP4 และ WebM":"รองรับรูป JPG, PNG และ WebP");continue;}
      if(kind==="video"&&selectedMedia.some(x=>x.kind==="video")){toast("หนึ่งโพสต์แนบวิดีโอได้ 1 คลิป");continue;}
      const limit=kind==="video"?MAX_VIDEO_BYTES:MAX_IMAGE_BYTES;
      if(file.size<1||file.size>limit){toast(kind==="video"?"วิดีโอจำกัด 50 MB":"รูปภาพจำกัด 5 MB ต่อไฟล์");continue;}
      if(kind==="video") {
        const duration=await mediaDuration(file);
        if(!duration||duration>MAX_VIDEO_SECONDS){toast("คลิปต้องเล่นได้และยาวไม่เกิน 60 วินาที");continue;}
      }
      selectedMedia.push({file,kind,previewUrl:URL.createObjectURL(file)});
    }
    refreshPreviews();
  }
  function renderMedia(media) {
    const grid=node("div","apes-feed-post-media");
    media.forEach((item,index)=>{
      if(item.mime_type.startsWith("video/")) {
        const video=node("video","apes-feed-post-video");
        video.src=item.signedUrl;video.controls=true;video.playsInline=true;video.preload="metadata";
        video.setAttribute("aria-label","คลิปประกอบโพสต์ "+(index+1));grid.append(video);
      } else {
        const link=node("button","apes-feed-image-button");
        link.type="button";const img=node("img");img.src=item.signedUrl;img.alt="ภาพโพสต์ "+(index+1);img.loading="lazy";img.decoding="async";
        link.append(img);link.addEventListener("click",()=>showImage(item.signedUrl,img.alt));grid.append(link);
      }
    });
    return grid;
  }
  function renderComments(post,initialComments,initialReactions,onCountChange) {
    const thread=window.apesPostInteractions?.createCommentThread({
      client,
      tableName:"community_feed_post_comments",
      reactionTable:"community_feed_post_comment_reactions",
      postId:post.id,
      user,
      initialComments,
      initialReactions,
      profileLookup:id=>profileMap.get(id)||{display_name:profileName(id)},
      notifyUser:toast,
      onCountChange,
      maxLength:1500
    });
    if(!thread) {
      const fallback=node("p","community-empty","ระบบความคิดเห็นยังโหลดไม่พร้อม");
      return fallback;
    }
    thread.element.classList.add("apes-feed-comment-thread");
    return thread.element;
  }
  function renderPost(post,reactionsList,comments,commentReactions,media) {
    const card=node("article","apes-feed-post-card community-post-card");
    card.dataset.postId=post.id;
    const head=node("header","apes-feed-post-head");
    const avatar=node("span","apes-feed-avatar apes-profile-clickable",initials(profileName(post.author_id)));
    avatar.dataset.apesProfileId=post.author_id;
    avatar.setAttribute("role","button");avatar.tabIndex=0;
    const p=profileMap.get(post.author_id);
    const isWardrobeOwner = Boolean(window.apesIsOwnerIdentity?.(post.author_id) || window.apesCrownWardrobe?.isOwner?.(post.author_id));
    if(p?.avatar_url){const img=node("img");img.src=p.avatar_url;img.alt="";avatar.replaceChildren(img);}
    const crownZone = post.source_realm === "hidden_realm" ? "hidden-realm" : "apes-one";
    window.apesDecorateOwnerAvatar?.(avatar, post.author_id, p, crownZone);
    window.apesDecorateCareerAvatar?.(avatar, p);
    const authorWebRole = insigniaMap.web.get(post.author_id);
    if (authorWebRole && !isWardrobeOwner) window.apesInsignia?.decorateAvatar(avatar, authorWebRole, { ...(p || {}), vip: insigniaMap.vip?.has(post.author_id) });
    else if (insigniaMap.promo?.has(post.author_id) && !isWardrobeOwner) window.apesInsignia?.decoratePromoAvatar(avatar, p);
    const birthdayKey = insigniaMap.westernZodiac?.get(post.author_id) || insigniaMap.zodiac?.get(post.author_id);
     if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(avatar, birthdayKey, p);
    const copy=node("div","apes-feed-author");
    const authorName=node("b","apes-profile-clickable",profileName(post.author_id));
    authorName.dataset.apesProfileId=post.author_id;
    authorName.setAttribute("role","button");authorName.tabIndex=0;
    copy.append(authorName);
    const authorBadges = [];
    authorBadges.push(...(insigniaMap.trophies.get(post.author_id) || []));
    window.apesInsignia?.appendBadges(authorName, authorBadges, p);
    copy.append(node("small","",new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short"}).format(new Date(post.created_at))));
    if(post.source_realm==="hidden_realm") {
      const origin=node("span","apes-post-origin-badge","✦ โพสต์จากแดนลับแล");
      origin.setAttribute("aria-label","โพสต์จากแดนลับแล");
      Object.assign(origin.style,{display:"inline-flex",alignItems:"center",width:"fit-content",marginTop:"5px",padding:"3px 9px",border:"1px solid #c99b42",borderRadius:"999px",background:"linear-gradient(135deg,#fff0bd,#e2b653)",color:"#392407",fontSize:"10px",fontWeight:"900",lineHeight:"1.35",letterSpacing:".2px"});
      copy.append(origin);
    }
    if (post.status === "scheduled") copy.append(node("small","apes-scheduled-post-label",scheduledPostLabel(post.scheduled_at)));
    head.append(avatar,copy);
    if(post.post_type==="live") {
      const liveBadge=node("span",post.live_status==="live"?"apes-feed-live-badge":"apes-feed-ended-badge",post.live_status==="live"?"● LIVE":"จบไลฟ์แล้ว");
      head.append(liveBadge);
    }
    if(post.author_id===user?.id) {
      const edit=node("button","apes-feed-edit","แก้ไข");edit.type="button";
      edit.addEventListener("click",()=>editPost(post,card));head.append(edit);
      const del=node("button","apes-feed-delete","ลบ");del.type="button";
      del.addEventListener("click",()=>deletePost(post,card));head.append(del);
    }
    card.append(head);
    if(post.body){
      const sticker=window.apesStickers?.parse(post.body);
      if(sticker){
        const rendered=window.apesStickers?.render(sticker);
        if(rendered){rendered.classList.add("apes-feed-post-sticker");card.append(rendered);}
        else card.append(node("p","apes-feed-post-body",post.body));
      }else card.append(window.apesCreateRichText?.(post.body,"apes-feed-post-body") || node("p","apes-feed-post-body",post.body));
    }
    if(media.length)card.append(renderMedia(media));
    if(post.post_type==="live"&&post.live_status==="live") {
      const isHost = post.author_id === user?.id;
      const join=node("button","apes-feed-join-live",isHost?"▶ กลับเข้าห้องไลฟ์":"▶ เข้าชมไลฟ์สด");
      join.type="button";join.addEventListener("click",()=>joinLive(post,isHost));card.append(join);
    }
    if(post.post_type==="live"&&post.live_status==="ended")card.append(node("p","apes-feed-live-ended","การถ่ายทอดสดนี้สิ้นสุดแล้ว"));

    const actions=node("div","apes-feed-post-actions community-post-actions");
    const reactionControl=window.apesPostInteractions?.createReactionControl({
      client,
      tableName:"community_feed_post_reactions",
      entityColumn:"post_id",
      entityId:post.id,
      rows:reactionsList,
      userId:user?.id,
      notifyUser:toast
    });
    if(reactionControl)actions.append(reactionControl);
    const commentsButton=node("button","apes-feed-comment-button","💬 ความคิดเห็น "+comments.length);
    commentsButton.type="button";
    let commentPanel=null;
    commentsButton.addEventListener("click",()=>{
      if(!commentPanel){
        commentPanel=renderComments(post,comments,commentReactions,count=>{
          commentsButton.textContent="💬 ความคิดเห็น "+count;
        });
        card.append(commentPanel);
      } else {commentPanel.remove();commentPanel=null;}
    });
    actions.append(commentsButton);
    card.append(actions);
    return card;
  }
  async function editPost(post,card) {
    const nextBody=window.prompt("แก้ไขข้อความโพสต์",String(post.body||""));
    if(nextBody===null)return;
    const body=nextBody.trim();
    if(!body){toast("ข้อความโพสต์ห้ามว่าง");return;}
    if(body.length>5000){toast("ข้อความโพสต์ยาวเกินกำหนด");return;}
    const {data,error}=await client.from("community_feed_posts")
      .update({body,updated_at:new Date().toISOString()})
      .eq("id",post.id).eq("author_id",user.id)
      .select("id,body,updated_at").maybeSingle();
    if(error||!data){toast("แก้ไขโพสต์ไม่สำเร็จ"+(error?.message?": "+error.message:""));return;}
    post.body=data.body;
    const oldBody=card.querySelector(".apes-feed-post-body");
    if(oldBody)oldBody.remove();
    const sticker=window.apesStickers?.parse(data.body);
    const rendered=sticker?window.apesStickers?.render(sticker):null;
    if(rendered){rendered.classList.add("apes-feed-post-sticker");card.insertBefore(rendered,card.querySelector(".apes-feed-post-actions"));}
    else {
      const bodyNode=window.apesCreateRichText?.(data.body,"apes-feed-post-body")||node("p","apes-feed-post-body",data.body);
      card.insertBefore(bodyNode,card.querySelector(".apes-feed-post-actions"));
    }
    const stamp=card.querySelector(".apes-feed-author small");
    if(stamp)stamp.textContent=new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short"}).format(new Date(post.created_at))+" · แก้ไขแล้ว";
    toast("แก้ไขโพสต์แล้ว");
  }
  async function deletePost(post,card) {
    if(!window.confirm("ต้องการลบโพสต์นี้และไฟล์แนบหรือไม่?"))return;
    const {data:media,error:readError}=await client.from("community_feed_post_media").select("object_path").eq("post_id",post.id);
    if(readError){toast("ตรวจสอบไฟล์ก่อนลบไม่สำเร็จ: "+readError.message);return;}
    const paths=(media||[]).map(row=>row.object_path);
    if(paths.length){
      const {error}=await client.storage.from("apes-feed-media").remove(paths);
      if(error){toast("ลบไฟล์แนบไม่สำเร็จ: "+error.message);return;}
    }
    const {error}=await client.from("community_feed_posts").delete().eq("id",post.id).eq("author_id",user.id);
    if(error)toast("ลบโพสต์ไม่สำเร็จ: "+error.message);
    else {card.remove();toast("ลบโพสต์และไฟล์แนบแล้ว");}
  }
  async function loadFeed() {
    const list=byId("memberFeedList");
    if(!list||!user)return;
    list.replaceChildren(node("p","apes-feed-loading","กำลังโหลดโพสต์..."));
    const {data:posts,error}=await client.from("community_feed_posts")
      .select("id,author_id,body,audience,post_type,live_room_name,live_status,status,scheduled_at,created_at,updated_at,source_realm")
      .order("created_at",{ascending:false}).limit(40);
    if(error){list.replaceChildren(node("p","apes-feed-empty","โหลดฟีดไม่สำเร็จ: "+error.message));return;}
    postRows=posts||[];
    if(!postRows.length){list.replaceChildren(node("p","apes-feed-empty","ยังไม่มีโพสต์จากสมาชิก เริ่มโพสต์แรกได้เลย"));return;}
    const ids=postRows.map(p=>p.id);
    const [mediaResult,reactionsResult,commentsResult]=await Promise.all([
      client.from("community_feed_post_media").select("id,post_id,author_id,object_path,mime_type,byte_size").in("post_id",ids).order("created_at"),
      client.from("community_feed_post_reactions").select("post_id,user_id,reaction").in("post_id",ids),
      client.from("community_feed_post_comments").select("id,post_id,parent_id,author_id,body,created_at,updated_at").in("post_id",ids).order("created_at")
    ]);
    const commentRows=commentsResult.data||[];
    const commentIds=commentRows.map(row=>row.id);
    const authorIds=[...new Set(postRows.map(row=>row.author_id).concat(commentRows.map(row=>row.author_id),[user.id]))];
    const [commentReactionsResult,profilesResult]=await Promise.all([
      commentIds.length
        ?client.from("community_feed_post_comment_reactions").select("comment_id,user_id,reaction").in("comment_id",commentIds)
        :Promise.resolve({data:[],error:null}),
      client.from("profiles").select("id,display_name,avatar_url,occupation_key,occupation_label").in("id",authorIds)
    ]);
    if(profilesResult.error)console.warn("APES feed profiles:",profilesResult.error);
    profileMap=new Map((profilesResult.data||[]).map(p=>[p.id,p]));
    insigniaMap = window.apesInsignia
      ? await window.apesInsignia.loadForUsers(client, authorIds)
      : { web: new Map(), trophies: new Map(), promo: new Set() };
    if(commentReactionsResult.error)console.warn("APES feed comment reactions:",commentReactionsResult.error);
    if(commentsResult.error)console.warn("APES feed comments:",commentsResult.error);

    const mediaRows=mediaResult.data||[];
    const signed=mediaRows.length?await client.storage.from("apes-feed-media").createSignedUrls(mediaRows.map(x=>x.object_path),3600):{data:[],error:null};
    if(signed.error)console.warn("APES feed signed media:",signed.error);
    const signedMap=new Map((signed.data||[]).map(x=>[x.path,x.signedUrl]));
    mediaMap=new Map();
    mediaRows.forEach(row=>{
      const url=signedMap.get(row.object_path);if(!url)return;
      if(!mediaMap.has(row.post_id))mediaMap.set(row.post_id,[]);
      mediaMap.get(row.post_id).push({...row,signedUrl:url});
    });
    const reactionsMap=new Map(),commentsMap=new Map();
    (reactionsResult.data||[]).forEach(row=>{if(!reactionsMap.has(row.post_id))reactionsMap.set(row.post_id,[]);reactionsMap.get(row.post_id).push(row);});
    commentRows.forEach(row=>{if(!commentsMap.has(row.post_id))commentsMap.set(row.post_id,[]);commentsMap.get(row.post_id).push(row);});
    list.replaceChildren();
    postRows.forEach(post=>list.append(renderPost(
      post,
      reactionsMap.get(post.id)||[],
      commentsMap.get(post.id)||[],
      commentReactionsResult.data||[],
      mediaMap.get(post.id)||[]
    )));
  }
  async function publishStickerPost(sticker) {
    if(!user||!sticker?.value){toast("กรุณาเข้าสู่ระบบก่อนโพสต์สติ๊กเกอร์");return false;}
    const button=byId("publishFeedPost");
    button.disabled=true;
    try{
      const scheduledAt=scheduledAtFromInput(byId("feedScheduleAt"));
      const body=window.apesStickers.stickerBody(sticker);
      const {error}=await client.from("community_feed_posts").insert({
        author_id:user.id,body,audience:"public",post_type:"post",
        source_realm:(document.body?.dataset?.apesTheme==="realm-gold" || /hidden-realm-world\.html$/i.test(location.pathname))?"hidden_realm":"apes_one",
        scheduled_at:scheduledAt,publish_ready:true
      });
      if(error)throw error;
      if(byId("feedScheduleAt")){byId("feedScheduleAt").value="";setupScheduleInput(byId("feedScheduleAt"));}
      toast(scheduledAt?"ตั้งเวลาโพสต์สติ๊กเกอร์แล้ว":"เผยแพร่สติ๊กเกอร์ลง APES Feed แล้ว");
      await loadFeed();
      return true;
    }catch(error){
      console.error("APES feed sticker post failed:",error);
      toast("โพสต์สติ๊กเกอร์ไม่สำเร็จ: "+(error?.message||"เกิดข้อผิดพลาด"));
      return false;
    }finally{button.disabled=false;}
  }

  async function publishPost() {
    if(!user){toast("กรุณาเข้าสู่ระบบก่อนโพสต์");return;}
    const body=byId("postText").value.trim();
    if(!body&&!selectedMedia.length){toast("พิมพ์ข้อความหรือแนบไฟล์ก่อนโพสต์");return;}
    const button=byId("publishFeedPost");
    button.disabled=true;button.textContent="กำลังเผยแพร่...";
    let postId=null;const uploaded=[];
    try {
      const scheduledAt = scheduledAtFromInput(byId("feedScheduleAt"));
      const {data:post,error}=await client.from("community_feed_posts").insert({
        author_id:user.id,body,audience:"public",post_type:"post",source_realm:(document.body?.dataset?.apesTheme==="realm-gold" || /hidden-realm-world\.html$/i.test(location.pathname))?"hidden_realm":"apes_one",scheduled_at:scheduledAt,publish_ready:!(scheduledAt && selectedMedia.length)
      }).select("id").single();
      if(error)throw error;postId=post.id;
      const mediaRows=[];
      for(let i=0;i<selectedMedia.length;i++){
        const item=selectedMedia[i],file=item.file;
        const ext=file.type==="image/jpeg"?"jpg":file.type==="image/png"?"png":file.type==="image/webp"?"webp":file.type==="video/mp4"?"mp4":"webm";
        const path=user.id+"/"+postId+"/"+crypto.randomUUID()+"."+ext;
        button.textContent="กำลังอัปโหลด "+(i+1)+"/"+selectedMedia.length;
        const {error:uploadError}=await client.storage.from("apes-feed-media").upload(path,file,{
          cacheControl:"3600",upsert:false,contentType:file.type
        });
        if(uploadError)throw uploadError;
        uploaded.push(path);
        mediaRows.push({post_id:postId,author_id:user.id,object_path:path,mime_type:file.type,byte_size:file.size});
      }
      if(mediaRows.length){
        const {error:mediaError}=await client.from("community_feed_post_media").insert(mediaRows);
        if(mediaError)throw mediaError;
        if(scheduledAt){
          const {data:readyRow,error:readyError}=await client.from("community_feed_posts")
            .update({publish_ready:true}).eq("id",postId).eq("author_id",user.id).select("id").single();
          if(readyError||!readyRow)throw readyError||new Error("ยืนยันไฟล์แนบของโพสต์ตามเวลาไม่สำเร็จ");
        }
      }
      byId("postText").value="";
      if (byId("feedScheduleAt")) { byId("feedScheduleAt").value=""; setupScheduleInput(byId("feedScheduleAt")); }
      selectedMedia.forEach(x=>URL.revokeObjectURL(x.previewUrl));selectedMedia=[];
      refreshPreviews();
      toast(scheduledAt ? "บันทึกโพสต์แล้ว จะเผยแพร่ตามเวลาที่ตั้งไว้" : "เผยแพร่โพสต์ลง APES Feed แล้ว");
      await loadFeed();
    }catch(error){
      console.error("APES feed post failed:",error);
      if(uploaded.length)await client.storage.from("apes-feed-media").remove(uploaded);
      if(postId)await client.from("community_feed_posts").delete().eq("id",postId).eq("author_id",user.id);
      toast("เผยแพร่โพสต์ไม่สำเร็จ: "+(error.message||"เกิดข้อผิดพลาด"));
    }finally{button.disabled=false;button.textContent="โพสต์";}
  }
  async function init() {
    const verifiedUser = typeof window.apesGetVerifiedUser === "function"
      ? await window.apesGetVerifiedUser()
      : (await client.auth.getUser()).data?.user;
    if(!verifiedUser){byId("memberFeedList")?.replaceChildren(node("p","apes-feed-empty","กรุณาเข้าสู่ระบบเพื่อดูฟีดสมาชิก"));return;}
    user=verifiedUser;
    const profileResult=await client.from("profiles").select("id,display_name,avatar_url").eq("id",user.id).maybeSingle();
    profile=profileResult.data||{display_name:user.user_metadata?.display_name||user.email?.split("@")[0]||"สมาชิก APES"};
    const avatar=byId("composerAvatar");
    if(avatar&&profile.avatar_url){const img=node("img");img.src=profile.avatar_url;img.alt="";avatar.replaceChildren(img);}
    byId("feedAttachImages").addEventListener("click",()=>byId("feedImageInput").click());
    byId("feedAttachVideo").addEventListener("click",()=>byId("feedVideoInput").click());
    byId("feedImageInput").addEventListener("change",async()=>{
      const files=Array.from(byId("feedImageInput").files||[]);byId("feedImageInput").value="";await addFiles(files,"image");
    });
    byId("feedVideoInput").addEventListener("change",async()=>{
      const files=Array.from(byId("feedVideoInput").files||[]);byId("feedVideoInput").value="";await addFiles(files,"video");
    });
    setupScheduleInput(byId("feedScheduleAt"));
    byId("publishFeedPost").addEventListener("click",publishPost);
    const stickerComposer=window.apesStickers?.createPicker({
      client,buttonLabel:"🎨 สติ๊กเกอร์",onChoose:publishStickerPost
    });
    if(stickerComposer)byId("publishFeedPost").parentElement.insertBefore(stickerComposer,byId("publishFeedPost"));
    byId("feedGoLive").addEventListener("click",startLive);
    await loadFeed();
    let reloadTimer = null;
    const feedChannel = client.channel("apes-global-member-feed")
      .on("postgres_changes",{
        event:"*",
        schema:"public",
        table:"community_feed_posts"
      },()=>{
        clearTimeout(reloadTimer);
        reloadTimer=setTimeout(()=>loadFeed().catch(error=>console.warn("APES realtime feed refresh:",error)),500);
      })
      .subscribe();
    window.addEventListener("beforeunload",()=>client.removeChannel(feedChannel),{once:true});
  }
  init().catch(error=>{console.error("APES feed init:",error);toast("เปิดฟีดสมาชิกไม่สำเร็จ: "+error.message);});
})();