import releases from '../server/desktop-release.cjs';

const publishedTag = 'studypilot-v1.2.0';
const releaseRoot = 'https://github.com/PrathamKapoor/StudyPilot/releases';
const publishedAsset = releaseRoot + '/download/' + publishedTag + '/' + releases.stableAsset;
const published = Object.freeze({
  version: '1.2.0',
  tag: publishedTag,
  platform: 'Windows x64',
  size: 175053086,
  download: publishedAsset,
  release: releaseRoot + '/tag/' + publishedTag,
  checksum: publishedAsset + '.sha256',
  sha256: 'df58ab08e7288046bde8949fb34e8907a23a2fc84d2d5b95b1e6987789447ad1',
});

export function createDesktopReleaseHandler(resolve = releases.latestRelease) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return res.status(405).json({ error: 'Use GET.' });
    }
    const upstream = await resolve();
    const release = upstream && !releases.isNewer(published.version, upstream.version) ? upstream : published;
    const download = new URL(req.url, 'https://studypilot.invalid').searchParams.get('download') === '1';
    if (download) {
      res.setHeader('Location', release.download);
      return res.status(302).end();
    }
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=60');
    return res.status(200).json(release);
  };
}

export default createDesktopReleaseHandler();
