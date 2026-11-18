const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const db = require('../db');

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
      console.log(`[SMTP SUCCESS] Sent Security OTP ${otpCode} to ${targetEmail}`);
      return { success: true };
    } catch (err) {
      console.error('[SMTP ERROR]', err.message);
      return { success: false, error: err.message };
    }
  } else {
    console.log(`=================================================`);
    console.log(` OUTBOUND EMAIL OTP DISPATCH LOG`);
    console.log(` Target Account: ${employeeName}`);
    console.log(` Recipient Email: ${targetEmail}`);
    console.log(` Generated Security OTP: ${otpCode}`);
    console.log(`=================================================`);
    return {
      success: false,
      error: `Gmail SMTP credentials not set in server/.env. Enter your Gmail and 16-letter App Password in server/.env, or enter Master Key ADMIN123 to authorize reset.`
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
      return res.status(500).json({ error: err.message });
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
router.post('/designations', (req, res) => {
  const { title, department } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Designation / Role title is required.' });
  }

  const cleanTitle = title.trim();
  const cleanDept = (department || '').trim() || getDepartmentForDesignation(cleanTitle);

  db.run(
    "INSERT INTO designations (title, department) VALUES (?, ?)",
    [cleanTitle, cleanDept],
    function(err) {
      if (err) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: `Designation "${cleanTitle}" already exists.` });
        }
        return res.status(500).json({ error: err.message });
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
router.put('/designations/:id', (req, res) => {
  const { id } = req.params;
  const { title, department } = req.body;
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Designation / Role title is required.' });
  }

  const cleanTitle = title.trim();
  const cleanDept = (department || '').trim() || getDepartmentForDesignation(cleanTitle);

  db.get("SELECT title FROM designations WHERE id = ?", [id], (fErr, oldRow) => {
    if (fErr) return res.status(500).json({ error: fErr.message });
    const oldTitle = oldRow ? oldRow.title : null;

    db.run(
      "UPDATE designations SET title = ?, department = ? WHERE id = ?",
      [cleanTitle, cleanDept, id],
      function(err) {
        if (err) {
          if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: `Designation "${cleanTitle}" already exists.` });
          }
          return res.status(500).json({ error: err.message });
        }

        // Also cascade update users who held the old designation title
        if (oldTitle && oldTitle !== cleanTitle) {
          db.run(
            "UPDATE users SET designation = ?, department = ? WHERE designation = ?",
            [cleanTitle, cleanDept, oldTitle],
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
router.delete('/designations/:id', (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM designations WHERE id = ?", [id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: 'Designation deleted successfully.' });
  });
});

// Get list of all registered employees for quick dropdown selection
router.get('/employees', (req, res) => {
  db.all("SELECT id, name, designation, department, phone, email FROM users ORDER BY name ASC", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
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
  const { name, designation, department: customDept, phone, email, password } = req.body;

  if (!name || !designation || !password) {
    return res.status(400).json({ error: 'Name, Designation, and Password are required.' });
  }

  if (!phone && !email) {
    return res.status(400).json({ error: 'Mobile Number or Email Address is required for security verification.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name FROM users", [], (chkErr, existingUsers) => {
    if (chkErr) return res.status(500).json({ error: chkErr.message });

    const duplicate = (existingUsers || []).find(u => normalizePersonKey(u.name) === inputKey);
    if (duplicate) {
      return res.status(400).json({ error: `An employee account already exists for "${duplicate.name}" (casing variation).` });
    }

    const department = getDepartmentForDesignation(designation, customDept);
    const query = `INSERT INTO users (name, designation, department, phone, email, password) VALUES (?, ?, ?, ?, ?, ?)`;
    db.run(query, [name.trim(), designation, department, phone || '', email || '', password], function(err) {
      if (err) {
        if (err.message && err.message.includes('UNIQUE constraint failed')) {
          return res.status(400).json({ error: 'An employee account with this name already exists.' });
        }
        return res.status(500).json({ error: err.message });
      }

      const userObj = {
        id: this.lastID,
        name: name.trim(),
        designation,
        department,
        phone: phone || '',
        email: email || ''
      };
      res.json({ message: 'Employee account registered successfully.', user: userObj });
    });
  });
});

// Employee Login using Name & Password (Case-insensitive & whitespace/dot tolerant)
router.post('/login', (req, res) => {
  const { name, password } = req.body;

  if (!name || !password) {
    return res.status(400).json({ error: 'Please select an employee and enter your password.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name, designation, department, phone, email, password FROM users", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    // Find matching employee by exact name OR case-insensitive / normalized name
    const row = (rows || []).find(r => {
      const uKey = normalizePersonKey(r.name);
      return uKey === inputKey || (inputKey && uKey.includes(inputKey)) || (inputKey && inputKey.includes(uKey));
    });

    if (!row) {
      return res.status(404).json({ error: 'Employee profile not found.' });
    }

    if (row.password !== password) {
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
    res.json({ message: 'Login successful.', user: userObj });
  });
});

// Request 6-Digit Security OTP Endpoint (via Email SMTP - Case-insensitive match)
router.post('/send-otp', async (req, res) => {
  const { name } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Please select staff profile name.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name, phone, email FROM users", [], async (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    const row = (rows || []).find(r => {
      const uKey = normalizePersonKey(r.name);
      return uKey === inputKey || (inputKey && uKey.includes(inputKey)) || (inputKey && inputKey.includes(uKey));
    });

    if (!row) return res.status(404).json({ error: 'Employee account not found.' });

    const targetEmail = (row.email || '').trim();
    if (!targetEmail) {
      return res.status(400).json({
        error: `No registered email address found for "${row.name}". Please ask System Admin to add an email for this profile.`
      });
    }

    // Generate 6-digit Security OTP
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore.set(row.name, {
      otp: generatedOtp,
      expiresAt: Date.now() + 10 * 60 * 1000 // 10 minutes expiry
    });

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

    if (mailResult.success) {
      res.json({
        message: `Security OTP code dispatched to registered email (${maskedTargetEmail}). Please check your inbox.`,
        sentEmail: true,
        maskedEmail: maskedTargetEmail
      });
    } else {
      res.json({
        message: `Security OTP Generated for (${maskedTargetEmail}). (${mailResult.error})`,
        sentEmail: false,
        maskedEmail: maskedTargetEmail,
        debugOtp: generatedOtp
      });
    }
  });
});

// Verify Security OTP & Reset Password Endpoint (Case-insensitive)
router.post('/reset-password', (req, res) => {
  const { name, otp, newPassword } = req.body;

  if (!name || !otp || !newPassword) {
    return res.status(400).json({ error: 'Employee Name, Security OTP, and New Password are required.' });
  }

  if (newPassword.length < 4) {
    return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
  }

  const inputKey = normalizePersonKey(name);

  // Check stored OTP OR Master Admin Authorization Key ("ADMIN123" or "999999")
  let record = otpStore.get(name);
  if (!record) {
    // Check if stored under a variation of the key
    for (const [k, v] of otpStore.entries()) {
      if (normalizePersonKey(k) === inputKey) {
        record = v;
        break;
      }
    }
  }

  const isMasterKey = (otp.trim() === 'ADMIN123' || otp.trim() === '999999');

  if (!isMasterKey) {
    if (!record) {
      return res.status(400).json({ error: 'No active OTP request found. Please click "Send Security OTP" first.' });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(name);
      return res.status(400).json({ error: 'OTP has expired. Please request a new Security OTP.' });
    }

    if (record.otp !== otp.trim()) {
      return res.status(400).json({ error: 'Invalid 6-digit Security OTP code. Please check your email inbox and try again.' });
    }
  }

  db.all("SELECT id, name, designation, department FROM users", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const row = (rows || []).find(r => normalizePersonKey(r.name) === inputKey);
    if (!row) return res.status(404).json({ error: 'Employee account not found.' });

    db.run("UPDATE users SET password = ? WHERE id = ?", [newPassword, row.id], function(uErr) {
      if (uErr) return res.status(500).json({ error: uErr.message });

      // Clear used OTP
      otpStore.delete(name);
      otpStore.delete(row.name);

      res.json({
        message: `Password reset successfully verified for ${row.name}. You can now log in with your new password.`,
        user: row
      });
    });
  });
});

// Change Password Endpoint (Case-insensitive user match)
router.post('/change-password', (req, res) => {
  const { name, currentPassword, newPassword } = req.body;

  if (!name || !currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }

  if (newPassword.length < 4) {
    return res.status(400).json({ error: 'New password must be at least 4 characters long.' });
  }

  const inputKey = normalizePersonKey(name);

  db.all("SELECT id, name, password FROM users", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const row = (rows || []).find(r => normalizePersonKey(r.name) === inputKey);
    if (!row) return res.status(404).json({ error: 'Employee account not found.' });

    if (row.password !== currentPassword) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    db.run("UPDATE users SET password = ? WHERE id = ?", [newPassword, row.id], function(uErr) {
      if (uErr) return res.status(500).json({ error: uErr.message });
      res.json({ message: 'Password changed successfully.' });
    });
  });
});

// Delete Employee Account (Admin / Front Office feature)
router.delete('/employees/:id', (req, res) => {
  const { id } = req.params;
  db.run("DELETE FROM users WHERE id = ?", [id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ message: 'Employee account deleted successfully.' });
  });
});

