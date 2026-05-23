/**
 * Alert Worker - Background process for periodic checks
 * - Detects offline machines (no heartbeat for > 2 min)
 * - Cleans up resolved alert state
 */

const Machine = require('../models/Machine');
const { Alert } = require('../models');
const { getIO } = require('../socket');
const logger = require('../utils/logger');

let workerInterval = null;

const checkOfflineMachines = async () => {
  try {
    const threshold = new Date(Date.now() - 2 * 60 * 1000); // 2 minutes

    // Find machines that were online but haven't sent data
    const staleMachines = await Machine.find({
      status: { $in: ['online', 'warning', 'critical'] },
      lastSeen: { $lt: threshold },
    });

    for (const machine of staleMachines) {
      await Machine.findByIdAndUpdate(machine._id, { status: 'offline' });

      // Create offline alert if not already exists
      const existing = await Alert.findOne({
        machineId: machine.machineId,
        type: 'offline',
        resolved: false,
        createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) },
      });

      if (!existing) {
        const alert = await Alert.create({
          machineId: machine.machineId,
          machineName: machine.machineName,
          type: 'offline',
          severity: 'high',
          message: `Machine "${machine.machineName}" went offline. Last seen: ${machine.lastSeen?.toISOString()}`,
          value: 0,
          threshold: 0,
        });

        logger.warn(`Machine offline: ${machine.machineName} (${machine.machineId})`);

        const io = getIO();
        if (io) {
          io.emit('machine:offline', {
            machineId: machine.machineId,
            machineName: machine.machineName,
            lastSeen: machine.lastSeen,
          });
          io.emit('alert:new', alert);
        }
      }
    }
  } catch (err) {
    logger.error('Alert worker error:', err.message);
  }
};

const startAlertWorker = () => {
  if (workerInterval) return;
  
  // Check every 30 seconds
  workerInterval = setInterval(checkOfflineMachines, 30000);
  logger.info('Alert worker started (30s interval)');
};

const stopAlertWorker = () => {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
};

module.exports = { startAlertWorker, stopAlertWorker };
