/**
 * SysMon Enterprise - Main Server Entry Point
 * Initializes Express, Socket.IO, MongoDB, and all routes
 */

require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initializeSocket } = require('./socket');
const connectDB = require('./config/database');
const logger = require('./utils/logger');
const { startAlertWorker } = require('./services/alertWorker');

const PORT = process.env.PORT || 5000;

// Connect to MongoDB
connectDB();

// Create HTTP server
const server = http.createServer(app);

// Initialize Socket.IO
initializeSocket(server);

// Start background alert worker
startAlertWorker();

// Start server
server.listen(PORT, () => {
  logger.info(`🚀 SysMon server running on port ${PORT} [${process.env.NODE_ENV}]`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
});

process.on('unhandledRejection', (err) => {
  logger.error('Unhandled Promise Rejection:', err);
  server.close(() => process.exit(1));
});

module.exports = server;
