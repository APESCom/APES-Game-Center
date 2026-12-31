(() => {
  "use strict";
  const dialog = document.getElementById("realmRankingDialog");
  document.querySelectorAll("[data-realm-ranking]").forEach(button => {
    button.addEventListener("click", () => {
      if (dialog?.showModal) dialog.showModal();
    });
  });
  dialog?.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  const featureDialog = document.getElementById("realmFeatureDialog");
  const featureTitle = document.getElementById("realmFeatureTitle");
  const featureMessage = document.getElementById("realmFeatureMessage");
  const featureIcon = document.getElementById("realmFeatureIcon");
  const featureCopy = {
    rewards: { icon: "🎁", title: "รางวัลแดนลับแล", message: "เมนูรางวัลจะเปิดใช้งานในพื้นที่แดนลับแลโดยตรง โดยจะไม่พาคุณออกไปหน้า APES อื่น" },
    shop: { icon: "🏪", title: "ร้านค้าแดนลับแล", message: "ร้านค้าเฉพาะแดนลับแลกำลังจัดพื้นที่ภายในอาณาจักรนี้ เมนูนี้จะไม่พาคุณออกจากแดนลับแล" },
    promotions: { icon: "🎀", title: "โปรโมชั่นแดนลับแล", message: "โปรโมชันของแดนลับแลจะแสดงในพื้นที่นี้โดยตรง ไม่ต้องออกไปหน้า APES อื่น" },
    settings: { icon: "⚙️", title: "ตั้งค่าแดนลับแล", message: "การตั้งค่าสำหรับแดนลับแลจะอยู่ภายในอาณาจักรนี้ เมนูนี้ยังไม่เปิดใช้งาน" },
    help: { icon: "❔", title: "ช่วยเหลือแดนลับแล", message: "ศูนย์ช่วยเหลือภายในแดนลับแลกำลังจัดทำ เพื่อให้คุณติดต่อทีมงานได้โดยไม่ออกจากพื้นที่นี้" }
  };
  document.querySelectorAll("[data-realm-feature]").forEach(button => {
    button.addEventListener("click", () => {
      const feature = featureCopy[button.dataset.realmFeature];
      if (!feature || !featureDialog?.showModal) return;
      featureIcon.textContent = feature.icon;
      featureTitle.textContent = feature.title;
      featureMessage.textContent = feature.message;
      featureDialog.showModal();
    });
  });
  featureDialog?.addEventListener("click", event => {
    if (event.target === featureDialog) featureDialog.close();
  });
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(new URL("./sw.js", document.baseURI), { scope: "./" })
        .then(registration => registration.update().catch(() => {}))
        .catch(error => console.warn("APES offline support could not be registered:", error));
    }, { once: true });
  }
})();