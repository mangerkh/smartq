export function normalizeStudentName(input) {
  if (typeof input !== 'string') return '';
  const name = input.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return name.length <= 120 && /^(?:\p{L}\p{M}*)+(?: (?:\p{L}\p{M}*)+)*$/u.test(name) ? name : '';
}

export function studentNameKey(name) {
  return name.normalize('NFC').replace(/\p{M}/gu, '').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function normalizeStudentNumber(input) {
  if (typeof input !== 'string') return '';
  const number = input.trim().replace(/[٠-٩۰-۹]/gu, (digit) => String(digit.codePointAt(0) & 15));
  return /^\d{1,32}$/.test(number) ? number : '';
}

export const studentNameError = 'يرجى إدخال اسم صحيح يحتوي على حروف فقط.';
export const studentNumberError = 'يرجى إدخال رقم الطالب باستخدام الأرقام فقط.';
