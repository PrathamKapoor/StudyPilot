"""Compare the three intent paths with the same WASM worker used by the browser."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
import sys
from threading import Thread

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1]
PUBLIC = WEB / 'public'
source = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else WEB / 'src'
fixture = json.loads((WEB / 'test/fixtures/adaptive-study-holdout.json').read_text())
runtime = PUBLIC / 'dist' / 'adaptive-evaluation.js'
if not (PUBLIC / 'dist/semantic-worker.js').exists():
    raise SystemExit('Build the web app with pinned semantic assets first.')
if runtime.exists():
    raise SystemExit('Remove the previous temporary evaluation bundle before running again.')


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def summarize(rows, key):
    labels = {row['expected'] for row in rows} | {row[key] for row in rows}
    true = lambda label: sum(row[key] == row['expected'] == label for row in rows)
    denominator = lambda label: sum((row[key] == label) + (row['expected'] == label) for row in rows)
    return {'accuracy': sum(row[key] == row['expected'] for row in rows) / len(rows),
            'macroF1': sum(2 * true(label) / denominator(label) for label in labels) / len(labels)}


try:
    entry = '\n'.join([
        'export {interpretStudyRequest} from ' + json.dumps((source / 'study-intent.js').as_posix()) + ';',
        'export {classifySemanticIntent} from ' + json.dumps((source / 'semantic-client.js').as_posix()) + ';',
        'export {makeCourseDraft} from ' + json.dumps((source / 'planning.js').as_posix()) + ';',
    ])
    subprocess.run(['node', str(WEB / 'node_modules/esbuild/bin/esbuild'), '--bundle', '--format=esm',
                    '--loader=js', '--define:__STUDYPILOT_EMBEDDINGS__=true', '--outfile=' + str(runtime)],
                   input=entry, encoding='utf8', check=True, cwd=WEB)
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=PUBLIC)) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        page = browser.new_page()
        origin = f'http://127.0.0.1:{server.server_port}'
        page.route('**/*', lambda route: route.continue_() if route.request.method == 'GET' and
                   route.request.url.startswith(origin + '/') else route.abort())
        page.goto(origin + '/dist/semantic/tokenizer_config.json')
        rows = page.evaluate("""async cases => {
          const {interpretStudyRequest, classifySemanticIntent, makeCourseDraft} = await import('/dist/adaptive-evaluation.js');
          const rows = [];
          for (const [input, expected, expectedTopic] of cases) {
            const lexical = interpretStudyRequest(input);
            const semantic = await classifySemanticIntent(input);
            const hybrid = lexical.explicit || lexical.codeLike ? lexical
              : interpretStudyRequest(input, {semanticIntent:semantic});
            let first = null, path = 'none';
            if (hybrid.type === 'create_course' && !hybrid.needsClarification) {
              try {
                const {course} = makeCourseDraft({topic:hybrid.topic,level:'Starting out',minutes:25});
                first = course.modules[0].lessons[0];
                path = first.ungraded ? 'outline only' : 'curated';
              } catch { path = 'draft rejected'; }
            }
            const topicCorrect = expectedTopic === null || hybrid.topic.toLowerCase().replace(/[.!?]+$/u,'') === expectedTopic.toLowerCase();
            rows.push({input,expected,expectedTopic,lexical:lexical.type,semantic:semantic?.type ?? 'abstain',
              hybrid:hybrid.type,topic:hybrid.topic,topicCorrect,path,firstLesson:first?.title ?? null,
              substantive:!!first && !first.ungraded && !!first.body && !!first.example,
              assessment:!!first && !first.ungraded ? first.quiz.question : null,
              source:first?.citation ?? null, persistence:'not tested by this evaluator'});
          }
          return rows;
        }""", fixture)
        print(json.dumps({'cases': len(rows), 'lexical': summarize(rows, 'lexical'),
                          'semantic': summarize(rows, 'semantic'), 'hybrid': summarize(rows, 'hybrid'),
                          'correctCourses': sum(row['expected'] == row['hybrid'] == 'create_course' and
                                                row['topicCorrect'] for row in rows), 'rows': rows}, indent=2))
        browser.close()
        server.shutdown()
finally:
    runtime.unlink(missing_ok=True)
