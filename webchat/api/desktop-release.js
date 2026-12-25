import releases from '../server/desktop-release.cjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET.' });
  }
  const release = await releases.latestRelease();
  const download = new URL(req.url, 'https://studypilot.invalid').searchParams.get('download') === '1';
  if (download) {
    res.setHeader('Location', release?.download || releases.fallback);
    return res.status(302).end();
  }
  if (!release) return res.status(503).json({ error: 'The release service is temporarily unavailable.', fallback: releases.fallback });
  res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
  return res.status(200).json(release);
}
