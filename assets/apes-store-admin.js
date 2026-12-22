(() => {
  "use strict";
  const SUPABASE_URL = "https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY = "sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  if (!window.supabase?.createClient) return;
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat("th-TH", { style: "currency", currency: "THB" }).format(Number(value || 0));
  const safeFileName = value => String(value || "upload").normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(-90) || "upload";
  const statusText = value => ({
    pending_payment: "รอชำระเงิน", pending_review: "รอตรวจสลิป", processing: "กำลังเตรียม",
    shipped: "จัดส่งแล้ว", completed: "สำเร็จ", cancelled: "ยกเลิก"
  }[value] || value || "—");
  const el = (tag, cls, value) => { const node = document.createElement(tag); if (cls) node.className = cls; if (value !== undefined) node.textContent = value; return node; };
  let user = null, products = [], categories = [], orders = [], proofs = [];
  function message(id, text, isError = false) {
    const node = $(id); if (node) { node.textContent = text || ""; node.style.color = isError ? "#a52a21" : "#557061"; }
  }
  function showPanel(name) {
    document.querySelectorAll("[data-panel]").forEach(panel => panel.classList.toggle("active", panel.dataset.panel === name));
    document.querySelectorAll("[data-tab]").forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.tab === name)));
    if (name === "orders") loadOrders();
    if (name === "overview") renderOverview();
  }
  async function upload(bucket, path, file) {
    if (!file) return null;
    const { error } = await client.storage.from(bucket).upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return path;
  }
  async function loadSettings() {
    const { data, error } = await client.from("apes_store_settings").select("*").eq("singleton", true).maybeSingle();
    if (error) throw error;
    if (!data) return;
    $("settingStoreName").value = data.store_name || "APES STORE";
    $("settingIsOpen").checked = Boolean(data.is_open);
    $("settingPaymentInstructions").value = data.payment_instructions || "";
    $("settingShippingFee").value = data.shipping_fee_thb ?? 0;
    $("settingFreeShipping").value = data.free_shipping_minimum_thb ?? "";
    $("settingContactUrl").value = data.contact_url || "";
  }
  async function loadCategories() {
    const { data, error } = await client.from("apes_store_categories").select("*").order("sort_order").order("name");
    if (error) throw error;
    categories = data || [];
    const select = $("productCategory"), old = select.value;
    select.replaceChildren(el("option", "", "ไม่ระบุหมวดหมู่"));
    select.firstChild.value = "";
    categories.forEach(category => {
      const option = el("option", "", category.name); option.value = category.id; select.append(option);
    });
    if (old) select.value = old;
  }
  async function loadProducts() {
    const { data, error } = await client.from("apes_store_products").select("*").order("sort_order").order("created_at", { ascending: false });
    if (error) throw error;
    products = data || [];
    renderProducts();
  }
  function renderProducts() {
    const root = $("adminProductList"); root.replaceChildren();
    if (!products.length) root.append(el("div", "store-empty", "ยังไม่มีสินค้าในระบบ"));
    for (const product of products) {
      const row = el("div", "store-admin-row");
      const main = el("div", "store-admin-row-main");
      main.append(el("strong", "", product.name), el("small", "", product.sku + " · " + money(product.price_thb) + " · " + product.status + (product.track_inventory ? " · คงเหลือ " + product.stock_quantity : "")));
      const actions = el("div", "store-admin-row-actions");
      const edit = el("button", "store-button secondary", "แก้ไข"); edit.type = "button";
      edit.addEventListener("click", () => editProduct(product));
      const stock = el("button", "store-button secondary", "ปรับสต็อก"); stock.type = "button";
      stock.addEventListener("click", () => adjustStock(product));
      const archive = el("button", "store-button danger", product.status === "archived" ? "เก็บแล้ว" : "เก็บสินค้า");
      archive.type = "button"; archive.disabled = product.status === "archived";
      archive.addEventListener("click", () => changeProductStatus(product, "archived"));
      actions.append(edit, stock, archive); row.append(main, actions); root.append(row);
    }
    $("productCategory").value = $("productCategory").value || "";
  }
  function resetProductForm() {
    $("adminProductForm").reset(); $("productId").value = "";
    $("productFormTitle").textContent = "เพิ่มสินค้าใหม่";
    $("productStatus").value = "draft"; $("productStock").value = "0"; $("productSort").value = "100";
    $("productTrackStock").checked = true; $("productStock").disabled = false; $("productFeatured").checked = false;
    message("productFormMessage", "");
  }
  function editProduct(product) {
    $("productId").value = product.id;
    $("productName").value = product.name;
    $("productSku").value = product.sku;
    $("productSlug").value = product.slug;
    $("productCategory").value = product.category_id || "";
    $("productType").value = product.product_type;
    $("productPrice").value = product.price_thb;
    $("productCompare").value = product.compare_at_thb ?? "";
    $("productStock").value = product.stock_quantity;
    $("productStatus").value = product.status;
    $("productSort").value = product.sort_order;
    $("productShort").value = product.short_description || "";
    $("productDescription").value = product.description || "";
    $("productTrackStock").checked = Boolean(product.track_inventory);
    $("productStock").disabled = true;
    $("productFeatured").checked = Boolean(product.is_featured);
    $("productFormTitle").textContent = "แก้ไขสินค้า · " + product.name;
    $("productCover").value = ""; $("productDigitalFile").value = "";
    document.querySelector('[data-tab="products"]').scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function saveProduct(event) {
    event.preventDefault();
    const id = $("productId").value || crypto.randomUUID();
    const type = $("productType").value;
    const old = products.find(row => row.id === id);
    const coverFile = $("productCover").files?.[0];
    const digitalFile = $("productDigitalFile").files?.[0];
    const submit = $("adminProductForm").querySelector('button[type="submit"]');
    submit.disabled = true; submit.textContent = "กำลังบันทึก…";
    try {
      let coverPath = old?.cover_path || null;
      if (coverFile) {
        if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(coverFile.type) || coverFile.size > 4 * 1024 * 1024) {
          throw new Error("ภาพปกต้องเป็น JPG, PNG, WEBP หรือ GIF และไม่เกิน 4 MB");
        }
        coverPath = await upload("apes-store-images", "covers/" + id + "/" + Date.now() + "-" + safeFileName(coverFile.name), coverFile);
      }
      let digitalPath = old?.digital_file_path || null;
      if (digitalFile) {
        const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf", "application/zip", "application/x-zip-compressed"];
        if (!allowed.includes(digitalFile.type) || digitalFile.size > 50 * 1024 * 1024) throw new Error("ไฟล์ดิจิทัลต้องเป็น PDF, ZIP หรือรูปภาพ และไม่เกิน 50 MB");
        digitalPath = await upload("apes-store-private", "products/" + id + "/" + Date.now() + "-" + safeFileName(digitalFile.name), digitalFile);
      }
      if (type === "digital" && !digitalPath) throw new Error("สินค้าดิจิทัลต้องแนบไฟล์ดาวน์โหลดก่อน");
      const payload = {
        id, category_id: $("productCategory").value || null,
        sku: $("productSku").value.trim(), slug: $("productSlug").value.trim(),
        name: $("productName").value.trim(), short_description: $("productShort").value.trim(),
        description: $("productDescription").value.trim(), product_type: type,
        price_thb: Number($("productPrice").value),
        compare_at_thb: $("productCompare").value ? Number($("productCompare").value) : null,
        stock_quantity: old ? old.stock_quantity : Number($("productStock").value || 0),
        track_inventory: type === "digital" ? false : $("productTrackStock").checked,
        cover_path: coverPath, digital_file_path: type === "digital" ? digitalPath : null,
        status: $("productStatus").value, sort_order: Number($("productSort").value || 100),
        is_featured: $("productFeatured").checked, updated_by: user.id, updated_at: new Date().toISOString()
      };
      if (!old) payload.created_by = user.id;
      const { error } = await client.from("apes_store_products").upsert(payload, { onConflict: "id" });
      if (error) throw error;
      message("productFormMessage", "บันทึกสินค้าเรียบร้อยแล้ว");
      resetProductForm();
      await loadProducts();
      await loadOrders();
    } catch (error) {
      message("productFormMessage", error.message || "บันทึกสินค้าไม่สำเร็จ", true);
    } finally {
      submit.disabled = false; submit.textContent = "บันทึกสินค้า";
    }
  }
  async function changeProductStatus(product, status) {
    if (!confirm("ยืนยันเปลี่ยนสถานะสินค้าเป็น " + status + " ?")) return;
    const { error } = await client.from("apes_store_products")
      .update({ status, updated_by: user.id, updated_at: new Date().toISOString() }).eq("id", product.id);
    if (error) { message("storeAdminMessage", error.message, true); return; }
    await loadProducts();
  }
  async function adjustStock(product) {
    const raw = prompt("ใส่จำนวนที่ต้องการปรับ (เพิ่มใช้เลขบวก ลดใช้เลขลบ)", "1");
    if (raw === null) return;
    const delta = Number(raw);
    if (!Number.isSafeInteger(delta) || delta === 0 || Math.abs(delta) > 100000) {
      message("storeAdminMessage", "จำนวนต้องเป็นจำนวนเต็มที่ไม่ใช่ศูนย์และไม่เกิน 100,000", true); return;
    }
    const note = prompt("หมายเหตุการปรับสต็อก", "ปรับยอดคงเหลือโดยผู้ดูแล") || "";
    const { error } = await client.rpc("apes_store_adjust_stock", {
      p_product_id: product.id, p_quantity_delta: delta, p_note: note
    });
    if (error) { message("storeAdminMessage", error.message, true); return; }
    message("storeAdminMessage", "ปรับสต็อกเรียบร้อยแล้ว");
    await loadProducts(); await loadOrders();
  }
  async function saveCategory(event) {
    event.preventDefault();
    const payload = {
      name: $("categoryName").value.trim(),
      slug: $("categorySlug").value.trim(),
      description: $("categoryDescription").value.trim(),
      sort_order: 100, is_active: true
    };
    const { error } = await client.from("apes_store_categories").insert(payload);
    if (error) { message("categoryFormMessage", error.message, true); return; }
    $("adminCategoryForm").reset(); message("categoryFormMessage", "เพิ่มหมวดหมู่แล้ว");
    await loadCategories();
  }
  async function saveSettings(event) {
    event.preventDefault();
    const payload = {
      store_name: $("settingStoreName").value.trim(),
      is_open: $("settingIsOpen").checked,
      payment_instructions: $("settingPaymentInstructions").value.trim(),
      shipping_fee_thb: Number($("settingShippingFee").value),
      free_shipping_minimum_thb: $("settingFreeShipping").value === "" ? null : Number($("settingFreeShipping").value),
      contact_url: $("settingContactUrl").value.trim() || null,
      updated_by: user.id, updated_at: new Date().toISOString()
    };
    const { error } = await client.from("apes_store_settings").update(payload).eq("singleton", true);
    if (error) { message("storeSettingsMessage", error.message, true); return; }
    message("storeSettingsMessage", "บันทึกการตั้งค่าร้านเรียบร้อยแล้ว");
  }
  async function loadOrders() {
    const { data, error } = await client.from("apes_store_orders").select("*")
      .order("created_at", { ascending: false }).limit(100);
    if (error) { message("storeAdminMessage", "โหลดคำสั่งซื้อไม่สำเร็จ: " + error.message, true); return; }
    orders = data || [];
    const ids = orders.map(row => row.id);
    if (!ids.length) { proofs = []; renderOrders(); renderOverview(); return; }
    const [{ data: items }, { data: paymentRows }] = await Promise.all([
      client.from("apes_store_order_items").select("*").in("order_id", ids),
      client.from("apes_store_payment_proofs").select("*").in("order_id", ids).order("created_at", { ascending: false })
    ]);
    const itemsByOrder = {};
    (items || []).forEach(item => { (itemsByOrder[item.order_id] ||= []).push(item); });
    orders.forEach(order => { order.items = itemsByOrder[order.id] || []; });
    proofs = paymentRows || [];
    renderOrders(); renderOverview();
  }
  function renderOrders() {
    const root = $("adminOrderList"); root.replaceChildren();
    if (!orders.length) { root.append(el("div", "store-empty", "ยังไม่มีคำสั่งซื้อ")); return; }
    orders.forEach(order => {
      const card = el("article", "store-admin-order");
      const head = el("div", "store-admin-order-head");
      const title = el("div", "");
      title.append(el("h3", "", order.order_code), el("p", "", new Date(order.created_at).toLocaleString("th-TH") + " · " + order.buyer_name + " · " + order.buyer_phone));
      head.append(title, el("strong", "", money(order.total_thb)));
      card.append(head);
      card.append(el("p", "", "สถานะ: " + statusText(order.status) + " · การชำระ: " + order.payment_status + " · " + order.buyer_email));
      if (order.shipping_address && Object.keys(order.shipping_address).length) {
        const addr = order.shipping_address;
        card.append(el("p", "", "ที่อยู่: " + [addr.address_line, addr.district, addr.province, addr.postal_code].filter(Boolean).join(" · ")));
      }
      (order.items || []).forEach(item => card.append(el("p", "", item.name_snapshot + " × " + item.quantity + " · " + money(item.unit_price_thb))));
      const latestProof = proofs.find(proof => proof.order_id === order.id && proof.status === "pending_review");
      if (latestProof) {
        const proofRow = el("div", "store-admin-order-proof");
        const img = document.createElement("img");
        img.alt = "หลักฐานชำระเงิน"; img.dataset.proofPath = latestProof.storage_path;
        proofRow.append(img, el("span", "", "อ้างอิง: " + (latestProof.transfer_reference || "ไม่ได้ระบุ")));
        const note = document.createElement("input"); note.type = "text"; note.placeholder = "หมายเหตุการตรวจสอบ"; note.maxLength = 1000;
        const approve = el("button", "store-button", "อนุมัติสลิป"); approve.type = "button";
        const reject = el("button", "store-button danger", "ไม่ผ่าน"); reject.type = "button";
        const review = async decision => {
          approve.disabled = reject.disabled = true;
          const { error } = await client.rpc("apes_store_review_payment", {
            p_proof_id: latestProof.id, p_decision: decision, p_review_note: note.value.trim()
          });
          if (error) { message("storeAdminMessage", error.message, true); approve.disabled = reject.disabled = false; return; }
          message("storeAdminMessage", decision === "approve" ? "ยืนยันการชำระเงินแล้ว" : "ส่งหลักฐานกลับให้ลูกค้าตรวจสอบแล้ว");
          await loadOrders();
        };
        approve.addEventListener("click", () => review("approve"));
        reject.addEventListener("click", () => review("reject"));
        proofRow.append(note, approve, reject); card.append(proofRow);
        client.storage.from("apes-store-private").createSignedUrl(latestProof.storage_path, 3600).then(({ data: signedUrl }) => {
          if (signedUrl?.signedUrl) img.src = signedUrl.signedUrl;
        });
      }
      const actions = el("div", "store-admin-order-actions");
      if (order.status === "processing" && order.payment_status === "paid") {
        const provider = document.createElement("input"); provider.placeholder = "บริษัทขนส่ง"; provider.maxLength = 80;
        const tracking = document.createElement("input"); tracking.placeholder = "เลขพัสดุ"; tracking.maxLength = 120;
        const ship = el("button", "store-button", "บันทึกจัดส่ง"); ship.type = "button";
        ship.addEventListener("click", async () => runOrderAction(order, "ship", provider.value, tracking.value));
        actions.append(provider, tracking, ship);
      } else if (order.status === "shipped") {
        const complete = el("button", "store-button", "ปิดคำสั่งซื้อ"); complete.type = "button";
        complete.addEventListener("click", () => runOrderAction(order, "complete"));
        actions.append(complete);
      } else if (order.status === "pending_payment" && ["unpaid", "rejected"].includes(order.payment_status)) {
        const cancel = el("button", "store-button danger", "ยกเลิก / คืนสต็อก"); cancel.type = "button";
        cancel.addEventListener("click", () => {
          if (confirm("ยืนยันยกเลิกคำสั่งซื้อและคืนสต็อกหรือไม่?")) runOrderAction(order, "cancel");
        });
        actions.append(cancel);
      }
      if (actions.childNodes.length) card.append(actions);
      root.append(card);
    });
  }
  async function runOrderAction(order, action, provider = "", tracking = "") {
    const { error } = await client.rpc("apes_store_admin_update_order", {
      p_order_id: order.id, p_action: action,
      p_shipping_provider: provider, p_tracking_number: tracking, p_admin_note: ""
    });
    if (error) { message("storeAdminMessage", error.message, true); return; }
    message("storeAdminMessage", "อัปเดตคำสั่งซื้อ " + order.order_code + " แล้ว");
    await loadOrders(); await loadProducts();
  }
  function renderOverview() {
    const paid = orders.filter(row => row.payment_status === "paid");
    const pending = orders.filter(row => row.payment_status === "pending_review");
    const openOrders = orders.filter(row => !["completed", "cancelled"].includes(row.status));
    const revenue = paid.reduce((sum, row) => sum + Number(row.total_thb), 0);
    const metrics = [
      ["คำสั่งซื้อที่โหลด", orders.length],
      ["รอตรวจสลิป", pending.length],
      ["กำลังดำเนินการ", openOrders.length],
      ["ยอดชำระที่โหลด", money(revenue)]
    ];
    $("storeAdminMetrics").replaceChildren();
    metrics.forEach(([label, value]) => {
      const box = el("div", "store-metric"); box.append(el("span", "", label), el("strong", "", String(value))); $("storeAdminMetrics").append(box);
    });
    const recent = $("adminRecentOrders"); recent.replaceChildren();
    if (!orders.length) recent.append(el("div", "store-empty", "ยังไม่มีคำสั่งซื้อ"));
    orders.slice(0, 6).forEach(order => {
      const row = el("div", "store-admin-row");
      const main = el("div", "store-admin-row-main");
      main.append(el("strong", "", order.order_code), el("small", "", order.buyer_name + " · " + statusText(order.status)));
      row.append(main, el("strong", "", money(order.total_thb))); recent.append(row);
    });
    const low = $("adminLowStock"); low.replaceChildren();
    const rows = products.filter(product => product.track_inventory && product.status === "active" && Number(product.stock_quantity) <= 5);
    if (!rows.length) low.append(el("div", "store-empty", "ไม่มีสินค้าใกล้หมด"));
    rows.slice(0, 10).forEach(product => low.append(el("div", "store-admin-row", product.name + " · เหลือ " + product.stock_quantity)));
  }
  async function boot() {
    const { data: { user: currentUser } } = await client.auth.getUser();
    user = currentUser || null;
    if (!user) {
      $("storeAdminDenied").textContent = "กรุณาเข้าสู่ระบบบัญชีผู้ดูแล APES ก่อน";
      return;
    }
    const { data: allowed, error } = await client.rpc("is_apes_store_admin");
    if (error || !allowed) {
      $("storeAdminDenied").textContent = "บัญชีนี้ไม่มีสิทธิ์จัดการร้านค้า · ติดต่อผู้ดูแล APES เพื่อขอสิทธิ์";
      return;
    }
    $("storeAdminDenied").classList.add("store-hidden");
    $("storeAdminApp").classList.remove("store-hidden");
    document.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => showPanel(button.dataset.tab)));
    $("adminProductForm").addEventListener("submit", saveProduct);
    $("resetProductForm").addEventListener("click", resetProductForm);
    $("adminCategoryForm").addEventListener("submit", saveCategory);
    $("storeSettingsForm").addEventListener("submit", saveSettings);
    $("productType").addEventListener("change", () => {
      if ($("productType").value === "digital") $("productTrackStock").checked = false;
    });
    await Promise.all([loadSettings(), loadCategories(), loadProducts(), loadOrders()]);
  }
  boot().catch(error => {
    $("storeAdminDenied").textContent = "โหลดหลังบ้านไม่สำเร็จ: " + (error.message || "เกิดข้อผิดพลาด");
    console.error("APES store admin:", error);
  });
})();