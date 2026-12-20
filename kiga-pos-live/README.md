# Kiga Ice-cream — Café POS, Billing & Table QR Ordering (`kiga-pos-live`)

Clean, standalone, cloud- & local-ready POS built for **Kiga Ice-cream** with **Node.js + Express + Socket.IO + SQLite (`node:sqlite`) + React + Vite + Tailwind CSS**.

## 1. Run Locally on the Café PC
```bash
npm install
npm run build
npm start
```
- Staff POS: `http://localhost:3001`
- Customer QR Menu (Table 3 example): `http://localhost:3001/order/3`
- Development (hot reload): `npm run dev`
- Windows auto-start: double-click `start-kiga-pos.bat` (or place a shortcut to it inside `shell:startup`).

## 2. Deploy Live on GitHub + Render (Free Tier)
This folder is **Render-ready** with zero Electron bloat (`render.yaml` included):
```bash
cd kiga-pos-live
git init
git add .
git commit -m "Initial commit: Kiga Ice-cream POS"
git remote add origin https://github.com/<YOUR_USERNAME>/kiga-pos-live.git
git branch -M main
git push -u origin main
```
1. Open [dashboard.render.com](https://dashboard.render.com) → **New + → Blueprint** → connect `kiga-pos-live`.
2. Click **Apply**. Wait for the green **Live** badge.
3. Paste your Render URL (e.g. `https://kiga-icecream-pos.onrender.com`) inside the **QR Codes** tab → **Save & Regenerate**.

*(Note: On Render's Free plan, the server sleeps after ~15 min idle and SQLite resets on redeploys. For real café use with permanent local SQLite and silent USB thermal printing, run on the café PC with Cloudflare Tunnel below.)*

## 3. Retsol RTP-82UE Silent 80mm Thermal Printer
- **USB (Default on Windows):** Install the Retsol RTP-82UE driver, copy the exact printer name from Windows Settings → Printers & scanners, enter it in **Settings → Thermal Printer**, and click **Test Print**. Raw ESC/POS commands + auto-cutter are sent silently via Windows Spooler (`winspool.Drv`) — zero browser popups.
- **Ethernet / LAN:** Choose **Ethernet / LAN**, enter the printer IP and port `9100`, save, and click **Test Print**.

## 4. Mobile-Data QR Ordering via Named Cloudflare Tunnel (`cloudflared`)
1. `winget install --id Cloudflare.cloudflared`
2. `cloudflared tunnel login`
3. `cloudflared tunnel create kiga-pos`
4. `cloudflared tunnel route dns kiga-pos order.kigaicecream.in`
5. Configure `~/.cloudflared/config.yml` pointing `order.kigaicecream.in` → `http://localhost:3001`, then run `cloudflared service install`.
6. Enter `https://order.kigaicecream.in` in **QR Codes → Public Base URL**, click **Save & Regenerate**, and print the Table 1–7 stand cards.

## 5. Local SQLite & 40-Day Auto-Expiry
- Database file: `./data/kiga_pos.db` (configurable via `DB_PATH`).
- Transactional tables (`orders`, `order_items`, `kot_logs`, `bills`) older than **40 days** are permanently deleted + `VACUUM` runs **on every server startup** and **every 24 hours** (03:30 AM IST cron + 24h interval).
- Permanent tables preserved forever: `menu_categories` (**21 sections**), `menu_items` (**111 items**), and `settings`.
