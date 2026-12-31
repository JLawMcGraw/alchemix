# AlcheMix - Session Context

## Quick Reference

| Field | Value |
|-------|-------|
| Version | v1.37.0 |
| Branch | `main` |
| Tests | 2153 total (1218 backend, 584 frontend, 337 recipe-molecule, 14 spirits) |
| Last Updated | December 31, 2026 |

---

## What is AlcheMix?

A full-stack cocktail inventory and recipe management app with AI-powered bartender recommendations. The UI uses a "Molecular Mixology" design system that treats cocktails as chemical formulas.

**Core Metaphor**:
- **Ingredients** → Periodic Table Elements (by function and origin)
- **Recipes** → Molecular Diagrams (node-link visualizations)
- **Inventory** → Mass/Volume measurements
- **User** → The chemist

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15, TypeScript, Zustand, CSS Modules |
| Backend | Express.js, TypeScript, PostgreSQL (pg driver) |
| AI | Claude Sonnet 5.5 (chat, dashboard note, label reading) with tools and SSE streaming |
| Auth | JWT + bcrypt, token blacklist, database-backed versioning |
| Molecule Viz | `@alchemix/recipe-molecule` (custom SVG on a hexagon grid) |

---

## Key Files to Read

**For Context**:
- `Documentation/PROJECT_PROGRESS.md` - Session history, recent work, current status
- `alchemix-design-system.md` - Full design specification, colors, components, logo

**When Needed**:
- `Documentation/ARCHITECTURE.md` - System architecture, dependency maps, security
- `Documentation/DEV_NOTES.md` - Technical decisions, gotchas, workarounds
- `README.md` - Setup instructions, features, tech stack

---

## Directory Structure

```
alchemix/
├── src/                        # Frontend (Next.js)
│   ├── app/                    # Pages: login, onboarding, dashboard, bar, ai, recipes, notebook, shopping-list, account
│   ├── components/             # ui/, layout/, modals/, PeriodicTable, RecipeText, RecipeCard/, BottleCard/, MakeMode/
│   ├── hooks/                  # useAuthGuard.ts, useSettings.ts, useReadiness.ts
│   ├── lib/                    # api.ts, store/, periodicTable/, formatters.ts
│   ├── styles/                 # globals.css (design system variables)
│   └── types/
├── api/                        # Backend (Express)
│   ├── src/
│   │   ├── routes/             # auth/, inventory, recipes, collections, favorites, messages, notebook, shoppingList, classifications
│   │   ├── services/           # bartender/, ClassificationService, NotebookService, ShoppingListService (+ ingredientRules, rumRules)
│   │   ├── middleware/         # auth.ts, csrf.ts, errorHandler.ts, requestId.ts, requestLogger.ts
│   │   ├── config/             # env.ts, rateLimiter.ts, validateEnv.ts
│   │   ├── database/           # db.ts (PostgreSQL pool), schema.sql
│   │   └── utils/              # logger.ts, tokenBlacklist.ts, inputValidator.ts
├── packages/
│   ├── recipe-molecule/        # Chemical bond-style recipe visualization
│   ├── spirits/                # Shared spirit-family taxonomy (single authority)
│   └── types/                  # Shared TypeScript definitions
├── docker/                     # Docker compose for PostgreSQL
├── Documentation/              # ARCHITECTURE.md, PROJECT_PROGRESS.md, DEV_NOTES.md
└── public/                     # Logo assets (icon.svg, logo.svg, logo-text.svg)
```

---

## Quick Commands

```bash
# Development
npm run dev:all                 # Frontend (3001) + Backend (3000)

# Testing
npm test                        # Frontend tests
cd api && npm test              # All backend tests
cd api && npm run test:unit     # Unit tests only
cd api && npm run test:routes   # Route tests only

# Type checking
npm run type-check              # Frontend, backend and molecule package

# Linting
npm run lint
```

---

## Design System Essentials

**Colors** (see `alchemix-design-system.md` for full spec):
- **Primary**: `#1E293B` (ink - `--color-primary`), with teal `#0D9488` as the accent
- **Background**: `#FAFBFD` (paper white), `#0F172A` (dark slate)
- **Fonts**: Inter for everything, Inria Sans for the logo

**Element Group Colors** (periodic table):
| Variable | Color | Usage |
|----------|-------|-------|
| `--bond-agave` | Teal | Tequila, Mezcal |
| `--bond-grain` | Amber | Whiskey, Bourbon, Rye |
| `--bond-cane` | Green | Rum, Cachaça |
| `--bond-juniper` | Sky Blue | Gin |
| `--bond-grape` | Violet | Brandy, Cognac |
| `--bond-botanical` | Pink | Amaro, Vermouth, Bitters |

**Logo**: Y-shaped molecule with 4 colored nodes (see `alchemix-design-system.md` for geometry).

---

## Key Features

- **9 Pages**: Login, Onboarding, Dashboard, My Bar, AI Bartender, Recipes, Notebook, Shopping List, Account
- **Onboarding (FTUX)**: 3-step flow - welcome, quick-add bottles (periodic table elements), preview makeable cocktails
- **Dashboard**: Three drinks to make tonight (`tonightPicks.ts`), bar and recipe stats, AI notes
- **My Bar**: 9 category tabs, search, BottleCard grid, ItemDetailModal (view/edit)
- **Recipes**: Collections, bulk operations, CSV import, readiness filters, missing ingredients, molecule visualization
- **Make It**: Step-by-step view with scaled amounts and which bottle to use
- **Notebook**: Drinks made with ratings and notes, and side-by-side tastings
- **AI Bartender**: Reads the whole bar and collection (no search step), acts through tools, previous chats, editable taste notes
- **Shopping List**: Persistent items, recipe buckets, near-miss algorithm, move bought items to My Bar
- **Periodic Table**: Elements in sections, with counts from the user's bar

---

## Critical Rules

### Code Quality
- TypeScript strict mode - no `any` types
- React functional components with hooks
- CSS Modules with design system variables
- Winston logger (no console.log in backend)

### Before Completing Work
- [ ] Type checks pass (frontend + backend)
- [ ] All tests pass
- [ ] Lint passes
- [ ] No browser console errors

### Git Workflow
- Never commit unless explicitly asked
- Never push unless explicitly asked
- Use conventional commits
- Never use `--force` or `--amend` without permission

---

## Ports

| Service | Port |
|---------|------|
| Frontend | 3001 |
| Backend | 3000 |
| PostgreSQL | 5432 |

---

## After Reading This

1. Read `Documentation/PROJECT_PROGRESS.md` for recent work and current state
2. Ask what specific task to work on
3. Load additional docs based on task type
4. Wait for task specification before making changes
