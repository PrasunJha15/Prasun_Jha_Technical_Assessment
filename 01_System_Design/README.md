# Task 1 — Healthcare Appointment Booking System Design

**Target Scale:** 10,000 Daily Active Users (DAU) | **Core Guarantee:** Zero double bookings under concurrent load

---

## 1. Requirements & Capacity Estimation

### Functional Requirements
1. **Authentication & RBAC:** Secure registration/login for Patients, Doctors, and Administrators.
2. **Doctor Availability Management:** Recurring weekly hours, date-specific time-off overrides, configurable consultation slot durations.
3. **Appointment Lifecycle:** Browse available slots, book with double-booking protection, reschedule, cancel, and mark completion/no-show.
4. **Email Notifications:** Reliable asynchronous confirmations, cancellations, reschedules, and automated 24-hour reminders.
5. **Admin Controls:** Onboard/verify doctors, manage schedules, monitor system health, and inspect audit trails.

### Non-Functional & Capacity Math (10,000 DAU)
- **Daily Active Users:** 10,000 DAU (approx. 9,300 patients, 500 doctors, 200 admins/staff).
- **Daily Bookings:** Assume 25% book/reschedule daily → ~2,500 write bookings/day (~5,000 total write mutations/day including cancellations & schedule edits).
- **Read Traffic (Browsing Slots & Profiles):** ~20 page/API reads per DAU → 200,000 reads/day.
- **Traffic Distribution & Peak QPS:**
  - Average QPS: ~2.3 reads/s, ~0.06 writes/s.
  - Peak morning clinic hours (8x–10x burst + hot-slot contention when a popular specialist opens slots): **~25–50 read RPS**, **~10–20 concurrent write attempts/sec** targeting the *same* doctor slot.
- **Storage Estimate (5-year horizon):**
  - ~2,500 appointments/day × 1,825 days ≈ 4.56M appointment rows (~1.5 KB/row with indexes) ≈ **~7 GB**.
  - Audit logs + notification outbox ≈ **~15 GB**.
  - Total primary database footprint over 5 years: **< 30 GB** — comfortably served by a single primary PostgreSQL instance with 1–2 read replicas, keeping operational complexity low while giving strict ACID guarantees.

---

## 2. High-Level Architecture Diagram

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

---

## 3. Database Schema & ER Diagram

The complete executable PostgreSQL DDL is provided in [`schema.sql`](./schema.sql).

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

### Schema Design Rationale
- **Timezone Safety:** All appointment intervals use `TSTZRANGE` (`TIMESTAMPTZ` bounds stored in UTC) while doctor recurring schedules store wall-clock `TIME` + doctor's IANA `timezone` (e.g., `Asia/Kolkata`, `America/New_York`) to avoid Daylight Saving Time drift.
- **Engine-Enforced Uniqueness:** Instead of relying solely on application-level `SELECT` checks (which fail under race conditions), `appointments` defines a PostgreSQL GiST exclusion constraint:
  ```sql
  CONSTRAINT excl_doctor_no_double_booking
      EXCLUDE USING GIST (doctor_id WITH =, slot_range WITH &&)
      WHERE (status IN ('HOLD', 'CONFIRMED'))
  ```
  If two concurrent transactions attempt to book overlapping intervals for the same doctor, PostgreSQL guarantees **at most one succeeds** and the second fails with SQLSTATE `23P01` (`exclusion_violation`), mapped cleanly to HTTP `409 Conflict`.
- **Manual FK & Expression Indexes:** Foreign keys (`doctor_id`, `patient_id`) are explicitly indexed; `LOWER(email)` has a unique functional index for case-insensitive login.

---

## 4. Concurrent Booking & Double-Booking Prevention

### Three-Layer Concurrency Strategy

1. **Idempotency Layer (`Idempotency-Key` header):**
   Clients send a UUID `Idempotency-Key` per booking attempt. A unique index on `(patient_id, idempotency_key)` prevents duplicate bookings caused by double-clicks or mobile network retries.
2. **Fast Contention Filter (Redis Short-TTL Hold Lock):**
   Before hitting the database, the service attempts `SET lock:slot:{doctorId}:{slotStartISO} {patientId} NX PX 5000`. Under extreme hot-slot spikes (e.g., 50 patients clicking the same slot simultaneously), 49 fail fast in <2 ms with `409 Conflict` without saturating PostgreSQL connections.
