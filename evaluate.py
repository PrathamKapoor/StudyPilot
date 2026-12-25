"""Scripted acceptance scenarios; optional actual inference and token counts."""
from pathlib import Path
import json,os,subprocess,sys,tempfile,threading,time
from client import prompt,fetch
from carry import Book,compact
from server import create_server

def run():
    with tempfile.TemporaryDirectory() as folder:
        path=Path(folder)/'sample.sqlite'
        server,keys=create_server(path)
        thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
        url=f'http://127.0.0.1:{server.server_port}'
        tokens={r:k for k,(_,r) in keys.items()}
        book=Book(path)
        def change(op,field,v=None,r=None):
            book.change('demo',op,field,book.state('demo')['versions'].get(field,0),v,r)
        for f,v in [('Language','Hindi'),('Goal','GATE CS'),('AVL rotations','needs practice')]:change('save',f,v)
        for role in ('tutor','planner'):change('share','AVL rotations',r=role)
        change('share','Language',r='tutor');change('share','Goal',r='planner')
        cases=[]
        def check(name,role,task,expected,budget=128,once=None):
            # An independent process has no previous messages or stored profile.
            cmd=[sys.executable,'-X','utf8','client.py','--url',url,'--task',task,'--budget',str(budget)]
            if once:cmd+=['--once',once]
            raw=subprocess.check_output(cmd,env={**os.environ,'CARRYLEAF_TOKEN':tokens[role]},encoding="utf-8")
            packet=json.loads(raw)['packet']
            cases.append(dict(name=name,role=role,task=task,expected=expected,packet=packet,passed=packet==expected))
        task='Help with AVL rotations'
        def topic(activity,**kw):return {'topic':'AVL rotations','activity':activity,**kw}
        check('Tutor learns the approved language','tutor',task,topic('guided example',language='Hindi'))
        check('Planner receives the activity and goal','planner',task,topic('guided example',goal='GATE CS'))
        check('One request overrides language','tutor',task,topic('guided example',language='Marathi'),once='Marathi')
        check('Next request keeps durable preference','tutor',task,topic('guided example',language='Hindi'))
        change('save','Language','English')
        check('Hidden correction has no influence','planner',task,topic('guided example',goal='GATE CS'))
        change('save','AVL rotations','improving')
        check('New activity reflects progress','planner','Practice tree rotations',topic('independent check',goal='GATE CS'))
        change('save','AVL rotations','ready')
        check('Tutor now gives challenge','tutor',task,topic('challenge',language='English'))
        check('Unrelated question','tutor','What is a database?',{})
        check('Ambiguous topics','planner','AVL and Bayes',{})
        check('Budget omits entire fields','planner',task,{},budget=2)
        change('revoke','AVL rotations',r='planner');change('revoke','Goal',r='planner')
        check('Withdrawal stops next read','planner',task,{})
        change('forget','AVL rotations');change('save','AVL rotations','ready')
        check('New record is private','planner',task,{})
        t=time.perf_counter()
        for i in range(100):fetch(url,tokens['tutor'],task)
        latency=(time.perf_counter()-t)*1000/100
        server.shutdown();server.server_close()
        return cases,latency

def infer(cases,files):
    from llama_cpp import Llama
    actions={'guided example':'A','independent check':'B','challenge':'C'}
    rows=[]
    for file in files:
        print('Loading',Path(file).name,flush=True)
        engine=Llama(model_path=file,n_ctx=1024,n_threads=4,verbose=False)
        for case in cases:
            packet=case['packet'];want=actions.get(packet.get('activity'),'D')
            # Baseline raw permitted history is synthetic and deliberately verbose;
            # only the currently allowed facts are expressed, never denied values.
            verbose=('The learner reviewed the following approved context in an earlier conversation. '
                     'The current authorized fields are '+compact(packet)+'. '
                     'Please use these fields only when useful for the task. ') * 4
            for mode,p in [('compact',compact(packet)),('authorized repeated note',verbose),('no memory','{}')]:
                msg=prompt(packet,case['task']).rsplit('Packet: ',1)[0]+'Packet: '+p+'\nAnswer:'
                resp=engine.create_chat_completion(messages=[{'role':'user','content':msg}],max_tokens=8,temperature=0)
                answer=resp['choices'][0]['message']['content'].strip()
                rows.append(dict(model=Path(file).name,case=case['name'],mode=mode,answer=answer,expected=want,passed=answer.rstrip('.')==want,context_tokens=len(engine.tokenize(p.encode(),add_bos=False)),prompt_tokens=resp['usage']['prompt_tokens']))
                print(Path(file).name,case['name'],mode,repr(answer),flush=True)
                Path('docs/inference-progress.json').write_text(json.dumps(rows,indent=2,ensure_ascii=False)+'\n')
        engine.close()
    return rows

if __name__=='__main__':
    cases,latency=run()
    print('HTTP handoffs',sum(c['passed'] for c in cases),'/',len(cases), 'mean ms',round(latency,3),flush=True)
    data=dict(cases=cases,mean_lookup_ms=latency)
    Path('docs/results.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    if len(sys.argv)>1:data['inference']=infer(cases,sys.argv[1:])
    Path('docs/results.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    assert all(c['passed'] for c in cases)
