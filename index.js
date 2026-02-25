require('dotenv').config();

const express = require('express');
const { connectDB } = require('./database');
const { bot } = require('./bot');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Health Check ──────────────────────────────────────────────
app.get('/', (req, res) => {
    res.json({
        status: 'running',
        name: 'The Sound Curator',
        description: 'Personal Music DNA Telegram Bot',
        uptime: process.uptime(),
    });
});

// ─── Bootstrap ─────────────────────────────────────────────────
async function main() {
    // 1. Connect to MongoDB
    await connectDB();

    // 2. Launch Telegram bot (long polling)
    bot
        .launch()
        .then(() => console.log('🤖 Telegram bot launched successfully'))
        .catch((err) => {
            console.error('❌ Failed to launch Telegram bot:', err.message);
            process.exit(1);
        });

    // 3. Start Express server
    app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        console.log('─────────────────────────────────────────');
        console.log('  🎶 The Sound Curator is live!');
        console.log('─────────────────────────────────────────');
    });
}

main().catch((err) => {
    console.error('💥 Fatal error:', err.message);
    process.exit(1);
});

// ─── Graceful Shutdown ─────────────────────────────────────────
process.once('SIGINT', () => {
    console.log('\n👋 Shutting down...');
    bot.stop('SIGINT');
    process.exit(0);
});

process.once('SIGTERM', () => {
    console.log('\n👋 Shutting down...');
    bot.stop('SIGTERM');
    process.exit(0);
});
