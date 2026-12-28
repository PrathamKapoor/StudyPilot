import { academicTopicKey } from './academic-memory.js';
import { applyReviewedMemories, matchingStudyMemory, suggestStudyMemories } from './memory-candidates.js';
import { cacheLearnerContext, currentLearnerContextOwner } from './learner-context.js';

async function learnerRequest(payload) {
  const response = await fetch('/api/web-auth?action=learner', {
    method:'POST', credentials:'same-origin', redirect:'error', cache:'no-store',
    headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload),
    signal:AbortSignal.timeout(9000),
  });
  if (response.status === 409) throw new Error('Your learning profile changed. Reopen this review and try again.');
  if (!response.ok) throw new Error('Your learning profile is unavailable. You can continue studying locally.');
  return response.json();
}

export function reviewStudyMemories(text, status, continueAsChat) {
  const owner = currentLearnerContextOwner();
  if (!owner) return false;
  const forget = /^\s*forget\s+(?:my\s+)?(.+?)[.!?]*\s*$/i.exec(text);
  if (forget) {
    const requested = forget[1].trim().toLowerCase();
    const dialog = document.createElement('dialog');
    const container = document.createElement('div');
    container.className = 'chat-dialog';
    const heading = document.createElement('h2');
    heading.textContent = 'Review memories to forget';
    dialog.setAttribute('aria-label', heading.textContent);
    const feedback = document.createElement('p');
    feedback.setAttribute('role', 'status');
    feedback.textContent = 'Checking approved memories…';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.onclick = () => dialog.close();
    container.append(heading, feedback, close);
    dialog.append(container);
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.showModal();
    const expectedAccount = decodeURIComponent(owner.slice('account-'.length));
    learnerRequest({operation:'read', expectedAccount}).then(record => {
      if (!dialog.open || owner !== currentLearnerContextOwner()) return;
      const matches = record.memories.filter(memory => memory.topic.toLowerCase() === requested);
      if (!matches.length) {
        feedback.textContent = 'No approved memory has that exact topic. Open Account to review all memories.';
        return;
      }
      feedback.textContent = 'Select a memory to remove it from your account.';
      for (const memory of matches) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Forget ' + memory.topic + ' · ' + memory.value;
        remove.onclick = async () => {
          remove.disabled = true;
          try {
            const memories = record.memories.filter(row => row !== memory);
            const result = await learnerRequest({operation:'save', expectedAccount, revision:record.revision,
              approved:true, profile:record.profile, memories});
            if (owner !== currentLearnerContextOwner()) return;
            cacheLearnerContext(owner, result);
            dialog.close();
            status('Memory removed.');
          } catch (error) {
            feedback.textContent = error.message;
            remove.disabled = false;
          }
        };
        container.insertBefore(remove, close);
      }
    }).catch(error => { if (dialog.open) feedback.textContent = error.message; });
    return true;
  }
  const candidates = suggestStudyMemories(text);
  if (!candidates.length) return false;
  const dialog = document.createElement('dialog');
  const form = document.createElement('form');
  form.className = 'chat-dialog';
  const heading = document.createElement('h2');
  heading.textContent = 'Review what Pip remembers';
  dialog.setAttribute('aria-label',heading.textContent);
  const hint = document.createElement('p');
  hint.textContent = 'Select the facts to save to your account. Your original message stays here.';
  const feedback = document.createElement('p');
  feedback.setAttribute('role','status');
  const fields = candidates.map(candidate => {
    const group = document.createElement('div');
    const label = document.createElement('label');
    const checked = document.createElement('input');
    checked.type = 'checkbox';
    const topic = document.createElement('input');
    topic.value = candidate.topic;
    topic.maxLength = 80;
    const description = candidate.kind === 'difficulty' ? 'Practise ' :
      candidate.kind === 'prior-knowledge' ? 'Already know ' : candidate.value + ' · ';
    topic.setAttribute('aria-label',candidate.kind === 'difficulty' ? 'Topic to practise' :
      candidate.kind === 'prior-knowledge' ? 'Topic you already know' : 'Preference topic');
    label.append(checked, description);
    const correction = document.createElement('p');
    correction.setAttribute('aria-live', 'polite');
    correction.hidden = true;
    group.append(label, topic, correction);
    return {group, checked, topic, candidate, correction};
  });
  const approve = document.createElement('button');
  approve.textContent = 'Save selected memories';
  approve.className = 'primary';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Cancel';
  close.onclick = () => dialog.close();
  const chat = document.createElement('button');
  chat.type = 'button';
  chat.textContent = 'Review as a chat message';
  chat.onclick = () => { dialog.close(); continueAsChat(); };
  form.append(heading,hint,...fields.map(row => row.group),approve,chat,close,feedback);
  dialog.append(form);
  document.body.append(dialog);
  dialog.addEventListener('close',() => dialog.remove(),{once:true});
  // Read the revision at review time so a correction or deletion elsewhere wins.
  const expectedAccount = decodeURIComponent(owner.slice('account-'.length));
  const baseline = learnerRequest({operation:'read',expectedAccount}).catch(() => null);
  baseline.then(record => {
    if (!record || !dialog.open || owner !== currentLearnerContextOwner()) return;
    for (const {candidate, topic, correction} of fields) {
      const showCorrection = () => {
        const current = record.memories.find(memory => matchingStudyMemory(memory, {...candidate, topic: topic.value.trim()}));
        correction.hidden = !current || current.value === candidate.value;
        correction.textContent = correction.hidden ? '' :
          'Current memory: ' + current.value + ' Selecting this update keeps the existing permissions.';
      };
      topic.addEventListener('input', showCorrection);
      showCorrection();
    }
  });
  form.onsubmit = async event => {
    event.preventDefault();
    const selected = fields.filter(row => row.checked.checked && row.topic.value.trim())
      .map(row => ({...row.candidate,topic:row.topic.value.trim(),source:'conversation'}));
    if (!selected.length) { feedback.textContent = 'Select at least one fact to save.'; return; }
    const keys = selected.map(row => academicTopicKey(row.topic));
    if (keys.some(key => !key) || new Set(keys).size !== keys.length) {
      feedback.textContent = 'Use a distinct, specific topic for each selected memory.';
      return;
    }
    approve.disabled = true;
    close.disabled = true;
    chat.disabled = true;
    try {
      const record = await baseline;
      if (!dialog.open || owner !== currentLearnerContextOwner()) return;
      if (!record) throw new Error('Could not read your profile. Reopen this review and try again.');
      const memories = applyReviewedMemories(record.memories,selected);
      if (memories.length > 20) throw new Error('Your memory list is full. Remove a memory in Account first.');
      const result = await learnerRequest({operation:'save',expectedAccount,revision:record.revision,approved:true,profile:record.profile,memories});
      if (owner !== currentLearnerContextOwner()) return;
      cacheLearnerContext(owner,result);
      dialog.close();
      status('Selected learning memories saved.');
    } catch(error) {
      feedback.textContent = error.message;
    } finally {
      approve.disabled = false;
      close.disabled = false;
      chat.disabled = false;
    }
  };
  dialog.showModal();
  return true;
}
