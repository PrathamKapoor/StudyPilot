"""Independent consumer; use a fresh process for every request."""
import argparse,json,os,urllib.request
from urllib.parse import urlsplit
from carry import compact

def fetch(url,token,task,budget=128,once=None,grant=None,run_agent=False):
    parsed=urlsplit(url)
    if parsed.scheme!='http' or parsed.hostname!='127.0.0.1' or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment or not parsed.port:raise ValueError('Use local service')
    r=urllib.request.Request(url+('/api/agent' if run_agent else '/api/context'),data=compact(dict(task=task,budget=budget,once=once,grant=grant)).encode(),headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    with urllib.request.urlopen(r,timeout=10) as response:return json.load(response)

def prompt(packet,task):
    return ('Pick the next learning activity. Return only A for guided example, B for independent check, C for challenge, or D for ask a clarifying question. '
            'Use the packet when available, otherwise D.\nTask: '+task+'\nPacket: '+compact(packet)+'\nAnswer:')

def main():
    p=argparse.ArgumentParser(); p.add_argument('--url',default='http://127.0.0.1:8765');p.add_argument('--task',required=True);p.add_argument('--budget',type=int,default=128);p.add_argument('--once');p.add_argument('--model');p.add_argument('--agent',action='store_true',help='Execute an activity with the scoped packet');p.add_argument('--grant',help='One-use scoped authorization')
    a=p.parse_args();packet=fetch(a.url,os.environ['CARRYLEAF_TOKEN'],a.task,a.budget,a.once,a.grant or os.environ.get("CARRYLEAF_GRANT"),a.agent)
    result=packet if a.agent else {'packet':packet}
    if a.agent:packet=result['packet']
    if a.model:
        from llama_cpp import Llama
        model=Llama(model_path=a.model,n_ctx=1024,n_threads=3,verbose=False)
        msg=prompt(packet,a.task)
        res=model.create_chat_completion(messages=[{'role':'user','content':msg}],max_tokens=12,temperature=0)
        result.update(answer=res['choices'][0]['message']['content'],usage=res['usage'],context_tokens=len(model.tokenize(compact(packet).encode(),add_bos=False)))
    print(json.dumps(result,ensure_ascii=True))
if __name__=='__main__':main()
