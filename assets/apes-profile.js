(() => {
  "use strict";
  const client = window.apesSupabaseClient;
  if (!client) { console.error("APES profile module: Supabase client is unavailable."); return; }
  const $ = id => document.getElementById(id);
  const contactTypes = [
    { key: "phone", label: "โทรศัพท์", placeholder: "เช่น 08xxxxxxxx", icon: "☎" },
    { key: "email", label: "อีเมล", placeholder: "name@example.com", icon: "✉" },
    { key: "line", label: "LINE ID", placeholder: "LINE ID ของคุณ", icon: "LINE" },
    { key: "website", label: "เว็บไซต์", placeholder: "https://example.com", icon: "↗" }
  ];
  const visibilityLabels = { public: "สาธารณะ", friends: "เฉพาะเพื่อน", private: "ส่วนตัว (เฉพาะฉัน)" };
  let currentUser = null;
  let currentProfile = null;
  let activeProfileId = null;
  let profileLayer = null;
  let listLayer = null;
  let lightbox = null;
  const PROFILE_ROUTE_PARAM = "apesProfile";
  const PROFILE_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const profileStorageKey = () => "apes.profile.modal:" + window.location.pathname;

  function storeProfileRoute(userId) {
    try { sessionStorage.setItem(profileStorageKey(), userId); } catch (_) {}
  }

  function removeStoredProfileRoute() {
    try { sessionStorage.removeItem(profileStorageKey()); } catch (_) {}
  }

  function readProfileRouteId({ includeSession = true } = {}) {
    const url = new URL(window.location.href);
    let id = url.searchParams.get(PROFILE_ROUTE_PARAM) || "";
    if (!id && includeSession) {
      try { id = sessionStorage.getItem(profileStorageKey()) || ""; } catch (_) {}
    }
    return PROFILE_ID_PATTERN.test(id) ? id : null;
  }

  function updateProfileRoute(userId) {
    if (!PROFILE_ID_PATTERN.test(String(userId || ""))) return;
    const url = new URL(window.location.href);
    const state = history.state && typeof history.state === "object" ? history.state : {};
    const routeAlreadyActive = Boolean(state.apesProfileRoute || url.searchParams.has(PROFILE_ROUTE_PARAM));
    url.searchParams.set(PROFILE_ROUTE_PARAM, userId);
    const nextState = {
      ...state,
      apesProfileRoute: true,
      apesProfileId: userId,
      apesProfilePushed: routeAlreadyActive ? Boolean(state.apesProfilePushed) : true
    };
    if (routeAlreadyActive) history.replaceState(nextState, "", url.href);
    else history.pushState(nextState, "", url.href);
    storeProfileRoute(userId);
  }

  function clearProfileRoute({ goBack = false } = {}) {
    removeStoredProfileRoute();
    const state = history.state && typeof history.state === "object" ? history.state : {};
    if (goBack && state.apesProfileRoute && state.apesProfilePushed) {
      history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete(PROFILE_ROUTE_PARAM);
    const nextState = { ...state };
    delete nextState.apesProfileRoute;
    delete nextState.apesProfileId;
    delete nextState.apesProfilePushed;
    history.replaceState(Object.keys(nextState).length ? nextState : null, "", url.href);
  }

  function hideProfileLayer({ fromHistory = false, replaceRoute = false } = {}) {
    const wasVisible = Boolean(profileLayer && !profileLayer.hidden);
    if (profileLayer) profileLayer.hidden = true;
    if (!wasVisible) return;
    activeProfileId = null;
    if (!fromHistory) clearProfileRoute({ goBack: !replaceRoute });
  }

  const notify = message => {
    const node = $("toast");
    if (!node) { window.alert(message); return; }
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => node.classList.remove("show"), 3200);
  };

  window.addEventListener("apes:birthday-crown-tap", async event => {
    const memberId = String(event.detail?.userId || "");
    const badge = event.detail?.badge;
    if (!PROFILE_ID_PATTERN.test(memberId) || !badge) return;
    const cosmeticKey = String(badge.dataset.apesCosmeticKey || "").trim().toLowerCase();
    const crownLabel = window.apesInsignia?.definitions?.[cosmeticKey]?.short || "สัญลักษณ์ที่เลือก";
    const animalNicknames = {
      zodiac_tiger: "เหยื่อจ๋าเสือมาแล้ว",
      zodiac_ox: "ถึงเป็นวัวแต่ชัวร์เรื่องใจ",
      zodiac_monkey: "ลิงจั๊กๆ",
      zodiac_rooster: "ไก่ที่ไหนพญาหงส์ชัดๆ",
      animal_tiger: "เหยื่อจ๋าเสือมาแล้ว",
      animal_coffee: "คอกาแฟ",
      animal_chick: "ไก่อ่อน",
      animal_bear: "หมีขี้โมโห",
      animal_panda: "ราชานอนดึก",
      animal_raccoon: "จอมโจรจอมใจ",
      animal_wolf: "หมาป่ารัตติกาล",
      animal_fox: "จิ้งจอกเจ้าเล่ห์",
      animal_lion: "ราชันล่าเหยื่อ",
      animal_giraffe: "คอยืดมาเชียว",
      animal_naga: "แรดแต่เริ่ด",
      animal_crab: "ราชาขี้เมา",
      animal_koala: "หมีขี้เซา",
      animal_deer: "พี่เสือเหยื่ออยู่นี่",
      animal_dog: "ปากดีขี้เหงาเอาแต่ใจ",
      animal_piglet: "ช้างตกมัน",
      animal_pooh: "จอมชักใย",
      animal_doraemon: "ผีเสื้อราตรี",
      animal_dorami: "ควายล้วนๆ",
      animal_kemumaki: "เผือกที่แท้ทรู"
    };
    const birthdayNickname = animalNicknames[cosmeticKey] || crownLabel;
    const showCountdown = message => {
      badge.dataset.apesTooltip = message;
      badge.title = message;
      badge.setAttribute("aria-label", message);
      badge.classList.add("apes-tooltip-open");
    };
    showCountdown("กำลังตรวจสอบวันเกิด...");
    try {
      const { data, error } = await client.rpc("apes_days_until_member_birthday", {
        p_member_id: memberId
      });
      if (error) throw error;
      const days = Number(data);
      if (days === -1) showCountdown("ดูจำนวนวันที่เหลือก่อนวันเกิดได้เฉพาะเพื่อนที่ยืนยันแล้ว");
      else if (days === -2 || data === null) showCountdown("สมาชิกยังไม่ได้บันทึกวันเกิด");
      else if (!Number.isInteger(days) || days < 0) showCountdown("ไม่สามารถตรวจสอบวันเกิดได้ในขณะนี้");
      else if (days === 0) showCountdown(birthdayNickname + " วันนี้เป็นวันเกิดแล้ว! 🎂");
      else showCountdown(birthdayNickname + " อีก " + days.toLocaleString("th-TH") + " วันจะถึงวันเกิด 🎁");
    } catch (error) {
      console.warn("APES birthday countdown:", error);
      showCountdown("ตรวจสอบวันเกิดไม่สำเร็จ กรุณาลองใหม่");
    }
  });

  async function requireBirthDate(userId) {
    const { data, error } = await client.from("member_private_details")
      .select("birth_date").eq("user_id", userId).maybeSingle();
    if (error) throw new Error("ตรวจสอบวันเกิดไม่สำเร็จ: " + error.message);
    if (data?.birth_date) return data.birth_date;

    const layer = el("div", "apes-birth-required-layer");
    layer.innerHTML = '<section class="apes-birth-required-card" role="dialog" aria-modal="true" aria-labelledby="apesBirthRequiredTitle"><div class="apes-birth-required-mark">APES</div><h2 id="apesBirthRequiredTitle">กรุณาระบุวันเดือนปีเกิด</h2><p>เพื่อให้ข้อมูลสมาชิกครบถ้วน APES กำหนดให้สมาชิกทุกคนต้องบันทึกวันเกิดก่อนใช้งานต่อ วันเกิดนี้จะเก็บเป็นข้อมูลส่วนตัวและไม่แสดงแก่สมาชิกคนอื่น</p><form id="apesBirthRequiredForm"><label for="apesRequiredBirthDate">วัน / เดือน / ปีเกิด</label><input id="apesRequiredBirthDate" name="birth_date" type="date" required min="1900-01-01"><p class="apes-birth-required-error" id="apesBirthRequiredError" role="alert"></p><button type="submit" id="apesBirthRequiredSave">บันทึกวันเกิดและเข้าใช้งาน</button></form><small>จำเป็นต้องกรอกข้อมูลนี้เพื่อดำเนินการต่อ</small></section>';
    const style = el("style");
    style.textContent = '.apes-birth-required-layer{position:fixed;inset:0;z-index:100000;background:rgba(2,12,7,.88);backdrop-filter:blur(9px);display:grid;place-items:center;padding:18px}.apes-birth-required-card{width:min(100%,440px);padding:25px;border:1px solid rgba(117,255,169,.38);border-radius:22px;background:linear-gradient(145deg,#145b39,#082318);color:#effff4;box-shadow:0 25px 90px #0009}.apes-birth-required-mark{font-size:12px;letter-spacing:3px;font-weight:900;color:#9dffbe}.apes-birth-required-card h2{margin:12px 0 8px;font-size:23px}.apes-birth-required-card p{color:#c4e6d0;line-height:1.65}.apes-birth-required-card form{display:grid;gap:10px;margin-top:20px}.apes-birth-required-card label{font-weight:800}.apes-birth-required-card input{width:100%;box-sizing:border-box;padding:13px;border:1px solid #62bd87;border-radius:11px;background:#071b11;color:#fff;font:inherit}.apes-birth-required-card button{border:0;border-radius:12px;padding:14px;background:linear-gradient(90deg,#9affbf,#37d987);color:#07331b;font-weight:900;font:inherit}.apes-birth-required-card small{display:block;margin-top:14px;color:#a9d4b8}.apes-birth-required-error{min-height:1.3em;margin:0;color:#ffb6b6!important;font-size:13px}';
    document.head.append(style);
    document.body.append(layer);
    const form = layer.querySelector("#apesBirthRequiredForm");
    const input = layer.querySelector("#apesRequiredBirthDate");
    const errorNode = layer.querySelector("#apesBirthRequiredError");
    const save = layer.querySelector("#apesBirthRequiredSave");
    const today = new Date();
    input.max = [today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const birthDate = input.value;
      if (!birthDate || birthDate < "1900-01-01" || birthDate > input.max) {
        errorNode.textContent = "กรุณาเลือกวันเกิดที่ถูกต้องและไม่ใช่วันในอนาคต";
        return;
      }
      save.disabled = true;
      save.textContent = "กำลังบันทึก…";
      errorNode.textContent = "";
      try {
        const { error: saveError } = await client.from("member_private_details").upsert({
          user_id: userId, birth_date: birthDate, updated_at: new Date().toISOString()
        }, { onConflict: "user_id" });
        if (saveError) throw saveError;
        layer.remove();
        style.remove();
      } catch (saveError) {
        errorNode.textContent = "บันทึกไม่สำเร็จ: " + (saveError.message || "กรุณาลองอีกครั้ง");
        save.disabled = false;
        save.textContent = "บันทึกวันเกิดและเข้าใช้งาน";
      }
    });
    input.focus();
    await new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (!document.body.contains(layer)) { observer.disconnect(); resolve(); }
      });
      observer.observe(document.body, { childList: true });
    });
    return input.value;
  }

  const initials = value => String(value || "AP").trim().split(/\s+/).slice(0, 2)
    .map(part => Array.from(part)[0] || "").join("").toUpperCase() || "AP";
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };
  const avatar = (url, name, className = "apes-mini-avatar") => {
    const node = el("span", className);
    if (url) {
      const img = document.createElement("img");
      img.src = url; img.alt = ""; img.loading = "lazy"; node.append(img);
    } else node.textContent = initials(name);
    return node;
  };
  const visibilitySelect = selected => {
    const select = el("select", "apes-privacy-select");
    [["public","สาธารณะ"],["friends","เฉพาะเพื่อน"],["private","ปิดกั้น / เฉพาะฉัน"]]
      .forEach(([value,label]) => {
        const option = el("option", "", label); option.value = value;
        option.selected = value === (selected || "private"); select.append(option);
      });
    return select;
  };
  function ensureLayers() {
    if (!profileLayer) {
      profileLayer = el("div", "apes-profile-layer");
      profileLayer.hidden = true;
      profileLayer.innerHTML = '<div class="apes-profile-dialog" role="dialog" aria-modal="true" aria-labelledby="apesProfileTitle"><button class="apes-layer-close" type="button" aria-label="ปิด">×</button><div class="apes-profile-content" id="apesProfileContent"></div></div>';
      document.body.append(profileLayer);
      profileLayer.querySelector(".apes-layer-close").addEventListener("click", () => hideProfileLayer());
      profileLayer.addEventListener("click", event => { if (event.target === profileLayer) hideProfileLayer(); });
      profileLayer.addEventListener("click", async event => {
        const target = event.target.closest("[data-apes-profile-action]");
        if (!target) return;
        const action = target.dataset.apesProfileAction;
        const userId = target.dataset.userId || activeProfileId;
        if (!userId) return;
        target.disabled = true;
        try {
          if (action === "message") {
            const {data,error}=await client.rpc("apes_get_or_create_direct_conversation",{p_target_user:userId});
            if(error) throw error;
            window.location.href="messenger.html?conversation="+encodeURIComponent(data);
            return;
          }
          if (action === "follow") await toggleFollow(userId, false);
          else if (action === "unfollow") await toggleFollow(userId, true);
          else if (action === "friend-request") await sendFriendRequest(userId);
          else if (action === "friend-accept") await respondFriendRequest(userId, true);
          else if (action === "friend-reject") await respondFriendRequest(userId, false);
          else if (action === "friend-cancel") await removeFriendship(userId);
          else if (action === "friend-remove") {
            if (window.confirm("ต้องการยกเลิกการเป็นเพื่อนกับสมาชิกคนนี้หรือไม่?")) await removeFriendship(userId);
          }
          await openProfile(userId);
        } catch (error) {
          notify("ดำเนินการไม่สำเร็จ: " + (error.message || "เกิดข้อผิดพลาด"));
          target.disabled = false;
        }
      });
      profileLayer.addEventListener("click", event => {
        const photo = event.target.closest("[data-apes-photo]");
        if (photo && photo.dataset.src) openLightbox(photo.dataset.src, photo.dataset.alt || "ภาพสมาชิก APES");
      });
    }
    if (!listLayer) {
      listLayer = el("div", "apes-profile-layer");
      listLayer.hidden = true;
      listLayer.innerHTML = '<div class="apes-profile-dialog apes-list-dialog" role="dialog" aria-modal="true" aria-labelledby="apesListTitle"><div class="apes-list-head"><h2 id="apesListTitle">สมาชิก APES</h2><button class="apes-layer-close" type="button" aria-label="ปิด">×</button></div><div class="apes-list-content" id="apesListContent"></div></div>';
      document.body.append(listLayer);
      listLayer.querySelector(".apes-layer-close").addEventListener("click", () => { listLayer.hidden = true; });
      listLayer.addEventListener("click", event => {
        if (event.target === listLayer) listLayer.hidden = true;
        const item = event.target.closest("[data-user-id]");
        if (item?.dataset.userId) openProfile(item.dataset.userId);
      });
    }
    if (!lightbox) {
      lightbox = el("div", "apes-photo-lightbox");
      lightbox.hidden = true;
      lightbox.innerHTML = '<button type="button" aria-label="ปิดภาพ">×</button><img alt="">';
      document.body.append(lightbox);
      lightbox.querySelector("button").addEventListener("click", () => { lightbox.hidden = true; });
      lightbox.addEventListener("click", event => { if (event.target === lightbox) lightbox.hidden = true; });
    }
  }
  function openLightbox(src, alt) {
    ensureLayers();
    lightbox.querySelector("img").src = src;
    lightbox.querySelector("img").alt = alt;
    lightbox.hidden = false;
  }
  async function getProfile(userId) {
    const { data, error } = await client.from("profiles")
      .select("id,username,display_name,avatar_url,cover_url,created_at,display_name_changed_at,occupation_key,occupation_label,allow_email_search")
      .eq("id", userId).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function getCounts(userId) {
    const [friendResult, followerResult] = await Promise.all([
      client.from("profile_friendships").select("id", { count: "exact", head: true })
        .eq("status", "accepted").or("user_low.eq." + userId + ",user_high.eq." + userId),
      client.from("profile_follows").select("follower_id", { count: "exact", head: true })
        .eq("following_id", userId)
    ]);
    if (friendResult.error) throw friendResult.error;
    if (followerResult.error) throw followerResult.error;
    return { friends: friendResult.count || 0, followers: followerResult.count || 0 };
  }
  async function getIncomingRequestCount(userId) {
    const { count, error } = await client.from("profile_friendships").select("id", { count:"exact", head:true })
      .eq("status","pending").neq("requested_by",userId)
      .or("user_low.eq." + userId + ",user_high.eq." + userId);
    if (error) throw error;
    return count || 0;
  }
  async function getContacts(userId) {
    const { data, error } = await client.from("profile_contact_items")
      .select("id,user_id,contact_type,contact_value,visibility")
      .eq("user_id", userId).order("contact_type");
    if (error) throw error;
    return data || [];
  }
  async function getRelationship(userId) {
    if (!currentUser || currentUser.id === userId) return { following: false, friendship: null };
    const low = [currentUser.id,userId].sort()[0], high = [currentUser.id,userId].sort()[1];
    const [follow, friendship] = await Promise.all([
      client.from("profile_follows").select("follower_id").eq("follower_id", currentUser.id)
        .eq("following_id", userId).maybeSingle(),
      client.from("profile_friendships").select("*").eq("user_low", low).eq("user_high", high).maybeSingle()
    ]);
    if (follow.error) throw follow.error;
    if (friendship.error) throw friendship.error;
    return { following: Boolean(follow.data), friendship: friendship.data || null };
  }
  function showLayer(layer) {
    ensureLayers();
    profileLayer.hidden = layer !== "profile";
    listLayer.hidden = layer !== "list";
  }
  function contactDisplay(container, contacts, ownProfile) {
    container.replaceChildren();
    if (!contacts.length) {
      container.append(el("p", "apes-contact-empty", ownProfile
        ? "ยังไม่มีข้อมูลติดต่อ กดตั้งค่าเพื่อเพิ่มช่องทางติดต่อของคุณ"
        : "เจ้าของบัญชียังไม่ได้เผยแพร่ข้อมูลติดต่อ"));
      return;
    }
    contacts.forEach(item => {
      const meta = contactTypes.find(type => type.key === item.contact_type);
      const row = el("div", "apes-contact-view-row");
      row.append(el("span", "apes-contact-icon", meta?.icon || "•"));
      const copy = el("div", "apes-contact-copy");
      copy.append(el("small", "", meta?.label || item.contact_type), el("b", "", item.contact_value));
      row.append(copy);
      if (ownProfile) row.append(el("span", "apes-contact-privacy", visibilityLabels[item.visibility] || "ส่วนตัว"));
      container.append(row);
    });
  }
  function careerSection(profile, ownProfile) {
    const section = el("section", "apes-profile-career");
    section.append(el("h3", "", "อาชีพ"));
    const career = window.apesCareerDefinitions || {};
    const selected = profile.occupation_key && career[profile.occupation_key]
      ? career[profile.occupation_key] : null;
    const details = el("div", "apes-profile-career-details");
    if (selected) {
      const icon = el("span", "apes-profile-career-icon", selected.icon);
      const copy = el("div", "apes-profile-career-copy");
      copy.append(
        el("b", "", profile.occupation_label || selected.label),
        el("small", "", "อาชีพที่สมาชิกระบุเอง · ยังไม่ใช่การรับรองคุณวุฒิ")
      );
      details.append(icon, copy);
    } else {
      details.append(el("p", "apes-contact-empty", ownProfile
        ? "คุณยังไม่ได้ระบุอาชีพ เลือกได้ตามสมัครใจและรับหมวกอาชีพฟรี"
        : "สมาชิกยังไม่ได้ระบุอาชีพ"));
    }
    section.append(details);
    if (!ownProfile) return section;

    const form = el("form", "apes-career-editor");
    const label = el("label", "", "เลือกอาชีพ (ไม่บังคับ)");
    const select = el("select");
    select.name = "occupation_key";
    const blank = el("option", "", "ยังไม่ระบุ / ลบข้อมูลอาชีพ");
    blank.value = "";
    select.append(blank);
    Object.entries(career).forEach(([key, value]) => {
      const option = el("option", "", value.label);
      option.value = key;
      option.selected = key === profile.occupation_key;
      select.append(option);
    });
    const other = el("input");
    other.type = "text";
    other.maxLength = 60;
    other.placeholder = "กรอกอาชีพของคุณ";
    other.value = profile.occupation_key === "other" ? (profile.occupation_label || "") : "";
    other.hidden = profile.occupation_key !== "other";
    const save = el("button", "apes-career-save", "บันทึกอาชีพ");
    save.type = "submit";
    const status = el("small", "apes-career-editor-status", "หมวกอาชีพให้ฟรีเมื่อระบุอาชีพ");
    label.append(select);
    form.append(label, other, save, status);
    select.addEventListener("change", () => {
      other.hidden = select.value !== "other";
      if (select.value !== "other") other.value = "";
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const key = select.value || null;
      const occupationLabel = !key ? null
        : key === "other" ? other.value.trim()
        : career[key]?.label || null;
      if (key === "other" && !occupationLabel) {
        status.textContent = "กรุณาระบุอาชีพ หรือเลือกไม่ระบุ";
        return;
      }
      save.disabled = true;
      save.textContent = "กำลังบันทึก…";
      status.textContent = "";
      try {
        const { data: savedProfile, error } = await client.from("profiles")
          .update({ occupation_key: key, occupation_label: occupationLabel })
          .eq("id", currentUser.id)
          .select("id,occupation_key,occupation_label")
          .single();
        if (error) throw error;
        if (!savedProfile || savedProfile.id !== currentUser.id) {
          throw new Error("ไม่พบข้อมูลโปรไฟล์ที่บันทึก กรุณาลองอีกครั้ง");
        }
        await window.apesRefreshCareerAvatar?.();
        notify("บันทึกข้อมูลอาชีพแล้ว");
        await openProfile(currentUser.id);
      } catch (error) {
        status.textContent = "บันทึกไม่สำเร็จ: " + (error.message || "กรุณาลองอีกครั้ง");
        save.disabled = false;
        save.textContent = "ลองบันทึกอีกครั้ง";
      }
    });
    section.append(form);
    return section;
  }

  async function memberBirthdayCrownWardrobeSection(selectedAnimalKey, selectedWesternKey) {
    const section = el("section", "apes-member-animal-wardrobe");
    section.append(
      el("h3", "", "มงกุฏวันเกิด"),
      el("p", "", "เลือกได้เพียง 1 สัญลักษณ์ จะเป็นสัตว์หรือราศีที่ชอบก็ได้ ไม่จำเป็นต้องตรงกับปีหรือวันเกิด และเปลี่ยนหรือถอดออกได้ทุกเมื่อ")
    );
    const status = el("small", "apes-animal-wardrobe-status", "กำลังโหลดคลังมงกุฏวันเกิด...");
    section.append(status);
    const { data, error } = await client.from("apes_zodiac_crown_catalog")
      .select("cosmetic_key,animal_label,symbol_group,is_free")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (error) {
      status.textContent = "โหลดคลังมงกุฏไม่สำเร็จ: " + (error.message || "กรุณาลองใหม่");
      return section;
    }
    const selectedKey = selectedWesternKey || selectedAnimalKey || null;
    const choose = async cosmeticKey => {
      const buttons = Array.from(section.querySelectorAll("button"));
      buttons.forEach(item => { item.disabled = true; });
      status.textContent = "กำลังบันทึกมงกุฏวันเกิด...";
      try {
        const { error: saveError } = await client.rpc("apes_set_member_birthday_crown_preference", {
          p_cosmetic_key: cosmeticKey
        });
        if (saveError) throw saveError;
        notify(cosmeticKey ? "บันทึกมงกุฏวันเกิดแล้ว" : "ถอดมงกุฏวันเกิดแล้ว");
        await openProfile(currentUser.id, { skipRoute: true });
      } catch (saveError) {
        status.textContent = "บันทึกไม่สำเร็จ: " + (saveError.message || "กรุณาลองใหม่");
        buttons.forEach(item => { item.disabled = false; });
      }
    };
    const displayGroup = el("div", "apes-animal-wardrobe-group");
    displayGroup.append(el("h4", "", "การแสดงผล"));
    const displayGrid = el("div", "apes-animal-wardrobe-grid");
    const noneButton = el("button", "apes-animal-choice apes-animal-choice-none");
    noneButton.type = "button";
    noneButton.setAttribute("aria-pressed", String(!selectedKey));
    noneButton.append(el("span", "apes-animal-choice-art apes-animal-choice-no-art", "×"));
    noneButton.append(el("span", "apes-animal-choice-label", "ไม่แสดง"));
    noneButton.addEventListener("click", () => choose(null));
    displayGrid.append(noneButton);
    displayGroup.append(displayGrid);
    section.append(displayGroup);
    const groups = [
      { key: "zodiac", title: "สัตว์ 12 นักษัตร" },
      { key: "animal", title: "สัตว์และสิ่งมีชีวิตเพิ่มเติม" },
      { key: "western_zodiac", title: "12 ราศี" }
    ];
    groups.forEach(group => {
      const items = (data || []).filter(item => item.symbol_group === group.key && item.is_free);
      if (!items.length) return;
      const groupNode = el("div", "apes-animal-wardrobe-group");
      groupNode.append(el("h4", "", group.title));
      const grid = el("div", "apes-animal-wardrobe-grid");
      items.forEach(item => {
        const button = el("button", "apes-animal-choice");
        button.type = "button";
        button.setAttribute("aria-pressed", String(item.cosmetic_key === selectedKey));
        const art = el("span", "apes-animal-choice-art");
        const badge = window.apesInsignia?.createBadge(item.cosmetic_key);
        const icon = badge?.querySelector("svg");
        if (icon) art.append(icon.cloneNode(true));
        else art.textContent = "✦";
        button.append(art, el("span", "apes-animal-choice-label", item.animal_label));
        button.addEventListener("click", () => choose(item.cosmetic_key));
        grid.append(button);
      });
      groupNode.append(grid);
      section.append(groupNode);
    });
    const selectedLabel = (data || []).find(item => item.cosmetic_key === selectedKey)?.animal_label;
    status.textContent = selectedKey
      ? "กำลังสวม: " + (selectedLabel || "สัญลักษณ์ที่เลือก") + " · เลือกได้ครั้งละ 1 แบบ"
      : "ยังไม่ได้เลือกมงกุฏวันเกิด";
    return section;
  }

  async function loadProfileTimeline(userId, container, offset = 0) {
    const pageSize = 30;
    const { data: posts, error } = await client.from("community_feed_posts")
      .select("id,author_id,body,audience,post_type,live_status,status,created_at")
      .eq("author_id", userId).eq("status", "published")
      .order("created_at", { ascending: false }).range(offset, offset + pageSize - 1);
    if (error) throw error;
    const rows = posts || [];
    if (offset === 0) container.replaceChildren();
    if (!rows.length && offset === 0) {
      container.replaceChildren(el("p", "apes-contact-empty", "เพื่อนคนนี้ยังไม่มีโพสต์ที่คุณสามารถดูได้"));
      return;
    }
    const postIds = rows.map(post => post.id);
    let mediaByPost = new Map();
    if (postIds.length) {
      const { data: media, error: mediaError } = await client.from("community_feed_post_media")
        .select("id,post_id,object_path,mime_type").in("post_id", postIds).order("created_at");
      if (mediaError) throw mediaError;
      const mediaRows = media || [];
      if (mediaRows.length) {
        const { data: signed, error: signedError } = await client.storage.from("apes-feed-media")
          .createSignedUrls(mediaRows.map(row => row.object_path), 3600);
        if (signedError) throw signedError;
        const urls = new Map((signed || []).map(item => [item.path, item.signedUrl]));
        mediaRows.forEach(row => {
          const signedUrl = urls.get(row.object_path);
          if (!signedUrl) return;
          if (!mediaByPost.has(row.post_id)) mediaByPost.set(row.post_id, []);
          mediaByPost.get(row.post_id).push({ ...row, signedUrl });
        });
      }
    }
    rows.forEach(post => {
      const card = el("article", "apes-profile-timeline-post");
      const date = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" })
        .format(new Date(post.created_at));
      card.append(el("small", "apes-profile-timeline-date", date));
      if (post.body) card.append(window.apesCreateRichText?.(post.body, "apes-profile-timeline-body") || el("p", "apes-profile-timeline-body", post.body));
      const media = mediaByPost.get(post.id) || [];
      if (media.length) {
        const grid = el("div", "apes-profile-timeline-media");
        media.forEach(item => {
          if (item.mime_type && item.mime_type.startsWith("video/")) {
            const video = document.createElement("video");
            video.src = item.signedUrl; video.controls = true; video.playsInline = true;
            video.preload = "metadata"; grid.append(video);
          } else {
            const image = document.createElement("img");
            image.src = item.signedUrl; image.alt = "รูปภาพจากโพสต์"; image.loading = "lazy";
            image.dataset.apesPhoto = "1"; image.dataset.src = item.signedUrl;
            image.dataset.alt = "รูปภาพจากโพสต์ของเพื่อน"; grid.append(image);
          }
        });
        card.append(grid);
      }
      if (post.post_type === "live") card.append(el("small", "apes-profile-timeline-live", post.live_status === "ended" ? "วิดีโอไลฟ์สิ้นสุดแล้ว" : "โพสต์ไลฟ์"));
      container.append(card);
    });
    const oldButton = container.querySelector(".apes-profile-timeline-more");
    oldButton?.remove();
    if (rows.length === pageSize) {
      const more = el("button", "apes-profile-timeline-more", "ดูโพสต์เก่ากว่านี้");
      more.type = "button";
      more.addEventListener("click", async () => {
        more.disabled = true; more.textContent = "กำลังโหลด...";
        try { await loadProfileTimeline(userId, container, offset + rows.length); }
        catch (loadError) { notify("โหลดโพสต์เก่าไม่สำเร็จ: " + loadError.message); more.disabled = false; more.textContent = "ลองโหลดอีกครั้ง"; }
      });
      container.append(more);
    }
  }

  async function loadProfileMedia(userId, container, kind, offset = 0) {
    const pageSize = 30;
    const { data: mediaRows, error } = await client.from("community_feed_post_media")
      .select("id,post_id,author_id,object_path,mime_type,created_at")
      .eq("author_id", userId).order("created_at", { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const rows = (mediaRows || []).filter(item => {
      const isVideo = Boolean(item.mime_type && item.mime_type.startsWith("video/"));
      return kind === "videos" ? isVideo : !isVideo;
    });
    if (offset === 0) container.replaceChildren();
    if (!rows.length && offset === 0) {
      container.append(el("p", "apes-contact-empty", kind === "videos" ? "ยังไม่มีวิดีโอที่คุณสามารถดูได้" : "ยังไม่มีรูปภาพที่คุณสามารถดูได้"));
    } else if (rows.length) {
      const postIds = [...new Set(rows.map(item => item.post_id))];
      const { data: posts, error: postError } = await client.from("community_feed_posts")
        .select("id,body,created_at").in("id", postIds).eq("author_id", userId).eq("status", "published");
      if (postError) throw postError;
      const postMap = new Map((posts || []).map(post => [post.id, post]));
      const { data: signed, error: signedError } = await client.storage.from("apes-feed-media")
        .createSignedUrls(rows.map(item => item.object_path), 3600);
      if (signedError) throw signedError;
      const urlMap = new Map((signed || []).map(item => [item.path, item.signedUrl]));
      rows.forEach(item => {
        const post = postMap.get(item.post_id);
        const src = urlMap.get(item.object_path);
        if (!post || !src) return;
        const card = el("article", "apes-profile-media-card");
        const date = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium" }).format(new Date(post.created_at));
        card.append(el("small", "apes-profile-timeline-date", date));
        if (post.body) card.append(window.apesCreateRichText?.(post.body, "apes-profile-timeline-body") || el("p", "apes-profile-timeline-body", post.body));
        if (kind === "videos") {
          const video = document.createElement("video");
          video.src = src; video.controls = true; video.playsInline = true; video.preload = "metadata";
          card.append(video);
        } else {
          const image = document.createElement("img");
          image.src = src; image.alt = "รูปภาพจากโพสต์"; image.loading = "lazy";
          image.dataset.apesPhoto = "1"; image.dataset.src = src; image.dataset.alt = "รูปภาพจากโพสต์ของสมาชิก";
          card.append(image);
        }
        container.append(card);
      });
    }
    container.querySelector(".apes-profile-media-more")?.remove();
    if ((mediaRows || []).length === pageSize) {
      const more = el("button", "apes-profile-timeline-more apes-profile-media-more", "ดูรายการเก่ากว่านี้");
      more.type = "button";
      more.addEventListener("click", async () => {
        more.disabled = true; more.textContent = "กำลังโหลด...";
        try { await loadProfileMedia(userId, container, kind, offset + pageSize); }
        catch (loadError) { notify("โหลดสื่อเก่าไม่สำเร็จ: " + loadError.message); more.disabled = false; more.textContent = "ลองโหลดอีกครั้ง"; }
      });
      container.append(more);
    }
  }

  async function openProfile(userId, { skipRoute = false } = {}) {
    try {
      ensureLayers();
      if (!skipRoute) updateProfileRoute(userId);
      activeProfileId = userId;
      showLayer("profile");
      const body = $("apesProfileContent");
      body.replaceChildren(el("p", "apes-loading", "กำลังโหลดโปรไฟล์..."));
      const own = currentUser?.id === userId;
      const [profile, counts, contacts, relation, privateDetails] = await Promise.all([
        getProfile(userId), getCounts(userId), getContacts(userId), getRelationship(userId),
        own
          ? client.from("member_private_details").select("birth_date").eq("user_id", userId).maybeSingle()
          : Promise.resolve({ data: null, error: null })
      ]);
      if (!profile) { body.replaceChildren(el("p", "apes-contact-empty", "ไม่พบโปรไฟล์สมาชิกนี้")); return; }
      if (privateDetails?.error) console.warn("APES private birth date:", privateDetails.error);
      const name = profile.display_name || "สมาชิก APES";
      const cover = el("div", "apes-view-cover");
      if (profile.cover_url) {
        const img = document.createElement("img"); img.src = profile.cover_url; img.alt = "ภาพหน้าปก";
        img.dataset.apesPhoto = "1"; img.dataset.src = profile.cover_url; img.dataset.alt = "ภาพหน้าปก " + name;
        cover.append(img);
      } else cover.append(el("span", "", "APES COMMUNITY"));
      const info = el("div", "apes-view-profile-info");
      const avatarNode = avatar(profile.avatar_url, name, "apes-view-avatar");
      avatarNode.dataset.apesProfileId = userId;
      const isCrownWardrobeOwner = Boolean(window.apesIsOwnerIdentity?.(userId) || window.apesCrownWardrobe?.isOwner?.(userId));
      window.apesDecorateGraduationAvatar?.(avatarNode, userId);
      window.apesDecorateCareerAvatar?.(avatarNode, profile);
      if (isCrownWardrobeOwner) window.apesDecorateOwnerAvatar?.(avatarNode, userId, profile);
      if (profile.avatar_url) {
        const img = avatarNode.querySelector("img");
        img.dataset.apesPhoto = "1"; img.dataset.src = profile.avatar_url; img.dataset.alt = "รูปโปรไฟล์ " + name;
      }
      const title = el("div", "apes-view-title");
      const profileHeading = el("h2", "", name);
      profileHeading.id = "apesProfileTitle";
      const insignias = window.apesInsignia
        ? await window.apesInsignia.loadForUsers(client, [userId])
        : { web: new Map(), trophies: new Map() };
      const profileBadges = [];
      const profileWebRole = insignias.web.get(userId);
      if (profileWebRole && !isCrownWardrobeOwner) profileBadges.push({ role_key: profileWebRole, vip: insignias.vip?.has(userId) });
      profileBadges.push(...(insignias.trophies.get(userId) || []));
      window.apesInsignia?.appendBadges(profileHeading, profileBadges);
      if (profileWebRole && !isCrownWardrobeOwner) window.apesInsignia?.decorateAvatar(avatarNode, profileWebRole, { ...profile, vip: insignias.vip?.has(userId) });
      else if (insignias.promo?.has(userId) && !isCrownWardrobeOwner) window.apesInsignia?.decoratePromoAvatar(avatarNode, profile);
      // The zodiac marker is additive: members with a web/group crown can display both.
      const birthdayKey = insignias.westernZodiac?.get(userId) || insignias.zodiac?.get(userId);
       if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(avatarNode, birthdayKey, profile);
      title.append(profileHeading, el("small", "", profile.username ? "@" + profile.username : "สมาชิก APES"));
      info.append(avatarNode, title);
      const stats = el("div", "apes-view-stats");
      const friendsButton = el("button", "", "เพื่อน " + counts.friends);
      friendsButton.type = "button"; friendsButton.addEventListener("click", () => openMemberList(userId, "friends"));
      const followersButton = el("button", "", "ผู้ติดตาม " + counts.followers);
      followersButton.type = "button"; followersButton.addEventListener("click", () => openMemberList(userId, "followers"));
      stats.append(friendsButton, followersButton);
      const section = el("section", "apes-view-contact");
      section.append(el("h3", "", "ข้อมูลติดต่อ"));
      const contactBox = el("div", "apes-contact-list");
      contactDisplay(contactBox, contacts, own);
      section.append(contactBox);
      body.replaceChildren(cover, info, stats);
      body.append(careerSection(profile, own));
      if (own) {
        body.append(await memberBirthdayCrownWardrobeSection(
          insignias.zodiac?.get(userId) || null,
          insignias.westernZodiac?.get(userId) || null
        ));
      }
      if (own) {
        const birthSection = el("section", "apes-profile-birth");
        birthSection.append(el("h3", "", "วันเดือนปีเกิด"));
        const birthDate = privateDetails?.data?.birth_date;
        if (birthDate) {
          const parsedBirthDate = new Date(birthDate + "T00:00:00");
          const formattedBirthDate = Number.isNaN(parsedBirthDate.getTime())
            ? birthDate
            : new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "long", year: "numeric" }).format(parsedBirthDate);
          birthSection.append(el("b", "", formattedBirthDate));
        } else {
          birthSection.append(el("p", "apes-contact-empty", privateDetails?.error ? "ไม่สามารถโหลดข้อมูลวันเกิดได้" : "ยังไม่มีข้อมูลวันเกิด"));
        }
        birthSection.append(el("small", "", "ข้อมูลส่วนตัวนี้แสดงเฉพาะเจ้าของบัญชีเท่านั้น"));
        body.append(birthSection);
      }
      if (!own) {
        const actions = el("div", "apes-view-actions");
        const follow = el("button", "apes-follow-button", relation.following ? "กำลังติดตาม" : "＋ ติดตาม");
        const message = el("button", "apes-message-button", "✉ ส่งข้อความ");
        message.type = "button"; message.dataset.userId = userId; message.dataset.apesProfileAction = "message";
        follow.type = "button"; follow.dataset.apesProfileAction = relation.following ? "unfollow" : "follow";
        follow.dataset.userId = userId;
        actions.append(message, follow);
        const friend = el("button", "apes-friend-button");
        friend.type = "button"; friend.dataset.userId = userId;
        const friendship = relation.friendship;
        if (friendship?.status === "accepted") {
          friend.textContent = "เพื่อนแล้ว · ยกเลิกเพื่อน"; friend.dataset.apesProfileAction = "friend-remove";
        } else if (friendship?.status === "pending" && friendship.requested_by === currentUser?.id) {
          friend.textContent = "ส่งคำขอแล้ว · ยกเลิก"; friend.dataset.apesProfileAction = "friend-cancel";
        } else if (friendship?.status === "pending") {
          friend.textContent = "ตอบรับคำขอเป็นเพื่อน"; friend.dataset.apesProfileAction = "friend-accept";
          const reject = el("button","apes-friend-reject","ปฏิเสธ");
          reject.type = "button"; reject.dataset.userId = userId; reject.dataset.apesProfileAction = "friend-reject";
          actions.append(friend, reject);
        } else {
          friend.textContent = "เพิ่มเพื่อน"; friend.dataset.apesProfileAction = "friend-request";
          actions.append(friend);
        }
        body.append(actions);
      } else {
        const ownHint = el("p", "apes-own-profile-hint", "นี่คือโปรไฟล์ของคุณ · ปรับข้อมูลติดต่อและความเป็นส่วนตัวได้จากแผงด้านซ้าย");
        body.append(ownHint);
      }
      body.append(section);
      const timeline = el("section", "apes-profile-timeline");
      timeline.append(el("h3", "", own ? "เนื้อหาของฉัน" : "เนื้อหาของ " + name));
      const tabs = el("div", "apes-profile-media-tabs");
      const panel = el("div", "apes-profile-media-panel");
      const tabItems = [
        { key: "posts", label: "โพสต์ทั้งหมด" },
        { key: "photos", label: "รูปภาพ" },
        { key: "videos", label: "วิดีโอ" }
      ];
      tabItems.forEach((item, index) => {
        const button = el("button", "apes-profile-media-tab" + (index === 0 ? " active" : ""), item.label);
        button.type = "button"; button.setAttribute("aria-pressed", index === 0 ? "true" : "false");
        button.addEventListener("click", async () => {
          tabs.querySelectorAll("button").forEach(tab => {
            const active = tab === button;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-pressed", active ? "true" : "false");
          });
          panel.replaceChildren(el("p", "apes-loading", "กำลังโหลด..."));
          try {
            if (item.key === "posts") await loadProfileTimeline(userId, panel);
            else await loadProfileMedia(userId, panel, item.key);
          } catch (loadError) {
            panel.replaceChildren(el("p", "apes-contact-empty", "โหลดเนื้อหาไม่สำเร็จ: " + (loadError.message || "เกิดข้อผิดพลาด")));
          }
        });
        tabs.append(button);
      });
      panel.append(el("p", "apes-loading", "กำลังโหลดโพสต์..."));
      timeline.append(tabs, panel);
      body.append(timeline);
      await loadProfileTimeline(userId, panel);
    } catch (error) {
      console.error("APES profile load:", error);
      $("apesProfileContent").replaceChildren(el("p", "apes-contact-empty", "โหลดโปรไฟล์ไม่สำเร็จ: " + (error.message || "เกิดข้อผิดพลาด")));
    }
  }
  async function openMemberList(userId, kind) {
    try {
      ensureLayers();
      hideProfileLayer({ replaceRoute: true });
      listLayer.hidden = false;
      const content = $("apesListContent");
      const title = $("apesListTitle");
      title.textContent = kind === "friends" ? "รายชื่อเพื่อน" : kind === "requests" ? "คำขอเป็นเพื่อน" : "ผู้ติดตาม";
      content.replaceChildren(el("p", "apes-loading", "กำลังโหลดรายชื่อ..."));
      let ids = [];
      if (kind === "friends") {
        const { data, error } = await client.from("profile_friendships").select("user_low,user_high")
          .eq("status", "accepted").or("user_low.eq." + userId + ",user_high.eq." + userId);
        if (error) throw error;
        ids = (data || []).map(row => row.user_low === userId ? row.user_high : row.user_low);
      } else if (kind === "requests") {
        const { data, error } = await client.from("profile_friendships").select("user_low,user_high")
          .eq("status","pending").neq("requested_by",userId)
          .or("user_low.eq." + userId + ",user_high.eq." + userId).order("created_at",{ascending:false});
        if (error) throw error;
        ids = (data || []).map(row => row.user_low === userId ? row.user_high : row.user_low);
      } else {
        const { data, error } = await client.from("profile_follows").select("follower_id")
          .eq("following_id", userId).order("created_at", { ascending: false }).limit(100);
        if (error) throw error;
        ids = (data || []).map(row => row.follower_id);
      }
      if (!ids.length) { content.replaceChildren(el("p", "apes-contact-empty", "ยังไม่มีรายชื่อ")); return; }
      const { data: profiles, error } = await client.from("profiles")
        .select("id,display_name,avatar_url,occupation_key,occupation_label").in("id", ids);
      if (error) throw error;
      const map = new Map((profiles || []).map(row => [row.id,row]));
      const insignias = window.apesInsignia
        ? await window.apesInsignia.loadForUsers(client, ids)
        : { web: new Map(), promo: new Set(), zodiac: new Map() };
      content.replaceChildren();
      ids.forEach(id => {
        const p = map.get(id);
        if (!p) return;
        const row = el("button", "apes-member-list-row");
        row.type = "button"; row.dataset.userId = id;
        const memberAvatar = avatar(p.avatar_url,p.display_name);
        window.apesDecorateCareerAvatar?.(memberAvatar, p);
        const isWardrobeOwner = Boolean(window.apesIsOwnerIdentity?.(id) || window.apesCrownWardrobe?.isOwner?.(id));
        window.apesDecorateOwnerAvatar?.(memberAvatar, id, p);
        const webRole = insignias.web.get(id);
        if (webRole && !isWardrobeOwner) window.apesInsignia?.decorateAvatar(memberAvatar, webRole, { ...p, vip: insignias.vip?.has(id) });
        else if (insignias.promo?.has(id) && !isWardrobeOwner) window.apesInsignia?.decoratePromoAvatar(memberAvatar, p);
        const birthdayKey = insignias.westernZodiac?.get(id) || insignias.zodiac?.get(id);
         if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(memberAvatar, birthdayKey, p);
        row.append(memberAvatar);
        const label = el("span", "", p.display_name || "สมาชิก APES");
        const arrow = el("span", "apes-member-arrow", "›");
        row.append(label,arrow); content.append(row);
      });
      if (!content.childElementCount) content.append(el("p","apes-contact-empty","ไม่มีรายชื่อที่แสดงได้"));
    } catch (error) {
      $("apesListContent").replaceChildren(el("p","apes-contact-empty","โหลดรายชื่อไม่สำเร็จ: " + error.message));
    }
  }
  async function toggleFollow(userId, currentlyFollowing) {
    if (!currentUser) { notify("กรุณาเข้าสู่ระบบก่อน"); return; }
    let response;
    if (currentlyFollowing) response = await client.from("profile_follows").delete()
      .eq("follower_id",currentUser.id).eq("following_id",userId);
    else response = await client.from("profile_follows").insert({ follower_id:currentUser.id, following_id:userId });
    if (response.error && response.error.code !== "23505") { notify("เปลี่ยนสถานะติดตามไม่สำเร็จ: " + response.error.message); return; }
    notify(currentlyFollowing ? "เลิกติดตามแล้ว" : "ติดตามสมาชิกแล้ว");
  }
  async function sendFriendRequest(userId) {
    const [low,high] = [currentUser.id,userId].sort();
    const { data: existing, error: readError } = await client.from("profile_friendships").select("*")
      .eq("user_low",low).eq("user_high",high).maybeSingle();
    if (readError) throw readError;
    if (existing && existing.status !== "declined") { notify("มีคำขอหรือความสัมพันธ์นี้อยู่แล้ว"); return; }
    if (existing) {
      const { error } = await client.from("profile_friendships").delete().eq("id",existing.id);
      if (error) throw error;
    }
    const { error } = await client.from("profile_friendships").insert({
      user_low:low,user_high:high,requested_by:currentUser.id,status:"pending"
    });
    if (error) throw error;
    notify("ส่งคำขอเป็นเพื่อนแล้ว");
  }
  async function respondFriendRequest(userId, accept) {
    const [low,high] = [currentUser.id,userId].sort();
    const { data: existing, error: readError } = await client.from("profile_friendships").select("id,requested_by,status")
      .eq("user_low",low).eq("user_high",high).maybeSingle();
    if (readError) throw readError;
    if (!existing || existing.status !== "pending" || existing.requested_by === currentUser.id) {
      notify("ไม่พบคำขอที่รอตอบรับ"); return;
    }
    const { error } = await client.from("profile_friendships").update({
      status:accept ? "accepted" : "declined",updated_at:new Date().toISOString()
    }).eq("id",existing.id);
    if (error) throw error;
    notify(accept ? "เพิ่มเพื่อนเรียบร้อยแล้ว" : "ปฏิเสธคำขอแล้ว");
  }
  async function removeFriendship(userId) {
    const [low,high] = [currentUser.id,userId].sort();
    const { error } = await client.from("profile_friendships").delete()
      .eq("user_low",low).eq("user_high",high);
    if (error) throw error;
    notify("ปรับปรุงรายชื่อเพื่อนแล้ว");
  }
  async function renderContactSettings() {
    const panel = $("profileContactEditor");
    if (!panel) return;
    panel.replaceChildren(el("p","apes-loading","กำลังโหลดข้อมูลบัญชีและข้อมูลติดต่อ..."));
    try {
      const [contacts, privateDetailsResult, profile] = await Promise.all([
        getContacts(currentUser.id),
        client.from("member_private_details").select("birth_date,address")
          .eq("user_id", currentUser.id).maybeSingle(),
        getProfile(currentUser.id)
      ]);
      if (privateDetailsResult.error) throw privateDetailsResult.error;
      if (!profile) throw new Error("ไม่พบข้อมูลโปรไฟล์ของบัญชีนี้");
      currentProfile = { ...(currentProfile || {}), ...profile };
      const byType = new Map(contacts.map(row => [row.contact_type,row]));

      // Private account details: birthday and address remain protected by
      // member_private_details RLS; only the signed-in owner can read or edit them.
      const accountDetails = el("div","apes-contact-bulk-form");
      accountDetails.append(
        el("b","","ข้อมูลบัญชีส่วนตัว"),
        el("p","apes-contact-note","แก้ไขวันเกิด อาชีพ และที่อยู่ได้ที่นี่ วันเกิดและที่อยู่จะเก็บเป็นข้อมูลส่วนตัว")
      );

      const birthdayRow = el("div","apes-contact-edit-row");
      const birthdayLabel = el("label","","วันเกิด");
      const birthdayInput = el("input","");
      birthdayInput.type = "date";
      birthdayInput.name = "birth_date";
      birthdayInput.min = "1900-01-01";
      const now = new Date();
      const today = [now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
      birthdayInput.max = today;
      birthdayInput.required = true;
      birthdayInput.value = privateDetailsResult.data?.birth_date || "";
      birthdayLabel.append(birthdayInput);
      birthdayRow.append(birthdayLabel);

      const career = window.apesCareerDefinitions || {};
      const occupationRow = el("div","apes-contact-edit-row");
      const occupationLabel = el("label","","อาชีพ (ไม่บังคับ)");
      const occupationSelect = el("select","apes-privacy-select");
      occupationSelect.name = "occupation_key";
      const noOccupation = el("option","","ยังไม่ระบุอาชีพ");
      noOccupation.value = "";
      occupationSelect.append(noOccupation);
      Object.entries(career).forEach(([key,value]) => {
        const option = el("option","",value.label);
        option.value = key;
        occupationSelect.append(option);
      });
      occupationSelect.value = profile.occupation_key || "";
      occupationLabel.append(occupationSelect);
      occupationRow.append(occupationLabel);

      const otherOccupationRow = el("div","apes-contact-edit-row");
      const otherOccupationLabel = el("label","","ระบุอาชีพ");
      const otherOccupationInput = el("input","");
      otherOccupationInput.type = "text";
      otherOccupationInput.name = "occupation_label";
      otherOccupationInput.maxLength = 60;
      otherOccupationInput.placeholder = "กรอกอาชีพของคุณ";
      otherOccupationInput.value = profile.occupation_key === "other" ? (profile.occupation_label || "") : "";
      otherOccupationLabel.append(otherOccupationInput);
      otherOccupationRow.append(otherOccupationLabel);
      otherOccupationRow.hidden = occupationSelect.value !== "other";
      occupationSelect.addEventListener("change",() => {
        otherOccupationRow.hidden = occupationSelect.value !== "other";
        if (occupationSelect.value !== "other") otherOccupationInput.value = "";
      });

      const addressRow = el("div","apes-contact-edit-row");
      const addressLabel = el("label","","ที่อยู่ (ข้อมูลส่วนตัว)");
      const addressInput = el("textarea","");
      addressInput.name = "address";
      addressInput.rows = 3;
      addressInput.maxLength = 500;
      addressInput.placeholder = "กรอกที่อยู่ของคุณ หรือเว้นว่างไว้";
      addressInput.value = privateDetailsResult.data?.address || "";
      addressLabel.append(addressInput);
      addressRow.append(addressLabel);

      const accountSave = el("button","apes-contact-bulk-save","บันทึกข้อมูลบัญชี");
      accountSave.type = "button";
      const accountStatus = el("small","apes-contact-note","อาชีพจะแสดงบนโปรไฟล์ตามข้อมูลที่คุณระบุ ส่วนวันเกิดและที่อยู่เป็นข้อมูลส่วนตัว");
      accountSave.addEventListener("click",async()=>{
        const birthDate = birthdayInput.value;
        const birth = birthDate ? new Date(birthDate + "T00:00:00") : null;
        if (!birthDate || !birth || Number.isNaN(birth.getTime()) ||
            birthDate < "1900-01-01" || birthDate > today ||
            birth.getFullYear() + "-" + String(birth.getMonth()+1).padStart(2,"0") + "-" + String(birth.getDate()).padStart(2,"0") !== birthDate) {
          notify("กรุณาเลือกวันเกิดที่ถูกต้อง ตั้งแต่ปี 1900 และต้องไม่เป็นวันที่ในอนาคต");
          birthdayInput.focus();
          return;
        }
        const occupationKey = occupationSelect.value || null;
        const occupationLabel = !occupationKey ? null
          : occupationKey === "other"
            ? otherOccupationInput.value.replace(/[\u0000-\u001f\u007f]/g,"").trim().replace(/\s+/g," ")
            : career[occupationKey]?.label || null;
        if (occupationKey && !career[occupationKey]) {
          notify("กรุณาเลือกอาชีพจากรายการ");
          occupationSelect.focus();
          return;
        }
        if (occupationKey === "other" && (!occupationLabel || occupationLabel.length > 60)) {
          notify("กรุณาระบุอาชีพไม่เกิน 60 ตัวอักษร");
          otherOccupationInput.focus();
          return;
        }
        const address = addressInput.value.replace(/[\u0000-\u001f\u007f]/g,"").trim();
        if (address.length > 500) {
          notify("ที่อยู่ต้องมีความยาวไม่เกิน 500 ตัวอักษร");
          addressInput.focus();
          return;
        }

        accountSave.disabled = true;
        accountSave.textContent = "กำลังบันทึก...";
        accountStatus.textContent = "";
        try {
          const {error: privateError} = await client.from("member_private_details")
            .upsert({
              user_id: currentUser.id,
              birth_date: birthDate,
              address: address || null,
              updated_at: new Date().toISOString()
            },{onConflict:"user_id"});
          if (privateError) throw privateError;

          const {data: savedProfile,error: profileError} = await client.from("profiles")
            .update({occupation_key:occupationKey,occupation_label:occupationLabel})
            .eq("id",currentUser.id)
            .select("id,occupation_key,occupation_label")
            .single();
          if (profileError) throw profileError;
          if (!savedProfile || savedProfile.id !== currentUser.id) {
            throw new Error("ไม่พบข้อมูลโปรไฟล์ที่บันทึก กรุณาลองอีกครั้ง");
          }

          currentProfile = {...(currentProfile || {}),...savedProfile};
          await window.apesRefreshCareerAvatar?.();
          if (activeProfileId === currentUser.id) {
            await openProfile(currentUser.id,{skipRoute:true});
          }
          notify("บันทึกวันเกิด อาชีพ และที่อยู่เรียบร้อยแล้ว");
        } catch (saveError) {
          accountStatus.textContent = "บันทึกไม่สำเร็จ: " + (saveError.message || "กรุณาลองอีกครั้ง");
          console.error("APES private account details update:",saveError);
        } finally {
          accountSave.disabled = false;
          accountSave.textContent = "บันทึกข้อมูลบัญชี";
        }
      });
      accountDetails.append(birthdayRow,occupationRow,otherOccupationRow,addressRow,accountSave,accountStatus);

      const form = el("div","apes-contact-bulk-form");
      const controls = new Map();
      const emailSearchToggle = el("label","apes-email-search-toggle");
      const emailSearchCheckbox = document.createElement("input");
      emailSearchCheckbox.type = "checkbox";
      emailSearchCheckbox.checked = currentProfile?.allow_email_search === true;
      const emailSearchCopy = el("span","", "อนุญาตให้สมาชิกค้นหาบัญชีของฉันด้วยอีเมล");
      emailSearchCopy.append(el("small","", "เปิดเฉพาะเมื่อยินยอมให้ค้นหาด้วยอีเมลแบบตรงตัวเท่านั้น"));
      emailSearchToggle.append(emailSearchCheckbox,emailSearchCopy);
      form.append(emailSearchToggle);
      contactTypes.forEach(type => {
        const item = byType.get(type.key);
        const row = el("div","apes-contact-edit-row");
        const label = el("label","",type.label);
        const input = el("input","");
        input.type = type.key === "email" ? "email" : type.key === "phone" ? "tel" : "text";
        input.maxLength = 200;
        input.placeholder = type.placeholder + " (เว้นว่าง = ไม่เปิดเผย)";
        input.value = item?.contact_value || "";
        const select = visibilitySelect(item?.visibility || "private");
        select.disabled = !input.value.trim();
        input.addEventListener("input",()=>{select.disabled = !input.value.trim();});
        row.append(label,input,select);
        form.append(row);
        controls.set(type.key,{input,select});
      });
      const note = el("p","apes-contact-note",
        "กรอกเฉพาะช่องทางที่ต้องการให้คนอื่นติดต่อได้ ช่องที่เว้นว่างจะถูกลบออกจากโปรไฟล์ทันที ไม่แสดงแก่ใคร");
      const save = el("button","apes-contact-bulk-save","บันทึกข้อมูลติดต่อทั้งหมด");
      save.type = "button";
      save.addEventListener("click",async()=>{
        const contactsToSave = [];
        for (const type of contactTypes) {
          const control = controls.get(type.key);
          let value = control.input.value.trim();
          if (type.key === "phone" && value) {
            value = value.replace(/[\s()-]/g,"");
            if (!/^\+?\d{8,15}$/.test(value)) {
              notify("กรุณาตรวจสอบรูปแบบเบอร์โทรศัพท์");
              control.input.focus();
              return;
            }
          }
          if (type.key === "email" && value && !control.input.checkValidity()) {
            notify("กรุณาตรวจสอบรูปแบบอีเมล");
            control.input.focus();
            return;
          }
          if (type.key === "website" && value) {
            try {
              const url = new URL(value);
              if (!["http:","https:"].includes(url.protocol)) throw new Error("invalid protocol");
            } catch (_) {
              notify("กรุณากรอกเว็บไซต์ที่ขึ้นต้นด้วย http:// หรือ https://");
              control.input.focus();
              return;
            }
          }
          contactsToSave.push({
            contact_type:type.key,
            contact_value:value,
            visibility:control.select.value
          });
        }
        save.disabled = true;
        save.textContent = "กำลังบันทึก...";
        try {
          const {data,error} = await client.rpc("save_my_profile_contacts_and_search",{
            p_contacts:contactsToSave,
            p_allow_email_search:emailSearchCheckbox.checked
          });
          if (error) throw error;
          currentProfile = { ...(currentProfile || {}), allow_email_search: emailSearchCheckbox.checked };
          await refreshOwnContacts();
          panel.hidden = true;
          notify("บันทึกข้อมูลติดต่อเรียบร้อยแล้ว");
        } catch (error) {
          notify("บันทึกไม่สำเร็จ: " + (error.message || "เกิดข้อผิดพลาด"));
        } finally {
          save.disabled = false;
          save.textContent = "บันทึกข้อมูลติดต่อทั้งหมด";
        }
      });
      panel.replaceChildren();
      panel.append(accountDetails,form,note,save);
    } catch (error) {
      panel.replaceChildren(el("p","apes-contact-empty","โหลดข้อมูลติดต่อไม่สำเร็จ: "+(error.message||"เกิดข้อผิดพลาด")));
    }
  }
  async function refreshOwnContacts() {
    try {
      const [contacts, counts, requestCount] = await Promise.all([
        getContacts(currentUser.id),getCounts(currentUser.id),getIncomingRequestCount(currentUser.id)
      ]);
      contactDisplay($("profileContactsPreview"),contacts,true);
      $("profileFriendRequestCount").textContent = requestCount.toLocaleString("th-TH");
      const profileFriends = $("profileFriendCount");
      const profileFollowers = $("profileFollowerCount");
      if (profileFriends) profileFriends.textContent = counts.friends.toLocaleString("th-TH");
      if (profileFollowers) profileFollowers.textContent = counts.followers.toLocaleString("th-TH");
      const topFriends = $("topFriendCount");
      const topFollowers = $("topFollowerCount");
      if (topFriends) topFriends.textContent = counts.friends.toLocaleString("th-TH");
      if (topFollowers) topFollowers.textContent = counts.followers.toLocaleString("th-TH");
    } catch (error) { console.warn("APES own contacts refresh:",error); }
  }
  async function searchMembers() {
    const input = $("profileMemberSearch");
    const results = $("profileSearchResults");
    const rawTerm = (input?.value || "").trim().slice(0,254);
    if (!rawTerm) { results.replaceChildren(); return; }
    if (!currentUser?.id) {
      results.replaceChildren(el("p","apes-contact-empty","กรุณาเข้าสู่ระบบก่อนค้นหาสมาชิก"));
      return;
    }

    const emailSearch = rawTerm.includes("@");
    results.replaceChildren(el("p","apes-loading",emailSearch ? "กำลังตรวจสอบอีเมล..." : "กำลังค้นหาสมาชิก..."));

    let matches = [];
    try {
      if (emailSearch) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawTerm)) {
          results.replaceChildren(el("p","apes-contact-empty","รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง"));
          return;
        }
        const { data, error } = await client.rpc("apes_search_member_by_email", {
          p_email: rawTerm.toLowerCase()
        });
        if (error) {
          const rateLimited = String(error.message || "").includes("search_rate_limit_exceeded");
          results.replaceChildren(el("p","apes-contact-empty",
            rateLimited ? "ค้นหาด้วยอีเมลได้ไม่เกิน 20 ครั้งต่อชั่วโมง กรุณาลองใหม่ภายหลัง" :
              "ค้นหาอีเมลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
          return;
        }
        matches = data || [];
      } else {
        const nameTerm = rawTerm.replace(/[%*_,()]/g," ").trim().slice(0,60);
        if (!nameTerm) { results.replaceChildren(); return; }
        const { data, error } = await client.from("profiles")
          .select("id,display_name,avatar_url,username,occupation_key,occupation_label")
          .or("display_name.ilike.%" + nameTerm + "%,username.ilike.%" + nameTerm + "%")
          .limit(12);
        if (error) throw error;
        matches = data || [];
      }
    } catch (error) {
      console.error("APES member search:", error);
      results.replaceChildren(el("p","apes-contact-empty","ค้นหาสมาชิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
      return;
    }

    results.replaceChildren();
    matches = matches.filter(member => member.id !== currentUser.id);
    if (!matches.length) {
      results.append(el("p","apes-contact-empty",
        emailSearch ? "ไม่พบสมาชิกที่เปิดอนุญาตให้ค้นหาด้วยอีเมลนี้" : "ไม่พบสมาชิกที่ตรงกับคำค้น"));
      return;
    }

    const searchInsignias = window.apesInsignia
      ? await window.apesInsignia.loadForUsers(client, matches.map(member => member.id))
      : { web: new Map(), promo: new Set(), zodiac: new Map() };
    matches.forEach(member => {
      const row = el("button","apes-search-member");
      row.type = "button";
      row.dataset.userId = member.id;
      row.setAttribute("aria-label","เปิดโปรไฟล์ " + (member.display_name || "สมาชิก APES"));
      const memberAvatar = avatar(member.avatar_url,member.display_name);
      window.apesDecorateCareerAvatar?.(memberAvatar,member);
      const isWardrobeOwner = Boolean(window.apesIsOwnerIdentity?.(member.id) || window.apesCrownWardrobe?.isOwner?.(member.id));
      window.apesDecorateOwnerAvatar?.(memberAvatar, member.id, member);
      const webRole = searchInsignias.web.get(member.id);
      if (webRole && !isWardrobeOwner) window.apesInsignia?.decorateAvatar(memberAvatar, webRole, { ...member, vip: searchInsignias.vip?.has(member.id) });
      else if (searchInsignias.promo?.has(member.id) && !isWardrobeOwner) window.apesInsignia?.decoratePromoAvatar(memberAvatar,member);
      const birthdayKey = searchInsignias.westernZodiac?.get(member.id) || searchInsignias.zodiac?.get(member.id);
       if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(memberAvatar, birthdayKey, member);
      const info = el("span","apes-search-member-info");
      info.append(
        el("strong","",member.display_name || "สมาชิก APES"),
        el("small","",member.username ? "@" + member.username : "เปิดโปรไฟล์เพื่อเพิ่มเพื่อน")
      );
      row.append(memberAvatar,info,el("span","apes-search-member-action","ดูโปรไฟล์ ›"));
      row.addEventListener("click",() => openProfile(member.id));
      results.append(row);
    });
  }
  function ensureDisplayNameDialog() {
    let layer = $("apesDisplayNameLayer");
    if (layer) return layer;
    layer = el("div", "apes-display-name-layer");
    layer.id = "apesDisplayNameLayer";
    layer.hidden = true;
    layer.innerHTML = '<section class="apes-display-name-dialog" role="dialog" aria-modal="true" aria-labelledby="apesDisplayNameTitle"><button type="button" class="apes-display-name-close" aria-label="ปิด">×</button><span class="apes-display-name-kicker">APES PROFILE</span><h2 id="apesDisplayNameTitle">เปลี่ยนชื่อโปรไฟล์</h2><p>ชื่อใหม่นี้จะแสดงบนโปรไฟล์ โพสต์ และความคิดเห็นของคุณ</p><form id="apesDisplayNameForm"><label for="apesDisplayNameInput">ชื่อที่ต้องการแสดง</label><input id="apesDisplayNameInput" name="display_name" type="text" minlength="2" maxlength="32" autocomplete="nickname" required placeholder="กรอกชื่อโปรไฟล์ใหม่"><small>ความยาว 2–32 ตัวอักษร</small><small id="apesDisplayNameCooldown" class="apes-display-name-cooldown"></small><div class="apes-display-name-error" id="apesDisplayNameError" role="alert"></div><div class="apes-display-name-actions"><button type="button" class="apes-display-name-cancel">ยกเลิก</button><button type="submit" class="apes-display-name-save">บันทึกชื่อ</button></div></form></section>';
    document.body.append(layer);
    const close = () => { layer.hidden = true; };
    layer.querySelector(".apes-display-name-close").addEventListener("click", close);
    layer.querySelector(".apes-display-name-cancel").addEventListener("click", close);
    layer.addEventListener("click", event => { if (event.target === layer) close(); });
    layer.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
    const form = layer.querySelector("#apesDisplayNameForm");
    const input = layer.querySelector("#apesDisplayNameInput");
    const errorNode = layer.querySelector("#apesDisplayNameError");
    const cooldownNode = layer.querySelector("#apesDisplayNameCooldown");
    const save = layer.querySelector(".apes-display-name-save");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const displayName = input.value.trim().replace(/\\s+/g, " ");
      if (displayName.length < 2 || displayName.length > 32) {
        errorNode.textContent = "กรุณากรอกชื่อ 2–32 ตัวอักษร";
        input.focus();
        return;
      }
      if (!currentUser?.id) { errorNode.textContent = "กรุณาเข้าสู่ระบบอีกครั้ง"; return; }
      save.disabled = true;
      save.textContent = "กำลังบันทึก…";
      errorNode.textContent = "";
      try {
        const { data, error } = await client.from("profiles")
          .update({ display_name: displayName })
          .eq("id", currentUser.id)
          .select("id,display_name,display_name_changed_at")
          .single();
        if (error) throw error;
        currentProfile = { ...(currentProfile || {}), display_name: data.display_name, display_name_changed_at: data.display_name_changed_at };
        const nameNodes = ["leftName", "topName"];
        nameNodes.forEach(id => { const node = $(id); if (node) node.textContent = data.display_name; });
        const ownAvatar = $("profileAvatar");
        if (ownAvatar && !ownAvatar.querySelector("img")) ownAvatar.textContent = initials(data.display_name);
        notify("เปลี่ยนชื่อโปรไฟล์เรียบร้อยแล้ว");
        layer.hidden = true;
      } catch (saveError) {
        console.error("APES display name update:", saveError);
        errorNode.textContent = "บันทึกไม่สำเร็จ: " + (saveError.message || "กรุณาลองอีกครั้ง");
      } finally {
        save.disabled = false;
        save.textContent = "บันทึกชื่อ";
      }
    });
    return layer;
  }
  function openDisplayNameDialog() {
    const layer = ensureDisplayNameDialog();
    const input = layer.querySelector("#apesDisplayNameInput");
    const errorNode = layer.querySelector("#apesDisplayNameError");
    input.value = currentProfile?.display_name || "";
    errorNode.textContent = "";
    const changedAt = currentProfile?.display_name_changed_at ? new Date(currentProfile.display_name_changed_at) : null;
    const nextAllowed = changedAt ? new Date(changedAt.getTime() + 30 * 24 * 60 * 60 * 1000) : null;
    const isOwner = currentUser?.id === "619d5c69-c170-485b-917e-3fbdab96db39";
    const locked = Boolean(nextAllowed && Date.now() < nextAllowed.getTime() && !isOwner);
    const dateText = nextAllowed ? nextAllowed.toLocaleString("th-TH", { dateStyle:"long", timeStyle:"short" }) : "";
    layer.querySelector("#apesDisplayNameCooldown").textContent = isOwner
      ? "บัญชีเจ้าของเว็บไซต์สามารถแก้ไขชื่อได้โดยไม่ติดระยะเวลา"
      : locked ? "เปลี่ยนชื่อได้อีกครั้งวันที่ " + dateText + " (จำกัด 1 ครั้งทุก 30 วัน)"
      : changedAt ? "เปลี่ยนชื่อได้แล้ว รอบถัดไปจะเว้นระยะ 30 วัน" : "การเปลี่ยนชื่อครั้งแรกไม่มีข้อจำกัด หลังจากนี้เปลี่ยนได้ 1 ครั้งทุก 30 วัน";
    layer.querySelector(".apes-display-name-save").disabled = locked;
    layer.hidden = false;
    input.focus();
    input.select();
  }

  async function init() {
    ensureLayers();
    const user = typeof window.apesGetVerifiedUser === "function"
      ? await window.apesGetVerifiedUser()
      : (await client.auth.getUser()).data?.user;
    if (!user) return;
    currentUser = user;
    try {
      await requireBirthDate(currentUser.id);
    } catch (birthError) {
      console.error("APES required birth date:", birthError);
      notify(birthError.message || "ไม่สามารถตรวจสอบวันเกิดได้ กรุณารีเฟรชหน้า");
      return;
    }
    let profile;
    try { profile = await getProfile(currentUser.id); } catch (err) { console.warn(err); }
    const name = profile?.display_name || currentUser.user_metadata?.display_name ||
      currentUser.user_metadata?.full_name || currentUser.email?.split("@")[0] || "สมาชิก APES";
    const avatarUrl = profile?.avatar_url || currentUser.user_metadata?.avatar_url || "";
    const coverUrl = profile?.cover_url || currentUser.user_metadata?.cover_url || "";
    currentProfile = { id:currentUser.id,display_name:name,avatar_url:avatarUrl,cover_url:coverUrl,display_name_changed_at:profile?.display_name_changed_at || null,occupation_key:profile?.occupation_key || null,occupation_label:profile?.occupation_label || null,allow_email_search:profile?.allow_email_search === true };
    if (profile && (profile.avatar_url !== avatarUrl || profile.cover_url !== coverUrl)) {
      const { error:updateError } = await client.from("profiles")
        .update({avatar_url:avatarUrl || null,cover_url:coverUrl || null}).eq("id",currentUser.id);
      if (updateError) console.warn("APES profile image sync:",updateError);
    }
    const avatarNode = $("profileAvatar");
    const coverNode = $("profileCover");
    avatarNode.title = "คลิกเพื่อดูโปรไฟล์และรูปภาพ";
    avatarNode.setAttribute("role","button"); avatarNode.tabIndex = 0;
    coverNode.title = "คลิกเพื่อดูภาพหน้าปกและโปรไฟล์";
    coverNode.setAttribute("role","button"); coverNode.tabIndex = 0;
    const openOwn = () => openProfile(currentUser.id);
    avatarNode.addEventListener("click",openOwn);
    coverNode.addEventListener("click",event => {
      if (event.target.closest("label,input,button")) return;
      openOwn();
    });
    avatarNode.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openOwn();}});
    coverNode.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openOwn();}});
    $("topFriendsButton")?.addEventListener("click",()=>openMemberList(currentUser.id,"friends"));
    $("topFollowersButton")?.addEventListener("click",()=>openMemberList(currentUser.id,"followers"));
    $("profileFriendRequestsButton")?.addEventListener("click",()=>openMemberList(currentUser.id,"requests"));
    $("editDisplayNameButton")?.addEventListener("click", openDisplayNameDialog);
    $("editProfileContactsButton")?.addEventListener("click",async ()=>{
      const panel=$("profileContactEditor");
      panel.hidden=!panel.hidden;
      if(!panel.hidden) await renderContactSettings();
    });
    $("profileMemberSearchButton")?.addEventListener("click",searchMembers);
    $("profileMemberSearch")?.addEventListener("keydown",event=>{if(event.key==="Enter"){event.preventDefault();searchMembers();}});
    await refreshOwnContacts();
    const routeProfileId = readProfileRouteId();
    if (routeProfileId) {
      const state = history.state && typeof history.state === "object" ? history.state : {};
      const url = new URL(window.location.href);
      url.searchParams.set(PROFILE_ROUTE_PARAM, routeProfileId);
      history.replaceState({
        ...state,
        apesProfileRoute: true,
        apesProfileId: routeProfileId,
        apesProfilePushed: state.apesProfileRoute ? Boolean(state.apesProfilePushed) : false
      }, "", url.href);
      storeProfileRoute(routeProfileId);
      await openProfile(routeProfileId, { skipRoute: true });
    }
  }
  window.addEventListener("popstate", event => {
    const routeProfileId = readProfileRouteId({ includeSession: false });
    if (routeProfileId) {
      const state = event.state && typeof event.state === "object" ? event.state : {};
      if (!state.apesProfileRoute) {
        history.replaceState({
          ...state,
          apesProfileRoute: true,
          apesProfileId: routeProfileId,
          apesProfilePushed: false
        }, "", window.location.href);
      }
      storeProfileRoute(routeProfileId);
      openProfile(routeProfileId, { skipRoute: true });
      return;
    }
    removeStoredProfileRoute();
    hideProfileLayer({ fromHistory: true });
    if (listLayer) listLayer.hidden = true;
  });
  window.apesOpenMemberProfile = userId => {
    if (userId) openProfile(userId);
  };
  document.addEventListener("click", event => {
    const link = event.target.closest("[data-apes-profile-id]");
    if (link?.dataset.apesProfileId) {
      event.preventDefault();
      openProfile(link.dataset.apesProfileId);
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const link = event.target.closest("[data-apes-profile-id][role='button']");
    if (!link?.dataset.apesProfileId) return;
    event.preventDefault();
    openProfile(link.dataset.apesProfileId);
  });
  init().catch(error=>{console.error("APES profile initialization:",error);notify("เปิดระบบโปรไฟล์ไม่สำเร็จ: "+error.message);});
})();