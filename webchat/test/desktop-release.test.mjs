import test from 'node:test';
import assert from 'node:assert/strict';
import releases from '../server/desktop-release.cjs';

const tag = 'studypilot-v1.1.0';
const root = 'https://github.com/PrathamKapoor/StudyPilot/releases/download/' + tag + '/';
const oldAsset = 'StudyPilot-Desktop-1.1.0-Windows-x64.zip';
const asset = (name, prefix = root) => ({ name, state: 'uploaded', size: 50, browser_download_url: prefix + name });
const release = assets => ({ tag_name: tag, draft: false, prerelease: false, assets });

test('chooses stable official Windows x64 ZIP and matching checksum', () => {
  const old = releases.selectWindowsRelease(release([
    asset(oldAsset + '.sha256'), asset('source.zip'), asset('StudyPilot-Desktop-Linux-x64.zip'), asset(oldAsset),
  ]));
  assert.equal(old.download, root + oldAsset);
  assert.equal(old.checksum, root + oldAsset + '.sha256');
  assert.equal(releases.selectWindowsRelease(release([asset(oldAsset), asset(releases.stableAsset)])).download, root + releases.stableAsset);
  assert.equal(releases.selectWindowsRelease(release([asset(oldAsset + '.sha256'), asset(oldAsset, 'https://example.com/')])), null);
  assert.equal(releases.selectWindowsRelease({ ...release([asset(oldAsset)]), prerelease: true }), null);
  assert.equal(releases.selectWindowsRelease({ ...release([asset(oldAsset)]), draft: true }), null);
  assert(releases.isNewer('1.10.0', '1.9.9'));
  assert(!releases.isNewer('1.1.0', '1.2.0'));
});

test('coalesces concurrent checks and refetches expired values', async () => {
  let time = 0, calls = 0;
  const latest = releases.createReleaseResolver({ now: () => time, fetcher: async url => {
    assert.match(url, /^https:\/\/api\.github\.com\/repos\/PrathamKapoor\/StudyPilot\/releases\/latest$/);
    calls++;
    return Response.json(release([asset(oldAsset)]));
  } });
  await Promise.all([latest(), latest()]);
  await latest();
  assert.equal(calls, 1);
  time = 120001;
  await latest();
  assert.equal(calls, 2);
});

test('serves the verified release through latest-release outages and stale upstream metadata', async () => {
  const {createDesktopReleaseHandler} = await import('../api/desktop-release.js');
  const old = releases.selectWindowsRelease(release([asset(oldAsset)]));
  for (const response of [null, old]) {
    let code, payload;
    const handler = createDesktopReleaseHandler(async () => response);
    const headers = new Map();
    const res = {
      setHeader: (key, value) => headers.set(key, value),
      status: value => (code = value, res),
      json: value => (payload = value, res),
      end: () => res,
    };
    await handler({method:'GET', url:'/api/desktop-release'}, res);
    assert.equal(code, 200);
    assert.equal(payload.version, '1.2.0');
    assert.equal(payload.sha256, 'df58ab08e7288046bde8949fb34e8907a23a2fc84d2d5b95b1e6987789447ad1');
    await handler({method:'GET', url:'/api/desktop-release?download=1'}, res);
    assert.equal(code, 302);
    assert.equal(headers.get('Location'), payload.download);
  }
});
