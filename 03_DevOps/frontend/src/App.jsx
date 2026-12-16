import { useEffect, useState } from 'react';
import { createItem, deleteItem, fetchHealth, fetchItems, toggleItem } from './api.js';

export default function App() {
  const [items, setItems] = useState([]);
  const [health, setHealth] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('feature');
  const [error, setError] = useState('');

  async function refresh() {
    try {
      const [h, data] = await Promise.all([fetchHealth(), fetchItems()]);
      setHealth(h);
      setItems(data.items);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await createItem({ title: title.trim(), category });
      setTitle('');
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: '40px auto', fontFamily: 'system-ui, sans-serif', padding: '0 16px' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>MERN Release Tracker</h1>
          <p style={{ margin: '4px 0 0', color: '#475569' }}>Containerized MongoDB + Express + React + Node.js</p>
        </div>
        {health && (
          <span style={{ padding: '4px 10px', borderRadius: 999, background: '#dcfce7', color: '#166534', fontSize: 13 }}>
            API {health.status} · DB {health.database}
          </span>
        )}
      </header>

      {error && <p role="alert" style={{ color: '#dc2626' }}>{error}</p>}

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add release item..."
          style={{ flex: 1, padding: '8px 12px', border: '1px solid #cbd5e1', borderRadius: 6 }}
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{ padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: 6 }}
        >
          <option value="feature">Feature</option>
          <option value="bug">Bug</option>
          <option value="chore">Chore</option>
        </select>
        <button type="submit" style={{ padding: '8px 16px', background: '#0f172a', color: '#fff', border: 'none', borderRadius: 6 }}>
          Add
        </button>
      </form>

      <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
        {items.map((item) => (
          <li
            key={item._id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 12,
              border: '1px solid #e2e8f0',
              borderRadius: 8,
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={item.completed} onChange={() => toggleItem(item._id).then(refresh)} />
              <span style={{ textDecoration: item.completed ? 'line-through' : 'none' }}>{item.title}</span>
              <small style={{ color: '#64748b' }}>({item.category})</small>
            </label>
            <button
              type="button"
              onClick={() => deleteItem(item._id).then(refresh)}
              style={{ background: 'transparent', border: '1px solid #fca5a5', color: '#dc2626', borderRadius: 6, padding: '4px 10px' }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
