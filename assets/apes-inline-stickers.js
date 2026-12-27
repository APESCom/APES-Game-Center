(() => {
  "use strict";
  const PACKS = {
    "001": {
      base: "assets/apes-sticker-free-001/",
      parts: ["atlas-00.b64","atlas-01.b64","atlas-02.b64","atlas-03.b64","atlas-04.b64","atlas-05.b64","atlas-06.b64","atlas-06b.b64","atlas-07.b64"]
    },
    "002": {
      base: "assets/apes-sticker-free-002/",
      parts: ["atlas.avif"]
    },
    "003": {
      base: "assets/apes-sticker-free-003-hi/",
      parts: ["atlas.avif"],
      atlasWidth: 1520,
      atlasHeight: 1080,
      cellWidth: 380,
      cellHeight: 270,
      outputWidth: 380,
      outputHeight: 270
    },
  };
  const STICKERS_001 = [
    ["สุขสันต์วันเกิด",1,0],["สุดยอด",1,1],["เยี่ยมเลย",1,2],["ยินดีด้วยน๊าาา",1,3],
    ["น่าโมโห",2,0],["สู้สู้",2,1],["เป็นกำลังใจให้นะ",2,2],["สวัสดีปีใหม่",2,3],
    ["ขอบคุณจร้า",3,0],["เสียใจด้วยนะ",3,1],["ขอราคาด้วย",3,2],["เท่าไร",3,3],["น่าสน",4,0]
  ].map(([label,row,col],index)=>({value:"apes-free-001-"+String(index+1).padStart(2,"0"),label,row,col,kind:"official",packId:"001"}));

  const STICKERS_002 = [
    ["เยี่ยมเลย!",1,0],["ขอบคุณนะ",1,1],["555+",1,2],["รับทราบครับ!",1,3],
    ["ฝันดีนะ",2,0],["เศร้าเลย",2,1],["โกรธแล้วนะ!",2,2],["สู้ๆ นะ!",2,3],
    ["พักก่อนนะ",3,0],["จุ๊บๆ",3,1],["หืม?",3,2],["โอเคเลย",3,3],
    ["ไปก่อนนะ!",4,0],["รอแป๊บนะ",4,1],["รักนะ",4,2],["เท่เลย!",4,3]
  ].map(([label,row,col],index)=>({value:"apes-free-002-"+String(index+1).padStart(2,"0"),label,row,col,kind:"official",packId:"002"}));
  const STICKERS_003 = [
    ["สุขสันต์วันเกิด",1,0],["ขอให้โชคดีตลอดปี",1,1],["สวัสดีปีใหม่",1,2],["สุขสันต์วันสงกรานต์",1,3],
    ["สุขสันต์วันคริสต์มาส",2,0],["สุขสันต์วันวาเลนไทน์",2,1],["สุขสันต์วันแม่",2,2],["สุขสันต์วันพ่อ",2,3],
    ["ขอให้สุขภาพแข็งแรง",3,0],["ขอให้ร่ำรวย",3,1],["ขอให้สมหวังทุกประการ",3,2],["ขอแสดงความยินดี",3,3],
    ["ขอให้เดินทางปลอดภัย",4,0],["เริ่มต้นใหม่อย่างสดใส",4,1],["ขอให้มีความสุขทุกวัน",4,2],["บุญรักษาพระคุ้มครอง",4,3]
  ].map(([label,row,col],index)=>({value:"apes-free-003-"+String(index+1).padStart(2,"0"),label,row,col,kind:"official",packId:"003"}));
  const STICKERS = [...STICKERS_001,...STICKERS_002,...STICKERS_003];
  const atlasPromises=new Map();
  const imageCache=new Map();
  const atlasObjectUrls=new Set();
  const make=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n};
  async function loadAtlas(packId="001"){
    if(!PACKS[packId])throw new Error("ไม่พบชุดสติกเกอร์ APES");
    if(!atlasPromises.has(packId)){
      const pack=PACKS[packId];
      const promise=Promise.all(pack.parts.map(async name=>{
        const response=await fetch(pack.base+name,{cache:"force-cache"});
        if(!response.ok)throw new Error("โหลดสติกเกอร์ APES ไม่สำเร็จ: "+name);
        return name.endsWith(".avif") ? await response.blob() : (await response.text()).trim();
      })).then(parts=>{
        let atlasBlob;
        if(parts.length===1 && parts[0] instanceof Blob){
          atlasBlob=parts[0];
        }else{
          const binary=atob(parts.join("")),bytes=new Uint8Array(binary.length);
          for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
          atlasBlob=new Blob([bytes],{type:"image/avif"});
        }
        const url=URL.createObjectURL(atlasBlob);
        atlasObjectUrls.add(url);
        const image=new Image();
        return new Promise((resolve,reject)=>{
          image.onload=()=>{
            if((pack.atlasWidth&&image.naturalWidth!==pack.atlasWidth)||(pack.atlasHeight&&image.naturalHeight!==pack.atlasHeight)){
              URL.revokeObjectURL(url);atlasObjectUrls.delete(url);
              reject(new Error("ขนาดภาพสติกเกอร์ APES ไม่ถูกต้อง"));
              return;
            }
            resolve({image,url});
          };
          image.onerror=()=>{URL.revokeObjectURL(url);atlasObjectUrls.delete(url);reject(new Error("เปิดภาพสติกเกอร์ APES ไม่ได้"))};
          image.src=url;
        });
      }).catch(error=>{atlasPromises.delete(packId);throw error});
      atlasPromises.set(packId,promise);
    }
    return atlasPromises.get(packId);
  }
  function stickerImage(item){
    const packId=item.packId||"001";
    const pack=PACKS[packId]||PACKS["001"];
    const cellWidth=pack.cellWidth||225,cellHeight=pack.cellHeight||195;
    const outputWidth=pack.outputWidth||300,outputHeight=pack.outputHeight||260;
    const cacheKey=String(item.value);
    if(!imageCache.has(cacheKey))imageCache.set(cacheKey,loadAtlas(packId).then(({image})=>{
      const canvas=document.createElement("canvas");canvas.width=outputWidth;canvas.height=outputHeight;
      const ctx=canvas.getContext("2d",{alpha:true});
      if(!ctx)throw new Error("Canvas ไม่พร้อมใช้งาน");
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,item.col*cellWidth,(item.row-1)*cellHeight,cellWidth,cellHeight,0,0,outputWidth,outputHeight);
      return canvas.toDataURL("image/png");
    }));
    return imageCache.get(cacheKey);
  }
  async function ownedMarketItems(client){
    if(!client)return [];
    const {data:{user}}=await client.auth.getUser();if(!user)return [];
    const [{data:packs,error:packError},{data:purchases,error:purchaseError}]=await Promise.all([
      client.from("sticker_packs").select("id,title,source,creator_id,price_gold").eq("status","approved"),
      client.from("sticker_purchases").select("pack_id").eq("buyer_id",user.id).eq("status","paid")
    ]);
    if(packError||purchaseError)throw packError||purchaseError;
    const owned=new Set((purchases||[]).map(x=>x.pack_id));
    const available=(packs||[]).filter(p=>(p.source==="apes_official"&&Number(p.price_gold)===0)||(p.source==="creator"&&(owned.has(p.id)||p.creator_id===user.id)));
    if(!available.length)return [];
    const ids=available.map(p=>p.id),{data:items,error}=await client.from("sticker_pack_items").select("id,pack_id,preview_path,sticker_name,sort_order").in("pack_id",ids).order("sort_order");
    if(error)throw error;
    const byId=new Map(available.map(p=>[p.id,p]));
    return (items||[]).filter(i=>i.preview_path&&byId.has(i.pack_id)).map(i=>({...i,value:i.id,kind:"market",label:i.sticker_name||byId.get(i.pack_id).title,packTitle:byId.get(i.pack_id).title}));
  }
  async function previewFor(item,client){
    if(item.kind==="official")return stickerImage(item);
    const {data,error}=await client.storage.from("apes-sticker-previews").createSignedUrl(item.preview_path,3600);
    if(error||!data?.signedUrl)throw error||new Error("เปิดภาพตัวอย่างสติกเกอร์ไม่ได้");
    return data.signedUrl;
  }
  function createPicker({onChoose,buttonLabel="🎨 APES",client=window.apesSupabaseClient}={}){
    const wrap=make("span","community-sticker-composer apes-sticker-picker-wrap");
    const toggle=make("button","community-sticker-toggle",buttonLabel);
    toggle.type="button";toggle.setAttribute("aria-label","เลือกสติกเกอร์ APES");toggle.setAttribute("aria-expanded","false");
    const picker=make("div","community-sticker-picker apes-sticker-picker-panel");
    picker.hidden=true;picker.setAttribute("role","group");picker.setAttribute("aria-label","คลังสติกเกอร์ของฉัน");
    const grid=make("div","apes-sticker-choice-grid"),footer=make("div","apes-sticker-send-footer");
    const selectedPreview=make("div","apes-sticker-selected-preview","แตะสติกเกอร์เพื่อเลือก · แตะรูปเดิมซ้ำเพื่อส่ง");
    const cancel=make("button","apes-sticker-cancel-button","ยกเลิก");cancel.type="button";cancel.hidden=true;
    footer.append(selectedPreview,cancel);picker.append(grid,footer);
    let selected=null,loading=false,sending=false;
    const clear=()=>{
      selected=null;selectedPreview.textContent="แตะสติกเกอร์เพื่อเลือก · แตะรูปเดิมซ้ำเพื่อส่ง";cancel.hidden=true;
      grid.querySelectorAll(".is-selected").forEach(node=>node.classList.remove("is-selected"));
    };
    const close=()=>{picker.hidden=true;toggle.setAttribute("aria-expanded","false");picker.dataset.loaded="";clear()};
    const sendSelected=async()=>{
      if(!selected||sending)return;
      const chosen={...selected};sending=true;cancel.disabled=true;
      selectedPreview.replaceChildren(make("span","","กำลังส่งสติกเกอร์ "+chosen.label+"…"));
      grid.querySelectorAll(".community-sticker-option").forEach(node=>{node.disabled=true});
      try{
        const result=typeof onChoose==="function"?await onChoose(chosen):false;
        if(result===false){selectedPreview.textContent="ส่งไม่สำเร็จ · แตะรูปเดิมซ้ำเพื่อลองอีกครั้ง";return}
        close();
      }catch(error){
        console.error("APES sticker comment send failed:",error);
        selectedPreview.textContent="ส่งไม่สำเร็จ · แตะรูปเดิมซ้ำเพื่อลองอีกครั้ง";
      }finally{
        sending=false;cancel.disabled=false;
        grid.querySelectorAll(".community-sticker-option").forEach(node=>{node.disabled=false});
      }
    };
    toggle.addEventListener("click",async()=>{
      picker.hidden=!picker.hidden;toggle.setAttribute("aria-expanded",String(!picker.hidden));
      if(picker.hidden){picker.dataset.loaded="";return;}
      if(picker.dataset.loaded==="true"||loading)return;
      loading=true;grid.textContent="กำลังโหลดคลังสติกเกอร์…";
      try{
        const market=await ownedMarketItems(client),entries=[...STICKERS,...market];grid.replaceChildren();
        for(const item of entries){
          const src=await previewFor(item,client),option=make("button","community-sticker-option");
          option.type="button";option.title=item.label;
          option.setAttribute("aria-label","เลือกสติกเกอร์ "+item.label+" และแตะซ้ำเพื่อส่ง");
          const img=make("img");img.src=src;img.alt=item.label;img.loading="lazy";img.style.cssText="display:block;width:100%;height:68px;object-fit:contain";
          option.append(img,make("small","",item.label));
          if(item.kind==="market")option.dataset.packTitle=item.packTitle;
          option.addEventListener("click",async()=>{
            if(sending)return;
            if(selected?.value===item.value){await sendSelected();return}
            selected={...item,src};grid.querySelectorAll(".is-selected").forEach(node=>node.classList.remove("is-selected"));
            option.classList.add("is-selected");selectedPreview.replaceChildren();
            const preview=make("img");preview.src=src;preview.alt=item.label;preview.style.cssText="width:56px;height:50px;object-fit:contain";
            selectedPreview.append(preview,make("span","","เลือกแล้ว · แตะรูปเดิมซ้ำเพื่อส่ง: "+item.label));cancel.hidden=false;
          });
          grid.append(option);
        }
        if(!entries.length)grid.textContent="ยังไม่มีสติกเกอร์ที่ใช้ได้";
        picker.dataset.loaded="true";
      }catch(error){grid.textContent=error?.message||"โหลดคลังสติกเกอร์ไม่สำเร็จ"}
      finally{loading=false}
    });
    cancel.addEventListener("click",clear);
    wrap.append(toggle,picker);return wrap;
  }
  function parse(body){
    const m=String(body||"").trim().match(/^\[\[APES_STICKER:(apes-free-(?:001-(?:0[1-9]|1[0-3])|002-(?:0[1-9]|1[0-6])|003-(?:0[1-9]|1[0-6]))|[0-9a-f-]{36})\]\]$/i);
    if(!m)return null;
    const local=STICKERS.find(x=>x.value===m[1]);return local||{value:m[1],label:"สติกเกอร์",kind:"market"};
  }
  function get(value){return STICKERS.find(x=>x.value===value)||null}
  function render(sticker){
    if(!sticker)return null;
    const item=get(sticker.value)||sticker,view=make("div","community-comment-sticker apes-official-comment-sticker");
    const art=make("span","community-comment-sticker-art"),img=make("img");
    img.alt=item.label||"สติกเกอร์ APES";img.loading="lazy";img.decoding="async";
    art.style.cssText="display:block;width:min(210px,58vw);max-width:100%";
    img.style.cssText="display:block;width:100%;height:auto;max-width:100%;max-height:none;object-fit:contain";
    art.append(img);view.append(art,make("small","",item.label||"สติกเกอร์ APES"));
    if(item.kind==="official"||get(item.value))stickerImage(item).then(src=>{if(img.isConnected)img.src=src}).catch(error=>console.warn("Sticker render failed:",error));
    else (async()=>{
      const client=window.apesSupabaseClient;if(!client)return;
      const {data:entry,error}=await client.from("sticker_pack_items").select("preview_path,sticker_name,pack_id").eq("id",item.value).maybeSingle();
      if(error||!entry?.preview_path)return;
      const {data:pack}=await client.from("sticker_packs").select("title,status").eq("id",entry.pack_id).maybeSingle();
      if(!pack||pack.status!=="approved")return;
      const {data:url}=await client.storage.from("apes-sticker-previews").createSignedUrl(entry.preview_path,3600);
      if(url?.signedUrl&&img.isConnected){img.src=url.signedUrl;img.alt=entry.sticker_name||pack.title}
    })();
    return view;
  }
  window.apesStickers=Object.freeze({
    createPicker,parse,get,render,image:stickerImage,
    list:()=>STICKERS.map(x=>({...x})),
    stickerBody:item=>"[[APES_STICKER:"+item.value+"]]"
  });
  window.addEventListener("pagehide",()=>{
    for(const url of atlasObjectUrls)URL.revokeObjectURL(url);
    atlasObjectUrls.clear();
  },{once:true});
})();