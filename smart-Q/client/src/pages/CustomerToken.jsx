import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import api from '../services/api';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/Card';
import Badge from '../components/Badge';
import useQueueRealtime from '../hooks/useQueueRealtime';

const CustomerToken = () => {
  const { id } = useParams();
  const [tokens, setTokens] = useState([]);
  const [error, setError] = useState('');
  const token = useMemo(() => tokens.find((item) => item._id === id), [id, tokens]);
  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/queues/customer/tokens');
      setTokens(data.data);
      setError('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load your token.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  const realtime = useQueueRealtime(token?.service?._id ? [token.service._id] : [], load);
  const ahead = Math.max((token?.livePosition || 1) - 1, 0);
  const queueLength = token?.queueLength || 0;
  const progress = token && token.status !== 'waiting'
    ? 100
    : queueLength > 0
      ? Math.min(Math.max(Math.round(((queueLength - ahead) / queueLength) * 100), 0), 100)
      : 0;

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-3xl space-y-5">
        <Link to="/customer/home" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} />My SmartQ</Link>
        {error && <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300" role="alert">{error}</p>}
        {!token ? <Card><p className="text-sm text-slate-400">Loading your token…</p></Card> : (
          <>
            {token.status === 'called' && (
              <div className="rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-5 text-center" role="status" aria-live="assertive">
                <p className="text-2xl font-extrabold text-emerald-300">It&apos;s your turn!</p>
                <p className="mt-1 text-sm text-emerald-100/80">Please head to the counter now.</p>
              </div>
            )}
            <Card className="text-center printable-slip">
              <p className="text-xs font-bold uppercase tracking-[.2em] text-indigo-300">{token.organization?.name} · {token.service?.name}</p>
              <p className="mt-6 text-sm font-semibold text-slate-400">YOUR TOKEN</p>
              <p className="mt-1 text-7xl font-extrabold tracking-tight text-indigo-400">#{token.tokenNumber}</p>
              <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-800/60 p-4"><p className="text-xs text-slate-400">Now serving</p><p className="mt-1 text-lg font-bold">{token.nowServingTokenNumber ? `#${token.nowServingTokenNumber}` : 'Not started yet'}</p></div>
                <div className="rounded-xl bg-slate-800/60 p-4"><p className="text-xs text-slate-400">People ahead</p><p className="mt-1 text-2xl font-bold">{ahead}</p></div>
              </div>
              <p className="mt-5 text-sm text-slate-400">Estimated wait: <strong className="text-slate-100">about {token.estimatedWaitMinutes ?? 0} min</strong></p>
              <div className="mx-auto mt-4 h-2 max-w-md overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label="Queue progress" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100" aria-valuetext={`${progress}% based on your position in the queue`}>
                <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-4"><Badge variant={token.status === 'completed' ? 'success' : 'warning'}>{token.status.replace('_', ' ')}</Badge></div>
              <p className="mt-3 text-xs text-slate-500" aria-live="polite">{realtime === 'connected' ? 'Live updates are connected' : 'Reconnecting to live updates…'}</p>
            </Card>
            <Card title="Your check-in QR" subtitle="Show this at the service counter">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                {token.qrCode && <img src={token.qrCode} alt="Queue token QR code" className="h-40 w-40 rounded-xl bg-white p-2" />}
                <div className="flex flex-wrap gap-2 print:hidden">
                  {token.qrCode && <a className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm" href={token.qrCode} download={`smartq-token-${token.tokenNumber}.png`}><Download size={16} />Download QR</a>}
                  <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"><Printer size={16} />Print / save PDF</button>
                </div>
              </div>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default CustomerToken;
