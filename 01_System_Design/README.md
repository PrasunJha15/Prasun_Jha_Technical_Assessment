# Task 1: Healthcare appointment booking system design

This design targets 10,000 daily active users (DAU) and guarantees zero double bookings under concurrent load.

## Requirements and capacity estimation

### Functional scope

1. Patients, doctors, and administrators register and sign in with role-based access control (RBAC).
2. Doctors and administrators manage weekly recurring hours, date-specific time off, and consultation slot durations.
3. Patients browse open slots, book appointments without double booking, reschedule, and cancel; doctors mark visits completed or no-show.
4. An asynchronous worker sends email confirmations, cancellations, reschedule updates, and 24-hour reminders.
5. Administrators onboard verified doctors, adjust schedules, monitor health probes, and review audit logs.

### Capacity math for 10,000 DAU

The user base splits roughly into 9,300 patients, 500 doctors, and 200 administrators. Assuming 25% book or reschedule on a given day, the platform processes around 2,500 bookings per day, or 5,000 total writes per day including cancellations and schedule edits. Read traffic averages 20 page or API requests per active user, giving 200,000 reads per day.

Average throughput sits near 2.3 reads per second and 0.06 writes per second. Morning clinic peaks create 8x to 10x bursts, pushing traffic to 25 to 50 read requests per second and 10 to 20 concurrent write requests per second targeting popular specialist slots. Over five years, 2,500 bookings per day accumulate roughly 4.56 million rows (about 7 GB with indexes), and audit logs plus outbox records add around 15 GB. Keeping the five-year footprint under 30 GB lets a single PostgreSQL primary with one or two read replicas handle the load with full ACID guarantees.

## High-level architecture diagram

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        Web["Patient & Doctor Web App (React / SPA)"]
        AdminUI["Admin Portal"]
    end

    subgraph Edge["Edge & Security"]
        CDN["CDN + WAF + TLS 1.3"]
        LB["Load Balancer / API Gateway (Rate Limiting + JWT Verification)"]
    end

    subgraph App["Stateless Application Tier (Auto-Scaling)"]
        AuthSvc["Auth & Identity Service"]
        BookingSvc["Booking & Availability Service"]
        AdminSvc["Admin & Schedule Service"]
        ReminderCron["Reminder Scheduler (Cron / EventBridge)"]
    end

    subgraph Data["Data & Coordination Tier"]
        Redis[("Redis Cluster\nSlot Read Cache + Distributed Lock")]
        PGPrimary[("PostgreSQL Primary\nACID + GiST Exclusion Constraint")]
        PGReplica[("PostgreSQL Read Replica\nSearch & Slot Listing")]
    end

    subgraph Async["Asynchronous Notification Pipeline"]
        Relay["Outbox Relay Worker"]
        Queue[["Message Queue (SQS / RabbitMQ)"]]
        EmailWorker["Email Worker (Idempotent)"]
        DLQ[["Dead-Letter Queue"]]
        SMTP["Email Provider (AWS SES / SendGrid)"]
    end

    Web & AdminUI --> CDN --> LB
    LB --> AuthSvc & BookingSvc & AdminSvc
    BookingSvc --> Redis
    BookingSvc --> PGPrimary
    BookingSvc --> PGReplica
    AuthSvc --> PGPrimary
    AdminSvc --> PGPrimary
    PGPrimary -->|"WAL Streaming Replication"| PGReplica
    PGPrimary -->|"Transactional Outbox Poll / CDC"| Relay
    Relay --> Queue --> EmailWorker --> SMTP
    EmailWorker -->|"After max retries"| DLQ
    ReminderCron -->|"Scan upcoming T-24h slots"| PGReplica
    ReminderCron --> Queue
