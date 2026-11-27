require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const materialsRoutes = require('./routes/materials');
const quotesRoutes = require('./routes/quotes');
const exportRoutes = require('./routes/export');
const presetsRoutes = require('./routes/presets');
const customDropdownsRoutes = require('./routes/customDropdowns');

const app = express();
const PORT = process.env.PORT || 7500;

process.on('uncaughtException', (err) => {
  console.warn('[SERVER_UNCAUGHT_GUARD]', err.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.warn('[SERVER_REJECTION_GUARD]', reason ? (reason.stack || reason.message || reason) : 'Unknown rejection');
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// Static uploads folder
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/materials', materialsRoutes);
app.use('/api/quotes', quotesRoutes);
app.use('/api/saved-quotes', quotesRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/presets', presetsRoutes);
app.use('/api/custom-dropdowns', customDropdownsRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'Quotation & Estimation System API', time: new Date().toISOString() });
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
