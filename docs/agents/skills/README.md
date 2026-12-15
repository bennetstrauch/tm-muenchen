# Agent skills — what we have and how to use them

This repo drives development through **Matt Pocock's skill library** (the
`mattpocock-skills@claude-plugins-official` plugin, v1.2.3), plus a few of our
own local skills. This page is the map: which skills exist, the workflow they
form, and how to run it. Full per-skill reference pages for the main flow are
saved alongside this file; the live source of truth is
[aihero.dev](https://www.aihero.dev).

---

## The main workflow

```txt
grill-with-docs → to-spec → to-tickets → implement → code-review
```

One sentence per step:

| # | Skill | What it does | Reference |
|---|---|---|---|
| 1 | **grill-with-docs** | Interviews you until the plan and its vocabulary are settled; writes terms into `CONTEXT.md` and hard decisions into `docs/adr/` **inline, during the session**. | [grill-with-docs.md](grill-with-docs.md) |
| 2 | **to-spec** | Synthesises the settled conversation into one spec issue on the tracker (no re-interview). It records decisions; it does not make them. | [to-spec.md](to-spec.md) |
| 3 | **to-tickets** | Cuts the spec into **tracer-bullet** vertical-slice tickets, each sized for one fresh context window, with blocking edges declared. | [to-tickets.md](to-tickets.md) |
| 4 | **implement** | Builds **one ticket per fresh session**: drives `tdd` at the agreed seams, typechecks, runs the suite, runs `code-review`, commits to the current branch. | [implement.md](implement.md) |
| 5 | **code-review** | Reviews the diff against a fixed point on two axes — **Standards** (built right?) and **Spec** (right thing?) — in separate sub-agents. | [code-review.md](code-review.md) |

### How to use it, end to end

1. **Start fuzzy → `/grill-with-docs`.** In a repo, at the start of a change, when the words aren't settled. Watch `CONTEXT.md` change term-by-term as you go. Few or no ADRs is normal and correct.
2. **Decide the branch:**
   - **Fits one context window?** Skip steps 2–3. Go straight to **`/implement`** in the same conversation.
   - **Spans several sessions?** Continue to **`/to-spec`**.
3. **`/to-spec`**, then **`/to-tickets`** — *in the same context window*, without `/clear` or `/compact` between them (a large spec truncates when re-fetched from the tracker).
4. **`/implement #<ticket>`** — one ticket per fresh session, `/clear` between tickets. Check you're on the right branch first: it commits, and does not create one.
5. **`/code-review <fixed-point>`** — runs inside `implement`, but prefer a **fresh session** for an honest review (an agent reviewing its own diff is biased). Commit first; it diffs `<fixed-point>...HEAD` and cannot see uncommitted work.

### Shortcuts and on-ramps

| Situation | Do this |
|---|---|
| Decided, fits one window | Skip spec + tickets → **`/implement`** |
| One concrete behaviour, test-first, no spec | **`/tdd`** directly |
| Not in a repo yet, just thinking | **`/grill-me`** (same interview, no files) |
| Effort too big for one planning session | **`/wayfinder`** to chart it, then it merges back in at `to-spec` |
| Incoming bug / someone else's request | **`/triage`** first (don't triage tickets `to-tickets` made — they're agent-ready) |
| Something broken, cause unknown | **`/diagnosing-bugs`** |
| Not sure which skill fits | **`/ask-matt`** — the router (see below) |

### Context hygiene (the rule that bites people)

- Keep `to-spec` → `to-tickets` in **one unbroken window**.
- `implement` is **one ticket per fresh window**, cleared between.
- At a phase boundary, `/ask-matt` frames the choice: **continue** (next phase needs it verbatim) · **`/clear`** (everything behind is disposable) · **handoff** (must travel elsewhere) · **subagent** (tight enough to run unattended) · **`/compact`** (default fallback).

---

## Skills available

### Matt Pocock plugin — `mattpocock-skills@claude-plugins-official`

**Main-flow + planning (you invoke these; the agent won't reach for them itself):**
`grill-with-docs`, `to-spec`, `to-tickets`, `implement`, `grill-me`,
`wayfinder`, `to-questionnaire`, `triage`, `improve-codebase-architecture`,
`setup-matt-pocock-skills`, `ask-matt`.

**Model-invocable (the agent may reach for these when relevant):**
`diagnosing-bugs`, `tdd`, `prototype`, `research`, `domain-modeling`,
`codebase-design`, `code-review`, `resolving-merge-conflicts`, `wizard`,
`grilling`, `writing-for-agents`.

**Supporting / productivity:** `handoff`, `teach`, `wait-what`,
`writing-beats`, `writing-fragments`, `writing-shape`, `git-guardrails-claude-code`,
`migrate-to-shoehorn`, `scaffold-exercises`, `setup-pre-commit`.

Key supporting skills worth knowing:
- **`ask-matt`** — a router, not a doer. Maps "here's my situation" to the skill or flow to type next, then stops. Cannot route to custom/third-party skills. Where it disagrees with a skill's own `SKILL.md`, the `SKILL.md` wins.
- **`tdd`** — the red-green inner loop `implement` drives per seam. A **seam** is "the public boundary you observe behaviour at without reaching inside." Non-negotiable rule: **no test at an unconfirmed seam**. Use standalone only for one concrete behaviour with defined inputs/outputs.
- **`domain-modeling`** — the glossary-and-ADR discipline `grill-with-docs` delegates its writing to.
- **`codebase-design`** — shared vocabulary for designing deep modules and deciding where a seam goes.

### Our own local skills (kept, not part of the plugin)

These live in `~/.claude/skills/` and remain our house tools:
- **`pre-impl`** — pre-implementation contract: find existing abstractions, state the simplest approach, flag any bypass, get sign-off. Run before `/implement` or manual coding. See ADR-0002.
- **`craft`** — senior craft audit of the diff **before committing** (5-angle quality review).
- **`caveman`**, **`use-railway`**, **`obsidian-vault`**, **`qa`**, **`design-an-interface`**, **`write-a-skill`**, **`request-refactor-plan`**, **`edit-article`** — situational tools, unchanged.

> **Naming note:** the plugin renamed several old skills. `to-prd`→**`to-spec`**,
> `to-issues`→**`to-tickets`**, `review`→**`code-review`**,
> `diagnose`→**`diagnosing-bugs`**, `ubiquitous-language`→**`domain-modeling`**,
> `zoom-out`→**`codebase-design`**. The old copies were removed on 2026-08-30
> (backed up under `~/.claude/backups/skills-removed-2026-08-30/`).

---

## Reference pages

The five main-flow skills are saved in full here so the flow is legible without
a network round-trip:

- [grill-with-docs.md](grill-with-docs.md) — [source](https://www.aihero.dev/skills-grill-with-docs)
- [to-spec.md](to-spec.md) — [source](https://www.aihero.dev/skills-to-spec)
- [to-tickets.md](to-tickets.md) — [source](https://www.aihero.dev/skills-to-tickets)
- [implement.md](implement.md) — [source](https://www.aihero.dev/skills-implement)
- [code-review.md](code-review.md) — [source](https://www.aihero.dev/skills-code-review)

For any other skill, or when unsure which flow fits, ask the router: `/ask-matt`.
