const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

// Fail fast with a clear log line if required configuration is missing.
// Previously a missing MONGODB_URI silently fell back to localhost (which does not
// exist on Render), and a missing JWT_SECRET crashed the process on the first
// register/login request.
const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`CONFIG ERROR: missing required environment variable(s): ${missing.join(', ')}`);
}

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Health check: confirms the API is up and whether the database is connected.
app.get('/api/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({ status: dbConnected ? 'ok' : 'degraded', db: dbConnected ? 'connected' : 'disconnected' });
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/meals', require('./routes/meals'));
app.use('/api/workouts', require('./routes/workouts'));
app.use('/api/water', require('./routes/water'));
app.use('/api/sleep', require('./routes/sleep'));
app.use('/api/ai', require('./routes/ai'));

// Malformed JSON bodies and any other unhandled errors return JSON the client can show.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ msg: 'Invalid request body' });
  }
  console.error(err);
  res.status(500).json({ msg: 'Server error' });
});

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/health-tracker', {
  serverSelectionTimeoutMS: 10000,
})
.then(() => console.log('MongoDB connected'))
.catch(err => console.error('MongoDB connection error:', err.message));

mongoose.connection.on('error', (err) => console.error('MongoDB error:', err.message));
mongoose.connection.on('disconnected', () => console.error('MongoDB disconnected'));

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
