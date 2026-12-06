# CLAUDE.md

**Read `AGENTS.md` first: it holds the rules for this codebase, and it applies in full.** `README.md` explains the
domain and the design.

What follows is only what is specific to working here through Claude Code.

## Where things run

Everything builds, runs and tests in WSL: `./make.sh dev`, `./make.sh test`, `./make.sh up`. The Windows desktop build
is retired (tag `desktop-final`); there is no Rust toolchain to defer to.

## Before editing

Read the file. `store.js` and `service.py` both have strong internal conventions, and a patch that ignores them is
worse than no patch.

## Talking about numbers

If a change alters how any figure is derived (a balance, a position, a margin, a rollup), call that out on its own,
not buried in a summary. The owner and the practice are the only people who can tell whether the new number is right.

## Scope

Do what was asked. `BACKLOG.md` and the end of `README.md` list what is not done yet; that list is not an invitation.
If you notice something broken while working, mention it and continue with the task at hand.
