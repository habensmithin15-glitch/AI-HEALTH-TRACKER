const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const auth = require('../middleware/auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Case-insensitive match so "User@x.com" and "user@x.com" are the same account,
// including accounts created before emails were normalised.
const CI = { locale: 'en', strength: 2 };

const normaliseEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

// Signs a JWT synchronously. Previously `throw err` inside the async jwt.sign
// callback escaped the try/catch and crashed the whole server process.
const signToken = (userId) => {
  if (!process.env.JWT_SECRET) {
    const err = new Error('JWT_SECRET is not configured');
    err.config = true;
    throw err;
  }
  return jwt.sign({ user: { id: userId } }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

const dbReady = () => mongoose.connection.readyState === 1;

const serverError = (res, err) => {
  console.error('Auth error:', err.message);
  if (err.config) {
    return res.status(500).json({ msg: 'Server is misconfigured. Please try again later.' });
  }
  return res.status(500).json({ msg: 'Server error. Please try again.' });
};

const toNumberOrUndefined = (v) => {
  if (v === '' || v === null || v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : NaN;
};

// @route   POST /api/auth/register
router.post('/register', async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = normaliseEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const age = toNumberOrUndefined(req.body.age);
  const weight = toNumberOrUndefined(req.body.weight);
  const height = toNumberOrUndefined(req.body.height);

  if (!name || !email || !password) {
    return res.status(400).json({ msg: 'Name, email and password are required' });
  }
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ msg: 'Please enter a valid email address' });
  }
  if (password.length < 6) {
    return res.status(400).json({ msg: 'Password must be at least 6 characters' });
  }
  if ([age, weight, height].some(Number.isNaN)) {
    return res.status(400).json({ msg: 'Age, weight and height must be positive numbers' });
  }
  if (!dbReady()) {
    return res.status(503).json({ msg: 'Database is unavailable. Please try again shortly.' });
  }

  try {
    const existing = await User.findOne({ email }).collation(CI);
    if (existing) {
      return res.status(400).json({ msg: 'An account with this email already exists' });
    }

    const user = new User({ name, email, password, age, weight, height });
    await user.save();

    res.status(201).json({ token: signToken(user.id) });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ msg: 'An account with this email already exists' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ msg: Object.values(err.errors)[0]?.message || 'Invalid registration details' });
    }
    serverError(res, err);
  }
});

// @route   POST /api/auth/login
router.post('/login', async (req, res) => {
  const email = normaliseEmail(req.body.email);
  const password = typeof req.body.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ msg: 'Email and password are required' });
  }
  if (!dbReady()) {
    return res.status(503).json({ msg: 'Database is unavailable. Please try again shortly.' });
  }

  try {
    const user = await User.findOne({ email }).collation(CI);
    if (!user) {
      return res.status(400).json({ msg: 'Invalid email or password' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(400).json({ msg: 'Invalid email or password' });
    }

    res.json({ token: signToken(user.id) });
  } catch (err) {
    serverError(res, err);
  }
});

// @route   GET /api/auth/profile
router.get('/profile', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(401).json({ msg: 'User no longer exists' });
    res.json(user);
  } catch (err) {
    serverError(res, err);
  }
});

// @route   PUT /api/auth/profile
router.put('/profile', auth, async (req, res) => {
  const { age, weight, height, goals } = req.body;
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ msg: 'User not found' });

    if (age) user.age = age;
    if (weight) user.weight = weight;
    if (height) user.height = height;
    if (goals) {
      if (goals.calories) user.goals.calories = goals.calories;
      if (goals.water) user.goals.water = goals.water;
      if (goals.sleep) user.goals.sleep = goals.sleep;
    }

    await user.save();
    res.json(user);
  } catch (err) {
    serverError(res, err);
  }
});

module.exports = router;
