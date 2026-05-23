/**
 * Notification Service
 * Dispatches alerts via Email, Telegram, Discord
 */

const nodemailer = require('nodemailer');
const axios = require('axios');
const { User } = require('../models');
const logger = require('../utils/logger');

// ─── Email ────────────────────────────────────────────────────────────────────

let transporter = null;

const getTransporter = () => {
  if (!transporter && process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
};

const severityEmoji = { low: '🟡', medium: '🟠', high: '🔴', critical: '🚨' };
const severityColor = { low: '#F59E0B', medium: '#F97316', high: '#EF4444', critical: '#DC2626' };

const sendEmailAlert = async (alert) => {
  const t = getTransporter();
  if (!t) return;

  try {
    // Get all admins/operators who want email notifications
    const users = await User.find({
      'notificationPrefs.email': true,
      role: { $in: ['admin', 'operator'] },
    }).select('email name');

    if (!users.length) return;

    const color = severityColor[alert.severity];
    const emoji = severityEmoji[alert.severity];

    const html = `
      <div style="font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: #0F172A; padding: 24px; border-radius: 12px 12px 0 0;">
          <h1 style="color: #fff; margin: 0; font-size: 20px;">
            ${emoji} SysMon Alert: ${alert.severity.toUpperCase()}
          </h1>
        </div>
        <div style="background: #1E293B; padding: 24px; border-left: 4px solid ${color};">
          <p style="color: #94A3B8; margin: 0 0 12px;">Machine: <strong style="color: #fff">${alert.machineName}</strong></p>
          <p style="color: #94A3B8; margin: 0 0 12px;">Type: <strong style="color: #fff">${alert.type.replace('_', ' ').toUpperCase()}</strong></p>
          <p style="background: #0F172A; color: #E2E8F0; padding: 16px; border-radius: 8px; font-size: 15px;">
            ${alert.message}
          </p>
          <p style="color: #64748B; font-size: 12px; margin-top: 16px;">
            ${new Date(alert.createdAt).toLocaleString()}
          </p>
        </div>
        <div style="background: #0F172A; padding: 16px; border-radius: 0 0 12px 12px; text-align: center;">
          <a href="${process.env.FRONTEND_URL}/alerts" style="color: #6366F1; font-size: 13px;">
            View in SysMon Dashboard →
          </a>
        </div>
      </div>
    `;

    await t.sendMail({
      from: `SysMon Alerts <${process.env.ALERT_FROM_EMAIL}>`,
      to: users.map((u) => u.email).join(', '),
      subject: `${emoji} [${alert.severity.toUpperCase()}] ${alert.machineName}: ${alert.type.replace('_', ' ')}`,
      html,
    });

    logger.debug(`Email alert sent to ${users.length} recipients`);
  } catch (err) {
    logger.error('Email send failed:', err.message);
  }
};

// ─── Telegram ─────────────────────────────────────────────────────────────────

const sendTelegramAlert = async (alert) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  try {
    const emoji = severityEmoji[alert.severity];
    const message = `${emoji} *SysMon Alert*\n*Machine:* ${alert.machineName}\n*Severity:* ${alert.severity.toUpperCase()}\n*Type:* ${alert.type}\n\n${alert.message}`;

    await axios.post(`https://api.telegram.org/bot${token}/sendMessage`, {
      chat_id: chatId,
      text: message,
      parse_mode: 'Markdown',
    });

    logger.debug('Telegram alert sent');
  } catch (err) {
    logger.error('Telegram send failed:', err.message);
  }
};

// ─── Discord ──────────────────────────────────────────────────────────────────

const sendDiscordAlert = async (alert) => {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    const color = parseInt(severityColor[alert.severity].replace('#', ''), 16);

    await axios.post(webhookUrl, {
      embeds: [
        {
          title: `🚨 ${alert.severity.toUpperCase()} Alert - ${alert.machineName}`,
          description: alert.message,
          color,
          fields: [
            { name: 'Type', value: alert.type, inline: true },
            { name: 'Machine', value: alert.machineName, inline: true },
            { name: 'Time', value: new Date(alert.createdAt).toISOString(), inline: false },
          ],
          footer: { text: 'SysMon Enterprise' },
        },
      ],
    });

    logger.debug('Discord alert sent');
  } catch (err) {
    logger.error('Discord send failed:', err.message);
  }
};

module.exports = { sendEmailAlert, sendTelegramAlert, sendDiscordAlert };
