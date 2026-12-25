"""Small original practice bank and deterministic, evidence-based review policy.

No grades are inferred from chat. A result is recorded only on explicit consent.
"""
from datetime import datetime, timezone
import time

# Correct index, explanation and hints remain server-side until submission.
BANK = {
    'AVL rotations': [
        ('avl-ll', 'A node is left-heavy by 2 and its left child is left-heavy. Which rotation restores balance?',
         ['Right rotation at the node', 'Left rotation at the node', 'Left-right double rotation', 'No rotation'], 0,
         'An LL imbalance is corrected by a single right rotation.', 'Think about moving the heavy subtree upward.'),
        ('avl-lr', 'Insert 30, 10, then 20 into an empty AVL tree. What becomes the root after rebalancing?',
         ['10', '20', '30', 'The tree remains unbalanced'], 1,
         'This is a left-right case: rotate left at 10, then right at 30.', 'The median key should be the root.'),
        ('avl-height', 'An AVL node has left and right subtree heights 4 and 5. Is that node locally balanced?',
         ['No; any mismatch is invalid', 'No; the difference is 2', 'Yes; the absolute difference is 1', 'Cannot tell without keys'], 2,
         'The balance factor has absolute value 1, which is permitted.', 'AVL permits a height difference of at most one.'),
        ('avl-rl', 'A root 10 has right child 30, whose left child is 20. Which rebalancing operation is required?',
         ['Single right', 'Single left', 'Left-right', 'Right-left'], 3,
         'Rotate right at 30 and then left at 10. This resolves the right-left imbalance.', 'The heavy path first goes right, then left.')
    ],
    'Shortest paths': [
        ('sp-weight', 'Which condition is required for the usual Dijkstra algorithm to be correct?',
         ['All edges have nonnegative weights', 'All edges are directed', 'The graph contains a cycle', 'Every weight equals 1'], 0,
         'Dijkstra settles minimum tentative distances; negative edges can invalidate that assumption.', 'Can a settled distance decrease through a later negative edge?'),
        ('sp-compare', 'Edges A→B cost 5, A→C cost 2, and C→B cost 1. What is the shortest cost from A to B?',
         ['5', '3', '2', '7'], 1, 'A→C→B costs 2 + 1 = 3, better than the direct edge.', 'Compare both available paths.'),
        ('sp-negative', 'Which algorithm can find single-source shortest paths with negative edges when no reachable negative cycle exists?',
         ['Breadth-first search', 'Prim', 'Bellman–Ford', 'Ordinary Dijkstra'], 2,
         'Bellman–Ford repeatedly relaxes edges and can detect reachable negative cycles.', 'It relaxes all edges repeatedly.'),
        ('sp-bfs', 'In an unweighted graph, which method minimizes the number of edges between a source and all reachable vertices?',
         ['Depth-first search', 'Kruskal', 'Topological sorting for any graph', 'Breadth-first search'], 3,
         'BFS visits vertices in increasing distance layers.', 'Think of the frontier by distance.')
    ],
    'Bayes rule': [
        ('bayes-formula','Which expression equals P(A | B) when P(B) > 0?',
         ['P(B | A) P(A) / P(B)', 'P(A) / P(B | A)', 'P(A) P(B)', 'P(B | A) / P(A)'],0,
         'Bayes rule reverses the conditional using the prior and marginal evidence.', 'Start with the joint probability P(A ∩ B).'),
        ('bayes-numeric','P(A)=0.2, P(B|A)=0.5, and P(B)=0.25. What is P(A|B)?',
         ['0.1','0.4','0.8','0.25'],1,
         'Multiply 0.5 by 0.2, then divide by 0.25: 0.4.', 'Divide joint probability by P(B).'),
        ('bayes-prior','If A and B are independent and P(B)>0, what is P(A|B)?',
         ['0','P(B)','P(A)','1'],2,
         'Independence means observing B does not change the probability of A.', 'Independence makes the conditional equal the marginal.'),
        ('bayes-total','A and not-A partition the sample space. Which expression gives P(B)?',
         ['P(B|A)+P(B|not A)','P(A)P(B)','P(A|B)P(B)','P(B|A)P(A)+P(B|not A)P(not A)'],3,
         'The law of total probability sums weighted probabilities over the partition.', 'Weight each conditional by its own prior.')
    ],
}
BANK.update({
 'SQL joins': [
  ('sql-inner','Which join returns only matching rows from both tables?', ['INNER JOIN','LEFT JOIN','FULL OUTER JOIN','CROSS JOIN'],0,'INNER JOIN requires the join predicate to be true.','Only matched pairs are retained.'),
  ('sql-left','A left table has 10 rows. Each row matches at most one right row. How many rows does a LEFT JOIN return?', ['0','10','At most 9','Always 20'],1,'Every left row is retained; unmatched right columns are NULL.','Every left row appears exactly once here.'),
  ('sql-null','An unmatched right row in a LEFT JOIN produces what for a right-table column?', ['Zero','Empty string','NULL','The previous row value'],2,'The missing right-side values are represented by NULL.','A missing value has a distinct SQL marker.'),
  ('sql-cross','A CROSS JOIN combines 5 rows and 4 rows. How many output rows?', ['4','5','9','20'],3,'The Cartesian product contains 5 × 4 = 20 pairs.','Every row is paired with every other row.')
 ],
 'CPU scheduling': [
  ('cpu-rr','Which scheduler gives ready processes a time quantum in cyclic order?', ['Round robin','FCFS','Nonpreemptive SJF','Priority without preemption'],0,'Round robin rotates through the ready queue after each quantum.','Think of cycling through a queue.'),
  ('cpu-wait','A process arrives at time 0, runs for 4 units and finishes at time 7. With no I/O, what is its waiting time?', ['7','3','4','11'],1,'Waiting = completion − arrival − CPU burst = 3.','Subtract time spent on the CPU from elapsed time.'),
  ('cpu-response','What does response time measure?', ['Arrival to completion','Total CPU time','Arrival to first scheduled execution','Number of context switches'],2,'Response time measures how long until a process first receives CPU service.','Think of the first response rather than completion.'),
  ('cpu-sjf','Which scheduling policy minimizes average waiting time when all jobs arrive together and their burst lengths are known?', ['Round robin with any quantum','Longest job first','Random','Shortest job first'],3,'SJF runs shorter bursts before longer ones, reducing accumulated waiting.','Consider how many jobs wait behind a long one.')
 ],
 'Deadlocks': [
  ('deadlock-cycle','In a single-instance resource allocation graph, which structure indicates deadlock?', ['A directed cycle','An isolated vertex','A path of length one','A tree'],0,'A cycle represents each process waiting on a resource held by another process in the cycle.','Follow the waiting relationships.'),
  ('deadlock-hold','Which Coffman condition means a process holds one resource while requesting another?', ['Mutual exclusion','Hold and wait','No preemption','Circular wait'],1,'Hold and wait describes retaining resources while requesting additional resources.','The name describes both activities.'),
  ('deadlock-order','Requiring all resources to be acquired in a fixed global order prevents which condition?', ['Mutual exclusion','Hold and wait','Circular wait','All resource use'],2,'A strict global order makes a circular dependency impossible.','A cycle would require going backwards in the order.'),
  ('deadlock-banker','Banker’s algorithm tries to maintain what property?', ['Maximum CPU utilization','Shortest execution time','No locks anywhere','A safe allocation state'],3,'A safe state has a sequence in which all processes can finish under their declared maximum needs.','Think of whether every process can eventually complete.')
 ],
 'Quantum gates': [
  ('q-x','What is the result of applying Pauli X to |0⟩?', ['|1⟩','|0⟩','−|0⟩','(|0⟩+|1⟩)/√2'],0,'X exchanges the computational basis states |0⟩ and |1⟩.','The X gate acts as a bit flip.'),
  ('q-h','Apply Hadamard to |0⟩. Which state results?', ['|1⟩','(|0⟩+|1⟩)/√2','(|0⟩−|1⟩)/√2','−|1⟩'],1,'H maps |0⟩ to the equal positive superposition.','Both basis amplitudes equal 1/√2.'),
  ('q-z','What does Pauli Z do to |1⟩?', ['Maps to |0⟩','Maps to |1⟩ unchanged','Maps to −|1⟩','Creates entanglement'],2,'Z applies a negative phase to |1⟩ and leaves |0⟩ unchanged.','Z is diagonal in the computational basis.'),
  ('q-cnot','Apply CNOT to |10⟩, with the first qubit as control. What is the output?', ['|00⟩','|10⟩','|01⟩','|11⟩'],3,'Control is 1, so CNOT flips the target from 0 to 1.','Only the target flips when the control is 1.')
 ]
})
QUESTIONS = {q[0]:(topic,q) for topic,rows in BANK.items() for q in rows}

