/**
 * Machine Model - Represents a monitored system
 */

const mongoose = require('mongoose');

const machineSchema = new mongoose.Schema(
  {
    machineId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    machineName: {
      type: String,
      required: true,
      trim: true,
    },
    ip: {
      type: String,
      trim: true,
    },
    os: {
      type: String,
      trim: true,
    },
    osVersion: String,
    hostname: String,
    cpuCores: Number,
    totalRam: Number, // GB
    totalDisk: Number, // GB
    status: {
      type: String,
      enum: ['online', 'offline', 'warning', 'critical'],
      default: 'offline',
    },
    lastSeen: {
      type: Date,
      default: null,
    },
    agentVersion: String,
    tags: [String],
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

// Index for status queries
machineSchema.index({ status: 1, lastSeen: -1 });

module.exports = mongoose.model('Machine', machineSchema);
