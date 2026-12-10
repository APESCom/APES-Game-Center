(() => {
  "use strict";
  const panel=document.getElementById("treasurySourceReportPanel");
  if(!panel)return;
  const SUPABASE_URL="https://kjnhcsyknsmaxvhylzup.supabase.co";
  const SUPABASE_KEY="sb_publishable_ivNMNX9_Sl-wrBONFbvE_Q_linepRyq";
  const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
  });
  const $=id=>document.getElementById(id);
  const categories=[
    ["game_general","เกมทั่วไป"],["item_purchase","ซื้อไอเท็ม"],
    ["store_sales","ขายสินค้าในร้านค้า"],["hidden_realm","แดนลับแล"],["other","รายการระบบ / อื่น ๆ"]
  ];
  const pad=n=>String(n).padStart(2,"0");
  const dateValue=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
  const today=new Date();
  $("treasuryReportStart").value=dateValue(new Date(today.getFullYear(),today.getMonth(),1));
  $("treasuryReportEnd").value=dateValue(today);
  const fmt=v=>Number(v||0).toLocaleString("th-TH",{maximumFractionDigits:2});
  const showStatus=(msg,kind="")=>{$("treasuryReportStatus").textContent=msg;$("treasuryReportStatus").className="status"+(kind?" "+kind:"");};
  async function load(){
    const start=$("treasuryReportStart").value,end=$("treasuryReportEnd").value,group=$("treasuryReportGroup").value;
    if(!start||!end||end<start){showStatus("กรุณาเลือกช่วงวันที่ให้ถูกต้อง","bad");return;}
    $("treasuryReportLoad").disabled=true;showStatus("กำลังคำนวณรายงาน...");
    try{
      const {data:sessionData,error:sessionError}=await db.auth.getSession();
      if(sessionError||!sessionData.session)throw new Error("กรุณาเข้าสู่ระบบเจ้าของเว็บก่อนดูรายงาน");
      const {data,error}=await db.rpc("owner_treasury_source_report",{
        p_start_date:start,p_end_date:end,p_group_by:group
      });
      if(error)throw error;
      const totals=$("treasuryReportTotals");totals.replaceChildren();
      const pills=[
        ["รายรับจากช่องทาง",data.total_inflow_gold],
        ["รายจ่ายรวม",data.total_outflow_gold],
        ["Gold ผลิตเข้าคลัง",data.treasury_minted_gold],
        ["สุทธิในบัญชี",data.net_gold]
      ];
      for(const [label,value] of pills){
        const span=document.createElement("span");span.className="pill good";
        span.textContent=label+": "+fmt(value)+" Gold";totals.append(span);
      }
      for(const row of data.summary||[]){
        const cat=categories.find(x=>x[0]===row.source_category);
        const span=document.createElement("span");span.className="pill";
        span.textContent=(cat?.[1]||row.source_category)+": "+fmt(row.amount_gold)+" Gold";totals.append(span);
      }
      const grouped=new Map();
      for(const row of data.series||[]){
        if(!grouped.has(row.period))grouped.set(row.period,{});
        grouped.get(row.period)[row.source_category]=Number(row.amount_gold||0);
      }
      const body=$("treasuryReportTable");body.replaceChildren();
      const periods=[...grouped.keys()].sort();
      for(const period of periods){
        const values=grouped.get(period),tr=document.createElement("tr");
        const tdPeriod=document.createElement("td");tdPeriod.textContent=period;tr.append(tdPeriod);
        let total=0;
        for(const [key] of categories){
          const value=Number(values[key]||0);total+=value;
          const td=document.createElement("td");td.textContent=fmt(value);tr.append(td);
        }
        const tdTotal=document.createElement("td");tdTotal.textContent=fmt(total);tr.append(tdTotal);
        body.append(tr);
      }
      if(!periods.length){
        const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=7;
        td.textContent="ไม่มีรายรับ Gold ในช่วงเวลาที่เลือก";tr.append(td);body.append(tr);
      }
      showStatus("อัปเดตรายงานเรียบร้อย • เวลาอ้างอิงประเทศไทย","good");
    }catch(error){showStatus("โหลดรายงานไม่สำเร็จ: "+(error.message||"เกิดข้อผิดพลาด"),"bad");}
    finally{$("treasuryReportLoad").disabled=false;}
  }
  $("treasuryReportLoad").addEventListener("click",load);
  load();
})();
