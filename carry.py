"""Carryleaf policy engine. Never pass raw input or omission reasons to a client."""
from contextlib import contextmanager
import json
import re
import sqlite3
import time
import hashlib
import secrets
from practice import recommendation, QUESTIONS

LANG = ['Hindi', 'English', 'Marathi']
GOALS = ['GATE CS', 'GATE DA', 'CAT']
STATES = ['needs practice', 'improving', 'ready']
TOPICS = {
    'AVL rotations': r'\b(?:avl(?: rotations?)?|tree rotations?|left right rotation|right left rotation)\b',
    'Shortest paths': r'\b(?:dijkstra|shortest paths?|weighted routes?)\b',
    'Bayes rule': r'\b(?:bayes(?:ian)?(?: rule| theorem)?|conditional probability|posterior probability)\b',
    'SQL joins': r'\b(?:sql joins?|inner joins?|left joins?|outer joins?)\b',
    'CPU scheduling': r'\b(?:cpu scheduling|round robin|shortest job first|process scheduling)\b',
    'Deadlocks': r'\b(?:deadlocks?|banker.s algorithm|circular wait)\b',
    'Quantum gates': r'\b(?:quantum gates?|hadamard gate|pauli gates?|cnot gate)\b'
}
OPTIONS = {'Language': LANG, 'Goal': GOALS, **{k: STATES for k in TOPICS}}
ROLES = {'tutor': ['Language', *TOPICS], 'planner': ['Goal', *TOPICS]}
ACTIONS = dict(zip(STATES, ['guided example', 'independent check', 'challenge']))


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':'))


def subject(text):
    text = re.sub(r"[-']", " ", text.lower())
    matches = [k for k, pat in TOPICS.items() if re.search(pat, text)]
    return matches[0] if len(matches) == 1 else None


def extract(text):
    results = []
    for raw in re.split(r'[.;!?\n]+|,\s+|\s+and\s+(?=I )', text, flags=re.I):
        clause = ' '.join(raw.split()).lower()
        if not clause:
            continue
        short = bool(re.search(r'\b(today|tonight|this time|for now|this session|once|temporarily)\b', clause))
        clean = re.sub(r'\b(today|tonight|this time|for now|this session|once|temporarily)\b', '', clause).strip()
        found = None
        for language in LANG:
            if re.fullmatch(r'(?:i prefer |use |explain in |i now prefer )'+language.lower()+r'(?: explanations)?', clean):
                found = ('Language', language)
        if not short:
            for goal in GOALS:
                if clean in ('i am preparing for '+goal.lower(), "i'm preparing for "+goal.lower()):
                    found = ('Goal', goal)
            for prefix, state in [('i struggle with ', STATES[0]), ('i need practice on ', STATES[0]),
                                  ('i am improving at ', STATES[1]), ('i understand ', STATES[2]),
                                  ('i am ready for ', STATES[2])]:
                if clean.startswith(prefix):
                    value = clean[len(prefix):].replace('-', ' ')
                    for topic, pattern in TOPICS.items():
                        if re.fullmatch(pattern, value):
                            found = (topic, state)
        if found:
            results.append(dict(field=found[0], value=found[1], once=short))
    return results


class Conflict(Exception):
    pass


