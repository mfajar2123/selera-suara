const mongoose = require('mongoose');

// ─── Connection ────────────────────────────────────────────────

async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log('MongoDB connected');

    mongoose.connection.on('error', (err) => {
      console.error('MongoDB runtime error:', err.message);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected — will auto-reconnect');
    });
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  }
}

// ─── Sub-schemas (no _id to keep Gemini payloads clean) ────────

const partSchema = new mongoose.Schema(
  { text: { type: String, required: true } },
  { _id: false }
);

const historySchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['user', 'model'], required: true },
    parts: [partSchema],
  },
  { _id: false }
);

// ─── User Schema ───────────────────────────────────────────────

const userSchema = new mongoose.Schema(
  {
    telegramId: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    username: { type: String, default: '', maxlength: 200 },
    onboardingStep: {
      type: Number,
      default: 0,
      min: 0,
      max: 4,
      // 0=new, 1=vibe_q, 2=preference, 3=immortal_song, 4=completed
    },
    preference: {
      type: String,
      default: '',
      maxlength: 50,
    },
    musicDNA: { type: String, default: '', maxlength: 5000 },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

// Reset helper — ensures clean state with no leftover data
userSchema.methods.resetProfile = function () {
  this.onboardingStep = 0;
  this.musicDNA = '';
  this.preference = '';
  this.history = [];
};

const User = mongoose.model('User', userSchema);

module.exports = { connectDB, User };
