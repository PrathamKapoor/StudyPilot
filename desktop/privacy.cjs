'use strict';
// This is a backstop, not a complete detector. The editable request remains the primary control.
const patterns=[
 /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/i,
 /\b(?:ghp_|gho_|github_pat_|nvapi-|sk-(?:proj-)?)[A-Za-z0-9_-]{20,}\b/,
 /\bAKIA[A-Z0-9]{16}\b/,
 /\b(?:password|api[_ -]?key|access[_ -]?token|client[_ -]?secret)\s*[:=]\s*["']?[^\s"']{12,}/i
];
function assertShareable(value){
 if(typeof value!=='string')throw Error('Invalid text.');
 if(patterns.some(p=>p.test(value)))throw Error('Possible credential detected. Remove it before sending to a hosted service.');
}
module.exports={assertShareable};
