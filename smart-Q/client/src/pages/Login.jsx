import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Input from '../components/Input';
import Button from '../components/Button';
import Card from '../components/Card';
import toast from 'react-hot-toast';
import ThemeToggle from '../components/ThemeToggle';

const demoAccounts = [
  { role: 'Customer', email: 'customer@smartq.local' },
  { role: 'Staff', email: 'staff@citycare.local' },
  { role: 'Org Admin', email: 'admin@citycare.local' }
];

const Login = () => {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [authMode, setAuthMode] = useState('password');
  const [otpChannel, setOtpChannel] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login, requestOtp, verifyOtp } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      setError('Please fill in all fields.');
      return;
    }

    setIsSubmitting(true);
    const result = await login(formData.email, formData.password);
    setIsSubmitting(false);

    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.message || 'Invalid email or password.');
    }
  };

  const loginAsDemo = async (email) => {
    setIsSubmitting(true);
    const result = await login(email, 'Password123');
    setIsSubmitting(false);
    if (result.success) {
      toast.success(`Signed in as ${result.user.role.replace('_', ' ')}`);
      navigate('/dashboard');
    } else {
      setError(result.message || 'Unable to sign in with this demo account.');
    }
  };

  const sendCode = async () => {
    setError('');
    const destination = otpChannel === 'phone' ? phone.trim() : formData.email.trim();
    if (!destination) {
      setError(otpChannel === 'phone' ? 'Enter your phone number with country code.' : 'Enter your account email.');
      return;
    }
    const result = await requestOtp({
      purpose: 'login',
      channel: otpChannel,
      ...(otpChannel === 'phone' ? { phone: destination } : { email: destination })
    });
    if (!result.success) {
      setError(result.message);
      return;
    }
    setOtpSent(true);
    toast.success(result.demoOtp ? `Demo OTP: ${result.demoOtp}` : result.message, { duration: 10000 });
  };

  const verifyCode = async () => {
    setIsSubmitting(true);
    const result = await verifyOtp({
      purpose: 'login',
      channel: otpChannel,
      code: otp,
      ...(otpChannel === 'phone' ? { phone: phone.trim() } : { email: formData.email.trim() })
    });
    setIsSubmitting(false);
    if (result.success) {
      toast.success('Signed in successfully');
      navigate('/dashboard');
    } else {
      setError(result.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/smartq.svg" alt="" className="mx-auto mb-4 h-12 w-12" />
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
            Welcome Back
          </h1>
          <p className="text-sm text-slate-400 mt-2">
            Sign in to manage your SmartQ appointments and queue visits.
          </p>
        </div>

        <Card>
          <div className="mb-5 grid grid-cols-2 rounded-lg bg-slate-800/60 p-1">
            {[['password', 'Password'], ['otp', 'Phone / email OTP']].map(([mode, label]) => (
              <button key={mode} type="button" onClick={() => { setAuthMode(mode); setError(''); setOtpSent(false); }} className={`rounded-md px-3 py-2 text-sm font-semibold transition ${authMode === mode ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>{label}</button>
            ))}
          </div>
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            {authMode === 'password' ? (
              <>
                <Input label="Email Address" type="email" name="email" value={formData.email} onChange={handleChange} placeholder="name@domain.com" required />
                <Input label="Password" type="password" name="password" value={formData.password} onChange={handleChange} placeholder="Enter your password" required />
                <Button type="submit" className="w-full py-2.5 mt-2" disabled={isSubmitting}>{isSubmitting ? 'Signing in...' : 'Sign In'}</Button>
              </>
            ) : (
              <div className="space-y-4">
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400">Send code to
                  <select value={otpChannel} onChange={(event) => { setOtpChannel(event.target.value); setOtpSent(false); }} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm normal-case tracking-normal text-slate-100">
                    <option value="phone">Phone number</option><option value="email">Email address</option>
                  </select>
                </label>
                {otpChannel === 'phone'
                  ? <Input label="Phone number" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+14155550123" required />
                  : <Input label="Email address" type="email" name="email" value={formData.email} onChange={handleChange} placeholder="name@domain.com" required />}
                {otpSent && <Input label="6-digit verification code" inputMode="numeric" value={otp} onChange={(event) => setOtp(event.target.value)} placeholder="000000" required />}
                {!otpSent
                  ? <Button type="button" className="w-full" onClick={sendCode}>Send verification code</Button>
                  : <Button type="button" className="w-full" disabled={isSubmitting || otp.length !== 6} onClick={verifyCode}>{isSubmitting ? 'Verifying...' : 'Verify & sign in'}</Button>}
                <p className="text-xs text-slate-500">Phone codes use international format. In development, the demo code appears in a toast and server console.</p>
              </div>
            )}
          </form>
          <div className="mt-6 border-t border-slate-800 pt-5">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Demo mode · Password123</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {demoAccounts.map((account) => (
                <button key={account.role} type="button" disabled={isSubmitting} onClick={() => loginAsDemo(account.email)} className="rounded-lg border border-slate-700 px-3 py-2 text-left transition hover:border-indigo-500 hover:bg-indigo-500/10 disabled:opacity-50">
                  <span className="block text-sm font-semibold text-slate-200">{account.role}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">{account.email}</span>
                </button>
              ))}
            </div>
          </div>
        </Card>

        <p className="text-center text-sm text-slate-400 mt-6">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-indigo-400 hover:text-indigo-300 hover:underline">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
