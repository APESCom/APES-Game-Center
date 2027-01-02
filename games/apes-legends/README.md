# APES LEGENDS — MOBA Integration Foundation

สถานะ: เริ่มต้นวางสถาปัตยกรรมและขอบเขต MVP (ยังไม่ใช่เกมออนไลน์ที่เปิดให้เล่นได้)

## เป้าหมายผลิตภัณฑ์

APES LEGENDS เป็นเกม MOBA แฟนตาซีต้นฉบับภายใน APES ONE สมาชิกใช้บัญชี APES ONE เดิม และเข้าเกมจากเมนูเกมของเว็บไซต์ได้ โดยรองรับ:
- Web: เล่นผ่านเบราว์เซอร์บนเดสก์ท็อป
- Android: แพ็กเกจ APK/AAB จากโปรเจกต์เกมเดียวกัน
- รูปแบบหลัก: 5v5, แผนที่ 3 เลน, ป้อม, ครีป, ป่า, มอนสเตอร์กลาง, ฐานหลัก
- ฮีโร่เริ่มต้น 10 ตัว แบ่ง 5 บทบาท: Tank, Fighter, Assassin, Mage, Support
- เกมเพลย์แข่งขันแบบเรียลไทม์ โดยเซิร์ฟเวอร์เป็นผู้ตัดสินผลการต่อสู้

## ข้อเท็จจริงเกี่ยวกับโฮสต์ปัจจุบัน

เว็บไซต์ APES ONE อยู่ใน repository นี้และมีหน้าเว็บแบบ static ที่เผยแพร่ผ่าน GitHub Pages อยู่แล้ว ส่วน GitHub Pages ใช้เสิร์ฟไฟล์หน้าเว็บ/ไคลเอนต์ได้ แต่ไม่สามารถทำหน้าที่เป็นเซิร์ฟเวอร์เกมเรียลไทม์แบบ authoritative ได้

ดังนั้นต้องแยกบริการเป็น 3 ส่วน:
1. APES ONE Web — เมนูเกม, หน้า lobby, โปรไฟล์และลิงก์เข้าเกม
2. Game Client — Unity project เดียว ส่งออก WebGL และ Android
3. Game Services — authentication bridge, matchmaking, authoritative match server, player progression และ persistence

## สถาปัตยกรรมที่เสนอ

- Client: Unity LTS + URP, ใช้ input abstraction สำหรับเมาส์/คีย์บอร์ดและ touch joystick
- Web build: Unity WebGL ฝังหรือเปิดจากหน้า APES ONE
- Android build: Unity Android
- Match server: dedicated authoritative server; ห้ามให้ client เป็นผู้กำหนด damage, gold, cooldown, hit หรือผลชนะ
- Matchmaking: จับคู่ 10 ผู้เล่น แบ่ง 5v5 พร้อม region/latency และ reconnect
- Account bridge: APES ONE ออก short-lived signed game ticket หลังตรวจ session ฝั่ง server; ห้ามฝัง Supabase service-role key หรือ secret ใน client
- Persistence: ใช้ player ID ของ APES ONE เป็น external identity; เก็บ match history, rank, hero ownership และ currency ใน backend ที่ตรวจสิทธิ์ฝั่ง server
- Commerce: การซื้อสกิน/ฮีโร่ต้องตรวจยอดและทำรายการแบบ atomic ฝั่ง server

## MVP ที่ต้องทำตามลำดับ

### M0 — Integration shell
- เพิ่ม APES LEGENDS เป็นรายการในเมนู Games ของ APES ONE
- หน้า game landing/lobby แบบ responsive พร้อมสถานะ Coming Soon/Development
- กำหนด URL และ auth handoff โดยไม่ทำให้ flow login เดิมเสีย

### M1 — Combat prototype (local)
- สนามทดสอบ 3 เลนแบบย่อ
- กล้อง MOBA, movement, basic attack, 3 normal skills + ultimate
- HP, mana, cooldown, minions, towers และ win condition
- ใช้ placeholder art ที่มีสิทธิ์ใช้งาน; ยังไม่ใช้ asset ของเกมอื่น

### M2 — Online technical test
- dedicated server authoritative
- ห้องทดสอบ 2–10 clients, latency simulation, reconnect
- server-side movement/combat validation
- telemetry และ error reporting

### M3 — Closed alpha 5v5
- แผนที่เต็ม, 10 ฮีโร่, item shop, jungle objectives
- matchmaking, draft/hero selection, post-match results
- anti-cheat baseline และ moderation/reporting

### M4 — Release preparation
- WebGL performance and browser compatibility
- Android performance, thermal/memory testing, signing and release pipeline
- load testing, backup, monitoring, privacy and payment review

## เกณฑ์ยอมรับ MVP

- ผู้เล่น 10 คนอยู่ใน match เดียวกันได้โดย state สำคัญมาจาก server
- ผู้เล่นที่หลุดสามารถ reconnect และกลับเข้าสู่ match เดิมได้
- Web และ Android ใช้กติกา/ข้อมูลฮีโร่ชุดเดียวกัน
- ไม่เปิดเผย secret key ใน browser หรือ APK
- ไม่มีการใช้ชื่อ ภาพ ตัวละคร เสียง หรือ UI ที่คัดลอกจาก ROV/Arena of Valor

## สิ่งที่ยังต้องจัดเตรียมก่อนออนไลน์จริง

- สิทธิ์เข้าถึง APES ONE backend/Supabase เพื่อเพิ่ม secure game-ticket endpoint และ schema ที่เกี่ยวข้อง
- สภาพแวดล้อมสำหรับ dedicated match servers และ matchmaking service (GitHub Pages ไม่รองรับส่วนนี้)
- Unity project/build pipeline และบัญชี/runner สำหรับ build WebGL + Android
- ข้อตกลงเรื่อง region, expected concurrent users, operating budget และการชำระเงิน

## Security notes

อย่าเชื่อถือค่าที่ client ส่งมา เช่น damage, gold, cooldown, inventory, rank หรือผลแพ้ชนะ ให้ server เป็นผู้ตรวจสอบและบันทึกทุกครั้ง ใช้ short-lived tokens, rate limits, idempotency keys และ audit logs สำหรับธุรกรรมสำคัญ