```

## Database schema and ER diagram

The full PostgreSQL DDL lives in [`schema.sql`](./schema.sql).

```mermaid
erDiagram
    USERS ||--o| DOCTORS : "has profile (if doctor)"
    USERS ||--o{ APPOINTMENTS : "books as patient"
    USERS ||--o{ AUDIT_LOGS : "performs action"
    DOCTORS ||--o{ DOCTOR_SCHEDULES : "defines weekly hours"
    DOCTORS ||--o{ DOCTOR_TIME_OFF : "blocks leave ranges"
    DOCTORS ||--o{ APPOINTMENTS : "receives booking"
    APPOINTMENTS ||--o{ NOTIFICATION_OUTBOX : "emits events"

    USERS {
        bigint user_id PK
        text email UK
        text password_hash
        text full_name
        text role "patient | doctor | admin"
        boolean is_active
        timestamptz created_at
    }

    DOCTORS {
        bigint doctor_id PK
        bigint user_id FK,UK
        text specialty
        text license_number UK
        smallint slot_duration_mins
        numeric consultation_fee
        text timezone
        boolean is_accepting_bookings
    }

    DOCTOR_SCHEDULES {
        bigint schedule_id PK
        bigint doctor_id FK
        smallint day_of_week "0..6"
        time start_time
        time end_time
        boolean is_active
    }

    DOCTOR_TIME_OFF {
        bigint override_id PK
        bigint doctor_id FK
        tstzrange blocked_range
        text reason
    }

    APPOINTMENTS {
        bigint appointment_id PK
        bigint patient_id FK
        bigint doctor_id FK
        tstzrange slot_range
        text status "HOLD | CONFIRMED | COMPLETED | CANCELLED | NO_SHOW"
        text idempotency_key
        timestamptz hold_expires_at
        timestamptz created_at
    }

    NOTIFICATION_OUTBOX {
        bigint outbox_id PK
        bigint appointment_id FK
        text recipient_email
        text event_type
        jsonb payload
        text status "PENDING | SENT | FAILED"
        smallint retry_count
    }

    AUDIT_LOGS {
        bigint audit_id PK
        bigint actor_user_id FK
        text action
        text resource_type
        text resource_id
        inet ip_address
        jsonb metadata
    }
```

### Schema design rationale

Appointment intervals store UTC bounds in `TSTZRANGE` (`TIMESTAMPTZ`), while recurring doctor hours store wall-clock `TIME` paired with the doctor's IANA `timezone` (such as `Asia/Kolkata` or `America/New_York`) to avoid Daylight Saving Time drift.

Application-level `SELECT` checks fail under race conditions, so `appointments` enforces exclusivity in PostgreSQL using a GiST exclusion constraint:

```sql
CONSTRAINT excl_doctor_no_double_booking
    EXCLUDE USING GIST (doctor_id WITH =, slot_range WITH &&)
    WHERE (status IN ('HOLD', 'CONFIRMED'))
```

If two concurrent transactions book overlapping intervals for the same doctor, PostgreSQL commits only one and rejects the second with SQLSTATE `23P01` (`exclusion_violation`), which the API maps to HTTP `409 Conflict`. Foreign keys (`doctor_id`, `patient_id`) have explicit indexes because PostgreSQL does not auto-index referencing columns, and `LOWER(email)` carries a unique functional index for case-insensitive login.

## Concurrent booking and double-booking prevention

Booking requests pass through three layers. First, clients send a UUID `Idempotency-Key` header, and a unique index on `(patient_id, idempotency_key)` prevents duplicate bookings from double-clicks or mobile retries. Second, the booking service runs `SET lock:slot:{doctorId}:{slotStartISO} {patientId} NX PX 5000` in Redis so 49 of 50 simultaneous clicks fail in under 2 ms with `409 Conflict` before touching database connections. Third, even if Redis restarts, the PostgreSQL transaction verifies that the slot fits inside `doctor_schedules`, avoids `doctor_time_off`, inserts into `appointments` under `excl_doctor_no_double_booking`, and writes both `notification_outbox` and `audit_logs` in one atomic commit.

```mermaid
sequenceDiagram
    autonumber
    actor PatientA as Patient A
    actor PatientB as Patient B
    participant API as Booking Service
    participant Redis as Redis Lock
    participant DB as PostgreSQL Primary

    par Simultaneous requests for Dr. 42 @ 10:00 UTC
        PatientA->>API: POST /appointments (Idempotency-Key: k1)
        PatientB->>API: POST /appointments (Idempotency-Key: k2)
    end

    API->>Redis: SET lock:slot:42:10:00 patientA NX PX 5000
    Redis-->>API: OK (Patient A acquires fast lock)

    API->>Redis: SET lock:slot:42:10:00 patientB NX PX 5000
    Redis-->>API: NIL (fast fail)
    API-->>PatientB: 409 Conflict (Slot no longer available)

    API->>DB: BEGIN TRANSACTION
    API->>DB: Verify doctor schedule & no time-off overlap
    API->>DB: INSERT INTO appointments (doctor_id=42, slot_range=[10:00,10:30), status='CONFIRMED')
    Note over DB: GiST EXCLUDE constraint guarantees atomic exclusivity
    API->>DB: INSERT INTO notification_outbox (BOOKING_CONFIRMED)
    API->>DB: COMMIT
    DB-->>API: 201 Created
    API->>Redis: DEL cache:slots:42:date
    API-->>PatientA: 201 Created + Appointment JSON
```

If a checkout flow requires payment confirmation before finalizing, step one inserts status `HOLD` with `hold_expires_at = now() + interval '10 minutes'`, step two updates `HOLD` to `CONFIRMED` on payment webhook, and a 60-second sweeper marks expired holds as `CANCELLED` to release the slot.

## API architecture and specifications

All endpoints sit under `/api/v1`, accept and return `application/json`, and expect `Authorization: Bearer <JWT>` on authenticated routes.

| Domain | Method and path | Role | Purpose | Status codes |
|---|---|---|---|---|
| Auth | `POST /auth/register` | Public | Register patient account | `201`, `400`, `409` |
| Auth | `POST /auth/login` | Public | Issue 15m JWT access token and 7d HTTP-only refresh cookie | `200`, `401`, `429` |
| Auth | `POST /auth/refresh` | Refresh Cookie | Rotate refresh token and issue new access token | `200`, `401` |
| Doctors | `GET /doctors?specialty=&date=` | Authenticated | Search verified doctors | `200` |
| Doctors | `GET /doctors/:id/slots?date=YYYY-MM-DD` | Authenticated | Compute free slots (`schedules - time_off - active appointments`) | `200`, `404` |
| Doctor or Admin | `PUT /doctors/:id/schedules` | Doctor (self) or Admin | Upsert weekly schedule windows | `200`, `400`, `403` |
| Doctor or Admin | `POST /doctors/:id/time-off` | Doctor (self) or Admin | Block date or time range | `201`, `403`, `409` |
| Bookings | `POST /appointments` | Patient | Book slot with `Idempotency-Key` header | `201`, `400`, `409`, `422` |
| Bookings | `GET /appointments/me` | Patient or Doctor | List user's upcoming and past appointments (cursor paginated) | `200` |
| Bookings | `PATCH /appointments/:id/cancel` | Owner, Doctor, or Admin | Cancel appointment and enqueue notification | `200`, `403`, `404`, `409` |
| Bookings | `PATCH /appointments/:id/reschedule` | Owner or Admin | Atomically move to new slot in one transaction | `200`, `403`, `409` |
| Doctor | `PATCH /appointments/:id/status` | Assigned Doctor | Mark `COMPLETED` or `NO_SHOW` | `200`, `403`, `409` |
| Admin | `POST /admin/doctors` | Admin | Create and verify doctor profile | `201`, `403`, `409` |
| Ops | `GET /health` | Public | Liveness and DB/Redis readiness probe | `200`, `503` |

### Sample booking call (`POST /api/v1/appointments`)

Request headers:
```http
Authorization: Bearer <jwt_token>
Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d
Content-Type: application/json
```

Request body:
```json
{
  "doctorId": 42,
  "slotStart": "2026-12-18T10:00:00Z",
  "slotEnd": "2026-12-18T10:30:00Z",
  "reasonForVisit": "Follow-up consultation for blood pressure review"
}
```

Response (`201 Created`):
```json
{
  "appointmentId": 90412,
  "doctorId": 42,
  "patientId": 1088,
  "slotStart": "2026-12-18T10:00:00Z",
  "slotEnd": "2026-12-18T10:30:00Z",
  "status": "CONFIRMED",
  "createdAt": "2026-12-16T17:35:00Z"
}
```

Conflict response (`409 Conflict`):
```json
{
  "error": {
    "code": "SLOT_UNAVAILABLE",
    "message": "The requested time slot is already booked or blocked.",
    "retryable": false
  }
}
```

## Email notification system

Calling SMTP or SES directly inside `POST /appointments` adds 500 to 2,000 ms of latency and risks sending an email for a rolled-back transaction or losing notifications if the API crashes. Instead, the booking transaction inserts a `PENDING` row into `notification_outbox` alongside the appointment. A relay worker polls pending rows with `SELECT ... FOR UPDATE SKIP LOCKED` and publishes jobs to SQS or RabbitMQ. An idempotent consumer renders the template (`BOOKING_CONFIRMED`, `BOOKING_CANCELLED`, `BOOKING_RESCHEDULED`, or `REMINDER_24H`) and sends through AWS SES or SendGrid keyed by `outbox_id`. Retries use exponential backoff (`10s`, `60s`, `300s`, `1800s`) and move to a dead-letter queue after five failures. An hourly scheduler scans `CONFIRMED` appointments starting within 23 to 24 hours to queue `REMINDER_24H` events.

## Scalability, security, and trade-offs

Stateless API pods scale horizontally behind the load balancer. Read-heavy endpoints (`GET /doctors`, `GET /doctors/:id/slots`) query the PostgreSQL read replica and a 60-second Redis cache invalidated on writes, while PgBouncer pools transactions to prevent connection exhaustion. Beyond 100,000 DAU, `appointments` and `audit_logs` can move to quarterly range partitions and Redis can shard by `doctor_id`.

Passwords use Argon2id (or bcrypt cost 12) paired with 15-minute `RS256` JWT access tokens and rotating `HttpOnly`, `Secure`, `SameSite=Strict` refresh cookies. Object-level authorization restricts patients to their own `patient_id` and doctors to their own `doctor_id`. Traffic uses TLS 1.3 in transit, AES-256 encryption at rest with separate backup KMS keys, Redis sliding-window rate limits (5 login attempts per minute, 20 booking attempts per minute), and immutable `audit_logs`. Emails and logs omit `reason_for_visit` so protected health details never leak into external mail logs.

| Decision | Chosen approach | Alternative rejected | Reason |
|---|---|---|---|
| Primary database | PostgreSQL with GiST `EXCLUDE` | MongoDB or DynamoDB | Engine-level range overlap exclusion stops double booking atomically without distributed two-phase locks. |
| Concurrency lock | Redis fast lock plus DB constraint | Redis lock alone | Redis failovers can drop locks; the DB constraint keeps exclusivity intact while Redis sheds burst contention. |
| Email dispatch | Transactional outbox plus queue | Synchronous SMTP call | Keeps booking latency predictable and binds email creation to the booking transaction. |
| Service topology | Modular monolith plus async worker | Eight or more microservices | Suits 10,000 DAU with lower network latency and simpler transactions while keeping clean module boundaries. |
