# AlcheMix Architecture

**Version**: v1.37.0
**Last Updated**: December 31, 2026

This document provides a comprehensive map of the AlcheMix system architecture, including high-level diagrams, component relationships, and data flows.

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Tech Stack](#tech-stack)
3. [High-Level Architecture](#high-level-architecture)
4. [Project Structure](#project-structure)
5. [Frontend Architecture](#frontend-architecture)
6. [Backend Architecture](#backend-architecture)
7. [Database Schema](#database-schema)
8. [Authentication Flow](#authentication-flow)
9. [Data Flow](#data-flow)
10. [External Integrations](#external-integrations)
11. [Dependency Map](#dependency-map)
12. [Security Architecture](#security-architecture)

---

## System Overview

AlcheMix is a full-stack cocktail inventory and recipe management application with AI-powered bartender recommendations. The system follows a client-server architecture with a React/Next.js frontend and Express.js backend.

```mermaid
graph TB
    subgraph Client
        Browser[Web Browser]
    end

    subgraph Frontend["Frontend (Next.js)"]
        Pages[Pages/Routes]
        Components[React Components]
        Store[Zustand Store]
        API_Client[API Client]
    end

    subgraph Backend["Backend (Express.js)"]
        Routes[API Routes]
        Services[Business Services]
        Middleware[Auth/Rate Limiting]
        DB[(PostgreSQL Database)]
    end

    subgraph External["External Services"]
        Claude[Claude AI API]
    end

    Browser --> Pages
    Pages --> Components
    Components --> Store
    Store --> API_Client
    API_Client -->|HTTP/REST| Routes
    Routes --> Middleware
    Middleware --> Services
    Services --> DB
    Services -->|AI Requests| Claude
```

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | Next.js 15 | React framework with App Router |
| | TypeScript 5.3 | Type safety |
| | Zustand 4.5 | State management |
| | Axios | API client (`fetch` for the bartender's stream) |
| | CSS Modules | Scoped styling |
| **Backend** | Express.js 4.22 | REST API server |
| | TypeScript | Type safety |
| | pg (node-postgres) | PostgreSQL database driver |
| **Database** | PostgreSQL 16 | Relational database |
| **AI** | Claude Sonnet 5.5 with tools, SSE streaming | AI bartender, label reading |
| **Auth** | JWT | Token-based authentication |
| | bcrypt | Password hashing |
| **Infrastructure** | Docker | Containerization |

---

## High-Level Architecture

```mermaid
flowchart LR
    subgraph Presentation["Presentation Layer"]
        UI[React Components]
        Pages[Next.js Pages]
        Styles[CSS Modules]
    end

    subgraph State["State Layer"]
        Auth[Auth Slice]
        Inv[Inventory Slice]
        Rec[Recipes Slice]
        Chat[Chat Slice]
    end

    subgraph Transport["Transport Layer"]
        Axios[Axios Client]
        HTTP[HTTP/REST]
    end

    subgraph API["API Layer"]
        AuthR["/auth/*"]
        InvR["/api/inventory-items"]
        RecR["/api/recipes"]
        MsgR["/api/messages"]
        ShopR["/api/shopping-list"]
        NoteR["/api/notebook"]
    end

    subgraph Business["Business Layer"]
        InvS[InventoryService]
        RecS[RecipeService]
        BarS[BartenderService]
        ColS[CollectionService]
        FavS[FavoriteService]
        ShopS[ShoppingListService]
        NoteS[NotebookService]
    end

    subgraph Data["Data Layer"]
        PostgreSQL[(PostgreSQL)]
    end

    UI --> State
    State --> Axios
    Axios --> HTTP
    HTTP --> API
    API --> Business
    Business --> PostgreSQL
```

---

## Project Structure

```
alchemix/
├── src/                          # Frontend (Next.js)
│   ├── app/                      # Pages (App Router)
│   │   ├── login/               # Authentication
│   │   ├── onboarding/          # First-time setup in 3 steps
│   │   ├── dashboard/           # Home dashboard
│   │   ├── bar/                 # My Bar inventory
│   │   ├── recipes/             # Recipe management, and the drink builder in new/
│   │   ├── ai/                  # AI Bartender chat, previous chats, taste notes
│   │   ├── notebook/            # Drinks made, ratings and side-by-side tastings
│   │   ├── favorites/           # Redirects to the favorites tab of recipes
│   │   ├── shopping-list/       # Shopping recommendations
│   │   ├── account/             # Account, theme, export and import
│   │   ├── settings/            # Redirects to account
│   │   ├── verify-email/        # Email verification
│   │   ├── forgot-password/     # Password reset request
│   │   └── reset-password/      # Password reset
│   │
│   ├── components/               # React Components
│   │   ├── ui/                  # Base UI components
│   │   │   ├── Button.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── Input.tsx
│   │   │   ├── Modal.tsx
│   │   │   ├── Toast.tsx
│   │   │   ├── Spinner.tsx
│   │   │   ├── ElementCard.tsx
│   │   │   └── AlcheMixLogo.tsx
│   │   ├── modals/              # Modal dialogs
│   │   │   ├── AddBottleModal.tsx
│   │   │   ├── AddRecipeModal.tsx
│   │   │   ├── ItemDetailModal.tsx
│   │   │   ├── RecipeDetailModal.tsx
│   │   │   ├── CSVUploadModal.tsx
│   │   │   ├── CollectionModal.tsx
│   │   │   ├── ConfirmModal.tsx
│   │   │   └── DeleteConfirmModal.tsx
│   │   ├── bar/                 # Stock by element, merging duplicates
│   │   ├── MakeMode/            # Make It: step-by-step view with scaling and bottle choice
│   │   ├── layout/              # Layout components
│   │   │   └── TopNav.tsx
│   │   ├── BottleCard/          # Inventory item card
│   │   ├── RecipeCard/          # Recipe card
│   │   ├── PeriodicTable.tsx    # Ingredient periodic table
│   │   ├── RecipeText.tsx       # Bartender text with recipe links
│   │   ├── GlassIcon/           # Drawing of the glass a recipe is served in
│   │   ├── GlassSelector/       # Glassware picker
│   │   ├── RecipeMolecule.tsx   # Molecule visualization wrapper
│   │   ├── BalanceBars.tsx      # Spirit, bitter, sweet and acid, in the recipe details and the builder
│   │   ├── FormulaTooltip.tsx   # Interactive formula symbol tooltips
│   │   └── ThemeProvider.tsx    # Global theme management
│   │
│   ├── lib/                      # Utilities & State
│   │   ├── api.ts               # Axios API client
│   │   ├── store/               # Zustand store slices
│   │   │   ├── index.ts
│   │   │   ├── createAuthSlice.ts
│   │   │   ├── createInventorySlice.ts
│   │   │   ├── createRecipesSlice.ts
│   │   │   └── createChatSlice.ts
│   │   ├── periodicTable.ts     # The table's elements, and which one an item belongs to
│   │   ├── similarDrinks.ts     # Where a drink sits among similar recipes (for the drink builder)
│   │   ├── drinkDraft.ts        # Lines of a drink in the builder, and their recipe text
│   │   ├── drinkVersions.ts     # The user's own drinks, and the names of their versions
│   │   ├── homemade.ts          # What to make ahead, kept at the start of the instructions
│   │   ├── readiness.ts         # Ready, store run, homemade, one bottle away, further off
│   │   ├── recipeLinker.ts      # Finds recipe names in bartender text
│   │   ├── scaleIngredient.ts   # Amounts for more servings
│   │   ├── inventoryDuplicates.ts # Finds the same bottle entered twice
│   │   ├── glass.ts             # Glass name to icon
│   │   ├── spirits.ts           # Spirit families, from @alchemix/spirits
│   │   ├── colors.ts            # Shared color constants
│   │   ├── utils.ts             # Shared utilities (parseIngredients)
│   │   ├── formatters.ts        # Data formatters
│   │   ├── image.ts             # Shrinks photos before upload
│   │   └── passwordPolicy.ts    # Password validation
│   │
│   ├── hooks/                    # Custom React Hooks
│   │   ├── useAuthGuard.ts
│   │   ├── useVerificationGuard.ts
│   │   ├── useSettings.ts        # Theme & user preferences
│   │   ├── useTheme.ts           # Dark mode detection hook
│   │   ├── useReadiness.ts       # Recipe id -> how close it is and what it lacks
│   │   ├── useComparableRecipes.ts # The collection's numbers, worked out without holding up the page
│   │   ├── useIngredientMatches.ts # Which of the user's bottles suit each ingredient
│   │   ├── useNearViewport.ts    # Draws molecules only when scrolled near
│   │   └── useUndoableDelete.ts  # Delete a bottle, with undo
│   │
│   ├── styles/                   # Global Styles
│   │   └── globals.css          # Design system tokens
│   │
│   └── types/                    # TypeScript Definitions
│       └── index.ts
│
├── api/                          # Backend (Express.js)
│   └── src/
│       ├── server.ts            # Express app entry
│       ├── routes/              # API Endpoints
│       │   ├── auth/            # Signup, login, passwords, verification, account, export and import
│       │   ├── inventoryItems.ts
│       │   ├── recipes.ts
│       │   ├── collections.ts
│       │   ├── favorites.ts
│       │   ├── messages.ts      # AI bartender, saved chats, drink builder, label reading
│       │   ├── notebook.ts      # Drink log and tastings
│       │   ├── health.ts
│       │   ├── shoppingList.ts
│       │   ├── glasses.ts
│       │   └── classifications.ts
│       ├── services/            # Business Logic
│       │   ├── bartender/             # Claude AI: service, prompt, tools, saved chats
│       │   ├── InventoryService.ts
│       │   ├── RecipeService.ts
│       │   ├── CollectionService.ts
│       │   ├── FavoriteService.ts
│       │   ├── NotebookService.ts     # Drink log and tastings
│       │   ├── email/                 # Modular email service
│       │   │   ├── index.ts           # Auto-selects provider (Resend > SMTP > Console)
│       │   │   ├── types.ts           # EmailProvider interface
│       │   │   ├── templates.ts       # Branded HTML templates (AlcheMix styling)
│       │   │   └── providers/         # Resend, SMTP, Console fallback
│       │   ├── GlassService.ts
│       │   ├── ShoppingListService.ts # Craftability calculations
│       │   ├── ingredientRules.ts     # Citrus, spirit-family and lookalike matching rules
│       │   ├── rumRules.ts            # Which rum suits a recipe, by color, origin and strength
│       │   ├── missingKinds.ts        # Whether a missing item is a grocery, homemade or a bottle
│       │   ├── tastingNotes.ts        # Shortens a bottle's tasting notes to one line
│       │   └── ClassificationService.ts
│       ├── data/                # Static Data
│       │   └── classicRecipes.json    # Starter recipes for new users
│       ├── middleware/          # Express Middleware
│       │   ├── auth.ts
│       │   ├── csrf.ts
│       │   ├── errorHandler.ts
│       │   ├── requestId.ts
│       │   ├── requestLogger.ts
│       │   └── userRateLimit.ts
│       ├── config/              # Configuration
│       │   ├── env.ts
│       │   ├── rateLimiter.ts
│       │   └── validateEnv.ts
│       ├── database/            # Database Setup
│       │   ├── db.ts
│       │   └── schema.sql       # Tables and migrations, run at every start
│       ├── errors/              # AppError and its subclasses
│       ├── utils/               # Utilities
│       │   ├── asyncHandler.ts
│       │   ├── corsConfig.ts
│       │   ├── ingredientLines.ts   # Splits ingredient text, rejoining wrapped lines
│       │   ├── inputValidator.ts
│       │   ├── jsonSalvage.ts       # Reads JSON out of a model's reply
│       │   ├── logger.ts
│       │   ├── passwordValidator.ts
│       │   └── tokenBlacklist.ts
│       └── types/               # TypeScript types
│
├── packages/                     # Shared Packages
│   ├── types/                   # Types shared by frontend and backend
│   ├── spirits/                 # Spirit families: the one list of which spirit belongs to which
│   └── recipe-molecule/         # Molecule visualization
│       └── src/
│           ├── core/            # Parsing, classification & layout
│           │   ├── parser.ts
│           │   ├── classifier.ts  # 80+ ingredient classifications
│           │   ├── formula.ts     # Chemical formula generation
│           │   ├── balance.ts     # How strong, sweet, sour and bitter a drink is
│           │   ├── profiles.ts    # Alcohol, sugar, acid and bitterness of each ingredient
│           │   ├── layout.ts
│           │   ├── bonds.ts
│           │   ├── constants.ts   # Shared geometry constants
│           │   ├── validation.ts  # Input validation
│           │   └── types.ts
│           ├── components/      # React components
│           │   ├── Molecule.tsx
│           │   ├── Node.tsx
│           │   ├── Backbone.tsx
│           │   ├── Bond.tsx
│           │   ├── Legend.tsx
│           │   └── Tooltip.tsx
│           ├── adapter.ts       # AlcheMix recipe to molecule
│           └── export.ts        # PNG/SVG export with options
│
├── docker/                       # Docker Configuration
│   ├── docker-compose.yml       # PostgreSQL for local development
│   ├── docker-compose.prod.yml
│   ├── docker-compose.test.yml
│   └── Dockerfile.dev, Dockerfile.prod  # Frontend images (the API's is api/Dockerfile)
│
└── Documentation/                # Project Docs
    ├── ARCHITECTURE.md          # This file
    ├── DEV_NOTES.md
    ├── MOLECULE_VISUALIZATION.md
    ├── PERIODIC_TABLE.md
    ├── PROJECT_PROGRESS.md
    └── archives/
```

---

## Frontend Architecture

### Component Hierarchy

```mermaid
graph TD
    subgraph Layout
        RootLayout[Root Layout]
        ThemeProvider[Theme Provider]
        TopNav[TopNav]
        ToastProvider[Toast Provider]
    end

    subgraph Pages
        Login[Login Page]
        Dashboard[Dashboard]
        Bar[My Bar]
        Recipes[Recipes]
        AI[AI Bartender]
        Notebook[Notebook]
        Shopping[Shopping List]
        Account[Account]
    end

    subgraph SharedComponents["Shared Components"]
        Button[Button]
        Card[Card]
        Input[Input]
        Modal[Modal]
        Spinner[Spinner]
    end

    subgraph FeatureComponents["Feature Components"]
        BottleCard[BottleCard]
        RecipeCard[RecipeCard]
        PeriodicTable[PeriodicTable]
        RecipeMolecule[RecipeMolecule]
        GlassSelector[GlassSelector]
        MakeMode[MakeMode]
        PreviousChats[PreviousChats]
    end

    subgraph Modals
        AddBottle[AddBottleModal]
        AddRecipe[AddRecipeModal]
        ItemDetail[ItemDetailModal]
        RecipeDetail[RecipeDetailModal]
        CSVUpload[CSVUploadModal]
    end

    RootLayout --> ThemeProvider
    ThemeProvider --> TopNav
    ThemeProvider --> ToastProvider
    ThemeProvider --> Pages

    Bar --> PeriodicTable
    Bar --> BottleCard
    Bar --> AddBottle
    Bar --> ItemDetail

    Recipes --> RecipeCard
    Recipes --> AddRecipe
    Recipes --> RecipeDetail

    RecipeCard --> RecipeMolecule
    RecipeDetail --> RecipeMolecule
    RecipeDetail --> MakeMode
    AI --> PreviousChats
    AI --> RecipeDetail
    Shopping --> AddBottle
```

### State Management (Zustand)

```mermaid
graph LR
    subgraph Store["Zustand Store"]
        subgraph AuthSlice["Auth Slice"]
            User[user]
            IsAuth[isAuthenticated]
            Login["login()"]
            Logout["logout()"]
        end

        subgraph InventorySlice["Inventory Slice"]
            Items[inventoryItems]
            FetchItems["fetchItems(), fetchAllItems()"]
            AddItem["addItem()"]
            UpdateItem["updateItem()"]
            DeleteItem["deleteItem()"]
            Stock["adjustStock(), mergeItems()"]
        end

        subgraph RecipesSlice["Recipes Slice"]
            RecList[recipes]
            Collections[collections]
            Favorites[favorites]
            FetchRec["fetchRecipes()"]
            AddRec["addRecipe()"]
            Made["markRecipeMade()"]
        end

        subgraph ChatSlice["Chat Slice"]
            Messages[chatHistory]
            Streaming[streamingMessage]
            OpenChat[chatId]
            ShopItems[shoppingListItems]
            SendMsg["sendMessageStream()"]
            Chats["openChat(), newChat(), deleteChat()"]
        end
    end

    subgraph Persistence["LocalStorage"]
        LS[(alchemix-storage)]
    end

    Store -->|persist user| LS
```

`chatId` is the open chat: a number for a saved chat, `null` for a new one, and `undefined` until one has loaded. Then the chat used last is opened.

---

## Backend Architecture

### API Routes

```mermaid
graph TD
    subgraph Express["Express Server :3000"]
        subgraph Middleware
            CORS[CORS]
            JSON[JSON Parser]
            Cookie[Cookie Parser]
            RateLimit[Rate Limiter]
            Auth[Auth Middleware]
        end

        subgraph PublicRoutes["Public Routes"]
            POST_signup[POST /auth/signup]
            POST_login[POST /auth/login]
            POST_verify[POST /auth/verify-email]
            POST_forgot[POST /auth/forgot-password]
            POST_reset[POST /auth/reset-password]
            GET_health[GET /health]
        end

        subgraph ProtectedRoutes["Protected Routes (JWT)"]
            AUTH["/auth/*"]
            INV["/api/inventory-items/*<br/>(stock, merge, image, classifications)"]
            REC["/api/recipes/*<br/>(search, bulk-move, bottles, made, email)"]
            COL["/api/collections/*"]
            FAV["/api/favorites/*"]
            MSG["/api/messages/*<br/>(stream, history, chats, taste-notes, design-drink)"]
            NOTE["/api/notebook/*"]
            SHOP["/api/shopping-list/*"]
            GLASS["/api/glasses/*"]
        end
    end

    CORS --> JSON --> Cookie --> RateLimit
    RateLimit --> PublicRoutes
    RateLimit --> Auth --> ProtectedRoutes
```

### Service Layer

```mermaid
graph TB
    subgraph Routes
        R1[inventoryItems.ts]
        R2[recipes.ts]
        R3[messages.ts]
        R4[shoppingList.ts]
        R5[collections.ts]
        R6[favorites.ts]
        R7[notebook.ts]
    end

    subgraph Services
        S1[InventoryService]
        S2[RecipeService]
        S4[CollectionService]
        S5[FavoriteService]
        S6[email/<br/>Resend/SMTP/Console]
        S7[BartenderService]
        S8[ShoppingListService]
        S9[NotebookService]
    end

    subgraph Database
        DB[(PostgreSQL)]
    end

    subgraph External
        Claude[Claude API]
    end

    R1 --> S1
    R2 --> S2
    R3 --> S7
    R4 --> S8
    R5 --> S4
    R6 --> S5
    R7 --> S9
    R2 --> S6
    R2 --> S8
    R2 --> S9

    S1 --> DB
    S2 --> DB
    S4 --> DB
    S5 --> DB
    S8 --> DB
    S9 --> DB
    S2 --> S9

    S7 --> Claude
    S7 --> S2
    S7 --> S8
    S7 --> S9
    S7 --> S1
    S7 --> DB
```

---

## Database Schema

### Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ inventory_items : owns
    users ||--o{ recipes : owns
    users ||--o{ collections : owns
    users ||--o{ favorites : has
    users ||--o{ shopping_list_items : has
    users ||--o{ chats : has
    chats ||--o{ chat_messages : contains
    users ||--o{ bartender_suggestions : has
    recipes ||--o{ bartender_suggestions : suggested
    users ||--o{ drink_log : has
    recipes ||--o{ drink_log : logged
    users ||--o{ experiments : has
    recipes ||--o{ experiments : compared
    users ||--o{ custom_glasses : has
    users ||--o{ inventory_classifications : has
    collections ||--o{ recipes : contains
    recipes ||--o{ favorites : referenced_by
    inventory_items ||--o{ inventory_classifications : classified_by

    users {
        int id PK
        string email UK
        string password_hash
        int token_version
        bool is_verified
        string verification_token
        datetime verification_token_expires
        string reset_token
        datetime reset_token_expires
        datetime password_changed_at
        bool has_seeded_classics
        string taste_notes
        datetime created_at
    }

    inventory_items {
        int id PK
        int user_id FK
        string name
        string category
        string type
        string abv
        int stock_number
        string spirit_classification
        string distillation_method
        string distillery_location
        string age_statement
        string additional_notes
        string profile_nose
        string palate
        string finish
        string tasting_notes
        string periodic_group
        string periodic_period
        string image_path
        datetime created_at
    }

    recipes {
        int id PK
        int user_id FK
        int collection_id FK
        string name
        json ingredients
        string instructions
        string glass
        string category
        int times_made
        datetime last_made_at
        datetime last_recommended_at
        datetime created_at
    }

    collections {
        int id PK
        int user_id FK
        string name
        string description
        datetime created_at
    }

    favorites {
        int id PK
        int user_id FK
        int recipe_id FK
        string recipe_name
        datetime created_at
    }

    shopping_list_items {
        int id PK
        int user_id FK
        string name
        bool checked
        datetime created_at
    }

    chats {
        int id PK
        int user_id FK
        datetime created_at
        datetime updated_at
    }

    chat_messages {
        int id PK
        int user_id FK
        int chat_id FK
        string role
        string content
        json actions
        datetime created_at
    }

    bartender_suggestions {
        int user_id PK
        int recipe_id PK
        datetime suggested_at
    }

    drink_log {
        int id PK
        int user_id FK
        int recipe_id FK
        string recipe_name
        int rating
        string note
        json bottles
        datetime made_at
    }

    experiments {
        int id PK
        int user_id FK
        string title
        int recipe_a_id FK
        int recipe_b_id FK
        string label_a
        string label_b
        string winner
        string note
        datetime created_at
    }

    custom_glasses {
        int id PK
        int user_id FK
        string name
        datetime created_at
    }

    inventory_classifications {
        int id PK
        int user_id FK
        int inventory_item_id FK
        int group_num
        int period_num
        datetime created_at
        datetime updated_at
    }

    token_blacklist {
        string token PK
        int expires_at
    }
```

### Table Summary

| Table | Purpose | Key Relations |
|-------|---------|---------------|
| `users` | User accounts & auth | Parent of all user data |
| `inventory_items` | Bar inventory | user_id → users |
| `recipes` | Cocktail recipes | user_id → users, collection_id → collections |
| `collections` | Recipe folders | user_id → users |
| `favorites` | Saved recipes | user_id → users, recipe_id → recipes |
| `shopping_list_items` | Shopping list | user_id → users |
| `chats` | Bartender chats; the one used last opens first | user_id → users |
| `chat_messages` | Messages in each chat, and what the bartender did | chat_id → chats, user_id → users |
| `bartender_suggestions` | When each recipe was last suggested, for variety | user_id → users, recipe_id → recipes |
| `drink_log` | Drinks made: rating, note and bottles used | user_id → users, recipe_id → recipes |
| `experiments` | Two versions of a drink compared, and which won | user_id → users, recipes |
| `custom_glasses` | User-defined glasses | user_id → users |
| `inventory_classifications` | Periodic table overrides | user_id, inventory_item_id |
| `token_blacklist` | Revoked JWTs | Standalone |

`api/src/database/schema.sql` runs in full every time the API starts, and is the only migration mechanism. Add changes to it so that they are safe to repeat (`IF NOT EXISTS`) and keep existing data.

---

## Authentication Flow

```mermaid
sequenceDiagram
    participant Browser
    participant Frontend
    participant Backend
    participant Database

    Note over Browser,Database: Login Flow
    Browser->>Frontend: Enter credentials
    Frontend->>Backend: POST /auth/login
    Backend->>Database: Verify credentials
    Database-->>Backend: User record
    Backend->>Backend: Generate JWT
    Backend-->>Frontend: Set httpOnly cookie
    Frontend->>Frontend: Update Zustand store
    Frontend-->>Browser: Redirect to dashboard

    Note over Browser,Database: Authenticated Request
    Browser->>Frontend: Navigate to /bar
    Frontend->>Backend: GET /api/inventory-items (cookie)
    Backend->>Backend: Verify JWT from cookie
    Backend->>Backend: Check token_version
    Backend->>Database: Fetch user's items
    Database-->>Backend: Inventory items
    Backend-->>Frontend: JSON response
    Frontend-->>Browser: Render inventory

    Note over Browser,Database: Logout Flow
    Browser->>Frontend: Click logout
    Frontend->>Backend: POST /auth/logout
    Backend->>Backend: Add token to blacklist
    Backend-->>Frontend: Clear cookie
    Frontend->>Frontend: Clear store
    Frontend-->>Browser: Redirect to login
```

### Security Features

- **HttpOnly Cookies**: JWT stored in httpOnly cookie (XSS protection)
- **Token Versioning**: Database-backed version for instant invalidation
- **Token Blacklist**: Persisted blacklist for logout/password change
- **Rate Limiting**: On all signed-in requests, with lower limits on sign-in, imports, bulk deletes, emails and AI requests (see the table below)
- **CSRF Protection**: Double-submit `X-CSRF-Token` header on `/api` changes, and SameSite=strict cookies
- **Password Hashing**: bcrypt with 10 rounds
- **Password Security**:
  - Reuse prevention (new password must differ from current)
  - `password_changed_at` timestamp tracking
  - Email notification on password change
  - Session invalidation across all devices on password change

---

## Data Flow

### Adding an Inventory Item

```mermaid
sequenceDiagram
    participant UI as AddBottleModal
    participant Store as Zustand Store
    participant API as API Client
    participant Route as inventoryItems.ts
    participant Service as InventoryService
    participant DB as PostgreSQL

    UI->>Store: addItem(itemData)
    Store->>API: inventoryApi.add(item)
    API->>Route: POST /api/inventory-items
    Route->>Route: Validate input
    Route->>Service: create(userId, item)
    Service->>Service: Auto-classify periodic tags
    Service->>DB: INSERT INTO inventory_items
    DB-->>Service: New item with ID
    Service-->>Route: Item object
    Route-->>API: 201 Created
    API-->>Store: New item
    Store->>Store: Add to inventoryItems[]
    Store-->>UI: Re-render
```

### AI Bartender Chat

```mermaid
sequenceDiagram
    participant UI as AI Page
    participant Store as Chat Slice
    participant Route as messages.ts
    participant Bar as BartenderService
    participant DB as PostgreSQL
    participant Claude as Claude API

    UI->>Store: sendMessageStream(text)
    Store->>Route: POST /api/messages/stream {message, chatId}
    Route->>Bar: reply(userId, message, chatId)
    Bar->>DB: Load bar, recipes, notebook, taste notes and the open chat
    Bar->>Bar: Group recipes by what is missing

    loop Until the reply is finished (at most 6 rounds)
        Bar->>Claude: Stream request with tools
        Claude-->>UI: Text, as SSE {text}
        opt Claude uses a tool
            Bar->>DB: Run it for this user
            Bar-->>UI: SSE {action}
        end
    end

    Bar->>DB: Save the exchange (starts a chat if none is open)
    Route-->>UI: SSE {done, chatId}
    UI->>Store: Refresh whatever the actions changed
```

---

## External Integrations

### Claude API

All calls are in `api/src/services/bartender/BartenderService.ts`: the chat, the dashboard note, the drink builder and reading a bottle label. `AI_MODEL` sets the model (default `claude-sonnet-5-5`).

| File | Purpose |
|------|---------|
| `prompt.ts` | Instructions, and the user's bar, recipes, ratings and tastings as text |
| `tools.ts` | What the bartender can do: look up amounts and methods, add to the shopping list, log a drink, save a recipe, update taste notes |
| `chatHistory.ts` | Saved chats, taste notes and what was suggested lately |
| `recipeStyle.ts` | Works out from the amounts whether a recipe is spirit-forward, a batch or not a drink |

- **No search step.** Every recipe goes in the prompt, grouped by what is missing (`ShoppingListService`). Up to 1,500 are listed, closest to craftable first.
- **One chat at a time.** Only the open chat is sent, up to its last 40 messages. Taste notes, the notebook and recent suggestions carry over between chats.
- **The drink builder** (`POST /api/messages/design-drink`) sends the request, the drink and its balance, and gets the whole drink back as JSON. It may use any bottle, and the page marks those that aren't in the bar. It sees the user's tastes, the bottles only when **Only my bottles** is ticked, and a random 40 specs from the Death & Co. collection without their names, to learn amounts from rather than pick drinks. A few random flavors to start from keep it from repeating itself. It keeps no history and saves nothing. It answers in 10 to 15 seconds, as it checks its own sums. The page applies the answer with an undo.
- **Prompt caching** covers the collection and the conversation, so follow-up messages re-read them cheaply. Keep the prompt free of anything that changes between turns, such as the time.
- **Tools act only on the signed-in user's data and never delete anything.** That is what limits a misleading message or recipe name; there is no keyword filter.
- **Failures** reach the user as a plain sentence (`BartenderError`). Details are only logged. Failed exchanges are not saved.
- **Declined requests** are retried by the API on a fallback model.
- **Quality checks:** `npm run eval` in `api/`. Run it after changing the prompt, the tools or the model.

---

## Port Reference

| Service | Port | Description |
|---------|------|-------------|
| Frontend (Next.js) | 3001 | Development server |
| Backend (Express) | 3000 | API server |
| PostgreSQL | 5432 | Database |

---

## Design System Reference

The frontend uses the **"Molecular Mixology"** design system. Key design tokens are defined in `src/styles/globals.css`.

### Theme Management

AlcheMix supports light, dark, and system (browser preference) themes:

| Component | Purpose |
|-----------|---------|
| `ThemeProvider` | Wraps root layout, applies theme from localStorage on page load |
| `useSettings` | Hook for reading/setting theme preference (stored in `alchemix-settings`) |
| `data-theme` | HTML attribute set to `light` or `dark`, used by CSS selectors |

**Theme Detection** (via `useTheme` hook in `hooks/useTheme.ts`):
```typescript
import { useTheme } from '@/hooks/useTheme';

// In component:
const { isDarkMode } = useTheme();
const groupColors = isDarkMode ? GROUP_COLORS_DARK : GROUP_COLORS;
```

The hook uses a MutationObserver to watch for `data-theme` attribute changes on the document element.

### Color Palette

| Variable | Value | Usage |
|----------|-------|-------|
| `--bond-agave` | `#0D9488` | Tequila, Mezcal |
| `--bond-grain` | `#D97706` | Whiskey, Bourbon |
| `--bond-cane` | `#65A30D` | Rum, Cachaça |
| `--bond-juniper` | `#0EA5E9` | Gin |
| `--bond-grape` | `#7C3AED` | Brandy, Cognac |
| `--bond-botanical` | `#EC4899` | Amaro, Vermouth |
| `--bond-acid` | `#F59E0B` | Citrus |
| `--bond-sugar` | `#6366F1` | Syrups, Liqueurs |

### Typography

| Font | Usage |
|------|-------|
| Inter | UI text, headings |
| Inter with `tabular-nums` | Data and measurements (`--font-mono` is Inter too) |
| Inria Sans | Logo wordmark |

---

## Quick Commands Reference

```bash
# Development
npm run dev:all          # Start frontend + backend
npm run type-check       # TypeScript checks (all packages)

# Testing
npm test                                 # Frontend
cd api && npm test                       # Backend
cd packages/recipe-molecule && npm test  # Molecule
cd packages/spirits && npm test          # Spirit families

# Docker (PostgreSQL)
docker compose -f docker/docker-compose.yml up -d
```

---

## Dependency Map

### Backend Module Dependencies

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              server.ts (Entry Point)                         │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          ▼                           ▼                           ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│    config/      │         │   middleware/   │         │    routes/      │
├─────────────────┤         ├─────────────────┤         ├─────────────────┤
│ env.ts          │◄────────│ auth.ts         │         │ auth/           │
│ validateEnv.ts  │         │ csrf.ts         │         │ inventoryItems  │
│ rateLimiter.ts  │────────►│ errorHandler.ts │         │ recipes         │
└─────────────────┘         │ requestId.ts    │         │ collections     │
        │                   │ requestLogger.ts│         │ favorites       │
        │                   │ userRateLimit.ts│         │ messages        │
        ▼                   └─────────────────┘         │ shoppingList    │
┌─────────────────┐                 │                   │ glasses         │
│ express-rate-   │                 ▼                   │ classifications │
│ limit           │         ┌─────────────────┐         │ health, notebook│
└─────────────────┘         │   utils/        │         └─────────────────┘
                            ├─────────────────┤                 │
                            │ logger.ts ──────│──► winston      │
                            │ inputValidator  │                 │
                            │ passwordValid.  │                 │
                            │ tokenBlacklist  │                 │
                            │ asyncHandler    │                 │
                            │ corsConfig      │                 ▼
                            └─────────────────┘         ┌─────────────────┐
                                    │                   │   services/     │
                                    │                   ├─────────────────┤
                                    ▼                   │ InventoryService│
                            ┌─────────────────┐         │ RecipeService   │
                            │   errors/       │         │ CollectionSvc   │
                            ├─────────────────┤         │ FavoriteService │
                            │ AppError.ts     │         │ GlassService    │
                            │ index.ts        │         │ ClassificationS │
                            └─────────────────┘         │ ShoppingListSvc │
                                                        │ NotebookService │
                                                        │ bartender/ ─────│──► Claude API (Anthropic SDK)
                                                        │ email/ ─────────│──► resend/nodemailer
                                                        └─────────────────┘
                                                                │
                                                                ▼
                                                        ┌─────────────────┐
                                                        │   database/     │
                                                        ├─────────────────┤
                                                        │ db.ts ──────────│──► pg (node-postgres)
                                                        └─────────────────┘
```

### Backend Dependency Matrix

| Module | Depends On | External Packages |
|--------|-----------|-------------------|
| `server.ts` | config/*, middleware/*, routes/* | express, cors, helmet, cookie-parser |
| `config/env.ts` | utils/logger | dotenv |
| `config/validateEnv.ts` | utils/logger | (pure) |
| `config/rateLimiter.ts` | - | express-rate-limit |
| `middleware/auth.ts` | database/db, utils/tokenBlacklist | jsonwebtoken |
| `middleware/csrf.ts` | utils/logger | crypto (built-in) |
| `middleware/errorHandler.ts` | errors/AppError, utils/logger | (pure) |
| `middleware/requestId.ts` | utils/logger | crypto (built-in) |
| `middleware/requestLogger.ts` | utils/logger | (pure) |
| `middleware/userRateLimit.ts` | utils/logger | (pure, in-memory) |
| `routes/auth/*` | services/email, database/db | bcrypt, jsonwebtoken - includes change-password with reuse prevention |
| `routes/inventoryItems.ts` | services/InventoryService | multer, csv-parse - stock, merging duplicates, photos, backfill-categories for auto-classification |
| `routes/recipes.ts` | services/RecipeService, NotebookService, ShoppingListService, email | multer, csv-parse - search, import, bulk-move, bottle matches, made-it log, email |
| `routes/notebook.ts` | services/NotebookService | (pure) |
| `routes/messages.ts` | services/bartender | multer |
| `services/InventoryService.ts` | database/db | (pure) |
| `services/RecipeService.ts` | database/db, NotebookService, utils/ingredientLines | (pure) - server-side search, bulkMove |
| `services/NotebookService.ts` | database/db, errors/AppError | (pure) |
| `services/bartender/*` | database/db, ShoppingListService, RecipeService, NotebookService, InventoryService | @anthropic-ai/sdk (Claude API) |
| `services/ShoppingListService.ts` | database/db, ingredientRules, rumRules, missingKinds, tastingNotes, bartender/recipeStyle | (pure) |
| `services/email/*` | utils/logger | resend, nodemailer - sendVerification, sendPasswordReset, sendPasswordChanged |
| `utils/logger.ts` | - | winston |
| `database/db.ts` | - | pg (node-postgres) - pure PostgreSQL, no legacy wrappers |

### Frontend Module Dependencies

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          app/layout.tsx (Root)                               │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          ▼                           ▼                           ▼
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│  components/    │         │     lib/        │         │    hooks/       │
│  layout/        │         │                 │         │                 │
├─────────────────┤         ├─────────────────┤         ├─────────────────┤
│ TopNav.tsx      │◄────────│ store.ts ───────│──► zustand│ useAuthGuard   │
│ TopNavWrapper   │         │ api.ts ─────────│──► axios │ useVerifGuard  │
└─────────────────┘         │ periodicTable.ts│         └─────────────────┘
        │                   └─────────────────┘                 │
        ▼                           │                           │
┌─────────────────┐                 │                           │
│  components/    │                 ▼                           │
│  modals/        │         ┌─────────────────┐                 │
├─────────────────┤         │  app/pages/     │◄────────────────┘
│ AddBottleModal  │◄────────├─────────────────┤
│ AddRecipeModal  │         │ dashboard/      │
│ ItemDetailModal │         │ bar/            │──► PeriodicTable, BottleCard
│ RecipeDetail    │         │ recipes/        │──► RecipeCard, RecipeMolecule
│ CSVUploadModal  │         │ ai/             │
│ CollectionModal │         │ notebook/       │
│ DeleteConfirm   │         │ shopping-list/  │
└─────────────────┘         │ onboarding/     │
        │                   │ account/        │
        ▼                   └─────────────────┘
┌─────────────────┐                 │
│  components/    │                 ▼
│  ui/            │         ┌─────────────────┐
├─────────────────┤         │  packages/      │
│ Button.tsx      │         │  recipe-molecule│
│ Card.tsx        │         ├─────────────────┤
│ Input.tsx       │◄────────│ core/parser     │
│ Modal.tsx       │         │ core/classifier │
│ Toast.tsx       │         │ core/layout     │
│ Spinner.tsx     │         │ core/bonds      │
│ ElementCard     │         │ components/     │
└─────────────────┘         └─────────────────┘
```

### Frontend Dependency Matrix

| Module | Depends On | External Packages |
|--------|-----------|-------------------|
| `lib/store/*` | lib/api.ts | zustand, zustand/middleware |
| `lib/api.ts` | types | axios; fetch and ReadableStream for the bartender's SSE stream |
| `lib/colors.ts` | types | (pure) - shared color constants |
| `lib/utils.ts` | - | (pure) - shared utilities |
| `lib/periodicTable.ts` | - | (pure) |
| `hooks/useTheme.ts` | - | react - dark mode detection |
| `app/bar/page.tsx` | lib/store, PeriodicTable, modals | react |
| `app/recipes/page.tsx` | lib/store, RecipeCard, modals | react |
| `components/RecipeMolecule.tsx` | @alchemix/recipe-molecule | react |
| `hooks/useAuthGuard.ts` | lib/store | react, next/navigation |
| `hooks/useReadiness.ts` | lib/store | react |
| `hooks/useIngredientMatches.ts` | lib/api, lib/store | react |
| `app/ai/PreviousChats.tsx` | lib/api, lib/store, ConfirmModal | react |
| `components/MakeMode/*` | lib/scaleIngredient, lib/glass, hooks/useIngredientMatches | react, react-dom |

### Package Dependencies

```
packages/recipe-molecule/
├── src/core/
│   ├── parser.ts ────────────► (pure TypeScript)
│   ├── classifier.ts ────────► (80+ ingredient classifications)
│   ├── formula.ts ───────────► (chemical formula generation, parseFormulaSymbols)
│   ├── layout.ts ────────────► (pure, places nodes on a hexagon grid)
│   ├── bonds.ts ─────────────► (pure, geometry)
│   ├── balance.ts ───────────► (how strong, sweet, sour and bitter a drink is)
│   ├── profiles.ts ──────────► (alcohol, sugar, acid and bitterness of each ingredient)
│   ├── constants.ts ─────────► (HEX_RADIUS, geometry constants)
│   ├── validation.ts ────────► (input validation utilities)
│   └── types.ts ─────────────► (type definitions)
├── src/components/
│   └── *.tsx ────────────────► react, react-dom
└── src/export.ts ────────────► (PNG/SVG export with options)

packages/spirits/
├── src/index.ts ────────────► (pure, spirit families and matching)
└── dist/ ───────────────────► (committed: both apps import the built files)

packages/types/
├── src/*.ts ─────────────────► (pure TypeScript types)
└── dist/*.d.ts ─────────────► (compiled declarations for API build)
```

### External Service Dependencies

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              AlcheMix Backend                                │
└─────────────────────────────────────────────────────────────────────────────┘
                │                    │                    │
                ▼                    ▼                    ▼
        ┌───────────────┐   ┌───────────────┐   ┌────────────────┐
        │  PostgreSQL   │   │  Claude API   │   │ Resend or SMTP │
        │   (Docker)    │   │ (Anthropic)   │   │   (optional)   │
        └───────────────┘   └───────────────┘   └────────────────┘
```

---

## Security Architecture

### Middleware Security Stack

```
Request Flow:
───────────────────────────────────────────────────────────────────────────────►

┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
│ helmet   │►│  cors    │►│requestId │►│requestLog│►│  csrf    │►│  auth    │
│(headers) │ │(origin)  │ │(correlate)│ │(audit)  │ │(tokens)  │ │(jwt)     │
└──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘
     │            │            │            │            │            │
     ▼            ▼            ▼            ▼            ▼            ▼
  CSP, HSTS     Whitelist   X-Request-ID  Winston    Double-Submit  HttpOnly
  X-Frame       Origins     UUID v4       JSON logs  Cookie         JWT Cookie
```

### Rate Limiter Configuration

| Limiter | Window | Max Requests | Purpose |
|---------|--------|--------------|---------|
| `authLimiter` | 15 min | 5 (failed) | Login brute-force prevention |
| `userRateLimit(30, 60)` in `routes/messages.ts` | 1 hour | 30 per user and route | API cost control |
| `passwordResetLimiter` | 1 hour | 3 | Reset email spam |
| `logoutLimiter` | 15 min | 10 | Token blacklist exhaustion |
| `changePasswordLimiter` | 1 hour | 3 | Password brute-force |
| `verificationLimiter` | 1 hour | 3 | Verification email spam |
| `apiLimiter` | 15 min | 1000 per account | Runaway scripts |
| `importLimiter` | 1 hour | 10 per account | Large imports (CSV and export files together) |
| `bulkOperationsLimiter` | 15 min | 10 | Mass deletion DoS |
| `recipeEmailLimiter` | 15 min | 10 | Recipe email spam |

`apiLimiter` and `importLimiter` count per account, so routers use them after `authMiddleware`. `/api/inventory-items` gets its `apiLimiter` from `classifications.ts`, which handles those requests first.

### Logging Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                             Winston Logger                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│  Transports:                                                                │
│  ├── Console (development) - colorized, human-readable                      │
│  └── File (always) - logs/error.log, logs/combined.log; JSON, 5 x 5MB       │
├─────────────────────────────────────────────────────────────────────────────┤
│  Log Levels: error > warn > info > debug                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  Automatic Metadata:                                                        │
│  ├── service: "alchemix-api"                                                │
│  ├── environment: NODE_ENV                                                  │
│  ├── requestId: X-Request-ID                                                │
│  └── timestamp: ISO 8601                                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  Sensitive Data Redaction:                                                  │
│  password, token, secret, authorization, cookie, api_key, jwt, credential,  │
│  private_key, csrf, session                                                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

*Last updated: December 31, 2026*
