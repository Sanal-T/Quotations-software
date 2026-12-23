const { randomBytes } = require('node:crypto');

const sessions = new Map();
const lifetime = 8 * 60 * 60 * 1000;
const cookie = 'quotation_session';
const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/' };

function sessionToken(req) {
  return (req.headers.cookie || '').split(';').map(value => value.trim())
    .find(value => value.startsWith(cookie + '='))?.slice(cookie.length + 1);
}

function setSession(req, res, user) {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
  sessions.delete(sessionToken(req));
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { user, expiresAt: now + lifetime });
  res.cookie(cookie, token, { ...cookieOptions, maxAge: lifetime, secure: process.env.SECURE_COOKIES === 'true' || req.secure });
}

function revokeStaffSessions(id) {
  for (const [token, session] of sessions) {
    if (String(session.user.id) === String(id)) sessions.delete(token);
  }
}

function readSession(req, res, next) {
  const token = sessionToken(req);
  const session = sessions.get(token);
  if (session?.expiresAt > Date.now()) req.staff = session.user;
  else sessions.delete(token);
  next();
}

function requireStaff(req, res, next) {
  if (!req.staff) return res.status(401).json({ error: 'Sign in to continue.' });
  next();
}

function requireManager(req, res, next) {
  if (!req.staff) return requireStaff(req, res, next);
  if (!['Admin', 'Front Office'].includes(req.staff.department)) {
    return res.status(403).json({ error: 'Staff administration requires management access.' });
  }
  next();
}

function logout(req, res) {
  sessions.delete(sessionToken(req));
  res.clearCookie(cookie, { ...cookieOptions, secure: process.env.SECURE_COOKIES === 'true' || req.secure });
  res.sendStatus(204);
}

module.exports = { setSession, revokeStaffSessions, readSession, requireStaff, requireManager, logout };
