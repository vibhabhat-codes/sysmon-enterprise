/**
 * Predictions Routes
 */
const express = require('express');
const { Prediction, Alert, Process } = require('../models');
const { authenticate } = require('../middleware/auth');

// ─── Predictions ───────────────────────────────────────────────────────────────

const predictionsRouter = express.Router();
predictionsRouter.use(authenticate);

predictionsRouter.get('/:machineId', async (req, res, next) => {
  try {
    const prediction = await Prediction.findOne({ machineId: req.params.machineId })
      .sort({ timestamp: -1 })
      .lean();

    if (!prediction) return res.status(404).json({ error: 'No predictions found' });
    res.json({ prediction });
  } catch (err) {
    next(err);
  }
});

predictionsRouter.get('/:machineId/history', async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const predictions = await Prediction.find({
      machineId: req.params.machineId,
      timestamp: { $gte: since },
    })
      .sort({ timestamp: 1 })
      .select('timestamp predictedCpu predictedRam healthScore riskScore crashProbability isAnomaly')
      .lean();

    res.json({ predictions });
  } catch (err) {
    next(err);
  }
});

// ─── Alerts ────────────────────────────────────────────────────────────────────

const alertsRouter = express.Router();
alertsRouter.use(authenticate);

alertsRouter.get('/', async (req, res, next) => {
  try {
    const { severity, resolved = 'false', machineId, limit = 100, page = 1 } = req.query;

    const filter = {};
    if (severity) filter.severity = severity;
    if (resolved !== 'all') filter.resolved = resolved === 'true';
    if (machineId) filter.machineId = machineId;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [alerts, total] = await Promise.all([
      Alert.find(filter).sort({ createdAt: -1 }).skip(skip).limit(parseInt(limit)).lean(),
      Alert.countDocuments(filter),
    ]);

    res.json({ alerts, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    next(err);
  }
});

alertsRouter.patch('/:id/resolve', async (req, res, next) => {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.id,
      { resolved: true, resolvedAt: new Date(), resolvedBy: req.user._id },
      { new: true }
    );
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    res.json({ alert });
  } catch (err) {
    next(err);
  }
});

alertsRouter.patch('/resolve-all', async (req, res, next) => {
  try {
    const { machineId } = req.body;
    const filter = { resolved: false };
    if (machineId) filter.machineId = machineId;

    await Alert.updateMany(filter, {
      resolved: true,
      resolvedAt: new Date(),
      resolvedBy: req.user._id,
    });

    res.json({ message: 'All alerts resolved' });
  } catch (err) {
    next(err);
  }
});

alertsRouter.get('/summary', authenticate, async (req, res, next) => {
  try {
    const summary = await Alert.aggregate([
      { $match: { resolved: false } },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]);

    const result = { low: 0, medium: 0, high: 0, critical: 0, total: 0 };
    summary.forEach(({ _id, count }) => {
      result[_id] = count;
      result.total += count;
    });

    res.json({ summary: result });
  } catch (err) {
    next(err);
  }
});

// ─── Processes ─────────────────────────────────────────────────────────────────

const processesRouter = express.Router();
processesRouter.use(authenticate);

processesRouter.get('/:machineId/top', async (req, res, next) => {
  try {
    const latest = await Process.findOne({ machineId: req.params.machineId })
      .sort({ timestamp: -1 })
      .lean();

    if (!latest) return res.status(404).json({ error: 'No process data found' });

    // Sort by CPU usage
    const topByCpu = [...latest.processes]
      .sort((a, b) => b.cpu - a.cpu)
      .slice(0, 10);

    // Sort by memory usage
    const topByMemory = [...latest.processes]
      .sort((a, b) => b.memory - a.memory)
      .slice(0, 10);

    res.json({ timestamp: latest.timestamp, topByCpu, topByMemory });
  } catch (err) {
    next(err);
  }
});

// ─── Health ────────────────────────────────────────────────────────────────────

const healthRouter = express.Router();

healthRouter.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.env.npm_package_version || '1.0.0',
  });
});

module.exports = {
  predictionsRouter,
  alertsRouter,
  processesRouter,
  healthRouter,
};
