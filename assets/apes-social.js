(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  const toast = message => {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 3000);
  };
  const initials = value => (String(value || "A").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("") || "A").toUpperCase();
  client.auth.getUser().then(({data,error}) => {
    if (error || !data.user) return;
    const user = data.user;
    const name = user.user_metadata?.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "สมาชิก APES";
    const mark = initials(name);
    $("topName").textContent = name;
    $("leftName").textContent = name;
    $("leftEmail").textContent = user.email || "สมาชิก APES";
    $("topAvatar").textContent = mark;
    $("profileAvatar").textContent = mark;
    $("composerAvatar").textContent = mark;
  });
  $("logoutButton").addEventListener("click", async () => {
    $("logoutButton").disabled = true;
    const {error} = await client.auth.signOut({scope:"local"});
    if (error) { toast("ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง"); $("logoutButton").disabled = false; }
    else location.replace("index.html");
  });
  $("profileButton").addEventListener("click", () => toast("จัดการโปรไฟล์สมาชิกได้จากศูนย์สมาชิก APES"));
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
    const avatar = document.createElement("div"); avatar.className = "avatar"; avatar.textContent = $("topAvatar").textContent;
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