# Project Status

What was done and why is in the commit messages (`git log`). Decisions and workarounds are in [DEV_NOTES.md](DEV_NOTES.md).

## Current Status

- **Version**: v1.37.0
- **Blockers**: None
- The redesign for personal use and the move to PostgreSQL are complete. The app runs on one computer for one person, and there are no plans to deploy it.

## Known Gaps

- The export leaves out bottle photos. Importing with "overwrite" keeps the photos of bottles already in the account.
- A drink made in the builder is saved with its bottles' names but not their strength, so the recipe details show the typical strength. The ranges the bartender gives for each amount aren't saved either.

## Next

- Proposed: a download that includes bottle photos, which import also accepts.
- Proposed: making a new version of your own drink after tasting it, the last step of the drink builder. See the [plan](../docs/plans/2027-01-01-drink-builder.md).
