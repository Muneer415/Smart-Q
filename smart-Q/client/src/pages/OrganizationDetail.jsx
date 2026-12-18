import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Clock3 } from 'lucide-react';
import api from '../services/api';
import Navbar from '../components/Navbar';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import { useAuth } from '../context/AuthContext';

const OrganizationDetail = () => {
  const { id } = useParams();
  const [organization, setOrganization] = useState(null);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([api.get(`/organizations/${id}/public`), api.get('/services', { params: { organization: id } })])
      .then(([organizationResponse, serviceResponse]) => {
        setOrganization(organizationResponse.data.data);
        setServices(serviceResponse.data.data);
      })
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load this organization.'))
      .finally(() => setLoading(false));
  }, [id]);

  const joinQueue = async (serviceId) => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      const { data } = await api.post(`/queues/${serviceId}/join`);
      navigate(`/customer/token/${data.data._id}`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to join this queue.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 md:px-6">
        <Link to="/organizations" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16} />All organizations</Link>
        {error && <p className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300" role="alert">{error}</p>}
        {loading && <div className="mt-8 grid gap-4 md:grid-cols-2"><div className="h-64 animate-pulse rounded-3xl bg-slate-900 md:col-span-2" />{[1, 2].map((item) => <div key={item} className="h-48 animate-pulse rounded-2xl bg-slate-900" />)}</div>}
        {organization && (
          <>
            <header className="my-8 rounded-3xl border border-slate-800 bg-gradient-to-br from-indigo-950/70 to-slate-900 p-6 md:p-10">
              <Badge variant="primary">{organization.category}</Badge>
              <h1 className="mt-4 text-3xl font-extrabold md:text-5xl">{organization.name}</h1>
              <p className="mt-3 max-w-2xl text-slate-300">{organization.description}</p>
              <p className="mt-5 text-sm text-slate-400">{organization.branches?.length || 0} branches · {services.length} services</p>
            </header>
            <section>
              <h2 className="mb-4 text-xl font-bold">Available services</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {services.map((service) => (
                  <Card key={service._id}>
                    <div className="flex items-start justify-between gap-4">
                      <div><h3 className="text-lg font-bold">{service.name}</h3><p className="mt-1 text-sm text-slate-400">{service.description}</p></div>
                      <Badge variant={service.bookingMode === 'live' ? 'success' : 'info'}>{service.bookingMode === 'live' ? 'Live queue' : 'Appointment'}</Badge>
                    </div>
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm text-slate-400"><Clock3 size={16} />~{service.averageDuration} min</span>
                      {service.bookingMode === 'live'
                        ? <Button onClick={() => joinQueue(service._id)}>Join queue</Button>
                        : <Button variant="secondary" onClick={() => navigate(user ? `/customer/appointments?service=${service._id}` : '/login')}><CalendarDays size={16} className="mr-2" />Book time</Button>}
                    </div>
                  </Card>
                ))}
                {!services.length && <Card><p className="text-sm text-slate-400">No active services are available right now.</p></Card>}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};

export default OrganizationDetail;
