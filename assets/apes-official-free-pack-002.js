(() => {
  "use strict";

  const PACK = {
    id: "apes-official-free-002",
    title: "APES Sticker Moments",
    description: "16 สติกเกอร์ชุดใหม่จาก APES ONE สำหรับส่งความรู้สึกในแชตและคอมเมนต์",
    basePath: "assets/apes-sticker-free-002/",
    atlasFile: "atlas.avif",
    stickers: [
      { name: "เยี่ยมเลย!", row: 1, col: 0 },
      { name: "ขอบคุณนะ", row: 1, col: 1 },
      { name: "555+", row: 1, col: 2 },
      { name: "รับทราบครับ!", row: 1, col: 3 },
      { name: "ฝันดีนะ", row: 2, col: 0 },
      { name: "เศร้าเลย", row: 2, col: 1 },
      { name: "โกรธแล้วนะ!", row: 2, col: 2 },
      { name: "สู้ๆ นะ!", row: 2, col: 3 },
      { name: "พักก่อนนะ", row: 3, col: 0 },
      { name: "จุ๊บๆ", row: 3, col: 1 },
      { name: "หืม?", row: 3, col: 2 },
      { name: "โอเคเลย", row: 3, col: 3 },
      { name: "ไปก่อนนะ!", row: 4, col: 0 },
      { name: "รอแป๊บนะ", row: 4, col: 1 },
      { name: "รักนะ", row: 4, col: 2 },
      { name: "เท่เลย!", row: 4, col: 3 }
    ]
  };

  let atlasPromise = null;
  let atlasObjectUrl = null;
  const objectUrls = new Set();
  const $ = id => document.getElementById(id);

  async function loadAtlas() {
    if (atlasPromise) return atlasPromise;
    atlasPromise = (async () => {
      const response = await fetch(PACK.basePath + PACK.atlasFile, { cache: "force-cache" });
      if (!response.ok) throw new Error("โหลดภาพสติกเกอร์ไม่สำเร็จ");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      atlasObjectUrl = url;
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("เบราว์เซอร์ไม่สามารถเปิดภาพสติกเกอร์ได้"));
        image.src = url;
      });
      if (image.naturalWidth !== 900 || image.naturalHeight !== 780) {
        throw new Error("ขนาดภาพต้นฉบับไม่ถูกต้อง");
      }
      return image;
    })().catch(error => {
      atlasPromise = null;
      throw error;
    });
    return atlasPromise;
  }

  async function makeStickerBlob(item) {
    const source = await loadAtlas();
    const canvas = document.createElement("canvas");
    canvas.width = 300;
    canvas.height = 260;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("เบราว์เซอร์ไม่รองรับ Canvas");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, item.col * 225, (item.row - 1) * 195, 225, 195, 0, 0, 300, 260);
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("แปลงภาพ PNG ไม่สำเร็จ")), "image/png");
    });
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  async function openPack() {
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", PACK.title);
    dialog.style.cssText = [
      "max-width:min(920px,96vw)", "width:96vw", "max-height:90vh",
      "overflow:auto", "background:#0d2016", "color:#eef8ef",
      "border:1px solid #49674f", "border-radius:18px", "padding:18px"
    ].join(";");

    const close = make("button", "", "ปิด");
    close.type = "button";
    close.style.cssText = "float:right;padding:8px 14px;border-radius:9px;border:1px solid #47634c;background:#1a3824;color:white;cursor:pointer";
    close.addEventListener("click", () => dialog.close());

    const heading = make("h2", "", PACK.title);
    heading.style.cssText = "margin:4px 0 6px;color:#f2d27a";
    const intro = make("p", "", "เลือกดาวน์โหลดสติกเกอร์แต่ละภาพได้ฟรี · PNG พื้นหลังโปร่งใส · 300 × 260 px");
    intro.style.cssText = "color:#bdd2c1;font-size:13px;line-height:1.6;margin:0 0 16px";
    const grid = make("div", "");
    grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:12px;clear:both";
    dialog.append(close, heading, intro, grid);
    document.body.append(dialog);
    dialog.addEventListener("close", () => {
      objectUrls.forEach(url => URL.revokeObjectURL(url));
      objectUrls.clear();
      // Keep the atlas object URL alive: the storefront card uses it after the dialog closes.
      dialog.remove();
    });
    dialog.showModal();

    try {
      await loadAtlas();
      for (const item of PACK.stickers) {
        const card = make("article", "");
        card.style.cssText = "background:#132b1c;border:1px solid #35533d;border-radius:12px;padding:9px;text-align:center;min-width:0";
        const preview = make("div", "");
        preview.style.cssText = "aspect-ratio:300/260;display:grid;place-items:center;background:#0b1b12;border-radius:8px;overflow:hidden";
        const label = make("div", "", item.name);
        label.style.cssText = "font-size:12px;font-weight:900;color:#f2d27a;margin:8px 0;min-height:20px";
        const button = make("button", "", "ดาวน์โหลด PNG");
        button.type = "button";
        button.style.cssText = "width:100%;padding:9px 6px;border:0;border-radius:8px;background:#24462f;color:#f2d27a;font-size:12px;font-weight:900;cursor:pointer";
        button.addEventListener("click", async () => {
          button.disabled = true;
          button.textContent = "กำลังเตรียมไฟล์…";
          try {
            const blob = await makeStickerBlob(item);
            const url = URL.createObjectURL(blob);
            objectUrls.add(url);
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = String(PACK.stickers.indexOf(item) + 1).padStart(2, "0") + "-" +
              item.name.replace(/[^\u0E00-\u0E7F\w-]+/g, "-") + ".png";
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            button.textContent = "ดาวน์โหลดแล้ว";
          } catch (error) {
            button.textContent = error.message || "ดาวน์โหลดไม่สำเร็จ";
            button.disabled = false;
          }
        });
        const previewBlob = await makeStickerBlob(item);
        const previewUrl = URL.createObjectURL(previewBlob);
        objectUrls.add(previewUrl);
        const image = document.createElement("img");
        image.src = previewUrl;
        image.alt = item.name;
        image.style.cssText = "width:100%;height:100%;object-fit:contain";
        preview.append(image);
        card.append(preview, label, button);
        grid.append(card);
      }
    } catch (error) {
      grid.replaceChildren(make("div", "market-empty", error.message || "โหลดสติกเกอร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"));
    }
  }

  function buildCard() {
    const card = make("article", "sticker-card");
    card.id = "apesOfficialFree002Card";
    const cover = make("div", "sticker-cover");
    cover.style.cssText = "background:#10251a";
    const image = document.createElement("img");
    image.alt = "ตัวอย่าง APES Sticker Moments";
    image.loading = "lazy";
    image.style.cssText = "width:100%;height:100%;object-fit:contain;padding:8px";
    cover.append(image);
    loadAtlas().then(source => {
      if (image.isConnected) image.src = source.src;
    }).catch(() => {
      if (image.isConnected) image.alt = "ชุดสติกเกอร์ APES Everyday Moments";
    });

    const body = make("div", "sticker-card-body");
    body.append(make("h3", "", PACK.title), make("p", "", PACK.description));
    const meta = make("div", "sticker-meta");
    meta.append(make("span", "", "APES ONE · OFFICIAL"));
    meta.append(make("strong", "sticker-price", "ฟรี"));
    const actions = make("div", "sticker-actions");
    const button = make("button", "", "ดูและดาวน์โหลด");
    button.type = "button";
    button.addEventListener("click", openPack);
    actions.append(button);
    body.append(meta, actions);
    card.append(cover, body);
    return card;
  }

  function syncCard() {
    const grid = $("stickerPackGrid");
    if (!grid) return;
    const officialTab = document.querySelector('[data-market="official"][aria-pressed="true"]');
    const isOfficial = Boolean(officialTab);
    let card = $("apesOfficialFree002Card");

    if (!isOfficial) {
      if (card) card.remove();
      return;
    }
    if (!card) card = buildCard();
    if (card.parentElement !== grid) grid.prepend(card);
  }

  window.addEventListener("pagehide", () => {
    if (atlasObjectUrl) URL.revokeObjectURL(atlasObjectUrl);
    objectUrls.forEach(url => URL.revokeObjectURL(url));
    objectUrls.clear();
  }, { once: true });

  function init() {
    const grid = $("stickerPackGrid");
    if (!grid) return;
    const observer = new MutationObserver(() => syncCard());
    observer.observe(grid, { childList: true });
    document.querySelectorAll("[data-market]").forEach(tab => {
      tab.addEventListener("click", () => requestAnimationFrame(syncCard));
    });
    syncCard();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();