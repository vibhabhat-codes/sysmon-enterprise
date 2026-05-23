const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const { User } = require('../models');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// ─── Register ──────────────────────────────────────────────────────────────────

router.post(
  '/register',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().normalizeEmail().withMessage('Valid email required'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { name, email, password } = req.body;

      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(409).json({ error: 'Email already registered' });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      // First user becomes admin
      const userCount = await User.countDocuments();
      const role = userCount === 0 ? 'admin' : 'viewer';

      const user = await User.create({ name, email, passwordHash, role });

      const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      });

      res.status(201).json({
        message: 'Account created successfully',
        token,
        user: { id: user._id, name: user.name, email: user.email, role: user.role },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── Login ─────────────────────────────────────────────────────────────────────

router.post(
  '/login',
  [
    body('email').isEmail().normalizeEmail(),
    body('password').notEmpty(),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { email, password } = req.body;

      const user = await User.findOne({ email });
      if (!user || !user.isActive) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      user.lastLogin = new Date();
      await user.save();

      const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      });

      res.json({
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          alertThresholds: user.alertThresholds,
          notificationPrefs: user.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── Get Current User ──────────────────────────────────────────────────────────

router.get('/me', authenticate, async (req, res) => {
  res.json({ user: req.user });
});

// ─── Update Profile ────────────────────────────────────────────────────────────

router.patch('/me', authenticate, async (req, res, next) => {
  try {
    const { name, alertThresholds, notificationPrefs } = req.body;
    const updates = {};
    if (name) updates.name = name;
    if (alertThresholds) updates.alertThresholds = alertThresholds;
    if (notificationPrefs) updates.notificationPrefs = notificationPrefs;

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      select: '-passwordHash',
    });

    res.json({ user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
