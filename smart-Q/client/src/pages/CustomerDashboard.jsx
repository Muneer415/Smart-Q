import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import api from '../services/api';
import useQueueRealtime from '../hooks/useQueueRealtime';
import { formatDate, RealtimeIndicator } from './DashboardShared';

export const CustomerDashboard = ({ user }) => {
  const [searchParams] = useSearchParams();
  const preselectedServiceId = searchParams.get('service');
  const preselectionHandled = useRef(false);
  const [services, setServices] = useState([]);
  const [tokens, setTokens] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [selectedDate, setSelectedDate] = useState(formatDate());
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [serviceRes, tokenRes, appointmentRes, notificationRes] = await Promise.all([
        api.get('/services'),
        api.get('/queues/customer/tokens'),
        api.get('/appointments/mine'),
        api.get('/notifications/mine')
      ]);
      setServices(serviceRes.data.data);
      setTokens(tokenRes.data.data);
      setAppointments(appointmentRes.data.data);
      setNotifications(notificationRes.data.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load().catch((error) => setMessage(error.response?.data?.message || 'Unable to load your dashboard.'));
  }, [load]);

  const refreshQueue = useCallback((updateType) => {
    load().catch((error) => setMessage(error.response?.data?.message || 'Unable to refresh queue updates.'));
    if (updateType === 'appointment') setAvailability([]);
  }, [load]);
  const serviceIds = useMemo(() => services.map((service) => service._id), [services]);
  const realtimeStatus = useQueueRealtime(serviceIds, refreshQueue);

  const joinQueue = async (serviceId) => {
    try {
      const res = await api.post(`/queues/${serviceId}/join`);
      setMessage(`Token ${res.data.data.tokenNumber} issued`);
      await load();
    } catch (error) { setMessage(error.response?.data?.message || 'Unable to join queue'); }
  };

  const checkAvailability = useCallback(async (serviceId, appointmentId = null, date = selectedDate) => {
    try {
      const res = await api.get('/appointments/availability', { params: { serviceId, date } });
      setAvailability(res.data.data.map((slot) => ({ ...slot, serviceId })));
      setRescheduleTarget(appointmentId);
    } catch (error) {
      setAvailability([]);
      setMessage(error.response?.data?.message || 'Unable to load available slots.');
    }
  }, [selectedDate]);

  useEffect(() => {
    if (preselectionHandled.current || !preselectedServiceId || !services.some((service) => service._id === preselectedServiceId && service.bookingMode === 'appointment')) return;
    preselectionHandled.current = true;
    checkAvailability(preselectedServiceId);
  }, [checkAvailability, preselectedServiceId, services]);

  const book = async (slot) => {
    try {
      if (rescheduleTarget) {
        await api.patch(`/appointments/${rescheduleTarget}`, { action: 'reschedule', date: selectedDate, startTime: slot.startTime, endTime: slot.endTime });
        setMessage('Appointment rescheduled');
        setRescheduleTarget(null);
      } else {
        await api.post('/appointments/book', { serviceId: slot.serviceId, date: selectedDate, startTime: slot.startTime, endTime: slot.endTime });
        setMessage('Appointment confirmed');
      }
      setAvailability([]);
      await load();
    } catch (error) { setMessage(error.response?.data?.message || 'Unable to book appointment'); }
  };

  const cancel = async (id) => {
    try {
      await api.patch(`/appointments/${id}`, { action: 'cancel' });
      await load();
      setMessage('Appointment cancelled.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to cancel appointment.');
    }
  };
  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((items) => items.map((item) => item._id === id ? { ...item, read: true } : item));
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to update notification.');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-extrabold">Hello, {user.name}</h1>
        <p className="mt-1 text-sm text-slate-400">Find a service, join a queue, or reserve a time.</p>
        <RealtimeIndicator status={realtimeStatus} />
      </div>
      {message && <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-300">{message}</div>}
      {(loading || notifications.length > 0) && (
        <section>
          <h2 className="mb-3 text-lg font-bold">Notifications</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {loading ? [1, 2].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl bg-slate-800/60" />) : notifications.slice(0, 4).map((notification) => (
              <Card key={notification._id}>
                <div className="flex items-start justify-between gap-3">
                  <div><p className="font-bold">{notification.title}</p><p className="mt-1 text-sm text-slate-400">{notification.message}</p></div>
                  {!notification.read && <Button size="sm" variant="outline" onClick={() => markRead(notification._id)}>Mark read</Button>}
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-4 text-lg font-bold">Available services</h2>
        <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {loading && [1, 2, 3].map((item) => <div key={item} className="h-56 animate-pulse rounded-2xl bg-slate-800/60" />)}
          {services.map((service) => (
            <Card key={service._id} title={service.name} subtitle={service.organization?.name} className="h-full flex flex-col" bodyClassName="flex-1 flex flex-col">
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
                <Badge variant={service.bookingMode === 'live' ? 'success' : 'info'}>{service.bookingMode === 'live' ? 'Live queue' : 'Appointment'}</Badge>
                {service.bookingMode === 'live' ? (
                  <Button size="sm" onClick={() => joinQueue(service._id)}>Join queue</Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs" />
                    <Button size="sm" variant="secondary" onClick={() => checkAvailability(service._id)}>Slots</Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      </section>

      {availability.length > 0 && (
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{rescheduleTarget ? 'Choose a new appointment time' : 'Available time slots'}</h2>
            <input type="date" value={selectedDate} onChange={(e) => {
              const date = e.target.value;
              setSelectedDate(date);
              checkAvailability(availability[0]?.serviceId, rescheduleTarget, date);
            }} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm" />
          </div>
          <div className="flex flex-wrap gap-3">
            {availability.map((slot) => (
              <button key={slot._id} disabled={slot.available < 1} onClick={() => book(slot)} className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-3 text-sm disabled:opacity-40">
                <strong>{slot.startTime}</strong><span className="ml-2 text-slate-400">{slot.available} left</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="mb-4 text-lg font-bold">My queue tokens</h2>
          <div className="grid items-stretch gap-3 md:grid-cols-2">
            {loading && [1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-2xl bg-slate-800/60" />)}
            {tokens.map((token) => (
              <Card key={token._id} className="h-full">
                <div className="flex items-center justify-between">
                  <div><p className="font-bold">{token.service?.name}</p><p className="text-xs text-slate-400">{token.date}</p></div>
                  <Badge variant={token.status === 'completed' ? 'success' : 'warning'}>{token.status}</Badge>
                  <div className="text-right"><div className="text-3xl font-black text-indigo-400">#{token.tokenNumber}</div><p className="text-xs text-slate-400">{token.position > 0 ? `Position ${token.position}` : token.status}</p></div>
                </div>
                {token.qrCode && <img alt="Queue QR" src={token.qrCode} className="mt-4 h-32 w-32 rounded-lg bg-white p-2" />}
                <Link to={`/customer/token/${token._id}`} className="mt-3 inline-flex text-sm font-semibold text-indigo-300 hover:text-indigo-200">Open live token details</Link>
              </Card>
            ))}
            {!loading && tokens.length === 0 && <p className="text-sm text-slate-500">No queue activity yet.</p>}
          </div>
        </section>
        <section>
          <h2 className="mb-4 text-lg font-bold">My appointments</h2>
          <div className="grid items-stretch gap-3 md:grid-cols-2">
            {loading && [1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-2xl bg-slate-800/60" />)}
            {appointments.map((appointment) => (
              <Card key={appointment._id} className="h-full printable-slip">
                <div className="flex items-center justify-between gap-3">
                  <div><p className="font-bold">{appointment.service?.name}</p><p className="text-xs text-slate-400">{appointment.date} at {appointment.startTime}</p></div>
                  <Badge variant={appointment.status === 'cancelled' ? 'danger' : 'info'}>{appointment.status}</Badge>
                  {appointment.status === 'booked' && <Button size="sm" variant="secondary" onClick={() => checkAvailability(appointment.service?._id, appointment._id)}>Reschedule</Button>}
                  {['booked', 'checked_in'].includes(appointment.status) && <Button size="sm" variant="outline" onClick={() => cancel(appointment._id)}>Cancel</Button>}
                </div>
                {appointment.qrCode && <div className="mt-4 flex flex-wrap items-end gap-3"><img alt="Appointment QR" src={appointment.qrCode} className="h-32 w-32 rounded-lg bg-white p-2" /><a href={appointment.qrCode} download={`smartq-appointment-${appointment._id}.png`} className="text-sm font-semibold text-indigo-300">Download QR</a><button type="button" onClick={() => window.print()} className="text-sm font-semibold text-indigo-300">Print / save PDF</button></div>}
              </Card>
            ))}
            {!loading && appointments.length === 0 && <p className="text-sm text-slate-500">No appointments yet.</p>}
          </div>
        </section>
      </div>
    </div>
  );
};

export default CustomerDashboard;
