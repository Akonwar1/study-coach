# Round five: new databases, newest evidence, and a fix for blocked papers

Fifth report, 2026-12-01, the first with the access you unlocked (UIUC VPN, Scopus, text recognition for scans). **Nothing in the app has changed.** Earlier reports: [ten papers](2026-12-01-ten-unread-papers.md), [deeper dive](2026-12-01-deeper-dive.md), [broad scan](2026-12-01-broad-scan.md), [field scan](2026-12-01-field-scan.md).

## Part 1: The blocked paper, and a lasting fix

**Higham et al. (2022) is now read.** Its free copy sits behind a bot check, but the journal is published by the APA, so I went through the UIUC library catalogue's "APA PsycArticles" link. That opens the full text on ProQuest, through your library sign-in. No action was needed from you.

**How I'll handle blocked papers from now on**, trying each step in order:
1. **The library catalogue** (`i-share-uiu.primo...`): its "View Online" link finds whichever service UIUC pays for, which is often a different site from the blocked one. This route worked for APA via ProQuest, and for Springer, Taylor & Francis and Sage via the library proxy.
2. **Elsevier's API:** works while the VPN is on (tested today on a paywalled chapter).
3. **Another free copy:** the research index lists every known copy of a paper, so if one site is blocked I try the others.
4. **Bot checks need you, briefly.** I'm not allowed to get past a bot check, but you can. I'll open the page in the browser pane and ask you to click through it, then carry on myself. For that, the pane needs to be showing (Cmd+Shift+B).
5. **Last resort:** you save the PDF into `papers/`, or request it through Interlibrary Loan if UIUC doesn't hold it.

**One more thing you could unlock (optional).**
- **Web of Science works through the library.** A test search found 163 meta-analyses on study strategies from 2023 to 2026, but the result list only displays when the browser pane is visible on your screen.
- **Option A:** keep the pane open during those searches.
- **Option B:** register for Clarivate's free *Web of Science Starter API* at <https://developer.clarivate.com>. I could then search it directly, the way I now search Scopus.
- **Scopus already covers most of the same papers,** so this is optional.

## Part 2: What the new sources showed

### The newest classroom evidence for three core methods

