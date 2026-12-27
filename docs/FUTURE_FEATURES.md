# Future Features Backlog

## AI Top-Down Floor Plan Generator (Photo to Overhead Croquis)

### Status
Deferred (not implemented in-app to avoid recurring AI image-generation API costs and billing overhead).

### Goal
Allow a restaurant owner to snap one or more regular eye-level photos of their dining area inside the app and automatically generate a clean, stylized top-down (bird's-eye) architectural illustration of the room, ready to use as the croquis background image.

### Current Zero-Cost Workflow (Supported Today)
The floor map already supports a free-form normalized canvas (`0..1` coordinates with optional snap-to-grid) plus per-room background color, image upload, opacity, fit mode, and aspect-ratio locking:

1. Take a photo of the restaurant room (or sketch the layout).
2. Ask an external AI assistant/image model to generate a clean top-down architectural floor-plan illustration of the space showing tables, bar, entrance, and walls.
3. Open **Admin -> Croquis -> Edit -> Background (image icon)** and upload the generated image for that room.
4. Drag and resize interactive tables directly on top of the painted tables with snap disabled (or toggle snap on for grid alignment).

### Future In-App Architecture Notes (When Re-Evaluated)
- **Trigger**: Button inside the room Background sheet ("Generate top-down plan from photo").
- **Backend proxy**: Cloudflare Worker endpoint with per-store usage quota / paid-tier gating (never ship provider API keys in the mobile client).
- **Pipeline**:
  1. Upload compressed room photo(s) + optional room dimensions.
  2. Generate clean top-down orthographic floor-plan artwork (flat lighting, no perspective distortion, high-contrast walkways).
  3. Optional Phase 2: Vision pass to detect table bounding boxes `(canvasX, canvasY, canvasW, canvasH)` and pre-populate draft `dining_tables` overlays automatically for one-tap confirmation.
- **Cost controls**: Strict monthly generation cap per store (e.g., 3 regenerations/month) and cached result stored per `floor_rooms` record.

---

## Configurable Receipt QRs (WhatsApp, Billing / CFDI, & Google Reviews)

### Status
Phase 1 **Implemented** (Online Menu, Business WhatsApp, Accountant Billing WhatsApp with ticket folio & total, and Google Reviews QR selectable in **Admin → Recibo y ticket** with live preview + ESC/POS `GS ( k` output). Phase 2 (automated PAC CFDI timbrado portal) remains deferred for the paid SaaS tier.

### Goal
Allow each store to toggle optional QR codes and contact numbers printed on the bottom of thermal tickets (58mm / 80mm):

1. **Business WhatsApp QR + Phone**
   - Opens a `wa.me/<phone>` link with a prefilled greeting or order reference so customers can order delivery/takeout or send feedback directly.
2. **Billing / Invoicing QR (CFDI) — Two-Phase Rollout**
   - **Phase 1 (Zero-cost, Manual via Accountant's WhatsApp)**: Store enables a "Facturación" toggle and enters the **accountant's WhatsApp number** + optional instructions. The ticket prints a short label, the number, and a QR opening `wa.me/<accountant_phone>?text=Hola,%20solicito%20factura%20del%20ticket%20%23<folio>%20por%20$<total>` so the customer only snaps a photo of the ticket and sends it in one tap.
   - **Phase 2 (Paid Plan / SaaS Add-on)**: Integrate PAC **timbrado** + self-service **billing portal** URL printed as the QR (`https://<portal>/facturar?ticket=<folio>&total=<total>&store=<slug>`).
3. **Google Reviews QR**
   - Reuses the existing `onlineMenuConfig.googleReviewsUrl` field to print a QR asking happy customers for a quick Google Maps review.

### Thermal Paper & UX Constraints (58mm / 80mm)
- Place **WhatsApp / Phone in the ticket header** alongside store contact info (Loyverse-style) so it uses minimal paper and is immediately visible.
- Print **1 primary QR chosen by the store** (optionally up to 2) from: Online Menu, Business WhatsApp, Billing / CFDI (accountant WhatsApp in Phase 1, portal in Phase 2), or Google Reviews — keeping short plain-text lines for any secondary contact numbers.
- Make the selector and label configurable in **Admin → Recibo**.
- Keep WhatsApp numbers sanitized to digits with country code (reuse `sanitizeWhatsappPhone` from `src/domain/online-menu/onlineMenu.ts`).
