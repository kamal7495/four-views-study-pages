# How to use this learning

This is a set of 54 study pages and a review library. Each page teaches one subject in several "views". The pages are plain HTML files: open them in a browser, no install and no server needed. This guide is for the learner; `README.md` is for whoever maintains the pages.

## 1. Start here

1. Open `index.html` (the library). It lists the 54 subjects in groups and has the spaced-repetition review.
2. Pick one subject and open its page (for example `python-fundamentals.html`). Finish that page before starting a second one.
3. Come back to the library each day for a short review of what you learned.

The library's Spring lesson is in the `spring-and-spring-boot` folder next to `index.html`; open it from the library or open its `index.html`.

If you use the Claude-hosted copies, the library links to private artifact pages instead of local files. Only the owner can open those links.

## 2. What is in a page

Every page has **Learn** and **Quiz**. The other tabs vary, so check which tabs your page has. Older pages call the hands-on tab **Build** and newer pages call it **Lab**; they are the same idea.

| Tab | What it is for | How to use it |
| :- | :- | :- |
| **Learn** | 10 to 17 concepts, each with a plain explanation, an analogy and a one-line rule to say aloud. Newer pages also give an "Instead of / Try" code pair for each concept; older pages give one code example. At the bottom is a **Further reading** list of the official docs and free books used to check the page. | Read one concept at a time and say its rule aloud before moving on. The chips at the top jump to any concept. |
| **Lab** or **Build** | Steps run on real code, with the output recorded. Each step asks you to predict the result before you reveal it. | Write your prediction first, then reveal. A wrong prediction is the useful part: find out why. |
| **Flow** | A step-through trace of one request or process across the parts of a system. Some steps ask a question. | Step slowly and answer any question before moving on. |
| **Decide** | A scenario quiz: eight decisions in one situation, each with tempting wrong options. | Choose first, then read why the traps fail. |
| **Explore** | Interactive arithmetic or sizing. | Change the inputs and watch the numbers. |
| **Quiz** | 15 to 26 multiple-choice questions, each with an explanation. | Answer without looking back at the page. Options are written so that their length and position do not give the answer away. |
| **Debug** (or **Fix it**) | 7 to 12 broken setups, each with the symptom and the code. | Name the root cause before you open the options. |

**Which tabs each page has**

| Tabs | Pages |
| :- | :- |
| Learn, Lab, Flow, Decide, Quiz, Debug | AI Capstone Projects, AI Security and Evaluation, Classical ML, Data Engineering, Docker, FastAPI, Fine-Tuning, LangGraph, Linux and Shell, Maths for AI, MCP, Prompt Engineering, Python Fundamentals, REST API Design |
| Learn, Build, Flow, Decide, Quiz, Debug | The 23 pages added in December 2026 (Data Vectorization through JNI; see section 5). Their Build tab is a worked walkthrough with illustrative output rather than a recorded lab run. |
| Learn, Lab, Explore, Flow, Quiz, Debug | Data Structures and Algorithms, Java 5 to 17, RAG Systems, SQL and PostgreSQL, System Design, Zero to Hero |
| Learn, Build, Flow, Quiz, Debug | Angular, DevOps, Git and Gerrit, Playwright, Spring |
| Learn, Lab, Flow, Quiz, Debug | Cucumber BDD |
| Learn, Lab, Simulate, Decide, Quiz, Debug | AI Product Lifecycle (**Simulate** is a what-if model you change) |
| Learn, Lab, Map, Decide, Quiz, Debug | Software Architecture (**Map** is a zoomable map of the architecture) |
| Learn, Build, Explore, Quiz, Debug | AWS AI Practitioner |
| Learn, Lab, Flow, Quiz, Game, Roadmap | Cyber Security (**Game** is a small exercise, **Roadmap** a learning path; it has no separate Debug tab) |
| Learn, Rewrite, Quiz, Fix it, Town | Better English (**Rewrite** and **Fix it** are exercises, **Town** is a practice scenario) |

**Experienced or Learning level.** Each page has a Level switch at the top. *Experienced* (the default) folds the analogies away. In the Lab you predict first, explain in your own words, and can write each file from memory. *Learning* shows everything up front. If a subject is new to you, switch to Learning.

