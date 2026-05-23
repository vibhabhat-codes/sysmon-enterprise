const express = require('express');
const Metric = require('../models/Metric');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

/**
 * Parse time range query param into milliseconds
 * Supports: 1h, 6h, 24h, 7d, 30d
 */
const parseRange = (range) => {
  const map = {
    '1h': 60 * 60 * 1000,
    '6h': 6 * 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000,
  };
  return map[range] || map['1h'];
};

// GET /api/metrics/latest/:machineId
router.get('/latest/:machineId', async (req, res, next) => {
  try {
    const metric = await Metric.findOne({ machineId: req.params.machineId })
      .sort({ timestamp: -1 })
      .lean();

    if (!metric) return res.status(404).json({ error: 'No metrics found' });
    res.json({ metric });
  } catch (err) {
    next(err);
  }
});

// GET /api/metrics/history/:machineId?range=1h&limit=500
router.get('/history/:machineId', async (req, res, next) => {
  try {
    const { range = '1h', limit = 500 } = req.query;
    const since = new Date(Date.now() - parseRange(range));

    const metrics = await Metric.find({
      machineId: req.params.machineId,
      timestamp: { $gte: since },
    })
      .sort({ timestamp: 1 })
      .limit(parseInt(limit))
      .select('timestamp cpu ram disk netIn netOut processCount')
      .lean();

    res.json({ metrics, count: metrics.length, range });
  } catch (err) {
    next(err);
  }
});

// GET /api/metrics/compare - Compare all machines (latest snapshot)
router.get('/compare', async (req, res, next) => {
  try {
    const Machine = require('../models/Machine');
    const machines = await Machine.find().lean();

    const comparisons = await Promise.all(
      machines.map(async (m) => {
        const latest = await Metric.findOne({ machineId: m.machineId })
          .sort({ timestamp: -1 })
          .lean();
        return {
          machineId: m.machineId,
          machineName: m.machineName,
          status: m.status,
          os: m.os,
          cpu: latest?.cpu ?? null,
          ram: latest?.ram ?? null,
          disk: latest?.disk ?? null,
          netIn: latest?.netIn ?? null,
          netOut: latest?.netOut ?? null,
          lastSeen: m.lastSeen,
        };
      })
    );

    res.json({ comparisons });
  } catch (err) {
    next(err);
  }
});

// GET /api/metrics/heatmap/:machineId - Hourly usage heatmap data
router.get('/heatmap/:machineId', async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days

    const metrics = await Metric.find({
      machineId: req.params.machineId,
      timestamp: { $gte: since },
    })
      .select('timestamp cpu ram')
      .lean();

    // Build hour-of-day x day-of-week matrix
    const heatmap = {};
    metrics.forEach((m) => {
      const d = new Date(m.timestamp);
      const hour = d.getHours();
      const day = d.getDay();
      const key = `${day}-${hour}`;
      if (!heatmap[key]) heatmap[key] = { count: 0, cpuSum: 0, ramSum: 0 };
      heatmap[key].count++;
      heatmap[key].cpuSum += m.cpu || 0;
      heatmap[key].ramSum += m.ram || 0;
    });

    const result = Object.entries(heatmap).map(([key, val]) => {
      const [day, hour] = key.split('-').map(Number);
      return {
        day,
        hour,
        avgCpu: Math.round(val.cpuSum / val.count),
        avgRam: Math.round(val.ramSum / val.count),
      };
    });

    res.json({ heatmap: result });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