3. **Database Authoritative Guarantee (ACID Transaction + GiST Exclusion):**
   Even if Redis restarts or a lock expires mid-flight, PostgreSQL validates:
   - Doctor exists & `is_accepting_bookings = TRUE`.
   - Requested `slot_range` falls inside an active `doctor_schedules` window and does not overlap `doctor_time_off`.
   - `INSERT INTO appointments ...` succeeds under the `excl_doctor_no_double_booking` GiST constraint, and in the **same transaction** inserts a `BOOKING_CONFIRMED` row into `notification_outbox` and an entry into `audit_logs`.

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

### Hold Expiry (Optional Checkout/Payment Flow)
If the platform requires payment confirmation before finalizing:
- Step 1 inserts status `HOLD` with `hold_expires_at = now() + interval '10 minutes'`.
- Step 2 transitions `HOLD → CONFIRMED` on payment webhook.
- A background sweeper marks expired `HOLD` rows (`hold_expires_at < now()`) as `CANCELLED` every 60 seconds, immediately releasing the slot.

---

## 5. API Architecture & Specifications

**Base URL:** `/api/v1` | **Content-Type:** `application/json` | **Auth:** `Authorization: Bearer <JWT>`

### Endpoints Overview

| Domain | Method & Path | Auth / Role | Purpose | Status Codes |
|---|---|---|---|---|
| **Auth** | `POST /auth/register` | Public | Register patient account | `201`, `400`, `409` |
| **Auth** | `POST /auth/login` | Public | Issue JWT access (15m) + HTTP-only refresh cookie (7d) | `200`, `401`, `429` |
| **Auth** | `POST /auth/refresh` | Refresh Cookie | Rotate refresh token & issue new access token | `200`, `401` |
| **Doctors** | `GET /doctors?specialty=&date=` | Authenticated | Search verified doctors | `200` |
| **Doctors** | `GET /doctors/:id/slots?date=YYYY-MM-DD` | Authenticated | Compute free slots (`schedules - time_off - active appointments`) | `200`, `404` |
| **Doctor/Admin** | `PUT /doctors/:id/schedules` | Doctor (self) / Admin | Upsert weekly schedule windows | `200`, `400`, `403` |
| **Doctor/Admin** | `POST /doctors/:id/time-off` | Doctor (self) / Admin | Block date/time range (leaves/holidays) | `201`, `403`, `409` |
| **Bookings** | `POST /appointments` | Patient | Book slot (requires `Idempotency-Key` header) | `201`, `400`, `409`, `422` |
| **Bookings** | `GET /appointments/me` | Patient / Doctor | List user's upcoming & past appointments (cursor paginated) | `200` |
| **Bookings** | `PATCH /appointments/:id/cancel` | Patient (owner) / Doctor / Admin | Cancel appointment & enqueue notification | `200`, `403`, `404`, `409` |
| **Bookings** | `PATCH /appointments/:id/reschedule` | Patient (owner) / Admin | Atomically move to new slot within single DB transaction | `200`, `403`, `409` |
| **Doctor** | `PATCH /appointments/:id/status` | Doctor (assigned) | Mark `COMPLETED` or `NO_SHOW` | `200`, `403`, `409` |
| **Admin** | `POST /admin/doctors` | Admin | Create/verify doctor profile | `201`, `403`, `409` |
| **Ops** | `GET /health` | Public | Liveness & DB/Redis readiness probe | `200`, `503` |

### Sample Request & Response (`POST /api/v1/appointments`)

**Request Headers:**
```http
Authorization: Bearer <jwt_token>
Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d
Content-Type: application/json
```

**Request Body:**
```json
{
  "doctorId": 42,
  "slotStart": "2026-12-18T10:00:00Z",
  "slotEnd": "2026-12-18T10:30:00Z",
  "reasonForVisit": "Follow-up consultation for blood pressure review"
}
```

**Success (`201 Created`):**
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

**Double-Booking Conflict (`409 Conflict`):**
```json
{
  "error": {
    "code": "SLOT_UNAVAILABLE",
    "message": "The requested time slot is already booked or blocked.",
    "retryable": false
  }
}
```

---

