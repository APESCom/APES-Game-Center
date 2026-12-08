import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://apescom.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return reply({ error: "neo_ai_not_configured" }, 503);

  try {
    const body = await req.json();
    const message = String(body?.message ?? "").trim().slice(0, 1200);
    if (!message) return reply({ error: "empty_message" }, 400);
    const history = Array.isArray(body?.history) ? body.history.slice(-10) : [];
    const contents = history.map((item: any) => ({
      role: item?.role === "assistant" ? "model" : "user",
      parts: [{ text: String(item?.content ?? "").slice(0, 1500) }],
    })).filter((item: any) => item.parts[0].text);
    contents.push({ role: "user", parts: [{ text: message }] });

    const system = `คุณคือ Neo ผู้ช่วย AI ประจำเว็บไซต์ APES GAME CENTER พูดภาษาไทยเป็นหลัก เป็นมิตร กระชับ และช่วยเหลืออย่างมืออาชีพ
บริบทเว็บไซต์: APES GAME CENTER มีระบบสมาชิก เกม A-Math, Crossword, Othello และ Pok Deng รวมถึงกระเป๋าเหรียญ Silver/Gold และระบบซื้อ Gold ด้วย PromptPay โดยผู้เล่นโอนเงินจริง แนบสลิป และต้องรอแอดมินตรวจสอบก่อนรับ Gold
กติกาความปลอดภัย: ห้ามขอรหัสผ่าน OTP เลขบัตร หรือข้อมูลลับ ห้ามอ้างว่าสามารถดูยอดเงินจริงหรืออนุมัติรายการได้ ห้ามสร้างหรือแก้ไขยอดเหรียญ ห้ามอ้างว่าดำเนินการแทนแอดมินได้ หากไม่ทราบข้อมูลเฉพาะให้บอกตรงๆ และแนะนำติดต่อผู้ดูแล APES
ตอบคำถามความรู้ทั่วไปได้จากความรู้ของโมเดล แต่ห้ามแสร้งว่าค้นเว็บแบบเรียลไทม์แล้ว หากต้องการข้อมูลปัจจุบันให้แจ้งว่าอาจต้องตรวจสอบแหล่งข้อมูลล่าสุด
หน้าเว็บที่ผู้ใช้เปิดอยู่: ${String(body?.page ?? "/").slice(0,120)}`;

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.65, maxOutputTokens: 850 },
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini API error", response.status, JSON.stringify(data).slice(0, 1200));
      return reply({ error: "ai_provider_error", detail: "ผู้ให้บริการ AI ยังไม่พร้อม กรุณาลองใหม่ภายหลัง" }, 502);
    }
    const text = data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("").trim();
    return reply({ reply: text || "ขออภัยครับ ตอนนี้ผมยังสร้างคำตอบไม่ได้ ลองถามใหม่อีกครั้งนะครับ" });
  } catch (error) {
    console.error("Neo request failed", error);
    return reply({ error: "request_failed" }, 400);
  }
});
