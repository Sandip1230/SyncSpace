# SyncSpace

SyncSpace is a real-time collaborative workspace for teams. Create or join a room to work together in a shared code editor and whiteboard.

## Features

- Create shareable rooms or join an existing room.
- Collaborate on code and a whiteboard in real time.
- Sign up with email verification, sign in, and reset a forgotten password.
- Ask the optional AI coding assistant questions about code and run output.

## Tech stack

- **Frontend:** React, Vite, Tailwind CSS, Monaco Editor, and Konva
- **Backend:** Node.js, Express, Socket.IO, and Yjs
- **Database:** MongoDB with Mongoose for user accounts
- **Authentication:** bcryptjs password hashing and JSON Web Tokens

## Requirements

- Node.js and npm
- MongoDB (local or hosted)
- Gmail SMTP credentials for signup verification and password-reset emails
- A Google Gemini API key only if you want to use the AI coding assistant

## Getting started

### 1. Configure the backend

From the repository root, install the server dependencies and create your environment file:

```bash
npm install
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

Edit `.env` and set:

| Variable | Purpose |
| --- | --- |
| `PORT` | Backend port (defaults to `5000`) |
| `FRONTEND_ORIGIN` | Frontend origin allowed by CORS (defaults to `*`; local Vite uses `http://localhost:5173`) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Long, random secret used to sign login tokens |
| `EMAIL_USER` | Gmail address used to send verification and reset codes |
| `EMAIL_PASS` | Gmail app password (not your regular Gmail password) |
| `GEMINI_API_KEY` | Optional key for the AI coding assistant |

Authentication needs a working MongoDB connection, a `JWT_SECRET`, and email credentials for account verification. Keep `.env` private and never commit real credentials.

### 2. Configure the frontend

Install the frontend dependencies:

```bash
cd client
npm install
```

The frontend defaults to `http://localhost:5000` for both the API and Socket.IO connection. To change these URLs, create `client/.env`:

```dotenv
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

### 3. Start the app

Run each command in its own terminal. Start the backend from the repository root:

```bash
npm run dev
```

Start the frontend from the `client` directory:

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173), create an account, and enter the verification code sent to your email. After signing in, create a room or join one with its room code.

## Optional: create a local development account

Set `DEV_USER_USERNAME`, `DEV_USER_EMAIL`, and `DEV_USER_PASSWORD` in the root `.env`, then run this from the repository root:

```bash
npm run seed:dev
```

The seeded account is marked verified and can sign in without the email verification step. The script refuses to run in production unless `ALLOW_DEV_SEED=true` is explicitly set; use it for local development only.

## Useful commands

| Directory | Command | Description |
| --- | --- | --- |
| Repository root | `npm start` | Start the backend |
| Repository root | `npm run dev` | Start the backend with nodemon |
| Repository root | `npm run seed:dev` | Create or update a verified development account |
| `client` | `npm run dev` | Start the Vite development server |
| `client` | `npm run build` | Build the frontend for production |
| `client` | `npm run lint` | Run ESLint |

## Project layout

```text
config/       MongoDB connection
models/       Mongoose models
routes/       Express API routes, including authentication
scripts/      Development utilities
sockets/      Socket.IO collaboration and room handling
Utils/        Email utilities
client/       React application
```
