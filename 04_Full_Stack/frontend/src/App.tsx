import { useCallback, useEffect, useState } from 'react';
import { CheckSquare, LogOut, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import {
  ApiError,
  createTask,
  deleteTask,
  fetchStats,
  fetchTasks,
  fetchUsers,
  updateTask,
} from './api';
import { AuthView } from './components/AuthView';
import { StatsStrip } from './components/StatsStrip';
import { TaskDrawer } from './components/TaskDrawer';
import type { DashboardStats, Task, TaskPayload, TaskPriority, TaskStatus, User } from './types';

const STATUS_BADGE: Record<TaskStatus, string> = {
  Pending: 'bg-amber-50 text-amber-800 border-amber-200', // unslop-ignore: semantic amber badge for Pending task status
  'In Progress': 'bg-blue-50 text-blue-800 border-blue-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  High: 'bg-red-50 text-red-700 border-red-200',
  Medium: 'bg-slate-100 text-slate-700 border-slate-200',
  Low: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function App() {
  const [token, setToken] = useState<string>(() => localStorage.getItem('tp_token') || '');
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('tp_user');
    return raw ? (JSON.parse(raw) as User) : null;
  });

  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('tp_token');
    localStorage.removeItem('tp_user');
    setToken('');
    setUser(null);
    setTasks([]);
    setStats(null);
    setUsers([]);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    setError('');
    try {
      const [tasksRes, statsRes, usersRes] = await Promise.all([
        fetchTasks(token, {
          status: statusFilter,
          priority: priorityFilter,
          assignedTo: assigneeFilter,
          search,
        }),
        fetchStats(token),
        user.role === 'admin' ? fetchUsers(token) : Promise.resolve({ users: [] }),
      ]);
      setTasks(tasksRes.tasks);
      setStats(statsRes.stats);
      setUsers(usersRes.users);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [token, user, statusFilter, priorityFilter, assigneeFilter, search, handleLogout]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  function handleAuthSuccess(nextToken: string, nextUser: User) {
    localStorage.setItem('tp_token', nextToken);
    localStorage.setItem('tp_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }

  async function handleSaveTask(payload: TaskPayload, editingId?: number) {
    if (editingId) {
      await updateTask(token, editingId, payload);
    } else {
      await createTask(token, payload);
    }
    await loadWorkspace();
  }

  async function handleStatusChange(taskId: number, nextStatus: TaskStatus) {
    setUpdatingId(taskId);
    setError('');
    try {
      await updateTask(token, taskId, { status: nextStatus });
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(taskId: number) {
    setError('');
    try {
      await deleteTask(token, taskId);
      setConfirmDeleteId(null);
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete task');
    }
  }

  if (!token || !user) {
    return <AuthView onSuccess={handleAuthSuccess} />;
  }

  const isAdmin = user.role === 'admin';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="bg-surface border-b border-border sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4" strokeWidth={2} />
            </div>
            <span className="font-semibold tracking-tight text-ink">TaskPulse</span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border border-border bg-slate-50 text-muted">
              {isAdmin ? 'Administrator' : 'Team Member'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <div className="text-sm font-medium text-ink leading-tight">{user.name}</div>
              <div className="text-xs text-muted">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg border border-border hover:bg-slate-50 text-ink transition-colors"
            >
              <LogOut className="w-4 h-4 text-muted" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              {isAdmin ? 'Project task board' : 'My assigned tasks'}
            </h1>
            <p className="text-sm text-muted mt-0.5">
              {isAdmin
                ? 'Assign work across team members and track sprint completion.'
                : 'Update status as work moves from Pending through In Progress to Completed.'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-primary hover:bg-primary-hover text-white transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>New task</span>
            </button>
          )}
        </div>

        <StatsStrip stats={stats} loading={loading && !stats} role={user.role} />

        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="bg-surface border border-border rounded-xl overflow-hidden">
          <div className="p-4 border-b border-border flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search tasks"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title or description..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-border rounded-lg focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2.5">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
              >
                <option value="">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>

              <select
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
              >
                <option value="">All priorities</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>

              {isAdmin && (
                <select
                  aria-label="Filter by assignee"
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                  className="px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
                >
                  <option value="">All members</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {tasks.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-ink">No matching tasks found</p>
              <p className="text-sm text-muted mt-1">
                {isAdmin
                  ? 'Create a new task or adjust your active filters.'
                  : 'Tasks assigned to you by an administrator will appear here.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  data-task-id={task.id}
                  className="p-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-ink">{task.title}</h3>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border ${PRIORITY_BADGE[task.priority]}`}
                      >
                        {task.priority}
                      </span>
                    </div>
                    {task.description && (
                      <p className="text-sm text-muted max-w-[70ch]">{task.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {task.assigneeName ?? 'Unassigned'}
                      </span>
                      {task.dueDate && <span className="tabular-nums">Due {task.dueDate}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <select
                      aria-label={`Status for ${task.title}`}
                      disabled={updatingId === task.id}
                      value={task.status}
                      onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer focus:outline-none ${STATUS_BADGE[task.status]}`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>

                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task);
                            setDrawerOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-border hover:bg-slate-100 text-ink"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>

                        {confirmDeleteId === task.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(task.id)}
                              className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-red-600 hover:bg-red-700 text-white"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 text-xs font-medium rounded-lg border border-border hover:bg-slate-100 text-muted"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(task.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 hover:bg-red-50 text-red-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <TaskDrawer
        open={drawerOpen}
        editingTask={editingTask}
        users={users}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveTask}
      />
    </div>
  );
}
