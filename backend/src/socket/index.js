/**
 * Socket.IO Server
 * Manages real-time bidirectional communication with the React frontend
 */

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

let io = null;

const initializeSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // JWT authentication for socket connections
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
    if (!token) {
      return next(new Error('Authentication required'));
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.id;
      socket.userRole = decoded.role;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.debug(`Socket connected: ${socket.id} (user: ${socket.userId})`);

    // Client requests to watch a specific machine
    socket.on('machine:subscribe', (machineId) => {
      socket.join(`machine:${machineId}`);
      logger.debug(`Socket ${socket.id} subscribed to machine:${machineId}`);
    });

    // Client stops watching a machine
    socket.on('machine:unsubscribe', (machineId) => {
      socket.leave(`machine:${machineId}`);
    });

    socket.on('disconnect', (reason) => {
      logger.debug(`Socket disconnected: ${socket.id} (${reason})`);
    });

    socket.on('error', (err) => {
      logger.error('Socket error:', err);
    });
  });

  logger.info('Socket.IO initialized');
  return io;
};

const getIO = () => io;

module.exports = { initializeSocket, getIO };
