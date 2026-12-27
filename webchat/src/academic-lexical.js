const stem = term => term.length > 4 ? term.replace(/(?:ies|s)$/, suffix => suffix === 'ies' ? 'y' : '') : term;
export const lexicalTerms = terms => new Set(terms.map(stem));

// Binary term frequency is appropriate for short topic labels. Corpus weights
// are computed only from records the learner and task can actually access.
export function makeAcademicLexicalRanker(documents) {
  const counts = new Map();
  let total = 0;
  for (const doc of documents) {
    total += doc.size;
    for (const term of doc) counts.set(term,(counts.get(term) ?? 0)+1);
  }
  const average = total/documents.length || 1;
  const weight = term => Math.log(1+(documents.length-(counts.get(term) ?? 0)+.5)/((counts.get(term) ?? 0)+.5));
  return (query,document) => {
    const shared = [...document].filter(term => query.has(term));
    const coverage = shared.length/document.size;
    if (shared.length < 2 || coverage < 2/3) return 0;
    const relevance = shared.reduce((sum,term) => sum+weight(term),0);
    const lengthPenalty = .7 + .3 * document.size/average;
    return 56 + coverage*5 + Math.min(4,relevance/lengthPenalty);
  };
}
