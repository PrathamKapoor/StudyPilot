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
