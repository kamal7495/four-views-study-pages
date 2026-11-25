# How to use this learning

This is a set of 31 study pages and a review library. Each page teaches one subject in several "views". The pages are plain HTML files: open them in a browser, no install and no server needed. This guide is for the learner; `README.md` is for whoever maintains the pages.

## 1. Start here

1. Open `index.html` (the library). It lists the 31 subjects in groups and has the spaced-repetition review.
2. Pick one subject and open its page (for example `python-fundamentals.html`). Finish that page before starting a second one.
3. Come back to the library each day for a short review of what you learned.

If you use the Claude-hosted copies, the library links to private artifact pages instead of local files. Only the owner can open those links.

## 2. What is in a page

Every page has the same tabs. Some pages add a few more.

| Tab | What it is for | How to use it |
| :- | :- | :- |
| **Learn** | 10 to 17 concepts, each with a plain explanation, an analogy, an "Instead of / Try" code pair and a one-line rule of thumb. | Read one concept at a time. Say the one-line rule aloud before moving on. The jump chips at the top take you to any concept. |
| **Lab** (or **Build**) | A sequence of steps run on real code, with the output recorded. Each step asks you to predict the result before you reveal it. | Write your prediction first, then reveal. A wrong prediction is the useful part: find out why. |
| **Flow** | A step-through trace of one request or process across the parts of the system. Some steps ask a question. | Step slowly and answer each question before the next step. |
| **Decide** | A scenario quiz: eight decisions in one situation, each with tempting wrong options. | Choose, then read why the traps fail. The explanation cites what the lab measured. |
| **Explore** | Interactive arithmetic or sizing (System Design, SQL, AWS AI Practitioner, DSA, RAG). | Change the inputs and watch the numbers. |
| **Quiz** | 16 to 26 multiple-choice questions with an explanation for each. | Answer without looking at the page. The answer position and option length give no hints. |
| **Debug** | About ten broken setups with the symptom and the code. | Name the root cause before opening the options. |
| **Further reading** | At the bottom of Learn. Links to the official docs and free books used to check the page. | Read these when you need depth. |

Pages with a Zoom Map, Roadmap or Courier (Software Architecture, Cyber Security, Better English) use those views in place of Lab or Flow.

## 3. A way to work through one subject

A week per subject works well. This matches the plan the library shows under "This week's focus".

| Day | Do this |
| :- | :- |
| Monday | Read Learn. Walk the Lab steps and predict each result. Trace one diagram end to end. |
| Tuesday | Close the page. Rebuild a small piece or sketch a design from memory, then compare and mark the gaps. |
| Wednesday | Work Decide and Flow, then do a mixed review in the library. |
| Thursday | Work Debug. Explain each root cause before you open the options. Read the edge cases in Learn again. |
| Friday | Closed-book audit in the library, then defend one design out loud. |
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

**Java and Spring**: Spring and Spring Boot, Java 5 to 17, Cucumber BDD.
**Front end and testing**: Angular, Playwright.
**Platform and delivery**: Git and Gerrit, DevOps, REST API Design, FastAPI, Docker, Linux and Shell.
**Architecture and design**: System Design, Software Architecture.
**Certification and security**: AWS AI Practitioner, Cyber Security.
**Communication**: Better English.
**Algorithms and data**: Data Structures and Algorithms, SQL and PostgreSQL 17, Python Fundamentals, Data Engineering with NumPy and Pandas.
**AI and agents**: Maths for AI, Classical Machine Learning, Neural Networks and LLMs (Zero to Hero), Fine-Tuning LLMs, Prompt Engineering, RAG Systems, Model Context Protocol, LangGraph, AI Security and Evaluation, AI Product Lifecycle, AI Capstone Projects.

### Suggested orders

- **AI engineer path:** Python Fundamentals, Linux and Shell, Data Engineering, Maths for AI, Classical ML, Zero to Hero, Prompt Engineering, RAG, Fine-Tuning, MCP, LangGraph, AI Security and Evaluation, then AI Capstone Projects. Add REST, FastAPI and Docker before the capstone.
- **Backend engineer path:** Java 5 to 17, Spring, SQL, REST, System Design, Docker, DevOps, Software Architecture.
- **Interview preparation:** the subject's Quiz and Debug tabs, then the library's closed-book audits. Use System Design with the Flow and Explore tabs.

## 6. How far to trust the numbers

The pages say where each number comes from.

- **Lab numbers** come from runs recorded in `src/labs/<name>/out/`. The version of each tool is shown under the page title ("Lab run on ...").
- **Scripted parts are labelled.** The Prompt Engineering, AI Security and Capstone labs use a scripted model and call no real LLM, so they teach the system around a model, not language quality.
- **Doc-sourced notes are labelled** ("from the docs; not run in this lab"). Examples: Spring gRPC, Playwright's cookie-matching change, and streaming replication in PostgreSQL.
- **Timings vary** by machine. Treat them as orders of magnitude.
- **Some pages have no official source to check against** (RAG Systems, Software Architecture, AI Product Lifecycle, Better English). Their numbers come from their own labs or are conceptual.
- **Check version-sensitive facts** (Spring, Angular, Playwright, FastAPI, MCP) against the Further reading links before you rely on them.

## 7. Running the labs yourself

Each lab lives in `src/labs/<name>` and has a `run-all.sh`. They need tools that are not committed:

- Python labs use the virtual environments under `src/labs/*/.venv` (create them with `.tools/uv/uv venv` and install the packages the lab README names).
- Docker and Linux use the project-local Docker tools in `.tools/docker` and a Colima VM (`. .tools/docker/env.sh`, then `colima start --vm-type vz --cpu 2 --memory 3 --disk 10`; stop it with `colima stop`).
- Spring needs JDK 21 or later and downloads Maven dependencies on first run.
- Playwright and Angular need Node from `.tools/node` and a one-time `npm install`; Playwright also needs `npx playwright install chromium`.

The README lists each lab's command and how long it takes. Re-running a lab changes timings slightly, so rebuild the page (`./build-all.sh`) only if you want the new numbers on it.

## 8. Study with a partner

For the Zero to Hero course, you can ask Claude to act as a strict Socratic study partner: it gives hints, not code solutions, asks for your prediction before you run anything, and turns what you learn into review cards. Ask for that explicitly at the start of a session.
