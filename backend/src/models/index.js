const mongoose = require('mongoose');

// ─── Process Model ─────────────────────────────────────────────────────────────

const processSchema = new mongoose.Schema({
  machineId: { type: String, required: true, index: true },
  timestamp: { type: Date, default: Date.now, index: true },
  processes: [
    {
      pid: Number,
      name: String,
      cpu: Number,
      memory: Number,
      status: String,
    },
  ],
});

processSchema.index({ machineId: 1, timestamp: -1 });
processSchema.index({ timestamp: 1 }, { expireAfterSeconds: 86400 }); // 24h TTL

const Process = mongoose.model('Process', processSchema);

// ─── Prediction Model ──────────────────────────────────────────────────────────

const predictionSchema = new mongoose.Schema({
  machineId: { type: String, required: true, index: true },
  timestamp: { type: Date, default: Date.now },
  predictedCpu: Number,
  predictedRam: Number,
  confidence: { type: Number, min: 0, max: 1 },
  riskScore: { type: Number, min: 0, max: 100 },
  healthScore: { type: Number, min: 0, max: 100 },
  crashProbability: { type: Number, min: 0, max: 1 },
  anomalyScore: Number,
  isAnomaly: { type: Boolean, default: false },
  forecastPoints: [
    {
      minutesAhead: Number,
      predictedCpu: Number,
      predictedRam: Number,
    },
  ],
});

predictionSchema.index({ machineId: 1, timestamp: -1 });
predictionSchema.index({ timestamp: 1 }, { expireAfterSeconds: 86400 });

const Prediction = mongoose.model('Prediction', predictionSchema);

// ─── Alert Model ───────────────────────────────────────────────────────────────

const alertSchema = new mongoose.Schema(
  {
    machineId: { type: String, required: true, index: true },
    machineName: String,
    type: {
      type: String,
      enum: [
        'cpu_high',
        'ram_high',
        'disk_high',
        'network_spike',
        'process_anomaly',
        'offline',
        'memory_leak',
        'predictive',
        'anomaly',
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    message: { type: String, required: true },
    value: Number, // metric value that triggered alert
    threshold: Number, // threshold that was exceeded
    resolved: { type: Boolean, default: false },
    resolvedAt: Date,
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

alertSchema.index({ machineId: 1, resolved: 1, createdAt: -1 });
alertSchema.index({ severity: 1, resolved: 1 });

const Alert = mongoose.model('Alert', alertSchema);

// ─── User Model ────────────────────────────────────────────────────────────────

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['admin', 'viewer', 'operator'],
      default: 'viewer',
    },
    notificationPrefs: {
      email: { type: Boolean, default: true },
      telegram: { type: Boolean, default: false },
      discord: { type: Boolean, default: false },
      telegramChatId: String,
    },
    alertThresholds: {
      cpuWarning: { type: Number, default: 80 },
      cpuCritical: { type: Number, default: 90 },
      ramWarning: { type: Number, default: 80 },
      ramCritical: { type: Number, default: 95 },
      diskWarning: { type: Number, default: 85 },
      diskCritical: { type: Number, default: 90 },
    },
    isActive: { type: Boolean, default: true },
    lastLogin: Date,
  },
  { timestamps: true }
);

const User = mongoose.model('User', userSchema);

module.exports = { Process, Prediction, Alert, User };