class Book:
    def __init__(self, path):
        self.path = path
        with self.db() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS facts(
              id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT, field TEXT,
              value TEXT NOT NULL, updated INTEGER, UNIQUE(owner,field));
            CREATE TABLE IF NOT EXISTS revisions(owner TEXT,field TEXT,rev INTEGER,PRIMARY KEY(owner,field));
            CREATE TABLE IF NOT EXISTS grants(owner TEXT,field TEXT,role TEXT,
              PRIMARY KEY(owner,field,role));
            CREATE TABLE IF NOT EXISTS one_grants(digest TEXT PRIMARY KEY, owner TEXT, field TEXT, role TEXT, topic TEXT, rev INTEGER, expires INTEGER);
            CREATE TABLE IF NOT EXISTS evidence(owner TEXT, field TEXT, question TEXT, correct INTEGER, assisted INTEGER,
              stamp INTEGER, receipt TEXT UNIQUE);
            CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,owner TEXT,
              action TEXT, role TEXT, n INTEGER, stamp INTEGER);
            """)

    @contextmanager
    def db(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        try:
            with db:
                db.execute('BEGIN IMMEDIATE')
                yield db
        finally:
            db.close()

    def log(self, db, owner, action, role='owner', n=1):
        db.execute('INSERT INTO events(owner,action,role,n,stamp) VALUES(?,?,?,?,?)',
                   (owner, action, role, n, int(time.time())))
        db.execute('DELETE FROM events WHERE owner=? AND id NOT IN '
                   '(SELECT id FROM events WHERE owner=? ORDER BY id DESC LIMIT 40)', (owner, owner))

    def change(self, owner, op, field, rev, value=None, role=None):
        if field not in OPTIONS or type(rev) is not int:
            raise ValueError()
        with self.db() as db:
            key = (owner, field)
            current = db.execute('SELECT id FROM facts WHERE owner=? AND field=?', key).fetchone()
            last = db.execute('SELECT rev FROM revisions WHERE owner=? AND field=?',key).fetchone()
            if rev != (last[0] if last else 0):
                raise Conflict()
            if op == 'save' and value in OPTIONS[field]:
                db.execute('INSERT OR REPLACE INTO facts(owner,field,value,updated) VALUES(?,?,?,?)',
                           (*key, value, int(time.time())))
            elif current and op == 'forget':
                db.execute('DELETE FROM evidence WHERE owner=? AND field=?', key)
                db.execute('DELETE FROM grants WHERE owner=? AND field=?', key)
                db.execute('DELETE FROM facts WHERE owner=? AND field=?', key)
            elif current and op in ('share','revoke') and field in ROLES.get(role, []):
                if op == 'share':
                    db.execute('INSERT OR IGNORE INTO grants VALUES(?,?,?)', (*key, role))
                else:
                    db.execute('DELETE FROM grants WHERE owner=? AND field=? AND role=?', (*key, role))
                # Even a permissions change invalidates old edit dialogs.
                db.execute('INSERT OR REPLACE INTO facts(owner,field,value,updated) '
                           'SELECT owner,field,value,updated FROM facts WHERE owner=? AND field=?', key)
            else:
                raise ValueError()
            db.execute('DELETE FROM one_grants WHERE owner=? AND field=?', key)
            db.execute('INSERT OR REPLACE INTO revisions VALUES(?,?,?)', (*key,rev+1))
            self.log(db, owner, op, role if op in ('share','revoke') else 'owner')

    def facts(self, db, owner):
        facts = {r['field']:dict(r) for r in db.execute(
            'SELECT facts.field,value,rev,updated FROM facts JOIN revisions USING(owner,field) WHERE owner=? ORDER BY field', (owner,))}
        for fact in facts.values():
            fact['shared'] = []
        for field, role in db.execute('SELECT field,role FROM grants WHERE owner=? ORDER BY role',(owner,)):
            facts[field]['shared'].append(role)
        return facts

    def state(self, owner):
        with self.db() as db:
            return dict(facts=self.facts(db,owner), versions=dict(db.execute('SELECT field,rev FROM revisions WHERE owner=?',(owner,))), options=OPTIONS, roles=ROLES,
                        topics=list(TOPICS), events=[dict(r) for r in db.execute(
                            'SELECT action,role,n,stamp FROM events WHERE owner=? ORDER BY id DESC LIMIT 8',(owner,))])

    def export_memory(self, owner):
        with self.db() as db:
            facts=self.facts(db,owner)
            return {'format':'carryleaf-memory-v1','facts':[{'field':f['field'],'value':f['value']} for f in facts.values()]}

    def import_candidates(self, owner, data):
        if not isinstance(data,dict) or data.get('format')!='carryleaf-memory-v1' or set(data)!={'format','facts'} or not isinstance(data['facts'],list) or len(data['facts'])>len(OPTIONS):
            raise ValueError()
        seen=set();res=[]
        with self.db() as db:
            facts=self.facts(db,owner)
            versions=dict(db.execute('SELECT field,rev FROM revisions WHERE owner=?',(owner,)))
            for item in data['facts']:
                if not isinstance(item,dict) or set(item)!={'field','value'}:raise ValueError()
                f,v=item['field'],item['value']
                if f in seen or f not in OPTIONS or v not in OPTIONS[f]:raise ValueError()
                seen.add(f)
                if f not in facts or facts[f]['value']!=v:
                    res.append(dict(field=f,value=v,once=False,rev=versions.get(f,0)))
        return res

    def issue_once(self, owner, field, role, topic, rev):
        if field not in ROLES.get(role,[]) or topic not in TOPICS or (field in TOPICS and field!=topic) or type(rev) is not int:raise ValueError()
        token=secrets.token_urlsafe(32)
        with self.db() as db:
            fact=db.execute('SELECT rev FROM facts JOIN revisions USING(owner,field) WHERE owner=? AND field=?',(owner,field)).fetchone()
            if not fact or fact[0]!=rev:raise Conflict()
            if db.execute('SELECT 1 FROM grants WHERE owner=? AND field=? AND role=?',(owner,field,role)).fetchone():raise ValueError()
            db.execute('DELETE FROM one_grants WHERE expires<? OR (owner=? AND field=? AND role=?)',(int(time.time()),owner,field,role))
            db.execute('INSERT INTO one_grants VALUES(?,?,?,?,?,?,?)',(hashlib.sha256(token.encode()).hexdigest(),owner,field,role,topic,rev,int(time.time())+600))
            self.log(db,owner,'issue one-use',role)
        return dict(grant=token,expires_in=600,topic=topic,field=field,role=role)

    def cancel_once(self, owner, token):
        if not isinstance(token,str) or len(token)>128:raise ValueError()
        digest=hashlib.sha256(token.encode()).hexdigest()
        with self.db() as db:
            removed=db.execute('DELETE FROM one_grants WHERE digest=? AND owner=?',(digest,owner)).rowcount
            if removed:self.log(db,owner,'cancel one-use')
        return {'cancelled':bool(removed)}

    def evidence(self, owner):
        with self.db() as db:
            data={}
            for topic in TOPICS:
                rows=[dict(r) for r in db.execute('SELECT question,correct,assisted,stamp FROM evidence WHERE owner=? AND field=? ORDER BY rowid',(owner,topic))]
                data[topic]=recommendation(rows)
            return data

    def record_evidence(self, owner, field, question, correct, assisted, rev, receipt):
        if question not in QUESTIONS or QUESTIONS[question][0]!=field or type(rev) is not int:
            raise ValueError()
        with self.db() as db:
            current=db.execute('SELECT rev FROM facts JOIN revisions USING(owner,field) WHERE owner=? AND field=?',(owner,field)).fetchone()
            if not current or current[0]!=rev:
                raise Conflict()
            try:
                db.execute('INSERT INTO evidence VALUES(?,?,?,?,?,?,?)',(owner,field,question,int(correct),int(assisted),int(time.time()),receipt))
            except sqlite3.IntegrityError:
                raise Conflict()
            self.log(db,owner,'practice evidence')
        return self.evidence(owner)

    def approve_evidence(self, owner, field, rev, expected):
        if field not in TOPICS or type(rev) is not int:raise ValueError()
        with self.db() as db:
            cur=db.execute('SELECT rev FROM facts JOIN revisions USING(owner,field) WHERE owner=? AND field=?',(owner,field)).fetchone()
            if not cur or cur[0]!=rev:raise Conflict()
            rows=[dict(r) for r in db.execute('SELECT question,correct,assisted,stamp FROM evidence WHERE owner=? AND field=? ORDER BY rowid',(owner,field))]
            value=recommendation(rows)['recommendation']
            if value is None or expected!=value:raise Conflict()
            db.execute('UPDATE facts SET value=?,updated=? WHERE owner=? AND field=?',(value,int(time.time()),owner,field))
            db.execute('DELETE FROM one_grants WHERE owner=? AND field=?',(owner,field))
            db.execute('UPDATE revisions SET rev=rev+1 WHERE owner=? AND field=?',(owner,field))
            self.log(db,owner,'approve evidence')
        return self.state(owner)

    def packet(self, owner, role, task, budget=128, once=None, preview=False, withheld=None, grant=None):
        if withheld is not None and (not preview or withheld not in OPTIONS):raise ValueError()
        if not isinstance(role,str) or role not in ROLES or not isinstance(task,str) or len(task)>300:
            raise ValueError()
        if type(budget) is not int or not 2 <= budget <= 2048 or (once is not None and (role!='tutor' or once not in LANG)):
            raise ValueError()
        if grant is not None and (not isinstance(grant,str) or len(grant)>128):raise ValueError()
        topic = subject(task)
        out, why = {}, {}
        with self.db() as db:
            facts = self.facts(db,owner)
            one=None
            if grant and topic:
                digest=hashlib.sha256(grant.encode()).hexdigest()
                one=db.execute('SELECT field,rev FROM one_grants WHERE digest=? AND owner=? AND role=? AND topic=? AND expires>=?',(digest,owner,role,topic,int(time.time()))).fetchone()
            order = [topic, 'Language', 'Goal'] if topic else []
            for field in dict.fromkeys([*order, *facts]):
                if field not in facts:
                    continue
                f = facts[field]
                if field==withheld:
                    why[field] = 'Withheld in this comparison'
                elif field not in order:
                    why[field] = 'Different or unclear topic'
                elif field not in ROLES[role]:
                    why[field] = 'Outside this app’s purpose'
                elif role not in f['shared'] and not (one and one['field']==field and one['rev']==f['rev']):
                    why[field] = 'Private for this app'
                else:
                    value = f['value']
                    if field in TOPICS:
                        pair = {'topic': field, 'activity': ACTIONS[value]}
                    elif field=='Language':
                        pair = {'language':once or value}
                    else:
                        pair = {'goal':value}
                    if len(compact({**out,**pair}).encode()) <= budget:
                        out.update(pair)
                        if one and one['field']==field and one['rev']==f['rev'] and not preview:
                            db.execute('DELETE FROM one_grants WHERE digest=?',(digest,))
                        why[field] = 'One request' if field=='Language' and once else 'Included'
                    else:
                        why[field] = 'Over budget'
            if not preview:
                self.log(db,owner,'read',role,len(out))
                return out
        return dict(packet=out, reasons=why, size=len(compact(out).encode()))
