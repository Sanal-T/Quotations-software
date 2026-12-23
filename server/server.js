require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const { readSession, requireStaff } = require('./services/staffSession');

const authRoutes = require('./routes/auth');
const materialsRoutes = require('./routes/materials');
const quotesRoutes = require('./routes/quotes');
const exportRoutes = require('./routes/export');
const presetsRoutes = require('./routes/presets');
const customDropdownsRoutes = require('./routes/customDropdowns');
const quotationReviews = require('./routes/quotationReviews');

const app = express();
const PORT = process.env.PORT || 7500;

process.on('uncaughtException', (err) => {
  console.warn('[SERVER_UNCAUGHT_GUARD]', err.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.warn('[SERVER_REJECTION_GUARD]', reason ? (reason.stack || reason.message || reason) : 'Unknown rejection');
});

// Middleware
app.set('trust proxy', process.env.TRUSTED_PROXY === '1' ? 1 : process.env.TRUSTED_PROXY || false);
const allowedOrigins = process.env.STAFF_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean);
app.use(cors({ origin: allowedOrigins || '*' }));
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// Static uploads folder
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use(readSession);
app.use('/uploads', requireStaff, express.static(uploadsDir, {
  setHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Security-Policy', "script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
  }
}));

// API Routes
app.use('/api/auth', require('./services/authLimit'), authRoutes);
app.use('/api/materials', requireStaff, materialsRoutes);
app.use('/api/quotes', requireStaff, quotesRoutes);
app.use('/api/saved-quotes', requireStaff, quotesRoutes);
app.use('/api/export', requireStaff, exportRoutes);
app.use('/api/presets', requireStaff, presetsRoutes);
app.use('/api/custom-dropdowns', requireStaff, customDropdownsRoutes);
app.use('/api/quotation-reviews', quotationReviews.router);
app.use('/api/avora-review', quotationReviews.bridge);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Quotation & Estimation System API', time: new Date().toISOString() });
});

app.get('/api/ready', async (req, res) => {
  try {
    await db.pool.query('SELECT 1 FROM quotations LIMIT 1');
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// Serve frontend client build in production
const clientDistDir = path.join(__dirname, '../client/dist');
if (fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    }
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

// Start Server
const { startTallyAutoSyncService } = require('./services/tallySyncService');

app.listen(PORT, () => {
  console.log(`=================================================`);
  console.log(` Quotation & Estimation API running on port ${PORT}`);
  console.log(` API Endpoint: http://localhost:${PORT}/api/health`);
  console.log(`=================================================`);
  
  // Start Tally Cloud Auto-Sync Service Daemon
  startTallyAutoSyncService();
});
