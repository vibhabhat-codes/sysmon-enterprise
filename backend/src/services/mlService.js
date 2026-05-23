/**
 * ML Service Client
 * Triggers predictions by calling the Python ML microservice
 */

const axios = require('axios');
const Metric = require('../models/Metric');
const { Prediction } = require('../models');
const { getIO } = require('../socket');
const logger = require('../utils/logger');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

/**
 * Fetch recent metrics and request prediction from ML service
 */
const triggerPrediction = async (machineId) => {
  try {
    // Get last 60 data points (5 min at 5s intervals)
    const metrics = await Metric.find({ machineId })
      .sort({ timestamp: -1 })
      .limit(60)
      .select('cpu ram disk netIn netOut timestamp')
      .lean();

    if (metrics.length < 20) {
      logger.debug(`Not enough data for prediction: ${machineId} (${metrics.length} points)`);
      return;
    }

    // Call ML service
    const response = await axios.post(
      `${ML_SERVICE_URL}/predict`,
      { machineId, metrics: metrics.reverse() },
      { timeout: 10000 }
    );

    const {
      predictedCpu,
      predictedRam,
      confidence,
      riskScore,
      healthScore,
      crashProbability,
      anomalyScore,
      isAnomaly,
      forecastPoints,
    } = response.data;

    // Save prediction
    const prediction = await Prediction.create({
      machineId,
      predictedCpu,
      predictedRam,
      confidence,
      riskScore,
      healthScore,
      crashProbability,
      anomalyScore,
      isAnomaly,
      forecastPoints,
      timestamp: new Date(),
    });

    // Broadcast to connected clients
    const io = getIO();
    if (io) {
      io.to(`machine:${machineId}`).emit('prediction:update', { machineId, prediction });

      // Emit predictive alert if crash probability is high
      if (crashProbability > 0.7) {
        const { Alert } = require('../models');
        const alert = await Alert.create({
          machineId,
          type: 'predictive',
          severity: crashProbability > 0.85 ? 'critical' : 'high',
          message: `AI predicts ${(crashProbability * 100).toFixed(0)}% crash probability in next 10 minutes`,
          value: crashProbability * 100,
          threshold: 70,
        });
        io.emit('alert:new', alert);
      }
    }

    logger.debug(`Prediction generated for ${machineId}: health=${healthScore}, risk=${riskScore}`);
    return prediction;
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      logger.debug('ML service unavailable - skipping prediction');
    } else {
      logger.error('ML prediction error:', err.message);
    }
    throw err;
  }
};

module.exports = { triggerPrediction };
