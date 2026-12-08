/* APES Neo AI Assistant — floating 3D helper */
(() => {
  if (window.__APES_NEO_LOADED__) return;
  window.__APES_NEO_LOADED__ = true;
  const root = document.createElement('div');
  root.id = 'apes-neo-root';
  root.innerHTML = `
    <button class="neo-launcher" type="button" aria-label="เปิดผู้ช่วย Neo">
      <span class="neo-orbit"></span><canvas class="neo-avatar" aria-hidden="true"></canvas>
      <span class="neo-online-dot"></span><span class="neo-launch-label">NEO AI</span>
    </button>
    <section class="neo-panel" aria-label="แชตกับ Neo" hidden>
      <header class="neo-head">
        <div class="neo-head-avatar"><canvas class="neo-mini-avatar"></canvas></div>
        <div class="neo-head-copy"><strong>NEO AI</strong><small><i></i> ผู้ช่วย APES พร้อมให้บริการ</small></div>
        <button class="neo-close" type="button" aria-label="ปิด">×</button>
      </header>
      <div class="neo-welcome"><b>สวัสดีครับ! ผม Neo 🤖</b><span>ถามเรื่อง APES เกม เทคโนโลยี หรือความรู้ทั่วไปได้เลย</span></div>
      <div class="neo-messages" aria-live="polite"><div class="neo-msg neo-bot">ยินดีต้อนรับครับ มีอะไรให้ผมช่วยไหม?</div></div>
      <div class="neo-suggestions"><button type="button">วิธีเล่นเกมใน APES</button><button type="button">วิธีเติม Gold</button></div>
      <form class="neo-form"><textarea rows="1" maxlength="1200" placeholder="พิมพ์คำถามถึง Neo..." aria-label="ข้อความถึง Neo"></textarea><button type="submit" aria-label="ส่งข้อความ">➤</button></form>
      <div class="neo-foot">คำตอบ AI อาจคลาดเคลื่อน • อย่าส่งรหัสผ่านหรือข้อมูลการเงิน</div>
    </section>`;
  document.body.appendChild(root);
  const $ = s => root.querySelector(s);
  const panel = $('.neo-panel'), launcher = $('.neo-launcher'), messages = $('.neo-messages'), input = $('.neo-form textarea');
  launcher.addEventListener('click', () => { panel.hidden = !panel.hidden; launcher.classList.toggle('neo-active',!panel.hidden); if(!panel.hidden) input.focus(); });
  $('.neo-close').addEventListener('click',()=>{panel.hidden=true;launcher.classList.remove('neo-active')});
  function addMessage(text, who) { const el=document.createElement('div');el.className='neo-msg '+(who==='user'?'neo-user':'neo-bot');el.textContent=text;messages.appendChild(el);messages.scrollTop=messages.scrollHeight;return el; }
  async function send(text) {
    text=(text||'').trim(); if(!text) return;
    addMessage(text,'user'); input.value=''; input.style.height='auto';
    const wait=addMessage('Neo กำลังคิดคำตอบ…','bot');wait.classList.add('neo-thinking');
    const history=Array.from(messages.querySelectorAll('.neo-msg')).filter(x=>x!==wait).slice(-12).map(x=>({role:x.classList.contains('neo-user')?'user':'assistant',content:x.textContent}));
    try {
      const res=await fetch('https://kjnhcsyknsmaxvhylzup.supabase.co/functions/v1/apes-neo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,history,page:location.pathname})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.error||'เชื่อมต่อสมอง AI ไม่สำเร็จ');
      wait.textContent=data.reply||'ขออภัยครับ ผมยังไม่มีคำตอบในตอนนี้';wait.classList.remove('neo-thinking');
    } catch(err) {
      wait.textContent=err.message==='neo_ai_not_configured'?'ระบบสมอง AI ยังไม่ได้ตั้งค่า API Key กรุณาแจ้งผู้ดูแล APES':(err.message||'ระบบขัดข้อง กรุณาลองใหม่');
      wait.classList.remove('neo-thinking');
    }
    messages.scrollTop=messages.scrollHeight;
  }
  $('.neo-form').addEventListener('submit',e=>{e.preventDefault();send(input.value)});
  input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(input.scrollHeight,100)+'px'});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('.neo-form').requestSubmit()}});
  $('.neo-suggestions').addEventListener('click',e=>{if(e.target.tagName==='BUTTON')send(e.target.textContent)});
  async function mountRobot(canvas,mini=false){
    try {
      const THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
      const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));const renderWidth=mini?66:224,renderHeight=mini?66:252;renderer.setSize(renderWidth,renderHeight,false);
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0x000000,0);
      const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(32,renderWidth/renderHeight,.1,100);camera.position.set(0,1.55,6.5);
      scene.add(new THREE.HemisphereLight(0xc8efff,0x243248,2));
      const key=new THREE.DirectionalLight(0xffffff,3);key.position.set(3,5,5);scene.add(key);
      const rim=new THREE.PointLight(0x39d9ff,7,10);rim.position.set(-3,2,2);scene.add(rim);
      const robot=new THREE.Group();scene.add(robot);
      const ceramic=new THREE.MeshStandardMaterial({color:0xdce7ef,metalness:.82,roughness:.23});
      const dark=new THREE.MeshStandardMaterial({color:0x25384b,metalness:.9,roughness:.27});
      const glow=new THREE.MeshStandardMaterial({color:0x28d8ff,emissive:0x087da8,emissiveIntensity:2.5,metalness:.35,roughness:.2});
      const joint=new THREE.MeshStandardMaterial({color:0x71899b,metalness:.9,roughness:.2});
      function sphere(parent,mat,pos,scale){const m=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),mat);m.position.set(...pos);m.scale.set(...scale);parent.add(m);return m}
      function box(parent,mat,pos,scale,r=.08){const g=new THREE.Group();g.position.set(...pos);const m=new THREE.Mesh(new THREE.BoxGeometry(...scale),mat);m.geometry=m.geometry;g.add(m);parent.add(g);return g}
      // compact humanoid, original design language
      sphere(robot,dark,[0,1.34,0],[.39,.43,.29]);
      sphere(robot,ceramic,[0,1.42,.035],[.35,.37,.29]);
      const face=sphere(robot,dark,[0,1.48,.285],[.29,.205,.045]);
      sphere(robot,glow,[-.12,1.5,.327],[.064,.075,.025]);sphere(robot,glow,[.12,1.5,.327],[.064,.075,.025]);
      const mouth=box(robot,glow,[0,1.34,.33],[.12,.018,.018]);
      sphere(robot,joint,[0,1.84,0],[.12,.13,.12]);
      const head=new THREE.Group();head.position.set(0,2.08,0);robot.add(head);
      sphere(head,ceramic,[0,0,0],[.38,.39,.32]);
      sphere(head,dark,[0,-.035,.26],[.31,.22,.09]);
      sphere(head,glow,[-.13,-.015,.337],[.075,.09,.025]);sphere(head,glow,[.13,-.015,.337],[.075,.09,.025]);
      sphere(head,ceramic,[-.39,.02,0],[.09,.17,.1]);sphere(head,ceramic,[.39,.02,0],[.09,.17,.1]);
      sphere(head,glow,[-.4,.02,.07],[.035,.08,.025]);sphere(head,glow,[.4,.02,.07],[.035,.08,.025]);
      // chest reactor
      sphere(robot,dark,[0,1.03,.24],[.19,.22,.08]);sphere(robot,glow,[0,1.05,.315],[.095,.095,.025]);
      const armL=new THREE.Group();armL.position.set(-.43,1.35,0);robot.add(armL);
      const armR=new THREE.Group();armR.position.set(.43,1.35,0);robot.add(armR);
      for(const [arm,sign] of [[armL,-1],[armR,1]]){sphere(arm,joint,[0,-.19,0],[.12,.13,.12]);sphere(arm,ceramic,[0,-.39,0],[.105,.24,.11]);sphere(arm,joint,[0,-.63,.02],[.12,.12,.12]);sphere(arm,ceramic,[0,-.75,.04],[.12,.12,.1]);}
      box(robot,dark,[0,.66,0],[.42,.16,.28]);sphere(robot,ceramic,[-.13,.48,0],[.12,.22,.13]);sphere(robot,ceramic,[.13,.48,0],[.12,.22,.13]);
      sphere(robot,dark,[-.13,.19,.02],[.16,.09,.17]);sphere(robot,dark,[.13,.19,.02],[.16,.09,.17]);
      sphere(robot,ceramic,[-.13,.1,.02],[.13,.1,.15]);sphere(robot,ceramic,[.13,.1,.02],[.13,.1,.15]);
      let t=0;function frame(){if(!document.documentElement.contains(canvas))return;requestAnimationFrame(frame);t+=.016;robot.position.y=Math.sin(t*1.7)*.035;robot.rotation.y=Math.sin(t*.7)*.14;head.rotation.y=Math.sin(t*1.1)*.12;head.rotation.x=Math.sin(t*.8)*.035;armL.rotation.z=Math.sin(t*1.6)*.08-.08;armR.rotation.z=Math.sin(t*1.6)*.08+.08;renderer.render(scene,camera)}frame();
    } catch(e) { canvas.classList.add('neo-fallback'); }
  }
  mountRobot($('.neo-avatar'));mountRobot($('.neo-mini-avatar'),true);
})();
