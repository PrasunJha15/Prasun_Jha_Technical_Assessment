# TaskPulse REST API reference

All endpoints under `/api` sit at `http://localhost:4000/api` and expect `Authorization: Bearer <jwt_token>` on protected routes. Errors use a structured envelope:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Only administrators can create and assign tasks"
  }
}
```

## Health

`GET /health` returns `200 OK` with `{"status":"ok","service":"taskpulse-backend","version":"1.0.0"}`.

## Authentication

| Method | Path | Access | Request body | Success response |
|---|---|---|---|---|
| `POST` | `/auth/register` | Public | `{ name, email, password (min 8), role?: "admin" \| "member" }` | `201` `{ token, user }` |
| `POST` | `/auth/login` | Public | `{ email, password }` | `200` `{ token, user }` |
| `GET` | `/auth/me` | JWT | None | `200` `{ user }` |

## Users

| Method | Path | Access | Purpose | Success response |
|---|---|---|---|---|
| `GET` | `/users` | Admin JWT | List users for task assignment | `200` `{ users: [...] }` |

## Tasks and statistics

| Method | Path | Access | Purpose | Success response |
|---|---|---|---|---|
| `GET` | `/tasks/stats` | JWT | Dashboard totals (`total`, `pending`, `inProgress`, `completed`, `completionRate`, `byAssignee`); scoped to assigned tasks for `member` | `200` `{ stats }` |
| `GET` | `/tasks` | JWT | List tasks with optional `?status=&priority=&assignedTo=&search=`; `member` sees only assigned tasks | `200` `{ tasks }` |
| `POST` | `/tasks` | Admin JWT | Create and assign a task (`title`, `description`, `status`, `priority`, `dueDate`, `assignedTo`) | `201` `{ task }` |
| `PATCH` | `/tasks/:id` | Admin or Assigned Member | Admins can update any field; assigned members can update `status` (`Pending`, `In Progress`, or `Completed`) | `200` `{ task }` |
| `DELETE` | `/tasks/:id` | Admin JWT | Delete a task | `204` No Content |
