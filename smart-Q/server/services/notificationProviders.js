import nodemailer from 'nodemailer';

let emailTransport;

const configuredTwilio = () => process.env.TWILIO_ACCOUNT_SID &&
  process.env.TWILIO_AUTH_TOKEN &&
  process.env.TWILIO_FROM_NUMBER;

const getEmailTransport = async () => {
  if (emailTransport) return emailTransport;
  if (process.env.SMTP_HOST) {
    emailTransport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
      } : undefined
    });
    return emailTransport;
  }
  if (process.env.EMAIL_ETHEREAL === 'true') {
    const account = await nodemailer.createTestAccount();
    emailTransport = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: account.user, pass: account.pass }
    });
    return emailTransport;
  }
  return null;
};

export const sendEmail = async ({ to, subject, text }) => {
  const transport = await getEmailTransport();
  if (!transport) {
    if (process.env.NODE_ENV === 'development') {
      console.info(`[SmartQ demo email] to=${to} subject="${subject}" body="${text}"`);
      return { demo: true };
    }
    throw new Error('Email is not configured. Set SMTP_* or EMAIL_ETHEREAL=true.');
  }
  const result = await transport.sendMail({
    from: process.env.EMAIL_FROM || 'SmartQ <no-reply@smartq.local>',
    to,
    subject,
    text
  });
  const previewUrl = nodemailer.getTestMessageUrl(result);
  if (previewUrl) console.info(`[SmartQ Ethereal preview] ${previewUrl}`);
  return result;
};

const sendSms = async ({ to, text }) => {
  if (!configuredTwilio()) {
    if (process.env.NODE_ENV === 'development') {
      console.info(`[SmartQ demo SMS] to=${to} body="${text}"`);
      return { demo: true };
    }
    throw new Error('SMS is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER.');
  }
  const account = process.env.TWILIO_ACCOUNT_SID;
  const credentials = Buffer.from(`${account}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
  const body = new URLSearchParams({
    To: to,
    From: process.env.TWILIO_FROM_NUMBER,
    Body: text
  });
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`SMS provider rejected the message (${response.status}): ${detail.slice(0, 300)}`);
  }
  return response.json();
};

export const sendOtp = async ({ channel, destination, code, purpose }) => {
  const text = `Your SmartQ ${purpose} code is ${code}. It expires in 10 minutes.`;
  if (process.env.NODE_ENV === 'development') {
    console.info(`[SmartQ demo OTP] ${channel} ${destination}: ${code}`);
  }
  if (channel === 'phone') await sendSms({ to: destination, text });
  else await sendEmail({ to: destination, subject: 'Your SmartQ verification code', text });
  return process.env.NODE_ENV === 'development' ? { demoOtp: code } : {};
};

export const sendAppointmentReminder = async (appointment, user, service) => {
  if (user.email) {
    await sendEmail({
      to: user.email,
      subject: 'SmartQ appointment reminder',
      text: `Reminder: ${service.name} is scheduled for ${appointment.date} at ${appointment.startTime}.`
    });
  }
};