def question(topic, index):
    if topic not in BANK or type(index) is not int or not 0 <= index < len(BANK[topic]):
        raise ValueError('Unknown question')
    q=BANK[topic][index]
    return {'id':q[0],'topic':topic,'prompt':q[1],'options':q[2],'hint':q[5],
            'index':index,'count':len(BANK[topic])}

def grade(qid, selection, assisted):
    if qid not in QUESTIONS or type(selection) is not int or not 0<=selection<4 or type(assisted) is not bool:
        raise ValueError('Invalid answer')
    topic,q=QUESTIONS[qid]
    return dict(topic=topic,question=qid,correct=selection==q[3],answer=q[3],explanation=q[4],assisted=assisted)

def recommendation(rows, now=None):
    """Only latest unaided attempt per distinct question counts toward coverage.
    A wrong/later assisted attempt doesn't convert self-report into mastery.
    Spacing is a transparent heuristic rather than validated RL.
    """
    now=int(time.time()) if now is None else now
    latest={}
    for row in rows:
        if not row['assisted']:latest[row['question']]=row
    correct=sum(bool(r['correct']) for r in latest.values())
    count=len(latest)
    last=rows[-1]['stamp'] if rows else None
    if count>=3 and correct==count:
        status='ready';days=7
    elif correct>=1 and correct>=count/2:
        status='improving';days=3
    else:
        status='needs practice';days=1
    due=last+days*86400 if last is not None else None
    return dict(attempts=len(rows),independent=count,correct=correct,
                recommendation=status if count else None,interval_days=days if rows else None,
                due=due,review_due=bool(due is not None and due<=now))
