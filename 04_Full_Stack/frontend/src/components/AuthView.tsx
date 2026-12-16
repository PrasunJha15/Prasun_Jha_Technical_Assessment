import { useState, type FormEvent } from 'react';
import { CheckSquare, Loader2 } from 'lucide-react';
import { login, register } from '../api';
import type { User, UserRole } from '../types';

interface AuthViewProps {
  onSuccess: (token: string, user: User) => void;
}

export function AuthView({ onSuccess }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result =
        mode === 'login'
          ? await login(email, password)
          : await register(name, email, password, role);
      onSuccess(result.token, result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-canvas">
      <div className="w-full max-w-md bg-surface border border-border rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center">
            <CheckSquare className="w-5 h-5" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-ink">TaskPulse</h1>
            <p className="text-sm text-muted">Project task assignment and status workspace</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 mb-6" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 text-sm font-medium rounded-md transition-colors ${
              mode === 'login' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 text-sm font-medium rounded-md transition-colors ${
              mode === 'register' ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-sm font-medium text-ink mb-1.5">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Priya Nair"
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-ink mb-1.5">
              Work email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-ink mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label htmlFor="auth-role" className="block text-sm font-medium text-ink mb-1.5">
                Role
              </label>
              <select
                id="auth-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-border rounded-lg bg-surface focus:border-primary focus:outline-none"
              >
                <option value="member">Team Member (update assigned task status)</option>
                <option value="admin">Administrator (create, assign, edit, delete tasks)</option>
              </select>
            </div>
          )}

          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login' ? 'Sign in to workspace' : 'Create account'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-border">
          <p className="text-xs font-medium text-muted mb-2.5">Seeded demo accounts</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo('admin@taskpulse.dev', 'Admin123!')}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border hover:bg-slate-50 text-ink text-left transition-colors"
            >
              <div className="font-semibold">Admin</div>
              <div className="text-muted truncate">admin@taskpulse.dev</div>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('rohan@taskpulse.dev', 'Member123!')}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border hover:bg-slate-50 text-ink text-left transition-colors"
            >
              <div className="font-semibold">Team Member</div>
              <div className="text-muted truncate">rohan@taskpulse.dev</div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
