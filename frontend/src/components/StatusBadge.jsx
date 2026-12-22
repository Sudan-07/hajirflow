const BADGE_MAP = {
  // Attendance statuses
  Present: 'bg-green-100 text-green-800 border-green-200',
  Late: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  'Half-Day': 'bg-yellow-100 text-yellow-800 border-yellow-300',
  Absent: 'bg-red-100 text-red-800 border-red-200',
  'On Leave': 'bg-blue-100 text-blue-800 border-blue-200',

  // Leave / Payroll statuses
  Pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  Approved: 'bg-green-100 text-green-800 border-green-200',
  Rejected: 'bg-red-100 text-red-800 border-red-200',
  Paid: 'bg-green-100 text-green-800 border-green-200',

  // User statuses & roles
  active: 'bg-green-100 text-green-800 border-green-200',
  inactive: 'bg-slate-100 text-slate-700 border-slate-300',
  admin: 'bg-blue-100 text-blue-800 border-blue-200',
  staff: 'bg-slate-100 text-slate-700 border-slate-300',

  // Nepal Labour Act Leave types
  Home: 'bg-blue-100 text-blue-800 border-blue-200',
  Sick: 'bg-red-100 text-red-800 border-red-200',
  Mourning: 'bg-slate-200 text-slate-800 border-slate-300',
  Maternity: 'bg-blue-50 text-blue-700 border-blue-200',
  Paternity: 'bg-blue-50 text-blue-700 border-blue-200',
  Unpaid: 'bg-slate-100 text-slate-700 border-slate-300',

  // Contribution schemes
  PF: 'bg-blue-100 text-blue-800 border-blue-200',
  SSF: 'bg-green-100 text-green-800 border-green-200',
  NONE: 'bg-slate-100 text-slate-600 border-slate-300',
};

const LABEL_MAP = {
  active: 'Active',
  inactive: 'Inactive',
  admin: 'Admin',
  staff: 'Staff',
  NONE: 'None',
};

export default function StatusBadge({ value, className = '' }) {
  const styles =
    BADGE_MAP[value] ||
    'bg-slate-100 text-slate-700 border-slate-300';
  const label = LABEL_MAP[value] || value;

  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${styles} ${className}`}
    >
      {label || '—'}
    </span>
  );
}
