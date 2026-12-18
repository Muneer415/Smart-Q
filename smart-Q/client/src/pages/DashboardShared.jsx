import Card from '../components/Card';

export const formatDate = () => new Date().toISOString().slice(0, 10);

export const Metric = ({ label, value }) => (
  <Card>
    <p className="text-xs font-bold uppercase tracking-widest text-slate-500">{label}</p>
    <p className="mt-2 text-3xl font-extrabold text-white">{value ?? 0}</p>
  </Card>
);

export const RealtimeIndicator = ({ status }) => {
  const label = status === 'connected'
    ? 'Live queue updates connected'
    : status === 'disconnected'
      ? 'Live queue updates unavailable'
      : status === 'reconnecting'
        ? 'Live queue disconnected; reconnecting…'
        : 'Connecting to live queue updates…';
  const color = status === 'connected' ? 'text-emerald-400' : status === 'disconnected' ? 'text-red-400' : 'text-amber-300';

  return <p className={`text-xs ${color}`} role="status" aria-live="polite">{label}</p>;
};
