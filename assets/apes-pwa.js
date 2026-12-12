(() => {
  "use strict";
  const card = document.getElementById("apesInstallCard");
  const installButton = document.getElementById("apesInstallButton");
  const dismissButton = document.getElementById("apesInstallDismiss");
  const helpDialog = document.getElementById("apesInstallHelp");
  const helpTitle = document.getElementById("apesInstallHelpTitle");
  const helpSteps = document.getElementById("apesInstallHelpSteps");
  const closeHelp = document.getElementById("apesInstallHelpClose");
  if (!card || !installButton) return;

  let deferredPrompt = null;
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const dismissedRecently = () => {
    try { return Number(localStorage.getItem("apesInstallDismissedUntil") || 0) > Date.now(); }
    catch (_) { return false; }
  };
  const hideCard = () => { card.hidden = true; };
  const showCard = () => { if (!isStandalone() && !dismissedRecently()) card.hidden = false; };

  function showHelp() {
    if (!helpDialog || !helpTitle || !helpSteps) return;
    if (isIOS) {
      helpTitle.textContent = "เพิ่ม APES ไปยังหน้าจอโฮม";
      helpSteps.innerHTML = "<li>เปิด APES ด้วย <b>Safari</b> (หากเปิดจากแอปอื่น ให้เลือกเปิดใน Safari)</li><li>แตะปุ่ม <b>แชร์</b> รูปลูกศรออกจากกรอบ</li><li>เลื่อนเมนูแล้วเลือก <b>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</b></li><li>แตะ <b>เพิ่ม (Add)</b> มุมขวาบน</li>";
    } else {
      helpTitle.textContent = "ติดตั้ง APES บนมือถือ";
      helpSteps.innerHTML = "<li>เปิด APES ด้วย <b>Chrome</b> หรือเบราว์เซอร์ที่รองรับ</li><li>แตะเมนู <b>⋮</b> มุมขวาบน</li><li>เลือก <b>ติดตั้งแอป (Install app)</b> หรือ <b>เพิ่มไปยังหน้าจอหลัก (Add to Home screen)</b></li><li>ยืนยันการติดตั้ง แล้วไอคอน APES จะอยู่บนหน้าจอมือถือ</li>";
    }
    if (typeof helpDialog.showModal === "function") helpDialog.showModal();
    else helpDialog.setAttribute("open", "");
  }

  if (isStandalone()) hideCard(); else showCard();

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredPrompt = event;
    installButton.textContent = "ติดตั้ง APES";
    showCard();
  });

  installButton.addEventListener("click", async () => {
    installButton.disabled = true;
    try {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") hideCard();
        else installButton.textContent = "ลองติดตั้งอีกครั้ง";
      } else {
        showHelp();
      }
    } catch (error) {
      console.info("APES install prompt unavailable; showing browser instructions.", error);
      showHelp();
    } finally { installButton.disabled = false; }
  });

  dismissButton?.addEventListener("click", () => {
    hideCard();
    try { localStorage.setItem("apesInstallDismissedUntil", String(Date.now() + 7 * 86400000)); } catch (_) {}
  });
  closeHelp?.addEventListener("click", () => helpDialog.close());
  helpDialog?.addEventListener("click", event => { if (event.target === helpDialog) helpDialog.close(); });
  window.addEventListener("appinstalled", () => { hideCard(); deferredPrompt = null; });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(new URL("./sw.js", document.baseURI), { scope: "./" })
        .then(registration => registration.update().catch(() => {}))
        .catch(error => console.warn("APES offline support could not be registered:", error));
    }, { once: true });
  }
})();
