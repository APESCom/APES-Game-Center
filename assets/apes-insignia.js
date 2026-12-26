(() => {
  "use strict";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const ROLE_ALIASES = {
    gold: "group_owner", group_gold: "group_owner", gold_crown: "group_owner",
    group_gold_crown: "group_owner", special_gold: "group_owner", owner_gold: "group_owner",
    silver: "group_silver", silver_crown: "group_silver", group_silver_crown: "group_silver",
    special_silver: "group_silver", red: "group_red", red_crown: "group_red",
    group_red_crown: "group_red", special_red: "group_red"
  };
  const ROLE_COLORS = {
    promo_blue: "#45b8ff", web_owner: "#f5ce5c", web_executive: "#c9e3f4", web_auditor: "#c7cdd5", web_marketing: "#d62839", web_accounting: "#239b58", web_developer: "#25272d",
    zodiac_rat: "#9bc9f2", zodiac_ox: "#c58c52", zodiac_tiger: "#e7a12d", zodiac_rabbit: "#e8a9bd",
    zodiac_dragon: "#55c7ba", zodiac_snake: "#78bc85", zodiac_horse: "#e57e45", zodiac_goat: "#b9a2d7",
    zodiac_monkey: "#d6a63e", zodiac_rooster: "#d96b70", zodiac_dog: "#83a9d2", zodiac_pig: "#e79ca9",
    animal_bear: "#b88b5b", animal_panda: "#48505a", animal_raccoon: "#8195a7", animal_wolf: "#65758a", animal_fox: "#d97932",
    animal_lion: "#d99f32", animal_giraffe: "#e8b84f", animal_tiger: "#e7a12d", animal_coffee: "#b77945", animal_chick: "#f2c94c", animal_naga: "#8f999f",
    animal_crab: "#e75b49", animal_koala: "#8fa7b2", animal_deer: "#b88557", animal_dog: "#dca85d",
    animal_piglet: "#8fc7df", animal_pooh: "#68717b", animal_doraemon: "#a9c8ee",
    animal_dorami: "#9a7655", animal_kemumaki: "#9a72b5",
    western_zodiac_aries: "#e78c4b", western_zodiac_taurus: "#8f9d55",
    western_zodiac_gemini: "#d9bd63", western_zodiac_cancer: "#9baed6",
    western_zodiac_leo: "#d99437", western_zodiac_virgo: "#9dba84",
    western_zodiac_libra: "#dca8c6", western_zodiac_scorpio: "#ad7185",
    western_zodiac_sagittarius: "#bc8a53", western_zodiac_capricorn: "#8d9caa",
    western_zodiac_aquarius: "#73b7bd", western_zodiac_pisces: "#8c91cf",
    group_owner: "#e9c45b", group_admin: "#8fc7ed", group_silver: "#e5ebf0", group_silver_manager: "#8fc7ed",
    group_red: "#ff7777", group_aso: "#ffffff", group_chorb: "#ffe16a",
    group_finance: "#ffe08a", group_kitchen: "#e8edf2", group_store: "#ffdf78",
    group_secretary: "#8cc9ff", group_public_relations: "#ff8b53",
    group_welfare: "#a4f18b", group_activity: "#e7edf5"
  };
  const normalizeRoleKey = roleKey => {
    const key = String(roleKey || "").trim().toLowerCase();
    return ROLE_ALIASES[key] || key;
  };
  const DEFINITIONS = {
    promo_blue: { label: "ผู้ร่วมพัฒนา APES", short: "ผู้ร่วมพัฒนา", cls: "promo-blue", art: "promo_crown" },
    zodiac_rat: { label: "มงกุฎปีเกิด: ปีชวด · หนู", short: "หนู", cls: "zodiac-rat", art: "zodiac" },
    zodiac_ox: { label: "มงกุฎปีเกิด: ปีฉลู · กระทิง", short: "กระทิง", cls: "zodiac-ox", art: "zodiac" },
    zodiac_tiger: { label: "มงกุฎปีเกิด: ปีขาล · เสือ", short: "เสือ", cls: "zodiac-tiger", art: "zodiac" },
    zodiac_rabbit: { label: "มงกุฎปีเกิด: ปีเถาะ · กระต่าย", short: "กระต่าย", cls: "zodiac-rabbit", art: "zodiac" },
    zodiac_dragon: { label: "มงกุฎปีเกิด: ปีมะโรง · มังกร", short: "มังกร", cls: "zodiac-dragon", art: "zodiac" },
    zodiac_snake: { label: "มงกุฎปีเกิด: ปีมะเส็ง · งู", short: "งู", cls: "zodiac-snake", art: "zodiac" },
    zodiac_horse: { label: "มงกุฎปีเกิด: ปีมะเมีย · ม้า", short: "ม้า", cls: "zodiac-horse", art: "zodiac" },
    zodiac_goat: { label: "มงกุฎปีเกิด: ปีมะแม · แพะ", short: "แพะ", cls: "zodiac-goat", art: "zodiac" },
    zodiac_monkey: { label: "มงกุฎปีเกิด: ปีวอก · ลิง", short: "ลิง", cls: "zodiac-monkey", art: "zodiac" },
    zodiac_rooster: { label: "มงกุฎปีเกิด: ปีระกา · ไก่", short: "ไก่", cls: "zodiac-rooster", art: "zodiac" },
    zodiac_dog: { label: "มงกุฎปีเกิด: ปีจอ · สุนัข", short: "สุนัข", cls: "zodiac-dog", art: "zodiac" },
    zodiac_pig: { label: "มงกุฎปีเกิด: ปีกุน · หมู", short: "หมู", cls: "zodiac-pig", art: "zodiac" },
    animal_bear: { label: "สัญลักษณ์สัตว์: หมี", short: "หมี", cls: "animal-bear", art: "animal" },
    animal_panda: { label: "สัญลักษณ์สัตว์: แพนด้า", short: "แพนด้า", cls: "animal-panda", art: "animal" },
    animal_raccoon: { label: "สัญลักษณ์สัตว์: แรคคูน", short: "แรคคูน", cls: "animal-raccoon", art: "animal" },
    animal_lion: { label: "สัญลักษณ์สัตว์: สิงโต", short: "สิงโต", cls: "animal-lion", art: "animal" },
    animal_tiger: { label: "สัญลักษณ์สัตว์: เสือ", short: "เสือ", cls: "animal-tiger", art: "animal" },
    animal_coffee: { label: "สัญลักษณ์เพิ่มเติม: ถ้วยกาแฟ", short: "ถ้วยกาแฟ", cls: "animal-coffee", art: "animal" },
    animal_chick: { label: "สัญลักษณ์สัตว์: ลูกไก่", short: "ลูกไก่", cls: "animal-chick", art: "animal" },
    animal_giraffe: { label: "สัญลักษณ์สัตว์: ยีราฟ", short: "ยีราฟ", cls: "animal-giraffe", art: "animal" },
    animal_naga: { label: "สัญลักษณ์สัตว์: แรด", short: "แรด", cls: "animal-naga", art: "animal" },
    animal_crab: { label: "สัญลักษณ์สัตว์: ปู", short: "ปู", cls: "animal-crab", art: "animal" },
    animal_koala: { label: "สัญลักษณ์สัตว์: โคอาล่า", short: "โคอาล่า", cls: "animal-koala", art: "animal" },
    animal_deer: { label: "สัญลักษณ์สัตว์: กวาง", short: "กวาง", cls: "animal-deer", art: "animal" },
    animal_dog: { label: "สัญลักษณ์สัตว์: หมาโกลเด้น", short: "หมา", cls: "animal-dog", art: "animal" },
    animal_piglet: { label: "สัญลักษณ์สัตว์: ช้าง", short: "ช้าง", cls: "animal-piglet", art: "animal" },
    animal_pooh: { label: "สัญลักษณ์สัตว์: แมงมุม", short: "แมงมุม", cls: "animal-pooh", art: "animal" },
    animal_doraemon: { label: "สัญลักษณ์สัตว์: ผีเสื้อ", short: "ผีเสื้อ", cls: "animal-doraemon", art: "animal" },
    animal_dorami: { label: "สัญลักษณ์สัตว์: ควาย", short: "ควาย", cls: "animal-dorami", art: "animal" },
    animal_kemumaki: { label: "สัญลักษณ์: หัวเผือก", short: "เผือก", cls: "animal-kemumaki", art: "animal" },
    animal_wolf: { label: "สัญลักษณ์สัตว์: หมาป่า", short: "หมาป่า", cls: "animal-wolf", art: "animal" },
    animal_fox: { label: "สัญลักษณ์สัตว์: จิ้งจอก", short: "จิ้งจอก", cls: "animal-fox", art: "animal" },
    western_zodiac_aries: { label: "ราศีเมษ · Aries", short: "เมษ", cls: "western-zodiac-aries", art: "western_zodiac" },
    western_zodiac_taurus: { label: "ราศีพฤษภ · Taurus", short: "พฤษภ", cls: "western-zodiac-taurus", art: "western_zodiac" },
    western_zodiac_gemini: { label: "ราศีเมถุน · Gemini", short: "เมถุน", cls: "western-zodiac-gemini", art: "western_zodiac" },
    western_zodiac_cancer: { label: "ราศีกรกฎ · Cancer", short: "กรกฎ", cls: "western-zodiac-cancer", art: "western_zodiac" },
    western_zodiac_leo: { label: "ราศีสิงห์ · Leo", short: "สิงห์", cls: "western-zodiac-leo", art: "western_zodiac" },
    western_zodiac_virgo: { label: "ราศีกันย์ · Virgo", short: "กันย์", cls: "western-zodiac-virgo", art: "western_zodiac" },
    western_zodiac_libra: { label: "ราศีตุลย์ · Libra", short: "ตุลย์", cls: "western-zodiac-libra", art: "western_zodiac" },
    western_zodiac_scorpio: { label: "ราศีพิจิก · Scorpio", short: "พิจิก", cls: "western-zodiac-scorpio", art: "western_zodiac" },
    western_zodiac_sagittarius: { label: "ราศีธนู · Sagittarius", short: "ธนู", cls: "western-zodiac-sagittarius", art: "western_zodiac" },
    western_zodiac_capricorn: { label: "ราศีมังกร · Capricorn", short: "มังกร", cls: "western-zodiac-capricorn", art: "western_zodiac" },
    western_zodiac_aquarius: { label: "ราศีกุมภ์ · Aquarius", short: "กุมภ์", cls: "western-zodiac-aquarius", art: "western_zodiac" },
    western_zodiac_pisces: { label: "ราศีมีน · Pisces", short: "มีน", cls: "western-zodiac-pisces", art: "western_zodiac" },
    web_owner: { label: "เจ้าของเว็บ APES", short: "OWNER", cls: "owner", art: "crown" },
    web_executive: { label: "ผู้บริหารเว็บ APES", short: "EXECUTIVE", cls: "executive", art: "crown" },
    web_auditor: { label: "ผู้ควบคุม / ตรวจสอบ APES", short: "AUDIT", cls: "auditor", art: "crown" },
    web_marketing: { label: "ฝ่ายขายและการตลาด APES", short: "MARKETING", cls: "marketing", art: "crown" },
    web_accounting: { label: "ฝ่ายบัญชี APES · อ่านรายงานเท่านั้น", short: "ACCOUNTING", cls: "accounting", art: "crown" },
    web_developer: { label: "ผู้พัฒนา APES · ตรวจสอบระบบเท่านั้น", short: "DEVELOPER", cls: "developer", art: "crown" },
    group_owner: { label: "ผู้สร้างกลุ่ม / ผู้ใหญ่บ้าน", short: "GROUP OWNER", cls: "group-owner", art: "crown" },
    group_admin: { label: "แอดมินกลุ่ม", short: "GROUP ADMIN", cls: "group-admin", art: "shield" },
    group_silver: { label: "ผู้ช่วยผู้นำกลุ่ม", short: "ผู้ช่วย", cls: "group-silver", art: "crown" },
    group_silver_manager: { label: "ผู้ดูแลกลุ่ม", short: "ผู้ดูแล", cls: "group-silver-manager", art: "crown" },
    group_red: { label: "ประธานชมรม", short: "ประธานชมรม", cls: "group-red", art: "crown" },
    group_aso: { label: "อสม.", short: "อสม.", cls: "group-aso", art: "cap" },
    group_chorb: { label: "ชรบ.", short: "ชรบ.", cls: "group-chorb", art: "cap" },
    group_finance: { label: "การเงิน", short: "การเงิน", cls: "group-finance", art: "coin" },
    group_kitchen: { label: "โรงครัว", short: "โรงครัว", cls: "group-kitchen", art: "key" },
    group_store: { label: "คลังพัสดุ", short: "คลังพัสดุ", cls: "group-store", art: "key" },
    group_secretary: { label: "เลขานุการ", short: "เลขานุการ", cls: "group-secretary", art: "book" },
    group_public_relations: { label: "ประชาสัมพันธ์", short: "ประชาสัมพันธ์", cls: "group-public-relations", art: "megaphone" },
    group_welfare: { label: "สวัสดิการ", short: "สวัสดิการ", cls: "group-welfare", art: "banknote" },
    group_activity: { label: "กิจกรรม", short: "กิจกรรม", cls: "group-activity", art: "football" },
    trophy_1: { label: "ถ้วยรางวัลอันดับ 1", short: "1ST", cls: "trophy-1", art: "trophy" },
    trophy_2: { label: "ถ้วยรางวัลอันดับ 2", short: "2ND", cls: "trophy-2", art: "trophy" },
    trophy_3: { label: "ถ้วยรางวัลอันดับ 3", short: "3RD", cls: "trophy-3", art: "trophy" }
  };
  const VECTOR_SYMBOLS = Object.freeze({
    group_owner: "group-gold-leader",
    group_silver: "group-silver-assistant",
    group_silver_manager: "group-silver-manager",
    group_red: "group-red-chair",
    group_finance: "group-finance",
    group_secretary: "group-secretary",
    group_public_relations: "group-public-relations",
    group_welfare: "group-welfare",
    group_activity: "group-activity",
    group_aso: "group-aso",
    group_chorb: "group-chorb",
    group_kitchen: "group-kitchen-key",
    group_store: "group-store-key"
  });
  function svgFor(kind) {
    const symbolId = VECTOR_SYMBOLS[kind];
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", symbolId ? "0 0 128 96" : (kind.startsWith("zodiac_") || kind.startsWith("animal_") || kind.startsWith("western_zodiac_")) ? "0 0 64 64" : (kind === "promo_crown" || kind.startsWith("web_")) ? "0 0 96 64" : "0 0 32 28");
    if (symbolId) {
      const use = document.createElementNS(SVG_NS, "use");
      const href = "assets/special-group-insignia.svg?v=2#" + symbolId;
      use.setAttribute("href", href);
      use.setAttributeNS("http://www.w3.org/1999/xlink", "xlink:href", href);
      svg.append(use);
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      return svg;
    }
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const add = (tag, attrs) => {
      const node = document.createElementNS(SVG_NS, tag);
      Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
      svg.append(node);
    };
    if (kind === "promo_crown") {
      // Match the exact APES owner-crown silhouette, recolored for APES co-developers.
      // SVG has no background rectangle; the surrounding avatar badge is transparent too.
      add("path", { d: "M8 15 L25 29 L33 7 L48 25 L63 7 L71 29 L88 15 L80 48 Q48 57 16 48 Z", fill: "#073b68", opacity: ".8", transform: "translate(0 3)" });
      add("path", { d: "M8 13 L25 27 L33 5 L48 23 L63 5 L71 27 L88 13 L80 46 Q48 55 16 46 Z", fill: "#45b8ff", stroke: "#075b96", "stroke-width": "2.8", "stroke-linejoin": "round" });
      add("path", { d: "M13 18 L25 28 L32 10 M83 18 L71 28 L64 10 M48 25 L48 43", fill: "none", stroke: "#e8f7ff", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { d: "M16 39 Q48 47 80 39 L78 51 Q48 59 18 51 Z", fill: "#1479bf", stroke: "#075b96", "stroke-width": "2.4", "stroke-linejoin": "round" });
      add("path", { d: "M20 42 Q48 49 76 42", fill: "none", stroke: "#e8f7ff", "stroke-width": "1.5", "stroke-linecap": "round" });
      add("path", { d: "M48 29 L55 37 L48 45 L41 37 Z", fill: "#d8f4ff", stroke: "#075b96", "stroke-width": "1.8" });
      add("path", { d: "M48 31 L52 37 L48 42 Z", fill: "#ffffff", opacity: ".9" });
      add("circle", { cx: "8", cy: "13", r: "3.3", fill: "#f2fbff", stroke: "#075b96", "stroke-width": "1.5" });
      add("circle", { cx: "33", cy: "5", r: "3.3", fill: "#f2fbff", stroke: "#075b96", "stroke-width": "1.5" });
      add("circle", { cx: "48", cy: "23", r: "3.3", fill: "#f2fbff", stroke: "#075b96", "stroke-width": "1.5" });
      add("circle", { cx: "63", cy: "5", r: "3.3", fill: "#f2fbff", stroke: "#075b96", "stroke-width": "1.5" });
      add("circle", { cx: "88", cy: "13", r: "3.3", fill: "#f2fbff", stroke: "#075b96", "stroke-width": "1.5" });
    } else if (kind.startsWith("web_")) {
      // All APES website-role crowns share the approved owner-crown silhouette.
      // Colors and gemstones communicate each role without changing permissions.
      const crownPalettes = {
        web_owner: { base: "#f3c64f", shadow: "#8a5b12", edge: "#80500d", highlight: "#fff0a6", band: "#d9971d", gem: "#168bea", gemEdge: "#07529a", bead: "#fff1a6" },
        web_executive: { base: "#c9e3f4", shadow: "#526a7b", edge: "#657f92", highlight: "#ffffff", band: "#8fa8b9", gem: "#8be3ff", gemEdge: "#337b9b", bead: "#f4fbff" },
        web_auditor: { base: "#c7cdd5", shadow: "#414a56", edge: "#202832", highlight: "#ffffff", band: "#7d8793", gem: "#17191d", gemEdge: "#050607", bead: "#ffffff" },
        web_marketing: { base: "#d62839", shadow: "#580b18", edge: "#780e1d", highlight: "#ffd0d6", band: "#9e1425", gem: "#ffe16a", gemEdge: "#9a6c08", bead: "#ffe6a0" },
        web_accounting: { base: "#239b58", shadow: "#07542d", edge: "#064b29", highlight: "#bdffd1", band: "#117541", gem: "#ffffff", gemEdge: "#c8d8ce", bead: "#e6ffef" },
        web_developer: { base: "#25272d", shadow: "#030407", edge: "#05070b", highlight: "#d7dee8", band: "#080a10", gem: "#f4d34f", gemEdge: "#8e7416", bead: "#dce3eb" }
      };
      const p = crownPalettes[kind] || crownPalettes.web_owner;
      add("path", { d: "M8 15 L25 29 L33 7 L48 25 L63 7 L71 29 L88 15 L80 48 Q48 57 16 48 Z", fill: p.shadow, opacity: ".8", transform: "translate(0 3)" });
      add("path", { d: "M8 13 L25 27 L33 5 L48 23 L63 5 L71 27 L88 13 L80 46 Q48 55 16 46 Z", fill: p.base, stroke: p.edge, "stroke-width": "2.8", "stroke-linejoin": "round" });
      add("path", { d: "M13 18 L25 28 L32 10 M83 18 L71 28 L64 10 M48 25 L48 43", fill: "none", stroke: p.highlight, "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" });
      add("path", { d: "M16 39 Q48 47 80 39 L78 51 Q48 59 18 51 Z", fill: p.band, stroke: p.edge, "stroke-width": "2.4", "stroke-linejoin": "round" });
      add("path", { d: "M20 42 Q48 49 76 42", fill: "none", stroke: p.highlight, "stroke-width": "1.5", "stroke-linecap": "round" });
      add("path", { d: "M48 29 L55 37 L48 45 L41 37 Z", fill: p.gem, stroke: p.gemEdge, "stroke-width": "1.8" });
      add("path", { d: "M48 31 L52 37 L48 42 Z", fill: p.highlight, opacity: ".9" });
      add("circle", { cx: "8", cy: "13", r: "3.3", fill: p.bead, stroke: p.edge, "stroke-width": "1.5" });
      add("circle", { cx: "33", cy: "5", r: "3.3", fill: p.bead, stroke: p.edge, "stroke-width": "1.5" });
      add("circle", { cx: "48", cy: "23", r: "3.3", fill: p.bead, stroke: p.edge, "stroke-width": "1.5" });
      add("circle", { cx: "63", cy: "5", r: "3.3", fill: p.bead, stroke: p.edge, "stroke-width": "1.5" });
      add("circle", { cx: "88", cy: "13", r: "3.3", fill: p.bead, stroke: p.edge, "stroke-width": "1.5" });
    } else if (kind.startsWith("zodiac_") || kind.startsWith("animal_")) {
      // Birth-year markers render as distinct animal-head portraits.
      const art = {
        zodiac_rat: ["🐭", "#9bc9f2", "#416b91", "#e7f5ff"],
        zodiac_ox: ["🐂", "#c58c52", "#73451f", "#ffe2bd"],
        zodiac_tiger: ["🐯", "#e7a12d", "#865016", "#fff0a7"],
        zodiac_rabbit: ["🐰", "#e8a9bd", "#8c4f68", "#fff0f5"],
        zodiac_dragon: ["🐉", "#55c7ba", "#12675e", "#dffff9"],
        zodiac_snake: ["🐍", "#78bc85", "#316443", "#e3ffe8"],
        zodiac_horse: ["🐴", "#e57e45", "#88401e", "#ffe2cd"],
        zodiac_goat: ["🐐", "#b9a2d7", "#654c87", "#f2eaff"],
        zodiac_monkey: ["🐵", "#d6a63e", "#795916", "#fff4c2"],
        zodiac_rooster: ["🐓", "#d96b70", "#812e36", "#ffe4e5"],
        zodiac_dog: ["🐶", "#83a9d2", "#395a83", "#eaf4ff"],
        zodiac_pig: ["🐷", "#e79ca9", "#914e5a", "#fff0f3"],
        animal_bear: ["🐻", "#b88b5b", "#654323", "#fff0d8"],
        animal_panda: ["🐼", "#c7d0d5", "#48505a", "#ffffff"],
        animal_raccoon: ["🦝", "#9aa9b6", "#536677", "#f1f7fb"],
        animal_lion: ["🦁", "#d99f32", "#815413", "#fff0a8"],
        animal_tiger: ["🐯", "#e7a12d", "#865016", "#fff0a7"],
        animal_coffee: ["☕", "#d5a36c", "#754629", "#fff0d8"],
        animal_chick: ["🐥", "#f9df86", "#a97927", "#fff8dc"],
        animal_giraffe: ["🦒", "#e8b84f", "#8b5c15", "#fff6ce"],
        animal_naga: ["🦏", "#8f999f", "#4b555b", "#f5f7f8"],
        animal_crab: ["🦀", "#263D68", "#14233F", "#EAF2FF"],
        animal_koala: ["🐨", "#a8bdc7", "#546e79", "#f1fbff"],
        animal_deer: ["🦌", "#d9b36c", "#70451f", "#fff0d9"],
        animal_dog: ["🐶", "#e8bd78", "#895b2e", "#fff1d6"],
        animal_piglet: ["🐘", "#8fc7df", "#416b91", "#e7f5ff"],
        animal_pooh: ["🕷️", "#68717b", "#303944", "#edf1f5"],
        animal_doraemon: ["🦋", "#a9c8ee", "#536f9c", "#f1f6ff"],
        animal_dorami: ["🐃", "#9a7655", "#59412f", "#f3e5d2"],
        animal_kemumaki: ["🥔", "#9a72b5", "#533a68", "#f2e7fa"],
        animal_wolf: ["🐺", "#65758a", "#303d4b", "#f0f4f8"],
        animal_fox: ["🦊", "#d97932", "#82401e", "#fff0d8"]
      }[kind] || ["✦", "#e0bd62", "#805c20", "#fff1bc"];
      const [animal, background, edge, highlight] = art;
      add("circle", { cx: "32", cy: "32", r: "29", fill: edge, opacity: ".4" });
      add("circle", { cx: "32", cy: "30", r: "28", fill: background, stroke: edge, "stroke-width": "3" });
      add("circle", { cx: "32", cy: "30", r: "23.5", fill: "none", stroke: highlight, "stroke-width": "1.5", opacity: ".95" });
      if (kind === "animal_piglet") {
        // Elephant head icon: broad ears, long visible ivory tusks, face, and trunk.
        add("path", { d: "M22 17 C13 10 5 16 7 29 C8 38 14 42 22 38 Z", fill: "#8fc7df", stroke: "#416b91", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M42 17 C51 10 59 16 57 29 C56 38 50 42 42 38 Z", fill: "#8fc7df", stroke: "#416b91", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M19 19 C20 11 26 8 32 8 C38 8 44 11 45 19 L44 37 C42 46 38 51 32 51 C26 51 22 46 20 37 Z", fill: "#b9ddec", stroke: "#416b91", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M22 34 C18 36 16 41 16 47 C19 45 22 42 25 39 Z", fill: "#fff5d9", stroke: "#b99b69", "stroke-width": "1.4", "stroke-linejoin": "round" });
        add("path", { d: "M42 34 C46 36 48 41 48 47 C45 45 42 42 39 39 Z", fill: "#fff5d9", stroke: "#b99b69", "stroke-width": "1.4", "stroke-linejoin": "round" });
        add("path", { d: "M31 34 C27 39 29 46 34 45 C39 44 38 39 35 38", fill: "none", stroke: "#729fba", "stroke-width": "5", "stroke-linecap": "round" });
        add("path", { d: "M24 40 Q27 43 29 41 M40 40 Q37 43 35 41", fill: "none", stroke: "#729fba", "stroke-width": "1.4", "stroke-linecap": "round" });
        add("circle", { cx: "26", cy: "29", r: "1.8", fill: "#24384b" });
        add("circle", { cx: "38", cy: "29", r: "1.8", fill: "#24384b" });
      } else if (kind === "animal_dorami") {
        // Buffalo head icon: long, sweeping black horns sit behind the ears.
        add("path", { d: "M20 22 C13 21 7 18 5 13 C2 7 5 2 10 2 C14 2 16 6 13 10 C11 13 14 17 23 19 Z", fill: "#17120f", stroke: "#090706", "stroke-width": "0.9", "stroke-linejoin": "round" });
        add("path", { d: "M44 22 C51 21 57 18 59 13 C62 7 59 2 54 2 C50 2 48 6 51 10 C53 13 50 17 41 19 Z", fill: "#17120f", stroke: "#090706", "stroke-width": "0.9", "stroke-linejoin": "round" });
        add("path", { d: "M21 19 C13 10 7 10 5 14 C7 22 12 27 20 27 Z", fill: "#9a7655", stroke: "#59412f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M43 19 C51 10 57 10 59 14 C57 22 52 27 44 27 Z", fill: "#9a7655", stroke: "#59412f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M18 20 C18 12 25 9 32 9 C39 9 46 12 46 20 L44 39 C42 47 38 51 32 51 C26 51 22 47 20 39 Z", fill: "#aa8968", stroke: "#59412f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("circle", { cx: "25", cy: "27", r: "2", fill: "#241b15" });
        add("circle", { cx: "39", cy: "27", r: "2", fill: "#241b15" });
        add("ellipse", { cx: "32", cy: "39", rx: "13", ry: "9", fill: "#d8c2a7", stroke: "#59412f", "stroke-width": "1.8" });
        add("ellipse", { cx: "27", cy: "39", rx: "1.8", ry: "2.3", fill: "#59412f" });
        add("ellipse", { cx: "37", cy: "39", rx: "1.8", ry: "2.3", fill: "#59412f" });
      } else if (kind === "zodiac_ox") {
        // Year-of-the-Ox emblem: a front-facing bull head with curved ivory horns.
        add("path", { d: "M23 22 C18 20 14 17 14 12 C14 8 17 6 20 9 C22 11 19 14 22 17 C24 18 26 18 28 18 Z", fill: "#f4dfb4", stroke: "#70441f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M41 22 C46 20 50 17 50 12 C50 8 47 6 44 9 C42 11 45 14 42 17 C40 18 38 18 36 18 Z", fill: "#f4dfb4", stroke: "#70441f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M17 23 C11 18 7 19 7 24 C11 30 16 31 22 29 Z", fill: "#a96032", stroke: "#63371e", "stroke-width": "1.8", "stroke-linejoin": "round" });
        add("path", { d: "M47 23 C53 18 57 19 57 24 C53 30 48 31 42 29 Z", fill: "#a96032", stroke: "#63371e", "stroke-width": "1.8", "stroke-linejoin": "round" });
        add("path", { d: "M18 21 C18 14 25 10 32 10 C39 10 46 14 46 21 L45 36 C44 47 39 53 32 54 C25 53 20 47 19 36 Z", fill: "#a85f32", stroke: "#63371e", "stroke-width": "2.2", "stroke-linejoin": "round" });
        add("path", { d: "M25 15 C27 11 30 10 32 10 C34 10 37 11 39 15 C36 17 34 18 32 21 C30 18 28 17 25 15 Z", fill: "#e8a052", stroke: "#874a27", "stroke-width": "1.2", "stroke-linejoin": "round" });
        add("path", { d: "M30 18 Q32 22 32 27", fill: "none", stroke: "#f4d2a0", "stroke-width": "2", "stroke-linecap": "round" });
        add("path", { d: "M22 28 Q26 25 29 28 M35 28 Q38 25 42 28", fill: "none", stroke: "#63371e", "stroke-width": "1.7", "stroke-linecap": "round" });
        add("ellipse", { cx: "25.5", cy: "31", rx: "3.1", ry: "3.7", fill: "#fff5e8", stroke: "#63371e", "stroke-width": ".8" });
        add("ellipse", { cx: "38.5", cy: "31", rx: "3.1", ry: "3.7", fill: "#fff5e8", stroke: "#63371e", "stroke-width": ".8" });
        add("circle", { cx: "26", cy: "31.5", r: "2.1", fill: "#241912" });
        add("circle", { cx: "38", cy: "31.5", r: "2.1", fill: "#241912" });
        add("circle", { cx: "26.7", cy: "30.8", r: ".7", fill: "#ffffff" });
        add("circle", { cx: "38.7", cy: "30.8", r: ".7", fill: "#ffffff" });
        add("path", { d: "M19 38 C21 33 26 32 32 33 C38 32 43 33 45 38 C44 47 39 50 32 50 C25 50 20 47 19 38 Z", fill: "#edc99b", stroke: "#70441f", "stroke-width": "1.7", "stroke-linejoin": "round" });
        add("ellipse", { cx: "32", cy: "40", rx: "11", ry: "6.7", fill: "#f4dfc5", stroke: "#70441f", "stroke-width": "1.4" });
        add("ellipse", { cx: "27.7", cy: "40", rx: "1.6", ry: "2", fill: "#59351f" });
        add("ellipse", { cx: "36.3", cy: "40", rx: "1.6", ry: "2", fill: "#59351f" });
        add("path", { d: "M27 47 Q32 50 37 47", fill: "none", stroke: "#70441f", "stroke-width": "1.4", "stroke-linecap": "round" });
      } else if (kind === "animal_tiger") {
        // Cute tiger head: round face, pink ears, large sparkling eyes, and unmistakable dark stripes.
        add("path", { d: "M19 25 C11 24 9 17 11 10 C18 9 24 14 26 21 Z", fill: "#f3a72f", stroke: "#70420e", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M45 25 C53 24 55 17 53 10 C46 9 40 14 38 21 Z", fill: "#f3a72f", stroke: "#70420e", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M32 11 C20 11 13 20 14 33 C15 46 22 54 32 54 C42 54 49 46 50 33 C51 20 44 11 32 11 Z", fill: "#f5b43e", stroke: "#70420e", "stroke-width": "2.2", "stroke-linejoin": "round" });
        add("path", { d: "M15 17 C18 13 21 15 22 21 L18 23 Z M49 17 C46 13 43 15 42 21 L46 23 Z", fill: "#f3a1a7", stroke: "#a85b62", "stroke-width": "1.2", "stroke-linejoin": "round" });
        // Four bold forehead stripes and four cheek stripes remain visible above the muzzle.
        add("path", { d: "M24 13 Q27 17 28 23 Q23 21 21 17 Z M40 13 Q37 17 36 23 Q41 21 43 17 Z M31 12 Q29 16 30 21 L32 23 L34 21 Q35 16 33 12 Z", fill: "#35251d", "stroke-linejoin": "round" });
        add("path", { d: "M15 29 Q20 29 24 34 L17 35 Z M15 37 Q20 36 24 39 L18 43 Z M49 29 Q44 29 40 34 L47 35 Z M49 37 Q44 36 40 39 L46 43 Z", fill: "#35251d", "stroke-linejoin": "round" });
        add("path", { d: "M22 27 Q26 24 29 27 M35 27 Q38 24 42 27", fill: "none", stroke: "#70420e", "stroke-width": "1.8", "stroke-linecap": "round" });
        add("ellipse", { cx: "25.5", cy: "32", rx: "3.1", ry: "3.8", fill: "#ffffff", stroke: "#70420e", "stroke-width": ".8" });
        add("ellipse", { cx: "38.5", cy: "32", rx: "3.1", ry: "3.8", fill: "#ffffff", stroke: "#70420e", "stroke-width": ".8" });
        add("circle", { cx: "26", cy: "32.5", r: "2.2", fill: "#2b211c" });
        add("circle", { cx: "38", cy: "32.5", r: "2.2", fill: "#2b211c" });
        add("circle", { cx: "26.7", cy: "31.7", r: ".8", fill: "#ffffff" });
        add("circle", { cx: "38.7", cy: "31.7", r: ".8", fill: "#ffffff" });
        add("ellipse", { cx: "27.5", cy: "41", rx: "7.5", ry: "6", fill: "#fff2dc", stroke: "#d79a37", "stroke-width": "1" });
        add("ellipse", { cx: "36.5", cy: "41", rx: "7.5", ry: "6", fill: "#fff2dc", stroke: "#d79a37", "stroke-width": "1" });
        add("circle", { cx: "21", cy: "39", r: "2.6", fill: "#f39b9d", opacity: ".9" });
        add("circle", { cx: "43", cy: "39", r: "2.6", fill: "#f39b9d", opacity: ".9" });
        add("path", { d: "M28 38.5 Q32 36 36 38.5 Q35 42 32 42 Q29 42 28 38.5 Z", fill: "#ef8f9b", stroke: "#a85b62", "stroke-width": "1" });
        add("path", { d: "M32 42 Q29 45 26.5 43.5 M32 42 Q35 45 37.5 43.5", fill: "none", stroke: "#70420e", "stroke-width": "1.5", "stroke-linecap": "round" });
      } else if (kind === "animal_chick") {
        // Cute baby chick illustration: rounded fluffy body, tiny wings, beak, blush and feet.
        add("path", { d: "M26 17 C22 11 27 7 31 12 C35 6 41 10 37 17", fill: "none", stroke: "#b98221", "stroke-width": "3", "stroke-linecap": "round" });
        add("ellipse", { cx: "32", cy: "34", rx: "18", ry: "19", fill: "#ffd95e", stroke: "#a97927", "stroke-width": "2.2" });
        add("path", { d: "M15 35 C8 27 10 22 15 24 C20 25 22 30 22 34 Z", fill: "#ffe991", stroke: "#a97927", "stroke-width": "1.6", "stroke-linejoin": "round" });
        add("path", { d: "M49 35 C56 27 54 22 49 24 C44 25 42 30 42 34 Z", fill: "#ffe991", stroke: "#a97927", "stroke-width": "1.6", "stroke-linejoin": "round" });
        add("circle", { cx: "25", cy: "32", r: "2.3", fill: "#3d3020" });
        add("circle", { cx: "39", cy: "32", r: "2.3", fill: "#3d3020" });
        add("circle", { cx: "24.2", cy: "31.2", r: ".7", fill: "#ffffff" });
        add("circle", { cx: "38.2", cy: "31.2", r: ".7", fill: "#ffffff" });
        add("path", { d: "M28 36 L36 36 L32 42 Z", fill: "#f28b31", stroke: "#b45b1d", "stroke-width": "1.2", "stroke-linejoin": "round" });
        add("circle", { cx: "20", cy: "38", r: "2.4", fill: "#f5a0a0", opacity: ".85" });
        add("circle", { cx: "44", cy: "38", r: "2.4", fill: "#f5a0a0", opacity: ".85" });
        add("path", { d: "M25 51 L23 55 M39 51 L41 55 M20 55 H26 M38 55 H44", fill: "none", stroke: "#d77925", "stroke-width": "2.2", "stroke-linecap": "round" });
      } else if (kind === "animal_coffee") {
        // Coffee cup insignia: steaming ceramic mug, visible handle, coffee surface, and saucer.
        add("path", { d: "M21 12 C17 7 24 5 20 1 M32 12 C28 7 35 5 31 1 M43 12 C39 7 46 5 42 1", fill: "none", stroke: "#fff0d8", "stroke-width": "2.2", "stroke-linecap": "round" });
        add("path", { d: "M43 22 H47 C57 22 57 40 45 42 H42", fill: "none", stroke: "#754629", "stroke-width": "5", "stroke-linecap": "round", "stroke-linejoin": "round" });
        add("path", { d: "M15 18 H45 L42 43 C41 48 37 51 31 51 H28 C22 51 18 48 17 43 Z", fill: "#f4dfbf", stroke: "#754629", "stroke-width": "2.2", "stroke-linejoin": "round" });
        add("ellipse", { cx: "30", cy: "19", rx: "15", ry: "4", fill: "#754629", stroke: "#5b3422", "stroke-width": "1.4" });
        add("path", { d: "M23 19 C25 15 33 15 36 19 C34 22 27 23 23 19 Z", fill: "#b77945", stroke: "#f2c58f", "stroke-width": "1" });
        add("path", { d: "M12 51 Q30 57 48 51", fill: "none", stroke: "#f4dfbf", "stroke-width": "3.2", "stroke-linecap": "round" });
        add("path", { d: "M22 29 Q30 33 38 29 M23 36 Q30 40 37 36", fill: "none", stroke: "#d2aa7e", "stroke-width": "1.2", "stroke-linecap": "round" });
      } else if (kind === "animal_naga") {
        // Rhino head icon: front-facing head, two ears, and a clear single horn.
        add("path", { d: "M20 20 C13 11 7 13 8 22 L16 30 L23 27 Z", fill: "#aeb8bd", stroke: "#4b555b", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M44 20 C51 11 57 13 56 22 L48 30 L41 27 Z", fill: "#aeb8bd", stroke: "#4b555b", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M18 20 C20 13 26 10 32 10 C38 10 44 13 46 20 L44 38 C42 47 37 51 32 51 C27 51 22 47 20 38 Z", fill: "#c6cfd3", stroke: "#4b555b", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M28 35 C28 29 31 23 34 18 C38 24 37 30 35 36 Z", fill: "#f4f0df", stroke: "#7c858a", "stroke-width": "1.6", "stroke-linejoin": "round" });
        add("circle", { cx: "25", cy: "29", r: "1.9", fill: "#303a3f" });
        add("circle", { cx: "39", cy: "29", r: "1.9", fill: "#303a3f" });
        add("ellipse", { cx: "32", cy: "41", rx: "12", ry: "7", fill: "#9ca8ae", stroke: "#4b555b", "stroke-width": "1.7" });
        add("ellipse", { cx: "28", cy: "41", rx: "1.5", ry: "2", fill: "#4b555b" });
        add("ellipse", { cx: "36", cy: "41", rx: "1.5", ry: "2", fill: "#4b555b" });
      } else if (kind === "animal_dog") {
        // Golden retriever head only: floppy golden ears, soft cream muzzle, bright eyes, and a friendly smile.
        add("path", { d: "M20 17 C12 9 7 15 8 27 C9 39 15 43 22 38 Z M44 17 C52 9 57 15 56 27 C55 39 49 43 42 38 Z", fill: "#b87935", stroke: "#75471f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M18 20 C20 12 26 10 32 10 C38 10 44 12 46 20 L45 36 C44 46 39 52 32 52 C25 52 20 46 19 36 Z", fill: "#e8bd78", stroke: "#895b2e", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M20 37 C22 31 27 30 32 32 C37 30 42 31 44 37 C43 45 38 48 32 48 C26 48 21 45 20 37 Z", fill: "#fff0d2", stroke: "#c18d4e", "stroke-width": "1.4", "stroke-linejoin": "round" });
        add("circle", { cx: "25.5", cy: "27", r: "2.1", fill: "#302219" });
        add("circle", { cx: "38.5", cy: "27", r: "2.1", fill: "#302219" });
        add("circle", { cx: "26.2", cy: "26.3", r: "0.7", fill: "#ffffff" });
        add("circle", { cx: "39.2", cy: "26.3", r: "0.7", fill: "#ffffff" });
        add("ellipse", { cx: "32", cy: "36", rx: "4.2", ry: "3.1", fill: "#38251b" });
        add("path", { d: "M32 39 L32 42 M27 43 Q32 47 37 43", fill: "none", stroke: "#75471f", "stroke-width": "1.5", "stroke-linecap": "round" });
        add("path", { d: "M29 46 Q32 49 35 46", fill: "#e77f88", stroke: "#a94d5a", "stroke-width": "1", "stroke-linejoin": "round" });
      } else if (kind === "animal_deer") {
        // Deer head only: branching antlers, ears, face, eyes, and muzzle.
        add("path", { d: "M24 25 C19 21 17 16 17 9 M18 16 L10 12 M18 19 L10 22 M40 25 C45 21 47 16 47 9 M46 16 L54 12 M46 19 L54 22", fill: "none", stroke: "#70451f", "stroke-width": "3.4", "stroke-linecap": "round", "stroke-linejoin": "round" });
        add("path", { d: "M22 24 C15 17 10 18 8 22 C12 29 17 31 24 31 Z", fill: "#d9b36c", stroke: "#70451f", "stroke-width": "1.8", "stroke-linejoin": "round" });
        add("path", { d: "M42 24 C49 17 54 18 56 22 C52 29 47 31 40 31 Z", fill: "#d9b36c", stroke: "#70451f", "stroke-width": "1.8", "stroke-linejoin": "round" });
        add("path", { d: "M20 22 C22 15 27 13 32 13 C37 13 42 15 44 22 L42 39 C40 47 36 51 32 51 C28 51 24 47 22 39 Z", fill: "#c58f4d", stroke: "#70451f", "stroke-width": "2", "stroke-linejoin": "round" });
        add("path", { d: "M25 37 C27 33 37 33 39 37 C39 43 36 46 32 46 C28 46 25 43 25 37 Z", fill: "#f2d7ad", stroke: "#8a5c30", "stroke-width": "1.4" });
        add("circle", { cx: "26.5", cy: "29", r: "1.8", fill: "#30251c" });
        add("circle", { cx: "37.5", cy: "29", r: "1.8", fill: "#30251c" });
        add("ellipse", { cx: "32", cy: "40", rx: "2.4", ry: "1.8", fill: "#59351f" });
        add("path", { d: "M28 45 Q32 47 36 45", fill: "none", stroke: "#8a5c30", "stroke-width": "1.2", "stroke-linecap": "round" });
      } else if (kind === "animal_kemumaki") {
        // Taro-root head only: earthy tuber silhouette, lavender cut crown, and a friendly face.
        add("path", { d: "M25 16 C20 10 22 5 27 7 C31 2 36 6 37 11 C43 7 47 12 42 18", fill: "none", stroke: "#6f9b54", "stroke-width": "3", "stroke-linecap": "round" });
        add("path", { d: "M18 20 C16 14 22 10 28 12 C34 8 43 12 46 19 C52 27 48 41 42 48 C37 55 27 54 21 47 C14 40 12 28 18 20 Z", fill: "#9a795f", stroke: "#533a68", "stroke-width": "2.2", "stroke-linejoin": "round" });
        add("path", { d: "M23 16 C27 11 38 11 42 16 C39 21 27 22 23 16 Z", fill: "#c8a5d9", stroke: "#76548b", "stroke-width": "1.5" });
        add("path", { d: "M21 25 Q24 23 26 25 M39 25 Q42 23 44 25 M18 33 Q21 31 23 33 M42 35 Q45 33 47 35", fill: "none", stroke: "#d9c0a8", "stroke-width": "1.4", "stroke-linecap": "round" });
        add("circle", { cx: "26", cy: "32", r: "1.8", fill: "#30251c" });
        add("circle", { cx: "38", cy: "32", r: "1.8", fill: "#30251c" });
        add("path", { d: "M29 40 Q32 43 35 40", fill: "none", stroke: "#533a68", "stroke-width": "1.8", "stroke-linecap": "round" });
      } else {
        const animalGlyph = document.createElementNS(SVG_NS, "text");
        Object.entries({
          x: "32", y: "33", "font-size": "39", "text-anchor": "middle",
          "dominant-baseline": "central",
          "font-family": "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"
        }).forEach(([name, value]) => animalGlyph.setAttribute(name, value));
        animalGlyph.textContent = animal;
        svg.append(animalGlyph);
      }
    } else if (kind.startsWith("western_zodiac_")) {
      // Only Western zodiac signs use the requested deep-purple medallion.
      const art = {
        western_zodiac_aries: ["♈", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_taurus: ["♉", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_gemini: ["♊", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_cancer: ["♋", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_leo: ["♌", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_virgo: ["♍", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_libra: ["♎", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_scorpio: ["♏", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_sagittarius: ["♐", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_capricorn: ["♑", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_aquarius: ["♒", "#32105F", "#8B63C7", "#E7D8FF"],
        western_zodiac_pisces: ["♓", "#32105F", "#8B63C7", "#E7D8FF"]
      }[kind] || ["✦", "#32105F", "#8B63C7", "#E7D8FF"];
      const [glyph, background, edge, highlight] = art;
      add("circle", { cx: "32", cy: "32", r: "29", fill: edge, opacity: ".4" });
      add("circle", { cx: "32", cy: "30", r: "28", fill: background, stroke: edge, "stroke-width": "3" });
      add("circle", { cx: "32", cy: "30", r: "23.5", fill: "none", stroke: highlight, "stroke-width": "1.5", opacity: ".95" });
      const zodiacGlyph = document.createElementNS(SVG_NS, "text");
      Object.entries({
        x: "32", y: "32", "font-size": "43", "font-weight": "700", "text-anchor": "middle",
        "dominant-baseline": "central", "fill": "#FFFFFF", "stroke": "#FFFFFF", "stroke-width": ".35",
        "font-family": "'Noto Sans Symbols 2','Segoe UI Symbol','Apple Symbols',serif"
      }).forEach(([name, value]) => zodiacGlyph.setAttribute(name, value));
      zodiacGlyph.textContent = glyph;
      svg.append(zodiacGlyph);
    } else if (kind === "trophy") {
      add("path", { d: "M9 3h14v5c0 5-3 8-7 8s-7-3-7-8V3Z", fill: "currentColor", stroke: "currentColor", "stroke-width": "1.2" });
      add("path", { d: "M9 5H4v3c0 4 2 6 6 6M23 5h5v3c0 4-2 6-6 6", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round" });
      add("path", { d: "M14 16v5h-4v3h12v-3h-4v-5", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linejoin": "round" });
    } else if (kind === "shield") {
      add("path", { d: "M16 2 27 6v7c0 7-4.5 11-11 13C9.5 24 5 20 5 13V6l11-4Z", fill: "currentColor", stroke: "currentColor", "stroke-width": "1.2" });
      add("path", { d: "m16 7 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L16 7Z", fill: "rgba(8,25,17,.78)" });
    } else {
      add("path", { d: "M3 7 10 13 13 3 16 11 19 3 22 13 29 7 26 22H6L3 7Z", fill: "currentColor", stroke: "currentColor", "stroke-width": "1.4", "stroke-linejoin": "round" });
      add("path", { d: "M7 23h18v3H7z", fill: "currentColor" });
      if (kind === "web_owner" || kind === "group_owner") {
        add("path", { d: "m16 12 3 3-3 4-3-4 3-3Z", fill: "#087b49", stroke: "#06492e", "stroke-width": ".8" });
      } else if (kind === "web_auditor") {
        add("path", { d: "m16 12 3.2 3.2-3.2 4-3.2-4 3.2-3.2Z", fill: "#17191d", stroke: "#050607", "stroke-width": ".8" });
      } else if (kind === "web_marketing") {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#ffe16a", stroke: "#9a6c08", "stroke-width": ".8" });
      } else if (kind === "web_accounting") {
        add("circle", { cx: "16", cy: "15", r: "3.2", fill: "#fff", stroke: "#d7e5dc", "stroke-width": ".8" });
      } else if (kind === "web_developer") {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#f4d34f", stroke: "#8e7416", "stroke-width": ".8" });
      } else if (kind === "group_silver") {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#e7edf2", stroke: "#8795a1", "stroke-width": ".8" });
        add("path", { d: "m16 12 2 3-2 3v-6Z", fill: "#ffffff" });
      } else if (kind === "group_red") {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#f04444", stroke: "#9d2020", "stroke-width": ".8" });
        add("path", { d: "m16 12 2 3-2 3v-6Z", fill: "#ffd8d8" });
      } else if (kind === "group_aso") {
        add("path", { d: "M5 15h22l-2 7H7l-2-7Z", fill: "#d93636", stroke: "#8e2020", "stroke-width": "1" });
        add("path", { d: "M7 17h18l-.8 2H7.8L7 17Z", fill: "#fff" });
        add("path", { d: "M12 5h8v9h-8z", fill: "#fff", stroke: "#b8b8b8", "stroke-width": ".8" });
        add("path", { d: "M16 7v5M13.5 9.5h5", stroke: "#d93636", "stroke-width": "1.8", "stroke-linecap": "round" });
      } else if (kind === "group_chorb") {
        add("path", { d: "M5 15 8 7h16l3 8-3 7H8l-3-7Z", fill: "#2469c8", stroke: "#16447f", "stroke-width": "1" });
        add("path", { d: "M14 8h4v3h-4z", fill: "#ffd84d", stroke: "#b38a14", "stroke-width": ".6" });
      } else if (kind === "group_finance") {
        add("circle", { cx: "16", cy: "15", r: "7", fill: "#e8bd3d", stroke: "#9a7415", "stroke-width": "1" });
        add("path", { d: "M9 14 3 10l2 7 4 1M23 14l6-4-2 7-4 1M16 10v10M13 13h6M13 17h6", fill: "none", stroke: "#fff1b0", "stroke-width": "1.2", "stroke-linecap": "round" });
      } else if (kind === "group_kitchen" || kind === "group_store") {
        const goldKey = kind === "group_store";
        const keyColor = goldKey ? "#e9bd3b" : "#d7e0e8";
        const keyStroke = goldKey ? "#8e6913" : "#667582";
        add("circle", { cx: "10", cy: "10", r: "5", fill: "none", stroke: keyColor, "stroke-width": "3" });
        add("path", { d: "M14 14 27 24h-5v-4h-4v-4l-4-2Z", fill: keyColor, stroke: keyStroke, "stroke-width": "1", "stroke-linejoin": "round" });
      } else {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#39a9e8", stroke: "#15547d", "stroke-width": ".8" });
        add("path", { d: "m16 12 2 3-2 3v-6Z", fill: "#d9f3ff" });
      }
    }
    return svg;
  }
  function bindTooltip(element, message) {
    if (!element || !message) return element;
    const text = String(message).trim();
    element.dataset.apesTooltip = text;
    element.title = text;
    element.setAttribute("aria-label", text);
    element.setAttribute("role", "button");
    element.tabIndex = 0;
    const toggle = event => {
      event?.stopPropagation?.();
      // Birthday crowns have their own async click handler (countdown RPC).
      // Do not let the generic tooltip handler consume the first tap on touch devices.
      if (element.classList.contains("apes-zodiac-avatar-badge") ||
          element.classList.contains("apes-western-zodiac-avatar-badge")) return;
      const opening = !element.classList.contains("apes-tooltip-open");
      document.querySelectorAll(".apes-tooltip-open").forEach(item => item.classList.remove("apes-tooltip-open"));
      if (opening && window.matchMedia?.("(hover: none)").matches) element.classList.add("apes-tooltip-open");
    };
    element.addEventListener("click", toggle);
    element.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(event); }
      else if (event.key === "Escape") element.classList.remove("apes-tooltip-open");
    });
    element.addEventListener("blur", () => element.classList.remove("apes-tooltip-open"));
    return element;
  }
  document.addEventListener("click", event => {
    if (!event.target.closest?.("[data-apes-tooltip]")) {
      document.querySelectorAll(".apes-tooltip-open").forEach(item => item.classList.remove("apes-tooltip-open"));
    }
  });
  function createBadge(roleKey, titleSuffix, profile, options = {}) {
    const requestedRoleKey = normalizeRoleKey(roleKey);
    const normalizedRoleKey = requestedRoleKey === "executive" ? "web_executive" : requestedRoleKey;
    const def = DEFINITIONS[normalizedRoleKey];
    if (!def) return null;
    const badge = document.createElement("span");
    badge.className = "apes-insignia apes-insignia-" + def.cls;
    const iconColor = ROLE_COLORS[normalizedRoleKey];
    if (iconColor) badge.style.setProperty("color", iconColor, "important");
    const roleText = def.label + (titleSuffix ? " · " + titleSuffix : "");
    const occupation = String(profile?.occupation_label || "").trim();
    let tooltipMessage;
    if (normalizedRoleKey.startsWith("group_")) {
      const suffixParts = String(titleSuffix || "").split(" · ").map(part => part.trim()).filter(Boolean);
      const customGroupTitle = suffixParts.filter(part => part !== "VIP").join(" · ") ||
        String(profile?.groupPositionTitle || "").trim();
      let groupRoleText = customGroupTitle || roleText;
      if (suffixParts.includes("VIP") && !groupRoleText.includes("VIP")) groupRoleText += " · VIP";
      const defaultGroupTitles = { group_owner: "ผู้สร้างกลุ่ม / ผู้ใหญ่บ้าน", group_silver: "ผู้ช่วยผู้นำกลุ่ม", group_silver_manager: "ผู้ดูแลกลุ่ม", group_red: "ประธานชมรม" };
      const directTitle = customGroupTitle || defaultGroupTitles[normalizedRoleKey] || roleText;
      tooltipMessage = (occupation ? "อาชีพ: " + occupation + "\n" : "") + directTitle;
    } else {
      tooltipMessage = (occupation ? "อาชีพ: " + occupation + "\n" : "") + roleText;
    }
    if (options.bindTooltip !== false) bindTooltip(badge, tooltipMessage);
    const icon = svgFor(normalizedRoleKey);
    if (iconColor) {
      icon.style.setProperty("color", iconColor, "important");
      // Freeze currentColor into literal SVG paint values. Global text-color
      // rules must never be able to turn a role crown black.
      icon.querySelectorAll('[fill="currentColor"]').forEach(shape => shape.setAttribute("fill", iconColor));
      icon.querySelectorAll('[stroke="currentColor"]').forEach(shape => shape.setAttribute("stroke", iconColor));
      icon.dataset.apesIconColor = iconColor;
    }
    badge.append(icon, document.createElement("span"));
    badge.lastChild.className = "apes-insignia-label";
    badge.lastChild.textContent = def.short;
    return badge;
  }
  function appendBadges(target, roleKeys, profile) {
    if (!target || !roleKeys) return;
    const roles = Array.isArray(roleKeys) ? roleKeys : [roleKeys];
    const seen = new Set();
    roles.forEach(item => {
      const roleKey = typeof item === "string" ? item : item?.role_key;
      // APES web crowns belong above the avatar, never beside the display name.
      if (!roleKey || roleKey === "executive" || roleKey.startsWith("web_") || seen.has(roleKey)) return;
      seen.add(roleKey);
      const suffixes = [];
      if (typeof item === "object") {
        if (item.competition_key) suffixes.push(item.competition_key);
        if (item.vip) suffixes.push("VIP");
      }
      const badge = createBadge(roleKey, suffixes.join(" · "), profile);
      if (badge) target.append(badge);
    });
  }
  function decorateAvatar(target, roleKey, profile) {
    const requestedRoleKey = normalizeRoleKey(roleKey);
    const normalizedRoleKey = requestedRoleKey === "executive" ? "web_executive" : requestedRoleKey;
    if (!target || !DEFINITIONS[normalizedRoleKey]) return;
    // The immutable APES owner already has a dedicated owner crown. Never draw a second web_owner crown.
    if (normalizedRoleKey === "web_owner" && target.classList.contains("apes-owner-frame")) {
      target.querySelectorAll(":scope > .apes-insignia-avatar-badge").forEach(node => node.remove());
      target.classList.remove("apes-insignia-avatar-owner");
      return;
    }
    // Make decoration idempotent: repeated profile/feed renders must never stack crowns.
    target.querySelectorAll(":scope > .apes-insignia-avatar-badge").forEach(node => node.remove());
    Object.values(DEFINITIONS).forEach(def => target.classList.remove("apes-insignia-avatar-" + def.cls));
    target.classList.add("apes-insignia-avatar", "apes-insignia-avatar-" + DEFINITIONS[normalizedRoleKey].cls);
    const badge = createBadge(normalizedRoleKey, profile?.vip ? "VIP" : "", profile);
    if (badge) {
      badge.classList.add("apes-insignia-avatar-badge");
      badge.dataset.apesRoleKey = normalizedRoleKey;
      target.append(badge);
    }
  }
  function htmlBadges(roleKeys) {
    const holder = document.createElement("span");
    appendBadges(holder, roleKeys);
    return holder.innerHTML;
  }
  async function loadForUsers(client, userIds) {
    const ids = [...new Set((userIds || []).filter(Boolean))];
    const result = {
      web: new Map(), trophies: new Map(), vip: new Set(), promo: new Set(),
      zodiac: new Map(), westernZodiac: new Map(), westernZodiacSource: new Map()
    };
    if (!client || !ids.length) return result;
    const [web, trophies, cosmetics, zodiacCrowns] = await Promise.all([
      client.from("apes_web_insignias").select("user_id,role_key,assigned_by").in("user_id", ids),
      client.from("apes_trophy_holders_public").select("user_id,placement,competition_key").in("user_id", ids),
      client.from("apes_member_cosmetics").select("user_id,cosmetic_key").eq("cosmetic_key", "blue_member_promo").in("user_id", ids),
      client.from("apes_member_crown_preferences").select("user_id,cosmetic_key,preference_source,western_zodiac_key,western_zodiac_source").in("user_id", ids)
    ]);
    if (web.error) console.warn("APES web insignias:", web.error);
    else {
      const priority = { web_owner: 6, web_auditor: 5, web_marketing: 4, web_accounting: 3, web_developer: 2, web_executive: 1, executive: 1 };
      (web.data || []).forEach(row => {
        const current = result.web.get(row.user_id);
        if (!current || (priority[row.role_key] || 0) > (priority[current] || 0)) result.web.set(row.user_id, row.role_key);
        if (row.role_key !== "web_owner" && row.assigned_by) result.vip.add(row.user_id);
      });
    }
    if (cosmetics.error) console.warn("APES member cosmetics:", cosmetics.error);
    else (cosmetics.data || []).forEach(row => result.promo.add(row.user_id));
    if (zodiacCrowns.error) console.warn("APES member animal symbols:", zodiacCrowns.error);
    else (zodiacCrowns.data || []).forEach(row => {
      // A member's explicit selection overrides the automatic birth-year crown.
      // An explicit "no display" choice remains authoritative because its preference_source
      // is user_choice with a null cosmetic_key; a manually selected animal still displays.
      // Otherwise, show the 12-animal zodiac crown assigned from the member's birth year.
      if (row.western_zodiac_source === "user_choice" && DEFINITIONS[row.western_zodiac_key]?.art === "western_zodiac") {
        result.westernZodiac.set(row.user_id, row.western_zodiac_key);
      } else if (row.preference_source === "user_choice") {
        if (DEFINITIONS[row.cosmetic_key]?.art === "zodiac" || DEFINITIONS[row.cosmetic_key]?.art === "animal") {
          result.zodiac.set(row.user_id, row.cosmetic_key);
        }
      } else if (row.preference_source === "birth_year" && DEFINITIONS[row.cosmetic_key]?.art === "zodiac") {
        result.zodiac.set(row.user_id, row.cosmetic_key);
      }
    });
    if (trophies.error) console.warn("APES trophy insignias:", trophies.error);
    else (trophies.data || []).forEach(row => {
      if (!result.trophies.has(row.user_id)) result.trophies.set(row.user_id, []);
      result.trophies.get(row.user_id).push({ role_key: "trophy_" + row.placement, competition_key: row.competition_key });
    });
    return result;
  }
  function decoratePromoAvatar(target, profile) {
    if (!target) return;
    decorateAvatar(target, "promo_blue", profile);
  }
  function birthdayMemberId(target, profile) {
    const owner = target?.closest?.("[data-apes-profile-id], [data-user-id]");
    return String(target?.dataset?.apesProfileId || target?.dataset?.userId ||
      target?.dataset?.profileId || profile?.id || owner?.dataset?.apesProfileId ||
      owner?.dataset?.userId || "");
  }
  function decorateBirthdayAvatar(target, cosmeticKey, profile) {
    const key = String(cosmeticKey || "").trim().toLowerCase();
    if (!target || !DEFINITIONS[key] ||
        !["zodiac", "animal", "western_zodiac"].includes(DEFINITIONS[key].art)) return;
    target.classList.add("apes-zodiac-avatar-host");
    target.querySelectorAll(":scope > .apes-zodiac-avatar-badge, :scope > .apes-western-zodiac-avatar-badge")
      .forEach(node => node.remove());
    const badge = createBadge(key, "", profile, { bindTooltip: false });
    if (!badge) return;
    badge.classList.add("apes-zodiac-avatar-badge");
    badge.dataset.apesCosmeticKey = key;
    badge.dataset.apesTooltip = "แตะเพื่อดูจำนวนวันที่เหลือก่อนวันเกิด";
    badge.title = "แตะเพื่อดูจำนวนวันที่เหลือก่อนวันเกิด";
    badge.setAttribute("aria-label", badge.title);
    badge.setAttribute("role", "button");
    badge.tabIndex = 0;
    const openCountdown = event => {
      event.preventDefault(); event.stopPropagation();
      if (badge.classList.contains("apes-tooltip-open")) {
        badge.classList.remove("apes-tooltip-open"); return;
      }
      const userId = birthdayMemberId(target, profile);
      if (!userId) {
        badge.dataset.apesTooltip = "ไม่พบข้อมูลสมาชิก กรุณาเปิดโปรไฟล์แล้วลองอีกครั้ง";
        badge.title = badge.dataset.apesTooltip;
        badge.classList.add("apes-tooltip-open"); return;
      }
      window.dispatchEvent(new CustomEvent("apes:birthday-crown-tap", { detail: { userId, badge } }));
    };
    badge.addEventListener("click", openCountdown);
    badge.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") openCountdown(event);
      else if (event.key === "Escape") badge.classList.remove("apes-tooltip-open");
    });
    badge.querySelector(".apes-insignia-label")?.remove();
    target.append(badge);
  }
  function decorateZodiacAvatar(target, cosmeticKey, profile) {
    decorateBirthdayAvatar(target, cosmeticKey, profile);
  }
  function decorateWesternZodiacAvatar(target, cosmeticKey, profile) {
    decorateBirthdayAvatar(target, cosmeticKey, profile);
  }
  window.apesInsignia = {
    createBadge, appendBadges, decorateAvatar, decoratePromoAvatar,
    decorateZodiacAvatar, decorateWesternZodiacAvatar, decorateBirthdayAvatar, bindTooltip,
    htmlBadges, loadForUsers, definitions: DEFINITIONS
  };
})();