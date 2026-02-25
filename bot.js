const { Telegraf, Markup } = require('telegraf');
const { User } = require('./database');
const { chat } = require('./gemini');
const { searchArtwork, parsePlaylist, youtubeLink } = require('./itunes');

const bot = new Telegraf(process.env.TELEGRAM_TOKEN);

// ─── Constants ─────────────────────────────────────────────────
const MAX_INPUT_LENGTH = 500;
const MAX_HISTORY_SIZE = 30;
const HISTORY_TRIM_TO = 20;

// ─── Helpers ───────────────────────────────────────────────────

async function getOrCreateUser(ctx) {
    const telegramId = String(ctx.from.id);
    const username = (
        ctx.from.username ||
        ctx.from.first_name ||
        'Unknown'
    ).slice(0, 200);

    let user = await User.findOne({ telegramId });
    if (!user) user = await User.create({ telegramId, username });
    return user;
}

/**
 * Sanitize user input: trim, limit length, remove null bytes.
 */
function sanitizeInput(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .replace(/\0/g, '')     // remove null bytes
        .trim()
        .slice(0, MAX_INPUT_LENGTH);
}

async function appendHistory(user, role, text) {
    if (!text || typeof text !== 'string') return;
    user.history.push({ role, parts: [{ text: text.slice(0, 2000) }] });
    if (user.history.length > MAX_HISTORY_SIZE) {
        user.history = user.history.slice(-HISTORY_TRIM_TO);
    }
    await user.save();
}

