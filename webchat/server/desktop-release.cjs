'use strict';

const repository = 'PrathamKapoor/StudyPilot';
const releases = 'https://github.com/' + repository + '/releases';
const fallback = releases + '/latest';
const latestApi = 'https://api.github.com/repos/' + repository + '/releases/latest';
const stableAsset = 'StudyPilot-Desktop-Windows-x64.zip';
const versionPattern = /^(?:studypilot-)?v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/i;

function isNewer(candidate, installed) {
  const current = installed.split('.').map(Number);
  const latest = candidate.split('.').map(Number);
  const difference = latest.findIndex((part, index) => part !== current[index]);
  return difference >= 0 && latest[difference] > current[difference];
}

function selectWindowsRelease(release) {
  const tag = release?.tag_name;
  const version = typeof tag === 'string' && tag.match(versionPattern)?.slice(1).join('.');
  if (!version || release.draft !== false || release.prerelease !== false || !Array.isArray(release.assets)) return null;
  const base = releases + '/download/' + tag + '/';
  function find(name) {
    return release.assets.find(asset => asset?.name === name && asset.state === 'uploaded' &&
      asset.browser_download_url === base + name && Number.isSafeInteger(asset.size) && asset.size > 0);
  }
  const binary = find(stableAsset) || find('StudyPilot-Desktop-' + version + '-Windows-x64.zip');
  if (!binary) return null;
  const checksum = find(binary.name + '.sha256') || find('SHA256SUMS.txt');
  return { version, tag, platform: 'Windows x64', size: binary.size, download: binary.browser_download_url,
    release: releases + '/tag/' + tag, checksum: checksum?.browser_download_url || null,
    sha256: /^sha256:[a-f0-9]{64}$/i.test(binary.digest || '') ? binary.digest.slice(7).toLowerCase() : null };
}

function createReleaseResolver({ fetcher = fetch, now = Date.now } = {}) {
  let cached, expires = 0, pending;
  return function latest() {
    if (now() < expires) return Promise.resolve(cached);
    if (!pending) pending = (async () => {
      try {
        const response = await fetcher(latestApi, { redirect: 'error', signal: AbortSignal.timeout(5000),
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'StudyPilot-Desktop-Releases' } });
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          return null;
        }
        cached = selectWindowsRelease(await response.json());
        expires = now() + (cached ? 120000 : 15000);
        return cached;
      } catch { return null; }
    })().finally(() => { pending = null; });
    return pending;
  };
}

module.exports = { fallback, stableAsset, isNewer, selectWindowsRelease, latestRelease: createReleaseResolver(), createReleaseResolver };
