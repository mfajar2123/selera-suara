# Selera Suara

Telegram bot yang baca selera musik lo dan kasih rekomendasi playlist personal.

---

## Flow

1. User ketik `/start`
2. Bot tanya 1 pertanyaan situasi musik (pilihan A/B)
3. User pilih preferensi: Indonesia / Barat / Asia / Campur
4. User kasih 1 "immortal song" — lagu yang gak bisa hidup tanpanya
5. Bot analisis dan kasih title selera unik (misal: "Si Penikmat Senja")
6. User chat mood kapan aja → bot kasih 4 lagu + cover album + link YouTube
7. Pilihan lanjutan: Tambahin Lagi / Mood Baru / Kurang Pas / Reset Profil

---

## Tech Stack

- Node.js + Express
- Telegraf.js (Telegram Bot API)
- MongoDB (Mongoose)
- iTunes Search API (cover album)

---

## Setup

### Prerequisites

- Node.js v18+
- MongoDB (lokal atau [MongoDB Atlas](https://www.mongodb.com/atlas))
- Telegram Bot Token (via [@BotFather](https://t.me/BotFather))
- Google Gemini API Key (via [Google AI Studio](https://aistudio.google.com/apikey))

### Install

```bash
cd selera-suara
npm install
cp .env.example .env
# Isi credentials di .env
```

### Run

```bash
# Production
npm start

# Development
npm run dev
```

---

## Commands

| Command | Fungsi |
|---|---|
| `/start` | Mulai onboarding |
| `/dna` | Lihat profil selera musik |
| `/reset` | Reset profil |
| `/help` | Daftar perintah |

Setelah onboarding, ketik mood aja: "Lagi galau", "Butuh semangat", "Suntuk di kosan"

---

## Project Structure

```
selera-suara/
├── index.js          # Entry point + Express server
├── bot.js            # Telegram bot logic
├── gemini.js         # AI integration + system prompt
├── itunes.js         # iTunes Search API (cover album)
├── database.js       # MongoDB connection + schema
├── Dockerfile        # Docker build config
├── .env.example      # Template environment variables
└── package.json
```

---

## Error Handling

- API limit: bot kasih pesan persona minta tunggu
- Koneksi gagal: retry otomatis sampai 3x
- Pesan terlalu panjang: auto-split di 4096 char
- Input non-teks (stiker/foto): bot kasih pengingat santai
- Cover gak ketemu di iTunes: fallback teks + link YouTube

---

## License

ISC
