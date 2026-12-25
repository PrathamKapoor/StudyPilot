"""Each reader opens the SQLite store in its own process."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from memory import Memory, extract

def read(path, client, person='learner', topic='AVL rotations'):
    data = subprocess.check_output([sys.executable, "-X", "utf8", str(Path(__file__).resolve()),
                                    str(path), client, person, topic], encoding="utf-8")
    return json.loads(data)

def run(path):
    db = Memory(path)
    learner = 'learner'
    language, hindi = extract('I prefer Hindi explanations.')
    topic, issue = extract('I struggle with AVL rotations.')
    version = db.write(learner, language, hindi, 0)
    rotation = db.write(learner, topic, issue, 0)
    db.share(learner,'tutor',language,True)
    db.share(learner,'planner',topic,True)
    def verify(label, client, expected):
        actual = read(path,client)
        if actual != expected:
            raise RuntimeError((label,actual,expected))
        print(f'{label:33}  {json.dumps(actual,ensure_ascii=False)}')
    verify('Tutor, preference only','tutor',{language:'Hindi'})
    verify('Planner, topic only','planner',{topic:issue})
    db.share(learner,'planner',language,True)
    verify('Planner after permission','planner',{topic:issue,language:'Hindi'})
    change = db.write(learner, language, 'English', version)
    verify('Tutor after correction','tutor',{language:'English'})
    verify('Planner after correction','planner',{language:'English',topic:issue})
    db.write(learner,topic,None,rotation)
    verify('Planner after forgetting topic','planner',{language:'English'})
    db.share(learner,'planner',language,False)
    verify('Planner after revocation','planner',{})
    db.write(learner,language,None,change)
    verify('Tutor after deletion','tutor',{})

if __name__=='__main__':
    if len(sys.argv)==5:
        _, path, client, person, topic = sys.argv
        print(json.dumps(Memory(path).context(person,client,topic)))
    elif len(sys.argv)==1:
        with tempfile.TemporaryDirectory() as temp:
            run(Path(temp)/'study.sqlite')
    else:
        raise SystemExit('Use python demo.py')
