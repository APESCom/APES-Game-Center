/* APES Neo AI Assistant — animated 2D Hanuman avatar */
(() => {
  if (window.__APES_NEO_LOADED__) return;
  window.__APES_NEO_LOADED__ = true;
  const root = document.createElement('div');
  root.id = 'apes-neo-root';
  root.innerHTML = `
    <button class="neo-launcher" type="button" aria-label="เปิดผู้ช่วย Neo">
      <span class="neo-orbit"></span><img class="neo-avatar" src="assets/neo-momo.webp" alt="มาโมะหนุมาน ผู้ช่วย Neo">
      <span class="neo-online-dot"></span><span class="neo-launch-label">NEO AI</span>
    </button>
    <section class="neo-panel" aria-label="แชตกับ Neo" hidden>
      <header class="neo-head">
        <div class="neo-head-avatar"><img class="neo-mini-avatar" src="assets/neo-momo.webp" alt=""></div>
        <div class="neo-head-copy"><strong>NEO AI</strong><small><i></i> ผู้ช่วย APES พร้อมให้บริการ</small></div>
        <button class="neo-close" type="button" aria-label="ปิด">×</button>
      </header>
      <div class="neo-welcome"><b>สวัสดีครับ! ผมชื่อนีโอ APES ผู้ช่วยอัจฉริยะประจำ APES 🙏</b><span>ถามเรื่อง APES เกม เทคโนโลยี หรือความรู้ทั่วไปได้เลยครับ</span></div>
      <div class="neo-messages" aria-live="polite"><div class="neo-msg neo-bot">ยินดีต้อนรับครับ มีอะไรให้ผมช่วยไหม?</div></div>
      <div class="neo-suggestions"><button type="button">วิธีเล่นเกมใน APES</button><button type="button">วิธีเติม Gold</button></div>
      <form class="neo-form"><textarea rows="1" maxlength="1200" placeholder="พิมพ์คำถามถึง Neo..." aria-label="ข้อความถึง Neo"></textarea><button type="submit" aria-label="ส่งข้อความ">➤</button></form>
      <div class="neo-foot">คำตอบ AI อาจคลาดเคลื่อน • อย่าส่งรหัสผ่านหรือข้อมูลการเงิน</div>
    </section>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const panel = $('.neo-panel'), launcher = $('.neo-launcher'), messages = $('.neo-messages'), input = $('.neo-form textarea');
  root.querySelectorAll('.neo-avatar,.neo-mini-avatar').forEach(img=>img.addEventListener('error',()=>{img.style.display='none';const fallback=document.createElement('span');fallback.className='neo-avatar-fallback';fallback.textContent='🐒';img.parentNode.appendChild(fallback);},{once:true}));
  const positionKey='apes-neo-position-v1';
  let dragStart=null, dragged=false;
  try {
    const saved=JSON.parse(localStorage.getItem(positionKey)||'null');
    if(saved&&Number.isFinite(saved.x)&&Number.isFinite(saved.y)){
      root.style.left=Math.max(0,Math.min(innerWidth-80,saved.x))+'px';
      root.style.top=Math.max(0,Math.min(innerHeight-90,saved.y))+'px';
      root.style.right='auto'; root.style.bottom='auto';
    }
  } catch {}
  launcher.addEventListener('pointerdown',e=>{
    if(e.button!==undefined&&e.button!==0)return;
    dragged=false;
    dragStart={x:e.clientX,y:e.clientY,left:root.getBoundingClientRect().left,top:root.getBoundingClientRect().top,pointerId:e.pointerId};
    launcher.setPointerCapture?.(e.pointerId);
  });
  launcher.addEventListener('pointermove',e=>{
    if(!dragStart||e.pointerId!==dragStart.pointerId)return;
    const dx=e.clientX-dragStart.x,dy=e.clientY-dragStart.y;
    if(!dragged&&Math.hypot(dx,dy)<7)return;
    dragged=true;
    const maxX=Math.max(0,innerWidth-root.offsetWidth),maxY=Math.max(0,innerHeight-root.offsetHeight);
    const x=Math.max(0,Math.min(maxX,dragStart.left+dx));
    const y=Math.max(0,Math.min(maxY,dragStart.top+dy));
    root.style.left=x+'px';root.style.top=y+'px';root.style.right='auto';root.style.bottom='auto';
  });
  const finishDrag=e=>{
    if(!dragStart)return;
    if(dragged){
      const r=root.getBoundingClientRect();
      try{localStorage.setItem(positionKey,JSON.stringify({x:r.left,y:r.top}));}catch{}
      e.preventDefault();
      setTimeout(()=>{dragged=false;},80);
    }
    dragStart=null;
  };
  launcher.addEventListener('pointerup',finishDrag);
  launcher.addEventListener('pointercancel',finishDrag);
  launcher.addEventListener('click',e=>{
    if(dragged){e.preventDefault();e.stopImmediatePropagation();dragged=false;return;}
    panel.hidden = !panel.hidden; launcher.classList.toggle('neo-active',!panel.hidden); if(!panel.hidden) input.focus();
  });
  $('.neo-close').addEventListener('click',()=>{panel.hidden=true;launcher.classList.remove('neo-active')});
  function addMessage(text, who) { const el=document.createElement('div');el.className='neo-msg '+(who==='user'?'neo-user':'neo-bot');el.textContent=text;messages.appendChild(el);messages.scrollTop=messages.scrollHeight;return el; }
  let neoSending=false;
  async function send(text) {
    text=(text||'').trim(); if(!text||neoSending) return;
    neoSending=true;
    const userMessage=addMessage(text,'user');
    input.value=''; input.style.height='auto';
    const wait=addMessage('Neo กำลังคิดคำตอบ…','bot');wait.classList.add('neo-thinking');
    const history=Array.from(messages.querySelectorAll('.neo-msg'))
      .filter(x=>x!==wait&&x!==userMessage)
      .slice(-12)
      .map(x=>({role:x.classList.contains('neo-user')?'user':'assistant',content:x.textContent}));
    const submitButton=$('.neo-form button');
    submitButton.disabled=true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),30000);
    try {
      const res=await fetch('https://kjnhcsyknsmaxvhylzup.supabase.co/functions/v1/apes-neo',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({message:text,history,page:location.pathname}),
        signal:controller.signal
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.detail||data.error||'เชื่อมต่อสมอง AI ไม่สำเร็จ');
      wait.textContent=data.reply||'ขออภัยครับ ผมยังไม่มีคำตอบในตอนนี้';
    } catch(err) {
      wait.textContent=err.name==='AbortError'
        ?'Neo ใช้เวลาตอบนานเกินไป กรุณาลองส่งอีกครั้งครับ'
        :err.message==='neo_ai_not_configured'
          ?'ระบบสมอง AI ยังไม่ได้ตั้งค่า API Key กรุณาแจ้งผู้ดูแล APES'
          :(err.message||'ระบบขัดข้อง กรุณาลองใหม่');
    } finally {
      clearTimeout(timeout);
      wait.classList.remove('neo-thinking');
      submitButton.disabled=false;
      neoSending=false;
      messages.scrollTop=messages.scrollHeight;
    }
  }
  $('.neo-form').addEventListener('submit',e=>{e.preventDefault();send(input.value)});
  input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,100)+'px'});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('.neo-form').requestSubmit()}});
  $('.neo-suggestions').addEventListener('click',e=>{if(e.target.tagName==='BUTTON')send(e.target.textContent)});
})();
