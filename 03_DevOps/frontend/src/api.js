const API_BASE = import.meta.env?.VITE_API_BASE || '';

export async function fetchHealth(fetchImpl = fetch) {
  const res = await fetchImpl(`${API_BASE}/health`);
  if (!res.ok) throw new Error('Backend health check failed');
  return res.json();
}

export async function fetchItems(fetchImpl = fetch) {
  const res = await fetchImpl(`${API_BASE}/api/items`);
  if (!res.ok) throw new Error('Failed to load items');
  return res.json();
}

export async function createItem(payload, fetchImpl = fetch) {
  const res = await fetchImpl(`${API_BASE}/api/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to create item');
  return res.json();
}

export async function toggleItem(id, fetchImpl = fetch) {
  const res = await fetchImpl(`${API_BASE}/api/items/${id}/toggle`, { method: 'PATCH' });
  if (!res.ok) throw new Error('Failed to toggle item');
  return res.json();
}

export async function deleteItem(id, fetchImpl = fetch) {
  const res = await fetchImpl(`${API_BASE}/api/items/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error('Failed to delete item');
}