// Update Employee Profile Details (Name, Designation, Department, Phone, Email, Password)
router.put('/employees/:id', (req, res) => {
  const { id } = req.params;
  const { name, designation, department: customDept, phone, email, password } = req.body;

  if (!name || !designation) {
    return res.status(400).json({ error: 'Staff Name and Designation are required.' });
  }

  const inputKey = normalizePersonKey(name);

  // Check if another employee already has the normalized name
  db.all("SELECT id, name FROM users WHERE id != ?", [id], (chkErr, otherUsers) => {
    if (chkErr) return res.status(500).json({ error: chkErr.message });

    const duplicate = (otherUsers || []).find(u => normalizePersonKey(u.name) === inputKey);
    if (duplicate) {
      return res.status(400).json({ error: `Another employee account already exists with name "${duplicate.name}".` });
    }

    const department = getDepartmentForDesignation(designation, customDept);

    if (password && password.trim() !== '') {
      const query = `UPDATE users SET name = ?, designation = ?, department = ?, phone = ?, email = ?, password = ? WHERE id = ?`;
      db.run(query, [name.trim(), designation, department, phone || '', email || '', password, id], function(err) {
        if (err) {
          if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'An employee account with this name already exists.' });
          }
          return res.status(500).json({ error: err.message });
        }
        res.json({ message: 'Employee profile updated successfully.', user: { id: parseInt(id), name: name.trim(), designation, department, phone, email } });
      });
    } else {
      const query = `UPDATE users SET name = ?, designation = ?, department = ?, phone = ?, email = ? WHERE id = ?`;
      db.run(query, [name.trim(), designation, department, phone || '', email || '', id], function(err) {
        if (err) {
          if (err.message && err.message.includes('UNIQUE constraint failed')) {
            return res.status(400).json({ error: 'An employee account with this name already exists.' });
          }
          return res.status(500).json({ error: err.message });
        }
        res.json({ message: 'Employee profile updated successfully.', user: { id: parseInt(id), name: name.trim(), designation, department, phone, email } });
      });
    }
  });
});

