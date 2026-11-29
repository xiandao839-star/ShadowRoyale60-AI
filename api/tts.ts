import type { IncomingMessage, ServerResponse } from 'http';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

export const config = {
  maxDuration: 15,
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const rawText = (urlObj.searchParams.get('text') || '').trim();

    if (!rawText) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Missing text parameter' }));
      return;
    }

    // Limit length for fast low-latency TikTok commentary
    const text = rawText.slice(0, 240);

    const tts = new MsEdgeTTS();
    await tts.setMetadata(
      'vi-VN-HoaiMyNeural',
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
    );

    const { audioStream } = tts.toStream(text, {
      rate: '+12%',
      pitch: '+4Hz',
    });

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    const audioBuffer = Buffer.concat(chunks);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(audioBuffer.length));
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.end(audioBuffer);
  } catch (err) {
    console.error('TTS error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'TTS synthesis failed' }));
  }
}
