export function learnerSyncConfig(env) {
  const url = env.NEON_DATABASE_URL || env.STUDYPILOT_NEON_DATABASE_URL;
  const key = env.STUDYPILOT_QUOTA_SUBJECT_KEY;
  if (env.STUDYPILOT_LEARNER_SYNC !== '1' || !url || typeof key !== 'string' || key.length < 32) return null;

  try {
    const db = new URL(url);
    if (db.protocol !== 'postgresql:' || !db.hostname.endsWith('.neon.tech')) return null;
    if (env.VERCEL_ENV === 'production' || env.VERCEL_ENV === 'preview') {
      const identity = new URL(env.NEON_AUTH_URL || env.STUDYPILOT_NEON_NEON_AUTH_BASE_URL);
      // Neon Auth identifies the compute for the login branch. A pooled database URL
      // may append "-pooler" to the name of the same compute.
      const authCompute = identity.hostname.split('.')[0];
      const databaseCompute = db.hostname.split('.')[0].replace(/-pooler$/, '');
      if (identity.protocol !== 'https:' || !identity.hostname.endsWith('.neon.tech') ||
          !identity.hostname.includes('.neonauth.') || !authCompute.startsWith('ep-') ||
          authCompute !== databaseCompute) return null;
      if (env.VERCEL_ENV === 'preview') {
        const productionCompute = env.STUDYPILOT_PREVIEW_PRODUCTION_COMPUTE;
        if (!/^ep-[a-z0-9-]+$/.test(productionCompute || '') || authCompute === productionCompute) return null;
      }
    }
    return { url, key };
  } catch {
    return null;
  }
}
