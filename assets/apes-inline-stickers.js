(() => {
  "use strict";

  const BASE = "assets/apes-sticker-free-001/";
  const PARTS = [
    "atlas-00.b64", "atlas-01.b64", "atlas-02.b64", "atlas-03.b64",
    "atlas-04.b64", "atlas-05.b64", "atlas-06.b64", "atlas-06b.b64", "atlas-07.b64"
  ];
  const STICKERS = [
    ["สุขสันต์วันเกิด",1,0],["สุดยอด",1,1],["เยี่ยมเลย",1,2],["ยินดีด้วยน๊าาา",1,3],
    ["น่าโมโห",2,0],["สู้สู้",2,1],["เป็นกำลังใจให้นะ",2,2],["สวัสดีปีใหม่",2,3],
    ["ขอบคุณจร้า",3,0],["เสียใจด้วยนะ",3,1],["ขอราคาด้วย",3,2],["เท่าไร",3,3],["น่าสน",4,0]
  ].map(([label,row,col],index) => ({
    value: "apes-free-001-" + String(index + 1).padStart(2,"0"),
    label, row, col
  }));
  let atlasPromise = null;
  const imageCache = new Map();
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = String(value);
    return node;
  };

  async function loadAtlas() {
    if (!atlasPromise) {
      atlasPromise = Promise.all(PARTS.map(async name => {
        const response = await fetch(BASE + name, { cache: "force-cache" });
        if (!response.ok) throw new Error("โหลดสติกเกอร์ APES ไม่สำเร็จ");
        return (await response.text()).trim();
      })).then(parts => {
        const binary = atob(parts.join(""));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        const url = URL.createObjectURL(new Blob([bytes], { type: "image/avif" }));
        const image = new Image();
        return new Promise((resolve,reject) => {
          image.onload = () => resolve({ image, url });
          image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("เปิดภาพสติกเกอร์ APES ไม่ได้")); };
          image.src = url;
        });
      }).catch(error => { atlasPromise = null; throw error; });
    }
    return atlasPromise;
  }

  function stickerImage(sticker) {
    if (!imageCache.has(sticker.value)) {
      imageCache.set(sticker.value, loadAtlas().then(({image}) => {
        const canvas = document.createElement("canvas");
        canvas.width = 300; canvas.height = 260;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas ไม่พร้อมใช้งาน");
        context.drawImage(image, sticker.col * 225, (sticker.row - 1) * 195, 225, 195, 0, 0, 300, 260);
        return canvas.toDataURL("image/png");
      }));
    }
    return imageCache.get(sticker.value);
  }

  function createPicker({ onChoose, buttonLabel = "🎨 APES" } = {}) {
    const wrap = make("span", "community-sticker-composer apes-sticker-picker-wrap");
    const toggle = make("button", "community-sticker-toggle", buttonLabel);
    toggle.type = "button";
    toggle.setAttribute("aria-label","เลือกสติกเกอร์ APES");
    toggle.setAttribute("aria-expanded","false");
    const picker = make("div","community-sticker-picker apes-sticker-picker-panel");
    picker.hidden = true;
    picker.setAttribute("role","group");
    picker.setAttribute("aria-label","สติกเกอร์ APES ฟรี");
    const status = make("small","","เลือกสติกเกอร์ที่ต้องการส่ง");
    status.style.cssText = "grid-column:1/-1;text-align:center;color:#607080;font-size:10px;padding:4px";
    picker.append(status);
    let loading = false;
    toggle.addEventListener("click", async () => {
      picker.hidden = !picker.hidden;
      toggle.setAttribute("aria-expanded",String(!picker.hidden));
      if (picker.hidden || picker.dataset.loaded === "true" || loading) return;
      loading = true;
      status.textContent = "กำลังโหลดสติกเกอร์…";
      try {
        const entries = await Promise.all(STICKERS.map(async sticker => ({
          sticker, src: await stickerImage(sticker)
        })));
        picker.replaceChildren();
        entries.forEach(({sticker,src}) => {
          const option = make("button","community-sticker-option");
          option.type = "button";
          option.title = sticker.label;
          const art = make("span","community-sticker-option-art");
          const img = make("img");
          img.src = src; img.alt = sticker.label;
          img.loading = "lazy"; img.decoding = "async";
          img.style.cssText = "display:block;width:100%;height:54px;object-fit:contain";
          art.append(img);
          option.append(art,make("small","",sticker.label));
          option.addEventListener("click",() => {
            if (typeof onChoose === "function") onChoose({ ...sticker });
            picker.hidden = true;
            toggle.setAttribute("aria-expanded","false");
          });
          picker.append(option);
        });
        picker.dataset.loaded = "true";
      } catch (error) {
        status.textContent = error?.message || "โหลดสติกเกอร์ไม่สำเร็จ";
      } finally {
        loading = false;
      }
    });
    wrap.append(toggle,picker);
    return wrap;
  }

  function parse(body) {
    const match = String(body || "").trim().match(/^\[\[APES_STICKER:(apes-free-001-\d{2})\]\]$/);
    return match ? get(match[1]) : null;
  }
  function get(value) {
    return STICKERS.find(item => item.value === value) || null;
  }
  function render(sticker) {
    const item = sticker && get(sticker.value);
    if (!item) return null;
    const view = make("div","community-comment-sticker apes-official-comment-sticker");
    const art = make("span","community-comment-sticker-art");
    const img = make("img");
    img.alt = item.label;
    img.loading = "lazy"; img.decoding = "async";
    img.style.cssText = "display:block;width:min(180px,42vw);height:auto;object-fit:contain";
    art.append(img);
    view.append(art,make("small","",item.label));
    stickerImage(item).then(src => { if (img.isConnected) img.src = src; })
      .catch(() => { if (img.isConnected) img.alt = item.label + " (โหลดภาพไม่สำเร็จ)"; });
    return view;
  }

  window.apesStickers = Object.freeze({ createPicker, parse, get, render });
  window.addEventListener("pagehide",() => {
    if (atlasPromise) atlasPromise.then(({url}) => URL.revokeObjectURL(url)).catch(() => {});
  },{once:true});
})();
