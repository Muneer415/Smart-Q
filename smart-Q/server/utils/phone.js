import { parsePhoneNumberFromString } from 'libphonenumber-js';

export const isValidE164PhoneNumber = (value) => {
  const parsed = parsePhoneNumberFromString(value || '');
  return Boolean(parsed && parsed.number === value && parsed.isValid());
};
