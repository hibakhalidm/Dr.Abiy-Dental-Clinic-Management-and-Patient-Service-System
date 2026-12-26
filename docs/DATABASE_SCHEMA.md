# Database schema

The Prisma models in `prisma/schema.prisma` preserve the proposal’s patient, dentist, service, schedule, appointment, payment, and queue relationships. They add the records needed for role-based access, billing, patient-visible treatment history, notifications, feedback, reset flows, and audits.

## ER diagram

The proposal’s `Patient`, `Dentist`, `Service`, `DentistSchedule`, `Appointment`, `Payment`, and `Queue` are represented by the models below. `DoctorSchedule` stores recurring weekday shifts; `AppointmentSlot` stores generated dates and capacity.

```mermaid
erDiagram
    USER ||--o| PATIENT_PROFILE : has
    USER ||--o| STAFF_PROFILE : has
    USER ||--o| DOCTOR : signs_in_as
    USER ||--o{ SESSION : owns
    USER ||--o{ PASSWORD_RESET_TOKEN : resets
    USER ||--o{ APPOINTMENT : books
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ AUDIT_LOG : performs

    DEPARTMENT ||--o{ DOCTOR : groups
    DOCTOR ||--o{ DOCTOR_SCHEDULE : works
    DOCTOR ||--o{ APPOINTMENT_SLOT : offers
    DOCTOR ||--o{ APPOINTMENT : sees
    SERVICE ||--o{ APPOINTMENT : selected_for
    APPOINTMENT_SLOT ||--o{ APPOINTMENT : reserves

    APPOINTMENT ||--o| QUEUE_ENTRY : checks_in_to
    APPOINTMENT ||--o| DENTAL_VISIT : records
    APPOINTMENT ||--o| INVOICE : billed_by
    APPOINTMENT ||--o| FEEDBACK : receives
    USER ||--o{ DENTAL_VISIT : patient
    DOCTOR ||--o{ DENTAL_VISIT : provides
    USER ||--o{ DENTAL_VISIT : records

    USER ||--o{ INVOICE : patient
    USER ||--o{ INVOICE : creates
    INVOICE ||--|{ INVOICE_ITEM : contains
    SERVICE o|--o{ INVOICE_ITEM : snapshots
    INVOICE ||--o{ PAYMENT : paid_by
    APPOINTMENT o|--o{ PAYMENT : may_charge
    PAYMENT ||--o{ PAYMENT_EVENT : receives
    USER ||--o{ FEEDBACK : submits
```

## Model responsibilities

| Model | Purpose and rules |
| --- | --- |
| `User` | Login identity. `Role` is `PATIENT`, `RECEPTIONIST`, `DENTIST`, `CASHIER`, or `ADMIN`. Email is unique; phone is optional and unique. |
| `PatientProfile` | Optional date of birth, gender, address, emergency contact, and internal walk-in phone. One profile per patient user. |
| `StaffProfile` | Employee ID and title for staff access. One profile per staff user; employee ID is unique. |
| `Session` | Opaque server session token hash and expiry. |
| `PasswordResetToken` | Hashed, single-use reset token with an expiry. Reset completion also revokes all sessions for that user. |
| `Department` | Dental directory grouping, such as general, preventive, or restorative care. Unique name and code. |
| `Doctor` | Dentist profile, specialization, optional phone/image, biography, optional linked dentist user, and active/demo flags. |
| `Service` | Public dental service, English and optional Amharic name/description, ETB price in integer cents, duration, image URL, and active/demo flags. |
| `DoctorSchedule` | Recurring weekday shift, slot duration, daily capacity, and active state. One row per dentist and weekday. |
| `AppointmentSlot` | Generated appointment start/end times and capacity. Dentist/start time is unique. |
| `Appointment` | Booking reference, patient, dentist, service, slot, start/end time, status, and payment state. Reference is unique. |
| `QueueEntry` | Check-in and queue status. Appointment is unique, as is dentist/local date/queue number. |
| `DentalVisit` | Dentist-only visit notes, treatment performed, observations, follow-up date, and patient visibility flag. One visit record per appointment. |
| `Invoice` | Patient billing snapshot, optional unique appointment, total/paid amounts, status, and creator. |
| `InvoiceItem` | English and optional Amharic service description snapshots, price, quantity, and line total. Historical invoice amounts do not change when the live service price changes. |
| `Payment` | Provider-neutral payment attempt, ETB amount, invoice/appointment links, merchant/provider references, checkout URL, and verification state. A payment can be associated with an invoice, appointment, or both. |
| `PaymentEvent` | Authenticated payment webhook payload and delivery hash. The hash is unique for idempotent delivery handling. |
| `Feedback` | One optional rating/comment per appointment and patient review status. |
| `Notification` | Per-user in-app event with read time. |
| `SystemSetting` | Key/value settings such as appointment fee enablement and verified public clinic contact information. |
| `AuditLog` | Actor, action, record, and optional JSON metadata for administrative, clinical-record, billing, and queue activity. |

## Booking and queue integrity

Booking and staff rescheduling use serializable PostgreSQL transactions. The server conditionally increments a slot’s `bookedCount` only if capacity remains and then writes the appointment. Appointment cancellation and declined requests release capacity. Expired online-payment holds are released before a new booking is made. The appointment slot’s dentist/start-time uniqueness and a second conditional capacity update protect against concurrent requests.

Dentist schedules use `Africa/Addis_Ababa`. Timestamps are stored in PostgreSQL and queue dates are derived in that timezone. Public availability requires an active dentist, active directory group, active service, an open slot, and enough slot duration for the selected service.

Receptionists can see appointment identity and contact details needed for front-desk work, but their APIs do not return dental visit notes. Dentists can read and write records for appointments assigned to their linked dentist profile. Patients can read only their own visit records after the dentist sets `visibleToPatient`.
