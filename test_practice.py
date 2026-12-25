import json, tempfile, threading, unittest, urllib.request, urllib.error
from pathlib import Path
from carry import Book,Conflict
from practice import question,grade,recommendation
from server import create_server

class Practice(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.book=Book(Path(self.tmp.name)/'a.db')
        self.srv,_=create_server(self.book.path,identities={'o':('student','owner'),'o2':('other','owner'),'t':('student','tutor'),'p':('student','planner')})
        threading.Thread(target=self.srv.serve_forever,daemon=True).start()
        self.edit('save','needs practice')
    def tearDown(self):
        self.srv.shutdown();self.srv.server_close();self.tmp.cleanup()
    def edit(self,op,value=None,role=None):
        field='AVL rotations'; self.book.change('student',op,field,self.book.state('student')['versions'].get(field,0),value,role)
    def api(self,route,data={},token='o'):
        req=urllib.request.Request(f'http://127.0.0.1:{self.srv.server_port}/api/{route}',data=json.dumps(data).encode(),headers={'Content-Type':'application/json','Authorization':'Bearer '+token})
        try:
            with urllib.request.urlopen(req,timeout=4) as r:return r.status,json.load(r)
        except urllib.error.HTTPError as e:return e.code,json.load(e)
    def answer(self,i=0,selection=None,assisted=False,private=False):
        q=question('AVL rotations',i)
        return self.api('practice/grade',dict(id=q['id'],selection=i if selection is None else selection,assisted=assisted,private=private))[1]
    def save(self,r):return self.api('practice/save',{'receipt':r['receipt']})
    def test_question_no_answer(self):
        q=question('AVL rotations',0);self.assertNotIn('answer',q);self.assertEqual(len(q['options']),4)
    def test_private_no_db_touch(self):
        state=self.book.state('student');e=self.book.evidence('student')
        r=self.answer(private=True);self.assertTrue(r['correct']);self.assertIsNone(r['receipt'])
        self.assertEqual(state,self.book.state('student'));self.assertEqual(e,self.book.evidence('student'))
    def test_consent_and_handoff(self):
        self.edit('share',role='planner')
        for i in range(3):self.assertEqual(self.save(self.answer(i))[0],200)
        e=self.book.evidence('student')['AVL rotations']
        self.assertEqual(e['recommendation'],'ready');self.assertEqual(e['independent'],3)
        self.assertEqual(self.book.packet('student','planner','AVL')['activity'],'guided example')
        rev=self.book.state('student')['versions']['AVL rotations']
        self.assertEqual(self.api('practice/approve',dict(field='AVL rotations',rev=rev,expected='ready'))[0],200)
        self.assertEqual(self.book.packet('student','planner','AVL')['activity'],'challenge')
    def test_duplicate_and_tamper(self):
        r=self.answer();self.assertEqual(self.save(r)[0],200);self.assertEqual(self.save(r)[0],409)
        self.assertEqual(self.api('practice/save',{'receipt':r['receipt']+'x'})[0],400)
        self.assertEqual(self.api('practice/save',{'receipt':r['receipt']},'o2')[0],400)
    def test_guide_owner_required(self):
        data=dict(source='local',message='Explain AVL',confirm=False)
        self.assertEqual(self.api('guide',data,'t')[0],403)
        self.assertEqual(self.api('guide',data,'p')[0],403)
        self.assertEqual(self.api('guide',data)[0],400)
        self.assertEqual(self.api('guide',data,'unknown')[0],401)
    def test_workspace_tools_owner_only(self):
        for route in ('search','files/extract'):
            self.assertEqual(self.api(route,{},'t')[0],403)
            self.assertEqual(self.api(route,{},'p')[0],403)
            self.assertEqual(self.api(route,{},'o')[0],400)
    def test_shared_agent_cannot_grade(self):
        self.assertEqual(self.api('practice/evidence',{},'t')[0],403)
        self.assertEqual(self.api('practice/grade',{},'p')[0],403)
    def test_forget_and_replay(self):
        self.save(self.answer());r=self.answer(1)
        self.edit('forget');self.assertEqual(self.book.evidence('student')['AVL rotations']['attempts'],0)
        self.edit('save','needs practice');self.assertEqual(self.save(r)[0],409)
    def test_repeat_and_assisted(self):
        for _ in range(3):self.save(self.answer())
        self.save(self.answer(1,assisted=True))
        e=self.book.evidence('student')['AVL rotations'];self.assertEqual(e['independent'],1);self.assertEqual(e['recommendation'],'improving')
    def test_withhold_preview(self):
        self.edit('share',role='planner')
        p=self.api('preview',dict(role='planner',task='AVL',withheld='AVL rotations'))[1]
        self.assertEqual(p['packet'],{});self.assertEqual(self.book.packet('student','planner','AVL')['activity'],'guided example')
        self.assertEqual(self.api('run',dict(role='planner',task='AVL',withheld='AVL rotations'))[0],400)
    def test_review_due(self):
        r=recommendation([dict(question='avl-ll',assisted=False,correct=True,stamp=100)],now=100+4*86400)
        self.assertTrue(r['review_due']);self.assertEqual(r['interval_days'],3)
    def test_stale_approval(self):
        self.save(self.answer()); rev=self.book.state('student')['versions']['AVL rotations']
        self.edit('save','ready')
        self.assertEqual(self.api('practice/approve',dict(field='AVL rotations',rev=rev,expected='improving'))[0],409)
    def test_once_exactly_one_concurrent_read(self):
        self.edit('save','ready')
        rev=self.book.state('student')['versions']['AVL rotations']
        grant=self.api('grant-once',dict(field='AVL rotations',role='planner',topic='AVL rotations',rev=rev))[1]['grant']
        self.assertEqual(self.book.packet('student','tutor','AVL',grant=grant),{})
        self.assertEqual(self.book.packet('student','planner','Bayes',grant=grant),{})
        self.assertEqual(self.book.packet('student','planner','AVL',2,grant=grant),{})
        self.assertEqual(self.book.packet('student','planner','AVL',preview=True,grant=grant)['packet']['activity'],'challenge')
        outputs=[]
        def attempt():outputs.append(self.book.packet('student','planner','AVL',grant=grant))
        threads=[threading.Thread(target=attempt) for _ in range(8)]
        for t in threads:t.start()
        for t in threads:t.join()
        self.assertEqual(sum(bool(x) for x in outputs),1)
        self.assertEqual(self.book.packet('student','planner','AVL',grant=grant),{})
    def test_once_correction_cancels(self):
        rev=self.book.state('student')['versions']['AVL rotations']
        g=self.book.issue_once('student','AVL rotations','planner','AVL rotations',rev)['grant']
        self.edit('save','ready')
        self.assertEqual(self.book.packet('student','planner','AVL',grant=g),{})
    def test_once_withdrawal_cancels(self):
        rev=self.book.state('student')['versions']['AVL rotations']
        g=self.book.issue_once('student','AVL rotations','planner','AVL rotations',rev)['grant']
        self.edit('revoke',role='planner')
        self.assertEqual(self.book.packet('student','planner','AVL',grant=g),{})
    def test_agent_executes_only_authorized_activity(self):
        self.edit('share',role='planner')
        a=self.api('agent',{'task':'AVL'},'p')[1]
        self.assertEqual(a['output']['review_in_days'],1)
        self.book.change('student','save','Language',0,'Hindi')
        b=self.api('agent',{'task':'AVL'},'p')[1]
        self.assertEqual(a,b)
        self.edit('save','ready')
        c=self.api('agent',{'task':'AVL'},'p')[1]
        self.assertEqual(c['output']['review_in_days'],7)
        t=self.api('agent',{'task':'AVL'},'t')[1]
        self.assertFalse(t['output']['personalized']);self.assertEqual(t['packet'],{})
        self.assertNotIn('goal',t['output'])
        self.assertNotIn('answer',t['output'])
    def test_once_owner_cancellation_does_not_revoke_durable(self):
        rev=self.book.state('student')['versions']['AVL rotations']
        g=self.book.issue_once('student','AVL rotations','planner','AVL rotations',rev)['grant']
        self.assertFalse(self.book.cancel_once('other',g)['cancelled'])
        self.edit('share',role='planner')
        self.book.cancel_once('student',g)
        self.assertEqual(self.book.packet('student','planner','AVL')['activity'],'guided example')
    def test_question_catalog_matches_topics(self):
        from carry import TOPICS,subject
        from practice import BANK
        self.assertEqual(set(TOPICS),set(BANK))
        for topic,questions in BANK.items():
            self.assertEqual(subject(topic),topic)
            for i,row in enumerate(questions):
                q=question(topic,i)
                self.assertTrue(grade(q['id'],row[3],False)['correct'])
                self.assertNotIn('answer',q)
    def test_independent_agent_processes(self):
        import subprocess,sys,os
        self.edit('share',role='planner')
        self.edit('share',role='tutor')
        self.book.change('student','save','Language',0,'Hindi')
        self.book.change('student','share','Language',1,role='tutor')
        url=f'http://127.0.0.1:{self.srv.server_port}'
        def run(token):
            return json.loads(subprocess.check_output([sys.executable,'-X','utf8','client.py','--url',url,'--task','AVL','--agent'],env={**os.environ,'CARRYLEAF_TOKEN':token},encoding="utf-8",timeout=10))
        t,p=run('t'),run('p')
        self.assertEqual(t['output']['kind'],'exercise')
        self.assertEqual(p['output']['kind'],'plan')
        self.assertEqual(t['packet']['language'],'Hindi')
        self.assertNotIn('language',p['packet'])
        self.assertNotIn('language',p['output'])
    def test_portability_does_not_export_permissions(self):
        self.edit('share',role='planner');self.save(self.answer())
        archive=self.api('export')[1];self.assertEqual(archive,{'format':'carryleaf-memory-v1','facts':[{'field':'AVL rotations','value':'needs practice'}]})
        self.assertEqual(self.api('export',{},'t')[0],403)
        imported=self.api('import',{'data':archive},'o2')[1]
        self.assertEqual(imported[0]['rev'],0)
        self.assertEqual(self.book.state('other')['facts'],{})
        self.book.change('other','save',imported[0]['field'],imported[0]['rev'],imported[0]['value'])
        self.assertEqual(self.book.packet('other','planner','AVL'),{})
    def test_import_rejects_duplicate_and_permission_metadata(self):
        f={'field':'AVL rotations','value':'ready'}
        for facts in [[f,f],[dict(f,shared=['planner'])]]:
            self.assertEqual(self.api('import',{'data':{'format':'carryleaf-memory-v1','facts':facts}})[0],400)
if __name__=='__main__':unittest.main()
