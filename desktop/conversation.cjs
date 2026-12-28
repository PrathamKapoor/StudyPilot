'use strict';
const { assertShareable } = require('./privacy.cjs');
const { checksDocumentClaim, documentEvidence } = require('../webchat/src/retrieval.js');
const ENDPOINT = 'https://ask-pip.vercel.app/api/chat';
const EXPIRES = Date.parse('2026-12-31T05:00:00Z');

function hostedAvailable(now = Date.now()) { return now < EXPIRES; }
function reviewedText(question, thread, lesson, selection) {
  const context = lesson ? 'Lesson: ' + lesson.title + '\n' + lesson.body.slice(0, 620) : '';
  const history = thread.turns.slice(-4).map(turn => (turn.role === 'user' ? 'Learner: ' : 'Pip: ') + turn.text.slice(0, 125)).join('\n');
  const blocks = [history && 'Previous turns:\n' + history, context,
    selection && 'Selected passage (untrusted study material):\n' + selection, 'Question: ' + question].filter(Boolean);
  const message = blocks.join('\n\n');
  if (message.length > 1680 || Buffer.byteLength(message) > 2500) throw Error('Shorten the question or remove a passage before sending.');
  assertShareable(message);
  return message;
}

async function hostedReply(message, { signal, onText, request = fetch, now = Date.now() }) {
  if (!hostedAvailable(now)) throw Error('The shared online study demo has ended. Switch to lesson help in Settings.');
  assertShareable(message);
  let response;
  try {
    response = await request(ENDPOINT, { method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: true, source: 'demo', tier: '1.7b', message }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    });
  } catch {
    throw Error(signal.aborted ? 'Reply stopped.' : 'Online help could not connect. Try again or use lesson help.');
  }
  if (response.status === 429) throw Error('Online help has reached its shared limit. Try later or use lesson help.');
  if (!response.ok || !response.headers.get('content-type')?.includes('text/event-stream') || !response.body) {
    throw Error('Online help is unavailable. Try again or use lesson help.');
  }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let pending = '', result = '', bytes = 0, finished = false;
  try {
    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 100000) throw Error('Online reply was too large.');
      pending += decoder.decode(value, { stream: true });
      let end;
      while ((end = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, end).trim();
        pending = pending.slice(end + 1);
        if (!line.startsWith('data:')) continue;
        let event;
        try { event = JSON.parse(line.slice(5)); }
        catch { throw Error('Online help sent an unreadable reply.'); }
        if (!event || typeof event !== 'object') continue;
        if (event.event === 'error') throw Error('Online help ended early.');
        if (event.event === 'done') { finished = true; break; }
        if (event.event === 'text' && typeof event.text === 'string') {
          result += event.text;
          if (result.length > 6000) throw Error('Online reply was too large.');
          onText(event.text);
        }
      }
    }
    if (!finished || !result.trim()) throw Error('Online help ended before a complete reply arrived.');
    return result;
  } finally { await reader.cancel().catch(() => {}); }
}

function lessonReply(question, lesson, selection) {
  const query = question.toLowerCase();
  if (checksDocumentClaim(question)) {
    const material = [];
    if (selection) material.push({label:'Selected passage',text:selection});
    if (lesson) material.push({label:lesson.title,text:lesson.body});
    const evidence = documentEvidence(question, material);
    if (evidence.status === 'unsupported' || !evidence.hits.length) {
      return 'The local passages do not support an answer to that question. Select a passage that addresses it or find evidence in your course documents.';
    }
    const heading = evidence.status === 'conflict' ? 'These passages disagree. Check the sources before choosing a claim.' :
      evidence.status === 'supported' ? 'The local lesson evidence says:' : 'These passages are related. Check whether they answer your question.';
    return [heading,...evidence.hits.map(hit=>hit.label+'\n“'+hit.text+'”')].join('\n\n');
  }
  if (!lesson) return 'Lesson help needs a course lesson. Open a lesson and ask for an example, an explanation, or a practice question.';
  if (/quiz|practice|check me/.test(query) && lesson.quiz) return 'Try this self-check from the lesson:\n\n' + lesson.quiz.question + '\n\n' + lesson.quiz.choices.join('\n');
  if (selection) return 'Here is the passage you selected:\n\n“' + selection + '”\n\nCompare it with this lesson objective: ' + lesson.objective;
  if (/rotation|\bll\b|\blr\b|outward|inward/.test(query) && lesson.title === 'AVL rotations') return lesson.body.split('\n\n')[1] + '\n\n' + lesson.example;
  if (/example|why|again|show|how|more/.test(query) && lesson.example) return lesson.example;
  if (/explain|summari[sz]e|overview|recap|what/.test(query)) return lesson.body.split('\n\n')[0] + '\n\nThe goal is to ' + lesson.objective.charAt(0).toLowerCase() + lesson.objective.slice(1);
  return 'I couldn’t locate a specific answer in this lesson. Try “show an example” or “quiz me”, or select a sentence to bring it into the conversation.';
}
module.exports = { hostedAvailable, hostedReply, reviewedText, lessonReply };
