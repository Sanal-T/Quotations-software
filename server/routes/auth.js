const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
if (process.env.SMTP_CONFIG_FILE) {
  require('dotenv').config({ path: process.env.SMTP_CONFIG_FILE, quiet: true });
}
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { randomBytes, randomInt, scryptSync, timingSafeEqual } = require('node:crypto');
const { setSession, revokeStaffSessions, requireStaff, requireManager, logout } = require('../services/staffSession');

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return 'scrypt$' + salt + '$' + scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  if (!stored.startsWith('scrypt$')) return stored === password;
  const [, salt, digest] = stored.split('$');
  const expected = Buffer.from(digest || '', 'hex');
  return expected.length === 64 && timingSafeEqual(expected, scryptSync(password, salt, 64));
}

router.get('/session', requireStaff, (req, res) => res.json({ user: req.staff }));
router.post('/logout', logout);

// Temporary in-memory store for 6-digit Security OTPs
const otpStore = new Map();

// Helper to get active Nodemailer Transporter
function getTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || ''
    }
  });
}

// Helper to send real OTP Email
async function sendOtpEmail(targetEmail, employeeName, otpCode) {
  employeeName = employeeName.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const htmlContent = `
    <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff;">
      <div style="text-align: center; padding-bottom: 16px; border-bottom: 1px solid #f1f5f9;">
        <h2 style="color: #0d9488; margin: 0; font-size: 20px; font-weight: 800;">Quotation & Estimation System</h2>
        <p style="color: #64748b; font-size: 12px; margin-top: 4px;">Signage, Interior & Exterior</p>
      </div>

      <div style="padding: 24px 0;">
        <h3 style="color: #0f172a; margin-top: 0; font-size: 16px;">Security Verification Code (OTP)</h3>
        <p style="color: #334155; font-size: 14px; line-height: 1.5;">Hello <strong>${employeeName}</strong>,</p>
        <p style="color: #334155; font-size: 14px; line-height: 1.5;">You requested a password reset for your employee account. Your 6-digit Security OTP code is:</p>
        
        <div style="text-align: center; margin: 28px 0;">
          <span style="font-family: 'JetBrains Mono', Consolas, monospace; font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #0d9488; background-color: #f0fdf4; padding: 12px 28px; border-radius: 12px; border: 1px solid #ccfbf1; display: inline-block;">
            ${otpCode}
          </span>
        </div>

        <p style="color: #64748b; font-size: 12px; line-height: 1.5;">This OTP code is valid for <strong>10 minutes</strong>. Please do not share this code with anyone.</p>
      </div>

      <div style="padding-top: 16px; border-top: 1px solid #f1f5f9; text-align: center;">
        <p style="color: #94a3b8; font-size: 11px; margin: 0;">Quotation & Estimation System Security Service • Automated Message</p>
      </div>
    </div>
  `;

  const isPlaceholder = !process.env.SMTP_USER ||
                        process.env.SMTP_USER.includes('your-company-email') ||
                        !process.env.SMTP_PASS ||
                        process.env.SMTP_PASS.includes('abcdefghijklmnop');

  if (!isPlaceholder) {
    try {
      await getTransporter().sendMail({
        from: `"Quotation Security System" <${process.env.SMTP_USER}>`,
        to: targetEmail,
        subject: `${otpCode} is your Security Verification Code`,
        html: htmlContent
      });
      return { success: true };
    } catch (err) {
      console.error('[SMTP ERROR] Delivery failed');
      return { success: false, error: 'Request failed.' };
    }
  } else {
    console.log(`=================================================`);
    console.log(`=================================================`);
    return {
      success: false,
      error: `SMTP credentials are not configured.`
    };
  }
}

