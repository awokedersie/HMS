# Alem Ketema Enat Hospital — Health Management System (HMS)

Full-stack Hospital Management System built for **Alem Ketema Enat Hospital** to coordinate patient registration, QR identification, reception & intake, triage vitals, appointments, doctor consultations, lab & radiology orders, pharmacy dispensing, and Ethiopian Birr (`ETB`) cashier billing across 10 clinical and administrative roles.

---

## Key Modules & Workflows

### 1. Authentication, RBAC & Account Management
- JWT access and refresh token authentication with role-based access control (`RBAC`) across 10 hospital roles.
- Dedicated staff **My Profile** and **Change Password** views, rate-limiting protection, and temporary lockout safeguards.
- Consistent light-first clinical UI with responsive sidebar, top hospital bar (`Alem Ketema Enat Hospital | Health Management System`), live date display, and account menu.

### 2. Reception, Intake & Patient Directory
- **Unified Patient Registration**: Shared registration modal across Dashboard and Patient Directory with `+251` Ethiopian phone formatting and duplicate detection checks.
- **Cryptographic QR Wristbands & Scanner**: SHA-256 HMAC signed patient QR codes with dedicated **Patient QR Scanner** for instant check-in, verification, and triage handoff.
- **Patient Lifecycle Management**: Active/inactive patient status controls via in-app confirmation modals, paginated tables, and full medical profile views.

### 3. Triage, Vital Signs & Smart Queue
- Nurse triage recording (`Pulse`, `Temperature`, `SpO₂`, `Blood Pressure`, `Respiratory Rate`, `Chief Complaint`, and `Preliminary Observations`).
- Acuity-based OPD routing, real-time waiting room TV display (`/opd/display`), and audio room-calling announcements.

### 4. Appointments & Clinical Consultation
- **Appointments Schedule**: Searchable, filterable appointment table with a 5-step **Book Clinical Appointment** workflow (patient search, doctor availability check, date & time-slot pills, visit type, notes, and live **Appointment Summary** preview), plus in-app reschedule and cancellation dialogs.
- **Doctor Clinical Consultation**:
  - Streamlined **Clinical Worklist** with name/ID search, compact status filter, and paginated cards.
  - Compact verified patient header, allergy alert strip, **Encounter Summary**, and **Latest Vital Signs** card.
  - Horizontal clinical navigation (`Consultation`, `Prescriptions`, `Lab Tests`, `Radiology`, `Procedures`, `Billing`).
  - Searchable multi-select **ICD-10 Diagnosis** dropdown with removable diagnosis tags, separated **Chief Complaint**, **Assessment** (`+ SOAP Template`), and **Plan** sections.
  - Allergy pre-check conflict guard on prescriptions, locked finalized records with immutable clinical addenda, medical certificates, and printable clinical summaries.

### 5. Laboratory, Radiology & Pharmacy
- Direct order placement from consultations into **Laboratory**, **Radiology & Imaging**, and **Procedures** queues with real-time abnormal result alerts.
- **Pharmacy Dashboard** with FEFO batch inventory tracking, allergy-checked dispensing, and stock alerts.

### 6. Cashier & Financial Management (`ETB`)
- Standardized **ETB** currency formatting across invoices, payment ledgers, financial reports, and printable receipts.
- Simplified invoice actions (`View` and direct `Pay` confirmation), support for Cash, Card/Stripe, TeleBirr, CBE Birr, and Insurance claims, plus shift Z-reports and immutable audit records.

### 7. Real-Time Alerts & Notifications
- Socket.IO emergency Code Red escalation banner (`DoctorEmergencyQueue`), room calls, and lab result notifications.
- Accessible in-app toast & modal alerts (`StatusToast` / Radix Toast) and PostgreSQL-backed `notifications` / `notification_queue` delivery.

---

## User Roles

| Role | Primary Workspace |
| :--- | :--- |
| `super_admin` | Full system configuration, user & role governance, audit logs |
| `admin` | Staff, departments, services, reports, hospital operations |
| `hospital_manager` | Executive analytics, board meetings, performance & revenue reports |
| `receptionist` | Patient registration, QR intake desk, appointments, OPD queue |
| `nurse` | Triage vitals, patient monitoring, ward & bed management |
| `doctor` | Clinical consultation worklist, diagnoses, orders, medical certificates |
| `lab_tech` | Lab worklist, specimen tracking, test results & critical alerts |
| `pharmacist` | Prescription verification, FEFO dispensing, medicine inventory |
| `cashier` | Invoice settlement (`ETB`), receipts, shift reconciliation & Z-reports |
| `patient` | Patient portal (`/patient-portal`) for appointments, results, prescriptions & invoices |

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, TanStack React Query, Zustand, React Router, Radix UI, Lucide React, Recharts, Socket.io Client, `html5-qrcode`.
- **Backend**: Node.js (`>= 18`), Express, PostgreSQL (`pg` with resilient pooled retry handling for hosted/Neon databases), JWT (`jsonwebtoken`), `bcryptjs`, `express-validator`, `express-rate-limit`, `helmet`, Socket.io, PDFKit, Stripe, Nodemailer, Twilio.
- **Testing**: Vitest + Testing Library + Playwright (frontend), Jest + Supertest (backend).

