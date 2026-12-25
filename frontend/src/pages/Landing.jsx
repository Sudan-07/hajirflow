import { Link } from 'react-router-dom';
import {
  MapPin,
  ShieldCheck,
  CalendarDays,
  Wallet,
  LogIn,
  LocateFixed,
  ClipboardCheck,
  ArrowRight,
} from 'lucide-react';

const FEATURES = [
  {
    title: 'Geo-Verified Attendance',
    description:
      'HTML5 Geolocation paired with the Haversine formula verifies staff check-ins against the configured office radius.',
    icon: MapPin,
  },
  {
    title: 'Role-Based Access',
    description:
      'Separate Admin and Staff portals with JWT authentication and personal GPS check-in support for all employees.',
    icon: ShieldCheck,
  },
  {
    title: 'Smart Leave Tracking',
    description:
      'Nepal Labour Act leave policy checks, real-time balances, and a streamlined approval workflow synced with attendance.',
    icon: CalendarDays,
  },
  {
    title: 'Semi-Monthly Payroll',
    description:
      '15-day pay cycle with overtime, PF/SSF/Gratuity, Dashain bonus calculations, and clean printable payslips.',
    icon: Wallet,
  },
];

const STEPS = [
  {
    step: '1',
    title: 'Sign In',
    description: 'Log in securely to your assigned Admin or Staff portal using your office email.',
    icon: LogIn,
  },
  {
    step: '2',
    title: 'GPS Check-In',
    description: 'Record daily check-in and check-out right from the browser within the office radius.',
    icon: LocateFixed,
  },
  {
    step: '3',
    title: 'Manage Leave & Payroll',
    description: 'Submit or approve leave requests and generate accurate 15-day NPR payslips.',
    icon: ClipboardCheck,
  },
];

export default function Landing() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 overflow-x-clip">
      {/* 1. Navbar */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#" className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white font-bold text-sm">
              HF
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900">HajirFlow</span>
          </a>

          <nav className="flex items-center gap-4 sm:gap-6">
            <a
              href="#features"
              className="hidden sm:inline-block text-sm font-medium text-slate-600 hover:text-blue-700 transition-colors"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hidden sm:inline-block text-sm font-medium text-slate-600 hover:text-blue-700 transition-colors"
            >
              How It Works
            </a>
            <Link to="/login" className="btn-primary py-2 px-4 text-sm">
              Login
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Hero */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
              HajirFlow: Attendance, Leave &amp; Payroll System
            </h1>
            <p className="mt-5 max-w-2xl mx-auto text-base sm:text-lg text-slate-600 leading-relaxed">
              Browser-based GPS attendance, statutory leave tracking, and 15-day semi-monthly
              payroll designed for Nepali offices.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/login" className="btn-primary py-2.5 px-6 text-sm w-full sm:w-auto">
                Login
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 transition-colors"
              >
                Explore Features
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </section>

        {/* 3. Key Features */}
        <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
          <div className="text-center max-w-xl mx-auto mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">Key Features</h2>
            <p className="mt-2 text-sm text-slate-600">
              Everything needed to manage daily attendance, leaves, and payroll in one place.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">{feature.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. How It Works */}
        <section id="how-it-works" className="bg-white border-t border-slate-200">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="text-center max-w-xl mx-auto mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">How It Works</h2>
              <p className="mt-2 text-sm text-slate-600">
                Three straightforward steps from sign-in to payslip generation.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.step}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center"
                  >
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-blue-700 text-white text-sm font-bold">
                      {item.step}
                    </div>
                    <div className="mt-4 flex items-center justify-center gap-2 text-slate-900">
                      <Icon className="h-4 w-4 text-blue-700" />
                      <h3 className="text-base font-semibold">{item.title}</h3>
                    </div>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* 5. Minimal Footer */}
      <footer className="bg-slate-50 border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 text-center text-xs text-slate-500">
          HajirFlow · BCA 4th Semester Project · Everest College, Thapathali, Kathmandu
        </div>
      </footer>
    </div>
  );
}