// Helper to derive department from designation
function getDepartmentForDesignation(designation, customDepartment = null) {
  if (customDepartment && customDepartment.trim()) {
    return customDepartment.trim();
  }
  const d = (designation || '').toLowerCase();
  if (d.includes('developer') || d.includes('system admin') || d.includes('system head') || d.includes('managing director') || d.includes('admin')) {
    return 'Admin';
  }
  if (d.includes('designer') || d.includes('interior') || d.includes('exterior') || d.includes('signage') || d.includes('draftsman') || d.includes('architect') || d.includes('3d')) {
    return 'Designers';
  }
  if (d.includes('cost') || d.includes('sourcing') || d.includes('estimator') || d.includes('procurement') || d.includes('purchase')) {
    return 'Cost Managers';
  }
  if (d.includes('front office') || d.includes('reception') || d.includes('accountant') || d.includes('sales') || d.includes('marketing') || d.includes('coordinator')) {
    return 'Front Office';
  }
  return 'Admin';
}

// Get all available designations (Master catalog + active employee designations)
router.get('/designations', (req, res) => {
  db.all("SELECT id, title, department, created_at FROM designations ORDER BY department ASC, title ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Request failed.' });
    }

    // Also include any custom designations already assigned to registered users
    db.all("SELECT DISTINCT designation, department FROM users WHERE designation IS NOT NULL AND designation != ''", [], (uErr, userRows) => {
      const allMap = new Map();
      (rows || []).forEach(r => {
        allMap.set(r.title.toLowerCase(), { id: r.id, title: r.title, department: r.department || 'Admin' });
      });

      (userRows || []).forEach(ur => {
        const key = ur.designation.toLowerCase();
        if (!allMap.has(key)) {
          allMap.set(key, { id: null, title: ur.designation, department: ur.department || getDepartmentForDesignation(ur.designation) });
        }
      });

      res.json(Array.from(allMap.values()));
    });
  });
});

// Add new designation
router.post('/designations', requireManager, (req, res) => {
  const { title, department } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || (department != null && typeof department !== 'string')) {
    return res.status(400).json({ error: 'Designation / Role title is required.' });
  }

  const cleanTitle = title.trim();
  const cleanDept = (department || '').trim() || getDepartmentForDesignation(cleanTitle);
  if (req.staff.department !== 'Admin' && cleanDept === 'Admin') return res.sendStatus(403);

  db.run(
    "INSERT INTO designations (title, department) VALUES (?, ?)",
    [cleanTitle, cleanDept],
    function(err) {
      if (err) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: `Designation "${cleanTitle}" already exists.` });
        }
        return res.status(500).json({ error: 'Request failed.' });
      }
      res.status(201).json({
        id: this.lastID,
        title: cleanTitle,
        department: cleanDept,
        message: `Designation "${cleanTitle}" added successfully.`
      });
    }
  );
});

// Edit / Update existing designation
router.put('/designations/:id', requireManager, (req, res) => {
  const { id } = req.params;
  const { title, department } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || (department != null && typeof department !== 'string')) {
    return res.status(400).json({ error: 'Designation / Role title is required.' });
  }

  const cleanTitle = title.trim();
  const cleanDept = (department || '').trim() || getDepartmentForDesignation(cleanTitle);
  if (req.staff.department !== 'Admin' && cleanDept === 'Admin') return res.sendStatus(403);

  db.get("SELECT title, department FROM designations WHERE id = ?", [id], (fErr, oldRow) => {
    if (fErr) return res.status(500).json({ error: 'Request failed.' });
    if (req.staff.department !== 'Admin' && oldRow?.department === 'Admin') return res.sendStatus(403);
    const oldTitle = oldRow ? oldRow.title : null;

    db.run(
      "UPDATE designations SET title = ?, department = ? WHERE id = ?",
      [cleanTitle, cleanDept, id],
      function(err) {
        if (err) {
          if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: `Designation "${cleanTitle}" already exists.` });
          }
          return res.status(500).json({ error: 'Request failed.' });
        }

        // Also cascade update users who held the old designation title
        if (oldTitle && oldTitle !== cleanTitle) {
          db.run(
            "UPDATE users SET designation = ?, department = ? WHERE designation = ? AND (department IS NULL OR department != 'Admin' OR ? = 'Admin')",
            [cleanTitle, cleanDept, oldTitle, req.staff.department],
            () => {}
          );
        }

        res.json({
          id: parseInt(id),
          title: cleanTitle,
          department: cleanDept,
          message: `Designation updated successfully.`
        });
      }
    );
  });
});

