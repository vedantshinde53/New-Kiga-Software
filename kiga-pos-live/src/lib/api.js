async function req(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    throw new Error((data && typeof data === 'object' && data.error) || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => req('/api/health'),
  getFloor: () => req('/api/floor'),
  openOrder: (payload) => req('/api/orders/open', { method: 'POST', body: payload }),
  getOrder: (id) => req(`/api/orders/${id}`),
  addItem: (orderId, payload) => req(`/api/orders/${orderId}/items`, { method: 'POST', body: payload }),
  updateItem: (orderId, itemId, payload) => req(`/api/orders/${orderId}/items/${itemId}`, { method: 'PATCH', body: payload }),
  removeItem: (orderId, itemId) => req(`/api/orders/${orderId}/items/${itemId}`, { method: 'DELETE' }),
  acceptQr: (orderId) => req(`/api/orders/${orderId}/accept-qr`, { method: 'POST' }),
  deleteOrder: (orderId) => req(`/api/orders/${orderId}`, { method: 'DELETE' }),

  printKot: (orderId) => req(`/api/orders/${orderId}/print-kot`, { method: 'POST' }),
  printBill: (orderId) => req(`/api/orders/${orderId}/print-bill`, { method: 'POST' }),
  printKotBill: (orderId) => req(`/api/orders/${orderId}/print-kot-bill`, { method: 'POST' }),
  payOrder: (orderId, payment_mode = 'Cash') => req(`/api/orders/${orderId}/pay`, { method: 'POST', body: { payment_mode } }),

  placeQrOrder: (payload) => req('/api/qr/orders', { method: 'POST', body: payload }),
  getLiveQr: () => req('/api/live-qr'),

  getMenu: (inStockOnly = false) => req(`/api/menu${inStockOnly ? '?inStockOnly=true' : ''}`),
  createCategory: (payload) => req('/api/menu/categories', { method: 'POST', body: payload }),
  createMenuItem: (payload) => req('/api/menu/items', { method: 'POST', body: payload }),
  updateMenuItem: (id, payload) => req(`/api/menu/items/${id}`, { method: 'PATCH', body: payload }),
  deleteMenuItem: (id) => req(`/api/menu/items/${id}`, { method: 'DELETE' }),

  getQrCodes: () => req('/api/qr/codes'),
  getHistory: ({ date, search } = {}) => {
    const p = new URLSearchParams();
    if (date) p.set('date', date);
    if (search) p.set('search', search);
    return req(`/api/history${p.toString() ? `?${p}` : ''}`);
  },
  getSettings: () => req('/api/settings'),
  updateSettings: (payload) => req('/api/settings', { method: 'PATCH', body: payload }),
  testPrint: (overrides = {}) => req('/api/printer/test', { method: 'POST', body: overrides }),
  getPrintJobs: () => req('/api/printer/jobs'),
  runCleanup: () => req('/api/db/cleanup', { method: 'POST' }),
};
