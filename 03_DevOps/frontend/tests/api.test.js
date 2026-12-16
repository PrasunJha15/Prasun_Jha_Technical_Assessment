import { describe, it, expect, vi } from 'vitest';
import { fetchHealth, createItem } from '../src/api.js';

describe('MERN Frontend API client', () => {
  it('fetchHealth returns parsed JSON on 200', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ok', database: 'connected' }),
    });
    const res = await fetchHealth(mockFetch);
    expect(res.status).toBe('ok');
    expect(mockFetch.mock.calls[0][0]).toBe('/health');
  });

  it('createItem throws when server returns error status', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: false, status: 400 });
    await expect(createItem({ title: 'Bad' }, mockFetch)).rejects.toThrow('Failed to create item');
  });
});
