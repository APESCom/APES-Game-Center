# APES Official Free Sticker Pack 001

- Pack ID: `apes-official-free-001`
- Display name: `APES Everyday Moments`
- Visibility: Public in the APES FREE tab of `sticker-shop.html`
- Price: Free
- Count: 13 stickers
- Download format: Transparent PNG, 300 × 260 px
- Source art: AVIF RGBA atlas, 900 × 780 px, stored as eight Base64 text parts under `assets/apes-sticker-free-001/`
- Manifest: `assets/apes-sticker-free-001/manifest.json`
- UI/controller: `assets/apes-official-free-pack-001.js`

The storefront card is inserted by the official-pack script without requiring a database row. It only appears while the APES FREE tab is active. Selecting the card reconstructs the atlas in-browser, previews each sticker, and crops each item to an individual transparent PNG for download. The existing Creator Market, purchase, and moderation flows remain unchanged.

## Sticker captions

1. สุขสันต์วันเกิด
2. สุดยอด
3. เยี่ยมเลย
4. ยินดีด้วยน๊าาา
5. น่าโมโห
6. สู้สู้
7. เป็นกำลังใจให้นะ
8. สวัสดีปีใหม่
9. ขอบคุณจร้า
10. เสียใจด้วยนะ
11. ขอราคาด้วย
12. เท่าไร
13. น่าสน

## Browser requirements

The browser must support AVIF image decoding, Fetch, Canvas, and `canvas.toBlob("image/png")`. Modern desktop and mobile browsers generally provide these capabilities. No database migration is needed.
