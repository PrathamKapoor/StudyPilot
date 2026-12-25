"""Make real HTTP requests to a running PocketAI worker and validate the SSE contract."""
import httpx,json,sys,time,os
from pathlib import Path
def smoke(origin):
    origin=origin.rstrip('/')
    with httpx.Client(base_url=origin,timeout=120,trust_env=not origin.startswith('http://127.0.0.1:')) as c:
        report=c.get('/api/health').raise_for_status().json()
        assert report['ready'] and report['tiers']==['0.5b','1.7b','4b']
        token=os.environ.get('STUDYPILOT_MODEL_TOKEN') or (Path(__file__).resolve().parent/'state/access.token').read_text().strip()
        headers={'Authorization':'Bearer '+token,'Origin':'https://pocketai-v3.pratham-kapo-0489.chatgpt.site'}
        pre=c.options('/api/chat',headers={**headers,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'})
        assert pre.headers['access-control-allow-origin']==headers['Origin']
        for tier in report['tiers']:
            start=time.monotonic()
            answer=''
            done=None
            with c.stream('POST','/api/chat',headers=headers,json={'tier':tier,'prompt':'What is 11 plus 14? Reply in one sentence.','max_tokens':48}) as res:
                res.raise_for_status()
                assert res.headers['content-type'].startswith('text/event-stream')
                assert res.headers['access-control-allow-origin']==headers['Origin']
                for line in res.iter_lines():
                    if not line.startswith('data: '):
                        continue
                    data=json.loads(line[6:])
                    if data['event']=='error':
                        raise RuntimeError(data['message'])
                    if data['event']=='text':
                        if not answer:
                            delay=round(time.monotonic()-start,3)
                        answer+=data['text']
                    if data['event']=='done':
                        done=data
            assert answer.strip() and done and done['tier']==tier and '<think>' not in answer
            print(json.dumps({'tier':tier,'wall_first_s':delay,'answer':answer,'correct':"25" in answer,'metrics':done}),flush=True)
if __name__=='__main__':
    smoke(sys.argv[1])
