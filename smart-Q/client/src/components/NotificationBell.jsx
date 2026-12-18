import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell } from 'lucide-react';
import api from '../services/api';
import useQueueRealtime from '../hooks/useQueueRealtime';

const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const serviceIds = useMemo(() => [], []);
  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications/mine');
      setNotifications(data.data);
      setUnreadCount(data.unreadCount ?? data.data.filter((notification) => !notification.read).length);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load notifications.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useQueueRealtime(serviceIds, load);

  const markRead = async (id) => {
    try {
      const notification = notifications.find((item) => item._id === id);
      if (!notification || notification.read) return;
      await api.patch(`/notifications/${id}/read`);
      setNotifications((items) => items.map((item) => item._id === id ? { ...item, read: true } : item));
      setUnreadCount((count) => Math.max(count - 1, 0));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update notification.');
    }
  };
  return (
    <div className="relative">
      <button type="button" aria-label={`${unreadCount} unread notifications`} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="relative rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:bg-slate-800">
        <Bell size={17} />
        {unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
      </button>
      {open && <div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3"><strong className="text-sm">Notifications</strong><span className="text-xs text-slate-500">{unreadCount} unread</span></div>
        {error && <p className="px-4 py-2 text-xs text-rose-300" role="alert">{error}</p>}
        <div className="max-h-80 overflow-y-auto">
          {notifications.slice(0, 10).map((notification) => (
            <button type="button" key={notification._id} onClick={() => !notification.read && markRead(notification._id)} className={`block w-full border-b border-slate-800/70 px-4 py-3 text-left transition hover:bg-slate-800/70 ${notification.read ? 'opacity-70' : ''}`}>
              <span className="flex items-center justify-between gap-2 text-sm font-semibold">{notification.title}{!notification.read && <span className="h-2 w-2 rounded-full bg-indigo-400" />}</span>
              <span className="mt-1 block text-xs text-slate-400">{notification.message}</span>
            </button>
          ))}
          {!notifications.length && !error && <p className="px-4 py-8 text-center text-sm text-slate-500">You are all caught up.</p>}
        </div>
      </div>}
    </div>
  );
};

export default NotificationBell;
