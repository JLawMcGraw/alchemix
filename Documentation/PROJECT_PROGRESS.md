# Project Status

What was done and why is in the commit messages (`git log`). Decisions and workarounds are in [DEV_NOTES.md](DEV_NOTES.md).

## Current Status

- **Version**: v1.37.0
- **Blockers**: None
- The redesign for personal use and the move to PostgreSQL are complete. The app runs on one computer for one person, and there are no plans to deploy it.

## Known Gaps

- The export leaves out bottle photos. Importing with "overwrite" keeps the photos of bottles already in the account.

## Next

- Proposed: a download that includes bottle photos, which import also accepts.
- Proposed: a drink builder that compares your own recipes with similar ones for balance. See the [plan](../docs/plans/2027-01-01-drink-builder.md).
