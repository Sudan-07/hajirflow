# HajirFlow — Staff Attendance and HR Management System

A full-stack web application built for a **Tribhuvan University BCA 4th Semester** project using **React.js (Vite + JavaScript + Tailwind CSS)**, **Node.js + Express.js**, and **MySQL (`mysql2/promise`)**.

---

## Tech Stack

- **Frontend:** React 18 (Vite, plain JavaScript), React Router DOM v6, Tailwind CSS, Lucide-React, Recharts
- **Backend:** Node.js, Express.js (CommonJS), `mysql2/promise` (parameterized raw SQL), `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`
- **Database:** MySQL (`hajirflow_db`) on XAMPP (`localhost:3306`)
- **Currency & Locale:** Nepalese Rupee (**NPR / Rs.**)

---

## Folder Structure

```text
Hajir Flow/
├── backend/
│   ├── config/db.js               # MySQL connection pool (dateStrings enabled)
│   ├── controllers/               # Route business logic
│   ├── database/
│   │   ├── init.sql               # Exact 3NF schema (6 tables)
│   │   ├── setup.js               # Schema initializer script
│   │   └── seed.js                # Idempotent Nepali demo dataset
│   ├── middleware/auth.js         # verifyToken & requireAdmin JWT middleware
│   ├── routes/                    # Express REST API routes
│   ├── utils/
│   │   ├── haversine.js           # Core Algorithm #1: Geofence & Shift Classifier
│   │   ├── payrollEngine.js       # Core Algorithm #2: Monthly NPR Payroll Engine
│   │   └── dateHelpers.js         # Local date/time utilities (no UTC drift)
│   ├── .env
│   ├── .env.example
│   ├── package.json
│   └── server.js
└── frontend/
    ├── src/
    │   ├── components/            # Layout, Modal, PayslipModal, StatusBadge, Toast, ProtectedRoute
    │   ├── context/AuthContext.jsx
    │   ├── pages/
    │   │   ├── Login.jsx
    │   │   ├── admin/             # Dashboard, Departments, Staff, Attendance, Leaves, Payroll, Settings
    │   │   └── staff/             # Dashboard (GPS), MyAttendance, MyLeaves, MyPayslips
    │   ├── utils/
    │   │   ├── api.js             # Fetch helper + JWT + CSV download
    │   │   └── formatters.js      # NPR formatting, dates, client Haversine preview
    │   ├── App.jsx
    │   ├── index.css
    │   └── main.jsx
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    └── vite.config.js
```

---

## Default Demo Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@hajirflow.com.np` | `admin123` |
| **Staff** | `aarav.shrestha@hajirflow.com.np` | `staff123` |

*(All other seeded staff accounts also use password `staff123`.)*

---

## Setup & Running Locally

### 1. Start XAMPP MySQL
Ensure MySQL is running on `localhost:3306` with user `root` and empty password (or update `backend/.env`).

### 2. Initialize & Seed Database
```bash
cd backend
npm install
npm run seed
```
`npm run seed` automatically runs `database/init.sql` (creating `hajirflow_db` and all 6 tables) and populates realistic Nepali departments, staff, office settings (Putalisadak HQ, Kathmandu), attendance logs, leaves, and previous month's payroll.

### 3. Start Backend API
```bash
cd backend
npm run dev
```
Runs at `http://localhost:5000` (health check: `GET /api/health`).

### 4. Start Frontend App
```bash
cd frontend
npm install
npm run dev
```
Runs at `http://localhost:5173` (proxies `/api` requests to `http://localhost:5000`).

---

## Core Custom Algorithms

1. **Haversine Geofence & Shift Classifier (`backend/utils/haversine.js`)**
   - Uses Earth radius `R = 6,371,000` meters to compute great-circle distance.
   - Rejects check-ins beyond `allowed_radius_meters` with HTTP 400.
   - Classifies check-in as `'Present'` (≤ `shift_start + grace_minutes`) or `'Late'`.
   - On check-out, calculates `work_hours`, flags `'Half-Day'` if `< 4` hours, and records `overtime_hours = work_hours - 8` if `> 8` hours.

2. **Automated NPR Payroll Engine (`backend/utils/payrollEngine.js`)**
   - Uses a standard **26 working days/month** baseline.
   - `daily_rate = basic_salary / 26`
   - `hourly_rate = daily_rate / 8`
   - `overtime_pay = overtime_hours * hourly_rate * 1.5`
   - `absent_days = max(0, 26 - (present_days + late_days + half_days + paid_leave_days))`
   - `deductions = (absent_days * daily_rate) + (half_days * 0.5 * daily_rate)`
   - `net_salary = max(0, basic_salary + overtime_pay - deductions)`
   - Approved `Unpaid` leaves remain excluded from `paid_leave_days` so they are accurately deducted.

---

## Database Schema (3NF — 6 Tables)

1. `departments`
2. `users` (`FK dept_id -> departments`)
3. `office_settings`
4. `attendance` (`FK user_id -> users`, `UNIQUE (user_id, att_date)`)
5. `leaves` (`FK user_id -> users`, `FK reviewed_by -> users`)
6. `payrolls` (`FK user_id -> users`, `UNIQUE (user_id, pay_month)`)
