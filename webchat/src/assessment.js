const REVIEW_DELAY = 86400000;

// These are version identifiers for local assessment state, never security credentials.
export function questionId(quiz) {
  const version = JSON.stringify([quiz.question, quiz.choices, quiz.correct]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < version.length; index++) {
    hash = Math.imul(hash ^ version.charCodeAt(index), 0x01000193);
  }
  return 'question-' + (hash >>> 0).toString(36);
}

export function choiceId(index) { return 'choice-' + index; }
export function assessmentChoices(quiz) { return quiz.choices.map((label, index) => ({id:choiceId(index), label})); }

export function startAssessment(quiz, {id, assisted = false, random = Math.random} = {}) {
  const order = assessmentChoices(quiz).map(choice => choice.id);
  for (let index = order.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return {id, questionId:questionId(quiz), order, assisted};
}

export function isAssessmentAttempt(quiz, attempt) {
  if (!quiz || !attempt || typeof attempt.id !== 'string' || !/^[\da-f-]{36}$/i.test(attempt.id) ||
      attempt.questionId !== questionId(quiz) || typeof attempt.assisted !== 'boolean' ||
      !Array.isArray(attempt.order) || attempt.order.length !== quiz.choices.length) return false;
  const identities = new Set(attempt.order);
  return assessmentChoices(quiz).every(choice => identities.has(choice.id));
}

export function gradeAssessment(quiz, attempt, selected) {
  if (!isAssessmentAttempt(quiz, attempt) || !attempt.order.includes(selected)) {
    throw Error('This checkpoint changed. Open a fresh attempt and select an answer.');
  }
  return {correct:selected === choiceId(quiz.correct), index:assessmentChoices(quiz).findIndex(choice => choice.id === selected)};
}

export function applyAssessment(record, {correct, assisted, at, questionId:version, mode = 'base'}) {
  record.latestAssessment = {correct, assisted, at, questionId:version, mode};
  (record.checkpointFeedback ||= {})[mode] = {questionId:version,at};
  record.wrong = correct ? 0 : (record.wrong || 0) + 1;
  record.needsReview = !correct || assisted;
  if (correct && !assisted) {
    const previous = record.independentAt;
    if (Number.isFinite(previous) && at - previous >= REVIEW_DELAY) record.delayedRetentionAt = at;
    record.independentAt = at;
  }
  if (correct) record.earnedCompletion = true;
}

export function repeatedWithFeedback(record, quiz, now = Date.now()) {
  const id=questionId(quiz);
  const known=[record?.latestAssessment,...Object.values(record?.checkpointFeedback||{})];
  if (known.some(previous=>previous?.questionId===id&&now-previous.at<REVIEW_DELAY)) return true;
  // Older profiles stored only a count (web) or attempts (desktop), not the question version.
  // Conservatively treat an undated recent retry as assisted rather than inventing independence.
  if (!known.some(Boolean)) {
    const attempts=record?.attempts;
    const count=Array.isArray(attempts)?attempts.length:Number(attempts)||0;
    const at=Array.isArray(attempts)?attempts.at(-1)?.at:record?.last;
    return count>0 && (!Number.isFinite(at) || now-at<REVIEW_DELAY);
  }
  return false;
}

const avlAnswers = ['Right rotation only', 'Left rotation only',
  'Left rotation on the left child, then right rotation on the root',
  'Right rotation on the right child, then left rotation on the root'];

export function traceAVL(keys) {
  const add = (node, key) => {
    if (!node) return {key, left:null, right:null};
    if (key === node.key) throw Error('Use distinct BST keys.');
    if (key < node.key) node.left = add(node.left,key);
    else node.right = add(node.right,key);
    return node;
  };
  const height = node => node ? 1 + Math.max(height(node.left),height(node.right)) : -1;
  const balance = node => height(node.left) - height(node.right);
  const order = node => node ? [...order(node.left),node.key,...order(node.right)] : [];
  const rotate = (node, side, other) => {
    const root = node[side];
    node[side] = root[other];
    root[other] = node;
    return root;
  };
  let root = keys.reduce(add,null);
  if (!root || Math.abs(balance(root)) !== 2) throw Error('Choose a root imbalance of exactly two.');
  const before = order(root);
  const leftHeavy = balance(root) > 0;
  const bend = leftHeavy ? balance(root.left) < 0 : balance(root.right) > 0;
  const correct = (bend ? 2 : 0) + Number(!leftHeavy);
  const oldRoot=root.key;
  if (bend && leftHeavy) root.left=rotate(root.left,'right','left');
  if (bend && !leftHeavy) root.right=rotate(root.right,'left','right');
  root=leftHeavy ? rotate(root,'left','right') : rotate(root,'right','left');
  const balanced=node=>!node||Math.abs(balance(node))<=1&&balanced(node.left)&&balanced(node.right);
  const after=order(root);
  if (!balanced(root) || before.some((key,index)=>key!==after[index])) throw Error('The repair must preserve order and AVL balance.');
  return {correct,oldRoot,root:root.key,left:root.left?.key,right:root.right?.key,
    leftHeight:height(root.left),rightHeight:height(root.right),before,after};
}

export function transferAssessment(lesson) {
  const question = lesson.quiz?.question;
  if (lesson.title === 'AVL rotations' && (question === 'Which rotation fixes a left-left case?' ||
      question === 'Which operations repair the insertion order 30, 10, 20?')) {
    const keys = [40,20,60,10,30,25];
    const result = traceAVL(keys);
    return {
      question:'Insert '+keys.join(', ')+'. Which repair keeps every key in order and balances the tree?',
      choices:avlAnswers, correct:result.correct,
      hint:'Trace the first two edges from the unbalanced ancestor toward the newly inserted key.',
      explanation:`The path from ${result.oldRoot} bends left then right. First rotate left at its child, then rotate right at ${result.oldRoot}. The repaired root is ${result.root} with child heights ${result.leftHeight} and ${result.rightHeight}. Both traversals are ${result.after.join(', ')}; key 25 moves to the right of 20 and remains left of 30.`,
      mistakes:['A right rotation leaves the bent subtree too tall. Straighten it first.',
        'The original root is left-heavy. A left rotation promotes its shorter side.',
        '', 'That order repairs a right-left bend; here the path starts to the left.'],
    };
  }
  if ((lesson.title === 'The first law' && question?.startsWith('An insulated gas is compressed.')) ||
      (lesson.title === 'The first law for a closed system' && question === 'What is ΔU if the gas absorbs 90 J and does 30 J of work?')) {
    const heat = -30, work = -85;
    return {
      question:'A sealed gas gives off 30 J of heat. A piston does 85 J of work on the gas. What is the change in internal energy?',
      choices:['−115 J', '−55 J', '+'+(heat-work)+' J', '+115 J'],correct:2,
      hint:'Heat leaving is negative. Work done on the gas is negative in the lesson’s convention.',
      explanation:'Subtracting negative work gives ΔU = −30 − (−85) = +55 J. Work supplies more energy than the gas loses as heat.',
      mistakes:['Compression transfers energy into the gas.','The two transfer directions are reversed.','','Heat leaving subtracts 30 J.'],
    };
  }
  return null;
}
