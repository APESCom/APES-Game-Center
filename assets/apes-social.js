(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  let currentUser = null;
  let toastTimer = null;
  const toast = message => {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 3000);
  };
  const initials = value => (String(value || "A").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("") || "A").toUpperCase();
  function setAvatar(url, name) {
    const targets = [$("topAvatar"), $("profileAvatar"), $("composerAvatar")];
    targets.forEach(node => {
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
    });
  }
  function setCover(url) {\n    const cover = $("profileCover");\n    const image = $("coverImage");\n    if (url) { image.src = url; image.hidden = false; cover.classList.add("has-cover-image"); }\n    else { image.removeAttribute("src"); image.hidden = true; cover.classList.remove("has-cover-image"); }\n  }\n  function setCoverStatus(message, kind) {\n    const node = $("coverUploadStatus");\n    if (!node) return;\n    node.textContent = message;\n    node.dataset.kind = kind || "info";\n  }\n  function setAvatarStatus(message, kind) {
    const node = $("avatarUploadStatus");
    node.textContent = message;
    node.dataset.kind = kind || "info";
  }
  client.auth.getUser().then(async ({data,error}) => {
    if (error || !data.user) return;
    currentUser = data.user;
    const user = currentUser;
    const name = user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "สมาชิก APES";
    $("topName").textContent = name;
    $("leftName").textContent = name;
    $("leftEmail").textContent = user.email || "สมาชิก APES";
    setAvatar(user.user_metadata?.avatar_url || "", name);\n    setCover(user.user_metadata?.cover_url || "");
    await loadWalletSummary(user.id);
  });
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
  $("changeCoverButton").addEventListener("click", () => $("coverFileInput").click());
  $("coverFileInput").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!currentUser) { toast("กรุณาเข้าสู่ระบบใหม่อีกครั้ง"); event.target.value = ""; return; }
    const allowed = ["image/jpeg","image/png","image/webp"];
    if (!allowed.includes(file.type)) { toast("รองรับเฉพาะ JPG, PNG หรือ WebP"); event.target.value = ""; return; }
    if (file.size > 2 * 1024 * 1024) { toast("ภาพหน้าปกต้องมีขนาดไม่เกิน 2 MB"); event.target.value = ""; return; }
    const button = $("changeCoverButton");
    button.disabled = true;
    button.textContent = "กำลังอัปโหลด…";
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = currentUser.id + "/cover." + ext;
      const { error: uploadError } = await client.storage.from("avatars").upload(path, file, {
        cacheControl: "3600", upsert: true, contentType: file.type
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = client.storage.from("avatars").getPublicUrl(path);
      const coverUrl = publicData.publicUrl + "?v=" + Date.now();
      const { data: updated, error: updateError } = await client.auth.updateUser({ data: { cover_url: coverUrl } });
      if (updateError) throw updateError;
      currentUser = updated.user || currentUser;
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
  $("profileButton").addEventListener("click", () => $("avatarFileInput").click());
  $("avatarFileInput").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!currentUser) { setAvatarStatus("กรุณาเข้าสู่ระบบใหม่อีกครั้ง", "error"); return; }
    const allowed = ["image/jpeg","image/png","image/webp"];
    if (!allowed.includes(file.type)) { setAvatarStatus("รองรับเฉพาะ JPG, PNG หรือ WebP", "error"); event.target.value=""; return; }
    if (file.size > 2 * 1024 * 1024) { setAvatarStatus("ไฟล์ใหญ่เกิน 2 MB กรุณาเลือกรูปที่เล็กลง", "error"); event.target.value=""; return; }
    const button = $("changeAvatarButton");
    button.disabled = true;
    button.textContent = "กำลังอัปโหลด…";
    setAvatarStatus("กำลังบันทึกรูปโปรไฟล์ของคุณ…", "info");
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = currentUser.id + "/avatar." + ext;
      const { error: uploadError } = await client.storage.from("avatars").upload(path, file, {
        cacheControl: "3600", upsert: true, contentType: file.type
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
  document.querySelectorAll(".section-tab").forEach(button => button.addEventListener("click", () => {
    document.querySelectorAll(".section-tab").forEach(x=>x.classList.toggle("active",x===button));
    document.querySelectorAll(".view-panel").forEach(panel=>panel.classList.toggle("active",panel.id==="view-"+button.dataset.view));
    window.scrollTo({top:0,behavior:"smooth"});
  }));
  document.querySelectorAll(".like-button").forEach(button => button.addEventListener("click", () => {
    const count = button.querySelector("b");
    const liked = button.classList.toggle("liked");
    button.firstChild.textContent = liked ? "♥ " : "♡ ";
    count.textContent = String(Math.max(0, Number(count.textContent) + (liked ? 1 : -1)));
  }));
  document.querySelectorAll(".comment-button").forEach(button => button.addEventListener("click", () => toast("ระบบแสดงความคิดเห็นกำลังอยู่ในขั้นตอนพัฒนา")));
  document.querySelectorAll("[data-message]").forEach(button => button.addEventListener("click", () => toast(button.dataset.message)));
  $("previewPost").addEventListener("click", () => {
    const text = $("postText").value.trim();
    if (!text) { toast("พิมพ์ข้อความก่อนแสดงตัวอย่างโพสต์"); $("postText").focus(); return; }
    const userName = $("topName").textContent;
    const card = document.createElement("article");
    card.className = "post-card card searchable";
    const head = document.createElement("div"); head.className = "post-head";
    const avatar = document.createElement("div"); avatar.className = "avatar";
    const avatarImage = currentUser?.user_metadata?.avatar_url;
    if (avatarImage) { const img=document.createElement("img"); img.src=avatarImage; img.alt=""; avatar.append(img); avatar.classList.add("has-avatar-image"); }
    else avatar.textContent = initials(userName);
    const author = document.createElement("div"); author.className = "post-author";
    const name = document.createElement("b"); name.textContent = userName;
    const meta = document.createElement("span"); meta.textContent = "ตัวอย่างโพสต์ · ยังไม่เผยแพร่";
    author.append(name,meta); head.append(avatar,author);
    const body = document.createElement("div"); body.className = "post-body";
    const paragraph = document.createElement("p"); paragraph.textContent = text; body.append(paragraph);
    const actions = document.createElement("div"); actions.className = "post-actions";
    const note = document.createElement("span"); note.className = "post-reach"; note.textContent = "แสดงเฉพาะตัวอย่างในหน้านี้";
    actions.append(note); card.append(head,body,actions);
    $("feedList").prepend(card); $("postText").value = "";
    $("postNotice").textContent = "เพิ่มตัวอย่างไว้ด้านบนแล้ว — ยังไม่ได้บันทึกหรือเผยแพร่ไปยังสมาชิกคนอื่น";
    toast("แสดงตัวอย่างโพสต์แล้ว");
  });
  $("globalSearch").addEventListener("input", event => {
    const term = event.target.value.trim().toLowerCase();
    const active = document.querySelector(".view-panel.active");
    if (!active) return;
    active.querySelectorAll(".searchable,.community-card,.mini-game,.market-card,.page-feature").forEach(item => {
      item.hidden = !!term && !item.textContent.toLowerCase().includes(term);
    });
  });
})();