from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from demo import read, run
from memory import Memory, extract

class MemoryChecks(unittest.TestCase):
    def setUp(self):
        t=TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.path=Path(t.name)/'study.sqlite'
        self.m=Memory(self.path)
        self.key='topic/avl rotations'
        self.v=self.m.write('a',self.key,'needs practice',0)
        self.m.share('a','planner',self.key,True)

    def test_processes(self):
        run(self.path)

    def test_transient(self):
        for sentence in ['I prefer Hindi explanations today.', 'I struggle with graphs for now.', 'Hello']:
            self.assertIsNone(extract(sentence))
        self.assertEqual(extract('I am preparing for GATE CS.'),('goal','GATE CS'))

    def test_unrelated(self):
        self.assertEqual(read(self.path,'planner','a','recursion'),{})

    def test_unapproved(self):
        self.assertEqual(read(self.path,'tutor','a'),{})

    def test_other_learner(self):
        self.assertEqual(read(self.path,'planner','b'),{})

    def test_budget(self):
        self.assertEqual(self.m.context('a','planner','AVL rotations',8),{})

    def test_correction_conflict(self):
        self.m.write('a',self.key,'understood',self.v)
        with self.assertRaises(ValueError):
            self.m.write('a',self.key,'outdated',self.v)
        self.assertEqual(read(self.path,'planner','a'),{self.key:'understood'})

    def test_forget_and_relearn(self):
        self.m.write('a',self.key,None,self.v)
        self.assertEqual(self.m.inspect('a'),[])
        with self.assertRaises(ValueError):
            self.m.share('a','planner',self.key,True)
        new=self.m.write('a',self.key,'understood',0)
        self.assertNotEqual(self.v,new)
        with self.assertRaises(ValueError):
            self.m.write('a',self.key,'stale',self.v)
        self.assertEqual(read(self.path,'planner','a'),{})
