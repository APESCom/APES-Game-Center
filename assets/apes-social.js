(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, experimental: { recoveryCodes: true } }
  });
  window.apesSupabaseClient = client;
  let verifiedUserPromise = null;
  window.apesGetVerifiedUser = () => {
    if (!verifiedUserPromise) {
      verifiedUserPromise = client.auth.getUser()
        .then(({ data, error }) => {
          if (error) throw error;
          return data?.user || null;
        })
        .catch(error => {
          verifiedUserPromise = null;
          throw error;
        });
    }
    return verifiedUserPromise;
  };
  let communityModulePromise = null;
  window.apesLoadCommunityModule = () => {
    if (typeof window.apesOpenCommunityGroup === "function") return Promise.resolve();
    if (!communityModulePromise) {
      communityModulePromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "assets/apes-community.js?v=73";
        script.async = true;
        script.onload = () => {
          if (typeof window.apesOpenCommunityGroup === "function") resolve();
          else {
            communityModulePromise = null;
            reject(new Error("ระบบกลุ่มโหลดไม่ครบ กรุณาลองใหม่"));
          }
        };
        script.onerror = () => {
          communityModulePromise = null;
          reject(new Error("โหลดระบบกลุ่มไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองใหม่"));
        };
        document.head.append(script);
      });
    }
    return communityModulePromise;
  };
  const $ = id => document.getElementById(id);
  let currentUser = null;
  let currentWebRole = null;
  let currentWebRoleVip = false;
  let currentOccupationProfile = null;
  let toastTimer = null;
  const toast = message => {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 3000);
  };
  const initials = value => (String(value || "A").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("") || "A").toUpperCase();
  // Owner identity is shown only for the trusted immutable auth UUID.
  const APES_OWNER_USER_IDS = new Set(["619d5c69-c170-485b-917e-3fbdab96db39"]);
  window.apesIsOwnerIdentity = userId => APES_OWNER_USER_IDS.has(String(userId || ""));
  const APES_CAREER_DEFINITIONS = {"doctor":{"icon":"⚕","label":"แพทย์"},"nurse":{"icon":"🩺","label":"พยาบาล"},"village_health_volunteer":{"icon":"♥","label":"อาสาสมัครสาธารณสุขประจำหมู่บ้าน (อสม.)"},"teacher":{"icon":"📚","label":"ครู / อาจารย์"},"farmer":{"icon":"🌾","label":"เกษตรกร"},"computer_technician":{"icon":"🖥","label":"ช่างคอมพิวเตอร์"},"electrician":{"icon":"⚡","label":"ช่างไฟฟ้า"},"mechanic":{"icon":"🔧","label":"ช่างยนต์ / ช่างเครื่อง"},"programmer":{"icon":"⌨","label":"โปรแกรมเมอร์ / นักพัฒนาซอฟต์แวร์"},"designer":{"icon":"🎨","label":"นักออกแบบ / กราฟิก"},"merchant":{"icon":"🪙","label":"ค้าขาย"},"other":{"icon":"💼","label":"อาชีพอื่น ๆ"}};
  window.apesDecorateCareerAvatar = (node, profile) => {
    if (!node || !profile?.occupation_key || node.querySelector(".apes-career-badge")) return;
    const career = APES_CAREER_DEFINITIONS[profile.occupation_key];
    if (!career) return;
    const label = String(profile.occupation_label || career.label).trim();
    if (!label) return;
    node.classList.add("apes-career-avatar");
    const badge = document.createElement("span");
    badge.className = "apes-career-badge";
    if (profile.occupation_key === "nurse") {
      badge.innerHTML = '<svg viewBox="0 0 64 48" aria-hidden="true" focusable="false"><path d="M13 24Q13 8 32 7Q51 8 51 24L55 31Q32 42 9 31Z" fill="#F8FBFF" stroke="#91A6BA" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 24Q32 31 51 24" fill="none" stroke="#C5D2DE" stroke-width="1.8"/><path d="M29 12h6v6h6v6h-6v6h-6v-6h-6v-6h6Z" fill="#D94A54" stroke="#A72D39" stroke-width="1"/></svg>';
    } else if (profile.occupation_key === "merchant") {
      badge.innerHTML = '<svg viewBox="0 0 64 40" aria-hidden="true" focusable="false"><path d="M22 16C14 7 8 5 3 7c4 3 6 7 6 11-4 1-6 4-7 8 7-3 13-3 21 1M42 16c8-9 14-11 19-9-4 3-6 7-6 11 4 1 6 4 7 8-7-3-13-3-21 1" fill="#AEB8C4" stroke="#647181" stroke-width="1.8" stroke-linejoin="round"/><path d="M32 4 37 8 43 8 45 14 50 18 48 24 50 30 44 33 41 38 34 37 28 39 24 34 18 32 19 25 16 20 21 15 22 9 29 9Z" fill="#DCE3EA" stroke="#718092" stroke-width="1.8"/><circle cx="32" cy="23" r="10" fill="#BBC5D0" stroke="#667587" stroke-width="1.6"/><path d="M35.5 17.5c-1-1-2.2-1.5-3.8-1.5-2.2 0-3.8 1.2-3.8 3 0 4.5 8 1.8 8 6.2 0 1.8-1.7 3.2-4.1 3.2-1.7 0-3.2-.6-4.4-1.8M32 13v20" fill="none" stroke="#687789" stroke-width="1.5" stroke-linecap="round"/></svg>';
    } else {
      badge.textContent = career.icon;
    }
    const tooltip = "อาชีพ: " + label + " · สมาชิกระบุเอง ไม่ใช่การรับรองคุณวุฒิ";
    if (window.apesInsignia?.bindTooltip) window.apesInsignia.bindTooltip(badge, tooltip);
    else { badge.title = tooltip; badge.setAttribute("aria-label", tooltip); }
    node.append(badge);
  };
  window.apesCareerDefinitions = APES_CAREER_DEFINITIONS;
  // Special profile distinction: graduation honor frame is assigned to this exact member UUID.
  const APES_GRADUATION_USER_IDS = new Set(["c229586c-9d29-4da4-9e97-d5332e295c16"]);
  window.apesDecorateGraduationAvatar = (node, userId) => {
    if (!node || !APES_GRADUATION_USER_IDS.has(String(userId || "")) || node.querySelector(".apes-graduation-mark")) return;
    node.classList.add("apes-graduation-frame");
    const mark = document.createElement("span");
    mark.className = "apes-graduation-mark";
    mark.innerHTML = '<svg viewBox="0 0 64 44" aria-hidden="true" focusable="false"><path d="M3 13.5 32 2 61 13.5 32 25Z" fill="#171923" stroke="#D7A83A" stroke-width="2.2" stroke-linejoin="round"/><path d="M16 19 16.8 28Q32 37 47.2 28L48 19 32 26Z" fill="#090B12" stroke="#C9972B" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 14.5 32 5 56 14.5" fill="none" stroke="#FFF0B1" stroke-width="1.2" stroke-linecap="round" opacity=".9"/><path d="M56 14.5Q58 17 57.5 21.5" fill="none" stroke="#F2C65D" stroke-width="1.8" stroke-linecap="round"/><circle cx="57.5" cy="22.5" r="1.8" fill="#FFE8A0" stroke="#9A6918" stroke-width=".8"/><path d="M57.5 24.2 55.5 32.5M57.5 24.2 57.5 34M57.5 24.2 59.5 32.5" fill="none" stroke="#E7B746" stroke-width="1.5" stroke-linecap="round"/><path d="M55.5 32.5 54.8 34.2M57.5 34 57.5 35.2M59.5 32.5 60.2 34.2" fill="none" stroke="#FFE49A" stroke-width="1" stroke-linecap="round"/></svg>';
    if (window.apesInsignia?.bindTooltip) window.apesInsignia.bindTooltip(mark, "นักศึกษา VIP");
    else {
      mark.title = "นักศึกษา VIP";
      mark.setAttribute("aria-label", "นักศึกษา VIP");
    }
    node.append(mark);
  };
  // Shared decorator used by feeds and member profile views.
  window.apesDecorateOwnerAvatar = (node, userId, profile, crownZone) => {
    if (!node) return;
    window.apesDecorateGraduationAvatar(node, userId);
    if (!APES_OWNER_USER_IDS.has(String(userId || ""))) return;
    node.classList.add("apes-owner-frame", "apes-owner-avatar-inline");
    // Keep the dedicated APES OWNER crown only; remove any generic web-owner crown left by another renderer.
    node.querySelectorAll(":scope > .apes-insignia-avatar-badge").forEach(badge => badge.remove());
    node.classList.remove("apes-insignia-avatar-owner");
    if (window.apesCrownWardrobe) { window.apesCrownWardrobe.decorateAvatar(node, userId, profile, crownZone); return; }
    if (node.querySelector(".apes-owner-crown")) return;
    const crown = document.createElement("span");
    crown.className = "apes-owner-crown";
    crown.innerHTML = '<svg viewBox="0 0 96 64" aria-hidden="true" focusable="false"><path d="M8 15 L25 29 L33 7 L48 25 L63 7 L71 29 L88 15 L80 48 Q48 57 16 48 Z" fill="#8A5B12" opacity=".65" transform="translate(0 3)"/><path d="M8 13 L25 27 L33 5 L48 23 L63 5 L71 27 L88 13 L80 46 Q48 55 16 46 Z" fill="#F3C64F" stroke="#80500D" stroke-width="2.8" stroke-linejoin="round"/><path d="M13 18 L25 28 L32 10 M83 18 L71 28 L64 10 M48 25 L48 43" fill="none" stroke="#FFF0A6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 39 Q48 47 80 39 L78 51 Q48 59 18 51 Z" fill="#D9971D" stroke="#80500D" stroke-width="2.4" stroke-linejoin="round"/><path d="M20 42 Q48 49 76 42" fill="none" stroke="#FFE995" stroke-width="1.5" stroke-linecap="round"/><path d="M48 29 L55 37 L48 45 L41 37 Z" fill="#087B49" stroke="#06492E" stroke-width="1.8"/><path d="M48 31 L52 37 L48 42 Z" fill="#5AF0A3" opacity=".9"/><circle cx="8" cy="13" r="3.3" fill="#FFE58B" stroke="#80500D" stroke-width="1.5"/><circle cx="33" cy="5" r="3.3" fill="#FFE58B" stroke="#80500D" stroke-width="1.5"/><circle cx="48" cy="23" r="3.3" fill="#FFE58B" stroke="#80500D" stroke-width="1.5"/><circle cx="63" cy="5" r="3.3" fill="#FFE58B" stroke="#80500D" stroke-width="1.5"/><circle cx="88" cy="13" r="3.3" fill="#FFE58B" stroke="#80500D" stroke-width="1.5"/></svg>';
    const crownTooltip = "เจ้าของ APES";
    if (window.apesInsignia?.bindTooltip) window.apesInsignia.bindTooltip(crown, crownTooltip);
    else { crown.title = crownTooltip; crown.dataset.apesTooltip = crownTooltip; }
    node.append(crown);
  };
  function setAvatar(url, name) {
    const isOwner = currentWebRole === "web_owner" || Boolean(currentUser?.id && APES_OWNER_USER_IDS.has(currentUser.id));
    const isExecutive = !isOwner && currentWebRole === "executive";
    const isAuditor = !isOwner && currentWebRole === "web_auditor";
    const targets = [$("topAvatar"), $("profileAvatar"), $("composerAvatar")];
    targets.forEach(node => {
      const isOwnerTarget = isOwner && (node.id === "topAvatar" || node.id === "profileAvatar");
      const isExecutiveTarget = isExecutive && (node.id === "topAvatar" || node.id === "profileAvatar");
      const isAuditorTarget = isAuditor && (node.id === "topAvatar" || node.id === "profileAvatar");
      node.classList.toggle("apes-owner-frame", isOwnerTarget);
      node.classList.toggle("apes-executive-frame", isExecutiveTarget);
      node.classList.toggle("apes-auditor-frame", isAuditorTarget);
      node.classList.toggle("apes-owner-profile", isOwner && node.id === "profileAvatar");
      node.classList.toggle("apes-owner-top", isOwner && node.id === "topAvatar");
      node.title = isOwnerTarget ? (window.apesCrownWardrobe?.currentLabel?.() || "เจ้าของ APES") : isExecutiveTarget ? "APES EXECUTIVE" : isAuditorTarget ? "ผู้ควบคุม / ตรวจสอบ APES" : "";
      node.replaceChildren();

      if (url) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = "รูปโปรไฟล์";
        img.loading = "lazy";
        node.append(img);
        node.classList.add("has-avatar-image");
      } else {
        node.textContent = initials(name);
        node.classList.remove("has-avatar-image");
      }

      if (isExecutiveTarget && window.apesInsignia) {
        window.apesInsignia.decorateAvatar(node, "web_executive", { vip: currentWebRoleVip });
      }
      if (isAuditorTarget && window.apesInsignia) {
        window.apesInsignia.decorateAvatar(node, "web_auditor");
      }

      if (node.id !== "composerAvatar" && currentUser?.id) {
        window.apesDecorateGraduationAvatar?.(node, currentUser.id);
        window.apesDecorateCareerAvatar?.(node, currentOccupationProfile);
      }
      if (isOwnerTarget && window.apesCrownWardrobe) {
        window.apesCrownWardrobe.activate(currentUser?.id);
        window.apesCrownWardrobe.decorateAvatar(node, currentUser?.id);
      } else if (isOwnerTarget) {
        const crown = document.createElement("span");
        crown.className = "apes-owner-crown";
        crown.innerHTML = "<svg viewBox=\"0 0 96 64\" role=\"img\" aria-hidden=\"true\" focusable=\"false\">\n  <path d=\"M8 15 L25 29 L33 7 L48 25 L63 7 L71 29 L88 15 L80 48 Q48 57 16 48 Z\" fill=\"#8A5B12\" opacity=\".65\" transform=\"translate(0 3)\"/>\n  <path d=\"M8 13 L25 27 L33 5 L48 23 L63 5 L71 27 L88 13 L80 46 Q48 55 16 46 Z\" fill=\"#F3C64F\" stroke=\"#80500D\" stroke-width=\"2.8\" stroke-linejoin=\"round\"/>\n  <path d=\"M13 18 L25 28 L32 10 M83 18 L71 28 L64 10 M48 25 L48 43\" fill=\"none\" stroke=\"#FFF0A6\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n  <path d=\"M16 39 Q48 47 80 39 L78 51 Q48 59 18 51 Z\" fill=\"#D9971D\" stroke=\"#80500D\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/>\n  <path d=\"M20 42 Q48 49 76 42\" fill=\"none\" stroke=\"#FFE995\" stroke-width=\"1.5\" stroke-linecap=\"round\"/>\n  <path d=\"M48 29 L55 37 L48 45 L41 37 Z\" fill=\"#087B49\" stroke=\"#06492E\" stroke-width=\"1.8\"/>\n  <path d=\"M48 31 L52 37 L48 42 Z\" fill=\"#5AF0A3\" opacity=\".9\"/>\n  <circle cx=\"8\" cy=\"13\" r=\"3.3\" fill=\"#FFE58B\" stroke=\"#80500D\" stroke-width=\"1.5\"/>\n  <circle cx=\"33\" cy=\"5\" r=\"3.3\" fill=\"#FFE58B\" stroke=\"#80500D\" stroke-width=\"1.5\"/>\n  <circle cx=\"48\" cy=\"23\" r=\"3.3\" fill=\"#FFE58B\" stroke=\"#80500D\" stroke-width=\"1.5\"/>\n  <circle cx=\"63\" cy=\"5\" r=\"3.3\" fill=\"#FFE58B\" stroke=\"#80500D\" stroke-width=\"1.5\"/>\n  <circle cx=\"88\" cy=\"13\" r=\"3.3\" fill=\"#FFE58B\" stroke=\"#80500D\" stroke-width=\"1.5\"/>\n</svg>";
        crown.setAttribute("aria-hidden", "true");
        node.append(crown);

        if (node.id === "profileAvatar") {
          const ownerTitle = document.createElement("span");
          ownerTitle.className = "apes-owner-title";
          ownerTitle.textContent = "APES OWNER";
          node.append(ownerTitle);
        }
      }
    });
    // Load both the primary role crown and the separate birth-animal marker.
    const decoratedUserId = currentUser?.id;
    if (decoratedUserId && window.apesInsignia?.loadForUsers) {
      window.apesInsignia.loadForUsers(client, [decoratedUserId]).then(insignias => {
        if (currentUser?.id !== decoratedUserId) return;
        const webRole = insignias.web.get(decoratedUserId);
        const birthdayProfile = { ...(currentOccupationProfile || {}), id: decoratedUserId };
        const crownTargets = [ $("topAvatar"), $("profileAvatar"), $("composerAvatar") ].filter(Boolean);
        crownTargets.forEach(node => {
          if (!node) return;
          // Birthday badge clicks must carry the member UUID; the avatar elements
          // themselves do not have an account ID in the homepage markup.
          node.dataset.apesProfileId = decoratedUserId;
          if (!node.querySelector(":scope > .apes-insignia-avatar-badge") && webRole) {
            window.apesInsignia.decorateAvatar(node, webRole, { vip: insignias.vip?.has(decoratedUserId) });
          } else if (!node.querySelector(":scope > .apes-insignia-avatar-badge") && insignias.promo.has(decoratedUserId)) {
            window.apesInsignia.decoratePromoAvatar(node, birthdayProfile);
          }
          const animalKey = insignias.zodiac?.get(decoratedUserId);
          const westernKey = insignias.westernZodiac?.get(decoratedUserId);
          if (animalKey) {
            window.apesInsignia.decorateZodiacAvatar(node, animalKey, birthdayProfile);
          } else if (westernKey) {
            window.apesInsignia.decorateWesternZodiacAvatar(node, westernKey, birthdayProfile);
          }
        });
      }).catch(error => console.warn("APES member crown load:", error));
    }
  }
  window.apesRefreshCareerAvatar = async () => {
    if (!currentUser?.id) return;
    const { data, error } = await client.from("profiles")
      .select("occupation_key,occupation_label").eq("id", currentUser.id).maybeSingle();
    if (error) throw error;
    currentOccupationProfile = data || null;
    const name = $("topName")?.textContent || "สมาชิก APES";
    setAvatar(currentUser.user_metadata?.avatar_url || "", name);
  };
  function setCover(url) {
    const cover = $("profileCover");
    const image = $("coverImage");
    if (url) { image.src = url; image.hidden = false; cover.classList.add("has-cover-image"); }
    else { image.removeAttribute("src"); image.hidden = true; cover.classList.remove("has-cover-image"); }
  }
  function setCoverStatus(message, kind) {
    const node = $("coverUploadStatus");
    if (!node) return;
    node.textContent = message;
    node.dataset.kind = kind || "info";
  }
  function setAvatarStatus(message, kind) {
    const node = $("avatarUploadStatus");
    node.textContent = message;
    node.dataset.kind = kind || "info";
  }
  window.apesGetVerifiedUser().then(async verifiedUser => {
    if (!verifiedUser) return;
    currentUser = verifiedUser;
    const user = currentUser;
    try {
      const roleResponse = await client.from("apes_web_insignias").select("role_key,assigned_by").eq("user_id", user.id);
      if (!roleResponse.error) {
        const roleRows = roleResponse.data || [];
        currentWebRole = roleRows.some(row => row.role_key === "web_owner")
          ? "web_owner"
          : roleRows.some(row => row.role_key === "executive" || row.role_key === "web_executive")
            ? "executive"
            : roleRows.some(row => row.role_key === "web_auditor") ? "web_auditor" : null;
        currentWebRoleVip = currentWebRole === "executive" &&
          (roleResponse.data || []).some(row => row.role_key === "executive" && row.assigned_by);
      }
    } catch (roleError) { console.warn("APES web role lookup:", roleError); }
    const profileResponse = await client.from("profiles").select("display_name,occupation_key,occupation_label").eq("id", user.id).maybeSingle();
    if (!profileResponse.error) currentOccupationProfile = profileResponse.data || null;
    const name = profileResponse.data?.display_name || user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "สมาชิก APES";
    $("topName").textContent = name;
    $("leftName").textContent = name;
    $("leftEmail").textContent = user.email || "สมาชิก APES";
    setAvatar(user.user_metadata?.avatar_url || "", name);
    setCover(user.user_metadata?.cover_url || "");
    await loadWalletSummary(user.id);
  }).catch(error => console.warn("APES account verification failed:", error));
  async function loadWalletSummary(userId) {
    const { data, error } = await client.from("wallets").select("*").eq("user_id", userId).maybeSingle();
    if (error || !data) return;
    const pick = keys => {
      for (const key of keys) if (data[key] !== undefined && data[key] !== null) return Number(data[key]).toLocaleString("th-TH");
      return null;
    };
    const silver = pick(["earned_balance","silver_balance","silver","balance_silver"]);
    const gold = pick(["paid_balance","gold_balance","gold","balance_gold"]);
    if (silver !== null) $("silverBalance").textContent = silver;
    if (gold !== null) $("goldBalance").textContent = gold;
  }
  const coverEditor = (() => {
    const modal = document.createElement("div");
    modal.className = "cover-editor";
    modal.hidden = true;
    modal.innerHTML = `
      <div class="cover-editor-panel" role="dialog" aria-modal="true" aria-labelledby="coverEditorTitle">
        <div class="cover-editor-heading"><div><span>APES PROFILE</span><h2 id="coverEditorTitle">จัดตำแหน่งภาพหน้าปก</h2></div><button type="button" class="cover-close" aria-label="ปิด">✕</button></div>
        <p class="cover-editor-help">ลากภาพเพื่อจัดตำแหน่ง และใช้แถบซูมเพื่อขยายหรือย่อภาพ</p>
        <div class="cover-crop-frame"><canvas width="1200" height="560" aria-label="ตัวอย่างภาพหน้าปก"></canvas><span class="cover-drag-hint">ลากเพื่อจัดตำแหน่ง</span></div>
        <label class="cover-zoom-label">ซูมภาพ <input class="cover-zoom" type="range" min="1" max="3" step="0.01" value="1"></label>
        <div class="cover-editor-actions"><button type="button" class="cover-cancel">ยกเลิก</button><button type="button" class="cover-save">บันทึกภาพหน้าปก</button></div>
      </div>`;
    document.body.append(modal);
    const canvas = modal.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    const zoomInput = modal.querySelector(".cover-zoom");
    let source = null, zoom = 1, offsetX = 0, offsetY = 0, baseScale = 1, dragging = false, lastX = 0, lastY = 0, resolveChoice = null;
    const draw = () => {
      if (!source) return;
      const scale = baseScale * zoom;
      const width = source.naturalWidth * scale, height = source.naturalHeight * scale;
      const maxX = Math.max(0, (width - canvas.width) / 2);
      const maxY = Math.max(0, (height - canvas.height) / 2);
      offsetX = Math.max(-maxX, Math.min(maxX, offsetX));
      offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle = "#07170f"; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(source,(canvas.width-width)/2+offsetX,(canvas.height-height)/2+offsetY,width,height);
    };
    const close = value => { modal.hidden = true; source = null; if (resolveChoice) resolveChoice(value); resolveChoice = null; };
    modal.querySelector(".cover-close").addEventListener("click",()=>close(null));
    modal.querySelector(".cover-cancel").addEventListener("click",()=>close(null));
    modal.addEventListener("click",e=>{if(e.target===modal)close(null);});
    zoomInput.addEventListener("input",()=>{zoom=Number(zoomInput.value);draw();});
    canvas.addEventListener("pointerdown",e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener("pointermove",e=>{if(!dragging)return;const rect=canvas.getBoundingClientRect();offsetX+=(e.clientX-lastX)*canvas.width/rect.width;offsetY+=(e.clientY-lastY)*canvas.height/rect.height;lastX=e.clientX;lastY=e.clientY;draw();});
    canvas.addEventListener("pointerup",()=>dragging=false);
    canvas.addEventListener("pointercancel",()=>dragging=false);
    modal.querySelector(".cover-save").addEventListener("click",()=>{canvas.toBlob(blob=>close(blob),"image/jpeg",0.9);});
    return file => new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error("อ่านไฟล์ภาพไม่สำเร็จ"));
      reader.onload=()=>{
        const img=new Image();
        img.onerror=()=>reject(new Error("เปิดไฟล์ภาพไม่สำเร็จ"));
        img.onload=()=>{
          source=img; zoom=1; offsetX=0; offsetY=0;
          baseScale=Math.max(canvas.width/img.naturalWidth,canvas.height/img.naturalHeight);
          zoomInput.value="1"; draw(); modal.hidden=false; resolveChoice=resolve;
        };
        img.src=reader.result;
      };
      reader.readAsDataURL(file);
    });
  })();
  // Square avatar crop editor: mouse, touch and pen are handled by Pointer Events.
  const avatarEditor = (() => {
    const modal = document.createElement("div");
    modal.className = "cover-editor avatar-editor"; modal.hidden = true;
    modal.innerHTML = `
      <div class="cover-editor-panel" role="dialog" aria-modal="true" aria-labelledby="avatarEditorTitle">
        <div class="cover-editor-heading"><div><span>APES PROFILE</span><h2 id="avatarEditorTitle">จัดตำแหน่งรูปโปรไฟล์</h2></div><button type="button" class="cover-close" aria-label="ปิด">✕</button></div>
        <p class="cover-editor-help">ลากรูปเพื่อเลื่อนตำแหน่งให้พอดีกับกรอบวงกลม และใช้แถบซูมเพื่อขยายหรือย่อ</p>
        <div class="cover-crop-frame"><canvas width="800" height="800" aria-label="ตัวอย่างรูปโปรไฟล์"></canvas><span class="cover-drag-hint">แตะค้างแล้วลากเพื่อจัดตำแหน่ง</span></div>
        <label class="cover-zoom-label">ซูมภาพ <input class="cover-zoom" type="range" min="1" max="3" step="0.01" value="1"></label>
        <div class="cover-editor-actions"><button type="button" class="cover-cancel">ยกเลิก</button><button type="button" class="cover-save">บันทึกรูปโปรไฟล์</button></div>
      </div>`;
    document.body.append(modal);
    const canvas = modal.querySelector("canvas"), ctx = canvas.getContext("2d"), zoomInput = modal.querySelector(".cover-zoom");
    let source = null, zoom = 1, offsetX = 0, offsetY = 0, baseScale = 1, dragging = false, lastX = 0, lastY = 0, resolveChoice = null;
    const draw = () => {
      if (!source) return;
      const scale = baseScale * zoom, width = source.naturalWidth * scale, height = source.naturalHeight * scale;
      const maxX = Math.max(0, (width - canvas.width) / 2), maxY = Math.max(0, (height - canvas.height) / 2);
      offsetX = Math.max(-maxX, Math.min(maxX, offsetX)); offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#07170f"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, (canvas.width - width) / 2 + offsetX, (canvas.height - height) / 2 + offsetY, width, height);
    };
    const close = value => { modal.hidden = true; source = null; dragging = false; if (resolveChoice) resolveChoice(value); resolveChoice = null; };
    modal.querySelector(".cover-close").addEventListener("click", () => close(null));
    modal.querySelector(".cover-cancel").addEventListener("click", () => close(null));
    modal.addEventListener("click", event => { if (event.target === modal) close(null); });
    zoomInput.addEventListener("input", () => { zoom = Number(zoomInput.value); draw(); });
    canvas.addEventListener("pointerdown", event => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault(); dragging = true; lastX = event.clientX; lastY = event.clientY; canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
      if (!dragging) return;
      event.preventDefault(); const rect = canvas.getBoundingClientRect();
      offsetX += (event.clientX - lastX) * canvas.width / Math.max(1, rect.width);
      offsetY += (event.clientY - lastY) * canvas.height / Math.max(1, rect.height);
      lastX = event.clientX; lastY = event.clientY; draw();
    });
    const stopDrag = () => { dragging = false; };
    canvas.addEventListener("pointerup", stopDrag); canvas.addEventListener("pointercancel", stopDrag); canvas.addEventListener("lostpointercapture", stopDrag);
    modal.querySelector(".cover-save").addEventListener("click", () => canvas.toBlob(blob => close(blob), "image/jpeg", 0.92));
    return file => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("อ่านไฟล์รูปโปรไฟล์ไม่สำเร็จ"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("เปิดไฟล์รูปโปรไฟล์ไม่สำเร็จ"));
        img.onload = () => { source = img; zoom = 1; offsetX = 0; offsetY = 0; baseScale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight); zoomInput.value = "1"; draw(); modal.hidden = false; resolveChoice = resolve; };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  })();
  $("coverFileInput").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!currentUser) { toast("กรุณาเข้าสู่ระบบใหม่อีกครั้ง"); event.target.value = ""; return; }
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { toast("รองรับเฉพาะ JPG, PNG หรือ WebP"); event.target.value = ""; return; }
    if (file.size > 10 * 1024 * 1024) { toast("ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 10 MB"); event.target.value = ""; return; }
    const button = document.querySelector(".cover-edit-button");
    button.disabled = true;
    try {
      const croppedBlob = await coverEditor(file);
      if (!croppedBlob) return;
      if (croppedBlob.size > 2 * 1024 * 1024) throw new Error("ภาพที่จัดแล้วมีขนาดเกิน 2 MB");
      button.textContent = "กำลังอัปโหลด…";
      const path = currentUser.id + "/cover.jpg";
      const { error: uploadError } = await client.storage.from("avatars").upload(path, croppedBlob, {
        cacheControl: "3600", upsert: true, contentType: "image/jpeg"
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = client.storage.from("avatars").getPublicUrl(path);
      const coverUrl = publicData.publicUrl + "?v=" + Date.now();
      const { data: updated, error: updateError } = await client.auth.updateUser({ data: { cover_url: coverUrl } });
      if (updateError) throw updateError;
      currentUser = updated.user || currentUser;
      const { error: profileCoverError } = await client.from("profiles").update({ cover_url: coverUrl }).eq("id", currentUser.id);
      if (profileCoverError) console.warn("Could not sync cover to public profile:", profileCoverError);
      setCover(coverUrl);
      toast("บันทึกภาพหน้าปกเรียบร้อยแล้ว");
    } catch (error) {
      console.error("Cover upload failed:", error);
      toast(error?.message || "อัปโหลดภาพหน้าปกไม่สำเร็จ");
    } finally {
      button.disabled = false;
      button.textContent = "🖼️ เปลี่ยนภาพหน้าปก";
      event.target.value = "";
    }
  });
  $("changeAvatarButton").addEventListener("click", () => $("avatarFileInput").click());
  $("profileButton").addEventListener("click", () => {
    if (currentUser?.id && typeof window.apesOpenMemberProfile === "function") {
      window.apesOpenMemberProfile(currentUser.id);
    } else {
      toast("กำลังโหลดข้อมูลโปรไฟล์ กรุณาลองอีกครั้ง");
    }
  });
  $("avatarFileInput").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!currentUser) { setAvatarStatus("กรุณาเข้าสู่ระบบใหม่อีกครั้ง", "error"); return; }
    const allowed = ["image/jpeg","image/png","image/webp"];
    if (!allowed.includes(file.type)) { setAvatarStatus("รองรับเฉพาะ JPG, PNG หรือ WebP", "error"); event.target.value=""; return; }
    if (file.size > 10 * 1024 * 1024) { setAvatarStatus("ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 10 MB", "error"); event.target.value=""; return; }
    const button = $("changeAvatarButton");
    button.disabled = true;
    button.textContent = "กำลังจัดรูป…";
    setAvatarStatus("กำลังเปิดหน้าจอจัดตำแหน่งรูปโปรไฟล์…", "info");
    try {
      const croppedBlob = await avatarEditor(file);
      if (!croppedBlob) { setAvatarStatus("ยกเลิกการเปลี่ยนรูปโปรไฟล์แล้ว", "info"); return; }
      if (croppedBlob.size > 2 * 1024 * 1024) throw new Error("รูปที่จัดแล้วมีขนาดเกิน 2 MB กรุณาลดขนาดภาพแล้วลองใหม่");
      button.textContent = "กำลังอัปโหลด…";
      setAvatarStatus("กำลังบันทึกรูปโปรไฟล์ของคุณ…", "info");
      const path = currentUser.id + "/avatar.jpg";
      const { error: uploadError } = await client.storage.from("avatars").upload(path, croppedBlob, {
        cacheControl: "3600", upsert: true, contentType: "image/jpeg"
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = client.storage.from("avatars").getPublicUrl(path);
      const avatarUrl = publicData.publicUrl + "?v=" + Date.now();
      const { data: updated, error: updateError } = await client.auth.updateUser({ data: { avatar_url: avatarUrl } });
      if (updateError) throw updateError;
      const { error: profileError } = await client.from("profiles").update({ avatar_url: avatarUrl }).eq("id", currentUser.id);
      if (profileError) console.warn("Could not sync avatar to public profile:", profileError);
      currentUser = updated.user || currentUser;
      setAvatar(avatarUrl, $("topName").textContent);
      setAvatarStatus("เปลี่ยนรูปโปรไฟล์เรียบร้อยแล้ว รูปนี้จะแสดงในทุกอุปกรณ์ที่เข้าสู่บัญชีเดียวกัน", "success");
      toast("บันทึกรูปโปรไฟล์แล้ว");
    } catch (error) {
      console.error("Avatar upload failed:", error);
      setAvatarStatus(error?.message || "อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่", "error");
    } finally {
      button.disabled = false;
      button.textContent = "📷 เปลี่ยนรูปโปรไฟล์";
      event.target.value = "";
    }
  });
  $("logoutButton").addEventListener("click", async () => {
    $("logoutButton").disabled = true;
    const {error} = await client.auth.signOut({scope:"local"});
    if (error) { toast("ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง"); $("logoutButton").disabled = false; }
    else location.replace("index.html");
  });

  // Neo reveal is a local character display; it must never navigate to the central iframe.
  const neoLaunchButtons = [...document.querySelectorAll(".neo-launch-button")];
  const neoCharacterDisplay = $("neoCharacterDisplay");
  const neoCloseButton = $("neoCloseButton");
  const neoStatusDots = [...document.querySelectorAll(".neo-status-dot")];
  const setNeoStatus = (visible) => {
    neoStatusDots.forEach(dot => {
      dot.classList.toggle("is-offline", !visible);
      dot.setAttribute("aria-label", visible ? "สถานะเปิด" : "สถานะปิด");
      dot.title = visible ? "สถานะพร้อมใช้งาน" : "สถานะปิด";
    });
  };
  const neoVisibleKey = "apes_neo_companion_visible_v1";
  const saveNeoVisibility = (visible) => {
    try { localStorage.setItem(neoVisibleKey, visible ? "1" : "0"); } catch (error) {}
  };
  const showNeo = (persist = true) => {
    neoCharacterDisplay.hidden = false;
    setNeoStatus(true);
    neoLaunchButtons.forEach(button => { button.setAttribute("aria-expanded", "true"); button.querySelector("span").textContent = "●"; });
    if (persist) saveNeoVisibility(true);
  };
  const hideNeo = () => {
    neoCharacterDisplay.hidden = true;
    setNeoStatus(false);
    const chatPanel = document.getElementById("neoChatPanel");
    if (chatPanel) {
      chatPanel.hidden = true;
      chatPanel.style.setProperty("display", "none", "important");
    }
    neoLaunchButtons.forEach(button => { button.setAttribute("aria-expanded", "false"); button.querySelector("span").textContent = "✦"; });
    saveNeoVisibility(false);
  };

  neoCloseButton.addEventListener("click", hideNeo);

  // Drag NEO with mouse or touch; remember its position on this device.
  const neoPositionKey = "apes-neo-position-v2";
  const neoCharacterImage = neoCharacterDisplay.querySelector(".neo-character-image");
  let neoDragPointerId = null;
  let neoDragStartX = 0;
  let neoDragStartY = 0;
  let neoDragOriginX = 0;
  let neoDragOriginY = 0;
  let neoDragMoved = false;
  let neoSuppressClickUntil = 0;

  const clampNeoPosition = (left, top) => {
    const rect = neoCharacterDisplay.getBoundingClientRect();
    return {
      left: Math.max(0, Math.min(left, Math.max(0, window.innerWidth - rect.width))),
      top: Math.max(0, Math.min(top, Math.max(0, window.innerHeight - rect.height)))
    };
  };
  const setNeoPosition = (left, top, persist = true) => {
    const point = clampNeoPosition(left, top);
    neoCharacterDisplay.style.left = point.left + "px";
    neoCharacterDisplay.style.top = point.top + "px";
    neoCharacterDisplay.style.right = "auto";
    neoCharacterDisplay.style.bottom = "auto";
    if (persist) {
      try { localStorage.setItem(neoPositionKey, JSON.stringify(point)); } catch (error) {}
    }
  };
  const restoreNeoPosition = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(neoPositionKey) || "null");
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        requestAnimationFrame(() => setNeoPosition(saved.left, saved.top, false));
      }
    } catch (error) {}
  };
  restoreNeoPosition();

  neoCharacterImage.addEventListener("pointerdown", event => {
    if (event.button !== undefined && event.button !== 0) return;
    const rect = neoCharacterDisplay.getBoundingClientRect();
    neoDragPointerId = event.pointerId;
    neoDragStartX = event.clientX;
    neoDragStartY = event.clientY;
    neoDragOriginX = rect.left;
    neoDragOriginY = rect.top;
    neoDragMoved = false;
    neoCharacterImage.setPointerCapture(event.pointerId);
  });
  neoCharacterImage.addEventListener("pointermove", event => {
    if (neoDragPointerId !== event.pointerId) return;
    const dx = event.clientX - neoDragStartX;
    const dy = event.clientY - neoDragStartY;
    if (!neoDragMoved && Math.hypot(dx, dy) < 5) return;
    neoDragMoved = true;
    setNeoPosition(neoDragOriginX + dx, neoDragOriginY + dy);
  });
  const finishNeoDrag = event => {
    if (neoDragPointerId !== event.pointerId) return;
    if (neoDragMoved) neoSuppressClickUntil = Date.now() + 500;
    neoDragPointerId = null;
  };
  neoCharacterImage.addEventListener("pointerup", finishNeoDrag);
  neoCharacterImage.addEventListener("pointercancel", finishNeoDrag);
  window.addEventListener("resize", () => {
    if (neoCharacterDisplay.style.left && neoCharacterDisplay.style.top) {
      const left = parseFloat(neoCharacterDisplay.style.left) || 0;
      const top = parseFloat(neoCharacterDisplay.style.top) || 0;
      setNeoPosition(left, top);
    }
  });

  // NEO chat uses the existing secured Supabase Edge Function; provider credentials stay server-side.
  const neoChatPanel = $("neoChatPanel");
  // Keep the chat window independent from the draggable mascot layer.
  document.body.appendChild(neoChatPanel);

  // The chat panel has its own saved position and can be dragged by its header.
  const neoChatMoveHandle = $("neoChatMoveHandle");
  const neoChatPositionKey = "apes-neo-chat-position-v1";
  let neoChatDragPointerId = null;
  let neoChatDragStartX = 0, neoChatDragStartY = 0;
  let neoChatDragOriginX = 0, neoChatDragOriginY = 0;
  let neoChatDragMoved = false;
  const setNeoChatPosition = (left, top, persist = true) => {
    const rect = neoChatPanel.getBoundingClientRect();
    const point = {
      left: Math.max(0, Math.min(left, Math.max(0, window.innerWidth - rect.width))),
      top: Math.max(0, Math.min(top, Math.max(0, window.innerHeight - rect.height)))
    };
    neoChatPanel.style.setProperty("left", point.left + "px", "important");
    neoChatPanel.style.setProperty("top", point.top + "px", "important");
    neoChatPanel.style.setProperty("right", "auto", "important");
    neoChatPanel.style.setProperty("bottom", "auto", "important");
    if (persist) { try { localStorage.setItem(neoChatPositionKey, JSON.stringify(point)); } catch (error) {} }
  };
  const restoreNeoChatPosition = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(neoChatPositionKey) || "null");
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        requestAnimationFrame(() => setNeoChatPosition(saved.left, saved.top, false));
      }
    } catch (error) {}
  };
  restoreNeoChatPosition();
  neoChatMoveHandle.addEventListener("pointerdown", event => {
    if ((event.button !== undefined && event.button !== 0) || neoChatPanel.hidden) return;
    event.preventDefault();
    const rect = neoChatPanel.getBoundingClientRect();
    neoChatDragPointerId = event.pointerId;
    neoChatDragStartX = event.clientX; neoChatDragStartY = event.clientY;
    neoChatDragOriginX = rect.left; neoChatDragOriginY = rect.top;
    neoChatDragMoved = false;
    neoChatMoveHandle.setPointerCapture(event.pointerId);
  });
  neoChatMoveHandle.addEventListener("pointermove", event => {
    if (neoChatDragPointerId !== event.pointerId) return;
    const dx = event.clientX - neoChatDragStartX, dy = event.clientY - neoChatDragStartY;
    if (!neoChatDragMoved && Math.hypot(dx, dy) < 3) return;
    neoChatDragMoved = true;
    neoChatPanel.dataset.dragging = "1";
    setNeoChatPosition(neoChatDragOriginX + dx, neoChatDragOriginY + dy);
  });
  const finishNeoChatDrag = event => {
    if (neoChatDragPointerId !== event.pointerId) return;
    neoChatDragPointerId = null;
    delete neoChatPanel.dataset.dragging;
  };
  neoChatMoveHandle.addEventListener("pointerup", finishNeoChatDrag);
  neoChatMoveHandle.addEventListener("pointercancel", finishNeoChatDrag);
  window.addEventListener("resize", () => {
    if (!neoChatPanel.hidden && neoChatPanel.style.left && neoChatPanel.style.top) {
      setNeoChatPosition(parseFloat(neoChatPanel.style.left) || 0, parseFloat(neoChatPanel.style.top) || 0);
    }
  });
  const neoChatMessages = $("neoChatMessages");
  const neoChatForm = $("neoChatForm");
  const neoChatInput = $("neoChatInput");
  const neoChatStatus = $("neoChatStatus");
  const neoChatSend = $("neoChatSend");
  const neoHistory = [];
  let neoChatMode = "chat";
  const neoChatTextMode = $("neoChatTextMode");
  const neoChatSearchMode = $("neoChatSearchMode");
  const neoChatVideoMode = $("neoChatVideoMode");
  const neoChatImageMode = $("neoChatImageMode");
  const neoChatModeHint = $("neoChatModeHint");
  const setNeoChatMode = mode => {
    neoChatMode = mode === "image" ? "image" : mode === "search" ? "search" : mode === "video" ? "video" : "chat";
    neoChatTextMode.classList.toggle("active", neoChatMode === "chat");
    neoChatSearchMode.classList.toggle("active", neoChatMode === "search");
    neoChatVideoMode.classList.toggle("active", neoChatMode === "video");
    neoChatImageMode.classList.toggle("active", neoChatMode === "image");
    neoChatTextMode.setAttribute("aria-pressed", String(neoChatMode === "chat"));
    neoChatSearchMode.setAttribute("aria-pressed", String(neoChatMode === "search"));
    neoChatVideoMode.setAttribute("aria-pressed", String(neoChatMode === "video"));
    neoChatImageMode.setAttribute("aria-pressed", String(neoChatMode === "image"));
    neoChatInput.placeholder = neoChatMode === "image"
      ? "บรรยายภาพที่ต้องการสร้างหรือแก้ไข..."
      : neoChatMode === "search" ? "ค้นหาภาพ เช่น วัดไทย ไก่ป่า..."
      : neoChatMode === "video" ? "ค้นหาคลิป เช่น สารคดีไก่ป่า น้ำตก..."
      : "พิมพ์ข้อความถึงนีโอ...";
    neoChatFiles.accept = neoChatMode === "image"
      ? "image/jpeg,image/png,image/webp"
      : "image/jpeg,image/png,image/webp,application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.txt,text/csv,.csv";
    neoAttachButton.hidden = neoChatMode === "search" || neoChatMode === "video";
    neoChatSend.textContent = neoChatMode === "image" ? "สร้างภาพ" : neoChatMode === "search" ? "ค้นภาพ" : neoChatMode === "video" ? "ค้นคลิป" : "ส่ง";
    neoChatModeHint.textContent = neoChatMode === "image"
      ? "สร้างภาพใหม่หรือแก้ไขภาพอ้างอิง · ขนาด 1K · หัก 2 Gold เฉพาะเมื่อสร้างภาพสำเร็จ"
      : neoChatMode === "search"
        ? "ค้นหาภาพจริงจาก Wikimedia Commons · ไม่เสีย Gold"
        : neoChatMode === "video"
          ? "ค้นหาวิดีโอฟรีจาก Wikimedia Commons และ Internet Archive · เลือกแล้วเปิดเล่นในเฟรมกลางหน้า APES · ไม่เสีย Gold"
          : "ถามตอบ วิเคราะห์ภาพ และอ่านเอกสารกับ NEO ได้ที่นี่";
    if (neoChatMode !== "chat") {
      const keep = neoChatMode === "image" ? neoAttachments.filter(file => file.kind === "image") : [];
      neoAttachments.forEach(file => {
        if (!keep.includes(file) && file.previewUrl) URL.revokeObjectURL(file.previewUrl);
      });
      neoAttachments = keep;
      renderNeoAttachments();
    }
  };
  neoChatTextMode.addEventListener("click", () => setNeoChatMode("chat"));
  neoChatSearchMode.addEventListener("click", () => setNeoChatMode("search"));
  neoChatVideoMode.addEventListener("click", () => setNeoChatMode("video"));
  neoChatImageMode.addEventListener("click", () => setNeoChatMode("image"));
  const neoChatFiles = $("neoChatFiles"), neoAttachButton = $("neoAttachButton"), neoAttachmentPreview = $("neoAttachmentPreview");
  let neoAttachments = [];
  const NEO_FILE_LIMIT=8*1024*1024, NEO_TOTAL_LIMIT=12*1024*1024;
  const NEO_ALLOWED_MIME=new Set(["image/jpeg","image/png","image/webp","application/pdf","text/plain","text/csv","application/vnd.openxmlformats-officedocument.wordprocessingml.document"]);
  const formatBytes=size=>size<1024*1024?Math.ceil(size/1024)+" KB":(size/1024/1024).toFixed(1)+" MB";
  const renderNeoAttachments=()=>{
    neoAttachmentPreview.replaceChildren();neoAttachmentPreview.hidden=neoAttachments.length===0;
    neoAttachments.forEach((file,index)=>{
      const chip=document.createElement("div");chip.className="neo-attachment-chip";
      if(file.kind==="image"&&file.previewUrl){const thumb=document.createElement("img");thumb.src=file.previewUrl;thumb.alt="";thumb.className="neo-attachment-thumb";chip.append(thumb);}
      const label=document.createElement("span");label.textContent=(file.kind==="image"?"🖼️ ":file.kind==="pdf"?"📄 ":"📎 ")+file.name+" · "+formatBytes(file.size);
      const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","นำไฟล์ออก");
      remove.addEventListener("click",()=>{const removed=neoAttachments.splice(index,1)[0];if(removed?.previewUrl)URL.revokeObjectURL(removed.previewUrl);renderNeoAttachments();});chip.append(label,remove);neoAttachmentPreview.append(chip);
    });
  };
  const readAsBase64=file=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error("อ่านไฟล์ "+file.name+" ไม่สำเร็จ"));reader.onload=()=>resolve(String(reader.result).split(",")[1]||"");reader.readAsDataURL(file);});
  let mammothLoadPromise=null;
  const loadMammoth=()=>{
    if(window.mammoth?.extractRawText)return Promise.resolve(window.mammoth);
    if(!mammothLoadPromise){
      mammothLoadPromise=new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        script.src="https://cdn.jsdelivr.net/npm/mammoth@1.9.0/mammoth.browser.min.js";
        script.async=true;
        script.onload=()=>{
          if(window.mammoth?.extractRawText)resolve(window.mammoth);
          else{mammothLoadPromise=null;reject(new Error("ตัวอ่านไฟล์ Word โหลดไม่สำเร็จ กรุณาลองใหม่หรือบันทึกเป็น PDF"));}
        };
        script.onerror=()=>{
          mammothLoadPromise=null;
          reject(new Error("เชื่อมต่อตัวอ่านไฟล์ Word ไม่สำเร็จ กรุณาลองใหม่หรือบันทึกเป็น PDF"));
        };
        document.head.append(script);
      });
    }
    return mammothLoadPromise;
  };
  const extractDocxText=async file=>{
    const mammoth=await loadMammoth();
    return String((await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()})).value||"").trim();
  };
  neoAttachButton.addEventListener("click",()=>neoChatFiles.click());
  neoChatFiles.addEventListener("change",async event=>{
    const incoming=Array.from(event.target.files||[]);event.target.value="";
    for(const file of incoming){
      const lower=file.name.toLowerCase();
      const mime=file.type||(lower.endsWith(".pdf")?"application/pdf":lower.endsWith(".docx")?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":lower.endsWith(".csv")?"text/csv":lower.endsWith(".txt")?"text/plain":"");
      if(!NEO_ALLOWED_MIME.has(mime)){addNeoMessage("assistant","ไฟล์ "+file.name+" ยังไม่รองรับครับ รองรับ JPG, PNG, WebP, PDF, DOCX, TXT และ CSV");continue;}
      if(neoAttachments.length>=4){addNeoMessage("assistant","แนบได้ไม่เกิน 4 ไฟล์ต่อครั้งครับ");break;}
      if(file.size>NEO_FILE_LIMIT){addNeoMessage("assistant","ไฟล์ "+file.name+" ใหญ่เกิน 8 MB ครับ");continue;}
      if(neoAttachments.reduce((n,x)=>n+x.size,0)+file.size>NEO_TOTAL_LIMIT){addNeoMessage("assistant","ขนาดไฟล์รวมเกิน 12 MB ครับ");continue;}
      try{
        const item={name:file.name,size:file.size,mimeType:mime};
        if(mime.startsWith("image/")){item.kind="image";item.previewUrl=URL.createObjectURL(file);item.data=await readAsBase64(file);}
        else if(mime==="application/pdf"){item.kind="pdf";item.data=await readAsBase64(file);}
        else if(mime==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"){item.kind="document";item.text=await extractDocxText(file);if(!item.text)throw new Error("ไม่พบข้อความในเอกสาร "+file.name);}
        else{item.kind="document";item.text=(await file.text()).slice(0,100000);if(!item.text.trim())throw new Error("ไม่พบข้อความในไฟล์ "+file.name);}
        neoAttachments.push(item);
      }catch(error){addNeoMessage("assistant",error.message||("อ่านไฟล์ "+file.name+" ไม่สำเร็จ"));}
    }
    renderNeoAttachments();
  });
  const addNeoMessage = (role, content) => {
    const item = document.createElement("div");
    item.className = "neo-message " + (role === "user" ? "neo-message-user" : "neo-message-bot");
    item.textContent = content;
    neoChatMessages.append(item);
    neoChatMessages.scrollTop = neoChatMessages.scrollHeight;
  };
  let neoHistoryLoaded = false;
  const loadNeoConversation = async () => {
    if (neoHistoryLoaded) return;
    neoHistoryLoaded = true;
    try {
      const {data:sessionData} = await client.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) return;
      const response = await fetch(SUPABASE_URL + "/functions/v1/apes-neo", {
        method:"POST",
        headers:{"Content-Type":"application/json","apikey":SUPABASE_KEY,"Authorization":"Bearer " + accessToken},
        body:JSON.stringify({mode:"history"})
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      const messages = Array.isArray(data.messages) ? data.messages : [];
      messages.forEach(entry => {
        const role = entry?.role === "assistant" ? "assistant" : "user";
        const content = String(entry?.content || "").slice(0,1500);
        if (!content) return;
        neoHistory.push({role,content});
        addNeoMessage(role,content);
      });
      if (messages.length) neoChatStatus.textContent = "บทสนทนาต่อเนื่องจาก APES ONE และแดนลับแล";
    } catch (error) {
      console.warn("NEO shared conversation could not be loaded:", error);
    }
  };
  loadNeoConversation();
  const openNeoChat = () => {
    showNeo(true);
    neoChatPanel.style.removeProperty("display");
    neoChatPanel.hidden = false;
    restoreNeoChatPosition();
    neoChatInput.focus();
  };
  neoLaunchButtons.forEach(button => button.addEventListener("click", openNeoChat));
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#neoChatHide")) return;
    event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
    neoChatPanel.hidden = true;
    neoChatPanel.style.setProperty("display", "none", "important");
  }, true);
  neoChatPanel.addEventListener("click", (event) => event.stopPropagation());
  neoLaunchButtons.forEach(button => button.addEventListener("dblclick", openNeoChat));
  neoCharacterDisplay.addEventListener("click", (event) => {
    if (event.target.closest("#neoCloseButton")) return;
    if (Date.now() < neoSuppressClickUntil) { event.preventDefault(); event.stopPropagation(); return; }
    openNeoChat();
  });
  const addNeoGeneratedImage = (mimeType, base64) => {
    const wrap=document.createElement("div");wrap.className="neo-generated-result";
    const image=document.createElement("img");image.src="data:"+mimeType+";base64,"+base64;image.alt="ภาพที่ NEO สร้าง";image.loading="lazy";
    const actions=document.createElement("div");actions.className="neo-generated-actions";
    const download=document.createElement("a");download.href=image.src;download.download="neo-image-"+new Date().toISOString().replace(/[:.]/g,"-")+(mimeType==="image/jpeg"?".jpg":".png");download.textContent="⬇ บันทึกภาพ";
    actions.append(download);wrap.append(image,actions);neoChatMessages.append(wrap);neoChatMessages.scrollTop=neoChatMessages.scrollHeight;
  };
  const cleanCommonsText = value => {
    const parsed = new DOMParser().parseFromString(String(value || ""), "text/html");
    return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
  };
  const searchWikimediaImages = async query => {
    const raw = String(query || "").trim();
    const translated = raw
      .replace(/ภาพ/g, "")
      .replace(/ไก่ป่า/g, "red junglefowl")
      .replace(/ไก่ป่าแดง/g, "red junglefowl")
      .replace(/วัดไทย/g, "Thai Buddhist temple")
      .replace(/วัด/g, "temple")
      .replace(/น้ำตก/g, "waterfall")
      .replace(/แมว/g, "cat")
      .replace(/สุนัข|หมา/g, "dog")
      .replace(/ช้าง/g, "Asian elephant")
      .replace(/ภูเขา/g, "mountain")
      .replace(/ทะเล/g, "sea")
      .trim();
    const terms = [...new Set([translated, raw, ...( /junglefowl|ไก่ป่า/i.test(raw) ? ["Gallus gallus", "junglefowl"] : [])].filter(Boolean))];
    const seen = new Set();
    const results = [];
    for (const term of terms) {
      const params = new URLSearchParams({
        action: "query", generator: "search", gsrsearch: term,
        gsrnamespace: "6", gsrlimit: "20",
        prop: "imageinfo", iiprop: "url|extmetadata",
        iiextmetadatafilter: "LicenseShortName|Artist|Credit",
        iiurlwidth: "520", format: "json", origin: "*"
      });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await fetch("https://commons.wikimedia.org/w/api.php?" + params.toString(), {
          method: "GET", headers: { "Accept": "application/json" }, signal: controller.signal
        });
        if (!response.ok) throw new Error("Wikimedia ตอบกลับด้วยสถานะ " + response.status);
        const data = await response.json();
        if (data.error) throw new Error(data.error.info || "ค้นหาภาพไม่สำเร็จ");
        Object.values(data.query?.pages || {}).forEach(page => {
          const info = page.imageinfo?.[0] || {};
          const meta = info.extmetadata || {};
          const title = String(page.title || "").replace(/^File:/, "");
          const key = title.toLowerCase();
          if (!title || seen.has(key) || !(info.thumburl || info.url) || !info.descriptionurl) return;
          seen.add(key);
          results.push({
            title, thumb: info.thumburl || info.url, page: info.descriptionurl,
            artist: cleanCommonsText(meta.Artist?.value || meta.Credit?.value || ""),
            license: cleanCommonsText(meta.LicenseShortName?.value || meta.UsageTerms?.value || "")
          });
        });
        if (results.length >= 8) break;
      } finally {
        clearTimeout(timeout);
      }
    }
    return results.slice(0, 8);
  };
  const addNeoImageSearchResults = (query, results) => {
    const section = document.createElement("section");
    section.className = "neo-image-search-results";
    const heading = document.createElement("div");
    heading.className = "neo-image-search-heading";
    heading.textContent = "ผลการค้นหา: " + query + " · " + results.length + " ภาพ";
    section.append(heading);
    if (!results.length) {
      const empty = document.createElement("p");
      empty.className = "neo-image-search-empty";
      empty.textContent = "ยังไม่พบภาพที่ตรงกับคำค้นนี้ครับ ลองใช้คำใกล้เคียงหรือเพิ่มรายละเอียดของภาพที่ต้องการ";
      section.append(empty);
    } else {
      const grid = document.createElement("div");
      grid.className = "neo-image-search-grid";
      results.forEach(item => {
        const card = document.createElement("article");
        card.className = "neo-image-search-card";
        const link = document.createElement("a");
        link.href = item.page;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = "เปิดหน้ารายละเอียดภาพและใบอนุญาตบน Wikimedia Commons";
        const image = document.createElement("img");
        image.src = item.thumb;
        image.alt = item.title;
        image.loading = "lazy";
        image.referrerPolicy = "no-referrer";
        link.append(image);
        const title = document.createElement("div");
        title.className = "neo-image-search-title";
        title.textContent = item.title;
        const meta = document.createElement("div");
        meta.className = "neo-image-search-meta";
        meta.textContent = [item.artist ? "โดย " + item.artist : "", item.license || "ตรวจสอบใบอนุญาต"].filter(Boolean).join(" · ");
        card.append(link, title, meta);
        grid.append(card);
      });
      section.append(grid);
    }
    const note = document.createElement("p");
    note.className = "neo-image-search-note";
    note.textContent = "ภาพจาก Wikimedia Commons · คลิกภาพเพื่อดูไฟล์ต้นฉบับ ผู้สร้าง และเงื่อนไขใบอนุญาตของแต่ละภาพก่อนนำไปใช้";
    section.append(note);
    neoChatMessages.append(section);
    neoChatMessages.scrollTop = neoChatMessages.scrollHeight;
  };

  const expandVideoSearchTerms = query => {
    const original = String(query || "").trim();
    let cleaned = original
      .replace(/^\s*(?:(?:ช่วย)\s*)?(?:(?:ค้นหา|ค้น|หา|ขอดู|เปิดดู|ดู)\s*)?(?:วิดีโอ|วีดีโอ|คลิป|ภาพยนตร์|หนัง|สารคดี)\s*/i, "")
      .replace(/^\s*(?:ค้นหาคลิป|ค้นคลิป)\s*/i, "")
      .replace(/^\s*(?:เรื่อง|เกี่ยวกับ)\s*/i, "")
      .trim();
    if (!cleaned) cleaned = original;
    let translated = cleaned
      .replace(/ไก่ป่า/g, "red junglefowl")
      .replace(/วัดไทย/g, "Thai Buddhist temple")
      .replace(/วัด/g, "temple")
      .replace(/น้ำตก/g, "waterfall")
      .replace(/ช้าง/g, "Asian elephant")
      .replace(/เสือ/g, "tiger")
      .replace(/ทะเล/g, "sea")
      .replace(/ภูเขา/g, "mountain")
      .replace(/ป่าไม้|ป่า/g, "forest")
      .replace(/แม่น้ำ/g, "river")
      .replace(/พระอาทิตย์ตก/g, "sunset");
    translated = translated.replace(/\s+/g, " ").trim();
    const terms = [cleaned];
    if (/สามก๊ก|三国演义|三國演義/i.test(cleaned)) {
      terms.push("Three Kingdoms", "Romance of the Three Kingdoms", "San Guo Yan Yi", "三国演义", "三國演義");
    } else if (translated && translated.toLocaleLowerCase() !== cleaned.toLocaleLowerCase()) {
      terms.push(translated);
    }
    return [...new Set(terms.filter(Boolean))];
  };
  const cleanVideoMetadata = value => {
    const parsed = new DOMParser().parseFromString(String(value || ""), "text/html");
    return (parsed.body.textContent || "").replace(/\s+/g, " ").trim();
  };
  const searchWikimediaVideos = async query => {
    const found = [];
    const seen = new Set();
    for (const term of expandVideoSearchTerms(query)) {
      for (const searchText of [term + " filetype:video", term]) {
        const params = new URLSearchParams({
          action: "query",
          generator: "search",
          gsrsearch: searchText,
          gsrnamespace: "6",
          gsrlimit: "20",
          prop: "imageinfo",
          iiprop: "url|mime|extmetadata",
          iiextmetadatafilter: "LicenseShortName|Artist|Credit",
          iiurlwidth: "480",
          format: "json",
          origin: "*"
        });
        const response = await fetch("https://commons.wikimedia.org/w/api.php?" + params.toString(), {
          headers: { "Accept": "application/json" },
          signal: AbortSignal.timeout ? AbortSignal.timeout(18000) : undefined
        });
        if (!response.ok) throw new Error("Wikimedia Commons ตอบกลับด้วยสถานะ " + response.status);
        const data = await response.json();
        if (data.error) throw new Error(data.error.info || "ค้นหาวิดีโอใน Wikimedia ไม่สำเร็จ");
        Object.values(data.query?.pages || {}).forEach(page => {
          const info = page.imageinfo?.[0] || {};
          const meta = info.extmetadata || {};
          const src = String(info.url || "");
          const mime = String(info.mime || (src.toLowerCase().endsWith(".webm") ? "video/webm" : src.toLowerCase().endsWith(".ogv") ? "video/ogg" : src.toLowerCase().endsWith(".mp4") ? "video/mp4" : ""));
          const title = String(page.title || "").replace(/^File:/, "");
          const key = title.toLocaleLowerCase();
          if (!seen.has(key) && src.startsWith("https://upload.wikimedia.org/") &&
              ["video/webm","video/ogg","video/mp4"].includes(mime) && info.descriptionurl) {
            seen.add(key);
            found.push({
              provider: "commons", title, src, mime,
              poster: String(info.thumburl || ""),
              page: String(info.descriptionurl || ""),
              artist: cleanVideoMetadata(meta.Artist?.value || meta.Credit?.value || ""),
              license: cleanVideoMetadata(meta.LicenseShortName?.value || meta.UsageTerms?.value || "")
            });
          }
        });
        if (found.length >= 8) break;
        // A plain namespace search is used as a fallback if CirrusSearch's filetype operator misses files.
      }
      if (found.length >= 8) break;
    }
    return found.slice(0, 8);
  };
  const searchInternetArchiveVideos = async query => {
    for (const term of expandVideoSearchTerms(query)) {
      const safeTerm = term.replace(/["\\]/g, " ").replace(/[()]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
      if (!safeTerm) continue;
      const params = new URLSearchParams();
      params.set("q", 'mediatype:movies AND (title:"' + safeTerm + '" OR description:"' + safeTerm + '" OR subject:"' + safeTerm + '")');
      ["identifier","title","creator","year","description"].forEach(field => params.append("fl[]", field));
      params.set("rows", "6");
      params.set("page", "1");
      params.set("output", "json");
      const response = await fetch("https://archive.org/advancedsearch.php?" + params.toString(), {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout ? AbortSignal.timeout(18000) : undefined
      });
      if (!response.ok) throw new Error("Internet Archive ตอบกลับด้วยสถานะ " + response.status);
      const data = await response.json();
      const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];
      const results = docs.map(doc => {
        const identifier = String(doc.identifier || "");
        const plain = value => Array.isArray(value) ? value.join(", ") : String(value || "");
        return {
          provider: "archive",
          id: identifier,
          title: plain(doc.title) || identifier,
          artist: plain(doc.creator),
          year: plain(doc.year),
          description: plain(doc.description).slice(0, 400),
          poster: "https://archive.org/services/img/" + encodeURIComponent(identifier),
          page: "https://archive.org/details/" + encodeURIComponent(identifier)
        };
      }).filter(item => /^[A-Za-z0-9._-]{1,100}$/.test(item.id));
      if (results.length) return results;
    }
    return [];
  };
  const searchFreeVideos = async query => {
    const [commons, archive] = await Promise.allSettled([
      searchWikimediaVideos(query),
      searchInternetArchiveVideos(query)
    ]);
    const commonsResults = commons.status === "fulfilled" ? commons.value : [];
    const archiveResults = archive.status === "fulfilled" ? archive.value : [];
    if (!commonsResults.length && !archiveResults.length && commons.status === "rejected" && archive.status === "rejected") {
      throw new Error("เชื่อมต่อคลังวิดีโอฟรีไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
    }
    return { commons: commonsResults, archive: archiveResults };
  };
  const openVideoInCentralFrame = item => {
    const target = new URL("video-player.html", window.location.href);
    target.searchParams.set("provider", item.provider);
    target.searchParams.set("title", item.title || "วิดีโอ");
    target.searchParams.set("source", item.page || "");
    if (item.provider === "commons") {
      target.searchParams.set("src", item.src);
      target.searchParams.set("mime", item.mime);
      if (item.poster) target.searchParams.set("poster", item.poster);
      target.searchParams.set("artist", item.artist || "");
      target.searchParams.set("license", item.license || "");
    } else {
      target.searchParams.set("id", item.id);
      target.searchParams.set("artist", item.artist || "");
      target.searchParams.set("year", item.year || "");
    }
    const opened = openInCentralFrame(target.href, "วิดีโอ: " + (item.title || "คลิป"));
    if (!opened) throw new Error("เปิดตัวเล่นวิดีโอในเฟรมกลางไม่สำเร็จ");
    neoChatStatus.textContent = "เปิดวิดีโอในเฟรมกลาง APES แล้ว";
  };
  const addNeoVideoSearchResults = (query, groups) => {
    const section = document.createElement("section");
    section.className = "neo-video-search-results";
    const heading = document.createElement("div");
    heading.className = "neo-image-search-heading";
    const total = groups.commons.length + groups.archive.length;
    heading.textContent = "ผลค้นหาคลิป: " + query + " · พบ " + total + " รายการ";
    section.append(heading);
    const addGroup = (label, results, provider) => {
      const group = document.createElement("div");
      group.className = "neo-video-source-group";
      const title = document.createElement("div");
      title.className = "neo-video-source-title";
      title.textContent = label + " · " + results.length;
      group.append(title);
      results.forEach(item => {
        const card = document.createElement("article");
        card.className = "neo-video-result-card";
        const poster = document.createElement("div");
        poster.className = "neo-video-poster";
        if (item.poster) {
          const image = document.createElement("img");
          image.src = item.poster;
          image.alt = "";
          image.loading = "lazy";
          image.referrerPolicy = "no-referrer";
          image.onerror = () => { image.remove(); poster.classList.add("no-poster"); };
          poster.append(image);
        } else poster.classList.add("no-poster");
        const playMark = document.createElement("span");
        playMark.className = "neo-video-play-mark";
        playMark.textContent = "▶";
        poster.append(playMark);
        const details = document.createElement("div");
        details.className = "neo-video-details";
        const name = document.createElement("b");
        name.textContent = item.title;
        const meta = document.createElement("small");
        meta.textContent = provider === "commons"
          ? [item.artist ? "โดย " + item.artist : "", item.license || "ดูใบอนุญาต"].filter(Boolean).join(" · ")
          : [item.artist, item.year].filter(Boolean).join(" · ") || "วิดีโอในคลัง Internet Archive";
        const actions = document.createElement("div");
        actions.className = "neo-video-actions";
        const play = document.createElement("button");
        play.type = "button";
        play.textContent = "เล่นในเฟรมกลาง";
        play.addEventListener("click", () => {
          try { openVideoInCentralFrame(item); }
          catch (error) { toast(error.message || "เปิดวิดีโอไม่สำเร็จ"); }
        });
        const source = document.createElement("a");
        source.href = item.page;
        source.target = "_blank";
        source.rel = "noopener noreferrer";
        source.textContent = "ต้นทาง";
        actions.append(play, source);
        details.append(name, meta, actions);
        card.append(poster, details);
        group.append(card);
      });
      if (results.length) section.append(group);
    };
    addGroup("Wikimedia Commons", groups.commons, "commons");
    addGroup("Internet Archive", groups.archive, "archive");
    if (!total) {
      const empty = document.createElement("p");
      empty.className = "neo-image-search-empty";
      empty.textContent = "ยังไม่พบคลิปที่ตรงกัน ลองเปลี่ยนคำค้นหรือเพิ่มคำภาษาอังกฤษครับ";
      section.append(empty);
    }
    const note = document.createElement("p");
    note.className = "neo-image-search-note";
    note.textContent = "ค้นหาฟรี ไม่หัก Gold · การเล่นขึ้นอยู่กับรูปแบบไฟล์และข้อจำกัดของแหล่งต้นทาง · ตรวจสอบสิทธิ์การนำไปใช้ก่อนเผยแพร่ซ้ำ";
    section.append(note);
    neoChatMessages.append(section);
    neoChatMessages.scrollTop = neoChatMessages.scrollHeight;
  };
  neoChatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const typedMessage = neoChatInput.value.trim();
    if (neoChatSend.disabled) return;
    const videoCommand = /^(?:ช่วย\s*)?(?:(?:ค้นหา|ค้น|หา|ขอดู|เปิดดู|ดู)\s*)?(?:วิดีโอ|วีดีโอ|คลิป|ภาพยนตร์|หนัง|สารคดี)\s*/i;
    const imageCommand = /^(?:ช่วย\s*)?(?:(?:ค้นหา|ค้น|หา)\s*)?(?:รูปภาพ|ภาพ|รูป)\s*/i;
    const explicitVideoIntent = videoCommand.test(typedMessage) || /^(?:ค้นหาคลิป|ค้นคลิป)/i.test(typedMessage);
    const explicitImageIntent = imageCommand.test(typedMessage);
    const generationMode = neoChatMode === "image";
    let searchMode = neoChatMode === "search";
    let videoSearchMode = neoChatMode === "video";
    if (explicitVideoIntent) { searchMode = false; videoSearchMode = true; }
    else if (explicitImageIntent) { searchMode = true; videoSearchMode = false; }
    const imageSearchQuery = typedMessage.replace(imageCommand, "").trim() || typedMessage;
    const videoSearchQuery = typedMessage
      .replace(videoCommand, "")
      .replace(/^(?:ค้นหาคลิป|ค้นคลิป)\s*/i, "")
      .replace(/^(?:เรื่อง|เกี่ยวกับ)\s*/i, "")
      .trim() || typedMessage;

    if (!typedMessage && !neoAttachments.length) {
      if (searchMode) addNeoMessage("assistant", "พิมพ์ชื่อภาพหรือสิ่งที่ต้องการค้นหาก่อนครับ เช่น วัดไทย ไก่ป่า หรือน้ำตก");
      if (videoSearchMode) addNeoMessage("assistant", "พิมพ์ชื่อคลิปที่ต้องการค้นหาก่อนครับ เช่น สารคดีไก่ป่า น้ำตก หรือวัดไทย");
      return;
    }
    if ((searchMode || videoSearchMode) && !typedMessage) {
      addNeoMessage("assistant", "โหมดค้นหาต้องใช้คำค้นเป็นข้อความ ไม่รองรับการค้นหาจากไฟล์แนบครับ");
      return;
    }
    const message = typedMessage || (generationMode ? "สร้างภาพจากภาพอ้างอิงที่แนบมา โดยปรับปรุงองค์ประกอบ แสง และความสวยงามอย่างมืออาชีพ พร้อมรักษาสิ่งสำคัญในภาพต้นฉบับ" : "");
    const sentAttachments=neoAttachments.map(({previewUrl,...file})=>file);
    if (generationMode && sentAttachments.some(file => !["image/jpeg","image/png","image/webp"].includes(file.mimeType))) {
      addNeoMessage("assistant","โหมดสร้างภาพรองรับเฉพาะ JPG, PNG และ WebP กรุณาสลับไปโหมดแชตหากต้องการส่งเอกสาร");
      return;
    }
    if (generationMode && sentAttachments.length > 2) {
      addNeoMessage("assistant","โหมดสร้างภาพแนบภาพอ้างอิงได้ไม่เกิน 2 ภาพต่อครั้งครับ");
      return;
    }
    const displayMessage=(generationMode?"🎨 ":searchMode?"🔎 ":videoSearchMode?"🎬 ":"")+(message)+(sentAttachments.length?"\nแนบไฟล์: "+sentAttachments.map(x=>x.name).join(", "):"");
    addNeoMessage("user", displayMessage);
    neoHistory.push({role:"user",content:displayMessage});
    neoAttachments.forEach(file=>{if(file.previewUrl)URL.revokeObjectURL(file.previewUrl);});
    neoAttachments=[];renderNeoAttachments();
    neoChatInput.value = "";
    neoChatSend.disabled = true;
    neoChatStatus.textContent = generationMode ? "NEO กำลังสร้างภาพ 1K..." : searchMode ? "กำลังค้นหาภาพจาก Wikimedia Commons..." : videoSearchMode ? "กำลังค้นหาคลิปจากคลังวิดีโอฟรี..." : "นีโอกำลังคิด...";
    try {
      if (searchMode) {
        const results = await searchWikimediaImages(imageSearchQuery);
        addNeoImageSearchResults(imageSearchQuery, results);
        neoChatStatus.textContent = "ค้นหาฟรี · ไม่หัก Gold · พบ " + results.length + " ภาพ";
        return;
      }
      if (videoSearchMode) {
        const results = await searchFreeVideos(videoSearchQuery);
        addNeoVideoSearchResults(videoSearchQuery, results);
        const total = results.commons.length + results.archive.length;
        neoChatStatus.textContent = "ค้นหาคลิปฟรี · ไม่หัก Gold · พบ " + total + " รายการ";
        return;
      }
      const {data:sessionData} = await client.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (generationMode && !accessToken) throw new Error("กรุณาเข้าสู่ระบบสมาชิก APES ก่อนใช้ระบบสร้างภาพครับ");
      const response = await fetch(SUPABASE_URL + "/functions/v1/apes-neo", {
        method:"POST",
        headers:{"Content-Type":"application/json","apikey":SUPABASE_KEY,"Authorization":"Bearer " + (accessToken || SUPABASE_KEY)},
        body:JSON.stringify({
          mode:generationMode?"image_generate":"chat",
          message,
          attachments:sentAttachments,
          page:location.hash || location.pathname
        })
      });
      const data = await response.json().catch(()=>({}));
      if (!response.ok) {
        const messageText = data.detail || (response.status===401
          ? "กรุณาเข้าสู่ระบบสมาชิก APES ก่อนใช้งาน"
          : data.error==="insufficient_gold"
            ? "Gold ไม่เพียงพอครับ การสร้างภาพ 1 ครั้งใช้ 2 Gold"
            : response.status===429
              ? "ระบบจำกัดการใช้งานชั่วคราว กรุณาลองใหม่ภายหลัง"
              : "ขออภัยครับ ระบบ NEO ขัดข้องชั่วคราว ลองใหม่อีกครั้งนะครับ");
        throw new Error(messageText);
      }
      if (generationMode) {
        if (!data.image?.data || !data.image?.mimeType) throw new Error("NEO ไม่ได้รับไฟล์ภาพกลับมาจากโมเดล");
        const reply=String(data.reply||"สร้างภาพให้แล้วครับ");
        addNeoMessage("assistant",reply);
        addNeoGeneratedImage(data.image.mimeType,data.image.data);
        neoHistory.push({role:"assistant",content:reply+" (สร้างภาพสำเร็จ ใช้ 2 Gold)"});
        if(currentUser?.id) await loadWalletSummary(currentUser.id);
        neoChatStatus.textContent = "สร้างภาพสำเร็จ · "+(data.resolution||"1K")+" · หัก 2 Gold";
      } else {
        const reply = String(data.reply || "ขออภัยครับ ตอนนี้ผมยังตอบไม่ได้");
        addNeoMessage("assistant", reply);
        neoHistory.push({role:"assistant",content:reply});
        neoChatStatus.textContent = "NEO พร้อมช่วยเหลือ";
      }
    } catch (error) {
      addNeoMessage("assistant", error.message || "เชื่อมต่อ NEO ไม่สำเร็จ");
      neoChatStatus.textContent = generationMode ? "สร้างภาพไม่สำเร็จ" : searchMode ? "ค้นหาภาพไม่สำเร็จ" : videoSearchMode ? "ค้นหาคลิปไม่สำเร็จ" : "การเชื่อมต่อมีปัญหา";
    } finally {
      neoChatSend.disabled = false;
      neoChatInput.focus();
    }
  });;
  try {
    if (localStorage.getItem(neoVisibleKey) === "1") showNeo(false);
  } catch (error) {}

  // Keep APES navigation inside the central content frame.
  const centralFrame = $("centralFrame");
  const contentFrame = $("contentFrame");
  const frameTitle = $("framePageTitle");
  const mainColumn = document.querySelector(".main-column");
  let currentFrameUrl = "";
  const homeView = () => {
    centralFrame.hidden = true;
    mainColumn.classList.remove("frame-active");
    document.body.classList.remove("apes-central-frame-open", "apes-realm-frame-open");
    const mobileMoreMenu = $("apesMobileMoreMenu");
    if (mobileMoreMenu?.open) mobileMoreMenu.close();
    const mobileProfileDetails = document.querySelector(".apes-mobile-profile-details");
    if (mobileProfileDetails) mobileProfileDetails.open = false;
    contentFrame.src = "about:blank";
    currentFrameUrl = "";
    document.querySelectorAll(".section-tab").forEach(x => x.classList.toggle("active", x.dataset.view === "feed"));
    document.querySelectorAll(".view-panel").forEach(x => x.classList.toggle("active", x.id === "view-feed"));
    $("welcomeStrip")?.scrollIntoView({behavior:"smooth",block:"start"});
  };
  const openInCentralFrame = (url, title, push = true) => {
    const parsed = new URL(url, window.location.href);
    if (parsed.origin !== window.location.origin || !/\.html?$/i.test(parsed.pathname)) return false;
    if (parsed.pathname.endsWith("/social.html") || parsed.pathname.endsWith("/index.html") || parsed.pathname.endsWith("/")) { homeView(); return true; }
    centralFrame.hidden = false;
    mainColumn.classList.add("frame-active");
    document.body.classList.add("apes-central-frame-open");
    if (document.body.dataset.apesAgeGate === "realm-world") document.body.classList.add("apes-realm-frame-open");
    const mobileMoreMenu = $("apesMobileMoreMenu");
    if (mobileMoreMenu?.open) mobileMoreMenu.close();
    const mobileProfileDetails = document.querySelector(".apes-mobile-profile-details");
    if (mobileProfileDetails) mobileProfileDetails.open = false;
    frameTitle.textContent = title || parsed.pathname.split("/").pop().replace(/[-_]/g," ").replace(/\.html?$/i,"");
    currentFrameUrl = parsed.href;
    contentFrame.src = parsed.href;
    document.querySelectorAll(".section-tab").forEach(x => x.classList.remove("active"));
    if (/\/(?:games|meteor-dodge|block-blast|othello|amath|crossword|apes-battle-arena(?:-lobby|-base-control)?|pokdeng|rummy|dragon-tiger(?:-ai)?)\.html$/i.test(parsed.pathname)) {
      document.querySelector('.section-tab[data-view="games"]')?.classList.add("active");
    }
    if (push) history.pushState({apesFrame:parsed.href,title:frameTitle.textContent},"", "#page=" + encodeURIComponent(parsed.pathname.split("/").pop()));
    mainColumn.scrollIntoView({behavior:"smooth",block:"start"});
    return true;
  };
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    // Messenger has its own floating dock; do not route it into the central iframe.
    if (link?.id === "messengerTopButton") return;
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.hasAttribute("download")) return;
    // Explicit new-tab links must bypass the APES central iframe router.
    if (link.target === "_blank" || link.target === "_top" || link.hasAttribute("data-no-central-frame")) return;
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return;
    const parsed = new URL(href, window.location.href);
    if (parsed.origin !== window.location.origin || !/\.html?$/i.test(parsed.pathname)) return;
    // Store checkout/admin pages must open as top-level pages, not inside the
    // central iframe (wallet auth, dialogs and checkout navigation need full-page context).
    if (/\/store(?:-admin)?\.html$/i.test(parsed.pathname)) return;
    // Hidden Realm is a separate destination, not an APES central-frame page.
    if (/\/hidden-realm-(world|games)\.html$/i.test(parsed.pathname)) return;
    event.preventDefault();
    openInCentralFrame(parsed.href, link.textContent.trim() || link.getAttribute("aria-label") || link.title);
  }, true);
  $("frameHomeButton").addEventListener("click", () => { history.pushState({apesHome:true},"",window.location.pathname); homeView(); });
  $("frameReloadButton").addEventListener("click", () => { if (currentFrameUrl) contentFrame.src = currentFrameUrl; });
  contentFrame.addEventListener("load", () => {
    try {
      const doc = contentFrame.contentDocument;
      if (!doc || doc.__apesRouterReady) return;
      doc.__apesRouterReady = true;
      doc.addEventListener("click", event => {
        const link = event.target.closest("a[href]");
        if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.hasAttribute("download")) return;
        if (link.target === "_blank" || link.target === "_top" || link.hasAttribute("data-no-central-frame")) return;
        const parsed = new URL(link.href, contentFrame.contentWindow.location.href);
        if (parsed.origin !== window.location.origin || !/\.html?$/i.test(parsed.pathname)) return;
        event.preventDefault();
        openInCentralFrame(parsed.href, link.textContent.trim() || link.title);
      }, true);
      doc.querySelectorAll('form[target="_blank"]').forEach(form => form.target = "_self");
    } catch (error) { console.warn("Could not attach APES frame navigation:", error); }
  });
  window.addEventListener("popstate", event => {
    if (event.state?.apesFrame) openInCentralFrame(event.state.apesFrame,event.state.title,false);
    else homeView();
  });

  // Restore an opened in-frame page after a browser refresh. The URL hash is the durable route;
  // history.state alone is lost when the user reloads the top-level APES page.
  const restoreCentralFrameRoute = () => {
    const page = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("page");
    if (!page || !/^[a-z0-9][a-z0-9-]*\.html$/i.test(page)) return;
    const target = new URL(page, window.location.href);
    if (target.origin !== window.location.origin) return;
    if (!target.searchParams.has("apesProfile")) {
      try {
        const storedProfileId = sessionStorage.getItem("apes.profile.modal:" + target.pathname) || "";
        if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(storedProfileId)) {
          target.searchParams.set("apesProfile", storedProfileId);
        }
      } catch (_) {}
    }
    openInCentralFrame(target.href, page.replace(/[-_]/g, " ").replace(/\.html$/i, ""), false);
  };
  restoreCentralFrameRoute();


  // APES Community groups and pages — real Supabase-backed directory.
  const communityGroupList = $("communityGroupList");
  const communityPageList = $("communityPageList");
  const createGroupForm = $("createGroupForm");
  const createPageForm = $("createPageForm");

  const communityEmpty = (container, message) => {
    const node = document.createElement("p");
    node.className = "community-empty";
    node.textContent = message;
    container.replaceChildren(node);
  };
  const communityInitials = value => {
    const parts = String(value || "AP").trim().split(/\s+/).filter(Boolean);
    return parts.slice(0,2).map(part => Array.from(part)[0] || "").join("").toUpperCase() || "AP";
  };
  const communityCreatorNames = profiles => new Map((profiles || []).map(profile => [
    profile.id, profile.display_name || "สมาชิก APES"
  ]));

  let communityLoadSequence = 0;
  let communityGroupMode = "all";
  let communityGroupSearchTerm = "";
  let communityGroupDirectory = null;

  const communityGroupModeSelect = $("communityGroupMode");
  const communityGroupSearchInput = $("communityGroupSearchInput");
  const communityGroupModeLabel = $("communityGroupModeLabel");
  const communityGroupModeHint = $("communityGroupModeHint");

  function updateCommunityGroupModeUI() {
    if (communityGroupSearchInput) {
      communityGroupSearchInput.hidden = communityGroupMode !== "search";
      communityGroupSearchInput.value = communityGroupSearchTerm;
    }
    if (communityGroupModeLabel) {
      communityGroupModeLabel.textContent = communityGroupMode === "member"
        ? "กลุ่มที่เราเป็นสมาชิก" : communityGroupMode === "search" ? "ค้นหากลุ่ม" : "กลุ่มทั้งหมด";
    }
    if (communityGroupModeHint) {
      communityGroupModeHint.textContent = communityGroupMode === "member"
        ? "แสดงเฉพาะกลุ่มที่คุณเข้าร่วมหรือเป็นผู้สร้าง"
        : communityGroupMode === "search" ? "ค้นหาจากชื่อกลุ่ม คำอธิบาย หรือหมวดหมู่"
        : "กลุ่มชุมชนที่คุณเข้าดูได้ทั้งหมด";
    }
  }

  function applyCommunityGroupDirectoryFilter() {
    if (!communityGroupDirectory) return;
    renderCommunityGroups(
      communityGroupDirectory.groups,
      communityGroupDirectory.creatorNames,
      communityGroupDirectory.membershipMap
    );
  }

  communityGroupModeSelect?.addEventListener("change", () => {
    communityGroupMode = ["all", "member", "search"].includes(communityGroupModeSelect.value)
      ? communityGroupModeSelect.value : "all";
    communityGroupSearchTerm = "";
    updateCommunityGroupModeUI();
    applyCommunityGroupDirectoryFilter();
  });
  communityGroupSearchInput?.addEventListener("input", () => {
    communityGroupSearchTerm = communityGroupSearchInput.value.trim().toLocaleLowerCase("th-TH");
    applyCommunityGroupDirectoryFilter();
  });
  updateCommunityGroupModeUI();

  async function loadCommunityData() {
    if (!communityGroupList || !communityPageList) return;
    const requestId = ++communityLoadSequence;
    communityEmpty(communityGroupList, "กำลังโหลดกลุ่ม...");
    communityEmpty(communityPageList, "กำลังโหลดเพจ...");
    const [groupResponse, pageResponse] = await Promise.all([
      client.from("community_groups")
        .select("id,name,description,category,created_by,member_count,created_at,visibility,privacy,cover_image_path,avatar_image_path")
        .order("created_at", { ascending: false }).limit(60),
      client.from("community_pages")
        .select("id,name,description,category,created_by,follower_count,created_at")
        .order("created_at", { ascending: false }).limit(60)
    ]);
    if (requestId !== communityLoadSequence) return;
    const groups = groupResponse.data || [];
    const pages = pageResponse.data || [];
    const creatorIds = [...new Set([...groups, ...pages].map(item => item.created_by).filter(Boolean))];
    let profiles = [];
    if (creatorIds.length) {
      const profileResponse = await client.from("profiles").select("id,display_name").in("id", creatorIds);
      if (!profileResponse.error) profiles = profileResponse.data || [];
    }
    const creatorNames = communityCreatorNames(profiles);
    let memberships = [];
    let followedPages = [];
    const userId = currentUser?.id;
    if (userId) {
      const [membershipResponse, followsResponse] = await Promise.all([
        client.from("community_group_members").select("group_id,role").eq("user_id", userId),
        client.from("community_page_followers").select("page_id").eq("user_id", userId)
      ]);
      if (!membershipResponse.error) memberships = membershipResponse.data || [];
      if (!followsResponse.error) followedPages = followsResponse.data || [];
    }
    const membershipMap = new Map(memberships.map(item => [item.group_id, item.role]));
    const readableGroups = groups.filter(group =>
      (group.privacy === "public" && group.visibility === "visible") || membershipMap.has(group.id) ||
      group.created_by === userId);
    const groupImagePaths = readableGroups.flatMap(group =>
      [group.cover_image_path, group.avatar_image_path].filter(Boolean));
    if (groupImagePaths.length) {
      const imageResponse = await client.storage.from("apes-group-assets").createSignedUrls(groupImagePaths, 3600);
      if (imageResponse.error) {
        console.warn("Could not sign group directory images:", imageResponse.error);
      } else {
        const signedImages = new Map((imageResponse.data || []).map(item => [item.path, item.signedUrl]));
        readableGroups.forEach(group => {
          group.cover_image_url = signedImages.get(group.cover_image_path) || "";
          group.avatar_image_url = signedImages.get(group.avatar_image_path) || "";
        });
      }
    }
    if (requestId !== communityLoadSequence) return;
    if (groupResponse.error) communityEmpty(communityGroupList, "โหลดรายการกลุ่มไม่สำเร็จ: " + groupResponse.error.message);
    else {
      communityGroupDirectory = { groups, creatorNames, membershipMap };
      renderCommunityGroups(groups, creatorNames, membershipMap);
    }
    if (pageResponse.error) communityEmpty(communityPageList, "โหลดรายการเพจไม่สำเร็จ: " + pageResponse.error.message);
    else renderCommunityPages(pages, creatorNames, new Set(followedPages.map(item => item.page_id)));
  }

  function renderCommunityGroups(groups, creatorNames, membershipMap) {
    if (!groups.length) {
      communityEmpty(communityGroupList, "ยังไม่มีกลุ่มใน APES เป็นคนแรกที่สร้างกลุ่มของคุณได้เลย");
      return;
    }
    const fragment = document.createDocumentFragment();
    const searchableGroups = groups.filter(group =>
      group.visibility !== "hidden" || group.created_by === currentUser?.id || membershipMap.has(group.id)
    );
    const memberGroups = searchableGroups.filter(group =>
      membershipMap.has(group.id) || group.created_by === currentUser?.id
    );
    let visibleGroups = communityGroupMode === "member" ? memberGroups : searchableGroups;
    if (communityGroupMode === "search") {
      if (!communityGroupSearchTerm) {
        communityEmpty(communityGroupList, "พิมพ์ชื่อกลุ่มหรือคำค้นในช่องค้นหาด้านบน");
        return;
      }
      visibleGroups = searchableGroups.filter(group =>
        [group.name, group.description, group.category].some(value =>
          String(value || "").toLocaleLowerCase("th-TH").includes(communityGroupSearchTerm)
        )
      );
    }
    if (!visibleGroups.length) {
      communityEmpty(communityGroupList, communityGroupMode === "member"
        ? "คุณยังไม่ได้เข้าร่วมกลุ่มใด"
        : communityGroupMode === "search" ? "ไม่พบกลุ่มที่ตรงกับคำค้นหา" : "ยังไม่มีกลุ่มที่แสดงได้ในขณะนี้");
      return;
    }
    visibleGroups.forEach(group => {
      const card = document.createElement("article");
      card.className = "community-card card searchable";
      card.dataset.groupId = group.id;
      const cover = document.createElement("div");
      const category = String(group.category || "ทั่วไป");
      const coverClass = /เกม/.test(category) ? "cover-game" : /ศิลปะ|สร้างสรรค์/.test(category) ? "cover-art" : "cover-tech";
      cover.className = "community-cover " + coverClass;
      cover.textContent = /เกม/.test(category) ? "🎮" : /ศิลปะ|สร้างสรรค์/.test(category) ? "✧" : /เทคโนโลยี/.test(category) ? "⌘" : "♧";
      if (group.cover_image_url) {
        cover.textContent = "";
        const coverImage = document.createElement("img");
        coverImage.className = "community-card-cover-photo";
        coverImage.src = group.cover_image_url;
        coverImage.alt = "ภาพปก " + group.name;
        coverImage.loading = "lazy";
        cover.append(coverImage);
      }
      const groupAvatar = document.createElement("span");
      groupAvatar.className = "community-card-group-avatar";
      if (group.avatar_image_url) {
        const avatarImage = document.createElement("img");
        avatarImage.src = group.avatar_image_url;
        avatarImage.alt = "รูปกลุ่ม " + group.name;
        avatarImage.loading = "lazy";
        groupAvatar.append(avatarImage);
      } else {
        groupAvatar.textContent = communityInitials(group.name);
      }
      cover.append(groupAvatar);
      const body = document.createElement("div");
      body.className = "community-content";
      const type = document.createElement("span");
      type.className = "community-type";
      type.textContent = category;
      const name = document.createElement("h3");
      name.textContent = group.name;
      const description = document.createElement("p");
      description.textContent = group.description || "กลุ่มชุมชน APES";
      const meta = document.createElement("small");
      meta.className = "community-meta";
      meta.textContent = (Number(group.member_count || 0)).toLocaleString("th-TH") + " สมาชิก · สร้างโดย " + (creatorNames.get(group.created_by) || "สมาชิก APES");
      const actions = document.createElement("div");
      actions.className = "community-card-actions";
      const role = membershipMap.get(group.id);
      if (role === "owner") {
        const ownerLabel = document.createElement("span");
        ownerLabel.className = "community-owner-label";
        ownerLabel.textContent = "ผู้สร้างกลุ่ม";
        actions.append(ownerLabel);
      } else {
        const action = document.createElement("button");
        action.type = "button";
        action.className = "soft-button";
        action.textContent = role ? "ออกจากกลุ่ม" : "เข้าร่วมกลุ่ม";
        action.addEventListener("click", () => toggleCommunityGroupMembership(group.id, Boolean(role), action));
        actions.append(action);
      }
      body.append(type, name, description, meta, actions);
      card.append(cover, body);
      fragment.append(card);
    });
    communityGroupList.replaceChildren(fragment);
  }

  function renderCommunityPages(pages, creatorNames, followedSet) {
    if (!pages.length) {
      communityEmpty(communityPageList, "ยังไม่มีเพจใน APES สร้างเพจแรกสำหรับร้านค้า แบรนด์ หรือผลงานของคุณได้เลย");
      return;
    }
    const fragment = document.createDocumentFragment();
    pages.forEach(page => {
      const card = document.createElement("article");
      card.className = "community-page-card searchable apes-page-open";
      card.dataset.pageId = page.id;
      card.setAttribute("role","button");
      card.tabIndex = 0;
      card.setAttribute("aria-label","เปิดเพจ " + page.name);
      const logo = document.createElement("div");
      logo.className = "community-page-logo";
      logo.textContent = communityInitials(page.name);
      const copy = document.createElement("div");
      copy.className = "community-page-copy";
      const category = document.createElement("span");
      category.className = "community-type";
      category.textContent = page.category || "ทั่วไป";
      const name = document.createElement("h3");
      name.textContent = page.name;
      const description = document.createElement("p");
      description.textContent = page.description || "เพจชุมชน APES";
      const meta = document.createElement("small");
      meta.className = "community-page-meta";
      meta.textContent = (Number(page.follower_count || 0)).toLocaleString("th-TH") + " ผู้ติดตาม · สร้างโดย " + (creatorNames.get(page.created_by) || "สมาชิก APES");
      const openHint = document.createElement("small");
      openHint.className = "community-page-open-hint";
      openHint.textContent = "คลิกเพื่อเปิดดูโพสต์ของเพจ ↗";
      const actions = document.createElement("div");
      actions.className = "community-page-actions";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "soft-button";
      const isOwner = currentUser?.id && page.created_by === currentUser.id;
      button.disabled = Boolean(isOwner);
      button.textContent = isOwner ? "เพจของคุณ" : followedSet.has(page.id) ? "เลิกติดตาม" : "ติดตามเพจ";
      if (!isOwner) button.addEventListener("click", () => toggleCommunityPageFollow(page.id, followedSet.has(page.id), button));
      actions.append(button);
      copy.append(category, name, description, meta, openHint, actions);
      card.append(logo, copy);
      fragment.append(card);
    });
    communityPageList.replaceChildren(fragment);
  }

  async function toggleCommunityGroupMembership(groupId, isMember, button) {
    if (!currentUser?.id) { toast("กรุณาเข้าสู่ระบบก่อนเข้าร่วมหรือออกจากกลุ่ม"); return; }
    button.disabled = true;
    try {
      const response = isMember
        ? await client.from("community_group_members").delete().eq("group_id", groupId).eq("user_id", currentUser.id)
        : await client.from("community_group_members").insert({ group_id: groupId, user_id: currentUser.id, role: "member" });
      if (response.error) throw response.error;
      toast(isMember ? "ออกจากกลุ่มแล้ว" : "เข้าร่วมกลุ่มเรียบร้อยแล้ว");
      await loadCommunityData();
    } catch (error) {
      console.error("Community group membership failed:", error);
      toast(error?.message || "ดำเนินการกับกลุ่มไม่สำเร็จ");
      button.disabled = false;
    }
  }

  async function toggleCommunityPageFollow(pageId, isFollowing, button) {
    if (!currentUser?.id) { toast("กรุณาเข้าสู่ระบบก่อนติดตามเพจ"); return; }
    button.disabled = true;
    try {
      const response = isFollowing
        ? await client.from("community_page_followers").delete().eq("page_id", pageId).eq("user_id", currentUser.id)
        : await client.from("community_page_followers").insert({ page_id: pageId, user_id: currentUser.id });
      if (response.error) throw response.error;
      toast(isFollowing ? "เลิกติดตามเพจแล้ว" : "ติดตามเพจเรียบร้อยแล้ว");
      await loadCommunityData();
    } catch (error) {
      console.error("Community page follow failed:", error);
      toast(error?.message || "ดำเนินการติดตามเพจไม่สำเร็จ");
      button.disabled = false;
    }
  }

  $("showCreateGroupForm")?.addEventListener("click", () => {
    if (!currentUser?.id) { toast("กรุณาเข้าสู่ระบบก่อนสร้างกลุ่ม"); return; }
    createGroupForm.hidden = !createGroupForm.hidden;
    if (!createGroupForm.hidden) $("newGroupName").focus();
  });
  $("cancelCreateGroup")?.addEventListener("click", () => { createGroupForm.reset(); createGroupForm.hidden = true; });
  createGroupForm?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser?.id) { toast("กรุณาเข้าสู่ระบบก่อนสร้างกลุ่ม"); return; }
    const submit = createGroupForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "กำลังสร้าง...";
    try {
      const { error } = await client.rpc("create_community_group", {
        p_name: $("newGroupName").value.trim(),
        p_description: $("newGroupDescription").value.trim(),
        p_category: $("newGroupCategory").value,
        p_privacy: $("newGroupPrivacy").value,
        p_visibility: $("newGroupVisibility").value,
        p_require_post_approval: $("newGroupRequireApproval").checked,
        p_allow_member_posts: $("newGroupAllowPosts").checked
      });
      if (error) throw error;
      createGroupForm.reset();
      createGroupForm.hidden = true;
      toast("สร้างกลุ่มเรียบร้อยแล้ว");
      await loadCommunityData();
    } catch (error) {
      console.error("Create community group failed:", error);
      toast(error?.message || "สร้างกลุ่มไม่สำเร็จ");
    } finally {
      submit.disabled = false;
      submit.textContent = "สร้างกลุ่ม";
    }
  });

  $("showCreatePageForm")?.addEventListener("click", () => {
    if (!currentUser?.id) { toast("กรุณาเข้าสู่ระบบก่อนสร้างเพจ"); return; }
    createPageForm.hidden = !createPageForm.hidden;
    if (!createPageForm.hidden) $("newPageName").focus();
  });
  $("cancelCreatePage")?.addEventListener("click", () => { createPageForm.reset(); createPageForm.hidden = true; });
  createPageForm?.addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser?.id) { toast("กรุณาเข้าสู่ระบบก่อนสร้างเพจ"); return; }
    const submit = createPageForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "กำลังสร้าง...";
    try {
      const { error } = await client.from("community_pages").insert({
        name: $("newPageName").value.trim(),
        description: $("newPageDescription").value.trim(),
        category: $("newPageCategory").value,
        created_by: currentUser.id
      });
      if (error) throw error;
      createPageForm.reset();
      createPageForm.hidden = true;
      toast("สร้างเพจเรียบร้อยแล้ว");
      await loadCommunityData();
    } catch (error) {
      console.error("Create community page failed:", error);
      toast(error?.message || "สร้างเพจไม่สำเร็จ");
    } finally {
      submit.disabled = false;
      submit.textContent = "สร้างเพจ";
    }
  });
  document.querySelectorAll(".section-tab").forEach(button => button.addEventListener("click", () => {
    // Switching home sections must close any previously opened central-frame page.
    if (centralFrame && !centralFrame.hidden) {
      centralFrame.hidden = true;
      mainColumn.classList.remove("frame-active");
      document.body.classList.remove("apes-central-frame-open", "apes-realm-frame-open");
      contentFrame.src = "about:blank";
      currentFrameUrl = "";
    }
    document.querySelectorAll(".section-tab").forEach(x=>x.classList.toggle("active",x.dataset.view===button.dataset.view));
    document.querySelectorAll(".view-panel").forEach(panel=>panel.classList.toggle("active",panel.id==="view-"+button.dataset.view));
    window.scrollTo({top:0,behavior:"smooth"});
    if (button.dataset.view === "groups") {
      window.apesLoadCommunityModule().then(() => loadCommunityData()).catch(error => {
        console.error("Community module or directory failed:", error);
        communityEmpty(communityGroupList, error.message || "โหลดระบบกลุ่มไม่สำเร็จ กรุณาลองใหม่");
      });
    } else if (button.dataset.view === "pages") {
      loadCommunityData().catch(error => {
        console.error("Community pages refresh failed:", error);
        communityEmpty(communityPageList, "โหลดข้อมูลเพจไม่สำเร็จ กรุณาลองใหม่");
      });
    }
  }));
  document.querySelectorAll(".like-button").forEach(button => button.addEventListener("click", () => {
    const count = button.querySelector("b");
    const liked = button.classList.toggle("liked");
    button.firstChild.textContent = liked ? "♥ " : "♡ ";
    count.textContent = String(Math.max(0, Number(count.textContent) + (liked ? 1 : -1)));
  }));
  document.querySelectorAll(".comment-button").forEach(button => button.addEventListener("click", () => toast("ระบบแสดงความคิดเห็นกำลังอยู่ในขั้นตอนพัฒนา")));
  document.querySelectorAll("[data-message]").forEach(button => button.addEventListener("click", () => toast(button.dataset.message)));
  $("openApesGroupPost")?.addEventListener("click", () => {
    const groupId = "05bf0b0f-2362-4d0f-8c52-7b49ebe5e725";
    if (typeof window.apesOpenCommunityGroup === "function") {
      window.apesOpenCommunityGroup(groupId);
    } else {
      window.location.hash = "group=" + encodeURIComponent(groupId);
      window.apesLoadCommunityModule().catch(error => {
        console.error("Open APES group failed:", error);
        toast(error.message || "เปิดกลุ่มไม่สำเร็จ กรุณาลองใหม่");
      });
    }
  });
  $("globalSearch").addEventListener("input", event => {
    const term = event.target.value.trim().toLowerCase();
    const active = document.querySelector(".view-panel.active");
    if (!active) return;
    active.querySelectorAll(".searchable,.community-card,.mini-game,.market-card,.page-feature").forEach(item => {
      item.hidden = !!term && !item.textContent.toLowerCase().includes(term);
    });
  });
  if (window.location.hash.startsWith("#group=")) {
    window.apesLoadCommunityModule().catch(error => console.warn("APES group route:", error));
  }
})();