async function sendMsg(ctx, text) {
    if (!text || text.trim().length === 0) return;
    const max = 4096;
    if (text.length <= max) {
        try {
            return await ctx.replyWithMarkdown(text);
        } catch (mdErr) {
            // Fallback to plain text if Markdown parse fails
            return ctx.reply(text.replace(/[*_`\[\]()~>#+\-=|{}.!]/g, ''));
        }
    }
    const chunks = [];
    let rest = text;
    while (rest.length > 0) {
        if (rest.length <= max) { chunks.push(rest); break; }
        let i = rest.lastIndexOf('\n', max);
        if (i <= 0) i = max;
        chunks.push(rest.substring(0, i));
        rest = rest.substring(i);
    }
    for (const c of chunks) {
        try {
            await ctx.replyWithMarkdown(c);
        } catch {
            await ctx.reply(c.replace(/[*_`\[\]()~>#+\-=|{}.!]/g, ''));
        }
    }
}

/**
 * Send album art cards for each song via iTunes.
 * Silently handles failures — bot never crashes here.
 */
async function sendAlbumCards(ctx, playlistText) {
    const songs = parsePlaylist(playlistText);
    if (songs.length === 0) return;

    const notFound = [];

    for (const song of songs) {
        try {
            const track = await searchArtwork(song.query);
            const ytUrl = youtubeLink(song.title, song.artist);

            if (track && track.coverUrl) {
                const caption = [
                    `*${track.name}* — ${track.artist}`,
                    `_${track.album}_`,
                    ``,
                    `[Dengerin di YouTube](${ytUrl})`,
                ].join('\n');

                try {
                    await ctx.replyWithPhoto(track.coverUrl, {
                        caption,
                        parse_mode: 'Markdown',
                    });
                } catch (photoErr) {
                    // Photo send failed (e.g. Telegram can't fetch URL)
                    console.error('Photo send failed:', photoErr.message);
                    notFound.push(
                        `${song.title} - ${song.artist} — [YouTube](${ytUrl})`
                    );
                }
            } else {
                notFound.push(
                    `${song.title} - ${song.artist} — [YouTube](${ytUrl})`
                );
            }
        } catch (err) {
            console.error(`Album card error for "${song.query}":`, err.message);
            const ytUrl = youtubeLink(song.title, song.artist);
            notFound.push(
                `${song.title} - ${song.artist} — [YouTube](${ytUrl})`
            );
        }
    }

    if (notFound.length > 0) {
        const list = notFound.map((s) => `- ${s}`).join('\n');
        await sendMsg(ctx, `_Cover gak ketemu, tapi ini linknya:_\n${list}`);
    }
}

/**
 * Detect positive/satisfied responses.
 */
function isPositiveResponse(text) {
    const positives = [
        'cocok', 'oke', 'ok', 'sip', 'mantap', 'keren', 'bagus', 'nice',
        'perfect', 'pas', 'cukup', 'udah', 'sudah', 'puas', 'thanks',
        'makasih', 'terima kasih', 'thx', 'nuhun', 'good', 'great',
        'iya', 'yoi', 'yep', 'yes', 'ya udah', 'gas', 'lanjut',
    ];
    const lower = text.toLowerCase().trim();
    return positives.some((p) => lower.includes(p));
}

/**
 * Get onboarding reminder message based on current step.
 */
function onboardingReminder(step) {
    const reminders = {
        1: 'Lo belum jawab pertanyaan gue. Bales dulu ya biar bisa lanjut!',
        2: 'Pilih dulu preferensi musik lo pake tombol di bawah ya.',
        3: 'Sebutin satu lagu immortal lo dulu biar gue bisa baca selera lo.',
    };
    return reminders[step] || 'Ketik /start buat mulai!';
}

// ─── Non-text Message Handler (stickers, photos, etc.) ─────────
bot.on(['sticker', 'photo', 'video', 'voice', 'video_note', 'document', 'animation', 'audio', 'contact', 'location'], async (ctx) => {
    try {
        const user = await getOrCreateUser(ctx);

        if (user.onboardingStep >= 1 && user.onboardingStep <= 3) {
            await ctx.reply(onboardingReminder(user.onboardingStep));
        } else if (user.onboardingStep === 4) {
            await ctx.reply(
                'Gue cuma bisa baca teks. Ketik mood lo aja, nanti gue buatin playlist.'
            );
        } else {
            await ctx.reply('Ketik /start buat mulai!');
        }
    } catch (err) {
        console.error('Non-text handler error:', err.message);
    }
});

// ─── /start Command ────────────────────────────────────────────
bot.start(async (ctx) => {
    try {
        const user = await getOrCreateUser(ctx);

        // Clean reset
        user.resetProfile();
        user.onboardingStep = 1;
        await user.save();

        await sendMsg(
            ctx,
            `*Yo! Gue The Sound Curator.*\nPenjaga toko rekaman legendaris.\n\nGue mau baca selera musik lo — cuma 3 pertanyaan cepet.`
        );

        const prompt = `Ajukan 1 pertanyaan skenario singkat buat kenalan sama selera musik user. 
Gunakan bahasa santai/tongkrongan. JANGAN pakai emoji.

Ketentuan Opsi:
- JANGAN pakai istilah teknis (seperti reverb, riff, atau mid-tempo).
- Pakai bahasa suasana/perasaan (contoh: "suara yang adem", "musik yang bikin semangat", "lagu yang bikin galau").

Format: "Bayangin lo lagi [situasi]. Lo lebih milih dengerin yang [Opsi A] atau [Opsi B]?"
MAX 2 kalimat. Langsung tanya, gak usah basa-basi. TANPA emoji.`;

        const ai = await chat(prompt, []);
        await appendHistory(user, 'model', ai);
        await sendMsg(ctx, ai);
    } catch (err) {
        console.error('/start error:', err.message);
        await ctx.reply('Error nih. Coba /start lagi ya!');
    }
});

// ─── /dna Command ──────────────────────────────────────────────
bot.command('dna', async (ctx) => {
    try {
        const user = await getOrCreateUser(ctx);
        if (!user.musicDNA) {
            return ctx.reply('Belum ada profil selera. Ketik /start dulu!');
        }
        await sendMsg(ctx, `*Selera Musik lo:*\n\n${user.musicDNA}`);
    } catch (err) {
        console.error('/dna error:', err.message);
        await ctx.reply('Gagal ambil data. Coba lagi!');
    }
});

// ─── /reset Command ────────────────────────────────────────────
bot.command('reset', async (ctx) => {
    try {
        const user = await getOrCreateUser(ctx);
        user.resetProfile();
        await user.save();
        await sendMsg(ctx, '*Reset done!* Ketik /start buat mulai lagi.');
    } catch (err) {
        console.error('/reset error:', err.message);
        await ctx.reply('Gagal reset. Coba lagi!');
    }
});

// ─── /help Command ─────────────────────────────────────────────
bot.command('help', async (ctx) => {
    await sendMsg(
        ctx,
        `*Commands:*\n/start — Kenalan selera musik\n/dna — Lihat profil selera lo\n/reset — Mulai ulang\n/help — List perintah\n\nAbis onboarding, chat mood lo aja:\n_"Lagi galau"_, _"Butuh semangat"_`
    );
});

// ─── Text Message Handler (Onboarding + Vibe-Now) ──────────────
bot.on('text', async (ctx) => {
    try {
        const user = await getOrCreateUser(ctx);
        const rawMsg = ctx.message.text;

        // Ignore commands (handled by bot.command)
        if (rawMsg.startsWith('/')) return;

        // Sanitize input
        const msg = sanitizeInput(rawMsg);

        // Empty message guard
        if (msg.length === 0) {
            await ctx.reply('Pesan kosong nih. Coba ketik sesuatu ya!');
            return;
        }

        // Append sanitized input to history
        await appendHistory(user, 'user', msg);

        // ── Step 1: Vibe Question → ask preference ──
        if (user.onboardingStep === 1) {
            const ai = await chat(
                `User jawab: "${msg}". Respon MAX 1 kalimat aja, santai. TANPA emoji.`,
                user.history
            );
            await appendHistory(user, 'model', ai);
            await sendMsg(ctx, ai);

            user.onboardingStep = 2;
            await user.save();

            await ctx.replyWithMarkdown(
                `*Lo lebih suka dengerin lagu apa?*`,
                Markup.keyboard([
                    ['Indonesia', 'Barat'],
                    ['Asia (JPop/KPop)', 'Campur Semua'],
                ])
                    .oneTime()
                    .resize()
            );
            return;
        }

        // ── Step 2: Music Preference → ask immortal song ──
        if (user.onboardingStep === 2) {
            const prefMap = {
                'Indonesia': 'Indonesia',
                'Barat': 'Barat',
                'Asia (JPop/KPop)': 'Asia',
                'Campur Semua': 'Campur',
            };
            user.preference = prefMap[msg] || msg.slice(0, 50);
            user.onboardingStep = 3;
            await user.save();

            await ctx.replyWithMarkdown(
                `Noted, *${user.preference}*.\n\nLast one — sebutin *1 lagu yang lo gak bisa hidup tanpanya.*\nThe immortal song lo apa?`,
                Markup.removeKeyboard()
            );
            return;
        }

        // ── Step 3: Immortal Song → decode selera ──
        if (user.onboardingStep === 3) {
            const prompt = `User preference musik: ${user.preference}
Immortal song mereka: "${msg}"

Berdasarkan jawaban sebelumnya + preference + lagu ini:
1. Analisis selera musik mereka pakai bahasa SEHARI-HARI. JANGAN pakai istilah teknis musik (DILARANG: reverb, croon, synth pad, drum machine, strum, riff, chord progression, crisp, jangly, dsb). Pakai bahasa perasaan & suasana (contoh: "suara yang adem", "nada yang bikin hati tenang", "beat yang bikin badan gerak sendiri").
2. Kasih TITLE unik (contoh: "The Midnight Groovist", "The Analog Dreamer", "Si Penikmat Senja")
3. Jelaskan 1-2 kalimat kenapa title itu cocok, pakai bahasa Indonesia santai

SEMUA dalam Bahasa Indonesia. FORMAT SINGKAT. Max 5-6 baris. JANGAN kasih playlist. TANPA emoji. TANPA istilah teknis musik.`;

            const ai = await chat(prompt, user.history);
            await appendHistory(user, 'model', ai);

            user.musicDNA = ai;
            user.onboardingStep = 4;
            await user.save();

            await sendMsg(ctx, ai);
            await sendMsg(
                ctx,
                `*Selera lo udah ke-read!*\n\nSekarang chat mood lo kapan aja — gue buatin playlist.\nContoh: _"Lagi galau"_, _"Butuh semangat"_, _"Suntuk di kosan"_`
            );
            return;
        }

        // ── Step 4 (Done): Vibe-Now Playlist ──
        if (user.onboardingStep === 4) {
            const buttonActions = {
                'Tambahin Lagi': 'more',
                'Mood Baru': 'newmood',
                'Kurang Pas': 'refine',
                'Reset Profil': 'reset',
            };

            const action = buttonActions[msg];

            // Positive response — user is satisfied
            if (!action && isPositiveResponse(msg)) {
                const ai = await chat(
                    `User bilang "${msg}" dan puas dengan playlist. Respon singkat 1 kalimat, hangat, casual. Bilang kapan aja bisa chat mood baru. TANPA emoji. JANGAN kasih playlist.`,
                    user.history
                );
                await appendHistory(user, 'model', ai);
                await sendMsg(ctx, ai);
                return;
            }

            if (action === 'more') {
                const prompt = `User minta TAMBAHAN rekomendasi dari playlist sebelumnya.
Preference: ${user.preference}
Selera: ${user.musicDNA}

Kasih 5-6 lagu BARU yang belum disebut sebelumnya. Masih sesuai mood yang sama.
${user.preference === 'Indonesia' ? 'Mayoritas lagu Indonesia.' : ''}
${user.preference === 'Asia' ? 'Campur lagu Asia (JPop/KPop/Indo).' : ''}
${user.preference === 'Barat' ? 'Mayoritas lagu Barat/English.' : ''}

Format HANYA:
**Judul - Artis**

JANGAN tambahin link, deskripsi, atau apapun lain. Buka dengan 1 kalimat singkat. TANPA emoji.`;

                const ai = await chat(prompt, user.history);
                await appendHistory(user, 'model', ai);
                await sendMsg(ctx, ai);
                await sendAlbumCards(ctx, ai);
                await showPlaylistOptions(ctx);
                return;
            }

            if (action === 'newmood') {
                await ctx.replyWithMarkdown(
                    `Oke! *Sekarang mood lo apa?*\nKetik aja bebas.`,
                    Markup.removeKeyboard()
                );
                return;
            }

            if (action === 'refine') {
                await ctx.replyWithMarkdown(
                    `Gue dengerin. *Kurang pas gimana?*\nCeritain aja, misal:\n_"Kurang nge-beat"_, _"Terlalu slow"_, _"Mau yang lebih indie"_`,
                    Markup.removeKeyboard()
                );
                return;
            }

            if (action === 'reset') {
                user.resetProfile();
                await user.save();
                await ctx.replyWithMarkdown(
                    '*Profil di-reset!* Ketik /start buat mulai lagi.',
                    Markup.removeKeyboard()
                );
                return;
            }

            // Regular mood/chat → give 4-song playlist
            const prompt = `User chat: "${msg}"
Preference: ${user.preference}
Selera: ${user.musicDNA}

Buatkan playlist HANYA 4 lagu sesuai mood + selera + preference mereka.
Campur era (Era Bridging).
${user.preference === 'Indonesia' ? 'Mayoritas lagu Indonesia.' : ''}
${user.preference === 'Asia' ? 'Campur lagu Asia (JPop/KPop/Indo).' : ''}
${user.preference === 'Barat' ? 'Mayoritas lagu Barat/English.' : ''}

Format HANYA:
**Judul - Artis**

JANGAN tambahin link, deskripsi, atau apapun lain. Kasih judul playlist catchy. MAX 4 lagu. TANPA emoji.`;

            const ai = await chat(prompt, user.history);
            await appendHistory(user, 'model', ai);
            await sendMsg(ctx, ai);
            await sendAlbumCards(ctx, ai);
            await showPlaylistOptions(ctx);
            return;
        }

        // ── Step 0: Not started ──
        await ctx.reply('Ketik /start buat mulai!');
    } catch (err) {
        console.error('Handler error:', err.message);
        try {
            await ctx.reply('Ada error. Coba lagi ya!');
        } catch {
            // If even error reply fails, just log it
            console.error('Failed to send error reply');
        }
    }
});

// ─── Post-Playlist Options Keyboard ────────────────────────────
async function showPlaylistOptions(ctx) {
    await ctx.replyWithMarkdown(
        `Gimana, cocok gak?`,
        Markup.keyboard([
            ['Tambahin Lagi', 'Mood Baru'],
            ['Kurang Pas', 'Reset Profil'],
        ])
            .oneTime()
            .resize()
    );
}

// ─── Global Error Handler ──────────────────────────────────────
bot.catch((err, ctx) => {
    console.error('Bot global error:', err.message);
    try {
        ctx?.reply('Ada gangguan teknis. Coba lagi ya!');
    } catch {
        // nothing we can do
    }
});

module.exports = { bot };