## 6. Email Notification System (Transactional Outbox Pattern)

Calling an external SMTP/SES API directly inside the `POST /appointments` request handler creates two failure modes: slow request latency (500–2,000 ms) and split-brain state (booking commits but email fails, or email sends before transaction rolls back).

**Solution:**
1. **Atomic Enqueue:** The booking transaction writes both the `appointments` row and a `PENDING` row in `notification_outbox`.
2. **Outbox Relay → Queue:** A lightweight relay polls `notification_outbox` (`SELECT ... FOR UPDATE SKIP LOCKED`) and publishes jobs to SQS/RabbitMQ.
3. **Idempotent Email Worker:** Consumes jobs, renders templates (`BOOKING_CONFIRMED`, `BOOKING_CANCELLED`, `BOOKING_RESCHEDULED`, `REMINDER_24H`), and dispatches via AWS SES/SendGrid using `outbox_id` as a deduplication key.
4. **Retries & DLQ:** Exponential backoff (`10s, 60s, 300s, 1800s`). After 5 failures, the message moves to a Dead-Letter Queue (DLQ) with alerting so operations can inspect bounces without losing user bookings.
5. **Scheduled Reminders:** An hourly cron queries upcoming `CONFIRMED` appointments starting in `[now + 23h, now + 24h]` (not yet reminded) and inserts `REMINDER_24H` outbox events.

---

## 7. Scalability, Security & Technical Justifications

### Scalability Path
- **Stateless API Tier:** All session state lives in signed JWTs / Redis; API pods scale horizontally behind an Application Load Balancer.
- **Read/Write Split & Caching:** Doctor search and `GET /doctors/:id/slots` hit the PostgreSQL read replica + Redis cache (`TTL = 60s`, explicitly invalidated on booking/cancellation/schedule update).
- **Connection Pooling:** PgBouncer in transaction-pooling mode prevents connection exhaustion during concurrent booking bursts.
- **Growth Beyond 10,000 DAU (100K+ DAU):** Partition `appointments` and `audit_logs` by range on `created_at` / `lower(slot_range)` (quarterly partitions) and shard Redis by `doctor_id`.

### Data Security & Healthcare Compliance (HIPAA / GDPR Readiness)
- **Authentication:** Passwords hashed with Argon2id (or bcrypt cost 12); short-lived JWTs (15 min, `RS256` asymmetric signing) + HTTP-only `Secure` `SameSite=Strict` refresh tokens with rotation and revocation list in Redis.
- **Authorization:** Strict object-level authorization (BOLA protection) — patients can only view/cancel their own `patient_id` appointments; doctors only see appointments assigned to their `doctor_id`.
- **Transport & Storage Encryption:** TLS 1.3 everywhere in transit; AES-256 disk/volume encryption at rest; separate KMS keys for database backups.
- **PHI Minimization in Logs & Emails:** Never include sensitive medical notes (`reason_for_visit`) in email notifications or application logs—emails only include doctor name, clinic/video link, and date/time.
- **Rate Limiting & Abuse Protection:** Per-IP + per-user sliding window limits in Redis (e.g., 5 login attempts/min, 20 booking attempts/min per account) and WAF rules against credential stuffing.
- **Auditability:** Immutable `audit_logs` table records every authentication event, appointment state change, and admin action with actor ID, timestamp, and IP.

---

## 8. Key Trade-Offs Summary

| Decision | Chosen Approach | Alternative Rejected | Why |
|---|---|---|---|
| **Primary Database** | PostgreSQL + GiST `EXCLUDE` | MongoDB / DynamoDB | Native range overlap exclusion guarantees zero double-booking atomically without fragile distributed 2PC. |
| **Concurrency Lock** | Redis fast lock + DB constraint | Redis lock alone | Redis alone can lose locks on failover; DB constraint is the unbreakable invariant, while Redis sheds burst load. |
| **Email Dispatch** | Transactional Outbox + Queue | Synchronous SMTP call | Prevents slow API responses and guarantees booking-to-notification consistency. |
| **Service Topology** | Modular Monolith (Auth, Booking, Admin modules) + Async Worker | 8+ Microservices | Right-sized for 10,000 DAU: avoids network latency and distributed transaction overhead while keeping clear module boundaries for future extraction. |
