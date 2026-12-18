import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Input from '../components/Input';
import Button from '../components/Button';
import Card from '../components/Card';
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js';
import toast from 'react-hot-toast';
import ThemeToggle from '../components/ThemeToggle';

const countryNames = new Intl.DisplayNames(['en'], { type: 'region' });
const countries = getCountries()
  .map((country) => ({
    code: country,
    name: countryNames.of(country) || country,
    callingCode: getCountryCallingCode(country)
  }))
  .sort((first, second) => first.name.localeCompare(second.name));

const Register = () => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    country: 'IN',
    role: 'customer',
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [otpEnabled, setOtpEnabled] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [registrationToken, setRegistrationToken] = useState('');

  const { register, requestOtp, verifyOtp } = useAuth();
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
    const { name, email, password, confirmPassword } = formData;

    if (!name || !email || !password || !confirmPassword) {
      setError('Please fill in all fields.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (otpEnabled && !registrationToken) {
      setError('Verify your phone number before completing registration.');
      return;
    }

    const enteredPhone = formData.phone.trim();
    const parsedPhone = enteredPhone
      ? parsePhoneNumberFromString(enteredPhone, formData.country)
      : undefined;
    if (enteredPhone && !parsedPhone?.isValid()) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }

    setIsSubmitting(true);
    const result = await register(name, email, password, parsedPhone?.number || '', formData.role, registrationToken);
    setIsSubmitting(false);

    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.message || 'Registration failed.');
    }
  };

  const requestPhoneOtp = async () => {
    const parsedPhone = parsePhoneNumberFromString(formData.phone.trim(), formData.country);
    if (!parsedPhone?.isValid()) {
      setError('Enter a valid phone number for the selected country.');
      return;
    }
    const result = await requestOtp({
      purpose: 'register',
      channel: 'phone',
      phone: parsedPhone.number,
      email: formData.email.trim(),
      name: formData.name.trim(),
      role: formData.role
    });
    if (!result.success) {
      setError(result.message);
      return;
    }
    setOtpSent(true);
    toast.success(result.demoOtp ? `Demo OTP: ${result.demoOtp}` : result.message, { duration: 10000 });
  };

  const verifyPhoneOtp = async () => {
    const parsedPhone = parsePhoneNumberFromString(formData.phone.trim(), formData.country);
    const result = await verifyOtp({
      purpose: 'register',
      channel: 'phone',
      phone: parsedPhone?.number,
      code: otp
    });
    if (!result.success) {
      setError(result.message);
      return;
    }
    setRegistrationToken(result.data.registrationToken);
    toast.success('Phone number verified');
  };


  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 p-4">
      <div className="fixed right-4 top-4 z-50"><ThemeToggle /></div>
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-violet-400 bg-clip-text text-transparent">
            Create Account
          </h1>
          <p className="text-sm text-slate-400 mt-2">
            Create an account to find services, appointments, and live queues.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-lg">
                {error}
              </div>
            )}

            <Input
              label="Full Name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="John Doe"
              required
            />

            <Input
              label="Email Address"
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="john@example.com"
              required
            />

            <Input
              label="Password"
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••"
              required
            />

            <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
              Country / region
              <select
                name="country"
                value={formData.country}
                onChange={handleChange}
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100"
                autoComplete="country"
              >
                {countries.map((country) => (
                  <option key={country.code} value={country.code}>
                    {country.name} (+{country.callingCode})
                  </option>
                ))}
              </select>
            </label>

            <Input
              label="Phone number (optional)"
              type="tel"
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              placeholder="Enter number without country code"
              autoComplete="tel-national"
            />
            <p className="-mt-2 text-xs text-slate-500">
              Phone numbers are optional. If provided, select your country to validate and format the number.
            </p>
            <label className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-sm">
              <input type="checkbox" checked={otpEnabled} onChange={(event) => {
                setOtpEnabled(event.target.checked);
                setRegistrationToken('');
                setOtpSent(false);
                setError('');
              }} className="mt-1 accent-indigo-500" />
              <span><strong>Verify phone with OTP</strong><span className="mt-1 block text-xs text-slate-500">Recommended for real-world registration. Password-only signup remains available.</span></span>
            </label>
            {otpEnabled && (
              <div className="space-y-3 rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-4">
                {!otpSent ? (
                  <Button type="button" className="w-full" onClick={requestPhoneOtp}>Send phone verification code</Button>
                ) : (
                  <>
                    <Input label="6-digit phone code" inputMode="numeric" value={otp} onChange={(event) => setOtp(event.target.value)} placeholder="000000" />
                    <Button type="button" className="w-full" disabled={otp.length !== 6 || Boolean(registrationToken)} onClick={verifyPhoneOtp}>{registrationToken ? 'Phone verified' : 'Verify phone'}</Button>
                  </>
                )}
              </div>
            )}

            <label className="block text-xs font-bold text-slate-400 uppercase tracking-widest">
              Account type
              <select
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100"
              >
                <option value="customer">Customer</option>
                <option value="organization_admin">Organization Admin</option>
              </select>
            </label>

            <Input
              label="Confirm Password"
              type="password"
              name="confirmPassword"
              value={formData.confirmPassword}
              onChange={handleChange}
              placeholder="••••••••"
              required
            />

            <Button
              type="submit"
              className="w-full py-2.5 mt-2"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Registering...' : 'Register'}
            </Button>
          </form>
        </Card>

        <p className="text-center text-sm text-slate-400 mt-6">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-indigo-400 hover:text-indigo-300 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