## 3. A way to work through one subject

A week per subject works well. The library shows a similar plan for the day in its "This week's focus" panel, with a Mark Block 2 done button. Its wording differs a little (for example, on Monday it says to add no new cards until you write your own at the end of the session).

| Day | Do this |
| :- | :- |
| Monday | Read Learn. Walk the Lab steps and predict each result. Trace one diagram end to end. |
| Tuesday | Close the page. In the Lab at Experienced level, write a file from memory, then compare and mark the gaps. If the Lab has no code to rebuild (Better English, and others where the steps are commands and output), sketch the design or explain a concept from memory instead. |
| Wednesday | Work Decide if the page has it (otherwise Explore or Flow), then do a mixed review in the library. |
| Thursday | Work Debug (or Fix it). Explain each root cause before you open the options, then re-read the concepts its explanations point to. |
| Friday | A 30-minute transfer audit: a closed-book audit in the library for this subject, then explain one design decision out loud and say what would change your mind. The library also links an interview coach; that link goes to a private Claude page, so it only works for the owner. |
| Saturday | Optional: review what is due and write a summary from memory. |
| Sunday | Rest. At most a short review. |

Daily, in the same slot: review what is due (about 20 minutes), do the day's deep work (45 to 55 minutes), then write three to six of your own cards (10 to 15 minutes).

## 4. The review library

Every quiz and debug question from every page is a card in `index.html`.

- **Recall first (on by default).** The options stay hidden until you have answered in your head. Turn it off if you want to see the options at once.
- **Free recall.** Write the answer with no options, see the real one, then grade yourself: had it, partly, or missed.
- **Sure / Not sure.** A right answer you marked "Not sure" is treated as hard, so it comes back sooner.
- **Scheduling.** Cards are scheduled with FSRS-6 using its published default weights, aiming for about 90% recall at the next review. A wrong answer comes back tomorrow and again at the end of the same session. The library does not fit personal weights.
- **Limits per day.** At most 8 new questions and about 25 minutes of review. When too much is due, new questions pause until you catch up.
- **Closed-book audit.** Eight cards from one subject you last answered 30 or more days ago. You write an answer first; the score is recorded without changing your schedule.
- **Your own cards.** You can write your own cards (a limit of six a day) in the same free-recall style.
- **Habit line.** It shows your study days over the last 28 days, with Sundays off, against an 80% target.
- **Suspend.** You can suspend a card you no longer want.

Your progress is stored in your browser. The Claude-hosted library also keeps it in that artifact's own storage. Clearing your browser data on the local copy clears your progress, so don't.

## 5. The subjects

**Java and Spring**: Spring and Spring Boot, Java 5 to 17, Java 18 to 21, Design Patterns in Java, Java Testing (JUnit, Mockito, AssertJ), Hibernate and JPA, Gradle for Multi-Module Java, Swing and the Event Dispatch Thread, JNI, SWIG and Native Libraries, Cucumber BDD.
**Front end and testing**: Angular, TypeScript for Angular Developers, RxJS and NgRx, GraphQL, Apollo and AG Grid, Playwright.
**Platform and delivery**: Git and Gerrit, GitLab CI, Jenkins and Gerrit, DevOps, Observability, REST API Design, FastAPI, Docker, AWS Serverless Core, Linux and Shell.
**Architecture and design**: System Design, Software Architecture.
**Certification and security**: AWS AI Practitioner, Cyber Security, OAuth 2.0, OIDC and JWT.
**Communication**: Better English.
**Algorithms and data**: Data Structures and Algorithms, SQL and PostgreSQL 17, JDBC and Oracle SQL, Neo4j and Cypher, XML, XSD and XSLT, Python Fundamentals, Data Engineering with NumPy and Pandas.
**AI and agents**: Maths for AI, Classical Machine Learning, Neural Networks and LLMs (Zero to Hero), Fine-Tuning LLMs, Prompt Engineering, Data Vectorization, Document Ingestion for RAG, RAG Systems, LangChain Essentials, Model Context Protocol, LangGraph, AI Coding Agents and Harness Engineering, AI Security and Evaluation, AI Product Lifecycle, AI Capstone Projects.
**Finance and domain**: Collateral Management for Engineers, Fixed Income and Structured Finance for Engineers.

