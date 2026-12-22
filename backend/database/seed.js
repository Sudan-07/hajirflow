/**
 * HajirFlow Database Seed Script — Nepal Labour Act, 2074 (2017) Compliant
 * Populates realistic Nepali company data:
 *  - 5 Departments
 *  - 1 Admin + 10 Staff members with mix of Gender, PF/SSF/NONE schemes,
 *    and join dates (> 1 year & ~6 months ago to demonstrate pro-rata Dashain bonus)
 *  - Office settings (Putalisadak HQ + Nepal Labour Act statutory rates)
 *  - Realistic Attendance records across 2026-10 (Dashain), 2026-11, and current month
 *  - Official Nepal Labour Act leave requests (Home, Sick >3d medical note, Mourning, Maternity, Paternity, Unpaid)
 *  - Pre-generated 2026-10 payroll (WITH Dashain Festival Allowance) AND 2026-11 regular payroll
 */

const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const {
  formatDateYMD,
  formatYearMonth,
  enumerateDatesInclusive,
  calculateInclusiveDays,
  pad2,
} = require('../utils/dateHelpers');
const { aggregateStaffPayroll, getStatutoryRates } = require('../utils/payrollEngine');

const OFFICE = {
  office_name: 'Himalayan Tech Solutions Pvt. Ltd. — Putalisadak HQ',
  latitude: 27.7031650,
  longitude: 85.3239590,
  allowed_radius_meters: 200,
  shift_start: '10:00:00',
  shift_end: '17:00:00',
  grace_minutes: 15,
  default_contribution_scheme: 'PF',
  pf_employee_rate: 10.00,
  pf_employer_rate: 10.00,
  gratuity_rate: 8.33,
  ssf_employee_rate: 11.00,
  ssf_employer_rate: 20.00,
};

const DEPARTMENTS = [
  {
    dept_name: 'Engineering',
    description: 'Software development, web & mobile engineering, QA, and DevOps operations.',
  },
  {
    dept_name: 'Human Resources',
    description: 'Talent acquisition, employee relations, payroll administration, and Labour Act compliance.',
  },
  {
    dept_name: 'Finance & Accounts',
    description: 'Budgeting, VAT/tax filings, salary disbursement, PF/SSF deposits, and reporting.',
  },
  {
    dept_name: 'Marketing & Sales',
    description: 'Digital campaigns, client acquisition, brand outreach, and business growth.',
  },
  {
    dept_name: 'Operations & Support',
    description: 'Office logistics, IT helpdesk, customer support, and facility management.',
  },
];

