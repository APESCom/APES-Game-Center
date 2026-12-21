(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  if (!window.supabase?.createClient) return;
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  const CART_KEY = "apes_store_cart_v1";
  const state = { user: null, products: [], categories: [], settings: null, category: "all", cart: {} };
  const money = value => new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(Number(value || 0));
  const labelStatus = value => ({
    pending_payment: "รอชำระเงิน", pending_review: "รอตรวจสอบการชำระเงิน",
    processing: "กำลังเตรียมสินค้า", shipped: "จัดส่งแล้ว", completed: "สำเร็จ", cancelled: "ยกเลิก"
  }[value] || value || "—");
  const safeFileName = value => String(value || "upload").normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-90) || "upload";
  function setStatus(message, kind = "info") {
    const node = $("storeStatus");
    if (!node) return;
    node.textContent = message;
    node.style.color = kind === "error" ? "#ffd5d1" : kind === "success" ? "#d0ffdf" : "#fff1bc";
  }
  function publicImage(path) {
    if (!path) return "";
    return client.storage.from("apes-store-images").getPublicUrl(path).data.publicUrl || "";
  }
  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) state.cart = parsed;
    } catch (_) { state.cart = {}; }
  }
  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); } catch (_) {}
    renderCartCount();
  }
  function getCartProducts() {
    return Object.entries(state.cart).map(([id, quantity]) => {
      const product = state.products.find(item => item.id === id);
      return product ? { product, quantity: Math.max(1, Math.min(10, Number(quantity) || 1)) } : null;
    }).filter(Boolean);
  }
  function cartCount() {
    return getCartProducts().reduce((sum, row) => sum + row.quantity, 0);
  }
  function cartSubtotal() {
    return getCartProducts().reduce((sum, row) => sum + Number(row.product.price_thb) * row.quantity, 0);
  }
  function cartHasPhysical() {
    return getCartProducts().some(row => row.product.product_type === "physical");
  }
  function renderCartCount() { $("cartCount").textContent = String(cartCount()); }
  function renderCategories() {
    const root = $("storeCategories");
    root.replaceChildren();
    const addChip = (id, name) => {
      const button = make("button", "store-chip", name);
      button.type = "button";
      button.setAttribute("aria-pressed", String(state.category === id));
      button.addEventListener("click", () => { state.category = id; renderCategories(); renderProducts(); });
      root.append(button);
    };
    addChip("all", "ทั้งหมด");
    state.categories.forEach(category => addChip(category.id, category.name));
  }
  function filteredProducts() {
    const query = $("storeSearch").value.trim().toLocaleLowerCase("th-TH");
    const sort = $("storeSort").value;
    let rows = state.products.filter(product => state.category === "all" || product.category_id === state.category);
    if (query) rows = rows.filter(product =>
      [product.name, product.sku, product.slug, product.short_description, product.description]
        .some(value => String(value || "").toLocaleLowerCase("th-TH").includes(query)));
    rows.sort((a, b) => {
      if (sort === "price-asc") return Number(a.price_thb) - Number(b.price_thb);
      if (sort === "price-desc") return Number(b.price_thb) - Number(a.price_thb);
      if (sort === "newest") return new Date(b.created_at) - new Date(a.created_at);
      return Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)) ||
        Number(a.sort_order || 100) - Number(b.sort_order || 100) ||
        new Date(b.created_at) - new Date(a.created_at);
    });
    return rows;
  }
  function renderProducts() {
    const root = $("storeProductGrid");
    const rows = filteredProducts();
    root.replaceChildren();
    if (!rows.length) {
      root.append(make("div", "store-empty", "ยังไม่มีสินค้าที่ตรงกับการค้นหา\nลองเปลี่ยนคำค้นหาหรือเลือกหมวดหมู่อื่น"));
      return;
    }
    for (const product of rows) {
      const card = make("article", "store-product");
      const media = make("div", "store-product-media");
      const imageUrl = publicImage(product.cover_path);
      if (imageUrl) {
        const image = document.createElement("img");
        image.src = imageUrl; image.alt = product.name; image.loading = "lazy"; image.decoding = "async";
        media.append(image);
      } else media.append(make("div", "store-product-placeholder", product.product_type === "digital" ? "✦" : "📦"));
      const badge = make("span", "store-product-badge", product.product_type === "digital" ? "DIGITAL DOWNLOAD" : "PHYSICAL PRODUCT");
      media.append(badge);
      const body = make("div", "store-product-body");
      const category = state.categories.find(item => item.id === product.category_id);
      body.append(make("div", "store-product-category", category?.name || "APES STORE"));
      body.append(make("h3", "", product.name));
      body.append(make("p", "store-product-desc", product.short_description || product.description || "สินค้าอย่างเป็นทางการจาก APES ONE"));
      const bottom = make("div", "store-product-bottom");
      const priceWrap = make("div", "");
      const price = make("div", "store-price", money(product.price_thb));
      if (product.compare_at_thb && Number(product.compare_at_thb) > Number(product.price_thb)) {
        price.append(make("span", "store-price-old", money(product.compare_at_thb)));
      }
      priceWrap.append(price);
      const available = !product.track_inventory || Number(product.stock_quantity) > 0;
      const button = make("button", "store-add", available ? "ใส่ตะกร้า +" : "สินค้าหมด");
      button.type = "button"; button.disabled = !available;
      button.addEventListener("click", () => addToCart(product));
      bottom.append(priceWrap, button);
      body.append(bottom);
      card.append(media, body);
      root.append(card);
    }
  }
  function addToCart(product) {
    const current = Number(state.cart[product.id] || 0);
    const next = current + 1;
    if (next > 10 || (product.track_inventory && next > Number(product.stock_quantity))) {
      setStatus("จำนวนสินค้าในสต็อกไม่เพียงพอ", "error"); return;
    }
    state.cart[product.id] = next;
    saveCart();
    setStatus("เพิ่ม " + product.name + " ลงตะกร้าแล้ว", "success");
  }
  function renderCart() {
    const root = $("cartLines");
    const summary = $("cartSummary");
    const rows = getCartProducts();
    root.replaceChildren();
    if (!rows.length) root.append(make("div", "store-empty", "ตะกร้ายังว่างอยู่\nเลือกสินค้าที่ต้องการแล้วกด “ใส่ตะกร้า”"));
    for (const { product, quantity } of rows) {
      const line = make("div", "store-cart-line");
      const thumb = make("div", "store-cart-thumb");
      const url = publicImage(product.cover_path);
      if (url) { const img = document.createElement("img"); img.src = url; img.alt = product.name; thumb.append(img); }
      else thumb.textContent = product.product_type === "digital" ? "✦" : "📦";
      const info = make("div", "");
      info.append(make("h3", "", product.name), make("small", "", money(product.price_thb) + " · " + (product.product_type === "digital" ? "ดาวน์โหลด" : "จัดส่ง")));
      const qty = make("div", "store-qty");
      const minus = make("button", "", "−"); minus.type = "button"; minus.setAttribute("aria-label", "ลดจำนวน");
      minus.addEventListener("click", () => changeQuantity(product.id, quantity - 1));
      const number = make("span", "", String(quantity));
      const plus = make("button", "", "+"); plus.type = "button"; plus.setAttribute("aria-label", "เพิ่มจำนวน");
      plus.addEventListener("click", () => changeQuantity(product.id, quantity + 1));
      qty.append(minus, number, plus); info.append(qty);
      const total = make("div", "store-cart-subtotal", money(Number(product.price_thb) * quantity));
      line.append(thumb, info, total); root.append(line);
    }
    const hasPhysical = cartHasPhysical();
    const subtotal = cartSubtotal();
    let shipping = 0;
    if (hasPhysical && state.settings) {
      const threshold = state.settings.free_shipping_minimum_thb;
      shipping = threshold !== null && threshold !== "" && subtotal >= Number(threshold) ? 0 : Number(state.settings.shipping_fee_thb || 0);
    }
    summary.replaceChildren();
    const row = (label, value, cls = "") => {
      const div = make("div", cls); div.append(make("span", "", label), make("strong", "", value)); return div;
    };
    summary.append(row("ยอดสินค้า", money(subtotal)), row("ค่าจัดส่งโดยประมาณ", hasPhysical ? money(shipping) : "ไม่มี"));
    summary.append(row("รวมโดยประมาณ", money(subtotal + shipping), "grand"));
    const shippingFields = $("shippingFields");
    shippingFields.classList.toggle("store-hidden", !hasPhysical);
    ["shippingAddress", "shippingDistrict", "shippingProvince", "shippingPostal"].forEach(id => { $(id).required = hasPhysical; });
    $("checkoutHint").textContent = state.settings?.is_open
      ? "ค่าจัดส่งคำนวณจากการตั้งค่าร้าน ระบบจะตรวจราคากับสต็อกอีกครั้งก่อนสร้างคำสั่งซื้อ"
      : "หน้าร้านยังไม่เปิดรับคำสั่งซื้อ กรุณากลับมาใหม่ภายหลัง";
    $("checkoutSubmit").disabled = !rows.length || !state.settings?.is_open;
  }
  function changeQuantity(id, quantity) {
    if (quantity < 1) delete state.cart[id];
    else {
      const product = state.products.find(item => item.id === id);
      if (quantity > 10 || (product?.track_inventory && quantity > Number(product.stock_quantity))) {
        setStatus("จำนวนเกินสต็อกที่มีอยู่", "error"); return;
      }
      state.cart[id] = quantity;
    }
    saveCart(); renderCart();
  }
  async function loadOrders() {
    const root = $("storeOrders");
    root.replaceChildren();
    if (!state.user) { root.append(make("div", "store-empty", "เข้าสู่ระบบเพื่อดูคำสั่งซื้อของคุณ")); return; }
    const { data: orders, error } = await client.from("apes_store_orders")
      .select("id,order_code,buyer_name,subtotal_thb,shipping_fee_thb,total_thb,status,payment_status,shipping_provider,tracking_number,created_at,shipping_address")
      .eq("buyer_id", state.user.id).order("created_at", { ascending: false }).limit(30);
    if (error) { root.append(make("div", "store-empty", "ยังโหลดประวัติคำสั่งซื้อไม่ได้ กรุณาลองใหม่")); return; }
    if (!orders?.length) { root.append(make("div", "store-empty", "ยังไม่มีคำสั่งซื้อ\nสินค้าที่คุณสั่งจะปรากฏในพื้นที่นี้")); return; }
    const ids = orders.map(order => order.id);
    const { data: items } = await client.from("apes_store_order_items")
      .select("id,order_id,product_id,name_snapshot,product_type_snapshot,cover_path_snapshot,quantity,unit_price_thb")
      .in("order_id", ids);
    const paidOrderIds = orders.filter(order => order.payment_status === "paid").map(order => order.id);
    const downloadPaths = paidOrderIds.length
      ? await client.from("apes_store_order_items").select("id,digital_file_path_snapshot")
          .in("order_id", paidOrderIds).eq("product_type_snapshot", "digital")
      : { data: [] };
    const downloadableByItem = new Map((downloadPaths.data || []).map(item => [item.id, item.digital_file_path_snapshot]));
    const byOrder = {};
    (items || []).forEach(item => {
      item.digital_file_path_snapshot = downloadableByItem.get(item.id) || null;
      (byOrder[item.order_id] ||= []).push(item);
    });
    for (const order of orders) {
      const card = make("article", "store-order-card");
      const head = make("div", "store-order-head");
      const left = make("div", "");
      left.append(make("strong", "", order.order_code), make("div", "store-order-meta", new Date(order.created_at).toLocaleString("th-TH")));
      const status = make("span", "store-state" + (order.payment_status === "paid" ? " success" : order.status === "cancelled" ? " danger" : ""), labelStatus(order.status));
      head.append(left, status, make("div", "store-order-total", money(order.total_thb)));
      card.append(head);
      const itemWrap = make("div", "store-order-items");
      (byOrder[order.id] || []).forEach(item => itemWrap.append(make("span", "store-order-item", item.name_snapshot + " × " + item.quantity)));
      card.append(itemWrap);
      if (order.tracking_number) card.append(make("div", "store-order-meta", "ขนส่ง: " + (order.shipping_provider || "—") + " · เลขติดตาม: " + order.tracking_number));
      if (order.payment_status === "pending_review") {
        card.append(make("div", "store-payment-note", "ได้รับหลักฐานแล้ว ทีมงาน APES กำลังตรวจสอบการชำระเงิน"));
      } else if (order.status === "pending_payment" && ["unpaid", "rejected"].includes(order.payment_status)) {
        if (state.settings?.payment_instructions) card.append(make("div", "store-payment-note", state.settings.payment_instructions));
        const proof = make("form", "store-proof-row");
        const file = document.createElement("input"); file.type = "file"; file.accept = "image/jpeg,image/png,image/webp"; file.required = true;
        const ref = document.createElement("input"); ref.type = "text"; ref.placeholder = "เลขอ้างอิง (ถ้ามี)"; ref.maxLength = 100;
        const submit = make("button", "store-button", "แนบสลิป");
        submit.type = "submit";
        const message = make("span", "store-form-hint", "");
        proof.append(file, ref, submit, message);
        proof.addEventListener("submit", async event => {
          event.preventDefault();
          const image = file.files?.[0];
          if (!image || !["image/jpeg", "image/png", "image/webp"].includes(image.type) || image.size > 5 * 1024 * 1024) {
            message.textContent = "เลือกไฟล์ JPG, PNG หรือ WEBP ขนาดไม่เกิน 5 MB"; return;
          }
          submit.disabled = true; message.textContent = "กำลังส่งหลักฐาน…";
          const path = "payments/" + state.user.id + "/" + order.id + "/" + Date.now() + "-" + safeFileName(image.name);
          const uploaded = await client.storage.from("apes-store-private").upload(path, image, { upsert: false, contentType: image.type });
          if (uploaded.error) {
            message.textContent = "อัปโหลดไม่สำเร็จ: " + uploaded.error.message; submit.disabled = false; return;
          }
          const { error: proofError } = await client.rpc("apes_store_submit_payment_proof", {
            p_order_id: order.id, p_storage_path: path, p_transfer_reference: ref.value.trim()
          });
          if (proofError) {
            message.textContent = "บันทึกหลักฐานไม่สำเร็จ: " + proofError.message; submit.disabled = false; return;
          }
          message.textContent = "ส่งหลักฐานแล้ว";
          await loadOrders();
        });
        card.append(proof);
      }
      if (order.payment_status === "paid") {
        for (const item of (byOrder[order.id] || []).filter(row => row.product_type_snapshot === "digital" && row.digital_file_path_snapshot)) {
          const { data: signed, error: signError } = await client.storage.from("apes-store-private").createSignedUrl(item.digital_file_path_snapshot, 300);
          if (!signError && signed?.signedUrl) {
            const link = make("a", "store-download", "ดาวน์โหลด " + item.name_snapshot + " ↗");
            link.href = signed.signedUrl; link.target = "_blank"; link.rel = "noopener";
            card.append(link);
          }
        }
      }
      root.append(card);
    }
  }
  async function checkout(event) {
    event.preventDefault();
    if (!getCartProducts().length) { $("checkoutMessage").textContent = "ตะกร้ายังว่างอยู่"; return; }
    if (!state.user) { location.href = "login.html?next=store.html"; return; }
    if (!state.settings?.is_open) { $("checkoutMessage").textContent = "ร้านค้ายังไม่เปิดรับคำสั่งซื้อ"; return; }
    const payload = {
      full_name: $("buyerName").value.trim(),
      email: $("buyerEmail").value.trim(),
      phone: $("buyerPhone").value.trim(),
      customer_note: $("customerNote").value.trim(),
      shipping_address: {
        address_line: $("shippingAddress").value.trim(),
        district: $("shippingDistrict").value.trim(),
        province: $("shippingProvince").value.trim(),
        postal_code: $("shippingPostal").value.trim()
      }
    };
    const button = $("checkoutSubmit");
    button.disabled = true; button.textContent = "กำลังสร้างคำสั่งซื้อ…";
    $("checkoutMessage").textContent = "";
    const { data, error } = await client.rpc("apes_store_checkout", {
      p_items: getCartProducts().map(row => ({ product_id: row.product.id, quantity: row.quantity })),
      p_customer: payload,
      p_idempotency_key: "store-" + crypto.randomUUID()
    });
    button.textContent = "ยืนยันคำสั่งซื้อ";
    if (error || !data?.ok) {
      $("checkoutMessage").textContent = friendlyError(error?.message || "สร้างคำสั่งซื้อไม่สำเร็จ");
      button.disabled = false; return;
    }
    state.cart = {}; saveCart();
    $("cartDialog").close();
    setStatus("สร้างคำสั่งซื้อ " + data.order_code + " แล้ว กรุณาชำระเงินและแนบหลักฐานในส่วนคำสั่งซื้อของฉัน", "success");
    await loadCatalog();
    await loadOrders();
    $("storeOrders").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function friendlyError(message) {
    const map = {
      store_closed: "ร้านค้ายังไม่เปิดรับคำสั่งซื้อ",
      product_unavailable: "มีสินค้าบางรายการปิดขายหรือไม่พร้อมจำหน่าย",
      insufficient_stock: "สต็อกสินค้าไม่เพียงพอ",
      shipping_address_required: "กรุณากรอกที่อยู่จัดส่งให้ครบ",
      digital_product_not_ready: "ไฟล์สินค้าดิจิทัลยังไม่พร้อมให้ดาวน์โหลด",
      authentication_required: "กรุณาเข้าสู่ระบบก่อนสั่งซื้อ",
      invalid_customer_details: "กรุณาตรวจสอบชื่อ อีเมล และเบอร์โทรศัพท์"
    };
    const key = Object.keys(map).find(item => String(message).includes(item));
    return key ? map[key] : String(message || "เกิดข้อผิดพลาด กรุณาลองใหม่");
  }
  async function loadCatalog() {
    const [{ data: settings }, { data: categories, error: categoryError }, { data: products, error: productError }] = await Promise.all([
      client.from("apes_store_settings").select("*").eq("singleton", true).maybeSingle(),
      client.from("apes_store_categories").select("id,name,slug,sort_order").eq("is_active", true).order("sort_order").order("name"),
      client.from("apes_store_products").select("id,category_id,sku,slug,name,short_description,description,product_type,price_thb,compare_at_thb,stock_quantity,track_inventory,cover_path,status,is_featured,sort_order,created_at")
        .eq("status", "active").order("sort_order").order("created_at", { ascending: false })
    ]);
    state.settings = settings || { is_open: false, shipping_fee_thb: 0, payment_instructions: "" };
    state.categories = categoryError ? [] : categories || [];
    state.products = productError ? [] : products || [];
    const adminResult = state.user ? await client.rpc("is_apes_store_admin") : { data: false };
    $("storeAdminLink").classList.toggle("store-hidden", !adminResult.data);
    $("storeLoginLink").classList.toggle("store-hidden", Boolean(state.user));
    if (settings?.is_open) setStatus("ร้านเปิดรับคำสั่งซื้อแล้ว · ชำระเงินตามคำแนะนำและแนบหลักฐานเพื่อให้ทีมงานตรวจสอบ", "success");
    else setStatus("หน้าร้านกำลังเตรียมระบบ และยังไม่เปิดรับคำสั่งซื้อ");
    if (productError || categoryError) {
      $("storeCatalogNote").textContent = "โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสอบการตั้งค่าฐานข้อมูล";
      console.error("APES store catalogue:", productError || categoryError);
    }
    renderCategories(); renderProducts(); renderCartCount();
    if (state.cart && Object.keys(state.cart).length) {
      for (const id of Object.keys(state.cart)) if (!state.products.some(product => product.id === id)) delete state.cart[id];
      saveCart();
    }
  }
  async function init() {
    loadCart();
    const { data: { user } } = await client.auth.getUser();
    state.user = user || null;
    if (state.user) {
      $("buyerEmail").value = state.user.email || "";
      $("buyerName").value = state.user.user_metadata?.full_name || state.user.user_metadata?.display_name || "";
      $("buyerPhone").value = state.user.user_metadata?.phone || "";
    }
    await loadCatalog();
    await loadOrders();
    $("storeSearch").addEventListener("input", renderProducts);
    $("storeSort").addEventListener("change", renderProducts);
    $("openCart").addEventListener("click", () => { renderCart(); $("cartDialog").showModal(); });
    document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => $(button.dataset.close).close()));
    $("checkoutForm").addEventListener("submit", checkout);
    client.auth.onAuthStateChange(async (_event, session) => {
      state.user = session?.user || null;
      await loadCatalog(); await loadOrders();
    });
  }
  init().catch(error => { console.error("APES Store init:", error); setStatus("เปิดร้านค้าไม่สำเร็จ กรุณารีเฟรชอีกครั้ง", "error"); });
})();