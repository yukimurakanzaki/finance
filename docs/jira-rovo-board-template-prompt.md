# Prompt for Jira Rovo — board / space template recommendation

Paste everything below the line into Rovo. Edit the bracketed bits first if
they've drifted.

---

I want to set up Jira to plan and monitor work on a personal software project.
Recommend the right project/board template (and, if useful, a paired Confluence
space template), then give me the concrete configuration to build it. Here's the
full context.

## The project

**FI Dashboard** — a personal household finance web app. It answers one
question: "how much can I safely spend today / this week / this month?" It also
shows an assets position and a category spend report. It is not a work project
and has no external stakeholders, customers, or deadlines imposed by anyone else.

Stack: Vite + React 19, Dexie (IndexedDB, local-first) syncing to Supabase
(Postgres + RLS + Edge Functions). Pure-function calculation "engines" with a
golden test suite in Vitest. Deployed as a PWA.

## The team — this is the unusual part

- **One human**: me. I am simultaneously the product owner, the architect, the
  reviewer, and the only person who ever looks at the board.
- **AI coding agents** do essentially all the implementation (Claude Code,
  plus a second builder agent). They work from written plan documents, one task
  at a time, each on its own git branch.
- There are no standups, no sprint ceremonies, no cross-team dependencies, and
  no reason to measure velocity or capacity. Nobody needs a status update from
  me.

So I need Jira for **memory and visibility**, not coordination. The failure mode
I'm trying to fix is: I lose track of which of the many planned tasks are done,
which are in flight, which are blocked on a decision only I can make, and which
ideas I wrote down months ago and forgot.

## How work actually flows today (all in markdown + git)

1. I write a **plan document** in `docs/plans/` — e.g. a "sprint brief" that
   contains a numbered list of tasks (Task 1 … Task 5), each with a scope, the
   files it may touch, verification steps, and a per-task definition of done.
2. Each task becomes **one branch → one commit → one pull request** on GitHub.
3. I review the PR, sometimes bounce it back for rework, then merge.
4. A **session handoff doc** (`docs/session.md`) records what changed, what was
   verified, what remains, and known risks — this is how context survives
   between working sessions.
5. Larger architectural work is grouped into **phases** described in a proposal
   doc; those span weeks to months.
6. A separate **backlog / ideas** file holds things I might do someday, most of
   which never get scheduled.

A task is "done" only when: type check clean, full test suite green, no new lint
errors in touched files, the plan doc's verification steps pass, and the session
handoff doc is updated.

## What I want the board to do for me

- Show me **what to pick up next** when I sit down, without reading four
  markdown files first.
- Show me **what is in flight right now** and how far along it is — including
  work an agent is doing on a branch that isn't merged yet.
- Make **blocked-on-me decisions** unmissable, separately from blocked-on-code.
- Keep the **near-term queue** visually separate from the **someday backlog**,
  so the backlog doesn't drown the queue.
- Give me a **months-level roadmap view** of the phases, not just a flat list.
- Link a work item to its **GitHub branch / PR**, and ideally move the item
  automatically when the PR opens and when it merges.
- Let me record **decisions and rationale** somewhere durable and linkable, so I
  stop re-litigating settled architecture choices.

## Constraints

- Jira Cloud, [free plan / standard plan — confirm which], single user.
- I will be maintaining this alone, so **setup and upkeep cost matters a lot**.
  A config that needs constant grooming is worse than a slightly cruder one that
  runs itself.
- My source of truth for detailed specs is markdown files in the git repo. I'm
  open to moving some of that into Confluence, but tell me honestly whether
  that's worth it for a solo project or whether Jira should just link out to the
  repo.
- GitHub is the code host. [Note whether the GitHub for Jira integration is
  already installed.]

## What I want back from you

Please answer with all of the following:

1. **The recommendation** — which project template (team-managed vs
   company-managed; Scrum vs Kanban vs Jira Product Discovery vs Jira Work
   Management vs anything else you think fits), and *why it fits a solo human
   plus AI builders* specifically. Don't give me the generic pitch.
2. **Two runner-up options** with the honest trade-off against the winner, and
   the condition under which I should have picked each one instead.
3. **Issue type hierarchy** — how my concepts (phase → plan doc → task → PR,
   plus bugs, decisions, and someday-ideas) should map onto epics / stories /
   tasks / subtasks. Say explicitly where my model does *not* map cleanly and
   what to do about it.
4. **Workflow statuses and transitions** that match reality: written but not
   started, agent building, awaiting my review, rework, verified, done. Include
   how "blocked on a decision I owe" is represented — status, flag, or field —
   and why.
5. **Board configuration** — columns, swimlanes, WIP limits (or a reasoned
   argument that WIP limits are pointless for one person), and card layout
   fields.
6. **Custom fields** worth adding, and just as importantly which default fields
   I should strip out because they're noise at this scale (story points?
   assignee? sprints?).
7. **Saved filters / JQL** for each of the views I described above, written out
   ready to paste.
8. **Automation rules** — especially GitHub PR-opened and PR-merged transitions,
   plus anything that reduces manual grooming. Give me the rule triggers and
   actions concretely.
9. **Confluence pairing** — recommend a space template *only if* it earns its
   keep here, and say what should live in Confluence versus stay in the repo.
10. **A setup checklist in execution order**, so I can build this in one sitting.
11. **What NOT to set up** — the Jira features that are a net negative for a
    one-person, AI-assisted project, so I don't cargo-cult a team process.

If anything above is ambiguous or you need to know something about my Jira
instance before you can answer well, ask me first rather than guessing.
