-- HajirFlow — Staff Attendance and HR Management System
-- MySQL Database Schema (3NF Normalized) — Nepal Labour Act, 2074 (2017) Compliant
-- 15-Day Semi-Monthly (Bi-Monthly) Pay Cycle (H1: 1st–15th, H2: 16th–Month End)
-- Engine: InnoDB | Charset: utf8mb4

CREATE DATABASE IF NOT EXISTS hajirflow_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE hajirflow_db;

-- 1. Departments
CREATE TABLE IF NOT EXISTS departments (
  dept_id INT AUTO_INCREMENT PRIMARY KEY,
  dept_name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Users (Admins & Staff)
CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  emp_code VARCHAR(20) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  gender ENUM('Male', 'Female', 'Other') DEFAULT 'Male',
  role ENUM('admin', 'staff') DEFAULT 'staff',
  dept_id INT NULL,
  designation VARCHAR(100),
  basic_salary DECIMAL(10,2) DEFAULT 0.00,
  contribution_scheme ENUM('PF', 'SSF', 'NONE') DEFAULT 'PF',
  join_date DATE,
  status ENUM('active', 'inactive') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_department
    FOREIGN KEY (dept_id) REFERENCES departments(dept_id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Office Geofence, Shift & Nepal Labour Act Statutory Rates
CREATE TABLE IF NOT EXISTS office_settings (
  setting_id INT AUTO_INCREMENT PRIMARY KEY,
  office_name VARCHAR(150) NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  allowed_radius_meters INT DEFAULT 200,
  shift_start TIME DEFAULT '10:00:00',
  shift_end TIME DEFAULT '17:00:00',
  grace_minutes INT DEFAULT 15,
  default_contribution_scheme ENUM('PF', 'SSF', 'NONE') DEFAULT 'PF',
  pf_employee_rate DECIMAL(5,2) DEFAULT 10.00,
  pf_employer_rate DECIMAL(5,2) DEFAULT 10.00,
  gratuity_rate DECIMAL(5,2) DEFAULT 8.33,
  ssf_employee_rate DECIMAL(5,2) DEFAULT 11.00,
  ssf_employer_rate DECIMAL(5,2) DEFAULT 20.00,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Attendance Records
CREATE TABLE IF NOT EXISTS attendance (
  attendance_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  att_date DATE NOT NULL,
  check_in DATETIME NULL,
  check_out DATETIME NULL,
  check_in_lat DECIMAL(10,7) NULL,
  check_in_lng DECIMAL(10,7) NULL,
  distance_meters DECIMAL(10,2) NULL,
  work_hours DECIMAL(5,2) DEFAULT 0.00,
  overtime_hours DECIMAL(5,2) DEFAULT 0.00,
  status ENUM('Present', 'Late', 'Half-Day', 'Absent', 'On Leave') DEFAULT 'Present',
  UNIQUE KEY unique_user_date (user_id, att_date),
  CONSTRAINT fk_attendance_user
    FOREIGN KEY (user_id) REFERENCES users(user_id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Leave Requests (Nepal Labour Act, 2074 Categories)
CREATE TABLE IF NOT EXISTS leaves (
  leave_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  leave_type ENUM('Home', 'Sick', 'Mourning', 'Maternity', 'Paternity', 'Unpaid') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days INT NOT NULL,
  reason TEXT NOT NULL,
  medical_note_required BOOLEAN DEFAULT FALSE,
  status ENUM('Pending', 'Approved', 'Rejected') DEFAULT 'Pending',
  reviewed_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_leaves_user
    FOREIGN KEY (user_id) REFERENCES users(user_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_leaves_reviewer
    FOREIGN KEY (reviewed_by) REFERENCES users(user_id)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Bi-Monthly (15-Day Semi-Monthly) Payrolls
CREATE TABLE IF NOT EXISTS payrolls (
  payroll_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  pay_month VARCHAR(7) NOT NULL,
  pay_period ENUM('H1', 'H2') NOT NULL DEFAULT 'H1',
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  working_days INT DEFAULT 13,
  present_days INT DEFAULT 0,
  late_days INT DEFAULT 0,
  half_days INT DEFAULT 0,
  paid_leave_days INT DEFAULT 0,
  absent_days INT DEFAULT 0,
  overtime_hours DECIMAL(6,2) DEFAULT 0.00,
  basic_salary DECIMAL(10,2) NOT NULL,
  period_basic_salary DECIMAL(10,2) NOT NULL,
  overtime_pay DECIMAL(10,2) DEFAULT 0.00,
  deductions DECIMAL(10,2) DEFAULT 0.00,
  contribution_scheme ENUM('PF', 'SSF', 'NONE') DEFAULT 'PF',
  employee_pf_ssf DECIMAL(10,2) DEFAULT 0.00,
  employer_pf_ssf DECIMAL(10,2) DEFAULT 0.00,
  employer_gratuity DECIMAL(10,2) DEFAULT 0.00,
  festival_allowance DECIMAL(10,2) DEFAULT 0.00,
  include_festival_allowance BOOLEAN DEFAULT FALSE,
  gross_earnings DECIMAL(10,2) DEFAULT 0.00,
  total_deductions DECIMAL(10,2) DEFAULT 0.00,
  net_salary DECIMAL(10,2) NOT NULL,
  payment_status ENUM('Pending', 'Paid') DEFAULT 'Pending',
  generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_month_period (user_id, pay_month, pay_period),
  CONSTRAINT fk_payrolls_user
    FOREIGN KEY (user_id) REFERENCES users(user_id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
