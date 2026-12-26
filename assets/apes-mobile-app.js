(() => {
  "use strict";

  const nav = document.getElementById("apesMobileAppNav");
  const moreMenu = document.getElementById("apesMobileMoreMenu");
  if (!nav || !moreMenu) return;

  const byId = id => document.getElementById(id);

  // Move the existing profile card into the mobile account sheet instead of
  // duplicating profile, contact, security, and member-search logic.
  const profileMount = byId("apesMobileProfileMount");
  const profileCard = document.querySelector(".left-rail .profile-card");
  if (profileMount && profileCard && profileCard.parentElement) {
    const originalRail = profileCard.parentElement;
    const marker = document.createComment("APES profile card desktop position");
    originalRail.insertBefore(marker, profileCard);
    const mobileProfileQuery = window.matchMedia("(max-width: 760px)");
    const placeProfileCard = mediaEvent => {
      const isMobile = typeof mediaEvent?.matches === "boolean"
        ? mediaEvent.matches
        : mobileProfileQuery.matches;
      if (isMobile && !profileMount.contains(profileCard)) {
        profileMount.append(profileCard);
      } else if (!isMobile && !originalRail.contains(profileCard) && marker.parentNode) {
        marker.parentNode.insertBefore(profileCard, marker.nextSibling);
      }
    };
    placeProfileCard();
    if (typeof mobileProfileQuery.addEventListener === "function") {
      mobileProfileQuery.addEventListener("change", placeProfileCard);
    } else if (typeof mobileProfileQuery.addListener === "function") {
      mobileProfileQuery.addListener(placeProfileCard);
    }
  }

  const closeMoreMenu = () => {
    if (moreMenu.open) {
      if (typeof moreMenu.close === "function") moreMenu.close();
      else moreMenu.removeAttribute("open");
    }
    nav.querySelector('[data-mobile-action="more"]')?.setAttribute("aria-expanded", "false");
    updateActiveNav();
  };

  function openMoreMenu() {
    if (typeof moreMenu.showModal === "function") moreMenu.showModal();
    else moreMenu.setAttribute("open", "");
    const moreButton = nav.querySelector('[data-mobile-action="more"]');
    moreButton?.setAttribute("aria-expanded", "true");
    moreButton?.classList.add("is-active");
  }

  function updateActiveNav() {
    const activeTab = document.querySelector(".section-tab.active");
    const currentView = activeTab?.dataset.view || "";
    const selected = currentView === "pages" ? "more" : currentView;
    nav.querySelectorAll("[data-mobile-view]").forEach(button => {
      const active = button.dataset.mobileView === selected;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    const moreButton = nav.querySelector('[data-mobile-action="more"]');
    const moreActive = selected === "more" ||
      (!activeTab && Boolean(document.querySelector(".main-column.frame-active")));
    moreButton?.classList.toggle("is-active", moreActive);
    if (moreActive) moreButton?.setAttribute("aria-current", "page");
    else moreButton?.removeAttribute("aria-current");
  }

  function activateView(view) {
    closeMoreMenu();

    // Return from an in-page routed view before changing the home section.
    const centralFrame = byId("centralFrame");
    if (centralFrame && !centralFrame.hidden) byId("frameHomeButton")?.click();

    const tab = document.querySelector('.section-tab[data-view="' + view + '"]');
    if (!tab) return;
    tab.click();
    updateActiveNav();
  }

  function triggerExistingControl(id) {
    closeMoreMenu();
    const control = byId(id);
    if (control) control.click();
  }

  nav.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || !nav.contains(button)) return;

    const view = button.dataset.mobileView;
    const action = button.dataset.mobileAction;
    if (view) {
      activateView(view);
      return;
    }

    if (action === "messenger") {
      if (window.ApesNative && typeof window.ApesNative.openChatApp === "function") {
        window.ApesNative.openChatApp();
      } else {
        window.location.assign(new URL("chat/index.html", window.location.href).href);
      }
    } else if (action === "more") {
      openMoreMenu();
    }
  });

  moreMenu.addEventListener("click", event => {
    const closeButton = event.target.closest("[data-mobile-close]");
    if (closeButton || event.target === moreMenu) {
      closeMoreMenu();
      return;
    }

    const viewButton = event.target.closest("[data-mobile-view]");
    if (viewButton && moreMenu.contains(viewButton)) {
      activateView(viewButton.dataset.mobileView);
      return;
    }

    const actionButton = event.target.closest('[data-mobile-action="logout"]');
    if (actionButton && moreMenu.contains(actionButton)) {
      triggerExistingControl("logoutButton");
      return;
    }
    if (event.target.closest("a[href]")) closeMoreMenu();
  });

  // Keep the new tab bar synchronized with the existing, single navigation
  // implementation so we do not create a second page-router state machine.
  document.querySelectorAll(".section-tab").forEach(tab => {
    tab.addEventListener("click", () => window.setTimeout(updateActiveNav, 0));
  });

  const mainColumn = document.querySelector(".main-column");
  if (mainColumn && "MutationObserver" in window) {
    new MutationObserver(updateActiveNav).observe(mainColumn, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  // Mirror the unread count from the existing Messenger badge.
  const sourceBadge = byId("messengerUnreadBadge");
  const mobileBadge = byId("apesMobileMessengerBadge");
  if (sourceBadge && mobileBadge) {
    const syncBadge = () => {
      mobileBadge.textContent = sourceBadge.textContent;
      mobileBadge.hidden = sourceBadge.hidden || !sourceBadge.textContent.trim();
    };
    syncBadge();
    if ("MutationObserver" in window) {
      new MutationObserver(syncBadge).observe(sourceBadge, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true
      });
    }
  }

  // Keep the established APES search behavior, but expose it in the mobile app bar.
  const globalSearch = byId("globalSearch");
  if (globalSearch && window.matchMedia("(max-width: 760px)").matches) {
    globalSearch.placeholder = "ค้นหา APES";
    globalSearch.setAttribute("aria-label", "ค้นหา APES");
  }

  updateActiveNav();
})();