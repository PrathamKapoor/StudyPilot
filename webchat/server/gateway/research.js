import { createHash } from 'node:crypto';
import { parseDocument } from 'htmlparser2';
import { fetchPublic, validateUrl } from '../../api/syllabus.js';
import { GatewayError, publicText } from './providers.js';
import { interpretStudyRequest } from '../../src/study-intent.js';

const catalog = [
  { terms: /\b(red[-– ]black|rb trees?|balanced search trees?)\b/i, publisher: 'Princeton University',
    url: 'https://algs4.cs.princeton.edu/33balanced/', title: 'Algorithms · Balanced Search Trees',
    usage: 'Linked university course material. Consult publisher terms before reuse.' },
  { terms: /\b(tcp|congestion control|congestion windows?|slow start|network congestion)\b/i, publisher: 'RFC Editor',
    url: 'https://www.rfc-editor.org/rfc/rfc5681.html', title: 'RFC 5681 · TCP Congestion Control',
    usage: 'Linked Internet standard. Consult the document’s copyright and reuse terms.' },
  { terms: /\b(modular arithmetic|integer remainders?|congruences?|modulus)\b/i, publisher: 'Gordon College',
    url: 'https://math-cs.gordon.edu/ntic/ntic2020/section-define-congruences.html', title: 'Number Theory · Toward Congruences',
    usage: 'Linked open textbook. Consult the edition license.' },
  { terms: /\b(unit economics|contribution margins?|break[- ]even|cost.volume.profit|variable costs?)\b/i, publisher: 'OpenStax',
    passage: /\b(?:sales revenue|fixed costs?|variable costs?|contribution margins?)\b/i,
    url: 'https://openstax.org/books/principles-managerial-accounting/pages/3-summary', title: 'Managerial Accounting · Cost-Volume-Profit Analysis',
    usage: 'Linked open textbook. Consult the edition license.' },
  { terms: /\b(primary sources?|secondary sources?|historiograph\w*|historical (?:argument|evidence|interpretation)|source provenance)\b/i, publisher: 'OpenStax',
    url: 'https://openstax.org/books/world-history-volume-1/pages/1-2-primary-sources', title: 'World History · Primary Sources',
    usage: 'Linked open textbook. Consult the edition license.' },
  { terms: /\b(thermal (?:conduction|conductivity|resistance|insulation)|convection|heat (?:transfer|exchanger|conduction|flux))\b/i, publisher: 'OpenStax',
    url: 'https://openstax.org/books/university-physics-volume-2/pages/1-6-mechanisms-of-heat-transfer', title: 'University Physics · Mechanisms of Heat Transfer',
    usage: 'Linked open textbook. Consult the edition license.' },
  { terms: /\b(avl|rotation|trees?|data structures)\b/i, publisher: 'MIT OpenCourseWare',
    url: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/a2c80596cf4a2b5fbc854afdd2f23dcb_MIT6_006S20_lec7.pdf',
    title: 'Introduction to Algorithms · Lecture 7: AVL Trees', usage: 'Linked course notes. Consult the publisher’s license.' },
  { terms: /\b(avl|rotations?|binary search trees?)\b/i, publisher: 'Cornell University',
    url: 'https://www.cs.cornell.edu/courses/cs2112/2014fa/lectures/lec_avl/',
    title: 'CS 2112 · AVL Trees', usage: 'Linked university lecture. Consult the publisher for reuse terms.' },
  { terms: /\b(avl|rotation|trees?|data structures)\b/i, publisher: 'NPTEL / IIT Delhi',
    url: 'https://nptel.ac.in/courses/106102064', usage: 'Linked lecture index. Publisher lists CC BY-NC-SA.' },
  { terms: /\b(heat|thermodynamics|energy|first law|internal energy)\b/i, publisher: 'OpenStax',
    url: 'https://openstax.org/books/university-physics-volume-2/pages/3-3-first-law-of-thermodynamics', usage: 'Linked open textbook. Consult the edition license.' },
  { terms: /\b(statistics|probability|conditional|events?)\b/i, publisher: 'OpenStax',
    url: 'https://openstax.org/books/introductory-statistics-2e/pages/3-introduction', usage: 'Linked open textbook. Consult the edition license.' },
  { terms: /\b(python|loop|functions?|iteration|programming)\b/i, publisher: 'Python Software Foundation',
    url: 'https://docs.python.org/3/tutorial/controlflow.html', usage: 'Linked official documentation. Python documentation license applies.' },
];
const hostAllowlist = /(?:^|\.)(?:nptel\.ac\.in|swayam\.gov\.in|openstax\.org|python\.org|developer\.mozilla\.org|nodejs\.org|w3\.org|rfc-editor\.org|oceanservice\.noaa\.gov)$/i;
const academic = /(?:\.edu|\.ac\.uk|\.ac\.in|\.edu\.au|\.edu\.sg)$/i;
const ignored = new Set(['script', 'style', 'noscript', 'template', 'footer', 'nav', 'header', 'svg', 'iframe', 'head']);
const blocks = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'dt', 'dd', 'li', 'tr', 'pre']);
const physicalSections = new Set(['h1', 'h2', 'h3', 'h4']);
const normalize = value => value.replace(/\s+/g, ' ').trim();
const clipped = (text, maximum) => normalize(text).slice(0, maximum).trim();

