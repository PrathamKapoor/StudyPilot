"""Small targeted inference probe. Run with one or more local GGUF paths."""
from pathlib import Path
from client import prompt
import json
import sys

def main():
    from llama_cpp import Llama
    rows = []
    for path in sys.argv[1:]:
        print('Loading', Path(path).name, flush=True)
        model = Llama(model_path=path, n_ctx=256, n_threads=2, verbose=False)
        for packet, expected in [({'topic':'AVL rotations','activity':'challenge'},'C'),({},'D')]:
            result = model.create_chat_completion(messages=[{'role':'user','content':prompt(packet,'Practice AVL rotations')}], max_tokens=2, temperature=0)
            answer = result['choices'][0]['message']['content'].strip()
            row = dict(model=Path(path).name,packet=packet,answer=answer,expected=expected,
                       passed=answer.rstrip('.')==expected,usage=result['usage'],
                       context_tokens=len(model.tokenize(json.dumps(packet,separators=(',',':')).encode(),add_bos=False)))
            rows.append(row)
            print(row, flush=True)
            Path('docs/targeted-model-results.json').write_text(json.dumps(rows,indent=2)+'\n')
        model.close()
if __name__ == '__main__':
    main()
