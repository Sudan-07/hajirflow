const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { testConnection } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const staffRoutes = require('./routes/staffRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const payrollRoutes = require('./routes/payrollRoutes');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

// Fail fast if JWT_SECRET is missing or too short (no hardcoded fallback)
const jwtSecret = String(process.env.JWT_SECRET || '').trim();
if (jwtSecret.length < 32) {
  console.error('FATAL: JWT_SECRET environment variable must be set and at least 32 characters long.');
  process.exit(1);
}

// CORS configuration
const strictCors =
  process.env.STRICT_CORS === 'true' || process.env.NODE_ENV === 'production';

const allowedOrigins = new Set(
  [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
  ]
    .filter(Boolean)
    .map((origin) => origin.trim().replace(/\/+$/, ''))
);

const cloudflarePagesPattern = /^https:\/\/([a-z0-9-]+\.)?pages\.dev$/i;

function isAllowedOrigin(origin) {
  if (!origin) return true; // Allow curl, Postman, same-origin, and native mobile requests
  const normalized = origin.trim().replace(/\/+$/, '');
  if (allowedOrigins.has(normalized)) return true;
  if (!strictCors && cloudflarePagesPattern.test(normalized)) return true;
  return false;
}

app.use(
  cors({
    origin: function (origin, callback) {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      const corsErr = new Error('Origin not allowed by CORS policy.');
      corsErr.status = 403;
      return callback(corsErr);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Content-Disposition'],
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await testConnection();
    res.json({
      success: true,
      message: 'HajirFlow API is running and connected to MySQL.',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Health check DB error:', err.message);
    res.status(503).json({
      success: false,
      message: 'API running, but MySQL connection failed.',
    });
  }
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/payrolls', payrollRoutes);

// 404 handler for unknown API routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  void next;
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400))) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload.',
    });
  }

  const status = err && Number.isInteger(err.status) ? err.status : 500;
  if (status >= 500) {
    console.error('Unhandled error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error.',
    });
  }

  return res.status(status).json({
    success: false,
    message: err.message || 'Request could not be processed.',
  });
});

async function startServer() {
  try {
    await testConnection();
    console.log('MySQL connected successfully to hajirflow_db.');
  } catch (err) {
    console.error('WARNING: Could not connect to MySQL:', err.message);
    console.error('Make sure XAMPP MySQL is running and database hajirflow_db is initialized.');
  }

  app.listen(PORT, () => {
    console.log(`HajirFlow API server listening at http://localhost:${PORT}`);
  });
}

startServer();
