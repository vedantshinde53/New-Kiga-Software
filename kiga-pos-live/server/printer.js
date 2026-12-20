import net from 'net';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { getAllSettings } from './db.js';

const jobHistory = [];
const MAX_JOBS = 15;

function logJob(job) {
  jobHistory.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...job,
  });
  if (jobHistory.length > MAX_JOBS) jobHistory.length = MAX_JOBS;
}

export const getRecentPrintJobs = () => jobHistory;

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

class EscPos {
  constructor(width = 48) {
    this.width = width;
    this.parts = [];
  }
  raw(...bytes) {
    this.parts.push(Buffer.from(bytes));
    return this;
  }
  init() { return this.raw(ESC, 0x40); }
  align(pos = 'left') { return this.raw(ESC, 0x61, pos === 'center' ? 1 : pos === 'right' ? 2 : 0); }
  bold(on = true) { return this.raw(ESC, 0x45, on ? 1 : 0); }
  size(mode = 'normal') {
    const map = { normal: 0x00, tall: 0x01, wide: 0x10, large: 0x11 };
    return this.raw(GS, 0x21, map[mode] ?? 0x00);
  }
  line(str = '') {
    const clean = String(str)
      .replace(/₹/g, 'Rs.')
      .replace(/[—–]/g, '-')
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[^\x20-\x7E]/g, ' ');
    this.parts.push(Buffer.from(clean, 'ascii'));
    return this.raw(LF);
  }
  divider(ch = '-') { return this.line(ch.repeat(this.width)); }
  feed(n = 3) { return this.raw(ESC, 0x64, n); }
  cut() { return this.feed(4).raw(GS, 0x56, 65, 0x00); }
  buffer() { return Buffer.concat(this.parts); }
}

const padR = (s, n) => String(s ?? '').slice(0, n).padEnd(n, ' ');
const padL = (s, n) => String(s ?? '').slice(0, n).padStart(n, ' ');
const center = (s, w) => {
  const t = String(s ?? '').trim();
  if (t.length >= w) return t.slice(0, w);
  return ' '.repeat(Math.floor((w - t.length) / 2)) + t;
};
const money = (n) => {
  const v = Number(n || 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};
const wrap = (str, w) => {
  const words = String(str ?? '').trim().split(/\s+/);
  const out = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word.slice(0, w);
    else if (line.length + 1 + word.length <= w) line += ` ${word}`;
    else {
      out.push(line);
      line = word.slice(0, w);
    }
  }
  if (line) out.push(line);
  return out.length ? out : [''];
};
const stamp = (d) =>
  new Date(d || Date.now()).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });

function readConfig(overrides = {}) {
  const s = getAllSettings();
  return {
    mode: overrides.mode || s.printer_mode || 'usb',
    windowsName: overrides.windowsName || s.printer_windows_name || 'Retsol RTP-82UE',
    lanIp: overrides.lanIp || s.printer_lan_ip || '192.168.1.100',
    lanPort: parseInt(overrides.lanPort || s.printer_lan_port || '9100', 10) || 9100,
    width: Math.max(32, Math.min(64, parseInt(overrides.width || s.printer_width || '48', 10) || 48)),
    autoCut: (overrides.autoCut ?? s.printer_auto_cut ?? 'true') !== 'false',
    cafeName: s.cafe_name || 'Kiga Ice-cream',
    cafeAddress: s.cafe_address || '',
    cafePhone: s.cafe_phone || '',
    cafeGstin: s.cafe_gstin || '',
    cafeFooter: s.cafe_footer || 'Thank you for visiting Kiga Ice-cream!',
  };
}

