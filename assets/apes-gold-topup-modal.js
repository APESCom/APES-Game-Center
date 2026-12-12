(()=>{
 "use strict";
 const gold=document.querySelector(".coin-chip.gold");
 if(!gold)return;
 const modal=document.createElement("div");
 modal.className="apes-gold-topup-modal";
 modal.hidden=true;
 modal.innerHTML='<div class="apes-gold-topup-backdrop" data-close></div><section class="apes-gold-topup-panel" role="dialog" aria-modal="true" aria-label="เติมเงิน Gold"><button class="apes-gold-topup-close" type="button" aria-label="ปิดหน้าต่าง">×</button><iframe title="หน้าต่างเติมเงิน Gold" src="about:blank"></iframe></section>';
 const style=document.createElement("style");
 style.textContent=`
 .apes-gold-topup-modal{position:fixed;inset:0;z-index:10050;display:grid;place-items:center;padding:16px}
 .apes-gold-topup-modal[hidden]{display:none!important}
 .apes-gold-topup-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.72);backdrop-filter:blur(5px)}
 .apes-gold-topup-panel{position:relative;width:min(520px,100%);height:min(820px,calc(100dvh - 32px));background:#101827;border:1px solid rgba(247,216,137,.55);border-radius:18px;overflow:hidden;box-shadow:0 24px 80px #000b}
 .apes-gold-topup-panel iframe{display:block;width:100%;height:100%;border:0;background:#0b1220}
 .apes-gold-topup-close{position:absolute;z-index:2;right:8px;top:8px;width:34px;height:34px;border:1px solid #8a7138;border-radius:50%;background:#2b210f;color:#fff;font-size:23px;cursor:pointer;opacity:0}
 @media(max-width:600px){.apes-gold-topup-modal{padding:0}.apes-gold-topup-panel{width:100%;height:100dvh;max-height:100dvh;border:0;border-radius:0}}
 `;
 document.head.append(style);document.body.append(modal);
 const frame=modal.querySelector("iframe");
 const close=()=>{modal.hidden=true;frame.src="about:blank";document.body.style.overflow=""};
 const open=()=>{frame.src="buy-gold.html";modal.hidden=false;document.body.style.overflow="hidden"};
 gold.addEventListener("click",e=>{e.preventDefault();open()});
 modal.querySelector("[data-close]").addEventListener("click",close);
 modal.querySelector(".apes-gold-topup-close").addEventListener("click",close);
 window.addEventListener("message",e=>{if(e.origin===location.origin&&e.data?.type==="APES_CLOSE_GOLD_PURCHASE")close()});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)close()});
})();