export function educationalUrl(value) {
  let url;
  try { url = validateUrl(value); }
  catch { throw new GatewayError('source_not_allowed', 'Use a direct public HTTPS educational URL.', { status: 400 }); }
  if (!(hostAllowlist.test(url.hostname) || academic.test(url.hostname)) || url.search) {
    throw new GatewayError('source_not_allowed', 'Use a stable educational or official documentation URL without query parameters.', { status: 400 });
  }
  return url;
}

function flatten(node, depth = 0) {
  if (depth > 60) return '';
  if (node.type === 'text') return node.data;
  if (ignored.has(node.name) || node.type === 'comment') return '';
  return (node.children || []).map(child => flatten(child, depth + 1)).join(' ');
}
export function extractHtml(html) {
  const doc = parseDocument(html, { decodeEntities: true });
  let title = '', section = 'Article', rows = [];
  function visit(node, depth = 0) {
    if (depth > 80 || rows.length >= 900) return;
    if (node.name === 'title') { title ||= clipped(flatten(node), 180); return; }
    if (node.name === 'head') { for (const child of node.children) if (child.name === 'title') visit(child, depth + 1); return; }
    if (ignored.has(node.name)) return;
    if (blocks.has(node.name)) {
      const value = clipped(flatten(node), 1800);
      if (physicalSections.has(node.name)) { section = value.slice(0, 180) || section; title ||= section; }
      if (value.length >= 35) rows.push({ locator: section, text: value });
      return;
    }
    for (const child of node.children || []) visit(child, depth + 1);
  }
  visit(doc);
  return { title, rows };
}

async function extractPdf(base64, signal) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(Buffer.from(base64, 'base64')), isEvalSupported: false,
    useSystemFonts: false, disableFontFace: true, maxImageSize: 0, stopAtErrors: true });
  function abort() { task.destroy().catch(() => {}); }
  signal.addEventListener('abort', abort, { once: true });
  try {
    const document = await task.promise, rows = [];
    for (let number = 1; number <= Math.min(5, document.numPages); number++) {
      signal.throwIfAborted();
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const text = normalize(content.items.map(item => item.str || '').join(' '));
      for (let index = 0; index < Math.min(text.length, 14000); index += 1100) {
        rows.push({ locator: 'Page ' + number, text: text.slice(index, index + 1100) });
      }
    }
    return { title: '', rows };
  } finally {
    signal.removeEventListener('abort', abort);
    await task.destroy().catch(() => {});
  }
}
const stopWords = new Set(['the','and','how','what','does','with','from','can','about','please','introductory','introduction',
 'should','explain','study','learn','compare','example','examples','understand']);
const tokensOf = input => (input.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[])
  .filter(token=>!stopWords.has(token))
  .map(token=>token.length>4&&token.endsWith('s')&&!/(?:ss|us|is)$/.test(token)?token.slice(0,-1):token);

function relevant(rows, query, passage) {
  const queryTokens = [...new Set(tokensOf(query))].slice(0,18);
  const scored = rows.flatMap(({ locator, text }) => {
    const heading = tokensOf(locator).filter(word => queryTokens.includes(word)).length;
    const excerpts = [];
    // Select one complete-word window per paragraph. Overlaps retain terms that
    // would otherwise straddle the boundary without duplicating a citation.
    for (let offset = 0; offset < text.length; offset += 800) {
      let excerpt = text.slice(offset, offset + 1000);
      if (offset && text[offset - 1] !== ' ' && text[offset] !== ' ') excerpt = excerpt.replace(/^\S+\s+/, '');
      if (offset + 1000 < text.length && text[offset + 1000] !== ' ') excerpt = excerpt.replace(/\s+\S+$/, '');
      excerpt = excerpt.trim();
      const words = new Set(tokensOf(excerpt));
      const direct = queryTokens.filter(word => words.has(word)).length;
      if ((direct || heading >= 2 && passage?.test(excerpt)) && publicText(excerpt,1000)) {
        excerpts.push({ locator, text: excerpt, score: direct*3+heading+Number(excerpt.length>=150) });
      }
      if (offset + 1000 >= text.length) break;
    }
    return excerpts.sort(compareEvidence).slice(0,1);
  });
  return scored.sort(compareEvidence).slice(0,2);
}