// Delete a designation
router.delete('/designations/:id', requireManager, (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM designations WHERE id = ? AND (department IS NULL OR department != 'Admin' OR ? = 'Admin')", [id, req.staff.department], function(err) {
    if (!err && !this.changes) return res.sendStatus(404);
    if (err) return res.status(500).json({ error: 'Request failed.' });
    res.json({ message: 'Designation deleted successfully.' });
  });
});

// Get list of all registered employees for quick dropdown selection
router.get('/employees', (req, res) => {
  db.all("SELECT id, name, designation, department, phone, email FROM users ORDER BY name ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Request failed.' });
    }
    res.json(req.staff ? rows : rows.map(({ id, name, designation, department }) => ({ id, name, designation, department })));
  });
});

// Canonical Person Name Normalizer (handles different caps, spacing, and dots)
function normalizePersonKey(str) {
  return (str || '')
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[\s\._\-]+/g, '');
}

// Register new employee profile with Mobile Number & Email (Case-insensitive check)
router.post('/register', (req, res) => {
  const { name, designation, department: customDept, phone, email, password } = req.body || {};

  if (![name, designation, password].every(value => typeof value === 'string' && value.trim()) ||
      (customDept != null && typeof customDept !== 'string')) {
    return res.status(400).json({ error: 'Name, Designation, and Password are required.' });
  }

  if (!phone && !email) {
    return res.status(400).json({ error: 'Mobile Number or Email Address is required for security verification.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name FROM users", [], (chkErr, existingUsers) => {
    if (chkErr) return res.status(500).json({ error: 'Request failed.' });

    if ((existingUsers || []).length && !['Admin', 'Front Office'].includes(req.staff?.department)) {
      return res.status(403).json({ error: 'Staff administration requires management access.' });
    }
    const duplicate = (existingUsers || []).find(u => normalizePersonKey(u.name) === inputKey);
    if (duplicate) {
      return res.status(400).json({ error: `An employee account already exists for "${duplicate.name}" (casing variation).` });
    }

    const department = getDepartmentForDesignation(designation, customDept);
    if (req.staff?.department === 'Front Office' && department === 'Admin') {
      return res.status(403).json({ error: 'Administrator access is required to assign this role.' });
    }
    const query = `INSERT INTO users (name, designation, department, phone, email, password) VALUES (?, ?, ?, ?, ?, ?)`;
    db.run(query, [name.trim(), designation, department, phone || '', email || '', hashPassword(password)], function(err) {
      if (err) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: 'An employee account with this name already exists.' });
        }
        return res.status(500).json({ error: 'Request failed.' });
      }

      const userObj = {
        id: this.lastID,
        name: name.trim(),
        designation,
        department,
        phone: phone || '',
        email: email || ''
      };
      if (!req.staff) setSession(req, res, userObj);
      res.json({ message: 'Employee account registered successfully.', user: userObj });
    });
  });
});

// Employee Login using Name & Password (Case-insensitive & whitespace/dot tolerant)
router.post('/login', (req, res) => {
  const { name, password } = req.body || {};

  if (typeof name !== 'string' || typeof password !== 'string' || !name || !password) {
    return res.status(400).json({ error: 'Please select an employee and enter your password.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name, designation, department, phone, email, password FROM users", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: 'Request failed.' });
    }

    // Find matching employee by exact name OR case-insensitive / normalized name
    const row = (rows || []).find(r => inputKey && normalizePersonKey(r.name) === inputKey);

    if (!row) {
      return res.status(404).json({ error: 'Employee profile not found.' });
    }

    if (!verifyPassword(password, row.password)) {
      return res.status(401).json({ error: 'Incorrect password for selected employee.' });
    }

    const userObj = {
      id: row.id,
      name: row.name, // Returns canonical formatted name from DB
      designation: row.designation,
      department: row.department,
      phone: row.phone,
      email: row.email
    };
    const finish = () => {
      setSession(req, res, userObj);
      res.json({ message: 'Login successful.', user: userObj });
    };
    if (row.password.startsWith('scrypt$')) return finish();
    db.run('UPDATE users SET password = ? WHERE id = ? AND password = ?', [hashPassword(password), row.id, row.password], function(error) {
      if (error) return res.status(500).json({ error: 'Unable to update password storage.' });
      if (!this.changes) return res.status(409).json({ error: 'Password changed. Sign in again.' });
      finish();
    });
  });
});

