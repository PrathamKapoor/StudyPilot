import {scopedKey} from './learner.js';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import SquishSwitch from './react-bits/SquishSwitch.jsx';
import { mountPip } from './pip.js';
import { catalog, flatten, makeSchedule } from './curriculum.js';

/* ---------- Mount Hero 3D Pip (tracks pointer across hero) ---------- */
const heroPipCanvas = document.querySelector('#hero-pip-canvas');
const heroPipScene = document.querySelector('#hero-pip-scene');
const heroPipFallback = document.querySelector('#hero-pip-fallback');
if (heroPipCanvas && heroPipScene) {
  mountPip({ canvas: heroPipCanvas, container: heroPipScene, fallback: heroPipFallback, trackSelector: '.hero' });
}

/* ---------- Light / Dark Mode Switch (default = browser setting) ---------- */
const THEME_KEY = 'studypilot-theme';
const lightQuery = matchMedia('(prefers-color-scheme: light)');

function getStoredTheme() {
  try {
    const val = localStorage.getItem(THEME_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f7f6f2' : '#050506');
}

const initialTheme = getStoredTheme() ?? (lightQuery.matches ? 'light' : 'dark');
applyTheme(initialTheme);

function ThemeToggle() {
  const [isLight, setIsLight] = useState(initialTheme === 'light');

  useEffect(() => {
    const onSystemChange = event => {
      if (getStoredTheme()) return;
      const next = event.matches ? 'light' : 'dark';
      applyTheme(next);
      setIsLight(event.matches);
    };
    lightQuery.addEventListener('change', onSystemChange);
    return () => lightQuery.removeEventListener('change', onSystemChange);
  }, []);

  const handleToggle = nextLight => {
    const next = nextLight ? 'light' : 'dark';
    setIsLight(nextLight);
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {}
  };

  return (
    <div className="theme-toggle-wrap" title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}>
      <span className={`theme-glyph${!isLight ? ' is-active' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13.5 9.8A5.8 5.8 0 0 1 6.2 2.5a5.8 5.8 0 1 0 7.3 7.3Z" />
        </svg>
      </span>
      <SquishSwitch
        id="theme-toggle"
        checked={isLight}
        onChange={handleToggle}
        ariaLabel={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        trackColor="#252528"
        trackOnColor="#e7e4dc"
        thumbColor="#ff6b00"
        thumbOnColor="#141311"
        width={48}
        height={26}
        radius={13}
        speed={55}
        stretch={34}
        hoverScale={1.04}
        colorDuration={260}
      />
      <span className={`theme-glyph${isLight ? ' is-active' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="8" cy="8" r="3" />
          <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
        </svg>
      </span>
    </div>
  );
}

const themeMount = document.querySelector('#theme-switch-mount');
if (themeMount) {
  createRoot(themeMount).render(<ThemeToggle />);
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const desktopOrbit = matchMedia('(min-width: 1121px)');

/* ---------- Morphing compact header ---------- */
const headerShell = document.querySelector('#header-shell');
function updateHeader() {
  if (!headerShell) return;
  const compact = scrollY > 56 && innerWidth > 820;
  headerShell.dataset.compact = String(compact);
}
addEventListener('scroll', updateHeader, { passive: true });
addEventListener('resize', updateHeader);
updateHeader();

/* ---------- Mobile navigation ---------- */
const menu = document.querySelector('#menu-toggle');
const nav = document.querySelector('#site-nav');
function showMenu(open) {
  if (!menu || !nav) return;
  nav.dataset.open = String(open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}
menu?.addEventListener('click', () => showMenu(nav.dataset.open !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav?.dataset.open === 'true') {
    showMenu(false);
    menu?.focus();
  }
});
nav?.addEventListener('click', event => {
  if (event.target.closest('a')) showMenu(false);
});

/* ---------- Central Pip Spatial Scene & Artifacts ---------- */
const pipStage = document.querySelector('#pip-stage');
const pipScene = document.querySelector('#pip-scene');
const pipStatus = document.querySelector('#pip-status-text');
const artifacts = [...document.querySelectorAll('.artifact')];
const moodButtons = [...document.querySelectorAll('.pip-chip[data-mood]')];
const hatBtn = document.querySelector('#pip-hat-cycle');
const glassesBtn = document.querySelector('#pip-glasses-cycle');

const HATS = ['none', 'cap', 'beanie', 'grad'];
const HAT_LABELS = { none: 'None', cap: 'Cap', beanie: 'Beanie', grad: 'Grad' };
const GLASSES = ['round', 'square', 'sun', 'none'];
const GLASSES_LABELS = { round: 'Round', square: 'Square', sun: 'Sun', none: 'None' };

let baseMood = 'idle';
let stageVisible = false;
let rafId = 0;
let ptrTargetX = 0;
let ptrTargetY = 0;
let ptrX = 0;
let ptrY = 0;

function setPipMood(mood, text) {
  document.body.dataset.pip = mood;
  if (pipStatus && text) pipStatus.textContent = text;
}

function setActiveMoodButton(mood) {
  for (const btn of moodButtons) {
    const active = btn.dataset.mood === mood;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

for (const btn of moodButtons) {
  btn.addEventListener('click', () => {
    baseMood = btn.dataset.mood;
    const labelMap = {
      idle: 'Ready beside your lesson.',
      reading: 'Reading your active chapter.',
      thinking: 'Working through a study plan.',
      happy: 'Checkpoint passed — nice work.',
    };
    setActiveMoodButton(baseMood);
    setPipMood(baseMood, labelMap[baseMood] || 'Ready.');
  });
}

hatBtn?.addEventListener('click', () => {
  if (!pipScene) return;
  const idx = HATS.indexOf(pipScene.dataset.hat || 'none');
  const next = HATS[(idx + 1) % HATS.length];
  pipScene.dataset.hat = next;
  if (heroPipScene) heroPipScene.dataset.hat = next;
  hatBtn.textContent = `Hat: ${HAT_LABELS[next]}`;
});

glassesBtn?.addEventListener('click', () => {
  if (!pipScene) return;
  const idx = GLASSES.indexOf(pipScene.dataset.glasses || 'round');
  const next = GLASSES[(idx + 1) % GLASSES.length];
  pipScene.dataset.glasses = next;
  if (heroPipScene) heroPipScene.dataset.glasses = next;
  glassesBtn.textContent = `Glasses: ${GLASSES_LABELS[next]}`;
});

/* Artifact hover / focus interaction & gaze steering */
for (const card of artifacts) {
  const onEngage = () => {
    const mood = card.dataset.pipMood || 'idle';
    const label = card.dataset.pipLabel || 'Looking at this card.';
    setPipMood(mood, label);
    if (pipScene) {
      pipScene.dataset.pipLookX = card.dataset.lookX || '0';
      pipScene.dataset.pipLookY = card.dataset.lookY || '0';
    }
  };
  const onLeave = () => {
    setPipMood(baseMood, 'Ready beside your lesson.');
    if (pipScene) {
      delete pipScene.dataset.pipLookX;
      delete pipScene.dataset.pipLookY;
    }
  };
  card.addEventListener('pointerenter', onEngage);
  card.addEventListener('focusin', onEngage);
  card.addEventListener('pointerleave', () => {
    if (!card.contains(document.activeElement)) onLeave();
  });
  card.addEventListener('focusout', event => {
    if (!card.contains(event.relatedTarget)) onLeave();
  });

  /* Subtle hairline spotlight tracking (CSS mask) */
  card.addEventListener('pointermove', event => {
    if (reducedMotion.matches) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--spot-x', `${(event.clientX - rect.left).toFixed(1)}px`);
    card.style.setProperty('--spot-y', `${(event.clientY - rect.top).toFixed(1)}px`);
    card.style.setProperty('--spot-o', '1');
  }, { passive: true });
  card.addEventListener('pointerleave', () => {
    card.style.setProperty('--spot-o', '0');
  });
}

/* Spatial parallax & scroll depth loop (desktop only, paused off-screen & reduced motion) */
function applyOrbitTransforms() {
  rafId = 0;
  if (!pipStage || !desktopOrbit.matches || reducedMotion.matches) {
    for (const card of artifacts) {
      card.style.removeProperty('--px');
      card.style.removeProperty('--py');
      card.style.removeProperty('--sy');
      card.style.removeProperty('--rot');
    }
    return;
  }

  const rect = pipStage.getBoundingClientRect();
  const centerDelta = (rect.top + rect.height / 2 - innerHeight / 2) / Math.max(1, innerHeight);
  const clampedScroll = Math.max(-1.2, Math.min(1.2, centerDelta));

  ptrX += (ptrTargetX - ptrX) * 0.085;
  ptrY += (ptrTargetY - ptrY) * 0.085;

  for (const card of artifacts) {
    const depth = Number(card.dataset.depth || 1);
    const scrollRate = Number(card.dataset.scrollRate || 0);
    const restRot = Number(card.dataset.restRot || 0);
    const px = ptrX * depth * 18;
    const py = ptrY * depth * 14;
    const sy = clampedScroll * scrollRate;
    const rot = restRot + ptrX * depth * 1.1;
    card.style.setProperty('--px', `${px.toFixed(2)}px`);
    card.style.setProperty('--py', `${py.toFixed(2)}px`);
    card.style.setProperty('--sy', `${sy.toFixed(2)}px`);
    card.style.setProperty('--rot', `${rot.toFixed(2)}deg`);
  }

  const stillMoving = Math.abs(ptrTargetX - ptrX) > 0.002 || Math.abs(ptrTargetY - ptrY) > 0.002;
  if (stillMoving && stageVisible && !document.hidden) {
    rafId = requestAnimationFrame(applyOrbitTransforms);
  }
}

function scheduleOrbit() {
  if (!rafId && stageVisible && !document.hidden) {
    rafId = requestAnimationFrame(applyOrbitTransforms);
  }
}

if (pipStage) {
  const observer = new IntersectionObserver(([entry]) => {
    stageVisible = entry.isIntersecting;
    if (stageVisible) {
      pipStage.classList.add('is-entered');
      scheduleOrbit();
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }, { threshold: 0.12 });
  observer.observe(pipStage);

  pipStage.addEventListener('pointermove', event => {
    if (!desktopOrbit.matches || reducedMotion.matches) return;
    const rect = pipStage.getBoundingClientRect();
    ptrTargetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    ptrTargetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    scheduleOrbit();
  }, { passive: true });

  pipStage.addEventListener('pointerleave', () => {
    ptrTargetX = 0;
    ptrTargetY = 0;
    scheduleOrbit();
  });

  addEventListener('scroll', () => {
    if (stageVisible) scheduleOrbit();
  }, { passive: true });
  desktopOrbit.addEventListener('change', applyOrbitTransforms);
  reducedMotion.addEventListener('change', applyOrbitTransforms);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (stageVisible) {
      scheduleOrbit();
    }
  });
}

/* ---------- Real Study Plan Artifact powered by curriculum.js ---------- */
const planContainer = document.querySelector('#artifact-plan-days');
const budgetButtons = [...document.querySelectorAll('.budget-btn')];
const dsCourse = catalog.find(item => item.id === 'ds');
const sampleLessons = dsCourse ? flatten(dsCourse).slice(2, 5) : [];

function renderPlanArtifact(minutes) {
  if (!planContainer || !sampleLessons.length) return;
  const days = makeSchedule(sampleLessons, minutes, { '1:0': { passed: true } }).slice(0, 2);
  planContainer.innerHTML = '';
  for (const day of days) {
    const box = document.createElement('div');
    box.className = 'plan-day';
    const head = document.createElement('div');
    head.className = 'plan-day-head';
    head.innerHTML = `<span>Day ${day.number}</span><span>${day.minutes} / ${minutes} min</span>`;
    box.append(head);
    for (const entry of day.lessons) {
      const row = document.createElement('div');
      row.className = 'plan-day-item';
      const title = document.createElement('span');
      title.textContent = entry.parts ? `${entry.title} (${entry.part}/${entry.parts})` : entry.title;
      const dur = document.createElement('span');
      dur.textContent = `${entry.minutes}m`;
      row.append(title, dur);
      box.append(row);
    }
    planContainer.append(box);
  }
}

for (const btn of budgetButtons) {
  btn.addEventListener('click', () => {
    const minutes = Number(btn.dataset.budget);
    for (const other of budgetButtons) {
      const active = other === btn;
      other.classList.toggle('is-active', active);
      other.setAttribute('aria-pressed', String(active));
    }
    renderPlanArtifact(minutes);
    setPipMood('thinking', `Recalculated study days for ${minutes} min/day.`);
  });
}
renderPlanArtifact(45);

/* ---------- Interactive Knowledge Check Artifact ---------- */
const quizChoices = [...document.querySelectorAll('.quiz-choice')];
const quizFeedback = document.querySelector('#artifact-quiz-feedback');
const CORRECT_INDEX = 1;

for (const choice of quizChoices) {
  choice.addEventListener('click', () => {
    const picked = Number(choice.dataset.choice);
    const right = picked === CORRECT_INDEX;
    for (const item of quizChoices) {
      const active = item === choice;
      item.setAttribute('aria-pressed', String(active));
      item.classList.remove('is-correct', 'is-wrong');
    }
    choice.classList.add(right ? 'is-correct' : 'is-wrong');
    if (quizFeedback) {
      quizFeedback.dataset.state = right ? 'correct' : 'wrong';
      quizFeedback.textContent = right
        ? 'Correct. A right rotation reduces the excessive left height and keeps key order.'
        : 'Not quite. A left–left imbalance leans left, so rotate right around the unbalanced node.';
    }
    setPipMood(
      right ? 'happy' : 'concerned',
      right ? 'Nice — right rotation balances the tree.' : 'Give it another look — trace the heavy branch.'
    );
  });
}

/* ---------- Product Demo Playback ---------- */
const video = document.querySelector('#product-demo');
const toggle = document.querySelector('#demo-toggle');
function label() {
  if (toggle && video) toggle.textContent = video.paused ? 'Play demo' : 'Pause demo';
}
if (video && toggle) {
  video.addEventListener('play', label);
  video.addEventListener('pause', label);
  video.addEventListener('ended', label);
  const play = () => video.play().catch(label);
  toggle.addEventListener('click', () => (video.paused ? play() : video.pause()));
  document.querySelector('.watch-link')?.addEventListener('click', play);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
  });
}

/* ---------- Preserve Existing Try Now Resume Logic ---------- */
if (document.body.dataset.platform === 'web') {
  function entryPath() {
    try {
      if (localStorage.getItem(scopedKey('studypilot-save-chats')) === 'on') {
        const threads = JSON.parse(localStorage.getItem(scopedKey('studypilot-chat-history-v1')) || '[]');
        const savedLimit = Number(localStorage.getItem(scopedKey('pip-idle-minutes')));
        const idle = [5, 15, 30, 60].includes(savedLimit) ? savedLimit : 30;
        if (
          Array.isArray(threads) &&
          threads.some(thread => Number.isFinite(thread?.updated) && Date.now() - thread.updated < idle * 60000)
        ) {
          return '/study.html';
        }
      }
    } catch {}
    try {
      const course = JSON.parse(localStorage.getItem(scopedKey('studypilot-courses-v1')) || 'null');
      if (Number.isFinite(course?.last) && Date.now() - course.last < 7 * 86400000) {
        return '/course.html';
      }
    } catch {}
    return '/start.html';
  }
  function updateEntry() {
    const next = entryPath();
    for (const link of document.querySelectorAll('[data-try]')) link.href = next;
  }
  addEventListener('pageshow', updateEntry);
  addEventListener('storage', updateEntry);
  updateEntry();
}
