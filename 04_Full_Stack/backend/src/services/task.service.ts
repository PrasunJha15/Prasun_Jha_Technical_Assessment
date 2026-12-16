import type { DataStore, TaskFilter } from '../db/repository.js';
import type { DashboardStats, JwtUserPayload, TaskPriority, TaskRecord, TaskStatus } from '../types/index.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../utils/errors.js';

export class TaskService {
  constructor(private readonly store: DataStore) {}

  async listTasks(actor: JwtUserPayload, filter: TaskFilter): Promise<TaskRecord[]> {
    const effectiveFilter: TaskFilter = {
      ...filter,
      assignedTo: actor.role === 'member' ? actor.sub : filter.assignedTo,
    };
    return this.store.listTasks(effectiveFilter);
  }

  async getStats(actor: JwtUserPayload): Promise<DashboardStats> {
    const tasks = await this.listTasks(actor, {});
    const total = tasks.length;
    let pending = 0;
    let inProgress = 0;
    let completed = 0;

    const assigneeMap = new Map<string, { userId: number | null; name: string; total: number; completed: number }>();

    for (const task of tasks) {
      if (task.status === 'Pending') pending++;
      else if (task.status === 'In Progress') inProgress++;
      else if (task.status === 'Completed') completed++;

      const key = task.assignedTo !== null ? String(task.assignedTo) : 'unassigned';
      const current = assigneeMap.get(key) ?? {
        userId: task.assignedTo,
        name: task.assigneeName ?? 'Unassigned',
        total: 0,
        completed: 0,
      };
      current.total += 1;
      if (task.status === 'Completed') current.completed += 1;
      assigneeMap.set(key, current);
    }

    const completionRate = total === 0 ? 0 : Math.round((completed / total) * 100);
    const byAssignee = Array.from(assigneeMap.values()).sort((a, b) => b.total - a.total);

    return { total, pending, inProgress, completed, completionRate, byAssignee };
  }

  async createTask(
    actor: JwtUserPayload,
    input: {
      title: string;
      description?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      dueDate?: string | null;
      assignedTo?: number | null;
    }
  ): Promise<TaskRecord> {
    if (actor.role !== 'admin') {
      throw new ForbiddenError('Only administrators can create and assign tasks');
    }

    if (input.assignedTo !== null && input.assignedTo !== undefined) {
      const targetUser = await this.store.findUserById(input.assignedTo);
      if (!targetUser) {
        throw new ValidationError('Assigned team member does not exist');
      }
    }

    return this.store.createTask({
      title: input.title.trim(),
      description: (input.description ?? '').trim(),
      status: input.status ?? 'Pending',
      priority: input.priority ?? 'Medium',
      dueDate: input.dueDate ?? null,
      assignedTo: input.assignedTo ?? null,
      createdBy: actor.sub,
    });
  }

  async updateTask(
    actor: JwtUserPayload,
    taskId: number,
    updates: {
      title?: string;
      description?: string;
      status?: TaskStatus;
      priority?: TaskPriority;
      dueDate?: string | null;
      assignedTo?: number | null;
    }
  ): Promise<TaskRecord> {
    const existing = await this.store.findTaskById(taskId);
    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    if (actor.role === 'member') {
      if (existing.assignedTo !== actor.sub) {
        throw new ForbiddenError('You can only update tasks assigned to you');
      }
      const hasAdminOnlyFields =
        updates.title !== undefined ||
        updates.description !== undefined ||
        updates.priority !== undefined ||
        updates.dueDate !== undefined ||
        updates.assignedTo !== undefined;

      if (hasAdminOnlyFields || updates.status === undefined) {
        throw new ForbiddenError('Team members can only update task status');
      }

      const updated = await this.store.updateTask(taskId, { status: updates.status });
      if (!updated) throw new NotFoundError('Task not found');
      return updated;
    }

    if (updates.assignedTo !== undefined && updates.assignedTo !== null) {
      const targetUser = await this.store.findUserById(updates.assignedTo);
      if (!targetUser) {
        throw new ValidationError('Assigned team member does not exist');
      }
    }

    const updated = await this.store.updateTask(taskId, {
      ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
      ...(updates.description !== undefined ? { description: updates.description.trim() } : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
      ...(updates.dueDate !== undefined ? { dueDate: updates.dueDate } : {}),
      ...(updates.assignedTo !== undefined ? { assignedTo: updates.assignedTo } : {}),
    });

    if (!updated) throw new NotFoundError('Task not found');
    return updated;
  }

  async deleteTask(actor: JwtUserPayload, taskId: number): Promise<void> {
    if (actor.role !== 'admin') {
      throw new ForbiddenError('Only administrators can delete tasks');
    }
    const deleted = await this.store.deleteTask(taskId);
    if (!deleted) {
      throw new NotFoundError('Task not found');
    }
  }
}