- **A 2026 meta-analysis** in *Educational Psychology Review* (doi 10.1007/s10648-026-10225-5), discussion read: 53 studies in real primary and secondary school classrooms, 7,303 students.
  - **Testing yourself** (g = 0.37) helped **memory** (retention 0.57, recognition 0.46) but **not comprehension or transfer**. It helped most when the practice questions matched the format of the real test (0.49 against 0.29 when they didn't). The authors' reading: retrieval strengthens memory, and understanding needs explaining-type tasks as well.
  - **Spacing** (g = 0.20) beat cramming (0.39), but spreading sessions further apart than necessary added nothing. It worked best when **the gap between study sessions was between 10% and 100% of the time left until the test** (0.31).
  - **Mixing problem types** (interleaving, g = 0.40) worked with **no feedback** (0.25) or **feedback at the end** (0.82, only 5 effects), but **not with feedback after every question**. Immediate answers may take away the effort of working out which kind of problem it is.
  - **Limits:** few studies per subgroup, and publication bias is hard to rule out.
- **Bego et al. (2024)**, already cited on the Distributed Practice page: spaced quizzing helped clearly in only 2 of 9 university STEM courses.

**What this could mean for the app:**
- Practice sets that mix topics could hold feedback until the end of the set.
- The spacing advice could use the "gap = 10% to 100% of the time to the test" rule (to check against the current schedules).
- Recall methods could pair with an explaining step when your goal is to explain or apply, not only to remember.

### Successive relearning (Higham et al. 2022, read)

- **Recall during practice climbed fast.** Ten weeks of a university course, with three practice sessions two days apart after each lecture: on the first pass each week, students got 24%, then 68%, then 82% right.
- **Students' feelings caught up.** Rereading *felt* more effective in the first session, but by the third, relearning felt better.
- **The gain was mainly on the same questions.** At the end of the semester, the benefit over rereading was clear on repeated questions, and only small on reworded or new ones. The authors suggest asking *why* an answer is right, to help understanding carry over to new questions.
- **Students preferred relearning.** Their complaints were too little time to type and spelling slips being marked wrong.
- **An earlier study they cite found much bigger effects** (Rawson et al. 2018): three spaced relearning sessions raised recall a week later from 20% to 80%.

**What this could mean:** the Practice tab could bring missed questions back until each is answered correctly once, repeat that over three sessions a few days apart, accept near-miss spellings, and add a "why is this right?" prompt.

### The if-then planning meta-analysis, now read (Gollwitzer & Sheeran 2006, via the VPN)

- **94 tests, 8,461 people, most of them university students.** Making if-then plans helped people reach their goals: d = 0.65 overall, and 0.72 for academic goals.
- **The result held up across checks.** It was similar for objective and self-reported outcomes, and for published and unpublished studies.
- **It is from 2006,** before modern checks for small-study bias.

This strengthens the "Plan It" idea from the broad scan.

### Prompts to plan, monitor and evaluate (abstract only)

- **Guo (2022):** in computer-based learning, short prompts asking students to plan, check and evaluate their learning improved how they studied (g = 0.50) and what they learned (g = 0.40). The effects were bigger when the prompts were specific to the task, adapted to the student, and followed by feedback.
- **Dignath et al. (2023):** tools for monitoring your own learning, such as learning journals, portfolios and rubrics, improved achievement (d = 0.42). They worked best when students tracked both *what* they learned and *how* they studied.

**What this could mean:** brief, specific prompts inside guided sessions, such as "what should you be able to explain by the end?" and "what got in the way today?". The History log could also become a light learning journal.

### More on AI (abstract only), and a caution about how to read it

- **Chen & Cheung (2025):** 57 studies of generative AI at university report a large average effect (g = 0.80). But the effects are biggest in exactly the kinds of studies that tend to exaggerate: medium-sized samples, journal-only, and low-resource settings. The preregistered experiment from the last report found no gain from a guarded tutor and harm from an open chatbot.
- **Li, Cui & Hagedorn (2026),** a review of 67 studies: ChatGPT helped thinking when used with structure (reflective prompts, rubrics). Used freely, it often led to students handing the thinking over to the AI.

**What this means:** the conclusion from the last report stands. Guardrails matter more than the AI itself, and big pooled numbers for AI should be read sceptically.

### Smaller finds (abstract only)

- **Reflection:** reflective interventions (25 studies) showed a large effect on achievement (g = 0.79). The sample is small and the number high, so I'd read the full paper before using it.
- **Relying on search engines:** a 2024 meta-analysis links relying on internet search with poorer memory, more so on phones. Its abstract is vague, so I give it low weight.
- **Forming habits:** a 2024 review of 20 studies of health habits, most at high risk of bias. I haven't seen the result yet.

## Suggested additions to the build list (none made)

1. **Practice tab:**
   - bring missed questions back until right, over three spaced sessions;
   - accept near-miss spellings;
   - add a "why is this right?" prompt;
   - when a set mixes topics, give feedback at the end of the set rather than after each question.
2. **Spacing advice:** use the 10% to 100% gap rule.
3. **Recall plus explaining** when your goal is to explain or apply.
4. **Short planning and monitoring prompts** in guided sessions, and the History log as a light learning journal.
5. **Everything from the earlier reports** still stands, with "Plan It" now on firmer ground.

## What was checked and what was not

- **Read in full or in large part:**
  - the 2026 classroom meta-analysis (abstract, discussion, limitations);
  - Higham et al. 2022 (abstract, practice results, student feedback, limitations; the end-of-semester test numbers were not extracted);
  - Gollwitzer & Sheeran 2006 (overall results and moderators).
- **Abstract only:** Bego et al. 2024, Guo 2022, Dignath et al. 2023, Chen & Cheung 2025, Li et al. 2026, Zhai et al. 2023, Gong & Yang 2024, Singh et al. 2024.
- **Not done:** PsycINFO searching. Reading the Web of Science result list (it needs the pane visible or the Starter API).
