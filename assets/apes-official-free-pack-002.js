(() => {
  "use strict";
  const PACK={
    id:"apes-official-free-002",
    title:"APES Yellow Duck Moments",
    description:"16 สติกเกอร์เป็ดเหลืองสุดน่ารักจาก APES ONE ใช้ส่งความรู้สึกในแชตและคอมเมนต์",
    basePath:"assets/apes-sticker-free-002/",
    atlasParts:["atlas-00.b64","atlas-01.b64","atlas-02.b64","atlas-03.b64","atlas-04.b64","atlas-05.b64","atlas-06.b64","atlas-07-00.b64","atlas-07-01.b64","atlas-07-02.b64","atlas-07-03.b64","atlas-07-04.b64","atlas-07-05.b64"],
    stickers:[
      "เยี่ยมเลย!","ขอบคุณนะ","555+","รับทราบครับ!",
      "ฝันดีนะ","เศร้าเลย","โกรธแล้วนะ!","สู้ๆ นะ!",
      "พักก่อนนะ","จุ๊บๆ","หืม?","โอเคเลย",
      "ไปก่อนนะ!","รอแป๊บนะ","รักนะ","เท่เลย!"
    ]
  };
  const $=id=>document.getElementById(id);
  let atlasPromise=null,atlasUrl=null;
  const objectUrls=new Set();
  function make(tag,cls,text){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=String(text);
    return node;
  }
  async function loadAtlas(){
    if(!atlasPromise)atlasPromise=(async()=>{
      const parts=await Promise.all(PACK.atlasParts.map(async file=>{
        const response=await fetch(PACK.basePath+file,{cache:"force-cache"});
        if(!response.ok)throw new Error("โหลดภาพสติกเกอร์เป็ดไม่สำเร็จ ("+file+")");
        return (await response.text()).trim();
      }));
      const binary=atob(parts.join("")),bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      atlasUrl=URL.createObjectURL(new Blob([bytes],{type:"image/avif"}));
      const image=new Image();
      await new Promise((resolve,reject)=>{
        image.onload=resolve;
        image.onerror=()=>reject(new Error("เบราว์เซอร์เปิดภาพสติกเกอร์เป็ดไม่ได้"));
        image.src=atlasUrl;
      });
      if(image.naturalWidth!==900||image.naturalHeight!==780)throw new Error("ขนาดภาพชุดสติกเกอร์ไม่ถูกต้อง");
      return image;
    })().catch(error=>{atlasPromise=null;throw error});
    return atlasPromise;
  }
  async function stickerBlob(index){
    const source=await loadAtlas(),canvas=document.createElement("canvas");
    canvas.width=600;canvas.height=520;
    const context=canvas.getContext("2d",{alpha:true});
    if(!context)throw new Error("Canvas ไม่พร้อมใช้งาน");
    context.clearRect(0,0,600,520);
    context.imageSmoothingEnabled=true;
    context.imageSmoothingQuality="high";
    context.drawImage(source,(index%4)*225,Math.floor(index/4)*195,225,195,0,0,600,520);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("สร้างไฟล์ PNG ไม่สำเร็จ")),"image/png"));
  }
  async function openPack(){
    const dialog=document.createElement("dialog");
    dialog.setAttribute("aria-label",PACK.title);
    dialog.style.cssText="max-width:min(920px,96vw);width:96vw;max-height:90vh;overflow:auto;background:#0d2016;color:#eef8ef;border:1px solid #49674f;border-radius:18px;padding:18px";
    const close=make("button","","ปิด");close.type="button";
    close.style.cssText="float:right;padding:8px 14px;border-radius:9px;border:1px solid #47634c;background:#1a3824;color:white;cursor:pointer";
    close.addEventListener("click",()=>dialog.close());
    const heading=make("h2","",PACK.title);heading.style.cssText="margin:4px 0 6px;color:#f2d27a";
    const intro=make("p","","เลือกดาวน์โหลดภาพที่ต้องการได้ฟรี · PNG พื้นหลังโปร่งใส · 600 × 520 px");
    intro.style.cssText="color:#bdd2c1;font-size:13px;line-height:1.6;margin:0 0 16px";
    const grid=make("div","");
    grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:12px;clear:both";
    dialog.append(close,heading,intro,grid);document.body.append(dialog);
    dialog.addEventListener("close",()=>{objectUrls.forEach(url=>URL.revokeObjectURL(url));objectUrls.clear();dialog.remove()});
    dialog.showModal();
    try{
      await loadAtlas();
      for(let index=0;index<PACK.stickers.length;index++){
        const label=PACK.stickers[index],card=make("article","");
        card.style.cssText="background:#132b1c;border:1px solid #35533d;border-radius:12px;padding:9px;text-align:center;min-width:0";
        const preview=make("div","");
        preview.style.cssText="aspect-ratio:300/260;display:grid;place-items:center;background:#0b1b12;border-radius:8px;overflow:hidden";
        const blob=await stickerBlob(index),previewUrl=URL.createObjectURL(blob);objectUrls.add(previewUrl);
        const img=make("img");img.src=previewUrl;img.alt=label;img.style.cssText="width:100%;height:100%;object-fit:contain";
        preview.append(img);
        const name=make("div","",label);name.style.cssText="font-size:12px;font-weight:900;color:#f2d27a;margin:8px 0;min-height:20px";
        const button=make("button","","ดาวน์โหลด PNG");button.type="button";
        button.style.cssText="width:100%;padding:9px 6px;border:0;border-radius:8px;background:#24462f;color:#f2d27a;font-size:12px;font-weight:900;cursor:pointer";
        button.addEventListener("click",async()=>{
          button.disabled=true;button.textContent="กำลังเตรียมไฟล์…";
          try{
            const downloadBlob=await stickerBlob(index),url=URL.createObjectURL(downloadBlob);objectUrls.add(url);
            const anchor=document.createElement("a");anchor.href=url;
            anchor.download=String(index+1).padStart(2,"0")+"-apes-duck-"+String(index+1).padStart(2,"0")+".png";
            document.body.append(anchor);anchor.click();anchor.remove();button.textContent="ดาวน์โหลดแล้ว";
          }catch(error){button.textContent=error.message||"ดาวน์โหลดไม่สำเร็จ";button.disabled=false}
        });
        card.append(preview,name,button);grid.append(card);
      }
    }catch(error){grid.replaceChildren(make("div","market-empty",error.message||"โหลดสติกเกอร์ไม่สำเร็จ"))}
  }
  function buildCard(){
    const card=make("article","sticker-card");card.id="apesOfficialFree002Card";
    const cover=make("div","sticker-cover");cover.style.cssText="background:#10251a";
    const image=make("img");image.alt="ตัวอย่าง APES Yellow Duck Moments";image.loading="lazy";
    image.style.cssText="width:100%;height:100%;object-fit:contain;padding:8px";cover.append(image);
    loadAtlas().then(source=>{if(image.isConnected)image.src=source.src}).catch(()=>{image.alt="ชุดสติกเกอร์เป็ดเหลือง APES"});
    const body=make("div","sticker-card-body");
    body.append(make("h3","",PACK.title),make("p","",PACK.description));
    const meta=make("div","sticker-meta");meta.append(make("span","","APES ONE · OFFICIAL"),make("strong","sticker-price","ฟรี"));
    const actions=make("div","sticker-actions"),button=make("button","","ดูและดาวน์โหลด");
    button.type="button";button.addEventListener("click",openPack);actions.append(button);body.append(meta,actions);card.append(cover,body);
    return card;
  }
  function syncCard(){
    const grid=$("stickerPackGrid");if(!grid)return;
    const officialTab=document.querySelector('[data-market="official"][aria-pressed="true"]');
    let card=$("apesOfficialFree002Card");
    if(!officialTab){if(card)card.remove();return}
    if(!card)card=buildCard();
    if(card.parentElement!==grid)grid.prepend(card);
  }
  window.addEventListener("pagehide",()=>{
    if(atlasUrl)URL.revokeObjectURL(atlasUrl);
    objectUrls.forEach(url=>URL.revokeObjectURL(url));objectUrls.clear();
  },{once:true});
  function init(){
    const grid=$("stickerPackGrid");if(!grid)return;
    const observer=new MutationObserver(syncCard);observer.observe(grid,{childList:true});
    document.querySelectorAll("[data-market]").forEach(tab=>tab.addEventListener("click",()=>requestAnimationFrame(syncCard)));
    syncCard();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();