---

## Project Structure

```text
HMS/
├── backend/
│   ├── database/
│   │   └── schema.sql              # Complete PostgreSQL schema
│   ├── migrations/                 # Sequential SQL & JS migrations (001–022)
│   ├── scripts/                    # Migration runner and demo data seeders
│   ├── src/
│   │   ├── config/database.js      # PostgreSQL pool + transient retry handler
│   │   ├── controllers/            # Route handlers (auth, patients, appointments, etc.)
│   │   ├── middleware/             # Auth (JWT/RBAC), validation, error & audit middleware
│   │   ├── routes/                 # REST API endpoints (/api/*)
│   │   ├── services/               # Notifications, billing, FHIR, Socket.IO services
│   │   └── server.js               # Express + Socket.IO server entry point
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/             # Layout, shared modals, cashier, clinical & UI components
│   │   ├── contexts/               # AuthContext, ThemeContext, ToastContext
│   │   ├── hooks/                  # React Query hooks & role permissions
│   │   ├── pages/                  # Role-specific pages & workflows
│   │   └── services/api.ts         # Axios client with auth token handling
│   └── package.json
├── docs/                           # Detailed API reference, UML/ER diagrams & ops guides
├── ml-service/                     # Optional legacy Python FastAPI ML service (not required for core HMS)
├── image-analysis-service/         # Optional legacy Python FastAPI imaging service (not required for core HMS)
└── README.md
```

---

## Setup & Installation

### Prerequisites
- **Node.js** `>= 18.0.0` and `npm`
- **PostgreSQL** `>= 14` (local instance or hosted Neon `DATABASE_URL`)

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and configure at minimum:
- `PORT=5000`
- `DATABASE_URL=postgresql://...` (or local `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`)
- `JWT_SECRET` and `JWT_REFRESH_SECRET`

Initialize or migrate the database and optionally seed sample data:

```bash
# Fresh database schema
psql -d hospital_management -f database/schema.sql

# Or apply incremental migrations
npm run migrate

# Optional demo actors & sample encounters
npm run db:seed
```

Start the backend server:

```bash
npm run dev
```

Backend API runs on `http://localhost:5000` (health check: `GET /api/health`).

### 2. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` (build with `npm run build`).

---

## Verification & Tests

```bash
# Backend unit/API tests
cd backend
npm test

# Frontend TypeScript check, production build & Vitest unit tests
cd frontend
npx tsc --noEmit
npm run build
npm test

# Frontend E2E tests (Playwright)
npm run test:e2e
```

---

## Additional Documentation

Detailed technical references live under [`docs/`](docs/):
- **API Reference**: [docs/api-documentation.md](docs/api-documentation.md)
- **System Diagrams** (ER, Class, Sequence, Activity, Use Case): [docs/diagrams/](docs/diagrams/)
- **Testing & Operations**: [docs/E2E_TESTING_GUIDE.md](docs/E2E_TESTING_GUIDE.md), [docs/PRODUCTION_READINESS_CHECKLIST.md](docs/PRODUCTION_READINESS_CHECKLIST.md), [docs/PERFORMANCE_OPTIMIZATION.md](docs/PERFORMANCE_OPTIMIZATION.md)
- **Hardware & Offline**: [docs/THERMAL_PRINTER_SETUP.md](docs/THERMAL_PRINTER_SETUP.md), [docs/PWA_OFFLINE_GUIDE.md](docs/PWA_OFFLINE_GUIDE.md)

---

## Troubleshooting

- **Hosted PostgreSQL (`Connection terminated unexpectedly`)**: [backend/src/config/database.js](backend/src/config/database.js) enables TCP keep-alive and automatically retries `pool.query` once on transient socket drops. Restart the backend after pulling environment or database config changes.
- **Database schema mismatch (`column ... does not exist`)**: Run `cd backend && npm run migrate` (or apply the latest file in `backend/migrations/`).
- **Rate-limit errors (`429 Too Many Requests`)**: Adjust `RATE_LIMIT_WINDOW` / `RATE_LIMIT_MAX_REQUESTS` in `backend/.env` or restart the server in development.
- **Security**: Change all seeded/default passwords and JWT secrets before production deployment.
