# AlcheMix - Modern Cocktail Lab Management

[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-Proprietary-red)](LICENSE)

Modern cocktail inventory and recipe management system with AI-powered bartender recommendations. Features a "Molecular Mixology" design system that treats cocktails as chemical formulas and ingredients as periodic table elements.

![AlcheMix Login](public/login%20screenshot.png)

**Version:** v1.37.0

## Features

- **My Bar** - Category-organized inventory with 9 tabs, search, one-tap stock changes, merging of duplicates, CSV import, bottle photos that can fill in the details from the label
- **Periodic Table of Mixology** - 149 ingredient elements in 8 sections, with the less common ones appearing when you own them. Every item belongs to one, and ingredients you've run out of are folded away
- **Recipe Management** - Collections, bulk operations, CSV import, spirit detection, favorites, and what each recipe still needs: groceries, a syrup to make, or a bottle to buy
- **Create a Drink** - Name a flavor or a mood and the bartender invents a drink around it, with any bottle or homemade ingredient, or only your own bottles. Or build your own from the periodic table, or start from a recipe. Ask for changes in plain words, save a new version after tasting it, and see its balance next to the 20 most similar recipes you have
- **Make It** - Step-by-step view with scaled amounts and which of your bottles suits each ingredient
- **Notebook** - Log of drinks made with ratings, notes and bottles used, and side-by-side tastings
- **Recipe Molecule Visualization** - Chemical bond-style molecular diagrams with 80+ classified ingredients and Instagram Story export
- **Smart Shopping List** - Near-miss algorithm, ingredient recommendations, recipe buckets, one-step move from list to bar
- **AI Bartender** - Knows your whole bar and collection, explains how to make drinks, saves recipes, logs drinks, adds to your shopping list, remembers your taste and keeps your previous chats
- **Dashboard** - Tonight's three drinks, lab overview with bar composition, recipe mastery stats, AI insights
- **Onboarding** - 3-step first-time flow: welcome, quick-add bottles, preview makeable cocktails
- **Mobile** - Bottom tab bar and full-screen recipes on phones
- **Dark Mode** - Full theme support (light/dark/system) with persistence
- **Export and Import** - Everything except bottle photos in one file
- **Secure Auth** - HttpOnly JWT cookies, CSRF protection, email verification, password reset

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js 15, TypeScript, Zustand, CSS Modules |
| Backend | Express.js, TypeScript, PostgreSQL (pg), JWT |
| AI | Claude Sonnet 5.5 (@anthropic-ai/sdk) with tools and SSE streaming |
| Infrastructure | Docker, PostgreSQL 16 |
| Email | Resend (recommended) or SMTP via Nodemailer |

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/JLawMcGraw/alchemix.git
cd alchemix
npm run install:all
```

### 2. Configure Environment

```bash
cp api/.env.example api/.env
```

Edit `api/.env`:
```env
JWT_SECRET=your-super-secure-secret-key-at-least-32-chars
DATABASE_URL=postgresql://memmachine:memmachinepassword@localhost:5432/alchemix
FRONTEND_URL=http://localhost:3001

# Optional
ANTHROPIC_API_KEY=your-anthropic-key     # AI bartender and label reading
# AI_MODEL=claude-opus-5-5               # Default is claude-sonnet-5-5
RESEND_API_KEY=re_your_key              # Email verification/reset
```

### 3. Start Services

```bash
# Start PostgreSQL
cd docker && docker compose up -d

# Create database (first time only)
docker exec alchemix-postgres psql -U memmachine -c "CREATE DATABASE alchemix;"

# Start frontend + backend
cd .. && npm run dev:all
```

- **Frontend**: http://localhost:3001
- **Backend**: http://localhost:3000

### 4. Create an Account

1. Open http://localhost:3001 and sign up
2. If email is not configured, check terminal for the verification link
3. Complete onboarding: add bottles, see what cocktails you can make

## Project Structure

```
alchemix/
├── src/                    # Next.js frontend
│   ├── app/               # Pages (login, onboarding, dashboard, bar, recipes, ai, notebook, shopping-list, account)
│   ├── components/        # UI components, modals, BottleCard, RecipeCard, PeriodicTable, MakeMode
│   ├── hooks/             # useAuthGuard, useSettings, useTheme, useReadiness
│   ├── lib/               # API client, Zustand store, utilities
│   └── styles/            # globals.css (design system tokens)
├── api/                    # Express backend
│   └── src/
│       ├── routes/        # API endpoints (auth, inventory, recipes, messages, notebook, etc.)
│       ├── services/      # bartender/, RecipeService, ShoppingListService, NotebookService, etc.
│       ├── middleware/    # Auth, CSRF, rate limiting, request logging
│       ├── config/        # Environment validation, rate limiters
│       ├── utils/         # Winston logger, validators, token blacklist
│       └── database/      # PostgreSQL pool + schema
├── packages/
│   ├── recipe-molecule/   # Chemical bond-style recipe visualization
│   ├── spirits/           # Spirit families shared by frontend and backend
│   └── types/             # Shared TypeScript definitions
├── docker/                 # Docker compose for PostgreSQL
└── Documentation/          # Architecture, progress, dev notes
```

## Development

```bash
npm run type-check              # Types: frontend, backend and molecule package
npm run lint                    # ESLint
npm run build                   # Frontend and backend build
```

## Testing

```bash
npm test                                          # Frontend
cd api && npm test                                # Backend
cd packages/recipe-molecule && npm test           # Molecule
cd packages/spirits && npm test                   # Spirits
```

`cd api && npm run eval` asks a running API 22 questions and checks the bartender's answers. It uses the Claude API, so each run costs a little money.

## Services

| Service | Port |
|---------|------|
| Frontend (Next.js) | 3001 |
| Backend (Express) | 3000 |
| PostgreSQL | 5432 |

## Troubleshooting

**Docker must start first** - If you see `ECONNREFUSED 127.0.0.1:5432`, run `cd docker && docker compose up -d` and wait a few seconds.

**JWT_SECRET error** - Must be at least 32 characters. Generate one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

**Database doesn't exist** - Run: `docker exec alchemix-postgres psql -U memmachine -c "CREATE DATABASE alchemix;"`

**CORS errors** - Ensure `FRONTEND_URL` in `api/.env` matches exactly (no trailing slash): `http://localhost:3001`

**Email verification not working** - Without Resend/SMTP configured, verification links are logged to the terminal.

**AI Bartender errors** - Check `ANTHROPIC_API_KEY` is set in `api/.env`.

For more details, see `Documentation/DEV_NOTES.md` or [open an issue](https://github.com/JLawMcGraw/alchemix/issues).

## Documentation

- [`Documentation/ARCHITECTURE.md`](Documentation/ARCHITECTURE.md) - System architecture, dependency maps, security
- [`Documentation/PERIODIC_TABLE.md`](Documentation/PERIODIC_TABLE.md) - Elements, and how items are matched to them
- [`Documentation/MOLECULE_VISUALIZATION.md`](Documentation/MOLECULE_VISUALIZATION.md) - How recipe molecules are drawn
- [`Documentation/PROJECT_PROGRESS.md`](Documentation/PROJECT_PROGRESS.md) - Current status, known gaps and what's next
- [`Documentation/DEV_NOTES.md`](Documentation/DEV_NOTES.md) - Technical decisions and gotchas
- [`alchemix-design-system.md`](alchemix-design-system.md) - Full design specification (colors, typography, components)

## License

Copyright (c) 2025 Jacob Lawrence. All Rights Reserved.

---

**Built with Next.js 15 + Express + TypeScript**
