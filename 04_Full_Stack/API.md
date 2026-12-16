# TaskPulse REST API Reference

**Base URL:** `http://localhost:4000/api`  
**Auth Scheme:** `Authorization: Bearer <jwt_token>`  
**Error Envelope:**
```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Only administrators can create and assign tasks"
  }
}
```

---

## Endpoints

### Health
- `GET /health` → `200 OK` `{ "status": "ok", "service": "taskpulse-backend", "version": "1.0.0" }`

### Authentication
| Method | Path | Auth | Body | Success |
|---|---|---|---|---|
| `POST` | `/auth/register` | Public | `{ name, email, password (min 8), role?: "admin" \| "member" }` | `201` `{ token, user }` |
| `POST` | `/auth/login` | Public | `{ email, password }` | `200` `{ token, user }` |
| `GET` | `/auth/me` | JWT | — | `200` `{ user }` |

### Users
| Method | Path | Auth | Purpose | Success |
|---|---|---|---|---|
| `GET` | `/users` | Admin JWT | List team members and admins for task assignment | `200` `{ users: [...] }` |

### Tasks & Statistics
| Method | Path | Auth | Purpose | Success |
|---|---|---|---|---|
| `GET` | `/tasks/stats` | JWT | Dashboard totals (`total`, `pending`, `inProgress`, `completed`, `completionRate`, `byAssignee`). Scoped to assigned tasks for `member`. | `200` `{ stats }` |
| `GET` | `/tasks` | JWT | List tasks with optional `?status=&priority=&assignedTo=&search=`. Members see only their assigned tasks. | `200` `{ tasks }` |
| `POST` | `/tasks` | Admin JWT | Create & assign task (`title`, `description`, `status`, `priority`, `dueDate`, `assignedTo`) | `201` `{ task }` |
| `PATCH` | `/tasks/:id` | Admin or Assigned Member | Admins can edit all fields; assigned members can update `status` (`Pending` \| `In Progress` \| `Completed`) | `200` `{ task }` |
| `DELETE` | `/tasks/:id` | Admin JWT | Delete task | `204` No Content |
