// These lessons and exercises are original. The references are optional external reading.
export const packReferences = {
  os: ['Operating Systems: Three Easy Pieces, University of Wisconsin–Madison', 'https://pages.cs.wisc.edu/~remzi/OSTEP/'],
  software: ['MIT OpenCourseWare, Software Construction readings', 'https://ocw.mit.edu/courses/6-005-software-construction-spring-2016/pages/readings/'],
  research: ['Research Methods in Psychology, eCampusOntario', 'https://openlibrary-repo.ecampusontario.ca/xmlui/bitstream/handle/123456789/683/Research-Methods-in-Psychology.pdf?sequence=3'],
  hci: ['Nielsen Norman Group, Usability Heuristics', 'https://www.nngroup.com/articles/ten-usability-heuristics/'],
  thermo: ['OpenStax Physics, First Law of Thermodynamics', 'https://openstax.org/books/physics/pages/12-2-first-law-of-thermodynamics-thermal-energy-and-work'],
  economics: ['OpenStax Principles of Economics 3e, Price Elasticities', 'https://openstax.org/books/principles-economics-3e/pages/5-1-price-elasticity-of-demand-and-price-elasticity-of-supply'],
  marine: ['NOAA, Monitoring Estuaries', 'https://oceanservice.noaa.gov/education/tutorial_estuaries/est10_monitor.html'],
  linguistics: ['University of Minnesota Open Textbook Library, Essentials of Linguistics', 'https://open.umn.edu/opentextbooks/01/textbooks/599'],
  cartography: ['USGS, Map Projections: A Working Manual', 'https://www.usgs.gov/educational-resources/map-projections-working-manual'],
};

function pack(id, title, category, prerequisites, moduleTitle, lesson) {
  return {
    id, title, category, description: 'Introductory lesson · ' + lesson.objective,
    modules: [{ title: moduleTitle, lessons: [{
      title: lesson.title, minutes: 25, objective: lesson.objective,
      body: lesson.body, example: lesson.example, quiz: lesson.quiz,
      practice: { prerequisites, misconception: lesson.misconception, guided: lesson.guided,
        independent: lesson.independent, mastery: lesson.mastery, reference: id },
    }] }],
  };
}

