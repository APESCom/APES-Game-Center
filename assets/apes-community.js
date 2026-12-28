(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const client = window.apesSupabaseClient || window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, experimental: { recoveryCodes: true } }
  });
  const $ = id => document.getElementById(id);
  const list = $("communityGroupList");
  const detail = $("communityGroupDetail");
  let user = null;
  let activeGroupId = null;
  let loadSequence = 0;
  const groupSyncChannel = typeof BroadcastChannel === "function"
    ? new BroadcastChannel("apes-community-group-sync")
    : null;
  function broadcastGroupPostDeleted(groupId) {
    const update = { type: "post-deleted", groupId, nonce: Date.now() + "-" + Math.random() };
    if (groupSyncChannel) groupSyncChannel.postMessage(update);
    else {
      try { localStorage.setItem("apes-community-group-sync", JSON.stringify(update)); } catch (_) {}
    }
  }
  async function refreshGroupAfterDeniedWrite(error) {
    if (error?.code !== "42501" || !activeGroupId) return false;
    const groupId = activeGroupId;
    try {
      await loadGroup(groupId);
    } catch (refreshError) {
      console.error("APES group refresh after denied write failed:", refreshError);
      if (activeGroupId === groupId) {
        notify("ระบบปฏิเสธการบันทึกและโหลดกลุ่มใหม่ไม่สำเร็จ กรุณารีเฟรชหน้า");
      }
      return true;
    }
    if (activeGroupId === groupId) {
      notify("โพสต์ถูกลบหรือสิทธิ์สมาชิกเปลี่ยนแปลง ระบบอัปเดตข้อมูลกลุ่มแล้ว");
    }
    return true;
  }
  groupSyncChannel?.addEventListener("message", event => {
    const update = event.data;
    if (update?.type === "post-deleted" && update.groupId === activeGroupId) loadGroup(activeGroupId);
  });
  window.addEventListener("storage", event => {
    if (event.key !== "apes-community-group-sync" || !event.newValue) return;
    try {
      const update = JSON.parse(event.newValue);
      if (update?.type === "post-deleted" && update.groupId === activeGroupId) loadGroup(activeGroupId);
    } catch (_) {}
  });
  let profileName = "สมาชิก APES";
  const GROUP_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
  const TAKA_KLA_GROUP_ID = "7e3a9065-123d-446f-a35d-df27d6c7e237";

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

  const GROUP_VIDEO_MIME_TYPES = ["video/mp4", "video/webm"];
  const MAX_GROUP_POST_ATTACHMENTS = 5;
  const MAX_GROUP_POST_VIDEO_BYTES = 50 * 1024 * 1024;
  const MAX_GROUP_POST_VIDEO_SECONDS = 60;

  const el = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const actionButton = (label, action, className) => {
    const node = el("button", className || "community-action-button", label);
    node.type = "button";
    node.dataset.action = action;
    return node;
  };
  const notify = message => {
    const toast = $("toast");
    if (toast) {
      toast.textContent = message;
      toast.classList.add("show");
      clearTimeout(notify.timer);
      notify.timer = setTimeout(() => toast.classList.remove("show"), 3200);
    } else {
      window.alert(message);
    }
  };
  const initials = value => String(value || "AP").trim().split(/\s+/).slice(0, 2)
    .map(part => Array.from(part)[0] || "").join("").toUpperCase() || "AP";
  const profileLabel = (id, profiles) => profiles.get(id) || (id === user?.id ? profileName : "สมาชิก APES");
  const shortDate = value => {
    try { return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)); }
    catch (_) { return ""; }
  };
  const clampCoverPosition = value => Math.min(100, Math.max(0, Math.round(Number(value))));
  const getVideoDurationSeconds = file => new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    const finish = duration => {
      URL.revokeObjectURL(url);
      video.onloadedmetadata = null;
      video.onerror = null;
      resolve(Number.isFinite(duration) ? duration : null);
    };
    video.onloadedmetadata = () => finish(video.duration);
    video.onerror = () => finish(null);
    video.src = url;
  });
  const roleLabel = role => role === "owner" ? "เจ้าของกลุ่ม" : role === "moderator" ? "ผู้ดูแล" : "สมาชิก";
  const REACTION_TYPES = [
    { value: "like", label: "ถูกใจ", emoji: "👍" },
    { value: "love", label: "รัก", emoji: "❤️" },
    { value: "care", label: "เป็นห่วง", emoji: "🤗" },
    { value: "haha", label: "หัวเราะ", emoji: "😂" },
    { value: "angry", label: "โกรธ", emoji: "😡" },
    { value: "sad", label: "เศร้า", emoji: "😢" }
  ];
  const COMMENT_REACTION_TYPES = REACTION_TYPES.concat([
    { value: "wow", label: "ว้าว", emoji: "😮" }
  ]);
  const STICKER_TYPES = [
    { value: "heart-eyes", label: "รักเลย", emoji: "😍" },
    { value: "laugh", label: "ขำมาก", emoji: "🤣" },
    { value: "thank-you", label: "ขอบคุณ", emoji: "🙏" },
    { value: "congrats", label: "ยินดีด้วย", emoji: "🎉" },
    { value: "fire", label: "สุดยอด", emoji: "🔥" },
    { value: "fighting", label: "สู้ ๆ", emoji: "💪" },
    { value: "okay", label: "โอเค", emoji: "👌" },
    { value: "hug", label: "กอดนะ", emoji: "🤗" },
    { value: "cry", label: "ฮือ ๆ", emoji: "😭" },
    { value: "cool", label: "เจ๋งมาก", emoji: "😎" },
    { value: "sleep", label: "ฝันดี", emoji: "😴" },
    { value: "monkey", label: "ลิง APES", emoji: "🐵" }
  ];
  const stickerBody = value => "[[APES_STICKER:" + value + "]]";
  const stickerFromBody = body => {
    const momoSticker = window.apesStickers?.parse(body);
    if (momoSticker) return momoSticker;
    const match = String(body || "").match(/^\[\[APES_STICKER:([a-z0-9-]+)\]\]$/);
    return match ? STICKER_TYPES.find(item => item.value === match[1]) || null : null;
  };
  const createStickerComposer = (onChoose, client = window.apesSupabaseClient) => {
    if (window.apesStickers) {
      return window.apesStickers.createPicker({ onChoose, client, buttonLabel: "🎨 สติ๊กเกอร์" });
    }
    const wrap = el("div", "community-sticker-composer");
    const toggle = actionButton("🎨 สติ๊กเกอร์", "open-stickers", "community-sticker-toggle");
    toggle.setAttribute("aria-label", "เลือกสติ๊กเกอร์");
    const picker = el("div", "community-sticker-picker");
    picker.hidden = true;
    let selectedValue = null, sending = false;
    const hint = el("small", "community-sticker-selection-hint", "แตะสติ๊กเกอร์เพื่อเลือก · แตะรูปเดิมซ้ำเพื่อส่ง");
    picker.append(hint);
    STICKER_TYPES.forEach(sticker => {
      const option = actionButton("", "select-sticker", "community-sticker-option");
      option.append(
        el("span", "community-sticker-option-art", sticker.emoji),
        el("small", "", sticker.label)
      );
      option.addEventListener("click", async () => {
        if (sending) return;
        if (selectedValue === sticker.value) {
          sending = true;
          option.disabled = true;
          try {
            const result = await onChoose(sticker);
            if (result !== false) picker.hidden = true;
            else hint.textContent = "ส่งไม่สำเร็จ · แตะรูปเดิมซ้ำเพื่อลองอีกครั้ง";
          } catch (error) {
            console.error("Legacy APES sticker comment send failed:", error);
            hint.textContent = "ส่งไม่สำเร็จ · แตะรูปเดิมซ้ำเพื่อลองอีกครั้ง";
          } finally {
            sending = false;
            option.disabled = false;
          }
          return;
        }
        selectedValue = sticker.value;
        picker.querySelectorAll(".is-selected").forEach(node => node.classList.remove("is-selected"));
        option.classList.add("is-selected");
        hint.textContent = "เลือกแล้ว: " + sticker.label + " · แตะรูปเดิมซ้ำเพื่อส่ง";
      });
      picker.append(option);
    });
    toggle.addEventListener("click", () => {
      picker.hidden = !picker.hidden;
      if (!picker.hidden) {
        selectedValue = null;
        picker.querySelectorAll(".is-selected").forEach(node => node.classList.remove("is-selected"));
        hint.textContent = "แตะสติ๊กเกอร์เพื่อเลือก · แตะรูปเดิมซ้ำเพื่อส่ง";
      }
    });
    wrap.append(toggle, picker);
    return wrap;
  };
  const REPORT_REASONS = [
    ["spam", "สแปม / โฆษณารบกวน"],
    ["abusive_language", "คำหยาบคาย / ไม่สุภาพ"],
    ["harassment", "คุกคาม / กลั่นแกล้ง"],
    ["hate_speech", "ถ้อยคำเกลียดชัง"],
    ["sexual_content", "เนื้อหาทางเพศไม่เหมาะสม"],
    ["violence", "ความรุนแรง"],
    ["bullying", "รังแก / ประจานบุคคล"],
    ["misinformation", "ข้อมูลหลอกลวง"],
    ["other", "อื่น ๆ"]
  ];
  const isManager = (group, membership) => Boolean(user && (group.created_by === user.id || ["owner", "moderator"].includes(membership?.role)));
  const setDirectoryVisible = visible => {
    const view = $("view-groups");
    if (!view || !detail) return;
    view.querySelectorAll(".view-heading, .community-action-bar, #createGroupForm, #communityGroupList")
      .forEach(node => node.hidden = !visible);
    detail.hidden = visible;
  };
  const setActiveTab = () => {
    const tab = document.querySelector('.section-tab[data-view="groups"]');
    if (tab && !tab.classList.contains("active")) tab.click();
  };

  function decorateGroupCards() {
    if (!list) return;
    list.querySelectorAll(".community-card").forEach(card => {
      const id = card.dataset.groupId;
      const actions = card.querySelector(".community-card-actions");
      if (!id || !actions || actions.dataset.apesEnhanced === "true") return;
      actions.dataset.apesEnhanced = "true";
      const open = actionButton("เปิดกลุ่ม", "open", "community-open-button");
      open.dataset.groupId = id;
      actions.replaceChildren(open);
    });
  }

  async function openGroup(groupId, updateHash) {
    if (!groupId || !detail) return;
    activeGroupId = groupId;
    setActiveTab();
    setDirectoryVisible(false);
    if (updateHash !== false) {
      history.replaceState(null, "", window.location.pathname + window.location.search + "#group=" + encodeURIComponent(groupId));
    }
    await loadGroup(groupId);
  }

  window.apesOpenCommunityGroup = groupId => openGroup(groupId, true);

  function openGroupFromDirectory(groupId) {
    openGroup(groupId, true);
  }

  function positionSpecialAnnouncementWindow() {
    const announcement = detail?.querySelector(".apes-announcement-window");
    const mainColumn = document.querySelector(".main-column");
    if (!announcement || !mainColumn || !detail.classList.contains("community-special-group-active")) return;
    const bounds = mainColumn.getBoundingClientRect();
    const panelWidth = Math.min(620, Math.max(280, bounds.width - 28));
    const left = Math.max(8, Math.min(bounds.left + (bounds.width - panelWidth) / 2, window.innerWidth - panelWidth - 8));
    announcement.style.left = left + "px";
    announcement.style.top = Math.max(78, bounds.top + 10) + "px";
    announcement.style.width = panelWidth + "px";
    announcement.style.right = "auto";
    announcement.style.bottom = "auto";
  }

  window.addEventListener("scroll", positionSpecialAnnouncementWindow, true);
  window.addEventListener("resize", positionSpecialAnnouncementWindow);

  function closeGroup() {
    activeGroupId = null;
    detail?.classList.remove("community-special-group-active");
    loadSequence++;
    if (location.hash.startsWith("#group=")) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setDirectoryVisible(true);
  }

  async function loadGroup(groupId) {
    const requestId = ++loadSequence;
    detail.replaceChildren(el("p", "community-loading", "กำลังเปิดกลุ่ม..."));
    const groupResponse = await client.from("community_groups")
      .select("id,name,description,category,created_by,member_count,privacy,visibility,require_post_approval,allow_member_posts,created_at,cover_image_path,avatar_image_path,cover_image_position_x,cover_image_position_y")
      .eq("id", groupId).maybeSingle();
    if (requestId !== loadSequence) return;
    if (groupResponse.error || !groupResponse.data) {
      renderUnavailable(groupResponse.error ? "เปิดกลุ่มไม่สำเร็จ: " + groupResponse.error.message : "ไม่พบกลุ่มนี้ หรือกลุ่มถูกซ่อนไว้สำหรับสมาชิกเท่านั้น");
      return;
    }
    const group = groupResponse.data;
    let membership = null, joinRequest = null;
    const [memberResponse, requestResponse, specialTemplateResponse] = await Promise.all([
      user?.id
        ? client.from("community_group_members").select("group_id,user_id,role,joined_at")
            .eq("group_id", groupId).eq("user_id", user.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      user?.id
        ? client.from("community_group_join_requests").select("status,created_at")
            .eq("group_id", groupId).eq("user_id", user.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      client.from("apes_special_group_templates").select("group_id,template_key")
        .eq("group_id", groupId).maybeSingle()
    ]);
    membership = memberResponse.data || null;
    joinRequest = requestResponse.data || null;
    if (requestId !== loadSequence) return;
    const manager = isManager(group, membership);
    const isMember = Boolean(membership);
    const specialGroup = !specialTemplateResponse.error && specialTemplateResponse.data?.template_key === "village_leadership";
    const canViewGroupAssets = group.privacy === "public" && group.visibility === "visible" ||
      Boolean(membership) || group.created_by === user?.id;
    const groupAssetPaths = canViewGroupAssets
      ? [group.cover_image_path, group.avatar_image_path].filter(Boolean)
      : [];
    const [assetResponse, specialRoleResponse] = await Promise.all([
      groupAssetPaths.length
        ? client.storage.from("apes-group-assets").createSignedUrls(groupAssetPaths, 3600)
        : Promise.resolve({ data: [], error: null }),
      client.from("apes_special_group_roles").select("user_id,crown_tier,position_title,badge_key,appointed_by,created_at").eq("group_id", groupId)
    ]);
    if (assetResponse.error) console.warn("Could not sign APES group images:", assetResponse.error);
    else {
      const urls = new Map((assetResponse.data || []).map(item => [item.path, item.signedUrl]));
      group.cover_image_url = urls.get(group.cover_image_path) || "";
      group.avatar_image_url = urls.get(group.avatar_image_path) || "";
    }
    if (requestId !== loadSequence) return;
    const specialRoles = specialRoleResponse.data || [];
    const mySpecialRole = specialRoles.find(row => row.user_id === user?.id) || null;
    const specialManager = Boolean(user && (group.created_by === user.id ||
      mySpecialRole?.crown_tier === "silver" || membership?.role === "moderator"));
    const canManageVillageRegistry = Boolean(group.id === TAKA_KLA_GROUP_ID && user &&
      (group.created_by === user.id || ["gold","silver","red"].includes(mySpecialRole?.crown_tier) ||
        membership?.role === "moderator"));
    const roleAuditPromise = specialManager
      ? client.from("apes_special_group_role_audit")
          .select("target_user_id,action,crown_tier,position_title,actor_id,occurred_at")
          .eq("group_id", groupId).order("occurred_at", { ascending: false }).limit(30)
      : Promise.resolve({ data: [], error: null });
    const canPublishSpecialAnnouncement = Boolean(specialGroup && user &&
      (group.created_by === user.id || ["silver","red"].includes(mySpecialRole?.crown_tier)) &&
      (!group.require_post_approval || manager));
    let posts = [], comments = [], reactions = [], commentReactions = [], members = [], pendingRequests = [], registryRows = [], villageResidents = [], villageResidentsLoadError = false, profiles = new Map(), postMedia = new Map(), announcements = [];
    let postQuery = client.from("community_group_posts")
      .select("id,group_id,author_id,body,status,scheduled_at,is_pinned,created_at,updated_at")
      .eq("group_id", groupId);
    if (groupId !== TAKA_KLA_GROUP_ID) postQuery = postQuery.order("is_pinned", { ascending: false });
    const [postResponse, announcementResponse, roleAuditResponse] = await Promise.all([
      postQuery.order("created_at", { ascending: false }).limit(60),
      specialGroup
        ? client.from("apes_special_group_announcements").select("post_id,position_title,announced_by,created_at")
            .eq("group_id", groupId).order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      roleAuditPromise
    ]);
    if (postResponse.error) console.warn("APES group posts:", postResponse.error);
    else posts = postResponse.data || [];
    if (requestId !== loadSequence) return;
    if (specialGroup) {
      if (announcementResponse.error) console.warn("APES special group announcements:", announcementResponse.error);
      else {
        announcements = announcementResponse.data || [];
        const missingAnnouncementIds = announcements.map(row => row.post_id).filter(id => !posts.some(post => post.id === id));
        if (missingAnnouncementIds.length) {
          const olderPostsResponse = await client.from("community_group_posts")
            .select("id,group_id,author_id,body,status,scheduled_at,is_pinned,created_at,updated_at")
            .in("id", missingAnnouncementIds);
          if (!olderPostsResponse.error) posts = posts.concat(olderPostsResponse.data || []);
          else console.warn("APES older announcement posts:", olderPostsResponse.error);
        }
      }
    }
    const roleAudit = roleAuditResponse.data || [];
    const publishedIds = posts.filter(post => post.status === "published").map(post => post.id);
    const tasks = [];
    if (isMember || group.created_by === user?.id) {
      tasks.push(client.from("community_group_members").select("group_id,user_id,role,joined_at")
        .eq("group_id", groupId).order("joined_at", { ascending: true }).then(r => { members = r.data || []; }));
    }
    if (manager) {
      tasks.push(client.from("community_group_join_requests").select("group_id,user_id,status,created_at")
        .eq("group_id", groupId).eq("status", "pending").order("created_at", { ascending: true })
        .then(r => { pendingRequests = r.data || []; }));
    }
    if (specialManager && groupId !== TAKA_KLA_GROUP_ID) {
      tasks.push(client.from("apes_group_member_registry")
        .select("id,group_id,user_id,member_no,status,first_joined_at,last_joined_at,left_at")
        .eq("group_id", groupId).order("member_no", { ascending: true })
        .then(r => {
          if (r.error) console.warn("APES group member registry:", r.error);
          else registryRows = r.data || [];
        }));
    }
    if (canManageVillageRegistry) {
      tasks.push(client.from("apes_village_residents")
        .select("id,group_id,full_name,phone_number,house_number,created_at,updated_at")
        .eq("group_id", groupId).order("house_number", { ascending: true })
        .order("full_name", { ascending: true })
        .then(r => {
          if (r.error) {
            console.warn("APES village resident registry:", r.error);
            villageResidentsLoadError = true;
          } else {
            villageResidents = r.data || [];
          }
        })
        .catch(error => {
          console.warn("APES village resident registry request failed:", error);
          villageResidentsLoadError = true;
        }));
    }
    if (publishedIds.length) {
      tasks.push(client.from("community_group_post_comments")
        .select("id,post_id,parent_id,author_id,body,created_at")
        .in("post_id", publishedIds).order("created_at", { ascending: true })
        .then(r => { comments = r.data || []; }));
      tasks.push(client.from("community_group_post_reactions")
        .select("post_id,user_id,reaction").in("post_id", publishedIds)
        .then(r => { reactions = r.data || []; }));
    }
    await Promise.all(tasks);
    if (requestId !== loadSequence) return;
    if (requestId !== loadSequence) return;

    // Resolve the visible people, reactions, post media, and insignias together.
    // Registry and audit names are kept in the profile lookup, but do not inflate
    // the insignia queries with people who have no badge displayed in this view.
    const userIds = new Set([group.created_by]);
    const badgeUserIds = new Set([group.created_by]);
    members.forEach(row => { userIds.add(row.user_id); badgeUserIds.add(row.user_id); });
    posts.forEach(row => { userIds.add(row.author_id); badgeUserIds.add(row.author_id); });
    comments.forEach(row => { userIds.add(row.author_id); badgeUserIds.add(row.author_id); });
    pendingRequests.forEach(row => { userIds.add(row.user_id); badgeUserIds.add(row.user_id); });
    specialRoles.forEach(row => { userIds.add(row.user_id); badgeUserIds.add(row.user_id); });
    registryRows.forEach(row => userIds.add(row.user_id));
    roleAudit.forEach(row => { userIds.add(row.target_user_id); if (row.actor_id) userIds.add(row.actor_id); });
    announcements.forEach(row => userIds.add(row.announced_by));
    if (user?.id) { userIds.add(user.id); badgeUserIds.add(user.id); }

    const postIds = posts.map(post => post.id);
    const [profileResponse, groupRoleResponse, commentReactionResponse, mediaResponse, insignias] = await Promise.all([
      userIds.size
        ? client.from("profiles").select("id,display_name,occupation_key,occupation_label").in("id", Array.from(userIds))
        : Promise.resolve({ data: [], error: null }),
      client.from("apes_group_role_badges").select("user_id,role_key").eq("group_id", groupId),
      comments.length
        ? client.from("community_group_post_comment_reactions").select("comment_id,user_id,reaction").in("comment_id", comments.map(comment => comment.id))
        : Promise.resolve({ data: [], error: null }),
      postIds.length
        ? client.from("community_group_post_media").select("id,post_id,object_path,mime_type,byte_size,created_at")
            .in("post_id", postIds).order("created_at", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      window.apesInsignia
        ? window.apesInsignia.loadForUsers(client, Array.from(badgeUserIds))
        : Promise.resolve({ web: new Map(), trophies: new Map(), vip: new Set() })
    ]);
    if (requestId !== loadSequence) return;

    if (profileResponse.error) console.warn("APES group profiles:", profileResponse.error);
    else {
      profiles = new Map((profileResponse.data || []).map(profile => [profile.id, profile.display_name || "สมาชิก APES"]));
      profiles.careers = new Map((profileResponse.data || []).map(profile => [profile.id, profile]));
    }
    profiles.memberRegistry = registryRows;
    profiles.villageResidents = villageResidents;
    profiles.villageResidentsLoadError = villageResidentsLoadError;

    profiles.groupRoles = new Map();
    profiles.groupRoles.set(group.created_by, "group_owner");
    if (groupRoleResponse.error) {
      console.warn("APES group role badges:", groupRoleResponse.error);
      members.forEach(row => {
        if (row.user_id === group.created_by || row.role === "owner") profiles.groupRoles.set(row.user_id, "group_owner");
        else if (row.role === "moderator") profiles.groupRoles.set(row.user_id, "group_admin");
      });
    } else {
      (groupRoleResponse.data || []).forEach(row => {
        if (row.role_key) profiles.groupRoles.set(row.user_id, row.role_key);
      });
    }
    profiles.groupPositionTitles = new Map();
    profiles.groupBadgeKeys = new Map();
    profiles.isSpecialGroup = specialGroup;
    profiles.isGroupContext = true;
    members.forEach(row => {
      if (row.role === "moderator" && !specialRoles.some(role => role.user_id === row.user_id)) {
        profiles.groupRoles.set(row.user_id, "group_silver");
      }
    });
    profiles.groupRoles.set(group.created_by, "group_owner");
    specialRoles.forEach(row => {
      if (row.user_id === group.created_by) return;
      const tierRole = row.crown_tier === "gold" ? "group_owner"
        : row.crown_tier === "silver" ? "group_silver" : "group_red";
      profiles.groupRoles.set(row.user_id, tierRole);
      profiles.groupPositionTitles.set(row.user_id, row.position_title);
      profiles.groupBadgeKeys.set(row.user_id, row.badge_key || tierRole);
    });

    if (commentReactionResponse.error) console.warn("APES comment reactions:", commentReactionResponse.error);
    else commentReactions = commentReactionResponse.data || [];

    const mediaRows = mediaResponse.error ? [] : (mediaResponse.data || []);
    if (mediaResponse.error) console.warn("APES group post images:", mediaResponse.error);
    if (mediaRows.length) {
      const paths = mediaRows.map(row => row.object_path);
      const signedResponse = await client.storage.from("apes-group-media").createSignedUrls(paths, 3600);
      if (signedResponse.error) {
        console.warn("Could not create APES group image links:", signedResponse.error);
      } else {
        const signedUrls = new Map((signedResponse.data || []).map(item => [item.path, item.signedUrl]));
        mediaRows.forEach(row => {
          const signedUrl = signedUrls.get(row.object_path);
          if (!signedUrl) return;
          if (!postMedia.has(row.post_id)) postMedia.set(row.post_id, []);
          postMedia.get(row.post_id).push({ ...row, signedUrl });
        });
      }
    }
    if (requestId !== loadSequence) return;

    profiles.webRoles = insignias.web;
    profiles.promoMembers = insignias.promo;
    profiles.zodiacCrowns = insignias.zodiac || new Map();
    profiles.westernZodiac = insignias.westernZodiac || new Map();
    profiles.webVip = insignias.vip;
    profiles.trophies = insignias.trophies;
    renderGroup(group, membership, joinRequest, posts, comments, reactions, commentReactions, members, pendingRequests, profiles, postMedia, postResponse.error, specialGroup, specialRoles, specialManager, canManageVillageRegistry, canPublishSpecialAnnouncement, announcements, roleAudit);
    const sharedPostId = new URLSearchParams(location.hash.replace(/^#/, "")).get("post");
    if (sharedPostId) {
      const target = Array.from(detail.querySelectorAll("[data-post-id]"))
        .find(node => node.dataset.postId === sharedPostId);
      if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior: "smooth", block: "center" }));
    }
  }

  function renderUnavailable(message) {
    detail.replaceChildren();
    const back = actionButton("← กลับไปหน้ารายชื่อกลุ่ม", "back", "community-back-button");
    detail.append(back, el("p", "community-empty", message));
  }

  function renderGroup(group, membership, joinRequest, posts, comments, reactions, commentReactions, members, pendingRequests, profiles, postMedia, postError, specialGroup = false, specialRoles = [], specialManager = false, canManageVillageRegistry = false, canPublishSpecialAnnouncement = false, announcements = [], roleAudit = []) {
    detail.replaceChildren();
    detail.classList.toggle("community-special-group-active", Boolean(specialGroup));
    const manager = isManager(group, membership);
    const owner = Boolean(user && group.created_by === user.id);
    const member = Boolean(membership);
    const canPost = (member || owner) && (group.allow_member_posts || manager);
    const hero = el("section", "community-group-hero");
    const cover = el("div", "community-group-cover");
    let coverImage = null;
    let coverPosition = {
      x: clampCoverPosition(group.cover_image_position_x ?? 50),
      y: clampCoverPosition(group.cover_image_position_y ?? 50)
    };
    const applyCoverPosition = () => {
      if (coverImage) coverImage.style.objectPosition = coverPosition.x + "% " + coverPosition.y + "%";
    };
    if (group.cover_image_url) {
      coverImage = el("img", "community-group-cover-photo");
      coverImage.src = group.cover_image_url;
      coverImage.alt = "ภาพปกกลุ่ม " + group.name;
      coverImage.loading = "eager";
      coverImage.draggable = false;
      coverImage.tabIndex = 0;
      coverImage.setAttribute("aria-label", "ภาพปกกลุ่ม " + group.name);
      applyCoverPosition();
      cover.append(coverImage);
    } else {
      const coverPlaceholder = el("div", "community-group-cover-placeholder");
      coverPlaceholder.append(
        el("span", "community-group-cover-orbit", "APES"),
        el("span", "community-group-cover-caption", group.category || "COMMUNITY")
      );
      cover.append(coverPlaceholder);
    }

    if (owner) {
      const coverInput = el("input", "community-group-upload-input");
      coverInput.type = "file";
      coverInput.accept = "image/jpeg,image/png,image/webp";
      const coverActions = el("div", "community-cover-actions");
      const coverButton = actionButton("▧ เปลี่ยนภาพ", "change-cover", "community-group-image-button");
      coverButton.addEventListener("click", () => coverInput.click());
      coverInput.addEventListener("change", () => {
        const file = coverInput.files?.[0];
        coverInput.value = "";
        if (file) uploadGroupAsset(group, "cover_image_path", file, coverButton);
      });
      coverActions.append(coverButton);

      if (coverImage) {
        const positionButton = actionButton("↔ จัดตำแหน่ง", "position-cover", "community-group-image-button");
        const savePositionButton = actionButton("✓ บันทึก", "save-cover-position", "community-cover-save-button");
        const cancelPositionButton = actionButton("ยกเลิก", "cancel-cover-position", "community-cover-cancel-button");
        const dragHint = el("span", "community-cover-drag-hint", "ลากภาพเพื่อเลื่อนจุดสำคัญ");
        savePositionButton.hidden = true;
        cancelPositionButton.hidden = true;
        dragHint.hidden = true;
        let editingPosition = false;
        let originalPosition = { ...coverPosition };
        let dragState = null;
        const setEditingPosition = editing => {
          editingPosition = editing;
          cover.classList.toggle("is-repositioning", editing);
          coverButton.hidden = editing;
          positionButton.hidden = editing;
          savePositionButton.hidden = !editing;
          cancelPositionButton.hidden = !editing;
          dragHint.hidden = !editing;
          coverImage.style.touchAction = editing ? "none" : "auto";
          coverImage.style.cursor = editing ? "grab" : "default";
        };
        positionButton.addEventListener("click", () => {
          originalPosition = { ...coverPosition };
          setEditingPosition(true);
        });
        coverImage.addEventListener("pointerdown", event => {
          if (!editingPosition) return;
          event.preventDefault();
          coverImage.setPointerCapture(event.pointerId);
          dragState = {
            pointerId: event.pointerId,
            x: coverPosition.x,
            y: coverPosition.y,
            clientX: event.clientX,
            clientY: event.clientY
          };
          coverImage.style.cursor = "grabbing";
        });
        coverImage.addEventListener("pointermove", event => {
          if (!editingPosition || !dragState || dragState.pointerId !== event.pointerId) return;
          const bounds = cover.getBoundingClientRect();
          const naturalWidth = coverImage.naturalWidth || bounds.width;
          const naturalHeight = coverImage.naturalHeight || bounds.height;
          const scale = Math.max(bounds.width / naturalWidth, bounds.height / naturalHeight);
          const overflowX = Math.max(0, naturalWidth * scale - bounds.width);
          const overflowY = Math.max(0, naturalHeight * scale - bounds.height);
          const dx = event.clientX - dragState.clientX;
          const dy = event.clientY - dragState.clientY;
          coverPosition.x = overflowX > 0
            ? clampCoverPosition(dragState.x - dx * 100 / overflowX) : 50;
          coverPosition.y = overflowY > 0
            ? clampCoverPosition(dragState.y - dy * 100 / overflowY) : 50;
          applyCoverPosition();
        });
        const stopCoverDrag = event => {
          if (dragState && (!event || dragState.pointerId === event.pointerId)) {
            dragState = null;
            if (editingPosition) coverImage.style.cursor = "grab";
          }
        };
        coverImage.addEventListener("pointerup", stopCoverDrag);
        coverImage.addEventListener("pointercancel", stopCoverDrag);
        coverImage.addEventListener("keydown", event => {
          if (!editingPosition || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
          event.preventDefault();
          const step = event.shiftKey ? 10 : 2;
          if (event.key === "ArrowLeft") coverPosition.x = clampCoverPosition(coverPosition.x + step);
          if (event.key === "ArrowRight") coverPosition.x = clampCoverPosition(coverPosition.x - step);
          if (event.key === "ArrowUp") coverPosition.y = clampCoverPosition(coverPosition.y + step);
          if (event.key === "ArrowDown") coverPosition.y = clampCoverPosition(coverPosition.y - step);
          applyCoverPosition();
        });
        cancelPositionButton.addEventListener("click", () => {
          coverPosition = { ...originalPosition };
          applyCoverPosition();
          setEditingPosition(false);
        });
        savePositionButton.addEventListener("click", async () => {
          savePositionButton.disabled = true;
          savePositionButton.textContent = "กำลังบันทึก...";
          const { data, error } = await client.from("community_groups")
            .update({
              cover_image_position_x: coverPosition.x,
              cover_image_position_y: coverPosition.y
            })
            .eq("id", group.id)
            .eq("created_by", user.id)
            .select("id")
            .maybeSingle();
          if (error || !data) {
            coverPosition = { ...originalPosition };
            applyCoverPosition();
            notify("บันทึกตำแหน่งภาพปกไม่สำเร็จ" + (error?.message ? ": " + error.message : ""));
          } else {
            group.cover_image_position_x = coverPosition.x;
            group.cover_image_position_y = coverPosition.y;
            notify("บันทึกตำแหน่งภาพปกแล้ว");
          }
          setEditingPosition(false);
          savePositionButton.disabled = false;
          savePositionButton.textContent = "✓ บันทึก";
        });
        coverActions.append(positionButton, savePositionButton, cancelPositionButton, dragHint);
      }
      cover.append(coverActions, coverInput);
    }

    const avatarWrap = el("div", "community-group-avatar-wrap");
    if (group.avatar_image_url) {
      const avatarImage = el("img", "community-group-avatar-image");
      avatarImage.src = group.avatar_image_url;
      avatarImage.alt = "รูปประจำกลุ่ม " + group.name;
      avatarWrap.append(avatarImage);
    } else {
      avatarWrap.append(el("span", "community-group-avatar-fallback",
        initials(group.name)));
    }
    if (owner) {
      const avatarInput = el("input", "community-group-upload-input");
      avatarInput.type = "file";
      avatarInput.accept = "image/jpeg,image/png,image/webp";
      const avatarButton = actionButton("เปลี่ยนรูปกลุ่ม", "change-avatar", "community-group-avatar-button");
      avatarButton.addEventListener("click", () => avatarInput.click());
      avatarInput.addEventListener("change", () => {
        const file = avatarInput.files?.[0];
        avatarInput.value = "";
        if (file) uploadGroupAsset(group, "avatar_image_path", file, avatarButton);
      });
      avatarWrap.append(avatarButton, avatarInput);
    }

    const identity = el("div", "community-group-identity");
    const titleBlock = el("div", "community-detail-title");
    const eyebrow = el("span", "community-type", group.category || "ทั่วไป");
    const title = el("h2", "", group.name);
    const description = el("p", "", group.description || "พื้นที่พูดคุยของสมาชิก APES");
    const meta = el("div", "community-detail-meta",
      (Number(group.member_count || members.length || 0)).toLocaleString("th-TH") + " สมาชิก · " +
      (group.privacy === "private" ? "กลุ่มส่วนตัว" : "กลุ่มสาธารณะ") + " · สร้างเมื่อ " + shortDate(group.created_at));
    titleBlock.append(eyebrow, title, description, meta);

    const topActions = el("div", "community-detail-top-actions");
    const share = actionButton("↗ คัดลอกลิงก์กลุ่ม", "share", "community-share-button");
    share.addEventListener("click", async () => {
      const url = location.origin + location.pathname + location.search + "#group=" + encodeURIComponent(group.id);
      try { await navigator.clipboard.writeText(url); notify("คัดลอกลิงก์กลุ่มแล้ว"); }
      catch (_) { notify("ไม่สามารถคัดลอกได้ กรุณาคัดลอกลิงก์จากแถบที่อยู่"); }
    });
    topActions.append(share);
    if (user && !member && group.created_by !== user.id) {
      const join = actionButton("", "join", "community-primary-button");
      if (group.privacy === "private") {
        join.textContent = joinRequest?.status === "pending" ? "ยกเลิกคำขอเข้ากลุ่ม" :
          joinRequest?.status === "rejected" ? "คำขอถูกปฏิเสธ" : "ขอเข้าร่วมกลุ่ม";
        join.disabled = joinRequest?.status === "rejected";
        join.addEventListener("click", () => toggleJoinRequest(group, joinRequest, join));
      } else {
        join.textContent = "＋ เข้าร่วมกลุ่ม";
        join.addEventListener("click", () => joinPublicGroup(group.id, join));
      }
      topActions.append(join);
    } else if (!user) {
      topActions.append(el("span", "community-note", "เข้าสู่ระบบเพื่อเข้าร่วมกลุ่มและร่วมสนทนา"));
    } else if (member && membership.role === "member") {
      const leave = actionButton("ออกจากกลุ่ม", "leave", "community-danger-button");
      leave.addEventListener("click", () => leaveGroup(group.id, leave));
      topActions.append(leave);
    }
    if (canPost) {
      const writePost = actionButton("＋ เขียนโพสต์", "write-post", "community-primary-button");
      writePost.addEventListener("click", () => {
        // Open the posts panel directly, then reveal the composer before scrolling.
        selectGroupTab("posts");
        const composer = detail.querySelector("#communityPostComposer");
        const textarea = composer?.querySelector("textarea");
        if (!composer || !textarea) {
          notify("ไม่พบช่องเขียนโพสต์ กรุณารีเฟรชหน้า หากยังไม่พบให้แจ้งผู้ดูแล");
          return;
        }
        feed.hidden = false;
        composer.hidden = false;
        requestAnimationFrame(() => {
          composer.scrollIntoView({ behavior: "smooth", block: "center" });
          window.setTimeout(() => textarea.focus({ preventScroll: true }), 250);
        });
      });
      topActions.append(writePost);
    }
    identity.append(titleBlock, topActions);
    hero.append(cover, avatarWrap, identity);

    const bookmarkBar = el("nav", "community-group-bookmark-bar");
    bookmarkBar.setAttribute("aria-label", "เมนูกลุ่ม");
    const postsTab = actionButton("โพสต์", "tab-posts", "community-group-bookmark-tab active");
    postsTab.dataset.groupTab = "posts";
    postsTab.setAttribute("role", "tab");
    postsTab.setAttribute("aria-selected", "true");
    const memberCount = Number(group.member_count || members.length || 0);
    const membersTab = actionButton("สมาชิก " + memberCount.toLocaleString("th-TH") + " คน", "tab-members", "community-group-bookmark-tab");
    membersTab.dataset.groupTab = "members";
    membersTab.setAttribute("role", "tab");
    membersTab.setAttribute("aria-selected", "false");
    bookmarkBar.append(postsTab, membersTab);
    let adminTab = null;
    if (owner || specialManager || canManageVillageRegistry) {
      adminTab = actionButton("⚙ จัดการกลุ่ม", "tab-admin", "community-group-bookmark-tab community-admin-tab");
      adminTab.dataset.groupTab = "admin";
      adminTab.setAttribute("role", "tab");
      adminTab.setAttribute("aria-selected", "false");
      bookmarkBar.append(adminTab);
    }
    const selectGroupTab = key => {
      bookmarkBar.querySelectorAll("[data-group-tab]").forEach(tab => {
        const selected = tab.dataset.groupTab === key;
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", selected ? "true" : "false");
      });
      detail.querySelectorAll(".community-group-tab-panel").forEach(panel => {
        panel.hidden = panel.dataset.groupPanel !== key;
      });
    };
    postsTab.addEventListener("click", () => selectGroupTab("posts"));
    membersTab.addEventListener("click", () => selectGroupTab("members"));
    if (adminTab) adminTab.addEventListener("click", () => selectGroupTab("admin"));

    detail.append(hero, bookmarkBar);

    if (group.privacy === "private" && !member && !owner) {
      bookmarkBar.hidden = true;
      const lock = el("div", "community-private-lock");
      lock.append(el("div", "community-lock-icon", "🔒"),
        el("h3", "", "กลุ่มนี้เป็นพื้นที่ส่วนตัว"),
        el("p", "", joinRequest?.status === "pending"
          ? "ส่งคำขอแล้ว รอเจ้าของกลุ่มหรือผู้ดูแลอนุมัติ"
          : joinRequest?.status === "rejected"
            ? "คำขอเข้าร่วมของคุณถูกปฏิเสธ"
            : "คุณจะเห็นโพสต์และรายชื่อสมาชิกได้หลังได้รับอนุมัติให้เข้าร่วม"));
      detail.append(lock);
      return;
    }

    const tabContent = el("div", "community-group-tab-content");
    const feed = el("section", "community-feed-section community-group-tab-panel");
    feed.dataset.groupPanel = "posts";
    feed.id = "communityPostFeed";
    // Attach the posts panel immediately. If later member/admin widgets fail
    // during rendering, the post composer remains present and usable.
    tabContent.append(feed);
    detail.append(tabContent);
    const feedHeading = el("div", "community-feed-heading");
    feedHeading.append(el("div", "community-type", "GROUP DISCUSSION"),
      el("h3", "", "โพสต์และการพูดคุย"));
    feed.append(feedHeading);
    if (canPost) {
      const composer = el("form", "community-post-composer");
      composer.id = "communityPostComposer";
      // Mount the composer immediately so a later optional widget cannot prevent
      // the basic text-post form from appearing in the group.
      feed.append(composer);
      const textarea = el("textarea", "", "");
      textarea.maxLength = 3000;
      textarea.rows = 2;
      textarea.required = false;
      textarea.placeholder = "แบ่งปันเรื่องราวหรือเริ่มบทสนทนาในกลุ่มนี้...";
      const selectedMedia = [];
      const imageInput = el("input", "community-image-file-input");
      imageInput.type = "file";
      imageInput.accept = GROUP_IMAGE_MIME_TYPES.join(",");
      imageInput.multiple = true;
      imageInput.hidden = true;
      const videoInput = el("input", "community-image-file-input");
      videoInput.type = "file";
      videoInput.accept = GROUP_VIDEO_MIME_TYPES.join(",");
      videoInput.multiple = true;
      videoInput.hidden = true;
      const composerTools = el("div", "community-composer-tools");
      const attachmentActions = el("div", "community-composer-attachment-actions");
      const attachButton = actionButton("📷 รูปภาพ", "attach-image", "community-soft-button");
      const attachVideoButton = actionButton("🎬 วิดีโอ", "attach-video", "community-soft-button");
      attachButton.addEventListener("click", () => imageInput.click());
      attachVideoButton.addEventListener("click", () => videoInput.click());
      attachmentActions.append(attachButton, attachVideoButton);
      const attachmentHint = el("small", "community-composer-hint", "แนบได้สูงสุด 5 ไฟล์");
      attachButton.title = "JPG, PNG หรือ WebP ไม่เกิน 5 MB ต่อรูป";
      attachVideoButton.title = "MP4 / WebM ไม่เกิน 50 MB และ 60 วินาที";
      composerTools.append(attachmentActions, attachmentHint);
      try {
        const postStickerComposer = window.apesStickers?.createPicker({
          client,
          buttonLabel: "🎨 สติ๊กเกอร์",
          onChoose: sticker => createGroupPost(
            group.id, window.apesStickers.stickerBody(sticker), [], submit, announcementToggle
          )
        });
        if (postStickerComposer) composerTools.append(postStickerComposer);
      } catch (error) {
        console.error("APES group sticker picker failed:", error);
      }
      let announcementToggle = null;
      if (canPublishSpecialAnnouncement) {
        const announcementRow = el("div", "community-composer-announcement-row");
        const announcementLabel = el("label", "apes-special-announcement-toggle", "📢 โพสต์ประกาศ");
        announcementToggle = el("input");
        announcementToggle.type = "checkbox";
        announcementToggle.dataset.positionTitle = owner ? "เจ้าของกลุ่ม" :
          (specialRoles.find(row => row.user_id === user?.id)?.position_title || "ผู้บริหารกลุ่ม");
        announcementLabel.prepend(announcementToggle);
        announcementRow.append(announcementLabel);
        composerTools.append(announcementRow);
      }
      const previewGrid = el("div", "community-image-preview-grid");
      const refreshMediaPreviews = () => {
        previewGrid.replaceChildren();
        previewGrid.hidden = selectedMedia.length === 0;
        selectedMedia.forEach((item, index) => {
          const preview = el("div", "community-image-preview-item");
          if (item.kind === "video") {
            const video = el("video", "community-video-preview");
            video.src = item.previewUrl;
            video.controls = true;
            video.muted = true;
            video.playsInline = true;
            video.preload = "metadata";
            preview.append(video);
          } else {
            const image = el("img");
            image.src = item.previewUrl;
            image.alt = "ภาพที่เลือก " + (index + 1);
            preview.append(image);
          }
          const remove = actionButton("×", "remove-media", "community-image-remove-button");
          remove.setAttribute("aria-label", "นำไฟล์แนบออก");
          remove.addEventListener("click", () => {
            URL.revokeObjectURL(item.previewUrl);
            selectedMedia.splice(index, 1);
            refreshMediaPreviews();
          });
          preview.append(remove);
          previewGrid.append(preview);
        });
        attachButton.disabled = selectedMedia.length >= MAX_GROUP_POST_ATTACHMENTS;
        attachVideoButton.disabled = selectedMedia.length >= MAX_GROUP_POST_ATTACHMENTS ||
          selectedMedia.some(item => item.kind === "video");
      };
      const addMediaFiles = async (chosen, expectedKind) => {
        for (const file of chosen) {
          if (selectedMedia.length >= MAX_GROUP_POST_ATTACHMENTS) {
            notify("แนบได้สูงสุด 5 ไฟล์ต่อโพสต์");
            break;
          }
          const isVideo = expectedKind === "video";
          const allowedTypes = isVideo ? GROUP_VIDEO_MIME_TYPES : GROUP_IMAGE_MIME_TYPES;
          if (!allowedTypes.includes(file.type)) {
            notify(isVideo ? "รองรับวิดีโอ MP4 และ WebM เท่านั้น" : "รองรับเฉพาะภาพ JPG, PNG และ WebP");
            continue;
          }
          if (isVideo && selectedMedia.some(item => item.kind === "video")) {
            notify("หนึ่งโพสต์แนบวิดีโอได้ 1 คลิป");
            continue;
          }
          const maxBytes = isVideo ? MAX_GROUP_POST_VIDEO_BYTES : 5 * 1024 * 1024;
          if (file.size < 1 || file.size > maxBytes) {
            notify(isVideo ? "วิดีโอต้องมีขนาดไม่เกิน 50 MB" : "แต่ละรูปต้องมีขนาดไม่เกิน 5 MB");
            continue;
          }
          if (isVideo) {
            const duration = await getVideoDurationSeconds(file);
            if (!duration || duration > MAX_GROUP_POST_VIDEO_SECONDS) {
              notify("วิดีโอต้องเล่นได้และมีความยาวไม่เกิน 60 วินาที");
              continue;
            }
          }
          selectedMedia.push({
            file,
            kind: isVideo ? "video" : "image",
            previewUrl: URL.createObjectURL(file)
          });
        }
        refreshMediaPreviews();
      };
      imageInput.addEventListener("change", async () => {
        const chosen = Array.from(imageInput.files || []);
        imageInput.value = "";
        await addMediaFiles(chosen, "image");
      });
      videoInput.addEventListener("change", async () => {
        const chosen = Array.from(videoInput.files || []);
        videoInput.value = "";
        await addMediaFiles(chosen, "video");
      });
      const scheduleLabel = el("label", "apes-schedule-field", "🕒 ตั้งเวลา (ไทย)");
      const scheduleInput = el("input", "apes-schedule-input");
      scheduleInput.type = "datetime-local";
      setupScheduleInput(scheduleInput);
      scheduleLabel.append(scheduleInput);
      const footer = el("div", "community-composer-footer");
      footer.append(el("small", "", group.require_post_approval && !manager
        ? "โพสต์จะแสดงหลังผู้ดูแลอนุมัติ"
        : "ข้อความไม่เกิน 3,000 ตัวอักษร"));
      const submit = el("button", "community-primary-button", "โพสต์");
      submit.type = "submit";
      footer.append(submit);
      composer.append(textarea, composerTools, imageInput, videoInput, previewGrid, scheduleLabel, footer);
      composer.addEventListener("submit", event => {
        event.preventDefault();
        createGroupPost(group.id, textarea.value, selectedMedia, submit, announcementToggle);
      });
    } else if (member && !group.allow_member_posts && !manager) {
      feed.append(el("p", "community-note", "กลุ่มนี้ปิดการสร้างโพสต์สำหรับสมาชิกทั่วไป"));
    } else if (!member) {
      feed.append(el("p", "community-note", "เข้าร่วมกลุ่มก่อน เพื่อโพสต์ แสดงความคิดเห็น และกดถูกใจ"));
    }
    const postList = el("div", "community-post-list");
    if (postError) {
      postList.append(el("p", "community-empty", "โหลดโพสต์ไม่สำเร็จ: " + postError.message));
    } else if (!posts.length) {
      postList.append(el("p", "community-empty", "ยังไม่มีโพสต์ในกลุ่มนี้ เริ่มบทสนทนาแรกได้เลย"));
    } else {
      const commentMap = new Map();
      comments.forEach(comment => {
        if (!commentMap.has(comment.post_id)) commentMap.set(comment.post_id, []);
        commentMap.get(comment.post_id).push(comment);
      });
      const reactionMap = new Map();
      reactions.forEach(reaction => {
        if (!reactionMap.has(reaction.post_id)) reactionMap.set(reaction.post_id, []);
        reactionMap.get(reaction.post_id).push(reaction);
      });
      posts.forEach(post => postList.append(renderPost(group, post, commentMap.get(post.id) || [],
        reactionMap.get(post.id) || [], postMedia.get(post.id) || [], profiles, manager, member, commentReactions)));
    }
    feed.append(postList);

    const membersPanel = el("section", "community-group-tab-panel");
    membersPanel.dataset.groupPanel = "members";
    membersPanel.hidden = true;
    if (member) {
      membersPanel.append(renderMembers(
        group, members, profiles, membership, owner, specialRoles,
        Boolean(owner || mySpecialRole?.crown_tier === "silver" || membership?.role === "moderator"),
        userId => {
          selectGroupTab("admin");
          const manager = detail.querySelector(".apes-special-role-manager");
          const memberSelect = manager?.querySelector(".apes-special-role-form select");
          if (memberSelect) {
            memberSelect.value = userId;
            memberSelect.dispatchEvent(new Event("change", { bubbles: true }));
            manager.scrollIntoView({ behavior: "smooth", block: "center" });
          } else notify("ไม่พบแบบฟอร์มแต่งตั้งตำแหน่ง กรุณารีเฟรชหน้า");
        }
      ));
    } else {
      membersPanel.append(el("div", "community-private-lock",
        "เข้าร่วมกลุ่มก่อนเพื่อดูรายชื่อสมาชิก"));
    }

    tabContent.append(membersPanel);

    if (owner || specialManager || canManageVillageRegistry) {
      const adminPanel = el("section", "community-group-tab-panel");
      adminPanel.dataset.groupPanel = "admin";
      adminPanel.hidden = true;
      if (owner) adminPanel.append(renderSettings(group));
      if (specialGroup && specialManager) adminPanel.append(renderSpecialGroupRename(group));
      if (specialManager) {
        if (group.id !== TAKA_KLA_GROUP_ID) {
          const registryWidget = renderMemberRegistry(group, profiles.memberRegistry || [], profiles, members, specialRoles);
          adminPanel.append(registryWidget);
        }
        adminPanel.append(renderSpecialGroupRoles(group, members, profiles, specialRoles, owner, roleAudit));
      }
      if (canManageVillageRegistry) {
        adminPanel.append(renderVillageResidentRegistry(
          group, profiles.villageResidents || [], Boolean(profiles.villageResidentsLoadError)
        ));
      }
      if (manager && pendingRequests.length) {
        adminPanel.append(renderJoinRequests(group, pendingRequests, profiles));
      }
      tabContent.append(adminPanel);
    }
    detail.append(tabContent);

    if (specialGroup) {
      const announcementWindow = el("section", "apes-announcement-window");
      announcementWindow.setAttribute("aria-label", "ประกาศ");
      const announcementHeader = el("header", "apes-announcement-window-header");
      const announcementTitle = el("strong", "", "📢 ประกาศ");
      const announcementHeaderMeta = el("small", "", announcements.length + " รายการ");
      const announcementMinimize = actionButton("ย่อ", "minimize-announcements", "apes-announcement-minimize");
      announcementMinimize.type = "button";
      const announcementList = el("div", "apes-announcement-window-list");
      const announcementStateKey = "apes-announcement-minimized:" + group.id;
      const applyAnnouncementMinimized = minimized => {
        announcementWindow.classList.toggle("is-minimized", minimized);
        announcementMinimize.textContent = minimized ? "ขยาย" : "ย่อ";
        announcementMinimize.setAttribute("aria-expanded", minimized ? "false" : "true");
        try { localStorage.setItem(announcementStateKey, minimized ? "1" : "0"); } catch (_) {}
      };
      let announcementMinimized = false;
      try { announcementMinimized = localStorage.getItem(announcementStateKey) === "1"; } catch (_) {}
      announcementMinimize.addEventListener("click", () => {
        applyAnnouncementMinimized(!announcementWindow.classList.contains("is-minimized"));
      });
      announcementHeader.append(announcementTitle, announcementHeaderMeta, announcementMinimize);
      applyAnnouncementMinimized(announcementMinimized);
      announcements.forEach(row => {
        const post = posts.find(item => item.id === row.post_id && item.status === "published");
        if (!post) return;
        const item = el("article", "apes-announcement-message");
        const itemHeading = el("div", "apes-announcement-message-heading");
        itemHeading.append(el("strong", "", row.position_title || "ประกาศจากผู้นำ"));
        if (user && (row.announced_by === user.id || owner || specialRoles.some(role => role.user_id === user.id && role.crown_tier === "silver"))) {
          const remove = actionButton("ลบ", "delete-special-announcement", "apes-announcement-delete");
          remove.addEventListener("click", () => deleteSpecialAnnouncement(group.id, row, post, remove));
          itemHeading.append(remove);
        }
        item.append(itemHeading);
        item.append(el("p", "", String(post.body || "ประกาศจากกลุ่ม").trim() || "ประกาศจากกลุ่ม"));
        const mediaItems = postMedia.get(post.id) || [];
        if (mediaItems.length) {
          const mediaGrid = el("div", "apes-announcement-media");
          mediaItems.forEach(media => {
            if (String(media.mime_type || "").startsWith("image/")) {
              const imageButton = el("button", "apes-announcement-image-open");
              imageButton.type = "button";
              imageButton.setAttribute("aria-label", "คลิกเพื่อดูรูปภาพประกาศขนาดใหญ่");
              const image = el("img", "apes-announcement-image");
              image.src = media.signedUrl;
              image.alt = "รูปภาพประกาศ";
              image.loading = "lazy";
              imageButton.append(image);
              imageButton.addEventListener("click", () => {
                if (window.apesShowFeedImage) window.apesShowFeedImage(media.signedUrl, image.alt);
                else window.open(media.signedUrl, "_blank", "noopener");
              });
              mediaGrid.append(imageButton);
            }
          });
          if (mediaGrid.childNodes.length) item.append(mediaGrid);
        }
        item.append(el("small", "", shortDate(row.created_at)));
        announcementList.append(item);
      });
      if (!announcementList.childNodes.length) {
        announcementList.append(el("p", "apes-announcement-empty", "ยังไม่มีประกาศจากเหล่าผู้นำ"));
      }
      announcementWindow.append(announcementHeader, announcementList);

      if (canPublishSpecialAnnouncement) {
        const announcementForm = el("form", "apes-announcement-compose");
        const announcementTextarea = el("textarea", "");
        announcementTextarea.maxLength = 3000;
        announcementTextarea.rows = 2;
        announcementTextarea.required = false;
        announcementTextarea.placeholder = "เขียนประกาศถึงสมาชิกในกลุ่ม...";
        const tools = el("div", "apes-announcement-compose-tools");
        const emojiToggle = actionButton("😊 อีโมจิ", "toggle-announcement-emoji", "apes-announcement-emoji-toggle");
        const emojiPicker = el("div", "apes-announcement-emoji-picker");
        emojiPicker.hidden = true;
        ["😀","😃","😂","🥰","😍","😊","😉","😭","😎","😮","🙏","👍","👏","❤️","💖","🎉","🎂","🔥","🌟","🏆","📢","📌","✅","⚠️","💡","🌈","🐵"].forEach(emoji => {
          const pick = actionButton(emoji, "insert-announcement-emoji", "apes-announcement-emoji");
          pick.addEventListener("click", () => {
            const start = announcementTextarea.selectionStart ?? announcementTextarea.value.length;
            const end = announcementTextarea.selectionEnd ?? start;
            announcementTextarea.setRangeText(emoji, start, end, "end");
            announcementTextarea.focus();
            emojiPicker.hidden = true;
          });
          emojiPicker.append(pick);
        });
        emojiToggle.addEventListener("click", () => { emojiPicker.hidden = !emojiPicker.hidden; });
        const imageInput = el("input", "apes-announcement-image-input");
        imageInput.type = "file";
        imageInput.accept = "image/jpeg,image/png,image/webp";
        imageInput.multiple = true;
        imageInput.hidden = true;
        const imageButton = actionButton("🖼️ เพิ่มรูป", "pick-announcement-images", "apes-announcement-image-button");
        const imagePreview = el("div", "apes-announcement-image-preview");
        imageButton.addEventListener("click", () => imageInput.click());
        imageInput.addEventListener("change", () => {
          imagePreview.replaceChildren();
          Array.from(imageInput.files || []).slice(0, 5).forEach(file => {
            if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
              notify("รองรับ JPG, PNG, WEBP ขนาดไม่เกิน 5 MB ต่อรูป");
              imageInput.value = "";
              imagePreview.replaceChildren();
              return;
            }
            const thumb = el("span", "apes-announcement-image-thumb");
            const image = el("img");
            image.src = URL.createObjectURL(file);
            image.alt = file.name;
            thumb.append(image);
            imagePreview.append(thumb);
          });
          if ((imageInput.files || []).length > 5) notify("แนบได้สูงสุด 5 รูปต่อประกาศ");
        });
        tools.append(imageButton, emojiToggle);
        announcementTextarea.addEventListener("input", () => { announcementSubmit.disabled = !announcementTextarea.value.trim() && !imageInput.files?.length; });
        const emojiBar = el("div", "apes-announcement-emoji-area");
        emojiBar.append(emojiPicker);
        const announcementSubmit = el("button", "apes-announcement-send", "ส่งประกาศ");
        announcementSubmit.type = "submit";
        announcementSubmit.disabled = true;
        const announcementPermission = el("input");
        announcementPermission.type = "checkbox";
        announcementPermission.checked = true;
        announcementPermission.hidden = true;
        announcementPermission.dataset.positionTitle = owner ? "เจ้าของกลุ่ม" :
          (specialRoles.find(row => row.user_id === user?.id)?.position_title || "ผู้บริหารกลุ่ม");
        announcementForm.append(announcementTextarea, tools, emojiBar, imageInput, imagePreview, announcementPermission, announcementSubmit);
        imageInput.addEventListener("change", () => { announcementSubmit.disabled = !announcementTextarea.value.trim() && !imageInput.files?.length; });
        announcementForm.addEventListener("submit", event => {
          event.preventDefault();
          const files = Array.from(imageInput.files || []).slice(0, 5);
          const attachments = files.map(file => ({file,kind:"image",previewUrl:null}));
          createGroupPost(group.id, announcementTextarea.value, attachments, announcementSubmit, announcementPermission);
        });
        announcementWindow.append(announcementForm);
      } else {
        announcementWindow.append(el("p", "apes-announcement-readonly",
          "สมาชิกอ่านประกาศได้ ส่วนการส่งประกาศสงวนสิทธิ์ให้ผู้ถือมงกุฏประจำกลุ่ม"));
      }
      detail.append(announcementWindow);
      requestAnimationFrame(positionSpecialAnnouncementWindow);
    }
  }

  function renderSettings(group) {
    const box = el("details", "community-settings");
    const summary = el("summary", "", "⚙ ตั้งค่ากลุ่มและการดูแล");
    const form = el("form", "community-settings-form");
    const privacy = el("select");
    privacy.name = "privacy";
    [["public","สาธารณะ"],["private","ส่วนตัว"]].forEach(([value,label]) => {
      const opt = el("option", "", label); opt.value = value; privacy.append(opt);
    });
    privacy.value = group.privacy;
    const visibility = el("select");
    visibility.name = "visibility";
    [["visible","แสดงในรายการค้นหา"],["hidden","ซ่อนจากรายการค้นหา"]].forEach(([value,label]) => {
      const opt = el("option", "", label); opt.value = value; visibility.append(opt);
    });
    visibility.value = group.visibility;
    const privacyLabel = el("label", "community-setting-row", "ความเป็นส่วนตัว");
    privacyLabel.append(privacy);
    const visibilityLabel = el("label", "community-setting-row", "การค้นพบ");
    visibilityLabel.append(visibility);
    const approval = el("input"); approval.type = "checkbox"; approval.checked = group.require_post_approval;
    const approvalLabel = el("label", "community-check-label", "ให้ผู้ดูแลอนุมัติโพสต์ก่อนเผยแพร่"); approvalLabel.prepend(approval);
    const posting = el("input"); posting.type = "checkbox"; posting.checked = group.allow_member_posts;
    const postingLabel = el("label", "community-check-label", "อนุญาตให้สมาชิกทั่วไปโพสต์"); postingLabel.prepend(posting);
    const save = el("button", "community-primary-button", "บันทึกการตั้งค่า"); save.type = "submit";
    form.append(privacyLabel, visibilityLabel, approvalLabel, postingLabel, save);
    form.addEventListener("submit", async event => {
      event.preventDefault(); save.disabled = true; save.textContent = "กำลังบันทึก...";
      const { error } = await client.from("community_groups").update({
        privacy: privacy.value, visibility: visibility.value,
        require_post_approval: approval.checked, allow_member_posts: posting.checked
      }).eq("id", group.id);
      if (error) notify("บันทึกการตั้งค่าไม่สำเร็จ: " + error.message);
      else { notify("บันทึกการตั้งค่ากลุ่มแล้ว"); await loadGroup(group.id); }
      save.disabled = false; save.textContent = "บันทึกการตั้งค่า";
    });
    box.append(summary, form);
    return box;
  }

  function renderSpecialGroupRename(group) {
    const box = el("section", "community-management-panel apes-special-group-rename");
    const heading = el("div", "community-management-heading");
    heading.append(el("h3", "", "✏️ เปลี่ยนชื่อกลุ่ม"));
    box.append(heading, el("p", "community-note", "สิทธิ์สำหรับมงกุฎทองและมงกุฎเงินเท่านั้น"));

    const form = el("form", "apes-special-group-rename-form");
    const label = el("label", "apes-special-group-rename-field", "ชื่อกลุ่ม");
    const input = el("input", "community-setting-select");
    input.type = "text";
    input.name = "group_name";
    input.minLength = 2;
    input.maxLength = 60;
    input.required = true;
    input.value = group.name || "";
    input.autocomplete = "off";
    label.append(input);

    const save = el("button", "community-primary-button", "บันทึกชื่อกลุ่ม");
    save.type = "submit";
    form.append(label, save);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const nextName = input.value.trim();
      if (nextName.length < 2 || nextName.length > 60) {
        notify("ชื่อกลุ่มต้องมี 2–60 ตัวอักษร");
        input.focus();
        return;
      }
      if (nextName === group.name) {
        notify("ชื่อกลุ่มยังไม่มีการเปลี่ยนแปลง");
        return;
      }
      save.disabled = true;
      save.textContent = "กำลังบันทึก...";
      const { error } = await client.rpc("rename_special_community_group", {
        p_group_id: group.id,
        p_name: nextName
      });
      if (error) {
        notify("เปลี่ยนชื่อกลุ่มไม่สำเร็จ: " + error.message);
        save.disabled = false;
        save.textContent = "บันทึกชื่อกลุ่ม";
        return;
      }
      notify("เปลี่ยนชื่อกลุ่มเรียบร้อยแล้ว");
      await loadGroup(group.id);
    });
    box.append(form);
    return box;
  }

  function renderJoinRequests(group, requests, profiles) {
    const box = el("section", "community-management-panel");
    const head = el("div", "community-management-heading");
    head.append(el("h3", "", "คำขอเข้าร่วม"), el("span", "community-count-chip", requests.length + " รายการ"));
    box.append(head);
    requests.forEach(request => {
      const row = el("div", "community-request-row");
      const requestAvatar = el("span", "community-person-avatar", initials(profileLabel(request.user_id, profiles)));
      window.apesDecorateCareerAvatar?.(requestAvatar, profiles.careers?.get(request.user_id));
      row.append(requestAvatar, el("div", "community-person-copy", profileLabel(request.user_id, profiles)));
      const actions = el("div", "community-inline-actions");
      const accept = actionButton("อนุมัติ", "approve", "community-primary-button");
      const reject = actionButton("ปฏิเสธ", "reject", "community-danger-button");
      accept.addEventListener("click", () => reviewRequest(group.id, request.user_id, true, accept, reject));
      reject.addEventListener("click", () => reviewRequest(group.id, request.user_id, false, reject, accept));
      actions.append(accept, reject); row.append(actions); box.append(row);
    });
    return box;
  }

  function renderSpecialGroupRoles(group, members, profiles, roles, isOwner, roleAudit = []) {
    const box = el("section", "community-management-panel apes-special-role-manager");
    const heading = el("div", "community-management-heading");
    heading.append(el("h3", "", "👑 จัดการมงกุฎและตำแหน่งกลุ่ม"));
    box.append(heading);
    box.append(el("p", "community-note", isOwner
      ? "ผู้นำกลุ่มแต่งตั้งผู้ช่วยและตำแหน่งอื่นได้ แต่ไม่สามารถสร้างผู้นำกลุ่มคนที่สอง ต้องใช้การถ่ายโอนอำนาจเท่านั้น"
      : "ผู้ช่วยมงกุฎเงินแต่งตั้งหรือปลดได้เฉพาะมงกุฎแดงและตำแหน่งย่อยระดับแดงเท่านั้น"));
    if (isOwner) {
      const transfer = el("form", "apes-special-transfer-form");
      transfer.append(el("h4", "", "ถ่ายโอนอำนาจผู้นำกลุ่ม"));
      const successor = el("select", "community-setting-select");
      successor.required = true;
      const empty = el("option", "", "เลือกสมาชิกที่จะรับช่วงต่อ");
      empty.value = "";
      successor.append(empty);
      members.filter(row => row.user_id !== user?.id).forEach(row => {
        const option = el("option", "", profileLabel(row.user_id, profiles));
        option.value = row.user_id;
        successor.append(option);
      });
      const transferButton = el("button", "community-danger-button", "ถ่ายโอนอำนาจ");
      transferButton.type = "submit";
      transfer.append(successor, transferButton);
      transfer.addEventListener("submit", async event => {
        event.preventDefault();
        if (!successor.value) { notify("กรุณาเลือกสมาชิกที่จะรับช่วงต่อ"); return; }
        const nextName = profileLabel(successor.value, profiles);
        if (!window.confirm("ยืนยันถ่ายโอนอำนาจผู้นำกลุ่มให้ " + nextName + " ? เมื่อสำเร็จคุณจะกลับเป็นสมาชิกธรรมดาทันที")) return;
        transferButton.disabled = true;
        transferButton.textContent = "กำลังถ่ายโอน...";
        const { data, error } = await client.rpc("transfer_community_group_ownership", {
          p_group_id: group.id, p_successor_user_id: successor.value
        });
        if (error) {
          notify("ถ่ายโอนอำนาจไม่สำเร็จ: " + error.message);
          transferButton.disabled = false;
          transferButton.textContent = "ถ่ายโอนอำนาจ";
          return;
        }
        notify(data?.message || "ถ่ายโอนอำนาจเรียบร้อยแล้ว");
        await loadGroup(group.id);
      });
      box.append(transfer);
    }
    const form = el("form", "apes-special-role-form");
    const memberSelect = el("select", "community-setting-select");
    memberSelect.required = true;
    const placeholder = el("option", "", "เลือกสมาชิก");
    placeholder.value = "";
    memberSelect.append(placeholder);
    members.filter(row => row.user_id !== user?.id && row.user_id !== group.created_by).forEach(row => {
      const option = el("option", "", profileLabel(row.user_id, profiles));
      option.value = row.user_id;
      const existing = roles.find(role => role.user_id === row.user_id);
      if (existing) option.textContent += " · " + existing.position_title;
      memberSelect.append(option);
    });
    const badgeOptions = [
      ...(isOwner ? [
        ["group_silver","silver","มงกุฎเงิน — ผู้ช่วยผู้นำกลุ่ม","ผู้ช่วยผู้นำกลุ่ม"],
        ["group_silver_manager","silver","มงกุฎเงินฟ้า — ผู้ดูแลกลุ่ม","ผู้ดูแลกลุ่ม"]
      ] : []),
      ["group_red","red","มงกุฎแดง — ประธานชมรม","ประธานชมรม"],
      ["group_finance","red","เหรียญทองติดปีก — การเงิน","การเงิน"],
      ["group_secretary","red","สมุดที่เปิดไว้ — เลขานุการ","เลขานุการ"],
      ["group_public_relations","red","โทรโข่ง — ประชาสัมพันธ์","ประชาสัมพันธ์"],
      ["group_welfare","red","ธนบัตรติดปีก — สวัสดิการ","สวัสดิการ"],
      ["group_activity","red","ลูกฟุตบอล — กิจกรรม","กิจกรรม"],
      ["group_aso","red","หมวกพยาบาลสีแดง เครื่องหมายบวกสีขาว — อสม.","อสม."],
      ["group_chorb","red","หมวกแก๊ปสีน้ำเงิน จุดเหลืองกลางหน้าผาก — ชรบ.","ชรบ."]
    ];
    const badgeSelect = el("select", "community-setting-select");
    badgeOptions.forEach(([key,tier,label,title]) => {
      const option = el("option", "", label);
      option.value = key;
      option.dataset.tier = tier;
      option.dataset.title = title;
      badgeSelect.append(option);
    });
    const titleInput = el("input", "apes-special-role-title");
    titleInput.type = "text";
    titleInput.maxLength = 80;
    titleInput.required = true;
    titleInput.value = badgeSelect.selectedOptions[0]?.dataset.title || "ผู้ช่วยผู้นำกลุ่ม";
    titleInput.placeholder = "ชื่อหน้าที่";
    const badgePreview = el("div", "apes-special-role-preview");
    const updateBadgePreview = () => {
      const preview = window.apesInsignia?.createBadge(badgeSelect.value, titleInput.value);
      badgePreview.replaceChildren();
      if (preview) badgePreview.append(preview);
    };
    badgeSelect.addEventListener("change", () => {
      titleInput.value = badgeSelect.selectedOptions[0]?.dataset.title || "";
      updateBadgePreview();
    });
    titleInput.addEventListener("input", updateBadgePreview);
    const save = el("button", "community-primary-button", "แต่งตั้งตำแหน่ง");
    save.type = "submit";
    updateBadgePreview();
    form.append(memberSelect, badgeSelect, badgePreview, titleInput, save);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const targetId = memberSelect.value;
      const title = titleInput.value.trim();
      const selected = badgeSelect.selectedOptions[0];
      const badgeKey = badgeSelect.value;
      const tier = selected?.dataset.tier || "red";
      if (!targetId || title.length < 2) { notify("เลือกสมาชิกและกรอกชื่อหน้าที่อย่างน้อย 2 ตัวอักษร"); return; }
      save.disabled = true;
      save.textContent = "กำลังบันทึก...";
      const current = roles.find(row => row.user_id === targetId);
      if (current) {
        const removed = await client.from("apes_special_group_roles").delete().eq("group_id", group.id).eq("user_id", targetId);
        if (removed.error) {
          notify("เปลี่ยนตำแหน่งไม่สำเร็จ: " + removed.error.message);
          save.disabled = false; save.textContent = "แต่งตั้งตำแหน่ง";
          return;
        }
      }
      const { error } = await client.from("apes_special_group_roles").insert({
        group_id: group.id, user_id: targetId, crown_tier: tier,
        position_title: title, badge_key: badgeKey, appointed_by: user.id
      });
      if (error) notify("แต่งตั้งไม่สำเร็จ: " + error.message);
      else notify("แต่งตั้ง " + title + " เรียบร้อยแล้ว");
      await loadGroup(group.id);
    });
    box.append(form);
    const list = el("div", "apes-special-role-list");
    if (!roles.length) list.append(el("p", "community-empty", "ยังไม่มีการแต่งตั้งตำแหน่งในกลุ่ม"));
    roles.forEach(role => {
      const row = el("div", "apes-special-role-row");
      const symbol = window.apesInsignia?.createBadge(role.badge_key || (role.crown_tier === "silver" ? "group_silver" : "group_red"), role.position_title) ||
        el("span", "apes-special-role-crown " + (role.badge_key || role.crown_tier), "◆");
      const copy = el("div", "community-person-copy");
      const tierName = role.crown_tier === "silver"
        ? (role.badge_key === "group_silver_manager" ? "ผู้ดูแลกลุ่ม" : "ผู้ช่วยผู้นำกลุ่ม")
        : "ตำแหน่งที่ได้รับแต่งตั้ง";
      copy.append(el("strong", "", role.position_title), el("small", "", profileLabel(role.user_id, profiles) + " · " + tierName));
      row.append(symbol, copy);
      if (role.user_id !== user?.id) {
        const remove = actionButton("ปลดตำแหน่ง", "remove-special-role", "community-danger-button");
        remove.addEventListener("click", async () => {
          if (!window.confirm("ต้องการปลด " + role.position_title + " หรือไม่?")) return;
          remove.disabled = true;
          const { error } = await client.from("apes_special_group_roles").delete().eq("group_id", group.id).eq("user_id", role.user_id);
          if (error) notify("ปลดตำแหน่งไม่สำเร็จ: " + error.message);
          else notify("ปลดตำแหน่งแล้ว");
          await loadGroup(group.id);
        });
        row.append(remove);
      }
      list.append(row);
    });
    box.append(list);
    if (roleAudit.length) {
      box.append(el("h4", "apes-special-role-audit-heading", "ประวัติการแต่งตั้งและถ่ายโอนอำนาจ"));
      const auditList = el("div", "apes-special-role-audit-list");
      roleAudit.forEach(entry => {
        const row = el("div", "apes-special-role-audit-row");
        const action = entry.action === "appointed" ? "แต่งตั้ง" :
          entry.action === "transferred_out" ? "ถ่ายโอนอำนาจออก" :
          entry.action === "transferred_in" ? "รับโอนอำนาจ" : "ปลดตำแหน่ง";
        const tier = entry.crown_tier === "gold" ? "มงกุฎทอง" : entry.crown_tier === "silver" ? "มงกุฎเงิน" : "มงกุฎแดง";
        row.append(el("span", "", action + " " + entry.position_title + " (" + tier + ")"));
        row.append(el("small", "", profileLabel(entry.target_user_id, profiles) + " · โดย " + profileLabel(entry.actor_id, profiles) + " · " + shortDate(entry.occurred_at)));
        auditList.append(row);
      });
      box.append(auditList);
    }
    return box;
  }

  function renderVillageResidentRegistry(group, residentRows = [], loadError = false) {
    const wrap = el("section", "apes-group-registry-wrap apes-village-residents-wrap");
    const toggle = actionButton(
      "🏡 ทะเบียนคนในหมู่บ้าน (" + residentRows.length.toLocaleString("th-TH") + ")",
      "toggle-village-residents",
      "community-soft-button apes-group-registry-toggle"
    );
    const panel = el("section", "apes-group-registry-panel apes-village-residents-panel");
    panel.hidden = true;
    const heading = el("div", "community-management-heading");
    const count = el("span", "community-count-chip", "ทั้งหมด " + residentRows.length.toLocaleString("th-TH") + " ราย");
    heading.append(el("h3", "", "🏡 ทะเบียนคนในหมู่บ้าน"), count);
    const note = el("p", "community-note",
      "ฐานข้อมูลนี้แยกจากบัญชีสมาชิก APES ใช้เก็บข้อมูลผู้อยู่อาศัย และต่อยอดงานส่วนกลางของหมู่บ้านในภายหลัง");
    const form = el("form", "apes-village-resident-form");
    const formTitle = el("strong", "", "เพิ่มรายชื่อคนในหมู่บ้าน");
    const fullNameLabel = el("label", "apes-village-resident-field", "ชื่อ–นามสกุล");
    const fullName = el("input", "community-setting-select");
    fullName.type = "text";
    fullName.name = "full_name";
    fullName.required = true;
    fullName.minLength = 2;
    fullName.maxLength = 160;
    fullName.autocomplete = "name";
    fullName.placeholder = "กรอกชื่อและนามสกุล";
    fullNameLabel.append(fullName);
    const phoneLabel = el("label", "apes-village-resident-field", "เบอร์โทรศัพท์");
    const phone = el("input", "community-setting-select");
    phone.type = "tel";
    phone.name = "phone_number";
    phone.maxLength = 32;
    phone.autocomplete = "tel";
    phone.placeholder = "กรอกเบอร์โทรศัพท์ (ถ้ามี)";
    phoneLabel.append(phone);
    const houseLabel = el("label", "apes-village-resident-field", "บ้านเลขที่");
    const house = el("input", "community-setting-select");
    house.type = "text";
    house.name = "house_number";
    house.required = true;
    house.maxLength = 40;
    house.autocomplete = "off";
    house.placeholder = "เช่น 12 หรือ 12/4";
    houseLabel.append(house);
    const formActions = el("div", "apes-village-resident-actions");
    const save = el("button", "community-primary-button", "บันทึกรายชื่อ");
    save.type = "submit";
    const cancel = el("button", "community-soft-button", "ล้างช่องกรอก");
    cancel.type = "reset";
    formActions.append(save, cancel);
    form.append(formTitle, fullNameLabel, phoneLabel, houseLabel, formActions);
    if (loadError) {
      form.querySelectorAll("input, button").forEach(control => { control.disabled = true; });
    }
    const loadWarning = loadError
      ? el("p", "community-note apes-village-resident-load-error",
          "โหลดทะเบียนไม่สำเร็จ จึงซ่อนรายการไว้ก่อนเพื่อป้องกันการเข้าใจว่าฐานข้อมูลว่าง กรุณารีเฟรชหน้าเว็บหรือตรวจสอบการเชื่อมต่อ")
      : null;

    const search = el("input", "apes-group-registry-search");
    search.type = "search";
    search.maxLength = 120;
    search.placeholder = "ค้นหาชื่อ นามสกุล เบอร์โทร หรือบ้านเลขที่...";
    search.setAttribute("aria-label", "ค้นหาทะเบียนคนในหมู่บ้าน");
    const list = el("div", "apes-group-registry-list apes-village-resident-list");
    let editingId = null;

    const updateCount = () => {
      const label = "ทั้งหมด " + residentRows.length.toLocaleString("th-TH") + " ราย";
      count.textContent = label;
      toggle.textContent = panel.hidden
        ? "🏡 ทะเบียนคนในหมู่บ้าน (" + residentRows.length.toLocaleString("th-TH") + ")"
        : "ซ่อนทะเบียนคนในหมู่บ้าน";
    };
    const resetEditor = () => {
      editingId = null;
      form.reset();
      formTitle.textContent = "เพิ่มรายชื่อคนในหมู่บ้าน";
      save.textContent = "บันทึกรายชื่อ";
    };
    const drawRows = () => {
      const query = search.value.trim().toLocaleLowerCase("th-TH");
      const filtered = residentRows.filter(record => {
        const haystack = [record.full_name, record.phone_number, record.house_number]
          .filter(Boolean).join(" ").toLocaleLowerCase("th-TH");
        return !query || haystack.includes(query);
      });
      list.replaceChildren();
      if (loadError) {
        list.append(el("p", "community-empty", "ไม่สามารถยืนยันรายการทะเบียนได้ในขณะนี้"));
        return;
      }
      if (!filtered.length) {
        list.append(el("p", "community-empty", residentRows.length
          ? "ไม่พบรายชื่อที่ตรงกับคำค้นหา"
          : "ยังไม่มีรายชื่อในทะเบียน เริ่มเพิ่มข้อมูลคนในหมู่บ้านได้จากแบบฟอร์มด้านบน"));
        return;
      }
      filtered.forEach(record => {
        const row = el("article", "apes-group-registry-row apes-village-resident-row");
        const houseNo = el("span", "apes-group-registry-number", "บ้าน " + record.house_number);
        const copy = el("div", "apes-group-registry-copy");
        copy.append(el("strong", "", record.full_name));
        copy.append(el("small", "", record.phone_number || "ยังไม่ระบุเบอร์โทรศัพท์"));
        const actions = el("div", "apes-village-resident-row-actions");
        const edit = actionButton("แก้ไข", "edit-village-resident", "community-soft-button");
        edit.addEventListener("click", () => {
          editingId = record.id;
          fullName.value = record.full_name || "";
          phone.value = record.phone_number || "";
          house.value = record.house_number || "";
          formTitle.textContent = "แก้ไขข้อมูล: " + record.full_name;
          save.textContent = "บันทึกการแก้ไข";
          fullName.focus();
          form.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
        actions.append(edit);
        row.append(houseNo, copy, actions);
        list.append(row);
      });
    };
    search.addEventListener("input", drawRows);
    form.addEventListener("reset", () => {
      editingId = null;
      formTitle.textContent = "เพิ่มรายชื่อคนในหมู่บ้าน";
      save.textContent = "บันทึกรายชื่อ";
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const payload = {
        full_name: fullName.value.trim().replace(/\s+/g, " "),
        phone_number: phone.value.trim() || null,
        house_number: house.value.trim()
      };
      if (payload.full_name.length < 2 || !payload.house_number) {
        notify("กรุณากรอกชื่อ–นามสกุลและบ้านเลขที่ให้ครบ");
        return;
      }
      save.disabled = true;
      save.textContent = editingId ? "กำลังบันทึก..." : "กำลังเพิ่มรายชื่อ...";
      let response;
      try {
        if (editingId) {
          response = await client.from("apes_village_residents").update(payload)
            .eq("id", editingId).eq("group_id", group.id)
            .select("id,group_id,full_name,phone_number,house_number,created_at,updated_at").single();
        } else {
          response = await client.from("apes_village_residents").insert({
            ...payload, group_id: group.id, created_by: user.id
          }).select("id,group_id,full_name,phone_number,house_number,created_at,updated_at").single();
        }
      } catch (error) {
        console.warn("APES village resident save request failed:", error);
        notify("บันทึกไม่สำเร็จ เนื่องจากการเชื่อมต่อขัดข้อง กรุณาลองอีกครั้ง");
        save.disabled = false;
        save.textContent = editingId ? "บันทึกการแก้ไข" : "บันทึกรายชื่อ";
        return;
      }
      if (response.error) {
        notify((editingId ? "แก้ไข" : "เพิ่ม") + "ข้อมูลไม่สำเร็จ: " + response.error.message);
        save.disabled = false;
        save.textContent = editingId ? "บันทึกการแก้ไข" : "บันทึกรายชื่อ";
        return;
      }
      const saved = response.data;
      const wasEditing = Boolean(editingId);
      if (wasEditing) {
        const index = residentRows.findIndex(row => row.id === editingId);
        if (index >= 0) residentRows[index] = saved;
      } else {
        residentRows.push(saved);
      }
      residentRows.sort((a, b) =>
        String(a.house_number).localeCompare(String(b.house_number), "th") ||
        String(a.full_name).localeCompare(String(b.full_name), "th"));
      resetEditor();
      updateCount();
      drawRows();
      notify(wasEditing ? "แก้ไขข้อมูลเรียบร้อยแล้ว" : "เพิ่มรายชื่อเรียบร้อยแล้ว");
      save.disabled = false;
      save.textContent = "บันทึกรายชื่อ";
    });
    drawRows();
    panel.append(heading, note);
    if (loadWarning) panel.append(loadWarning);
    panel.append(form, search, list);
    toggle.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      toggle.textContent = panel.hidden
        ? "🏡 ทะเบียนคนในหมู่บ้าน (" + residentRows.length.toLocaleString("th-TH") + ")"
        : "ซ่อนทะเบียนคนในหมู่บ้าน";
      if (!panel.hidden) fullName.focus();
    });
    wrap.append(toggle, panel);
    return wrap;
  }

  function renderMemberRegistry(group, registryRows, profiles, members = [], specialRoles = []) {
    const wrap = el("section", "apes-group-registry-wrap");
    const activeRows = registryRows.filter(row => row.status === "active");
    const formerRows = registryRows.filter(row => row.status === "left");
    const toggle = actionButton(
      "📋 บัญชีรายชื่อสมาชิก (" + registryRows.length.toLocaleString("th-TH") + ")",
      "toggle-member-registry",
      "community-soft-button apes-group-registry-toggle"
    );
    const panel = el("section", "apes-group-registry-panel");
    panel.hidden = true;
    const heading = el("div", "community-management-heading");
    heading.append(
      el("h3", "", "บัญชีรายชื่อสมาชิก"),
      el("span", "community-count-chip", "ทั้งหมด " + registryRows.length.toLocaleString("th-TH") + " คน")
    );
    const stats = el("div", "apes-group-registry-stats");
    stats.append(
      el("span", "", "สมาชิกปัจจุบัน " + activeRows.length.toLocaleString("th-TH")),
      el("span", "", "อดีตสมาชิก " + formerRows.length.toLocaleString("th-TH"))
    );
    const search = el("input", "apes-group-registry-search");
    search.type = "search";
    search.maxLength = 100;
    search.placeholder = "ค้นหาชื่อหรือเลขทะเบียนสมาชิก...";
    search.setAttribute("aria-label", "ค้นหาบัญชีรายชื่อสมาชิก");
    const list = el("div", "apes-group-registry-list");
    const memberById = new Map(members.map(row => [row.user_id, row]));
    const specialRoleById = new Map(specialRoles.map(row => [row.user_id, row]));
    const drawRows = () => {
      const query = search.value.trim().toLocaleLowerCase("th-TH");
      const filtered = registryRows.filter(row => {
        const name = profileLabel(row.user_id, profiles);
        const number = String(row.member_no).padStart(4, "0");
        return !query || name.toLocaleLowerCase("th-TH").includes(query) ||
          number.includes(query) || ("สมาชิก " + number).includes(query);
      });
      list.replaceChildren();
      if (!filtered.length) {
        list.append(el("p", "community-empty", registryRows.length
          ? "ไม่พบสมาชิกที่ตรงกับคำค้นหา"
          : "ยังไม่มีข้อมูลทะเบียนสมาชิก"));
        return;
      }
      filtered.forEach(record => {
        const row = el("article", "apes-group-registry-row");
        const number = el("span", "apes-group-registry-number", "#" + String(record.member_no).padStart(4, "0"));
        const copy = el("div", "apes-group-registry-copy");
        const name = profileLabel(record.user_id, profiles);
        const member = memberById.get(record.user_id);
        const specialRole = specialRoleById.get(record.user_id);
        const roleText = specialRole?.position_title ||
          (member ? roleLabel(member.role) : "สิ้นสุดสมาชิกภาพ");
        copy.append(el("strong", "", name), el("small", "", roleText));
        const dates = el("small", "apes-group-registry-dates",
          "เข้ากลุ่ม " + shortDate(record.first_joined_at) +
          (record.status === "left" && record.left_at ? " · ออกจากกลุ่ม " + shortDate(record.left_at) : ""));
        copy.append(dates);
        const status = el("span", "apes-group-registry-status " + record.status,
          record.status === "active" ? "สมาชิกปัจจุบัน" : "อดีตสมาชิก");
        row.append(number, copy, status);
        list.append(row);
      });
    };
    search.addEventListener("input", drawRows);
    drawRows();
    panel.append(heading, stats, search, list);
    toggle.addEventListener("click", () => {
      panel.hidden = !panel.hidden;
      toggle.textContent = panel.hidden
        ? "📋 บัญชีรายชื่อสมาชิก (" + registryRows.length.toLocaleString("th-TH") + ")"
        : "ซ่อนบัญชีรายชื่อสมาชิก";
      if (!panel.hidden) search.focus();
    });
    wrap.append(toggle, panel);
    return wrap;
  }

  function renderMembers(group, members, profiles, ownMembership, isOwner, specialRoles = [], canAppointCrown = false, onAppointCrown = null) {
    const box = el("section", "community-management-panel");
    const head = el("div", "community-management-heading");
    head.append(el("h3", "", "สมาชิกในกลุ่ม"), el("span", "community-count-chip", members.length + " คน"));
    box.append(head);
    members.forEach(member => {
      const row = el("div", "community-member-row");
      const memberAvatar = el("span", "community-person-avatar", initials(profileLabel(member.user_id, profiles)));
      memberAvatar.dataset.apesProfileId = member.user_id; memberAvatar.classList.add("apes-profile-clickable");
      window.apesDecorateCareerAvatar?.(memberAvatar, profiles.careers?.get(member.user_id));
      const memberWebRole = profiles.webRoles?.get(member.user_id);
      const memberGroupRole = profiles.groupRoles?.get(member.user_id);
      if (memberGroupRole) window.apesInsignia?.decorateAvatar(memberAvatar, profiles.groupBadgeKeys?.get(member.user_id) || memberGroupRole, { ...(profiles.careers?.get(member.user_id) || {}), groupPositionTitle: profiles.groupPositionTitles?.get(member.user_id) });
      else if (!memberWebRole && profiles.promoMembers?.has(member.user_id)) window.apesInsignia?.decoratePromoAvatar(memberAvatar, profiles.careers?.get(member.user_id));
      const birthdayKey = profiles.westernZodiac?.get(member.user_id) || profiles.zodiacCrowns?.get(member.user_id);
       if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(memberAvatar, birthdayKey, { ...(profiles.careers?.get(member.user_id) || {}), id: member.user_id });
      row.append(memberAvatar);
      const copy = el("div", "community-person-copy");
      copy.dataset.apesProfileId = member.user_id; copy.classList.add("apes-profile-clickable");
      const memberName = el("b", "", profileLabel(member.user_id, profiles));
      const memberBadges = [];
      if (profiles.groupRoles?.has(member.user_id)) {
        const groupRoleKey = profiles.groupRoles.get(member.user_id);
        memberBadges.push(profiles.groupPositionTitles?.has(member.user_id)
          ? { role_key: profiles.groupBadgeKeys?.get(member.user_id) || groupRoleKey, competition_key: profiles.groupPositionTitles.get(member.user_id) }
          : (profiles.groupBadgeKeys?.get(member.user_id) || groupRoleKey));
      }
      memberBadges.push(...(profiles.trophies?.get(member.user_id) || []));
      window.apesInsignia?.appendBadges(memberName, memberBadges);
      const specialRole = specialRoles.find(row => row.user_id === member.user_id);
      copy.append(memberName, el("small", "", specialRole?.position_title || roleLabel(member.role)));
      row.append(copy);
      const actions = el("div", "community-inline-actions");
      const canRemoveMember = member.user_id !== user?.id && member.role === "member" &&
        (isOwner || ownMembership?.role === "moderator");
      const canRemoveModerator = isOwner && member.user_id !== user?.id && member.role === "moderator";
      if (canRemoveMember || canRemoveModerator) {
        const remove = actionButton("นำออก", "remove", "community-danger-button");
        remove.addEventListener("click", () => removeMember(group.id, member.user_id, remove));
        actions.append(remove);
      }
      if (canAppointCrown && member.user_id !== user?.id && member.user_id !== group.created_by) {
        const appoint = actionButton("👑 แต่งตั้งมงกุฎ", "appoint-group-crown", "community-primary-button");
        appoint.addEventListener("click", () => onAppointCrown?.(member.user_id));
        actions.append(appoint);
      }
      if (actions.childNodes.length) row.append(actions);
      box.append(row);
    });
    if (!members.length) box.append(el("p", "community-empty", "ยังไม่มีรายชื่อสมาชิก"));
    return box;
  }

  function renderPost(group, post, comments, reactions, media, profiles, manager, member, commentReactions = []) {
    const card = el("article", "community-post-card apes-feed-post-card");
    card.dataset.postId = post.id;
    const head = el("div", "community-post-head");
    const avatar = el("span", "community-person-avatar", initials(profileLabel(post.author_id, profiles)));
    avatar.dataset.apesProfileId = post.author_id; avatar.classList.add("apes-profile-clickable");
    const careerProfile = profiles.careers?.get(post.author_id);
    const hasGroupCrown = Boolean(profiles.groupRoles?.has(post.author_id));
    // Within any group, show that group's crown without stacking it over the APES-wide crown.
    // APES-wide crowns are intentionally suppressed inside group context.
    window.apesDecorateCareerAvatar?.(avatar, careerProfile);
    const authorWebRole = profiles.webRoles?.get(post.author_id);
    if (hasGroupCrown) window.apesInsignia?.decorateAvatar(avatar, profiles.groupBadgeKeys?.get(post.author_id) || profiles.groupRoles.get(post.author_id), { ...(careerProfile || {}), groupPositionTitle: profiles.groupPositionTitles?.get(post.author_id) });
    else if (!authorWebRole && profiles.promoMembers?.has(post.author_id)) window.apesInsignia?.decoratePromoAvatar(avatar, careerProfile);
    const birthdayKey = profiles.westernZodiac?.get(post.author_id) || profiles.zodiacCrowns?.get(post.author_id);
     if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(avatar, birthdayKey, { ...(careerProfile || {}), id: post.author_id });
    const author = el("div", "community-person-copy");
    author.dataset.apesProfileId = post.author_id; author.classList.add("apes-profile-clickable");
    const authorName = el("b", "", profileLabel(post.author_id, profiles));
    const authorBadges = [];
    if (!authorWebRole && (post.author_id === group.created_by || profiles.groupRoles?.get(post.author_id) === "group_owner")) authorBadges.push("group_owner");
    else if (profiles.groupRoles?.has(post.author_id)) {
      const roleKey = profiles.groupRoles.get(post.author_id);
      authorBadges.push(profiles.groupPositionTitles?.has(post.author_id)
        ? { role_key: profiles.groupBadgeKeys?.get(post.author_id) || roleKey, competition_key: profiles.groupPositionTitles.get(post.author_id) }
        : (profiles.groupBadgeKeys?.get(post.author_id) || roleKey));
    }
    authorBadges.push(...(profiles.trophies?.get(post.author_id) || []));
    window.apesInsignia?.appendBadges(authorName, authorBadges, careerProfile);
    author.append(authorName);
    author.append(el("small", "", shortDate(post.created_at) + (post.status === "pending" ? " · รออนุมัติ" : "")));
    if (post.status === "scheduled") author.append(el("small", "apes-scheduled-post-label", scheduledPostLabel(post.scheduled_at)));
    head.append(avatar, author);
    if (post.is_pinned) head.append(el("span", "community-pinned-label", "📌 ปักหมุด"));
    if (post.status === "pending") head.append(el("span", "community-pending-label", "รออนุมัติ"));
    if (post.status === "rejected") head.append(el("span", "community-pending-label", "ไม่อนุมัติ"));

    const ownsPost = user?.id === post.author_id;
    if (manager || ownsPost) {
      const remove = actionButton("ลบ", "delete-post", "community-post-delete");
      remove.addEventListener("click", () => deletePost(group.id, post.id, remove));
      head.append(remove);
    }
    card.append(head);
    const contentPanel = el("div", "community-post-content-panel");
    if (post.status === "pending" && manager) {
      const review = el("div", "community-post-review-actions");
      const approve = actionButton("อนุมัติโพสต์", "approve-post", "community-primary-button");
      const reject = actionButton("ปฏิเสธ", "reject-post", "community-danger-button");
      approve.addEventListener("click", () => reviewPost(post.id, true, approve, reject));
      reject.addEventListener("click", () => reviewPost(post.id, false, reject, approve));
      review.append(approve, reject);
      card.append(review);
    }
    if(post.body){
      const sticker=window.apesStickers?.parse(post.body);
      if(sticker){
        const rendered=window.apesStickers?.render(sticker);
        if(rendered){rendered.classList.add("community-post-sticker");contentPanel.append(rendered);}
        else contentPanel.append(el("p","community-post-body",post.body));
      }else contentPanel.append(window.apesCreateRichText?.(post.body,"community-post-body") || el("p","community-post-body",post.body));
    }
    if (media.length) {
      const imageGrid = el("div", "community-post-image-grid");
      media.forEach((item, index) => {
        if (GROUP_VIDEO_MIME_TYPES.includes(item.mime_type)) {
          const video = el("video", "community-post-video");
          video.src = item.signedUrl;
          video.controls = true;
          video.playsInline = true;
          video.preload = "metadata";
          video.setAttribute("aria-label", "วิดีโอประกอบโพสต์ " + (index + 1));
          imageGrid.append(video);
          return;
        }
        const link = el("button", "apes-feed-image-button community-post-image-link");
        link.type = "button";
        const image = el("img");
        image.src = item.signedUrl;
        image.alt = "ภาพประกอบโพสต์ " + (index + 1);
        image.loading = "lazy";
        image.decoding = "async";
        link.append(image);
        link.addEventListener("click", () => {
          if (window.apesShowFeedImage) window.apesShowFeedImage(item.signedUrl, image.alt);
          else window.open(item.signedUrl, "_blank", "noopener");
        });
        imageGrid.append(link);
      });
      contentPanel.append(imageGrid);
    }
    card.append(contentPanel);
    if (post.status === "published") {
      const actions = el("div", "community-post-actions");
      // Keep every reaction lookup scoped to this post. The group query loads
      // reactions for several posts at once, so filtering by user/type alone
      // can display a reaction selected on a different post.
      const postReactions = reactions.filter(row => row.post_id === post.id);
      let currentReaction = postReactions.find(row => row.user_id === user?.id)?.reaction || null;
      const summary = el("div", "community-reaction-summary");
      const renderReactionSummary = () => {
        summary.replaceChildren();
        REACTION_TYPES.forEach(type => {
          const count = postReactions.filter(row => row.reaction === type.value).length;
          if (count) summary.append(el("span", "community-reaction-count", type.emoji + " " + count));
        });
        summary.hidden = summary.childNodes.length === 0;
      };
      const pickerWrap = el("div", "community-reaction-control");
      const pickerToggle = actionButton(
        "🙂 แสดงความรู้สึก",
        "reaction-picker",
        "community-reaction-trigger"
      );
      pickerToggle.disabled = !member;
      pickerToggle.title = member ? "เลือกความรู้สึกต่อโพสต์นี้" : "เข้าร่วมกลุ่มก่อนแสดงความรู้สึก";
      const picker = el("div", "community-reaction-picker");
      picker.hidden = true;
      let reactionWritePending = false;
      const savePostReaction = async (nextReaction, button) => {
        if (reactionWritePending) return;
        reactionWritePending = true;
        pickerToggle.disabled = true;
        try {
          await toggleReaction(post.id, currentReaction, nextReaction, button, applyReaction);
        } finally {
          reactionWritePending = false;
          pickerToggle.disabled = !member;
        }
      };
      const renderReactionPicker = () => {
        picker.replaceChildren();
        REACTION_TYPES.forEach(type => {
          const option = actionButton(type.emoji + " " + type.label, "reaction-option", "community-reaction-option");
          option.title = type.label;
          option.addEventListener("click", () => savePostReaction(type.value, option));
          picker.append(option);
        });
        if (currentReaction) {
          const remove = actionButton("ยกเลิก", "reaction-remove", "community-reaction-remove");
          remove.addEventListener("click", () => savePostReaction(null, remove));
          picker.append(remove);
        }
      };
      const applyReaction = nextReaction => {
        const ownIndex = postReactions.findIndex(row => row.user_id === user?.id);
        if (ownIndex >= 0) postReactions.splice(ownIndex, 1);
        if (nextReaction) postReactions.push({ post_id: post.id, user_id: user.id, reaction: nextReaction });
        currentReaction = nextReaction;
        const selected = REACTION_TYPES.find(item => item.value === currentReaction);
        pickerToggle.textContent = selected ? selected.emoji + " " + selected.label : "🙂 แสดงความรู้สึก";
        pickerToggle.classList.toggle("selected", Boolean(selected));
        renderReactionSummary();
        renderReactionPicker();
        picker.hidden = true;
      };
      renderReactionSummary();
      renderReactionPicker();
      pickerToggle.addEventListener("click", () => { picker.hidden = !picker.hidden; });
      pickerWrap.append(pickerToggle, picker);
      actions.append(summary, pickerWrap);

      const share = actionButton("↗ แชร์", "share-post", "community-share-button");
      share.addEventListener("click", () => sharePost(group, post));
      actions.append(share);

      if (user && !ownsPost) {
        const report = actionButton("⚑ รายงาน", "report-post", "community-report-button");
        const reportForm = el("form", "community-inline-report");
        reportForm.hidden = true;
        const reason = el("select", "community-report-reason");
        reason.required = true;
        const placeholder = el("option", "", "เลือกเหตุผลที่รายงาน");
        placeholder.value = "";
        placeholder.disabled = true;
        placeholder.selected = true;
        reason.append(placeholder);
        REPORT_REASONS.forEach(([value, label]) => {
          const option = el("option", "", label);
          option.value = value;
          reason.append(option);
        });
        const details = el("textarea", "community-report-details");
        details.rows = 2;
        details.maxLength = 1000;
        details.placeholder = "อธิบายเพิ่มเติม (ไม่บังคับ)";
        const reportActions = el("div", "community-inline-report-actions");
        const cancel = actionButton("ยกเลิก", "cancel-report", "community-soft-button");
        cancel.addEventListener("click", () => { reportForm.hidden = true; reportForm.reset(); });
        const sendReport = el("button", "community-danger-button", "ส่งรายงาน");
        sendReport.type = "submit";
        reportActions.append(cancel, sendReport);
        reportForm.append(reason, details, reportActions);
        report.addEventListener("click", () => { reportForm.hidden = !reportForm.hidden; });
        reportForm.addEventListener("submit", event => {
          event.preventDefault();
          submitPostReport(group, post, reason.value, details.value, sendReport, reportForm);
        });
        actions.append(report);
        contentPanel.append(actions, reportForm);
      } else {
        contentPanel.append(actions);
      }
      const canManagePin = Boolean(manager || profiles.groupRoles?.get(user?.id) === "group_silver");
      if (canManagePin) {
        const pin = actionButton(post.is_pinned ? "📌 เลิกปักหมุด" : "📌 ปักหมุด",
          "pin", "community-pin-button");
        pin.addEventListener("click", () => togglePin(post.id, !post.is_pinned, pin));
        actions.append(pin);
      }
      contentPanel.append(actions);
      const thread = el("div", "community-comment-list");
      // Put newest comments first so a fresh comment is visible immediately.
      const rootComments = comments.filter(comment => !comment.parent_id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      const repliesByParent = new Map();
      comments.filter(comment => comment.parent_id).forEach(comment => {
        if (!repliesByParent.has(comment.parent_id)) repliesByParent.set(comment.parent_id, []);
        repliesByParent.get(comment.parent_id).push(comment);
      });
      repliesByParent.forEach(items => items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
      const commentReactionMap = new Map();
      commentReactions.forEach(reaction => {
        if (!commentReactionMap.has(reaction.comment_id)) commentReactionMap.set(reaction.comment_id, []);
        commentReactionMap.get(reaction.comment_id).push(reaction);
      });
      let visibleRoots = 1;
      const expandedReplies = new Set();
      const replyForms = new Set();
      let commentForm = null;
      let commentToggle = null;
      const getThreadCommentCount = () => rootComments.length +
        Array.from(repliesByParent.values()).reduce((sum, items) => sum + items.length, 0);
      const addThreadComment = comment => {
        if (comment.parent_id) {
          if (!repliesByParent.has(comment.parent_id)) repliesByParent.set(comment.parent_id, []);
          repliesByParent.get(comment.parent_id).unshift(comment);
          expandedReplies.add(comment.parent_id);
        } else {
          rootComments.unshift(comment);
          visibleRoots = 1;
        }
        renderThread();
      };
      const replaceThreadComment = (savedComment, pendingId) => {
        const items = savedComment.parent_id
          ? (repliesByParent.get(savedComment.parent_id) || [])
          : rootComments;
        const index = items.findIndex(item => item.id === pendingId);
        if (index >= 0) items.splice(index, 1, savedComment);
        else items.unshift(savedComment);
        items.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        renderThread();
      };
      const removeThreadComment = pendingId => {
        const rootIndex = rootComments.findIndex(item => item.id === pendingId);
        if (rootIndex >= 0) {
          rootComments.splice(rootIndex, 1);
          repliesByParent.delete(pendingId);
          replyForms.delete(pendingId);
          expandedReplies.delete(pendingId);
        }
        repliesByParent.forEach(items => {
          const index = items.findIndex(item => item.id === pendingId);
          if (index >= 0) items.splice(index, 1);
        });
        renderThread();
      };
      const updateThreadComment = (commentId, body) => {
        const allComments = rootComments.concat(...Array.from(repliesByParent.values()));
        const comment = allComments.find(item => item.id === commentId);
        if (comment) comment.body = body;
        const wrap = Array.from(thread.querySelectorAll("[data-comment-id]"))
          .find(node => node.dataset.commentId === commentId);
        const contentNode = wrap?.querySelector(".community-comment-rich-text");
        const paragraph = wrap?.querySelector(".community-comment-body p");
        if (contentNode) contentNode.replaceWith(window.apesCreateRichText?.(body, "community-comment-rich-text") || el("p", "", body));
        else if (paragraph) paragraph.replaceWith(window.apesCreateRichText?.(body, "community-comment-rich-text") || el("p", "", body));
      };
      const threadCommentCallbacks = {
        add: addThreadComment,
        replace: replaceThreadComment,
        remove: removeThreadComment,
        update: updateThreadComment,
        delete: removeThreadComment
      };
      const submissionCallbacks = parentId => ({
        onOptimistic: pendingComment => threadCommentCallbacks.add(pendingComment),
        onSuccess: (savedComment, pendingComment) => {
          threadCommentCallbacks.replace(savedComment, pendingComment.id);
          let currentInput = null;
          if (parentId) {
            const currentForm = Array.from(thread.querySelectorAll(".community-reply-form"))
              .find(form => form.dataset.parentCommentId === parentId);
            currentInput = currentForm?.querySelector("input");
          } else {
            currentInput = thread.querySelector("[data-root-comment-form='true'] input");
          }
          if (currentInput) currentInput.value = "";
        },
        onError: (pendingComment, originalContent) => {
          threadCommentCallbacks.remove(pendingComment.id);
          let currentInput = null;
          if (parentId) {
            const currentForm = Array.from(thread.querySelectorAll(".community-reply-form"))
              .find(form => form.dataset.parentCommentId === parentId);
            currentInput = currentForm?.querySelector("input");
          } else {
            currentInput = thread.querySelector("[data-root-comment-form='true'] input");
          }
          if (currentInput) {
            currentInput.value = /^\\[\\[APES_STICKER:[a-z0-9-]+\\]\\]$/.test(String(originalContent || "")) ? "" : originalContent;
            currentInput.focus();
          }
        }
      });
      threadCommentCallbacks.callbacksFor = submissionCallbacks;
      const renderThread = () => {
        thread.replaceChildren();
        if (commentToggle) commentToggle.textContent = "💬 ความคิดเห็น " + getThreadCommentCount();
        rootComments.slice(0, visibleRoots).forEach(comment => {
          thread.append(renderCommunityComment(group, post, comment, repliesByParent.get(comment.id) || [],
            profiles, manager, member, commentReactionMap, expandedReplies, replyForms, renderThread,
            threadCommentCallbacks));
        });
        if (rootComments.length > visibleRoots) {
          const more = actionButton("ดูความคิดเห็นก่อนหน้าอีก " + (rootComments.length - visibleRoots) + " รายการ", "more-comments", "community-comment-more");
          more.addEventListener("click", () => {
            visibleRoots = rootComments.length;
            renderThread();
          });
          thread.append(more);
        } else if (rootComments.length > 1) {
          const less = actionButton("ซ่อนความคิดเห็นก่อนหน้า", "less-comments", "community-comment-more");
          less.addEventListener("click", () => { visibleRoots = 1; renderThread(); });
          thread.append(less);
        }
        if (commentForm) thread.append(commentForm);
      };
      commentToggle = actionButton("💬 ความคิดเห็น " + getThreadCommentCount(),
        "toggle-comments", "community-comment-toggle");
      commentToggle.addEventListener("click", () => { thread.hidden = !thread.hidden; });
      thread.hidden = true;
      actions.append(commentToggle);
      if (member) {
        const form = el("form", "community-comment-form");
        form.dataset.rootCommentForm = "true";
        const input = el("input");
        input.type = "text"; input.maxLength = 1500; input.required = true;
        input.placeholder = "เขียนความคิดเห็น...";
        const send = el("button", "community-soft-button", "ส่ง");
        send.type = "submit";
        const stickerComposer = createStickerComposer(sticker => {
          return createComment(group.id, post.id, stickerBody(sticker.value), send, null, submissionCallbacks(null));
        }, client);
        form.append(input, send, stickerComposer);
        form.addEventListener("submit", event => {
          event.preventDefault();
          createComment(group.id, post.id, input.value, send, null, submissionCallbacks(null));
        });
        commentForm = form;
      }
      renderThread();
      card.append(thread);
    }
    return card;
  }

  function renderCommunityComment(group, post, comment, replies, profiles, manager, member,
    commentReactionMap, expandedReplies, replyForms, rerender, threadCallbacks) {
    const wrap = el("div", comment.parent_id ? "community-comment-reply" : "community-comment-item");
    wrap.dataset.commentId = comment.id;
    const row = el("div", "community-comment");
    const isPendingComment = String(comment.id).startsWith("pending-");
    const commentAvatar = el("span", "community-comment-avatar", initials(profileLabel(comment.author_id, profiles)));
    commentAvatar.dataset.apesProfileId = comment.author_id; commentAvatar.classList.add("apes-profile-clickable");
    const hasGroupCommentCrown = Boolean(profiles.groupRoles?.has(comment.author_id));
    // Within any group, show that group's crown without stacking it over the APES-wide crown.
    // APES-wide crowns are intentionally suppressed inside group context.
    window.apesDecorateCareerAvatar?.(commentAvatar, profiles.careers?.get(comment.author_id));
    const commentWebRole = profiles.webRoles?.get(comment.author_id);
    if (hasGroupCommentCrown) window.apesInsignia?.decorateAvatar(commentAvatar, profiles.groupBadgeKeys?.get(comment.author_id) || profiles.groupRoles.get(comment.author_id), { ...(profiles.careers?.get(comment.author_id) || {}), groupPositionTitle: profiles.groupPositionTitles?.get(comment.author_id) });
    else if (!commentWebRole && profiles.promoMembers?.has(comment.author_id)) window.apesInsignia?.decoratePromoAvatar(commentAvatar, profiles.careers?.get(comment.author_id));
    const birthdayKey = profiles.westernZodiac?.get(comment.author_id) || profiles.zodiacCrowns?.get(comment.author_id);
     if (birthdayKey) window.apesInsignia?.decorateBirthdayAvatar(commentAvatar, birthdayKey, { ...(profiles.careers?.get(comment.author_id) || {}), id: comment.author_id });
    row.append(commentAvatar);
    const body = el("div", "community-comment-body");
    const commentAuthor = el("b", "", profileLabel(comment.author_id, profiles));
    commentAuthor.dataset.apesProfileId = comment.author_id; commentAuthor.classList.add("apes-profile-clickable");
    const commentBadges = [];
    if (!commentWebRole && (comment.author_id === group.created_by || profiles.groupRoles?.get(comment.author_id) === "group_owner")) commentBadges.push("group_owner");
    else if (profiles.groupRoles?.has(comment.author_id)) {
      const roleKey = profiles.groupRoles.get(comment.author_id);
      commentBadges.push(profiles.groupPositionTitles?.has(comment.author_id)
        ? { role_key: profiles.groupBadgeKeys?.get(comment.author_id) || roleKey, competition_key: profiles.groupPositionTitles.get(comment.author_id) }
        : (profiles.groupBadgeKeys?.get(comment.author_id) || roleKey));
    }
    commentBadges.push(...(profiles.trophies?.get(comment.author_id) || []));
    const commentCareer = profiles.careers?.get(comment.author_id);
    window.apesInsignia?.appendBadges(commentAuthor, commentBadges, commentCareer);
    body.append(commentAuthor);
    const sticker = stickerFromBody(comment.body);
    if (sticker) {
      const momoSticker = window.apesStickers?.get(sticker.value);
      if (momoSticker) {
        body.append(window.apesStickers.render(momoSticker));
      } else {
        const stickerView = el("div", "community-comment-sticker");
        stickerView.append(
          el("span", "community-comment-sticker-art", sticker.emoji),
          el("small", "", sticker.label)
        );
        body.append(stickerView);
      }
    } else if (!/^\\[\\[APES_STICKER:[a-z0-9-]+\\]\\]$/.test(String(comment.body || ""))) {
      body.append(window.apesCreateRichText?.(comment.body, "community-comment-rich-text") || el("p", "", comment.body));
    }
    row.append(body);
    if (!isPendingComment && user?.id === comment.author_id) {
      const edit = actionButton("แก้ไข", "edit-comment", "community-comment-edit");
      edit.addEventListener("click", () => editCommunityComment(group.id, comment.id, comment.body, edit,
        body => threadCallbacks.update(comment.id, body)));
      row.append(edit);
    }
    if (!isPendingComment && (user?.id === comment.author_id || manager)) {
      const del = actionButton("ลบ", "delete-comment", "community-comment-delete");
      del.addEventListener("click", () => deleteComment(group.id, comment.id, del,
        () => threadCallbacks.delete(comment.id)));
      row.append(del);
    }
    wrap.append(row);
    const commentReactionRows = commentReactionMap.get(comment.id) || [];
    let currentCommentReaction = commentReactionRows.find(item => item.user_id === user?.id)?.reaction || null;
    let reactionWritePending = false;
    const reactionSummary = el("div", "community-comment-reaction-summary");
    const reactionWrap = el("div", "community-comment-reaction-control");
    const reactionToggle = actionButton("🙂 แสดงความรู้สึก", "comment-reaction-picker",
      "community-comment-reaction-trigger");
    reactionToggle.disabled = !member || isPendingComment;
    reactionToggle.title = member ? "เลือกความรู้สึกต่อความคิดเห็นนี้" : "เข้าร่วมกลุ่มก่อนแสดงความรู้สึก";
    const reactionPicker = el("div", "community-comment-reaction-picker");
    reactionPicker.hidden = true;
    const renderCommentReactionSummary = () => {
      reactionSummary.replaceChildren();
      COMMENT_REACTION_TYPES.forEach(type => {
        const count = commentReactionRows.filter(row => row.reaction === type.value).length;
        if (count) reactionSummary.append(el("span", "community-comment-reaction-count",
          type.emoji + " " + count.toLocaleString("th-TH")));
      });
      reactionSummary.hidden = reactionSummary.childNodes.length === 0;
    };
    const renderCommentReactionPicker = () => {
      reactionPicker.replaceChildren();
      COMMENT_REACTION_TYPES.forEach(type => {
        const option = actionButton(type.emoji + " " + type.label, "comment-reaction-option",
          "community-comment-reaction-option");
        option.addEventListener("click", () => {
          const nextReaction = currentCommentReaction === type.value ? null : type.value;
          saveCommentReaction(nextReaction, option);
        });
        reactionPicker.append(option);
      });
      if (currentCommentReaction) {
        const remove = actionButton("ยกเลิกความรู้สึก", "remove-comment-reaction",
          "community-comment-reaction-remove");
        remove.addEventListener("click", () => saveCommentReaction(null, remove));
        reactionPicker.append(remove);
      }
    };
    const applyCommentReaction = nextReaction => {
      const ownIndex = commentReactionRows.findIndex(row => row.user_id === user?.id);
      if (ownIndex >= 0) commentReactionRows.splice(ownIndex, 1);
      if (nextReaction) {
        commentReactionRows.push({
          comment_id: comment.id, user_id: user.id, reaction: nextReaction
        });
      }
      currentCommentReaction = nextReaction;
      const selected = COMMENT_REACTION_TYPES.find(item => item.value === nextReaction);
      reactionToggle.textContent = selected ? selected.emoji + " " + selected.label : "🙂 แสดงความรู้สึก";
      reactionToggle.classList.toggle("selected", Boolean(selected));
      renderCommentReactionSummary();
      renderCommentReactionPicker();
    };
    const saveCommentReaction = async (nextReaction, option) => {
      if (reactionWritePending || !member || isPendingComment) return;
      reactionWritePending = true;
      reactionToggle.disabled = true;
      try {
        const saved = await toggleCommentReaction(
          comment.id, currentCommentReaction, nextReaction, option, applyCommentReaction
        );
        if (saved) reactionPicker.hidden = true;
      } finally {
        reactionWritePending = false;
        reactionToggle.disabled = !member || isPendingComment;
      }
    };
    renderCommentReactionSummary();
    renderCommentReactionPicker();
    const selectedReaction = COMMENT_REACTION_TYPES.find(item => item.value === currentCommentReaction);
    if (selectedReaction) {
      reactionToggle.textContent = selectedReaction.emoji + " " + selectedReaction.label;
      reactionToggle.classList.add("selected");
    }
    reactionToggle.addEventListener("click", () => {
      reactionPicker.hidden = !reactionPicker.hidden;
    });
    reactionWrap.append(reactionToggle, reactionPicker);
    const reactionTools = el("div", "community-comment-tools community-comment-reaction-tools");
    reactionTools.append(reactionSummary, reactionWrap);
    wrap.append(reactionTools);
    if (!comment.parent_id) {
      const tools = el("div", "community-comment-tools");
      const reply = actionButton("ตอบกลับ", "reply-comment", "community-comment-reply-button");
      reply.disabled = !member || isPendingComment;
      reply.addEventListener("click", () => {
        if (replyForms.has(comment.id)) replyForms.delete(comment.id);
        else replyForms.add(comment.id);
        rerender();
      });
      tools.append(reply);
      if (replies.length) {
        tools.append(el("span", "community-comment-reply-count", replies.length + " คำตอบ"));
      }
      wrap.append(tools);
      if (replyForms.has(comment.id) && member) {
        const replyForm = el("form", "community-comment-form community-reply-form");
        replyForm.dataset.parentCommentId = comment.id;
        const input = el("input");
        input.type = "text"; input.maxLength = 1500; input.required = true;
        input.placeholder = "เขียนคำตอบ...";
        const send = el("button", "community-soft-button", "ตอบ");
        send.type = "submit";
        const submitReply = content => createComment(
          group.id, post.id, content, send, comment.id, threadCallbacks.callbacksFor(comment.id)
        );
        const stickerComposer = createStickerComposer(sticker => submitReply(stickerBody(sticker.value)), client);
        replyForm.append(input, send, stickerComposer);
        replyForm.addEventListener("submit", event => {
          event.preventDefault();
          submitReply(input.value);
        });
        wrap.append(replyForm);
      }
      if (replies.length) {
        const shown = expandedReplies.has(comment.id) ? replies : replies.slice(0, 2);
        const replyList = el("div", "community-comment-replies");
        shown.forEach(item => replyList.append(renderCommunityComment(group, post, item, [],
          profiles, manager, member, commentReactionMap, expandedReplies, replyForms, rerender, threadCallbacks)));
        wrap.append(replyList);
        if (replies.length > 2) {
          const toggle = actionButton(expandedReplies.has(comment.id)
            ? "ซ่อนคำตอบ" : "ดูคำตอบทั้งหมด " + replies.length + " รายการ",
          "toggle-replies", "community-comment-more");
          toggle.addEventListener("click", () => {
            if (expandedReplies.has(comment.id)) expandedReplies.delete(comment.id);
            else expandedReplies.add(comment.id);
            rerender();
          });
          wrap.append(toggle);
        }
      }
    }
    return wrap;
  }

  async function editCommunityComment(groupId, commentId, oldBody, button, onUpdated) {
    const nextBody = window.prompt("แก้ไขความคิดเห็น", oldBody);
    if (nextBody === null) return;
    const body = nextBody.trim();
    if (!body) { notify("ความคิดเห็นต้องไม่เป็นข้อความว่าง"); return; }
    if (body.length > 1500) { notify("ความคิดเห็นยาวได้สูงสุด 1,500 ตัวอักษร"); return; }
    button.disabled = true;
    const { error } = await client.from("community_group_post_comments")
      .update({ body }).eq("id", commentId).eq("author_id", user.id);
    if (error) {
      notify("แก้ไขความคิดเห็นไม่สำเร็จ: " + error.message);
      button.disabled = false;
      return;
    }
    onUpdated?.(body);
    notify("แก้ไขความคิดเห็นแล้ว");
    button.disabled = false;
  }

  async function reviewPost(postId, approve, button, otherButton) {
    button.disabled = true; otherButton.disabled = true;
    const { error } = await client.rpc("review_community_group_post", {
      p_post_id: postId, p_approve: approve
    });
    if (error) notify("จัดการโพสต์ไม่สำเร็จ: " + error.message);
    else notify(approve ? "อนุมัติโพสต์แล้ว" : "ปฏิเสธโพสต์แล้ว");
    await loadGroup(activeGroupId);
  }

  async function toggleJoinRequest(group, request, button) {
    if (!user) { notify("กรุณาเข้าสู่ระบบก่อน"); return; }
    button.disabled = true;
    let error;
    if (request?.status === "pending") {
      ({ error } = await client.from("community_group_join_requests").delete()
        .eq("group_id", group.id).eq("user_id", user.id));
    } else {
      ({ error } = await client.from("community_group_join_requests").insert({
        group_id: group.id, user_id: user.id
      }));
    }
    if (error) notify("ดำเนินการไม่สำเร็จ: " + error.message);
    else notify(request?.status === "pending" ? "ยกเลิกคำขอแล้ว" : "ส่งคำขอเข้าร่วมกลุ่มแล้ว");
    await loadGroup(group.id);
  }

  async function joinPublicGroup(groupId, button) {
    if (!user) { notify("กรุณาเข้าสู่ระบบก่อน"); return; }
    button.disabled = true;
    const { error } = await client.from("community_group_members").insert({
      group_id: groupId, user_id: user.id, role: "member"
    });
    if (error) notify("เข้าร่วมกลุ่มไม่สำเร็จ: " + error.message);
    else notify("เข้าร่วมกลุ่มเรียบร้อยแล้ว");
    await loadGroup(groupId);
    refreshDirectory();
  }

  async function leaveGroup(groupId, button) {
    if (!user) return;
    if (!window.confirm("ต้องการออกจากกลุ่มนี้หรือไม่?")) return;
    button.disabled = true;
    const { error } = await client.from("community_group_members").delete()
      .eq("group_id", groupId).eq("user_id", user.id);
    if (error) notify("ออกจากกลุ่มไม่สำเร็จ: " + error.message);
    else notify("ออกจากกลุ่มแล้ว");
    await loadGroup(groupId);
    refreshDirectory();
  }

  async function uploadGroupAsset(group, field, file, button) {
    if (!user?.id || group.created_by !== user.id) {
      notify("เฉพาะเจ้าของกลุ่มเท่านั้นที่เปลี่ยนรูปกลุ่มได้");
      return;
    }
    if (!file || !["image/jpeg","image/png","image/webp"].includes(file.type)) {
      notify("รองรับเฉพาะรูป JPG, PNG และ WebP");
      return;
    }
    if (file.size < 1 || file.size > 5 * 1024 * 1024) {
      notify("รูปกลุ่มต้องมีขนาดไม่เกิน 5 MB");
      return;
    }

    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const imageKind = field === "cover_image_path" ? "cover" : "avatar";
    const newPath = group.id + "/" + imageKind + "-" + crypto.randomUUID() + "." + extension;
    const previousPath = group[field];
    const originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = "กำลังอัปโหลด...";
    let uploaded = false;
    try {
      const { error: uploadError } = await client.storage.from("apes-group-assets").upload(newPath, file, {
        cacheControl: "3600", upsert: false, contentType: file.type
      });
      if (uploadError) throw uploadError;
      uploaded = true;

      const { data: updatedGroup, error: updateError } = await client.from("community_groups")
        .update(field === "cover_image_path"
          ? { [field]: newPath, cover_image_position_x: 50, cover_image_position_y: 50 }
          : { [field]: newPath })
        .eq("id", group.id)
        .eq("created_by", user.id)
        .select("id")
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updatedGroup) throw new Error("บันทึกรูปกลุ่มไม่สำเร็จ กรุณาตรวจสอบสิทธิ์เจ้าของกลุ่ม");

      if (previousPath) {
        const { error: removeError } = await client.storage.from("apes-group-assets").remove([previousPath]);
        if (removeError) console.warn("Could not remove previous group image:", removeError);
      }
      notify(imageKind === "cover" ? "เปลี่ยนภาพปกกลุ่มแล้ว" : "เปลี่ยนรูปประจำกลุ่มแล้ว");
      await loadGroup(group.id);
    } catch (error) {
      console.error("APES group image upload failed:", error);
      if (uploaded) {
        const { error: cleanupError } = await client.storage.from("apes-group-assets").remove([newPath]);
        if (cleanupError) console.error("Could not clean up failed group image:", cleanupError);
      }
      notify(error?.message || "อัปโหลดรูปกลุ่มไม่สำเร็จ");
    } finally {
      button.disabled = false;
      button.textContent = originalLabel;
    }
  }

  async function deleteSpecialAnnouncement(groupId, announcement, post, button) {
    if (!user || !button || button.disabled) return;
    if (!window.confirm("ต้องการลบประกาศนี้ใช่หรือไม่?")) return;
    button.disabled = true;
    try {
      const { data: mediaRows, error: mediaReadError } = await client.from("community_group_post_media")
        .select("id,object_path").eq("post_id", post.id).eq("group_id", groupId);
      if (mediaReadError) throw mediaReadError;
      const { error: announcementError } = await client.from("apes_special_group_announcements")
        .delete().eq("group_id", groupId).eq("post_id", announcement.post_id);
      if (announcementError) throw announcementError;
      if (mediaRows?.length) {
        const { error: mediaDeleteError } = await client.from("community_group_post_media").delete()
          .eq("post_id", post.id).eq("group_id", groupId);
        if (mediaDeleteError) throw mediaDeleteError;
        const { error: storageError } = await client.storage.from("apes-group-media").remove(mediaRows.map(row => row.object_path));
        if (storageError) console.warn("Could not remove announcement image files:", storageError);
      }
      const { error: postError } = await client.from("community_group_posts").delete().eq("id", post.id).eq("group_id", groupId);
      if (postError) throw postError;
      notify("ลบประกาศแล้ว");
      await loadGroup(groupId);
    } catch (error) {
      console.error("Delete APES special announcement failed:", error);
      notify(error?.message || "ลบประกาศไม่สำเร็จ");
      button.disabled = false;
    }
  }

  async function createGroupPost(groupId, body, mediaItems, button, announcementInput = null) {
    const content = String(body || "").trim();
    const attachments = Array.isArray(mediaItems) ? mediaItems : [];
    if (!user || (!content && !attachments.length)) {
      notify("กรุณาเข้าสู่ระบบและเขียนข้อความหรือแนบไฟล์ก่อน");
      return false;
    }
    if (attachments.length > MAX_GROUP_POST_ATTACHMENTS) {
      notify("แนบได้สูงสุด 5 ไฟล์ต่อโพสต์");
      return false;
    }
    if (attachments.filter(item => item.kind === "video").length > 1) {
      notify("หนึ่งโพสต์แนบวิดีโอได้ 1 คลิป");
      return false;
    }
    let scheduledAt;
    try { scheduledAt = scheduledAtFromInput(detail.querySelector(".apes-schedule-input")); }
    catch (error) { notify(error.message); return false; }
    if (announcementInput?.checked && scheduledAt) {
      notify("ประกาศจากเหล่าผู้นำต้องเผยแพร่ทันที ไม่สามารถตั้งเวลาได้ในรุ่นนี้");
      return false;
    }
    button.disabled = true;
    button.textContent = scheduledAt ? "กำลังตั้งเวลา..." : "กำลังเผยแพร่...";
    let postId = null;
    let savedPost = null;
    const uploadedPaths = [];
    const hasVideo = attachments.some(item => item.kind === "video");
    try {
      // Keep persistence failures separate from a later UI refresh failure.
      // A successful post must never be deleted just because rendering the feed fails.
      try {
        const { data: post, error: postError } = await client.from("community_group_posts")
          .insert({ group_id: groupId, author_id: user.id, body: content, scheduled_at: scheduledAt, publish_ready: !(scheduledAt && attachments.length) })
          .select("id,status,scheduled_at").single();
        if (postError) throw postError;
        postId = post.id;
        savedPost = post;
        const mediaRows = [];
        for (const item of attachments) {
          const file = item.file;
          const isVideo = GROUP_VIDEO_MIME_TYPES.includes(file.type);
          const allowedTypes = isVideo ? GROUP_VIDEO_MIME_TYPES : GROUP_IMAGE_MIME_TYPES;
          if (!allowedTypes.includes(file.type)) throw new Error("พบไฟล์แนบที่ไม่รองรับ");
          const maxBytes = isVideo ? MAX_GROUP_POST_VIDEO_BYTES : 5 * 1024 * 1024;
          if (file.size < 1 || file.size > maxBytes) {
            throw new Error(isVideo ? "วิดีโอต้องมีขนาดไม่เกิน 50 MB" : "แต่ละรูปต้องมีขนาดไม่เกิน 5 MB");
          }
          if (isVideo) {
            const duration = await getVideoDurationSeconds(file);
            if (!duration || duration > MAX_GROUP_POST_VIDEO_SECONDS) {
              throw new Error("วิดีโอต้องเล่นได้และมีความยาวไม่เกิน 60 วินาที");
            }
          }
          const extension = file.type === "image/jpeg" ? "jpg"
            : file.type === "image/png" ? "png"
            : file.type === "image/webp" ? "webp"
            : file.type === "video/mp4" ? "mp4" : "webm";
          const fileName = crypto.randomUUID() + "." + extension;
          const objectPath = groupId + "/" + postId + "/" + fileName;
          const { error: uploadError } = await client.storage.from("apes-group-media").upload(objectPath, file, {
            cacheControl: "3600", upsert: false, contentType: file.type
          });
          if (uploadError) throw uploadError;
          uploadedPaths.push(objectPath);
          mediaRows.push({
            post_id: postId, group_id: groupId, uploaded_by: user.id,
            object_path: objectPath, mime_type: file.type, byte_size: file.size
          });
        }
        if (mediaRows.length) {
          const { error: mediaError } = await client.from("community_group_post_media").insert(mediaRows);
          if (mediaError) throw mediaError;
          if (scheduledAt) {
            const { error: readyError } = await client.rpc("mark_community_group_post_ready", { p_post_id: postId });
            if (readyError) throw readyError;
          }
        }
        if (announcementInput?.checked) {
          if (post.status !== "published") throw new Error("โพสต์นี้ยังไม่เผยแพร่ จึงยังเพิ่มในกล่องประกาศไม่ได้");
          const { error: announcementError } = await client.from("apes_special_group_announcements").insert({
            post_id: postId, group_id: groupId,
            position_title: announcementInput.dataset.positionTitle || "ประกาศจากผู้นำ",
            announced_by: user.id
          });
          if (announcementError) throw announcementError;
        }
      } catch (error) {
        console.error("Create APES group post persistence failed:", error);
        if (uploadedPaths.length) {
          const { error: cleanupError } = await client.storage.from("apes-group-media").remove(uploadedPaths);
          if (cleanupError) console.error("Could not clean up failed group media:", cleanupError);
        }
        if (postId) {
          const { error: cleanupPostError } = await client.from("community_group_posts").delete().eq("id", postId);
          if (cleanupPostError) console.error("Could not clean up failed group post:", cleanupPostError);
        }
        notify(error?.message || "เผยแพร่โพสต์ไม่สำเร็จ");
        return false;
      }

      notify(scheduledAt
        ? "บันทึกโพสต์แล้ว จะเผยแพร่ตามเวลาที่ตั้งไว้" + (savedPost.status === "pending" ? " หลังผู้ดูแลอนุมัติ" : "")
        : savedPost.status === "pending" ? "ส่งโพสต์เข้าคิวรอผู้ดูแลอนุมัติแล้ว"
        : hasVideo ? "เผยแพร่โพสต์พร้อมวิดีโอแล้ว"
        : attachments.length ? "เผยแพร่โพสต์พร้อมรูปภาพแล้ว" : "ส่งโพสต์เข้ากลุ่มแล้ว");
      attachments.forEach(item => { if (item.previewUrl) URL.revokeObjectURL(item.previewUrl); });
      const scheduleInput = detail.querySelector(".apes-schedule-input");
      if (scheduleInput) { scheduleInput.value = ""; setupScheduleInput(scheduleInput); }
      if (announcementInput) announcementInput.checked = false;

      try {
        await loadGroup(groupId);
      } catch (refreshError) {
        console.error("APES group post saved, but refreshing the group view failed:", refreshError);
        notify("โพสต์บันทึกแล้ว แต่โหลดรายการใหม่ไม่สำเร็จ กรุณารีเฟรชหน้า โพสต์จะไม่ถูกลบ");
      }
      return true;
    } finally {
      button.disabled = false;
      button.textContent = "เผยแพร่โพสต์";
    }
  }

  async function createComment(groupId, postId, body, button, parentId = null, callbacks = null) {
    const content = String(body || "").trim();
    if (!user || !content || button.disabled) return false;
    const pendingComment = {
      id: "pending-" + crypto.randomUUID(),
      post_id: postId,
      parent_id: parentId,
      author_id: user.id,
      body: content,
      created_at: new Date().toISOString()
    };
    button.disabled = true;
    callbacks?.onOptimistic?.(pendingComment);
    const { data, error } = await client.from("community_group_post_comments").insert({
      post_id: postId, parent_id: parentId, author_id: user.id, body: content
    }).select("id,post_id,parent_id,author_id,body,created_at").single();
    if (error || !data) {
      const failure = error || new Error("ไม่สามารถยืนยันข้อมูลความคิดเห็นที่บันทึกได้");
      console.error("APES comment create failed:", failure);
      callbacks?.onError?.(pendingComment, content);
      if (!(await refreshGroupAfterDeniedWrite(failure))) notify("ส่งความคิดเห็นไม่สำเร็จ: " + failure.message);
      button.disabled = false;
      return false;
    }
    callbacks?.onSuccess?.(data, pendingComment);
    notify(parentId ? "ส่งคำตอบแล้ว" : "ส่งความคิดเห็นแล้ว");
    button.disabled = false;
    return true;
  }

  async function toggleCommentReaction(commentId, currentReaction, nextReaction, button, onChange) {
    if (!user) { notify("กรุณาเข้าสู่ระบบก่อน"); return false; }
    button.disabled = true;
    onChange?.(nextReaction);
    const table = client.from("community_group_post_comment_reactions");
    let response;

    if (nextReaction === null) {
      response = await table.delete()
        .eq("comment_id", commentId).eq("user_id", user.id);
    } else if (currentReaction) {
      response = await table.update({ reaction: nextReaction })
        .eq("comment_id", commentId).eq("user_id", user.id)
        .select("reaction").maybeSingle();
      if (!response.error && !response.data) {
        response = await table.insert({
          comment_id: commentId, user_id: user.id, reaction: nextReaction
        });
      }
    } else {
      response = await table.insert({
        comment_id: commentId, user_id: user.id, reaction: nextReaction
      });
      if (response.error?.code === "23505") {
        response = await table.update({ reaction: nextReaction })
          .eq("comment_id", commentId).eq("user_id", user.id)
          .select("reaction").maybeSingle();
      }
    }

    if (response.error) {
      console.error("APES comment reaction failed:", response.error);
      onChange?.(currentReaction);
      if (!(await refreshGroupAfterDeniedWrite(response.error))) {
        notify("บันทึกความรู้สึกคอมเมนต์ไม่สำเร็จ: " + response.error.message);
      }
      button.disabled = false;
      return false;
    }
    button.disabled = false;
    return true;
  }

  async function toggleReaction(postId, currentReaction, nextReaction, button, onChange) {
    if (!user) { notify("กรุณาเข้าสู่ระบบก่อน"); return; }
    button.disabled = true;
    onChange?.(nextReaction);
    const table = client.from("community_group_post_reactions");
    let response;

    if (nextReaction === null) {
      response = await table.delete()
        .eq("post_id", postId).eq("user_id", user.id);
    } else if (currentReaction) {
      // The authenticated role is intentionally allowed to UPDATE only the
      // reaction column. Avoid upsert here because its conflict path can try
      // to update post_id/user_id too, which are deliberately not writable.
      response = await table.update({ reaction: nextReaction })
        .eq("post_id", postId).eq("user_id", user.id)
        .select("reaction").maybeSingle();

      // Recover if this view was stale and the existing reaction was removed
      // in another tab before the update reached the database.
      if (!response.error && !response.data) {
        response = await table.insert({
          post_id: postId, user_id: user.id, reaction: nextReaction
        });
      }
    } else {
      response = await table.insert({
        post_id: postId, user_id: user.id, reaction: nextReaction
      });

      // A second tab may have created the row after this page was rendered.
      // In that case, update only the permitted reaction column.
      if (response.error?.code === "23505") {
        response = await table.update({ reaction: nextReaction })
          .eq("post_id", postId).eq("user_id", user.id)
          .select("reaction").maybeSingle();
      }
    }

    if (response.error) {
      console.error("APES reaction write failed:", response.error);
      onChange?.(currentReaction);
      if (!(await refreshGroupAfterDeniedWrite(response.error))) {
        notify("บันทึกความรู้สึกไม่สำเร็จ: " + response.error.message);
      }
      button.disabled = false;
      return false;
    }
    button.disabled = false;
  }

  async function sharePost(group, post) {
    const url = location.origin + location.pathname + location.search +
      "#group=" + encodeURIComponent(group.id) + "&post=" + encodeURIComponent(post.id);
    const payload = { title: group.name + " — APES", text: (post.body || "โพสต์จากกลุ่ม APES").slice(0, 180), url };
    try {
      if (navigator.share) {
        await navigator.share(payload);
        notify("แชร์โพสต์แล้ว");
        return;
      }
    } catch (error) {
      if (error?.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      notify("คัดลอกลิงก์โพสต์แล้ว นำไปแชร์ได้เลย");
    } catch (_) {
      notify("ไม่สามารถคัดลอกลิงก์ได้ กรุณาคัดลอกจากแถบที่อยู่");
    }
  }

  async function submitPostReport(group, post, reason, details, button, form) {
    if (!user) { notify("กรุณาเข้าสู่ระบบก่อนรายงาน"); return; }
    if (!reason) { notify("กรุณาเลือกเหตุผลที่รายงาน"); return; }
    button.disabled = true;
    button.textContent = "กำลังส่ง...";
    const { error } = await client.from("community_group_post_reports").insert({
      post_id: post.id,
      reporter_id: user.id,
      reason,
      details: String(details || "").trim() || null
    });
    if (error) {
      if (error.code === "23505") notify("คุณเคยรายงานโพสต์นี้แล้ว");
      else if (error.message?.includes("daily_report_limit_reached")) notify("วันนี้คุณส่งรายงานครบ 20 รายการแล้ว");
      else notify("ส่งรายงานไม่สำเร็จ: " + error.message);
    } else {
      notify("ส่งรายงานให้ทีมแอดมินแล้ว ขอบคุณที่ช่วยดูแลชุมชน");
      form.reset();
      form.hidden = true;
    }
    button.disabled = false;
    button.textContent = "ส่งรายงาน";
  }

  async function togglePin(postId, pinned, button) {
    button.disabled = true;
    const { error } = await client.rpc("set_community_group_post_pinned", {
      p_post_id: postId, p_pinned: pinned
    });
    if (error) notify("เปลี่ยนสถานะปักหมุดไม่สำเร็จ: " + error.message);
    else notify(pinned ? "ปักหมุดโพสต์แล้ว" : "นำโพสต์ออกจากหมุดแล้ว");
    await loadGroup(activeGroupId);
  }

  async function deletePost(groupId, postId, button) {
    if (!window.confirm("ต้องการลบโพสต์นี้หรือไม่?")) return;
    button.disabled = true;
    const mediaResponse = await client.from("community_group_post_media")
      .select("object_path").eq("post_id", postId);
    if (mediaResponse.error) {
      notify("ตรวจสอบไฟล์แนบก่อนลบโพสต์ไม่สำเร็จ: " + mediaResponse.error.message);
      button.disabled = false;
      return;
    }
    const paths = (mediaResponse.data || []).map(item => item.object_path);
    if (paths.length) {
      const { error: storageError } = await client.storage.from("apes-group-media").remove(paths);
      if (storageError) {
        notify("ลบไฟล์แนบไม่สำเร็จ จึงยังไม่ลบโพสต์: " + storageError.message);
        button.disabled = false;
        return;
      }
    }
    const { error } = await client.from("community_group_posts").delete().eq("id", postId);
    if (error) notify("ลบโพสต์ไม่สำเร็จ: " + error.message);
    else {
      notify("ลบโพสต์และไฟล์แนบแล้ว");
      broadcastGroupPostDeleted(groupId);
    }
    await loadGroup(groupId);
  }

  async function deleteComment(groupId, commentId, button, onDeleted) {
    button.disabled = true;
    const { error } = await client.from("community_group_post_comments").delete().eq("id", commentId);
    if (error) {
      notify("ลบความคิดเห็นไม่สำเร็จ: " + error.message);
      button.disabled = false;
      return;
    }
    onDeleted?.();
    notify("ลบความคิดเห็นแล้ว");
  }

  async function reviewRequest(groupId, userId, approve, button, otherButton) {
    button.disabled = true; otherButton.disabled = true;
    const { error } = await client.rpc("review_community_group_join_request", {
      p_group_id: groupId, p_user_id: userId, p_approve: approve
    });
    if (error) notify("จัดการคำขอไม่สำเร็จ: " + error.message);
    else notify(approve ? "อนุมัติสมาชิกแล้ว" : "ปฏิเสธคำขอแล้ว");
    await loadGroup(groupId);
    refreshDirectory();
  }

  async function changeMemberRole(groupId, memberId, role, button) {
    button.disabled = true;
    const { error } = await client.from("community_group_members").update({ role })
      .eq("group_id", groupId).eq("user_id", memberId);
    if (error) notify("เปลี่ยนบทบาทไม่สำเร็จ: " + error.message);
    else notify(role === "moderator" ? "แต่งตั้งผู้ดูแลแล้ว" : "เปลี่ยนกลับเป็นสมาชิกแล้ว");
    await loadGroup(groupId);
  }

  async function removeMember(groupId, memberId, button) {
    if (!window.confirm("ต้องการนำสมาชิกคนนี้ออกจากกลุ่มหรือไม่?")) return;
    button.disabled = true;
    const { error } = await client.from("community_group_members").delete()
      .eq("group_id", groupId).eq("user_id", memberId);
    if (error) notify("นำสมาชิกออกไม่สำเร็จ: " + error.message);
    else notify("นำสมาชิกออกจากกลุ่มแล้ว");
    await loadGroup(groupId);
  }

  async function refreshDirectory() {
    const tab = document.querySelector('.section-tab[data-view="groups"]');
    if (tab && tab.classList.contains("active")) {
      tab.click();
      setDirectoryVisible(true);
    }
  }

  async function syncUser() {
    user = typeof window.apesGetVerifiedUser === "function"
      ? await window.apesGetVerifiedUser()
      : await client.auth.getUser().then(({ data, error }) => error ? null : data?.user || null);
    if (user) {
      profileName = user.user_metadata?.display_name || user.user_metadata?.full_name ||
        user.email?.split("@")[0] || "สมาชิก APES";
    } else {
      profileName = "สมาชิก APES";
    }
    if (activeGroupId) loadGroup(activeGroupId);
  }

  if (list && detail) {
    const observer = new MutationObserver(() => decorateGroupCards());
    observer.observe(list, { childList: true, subtree: true });
    decorateGroupCards();
    list.addEventListener("click", event => {
      const button = event.target.closest("[data-action='open'][data-group-id]");
      if (button) openGroupFromDirectory(button.dataset.groupId);
    });
    detail.addEventListener("click", event => {
      const button = event.target.closest("[data-action='back']");
      if (button) closeGroup();
    });
  }

  window.addEventListener("hashchange", () => {
    const match = location.hash.match(/^#group=([^&]+)/);
    if (match) openGroup(decodeURIComponent(match[1]), false);
    else if (activeGroupId) closeGroup();
  });
  client.auth.onAuthStateChange((_event, session) => {
    user = session?.user || null;
    profileName = user?.user_metadata?.display_name || user?.user_metadata?.full_name ||
      user?.email?.split("@")[0] || "สมาชิก APES";
    if (activeGroupId) loadGroup(activeGroupId);
  });
  syncUser().then(() => {
    decorateGroupCards();
    const match = location.hash.match(/^#group=([^&]+)/);
    if (match) openGroup(decodeURIComponent(match[1]), false);
  }).catch(error => console.warn("APES Community initialization:", error));
})();