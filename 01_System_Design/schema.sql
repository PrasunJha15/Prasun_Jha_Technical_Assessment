-- Healthcare Consultation & Appointment Booking System
-- PostgreSQL 16+ Reference Schema
-- Prevents overlapping active bookings at the database engine level using GiST exclusion constraints.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Users (Patients, Doctors, Administrators)
CREATE TABLE users (
    user_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email          TEXT NOT NULL,
    password_hash  TEXT NOT NULL,
    full_name      TEXT NOT NULL CHECK (LENGTH(full_name) BETWEEN 2 AND 120),
    phone          TEXT,
    role           TEXT NOT NULL CHECK (role IN ('patient', 'doctor', 'admin')),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_users_email_lower ON users (LOWER(email));
CREATE INDEX idx_users_role ON users (role) WHERE is_active = TRUE;

-- 2. Doctor Profiles
CREATE TABLE doctors (
    doctor_id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id              BIGINT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    specialty            TEXT NOT NULL,
    license_number       TEXT NOT NULL UNIQUE,
    slot_duration_mins   SMALLINT NOT NULL DEFAULT 30 CHECK (slot_duration_mins IN (15, 20, 30, 45, 60)),
    consultation_fee     NUMERIC(10, 2) NOT NULL CHECK (consultation_fee >= 0),
    timezone             TEXT NOT NULL DEFAULT 'UTC',
    is_accepting_bookings BOOLEAN NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_doctors_specialty ON doctors (specialty) WHERE is_accepting_bookings = TRUE;

-- 3. Weekly Recurring Availability Windows
CREATE TABLE doctor_schedules (
    schedule_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doctor_id      BIGINT NOT NULL REFERENCES doctors(doctor_id) ON DELETE CASCADE,
    day_of_week    SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sunday .. 6=Saturday
    start_time     TIME NOT NULL,
    end_time       TIME NOT NULL,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    CHECK (end_time > start_time)
);

CREATE INDEX idx_doctor_schedules_lookup ON doctor_schedules (doctor_id, day_of_week) WHERE is_active = TRUE;

-- 4. Date-Specific Availability Overrides / Leaves
CREATE TABLE doctor_time_off (
    override_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    doctor_id      BIGINT NOT NULL REFERENCES doctors(doctor_id) ON DELETE CASCADE,
    blocked_range  TSTZRANGE NOT NULL,
    reason         TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (NOT isempty(blocked_range))
);

CREATE INDEX idx_doctor_time_off_range ON doctor_time_off USING GIST (doctor_id, blocked_range);

-- 5. Appointments (Double-booking prevented atomically via GiST EXCLUDE constraint)
CREATE TABLE appointments (
    appointment_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    patient_id      BIGINT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    doctor_id       BIGINT NOT NULL REFERENCES doctors(doctor_id) ON DELETE RESTRICT,
    slot_range      TSTZRANGE NOT NULL,
    status          TEXT NOT NULL DEFAULT 'CONFIRMED'
                    CHECK (status IN ('HOLD', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW')),
    idempotency_key TEXT NOT NULL,
    reason_for_visit TEXT CHECK (LENGTH(reason_for_visit) <= 500),
    hold_expires_at TIMESTAMPTZ,
    cancelled_by    BIGINT REFERENCES users(user_id),
    cancellation_reason TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (NOT isempty(slot_range)),
    -- Core double-booking prevention: two active appointments for the same doctor cannot overlap in time
    CONSTRAINT excl_doctor_no_double_booking
        EXCLUDE USING GIST (
            doctor_id WITH =,
            slot_range WITH &&
        )
        WHERE (status IN ('HOLD', 'CONFIRMED'))
);

CREATE UNIQUE INDEX uq_appointments_idempotency ON appointments (patient_id, idempotency_key);
CREATE INDEX idx_appointments_patient_time ON appointments (patient_id, lower(slot_range) DESC);
CREATE INDEX idx_appointments_doctor_time ON appointments (doctor_id, lower(slot_range));
CREATE INDEX idx_appointments_active_holds ON appointments (hold_expires_at) WHERE status = 'HOLD';

-- 6. Transactional Outbox for Reliable Email Notifications
CREATE TABLE notification_outbox (
    outbox_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    appointment_id  BIGINT NOT NULL REFERENCES appointments(appointment_id) ON DELETE CASCADE,
    recipient_email TEXT NOT NULL,
    event_type      TEXT NOT NULL CHECK (event_type IN ('BOOKING_CONFIRMED', 'BOOKING_CANCELLED', 'BOOKING_RESCHEDULED', 'REMINDER_24H')),
    payload         JSONB NOT NULL,
    status          TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SENT', 'FAILED')),
    retry_count     SMALLINT NOT NULL DEFAULT 0,
    next_retry_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_at         TIMESTAMPTZ
);

CREATE INDEX idx_outbox_pending ON notification_outbox (next_retry_at) WHERE status = 'PENDING';

-- 7. Security & Compliance Audit Logs
CREATE TABLE audit_logs (
    audit_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_user_id   BIGINT REFERENCES users(user_id) ON DELETE SET NULL,
    action          TEXT NOT NULL,
    resource_type   TEXT NOT NULL,
    resource_id     TEXT NOT NULL,
    ip_address      INET,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_user_id, created_at DESC);
CREATE INDEX idx_audit_logs_resource ON audit_logs (resource_type, resource_id);
