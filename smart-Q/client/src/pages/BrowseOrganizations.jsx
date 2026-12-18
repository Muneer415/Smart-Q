import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, Clock3, Search } from 'lucide-react';
import api from '../services/api';
import Navbar from '../components/Navbar';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';

const categories = ['All', 'Clinic', 'Bank', 'Salon', 'Govt Office'];

const BrowseOrganizations = () => {
  const [organizations, setOrganizations] = useState([]);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/organizations')
      .then(({ data }) => setOrganizations(data.data))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load organizations.'))
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => organizations.filter((organization) =>
    (category === 'All' || organization.category?.toLowerCase() === category.toLowerCase()) &&
    `${organization.name} ${organization.category}`.toLowerCase().includes(search.toLowerCase())
  ), [category, organizations, search]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-10 md:px-6">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-indigo-400">Find a service</p>
            <h1 className="mt-2 text-3xl font-extrabold md:text-4xl">Browse organizations</h1>
            <p className="mt-2 text-sm text-slate-400">Choose a nearby provider and see live queue or appointment options.</p>
          </div>
          <label className="flex w-full items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 md:max-w-sm">
            <Search size={17} className="text-slate-500" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="w-full bg-transparent py-3 text-sm outline-none" placeholder="Search providers" aria-label="Search organizations" />
          </label>
        </div>
        <div className="my-6 flex flex-wrap gap-2" aria-label="Organization categories">
          {categories.map((item) => (
            <button key={item} type="button" onClick={() => setCategory(item)} className={`rounded-full border px-4 py-2 text-sm transition ${category === item ? 'border-indigo-500 bg-indigo-500/15 text-indigo-300' : 'border-slate-700 text-slate-400 hover:border-slate-500'}`}>
              {item}
            </button>
          ))}
        </div>
        {error && <p className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300" role="alert">{error}</p>}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-52 animate-pulse rounded-2xl bg-slate-900" />)}</div>
        ) : visible.length ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((organization) => (
              <Card key={organization._id} className="h-full flex flex-col transition hover:-translate-y-1" bodyClassName="flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-300"><Building2 size={22} /></div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${organization.isOpen ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-700/60 text-slate-400'}`}>
                    {organization.isOpen ? 'Open now' : 'Closed'}
                  </span>
                </div>
                <p className="mt-4 text-xs font-bold uppercase tracking-wider text-indigo-300">{organization.category}</p>
                <h2 className="mt-1 text-xl font-bold">{organization.name}</h2>
                <p className="mt-2 line-clamp-2 min-h-10 text-sm text-slate-400">{organization.description || 'Explore available services and booking options.'}</p>
                <div className="mt-auto flex items-center justify-between border-t border-slate-800 pt-4 text-sm">
                  <span className="flex items-center gap-1.5 text-slate-400"><Clock3 size={15} />{organization.estimatedWaitMinutes === 0 ? 'No wait' : `${organization.estimatedWaitMinutes} min average wait`}</span>
                  <Link to={`/organizations/${organization._id}`} className="inline-flex items-center gap-1 font-semibold text-indigo-300 hover:text-indigo-200">Explore <ArrowRight size={15} /></Link>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No organizations found" description="Try a different search or category. New providers appear here after approval." icon={Building2} />
        )}
      </main>
    </div>
  );
};

export default BrowseOrganizations;
