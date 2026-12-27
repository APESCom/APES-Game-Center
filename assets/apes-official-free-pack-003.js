(() => {
  "use strict";

  const PACK = {
    id: "apes-official-free-003",
    title: "น้องปันปัน · คำอวยพร",
    description: "16 สติกเกอร์คำอวยพรจากน้องปันปัน ใช้ฟรีใน APES ONE",
    basePath: "assets/apes-sticker-free-003-hi/",
    parts: ["atlas.avif"],
    atlasWidth: 1520,
    atlasHeight: 1080,
    cellWidth: 380,
    cellHeight: 270,
    stickers: [
      { name: "สุขสันต์วันเกิด", row: 1, col: 0 },
      { name: "ขอให้โชคดีตลอดปี", row: 1, col: 1 },
      { name: "สวัสดีปีใหม่", row: 1, col: 2 },
      { name: "สุขสันต์วันสงกรานต์", row: 1, col: 3 },
      { name: "สุขสันต์วันคริสต์มาส", row: 2, col: 0 },
      { name: "สุขสันต์วันวาเลนไทน์", row: 2, col: 1 },
      { name: "สุขสันต์วันแม่", row: 2, col: 2 },
      { name: "สุขสันต์วันพ่อ", row: 2, col: 3 },
      { name: "ขอให้สุขภาพแข็งแรง", row: 3, col: 0 },
      { name: "ขอให้ร่ำรวย", row: 3, col: 1 },
      { name: "ขอให้สมหวังทุกประการ", row: 3, col: 2 },
      { name: "ขอแสดงความยินดี", row: 3, col: 3 },
      { name: "ขอให้เดินทางปลอดภัย", row: 4, col: 0 },
      { name: "เริ่มต้นใหม่อย่างสดใส", row: 4, col: 1 },
      { name: "ขอให้มีความสุขทุกวัน", row: 4, col: 2 },
      { name: "บุญรักษาพระคุ้มครอง", row: 4, col: 3 }
    ]
  };

  let atlasPromise = null;
  let atlasObjectUrl = null;
  const objectUrls = new Set();
  const $ = id => document.getElementById(id);

  async function loadAtlas() {
    if (atlasPromise) return atlasPromise;
    atlasPromise = (async () => {
      const parts = await Promise.all(PACK.parts.map(async name => {
        const response = await fetch(PACK.basePath + name, { cache: "force-cache" });
        if (!response.ok) throw new Error("โหลดภาพสติกเกอร์ไม่สำเร็จ: " + name);
        return name.endsWith(".avif") ? await response.blob() : (await response.text()).trim();
      }));
      let blob;
      if (parts.length === 1 && parts[0] instanceof Blob) {
        blob = parts[0];
      } else {
        const binary = atob(parts.join(""));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        blob = new Blob([bytes], { type: "image/avif" });
      }
      const url = URL.createObjectURL(blob);
      atlasObjectUrl = url;
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("เบราว์เซอร์ไม่สามารถเปิดภาพสติกเกอร์ได้"));
        image.src = url;
      });
      if (image.naturalWidth !== PACK.atlasWidth || image.naturalHeight !== PACK.atlasHeight) {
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
    canvas.width = PACK.cellWidth;
    canvas.height = PACK.cellHeight;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new Error("เบราว์เซอร์ไม่รองรับ Canvas");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, item.col * PACK.cellWidth, (item.row - 1) * PACK.cellHeight, PACK.cellWidth, PACK.cellHeight, 0, 0, PACK.cellWidth, PACK.cellHeight);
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
      "overflow:auto", "background:#fffdf7", "color:#2b2107",
      "border:1px solid #e2c56b", "border-radius:18px", "padding:18px"
    ].join(";");

    const close = make("button", "", "ปิด");
    close.type = "button";
    close.style.cssText = "float:right;padding:8px 14px;border-radius:9px;border:1px solid #d4ae00;background:#f7cc05;color:#2b2107;cursor:pointer";
    close.addEventListener("click", () => dialog.close());

    const heading = make("h2", "", PACK.title);
    heading.style.cssText = "margin:4px 0 6px;color:#2b2107";
    const intro = make("p", "", "ชุดนี้ใช้ฟรีใน APES ONE เลือกใช้ในโพสต์ คอมเมนต์ และแชตได้ทันที ไม่ต้องดาวน์โหลดไฟล์");
    intro.style.cssText = "color:#5b6e61;font-size:13px;line-height:1.6;margin:0 0 16px";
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
        card.style.cssText = "background:#fff9e9;border:1px solid #e8eee9;border-radius:12px;padding:9px;text-align:center;min-width:0";
        const preview = make("div", "");
        preview.style.cssText = "aspect-ratio:380/270;display:grid;place-items:center;background:#ffffff;border-radius:8px;overflow:hidden";
        const label = make("div", "", item.name);
        label.style.cssText = "font-size:12px;font-weight:900;color:#2b2107;margin:8px 0;min-height:20px";
        const button = make("div", "apes-sticker-ready-badge", "✓ พร้อมใช้ใน APES");
        button.setAttribute("role", "status");
        button.style.cssText = "width:100%;box-sizing:border-box;padding:9px 6px;border-radius:8px;background:#f7cc05;color:#382b08;font-size:12px;font-weight:900";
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
    card.id = "apesOfficialFree003Card";
    const cover = make("div", "sticker-cover");
    cover.style.cssText = "background:#ffffff";
    const image = document.createElement("img");
    image.alt = "ตัวอย่างสติกเกอร์น้องปันปัน";
    image.loading = "lazy";
    image.style.cssText = "width:100%;height:100%;object-fit:contain;padding:8px";
    cover.append(image);
    loadAtlas().then(source => {
      if (image.isConnected) image.src = source.src;
    }).catch(() => {
      if (image.isConnected) image.alt = "ชุดสติกเกอร์น้องปันปัน";
    });

    const body = make("div", "sticker-card-body");
    body.append(make("h3", "", PACK.title), make("p", "", PACK.description));
    const meta = make("div", "sticker-meta");
    meta.append(make("span", "", "APES ONE · OFFICIAL"));
    meta.append(make("strong", "sticker-price", "ฟรี"));
    const actions = make("div", "sticker-actions");
    const button = make("button", "", "ดูสติกเกอร์ในชุด");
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
    let card = $("apesOfficialFree003Card");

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