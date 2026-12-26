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
  const latestAndroidVersion = "1.0.10";
  const androidUpdatedAt = "27 ธ.ค. 2569";
  const androidApkUrl = "https://github.com/APESCom/APES-Game-Center/releases/download/android-latest/APES-ONE-Android.apk";
  const versionInfo = document.getElementById("apesAndroidVersionInfo");
  let installedAndroidVersion = "";
  try {
    if (isNativeApes && typeof window.ApesNative.getAppVersionName === "function") {
      installedAndroidVersion = String(window.ApesNative.getAppVersionName() || "").trim();
    }
  } catch (error) {
    console.warn("Could not read installed APES Android version.", error);
  }
  const compareVersions = (left, right) => {
    const a = String(left).split(".").map(part => Number(part) || 0);
    const b = String(right).split(".").map(part => Number(part) || 0);
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      const difference = (a[index] || 0) - (b[index] || 0);
      if (difference) return difference;
    }
    return 0;
  };
  const installedIsCurrent = !!installedAndroidVersion &&
    compareVersions(installedAndroidVersion, latestAndroidVersion) >= 0;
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
      helpTitle.textContent = "ติดตั้ง APES ONE + APES CHAT";
      helpSteps.innerHTML = "<li>แตะดาวน์โหลดแพ็กเกจ APES ONE + APES CHAT เพียงไฟล์เดียว</li><li>เปิดไฟล์ที่ดาวน์โหลด แล้วแตะ <b>ติดตั้ง/อัปเดต</b></li><li>หาก Android ขออนุญาต ให้เปิด <b>อนุญาตจากแหล่งที่มานี้</b> แล้วกลับมาติดตั้ง</li><li>เสร็จแล้วจะมีไอคอน <b>APES ONE</b> และ <b>APES CHAT</b> แยกกันบนหน้าจอ</li>";
    }
    if (typeof helpDialog.showModal === "function") helpDialog.showModal();
    else helpDialog.setAttribute("open", "");
  }

  // Report the actual installed native version when the APK exposes it.
  // Older APKs cannot report it, so keep the update action visible until upgraded.
  if (versionInfo) {
    if (isNativeApes && installedAndroidVersion) {
      versionInfo.textContent = installedIsCurrent
        ? `รุ่นในเครื่อง v${installedAndroidVersion} · รุ่นล่าสุดแล้ว · อัปเดต ${androidUpdatedAt}`
        : `รุ่นในเครื่อง v${installedAndroidVersion} · มีรุ่นใหม่ v${latestAndroidVersion} · อัปเดต ${androidUpdatedAt}`;
    } else if (isNativeApes) {
      versionInfo.textContent = `ตรวจสอบรุ่นในเครื่องไม่ได้ · รุ่นล่าสุด v${latestAndroidVersion} · อัปเดต ${androidUpdatedAt}`;
    } else {
      versionInfo.textContent = `รุ่นล่าสุด Android v${latestAndroidVersion} · อัปเดต ${androidUpdatedAt}`;
    }
  }

  if (isNativeApes && installedIsCurrent) {
    hideApesInstall();
  } else if (isNativeApes) {
    installButton.textContent = `อัปเดตเป็น v${latestAndroidVersion}`;
    installButton.setAttribute("aria-label", `อัปเดต APES ONE และ APES CHAT เป็นเวอร์ชัน ${latestAndroidVersion}`);
  } else if (isStandalone()) {
    hideApesInstall();
  } else if (isAndroid) {
    installButton.textContent = "ติดตั้ง 2 แอป";
    installButton.setAttribute("aria-label", "ติดตั้ง APES ONE และ APES CHAT");
  } else {
    installButton.textContent = "APES ONE";
    installButton.setAttribute("aria-label", "ติดตั้ง APES ONE");
  }
  showCard();

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredPrompt = event;
    installButton.textContent = isNativeApes
      ? `อัปเดตเป็น v${latestAndroidVersion}`
      : (isAndroid ? "ติดตั้ง 2 แอป" : "APES ONE");
    installButton.setAttribute("aria-label", isNativeApes
      ? `อัปเดต APES ONE และ APES CHAT เป็นเวอร์ชัน ${latestAndroidVersion}`
      : (isAndroid ? "ติดตั้ง APES ONE และ APES CHAT" : "ติดตั้ง APES ONE"));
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
        installButton.textContent = isNativeApes
          ? `อัปเดตเป็น v${latestAndroidVersion}`
          : "ติดตั้ง 2 แอป";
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

  const openNativeChat = event => {
    const bridge = window.ApesNative;
    if (!bridge || typeof bridge.openChatApp !== "function") return false;
    event.preventDefault();
    bridge.openChatApp();
    return true;
  };

  document.getElementById("messengerTopButton")?.addEventListener("click", event => {
    openNativeChat(event);
  });

  const messengerInstallLink = document.getElementById("apesMessengerInstallLink");
  messengerInstallLink?.addEventListener("click", event => {
    if (openNativeChat(event)) return;

    const bridge = window.ApesNative;
    // Older APES ONE APKs already have the secure APK installer bridge.
    // Use it once to update the existing app; the update adds the APES CHAT icon.
    if (bridge && typeof bridge.installApk === "function") {
      event.preventDefault();
      bridge.installApk(androidApkUrl);
      return;
    }

    // On Android browsers, the same official APK installs both launcher icons.
    // On desktop and iOS, keep the normal web-chat destination.
    if (isAndroid) {
      event.preventDefault();
      window.location.assign(androidApkUrl);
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
