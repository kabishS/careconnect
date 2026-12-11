export function validatePinFormat(pin) {
  return /^\d{4}$/.test(String(pin || '').trim());
}
