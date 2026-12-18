import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../services/api';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/Card';
import Button from '../components/Button';
import Table from '../components/Table';

const today = new Date().toISOString().slice(0, 10);
const fromDefault = () => {
  const date = new Date();
  date.setDate(date.getDate() - 29);
  return date.toISOString().slice(0, 10);
};

const Analytics = ({ scope = 'organization' }) => {
  const [from, setFrom] = useState(fromDefault);
  const [to, setTo] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const endpoint = `/reports/${scope}/analytics`;

  useEffect(() => {
    setLoading(true);
    api.get(endpoint, { params: { from, to } })
      .then(({ data: response }) => setData(response.data))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load analytics.'))
      .finally(() => setLoading(false));
  }, [endpoint, from, to]);

  const exportCsv = async () => {
    try {
      const response = await api.get(`${endpoint}.csv`, { params: { from, to }, responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `smartq-${scope}-analytics-${from}-to-${to}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to export CSV.');
    }
  };

  const rows = data?.staffPerformance || [];
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Performance</p><h1 className="mt-2 text-3xl font-extrabold">Analytics</h1><p className="mt-1 text-sm text-slate-400">Operational trends from MongoDB aggregation.</p></div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-400">From<input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100" /></label>
            <label className="text-xs text-slate-400">To<input type="date" value={to} min={from} max={today} onChange={(event) => setTo(event.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100" /></label>
            <Button variant="outline" onClick={exportCsv}><Download size={16} className="mr-2" />Export CSV</Button>
          </div>
        </header>
        {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
        {loading ? <div className="grid gap-4 md:grid-cols-2"><div className="h-64 animate-pulse rounded-2xl bg-slate-900" /><div className="h-64 animate-pulse rounded-2xl bg-slate-900" /></div> : data && (
          <>
            <Card title="SmartQ insight"><p className="text-slate-300">{data.insight || 'More completed services will generate operational insights.'}</p></Card>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card title="Tokens served per day">
                <div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.dailyTokens || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} height={48} label={{ value: 'Date', position: 'insideBottom', offset: -4, fill: '#94a3b8' }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} width={52} label={{ value: 'Tokens served', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
                  <Tooltip formatter={(value) => [value, 'Tokens served']} /><Legend />
                  <Line type="monotone" dataKey="count" name="Tokens served" stroke="#818cf8" strokeWidth={3} />
                </LineChart></ResponsiveContainer></div>
              </Card>
              <Card title="Peak hours">
                <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.peakHours || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} height={48} label={{ value: 'Hour', position: 'insideBottom', offset: -4, fill: '#94a3b8' }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} width={52} label={{ value: 'Queue entries', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
                  <Tooltip formatter={(value) => [value, 'Queue entries']} /><Legend />
                  <Bar dataKey="count" name="Queue entries" fill="#818cf8" radius={[6, 6, 0, 0]} />
                </BarChart></ResponsiveContainer></div>
              </Card>
              <Card title="Appointments vs walk-ins">
                <div className="h-64"><ResponsiveContainer width="100%" height="100%"><PieChart>
                  <Pie data={data.bookingMix || []} dataKey="count" nameKey="name" outerRadius={90} label={({ name }) => name}>
                    {(data.bookingMix || []).map((entry, index) => <Cell key={entry.name} fill={['#818cf8', '#34d399'][index % 2]} />)}
                  </Pie>
                  <Tooltip formatter={(value, name) => [value, name]} /><Legend />
                </PieChart></ResponsiveContainer></div>
              </Card>
              <Card title={`No-show rate · ${data.noShowRate.rate}%`}>
                <div className="h-64"><ResponsiveContainer width="100%" height="100%"><PieChart>
                  <Pie data={[{ name: 'No-show', count: data.noShowRate.noShows }, { name: 'Attended', count: Math.max(data.noShowRate.total - data.noShowRate.noShows, 0) }]} dataKey="count" nameKey="name" innerRadius={55} outerRadius={90} label={({ name }) => name}>
                    <Cell fill="#fb7185" /><Cell fill="#34d399" />
                  </Pie>
                  <Tooltip formatter={(value, name) => [value, name]} /><Legend />
                </PieChart></ResponsiveContainer></div>
              </Card>
              <Card title="Service performance">
                <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.serviceMetrics || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="serviceName" tick={{ fill: '#94a3b8', fontSize: 10 }} height={48} label={{ value: 'Service', position: 'insideBottom', offset: -4, fill: '#94a3b8' }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} width={52} label={{ value: 'Minutes', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
                  <Tooltip formatter={(value, name) => [`${value} min`, name]} /><Legend />
                  <Bar dataKey="averageWaitMinutes" name="Average wait" fill="#818cf8" />
                  <Bar dataKey="averageServiceMinutes" name="Average service time" fill="#34d399" />
                </BarChart></ResponsiveContainer></div>
              </Card>
              <Card title="Busiest services">
                <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.busiestServices || []} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} height={42} label={{ value: 'Tokens', position: 'insideBottom', offset: -4, fill: '#94a3b8' }} />
                  <YAxis type="category" dataKey="name" width={125} tick={{ fill: '#94a3b8', fontSize: 10 }} label={{ value: 'Service', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
                  <Tooltip formatter={(value) => [value, 'Tokens']} /><Legend />
                  <Bar dataKey="count" name="Tokens" fill="#38bdf8" radius={[0, 6, 6, 0]} />
                </BarChart></ResponsiveContainer></div>
              </Card>
            </div>
            {scope === 'super-admin' && <Card title="Organizations by status"><div className="h-60"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.organizationsByStatus || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="status" tick={{ fill: '#94a3b8' }} height={45} label={{ value: 'Organization status', position: 'insideBottom', offset: -4, fill: '#94a3b8' }} />
              <YAxis tick={{ fill: '#94a3b8' }} width={52} label={{ value: 'Organizations', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
              <Tooltip formatter={(value) => [value, 'Organizations']} /><Legend />
              <Bar dataKey="count" name="Organizations" fill="#818cf8" radius={[6, 6, 0, 0]} />
            </BarChart></ResponsiveContainer></div></Card>}
            {scope === 'super-admin' && <Card title="Organization growth per week"><div className="h-60"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.organizationGrowth || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="week" tick={{ fill: '#94a3b8', fontSize: 11 }} height={48} label={{ value: 'Week starting', position: 'insideBottom', offset: -4, fill: '#94a3b8' }} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8' }} width={52} label={{ value: 'New organizations', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
              <Tooltip formatter={(value) => [value, 'New organizations']} /><Legend />
              <Line type="monotone" dataKey="count" name="New organizations" stroke="#34d399" strokeWidth={3} />
            </LineChart></ResponsiveContainer></div></Card>}
            <Card title="Staff performance"><Table headers={['Staff member', 'Completed', 'Avg. service time']} data={rows} emptyMessage="No completed staff work in this date range." renderRow={(row) => <tr key={row.staffId}><td className="px-6 py-3 text-sm">{row.staffName}</td><td className="px-6 py-3 text-sm">{row.completed}</td><td className="px-6 py-3 text-sm">{row.averageServiceMinutes} min</td></tr>} /></Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Analytics;
