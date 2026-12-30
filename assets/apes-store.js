(() => {
"use strict";
const client=window.supabase.createClient("https://kjnhcsyknsmaxvhylzup.supabase.co","sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq",{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
let user=null,blueCrown=false,products=[],cart=new Map(),pendingCheckoutItems=null,pendingCheckoutKey=null;
const fmt=n=>Number(n||0).toLocaleString("th-TH");
const categoryNames={pc:"คอมพิวเตอร์ PC",laptop:"โน้ตบุ๊ก",clothing:"เสื้อผ้า",accessories:"เครื่องประดับ",food:"อาหาร",household:"ของใช้",it:"ไอที",other:"อื่น ๆ"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const discountedPrice=p=>blueCrown?Math.max(1,Math.round(Number(p.price_gold)*.8)):Number(p.price_gold);
const cartKey=()=> "apes-store-cart-v1:"+(user?.id||"guest");
function readCart(key){
 try{
  const raw=JSON.parse(localStorage.getItem(key)||"{}");
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return new Map();
  return new Map(Object.entries(raw).map(([id,q])=>[id,Math.max(1,Math.min(10,Number.parseInt(q,10)||1))]));
 }catch{return new Map();}
}
function clearCheckoutIntent(){
 pendingCheckoutKey=null;pendingCheckoutItems=null;
 try{localStorage.removeItem(cartKey()+":checkout");}catch{}
}
function loadCart(){
 const own=readCart(cartKey());
 let mergedGuest=false;
 if(user){
  const guest=readCart("apes-store-cart-v1:guest");
  for(const [id,q] of guest)own.set(id,Math.min(10,(own.get(id)||0)+q));
  mergedGuest=guest.size>0;
  try{localStorage.removeItem("apes-store-cart-v1:guest");localStorage.removeItem("apes-store-cart-v1:guest:checkout");}catch{}
 }
 cart=own;
 try{pendingCheckoutKey=mergedGuest?null:(localStorage.getItem(cartKey()+":checkout")||null);}catch{pendingCheckoutKey=null;}
 if(mergedGuest)clearCheckoutIntent();
 saveCart();
}
function saveCart(){
 try{localStorage.setItem(cartKey(),JSON.stringify(Object.fromEntries(cart)));}catch{}
 const count=[...cart.values()].reduce((sum,q)=>sum+q,0);
 $("cartCount").textContent=String(count);
 $("cartOpen").setAttribute("aria-label","เปิดตะกร้าสินค้า มีสินค้า "+count+" ชิ้น");
}
async function init(){
 const {data:{user:u}}=await client.auth.getUser();user=u||null;
 loadCart();
 if(!user){
  $("goldBalance").textContent="เข้าสู่ระบบ";
  $("storeStatus").textContent="เลือกสินค้าเพิ่มลงตะกร้าได้ เมื่อพร้อมชำระให้เข้าสู่ระบบ";
  $("myOrders").textContent="เข้าสู่ระบบเพื่อดูประวัติการซื้อ";
 }else{
  const [{data:wallet},{data:crown},{data:admin}]=await Promise.all([
   client.from("wallets").select("paid_balance").eq("user_id",user.id).maybeSingle(),
   client.from("apes_member_cosmetics").select("cosmetic_key").eq("user_id",user.id).eq("cosmetic_key","blue_member_promo").maybeSingle(),
   client.rpc("is_sticker_admin")
  ]);
  $("goldBalance").textContent=fmt(wallet?.paid_balance)+" Gold";
  blueCrown=!!crown;
  $("crownNotice").hidden=!blueCrown;
  $("adminLink").hidden=!admin;
 }
 $("cartOpen").addEventListener("click",()=>{$("cartDialog").showModal();renderCart();});
 $("cartClose").addEventListener("click",()=> $("cartDialog").close());
 $("cartCheckout").addEventListener("click",startCheckout);
 $("checkoutForm").addEventListener("submit",submitCheckout);
 $("checkoutCancel").addEventListener("click",()=> $("checkoutDialog").close());
 $("productImageClose").addEventListener("click",()=> $("productImageDialog").close());
 $("productDetailsClose").addEventListener("click",()=> $("productDetailsDialog").close());
 $("productDetailsDialog").addEventListener("click",event=>{if(event.target===$("productDetailsDialog"))$("productDetailsDialog").close();});
 $("productImageDialog").addEventListener("click",event=>{if(event.target===$("productImageDialog"))$("productImageDialog").close();});
 $("searchProducts").addEventListener("input",renderProducts);
 $("categoryFilter").addEventListener("change",renderProducts);
 await loadProducts();
 renderCart();
}
async function loadProducts(){
 $("storeStatus").textContent="กำลังโหลดสินค้า…";
 const {data,error}=await client.from("store_products").select("id,title,description,image_url,price_gold,stock,category").eq("is_active",true).order("sort_order").order("created_at",{ascending:false});
 if(error){$("storeStatus").textContent="โหลดสินค้าไม่สำเร็จ กรุณาลองใหม่";console.error(error);return;}
 products=data||[];
 $("storeStatus").textContent=products.length?"พบสินค้า "+products.length+" รายการ":"ร้านค้ากำลังเตรียมสินค้าใหม่";
 renderProducts();renderCart();
}
function openProductImage(product){
 const dialog=$("productImageDialog"),image=$("productImageFull");
 image.src=product.image_url;
 image.alt=product.title||"ภาพสินค้า APES ONE";
 $("productImageTitle").textContent=product.title||"ภาพสินค้า";
 if(!dialog.open)dialog.showModal();
}
function openProductDetails(product){
 const dialog=$("productDetailsDialog");
 $("productDetailsTitle").textContent=product.title||"รายละเอียดสินค้า";
 $("productDetailsDescription").textContent=String(product.description||"สินค้านี้ยังไม่มีรายละเอียดเพิ่มเติม");
 if(!dialog.open)dialog.showModal();
}
function renderProducts(){
 const q=$("searchProducts").value.trim().toLowerCase(),cat=$("categoryFilter").value;
 const rows=products.filter(p=>(!cat||p.category===cat)&&(!q||(p.title+" "+(p.description||"")).toLowerCase().includes(q)));
 const grid=$("productGrid");grid.replaceChildren();
 if(!rows.length){grid.innerHTML='<div class="empty-state">ไม่พบสินค้าที่ค้นหา</div>';return;}
 rows.forEach(p=>{
  const price=discountedPrice(p);
  const card=document.createElement("article");card.className="product-card";
  let img;
  if(p.image_url){
   img=document.createElement("button");img.type="button";img.className="product-image product-image-trigger";
   img.setAttribute("aria-label","ดูภาพเต็มของ "+p.title);img.title="คลิกเพื่อดูภาพเต็ม";
   const image=document.createElement("img");image.src=p.image_url;image.alt=p.title;image.loading="lazy";image.decoding="async";
   const hint=document.createElement("span");hint.className="product-image-zoom-hint";hint.textContent="ดูภาพเต็ม ⤢";
   img.append(image,hint);img.addEventListener("click",()=>openProductImage(p));
  }else{img=document.createElement("div");img.className="product-image";img.textContent="🐵";}
  const body=document.createElement("div");body.className="product-body";
  body.innerHTML='<span class="eyebrow">'+esc(categoryNames[p.category]||"สินค้า APES ONE")+'</span><h3>'+esc(p.title)+'</h3><p class="product-description">'+esc(p.description||"สินค้า APES ONE")+'</p><div class="price-row"><strong class="price-current">'+fmt(price)+' Gold</strong><div class="price-meta">'+(blueCrown?'<span class="price-old">'+fmt(p.price_gold)+' Gold</span><span class="discount-tag">มงกุฎฟ้า −20%</span>':"")+'</div></div><span class="stock-note">'+(p.stock===null?"พร้อมจำหน่าย":p.stock>0?"คงเหลือ "+fmt(p.stock)+" ชิ้น":"สินค้าหมด")+'</span>';
  const details=document.createElement("button");details.type="button";details.className="product-details-button";details.textContent="อ่านรายละเอียด";details.setAttribute("aria-label","อ่านรายละเอียดสินค้า "+p.title);details.addEventListener("click",()=>openProductDetails(p));
  body.insertBefore(details,body.querySelector(".price-row"));
  const row=document.createElement("div");row.className="buy-row";
  const qty=document.createElement("input");qty.className="qty";qty.type="number";qty.min="1";qty.max=String(Math.max(1,Math.min(10,p.stock??10)));qty.value="1";qty.setAttribute("aria-label","จำนวนสินค้า "+p.title);
  const btn=document.createElement("button");btn.className="buy-button";btn.textContent="เพิ่มลงตะกร้า";btn.disabled=p.stock===0;
  btn.addEventListener("click",()=>addToCart(p,qty));
  row.append(qty,btn);body.append(row);card.append(img,body);grid.append(card);
 });
}
function addToCart(p,qtyInput){
 const quantity=Math.max(1,Math.min(10,Number(qtyInput.value)||1));
 const current=cart.get(p.id)||0;
 const limit=Math.min(10,p.stock??10);
 if(p.stock===0){alert("สินค้านี้หมดแล้ว");return;}
 if(current+quantity>limit){alert("จำนวนสินค้าเกินสต็อกที่มีอยู่ หรือเกิน 10 ชิ้นต่อรายการ");return;}
 cart.set(p.id,current+quantity);
 clearCheckoutIntent();
 saveCart();renderCart();
 const btn=qtyInput.parentElement.querySelector("button");
 const old=btn.textContent;btn.textContent="เพิ่มแล้ว ✓";
 window.setTimeout(()=>{if(btn.isConnected)btn.textContent=old;},900);
}
function removeCartItem(id){
 cart.delete(id);clearCheckoutIntent();saveCart();renderCart();
}
function changeCartQuantity(id,value){
 const p=products.find(item=>item.id===id);
 if(!p)return;
 const max=Math.min(10,p.stock??10);
 const quantity=Math.max(1,Math.min(max,Number.parseInt(value,10)||1));
 cart.set(id,quantity);clearCheckoutIntent();saveCart();renderCart();
}
function renderCart(){
 const box=$("cartItems");box.replaceChildren();
 let subtotal=0,total=0,totalQuantity=0,invalid=false;
 const entries=[...cart.entries()];
 if(!entries.length){
  box.innerHTML='<div class="empty-state">ยังไม่มีสินค้าในตะกร้า เลือกสินค้าที่ต้องการจากหน้าร้านได้เลย</div>';
 }else{
  entries.forEach(([id,quantity])=>{
   const p=products.find(item=>item.id===id);
   const row=document.createElement("article");row.className="cart-item";
   const main=document.createElement("div");main.className="cart-item-main";
   const title=document.createElement("strong");title.className="cart-item-title";title.textContent=p?p.title:"สินค้าไม่พร้อมจำหน่ายแล้ว";
   const meta=document.createElement("div");meta.className="cart-item-meta";
   const actions=document.createElement("div");actions.className="cart-item-actions";
   const controls=document.createElement("div");controls.className="cart-item-controls";
   if(!p){
    invalid=true;meta.textContent="สินค้าอาจถูกปิดขายหรือนำออกจากร้านแล้ว";
   }else{
    const unit=discountedPrice(p),line=unit*quantity;
    subtotal+=Number(p.price_gold)*quantity;total+=line;totalQuantity+=quantity;
    meta.textContent=fmt(unit)+" Gold / ชิ้น"+(blueCrown?" · ลด 20%":"")+(p.stock===null?"":" · คงเหลือ "+fmt(p.stock));
    if(p.stock!==null&&quantity>p.stock){invalid=true;meta.textContent+=" · จำนวนเกินสต็อก";}
    const qty=document.createElement("input");qty.className="cart-qty";qty.type="number";qty.min="1";qty.max=String(Math.max(1,Math.min(10,p.stock??10)));qty.value=String(quantity);qty.setAttribute("aria-label","จำนวน "+p.title);
    qty.addEventListener("change",()=>changeCartQuantity(id,qty.value));
    controls.append(qty);
    const lineTotal=document.createElement("strong");lineTotal.className="cart-line-total";lineTotal.textContent=fmt(line)+" Gold";controls.append(lineTotal);
   }
   const remove=document.createElement("button");remove.type="button";remove.className="cart-remove";remove.textContent="นำออก";remove.addEventListener("click",()=>removeCartItem(id));
   actions.append(controls,remove);main.append(title,meta);row.append(main,actions);box.append(row);
  });
 }
 const discount=Math.max(0,subtotal-total);
 $("cartSubtotal").textContent=fmt(subtotal)+" Gold";
 $("cartDiscount").textContent=discount?"−"+fmt(discount)+" Gold":"0 Gold";
 $("cartTotal").textContent=fmt(total)+" Gold";
 $("cartItemSummary").textContent=entries.length+" รายการ · "+totalQuantity+" ชิ้น";
 $("cartCheckout").disabled=!entries.length||invalid||total<=0;
 $("cartCheckout").textContent=user?"ดำเนินการสั่งซื้อ":"เข้าสู่ระบบเพื่อชำระเงิน";
}
function startCheckout(){
 if(!cart.size)return;
 if(!user){alert("กรุณาเข้าสู่ระบบก่อนชำระเงิน ระบบเก็บสินค้าในตะกร้าไว้ให้แล้ว");location.href="login.html?next=store.html";return;}
 const lines=[...cart.entries()].map(([product_id,quantity])=>({product_id,quantity}));
 const productsInCart=lines.map(line=>products.find(p=>p.id===line.product_id));
 if(productsInCart.some(p=>!p)||lines.some((line,i)=>productsInCart[i].stock!==null&&line.quantity>productsInCart[i].stock)){
  alert("มีสินค้าบางรายการไม่พร้อมจำหน่ายหรือจำนวนเกินสต็อก กรุณาตรวจตะกร้าอีกครั้ง");renderCart();return;
 }
 pendingCheckoutItems=lines;
 if(!pendingCheckoutKey){pendingCheckoutKey=crypto.randomUUID();try{localStorage.setItem(cartKey()+":checkout",pendingCheckoutKey);}catch{}}
 const subtotal=lines.reduce((sum,line)=>{const p=products.find(item=>item.id===line.product_id);return sum+Number(p.price_gold)*line.quantity;},0);
 const total=lines.reduce((sum,line)=>{const p=products.find(item=>item.id===line.product_id);return sum+discountedPrice(p)*line.quantity;},0);
 const qty=lines.reduce((sum,line)=>sum+line.quantity,0);
 $("checkoutSummary").textContent=lines.map(line=>{const p=products.find(item=>item.id===line.product_id);return p.title+" × "+line.quantity;}).join(" · ")+" | "+lines.length+" รายการ "+qty+" ชิ้น | รวม "+fmt(total)+" Gold"+(blueCrown?" (ลดจาก "+fmt(subtotal)+" Gold)":"");
 $("checkoutForm").reset();
 $("cartDialog").close();
 $("checkoutDialog").showModal();
}
async function submitCheckout(event){
 event.preventDefault();
 if(!user||!pendingCheckoutItems?.length||!pendingCheckoutKey)return;
 const submit=$("checkoutSubmit");
 const shipping={p_shipping_name:$("shippingName").value.trim(),p_shipping_phone:$("shippingPhone").value.trim(),p_shipping_address:$("shippingAddress").value.trim(),p_shipping_note:$("shippingNote").value.trim()||null};
 submit.disabled=true;submit.textContent="กำลังชำระตะกร้า…";
 try{
  const {data,error}=await client.rpc("purchase_store_cart",{
   p_user_id:user.id,p_items:pendingCheckoutItems,p_idempotency_key:pendingCheckoutKey,...shipping
  });
  if(error||!data?.ok){
   const msg=error?.message||data?.error||"purchase_failed";
   const friendly=msg.includes("insufficient_gold")?"Gold ไม่เพียงพอ กรุณาเติม Gold ก่อน":
    msg.includes("product_out_of_stock")?"สินค้าบางรายการมีจำนวนไม่พอ กรุณาปรับจำนวนในตะกร้า":
    msg.includes("product_unavailable")?"สินค้าบางรายการปิดขายแล้ว กรุณาตรวจตะกร้าอีกครั้ง":
    msg.includes("wallet_not_found")?"ไม่พบกระเป๋า Gold ของบัญชีนี้":
    "ชำระเงินไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่";
   alert(friendly);
   return;
  }
  $("checkoutDialog").close();
  cart.clear();clearCheckoutIntent();saveCart();renderCart();
  const lines=(data.items||[]).map(item=>item.product_title+" × "+item.quantity).join("\n");
  alert("สั่งซื้อสำเร็จ!\n"+lines+"\nรวม "+fmt(data.total_gold)+" Gold"+(data.discount_gold?" (ประหยัด "+fmt(data.discount_gold)+" Gold)":"")+(data.reused?"\nยืนยันคำสั่งซื้อเดิมแล้ว":""));
  const {data:wallet}=await client.from("wallets").select("paid_balance").eq("user_id",user.id).maybeSingle();
  $("goldBalance").textContent=fmt(wallet?.paid_balance)+" Gold";
  await Promise.all([loadProducts(),loadOrders()]);
 }catch(error){
  console.error(error);
  alert("เชื่อมต่อระบบชำระเงินไม่สำเร็จ ตะกร้ายังไม่ถูกล้าง กรุณาลองอีกครั้ง");
 }finally{
  submit.disabled=false;submit.textContent="ยืนยันและชำระ Gold";
 }
}
async function loadOrders(){
 const {data,error}=await client.from("store_purchases").select("id,order_group_id,product_title,unit_price_gold,original_unit_price_gold,discount_percent,quantity,total_gold,status,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
 const box=$("myOrders");if(error){box.textContent="โหลดประวัติการซื้อไม่สำเร็จ";return;}
 if(!data?.length){box.innerHTML='<div class="empty-state">ยังไม่มีประวัติการสั่งซื้อ</div>';return;}
 const groups=new Map();
 data.forEach(o=>{
  const key=o.order_group_id||o.id;
  if(!groups.has(key))groups.set(key,{created_at:o.created_at,items:[],total:0,quantity:0,statuses:[],discount:0});
  const group=groups.get(key);group.items.push(o);group.total+=Number(o.total_gold);group.quantity+=Number(o.quantity);group.statuses.push(o.status);group.discount+=Math.max(0,Number(o.original_unit_price_gold)*Number(o.quantity)-Number(o.total_gold));
 });
 box.replaceChildren();
 [...groups.values()].forEach(group=>{
  const row=document.createElement("div");row.className="order-row";
  const details=group.items.map(o=>esc(o.product_title)+" × "+o.quantity).join(" · ");
  const status=group.statuses.every(s=>s==="fulfilled")?"จัดส่งแล้ว":group.statuses.some(s=>s==="paid")?"กำลังดำเนินการ":"ยกเลิก/คืนเงิน";
  row.innerHTML='<div><strong>'+details+'</strong><div class="order-meta">'+new Date(group.created_at).toLocaleString("th-TH")+' · '+status+' · '+group.quantity+' ชิ้น'+(group.discount?" · ลด "+fmt(group.discount)+" Gold":"")+'</div></div><b>'+fmt(group.total)+' Gold</b>';
  box.append(row);
 });
}
init();
})();