function buildKot({ kotNumber, tableLabel, source, orderNumber, items, createdAt }, cfg) {
  const W = cfg.width;
  const p = new EscPos(W);
  const preview = [];

  p.init().align('center').bold(true).size('large').line(`KOT #${kotNumber}`);
  preview.push(center(`*** KOT #${kotNumber} ***`, W));

  p.size('tall').line(tableLabel.toUpperCase());
  preview.push(center(tableLabel.toUpperCase(), W));

  p.size('normal').bold(false);
  const meta = `Source: ${(source || 'staff').toUpperCase()}${orderNumber ? ` | ${orderNumber}` : ''}`;
  p.line(meta);
  preview.push(center(meta, W));

  const ts = stamp(createdAt);
  p.line(ts);
  preview.push(center(ts, W));

  p.align('left').divider('-');
  preview.push('-'.repeat(W));

  const hdr = `${padR('QTY', 6)}${padR('ITEM', W - 6)}`;
  p.bold(true).line(hdr).bold(false).divider('-');
  preview.push(hdr, '-'.repeat(W));

  for (const item of items) {
    const qtyStr = `${item.quantity}x`;
    wrap(item.item_name || item.name, W - 6).forEach((part, idx) => {
      const row = `${padR(idx === 0 ? qtyStr : '', 6)}${part}`;
      p.bold(idx === 0).line(row).bold(false);
      preview.push(row);
    });
    if (item.note && String(item.note).trim()) {
      for (const nl of wrap(`Note: ${String(item.note).trim()}`, W - 9)) {
        const nrow = `      >> ${nl}`;
        p.line(nrow);
        preview.push(nrow);
      }
    }
  }

  const totalQty = items.reduce((s, i) => s + Number(i.quantity || 0), 0);
  p.divider('-').bold(true).line(`Items Count: ${totalQty}`).bold(false);
  preview.push('-'.repeat(W), `Items Count: ${totalQty}`);

  if (cfg.autoCut) {
    p.cut();
    preview.push(center('--- AUTO CUT ---', W));
  } else {
    p.feed(4);
  }
  return { buffer: p.buffer(), previewText: preview.join('\n') };
}

function buildBill({ billNumber, tableLabel, source, items, subtotal, total, paymentMode, createdAt }, cfg) {
  const W = cfg.width;
  const p = new EscPos(W);
  const preview = [];

  p.init().align('center').bold(true).size('large').line(cfg.cafeName.toUpperCase());
  preview.push(center(cfg.cafeName.toUpperCase(), W));
  p.size('normal').bold(false);

  if (cfg.cafeAddress) {
    for (const l of wrap(cfg.cafeAddress, W)) { p.line(l); preview.push(center(l, W)); }
  }
  if (cfg.cafePhone) { p.line(`Ph: ${cfg.cafePhone}`); preview.push(center(`Ph: ${cfg.cafePhone}`, W)); }
  if (cfg.cafeGstin) { p.line(`GSTIN: ${cfg.cafeGstin}`); preview.push(center(`GSTIN: ${cfg.cafeGstin}`, W)); }

  p.align('left').divider('=');
  preview.push('='.repeat(W));

  const half = Math.floor(W / 2);
  const m1 = `${padR(`Bill: ${billNumber}`, half)}${padL(tableLabel.toUpperCase(), W - half)}`;
  p.bold(true).line(m1).bold(false);
  preview.push(m1);

  const m2 = `${padR(stamp(createdAt), W - 10)}${padL(`(${(source || 'staff').toUpperCase()})`, 10)}`;
  p.line(m2).divider('-');
  preview.push(m2, '-'.repeat(W));

  const cQty = 5;
  const cRate = 9;
  const cAmt = 10;
  const cItem = W - (cQty + cRate + cAmt);
  const hdr = `${padR('Item', cItem)}${padL('Qty', cQty)}${padL('Rate', cRate)}${padL('Amt', cAmt)}`;
  p.bold(true).line(hdr).bold(false).divider('-');
  preview.push(hdr, '-'.repeat(W));

  for (const item of items) {
    const q = Number(item.quantity || 0);
    const r = Number(item.unit_price ?? item.price ?? 0);
    wrap(item.item_name || item.name, cItem).forEach((part, idx) => {
      const row = idx === 0
        ? `${padR(part, cItem)}${padL(q, cQty)}${padL(money(r), cRate)}${padL(money(q * r), cAmt)}`
        : padR(part, W);
      p.line(row);
      preview.push(row);
    });
  }

  p.divider('-');
  preview.push('-'.repeat(W));
  const sub = `${padR('Subtotal', W - 14)}${padL(`Rs.${money(subtotal)}`, 14)}`;
  p.line(sub).divider('=');
  preview.push(sub.replace('Rs.', '₹'), '='.repeat(W));

  const tot = `${padR('TOTAL', W - 16)}${padL(`Rs.${money(total)}`, 16)}`;
  p.bold(true).size('tall').line(tot).size('normal').bold(false);
  preview.push(tot.replace('Rs.', '₹'));

  if (paymentMode) {
    const pay = `${padR('Payment Mode', W - 14)}${padL(paymentMode.toUpperCase(), 14)}`;
    p.line(pay);
    preview.push(pay);
  }

  p.divider('-').align('center');
  preview.push('-'.repeat(W));
  for (const fl of wrap(cfg.cafeFooter, W)) {
    p.line(fl);
    preview.push(center(fl, W));
  }
  p.line('We serve ice cream, not frozen desserts.');
  preview.push(center('We serve ice cream, not frozen desserts.', W));

  if (cfg.autoCut) {
    p.cut();
    preview.push(center('--- AUTO CUT ---', W));
  } else {
    p.feed(4);
  }
  return { buffer: p.buffer(), previewText: preview.join('\n') };
}

