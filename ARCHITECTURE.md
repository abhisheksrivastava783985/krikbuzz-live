
# Krikbuzz Live – System Architecture

## 1. Overview

Krikbuzz Live is a real-time cricket match centre built using a client-server architecture.

The application combines a React frontend, Node.js backend, PostgreSQL database, Socket.IO real-time communication and AI-powered features.

## 2. High-Level Architecture

```text
             USER
              |
              v
       REACT FRONTEND
          (Vercel)
              |
       HTTP REST APIs
              |
              v
       NODE.JS + EXPRESS
           (Render)
              |
      +-------+--------+
      |       |        |
      v       v        v
  PostgreSQL Socket.IO Groq AI
    (Neon)   Server    API
      |       |        |
      v       v        v
  Persistent Live     AI
    Data    Updates Features
```

## 3. Frontend Architecture

**Technology:** React, Vite, JavaScript, CSS and Socket.IO Client.

Responsibilities:

- Display live cricket scoreboard.
- Show ball-by-ball commentary.
- Handle user registration and login.
- Display match predictions and leaderboard.
- Provide real-time chat.
- Allow users to ask questions about the match.
- Receive live updates through Socket.IO.

## 4. Backend Architecture

**Technology:** Node.js, Express.js and Socket.IO.

The backend handles:

- REST API requests.
- Authentication and authorization.
- Match and ball management.
- Prediction submission and scoring.
- Chat message processing.
- AI moderation and commentary.
- Ask the Match requests.
- Real-time event broadcasting.

## 5. Database Design

**Database:** PostgreSQL (Neon)

Main tables:

| Table | Purpose |
|---|---|
| matches | Match information and scoreboard |
| users | User accounts and roles |
| balls | Persistent ball-by-ball records |
| predictions | User predictions and points |
| chat_messages | Stored chat messages |

Important database constraints and indexes help maintain data consistency and efficient retrieval.

## 6. Real-Time Match Flow

1. The simulator generates a new ball.
2. The backend processes and stores the ball in PostgreSQL.
3. The match scoreboard is updated.
4. A unique sequence number is assigned.
5. Socket.IO broadcasts the new ball to connected clients.
6. The frontend updates the scoreboard and ball feed.

The application uses sequence numbers to maintain ball ordering and recover missed events after reconnection.

## 7. Prediction System

- Users submit predictions before an over starts.
- Available prediction categories are 0–5, 6–10 and 11+.
- Predictions are locked when the over starts.
- Each user can submit one prediction per over and innings.
- Completed overs trigger automatic scoring.
- Exact predictions receive 10 points.
- Adjacent predictions receive 3 points.
- Scores are stored in PostgreSQL and displayed on the leaderboard.

## 8. Chat and AI Moderation

The chat system uses Socket.IO and PostgreSQL.

- Messages are stored persistently.
- Messages are broadcast to connected users.
- Rate limiting restricts excessive messages.
- AI moderation checks messages before acceptance.
- Rejected abusive messages return HTTP 422.

## 9. AI Integration

The application integrates the Groq API for:

- Ball-by-ball AI commentary.
- Chat moderation.
- Ask the Match question answering.

AI features use fallback handling when the external AI provider is unavailable or rate-limited.

Ask the Match can also answer selected questions directly from stored database information.

## 10. Authentication and Security

- User passwords are hashed using bcryptjs.
- JWT tokens are used for authentication.
- Fan and Admin roles control access.
- Sensitive configuration is stored in environment variables.
- Backend endpoints validate incoming requests.

## 11. Deployment Architecture

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend | Render |
| Database | Neon PostgreSQL |
| AI Provider | Groq |

## 12. Conclusion

Krikbuzz Live demonstrates the integration of real-time communication, persistent database storage, authentication, prediction systems and AI-powered functionality in a full-stack cricket application.
