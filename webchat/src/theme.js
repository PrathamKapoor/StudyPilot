try {
 const theme=localStorage.getItem('studypilot-theme');
 document.documentElement.dataset.theme=['dark','light'].includes(theme)?theme:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';
} catch {document.documentElement.dataset.theme='dark'}