function buildTest(cfg) {
  const W = cfg.width;
  const p = new EscPos(W);
  const preview = [];

  p.init().align('center').bold(true).size('large').line(cfg.cafeName.toUpperCase());
  preview.push(center(cfg.cafeName.toUpperCase(), W));
  p.size('normal').bold(false).line('RETSOL RTP-82UE TEST PRINT').align('left').divider('=');
  preview.push(center('RETSOL RTP-82UE TEST PRINT', W), '='.repeat(W));

  const lines = [
    `Date      : ${stamp()}`,
    `Mode      : ${cfg.mode.toUpperCase()}`,
    `Target    : ${cfg.mode === 'lan' ? `${cfg.lanIp}:${cfg.lanPort}` : cfg.windowsName}`,
    `Width     : ${W} chars (80mm Thermal)`,
    `Auto-Cut  : ${cfg.autoCut ? 'ENABLED' : 'DISABLED'}`,
  ];
  lines.forEach((l) => { p.line(l); preview.push(l); });
  p.divider('-').align('center').bold(true).line('PRINTER READY - SILENT ESC/POS OK').bold(false);
  preview.push('-'.repeat(W), center('PRINTER READY - SILENT ESC/POS OK', W));

  if (cfg.autoCut) {
    p.cut();
    preview.push(center('--- AUTO CUT ---', W));
  } else {
    p.feed(4);
  }
  return { buffer: p.buffer(), previewText: preview.join('\n') };
}

function sendLan(buffer, host, port = 9100) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let done = false;
    const end = (err) => {
      if (done) return;
      done = true;
      socket.destroy();
      err ? reject(err) : resolve();
    };
    socket.setTimeout(3500);
    socket.on('error', end);
    socket.on('timeout', () => end(new Error(`Printer timed out at ${host}:${port}`)));
    socket.connect(port, host, () => {
      socket.write(buffer, (err) => (err ? end(err) : socket.end(() => end())));
    });
  });
}

