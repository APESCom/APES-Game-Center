(() => {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  if (params.get("welcome") !== "signup") return;

  const dialog = document.getElementById("apesSignupWelcome");
  const canvas = document.getElementById("apesSignupFireworks");
  const client = window.apesSupabaseClient;
  if (!dialog || !canvas || !client?.auth) return;

  let opened = false;
  let animationFrame = 0;
  let resizeHandler = null;

  function clearWelcomeFlag() {
    const url = new URL(window.location.href);
    url.searchParams.delete("welcome");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }

  function launchFireworks() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const colors = ["#F7CC05", "#FF5D73", "#45C9F5", "#B78CFF", "#FFFFFF", "#FF9E35", "#76E6A6"];
    const particles = [];
    const startedAt = performance.now();
    const burstSpots = [
      [0.16, 0.22], [0.82, 0.18], [0.88, 0.56],
      [0.12, 0.65], [0.52, 0.12], [0.72, 0.78],
      [0.31, 0.82], [0.94, 0.35], [0.05, 0.42]
    ];
    let nextBurst = startedAt;
    let burstIndex = 0;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(window.innerWidth * ratio);
      canvas.height = Math.round(window.innerHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    resize();
    resizeHandler = resize;
    window.addEventListener("resize", resizeHandler, { passive: true });

    function burst(x, y, size) {
      const count = size || 88;
      const baseHue = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i / count) + (Math.random() - 0.5) * 0.11;
        const speed = 1.5 + Math.random() * 4.4;
        const life = 48 + Math.floor(Math.random() * 42);
        particles.push({
          x, y, px: x, py: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life, maxLife: life,
          size: 1.2 + Math.random() * 2.2,
          color: Math.random() < 0.24 ? baseHue : colors[Math.floor(Math.random() * colors.length)]
        });
      }
      for (let i = 0; i < 16; i += 1) {
        const angle = Math.PI * 2 * i / 16;
        particles.push({
          x, y, px: x, py: y,
          vx: Math.cos(angle) * (5.2 + Math.random() * 1.8),
          vy: Math.sin(angle) * (5.2 + Math.random() * 1.8),
          life: 35, maxLife: 35, size: 1.1, color: "#FFF4B5"
        });
      }
    }

    function animate(now) {
      const width = window.innerWidth;
      const height = window.innerHeight;
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = "lighter";

      if (now - startedAt < 6100 && now >= nextBurst) {
        const spot = burstSpots[burstIndex % burstSpots.length];
        burst(width * spot[0], height * spot[1], 82 + Math.floor(Math.random() * 35));
        if (burstIndex % 3 === 1) {
          burst(width * (0.2 + Math.random() * 0.6), height * (0.12 + Math.random() * 0.72), 56);
        }
        burstIndex += 1;
        nextBurst = now + 420 + Math.random() * 280;
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.px = p.x; p.py = p.y;
        p.x += p.vx; p.y += p.vy;
        p.vx *= 0.986; p.vy = p.vy * 0.986 + 0.035;
        p.life -= 1;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        const opacity = Math.max(0, p.life / p.maxLife);
        context.globalAlpha = opacity;
        context.strokeStyle = p.color;
        context.lineWidth = p.size;
        context.beginPath();
        context.moveTo(p.px, p.py);
        context.lineTo(p.x, p.y);
        context.stroke();
        context.globalAlpha = Math.min(1, opacity * 1.15);
        context.fillStyle = p.color;
        context.beginPath();
        context.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
        context.fill();
      }

      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
      if (now - startedAt < 7200 || particles.length) {
        animationFrame = window.requestAnimationFrame(animate);
      } else {
        context.clearRect(0, 0, width, height);
        window.removeEventListener("resize", resizeHandler);
        resizeHandler = null;
      }
    }
    animationFrame = window.requestAnimationFrame(animate);
  }

  function showWelcome() {
    if (opened) return;
    opened = true;
    clearWelcomeFlag();
    if (typeof dialog.showModal === "function") dialog.showModal();
    launchFireworks();
    document.getElementById("apesSignupWelcomeClose")?.focus();
  }

  function closeWelcome() {
    if (dialog.open) dialog.close();
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    if (resizeHandler) window.removeEventListener("resize", resizeHandler);
    const context = canvas.getContext("2d");
    context?.clearRect(0, 0, canvas.width, canvas.height);
  }

  document.getElementById("apesSignupWelcomeClose")?.addEventListener("click", closeWelcome);
  document.getElementById("apesSignupWelcomeStart")?.addEventListener("click", closeWelcome);
  dialog.addEventListener("click", event => {
    if (event.target === dialog) closeWelcome();
  });

  client.auth.onAuthStateChange((_event, session) => {
    if (session) showWelcome();
  });
  client.auth.getSession().then(({ data, error }) => {
    if (!error && data?.session) showWelcome();
  }).catch(error => console.warn("APES signup welcome session check:", error));
})();