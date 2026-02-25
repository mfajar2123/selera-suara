/**
 * iTunes Search API integration for album artwork.
 * Free, no auth required.
 */

const ITUNES_TIMEOUT_MS = 8000;

/**
 * Search for a track on iTunes and return high-res artwork.
 * @param {string} query - e.g. "Judul Artis"
 * @returns {{ name, artist, album, coverUrl } | null}
 */
async function searchArtwork(query) {
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
        return null;
    }

    try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query.trim())}&entity=song&limit=1`;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), ITUNES_TIMEOUT_MS);

        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (!res.ok) {
            console.error('iTunes search failed:', res.status);
            return null;
        }

        const data = await res.json();
        const track = data.results?.[0];
        if (!track) return null;

        // Upgrade artwork to 600x600
        const coverUrl = track.artworkUrl100
            ? track.artworkUrl100.replace('/100x100bb.jpg', '/600x600bb.jpg')
            : null;

        return {
            name: track.trackName || 'Unknown',
            artist: track.artistName || 'Unknown',
            album: track.collectionName || '',
            coverUrl,
        };
    } catch (err) {
        if (err.name === 'AbortError') {
            console.error('iTunes search timed out for:', query);
        } else {
            console.error('iTunes search error:', err.message);
        }
        return null;
    }
}

/**
 * Parse Gemini playlist text and extract song entries.
 * Looks for lines with **Title - Artist** pattern.
 * @param {string} text
 * @returns {Array<{ title: string, artist: string, query: string }>}
 */
function parsePlaylist(text) {
    if (!text || typeof text !== 'string') return [];

    const songs = [];
    const regex = /\*\*(.+?)\s*[-–—]\s*(.+?)\*\*/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
        const title = match[1].trim();
        const artist = match[2].trim();
        if (title && artist) {
            songs.push({ title, artist, query: `${title} ${artist}` });
        }
    }
    return songs;
}

/**
 * Build a YouTube search URL for a song.
 */
function youtubeLink(title, artist) {
    const q = `${artist} ${title}`.trim().replace(/\s+/g, '+');
    return `https://www.youtube.com/results?search_query=${q}`;
}

module.exports = { searchArtwork, parsePlaylist, youtubeLink };
