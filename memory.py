"""Small local PS08 experiment. All callers are trusted test programs."""
import json
import re
import sqlite3
from contextlib import closing

def extract(turn):
    """Extract only a few explicit durable statements. Ignore everything else."""
    turn = turn.strip().rstrip('.')
    if re.search(r'\b(today|tonight|for now|this session|this time|temporarily)\b', turn, re.I):
        return None
    patterns = (
        (r'I prefer (English|Hindi|Marathi) explanations', 'language'),
        (r'I am preparing for (GATE CS|GATE DA|CAT)', 'goal'),
        (r'I (?:struggle with|need practice on) ([\w -]{2,55})', 'practice'),
    )
    for pattern, kind in patterns:
        match = re.fullmatch(pattern, turn, re.I)
        if match:
            value = ' '.join(match[1].split())
            if kind == 'practice':
                return ('topic/' + value.casefold(), 'needs practice')
            return (kind, value)
    return None

def valid(key):
    return key in ('language', 'goal') or re.fullmatch(r'topic/[\w -]{2,55}',key)

class Memory:
    def __init__(self, path):
        self.path = path
        with closing(sqlite3.connect(path)) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS facts(
                  revision INTEGER PRIMARY KEY AUTOINCREMENT, person TEXT NOT NULL,
                  k TEXT NOT NULL, value TEXT NOT NULL, UNIQUE(person,k));
                CREATE TABLE IF NOT EXISTS grants(
                  person TEXT NOT NULL, client TEXT NOT NULL, k TEXT NOT NULL,
                  PRIMARY KEY(person,client,k));
            """)

    def write(self, person, key, value, expected):
        """Owner edit. Use expected=0 for creation. Pass None to forget."""
        if not person or not valid(key):
            raise ValueError("Unknown memory key or missing learner")
        if value is not None and (not isinstance(value,str) or not value.strip() or len(value)>96):
            raise ValueError("Invalid memory value")
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT revision FROM facts WHERE person=? AND k=?',(person,key)).fetchone()
            if (row[0] if row else 0) != expected:
                raise ValueError("Stale revision")
            if value is None:
                if not row:
                    raise ValueError("No fact to forget")
                db.execute('DELETE FROM grants WHERE person=? AND k=?',(person,key))
                db.execute('DELETE FROM facts WHERE person=? AND k=?',(person,key))
                return None
            # A fresh ID prevents old revisions matching a re-created topic.
            return db.execute('INSERT OR REPLACE INTO facts(person,k,value) VALUES (?,?,?)',
                              (person,key,value)).lastrowid

    def inspect(self,person):
        with closing(sqlite3.connect(self.path)) as db:
            return db.execute("SELECT k,value,revision FROM facts WHERE person=? ORDER BY k",
                              (person,)).fetchall()

    def share(self, person, client, key, allow):
        with closing(sqlite3.connect(self.path)) as db, db:
            if not allow:
                db.execute('DELETE FROM grants WHERE person=? AND client=? AND k=?',(person,client,key))
                return
            result = db.execute("""INSERT OR REPLACE INTO grants
                    SELECT person,?,k FROM facts WHERE person=? AND k=? AND value IS NOT NULL""",
                    (client,person,key))
            if not result.rowcount:
                raise ValueError("Missing or forgotten fact")

    def context(self, person, client, topic, budget=150):
        """Return only explicitly granted, currently relevant facts in compact JSON."""
        if budget < 2:
            raise ValueError("Budget must accommodate an empty object")
        result = {}
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute('BEGIN')
            for key in ('topic/'+' '.join(topic.casefold().split()), 'language', 'goal'):
                row = db.execute("""SELECT value FROM facts JOIN grants USING(person,k)
                    WHERE person=? AND client=? AND k=? AND value IS NOT NULL""",
                    (person,client,key)).fetchone()
                if row:
                    candidate = {**result,key:row[0]}
                    if len(json.dumps(candidate,separators=(',',':')).encode())<=budget:
                        result=candidate
        return result
