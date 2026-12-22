# HajirFlow — Staff Attendance & HR Management System

A full-stack web application developed as a **Tribhuvan University BCA 4th Semester Project** using **React.js (Vite + Tailwind CSS)**, **Node.js + Express.js**, and **MySQL (`mysql2/promise`)**.

---

## Key Features

- **GPS Geofenced Attendance:** Verifies staff check-in/check-out distance from the office location using the Haversine formula and classifies attendance as Present, Late, or Half-Day based on shift rules.
- **Nepal Labour Act, 2074 Leave Management:** Supports Home Leave (accrual and carry-forward up to 90 days), Sick Leave (12 days/year with medical certificate notice for >3 consecutive days), Maternity/Paternity Leave (gender-based), and Mourning (Kriya) Leave.
- **15-Day Semi-Monthly Payroll:** Generates payslips only for completed pay periods (`H1`: 1st–15th and `H2`: 16th–Month End) with overtime (1.5x), PF + Gratuity or SSF calculations, Dashain Festival Allowance, and printable A4 payslips.
- **Role-Based Portals:** Separate Admin and Staff dashboards with JWT authentication, department and staff management, profile updates, and password changes.

---

## Tech Stack

- **Frontend:** React 18 (Vite, JavaScript), React Router DOM v6, Tailwind CSS, Lucide-React, Recharts
- **Backend:** Node.js, Express.js, `mysql2/promise`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`
- **Database:** MySQL (`hajirflow_db`) on XAMPP (`localhost:3306`)
- **Currency:** Nepalese Rupee (**NPR / Rs.**)

---

## Folder Structure

```text
Hajir Flow/
├── backend/
│   ├── config/db.js               # MySQL connection pool
│   ├── controllers/               # Auth, Attendance, Leave, Payroll, Staff, Settings
│   ├── database/
│   │   ├── init.sql               # MySQL database schema (6 tables)
│   │   ├── setup.js               # Database setup script
│   │   └── seed.js                # Demo data seeding script
│   ├── middleware/auth.js         # JWT verification & Admin role middleware
│   ├── routes/                    # Express REST API routes
│   ├── utils/
│   │   ├── haversine.js           # Geofence distance & shift classifier
│   │   ├── payrollEngine.js       # 15-day semi-monthly NPR payroll engine
│   │   └── dateHelpers.js         # Date and time helper functions
│   ├── .env.example
│   ├── package.json
│   └── server.js
└── frontend/
    ├── src/
    │   ├── components/            # Layout, Modal, PayslipModal, StatusBadge, Toast, ProtectedRoute
    │   ├── context/AuthContext.jsx
    │   ├── pages/
    │   │   ├── Login.jsx
    │   │   ├── Profile.jsx
    │   │   ├── admin/             # Dashboard, Departments, Staff, Attendance, Leaves, Payroll, Settings
    │   │   └── staff/             # Dashboard (GPS), MyAttendance, MyLeaves, MyPayslips
    │   ├── utils/
    │   │   ├── api.js             # API request helper & JWT handler
    │   │   └── formatters.js      # NPR, date, and distance formatters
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

### 1. Start XAMPP
Open XAMPP Control Panel and start **Apache** and **MySQL** (`localhost:3306`, default user `root` with empty password, or update `backend/.env`).

### 2. Initialize Database & Run Backend
```bash
cd backend
npm install
npm run setup-db
npm run seed
npm run dev
```
The backend server runs at `http://localhost:5000` (health check: `GET /api/health`).

### 3. Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Core Logic Overview

1. **Haversine Geofence & Shift Classifier (`backend/utils/haversine.js`)**
   - Uses Earth radius `R = 6,371,000` meters to calculate great-circle distance from the office coordinates.
   - Rejects check-ins beyond `allowed_radius_meters` with HTTP 400.
   - Marks check-in as `Present` (within `shift_start + grace_minutes`) or `Late`.
   - On check-out, calculates `work_hours`, marks `Half-Day` if `< 4` hours, and records `overtime_hours` if `> 8` hours.

2. **15-Day Semi-Monthly Payroll Engine (`backend/utils/payrollEngine.js`)**
   - Splits each month into two completed pay periods: `H1` (1st–15th) and `H2` (16th–Month End), blocking premature generation so future days are never counted as absent.
   - Calculates `period_basic_salary = basic_salary / 2`, working days (excluding Saturdays), overtime at `1.5x` hourly rate, attendance deductions, PF + Gratuity (`10% + 10% + 8.33%`) or SSF (`11% + 20%`), and annual Dashain Festival Allowance.

---

## Database Schema (6 Tables)

1. `departments`
2. `users` (`FK dept_id -> departments`)
3. `office_settings`
4. `attendance` (`FK user_id -> users`, `UNIQUE (user_id, att_date)`)
5. `leaves` (`FK user_id -> users`, `FK reviewed_by -> users`)
6. `payrolls` (`FK user_id -> users`, `UNIQUE (user_id, pay_month, pay_period)`)