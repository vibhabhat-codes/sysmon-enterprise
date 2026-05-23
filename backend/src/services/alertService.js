/**
 * Alert Service
 * Smart alert engine with severity detection and notification dispatch
 */

const { Alert } = require('../models');
const Machine = require('../models/Machine');
const Metric = require('../models/Metric');
const { getIO } = require('../socket');
const { sendEmailAlert } = require('./notificationService');
const logger = require('../utils/logger');

// In-memory state for sustained alert detection (CPU > 90% for 2+ min)
const sustainedAlertState = {};

/**
 * Main alert checking function called on every metric ingestion
 */
const checkAlerts = async (machineId, metrics) => {
  const { cpu, ram, disk, netIn, netOut } = metrics;
  const machine = await Machine.findOne({ machineId }).lean();
  const machineName = machine?.machineName || machineId;

  const alertsToCreate = [];

  // ─── CPU Alerts ──────────────────────────────────────────────────────────────
  if (cpu >= 90) {
    const key = `${machineId}:cpu_high`;
    const now = Date.now();
    if (!sustainedAlertState[key]) {
      sustainedAlertState[key] = { startTime: now, alerted: false };
    }
    const elapsed = now - sustainedAlertState[key].startTime;
    // Alert if CPU > 90% for more than 2 minutes (120000ms)
    if (elapsed >= 120000 && !sustainedAlertState[key].alerted) {
      sustainedAlertState[key].alerted = true;
      alertsToCreate.push({
        machineId,
        machineName,
        type: 'cpu_high',
        severity: cpu >= 95 ? 'critical' : 'high',
        message: `CPU usage at ${cpu.toFixed(1)}% for over 2 minutes`,
        value: cpu,
        threshold: 90,
      });
    }
  } else {
    delete sustainedAlertState[`${machineId}:cpu_high`];
  }

  if (cpu >= 80 && cpu < 90) {
    const existing = await Alert.findOne({
      machineId, type: 'cpu_high', resolved: false,
      createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) },
    });
    if (!existing) {
      alertsToCreate.push({
        machineId, machineName, type: 'cpu_high', severity: 'medium',
        message: `CPU usage elevated at ${cpu.toFixed(1)}%`,
        value: cpu, threshold: 80,
      });
    }
  }

  // ─── RAM Alerts ──────────────────────────────────────────────────────────────
  if (ram >= 95) {
    const existing = await Alert.findOne({
      machineId, type: 'ram_high', severity: 'critical', resolved: false,
      createdAt: { $gte: new Date(Date.now() - 5 * 60 * 1000) },
    });
    if (!existing) {
      alertsToCreate.push({
        machineId, machineName, type: 'ram_high', severity: 'critical',
        message: `Critical RAM usage: ${ram.toFixed(1)}% — potential OOM`,
        value: ram, threshold: 95,
      });
    }
  } else if (ram >= 85) {
    const existing = await Alert.findOne({
      machineId, type: 'ram_high', resolved: false,
      createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) },
    });
    if (!existing) {
      alertsToCreate.push({
        machineId, machineName, type: 'ram_high', severity: 'high',
        message: `High RAM usage: ${ram.toFixed(1)}%`,
        value: ram, threshold: 85,
      });
    }
  }

  // ─── Disk Alerts ─────────────────────────────────────────────────────────────
  if (disk >= 90) {
    const existing = await Alert.findOne({
      machineId, type: 'disk_high', resolved: false,
      createdAt: { $gte: new Date(Date.now() - 30 * 60 * 1000) },
    });
    if (!existing) {
      alertsToCreate.push({
        machineId, machineName, type: 'disk_high', severity: disk >= 95 ? 'critical' : 'high',
        message: `Disk usage at ${disk.toFixed(1)}% — consider cleanup`,
        value: disk, threshold: 90,
      });
    }
  }

  // ─── Memory Leak Detection (RAM continuously rising) ─────────────────────────
  await checkMemoryLeak(machineId, machineName, ram, alertsToCreate);

  // ─── Save and emit alerts ─────────────────────────────────────────────────────
  if (alertsToCreate.length > 0) {
    const savedAlerts = await Alert.insertMany(alertsToCreate);
    const io = getIO();

    for (const alert of savedAlerts) {
      logger.warn(`ALERT [${alert.severity.toUpperCase()}] ${alert.machineName}: ${alert.message}`);

      // Emit to WebSocket
      if (io) {
        io.emit('alert:new', alert);
      }

      // Send notifications for high/critical alerts
      if (['high', 'critical'].includes(alert.severity)) {
        sendEmailAlert(alert).catch((e) => logger.debug('Email notification failed:', e.message));
      }
    }
  }
};

/**
 * Detect memory leaks: RAM trending up for the last 10 readings
 */
const checkMemoryLeak = async (machineId, machineName, currentRam, alertsToCreate) => {
  const recentMetrics = await Metric.find({ machineId })
    .sort({ timestamp: -1 })
    .limit(10)
    .select('ram')
    .lean();

  if (recentMetrics.length < 10) return;

  const ramValues = recentMetrics.map((m) => m.ram).reverse();
  let risingCount = 0;
  for (let i = 1; i < ramValues.length; i++) {
    if (ramValues[i] > ramValues[i - 1]) risingCount++;
  }

  // If RAM has been rising for 8 out of last 10 readings
  if (risingCount >= 8 && currentRam > 60) {
    const existing = await Alert.findOne({
      machineId, type: 'memory_leak', resolved: false,
      createdAt: { $gte: new Date(Date.now() - 30 * 60 * 1000) },
    });
    if (!existing) {
      alertsToCreate.push({
        machineId, machineName, type: 'memory_leak', severity: 'high',
        message: `Possible memory leak detected — RAM trending up continuously (${currentRam.toFixed(1)}%)`,
        value: currentRam, threshold: 0,
      });
    }
  }
};

module.exports = { checkAlerts };