### Suggested orders

- **AI engineer path:** Python Fundamentals, Linux and Shell, Data Engineering, Maths for AI, Classical ML, Zero to Hero, Prompt Engineering, RAG, Fine-Tuning, MCP, LangGraph, AI Security and Evaluation, then AI Capstone Projects. Add REST, FastAPI and Docker before the capstone.
- **Backend engineer path:** Java 5 to 17, Spring, SQL, REST, System Design, Docker, DevOps, Software Architecture.
- **Interview preparation:** the subject's Quiz and Debug tabs, then the library's closed-book audits. Use System Design with the Flow and Explore tabs.

## 6. How far to trust the numbers

The pages say where each number comes from.

- **Lab numbers** come from runs recorded in `src/labs/<name>/out/`. The library lists the tool version behind each subject ("Lab run on ..."), and each page's subtitle and Lab steps name the versions too.
- **The 23 pages added in December 2026 have no lab run.** Their Build steps show illustrative output, written to be realistic but not recorded on a machine, and the library shows no "Lab run on" line for them. Check their numbers and version-specific details against the Further reading links.
- **Scripted parts are labelled.** The Prompt Engineering, AI Security and Capstone labs use a scripted model and call no real LLM, so they teach the system around a model, not language quality.
- **Doc-sourced notes are labelled** ("from the docs; not run in this lab"). Examples: Spring gRPC, Playwright's cookie-matching change, and streaming replication in PostgreSQL.
- **Timings vary** by machine. Treat them as orders of magnitude.
- **Some pages have no official source to check against** (RAG Systems, Software Architecture, AI Product Lifecycle, Better English). Their numbers come from their own labs or are conceptual.
- **Check version-sensitive facts** (Spring, Angular, Playwright, FastAPI, MCP) against the Further reading links before you rely on them.

## 7. Running the labs yourself

Each lab lives in `src/labs/<name>` and has a `run-all.sh`. They need tools that are not committed, and the original machine's copies were deleted on 2026-11-26, so install them fresh (the README's "Restoring the tools" section lists versions and sources). If you received the zip copy, unzip all 10 parts into one folder and run `sh four-views-study-pages/restore-extensions.sh` first. You do not need any of this to study from the pages.

- Python labs use a virtual environment per lab, or the shared one in `src/labs/api/.venv` or `src/labs/karpathy/.venv` (the lab's `run-all.sh` says which). You create them yourself with `.tools/uv/uv venv` and install the packages the README names; they are not committed.
- Docker and Linux use the project-local Docker tools in `.tools/docker` and a Colima VM (`. .tools/docker/env.sh`, then `colima start --vm-type vz --cpu 2 --memory 3 --disk 10`; stop it with `colima stop`).
- Spring needs JDK 21 or later and downloads Maven dependencies on first run.
- Playwright and Angular need Node from `.tools/node` and a one-time `npm install`; Playwright also needs `npx playwright install chromium`.

The README lists each lab's command and how long it takes. Re-running a lab changes timings slightly, so rebuild the page (`./build-all.sh`) only if you want the new numbers on it.

## 8. Study with a partner

For the Zero to Hero course, you can ask Claude to act as a strict Socratic study partner: it gives hints, not code solutions, asks for your prediction before you run anything, and turns what you learn into review cards. Ask for that explicitly at the start of a session.

## Words used in this guide

- **View / tab:** one way of studying a subject (reading, a lab, a quiz, a debug set).
- **Lab:** code run for real, with the output recorded on the page.
- **Recall vs recognition:** recall means producing the answer from memory; recognition means picking it from options. Recall is harder and sticks better.
- **Spaced repetition:** reviewing a card just before you would forget it, so the gaps between reviews grow.
- **FSRS-6:** the published scheduling model the library uses to choose the next review date.
- **Closed-book:** answering without looking at the page or the options.
- **Root cause:** the underlying reason a symptom appears, not the symptom itself.
- **Artifact:** a page published on claude.ai. The local HTML files need no account.
- **Mixed review:** a library session that interleaves cards from different subjects.
