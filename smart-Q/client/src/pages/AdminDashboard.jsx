import { useEffect, useState } from 'react';
import { QrCode } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import api from '../services/api';
import { formatDate, Metric } from './DashboardShared';

export const AdminDashboard = ({ role }) => {
  const { user, refreshUser } = useAuth();
  const [report, setReport] = useState({});
  const [organizations, setOrganizations] = useState([]);
  const [services, setServices] = useState([]);
  const [organization, setOrganization] = useState(null);
  const [staff, setStaff] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditRefresh, setAuditRefresh] = useState(0);
  const [auditAction, setAuditAction] = useState('');
  const [auditFrom, setAuditFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 29);
    return date.toISOString().slice(0, 10);
  });
  const [auditTo, setAuditTo] = useState(formatDate());
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({ name: '', category: 'Clinic', description: '', phone: '', email: '' });
  const [branchForm, setBranchForm] = useState({ name: '', address: '', phone: '' });
  const [departmentForm, setDepartmentForm] = useState({ name: '', description: '' });
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '', phone: '', branch: '' });
  const [serviceForm, setServiceForm] = useState({
    name: '', bookingMode: 'live', branch: '', department: '', averageDuration: 15,
    capacity: 1, startTime: '09:00', endTime: '09:30', slotCapacity: 1
  });

  useEffect(() => {
    setLoading(true);
    if (role === 'super_admin') {
      Promise.all([api.get('/reports/super-admin'), api.get('/organizations/admin/all'), api.get('/services')])
        .then(([r, o, s]) => { setReport(r.data.data); setOrganizations(o.data.data); setServices(s.data.data); })
        .catch((error) => setMessage(error.response?.data?.message || 'Unable to load platform administration.'))
        .finally(() => setLoading(false));
    } else if (user?.organization) {
      Promise.all([
        api.get('/reports/organization'),
        api.get('/services', { params: { organization: user.organization } }),
        api.get(`/organizations/${user.organization}`),
        api.get(`/organizations/${user.organization}/staff`)
      ]).then(([r, s, o, st]) => {
        setReport(r.data.data);
        setServices(s.data.data);
        setOrganization(o.data.data);
        setStaff(st.data.data);
      }).catch((error) => setMessage(error.response?.data?.message || 'Unable to load organization data.'))
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [role, user?.organization]);

  useEffect(() => {
    if (role !== 'super_admin') return;
    setAuditLoading(true);
    api.get('/reports/audit', { params: { action: auditAction || undefined, from: auditFrom, to: auditTo } })
      .then((response) => setAuditLogs(response.data.data))
      .catch((error) => setMessage(error.response?.data?.message || 'Unable to load audit logs.'))
      .finally(() => setAuditLoading(false));
  }, [role, auditAction, auditFrom, auditTo, auditRefresh]);

  const setStatus = async (id, status) => {
    try {
      const reason = ['rejected', 'suspended'].includes(status)
        ? window.prompt(`Reason for ${status} (optional):`) || ''
        : '';
      await api.patch(`/organizations/${id}/status`, { status, reason });
      setOrganizations((items) => items.map((item) => item._id === id ? { ...item, status } : item));
      setAuditRefresh((value) => value + 1);
      setMessage(`Organization ${status}.`);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to update organization status.');
    }
  };

  const downloadVenueQr = async (service) => {
    try {
      const { data } = await api.get(`/services/${service._id}/venue-qr`);
      const link = document.createElement('a');
      link.href = data.data.qrCode;
      link.download = `smartq-${service.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-venue.png`;
      link.click();
      toast.success('Venue QR poster downloaded');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to generate a venue QR.');
    }
  };

  const simulateCrowd = async (serviceId) => {
    try {
      const { data } = await api.post(`/queues/${serviceId}/simulate`, { count: 5 });
      setMessage(`Crowd simulation added ${data.data.created} tokens and ${data.data.progress}.`);
      setAuditRefresh((value) => value + 1);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to simulate queue activity.');
    }
  };

  const toggleStaffStatus = async (member) => {
    try {
      const { data } = await api.patch(`/organizations/${organization._id}/staff/${member._id}`, { isActive: !member.isActive });
      setStaff((items) => items.map((item) => item._id === member._id ? data.data : item));
      setMessage(`Staff account ${data.data.isActive ? 'activated' : 'deactivated'}.`);
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to update staff account.');
    }
  };

  const registerOrganization = async (event) => {
    event.preventDefault();
    try {
      await api.post('/organizations/register', form);
      await refreshUser();
      setMessage('Organization submitted for Super Admin approval.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to submit organization.');
    }
  };

  const addBranch = async (event) => {
    event.preventDefault();
    try {
      await api.post(`/organizations/${organization._id}/branches`, branchForm);
      const updated = await api.get(`/organizations/${organization._id}`);
      setOrganization(updated.data.data);
      setBranchForm({ name: '', address: '', phone: '' });
      setMessage('Branch added.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to add branch.');
    }
  };

  const addDepartment = async (event) => {
    event.preventDefault();
    try {
      await api.post(`/organizations/${organization._id}/departments`, departmentForm);
      const updated = await api.get(`/organizations/${organization._id}`);
      setOrganization(updated.data.data);
      setDepartmentForm({ name: '', description: '' });
      setMessage('Department added.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to add department.');
    }
  };

  const addStaff = async (event) => {
    event.preventDefault();
    try {
      const response = await api.post(`/organizations/${organization._id}/staff`, staffForm);
      setStaff((items) => [...items, response.data.data]);
      setAuditRefresh((value) => value + 1);
      setStaffForm({ name: '', email: '', password: '', phone: '', branch: '' });
      setMessage('Staff account created.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to create staff account.');
    }
  };

  const addService = async (event) => {
    event.preventDefault();
    try {
      const { startTime, endTime, slotCapacity, ...service } = serviceForm;
      const payload = {
        ...service,
        ...(service.bookingMode === 'appointment' ? {
          operatingDays: [1, 2, 3, 4, 5],
          slots: [{ startTime, endTime, capacity: Number(slotCapacity) }]
        } : {})
      };
      await api.post('/services', payload);
      const updated = await api.get('/services', { params: { organization: organization._id } });
      setServices(updated.data.data);
      setMessage('Service created.');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Unable to create service.');
    }
  };

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-extrabold">{role === 'super_admin' ? 'Platform administration' : 'Organization administration'}</h1><p className="mt-1 text-sm text-slate-400">Monitor operations and approval workflows.</p></div>
      {message && <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-300">{message}</div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {role === 'super_admin' ? <>
          <Metric label="Organizations" value={report.organizations} /><Metric label="Pending" value={report.pending} /><Metric label="Services" value={report.services} /><Metric label="Today's tokens" value={report.todayTokens} />
        </> : <>
          <Metric label="Services" value={report.services} /><Metric label="Waiting" value={report.waiting} /><Metric label="Completed" value={report.completed} /><Metric label="Appointments" value={report.appointments} />
        </>}
      </div>

      {role === 'super_admin' ? (
        <>
        <Card title="Organization approvals" subtitle="Approve, reject, or suspend registered organizations">
          <div className="mt-4 space-y-3">
            {loading ? [1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-lg bg-slate-800/60" />) : organizations.map((organization) => (
              <div key={organization._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-4">
                <div><p className="font-bold">{organization.name}</p><p className="text-xs text-slate-400">{organization.category} · {organization.owner?.email}</p></div>
                <Badge variant={organization.status === 'approved' ? 'success' : organization.status === 'pending' ? 'warning' : 'danger'}>{organization.status}</Badge>
                <div className="flex gap-2">
                  {organization.status === 'pending' && <>
                    <Button size="sm" onClick={() => setStatus(organization._id, 'approved')}>Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => setStatus(organization._id, 'rejected')}>Reject</Button>
                  </>}
                  {organization.status === 'approved' && (
                    <Button size="sm" variant="outline" onClick={() => setStatus(organization._id, 'suspended')}>Suspend</Button>
                  )}
                  {organization.status === 'suspended' && (
                    <Button size="sm" onClick={() => setStatus(organization._id, 'approved')}>Reactivate</Button>
                  )}
                  {organization.status === 'rejected' && (
                    <Button size="sm" onClick={() => setStatus(organization._id, 'approved')}>Approve</Button>
                  )}
                </div>
              </div>
            ))}
            {!loading && organizations.length === 0 && <p className="text-sm text-slate-400">No organizations are awaiting review.</p>}
          </div>
        </Card>
        <Card title="Audit log" subtitle="Recent platform changes, approvals, and queue actions">
          <div className="mb-4 flex flex-wrap gap-2">
            <select value={auditAction} onChange={(event) => setAuditAction(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"><option value="">All actions</option>{['organization.registered', 'organization.approved', 'organization.rejected', 'organization.suspended', 'staff.created', 'staff.activated', 'staff.deactivated', 'service.created', 'queue.joined', 'queue.call', 'queue.complete', 'queue.simulated', 'appointment.booked', 'appointment.cancel'].map((action) => <option key={action} value={action}>{action}</option>)}</select>
            <label className="text-xs text-slate-400">From<input type="date" value={auditFrom} max={auditTo} onChange={(event) => setAuditFrom(event.target.value)} className="ml-2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" /></label>
            <label className="text-xs text-slate-400">To<input type="date" value={auditTo} min={auditFrom} onChange={(event) => setAuditTo(event.target.value)} className="ml-2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" /></label>
          </div>
          <div className="space-y-2">{auditLoading ? [1, 2, 3].map((item) => <div key={item} className="h-16 animate-pulse rounded-lg bg-slate-800/60" />) : auditLogs.map((entry) => <div key={entry._id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-800 p-3 text-sm"><div><p className="font-semibold">{entry.action}</p><p className="text-xs text-slate-400">{entry.actor?.name || 'System'} · {entry.organization?.name || 'Platform'} · {entry.entityType || 'record'}</p>{entry.metadata?.reason && <p className="mt-1 text-xs text-slate-500">Reason: {entry.metadata.reason}</p>}</div><time className="text-xs text-slate-500">{new Date(entry.createdAt).toLocaleString()}</time></div>)}{!auditLoading && !auditLogs.length && <p className="text-sm text-slate-500">No matching audit events.</p>}</div>
        </Card>
        <Card title="Demo crowd simulation" subtitle="Create sample customer tokens and advance the live queue">
          <div className="space-y-2">
            {services.filter((service) => service.bookingMode === 'live').map((service) => (
              <div key={service._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-3">
                <span className="text-sm font-semibold">{service.organization?.name} · {service.name}</span>
                <Button size="sm" onClick={() => simulateCrowd(service._id)}>Simulate crowd</Button>
              </div>
            ))}
            {!services.some((service) => service.bookingMode === 'live') && <p className="text-sm text-slate-400">No live services are available.</p>}
          </div>
        </Card>
        </>
      ) : (
        !user?.organization ? (
          <Card title="Organization registration" subtitle="Submit your organization for Super Admin approval">
            <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={registerOrganization}>
              {['name', 'category', 'description', 'phone', 'email'].map((field) => (
                <input key={field} required={field !== 'description'} type={field === 'email' ? 'email' : 'text'} value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} placeholder={field[0].toUpperCase() + field.slice(1)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
              ))}
              <Button type="submit" className="md:col-span-2">Submit organization</Button>
            </form>
          </Card>
        ) : (
          <div className="space-y-6">
            {organization ? (
              <Card title={organization.name} subtitle={`${organization.category} · ${organization.email}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-slate-400">{organization.description || 'Manage branches, teams, and service booking.'}</p>
                  <Badge variant={organization.status === 'approved' ? 'success' : 'warning'}>{organization.status}</Badge>
                </div>
                {organization.status !== 'approved' && <p className="mt-3 text-sm text-amber-300">Services and staff can be added after approval.</p>}
              </Card>
            ) : <Card><p className="text-sm text-slate-400">Loading organization details…</p></Card>}

            {organization && (
              <>
                <div className="grid gap-6 lg:grid-cols-2">
                  <Card title="Branches" subtitle="Add service locations">
                    <form className="mt-4 space-y-3" onSubmit={addBranch}>
                      {['name', 'address', 'phone'].map((field) => (
                        <input key={field} required={field !== 'phone'} value={branchForm[field]} onChange={(e) => setBranchForm({ ...branchForm, [field]: e.target.value })} placeholder={field[0].toUpperCase() + field.slice(1)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                      ))}
                      <Button type="submit" className="w-full">Add branch</Button>
                    </form>
                    <div className="mt-4 space-y-2">{organization.branches.map((branch) => <div key={branch._id} className="rounded-lg border border-slate-800 p-3 text-sm"><strong>{branch.name}</strong><p className="text-slate-400">{branch.address}</p></div>)}</div>
                  </Card>
                  <Card title="Departments" subtitle="Organize services into departments">
                    <form className="mt-4 space-y-3" onSubmit={addDepartment}>
                      <input required value={departmentForm.name} onChange={(e) => setDepartmentForm({ ...departmentForm, name: e.target.value })} placeholder="Department name" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                      <input value={departmentForm.description} onChange={(e) => setDepartmentForm({ ...departmentForm, description: e.target.value })} placeholder="Description" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                      <Button type="submit" className="w-full">Add department</Button>
                    </form>
                    <div className="mt-4 space-y-2">{organization.departments.map((department) => <div key={department._id} className="rounded-lg border border-slate-800 p-3 text-sm"><strong>{department.name}</strong><p className="text-slate-400">{department.description}</p></div>)}</div>
                  </Card>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <Card title="Create service" subtitle="Configure live queue or appointment slots">
                    <form className="mt-4 space-y-3" onSubmit={addService}>
                      <input required value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} placeholder="Service name" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                      <select value={serviceForm.bookingMode} onChange={(e) => setServiceForm({ ...serviceForm, bookingMode: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">
                        <option value="live">Live queue</option><option value="appointment">Appointment</option>
                      </select>
                      <select required value={serviceForm.branch} onChange={(e) => setServiceForm({ ...serviceForm, branch: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">
                        <option value="">Select branch</option>{organization.branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                      </select>
                      <select required value={serviceForm.department} onChange={(e) => setServiceForm({ ...serviceForm, department: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">
                        <option value="">Select department</option>{organization.departments.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}
                      </select>
                      <div className="grid grid-cols-2 gap-3">
                        <input type="number" min="1" value={serviceForm.averageDuration} onChange={(e) => setServiceForm({ ...serviceForm, averageDuration: e.target.value })} aria-label="Average duration in minutes" placeholder="Duration (min)" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                        <input type="number" min="1" value={serviceForm.capacity} onChange={(e) => setServiceForm({ ...serviceForm, capacity: e.target.value })} aria-label="Service capacity" placeholder="Capacity" className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                      </div>
                      {serviceForm.bookingMode === 'appointment' && (
                        <div className="grid grid-cols-3 gap-3">
                          <input type="time" value={serviceForm.startTime} onChange={(e) => setServiceForm({ ...serviceForm, startTime: e.target.value })} aria-label="Slot start time" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" />
                          <input type="time" value={serviceForm.endTime} onChange={(e) => setServiceForm({ ...serviceForm, endTime: e.target.value })} aria-label="Slot end time" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" />
                          <input type="number" min="1" value={serviceForm.slotCapacity} onChange={(e) => setServiceForm({ ...serviceForm, slotCapacity: e.target.value })} aria-label="Slot capacity" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm" />
                        </div>
                      )}
                      <Button type="submit" className="w-full">Create service</Button>
                    </form>
                    <div className="mt-4 space-y-2">{loading ? [1, 2].map((item) => <div key={item} className="h-12 animate-pulse rounded-lg bg-slate-800/60" />) : services.map((service) => <div key={service._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 p-3 text-sm"><span>{service.name}</span><div className="flex items-center gap-2"><Badge>{service.bookingMode}</Badge><button type="button" onClick={() => downloadVenueQr(service)} className="rounded-md p-1.5 text-indigo-300 hover:bg-indigo-500/10" aria-label={`Download ${service.name} venue QR`} title="Download venue QR"><QrCode size={17} /></button>{service.bookingMode === 'live' && <Button size="sm" variant="outline" onClick={() => simulateCrowd(service._id)}>Simulate</Button>}</div></div>)}</div>
                  </Card>

                  <Card title="Staff accounts" subtitle="Create staff accounts for a specific branch">
                    <form className="mt-4 space-y-3" onSubmit={addStaff}>
                      {['name', 'email', 'password', 'phone'].map((field) => (
                        <input key={field} required={['name', 'email', 'password'].includes(field)} type={field === 'email' ? 'email' : field === 'password' ? 'password' : field === 'phone' ? 'tel' : 'text'} value={staffForm[field]} onChange={(e) => setStaffForm({ ...staffForm, [field]: e.target.value })} placeholder={field[0].toUpperCase() + field.slice(1)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" />
                      ))}
                      <select required value={staffForm.branch} onChange={(e) => setStaffForm({ ...staffForm, branch: e.target.value })} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">
                        <option value="">Assign branch</option>{organization.branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
                      </select>
                      <Button type="submit" className="w-full">Create staff account</Button>
                    </form>
                    <div className="mt-4 space-y-2">{loading ? [1, 2].map((item) => <div key={item} className="h-14 animate-pulse rounded-lg bg-slate-800/60" />) : staff.map((member) => <div key={member._id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 p-3 text-sm"><span>{member.name}<span className="block text-xs text-slate-500">{member.email}</span></span><div className="flex items-center gap-2"><Badge>{member.isActive ? 'active' : 'inactive'}</Badge><Button size="sm" variant="outline" onClick={() => toggleStaffStatus(member)}>{member.isActive ? 'Deactivate' : 'Activate'}</Button></div></div>)}</div>
                  </Card>
                </div>
              </>
            )}
          </div>
        )
      )}
    </div>
  );
};

export default AdminDashboard;
