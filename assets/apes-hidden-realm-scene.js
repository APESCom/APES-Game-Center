(() => {
  "use strict";
  const img = document.querySelector(".realm-scene-image");
  const client = window.apesSupabaseClient;
  if (!img || !client?.storage) return;

  const fallback = img.getAttribute("src");
  const key = "hidden-realm/kingdom-scene";
  const storage = client.storage.from("apes-hidden-realm-scenes");
  const { data } = storage.getPublicUrl(key);
  if (!data?.publicUrl) return;

  const remote = data.publicUrl + "?v=" + Date.now();
  img.addEventListener("error", () => {
    if (fallback && img.src !== new URL(fallback, location.href).href) {
      img.src = fallback;
    }
  }, { once: true });
  img.src = remote;
})();
