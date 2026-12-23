(() => {
"use strict";
const client=window.supabase.createClient("https://kjnhcsyknsmaxvhylzup.supabase.co","sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq",{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);let user=null,blueCrown=false,products=[],pendingCheckout=null;
const fmt=n=>Number(n||0).toLocaleString("th-TH");
const categoryNames={pc:"คอมพิวเตอร์ PC",laptop:"โน้ตบุ๊ก",clothing:"เสื้อผ้า",accessories:"เครื่องประดับ",food:"อาหาร",household:"ของใช้",it:"ไอที",other:"อื่น ๆ"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function init(){
 const {data:{user:u}}=await client.auth.getUser();user=u||null;
 if(!user){$("goldBalance").textContent="เข้าสู่ระบบ";$("storeStatus").innerHTML='กรุณา <a href="login.html?next=store.html">เข้าสู่ระบบ</a> เพื่อซื้อสินค้า';$("myOrders").textContent="เข้าสู่ระบบเพื่อดูประวัติการซื้อ";}
 else{
  const [{data:wallet},{data:crown},{data:admin}]=await Promise.all([
   client.from("wallets").select("paid_balance").eq("user_id",user.id).maybeSingle(),
   client.from("apes_member_cosmetics").select("cosmetic_key").eq("user_id",user.id).eq("cosmetic_key","blue_member_promo").maybeSingle(),
   client.rpc("is_sticker_admin")
  ]);
  $("goldBalance").textContent=fmt(wallet?.paid_balance)+" Gold";blueCrown=!!crown;
  $("crownNotice").hidden=!blueCrown;$("adminLink").hidden=!admin;loadOrders();
 }
 await loadProducts();
 $("searchProducts").addEventListener("input",renderProducts);$("categoryFilter").addEventListener("change",renderProducts);
 $("checkoutForm").addEventListener("submit",submitCheckout);$("checkoutCancel").addEventListener("click",()=> $("checkoutDialog").close());
}
async function loadProducts(){
 $("storeStatus").textContent="กำลังโหลดสินค้า…";
 const {data,error}=await client.from("store_products").select("id,title,description,image_url,price_gold,stock,category").eq("is_active",true).order("sort_order").order("created_at",{ascending:false});
 if(error){$("storeStatus").textContent="โหลดสินค้าไม่สำเร็จ กรุณาลองใหม่";console.error(error);return;}
 products=data||[];$("storeStatus").textContent=products.length?"พบสินค้า "+products.length+" รายการ":"ร้านค้ากำลังเตรียมสินค้าใหม่";renderProducts();
}
function renderProducts(){
 const q=$("searchProducts").value.trim().toLowerCase(),cat=$("categoryFilter").value;
 const rows=products.filter(p=>(!cat||p.category===cat)&&(!q||(p.title+" "+(p.description||"")).toLowerCase().includes(q)));
 const grid=$("productGrid");grid.replaceChildren();
 if(!rows.length){grid.innerHTML='<div class="empty-state">ไม่พบสินค้าที่ค้นหา</div>';return;}
 rows.forEach(p=>{
  const price=blueCrown?Math.max(1,Math.round(Number(p.price_gold)*.8)):Number(p.price_gold);
  const card=document.createElement("article");card.className="product-card";
  const img=document.createElement("div");img.className="product-image";
  if(p.image_url){const image=document.createElement("img");image.src=p.image_url;image.alt=p.title;image.loading="lazy";img.append(image);}else img.textContent="🐵";
  const body=document.createElement("div");body.className="product-body";
  body.innerHTML='<span class="eyebrow">'+esc(categoryNames[p.category]||"สินค้า APES ONE")+'</span><h3>'+esc(p.title)+'</h3><p class="product-description">'+esc(p.description||"สินค้า APES ONE")+'</p><div class="price-row"><strong class="price-current">'+fmt(price)+' Gold</strong>'+(blueCrown?'<span class="price-old">'+fmt(p.price_gold)+' Gold</span><span class="discount-tag">มงกุฎฟ้า −20%</span>':"")+'</div><span class="stock-note">'+(p.stock===null?"พร้อมจำหน่าย":p.stock>0?"คงเหลือ "+fmt(p.stock)+" ชิ้น":"สินค้าหมด")+'</span>';
  const row=document.createElement("div");row.className="buy-row";
  const qty=document.createElement("input");qty.className="qty";qty.type="number";qty.min="1";qty.max=String(Math.min(10,p.stock??10));qty.value="1";qty.setAttribute("aria-label","จำนวนสินค้า");
  const btn=document.createElement("button");btn.className="buy-button";btn.textContent=user?"ซื้อสินค้า":"เข้าสู่ระบบเพื่อซื้อ";btn.disabled=p.stock===0;
  btn.addEventListener("click",()=>user?buy(p,qty,btn):location.href="login.html?next=store.html");
  row.append(qty,btn);body.append(row);card.append(img,body);grid.append(card);
 });
}
function buy(p,qty,btn){
 const count=Math.max(1,Math.min(10,Number(qty.value)||1));qty.value=String(count);
 const price=blueCrown?Math.max(1,Math.round(Number(p.price_gold)*.8)):Number(p.price_gold);
 pendingCheckout={product:p,quantity:count,button:btn};
 $("checkoutSummary").textContent=p.title+" × "+count+" · รวม "+fmt(price*count)+" Gold"+(blueCrown?" · ราคาสมาชิกมงกุฎฟ้าลด 20%":"");
 $("checkoutForm").reset();$("checkoutDialog").showModal();
}
async function submitCheckout(event){
 event.preventDefault();if(!pendingCheckout)return;
 const p=pendingCheckout.product,count=pendingCheckout.quantity,btn=pendingCheckout.button,submit=$("checkoutSubmit");
 const shipping={p_shipping_name:$("shippingName").value.trim(),p_shipping_phone:$("shippingPhone").value.trim(),p_shipping_address:$("shippingAddress").value.trim(),p_shipping_note:$("shippingNote").value.trim()||null};
 submit.disabled=true;btn.disabled=true;submit.textContent="กำลังชำระ…";
 const {data,error}=await client.rpc("purchase_store_product",{p_user_id:user.id,p_product_id:p.id,p_quantity:count,p_idempotency_key:"store-"+crypto.randomUUID(),...shipping});
 submit.disabled=false;submit.textContent="ยืนยันและชำระ Gold";
 if(error||!data?.ok){
  const msg=error?.message||data?.error||"purchase_failed";
  alert(msg.includes("insufficient_gold")?"Gold ไม่เพียงพอ กรุณาเติม Gold ก่อน":msg.includes("product_out_of_stock")?"สินค้าเหลือไม่พอ":msg.includes("product_unavailable")?"สินค้านี้ปิดขายแล้ว":"ซื้อสินค้าไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่");
  btn.disabled=false;return;
 }
 $("checkoutDialog").close();pendingCheckout=null;
 alert("ซื้อสำเร็จ! "+data.product_title+"\\nจำนวน "+data.quantity+"\\nราคาต่อชิ้น "+fmt(data.unit_price_gold)+" Gold\\nยอดชำระ "+fmt(data.total_gold)+" Gold"+(data.discount_percent?"\\nได้รับส่วนลดมงกุฎสีฟ้า 20%":""));
 const {data:wallet}=await client.from("wallets").select("paid_balance").eq("user_id",user.id).maybeSingle();$("goldBalance").textContent=fmt(wallet?.paid_balance)+" Gold";
 await loadProducts();await loadOrders();
}
async function loadOrders(){
 const {data,error}=await client.from("store_purchases").select("id,product_title,unit_price_gold,original_unit_price_gold,discount_percent,quantity,total_gold,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30);
 const box=$("myOrders");if(error){box.textContent="โหลดประวัติการซื้อไม่สำเร็จ";return;}
 if(!data?.length){box.innerHTML='<div class="empty-state">ยังไม่มีประวัติการสั่งซื้อ</div>';return;}
 box.innerHTML=data.map(o=>'<div class="order-row"><div><strong>'+esc(o.product_title)+' × '+o.quantity+'</strong><div class="order-meta">'+new Date(o.created_at).toLocaleString("th-TH")+' · '+esc(o.status)+(o.discount_percent?" · ลด "+o.discount_percent+"%":"")+'</div></div><b>'+fmt(o.total_gold)+' Gold</b></div>').join("");
}
init();
})();