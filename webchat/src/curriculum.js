// Original introductory course content. Each lesson has a worked example and assessed concept.
const lesson=(title,minutes,objective,body,example,question,choices,correct,explanation)=>({title,minutes,objective,body,example,quiz:{question,choices,correct,explanation}});
export const catalog=[
{id:'ds',title:'Data structures & algorithms',category:'Computer science',description:'Learn to choose structures, reason about complexity and solve problems.',modules:[
 {title:'Foundations',lessons:[
 lesson('Complexity and growth',25,'Compare running times using asymptotic growth.','Big-O describes an upper bound on growth as input size increases. Constant factors can matter in practice, but asymptotic analysis helps compare approaches for large inputs. A sequential scan is O(n); a loop nested over the same input is often O(n²).','Searching 1,024 sorted values by halving the interval needs at most about 11 comparisons, whereas a scan may inspect all 1,024.','Which growth rate best describes doubling the amount of work whenever the input doubles?',['O(1)','O(log n)','O(n)','O(n²)'],2,'Linear work scales proportionally with input size.'),
 lesson('Arrays and linked lists',30,'Select a sequence structure for a workload.','Arrays store indexed items contiguously, allowing constant-time indexed access. Linked lists connect nodes using references. Insertion after a known node can be constant-time, but locating that node may require a linear walk.','A queue can use a linked list with a tail pointer, or a resizable circular array. Compare the overhead and memory access pattern.','Which structure provides constant-time access to an arbitrary index?',['Singly linked list','Array','Binary search tree','Stack implemented with linked nodes'],1,'Arrays compute an address directly from the index.')
 ]},{title:'Trees and search',lessons:[
 lesson('Binary search trees',30,'Explain the ordering invariant and search cost.','A binary search tree stores smaller keys to the left and larger keys to the right for each node. Search follows this invariant. Its cost depends on height: a balanced tree has logarithmic height; a chain can have linear height.','Insert 8, 3, 10, 1. Searching for 1 visits 8, then 3, then 1.','What determines worst-case search time in a binary search tree?',['Number of leaves only','Height of the tree','Value of the smallest key','Order of siblings in memory'],1,'Search follows one root-to-leaf path.'),
 lesson('AVL rotations',35,'Recognize imbalance and explain rotations.','An AVL tree maintains a balance factor (left height minus right height) of −1, 0 or 1 at every node. Insertions and deletions can violate the invariant. Single or double rotations repair it while preserving the search order.','Inserting 30, 20, 10 creates a left-left imbalance at 30. Rotate right around 30, making 20 the root and 10, 30 its children.','Which rotation fixes a left-left case?',['Left rotation','Right rotation','No rotation','Swap every node'],1,'A right rotation reduces the excessive left height.')
 ]},{title:'Hashing and graphs',lessons:[
 lesson('Hash tables',25,'Explain collisions and expected lookup cost.','A hash function maps keys to buckets. Collisions are inevitable for finite tables. Chaining or open addressing handles collisions. Under suitable hashing and load assumptions, average lookup can be constant-time.','If keys 12 and 22 both map to bucket 2, separate chaining stores both in the bucket and compares keys on lookup.','Why must a hash table compare keys after hashing?',['Hashes are always unique','Different keys may collide','Hashing sorts records','All keys have equal values'],1,'A bucket index is not a unique identity.'),
 lesson('Graph traversal',30,'Distinguish breadth-first and depth-first traversal.','Breadth-first search uses a queue to explore successive distance layers; it finds shortest paths in unweighted graphs. Depth-first search explores paths deeply using a stack or recursion. Track visited vertices to avoid cycles.','For edges A–B, A–C, B–D, BFS from A visits A, then B/C, then D.','Which traversal finds shortest paths in an unweighted graph?',['Depth-first search','Breadth-first search','Binary search','Heap sort'],1,'BFS first reaches a vertex using the fewest edges.')
 ]}]},
{id:'python',title:'Python programming',category:'Programming',description:'From variables and control flow to reusable functions.',modules:[
 {title:'Getting started',lessons:[
 lesson('Values and variables',20,'Use types and assignment correctly.','Python names refer to objects. Integers, strings and booleans behave differently; assignment binds a name to a value. The expression 3 + 4 evaluates to 7, while "3" + "4" concatenates strings.','Convert input using int() when you need numeric arithmetic.','What is the result of "2" + "3"?',['5','23 as a string','6','An automatic float'],1,'Adding two strings concatenates them.'),
 lesson('Branching and loops',25,'Build conditional and repeated actions.','An if statement selects a block according to a Boolean condition. A for loop iterates through items; while repeats while a condition is true. Indentation defines the block.','for n in range(3): print(n) prints 0, 1, 2.','How many values does range(5) produce?',['4','5','6','Infinite'],1,'The stop value is excluded.')
 ]},{title:'Reusable programs',lessons:[
 lesson('Functions',25,'Define functions and return values.','Functions group reusable logic. Parameters receive arguments; return sends a result back. Printing a value is not the same as returning it.','def square(x): return x*x gives square(4) == 16.','Which keyword gives a result to the caller?',['print','yield only','return','import'],2,'return ends the function and provides its result.'),
 lesson('Lists and dictionaries',25,'Choose a collection based on access pattern.','Lists maintain order and support indexing. Dictionaries map unique keys to values. Use a dictionary for lookup by identifiers and a list when order or position is important.','A dictionary of course codes to titles supports lookup by code.','What does a dictionary map?',['Indexes only','Keys to values','Values to files','Functions to loops'],1,'A dictionary associates keys with values.')
 ]}]},
{id:'dbms',title:'Database management systems',category:'Computer science',description:'Model relational data, query it and reason about consistency.',modules:[
 {title:'Relational foundations',lessons:[
 lesson('Tables, keys and relationships',25,'Identify primary and foreign keys.','A relation describes records with attributes. A primary key uniquely identifies a row, and a foreign key references a key in another or the same table. Constraints keep relationships valid.','A CourseEnrollment table can refer to Student.id and Course.id.','What is the purpose of a foreign key?',['Encrypt rows','Reference a valid related record','Sort rows','Replace all primary keys'],1,'Foreign keys enforce referential relationships.'),
 lesson('SQL queries',30,'Filter and combine relational records.','SELECT chooses columns; WHERE filters rows; JOIN matches data across tables according to a condition. GROUP BY forms groups for aggregate functions.','SELECT department, COUNT(*) FROM Student GROUP BY department counts students in each department.','Which clause filters rows before aggregation?',['ORDER BY','WHERE','SELECT','HAVING only'],1,'WHERE applies row-level filters before grouping.')
 ]},{title:'Reliable databases',lessons:[
 lesson('Normalization',30,'Reduce redundancy and update anomalies.','Normalization organizes relations around dependencies. First normal form avoids repeating groups; higher normal forms address dependencies on parts of keys or other non-key attributes. Choose decompositions that preserve needed information.','Separate Course(id,title) from Enrollment(student_id,course_id) so a course title is stored once.','Which problem does normalization aim to reduce?',['Network latency','Update anomalies from redundant data','All SQL joins','All database access'],1,'Removing unnecessary duplication reduces inconsistent updates.'),
 lesson('Transactions and ACID',30,'Explain atomicity and consistency.','A transaction is a unit of work. Atomicity means all of its changes succeed or none do. Isolation regulates concurrent operations; durability protects committed changes. Consistency preserves constraints.','A transfer must debit one account and credit another as one transaction.','Which property handles all-or-nothing behavior?',['Atomicity','Durability','Isolation','Indexing'],0,'Atomicity prevents partially applied transactions.')
 ]}]},
{id:'quantum',title:'Quantum computing foundations',category:'Computing',description:'Understand qubits, gates, measurement and entanglement.',modules:[
 {title:'Qubits and gates',lessons:[
 lesson('Qubit states',25,'Calculate measurement probabilities.','A pure qubit is a normalized vector α|0⟩ + β|1⟩. Computational basis measurement gives probabilities |α|² and |β|². Relative phase may affect later interference.','The state (|0⟩ + |1⟩)/√2 yields 0 and 1 with probability 1/2 each.','What is the probability of measuring 1 for β=1/√2?',['0','1/2','1','√2'],1,'Measurement probability is the squared magnitude of the amplitude.'),
 lesson('Single-qubit gates',30,'Explain X and Hadamard actions.','The X gate swaps basis states. Hadamard maps |0⟩ to equal positive superposition and |1⟩ to a superposition with opposite relative sign. Gates evolve states unitarily until measurement.','H followed by H is identity; applying H twice to |0⟩ returns |0⟩.','Applying X to |0⟩ produces what?',['|0⟩','|1⟩','A mixed state','A measurement'],1,'X is the quantum bit-flip gate.')
 ]},{title:'Multiple qubits',lessons:[
 lesson('Tensor products',30,'Represent two independent qubits.','The joint state space of two qubits has four computational basis states. The tensor product combines independent states; not every joint state can be factored this way.','|0⟩ ⊗ |1⟩ = |01⟩.','What is the state-vector dimension for three qubits?',['3','6','8','9'],2,'The dimension is 2³=8.'),
 lesson('Entanglement',30,'Recognize a Bell state.','Entanglement describes a joint state that cannot be written as a product of individual states. H on a control followed by CNOT produces the Bell state (|00⟩+|11⟩)/√2 from |00⟩.','Measuring both qubits of that Bell state in the computational basis gives 00 or 11 with equal probability.','Which outcomes are possible in a computational basis measurement of this Bell state?',['00 and 11','01 and 10','All four equally','00 only'],0,'The state has nonzero amplitudes only for 00 and 11.')
 ]}]}
];
export function flatten(course){return course.modules.flatMap((m,mi)=>m.lessons.map((l,li)=>({...l,id:mi+':'+li,module:m.title,moduleIndex:mi})))}
export function makeSchedule(lessons, minutesPerDay, progress = {}) {
  if (!Number.isInteger(minutesPerDay) || minutesPerDay < 1) {
    throw new RangeError('Choose a positive daily study budget.');
  }
  const days = [];
  let day = { number: 1, minutes: 0, lessons: [] };
  for (const lesson of lessons) {
    if (progress[lesson.id]?.passed) continue;
    const parts = Math.ceil(lesson.minutes / minutesPerDay);
    let remaining = lesson.minutes;
    for (let part = 1; part <= parts; part++) {
      const minutes = Math.min(remaining, minutesPerDay);
      if (day.minutes + minutes > minutesPerDay) {
        days.push(day);
        day = { number: day.number + 1, minutes: 0, lessons: [] };
      }
      day.lessons.push(parts > 1 ? { ...lesson, minutes, part, parts } : lesson);
      day.minutes += minutes;
      remaining -= minutes;
    }
  }
  if (day.lessons.length) days.push(day);
  return days;
}
export function validateCourse(c){if(!c||typeof c.title!=='string'||!c.title.trim()||c.title.length>100||typeof c.description!=='string'||c.description.length>1000||!Array.isArray(c.modules)||c.modules.length<1||c.modules.length>20)throw Error('Invalid course title, description or module list.');
 let i=0;const str=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n;for(const m of c.modules){if(!str(m.title,100)||!Array.isArray(m.lessons)||!m.lessons.length||m.lessons.length>30)throw Error('Every module needs a title and lesson.');for(const l of m.lessons){if(++i>80||!str(l.title,100)||!str(l.objective,500)||!str(l.body,12000)||!str(l.example,4000)||!Number.isInteger(l.minutes)||l.minutes<5||l.minutes>120||!l.quiz||!str(l.quiz.question,500)||!Array.isArray(l.quiz.choices)||l.quiz.choices.length<2||l.quiz.choices.length>5||!l.quiz.choices.every(v=>str(v,350))||!Number.isInteger(l.quiz.correct)||l.quiz.correct<0||l.quiz.correct>=l.quiz.choices.length||!str(l.quiz.explanation,800))throw Error('Every lesson needs valid content and two to five quiz choices.')}}return c}
export function grade(lesson,answer){if(!Number.isInteger(answer)||answer<0||answer>=lesson.quiz.choices.length)throw Error('Choose an answer.');return {passed:answer===lesson.quiz.correct}}
