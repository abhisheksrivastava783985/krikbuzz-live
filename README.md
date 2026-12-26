
# 🏏 Krikbuzz Live

A real-time cricket match centre built with React, Node.js, PostgreSQL, Socket.IO and AI integration.

## 🌐 Live Demo

- **Frontend:** https://krikbuzz-live-one-tan.vercel.app
- **Backend:** https://krikbuzz-live-vate.onrender.com
- **GitHub:** https://github.com/abhisheksrivastava783985/krikbuzz-live

## ✨ Features

- Real-time cricket scoreboard
- Live ball-by-ball commentary
- Automatic ball simulator
- WebSocket-based live updates
- User registration and login
- Fan and Admin roles
- Over-based match predictions
- Prediction locking and automatic scoring
- Live leaderboard
- Real-time chat
- AI-powered chat moderation
- AI cricket commentary with fallback
- Ask the Match AI assistant
- PostgreSQL data persistence
- Reconnection with missed-ball recovery

## 🛠️ Tech Stack

### Frontend
- React
- Vite
- JavaScript
- CSS
- Socket.IO Client

### Backend
- Node.js
- Express.js
- Socket.IO
- PostgreSQL
- JWT Authentication
- bcryptjs

### AI Integration
- Groq API
- AI commentary
- AI chat moderation
- Match question answering

### Deployment
- Vercel (Frontend)
- Render (Backend)
- Neon PostgreSQL (Database)

## 📁 Project Structure

```text
krikbuzz-live/
│
├── client/
│   ├── src/
│   ├── public/
│   └── package.json
│
├── server/
│   ├── server.js
│   ├── db.js
│   └── package.json
│
├── .gitignore
└── README.md
```

## ⚙️ Local Setup

### 1. Clone Repository

```bash
git clone https://github.com/abhisheksrivastava783985/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Backend Setup

```bash
cd server
npm install
```

Create a `.env` file inside the server folder:

```env
PORT=5000
DATABASE_URL=your_postgresql_connection_string
JWT_SECRET=your_jwt_secret
GROQ_API_KEY=your_groq_api_key
```

Start backend:

```bash
npm start
```

### 3. Frontend Setup

Open another terminal:

```bash
cd client
npm install
```

Create a `.env` file:

```env
VITE_API_URL=http://localhost:5000
```

Start frontend:

```bash
npm run dev
```

## 🔌 Main API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/health | Backend health |
| POST | /api/auth/register | User registration |
| POST | /api/auth/login | User login |
| GET | /api/matches | Match list |
| GET | /api/balls/:matchId | Ball feed |
| GET | /api/predictions/:matchId | Predictions |
| GET | /api/leaderboard/:matchId | Leaderboard |
| GET/POST | /api/chat/:matchId | Live chat |
| POST | /api/ask/:matchId | Ask the Match |
| POST | /api/admin/simulate | Admin ball simulation |

## 🔄 Real-Time Communication

Krikbuzz Live uses Socket.IO for real-time match updates.

WebSocket connection:

```text
/ws?matchId=demo&since=LAST_SEQUENCE
```

The server broadcasts new ball events and supports missed-ball recovery using sequence numbers.

## 🧠 AI Features

- AI-generated cricket commentary
- AI-powered chat moderation
- Match-related question answering

The application also uses fallback responses when the AI provider is unavailable or rate-limited.

## 🔐 Security

- Password hashing with bcryptjs
- JWT-based authentication
- Role-based access control
- Environment variables for secrets
- Abuse detection in chat

## 👨‍💻 Developer

**Abhishek Srivastava**

B.Tech Computer Science & Engineering Student

GitHub: https://github.com/abhisheksrivastava783985

---

Built as a real-time AI-powered cricket application.

## 🧪 Testing & Feature Status

| Feature | Status |
|---|---|
| User Signup and Login | Working |
| Live Match Scoreboard | Working |
| Ball-by-ball Updates | Working |
| WebSocket Reconnection | Working |
| Match Predictions | Working |
| Prediction Scoring | Working |
| Leaderboard | Working |
| Real-time Chat | Working |
| AI Chat Moderation | Working |
| AI Commentary with Fallback | Working |
| Ask the Match | Working |

## 🔑 Test Login

Users can create a test account using the Signup page.

- Fan account: Register through the application.
- Admin account: Admin role is assigned through the database.

No shared passwords or credentials are published.

## 🤖 AI Usage Log

AI tools were used during development for coding assistance, debugging, understanding errors, improving implementation and documentation.

Groq API is integrated for:
- AI-generated cricket commentary.
- Chat message moderation.
- Ask the Match question answering.

Fallback responses are implemented for AI provider rate limits or service unavailability.

## ⚖️ Architecture Trade-offs

- PostgreSQL provides persistent storage for match data and user activity.
- Socket.IO enables real-time updates and missed-event recovery.
- AI requests use fallback handling to keep core functionality available during API outages.
- The application uses a simulated live match for continuous demonstration.
