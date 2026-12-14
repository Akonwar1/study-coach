# Field scan: what learning science offers a study app, starting from the field

Fourth report, 2026-12-01. **Nothing in the app has changed.** You pointed out three problems with the earlier rounds:
- they were anchored to the app's existing methods and quiz;
- they leaned on Physics and Greek culture, which were only sample subjects for testing questions;
- they were limited to the tools you'd connected.

This round tries to fix all three. I've saved these as standing rules for future research sessions.

## How I searched

1. **I started from overviews of the whole field,** not from the app. The main one was Schneider & Preckel (2017), a review of 38 meta-analyses covering 105 factors linked to achievement at university. I also screened the newest meta-analyses (2019 to 2026) across learning science in general.
2. **I used several databases:**
   - the OpenAlex index;
   - **ERIC** (the US education research database, through its public API);
   - **PubMed** (medical and psychology research, through its public API);
   - the **UIUC library** catalogue and ProQuest;
   - publisher sites through the library proxy.

   Semantic Scholar refused automated searches without a key (see "How to unlock more" at the end).
3. **I screened about 40 papers by their abstracts** and read the most useful ones in depth:
   - Schneider & Preckel 2017;
   - Kestin et al. 2025 and Bastani et al. 2025, two experiments on AI tutors;
   - Ponce, Mayer & Méndez 2025 on graphic organizers.

   **Every figure marked "abstract only" comes from the paper's own summary,** and would need a full read before going on a method page.

---

## 1. AI help can teach or can become a crutch (most relevant to the Practice tab)

- **Bastani et al. (2025)**, *PNAS*, read: a preregistered field experiment with about 1,000 high-school maths students. They practised with one of three setups:
  - a ChatGPT-like chatbot;
  - a tutor version of the same model, set up to give teacher-written hints instead of answers;
  - no AI at all.

  Then everyone took an exam alone.
  - **During practice,** scores rose 48% with the chatbot and 127% with the tutor.
  - **On the exam,** chatbot users scored **17% worse** than students who never had AI.
  - **Why:** they had asked for solutions and copied them, and they didn't notice it was hurting them.
  - **The tutor version removed the harm,** but it didn't add a benefit.
- **Kestin et al. (2025)**, *Scientific Reports*, read: a randomised crossover trial in a university course.
  - **The tutor was highly structured.** It walked students through each part of a problem in order. Its instructions included the full worked solutions so it wouldn't give wrong answers, and students went at their own pace.
  - **Students learned about twice as much as in an active-learning class,** in less time.
  - **The authors' design notes:** instructions alone couldn't keep the AI on track, so the structure had to be built into the app. They warn against open-ended AI use.
  - **Limits:** two lessons, a test right after, and a ceiling effect on the test.
- **Meta-analyses so far,** abstract only:
  - **ChatGPT studies from 2022 to 2024:** g = 0.57 on achievement (Doo & Park 2026). These are early, small studies.
  - **AI feedback on university students' self-regulation:** g = 0.51 (Huang et al. 2026). But the authors' prediction interval runs from −0.66 to 1.68: sometimes it helps a lot, sometimes it hurts.

**What this means for the app.** The Practice tab already checks answers in code. These studies suggest some firm rules for any AI feature:
- **attempt first,** then get hints or feedback;
- **never hand over the answer on request;**
- **build the structure into the app** rather than an open chat;
- **give the AI the correct solution** when it explains.

This is the most important new finding for an app that uses AI. It also supports the "Ask about this question" idea in the plan (2b), but only in a hint-first form.

## 2. Feedback: what kind matters more than when

- **Van der Kleij et al. (2015)**, abstract only: 40 studies of feedback on computer-based questions.
  - **Explanations helped most:** g = 0.49.
  - **Showing the correct answer was next:** 0.32.
  - **Just "right/wrong" did almost nothing:** 0.05.
  - **Explanations helped most for deeper understanding.**
- **Kandemir et al. (2026)**, abstract only: 51 studies comparing feedback straight away against delayed feedback found no difference on average (g = 0.03).