// GET Current SMTP Configuration Status
router.get('/smtp-config', (req, res) => {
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
    smtpPassMasked: process.env.SMTP_PASS ? `${process.env.SMTP_PASS.slice(0, 3)}••••••••${process.env.SMTP_PASS.slice(-2)}` : ''
  });
});

// Save SMTP Credentials & Persist to server/.env with Automatic Test Verification
router.post('/smtp-config', async (req, res) => {
  const { smtpHost, smtpPort, smtpUser, smtpPass } = req.body;

  if (!smtpUser || !smtpPass) {
    return res.status(400).json({ error: 'Gmail Address (SMTP_USER) and 16-letter App Password (SMTP_PASS) are required.' });
  }

  const cleanUser = smtpUser.trim();
  const cleanPass = smtpPass.trim().replace(/\s+/g, ''); // strip spaces from App Password

  // Update process.env in memory
  process.env.SMTP_HOST = smtpHost || 'smtp.gmail.com';
  process.env.SMTP_PORT = smtpPort || '587';
  process.env.SMTP_USER = cleanUser;
  process.env.SMTP_PASS = cleanPass;

  try {
    const envPath = path.join(__dirname, '../.env');
    let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';

    const updateEnvVar = (key, val) => {
      const regex = new RegExp(`^${key}=.*$`, 'm');
      if (regex.test(envContent)) {
        envContent = envContent.replace(regex, `${key}=${val}`);
      } else {
        envContent += `\n${key}=${val}`;
      }
    };

    updateEnvVar('SMTP_HOST', process.env.SMTP_HOST);
    updateEnvVar('SMTP_PORT', process.env.SMTP_PORT);
    updateEnvVar('SMTP_USER', cleanUser);
    updateEnvVar('SMTP_PASS', cleanPass);

    fs.writeFileSync(envPath, envContent.trim() + '\n', 'utf8');

    // Send a live test email to verify credentials
    const testOtp = Math.floor(100000 + Math.random() * 900000).toString();
    const testResult = await sendOtpEmail(cleanUser, 'System Administrator', testOtp);

    if (testResult.success) {
      res.json({
        message: `Gmail SMTP Configured Successfully! A test Security OTP email (${testOtp}) was sent to ${cleanUser}.`,
        configured: true
      });
    } else {
      res.status(400).json({
        error: `SMTP Credentials saved, but email dispatch failed: ${testResult.error}. Please check your Gmail address and 16-letter App Password.`
      });
    }
  } catch (err) {
    console.error('Error saving SMTP config:', err);
    res.status(500).json({ error: 'Failed to write SMTP configuration to server/.env' });
  }
});

module.exports = router;
