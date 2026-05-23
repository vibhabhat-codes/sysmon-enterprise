/**
 * Express Application Configuration
 */

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

const authRoutes = require('./routes/auth');
const machineRoutes = require('./routes/machines');
const metricRoutes = require('./routes/metrics');
const predictionRoutes = require('./routes/predictions');
const alertRoutes = require('./routes/alerts');
const processRoutes = require('./routes/processes');
const healthRoutes = require('./routes/health');
const agentRoutes = require('./routes/agent');

const { errorHandler } = require('./middleware/errorHandler');

const app = express();

// Security headers
app.use(
  require('helmet')({
    crossOriginEmbedderPolicy: false,
  })
);

// CORS
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  })
);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// HTTP logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Global rate limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' },
});
app.use('/api', limiter);

// Auth rate limiter (stricter)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many auth attempts, please try again later.' },
});

// Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/machines', machineRoutes);
app.use('/api/metrics', metricRoutes);
app.use('/api/predictions', predictionRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/processes', processRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/agent', agentRoutes); // Agent data ingestion endpoint

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Global error handler
app.use(errorHandler);

module.exports = app;
