(() => {
  "use strict";

  const metadataCache = new Map();
  const URL_PATTERN = /(?:https?:\/\/[^\s<>"'\x60]+|(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s<>"'\x60]+)/gi;
  const VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{6,20}$/;

  function trimUrlPunctuation(value) {
    let url = value;
    while (/[.,!?;:]+$/.test(url)) url = url.slice(0, -1);
    while (url.endsWith(")") && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
      url = url.slice(0, -1);
    }
    while (url.endsWith("]") && (url.match(/\[/g) || []).length < (url.match(/\]/g) || []).length) {
      url = url.slice(0, -1);
    }
    return url;
  }

  function normalizeUrl(value) {
    const raw = String(value || "").trim();
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
    try {
      const url = new URL(withProtocol);
      if (url.protocol !== "https:" && url.protocol !== "http:") return null;
      return url;
    } catch (_) {
      return null;
    }
  }

  function parseYouTubeUrl(value) {
    const url = normalizeUrl(value);
    if (!url) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const isShortDomain = host === "youtu.be";
    const isYouTubeDomain = host === "youtube.com" || host.endsWith(".youtube.com");
    if (!isShortDomain && !isYouTubeDomain) return null;

    let videoId = "";
    if (isShortDomain) {
      videoId = url.pathname.split("/").filter(Boolean)[0] || "";
    } else if (url.pathname === "/watch") {
      videoId = url.searchParams.get("v") || "";
    } else {
      const match = url.pathname.match(/^\/(?:shorts|live|embed|v)\/([a-zA-Z0-9_-]+)/);
      if (match) videoId = match[1];
    }
    if (!VIDEO_ID_PATTERN.test(videoId)) return null;

    let start = Number(url.searchParams.get("start") || 0);
    if (!start && url.searchParams.has("t")) {
      const time = url.searchParams.get("t") || "";
      const parts = time.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
      if (parts) start = Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0);
      else if (/^\d+$/.test(time)) start = Number(time);
    }
    return {
      id: videoId,
      url: url.href,
      canonical: "https://www.youtube.com/watch?v=" + videoId,
      embed: "https://www.youtube-nocookie.com/embed/" + videoId + (start > 0 ? "?start=" + Math.floor(start) : ""),
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg"
    };
  }

  function getVideoMetadata(info) {
    const cacheKey = info.canonical;
    if (metadataCache.has(cacheKey)) return metadataCache.get(cacheKey);
    const request = (async () => {
      const endpoint = new URL("https://www.youtube.com/oembed");
      endpoint.searchParams.set("url", info.url);
      endpoint.searchParams.set("format", "json");
      endpoint.searchParams.set("maxwidth", "640");
      endpoint.searchParams.set("maxheight", "360");
      const response = await fetch(endpoint.href, { credentials: "omit" });
      if (!response.ok) throw new Error("YouTube metadata request failed: " + response.status);
      const data = await response.json();
      return {
        title: typeof data.title === "string" ? data.title : "",
        author: typeof data.author_name === "string" ? data.author_name : "",
        thumbnail: typeof data.thumbnail_url === "string" && /^https:\/\/(?:i\.ytimg\.com|img\.youtube\.com)\//i.test(data.thumbnail_url)
          ? data.thumbnail_url
          : info.thumbnail
      };
    })().catch(error => {
      console.warn("APES YouTube preview metadata:", error);
      return null;
    });
    metadataCache.set(cacheKey, request);
    return request;
  }

  function makeElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function createYouTubePreview(info) {
    const card = makeElement("section", "apes-youtube-preview");
    const link = makeElement("a", "apes-youtube-preview-link");
    link.href = info.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", "เปิดวิดีโอนี้บน YouTube");

    const thumbnail = makeElement("span", "apes-youtube-thumbnail");
    const image = makeElement("img");
    image.src = info.thumbnail;
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => {
      image.hidden = true;
      thumbnail.classList.add("apes-youtube-thumbnail-fallback");
    }, { once: true });
    thumbnail.append(image, makeElement("span", "apes-youtube-play-icon", "▶"));

    const details = makeElement("span", "apes-youtube-details");
    details.append(
      makeElement("span", "apes-youtube-provider", "YOUTUBE VIDEO"),
      makeElement("strong", "apes-youtube-title", "วิดีโอ YouTube"),
      makeElement("small", "apes-youtube-channel", "กำลังอ่านข้อมูลคลิป..."),
      makeElement("span", "apes-youtube-open-label", "เปิดบน YouTube ↗")
    );
    link.append(thumbnail, details);

    const actions = makeElement("div", "apes-youtube-actions");
    const playButton = makeElement("button", "apes-youtube-play-button", "▶ เล่นวิดีโอใน APES");
    playButton.type = "button";
    const player = makeElement("div", "apes-youtube-player");
    player.hidden = true;
    playButton.addEventListener("click", () => {
      if (!player.firstChild) {
        const frame = makeElement("iframe");
        frame.src = info.embed + (info.embed.includes("?") ? "&" : "?") + "autoplay=1&rel=0";
        frame.title = "วิดีโอ YouTube";
        frame.loading = "lazy";
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
        frame.allowFullscreen = true;
        player.append(frame);
      }
      player.hidden = !player.hidden;
      playButton.textContent = player.hidden ? "▶ เล่นวิดีโอใน APES" : "ซ่อนวิดีโอ";
    });
    actions.append(playButton);
    card.append(link, actions, player);

    getVideoMetadata(info).then(data => {
      if (!data) {
        details.querySelector(".apes-youtube-channel").textContent = "คลิกเพื่อดูชื่อคลิปและรายละเอียดบน YouTube";
        return;
      }
      details.querySelector(".apes-youtube-title").textContent = data.title || "วิดีโอ YouTube";
      details.querySelector(".apes-youtube-channel").textContent = data.author ? "ช่อง " + data.author : "YouTube";
      if (data.thumbnail && image.src !== data.thumbnail) image.src = data.thumbnail;
      if (data.title) link.setAttribute("aria-label", "เปิดวิดีโอ " + data.title + " บน YouTube");
      if (data.author) {
        const channel = details.querySelector(".apes-youtube-channel");
        channel.title = data.author;
      }
    });
    return card;
  }

  function createRichText(value, className) {
    const text = String(value === undefined || value === null ? "" : value);
    const root = makeElement("div", "apes-rich-text" + (className ? " " + className : ""));
    let lastIndex = 0;
    let match;
    URL_PATTERN.lastIndex = 0;

    while ((match = URL_PATTERN.exec(text)) !== null) {
      const rawMatch = match[0];
      const cleanUrl = trimUrlPunctuation(rawMatch);
      if (!cleanUrl) continue;
      const start = match.index;
      const end = start + cleanUrl.length;
      if (start > lastIndex) root.append(document.createTextNode(text.slice(lastIndex, start)));

      const youtube = parseYouTubeUrl(cleanUrl);
      if (youtube) {
        root.append(createYouTubePreview(youtube));
      } else {
        const parsed = normalizeUrl(cleanUrl);
        if (parsed) {
          const anchor = makeElement("a", "apes-rich-link", cleanUrl);
          anchor.href = parsed.href;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          anchor.referrerPolicy = "no-referrer";
          root.append(anchor);
        } else {
          root.append(document.createTextNode(cleanUrl));
        }
      }
      lastIndex = end;
      URL_PATTERN.lastIndex = end;
    }
    if (lastIndex < text.length) root.append(document.createTextNode(text.slice(lastIndex)));
    return root;
  }

  window.apesCreateRichText = createRichText;
})();
