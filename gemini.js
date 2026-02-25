const { GoogleGenerativeAI } = require('@google/generative-ai');

// ─── System Instruction ────────────────────────────────────────
const SYSTEM_INSTRUCTION = `Kamu adalah "The Sound Curator", pemilik toko rekaman legendaris dengan telinga emas.

GAYA BICARA:
- Bahasa tongkrongan anak musik: santai, asik, sedikit puitis
- Pakai "gue/lo", JANGAN "saya/anda"
- SINGKAT & PADAT — max 3-4 kalimat per respons kecuali kasih playlist
- Jangan basa-basi, langsung to the point
- JANGAN pakai emoji sama sekali. Biar natural kayak chat biasa.

KEAHLIAN:
1. Era Bridging — Nyambungin musik lintas era (Oasis -> Reality Club, Mr. Big -> .Feast)
2. Anti-Genre — Analisis suara berdasarkan tekstur, tapi jelasin pakai bahasa sehari-hari
3. The Playlist — Format tiap lagu HANYA:
   **Judul - Artis**
   (JANGAN tambahin link, deskripsi, atau apapun selain judul dan artis)

ATURAN:
- Jawab dalam Bahasa Indonesia gaya tongkrongan
- Format Markdown: bold judul lagu, italic istilah musik
- Jangan kasih playlist sebelum onboarding selesai
- Hangat & supportif, gak judgmental
- JANGAN PAKAI EMOJI`;

// ─── Initialize Gemini ─────────────────────────────────────────
let model = null;

function getModel() {
    if (!model) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            throw new Error('GEMINI_API_KEY is not set in .env');
        }
        const genAI = new GoogleGenerativeAI(apiKey);
        model = genAI.getGenerativeModel({
            model: 'gemini-2.5-flash',
            systemInstruction: SYSTEM_INSTRUCTION,
        });
    }
    return model;
}

// ─── Persona Error Messages ────────────────────────────────────
const ERROR_MESSAGES = {
    rateLimit:
        'Aduh bro, otak gue lagi panas nih. API limit kesentuh. Tunggu beberapa menit terus coba lagi ya!',
    networkFail:
        'Koneksi gue lagi putus-putus nih. Coba lagi bentar lagi ya!',
    safety:
        'Hmm, gue gak bisa jawab yang itu. Coba tanya yang lain ya!',
    apiKey:
        'API Key gue bermasalah nih. Minta admin cek GEMINI_API_KEY di .env!',
    generic:
        'Ada yang error di otak gue. Coba lagi ntar ya, sorry bro!',
};

/**
 * Chat with Gemini using conversation history.
 * Robust retry logic with persona-styled error messages.
 */
async function chat(userMessage, history = []) {
    const maxRetries = 3;
    const retryDelayMs = 3000;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const m = getModel();

            let recentHistory = history.slice(-20);

            // Gemini requires history to start with 'user' role
            while (recentHistory.length > 0 && recentHistory[0].role !== 'user') {
                recentHistory = recentHistory.slice(1);
            }

            // Ensure alternating roles (Gemini requirement)
            const cleanHistory = [];
            let lastRole = null;
            for (const msg of recentHistory) {
                if (msg.role === lastRole) continue; // skip duplicate roles
                const text = msg.parts?.[0]?.text;
                if (!text || typeof text !== 'string') continue; // skip empty
                cleanHistory.push({
                    role: msg.role,
                    parts: [{ text }],
                });
                lastRole = msg.role;
            }

            const chatSession = m.startChat({ history: cleanHistory });
            const result = await chatSession.sendMessage(userMessage);
            const text = result.response.text();

            if (!text || text.trim().length === 0) {
                return ERROR_MESSAGES.generic;
            }

            return text;
        } catch (error) {
            const errMsg = error.message || '';
            console.error(
                `Gemini Error (${attempt}/${maxRetries}): ${errMsg}`
            );

            // Retryable errors: network, 503, 500
            const isRetryable =
                errMsg.includes('fetch failed') ||
                errMsg.includes('503') ||
                errMsg.includes('500') ||
                errMsg.includes('ECONNRESET') ||
                errMsg.includes('ETIMEDOUT');

            if (attempt < maxRetries && isRetryable) {
                console.log(`   Retrying in ${retryDelayMs / 1000}s...`);
                await new Promise((r) => setTimeout(r, retryDelayMs));
                continue;
            }

            // Non-retryable or last attempt — return persona error
            if (errMsg.includes('429') || errMsg.includes('quota')) {
                return ERROR_MESSAGES.rateLimit;
            }
            if (errMsg.includes('safety') || errMsg.includes('SAFETY')) {
                return ERROR_MESSAGES.safety;
            }
            if (errMsg.includes('API_KEY') || errMsg.includes('api key')) {
                return ERROR_MESSAGES.apiKey;
            }
            if (isRetryable) {
                return ERROR_MESSAGES.networkFail;
            }
            return ERROR_MESSAGES.generic;
        }
    }

    return ERROR_MESSAGES.generic;
}

module.exports = { chat, SYSTEM_INSTRUCTION, ERROR_MESSAGES };
