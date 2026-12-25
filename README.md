# 🏏 Krikbuzz Live

A real-time cricket match platform built with React, Node.js, Express, PostgreSQL and Socket.IO.

## 🚀 Features

- User Signup and Login with JWT Authentication
- Fan and Admin roles
- Real-time cricket score updates
- Live ball-by-ball commentary feed
- WebSocket connection with missed-ball recovery
- Match predictions and scoring system
- Live prediction leaderboard
- Real-time chat
- AI-powered chat moderation
- AI Match Assistant
- Automated ball simulator
- PostgreSQL database persistence

## 🛠️ Tech Stack

**Frontend**
- React
- Vite
- CSS
- Socket.IO Client

**Backend**
- Node.js
- Express.js
- Socket.IO
- PostgreSQL
- JWT Authentication
- bcryptjs

**AI Integration**
- Groq API
- OpenAI-compatible SDK

## 📁 Project Structure

```text
krikbuzz-live/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.jsx
│   └── package.json
│
├── server/
│   ├── db.js
│   ├── server.js
│   └── package.json
│
├── .gitignore
└── README.md
```

## ⚙️ Installation

### 1. Clone the repository

```bash
git clone https://github.com/abhisheksrivastava783985/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Setup Backend

```bash
cd server
npm install
```

Create a `.env` file inside the server folder:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=krikbuzz_live
DB_USER=postgres
DB_PASSWORD=your_database_password
JWT_SECRET=your_secure_jwt_secret
GROQ_API_KEY=your_groq_api_key
```

Never commit your `.env` file or expose API keys.

### 3. Setup PostgreSQL

Create a PostgreSQL database named:

`krikbuzz_live`

Configure the database credentials in the server `.env` file.

### 4. Start Backend

From the `server` directory:

```bash
node server.js
```

Backend runs at:

`http://localhost:5000`

### 5. Setup Frontend

Open another terminal:

```bash
cd client
npm install
npm run dev
```

Frontend runs at:

`http://localhost:5173`

## 🔌 API

| Endpoint | Purpose |
|---|---|
| GET `/api/health` | Server health |
| POST `/api/auth/signup` | User registration |
| POST `/api/auth/login` | User login |
| GET `/api/matches` | Match listing |
| POST `/api/predictions` | Submit prediction |
| GET `/api/leaderboard/:matchId` | Leaderboard |
| POST `/api/chat/:matchId` | Send chat message |
| POST `/api/ask/:matchId` | Ask AI Match Assistant |

## 🔄 Real-Time Communication

Krikbuzz Live uses Socket.IO to broadcast ball updates and chat messages to connected users.

The client reconnects using the last received ball sequence number to recover missed updates.

## 👨‍💻 Developer

**Abhishek Srivastava**

GitHub: [abhisheksrivastava783985](https://github.com/abhisheksrivastava783985)

## 📌 Project Status

Developed as part of the INDIA AI OPEN Round 2 Full Stack Developer Build Challenge.

