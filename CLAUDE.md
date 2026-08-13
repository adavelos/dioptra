# CLAUDE.md

**Read `AGENTS.md` first — it holds the conventions and constraints for this
codebase, and it applies in full.** `README.md` explains the domain and the
architecture.

What follows is only what is specific to working here through Claude Code.

---

## Where things run

Source is edited in **WSL**; the app builds and runs on **Windows**. You cannot
verify a Rust change from here — `cargo` will not build against WebView2 and
MSVC under WSL.

So: when a change touches `src-tauri/`, make the edit, say plainly that it is
unverified, and ask the user to run `npm run dev` and paste the result. Do not
describe a backend change as working, fixed, or done on the strength of having
written it.

Frontend-only changes to `app/` are different — those can be reasoned about from
the browser fallback path, though the user still has the final word.

## The compile loop

Expect Rust errors; most of this backend has been compiled only a handful of
times. When the user pastes one:

- Fix the specific error. Do not refactor the surrounding code while you are
  there — it makes the next error harder to attribute.
- Apply the fix to the WSL source, and check whether the user is building from a
  separate Windows copy. If they are, the fix has not reached their build. Say so.
- One error at a time is fine. `rustc` reports cascades, and the second and third
  messages often vanish once the first is fixed.

## Before editing

Read the file. `store.js` and `commands.rs` both have strong internal
conventions, and a patch that ignores them is worse than no patch — this project
is small enough that consistency is still achievable and worth keeping.

## Talking about numbers

If a change alters how any figure is derived — a balance, a position, a margin,
a rollup — call that out on its own, not buried in a summary. The user is the
only person who can tell whether the new number is the right one.

## Scope

Do what was asked. This codebase has a long list of things that are not done yet
(see the end of `README.md`); that list is not an invitation. If you notice
something genuinely broken while working, mention it and continue with the task
at hand.