// Request 6-Digit Security OTP Endpoint (via Email SMTP - Case-insensitive match)
router.post('/send-otp', async (req, res) => {
  const { name } = req.body || {};

  if (typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Please select staff profile name.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name, designation, department, email FROM users", [], async (err, rows) => {
    if (err) return res.status(500).json({ error: 'Request failed.' });

    const row = (rows || []).find(r => inputKey && normalizePersonKey(r.name) === inputKey);

    if (!row) return res.status(404).json({ error: 'Employee account not found.' });

    const targetEmail = (row.email || '').trim();
    if (!/^[^\s@,;<>:]+@[^\s@,;<>:]+$/.test(targetEmail)) {
      return res.status(400).json({
        error: `No registered email address found for "${row.name}". Please ask System Admin to add an email for this profile.`
      });
    }

    // Generate 6-digit Security OTP
    const prior = otpStore.get(inputKey);
    if (prior && Date.now() - prior.sentAt < 60000) {
      return res.status(429).json({ error: 'Wait one minute before requesting another code.' });
    }
    const generatedOtp = String(randomInt(100000, 1000000));
    const record = { user: row, sentAt: Date.now(), attempts: 0, expiresAt: Date.now() + 600000 };
    otpStore.set(inputKey, record);

    // Mask email for privacy (e.g., ab*****k@company.com)
    const maskEmail = (emailStr) => {
      const parts = emailStr.split('@');
      if (parts.length < 2) return 'registered email';
      const u = parts[0];
      const d = parts[1];
      if (u.length <= 2) return `${u[0]}***@${d}`;
      return `${u[0]}${u[1]}***${u[u.length - 1]}@${d}`;
    };

    const maskedTargetEmail = maskEmail(targetEmail);

    // Send Real Email exclusively to registered email on file
    const mailResult = await sendOtpEmail(targetEmail, row.name, generatedOtp);

    if (otpStore.get(inputKey) !== record) return res.status(409).json({ error: 'Request a new code.' });
    if (mailResult.success) {
      record.otp = generatedOtp;
      res.json({
        message: `Security OTP code dispatched to registered email (${maskedTargetEmail}). Please check your inbox.`,
        sentEmail: true,
        maskedEmail: maskedTargetEmail
      });
    } else {
      otpStore.delete(inputKey);
      res.status(503).json({ error: 'Unable to deliver the verification code.' });
    }
  });
});

// Verify Security OTP & Reset Password Endpoint (Case-insensitive)
router.post('/reset-password', (req, res) => {
  const { name, otp, newPassword } = req.body || {};

  if (![name, otp, newPassword].every(value => typeof value === 'string' && value.trim())) {
    return res.status(400).json({ error: 'Employee Name, Security OTP, and New Password are required.' });
  }

  if (newPassword.length < 4) {
    return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
  }

  const inputKey = normalizePersonKey(name);

  const record = otpStore.get(inputKey);
  if (!record || Date.now() > record.expiresAt) {
    otpStore.delete(inputKey);
    return res.status(400).json({ error: 'Request a new verification code.' });
  }
  if (!record.otp) return res.status(400).json({ error: 'Delivery pending.' });
  if (record.otp !== otp.trim()) {
    record.attempts += 1;
    if (record.attempts >= 5) otpStore.delete(inputKey);
    return res.status(400).json({ error: 'Invalid verification code.' });
  }
  otpStore.delete(inputKey);

  const { email, ...user } = record.user;
  db.run("UPDATE users SET password = ? WHERE id = ? AND name = ? AND email = ?",
    [hashPassword(newPassword), user.id, user.name, email], function(err) {
      if (err) return res.status(500).json({ error: 'Password reset failed.' });
      if (this.changes !== 1) return res.status(400).json({ error: 'Account changed. Request a new code.' });
      revokeStaffSessions(user.id);
      res.json({ message: 'Password reset successfully. You can now log in with your new password.', user });
    });
});

