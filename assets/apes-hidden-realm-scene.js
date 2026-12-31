(() => {
  "use strict";
  const img = document.querySelector(".welcome-strip .realm-scenery-image");
  const client = window.apesSupabaseClient;
  if (!img || !client?.storage) return;
  const fallback = img.getAttribute("src");
  const key = "hidden-realm/kingdom-scene";
  const { data } = client.storage.from("apes-hidden-realm-scenes").getPublicUrl(key);
  if (!data?.publicUrl) return;
  const candidate = data.publicUrl + "?v=" + Date.now();
  img.addEventListener("error", () => {
    if (img.src !== new URL(fallback, location.href).href) img.src = fallback;
  }, { once: true });
  img.src = candidate;
})();
