import type { DashboardStats, UserRole } from '../types';

interface StatsStripProps {
  stats: DashboardStats | null;
  loading: boolean;
  role: UserRole;
}

export function StatsStrip({ stats, loading, role }: StatsStripProps) {
  if (loading || !stats) {
    return (
      <section aria-label="Task statistics loading" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-surface border border-border rounded-xl p-4 h-24 animate-pulse" />
        ))}
      </section>
    );
  }

  const metrics = [
    { label: 'Total tasks', value: stats.total, hint: `${stats.completionRate}% completed` },
    { label: 'Pending', value: stats.pending, hint: 'Waiting to start', dotClass: 'bg-amber-500' },
    { label: 'In Progress', value: stats.inProgress, hint: 'Active execution', dotClass: 'bg-blue-600' },
    { label: 'Completed', value: stats.completed, hint: 'Verified done', dotClass: 'bg-emerald-600' },
  ];

  return (
    <section aria-label="Task statistics" className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {metrics.map((m) => (
          <div key={m.label} className="bg-surface border border-border rounded-xl p-4">
            <div className="flex items-center justify-between text-sm text-muted">
              <span>{m.label}</span>
              {m.dotClass && <span className={`w-2 h-2 rounded-full ${m.dotClass}`} aria-hidden="true" />}
            </div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-ink tabular-nums">{m.value}</div>
            <div className="mt-1 text-xs text-muted tabular-nums">{m.hint}</div>
          </div>
        ))}
      </div>

      {role === 'admin' && stats.byAssignee.length > 0 && (
        <div className="bg-surface border border-border rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-sm font-semibold text-ink">Workload by team member</h2>
            <span className="text-xs text-muted tabular-nums">
              Overall completion: {stats.completionRate}%
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {stats.byAssignee.map((entry) => {
              const pct = entry.total === 0 ? 0 : Math.round((entry.completed / entry.total) * 100);
              return (
                <div key={entry.name} className="border border-border rounded-lg px-3 py-2.5 bg-slate-50/60">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-ink truncate">{entry.name}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {entry.completed}/{entry.total} done
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full transition-all duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