// Change Password Endpoint (Case-insensitive user match)
router.post('/change-password', requireStaff, (req, res) => {
  const { name, currentPassword, newPassword } = req.body || {};

  if (![name, currentPassword, newPassword].every(value => typeof value === 'string' && value)) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }

  if (newPassword.length < 4) {
    return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name, password FROM users", [], (err, rows) => {
    if (err) return res.status(500).json({ error: 'Request failed.' });
    const row = (rows || []).find(r => normalizePersonKey(r.name) === inputKey);
    if (!row) return res.status(404).json({ error: 'Employee account not found.' });

    if (String(row.id) !== String(req.staff.id) || !verifyPassword(currentPassword, row.password)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    db.run("UPDATE users SET password = ? WHERE id = ?", [hashPassword(newPassword), row.id], function(uErr) {
      if (uErr) return res.status(500).json({ error: 'Request failed.' });
      revokeStaffSessions(row.id);
      res.json({ message: 'Password changed successfully.' });
    });
  });
});

function protectAdministrator(req, res, next) {
  if (req.staff.department === 'Admin') return next();
  db.get('SELECT department FROM users WHERE id = ?', [req.params.id], (error, row) => {
    if (error) return res.status(500).json({ error: 'Could not verify staff role.' });
    if (row?.department === 'Admin') return res.status(403).json({ error: 'Administrator access is required.' });
    next();
  });
}

// Delete Employee Account (Admin / Front Office feature)
router.delete('/employees/:id', requireManager, protectAdministrator, (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM users WHERE id = ?", [id], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Request failed.' });
    }
    revokeStaffSessions(id);
    res.json({ message: 'Employee account deleted successfully.' });
  });
});

// Update Employee Profile Details (Name, Designation, Department, Phone, Email, Password)
router.put('/employees/:id', requireManager, protectAdministrator, (req, res) => {
  const { id } = req.params;
  const { name, designation, department: customDept, phone, email, password } = req.body || {};

  if (![name, designation].every(value => typeof value === 'string' && value.trim()) ||
      (password != null && typeof password !== 'string') || (customDept != null && typeof customDept !== 'string')) {
    return res.status(400).json({ error: 'Staff Name and Designation are required.' });
  }

  const inputKey = normalizePersonKey(name);

  // Check if another employee already has the normalized name
  db.all("SELECT id, name FROM users WHERE id != ?", [id], (chkErr, otherUsers) => {
    if (chkErr) return res.status(500).json({ error: 'Request failed.' });

    const duplicate = (otherUsers || []).find(u => normalizePersonKey(u.name) === inputKey);
    if (duplicate) {
      return res.status(400).json({ error: `Another employee account already exists with name "${duplicate.name}".` });
    }

    const department = getDepartmentForDesignation(designation, customDept);
    if (req.staff?.department === 'Front Office' && department === 'Admin') {
      return res.status(403).json({ error: 'Administrator access is required to assign this role.' });
    }

    if (password && password.trim() !== '') {
      const query = `UPDATE users SET name = ?, designation = ?, department = ?, phone = ?, email = ?, password = ? WHERE id = ?`;
      db.run(query, [name.trim(), designation, department, phone || '', email || '', hashPassword(password), id], function(err) {
        if (err) {
          if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'An employee account with this name already exists.' });
          }
          return res.status(500).json({ error: 'Request failed.' });
        }
        revokeStaffSessions(id);
        res.json({ message: 'Employee profile updated successfully.', user: { id: parseInt(id), name: name.trim(), designation, department, phone, email } });
      });
    } else {
      const query = `UPDATE users SET name = ?, designation = ?, department = ?, phone = ?, email = ? WHERE id = ?`;
      db.run(query, [name.trim(), designation, department, phone || '', email || '', id], function(err) {
        if (err) {
          if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'An employee account with this name already exists.' });
          }
          return res.status(500).json({ error: 'Request failed.' });
        }
        revokeStaffSessions(id);
        res.json({ message: 'Employee profile updated successfully.', user: { id: parseInt(id), name: name.trim(), designation, department, phone, email } });
      });
    }
  });
});

