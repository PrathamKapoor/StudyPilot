"""Token counts on identical authorized inputs, using GGUF tokenizers only."""
from pathlib import Path
import json
import sys
from carry import compact

def main():
    from llama_cpp import Llama
    cases = json.loads(Path('docs/results.json').read_text())['cases']
    rows = []
    for path in sys.argv[1:]:
        model = Llama(model_path=path, vocab_only=True, n_ctx=256, n_threads=1, verbose=False)
        for case in cases:
            packet = compact(case['packet'])
            note = ('The learner reviewed the following approved context in an earlier conversation. '
                    'The current authorized fields are ' + packet + '. '
                    'Please use these fields only when useful for the task. ') * 4
            rows.append(dict(model=Path(path).name, case=case['name'],
                             compact_tokens=len(model.tokenize(packet.encode(), add_bos=False)),
                             verbose_tokens=len(model.tokenize(note.encode(), add_bos=False))))
        model.close()
        Path('docs/token-results.json').write_text(json.dumps(rows, indent=2)+'\n')

if __name__ == '__main__':
    main()
