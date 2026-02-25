# 🎶 The Sound Curator

> Personal Music DNA Telegram Bot — powered by Gemini AI

A Telegram chatbot that acts as a legendary record store owner. It decodes your **Music DNA** through situational storytelling and curates personalized playlists with **Era Bridging** and **Anti-Genre** logic.

---

## ✨ Features

| Feature | Description |
|---|---|
| **Music DNA Profiling** | 2-step onboarding to decode your unique music personality |
| **Vibe-Now Playlists** | Send your mood anytime → get 5-10 curated songs |
| **Era Bridging** | Links 90s/classic legends with modern indie gems |
| **Anti-Genre Analysis** | Analyzes songs by sound textures, not genre labels |
| **YouTube Links** | Every recommendation comes with a YouTube search link |
| **Contextual Memory** | Remembers your conversation history for better recommendations |

## 🛠️ Tech Stack

- **Runtime**: Node.js + Express.js
- **Telegram**: Telegraf.js
- **AI Engine**: Google Generative AI (Gemini 1.5 Flash)
- **Database**: MongoDB (Mongoose)

---

## 🚀 Setup

### Prerequisites

- Node.js v18+
- MongoDB (local or cloud — e.g. [MongoDB Atlas](https://www.mongodb.com/atlas))
- A Telegram Bot Token (via [@BotFather](https://t.me/BotFather))
- A Google Gemini API Key (via [Google AI Studio](https://aistudio.google.com/apikey))

### Installation

```bash
# 1. Clone or navigate to the project
cd music-vibes

# 2. Install dependencies
npm install

# 3. Create your environment file
cp .env.example .env

# 4. Fill in your credentials in .env
#    TELEGRAM_TOKEN=your_bot_token
#    GEMINI_API_KEY=your_gemini_key
#    MONGO_URI=your_mongodb_uri
```

### Run

```bash
# Production
npm start

# Development (auto-restart on file changes)
npm run dev
```

---

## 🤖 Bot Commands

| Command | Description |
|---|---|
| `/start` | Start onboarding & decode your Music DNA |
| `/dna` | View your current Music DNA profile |
| `/reset` | Reset your profile & re-do onboarding |
| `/help` | Show available commands |

After onboarding, just type your mood:
- *"Lagi galau"*
- *"Butuh semangat"*
- *"Lagi di jalan"*
- *"Mau fokus kerja"*

The bot will curate a personalized playlist based on your mood + Music DNA! 🎧

---

## 📁 Project Structure

```
music-vibes/
├── index.js        # Express server entry point
├── database.js     # MongoDB connection & User schema
├── gemini.js       # Gemini AI integration & system prompt
├── bot.js          # Telegraf bot logic & commands
├── .env.example    # Environment variables template
├── package.json
└── README.md
```

---

## ⚠️ Error Handling

- **Gemini API limit**: Bot responds with a friendly retry message
- **MongoDB connection failure**: Server exits gracefully with error log
- **Telegram message too long**: Auto-splits messages at 4096 char limit
- **Safety filter triggers**: Bot politely asks user to try something else

---

## 📝 License

ISC
