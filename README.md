# Autonomous Resume & Interview Coach - Part 2: Authentication Module

This repository contains the complete, production-ready implementation of **Part 2: Authentication Module** for the *Autonomous Resume & Interview Coach* final year project. 

The architecture is divided into a decoupled **Frontend** (React 19, Vite, TypeScript, Tailwind CSS, TanStack Query) and **Backend** (Node.js, Express, TypeScript, Prisma, PostgreSQL).

---

## Key Features

1. **JWT Rotation Flow:** Short-lived access tokens (in-memory) + Long-lived refresh tokens (stored in secure HTTP-only cookies).
2. **Remember Me:** Configurable refresh token session duration (30 days if checked, 7 days otherwise).
3. **Route Protection:** React Router DOM guards redirecting unauthorized clients away from `/dashboard`, `/profile`, and `/settings` back to `/`, while directing authenticated requests away from `/login`/`/signup`.
4. **Zod Validation:** Request validations on backend and form-schema validations on frontend.
5. **Password Security:** Multi-rounds bcrypt hashing with a dynamic strength indicator on signup.
6. **Toast Feedback:** Sonner toast notification utility on login, signup, settings, and errors.
7. **Premium Styling:** HSL-tailored custom dark mode with layout grid meshes, modern typography (Outfit/Inter), and Framer Motion micro-interactions.

---

## Directory Structure

```
resumepr/
├── backend/
│   ├── src/
│   │   ├── controllers/      # Route controllers (auth logic)
│   │   ├── middlewares/      # CORS, Helmet, Token guards, global error catcher
│   │   ├── routes/           # Router bindings
│   │   ├── utils/            # JWT generators, bcrypt helpers, Prisma client
│   │   ├── validation/       # Zod schemas for backend requests
│   │   ├── app.ts            # Express setup
│   │   └── index.ts          # Server entry
│   ├── prisma/
│   │   └── schema.prisma     # Postgres User mapping schema
│   ├── package.json
│   ├── tsconfig.json
│   └── .env
├── frontend/
│   ├── src/
│   │   ├── components/       # Layouts, Protected & Anonymous route guards
│   │   ├── context/          # AuthSession Context Provider
│   │   ├── lib/              # Axios client with interceptors for silent refresh
│   │   ├── pages/            # Landing page, Login, Signup, Dashboard, Profile, Settings
│   │   ├── App.tsx           # Router and Client Providers definition
│   │   ├── main.tsx          # React application root mount
│   │   ├── App.css           # Cleaned default styles
│   │   └── index.css         # Tailwind directives and custom scrollbar/grid styling
│   ├── package.json
│   ├── tsconfig.json
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── .env
└── README.md
```

---

## Setup & Running Instructions

### Prerequisites
- Node.js (v18+ / v24+)
- PostgreSQL running locally (defaulting to port `5432` with username/password `postgres`/`postgres`)

### Database Creation
Prisma will automatically create the database if it does not exist when running migrations.

### Backend Setup
1. Navigate to `/backend`:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy environment configuration:
   ```bash
   copy .env.example .env
   ```
4. Run migrations (creates tables and client):
   ```bash
   npx prisma migrate dev --name init
   ```
5. Start development server:
   ```bash
   npm run dev
   ```

### Frontend Setup
1. Navigate to `/frontend`:
   ```bash
   cd ../frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy environment configuration:
   ```bash
   copy .env.example .env
   ```
4. Start development server:
   ```bash
   npm run dev
   ```
   The site will open at `http://localhost:5173`.

---

## API Documentation

### Public Endpoints

* **POST** `/api/auth/register`
  * Body: `{ fullName, email, password }`
  * Action: Hashes credentials and creates a database record.

* **POST** `/api/auth/login`
  * Body: `{ email, password, rememberMe }`
  * Action: Verifies credentials, issues access token as JSON, and writes refresh token cookie.

* **POST** `/api/auth/refresh`
  * Cookie: Requires `refreshToken`
  * Action: Decodes cookie and returns a new access token.

* **POST** `/api/auth/logout`
  * Action: Clears the `refreshToken` HTTP-only cookie.

### Protected Endpoints

* **GET** `/api/auth/me`
  * Header: `Authorization: Bearer <accessToken>`
  * Action: Returns current user details (excludes password hashes).
