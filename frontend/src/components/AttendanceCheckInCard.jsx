import { useState } from 'react';
import {
  MapPin,
  LogIn,
  LogOut,
  Navigation,
  CheckCircle2,
  AlertCircle,
  Crosshair,
} from 'lucide-react';
import { api } from '../utils/api';
import { useToast } from './Toast';
import StatusBadge from './StatusBadge';
import { formatTimeFromSQL, previewHaversineMeters } from '../utils/formatters';

/**
 * Reusable GPS Check-In / Check-Out card with live Haversine distance indicator.
 * Used by both StaffDashboard and Admin's My Attendance view (zero logic duplication).
 */
export default function AttendanceCheckInCard({
  office,
  todayRecord,
  onSuccess,
  className = '',
}) {
  const { showToast } = useToast();
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsError, setGpsError] = useState('');
  const [locating, setLocating] = useState(false);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState('');

  const distancePreview =
    gpsCoords && office
      ? previewHaversineMeters(
          office.latitude,
          office.longitude,
          gpsCoords.latitude,
          gpsCoords.longitude
        )
      : null;

  const isWithinRadius =
    distancePreview !== null && office
      ? distancePreview <= office.allowed_radius_meters
      : null;

  const fetchBrowserGPS = () => {
    setGpsError('');
    setActionError('');
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          latitude: Number(pos.coords.latitude.toFixed(7)),
          longitude: Number(pos.coords.longitude.toFixed(7)),
          source: 'Browser GPS',
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGpsError(`GPS error: ${err.message}. You can use a test coordinate below.`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const simulateOfficeGPS = (inside = true) => {
    if (!office) return;
    setGpsError('');
    setActionError('');
    if (inside) {
      setGpsCoords({
        latitude: Number((office.latitude + 0.00025).toFixed(7)),
        longitude: Number((office.longitude + 0.0002).toFixed(7)),
        source: 'Test (Inside Office)',
      });
    } else {
      setGpsCoords({
        latitude: Number((office.latitude + 0.0045).toFixed(7)),
        longitude: Number((office.longitude + 0.0038).toFixed(7)),
        source: 'Test (Outside Radius)',
      });
    }
  };

  const handleCheckIn = async () => {
    setActionError('');
    if (!gpsCoords) {
      setActionError('Please get your GPS location first before checking in.');
      return;
    }
    setActing(true);
    try {
      const res = await api.post('/attendance/check-in', {
        latitude: gpsCoords.latitude,
        longitude: gpsCoords.longitude,
      });
      showToast(res.message, 'success', 5000);
      onSuccess?.();
    } catch (err) {
      setActionError(err.message || 'Check-in failed.');
      showToast(err.message || 'Check-in denied.', 'error', 5500);
    } finally {
      setActing(false);
    }
  };

  const handleCheckOut = async () => {
    setActionError('');
    setActing(true);
    try {
      const res = await api.post('/attendance/check-out', {});
      showToast(res.message, 'success', 5000);
      onSuccess?.();
    } catch (err) {
      setActionError(err.message || 'Check-out failed.');
      showToast(err.message || 'Check-out failed.', 'error');
    } finally {
      setActing(false);
    }
  };

  const checkedIn = !!todayRecord?.check_in;
  const checkedOut = !!todayRecord?.check_out;
  const onLeaveToday = todayRecord?.status === 'On Leave';

  return (
    <div className={`card p-5 space-y-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="h-4 w-4 text-blue-600" />
            GPS Attendance Check-In / Check-Out
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {office?.office_name || 'Office'} • Radius: {office?.allowed_radius_meters ?? 200}m •
            Shift: {String(office?.shift_start || '10:00:00').slice(0, 5)}–
            {String(office?.shift_end || '17:00:00').slice(0, 5)} (+{office?.grace_minutes ?? 15}m grace)
          </p>
        </div>
        {todayRecord && <StatusBadge value={todayRecord.status} />}
      </div>

      {onLeaveToday ? (
        <div className="rounded-md border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          You are marked <strong>On Leave</strong> today. Check-in is disabled.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-500">Check In</p>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {formatTimeFromSQL(todayRecord?.check_in)}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-500">Check Out</p>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {formatTimeFromSQL(todayRecord?.check_out)}
              </p>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-500">Work Hours</p>
              <p className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
                {todayRecord?.work_hours > 0 ? `${todayRecord.work_hours.toFixed(2)}h` : '—'}
              </p>
            </div>
          </div>

          {!checkedIn && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={fetchBrowserGPS}
                  disabled={locating}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  {locating ? 'Locating...' : 'Get Live GPS'}
                </button>
                <button
                  type="button"
                  onClick={() => simulateOfficeGPS(true)}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <Navigation className="h-3.5 w-3.5 text-green-600" /> Test: Inside Office
                </button>
                <button
                  type="button"
                  onClick={() => simulateOfficeGPS(false)}
                  className="btn-secondary py-1.5 text-xs"
                >
                  <Navigation className="h-3.5 w-3.5 text-red-600" /> Test: Outside Radius
                </button>
              </div>

              {gpsCoords && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
                    isWithinRadius
                      ? 'bg-green-50 border-green-300 text-green-800'
                      : 'bg-red-50 border-red-300 text-red-800'
                  }`}
                >
                  <span>
                    <strong>{gpsCoords.source}:</strong> {gpsCoords.latitude}, {gpsCoords.longitude}
                  </span>
                  <span className="font-semibold tabular-nums">
                    Distance: {Math.round(distancePreview)} m ({isWithinRadius ? 'Allowed' : 'Outside Radius'})
                  </span>
                </div>
              )}

              {gpsError && (
                <p className="text-xs text-yellow-700 flex items-start gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{gpsError}</span>
                </p>
              )}
            </div>
          )}

          {actionError && (
            <div className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {!checkedIn && (
              <button type="button" onClick={handleCheckIn} disabled={acting} className="btn-primary">
                <LogIn className="h-4 w-4" />
                {acting ? 'Checking in...' : 'Check In'}
              </button>
            )}

            {checkedIn && !checkedOut && (
              <button
                type="button"
                onClick={handleCheckOut}
                disabled={acting}
                className="inline-flex items-center gap-2 rounded-md bg-yellow-600 px-4 py-2 text-sm font-medium text-white hover:bg-yellow-700 transition-colors disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" />
                {acting ? 'Checking out...' : 'Check Out'}
              </button>
            )}

            {checkedIn && checkedOut && (
              <div className="inline-flex items-center gap-2 rounded-md border border-green-300 bg-green-50 px-3.5 py-2 text-sm font-medium text-green-800">
                <CheckCircle2 className="h-4 w-4" />
                Shift completed for today.
                {todayRecord.overtime_hours > 0 && ` (+${todayRecord.overtime_hours.toFixed(2)}h OT)`}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