// GET Current SMTP Configuration Status
router.get('/smtp-config', requireManager, (req, res) => {
  const isConfigured = !!(
    process.env.SMTP_USER &&
    !process.env.SMTP_USER.includes('your-company-email') &&
    process.env.SMTP_PASS &&
    !process.env.SMTP_PASS.includes('abcdefghijklmnop')
  );

  res.json({
    configured: isConfigured,
    smtpHost: process.env.SMTP_HOST || 'smtp.gmail.com',
    smtpPort: process.env.SMTP_PORT || '587',
    smtpUser: process.env.SMTP_USER || '',
    smtpPassMasked: process.env.SMTP_PASS ? '••••••••' : ''
  });
});

// Save SMTP Credentials & Persist to server/.env with Automatic Test Verification
router.post('/smtp-config', requireManager, async (req, res) => {
  const { smtpHost, smtpPort, smtpUser, smtpPass } = req.body || {};

  if (typeof smtpUser !== 'string' || typeof smtpPass !== 'string' || !smtpUser.trim() || !smtpPass.trim()) {
    return res.status(400).json({ error: 'Gmail Address (SMTP_USER) and 16-letter App Password (SMTP_PASS) are required.' });
  }

  if (req.staff.department !== 'Admin') return res.status(403).json({ error: 'Administrator access is required.' });
  const cleanUser = smtpUser.trim();
  const cleanPass = smtpPass.trim().replace(/\s+/g, ''); // strip spaces from App Password

  const host = smtpHost || 'smtp.gmail.com';
  const port = Number(smtpPort || 587);
  if (!/^[a-z0-9.-]+$/i.test(host) || ![465, 587, 25, 2525].includes(port) ||
      /[\r\n#]/.test(cleanUser + cleanPass)) {
    return res.status(400).json({ error: 'Invalid SMTP configuration.' });
  }

  let verified = false;
  try {
    await nodemailer.createTransport({
      host, port, secure: port === 465,
      connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 5000,
      auth: { user: cleanUser, pass: cleanPass }
    }).verify();
    verified = true;
    const envPath = process.env.SMTP_CONFIG_FILE || path.join(__dirname, '../.env');
    const nextSettings = { SMTP_HOST: host, SMTP_PORT: String(port), SMTP_SECURE: String(port === 465), SMTP_USER: cleanUser, SMTP_PASS: cleanPass };
    const entries = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8').split(/\r?\n/) : [];
    const preserved = entries.filter(line => !Object.hasOwn(nextSettings, line.split('=')[0]));
    const nextContent = [...preserved, ...Object.entries(nextSettings).map(([key, value]) => key + '=' + value)].join('\n').trim() + '\n';
    const temp = envPath + '.' + randomBytes(8).toString('hex') + '.tmp';
    try {
      fs.writeFileSync(temp, nextContent, { flag: 'wx', mode: 0o600 });
      fs.renameSync(temp, envPath);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
    Object.assign(process.env, nextSettings);
    res.json({ message: 'SMTP connection verified and saved.', configured: true });
  } catch (err) {
    console.error('SMTP verification or save failed.');
    res.status(verified ? 500 : 400).json({ error: verified ? 'Failed to save SMTP configuration.' : 'Could not verify the candidate SMTP configuration.' });
  }
});

module.exports = router;
