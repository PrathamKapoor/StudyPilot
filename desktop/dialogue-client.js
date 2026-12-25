import dataset from './dialogue.json';
const counters={};
const PipDialogue={
 get(language,event){
  const lang=dataset.languages[language]||dataset.languages.en,lines=lang[event]||lang.welcome;
  const k=language+':'+event,n=counters[k]||0;counters[k]=n+1;return lines[n%lines.length];
 },
 progress(stats){
  if(stats.due>0)return 'progress_due';
  if(!stats.attempts)return 'progress_empty';
  if(stats.independent>=2&&stats.correct/stats.independent>=.75)return 'progress_good';
  return 'progress_struggle';
 },
 version:dataset.version
};
window.PipDialogue=PipDialogue;