**What this means.** For practice questions, always show the correct answer with a short "why". When it arrives (instantly, or batched like the app's AI feedback) matters less.

## 3. Knowing what you know: people are bad at it, and a simple trick helps

- **Yang, Zhao & Yuan (2023)**, abstract only: 115 studies.
  - **People are poor at telling which texts they understood:** their confidence and their actual understanding barely line up (correlation 0.18).
  - **Writing a summary or five keywords a little later, before judging, made those judgements more accurate.** Combining such steps helped more.
- **Janssen & Lazonder (2024)**, abstract only: 35 studies on judging your own problem-solving.
  - **Interventions helped a little** (g = 0.25).
  - **Comparing your work against a model answer** was one of the kinds that worked.

**What this means.** This is new territory for the app. One possibility is a "check yourself" step: wait a few minutes, write five keywords from memory, then rate how well you know it, then test yourself. It could help anyone who isn't sure what they know, and it could also make the Practice tab's "how am I doing" more trustworthy.

## 4. Graphic organizers and matrices (evidence for "Comparative Matrixing")

- **Ponce, Mayer & Méndez (2025)**, *Educational Psychology Review*, results and discussion read: 88 studies of matrices, flowcharts and hierarchies used while learning from text.
  - **Building your own organizer beat just studying:** g = 0.70.
  - **Studying a ready-made one also helped:** g = 0.60.
  - **The honest catch:** after adjusting for likely missing studies, building your own drops to 0.24 and ready-made ones to 0.37.
  - **Support matters.** Building one from scratch with no support often overloaded learners. A **partly filled** organizer, with headings given and cells to fill, removed that problem and sometimes beat everything else.
- **Combined with the case-comparison meta-analysis** from the deeper dive (comparing cases side by side), this supports a **Comparison Matrix** method. You get a table with the things to compare as columns and the features as rows. You fill it from memory, check it against your notes, then write what the columns have in common. It works for any subject.

## 5. What high achievers do differently (correlational, but broad)

- **Schneider & Preckel (2017)**, read: across 38 meta-analyses of university students, these were the strongest student-side links to achievement:
  - **confidence in a specific upcoming performance** (d = 1.81, wide uncertainty);
  - **setting a grade goal** (1.12);
  - **attending class** (0.98);
  - **keeping effort up when work gets hard** (0.75);
  - **choosing strategies to fit the task** (0.65);
  - **time and study management** (about 0.35 to 0.41).
- **The lowest-ranked factor of all 105 was procrastination** (−0.52).
- **Surprisingly, a "deep approach" to learning showed no link (0.06).**
- **Methods with randomised-trial evidence** included frequent testing, mastery learning, concept maps and tutoring systems.
- **"How" matters as much as "what":** 95% of the meta-analyses found that results depended on how a method was carried out.

**What this means.** Goals, effort and time management sit near the top. The app could offer goal-setting (a target for this exam plus a weekly plan), alongside the if-then planning from the last report. These are correlations, so they show what goes with success, not proof that changing them causes it.

## 6. Common study habits, checked

All abstract only:

| Habit | What the evidence says |
|---|---|
| Highlighting while reading | Helps memory a little (+0.36) but barely comprehension (+0.20); better for university students than younger ones (Ponce, Mayer & Méndez 2022, 36 papers). Ready-highlighted text helped more (+0.44). |
| Reading on a screen | Worse than paper for factual, explanatory texts (−0.32); no difference for stories (Clinton 2019, 33 randomised studies). |
| Speeding up lecture videos | Higher mental load, lower retention (−0.41) and transfer (−0.50) (Huang et al. 2025, only 12 studies, with publication-bias worries). |
| Open-book vs closed-book practice exams | No overall difference; closed-book better for retention over longer delays (Permzadian & Cho 2025). |
| Writing about what you're learning | Helped learning (+0.30) in science, social studies and maths (Graham et al. 2020, 56 school experiments). |
| Flashcards and spaced quizzes in real courses | Medical education, 13 studies, 21,415 learners: +0.78 over usual studying (Maye & Hurley 2026). |

**What this means.** Several of these could become short, honest tips: print dense readings, don't speed up hard videos, use highlighting only as a first pass. The flashcard result gives Spaced Repetition real-course support outside the lab.

## 7. Smaller or weaker findings

- **Gamification:** a small learning benefit (g = 0.49); its motivation effects held up less well in the more rigorous studies (Sailer & Homner 2020).
- **Tutoring systems at university:** g = 0.32 to 0.37. They are better than most alternatives but below human tutors (Steenbergen-Hu & Cooper 2014).
- **Mindfulness training for university students:** better attention and memory, but the evidence quality is "generally low" (Jong et al. 2025).
- **Coping style and grades** (correlational): problem-solving coping goes with higher grades (r = 0.20); avoidance (−0.22) and self-blame (−0.15) with lower ones (Romo et al. 2025).

---

## New directions this opens (none started)

These don't depend on the current quiz or methods. The quiz can change to fit them.

1. **AI rules for the Practice tab:** attempt first, hints before answers, an explanation with every answer, and the AI always given the correct solution.
2. **A "check yourself" step:** wait, write keywords, rate yourself, then test. It targets the poor self-judgement shown in 115 studies.
3. **A Comparison Matrix method,** with a partly filled table, filled from memory and then checked.
4. **Goal-setting and planning:** an exam target, a weekly plan and if-then plans for likely obstacles, perhaps as a new quiz path.
5. **Evidence-backed habit tips:** paper for dense reading, normal video speed for hard material, highlighting only as a first pass.
6. **Folding in the earlier reports:** Try First evidence, Active Recall wording, the ten-technique chart, Dual Coding and Feynman fixes, and "Plan It".

---

## How to unlock more (what you can do)

| What I couldn't reach | Why | What you can do |
|---|---|---|
| Gollwitzer & Sheeran 2006, the main if-then planning meta-analysis | The free copy is a scan with no text layer. The publisher (Elsevier) blocks the built-in browser. | **Option A:** sign in at <https://www.library.illinois.edu>, search the title, open it on ScienceDirect in your own Chrome, download the PDF, and save it into the project's `papers/` folder (git ignores it). **Option B:** say yes to me installing a text-recognition tool (Tesseract, via Homebrew), so I can read scanned PDFs myself. |
| Paywalled Elsevier articles in general (e.g. Delgado et al. 2018 on screen vs paper reading) | Elsevier's API only serves UIUC-subscribed articles from a campus address. | Connect to the **UIUC VPN** (Cisco Secure Client, set up from the Technology Services VPN page on answers.illinois.edu). Choose the **Tunnel All** option, then tell me it's on. |
| Higham et al. 2022 (successive relearning), free copy | The university repository shows a bot check, which I must not get past. | Open <https://eprints.soton.ac.uk/449677/1/Higham_et_al._in_press_JEdPsych.pdf> in your browser and save it into `papers/`. |
| Semantic Scholar (a large paper index, with one-line summaries) | Refuses automated searches without a key. | Request a free API key at <https://www.semanticscholar.org/product/api> (it asks for an email). Save it in `~/.config/study-coach/s2.env` as `S2_API_KEY=...`, outside the project, the same way as the Elsevier key. |
| Systematic searching in PsycINFO, Web of Science and Scopus | Not tried yet; these need the library sign-in. | Nothing needed now. Your UIUC sign-in in the browser pane covers them, and I can search them through the library proxy next time. Tell me if you'd rather I didn't. |
| The ~25 papers read only by abstract | Not an access problem, just time. | Nothing. I can reach almost all of them through the library, and would read each in full before it goes on a page. |

## What was checked and what was not

- **Read beyond the abstract:**
  - Schneider & Preckel 2017 (abstract, Strategies and Motivation sections, discussion points 1 to 4);
  - Kestin et al. 2025 (abstract, results, discussion);
  - Bastani et al. 2025 (summary, main results, discussion);
  - Ponce, Mayer & Méndez 2025 (results start and full discussion).
- **Abstract only:**
  - Doo & Park 2026, Huang et al. 2026, Van der Kleij et al. 2015, Kandemir et al. 2026;
  - Yang et al. 2023, Janssen & Lazonder 2024;
  - Ponce et al. 2022, Clinton 2019, Huang, Du & Yang 2025, Permzadian & Cho 2025, Graham et al. 2020, Maye & Hurley 2026;
  - Sailer & Homner 2020, Steenbergen-Hu & Cooper 2014, Jong et al. 2025, Romo et al. 2025.
- **Not yet searched:** PsycINFO, Web of Science and Scopus directly, and Google Scholar (it shows bot checks, so I won't use it).
