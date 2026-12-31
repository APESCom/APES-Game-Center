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
})();
