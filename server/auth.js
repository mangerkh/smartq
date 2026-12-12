const { createHmac, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const ttl = 8 * 60 * 60 * 1000;
const sessions = new Map();
const attempts = new Map();
const genericError = 'تعذّر تسجيل الدخول. تحقّق من بيانات الدخول.';
let developerHash;
let fingerprintKey;

function initAuth(key) {
  fingerprintKey = key;
  const password = process.env.SMARTQ_DEVELOPER_PASSWORD;
  developerHash = password ? hashPassword(password) : Promise.resolve(null);
}

function fingerprint(password) {
  return createHmac('sha256', fingerprintKey).update(password).digest('hex');
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 32, options);
  return { salt, hash: hash.toString('hex') };
}

async function verifyPassword(password, stored) {
  const hash = await derive(password, stored?.salt || 'smartquiz-invalid-account', 32, options);
  return timingSafeEqual(hash, stored ? Buffer.from(stored.hash, 'hex') : Buffer.alloc(32)) && Boolean(stored);
}

function rateLimit(role, limit) {
  return (req, res, next) => {
    const now = Date.now();
    const key = (typeof role === 'function' ? role(req) : role) + ':' + req.ip;
    for (const [address, attempt] of attempts) {
      if (attempt.until <= now) attempts.delete(address);
    }
    const current = attempts.get(key) || { count: 0, until: now + 15 * 60 * 1000 };
    if (current.count >= limit) return res.status(429).set('Retry-After', String(Math.ceil((current.until - now) / 1000))).json({
      error: 'محاولات كثيرة. أعد المحاولة بعد انتهاء فترة الانتظار.'
    });
    current.count += 1;
    attempts.set(key, current);
    req.clearLoginLimit = () => attempts.delete(key);
    next();
  };
}

function issueSession(role, id) {
  const now = Date.now();
  for (const [key, session] of sessions) {
    if (session.expires <= now) sessions.delete(key);
  }
  const token = randomBytes(32).toString('base64url');
  sessions.set('Bearer ' + token, { role, id, expires: now + ttl });
  return token;
}

function revoke(role, id) {
  for (const [key, session] of sessions) {
    if (session.role === role && session.id === id) sessions.delete(key);
  }
}

function logout(req) {
  sessions.delete(req.get('Authorization'));
}

function authenticate(...roles) {
  return (req, res, next) => {
    const session = sessions.get(req.get('Authorization'));
    if (!session || session.expires <= Date.now() || !roles.includes(session.role)) {
      return res.status(401).json({ error: 'يرجى تسجيل الدخول بالصلاحية المطلوبة' });
    }
    req.identity = session;
    next();
  };
}

module.exports = {
  authenticate, fingerprint, genericError, hashPassword, initAuth, issueSession, logout, rateLimit,
  revoke, verifyPassword, developerCredential: () => developerHash
};
