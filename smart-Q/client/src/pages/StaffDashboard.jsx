import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import api from '../services/api';
import useQueueRealtime from '../hooks/useQueueRealtime';
import Pagination from '../components/Pagination';
import EmptyState from '../components/EmptyState';
import { RealtimeIndicator } from './DashboardShared';

export const StaffDashboard = () => {
  const { user } = useAuth();
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState('');
  const [queue, setQueue] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [queueLoading, setQueueLoading] = useState(true);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);
  const [appointmentTab, setAppointmentTab] = useState('upcoming');
  const [appointmentPage, setAppointmentPage] = useState(1);
  const [scanValue, setScanValue] = useState('');
  const [scanMessage, setScanMessage] = useState('');
  const [message, setMessage] = useState('');
  const today = new Date().toISOString().slice(0, 10);
  const appointmentsPerPage = 6;

  const loadQueue = useCallback(async (id) => {
    if (!id) {
      setQueue([]);
      setQueueLoading(false);
      return;
    }
    setQueueLoading(true);
    try {
      const res = await api.get(`/queues/${id}`);
      setQueue(res.data.data.tokens);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to load queue.');
    } finally {
      setQueueLoading(false);
    }
  }, []);
  const loadAppointments = useCallback(async () => {
    setAppointmentsLoading(true);
    try {
      const res = await api.get('/appointments/organization', { params: { limit: 100 } });
      setAppointments(res.data.data);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to load appointments.');
    } finally {
      setAppointmentsLoading(false);
    }
  }, []);
  useEffect(() => {
    api.get('/services').then((res) => {
      const matchingServices = res.data.data.filter((service) =>
        service.organization?._id?.toString() === String(user.organization) &&
        String(service.branch) === String(user.branch)
      );
      setServices(matchingServices);
      const liveService = matchingServices.find((service) => service.bookingMode === 'live');
      if (liveService) setServiceId(liveService._id);
    }).catch((error) => setMessage(error.response?.data?.message || 'Unable to load services.'));
    loadAppointments();
  }, [loadAppointments, user.organization, user.branch]);
  useEffect(() => { loadQueue(serviceId); }, [serviceId, loadQueue]);
  const refreshDashboard = useCallback(() => {
    loadQueue(serviceId);
    loadAppointments();
  }, [loadAppointments, loadQueue, serviceId]);
  const serviceIds = useMemo(() => services.map((service) => service._id), [services]);
  const realtimeStatus = useQueueRealtime(serviceIds, refreshDashboard);
  const nowServing = queue.find((token) => ['called', 'serving'].includes(token.status));
  const waitingTokens = queue.filter((token) => ['waiting', 'skipped'].includes(token.status));
  const sortedAppointments = appointments
    .filter((appointment) => {
      if (appointmentTab === 'today') return appointment.date === today;
      if (appointmentTab === 'history') return appointment.date < today;
      return appointment.date >= today;
    })
    .sort((first, second) =>
      first.date.localeCompare(second.date) || first.startTime.localeCompare(second.startTime)
    );
  const appointmentPages = Math.ceil(sortedAppointments.length / appointmentsPerPage);
  const visibleAppointments = sortedAppointments.slice(
    (appointmentPage - 1) * appointmentsPerPage,
    appointmentPage * appointmentsPerPage
  );

  const action = async (id, nextAction) => {
    try {
      await api.patch(`/queues/tokens/${id}`, { action: nextAction });
      await loadQueue(serviceId);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to update queue token.');
    }
  };

  const updateAppointment = async (id, nextAction) => {
    try {
      await api.patch(`/appointments/${id}`, { action: nextAction });
      await loadAppointments();
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to update appointment.');
    }
  };
  const checkInByQr = async (event) => {
    event.preventDefault();
    try {
      const response = await api.post('/checkins/scan', { code: scanValue });
      setScanMessage(response.data.message);
      setScanValue('');
      await Promise.all([loadAppointments(), loadQueue(serviceId)]);
    } catch (error) {
      setScanMessage(error.response?.data?.message || 'Unable to check in this QR code.');
    }
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-extrabold">Counter console</h1><p className="text-sm text-slate-400">Manage live queue operations.</p><RealtimeIndicator status={realtimeStatus} /></div>
        <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm">
          {services.filter((service) => service.bookingMode === 'live').map((service) => <option key={service._id} value={service._id}>{service.name}</option>)}
        </select>
        <Button disabled={!queue.some((token) => token.status === 'waiting')} onClick={() => {
          const next = queue.find((token) => token.status === 'waiting');
          if (next) action(next._id, 'call');
        }}>Call Next</Button>
      </div>
      <Card title="QR check-in" subtitle="Scan with a keyboard QR reader or paste a SmartQ QR payload">
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={checkInByQr}>
          <input value={scanValue} onChange={(e) => setScanValue(e.target.value)} required placeholder="SMARTQ|QUEUE|… or SMARTQ|APPOINTMENT|…" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
          <Button type="submit">Check in</Button>
        </form>
        {scanMessage && <p className="mt-3 text-sm text-indigo-300" role="status">{scanMessage}</p>}
      </Card>
      {message && <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300" role="alert">{message}</div>}
      <Card className="border border-indigo-500/30 bg-indigo-500/10">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-indigo-300">Now serving</p>
        {nowServing ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <p className="text-5xl font-black text-indigo-300">#{nowServing.tokenNumber}</p>
            <div className="min-w-0 flex-1 text-right">
              <p className="truncate text-xl font-bold">{nowServing.customer?.name || 'Customer'}</p>
              <p className="mt-1 text-sm capitalize text-slate-400">{nowServing.status.replace('_', ' ')}</p>
            </div>
          </div>
        ) : <p className="mt-3 text-lg font-semibold text-slate-300">No customer is being served right now.</p>}
      </Card>
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Waiting list</h2>
          <p className="text-sm text-slate-400">{waitingTokens.filter((token) => token.status === 'waiting').length} waiting</p>
        </div>
        <div className="space-y-3">
        {queueLoading ? (
          [1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-800/60" />)
        ) : waitingTokens.map((token) => (
          <Card key={token._id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-2xl font-black text-indigo-400">#{token.tokenNumber}</p><p className="text-sm text-slate-400">{token.customer?.name || 'Customer'}</p></div>
              <Badge variant={token.status === 'completed' ? 'success' : 'warning'}>{token.status}</Badge>
              <div className="flex gap-2">
                {token.status === 'waiting' && <Button size="sm" onClick={() => action(token._id, 'call')}>Call</Button>}
                {token.status === 'called' && <Button size="sm" onClick={() => action(token._id, 'start')}>Start</Button>}
                {token.status === 'serving' && <Button size="sm" onClick={() => action(token._id, 'complete')}>Complete</Button>}
                {token.status === 'skipped' && <Button size="sm" variant="secondary" onClick={() => action(token._id, 'recall')}>Recall</Button>}
                {['waiting', 'called'].includes(token.status) && <Button size="sm" variant="outline" onClick={() => action(token._id, 'no_show')}>No-show</Button>}
              </div>
            </div>
          </Card>
        ))}
        {!queueLoading && waitingTokens.length === 0 && (
          <EmptyState title="No customers waiting" description="Your queue is clear. New customers will appear here as they join." />
        )}
        </div>
      </section>
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Appointments</h2>
          <div className="flex flex-wrap gap-2" aria-label="Appointment date filter">
            {[['today', 'Today'], ['upcoming', 'Upcoming'], ['history', 'History']].map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => { setAppointmentTab(tab); setAppointmentPage(1); }}
                aria-pressed={appointmentTab === tab}
                className={`rounded-full border px-3 py-1.5 text-sm ${appointmentTab === tab ? 'border-indigo-500 bg-indigo-500/15 text-indigo-300' : 'border-slate-700 text-slate-400 hover:border-slate-500'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          {appointmentsLoading ? [1, 2, 3].map((item) => (
            <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-800/60" />
          )) : visibleAppointments.map((appointment) => (
            <Card key={appointment._id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-bold">{appointment.customer?.name} · {appointment.service?.name}</p><p className="text-xs text-slate-400">{appointment.date} at {appointment.startTime}</p></div>
                <Badge variant={appointment.status === 'completed' ? 'success' : 'info'}>{appointment.status}</Badge>
                <div className="flex gap-2">
                  {appointment.status === 'booked' && <Button size="sm" onClick={() => updateAppointment(appointment._id, 'check_in')}>Check in</Button>}
                  {appointment.status === 'checked_in' && <Button size="sm" onClick={() => updateAppointment(appointment._id, 'complete')}>Complete</Button>}
                  {appointment.status === 'booked' && <Button size="sm" variant="outline" onClick={() => updateAppointment(appointment._id, 'no_show')}>No-show</Button>}
                </div>
              </div>
            </Card>
          ))}
          {!appointmentsLoading && visibleAppointments.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
              {appointmentTab === 'history' ? 'No appointment history yet.' : 'No appointments scheduled for this period.'}
            </p>
          )}
        </div>
        {!appointmentsLoading && appointmentPages > 1 && (
          <Pagination currentPage={appointmentPage} totalPages={appointmentPages} onPageChange={setAppointmentPage} className="mt-3" />
        )}
      </section>
    </div>
  );
};

export default StaffDashboard;
