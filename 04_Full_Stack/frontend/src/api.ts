import type { DashboardStats, Task, TaskPayload, TaskStatus, User, UserRole } from './types';

const API_BASE = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export function login(email: string, password: string) {
  return request<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function register(name: string, email: string, password: string, role: UserRole) {
  return request<{ token: string; user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, role }),
  });
}

export function fetchTasks(
  token: string,
  filters: { status?: string; priority?: string; assignedTo?: string; search?: string }
) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.priority) params.set('priority', filters.priority);
  if (filters.assignedTo) params.set('assignedTo', filters.assignedTo);
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  const qs = params.toString();
  return request<{ tasks: Task[] }>(`/api/tasks${qs ? `?${qs}` : ''}`, {}, token);
}

export function fetchStats(token: string) {
  return request<{ stats: DashboardStats }>('/api/tasks/stats', {}, token);
}

export function fetchUsers(token: string) {
  return request<{ users: User[] }>('/api/users', {}, token);
}

export function createTask(token: string, payload: TaskPayload) {
  return request<{ task: Task }>(
    '/api/tasks',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export function updateTask(token: string, id: number, payload: Partial<TaskPayload> & { status?: TaskStatus }) {
  return request<{ task: Task }>(
    `/api/tasks/${id}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token
  );
}

export function deleteTask(token: string, id: number) {
  return request<void>(`/api/tasks/${id}`, { method: 'DELETE' }, token);
}
