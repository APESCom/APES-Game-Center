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
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(new URL("./sw.js", document.baseURI), { scope: "./" })
        .then(registration => registration.update().catch(() => {}))
        .catch(error => console.warn("APES offline support could not be registered:", error));
    }, { once: true });
  }
})();