function sendWindowsUsb(buffer, printerName) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      return reject(new Error(`USB Windows Spooler requires Windows (current OS: ${process.platform}). Switch to Ethernet/LAN or run on the Windows café PC.`));
    }
    const tmp = path.join(os.tmpdir(), `kiga_raw_${Date.now()}.bin`);
    fs.writeFileSync(tmp, buffer);
    const safePrinter = printerName.replace(/'/g, "''");
    const safeFile = tmp.replace(/'/g, "''");
    const script = `
$ErrorActionPreference = 'Stop'
$code = @"
using System;
using System.Runtime.InteropServices;
public class RawPrint {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { [MarshalAs(UnmanagedType.LPWStr)] public string pDocName; [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile; [MarshalAs(UnmanagedType.LPWStr)] public string pDataType; }
  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool OpenPrinter(string name, out IntPtr h, IntPtr pd);
  [DllImport("winspool.Drv", SetLastError = true)] public static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)] public static extern bool StartDocPrinter(IntPtr h, int lvl, [In] DOCINFO di);
  [DllImport("winspool.Drv", SetLastError = true)] public static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.Drv", SetLastError = true)] public static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.Drv", SetLastError = true)] public static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.Drv", SetLastError = true)] public static extern bool WritePrinter(IntPtr h, IntPtr buf, int len, out int written);
  public static void Send(string printer, byte[] bytes) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new Exception("Cannot open printer: " + printer);
    try {
      var di = new DOCINFO { pDocName = "Kiga POS Receipt", pDataType = "RAW" };
      if (!StartDocPrinter(h, 1, di)) throw new Exception("StartDocPrinter failed");
      try {
        StartPagePrinter(h);
        IntPtr ptr = Marshal.AllocCoTaskMem(bytes.Length);
        Marshal.Copy(bytes, 0, ptr, bytes.Length);
        int w = 0;
        bool ok = WritePrinter(h, ptr, bytes.Length, out w);
        Marshal.FreeCoTaskMem(ptr);
        EndPagePrinter(h);
        if (!ok || w != bytes.Length) throw new Exception("WritePrinter failed");
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
"@
Add-Type -TypeDefinition $code
[RawPrint]::Send('${safePrinter}', [System.IO.File]::ReadAllBytes('${safeFile}'))
`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeout: 10000 }, (err, _o, stderr) => {
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
      if (err) reject(new Error((stderr || err.message || 'Spooler error').trim()));
      else resolve();
    });
  });
}

async function send(buffer, cfg, type, okMsg, previewText) {
  const via = cfg.mode === 'lan' ? `lan:${cfg.lanIp}:${cfg.lanPort}` : `usb:${cfg.windowsName}`;
  try {
    if (cfg.mode === 'lan') await sendLan(buffer, cfg.lanIp, cfg.lanPort);
    else await sendWindowsUsb(buffer, cfg.windowsName);
    const res = { printed: true, type, via, status: 'ok', message: `${okMsg} → ${via}`, previewText };
    logJob(res);
    return res;
  } catch (err) {
    const res = { printed: false, type, via, status: 'offline', message: err.message, previewText };
    logJob(res);
    return res;
  }
}

export const printKot = (payload, overrides) => {
  const cfg = readConfig(overrides);
  const { buffer, previewText } = buildKot(payload, cfg);
  return send(buffer, cfg, 'KOT', `KOT #${payload.kotNumber} printed silently`, previewText);
};

export const printBill = (payload, overrides) => {
  const cfg = readConfig(overrides);
  const { buffer, previewText } = buildBill(payload, cfg);
  return send(buffer, cfg, 'BILL', `Bill ${payload.billNumber} printed silently`, previewText);
};

export const printKotAndBill = (kotPayload, billPayload, overrides) => {
  const cfg = readConfig(overrides);
  const k = buildKot(kotPayload, cfg);
  const b = buildBill(billPayload, cfg);
  return send(
    Buffer.concat([k.buffer, b.buffer]),
    cfg,
    'KOT+BILL',
    `KOT #${kotPayload.kotNumber} & Bill ${billPayload.billNumber} printed (2 auto-cuts)`,
    `${k.previewText}\n\n${b.previewText}`
  );
};

export const printTestPage = (overrides) => {
  const cfg = readConfig(overrides);
  const { buffer, previewText } = buildTest(cfg);
  return send(buffer, cfg, 'TEST', 'Test receipt printed silently', previewText);
};
