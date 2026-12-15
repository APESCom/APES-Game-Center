/* APES ONE seasonal theme scheduler.
 * Switches by Thailand time automatically; no server job or manual publish is needed.
 * Christmas: Dec 12-25 | Winter: Dec 26-30 | New Year: Dec 31-Jan 1
 */
(function () {
  "use strict";
  const STYLE_ID = "apes-seasonal-theme-link";
  const DEFAULT_THEME_COLOR = (document.querySelector('meta[name="theme-color"]') || {}).content || "#064322";
  const SEASONS = {
    christmas: { themeColor: "#064322", realmThemeColor: "#171108" },
    winter: { themeColor: "#064322", realmThemeColor: "#102337" },
    newyear: { themeColor: "#064322", realmThemeColor: "#151e31" }
  };

  function isHiddenRealm() {
    return !!(document.body && document.body.dataset.apesTheme === "realm-gold") ||
      document.documentElement.classList.contains("realm-messenger");
  }

  function bangkokDate() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Bangkok", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const values = {};
    parts.forEach(function (part) {
      if (part.type === "month" || part.type === "day") values[part.type] = Number(part.value);
    });
    return values;
  }

  function selectSeason(date) {
    const month = date.month;
    const day = date.day;
    if (month === 12 && day >= 12 && day <= 25) return "christmas";
    if (month === 12 && day >= 26 && day <= 30) return "winter";
    if ((month === 12 && day === 31) || (month === 1 && day === 1)) return "newyear";
    return "default";
  }

  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const link = document.createElement("link");
    link.id = STYLE_ID;
    link.rel = "stylesheet";
    link.href = "assets/apes-seasonal-theme.css?v=14";
    document.head.appendChild(link);
  }

  function applySeason() {
    if (!document.body) return;
    // The login page owns a fixed cream-and-gold palette; seasonal site themes
    // must not inject global dark surfaces or recolor its form controls.
    if (document.querySelector(".auth-card")) {
      delete document.documentElement.dataset.apesSeason;
      delete document.body.dataset.apesSeason;
      return;
    }
    let season = "default";
    try {
      season = selectSeason(bangkokDate());
    } catch (error) {
      season = "default";
    }
    if (season === "default") {
      delete document.documentElement.dataset.apesSeason;
      delete document.body.dataset.apesSeason;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta && meta.dataset.apesSeasonManaged === "true") {
        meta.content = meta.dataset.apesOriginalColor || DEFAULT_THEME_COLOR;
        delete meta.dataset.apesSeasonManaged;
        delete meta.dataset.apesOriginalColor;
      }
      return;
    }
    installStyle();
    document.documentElement.dataset.apesSeason = season;
    document.body.dataset.apesSeason = season;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      if (meta.dataset.apesSeasonManaged !== "true") {
        meta.dataset.apesOriginalColor = meta.content || DEFAULT_THEME_COLOR;
        meta.dataset.apesSeasonManaged = "true";
      }
      meta.content = isHiddenRealm() ? SEASONS[season].realmThemeColor : SEASONS[season].themeColor;
    }
  }

  applySeason();
  window.addEventListener("pageshow", applySeason);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) applySeason();
  });
  window.setInterval(applySeason, 60000);
})();