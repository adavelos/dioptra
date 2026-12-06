# Feedback process

> Scope: how what people send from Dioptra's Feedback box becomes a reviewed ticket, a backlog row and a delivered
> change: roles, steps, states and files. Modelled on the specs manager's feedback process.
> Never holds: the tickets (`feedback/`, local and git-ignored), the open items ([BACKLOG.md](../BACKLOG.md)).
> The agent's exact steps are the skill [.claude/skills/feedback-triage/SKILL.md](../.claude/skills/feedback-triage/SKILL.md);
> this page and the skill change in the same commit.

## 1. Roles

- **User**: anyone signed in to Dioptra, in any role; sends a message and up to five screenshots
- **Agent**: downloads the items, writes the tickets and the backlog rows (the skill `feedback-triage`)
- **Owner**: reads the items, names those to analyse, and approves, changes, merges, splits or dismisses each ticket

## 2. Flow

```mermaid
flowchart TD
  A[Download: ./make.sh feedback pull] --> B[Agent lists new items, links item.html]
  B --> C{Owner reads item.html}
  C -->|names items, adds context| D[Agent writes ticket.md]
  D --> E{Owner review}
  E -->|approve, change, merge, split| F[Agent writes backlog rows]
  E -->|dismiss| G[Key on the Dismissed line]
  F --> H[Change ships]
  H --> I[Ticket implemented, then deployed]
```

The agent stops at each diamond and waits.

## 3. States

The state is the State field of the item's `ticket.md`, nothing else; `./make.sh feedback sort` files every item under
the folder that matches.

| State in `ticket.md` | Folder | Means |
|---|---|---|
| (no ticket) | `1-not-analyzed/` | Downloaded, not analysed |
| `analyzed`, `dismissed` | `2-analyzed/` | A ticket exists, the owner has not decided, or the item is dismissed |
| `decided`, `approved`, `filed` | `3-decided/` | The owner decided; the change is not merged |
| `implemented` | `4-implemented/` | Merged to `develop`, not running on the server yet |
| `deployed` | `5-deployed/` | The server runs a build that contains the change |

## 4. Files

```
feedback/                      git-ignored, one copy per machine
  1-not-analyzed/ ... 5-deployed/
    prod-<id>/                 one item; backlog key prod#<id>
      item.json                author, role, screen (context), workspace (mode), time, build, message, screenshot names
      screenshot-<n>.<ext>     what the user sent
      item.html                the item as sent, in one page; rewritten on every pull
      ticket.md                the analysis
```

- `./make.sh feedback pull` reads the server only: `docker exec dioptra dioptra-feedback export` over SSH. It never
  writes there. `--local` reads the dev database instead, under keys `local-<id>`
- Feedback ids are never reused (`AUTOINCREMENT`). If a restored database ever brings an id back with another time,
  the newcomer is kept under `prod-<id>-<YYYYMMDD>`
- `feedback/` is the only copy of the triage. The items themselves stay in the server's database and its backups

## 5. The ticket

The template is in the skill. In short: fields (user, role, sent, build, screen, workspace, issue type, severity,
related, state, backlog id), the message word for word, what each screenshot shows, the analysis with code references,
the technical changes in text, the real alternatives only, and one recommendation.

Issue type maps to the backlog class: Defect D, Change request G, Question Q. Severity: Blocker, a main task stopped
with no workaround; High, a wrong result or a main task made hard; Medium, a frequent annoyance; Low, cosmetic or rare.

A ticket that touches how a figure is derived (a balance, a position, a margin) says so in its own line: the owner and
the practice are the only people who can tell whether the new number is right.
