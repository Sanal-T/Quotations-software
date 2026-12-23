// Single Node process per application. Use shared counters before adding replicas.
const windows = new Map();
const duration = 60_000;
module.exports = function authLimit(req, res, next) {
  const path = req.path.toLowerCase().replace(/\/+$/, '');
  if (req.method !== 'POST' || !['/login', '/send-otp', '/reset-password', '/register'].includes(path)) return next();
  const now = Date.now();
  const key = req.ip + ':' + path;
  let entry = windows.get(key);
  if (!entry || entry.until <= now) {
    entry = { count: 0, until: now + duration };
    windows.set(key, entry);
  }
  if (++entry.count > (path === '/send-otp' ? 10 : 60)) {
    res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
    return res.status(429).json({ error: 'Too many attempts. Try again shortly.' });
  }
  next();
};
setInterval(() => {
  for (const [key, entry] of windows) if (entry.until <= Date.now()) windows.delete(key);
}, duration).unref();
