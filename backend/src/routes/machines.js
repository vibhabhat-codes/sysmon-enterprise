const express = require('express');
const Machine = require('../models/Machine');
const Metric = require('../models/Metric');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// All machine routes require authentication
router.use(authenticate);

// GET /api/machines - List all machines
router.get('/', async (req, res, next) => {
  try {
    const machines = await Machine.find().sort({ lastSeen: -1 }).lean();

    // Mark machines as offline if not seen in 2 minutes
    const now = Date.now();
    const updatedMachines = machines.map((m) => {
      if (m.lastSeen && now - new Date(m.lastSeen).getTime() > 120000) {
        if (m.status === 'online') m.status = 'offline';
      }
      return m;
    });

    res.json({ machines: updatedMachines, total: updatedMachines.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/machines/:id - Get single machine with latest metrics
router.get('/:id', async (req, res, next) => {
  try {
    const machine = await Machine.findOne({ machineId: req.params.id }).lean();
    if (!machine) {
      return res.status(404).json({ error: 'Machine not found' });
    }

    const latestMetric = await Metric.findOne({ machineId: req.params.id })
      .sort({ timestamp: -1 })
      .lean();

    res.json({ machine, latestMetric });
  } catch (err) {
    next(err);
  }
});

// POST /api/machines - Register a new machine
router.post('/', async (req, res, next) => {
  try {
    const { machineId, machineName, ip, os, osVersion, hostname, cpuCores, totalRam, totalDisk, tags } = req.body;

    const existing = await Machine.findOne({ machineId });
    if (existing) {
      return res.status(409).json({ error: 'Machine already registered' });
    }

    const machine = await Machine.create({
      machineId,
      machineName,
      ip,
      os,
      osVersion,
      hostname,
      cpuCores,
      totalRam,
      totalDisk,
      tags,
      owner: req.user._id,
    });

    res.status(201).json({ machine });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/machines/:id - Update machine
router.patch('/:id', async (req, res, next) => {
  try {
    const machine = await Machine.findOneAndUpdate(
      { machineId: req.params.id },
      { $set: req.body },
      { new: true }
    );
    if (!machine) return res.status(404).json({ error: 'Machine not found' });
    res.json({ machine });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/machines/:id
router.delete('/:id', async (req, res, next) => {
  try {
    await Machine.findOneAndDelete({ machineId: req.params.id });
    res.json({ message: 'Machine removed' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