// Realistic mix of genders, PF / SSF / NONE schemes, and join dates (> 1 yr vs ~6 mo for pro-rata Dashain bonus)
const USERS = [
  {
    emp_code: 'EMP-001',
    full_name: 'Pratiksha Adhikari',
    email: 'admin@hajirflow.com.np',
    phone: '9841203401',
    gender: 'Female',
    role: 'admin',
    dept_name: 'Human Resources',
    designation: 'HR & Operations Director',
    basic_salary: 85000.00,
    contribution_scheme: 'SSF',
    join_date: '2022-01-15',
    status: 'active',
    plain_password: 'admin123',
  },
  {
    emp_code: 'EMP-002',
    full_name: 'Aarav Shrestha',
    email: 'aarav.shrestha@hajirflow.com.np',
    phone: '9841551002',
    gender: 'Male',
    role: 'staff',
    dept_name: 'Engineering',
    designation: 'Senior Full-Stack Developer',
    basic_salary: 75000.00,
    contribution_scheme: 'PF',
    join_date: '2022-05-10', // > 1 yr -> full Dashain bonus
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-003',
    full_name: 'Srijana Tamang',
    email: 'srijana.tamang@hajirflow.com.np',
    phone: '9851122003',
    gender: 'Female',
    role: 'staff',
    dept_name: 'Engineering',
    designation: 'Frontend Engineer',
    basic_salary: 58000.00,
    contribution_scheme: 'SSF',
    join_date: '2023-02-01', // > 1 yr -> full Dashain bonus
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-004',
    full_name: 'Bikash Gurung',
    email: 'bikash.gurung@hajirflow.com.np',
    phone: '9849303004',
    gender: 'Male',
    role: 'staff',
    dept_name: 'Engineering',
    designation: 'QA & Automation Engineer',
    basic_salary: 48000.00,
    contribution_scheme: 'PF',
    join_date: '2026-04-15', // ~6 mo by Oct 2026 -> pro-rata Dashain bonus!
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-005',
    full_name: 'Nisha Karki',
    email: 'nisha.karki@hajirflow.com.np',
    phone: '9841784005',
    gender: 'Female',
    role: 'staff',
    dept_name: 'Finance & Accounts',
    designation: 'Senior Accountant',
    basic_salary: 62000.00,
    contribution_scheme: 'SSF',
    join_date: '2022-09-05', // > 1 yr
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-006',
    full_name: 'Roshan Maharjan',
    email: 'roshan.maharjan@hajirflow.com.np',
    phone: '9860115006',
    gender: 'Male',
    role: 'staff',
    dept_name: 'Finance & Accounts',
    designation: 'Accounts Officer',
    basic_salary: 42000.00,
    contribution_scheme: 'PF',
    join_date: '2024-01-10', // > 1 yr
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-007',
    full_name: 'Asmita Poudel',
    email: 'asmita.poudel@hajirflow.com.np',
    phone: '9843446007',
    gender: 'Female',
    role: 'staff',
    dept_name: 'Human Resources',
    designation: 'HR Executive',
    basic_salary: 46000.00,
    contribution_scheme: 'SSF',
    join_date: '2026-05-01', // ~6 mo by Oct 2026 -> pro-rata Dashain bonus!
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-008',
    full_name: 'Sujan Thapa',
    email: 'sujan.thapa@hajirflow.com.np',
    phone: '9851297008',
    gender: 'Male',
    role: 'staff',
    dept_name: 'Marketing & Sales',
    designation: 'Digital Marketing Specialist',
    basic_salary: 50000.00,
    contribution_scheme: 'PF',
    join_date: '2023-09-01', // > 1 yr
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-009',
    full_name: 'Pooja Basnet',
    email: 'pooja.basnet@hajirflow.com.np',
    phone: '9841668009',
    gender: 'Female',
    role: 'staff',
    dept_name: 'Marketing & Sales',
    designation: 'Sales Account Executive',
    basic_salary: 44000.00,
    contribution_scheme: 'PF',
    join_date: '2024-03-15', // > 1 yr
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-010',
    full_name: 'Dipendra Rai',
    email: 'dipendra.rai@hajirflow.com.np',
    phone: '9803129010',
    gender: 'Male',
    role: 'staff',
    dept_name: 'Operations & Support',
    designation: 'IT Support Engineer',
    basic_salary: 38000.00,
    contribution_scheme: 'NONE', // Probation/contract staff with NONE scheme
    join_date: '2026-06-15', // ~4 mo by Oct 2026 -> pro-rata Dashain bonus!
    status: 'active',
    plain_password: 'staff123',
  },
  {
    emp_code: 'EMP-011',
    full_name: 'Kabita Lama',
    email: 'kabita.lama@hajirflow.com.np',
    phone: '9818221011',
    gender: 'Female',
    role: 'staff',
    dept_name: 'Operations & Support',
    designation: 'Office Coordinator',
    basic_salary: 32000.00,
    contribution_scheme: 'NONE',
    join_date: '2023-11-12', // > 1 yr
    status: 'active',
    plain_password: 'staff123',
  },
];

function seededRandom(seed) {
  const x = Math.sin(seed * 9999.13) * 10000;
  return x - Math.floor(x);
}

