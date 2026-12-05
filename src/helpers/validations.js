export function isValidEmail(email) {
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(email);
}

export function isValidPasscode(passcode) {
  const regex = /^\d{6}$/;
  return regex.test(passcode);
}

export function isStrongPassword(password) {
  const regex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/;
  return regex.test(password);
}

export function isValidWithdrawalAddress(address) {
  if (typeof address !== 'string') return false;
  if (address.length < 10 || address.length > 200) return false;
  return /^[a-zA-Z0-9._-]+$/i.test(address);
}
