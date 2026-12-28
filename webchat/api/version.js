import { learnerSyncConfig } from '../server/learner-sync-config.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET.' });
  }
  const sha = process.env.STUDYPILOT_BUILD_SHA || process.env.VERCEL_GIT_COMMIT_SHA || '';
  return res.status(200).json({
    product: 'StudyPilot',
    version: '1.2.1',
    sha: sha || null,
    environment: process.env.VERCEL_ENV || 'development',
    branch: process.env.VERCEL_GIT_COMMIT_REF || null,
    features: {
      auth: Boolean(process.env.NEON_AUTH_URL || process.env.STUDYPILOT_NEON_NEON_AUTH_BASE_URL),
      learnerSync: Boolean(learnerSyncConfig(process.env)),
      desktopRelease: true,
      semanticWorker: true,
      adaptiveScheduling: true,
      localFirstPrivacy: true,
    },
  });
}
