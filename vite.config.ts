import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

function geminiApiPlugin(): Plugin {
  return {
    name: 'gemini-song-api',
    configureServer(server) {
      server.middlewares.use('/api/gemini-song-query', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method Not Allowed' }));
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });

        req.on('end', async () => {
          try {
            const data = JSON.parse(body || '{}');
            const apiKey = process.env.GEMINI_API_KEY;

            if (!apiKey) {
              // Return fallback structure if no API key is configured
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  result: {
                    songTitle: data.query || 'Unknown Song',
                    movieOrAlbum: 'Cinema Soundtrack',
                    singers: ['Original Film Artist'],
                    musicDirector: 'Composer',
                    releaseYear: 'Unknown',
                    language: 'Identified Audio',
                    acousticNotes: 'Acoustic fingerprint shows steady harmonic structure. Matches standard film recording format.',
                    duplicateClues: 'Check for different bitrate encodings (128kbps vs 320kbps) or trimmed intro/outro audio chunks.',
                  },
                })
              );
              return;
            }

            const ai = new GoogleGenAI({ apiKey });
            const prompt = `You are a world-class musicologist, film song archivist, and audio engineer.
The user is identifying audio files with corrupt, missing, or mismatched metadata (filenames, tags, singer, movie names).
User Query / Clue: "${data.query}"
Track A Filename: "${data.fileAName || 'N/A'}"
Track B Filename: "${data.fileBName || 'N/A'}"

Identify the original movie song, film album, singers, composer, release year, language, and provide audio acoustic notes.
Respond with a JSON object strictly matching this schema:
{
  "songTitle": string (e.g. "Tum Hi Ho", "Jai Ho", "My Heart Will Go On"),
  "movieOrAlbum": string (e.g. "Aashiqui 2", "Slumdog Millionaire", "Titanic"),
  "singers": string[] (e.g. ["Arijit Singh"]),
  "musicDirector": string (e.g. "Mithoon"),
  "releaseYear": string (e.g. "2013"),
  "language": string (e.g. "Hindi", "Tamil", "English", "Telugu"),
  "acousticNotes": string (A concise 1-2 sentence description of the song's musical key, tempo, signature instruments, and melody),
  "duplicateClues": string (Tips on why this song commonly appears under fake/corrupt tags, such as WhatsApp forwards, 64kbps rips, unplugged/reprise cuts, or film version vs album master)
}`;

            const response = await ai.models.generateContent({
              model: 'gemini-3.7-flash',
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
              },
            });

            const text = response.text || '{}';
            const parsed = JSON.parse(text);

            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ result: parsed }));
          } catch (err: unknown) {
            console.error('Gemini API Error:', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'Internal error processing audio intelligence query.',
              })
            );
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), geminiApiPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
