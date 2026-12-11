(() => {
  "use strict";

  const SPRITE_URL = "assets/apes-momo-sticker-sprite.webp?v=1";
  const columns = 6;
  const rows = 4;
  const stickers = [
    {value:"superb",label:"สุดยอด",category:"general",cell:0},
    {value:"love",label:"รักเลย",category:"general",cell:1},
    {value:"laugh",label:"หัวเราะ",category:"general",cell:2},
    {value:"thank-you",label:"ขอบคุณ",category:"general",cell:3},
    {value:"fighting",label:"สู้ ๆ",category:"general",cell:4},
    {value:"cool",label:"เจ๋งมาก",category:"general",cell:5},
    {value:"hello",label:"สวัสดี",category:"general",cell:6},
    {value:"hug",label:"กอดนะ",category:"general",cell:7},
    {value:"wow",label:"ว้าว",category:"general",cell:8},
    {value:"thinking",label:"กำลังคิด",category:"general",cell:9},
    {value:"cry",label:"ร้องไห้",category:"general",cell:10},
    {value:"angry",label:"โกรธ",category:"general",cell:11},
    {value:"goodnight",label:"ฝันดี",category:"general",cell:12},
    {value:"coffee",label:"กาแฟก่อน",category:"general",cell:13},
    {value:"working",label:"ทำงาน",category:"general",cell:14},
    {value:"congrats",label:"ยินดีด้วย",category:"general",cell:16},
    {value:"idea",label:"ไอเดีย",category:"general",cell:17},
    {value:"waving",label:"บ๊ายบาย",category:"general",cell:18},
    {value:"sorry",label:"ขอโทษ",category:"general",cell:19},
    {value:"cheer",label:"เป็นกำลังใจ",category:"general",cell:20},
    {value:"kiss",label:"ส่งจุ๊บ",category:"general",cell:21},
    {value:"peeking",label:"แอบดู",category:"general",cell:22},
    {value:"salute",label:"รับทราบ",category:"general",cell:23},

    {value:"songkran",label:"สุขสันต์วันสงกรานต์",category:"festival",cell:6,badge:"💦"},
    {value:"loy-krathong",label:"สุขสันต์วันลอยกระทง",category:"festival",cell:8,badge:"🪷"},
    {value:"thai-new-year",label:"สวัสดีปีใหม่ไทย",category:"festival",cell:16,badge:"🌺"},
    {value:"chinese-new-year",label:"ซินเจียยู่อี่",category:"festival",cell:4,badge:"🧧"},
    {value:"valentines-day",label:"สุขสันต์วันวาเลนไทน์",category:"festival",cell:1,badge:"💘"},
    {value:"new-year",label:"สวัสดีปีใหม่",category:"festival",cell:16,badge:"🎆"},
    {value:"christmas",label:"Merry Christmas",category:"festival",cell:12,badge:"🎄"},
    {value:"halloween",label:"Happy Halloween",category:"festival",cell:8,badge:"🎃"},

    {value:"birthday",label:"สุขสันต์วันเกิด",category:"important",cell:15,badge:"🎂"},
    {value:"mothers-day",label:"วันแม่แห่งชาติ",category:"important",cell:7,badge:"💐"},
    {value:"fathers-day",label:"วันพ่อแห่งชาติ",category:"important",cell:23,badge:"💙"},
    {value:"teachers-day",label:"วันครู",category:"important",cell:3,badge:"📚"},
    {value:"childrens-day",label:"วันเด็ก",category:"important",cell:6,badge:"🎈"},
    {value:"graduation",label:"ยินดีด้วยบัณฑิตใหม่",category:"important",cell:5,badge:"🎓"},
    {value:"get-well",label:"หายไว ๆ นะ",category:"important",cell:7,badge:"🍀"},
    {value:"thai-national-day",label:"วันชาติไทย",category:"important",cell:18,badge:"🇹🇭"},
    {value:"makha-bucha",label:"วันมาฆบูชา",category:"important",cell:3,badge:"🪷"},
    {value:"visakha-bucha",label:"วันวิสาขบูชา",category:"important",cell:7,badge:"🪷"},
    {value:"asalha-bucha",label:"วันอาสาฬหบูชา",category:"important",cell:13,badge:"🪷"},
    {value:"buddhist-lent",label:"วันเข้าพรรษา",category:"important",cell:10,badge:"🪷"},
    {value:"end-buddhist-lent",label:"วันออกพรรษา",category:"important",cell:7,badge:"🪷"},
    {value:"chakri-day",label:"วันจักรี",category:"important",cell:18,badge:"🇹🇭"},
    {value:"coronation-day",label:"วันฉัตรมงคล",category:"important",cell:23,badge:"🇹🇭"},
    {value:"constitution-day",label:"วันรัฐธรรมนูญ",category:"important",cell:18,badge:"🇹🇭"},
    {value:"queens-birthday",label:"วันเฉลิมพระชนมพรรษาพระราชินี",category:"important",cell:7,badge:"💜"}
  ];
  const byValue = new Map(stickers.map(item => [item.value,item]));
  const marker = value => "[[APES_STICKER:" + String(value || "") + "]]";
  const parse = body => {
    const match = String(body || "").trim().match(/^\[\[APES_STICKER:([a-z0-9-]+)\]\]$/);
    return match ? byValue.get(match[1]) || null : null;
  };
  const get = value => typeof value === "string" ? byValue.get(value) || null : value && byValue.get(value.value) || null;

  function makeArt(sticker, extraClass) {
    const art = document.createElement("span");
    art.className = "apes-sticker-art" + (extraClass ? " " + extraClass : "");
    art.setAttribute("role","img");
    art.setAttribute("aria-label",sticker.label);
    const col = sticker.cell % columns;
    const row = Math.floor(sticker.cell / columns);
    art.style.backgroundImage = 'url("' + SPRITE_URL + '")';
    art.style.backgroundSize = (columns * 100) + "% " + (rows * 100) + "%";
    art.style.backgroundPosition = (col / (columns - 1) * 100) + "% " +
      (row / (rows - 1) * 100) + "%";
    if (sticker.badge) {
      const badge = document.createElement("span");
      badge.className = "apes-sticker-badge";
      badge.textContent = sticker.badge;
      badge.setAttribute("aria-hidden","true");
      art.append(badge);
    }
    return art;
  }

  function render(value) {
    const disabled = document.createElement("span");
    disabled.hidden = true;
    disabled.setAttribute("aria-hidden", "true");
    return disabled;
    const sticker = get(value);
    if (!sticker) return null;
    const view = document.createElement("span");
    view.className = "apes-sticker-view";
    view.append(makeArt(sticker,"apes-sticker-view-art"));
    const label = document.createElement("small");
    label.textContent = sticker.label;
    view.append(label);
    return view;
  }

  function createPicker(options = {}) {
    const disabled = document.createElement("span");
    disabled.hidden = true;
    disabled.setAttribute("aria-hidden", "true");
    return disabled;
    const onChoose = typeof options.onChoose === "function" ? options.onChoose : () => {};
    const wrap = document.createElement("div");
    wrap.className = "apes-sticker-picker-wrap";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "apes-sticker-picker-toggle";
    toggle.textContent = options.buttonLabel || "🎨 Momo";
    toggle.setAttribute("aria-label","เลือกสติกเกอร์ Momo สำหรับ APES");
    toggle.setAttribute("aria-expanded","false");

    const panel = document.createElement("div");
    panel.className = "apes-sticker-picker-panel";
    panel.hidden = true;
    const tabs = document.createElement("div");
    tabs.className = "apes-sticker-tabs";
    const grid = document.createElement("div");
    grid.className = "apes-sticker-grid";
    panel.append(tabs,grid);
    const categories = [
      ["all","ทั้งหมด"],
      ["general","ใช้ทั่วไป"],
      ["festival","เทศกาล"],
      ["important","วันสำคัญ"]
    ];
    let activeCategory = "all";

    const paint = () => {
      tabs.replaceChildren();
      categories.forEach(([value,label]) => {
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = "apes-sticker-tab" + (activeCategory === value ? " active" : "");
        tab.textContent = label;
        tab.setAttribute("aria-pressed",activeCategory === value ? "true" : "false");
        tab.addEventListener("click",() => { activeCategory = value; paint(); });
        tabs.append(tab);
      });
      grid.replaceChildren();
      stickers.filter(item => activeCategory === "all" || item.category === activeCategory)
        .forEach(sticker => {
          const option = document.createElement("button");
          option.type = "button";
          option.className = "apes-sticker-option";
          option.title = sticker.label;
          option.append(makeArt(sticker,"apes-sticker-option-art"));
          const label = document.createElement("small");
          label.textContent = sticker.label;
          option.append(label);
          option.addEventListener("click",() => {
            panel.hidden = true;
            toggle.setAttribute("aria-expanded","false");
            onChoose(sticker);
          });
          grid.append(option);
        });
    };
    toggle.addEventListener("click",() => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute("aria-expanded",panel.hidden ? "false" : "true");
    });
    document.addEventListener("click",event => {
      if (!wrap.contains(event.target)) {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded","false");
      }
    });
    paint();
    wrap.append(toggle,panel);
    return wrap;
  }

  window.apesStickers = Object.freeze({
    list: stickers,
    marker,
    parse,
    get,
    render,
    createPicker
  });
})();