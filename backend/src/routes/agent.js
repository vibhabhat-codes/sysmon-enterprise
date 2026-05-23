/**
 * Agent Routes - Receives metric data from Python monitoring agents
 * Authenticated via shared API key (X-Agent-Key header)
 */

const express = require('express');
const Machine = require('../models/Machine');
const Metric = require('../models/Metric');
const { Process } = require('../models');
const { authenticateAgent } = require('../middleware/auth');
const { getIO } = require('../socket');
const { checkAlerts } = require('../services/alertService');
const { triggerPrediction } = require('../services/mlService');
const logger = require('../utils/logger');

const router = express.Router();

// POST /api/agent/heartbeat - Register or update machine
router.post('/heartbeat', authenticateAgent, async (req, res, next) => {
  try {
    const {
      machineId, machineName, ip, os, osVersion,
      hostname, cpuCores, totalRam, totalDisk, agentVersion,
    } = req.body;

    const machine = await Machine.findOneAndUpdate(
      { machineId },
      {
        machineId, machineName, ip, os, osVersion,
        hostname, cpuCores, totalRam, totalDisk, agentVersion,
        status: 'online',
        lastSeen: new Date(),
      },
      { upsert: true, new: true }
    );

    // Emit machine status update to connected clients
    const io = getIO();
    if (io) {
      io.emit('machine:status', { machineId, status: 'online', lastSeen: machine.lastSeen });
    }

    res.json({ ok: true, machineId: machine.machineId });
  } catch (err) {
    next(err);
  }
});

// POST /api/agent/metrics - Ingest metrics from agent
router.post('/metrics', authenticateAgent, async (req, res, next) => {
  try {
    const {
      machineId, cpu, ram, disk, netIn, netOut,
      processCount, loadAvg1, loadAvg5, loadAvg15, uptimeSeconds,
    } = req.body;

    // Validate machineId exists
    const machine = await Machine.findOne({ machineId });
    if (!machine) {
      return res.status(404).json({ error: 'Machine not registered. Send heartbeat first.' });
    }

    // Save metric
    const metric = await Metric.create({
      machineId, cpu, ram, disk, netIn, netOut,
      processCount, loadAvg1, loadAvg5, loadAvg15, uptimeSeconds,
      timestamp: new Date(),
    });

    // Update machine lastSeen and status
    const criticalStatus = cpu > 90 || ram > 95 ? 'critical' : cpu > 80 || ram > 85 ? 'warning' : 'online';
    await Machine.findOneAndUpdate(
      { machineId },
      { lastSeen: new Date(), status: criticalStatus }
    );

    // Broadcast metric to WebSocket clients in real-time
    const io = getIO();
    if (io) {
      io.to(`machine:${machineId}`).emit('metric:update', {
        machineId,
        metric: { cpu, ram, disk, netIn, netOut, processCount, timestamp: metric.timestamp },
      });
      // Also broadcast to global feed
      io.emit('metric:global', { machineId, cpu, ram, disk, timestamp: metric.timestamp });
    }

    // Async: check alerts (don't await - fire and forget)
    checkAlerts(machineId, { cpu, ram, disk, netIn, netOut }).catch((e) =>
      logger.error('Alert check failed:', e)
    );

    // Async: trigger ML prediction every 30 data points
    const count = await Metric.countDocuments({ machineId });
    if (count % 30 === 0) {
      triggerPrediction(machineId).catch((e) =>
        logger.debug('ML prediction skipped:', e.message)
      );
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/agent/processes - Ingest process data
router.post('/processes', authenticateAgent, async (req, res, next) => {
  try {
    const { machineId, processes } = req.body;

    await Process.create({ machineId, processes, timestamp: new Date() });

    // Broadcast to clients watching this machine
    const io = getIO();
    if (io) {
      io.to(`machine:${machineId}`).emit('processes:update', {
        machineId,
        processes: processes.slice(0, 20),
        timestamp: new Date(),
      });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
