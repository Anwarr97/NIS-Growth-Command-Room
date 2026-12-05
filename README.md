# NIS Growth Command Room

The Nermien Ismail Schools growth plan — 44 initiatives across 7 tracks — as one shared,
editable room rather than a document.

**The working room:** https://claude.ai/artifact/PFXy6YWHfiW3Z8FBUYzRtn — shared and live;
what the team edits here, everyone sees.

**This copy:** https://anwarr97.github.io/NIS-Growth-Command-Room/ — the same screens, but
**solo**. The shared database only exists inside claude.ai, so this page falls back to the
browser it is open in and says **"This browser only"** in the header. Edits made here reach
nobody. Use it to read the plan or to show it; use the room above to work in it.

**Last published:** 5 December 2026

---

## What is in it

| View | What it is for |
|---|---|
| **Plan** | NIS in the centre; tracks bloom outward, click one to open its initiatives, click an initiative to open its pipeline (owner, next step, deadline, progress, goal, KPI, what must happen first). Every branch is editable where it sits; ✕ removes an initiative from the plan. |
| **Check-in** | The weekly round: each owner's initiatives, what moved, a status note written from the data — then the resources behind their work, each asking for the one capacity number nobody can derive. |
| **Resources** | What the school already owns — 9 human, 9 physical — who in the plan is already spending it, and what nothing claims. |
| **Table** | Everything sortable, plus anything removed from the plan, with a way to put it back. |
| **Dashboard** | Progress, what is past its deadline, what is blocked, and the resources rollup. |

## The two rules it is built on

**1. No number is invented.** Progress defaults (Idea → 0%, Planned → 10%) are defaults,
not measurements. Every dependency carries a quote from the brief that justifies it. Every
resource capacity ships **blank with its unit next to it**, so an empty field reads as a
question somebody can answer rather than as a zero.

**2. The file underneath is never rewritten.** `data/*.json` is the baseline; every change
anyone makes is an override stored on top of it. That is why *Revert* always works, why a
removed initiative can always come back, and why *Export changes* can show what the file
said and what it says now, side by side.

## Shared editing

Changes go to the artifact's own database and every open page sees them live — the header
says **Shared · live** when that is true, and **This browser only** when it is not, rather
than pretending.

There is one document per initiative and one per resource, never one for the whole plan:
writes are last-writer-wins, so two owners editing two different rows must not overwrite
each other.

> **To let the team edit it, share the artifact as Contributors.** Viewers and Commenters
> can read it but cannot write — they will see the fields but their edits will be refused.

## Files

```
index.html            all styling and the page shell
app.js                state, filters, the detail panel, editing, CSV export
store.js              the shared database, the localStorage fallback, the write queue
tree.js               the Plan view — the bloom, the medallion in the centre, inline editing
checkin.js            the weekly check-in and the generated status note
resources.js          the Resources view
views2.js             the Table and the Dashboard
data/initiatives.json 44 initiatives — the baseline
data/resources.json   18 resources, each with the brief it came from
```

## Still open

- The artifact is **private**. Share it as **Contributors** for the team.
- All 18 resource capacities are blank — the weekly check-in asks each owner for theirs.
- `thumb.png` exists (1200×630) but is not wired up as the artifact's cover image.
- Owners, quarters and scores throughout are **proposals for discussion**, not decisions.