function compareEvidence(a,b) {
  return b.score-a.score||b.text.length-a.text.length;
}

const discoveryCache = new Map();

export async function discoverEducational(topic, signal, fetcher = fetch) {
  const key = [...new Set(tokensOf(topic))].slice(0, 12).join(' ');
  if (!key) return [];
  const cached = discoveryCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.links;
  const endpoint = new URL('https://en.wikipedia.org/w/api.php');
  endpoint.search = new URLSearchParams({ action: 'query', generator: 'search', gsrnamespace: '0',
    gsrsearch: key, gsrlimit: '3', prop: 'extlinks', elprotocol: 'https', ellimit: '25', format: 'json', formatversion: '2' });
  const response = await fetcher(endpoint, {
    headers: { 'User-Agent': 'StudyPilot-Educational-Discovery/1.0 (https://github.com/PrathamKapoor/StudyPilot)' },
    redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
  });
  if (!response.ok || !response.body) return [];
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf8', { fatal: true });
  let text = '', bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 120000) return [];
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { void reader.cancel().catch(() => {}); }
  const body = JSON.parse(text);
  const links = new Set();
  for (const page of Array.isArray(body.query?.pages) ? body.query.pages.slice(0, 3) : []) {
    for (const result of Array.isArray(page.extlinks) ? page.extlinks.slice(0, 25) : []) {
      try {
        const url = educationalUrl(result.url);
        url.hash = '';
        links.add(url.href);
      } catch { /* An index entry is not a trusted source. */ }
    }
  }
  const selected = [...links].slice(0, 3);
  if (selected.length) {
    if (discoveryCache.size >= 80) discoveryCache.delete(discoveryCache.keys().next().value);
    discoveryCache.set(key, { links: selected, expires: Date.now() + 180000 });
  }
  return selected;
}

export async function research(topic, supplied, { signal, fetcher = fetchPublic, discover = fetcher === fetchPublic ? discoverEducational : null } = {}) {
  const intent = interpretStudyRequest(topic);
  const query = intent.type === 'create_course' && intent.topic ? intent.topic : topic;
  const selected = supplied?.length ? supplied.map(value => {
    const url = educationalUrl(value).href;
    return catalog.find(item => item.url === url) || { url };
  })
    : catalog.filter(item => item.terms.test(query)).slice(0, 3);
  const unique = [...new Map(selected.map(item => [item.url, item])).values()].slice(0, 3);
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
  async function readSource(item, activeSignal = timeout) {
    const url = educationalUrl(item.url);
    try {
      const response = await fetcher(url, { signal: activeSignal });
      let identified;
      if (response.kind === 'html') identified = extractHtml(response.text);
      else if (response.kind === 'pdf') identified = await extractPdf(response.base64, activeSignal);
      else if (response.kind === 'text') identified = { title: '', rows: response.text.split(/\r?\n\s*\n/).slice(0, 500)
        .map((text, index) => ({ locator: 'Paragraph ' + (index + 1), text: clipped(text, 1800) })) };
      else throw Error('Unsupported format.');
      const passage = item.terms?.test(query) ? item.passage : undefined;
      const selected = relevant(identified.rows, query, passage);
      if (!selected.length) throw Error('No relevant passage.');
      return selected.map(row => ({
        id: 's-' + createHash('sha256').update(url.href + '\n' + row.locator + '\n' + row.text).digest('hex').slice(0, 14),
        publisher: item.publisher || url.hostname, title: item.title || identified.title || url.hostname,
        url: url.href, locator: row.locator, excerpt: row.text, accessedAt: new Date().toISOString(),
        type: response.kind, usage: item.usage || 'Public educational resource. Consult publisher terms before reusing.',
        availability: 'retrieved',
      }));
    } catch { return { url: url.href, reason: 'source_unverified' }; }
  }
  const initial = !supplied?.length && discover ? AbortSignal.any([timeout, AbortSignal.timeout(6500)]) : timeout;
  const results = await Promise.all(unique.map(item => readSource(item, initial)));
  if (!supplied?.length && discover && !results.some(Array.isArray) && !timeout.aborted) {
    const links = await discover(query, timeout).catch(() => []);
    const seen = new Set(unique.map(item => item.url));
    const fresh = links.filter(url => !seen.has(url)).flatMap(value => {
      try { return [{ url: educationalUrl(value).href }]; } catch { return []; }
    }).slice(0, 3);
    results.push(...await Promise.all(fresh.map(item => readSource(item))));
  }
  signal.throwIfAborted();
  return { sources: results.filter(Array.isArray).flat().slice(0, 5), warnings: results.filter(result => !Array.isArray(result)) };
}
