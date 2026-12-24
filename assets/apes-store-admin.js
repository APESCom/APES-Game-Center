(() => {
"use strict";
const client=window.supabase.createClient("https://kjnhcsyknsmaxvhylzup.supabase.co","sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq",{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id),fmt=n=>Number(n||0).toLocaleString("th-TH"),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let user=null;
async function init(){
 const {data:{user:u}}=await client.auth.getUser();user=u;
 if(!user){deny("กรุณาเข้าสู่ระบบ APES ONE ก่อนใช้งาน");return;}
 const {data:allowed,error}=await client.rpc("is_sticker_admin");
 if(error||!allowed){deny("บัญชีนี้ไม่มีสิทธิ์จัดการร้านค้า");return;}
 $("adminWorkspace").hidden=false;$("adminStatus").textContent="ยืนยันสิทธิ์ผู้ดูแลเรียบร้อย";
 $("productForm").addEventListener("submit",saveProduct);$("resetForm").addEventListener("click",resetForm);$("refreshOrders").addEventListener("click",loadOrders);$("productImage").addEventListener("change",previewImage);
 await Promise.all([loadProducts(),loadOrders()]);
}
function deny(msg){$("adminStatus").textContent=msg;$("adminWorkspace").hidden=true;}
function previewImage(){const file=$("productImage").files[0],box=$("imagePreview");if(!file){box.textContent="ตัวอย่างรูปสินค้า";return;}box.innerHTML="";const img=document.createElement("img");img.src=URL.createObjectURL(file);box.append(img);}
async function loadProducts(){
 const {data,error}=await client.from("store_products").select("*").order("sort_order").order("created_at",{ascending:false});
 if(error){$("adminProducts").textContent="โหลดสินค้าไม่สำเร็จ";return;}
 const box=$("adminProducts");box.replaceChildren();
 if(!data?.length){box.innerHTML='<div class="empty-state">ยังไม่มีสินค้า เพิ่มรายการแรกได้จากแบบฟอร์ม</div>';return;}
 data.forEach(p=>{
  const row=document.createElement("article");row.className="admin-product-row";const img=document.createElement("img");img.src=p.image_url||"assets/apes-favicon.svg";img.alt="";
  const info=document.createElement("div");info.className="admin-product-info";info.innerHTML='<strong>'+esc(p.title)+'</strong><small>'+esc(({pc:"คอมพิวเตอร์ PC",laptop:"โน้ตบุ๊ก",clothing:"เสื้อผ้า",accessories:"เครื่องประดับ",food:"อาหาร",household:"ของใช้",it:"ไอที",other:"อื่น ๆ"})[p.category]||"อื่น ๆ")+' · '+fmt(p.price_gold)+' Gold · '+(p.stock===null?"ไม่จำกัด":"คงเหลือ "+p.stock)+' · '+(p.is_active?"เปิดขาย":"ปิดขาย")+'</small>';
  const actions=document.createElement("div");actions.className="admin-actions";const edit=document.createElement("button");edit.className="btn-light";edit.textContent="แก้ไข";edit.onclick=()=>editProduct(p);
  const toggle=document.createElement("button");toggle.className="btn-light";toggle.textContent=p.is_active?"ปิดขาย":"เปิดขาย";toggle.onclick=()=>toggleProduct(p);
  actions.append(edit,toggle);row.append(img,info,actions);box.append(row);
 });
}
function editProduct(p){
 $("productId").value=p.id;$("productTitle").value=p.title;$("productDescription").value=p.description||"";$("productPrice").value=p.price_gold;$("productStock").value=p.stock??"";$("productCategory").value=p.category||"other";$("productActive").checked=p.is_active;$("formTitle").textContent="แก้ไขสินค้า";
 $("imagePreview").innerHTML=p.image_url?'<img src="'+esc(p.image_url)+'" alt="">':"ยังไม่มีรูปสินค้า";window.scrollTo({top:0,behavior:"smooth"});
}
function resetForm(){$("productForm").reset();$("productId").value="";$("formTitle").textContent="เพิ่มสินค้าใหม่";$("imagePreview").textContent="ตัวอย่างรูปสินค้า";}
async function saveProduct(e){
 e.preventDefault();const btn=$("saveProduct");btn.disabled=true;btn.textContent="กำลังบันทึก…";
 try{
  const id=$("productId").value||null;let imageUrl=null;const file=$("productImage").files[0];
  if(file){
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024)throw new Error("รูปต้องเป็น JPG, PNG หรือ WebP และไม่เกิน 5 MB");
   const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg",path=user.id+"/"+crypto.randomUUID()+"."+ext;
   const {error:upError}=await client.storage.from("apes-store-products").upload(path,file,{contentType:file.type,upsert:false});if(upError)throw upError;
   const {data}=client.storage.from("apes-store-products").getPublicUrl(path);imageUrl=data.publicUrl;
  }
  const payload={title:$("productTitle").value.trim(),description:$("productDescription").value.trim()||null,price_gold:Number($("productPrice").value),stock:$("productStock").value===""?null:Number($("productStock").value),category:$("productCategory").value,is_active:$("productActive").checked,updated_at:new Date().toISOString()};
  if(imageUrl)payload.image_url=imageUrl;
  const result=id?await client.from("store_products").update(payload).eq("id",id):await client.from("store_products").insert(payload);if(result.error)throw result.error;
  $("adminStatus").textContent=id?"บันทึกการแก้ไขสินค้าแล้ว":"เพิ่มสินค้าใหม่เรียบร้อย";resetForm();await loadProducts();
 }catch(err){alert("บันทึกไม่สำเร็จ: "+(err.message||"เกิดข้อผิดพลาด"));}finally{btn.disabled=false;btn.textContent="บันทึกสินค้า";}
}
async function toggleProduct(p){const {error}=await client.from("store_products").update({is_active:!p.is_active,updated_at:new Date().toISOString()}).eq("id",p.id);if(error){alert("เปลี่ยนสถานะสินค้าไม่สำเร็จ");return;}await loadProducts();}
async function loadOrders(){
 const {data,error}=await client.from("store_purchases").select("id,order_group_id,user_id,product_title,unit_price_gold,original_unit_price_gold,discount_percent,quantity,total_gold,status,created_at,shipping_name,shipping_phone,shipping_address,shipping_note").order("created_at",{ascending:false}).limit(200);
 const box=$("adminOrders");if(error){box.textContent="โหลดคำสั่งซื้อไม่สำเร็จ";return;}box.replaceChildren();if(!data?.length){box.innerHTML='<div class="empty-state">ยังไม่มีคำสั่งซื้อ</div>';return;}
 const groups=new Map();
 data.forEach(line=>{
  const key=line.order_group_id||line.id;
  if(!groups.has(key))groups.set(key,{id:key,user_id:line.user_id,created_at:line.created_at,lines:[],total:0,quantity:0,discount:0,shipping:line});
  const group=groups.get(key);group.lines.push(line);group.total+=Number(line.total_gold);group.quantity+=Number(line.quantity);
  group.discount+=Math.max(0,Number(line.original_unit_price_gold)*Number(line.quantity)-Number(line.total_gold));
 });
 [...groups.values()].forEach(order=>{
  const row=document.createElement("div");row.className="order-row";const info=document.createElement("div");
  const products=order.lines.map(line=>esc(line.product_title)+" × "+line.quantity).join(" · ");
  const allFulfilled=order.lines.every(line=>line.status==="fulfilled");
  const hasPaid=order.lines.some(line=>line.status==="paid");
  const status=allFulfilled?"จัดส่งครบแล้ว":hasPaid?"ชำระแล้ว · รอจัดส่ง":"ยกเลิก/คืนเงิน";
  const s=order.shipping;
  info.innerHTML='<strong>'+products+' · รวม '+fmt(order.total)+' Gold</strong><div class="order-meta">เลขที่คำสั่งซื้อ '+esc(order.id)+' · สมาชิก '+esc(order.user_id)+' · '+new Date(order.created_at).toLocaleString("th-TH")+' · '+status+' · '+order.quantity+' ชิ้น'+(order.discount?" · ลด "+fmt(order.discount)+" Gold":"")+'</div><div class="order-meta">ผู้รับ: '+esc(s.shipping_name||"-")+' · โทร: '+esc(s.shipping_phone||"-")+'<br>ที่อยู่: '+esc(s.shipping_address||"-")+(s.shipping_note?'<br>หมายเหตุ: '+esc(s.shipping_note):"")+'</div>';
  const actions=document.createElement("div");actions.className="order-admin-actions";
  if(hasPaid){const done=document.createElement("button");done.className="btn-primary";done.textContent="ทำเครื่องหมายจัดส่งครบทั้งคำสั่งซื้อ";done.onclick=()=>fulfill(order.id);actions.append(done);}
  row.append(info,actions);box.append(row);
 });
}
async function fulfill(orderGroupId){
 const {error}=await client.from("store_purchases").update({status:"fulfilled",fulfilled_at:new Date().toISOString()}).eq("order_group_id",orderGroupId).eq("status","paid");
 if(error){alert("อัปเดตสถานะคำสั่งซื้อไม่สำเร็จ");return;}
 await loadOrders();
}
init();
})();