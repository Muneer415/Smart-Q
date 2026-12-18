import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BellRing, Building2, CalendarDays, Clock3, QrCode, Search, ShieldCheck, Smartphone } from 'lucide-react';
import api from '../services/api';
import ThemeToggle from '../components/ThemeToggle';

const Landing = () => {
  const [organizations, setOrganizations] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loadingOrganizations, setLoadingOrganizations] = useState(true);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    api.get('/organizations')
      .then(({ data }) => setOrganizations(data.data))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load organizations.'))
      .finally(() => setLoadingOrganizations(false));
    api.get('/reports/public/summary')
      .then(({ data }) => setSummary(data.data))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load SmartQ statistics.'))
      .finally(() => setLoadingSummary(false));
  }, []);

  const visible = organizations.filter((item) =>
    `${item.name} ${item.category}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <nav className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/90 backdrop-blur-lg px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-2xl font-extrabold text-indigo-400"><img src="/smartq.svg" alt="" className="h-8 w-8" />SmartQ</Link>
          <div className="flex items-center gap-3">
            <Link to="/organizations" className="hidden text-sm font-semibold text-slate-300 hover:text-white sm:inline">Browse</Link>
            <ThemeToggle />
            <Link to="/login" className="text-sm font-semibold text-slate-300 hover:text-white">Login</Link>
            <Link to="/register" className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500">Get started</Link>
          </div>
        </div>
      </nav>

      <header className="mx-auto grid max-w-7xl gap-10 px-6 py-20 md:grid-cols-[1.15fr_.85fr] md:items-center">
        <div>
          <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-indigo-300">Digital waiting, simplified</span>
          <h1 className="mt-6 max-w-3xl text-5xl font-extrabold leading-tight md:text-6xl">
            Skip the line.<br /><span className="text-indigo-400">Keep your time.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-slate-400">
            Join live queues remotely, reserve appointments, and track every update in real time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/organizations" className="flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 font-bold hover:bg-indigo-500">
              Join a queue <ArrowRight size={18} />
            </Link>
            <Link to="/register" className="rounded-lg border border-slate-700 px-5 py-3 font-bold hover:bg-slate-900">Create account</Link>
          </div>
          <div className="mt-9 grid max-w-2xl grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-2xl font-extrabold text-indigo-300">{loadingSummary ? '—' : summary?.organizations ?? 0}</p><p className="mt-1 text-xs text-slate-400">Organizations</p></div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-2xl font-extrabold text-emerald-300">{loadingSummary ? '—' : summary?.services ?? 0}</p><p className="mt-1 text-xs text-slate-400">Services</p></div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"><p className="text-2xl font-extrabold text-sky-300">{loadingSummary ? '—' : summary?.tokensServedToday ?? 0}</p><p className="mt-1 text-xs text-slate-400">Tokens served today</p></div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {[
            [Clock3, 'Live Queue', 'Get a token and see your position.'],
            [CalendarDays, 'Appointments', 'Choose a slot that fits your day.'],
            [QrCode, 'Quick Check-in', 'Scan in with a secure QR code.'],
            [Building2, 'More organizations', 'Discover approved local providers.']
          ].map(([Icon, title, text]) => (
            <div key={title} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <Icon className="text-indigo-400" size={24} />
              <h3 className="mt-4 font-bold">{title}</h3>
              <p className="mt-2 text-sm text-slate-400">{text}</p>
            </div>
          ))}
        </div>
      </header>

      <section id="how-it-works" className="border-t border-slate-900 px-6 py-16">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Simple by design</p>
          <h2 className="mt-2 text-3xl font-extrabold">How it works</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              ['01', 'Choose a service', 'Find an approved local provider and select the service you need.'],
              ['02', 'Join or book', 'Take a live queue token or reserve an appointment that fits your day.'],
              ['03', 'Stay in control', 'Track your place and updates, then arrive when it is nearly your turn.']
            ].map(([number, title, text]) => (
              <article key={number} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <p className="text-sm font-extrabold tracking-widest text-indigo-400">{number}</p>
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-slate-900 bg-slate-900/40 px-6 py-16">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Built for smoother visits</p>
          <h2 className="mt-2 text-3xl font-extrabold">Everything you need, before you arrive</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [Clock3, 'Live queue tracking', 'See your position and estimated wait in real time.'],
              [CalendarDays, 'Flexible appointments', 'Book, reschedule, and manage upcoming visits.'],
              [BellRing, 'Timely updates', 'Get notified when your turn is approaching.'],
              [ShieldCheck, 'Secure check-in', 'Use your private QR token for a quick counter check-in.']
            ].map(([Icon, title, text]) => (
              <article key={title} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
                <Icon className="text-indigo-400" size={24} />
                <h3 className="mt-4 font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="organizations" className="border-t border-slate-900 bg-slate-900/40 px-6 py-16">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-400">Discover</p>
              <h2 className="mt-2 text-3xl font-extrabold">Approved organizations</h2>
            </div>
            <label className="flex w-full items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 md:w-80">
              <Search size={16} className="text-slate-500" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} className="w-full bg-transparent py-3 text-sm outline-none" placeholder="Search organizations" />
            </label>
          </div>
          {error && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300" role="alert">{error}</p>}
          {loadingOrganizations ? (
            <div className="mt-8 grid gap-4 md:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-48 animate-pulse rounded-xl bg-slate-900" />)}</div>
          ) : visible.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-slate-700 p-10 text-center text-slate-400">
              No organizations found. Run the seed script or approve an organization.
            </div>
          ) : (
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {visible.map((organization) => (
                <article key={organization._id} className="rounded-xl border border-slate-800 bg-slate-950 p-5">
                  <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-bold text-emerald-400">{organization.category}</span>
                  <h3 className="mt-4 text-xl font-bold">{organization.name}</h3>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-400">{organization.description}</p>
                  <Link to={`/organizations/${organization._id}`} className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-indigo-400">View services <ArrowRight size={16} /></Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="border-t border-indigo-500/20 bg-indigo-600/10 px-6 py-12">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div><p className="text-2xl font-extrabold">Make your next visit easier.</p><p className="mt-2 text-sm text-slate-400">Find a provider, book ahead, or join the live queue from anywhere.</p></div>
          <Link to="/organizations" className="inline-flex items-center gap-2 self-start rounded-lg bg-indigo-600 px-5 py-3 font-bold text-white hover:bg-indigo-500 sm:self-auto">Find a service <ArrowRight size={17} /></Link>
        </div>
      </section>
      <footer className="border-t border-slate-800 px-6 py-10">
        <div className="mx-auto grid max-w-7xl gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div><Link to="/" className="flex items-center gap-2 text-xl font-extrabold text-indigo-300"><img src="/smartq.svg" alt="" className="h-7 w-7" />SmartQ</Link><p className="mt-3 max-w-xs text-sm leading-6 text-slate-500">Less waiting, clearer updates, and more time for what matters.</p></div>
          <div><h3 className="font-bold">Explore</h3><div className="mt-3 grid gap-2 text-sm text-slate-400"><Link to="/organizations" className="hover:text-white">Browse services</Link><a href="#how-it-works" className="hover:text-white">How it works</a><a href="#features" className="hover:text-white">Features</a></div></div>
          <div><h3 className="font-bold">Your account</h3><div className="mt-3 grid gap-2 text-sm text-slate-400"><Link to="/login" className="hover:text-white">Sign in</Link><Link to="/register" className="hover:text-white">Create an account</Link></div></div>
          <div className="flex items-start gap-3 text-sm text-slate-500"><Smartphone size={18} className="mt-0.5 shrink-0 text-indigo-400" /><p>Use SmartQ on your phone or desktop and keep your place in the loop.</p></div>
        </div>
        <p className="mx-auto mt-8 max-w-7xl border-t border-slate-800 pt-5 text-xs text-slate-500">© {new Date().getFullYear()} SmartQ. All rights reserved.</p>
      </footer>
    </div>
  );
};

export default Landing;
