export function formatINR(value) {
  const n = Number(value || 0);
  return `₹${Number.isInteger(n) ? n.toLocaleString('en-IN') : n.toFixed(2)}`;
}

function parseDate(str) {
  if (!str) return null;
  if (str instanceof Date) return str;
  const s = String(str);
  return new Date(s.includes('T') && (s.endsWith('Z') || s.includes('+')) ? s : s.replace(' ', 'T') + 'Z');
}

export function formatElapsed(str) {
  const d = parseDate(str);
  if (!d || Number.isNaN(d.getTime())) return '';
  const mins = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function formatDateTime(str) {
  const d = parseDate(str);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatShortTime(str) {
  const d = parseDate(str);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(2)} MB`;
}