async function seed() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : '',
    multipleStatements: true,
    dateStrings: true,
  });

  try {
    const dbName = process.env.DB_NAME || 'hajirflow_db';
    const initSql = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');
    await connection.query(initSql);
    await connection.query(`USE \`${dbName}\``);

    console.log('1/6 Seeding departments...');
    const deptMap = {};
    for (const dept of DEPARTMENTS) {
      await connection.execute(
        `INSERT INTO departments (dept_name, description)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [dept.dept_name, dept.description]
      );
      const [rows] = await connection.execute(
        'SELECT dept_id FROM departments WHERE dept_name = ?',
        [dept.dept_name]
      );
      deptMap[dept.dept_name] = rows[0].dept_id;
    }

    console.log('2/6 Seeding office settings & Nepal Labour Act statutory rates...');
    const [existingOffice] = await connection.execute('SELECT setting_id FROM office_settings LIMIT 1');
    if (existingOffice.length === 0) {
      await connection.execute(
        `INSERT INTO office_settings
          (office_name, latitude, longitude, allowed_radius_meters, shift_start, shift_end, grace_minutes,
           default_contribution_scheme, pf_employee_rate, pf_employer_rate, gratuity_rate, ssf_employee_rate, ssf_employer_rate)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          OFFICE.office_name,
          OFFICE.latitude,
          OFFICE.longitude,
          OFFICE.allowed_radius_meters,
          OFFICE.shift_start,
          OFFICE.shift_end,
          OFFICE.grace_minutes,
          OFFICE.default_contribution_scheme,
          OFFICE.pf_employee_rate,
          OFFICE.pf_employer_rate,
          OFFICE.gratuity_rate,
          OFFICE.ssf_employee_rate,
          OFFICE.ssf_employer_rate,
        ]
      );
    }

    console.log('3/6 Seeding users (mix of genders, join dates, PF/SSF/NONE)...');
    const adminHash = await bcrypt.hash('admin123', 10);
    const staffHash = await bcrypt.hash('staff123', 10);
    const userMap = {};

    for (const u of USERS) {
      const hash = u.plain_password === 'admin123' ? adminHash : staffHash;
      await connection.execute(
        `INSERT INTO users
          (emp_code, full_name, email, password_hash, phone, gender, role, dept_id, designation, basic_salary, contribution_scheme, join_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           full_name = VALUES(full_name),
           phone = VALUES(phone),
           gender = VALUES(gender),
           dept_id = VALUES(dept_id),
           designation = VALUES(designation),
           basic_salary = VALUES(basic_salary),
           contribution_scheme = VALUES(contribution_scheme),
           join_date = VALUES(join_date),
           status = VALUES(status)`,
        [
          u.emp_code,
          u.full_name,
          u.email,
          hash,
          u.phone,
          u.gender,
          u.role,
          deptMap[u.dept_name],
          u.designation,
          u.basic_salary,
          u.contribution_scheme,
          u.join_date,
          u.status,
        ]
      );
      const [rows] = await connection.execute(
        'SELECT user_id, basic_salary, contribution_scheme, join_date, gender FROM users WHERE emp_code = ?',
        [u.emp_code]
      );
      userMap[u.emp_code] = { ...u, ...rows[0] };
    }

    const adminId = userMap['EMP-001'].user_id;
    const staffList = Object.values(userMap).filter((u) => u.role === 'staff');

    console.log('4/6 Seeding attendance for 2026-10 (Dashain), 2026-11, and current month...');
    const today = new Date();
    const todayStr = formatDateYMD(today);
    const startRange = '2026-10-01';
    const allDates = enumerateDatesInclusive(startRange, todayStr);

    for (let sIdx = 0; sIdx < staffList.length; sIdx++) {
      const staff = staffList[sIdx];
      for (let dIdx = 0; dIdx < allDates.length; dIdx++) {
        const ymd = allDates[dIdx];
        const [y, m, d] = ymd.split('-').map(Number);
        const dayOfWeek = new Date(y, m - 1, d).getDay();

        // Skip Saturdays (standard Nepal weekend)
        if (dayOfWeek === 6) continue;

        const r = seededRandom((sIdx + 1) * 1000 + dIdx * 37);
        const isToday = ymd === todayStr;

        // Leave Aarav (EMP-002) open today for live GPS check-in demo
        if (isToday && staff.emp_code === 'EMP-002') continue;

        // Occasional absence (~3.5%)
        if (!isToday && r < 0.035) continue;

        let status = 'Present';
        let inHour = 9;
        let inMin = 42 + Math.floor(r * 25);
        if (inMin >= 60) {
          inHour = 10;
          inMin -= 60;
        }

        let outHour = 17;
        let outMin = 15 + Math.floor(seededRandom(sIdx * 51 + dIdx * 13) * 45);
        let workHours = 7.5;
        let overtimeHours = 0;

        if (r > 0.78 && r <= 0.89) {
          status = 'Late';
          inHour = 10;
          inMin = 20 + Math.floor(seededRandom(sIdx * 19 + dIdx * 7) * 35);
          outHour = 17;
          outMin = 40;
        } else if (!isToday && r > 0.89 && r <= 0.93) {
          status = 'Half-Day';
          inHour = 10;
          inMin = 5;
          outHour = 13;
          outMin = 30;
        } else if (!isToday && r > 0.93) {
          status = 'Present';
          inHour = 9;
          inMin = 35;
          outHour = 19;
          outMin = 15 + Math.floor(seededRandom(sIdx * 29 + dIdx) * 40);
        }

        const checkInStr = `${ymd} ${pad2(inHour)}:${pad2(inMin)}:00`;
        let checkOutStr = null;

        if (!isToday) {
          checkOutStr = `${ymd} ${pad2(outHour)}:${pad2(outMin)}:00`;
          const inMinutes = inHour * 60 + inMin;
          const outMinutes = outHour * 60 + outMin;
          workHours = Math.round(((outMinutes - inMinutes) / 60) * 100) / 100;
          if (workHours < 4) {
            status = 'Half-Day';
            overtimeHours = 0;
          } else if (workHours > 8) {
            overtimeHours = Math.round((workHours - 8) * 100) / 100;
          }
        } else {
          workHours = 0;
          overtimeHours = 0;
          if (staff.emp_code === 'EMP-011') continue;
        }

        const jitterLat = (seededRandom(sIdx + dIdx * 3) - 0.5) * 0.0008;
        const jitterLng = (seededRandom(sIdx * 7 + dIdx) - 0.5) * 0.0008;
        const lat = Number((OFFICE.latitude + jitterLat).toFixed(7));
        const lng = Number((OFFICE.longitude + jitterLng).toFixed(7));
        const dist = Number((15 + seededRandom(sIdx * 11 + dIdx * 5) * 110).toFixed(2));

        await connection.execute(
          `INSERT IGNORE INTO attendance
            (user_id, att_date, check_in, check_out, check_in_lat, check_in_lng, distance_meters, work_hours, overtime_hours, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [staff.user_id, ymd, checkInStr, checkOutStr, lat, lng, dist, workHours, overtimeHours, status]
        );
      }
    }

    console.log('5/6 Seeding Nepal Labour Act leaves & syncing approved attendance...');
    const [existingLeaves] = await connection.execute('SELECT COUNT(*) AS cnt FROM leaves');
    if (existingLeaves[0].cnt === 0) {
      const leaveSeeds = [
        {
          emp_code: 'EMP-003',
          leave_type: 'Sick',
          start_date: '2026-11-08',
          end_date: '2026-11-11', // 4 consecutive days -> medical_note_required = true!
          reason: 'Typhoid fever recovery; physician medical certificate attached with HR.',
          medical_note_required: 1,
          status: 'Approved',
          reviewed_by: adminId,
        },
        {
          emp_code: 'EMP-005',
          leave_type: 'Home',
          start_date: '2026-10-18',
          end_date: '2026-10-20',
          reason: 'Dashain family travel to Pokhara hometown.',
          medical_note_required: 0,
          status: 'Approved',
          reviewed_by: adminId,
        },
        {
          emp_code: 'EMP-008',
          leave_type: 'Unpaid',
          start_date: '2026-11-22',
          end_date: '2026-11-23',
          reason: 'Extended personal travel outside paid quota.',
          medical_note_required: 0,
          status: 'Approved',
          reviewed_by: adminId,
        },
        {
          emp_code: 'EMP-006',
          leave_type: 'Mourning',
          start_date: '2026-10-26',
          end_date: '2026-10-28',
          reason: 'Family mourning (kriya) rituals.',
          medical_note_required: 0,
          status: 'Approved',
          reviewed_by: adminId,
        },
        {
          emp_code: 'EMP-004',
          leave_type: 'Sick',
          start_date: '2026-12-22',
          end_date: '2026-12-23',
          reason: 'Dental surgery recovery and follow-up checkup.',
          medical_note_required: 0,
          status: 'Pending',
          reviewed_by: null,
        },
        {
          emp_code: 'EMP-009',
          leave_type: 'Home',
          start_date: '2026-12-24',
          end_date: '2026-12-25',
          reason: 'Attending cousin wedding ceremony in Chitwan.',
          medical_note_required: 0,
          status: 'Pending',
          reviewed_by: null,
        },
        {
          emp_code: 'EMP-002',
          leave_type: 'Paternity',
          start_date: '2026-12-27',
          end_date: '2026-12-29',
          reason: 'Supporting spouse and newborn baby at home (Labour Act Sec. 45(7)).',
          medical_note_required: 0,
          status: 'Pending',
          reviewed_by: null,
        },
      ];

      for (const lv of leaveSeeds) {
        const totalDays = calculateInclusiveDays(lv.start_date, lv.end_date);
        const userId = userMap[lv.emp_code].user_id;

        await connection.execute(
          `INSERT INTO leaves
            (user_id, leave_type, start_date, end_date, total_days, reason, medical_note_required, status, reviewed_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            lv.leave_type,
            lv.start_date,
            lv.end_date,
            totalDays,
            lv.reason,
            lv.medical_note_required,
            lv.status,
            lv.reviewed_by,
          ]
        );

        if (lv.status === 'Approved') {
          const dates = enumerateDatesInclusive(lv.start_date, lv.end_date);
          for (const d of dates) {
            await connection.execute(
              `INSERT INTO attendance (user_id, att_date, check_in, check_out, work_hours, overtime_hours, status)
               VALUES (?, ?, NULL, NULL, 0.00, 0.00, 'On Leave')
               ON DUPLICATE KEY UPDATE
                 check_in = NULL,
                 check_out = NULL,
                 work_hours = 0.00,
                 overtime_hours = 0.00,
                 status = 'On Leave'`,
              [userId, d]
            );
          }
        }
      }
    }

    console.log('6/6 Generating completed 15-day bi-monthly payroll periods...');
    const rates = await getStatutoryRates(connection);

    async function seedPayrollPeriod(payMonth, payPeriod, includeFestivalAllowance, paymentStatus) {
      for (let i = 0; i < staffList.length; i++) {
        const staff = staffList[i];
        const p = await aggregateStaffPayroll(connection, staff, payMonth, payPeriod, {
          includeFestivalAllowance,
          rates,
        });

        await connection.execute(
          `INSERT INTO payrolls
            (user_id, pay_month, pay_period, period_start, period_end,
             working_days, present_days, late_days, half_days, paid_leave_days, absent_days,
             overtime_hours, basic_salary, period_basic_salary, overtime_pay, deductions,
             contribution_scheme, employee_pf_ssf, employer_pf_ssf, employer_gratuity,
             festival_allowance, include_festival_allowance, gross_earnings, total_deductions,
             net_salary, payment_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             period_start = VALUES(period_start),
             period_end = VALUES(period_end),
             working_days = VALUES(working_days),
             present_days = VALUES(present_days),
             late_days = VALUES(late_days),
             half_days = VALUES(half_days),
             paid_leave_days = VALUES(paid_leave_days),
             absent_days = VALUES(absent_days),
             overtime_hours = VALUES(overtime_hours),
             basic_salary = VALUES(basic_salary),
             period_basic_salary = VALUES(period_basic_salary),
             overtime_pay = VALUES(overtime_pay),
             deductions = VALUES(deductions),
             contribution_scheme = VALUES(contribution_scheme),
             employee_pf_ssf = VALUES(employee_pf_ssf),
             employer_pf_ssf = VALUES(employer_pf_ssf),
             employer_gratuity = VALUES(employer_gratuity),
             festival_allowance = VALUES(festival_allowance),
             include_festival_allowance = VALUES(include_festival_allowance),
             gross_earnings = VALUES(gross_earnings),
             total_deductions = VALUES(total_deductions),
             net_salary = VALUES(net_salary),
             payment_status = VALUES(payment_status)`,
          [
            p.user_id,
            p.pay_month,
            p.pay_period,
            p.period_start,
            p.period_end,
            p.working_days,
            p.present_days,
            p.late_days,
            p.half_days,
            p.paid_leave_days,
            p.absent_days,
            p.overtime_hours,
            p.basic_salary,
            p.period_basic_salary,
            p.overtime_pay,
            p.deductions,
            p.contribution_scheme,
            p.employee_pf_ssf,
            p.employer_pf_ssf,
            p.employer_gratuity,
            p.festival_allowance,
            p.include_festival_allowance ? 1 : 0,
            p.gross_earnings,
            p.total_deductions,
            p.net_salary,
            paymentStatus,
          ]
        );
      }
    }

    // Seed ONLY completed 15-day periods relative to 2026-12-21
    await seedPayrollPeriod('2026-10', 'H1', false, 'Paid');  // Oct 1–15
    await seedPayrollPeriod('2026-10', 'H2', true, 'Paid');   // Oct 16–31 (Dashain Bonus)
    await seedPayrollPeriod('2026-11', 'H1', false, 'Paid');  // Nov 1–15
    await seedPayrollPeriod('2026-11', 'H2', false, 'Paid');  // Nov 16–30
    await seedPayrollPeriod('2026-12', 'H1', false, 'Pending'); // Dec 1–15 (2026-12 H2 NOT seeded — unlocks Dec 31!)

    console.log('\nSeed completed successfully (15-Day Bi-Monthly + Nepal Labour Act, 2074)!');
    console.log('------------------------------------------------------------------------');
    console.log('Seeded periods: 2026-10 H1 (Paid), 2026-10 H2 (Paid + Dashain Bonus),');
    console.log('                2026-11 H1 (Paid), 2026-11 H2 (Paid), 2026-12 H1 (Pending)');
    console.log('Locked period:  2026-12 H2 (NOT seeded — unlocks on 2026-12-31)');
    console.log(`Current active month: ${formatYearMonth(today)}`);
    console.log('Admin login: admin@hajirflow.com.np / admin123 (Female, SSF)');
    console.log('Staff login: aarav.shrestha@hajirflow.com.np / staff123 (Male, PF)');
    console.log('------------------------------------------------------------------------');
  } finally {
    await connection.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
