(() => {
"use strict";
const root=document.getElementById("apesSitePromotions");
if(!root)return;
const client=()=>window.apesSupabaseClient||null;
function styles(){
 if(document.getElementById("apesSitePromotionStyles"))return;
 const s=document.createElement("style");s.id="apesSitePromotionStyles";
 s.textContent=".apes-site-promotions{margin:14px 0 18px;padding:13px;border:1px solid #d9e7da;border-radius:16px;background:#f7fbf7}.apes-site-promotions h2{margin:0 0 10px;color:#285d35;font-size:16px}.apes-site-promo-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}.apes-site-promo{overflow:hidden;border:1px solid #dce8dc;border-radius:12px;background:white;color:#243126;text-decoration:none}.apes-site-promo img{display:block;width:100%;height:118px;object-fit:cover;background:#e9f1e9}.apes-site-promo-copy{padding:10px}.apes-site-promo-copy strong{display:block;color:#285d35;font-size:13px}.apes-site-promo-copy p{margin:5px 0 0;color:#637166;font-size:11px;line-height:1.5}.apes-site-promo-empty{color:#6a786c;font-size:11px}";
 document.head.append(s);
}
async function load(){
 const c=client();if(!c?.rpc)return;
 try{
  const {data,error}=await c.rpc("get_active_apes_site_promotions");
  if(error)throw error;
  if(!Array.isArray(data)||!data.length){root.hidden=true;return;}
  styles();root.hidden=false;root.replaceChildren();
  root.append(Object.assign(document.createElement("h2"),{textContent:"ข่าวสารและโปรโมชั่นจาก APES"}));
  const grid=document.createElement("div");grid.className="apes-site-promo-grid";
  data.forEach(item=>{
   const card=document.createElement(item.target_url?"a":"article");card.className="apes-site-promo";
   if(item.target_url){try{const u=new URL(item.target_url);if(!["http:","https:"].includes(u.protocol))return;card.href=u.href;card.target="_blank";card.rel="noopener noreferrer";}catch(_){return;}}
   if(item.image_url){try{const u=new URL(item.image_url);if(["http:","https:"].includes(u.protocol)){const img=document.createElement("img");img.src=u.href;img.alt="";img.loading="lazy";img.decoding="async";card.append(img);}}catch(_){}}
   const copy=document.createElement("div");copy.className="apes-site-promo-copy";
   const title=document.createElement("strong");title.textContent=item.title||"โปรโมชั่น APES";copy.append(title);
   if(item.description){const p=document.createElement("p");p.textContent=item.description;copy.append(p);}
   card.append(copy);grid.append(card);
  });
  if(grid.childElementCount){root.append(grid);}else root.hidden=true;
 }catch(error){console.warn("APES site promotions:",error);root.hidden=true;}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",load,{once:true});else load();
})();