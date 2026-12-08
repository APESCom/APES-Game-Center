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
      <div class="neo-welcome"><b>สวัสดีครับ! ผมมาโมะหนุมาน ผู้ช่วย Neo 🙏</b><span>ถามเรื่อง APES เกม เทคโนโลยี หรือความรู้ทั่วไปได้เลยครับ</span></div>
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
  async function mountRobot(canvas,mini=false){
    try{
      const THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
      const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
      const W=mini?66:224,H=mini?66:252;renderer.setSize(W,H,false);
      renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0x000000,0);
      const scene=new THREE.Scene();
      const camera=new THREE.PerspectiveCamera(mini?36:30,W/H,.1,100);
      camera.position.set(0,1.72,mini?8.3:7.6);camera.lookAt(0,1.7,0);
      scene.add(new THREE.HemisphereLight(0xfff2df,0x50333b,2.1));
      const key=new THREE.DirectionalLight(0xffedcf,3.1);key.position.set(3,5,5);scene.add(key);
      const fill=new THREE.DirectionalLight(0xffa0a8,1.15);fill.position.set(-4,2,3);scene.add(fill);
      const rim=new THREE.PointLight(0xffc84f,4,12);rim.position.set(1,4,-3);scene.add(rim);
      const ivory=new THREE.MeshStandardMaterial({color:0xfffaf2,roughness:.76});
      const pink=new THREE.MeshStandardMaterial({color:0xf39aa9,roughness:.65});
      const blush=new THREE.MeshStandardMaterial({color:0xffa6ad,roughness:.7});
      const redEye=new THREE.MeshStandardMaterial({color:0xb51d32,roughness:.3});
      const black=new THREE.MeshStandardMaterial({color:0x24161b,roughness:.25});
      const white=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.25});
      const red=new THREE.MeshStandardMaterial({color:0xa91428,roughness:.45,metalness:.12});
      const blue=new THREE.MeshStandardMaterial({color:0x64b8df,roughness:.48,metalness:.08});
      const gold=new THREE.MeshStandardMaterial({color:0xe8ad35,metalness:.75,roughness:.24});
      const goldHi=new THREE.MeshStandardMaterial({color:0xffdf80,metalness:.72,roughness:.2});
      const ruby=new THREE.MeshStandardMaterial({color:0xc51c3d,metalness:.35,roughness:.2});
      const teal=new THREE.MeshStandardMaterial({color:0x16a7a0,metalness:.3,roughness:.22});
      const root3d=new THREE.Group();scene.add(root3d);
      function ell(parent,mat,pos,scale,seg=32){const o=new THREE.Mesh(new THREE.SphereGeometry(1,seg,24),mat);o.position.set(...pos);o.scale.set(...scale);parent.add(o);return o}
      function bar(parent,mat,a,b,r){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A);const o=new THREE.Mesh(new THREE.CylinderGeometry(r*.82,r,d.length(),16),mat);o.position.copy(A.add(B).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(o);return o}
      function ring(parent,mat,pos,R,r){const o=new THREE.Mesh(new THREE.TorusGeometry(R,r,10,48),mat);o.position.set(...pos);parent.add(o);return o}
      function gem(parent,pos,mat=ruby){ell(parent,mat,pos,[.045,.06,.025],20);ell(parent,goldHi,[pos[0],pos[1]+.045,pos[2]+.012],[.022,.012,.012],12)}
      // Momo-inspired chibi albino monkey: one oversized heart-like face, huge ears and tiny body.
      const body=new THREE.Group();root3d.add(body);
      ell(body,ivory,[0,1.25,0],[.37,.43,.3]);
      // Thai-inspired red and blue costume
      ell(body,red,[0,1.34,.13],[.39,.39,.27]);
      ell(body,blue,[0,1.48,.15],[.42,.28,.27]);
      // front red ceremonial panel
      ell(body,red,[0,1.31,.365],[.22,.32,.045]);
      bar(body,goldHi,[-.18,1.56,.37],[.18,1.12,.37],.018);
      // Large soft white head and cheek silhouette
      ell(body,ivory,[0,2.12,.04],[.57,.59,.43],40);
      ell(body,ivory,[-.31,1.99,.16],[.29,.3,.27]);
      ell(body,ivory,[.31,1.99,.16],[.29,.3,.27]);
      // ears - oversized, pink inner ear
      ell(body,ivory,[-.66,2.2,0],[.23,.29,.15]);
      ell(body,ivory,[.66,2.2,0],[.23,.29,.15]);
      ell(body,pink,[-.68,2.2,.125],[.145,.2,.055]);
      ell(body,pink,[.68,2.2,.125],[.145,.2,.055]);
      // pink cheeks, gentle smile and small nose
      ell(body,blush,[-.34,1.96,.405],[.15,.095,.035]);
      ell(body,blush,[.34,1.96,.405],[.15,.095,.035]);
      ell(body,pink,[0,2.015,.455],[.09,.06,.035]);
      // red eyes with bright glints
      const eyes=[];
      for(const s of [-1,1]){
        const eye=new THREE.Group();eye.position.set(s*.205,2.2,.405);body.add(eye);
        ell(eye,white,[0,0,0],[.105,.135,.055],24);
        ell(eye,redEye,[0,-.005,.047],[.061,.09,.025],24);
        ell(eye,black,[0,-.008,.067],[.027,.052,.014],20);
        ell(eye,white,[-.018,.03,.083],[.018,.022,.01],12);
        eyes.push(eye);
      }
      // tiny curved smile
      const smileCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.11,1.91,.47),new THREE.Vector3(0,1.875,.49),new THREE.Vector3(.11,1.91,.47)]);
      body.add(new THREE.Mesh(new THREE.TubeGeometry(smileCurve,20,.012,8,false),black));
      // Elaborate Thai chada crown, scaled to Momo's round head
      ell(body,gold,[0,2.61,.02],[.42,.13,.31]);
      const crownBase=new THREE.Mesh(new THREE.CylinderGeometry(.36,.44,.15,16),gold);crownBase.position.set(0,2.68,.02);body.add(crownBase);
      const c1=new THREE.Mesh(new THREE.ConeGeometry(.34,.42,14),goldHi);c1.position.set(0,2.94,.02);body.add(c1);
      const c2=new THREE.Mesh(new THREE.ConeGeometry(.22,.37,12),gold);c2.position.set(0,3.22,.02);body.add(c2);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(.09,.3,10),goldHi);tip.position.set(0,3.53,.02);body.add(tip);
      ring(body,goldHi,[0,2.72,.02],.37,.027);
      for(let i=0;i<9;i++){const a=i*Math.PI*2/9;gem(body,[Math.cos(a)*.34,2.72+Math.sin(a)*.04,.28],i%2?teal:ruby)}
      gem(body,[0,2.93,.36],ruby);
      // Shoulder ornaments, necklace and gold chest decorations
      for(const s of [-1,1]){
        ell(body,gold,[s*.36,1.59,.16],[.17,.17,.16]);
        ell(body,goldHi,[s*.38,1.66,.25],[.12,.045,.045]);
      }
      ring(body,gold,[0,1.69,.25],.22,.025);
      gem(body,[0,1.55,.43],teal);
      for(let i=0;i<5;i++)gem(body,[-.16+i*.08,1.24,.42],i%2?teal:ruby);
      // waist sash and ornate apron panel
      ring(body,gold,[0,1.02,.02],.34,.045);
      ell(body,red,[0,.91,.08],[.35,.28,.25]);
      const apron=new THREE.Mesh(new THREE.ConeGeometry(.31,.48,10),red);apron.position.set(0,.78,.22);apron.rotation.x=Math.PI;body.add(apron);
      for(let i=-2;i<=2;i++)bar(body,goldHi,[i*.09,.99,.39],[i*.07,.55,.37],.009);
      // Animated pivoted arms: small waving greeting gesture
      const arms=[];
      for(const s of [-1,1]){
        const pivot=new THREE.Group();pivot.position.set(s*.36,1.57,.03);body.add(pivot);
        ell(pivot,ivory,[0,-.12,0],[.13,.19,.13]);
        bar(pivot,ivory,[0,-.12,0],[s*.08,-.42,.04],.085);
        ell(pivot,ivory,[s*.08,-.44,.05],[.105,.11,.1]);
        bar(pivot,ivory,[s*.08,-.44,.05],[s*.12,-.64,.1],.065);
        ell(pivot,ivory,[s*.12,-.69,.12],[.105,.105,.09]);
        ring(pivot,gold,[s*.08,-.48,.05],.085,.018);
        ring(pivot,goldHi,[0,-.2,0],.13,.02);
        arms.push({pivot,side:s});
      }
      // Short legs and oversized cute feet
      for(const s of [-1,1]){
        bar(body,ivory,[s*.17,.79,0],[s*.2,.42,.02],.095);
        ell(body,ivory,[s*.2,.35,.03],[.105,.12,.11]);
        ell(body,ivory,[s*.21,.22,.13],[.16,.105,.22]);
        ring(body,gold,[s*.2,.42,.02],.08,.016);
      }
      // Long curled white monkey tail, animated as a swaying curve
      const tailPivot=new THREE.Group();tailPivot.position.set(.22,.99,-.16);body.add(tailPivot);
      const tailPath=new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(.28,-.12,-.04),new THREE.Vector3(.52,.12,-.06),new THREE.Vector3(.5,.48,-.06),new THREE.Vector3(.28,.57,-.04)]);
      tailPivot.add(new THREE.Mesh(new THREE.TubeGeometry(tailPath,36,.065,12,false),ivory));
      ell(tailPivot,ivory,[.28,.57,-.04],[.075,.075,.075]);
      let t=0,last=0;
      function frame(now){
        if(!document.documentElement.contains(canvas)){renderer.dispose();return}
        requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000||.016);last=now;t+=dt;
        body.position.y=Math.sin(t*2.3)*.035;
        body.rotation.y=Math.sin(t*.8)*.09;
        body.rotation.z=Math.sin(t*1.5)*.018;
        arms.forEach(({pivot,side})=>{pivot.rotation.z=(side===1?-.18:.12)+Math.sin(t*2.6+(side===1?0:1.5))*.16});
        tailPivot.rotation.x=Math.sin(t*2.1)*.22;tailPivot.rotation.z=Math.sin(t*1.7)*.2;
        const blink=(Math.sin(t*1.35)+1)/2;
        if(blink>.985){eyes.forEach(e=>e.scale.y=.12)}else{eyes.forEach(e=>e.scale.y=1)}
        renderer.render(scene,camera);
      }
      requestAnimationFrame(frame);
    }catch(e){canvas.classList.add('neo-fallback');console.error('Neo Momo Hanuman 3D:',e)}
  }
  mountRobot($('.neo-avatar'));mountRobot($('.neo-mini-avatar'),true);
})();
