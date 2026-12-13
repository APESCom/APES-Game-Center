(() => {
  "use strict";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const DEFINITIONS = {
    web_owner: { label: "เจ้าของเว็บ APES", short: "OWNER", cls: "owner", art: "crown" },
    web_executive: { label: "ผู้บริหารเว็บ APES", short: "EXECUTIVE", cls: "executive", art: "crown" },
    web_auditor: { label: "ผู้ควบคุม / ตรวจสอบ APES", short: "AUDIT", cls: "auditor", art: "crown" },
    group_owner: { label: "เจ้าของกลุ่ม", short: "GROUP OWNER", cls: "group-owner", art: "crown" },
    group_admin: { label: "แอดมินกลุ่ม", short: "GROUP ADMIN", cls: "group-admin", art: "shield" },
    group_silver: { label: "ผู้บริหารกลุ่ม", short: "GROUP EXEC", cls: "group-silver", art: "crown" },
    group_red: { label: "ผู้ได้รับแต่งตั้ง", short: "GROUP ROLE", cls: "group-red", art: "crown" },
    trophy_1: { label: "ถ้วยรางวัลอันดับ 1", short: "1ST", cls: "trophy-1", art: "trophy" },
    trophy_2: { label: "ถ้วยรางวัลอันดับ 2", short: "2ND", cls: "trophy-2", art: "trophy" },
    trophy_3: { label: "ถ้วยรางวัลอันดับ 3", short: "3RD", cls: "trophy-3", art: "trophy" }
  };
  function svgFor(kind) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 32 28");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const add = (tag, attrs) => {
      const node = document.createElementNS(SVG_NS, tag);
      Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
      svg.append(node);
    };
    if (kind === "trophy") {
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
      } else if (kind === "group_silver") {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#e7edf2", stroke: "#8795a1", "stroke-width": ".8" });
        add("path", { d: "m16 12 2 3-2 3v-6Z", fill: "#ffffff" });
      } else if (kind === "group_red") {
        add("path", { d: "m16 11 4 4-4 5-4-5 4-4Z", fill: "#f04444", stroke: "#9d2020", "stroke-width": ".8" });
        add("path", { d: "m16 12 2 3-2 3v-6Z", fill: "#ffd8d8" });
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
  function createBadge(roleKey, titleSuffix, profile) {
    const normalizedRoleKey = roleKey === "executive" ? "web_executive" : roleKey;
    const def = DEFINITIONS[normalizedRoleKey];
    if (!def) return null;
    const badge = document.createElement("span");
    badge.className = "apes-insignia apes-insignia-" + def.cls;
    const roleText = def.label + (titleSuffix ? " · " + titleSuffix : "");
    const occupation = String(profile?.occupation_label || "").trim();
    let tooltipMessage;
    if (normalizedRoleKey.startsWith("group_")) {
      const suffixParts = String(titleSuffix || "").split(" · ").map(part => part.trim()).filter(Boolean);
      const customGroupTitle = suffixParts.filter(part => part !== "VIP").join(" · ") ||
        String(profile?.groupPositionTitle || "").trim();
      let groupRoleText = customGroupTitle || roleText;
      if (suffixParts.includes("VIP") && !groupRoleText.includes("VIP")) groupRoleText += " · VIP";
      tooltipMessage = (occupation ? "อาชีพ: " + occupation + "\n" : "") +
        "ผู้นำกลุ่ม: " + groupRoleText;
    } else {
      tooltipMessage = (occupation ? "อาชีพ: " + occupation + "\n" : "") + roleText;
    }
    bindTooltip(badge, tooltipMessage);
    badge.append(svgFor(roleKey), document.createElement("span"));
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
    const normalizedRoleKey = roleKey === "executive" ? "web_executive" : roleKey;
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
    const result = { web: new Map(), trophies: new Map(), vip: new Set() };
    if (!client || !ids.length) return result;
    const [web, trophies] = await Promise.all([
      client.from("apes_web_insignias").select("user_id,role_key,assigned_by").in("user_id", ids),
      client.from("apes_trophy_holders_public").select("user_id,placement,competition_key").in("user_id", ids)
    ]);
    if (web.error) console.warn("APES web insignias:", web.error);
    else {
      const priority = { web_owner: 3, web_auditor: 2, web_executive: 1, executive: 1 };
      (web.data || []).forEach(row => {
        const current = result.web.get(row.user_id);
        if (!current || (priority[row.role_key] || 0) > (priority[current] || 0)) result.web.set(row.user_id, row.role_key);
        if (row.role_key !== "web_owner" && row.assigned_by) result.vip.add(row.user_id);
      });
    }
    if (trophies.error) console.warn("APES trophy insignias:", trophies.error);
    else (trophies.data || []).forEach(row => {
      if (!result.trophies.has(row.user_id)) result.trophies.set(row.user_id, []);
      result.trophies.get(row.user_id).push({ role_key: "trophy_" + row.placement, competition_key: row.competition_key });
    });
    return result;
  }
  window.apesInsignia = { createBadge, appendBadges, decorateAvatar, bindTooltip, htmlBadges, loadForUsers, definitions: DEFINITIONS };
})();