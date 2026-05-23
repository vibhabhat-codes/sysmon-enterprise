const mongoose = require('mongoose');

const metricSchema = new mongoose.Schema(
  {
    machineId: {
      type: String,
      required: true,
      index: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    cpu: {
      type: Number,
      min: 0,
      max: 100,
    },
    ram: {
      type: Number,
      min: 0,
      max: 100,
    },
    disk: {
      type: Number,
      min: 0,
      max: 100,
    },
    netIn: {
      type: Number, // bytes/sec
      default: 0,
    },
    netOut: {
      type: Number, // bytes/sec
      default: 0,
    },
    processCount: {
      type: Number,
      default: 0,
    },
    loadAvg1: Number,
    loadAvg5: Number,
    loadAvg15: Number,
    uptimeSeconds: Number,
  },
  { timestamps: false }
);

// Compound index for time-series queries
metricSchema.index({ machineId: 1, timestamp: -1 });

// TTL index: auto-delete metrics older than 90 days
metricSchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 });

module.exports = mongoose.model('Metric', metricSchema);