export const lessonPacks = [
  pack('os', 'Operating Systems', 'Computer science', 'Basic programs and elapsed time.', 'CPU scheduling', {
    title: 'Tracing round-robin scheduling', objective: 'Trace a ready queue and distinguish response time from turnaround.',
    body: 'A scheduler chooses a runnable process. A round-robin scheduler keeps a ready queue and runs its head for up to one time quantum. An unfinished process that uses the entire quantum returns to the tail. A process waiting for I/O is blocked and rejoins when its wait ends. Response time here means first dispatch minus arrival. Turnaround means completion minus arrival. Smaller quanta can improve early response but increase dispatch overhead.',
    example: 'A needs 5 ms and B needs 2 ms. They both arrive at 0, with A first. With 2 ms slices and no dispatch cost, A runs 0–2, B 2–4, and A 4–6 then 6–7. B responds at 2 and finishes at 4. A responds at 0 and finishes at 7.',
    misconception: 'Equal time slices do not guarantee equal completion times. Jobs can need different total CPU time.',
    guided: 'At time 2, place the unfinished A behind B. At time 4, remove B and write down the head of the queue.',
    independent: 'Use the same workloads with a 3 ms quantum. Draw the trace and compute response and turnaround for each process.',
    mastery: 'Your trace gives B a response of 3 ms and turnaround of 5 ms and A a turnaround of 7 ms. Explain the effect of the quantum.',
    quiz: { question: 'In the 2 ms example, which pair belongs to B?', choices: ['Response 0 ms, turnaround 2 ms', 'Response 2 ms, turnaround 4 ms', 'Response 4 ms, turnaround 2 ms'], correct: 1, explanation: 'B arrives at 0, first runs at 2 and finishes at 4. Subtract arrival from each event.' },
  }),
  pack('software', 'Software Engineering', 'Computer science', 'Understand a function with an input and an output.', 'Specifications and testing', {
    title: 'Boundary tests from a specification', objective: 'Derive tests from input partitions and their boundaries.',
    body: 'A specification describes the observable behavior callers can rely on. Divide inputs into partitions with the same expected behavior. Boundary tests exercise the change between adjacent partitions, where off-by-one errors are common. The expected result comes from the specification. Tests can expose a violation while a passing finite test set still leaves untested cases.',
    example: 'A library accepts loan lengths from 1 through 14 inclusive. Partition integer input into values below 1, 1 through 14, and values above 14. Try 0 and 1 at the lower boundary, 14 and 15 at the upper boundary, and 7 as an interior representative.',
    misconception: 'Executing a line in a test does not establish that its behavior is correct. The test needs a meaningful expected outcome.',
    guided: 'Write one expected outcome for every value in the worked example. Include a description of the violated condition when rejecting a length.',
    independent: 'A retry policy accepts delays from 2 through 60 seconds. Write the four nearest boundary values and their expected outcomes.',
    mastery: 'You reject 1 and 61, accept 2 and 60, and can explain why an interior example such as 30 would miss an endpoint error.',
    quiz: { question: 'Which test pair catches the mistaken use of days < 14 at the upper boundary?', choices: ['1 and 2', '5 and 10', '14 and 15'], correct: 2, explanation: 'Fourteen must be accepted and fifteen rejected. A strict less-than comparison incorrectly rejects fourteen.' },
  }),
  pack('research', 'Research Methodology', 'Social science', 'Compare groups and interpret an average.', 'Study design', {
    title: 'Confounding and random assignment', objective: 'Identify an alternative explanation and choose a stronger comparison.',
    body: 'A confound offers an alternative explanation for a difference because it varies systematically with the condition and could influence the result. Random assignment makes the groups comparable in expectation, but finite samples can still differ. Standardize instructions, use the same outcome measure for all groups, and say who the sample represents. Random sampling and random assignment address different questions.',
    example: 'An instructor compares optional group review with solo study. Group-review volunteers had higher prior scores. Prior preparation could account for part of the final score difference. Assign volunteers randomly to the two conditions and use the same assessment to improve the comparison.',
    misconception: 'A large sample does not repair systematic differences introduced by self-selection.',
    guided: 'Name the treatment, outcome and alternative explanation in the example as separate variables.',
    independent: 'Redesign a study comparing paper and digital notes when the paper section meets in the morning and the digital section at night.',
    mastery: 'Identify meeting time as a competing explanation and propose varying note format within both times or controlling meeting time.',
    quiz: { question: 'Which direct change addresses self-selection into the two review conditions?', choices: ['Make both groups larger while keeping voluntary choice', 'Assign volunteers randomly to the two conditions', 'Report only the group with the highest final average'], correct: 1, explanation: 'Random assignment breaks systematic reliance on the participants’ preferences in expectation.' },
  }),
  pack('hci', 'Human-Computer Interaction', 'Design', 'Recognize controls, feedback and user goals in an interface.', 'Interaction feedback', {
    title: 'Visibility of system status', objective: 'Design feedback that separates awaiting, completed and failed work.',
    body: 'A user needs timely feedback after an action to decide what to do next. Name the current state, signal whether the action is safe to repeat, and make any recovery step clear. A progress measure should be shown only when it reflects real progress. Confirmation belongs after the operation succeeds. Persisting meaningful text also helps users who cannot continuously watch an animation.',
    example: 'A submission screen first says Uploading report. On acknowledgment it says Report received and shows its receipt. If the network fails before confirmation, the screen keeps the locally selected file and offers Check status or Retry rather than displaying Done.',
    misconception: 'A click animation confirms input reached the interface. It does not confirm a server accepted the submission.',
    guided: 'Sketch the three states and mark which action is available in each.',
    independent: 'Write the status messages and next actions for a learner saving edits during an internet interruption.',
    mastery: 'Explain how the learner distinguishes local retention, online sync pending and online confirmation without relying on color or animation.',
    quiz: { question: 'The server has not acknowledged an upload. Which status is appropriate?', choices: ['Submission received', 'Uploading report', 'Your report was graded'], correct: 1, explanation: 'Uploading describes the state observed so far. A receipt requires acknowledgment.' },
  }),
  pack('thermo', 'Thermodynamics', 'Physics', 'Use signed numbers and identify a system boundary.', 'Energy accounting', {
    title: 'The first law for a closed system', objective: 'Use a consistent work sign to compute a change in internal energy.',
    body: 'Choose a system and a sign convention first. In this lesson Q is heat into the system and W is work done by the system. When changes in bulk kinetic and potential energy are negligible, the first law gives ΔU = Q − W for a closed system. Heat and work are transfers. Internal energy is a property of the state. During compression W is negative when the surroundings do work on the gas.',
    example: 'A sealed piston absorbs 180 J and does 70 J of work during expansion. Take Q = +180 J and W = +70 J. The internal energy increases by 110 J. During an adiabatic compression with 40 J done on the gas, Q = 0 and W = −40 J, so ΔU = +40 J.',
    misconception: 'Adiabatic means zero heat transfer. The internal energy can still change through work.',
    guided: 'Draw one arrow for each transfer and confirm that an arrow out of the system decreases its energy.',
    independent: 'A sealed gas releases 25 J as heat and receives 60 J of compression work. Calculate ΔU and state both signs.',
    mastery: 'With the stated convention, Q = −25 J and W = −60 J, giving ΔU = +35 J.',
    quiz: { question: 'What is ΔU if the gas absorbs 90 J and does 30 J of work?', choices: ['+120 J', '+60 J', '−60 J'], correct: 1, explanation: 'Heat enters and work leaves, so ΔU = 90 − 30 = 60 J.' },
  }),
  pack('economics', 'Economics', 'Social science', 'Compute averages and express ratios as percentages.', 'Market responsiveness', {
    title: 'The midpoint price elasticity of demand', objective: 'Calculate and interpret demand elasticity between two observed points.',
    body: 'Price elasticity of demand measures proportional quantity response relative to proportional price change along a demand curve. For each variable, divide its change by the average of its two endpoint values. Divide the quantity percentage change by the price percentage change and take the magnitude for the elastic or inelastic classification. Above one is elastic and below one is inelastic. Keep other demand drivers fixed when attributing the movement to price.',
    example: 'When price rises from ₹10 to ₹12, quantity demanded falls from 100 to 80. The midpoint changes are −20/90 and +2/11. The magnitude is 1.22, so demand is elastic on this interval.',
    misconception: 'The slope depends on units, while elasticity is a ratio of proportional changes.',
    guided: 'Reverse the order of the observations and show that both change signs reverse but the magnitude is unchanged.',
    independent: 'Price goes from ₹20 to ₹30 and quantity from 60 to 50. Use midpoint elasticity to classify the response.',
    mastery: 'You obtain about 0.45, classify the response as inelastic and can identify the two midpoint denominators.',
    quiz: { question: 'Which quantities are divided when computing the midpoint elasticity?', choices: ['Percentage change in quantity by percentage change in price', 'Price by quantity at the first point only', 'Raw change in price by raw change in quantity'], correct: 0, explanation: 'Taking two midpoint percentage changes makes the ratio independent of the units used for price and quantity.' },
  }),
  pack('marine', 'Marine Ecology', 'Environmental science', 'Read a small table of field measurements.', 'Estuarine habitats', {
    title: 'Interpreting estuary oxygen measurements', objective: 'Explain an oxygen trend using competing mechanisms and choose follow-up measurements.',
    body: 'An estuary receives both fresh water and seawater. Oxygen concentration can vary by temperature, mixing, tide, photosynthesis and respiration. During decomposition microbes can consume oxygen. Excess nutrients can stimulate growth, and later decomposition of dead biomass can contribute to low oxygen. A single low result cannot isolate nutrient enrichment. Sample comparable stations, depths and times to look for repeated patterns.',
    example: 'A sheltered station measures 3 mg/L near the bottom at dawn while a well-mixed mouth station measures 7 mg/L at the surface in the afternoon. Both depth and time differ. Resample each depth at both stations and times before assigning the contrast to one location.',
    misconception: 'Clear surface water is not evidence that oxygen concentrations are adequate at depth.',
    guided: 'Underline the differences in the worked example and identify which are site characteristics and which are sampling choices.',
    independent: 'Plan a small follow-up that tests whether low dawn oxygen is recurring at the sheltered station.',
    mastery: 'Propose repeated dawn and afternoon samples at matching depth and tide, paired with temperature and notes on mixing.',
    quiz: { question: 'Which process can directly reduce dissolved oxygen after an algal bloom collapses?', choices: ['Oxygen consumption by microbial decomposition', 'Oxygen production by active photosynthesis', 'Measuring salinity in another station'], correct: 0, explanation: 'Microbial respiration during decomposition consumes dissolved oxygen.' },
  }),
  pack('linguistics', 'Linguistics', 'Humanities', 'Separate a spoken sound from its written letter.', 'Sound systems', {
    title: 'Minimal pairs and sound contrast', objective: 'Use meaning differences to identify contrastive sounds.',
    body: 'A minimal pair consists of two words in the same language variety with different meanings and pronunciations that differ in just one sound in the same position. The difference is evidence that the language uses those sounds contrastively. Examine pronunciation rather than spelling. A pair can establish contrast, while absence of a readily found pair does not establish that two sounds are variants of the same phoneme.',
    example: 'In English, [pɪn] and [bɪn] have the same vowel and final consonant but different initial sounds and meanings. This provides evidence for /p/ and /b/ as separate phonemes.',
    misconception: 'Different letters can represent the same sound, and the same letter can represent different sounds. Count spoken segments.',
    guided: 'Say sip and zip aloud, identify the sole differing position and compare the meanings.',
    independent: 'Look for a contrast between /t/ and /d/ at the start of two English words. State the shared remainder and how the words differ.',
    mastery: 'An example such as tie and die gives the same remaining pronunciation with distinct initial sounds and meanings.',
    quiz: { question: 'Which pair contrasts initial /f/ and /v/ in common English pronunciations?', choices: ['fan and van', 'fan and fin', 'van and vat'], correct: 0, explanation: 'Fan and van differ only at the initial consonant. Fan and fin change the vowel, and van and vat change the final consonant.' },
  }),
  pack('cartography', 'Cartography and Map Projections', 'Geography', 'Distinguish area, angle and distance.', 'Displaying a curved Earth', {
    title: 'Choosing a projection for an area comparison', objective: 'Select a projection based on the measurements a map must support.',
    body: 'Projecting the curved Earth to a plane introduces distortion. Equal-area projections preserve area ratios. Conformal projections preserve local angles and infinitesimal shape, but their area scale may vary by location. Equidistant projections preserve distances only under specified conditions, such as distance from one center. Choose by the region, scale and measurement of interest, and document the projection used.',
    example: 'A researcher compares wetland area in two regions at different latitudes. She uses a suitable equal-area projection or computes geodesic area. Measuring polygon areas directly on a Web Mercator display would overstate areas increasingly toward high latitudes.',
    misconception: 'A sharp-looking coastline does not show that its area or scale is correct.',
    guided: 'Explain why matching north arrows and identical map symbols do not make regional area ratios reliable.',
    independent: 'For a world map comparing the fraction of each country’s area under forest, state how you would calculate the areas and what you would document.',
    mastery: 'Use consistent equal-area or geodesic measurement and document projection or method, geographic coverage and data dates.',
    quiz: { question: 'Which projection property directly supports comparing polygon area ratios on the map?', choices: ['Equal area', 'Local angle preservation', 'Distance preservation from one city'], correct: 0, explanation: 'Equal-area mapping preserves the relative areas being compared.' },
  }),
];

export function authoredPractice(lesson) {
  for (const course of lessonPacks) {
    const original = course.modules[0].lessons[0];
    if (original.title === lesson.title && original.body === lesson.body && original.example === lesson.example) {
      return original.practice;
    }
  }
  return null;
}
