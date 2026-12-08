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
      <div class="neo-welcome"><b>สวัสดีครับ! ผมหนุมาน ผู้ช่วย Neo 🙏</b><span>ถามเรื่อง APES เกม เทคโนโลยี หรือความรู้ทั่วไปได้เลยครับ</span></div>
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
      const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
      const renderWidth=mini?66:224,renderHeight=mini?66:252;
      renderer.setSize(renderWidth,renderHeight,false);
      renderer.outputColorSpace=THREE.SRGBColorSpace;
      renderer.setClearColor(0x000000,0);
      const scene=new THREE.Scene();
      const camera=new THREE.PerspectiveCamera(mini?35:29,renderWidth/renderHeight,.1,100);
      camera.position.set(0,1.65,mini?8.5:7.8);
      camera.lookAt(0,1.62,0);
      scene.add(new THREE.HemisphereLight(0xfff2d5,0x49302b,2.2));
      const key=new THREE.DirectionalLight(0xffedc5,3.4);key.position.set(3,5,5);scene.add(key);
      const fill=new THREE.DirectionalLight(0xff6b50,1.4);fill.position.set(-4,2,3);scene.add(fill);
      const rim=new THREE.PointLight(0xffc34d,5,12);rim.position.set(1,4,-3);scene.add(rim);

      const hanuman=new THREE.Group();scene.add(hanuman);
      const ivory=new THREE.MeshStandardMaterial({color:0xf5eee0,roughness:.72});
      const faceMat=new THREE.MeshStandardMaterial({color:0xf0d9bd,roughness:.78});
      const muzzleMat=new THREE.MeshStandardMaterial({color:0xd9b18e,roughness:.82});
      const red=new THREE.MeshStandardMaterial({color:0xa91624,roughness:.48,metalness:.12});
      const deepRed=new THREE.MeshStandardMaterial({color:0x650d1c,roughness:.42,metalness:.18});
      const gold=new THREE.MeshStandardMaterial({color:0xe8ad32,metalness:.78,roughness:.24});
      const brightGold=new THREE.MeshStandardMaterial({color:0xffdf79,metalness:.72,roughness:.2});
      const darkGold=new THREE.MeshStandardMaterial({color:0x98601c,metalness:.7,roughness:.3});
      const black=new THREE.MeshStandardMaterial({color:0x211719,roughness:.35});
      const whiteEye=new THREE.MeshStandardMaterial({color:0xfff8e9,roughness:.3});
      const gem=new THREE.MeshStandardMaterial({color:0x13a9a0,metalness:.35,roughness:.2,emissive:0x063c38,emissiveIntensity:.25});
      const ruby=new THREE.MeshStandardMaterial({color:0xc71935,metalness:.35,roughness:.2,emissive:0x38000a,emissiveIntensity:.3});
      function ball(parent,mat,pos,scale,seg=24){const m=new THREE.Mesh(new THREE.SphereGeometry(1,seg,18),mat);m.position.set(...pos);m.scale.set(...scale);parent.add(m);return m}
      function rod(parent,mat,a,b,r1,r2=r1){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A);const m=new THREE.Mesh(new THREE.CylinderGeometry(r2,r1,d.length(),16),mat);m.position.copy(A.add(B).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(m);return m}
      function torus(parent,mat,pos,major,minor,rot=[Math.PI/2,0,0]){const m=new THREE.Mesh(new THREE.TorusGeometry(major,minor,10,48),mat);m.position.set(...pos);m.rotation.set(...rot);parent.add(m);return m}
      function jewel(parent,pos,scale,mat=ruby){ball(parent,mat,pos,scale,16);ball(parent,brightGold,[pos[0],pos[1]+scale[1]*.8,pos[2]],[scale[0]*.55,scale[1]*.22,scale[2]*.55],12)}
      // One single monkey head and a compact, heroic full-body silhouette.
      ball(hanuman,ivory,[0,1.43,0],[.34,.49,.25]);
      // red Thai royal tunic and chest ornaments
      ball(hanuman,red,[0,1.46,.13],[.34,.37,.23]);
      ball(hanuman,ivory,[0,1.79,.02],[.37,.34,.31]);
      // face, cheek pads and muzzle
      ball(hanuman,faceMat,[0,2.03,.12],[.31,.34,.27]);
      ball(hanuman,faceMat,[-.29,2.02,.1],[.13,.17,.12]);
      ball(hanuman,faceMat,[.29,2.02,.1],[.13,.17,.12]);
      ball(hanuman,muzzleMat,[0,1.91,.345],[.205,.145,.105]);
      ball(hanuman,black,[0,2.005,.443],[.055,.038,.025]);
      ball(hanuman,whiteEye,[-.125,2.13,.355],[.075,.09,.035]);
      ball(hanuman,whiteEye,[.125,2.13,.355],[.075,.09,.035]);
      ball(hanuman,black,[-.112,2.13,.386],[.031,.052,.018]);
      ball(hanuman,black,[.112,2.13,.386],[.031,.052,.018]);
      // expressive brows and smile
      rod(hanuman,darkGold,[-.2,2.245,.34],[-.055,2.27,.36],.018,.024);
      rod(hanuman,darkGold,[.055,2.27,.36],[.2,2.245,.34],.024,.018);
      torus(hanuman,deepRed,[0,1.84,.422],.075,.009,[0,0,0]);
      // round ears with inner warm pink
      ball(hanuman,ivory,[-.39,2.05,.015],[.13,.16,.075]);
      ball(hanuman,ivory,[.39,2.05,.015],[.13,.16,.075]);
      ball(hanuman,ruby,[-.405,2.05,.078],[.065,.09,.018]);
      ball(hanuman,ruby,[.405,2.05,.078],[.065,.09,.018]);
      // ornate tiered Thai chada crown
      ball(hanuman,gold,[0,2.36,.02],[.29,.11,.24]);
      const crownBase=new THREE.Mesh(new THREE.CylinderGeometry(.25,.32,.12,12),gold);crownBase.position.set(0,2.43,.02);hanuman.add(crownBase);
      const crown1=new THREE.Mesh(new THREE.ConeGeometry(.245,.43,12),brightGold);crown1.position.set(0,2.69,.02);hanuman.add(crown1);
      const crown2=new THREE.Mesh(new THREE.ConeGeometry(.15,.38,10),gold);crown2.position.set(0,2.98,.02);hanuman.add(crown2);
      const crownTip=new THREE.Mesh(new THREE.ConeGeometry(.075,.34,8),brightGold);crownTip.position.set(0,3.31,.02);hanuman.add(crownTip);
      torus(hanuman,brightGold,[0,2.48,.02],.255,.025);
      for(let i=0;i<8;i++){const a=i*Math.PI/4; jewel(hanuman,[Math.sin(a)*.24,2.47+Math.cos(a)*.035,.205], [.035,.045,.025],i%2?gem:ruby)}
      jewel(hanuman,[0,2.64,.245],[.055,.075,.025],ruby);
      // layered shoulder epaulettes and chest sash
      ball(hanuman,gold,[-.31,1.72,.08],[.16,.18,.17]);
      ball(hanuman,gold,[.31,1.72,.08],[.16,.18,.17]);
      for(let s of [-1,1]){
        for(let i=0;i<3;i++) ball(hanuman,brightGold,[s*(.31+i*.025),1.79-i*.09,.19],[.075,.025,.045],16);
      }
      rod(hanuman,brightGold,[-.22,1.77,.31],[.2,1.34,.32],.035,.035);
      jewel(hanuman,[0,1.52,.365],[.075,.095,.035],gem);
      // belt and ornate front waist plate
      torus(hanuman,gold,[0,1.13,.04],.29,.055);
      ball(hanuman,brightGold,[0,1.12,.28],[.16,.15,.055]);
      jewel(hanuman,[0,1.12,.34],[.055,.07,.025],ruby);
      // red and gold traditional lower garment
      ball(hanuman,deepRed,[0,.88,0],[.34,.28,.25]);
      const frontCloth= new THREE.Mesh(new THREE.ConeGeometry(.33,.52,8),red);frontCloth.position.set(0,.72,.04);frontCloth.rotation.x=Math.PI;hanuman.add(frontCloth);
      for(let i=-2;i<=2;i++) rod(hanuman,brightGold,[i*.105,1.02,.24],[i*.075,.53,.23],.012,.008);
      // arms, bracelets and palms; one arm raised in a welcoming gesture
      for(const side of [-1,1]){
        const shoulder=[side*.38,1.73,0],elbow=side===1?[.58,1.95,.03]:[-.57,1.42,.04],wrist=side===1?[.66,2.2,.06]:[-.66,1.18,.08],hand=side===1?[.68,2.32,.09]:[-.68,1.08,.1];
        ball(hanuman,ivory,shoulder,[.14,.16,.14]);
        rod(hanuman,ivory,shoulder,elbow,.105,.085);
        ball(hanuman,ivory,elbow,[.09,.095,.09]);
        rod(hanuman,ivory,elbow,wrist,.078,.065);
        ball(hanuman,ivory,hand,[.095,.105,.07]);
        torus(hanuman,gold,[wrist[0],wrist[1],wrist[2]],.085,.022,[Math.PI/2,0,0]);
        torus(hanuman,brightGold,[shoulder[0],shoulder[1]-.03,.02],.13,.025,[Math.PI/2,0,0]);
        for(let k=0;k<3;k++) rod(hanuman,ivory,[hand[0]+side*(k-1)*.035,hand[1]-.035,.12],[hand[0]+side*(k-1)*.05,hand[1]-.12,.12],.018,.012);
      }
      // sturdy legs and golden anklets
      for(const side of [-1,1]){
        const hip=[side*.17,.79,0],knee=[side*.19,.39,.02],ankle=[side*.2,.16,.04];
        rod(hanuman,ivory,hip,knee,.12,.095);ball(hanuman,ivory,knee,[.105,.11,.1]);
        rod(hanuman,ivory,knee,ankle,.085,.07);
        ball(hanuman,ivory,[side*.2,.105,.13],[.12,.09,.19]);
        torus(hanuman,gold,[side*.2,.2,.04],.078,.018);
      }
      // long curved monkey tail, clearly visible behind the body
      const tailCurve=new THREE.CatmullRomCurve3([
        new THREE.Vector3(.22,.93,-.12),new THREE.Vector3(.53,.78,-.2),
        new THREE.Vector3(.72,1.02,-.24),new THREE.Vector3(.73,1.42,-.22),
        new THREE.Vector3(.58,1.63,-.2),new THREE.Vector3(.43,1.53,-.18)
      ]);
      const tail=new THREE.Mesh(new THREE.TubeGeometry(tailCurve,40,.055,12,false),ivory);hanuman.add(tail);
      ball(hanuman,ivory,[.43,1.53,-.18],[.07,.07,.07]);
      // fine gold trim beads on costume
      for(let i=0;i<7;i++){const x=-.24+i*.08; jewel(hanuman,[x,1.25,.285],[.018,.025,.018],i%2?gem:ruby)}
      let t=0;
      function frame(){
        if(!document.documentElement.contains(canvas)){renderer.dispose();return}
        requestAnimationFrame(frame);t+=.016;
        hanuman.position.y=Math.sin(t*1.8)*.025;
        hanuman.rotation.y=Math.sin(t*.65)*.09;
        hanuman.rotation.z=Math.sin(t*1.1)*.012;
        renderer.render(scene,camera);
      }
      frame();
    } catch(e) { canvas.classList.add('neo-fallback'); console.error('Neo Hanuman renderer:',e); }
  }
  mountRobot($('.neo-avatar'));mountRobot($('.neo-mini-avatar'),true);
})();
