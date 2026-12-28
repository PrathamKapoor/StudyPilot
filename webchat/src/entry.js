const info = document.getElementById('desktop-release');
if (info) fetch('/api/desktop-release', { signal: AbortSignal.timeout(6500) }).then(response => {
  if (!response.ok) throw Error();
  return response.json();
}).then(release => {
  info.textContent = 'Version ' + release.version + ' · ' + release.platform + ' · ' + (release.size / 1024 ** 2).toFixed(1) + ' MB';
  const notice = document.getElementById('desktop-inference-notice');
  if (notice && release.version !== '1.2.0') notice.hidden = true;
  if (release.checksum) {
    const link = document.getElementById('desktop-checksum');
    link.href = release.checksum;
    link.hidden = false;
  }
}).catch(() => { info.textContent = 'Windows x64 · Check GitHub releases for version and checksum details.'; });
