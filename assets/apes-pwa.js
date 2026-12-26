(() => {
  "use strict";
  const card = document.getElementById("apesInstallCard");
  const installButton = document.getElementById("apesInstallButton");
  const helpDialog = document.getElementById("apesInstallHelp");
  const helpTitle = document.getElementById("apesInstallHelpTitle");
  const helpSteps = document.getElementById("apesInstallHelpSteps");
  const closeHelp = document.getElementById("apesInstallHelpClose");
  if (!card || !installButton) return;

  let deferredPrompt = null;
  const isAndroid = /Android/i.test(navigator.userAgent);
  const isNativeApes = !!(window.ApesNative && typeof window.ApesNative.getFcmToken === "function");
  const androidApkUrl = "https://github.com/APESCom/APES-Game-Center/releases/download/android-latest/APES-ONE-Android.apk";
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  const installActions = installButton.closest(".apes-install-actions");
  const hideApesInstall = () => {
    installButton.hidden = true;
    installActions?.classList.add("single-action");
  };
  const showCard = () => { card.hidden = false; };

  function showHelp() {
    if (!helpDialog || !helpTitle || !helpSteps) return;
    if (isIOS) {
      helpTitle.textContent = "เพิ่ม APES ไปยังหน้าจอโฮม";
      helpSteps.innerHTML = "<li>เปิด APES ด้วย <b>Safari</b> (หากเปิดจากแอปอื่น ให้เลือกเปิดใน Safari)</li><li>แตะปุ่ม <b>แชร์</b> รูปลูกศรออกจากกรอบ</li><li>เลื่อนเมนูแล้วเลือก <b>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</b></li><li>แตะ <b>เพิ่ม (Add)</b> มุมขวาบน</li>";
    } else {
      helpTitle.textContent = "ติดตั้ง APES Android";
      helpSteps.innerHTML = "<li>แตะดาวน์โหลด แล้วรอให้ Chrome ดาวน์โหลด APK เสร็จ</li><li>แตะแถบแจ้งเตือน <b>ดาวน์โหลดเสร็จแล้ว</b> เพื่อเปิดตัวติดตั้งทันที</li><li>หาก Android ขออนุญาต ให้เปิด <b>อนุญาตจากแหล่งที่มานี้</b> แล้วกลับมาติดตั้ง</li><li>แตะ <b>ติดตั้ง</b> เพื่อเสร็จสิ้น ไม่ต้องค้นหาไฟล์ในโฟลเดอร์</li>";
    }
    if (typeof helpDialog.showModal === "function") helpDialog.showModal();
    else helpDialog.setAttribute("open", "");
  }

  // Keep the shared install card available so members can install Messenger
  // even when the main APES app is already installed.
  if (isNativeApes || isStandalone()) {
    hideApesInstall();
  } else if (isAndroid) {
    installButton.textContent = "APES ONE";
  }
  showCard();

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredPrompt = event;
    installButton.textContent = "APES ONE";
    showCard();
  });

  installButton.addEventListener("click", async () => {
    if (isAndroid) {
      installButton.disabled = true;
      installButton.textContent = "กำลังดาวน์โหลด…";
      if (window.ApesNative && typeof window.ApesNative.installApk === "function") {
        window.ApesNative.installApk(androidApkUrl);
      } else {
        window.open(androidApkUrl, "_blank", "noopener");
        window.setTimeout(showHelp, 900);
      }
      window.setTimeout(() => {
        installButton.disabled = false;
        installButton.textContent = "ติดตั้ง APES Android";
      }, 2500);
      return;
    }
    installButton.disabled = true;
    try {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") hideApesInstall();
        else installButton.textContent = "ลองติดตั้งอีกครั้ง";
      } else {
        showHelp();
      }
    } catch (error) {
      console.info("APES install prompt unavailable; showing browser instructions.", error);
      showHelp();
    } finally { installButton.disabled = false; }
  });

  const messengerInstallLink = document.getElementById("apesMessengerInstallLink");
  messengerInstallLink?.addEventListener("click", event => {
    const bridge = window.ApesNative;
    if (!bridge) return;

    event.preventDefault();
    if (typeof bridge.openExternalBrowser !== "function") {
      window.alert("กรุณาใช้ APES ONE Android เวอร์ชัน 1.0.5 ขึ้นไปก่อนติดตั้ง APES CHAT");
      return;
    }

    try {
      const target = new URL(messengerInstallLink.href, document.baseURI);
      if (target.origin !== window.location.origin || !["/messenger.html", "/chat/index.html"].includes(target.pathname)) {
        window.alert("ไม่สามารถเปิดหน้าติดตั้ง APES CHAT ได้");
        return;
      }
      bridge.openExternalBrowser(target.href);
    } catch (error) {
      console.warn("Could not open APES CHAT in the Android browser.", error);
      window.alert("เปิดเบราว์เซอร์เพื่อติดตั้ง APES CHAT ไม่สำเร็จ กรุณาลองอีกครั้ง");
    }
  });

  closeHelp?.addEventListener("click", () => helpDialog.close());
  helpDialog?.addEventListener("click", event => { if (event.target === helpDialog) helpDialog.close(); });
  window.addEventListener("appinstalled", () => { hideApesInstall(); deferredPrompt = null; });

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(new URL("./sw.js", document.baseURI), { scope: "./" })
        .then(registration => registration.update().catch(() => {}))
        .catch(error => console.warn("APES offline support could not be registered:", error));
    }, { once: true });
  }
})();
