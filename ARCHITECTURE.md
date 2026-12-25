# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a full-stack real-time cricket platform. It uses React for the frontend, Express for REST APIs, Socket.IO for real-time communication, PostgreSQL for persistent storage and Groq for AI-powered features.

## 2. System Architecture

```text
             USER BROWSER
                  |
                  v
           REACT FRONTEND
                  |
          HTTP + Socket.IO
                  |
                  v
          NODE.JS / EXPRESS
             /         \
            /           \
           v             v
     REST APIs       SOCKET.IO
           |             |
           v             v
      POSTGRESQL     LIVE EVENTS
           |
           v
      STORED DATA
           |
           v
       GROQ AI API
```

## 3. Main Components

### Frontend
- Displays live match score and ball feed.
- Handles authentication and user sessions.
- Provides prediction, leaderboard and chat interfaces.
- Connects to backend through Socket.IO.

### Backend
- Provides REST API endpoints.
- Validates authentication using JWT.
- Handles fan/admin authorization.
- Processes ball updates.
- Manages predictions and leaderboard scoring.
- Handles chat and AI moderation.

### Database
PostgreSQL stores:
- Matches
- Ball-by-ball records
- Users
- Predictions
- Chat messages

### AI Integration
Groq API is used for AI-powered features such as match questions, commentary and chat moderation.

## 4. Real-Time Ball Processing

1. Simulator or authorized admin submits a ball.
2. Backend serializes ball writes.
3. Database transaction locks the match record.
4. Backend assigns the next sequence number.
5. Score and ball data are updated.
6. Socket.IO broadcasts the new ball.
7. Connected clients update their live match interface.

## 5. Reconnection and Recovery

Each ball has an increasing sequence number.

When a client reconnects, it sends its last received sequence number through the Socket.IO connection query.

The backend replays missed balls in sequence order.

## 6. Prediction System

- Fans submit one prediction per over.
- Predictions are locked when the over starts.
- Exact prediction earns 10 points.
- Adjacent prediction earns 3 points.
- Other predictions earn 0 points.

## 7. Security

- Password hashing with bcryptjs.
- JWT-based authentication.
- Admin route protection.
- Chat rate limiting.
- AI-based message moderation.
- Environment variables for credentials and API keys.

## 8. Data Flow

The frontend communicates with the backend using HTTP requests and Socket.IO. The backend processes business logic, stores persistent records in PostgreSQL and broadcasts real-time events to connected clients.

