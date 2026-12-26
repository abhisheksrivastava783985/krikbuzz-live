require("dotenv").config();

const PORT = process.env.PORT || 5000;
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
const OpenAI = require("openai");
const pool = require("./db");

const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1"
});

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

const MATCH_ID = "demo";

let ballSequence = 0;
let legalBallCount = 0;
let currentOverRuns = 0;
let ballWriteQueue = Promise.resolve();

const matches = [
  {
    id: MATCH_ID,
    team1: "India",
    team2: "Australia",
    status: "live",
    runs: 186,
    wickets: 4,
    inningsNumber: 1,
    overs: "28.3",
    runRate: 0
  }
];

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "All fields are required"
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters"
      });
    }

    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (name, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role`,
      [name, email, hashedPassword]
    );

    res.status(201).json({
      message: "Signup successful",
      user: result.rows[0]
    });

  } catch (error) {
    console.error("Signup error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required"
      });
    }

    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const user = result.rows[0];

    const isMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid email or password"
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role,
        name: user.name
      },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "Access denied. Login required."
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (error, user) => {
    if (error) {
      return res.status(403).json({
        message: "Invalid or expired token"
      });
    }

    req.user = user;
    next();
  });
}

function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({
      message: "Admin access required"
    });
  }

  next();
}

app.get(
  "/api/admin/check",
  authenticateToken,
  requireAdmin,
  (req, res) => {
    res.json({
      message: "Welcome Admin!",
      role: req.user.role
    });
  }
);

app.get("/api/auth/me", authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, email, role
       FROM users WHERE id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "User not found"
      });
    }

    res.json({ user: result.rows[0] });

  } catch (error) {
    console.error("Profile error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// --------------------------------------------------
// PREDICTION SCORING
// --------------------------------------------------

async function scoreCompletedOver(matchId, inningsNumber, overNumber, totalRuns) {
  const actualBucket =
    totalRuns <= 5 ? "0-5" :
    totalRuns <= 10 ? "6-10" : "11+";

  const result = await pool.query(
    `SELECT id, prediction
     FROM predictions
     WHERE match_id = $1
       AND innings_number = $2
       AND over_number = $3`,
    [matchId, inningsNumber, overNumber]
  );

  const buckets = ["0-5", "6-10", "11+"];

  for (const item of result.rows) {
    const predictedIndex = buckets.indexOf(item.prediction);
    const actualIndex = buckets.indexOf(actualBucket);

    const points = predictedIndex === actualIndex ? 10 :
      Math.abs(predictedIndex - actualIndex) === 1 ? 3 : 0;

    await pool.query(
      "UPDATE predictions SET points = $1 WHERE id = $2",
      [points, item.id]
    );
  }

  console.log(
    "Prediction scoring completed:",
    inningsNumber,
    overNumber,
    actualBucket
  );
}

// --------------------------------------------------
// PREDICTIONS API
// --------------------------------------------------

app.post("/api/predictions", authenticateToken, async (req, res) => {
  try {
    const { matchId, prediction } = req.body;
    const validPredictions = ["0-5", "6-10", "11+"];

    if (!matchId || !validPredictions.includes(prediction)) {
      return res.status(400).json({
        message: "Invalid prediction data"
      });
    }

    const matchResult = await pool.query(
      `SELECT legal_ball_count, innings_number, wickets
       FROM matches WHERE id = $1`,
      [matchId]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const count = Number(matchResult.rows[0].legal_ball_count);
    const inningsNumber = Number(matchResult.rows[0].innings_number);
    const wickets = Number(matchResult.rows[0].wickets);

    if (wickets >= 10) {
      return res.status(403).json({
        message: "Innings completed. Predictions are locked."
      });
    }

    if (count % 6 !== 0) {
      return res.status(403).json({
        message: "Predictions are locked. The over has already started."
      });
    }

    const targetOver = Math.floor(count / 6) + 1;

    const result = await pool.query(
      `INSERT INTO predictions
       (user_id, match_id, innings_number, over_number, prediction)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, match_id, innings_number, over_number)
       DO NOTHING
       RETURNING *`,
      [req.user.id, matchId, inningsNumber, targetOver, prediction]
    );

    if (result.rows.length === 0) {
      return res.status(409).json({
        message: "You have already predicted for this over"
      });
    }

    res.status(201).json({
      message: "Prediction submitted successfully",
      prediction: result.rows[0]
    });

  } catch (error) {
    console.error("Prediction error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

app.get(
  "/api/predictions/:matchId",
  authenticateToken,
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT innings_number, over_number, prediction, points
         FROM predictions
         WHERE user_id = $1 AND match_id = $2
         ORDER BY innings_number ASC, over_number ASC`,
        [req.user.id, req.params.matchId]
      );

      res.json(result.rows);

    } catch (error) {
      console.error("Fetch predictions error:", error.message);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// --------------------------------------------------
// LEADERBOARD
// --------------------------------------------------

app.get("/api/leaderboard/:matchId", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         u.id AS user_id,
         u.name,
         COALESCE(SUM(p.points), 0) AS total_points
       FROM users u
       LEFT JOIN predictions p
         ON u.id = p.user_id
         AND p.match_id = $1
       GROUP BY u.id, u.name
       ORDER BY total_points DESC, u.name ASC`,
      [req.params.matchId]
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Leaderboard error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// --------------------------------------------------
// AI ASK THE MATCH
// --------------------------------------------------

app.post("/api/ask/:matchId", async (req, res) => {
  try {
    const { question } = req.body;
    const matchId = req.params.matchId;

    if (!question || !question.trim()) {
      return res.status(400).json({
        message: "Question is required"
      });
    }

    const q = question.toLowerCase().trim();

    const matchResult = await pool.query(
      `SELECT team1, team2, runs, wickets, innings_number,
              legal_ball_count, status
       FROM matches WHERE id = $1`,
      [matchId]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const match = matchResult.rows[0];

    const overs =
      `${Math.floor(match.legal_ball_count / 6)}.${match.legal_ball_count % 6}`;

    const runRate =
      match.legal_ball_count > 0
        ? (match.runs / (match.legal_ball_count / 6)).toFixed(2)
        : "0.00";

    // Current score
    if (
      q.includes("current score") ||
      q.includes("score") ||
      q.includes("how many runs") ||
      q.includes("wickets")
    ) {
      return res.json({
        answer: `${match.team1} vs ${match.team2}: ${match.runs}/${match.wickets} in ${overs} overs. Current run rate: ${runRate}.`
      });
    }

    // Most sixes
    if (
      q.includes("most six") ||
      q.includes("maximum six") ||
      q.includes("highest six")
    ) {
      const sixResult = await pool.query(
        `SELECT batsman, COUNT(*) AS sixes
         FROM balls
         WHERE match_id = $1
           AND runs = 6
           AND batsman IS NOT NULL
         GROUP BY batsman
         ORDER BY sixes DESC`,
        [matchId]
      );

      if (sixResult.rows.length === 0) {
        return res.json({
          answer: "No sixes are recorded in the stored match data."
        });
      }

      const highest = Number(sixResult.rows[0].sixes);

      const leaders = sixResult.rows
        .filter(row => Number(row.sixes) === highest)
        .map(row => `${row.batsman} (${row.sixes} sixes)`);

      return res.json({
        answer: `Most sixes: ${leaders.join(", ")}.`
      });
    }

    // Winner
    if (
      q.includes("who won") ||
      q.includes("winner") ||
      q.includes("won the match")
    ) {
      if (match.status === "live") {
        return res.json({
          answer: "The match is still live. A winner has not been decided yet."
        });
      }

      return res.json({
        answer: "I don't have the confirmed winner in the stored match data."
      });
    }

    // Other questions: try AI
    const ballResult = await pool.query(
      `SELECT seq, runs, wickets, batsman, commentary, extra_type
       FROM balls
       WHERE match_id = $1
       ORDER BY seq DESC
       LIMIT 100`,
      [matchId]
    );

    const matchData = {
      match,
      recentBalls: ballResult.rows.reverse()
    };

    try {
      const response = await groq.chat.completions.create({
        model: "openai/gpt-oss-120b",
        messages: [
          {
            role: "system",
            content: `You are Krikbuzz Match Assistant.
Answer ONLY using supplied stored match data.
Never invent scores, events or statistics.
If information is missing, say:
"I don't have that information in the stored match data."`
          },
          {
            role: "user",
            content: `Match data: ${JSON.stringify(matchData)}
Question: ${question}`
          }
        ],
        temperature: 0
      });

      return res.json({
        answer: response.choices[0].message.content.trim()
      });

    } catch (aiError) {
      console.error("Ask Match AI unavailable:", aiError.message);

      return res.json({
        answer: "I don't have that information in the stored match data."
      });
    }

  } catch (error) {
    console.error("Ask Match error:", error.message);

    res.status(500).json({
      message: "Unable to answer right now"
    });
  }
});


// --------------------------------------------------
// CHAT MODERATION
// --------------------------------------------------

async function moderateMessage(message) {
  try {
    const response = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [
        {
          role: "system",
          content: `You are a chat moderator.
Detect abusive, hateful, threatening or sexually explicit messages.
Reply with only one word: SAFE or UNSAFE.`
        },
        {
          role: "user",
          content: message
        }
      ],
      temperature: 0
    });

    return response.choices[0].message.content
      .trim()
      .toUpperCase()
      .includes("UNSAFE");

  } catch (error) {
    console.log("AI moderation unavailable. Using basic filter.");

    const text = message.toLowerCase();

    const blockedPhrases = [
      "kill you",
      "i will hurt you",
      "rape you",
      "i will attack you"
    ];

    return blockedPhrases.some(phrase => text.includes(phrase));
  }
}

// --------------------------------------------------
// CHAT RATE LIMIT
// --------------------------------------------------

const chatRateLimits = new Map();

function chatRateLimit(req, res, next) {
  const userId = req.user.id;
  const now = Date.now();

  const userData = chatRateLimits.get(userId) || [];

  const recentMessages = userData.filter(
    timestamp => now - timestamp < 10000
  );

  if (recentMessages.length >= 5) {
    return res.status(429).json({
      message: "Too many messages. Please wait 10 seconds."
    });
  }

  recentMessages.push(now);
  chatRateLimits.set(userId, recentMessages);

  next();
}

// --------------------------------------------------
// CHAT APIs
// --------------------------------------------------

app.post(
  "/api/chat/:matchId",
  authenticateToken,
  chatRateLimit,
  async (req, res) => {
    try {
      const { message } = req.body;
      const matchId = req.params.matchId;

      if (!message || !message.trim()) {
        return res.status(400).json({
          message: "Message cannot be empty"
        });
      }

      const isUnsafe = await moderateMessage(message);

      if (isUnsafe) {
        return res.status(422).json({
          message: "Your message was blocked by AI moderation."
        });
      }

      const result = await pool.query(
        `INSERT INTO chat_messages (user_id, match_id, message)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [req.user.id, matchId, message.trim()]
      );

      const chatMessage = {
        ...result.rows[0],
        name: req.user.name || "User"
      };

      io.to(matchId).emit("newChatMessage", chatMessage);

      res.status(201).json({
        message: "Chat message sent",
        chat: chatMessage
      });

    } catch (error) {
      console.error("Chat error:", error.message);
      res.status(500).json({ message: "Server error" });
    }
  }
);

app.get("/api/chat/:matchId", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         c.id,
         c.user_id,
         u.name,
         c.message,
         c.created_at
       FROM chat_messages c
       JOIN users u ON c.user_id = u.id
       WHERE c.match_id = $1
       ORDER BY c.created_at DESC
       LIMIT 50`,
      [req.params.matchId]
    );

    res.json(result.rows.reverse());

  } catch (error) {
    console.error("Fetch chat error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// --------------------------------------------------
// HEALTH
// --------------------------------------------------

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// --------------------------------------------------
// BALL PROCESSING - SHARED BY ADMIN AND SIMULATOR
// --------------------------------------------------

function queueBall(task) {
  const result = ballWriteQueue.then(task, task);

  ballWriteQueue = result.catch(error => {
    console.error("Ball queue error:", error.message);
  });

  return result;
}

async function processBall(matchId, ballData) {
  return queueBall(async () => {
    const client = await pool.connect();

    let newBall;
    let completedOverNumber = null;
    let completedOverRuns = 0;
    let completedInningsNumber = null;
    let updatedMatch;

    try {
      await client.query("BEGIN");

      const matchResult = await client.query(
        `SELECT id, runs, wickets, legal_ball_count, innings_number
         FROM matches WHERE id = $1 FOR UPDATE`,
        [matchId]
      );

      if (matchResult.rows.length === 0) {
        throw new Error("Match not found");
      }

      const savedMatch = matchResult.rows[0];

      let inningsNumber = Number(savedMatch.innings_number || 1);
      let inningsRuns = Number(savedMatch.runs);
      let inningsWickets = Number(savedMatch.wickets);
      let nextLegalCount = Number(savedMatch.legal_ball_count);
      let nextOverRuns = currentOverRuns;

      // Start a fresh innings after all ten wickets fall.
      if (inningsWickets >= 10) {
        inningsNumber += 1;
        inningsRuns = 0;
        inningsWickets = 0;
        nextLegalCount = 0;
        nextOverRuns = 0;
        currentOverRuns = 0;
      }

      const nextSequence = await client.query(
        `SELECT COALESCE(MAX(seq), 0) + 1 AS next_seq
         FROM balls WHERE match_id = $1`,
        [matchId]
      );

      const seq = Number(nextSequence.rows[0].next_seq);

      const runs = Number(ballData.runs);
      const wickets = Number(ballData.wickets || 0);
      const extraType = ballData.extraType || null;

      const isLegalBall =
        extraType !== "wide" && extraType !== "no-ball";

      const completedOver =
        isLegalBall && nextLegalCount % 6 === 5;

      nextOverRuns += runs;

      if (isLegalBall) {
        nextLegalCount++;
      }

      const nextRuns = inningsRuns + runs;
      const nextWickets = inningsWickets + wickets;
      const inningsEnded = nextWickets >= 10;

      newBall = {
        seq,
        inningsNumber,
        runs,
        wickets,
        batsman: ballData.batsman || "Unknown",
        commentary: ballData.commentary || "Ball delivered!",
        extraType,
        timestamp: new Date()
      };

      await client.query(
        `INSERT INTO balls
         (match_id, seq, innings_number, runs, wickets,
          batsman, commentary, extra_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          matchId,
          seq,
          inningsNumber,
          runs,
          wickets,
          newBall.batsman,
          newBall.commentary,
          extraType
        ]
      );

      await client.query(
        `UPDATE matches
         SET runs = $1,
             wickets = $2,
             legal_ball_count = $3,
             innings_number = $4
         WHERE id = $5`,
        [nextRuns, nextWickets, nextLegalCount, inningsNumber, matchId]
      );

      await client.query("COMMIT");

      ballSequence = seq;
      legalBallCount = nextLegalCount;
      currentOverRuns = nextOverRuns;

      if (completedOver) {
        completedOverNumber = Math.floor(nextLegalCount / 6);
        completedOverRuns = currentOverRuns;
        completedInningsNumber = inningsNumber;
        currentOverRuns = 0;

      } else if (inningsEnded) {
        // Score the final incomplete over when the tenth wicket falls.
        completedOverNumber =
          Math.floor((nextLegalCount - (isLegalBall ? 1 : 0)) / 6) + 1;

        completedOverRuns = currentOverRuns;
        completedInningsNumber = inningsNumber;
        currentOverRuns = 0;
      }

      updatedMatch = {
        ...matches.find(m => m.id === matchId),
        runs: nextRuns,
        wickets: nextWickets,
        inningsNumber,
        overs: `${Math.floor(nextLegalCount / 6)}.${nextLegalCount % 6}`,
        runRate: nextLegalCount > 0
          ? Number((nextRuns / (nextLegalCount / 6)).toFixed(2))
          : 0
      };

      const matchIndex = matches.findIndex(m => m.id === matchId);

      if (matchIndex !== -1) {
        matches[matchIndex] = updatedMatch;
      }

    } catch (error) {
      await client.query("ROLLBACK");
      throw error;

    } finally {
      client.release();
    }

    io.to(matchId).emit("newBall", newBall);

    // AI commentary with rate-limit protection.
    const now = Date.now();

    if (
      !global.lastCommentaryRequest ||
      now - global.lastCommentaryRequest >= 15000
    ) {
      global.lastCommentaryRequest = now;

      generateCommentary(newBall).then(async aiCommentary => {
        if (!aiCommentary) return;

        try {
          await pool.query(
            `UPDATE balls SET commentary = $1
             WHERE match_id = $2 AND seq = $3`,
            [aiCommentary, matchId, newBall.seq]
          );

          io.to(matchId).emit("commentaryUpdate", {
            seq: newBall.seq,
            commentary: aiCommentary
          });

        } catch (error) {
          console.error("Commentary update error:", error.message);
        }
      }).catch(error => {
        console.error("AI commentary failed:", error.message);
      });
    }

    if (completedOverNumber !== null) {
      try {
        await scoreCompletedOver(
          matchId,
          completedInningsNumber,
          completedOverNumber,
          completedOverRuns
        );

      } catch (error) {
        console.error("Prediction scoring error:", error.message);
      }
    }

    return {
      ball: newBall,
      match: updatedMatch
    };
  });
}

// --------------------------------------------------
// MATCH APIs
// --------------------------------------------------

app.get("/api/matches", (req, res) => {
  res.json(matches);
});

app.get("/api/matches/:id/balls", async (req, res) => {
  try {
    const since = Number(req.query.since) || 0;

    const result = await pool.query(
      `SELECT seq, innings_number AS "inningsNumber",
              runs, wickets, batsman, commentary,
              extra_type AS "extraType"
       FROM balls
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC`,
      [req.params.id, since]
    );

    res.json(result.rows);

  } catch (error) {
    console.error("Balls fetch error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// --------------------------------------------------
// ADMIN MANUAL BALL
// --------------------------------------------------

app.post(
  "/api/matches/:id/balls",
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const { runs, wickets, batsman, commentary, extraType } = req.body;

      const validRuns = [0, 1, 2, 3, 4, 6];
      const validExtras = ["wide", "no-ball", null, ""];

      if (!validRuns.includes(Number(runs))) {
        return res.status(400).json({
          message: "Invalid runs"
        });
      }

      if (![0, 1].includes(Number(wickets))) {
        return res.status(400).json({
          message: "Invalid wickets"
        });
      }

      if (!validExtras.includes(extraType || null)) {
        return res.status(400).json({
          message: "Invalid extra type"
        });
      }

      const result = await processBall(req.params.id, {
        runs,
        wickets,
        batsman,
        commentary,
        extraType
      });

      res.json({
        message: "Admin ball added successfully",
        ball: result.ball,
        match: result.match
      });

    } catch (error) {
      console.error("Admin ball error:", error.message);

      res.status(
        error.message === "Match not found" ? 404 : 500
      ).json({
        message: error.message === "Match not found"
          ? "Match not found"
          : "Server error"
      });
    }
  }
);

// --------------------------------------------------
// AI COMMENTARY FUNCTION
// --------------------------------------------------

async function generateCommentary(ball) {
  try {
    const response = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [
        {
          role: "system",
          content: `Generate one short English cricket commentary line.
Use only the supplied ball data. Do not invent events.`
        },
        {
          role: "user",
          content: JSON.stringify(ball)
        }
      ],
      temperature: 0.7
    });

    return response.choices[0].message.content.trim();

  } catch (error) {
    console.log("AI commentary unavailable:", error.message);

    return `The batter scores ${ball.runs} run${ball.runs === 1 ? "" : "s"} on this delivery.`;
  }
}

// --------------------------------------------------
// AUTOMATIC BALL SIMULATOR
// --------------------------------------------------

function startSimulator() {
  console.log("Automatic simulator started: 3-second interval");

  setInterval(async () => {
    try {
      const match = matches.find(m => m.id === MATCH_ID);

      if (!match) return;

      const runsOptions = [0, 1, 2, 3, 4, 6];

      const runs = runsOptions[
        Math.floor(Math.random() * runsOptions.length)
      ];

      const extraType = Math.random() < 0.05
        ? (Math.random() < 0.5 ? "wide" : "no-ball")
        : null;

      const wickets = Math.random() < 0.08 ? 1 : 0;

      const batsmen = [
        "Virat Kohli",
        "Rohit Sharma",
        "Hardik Pandya"
      ];

      const batsman = batsmen[
        Math.floor(Math.random() * batsmen.length)
      ];

      const commentary = wickets
        ? `WICKET! ${batsman} is out!`
        : `${runs} runs! Live delivery.`;

      await processBall(MATCH_ID, {
        runs,
        wickets,
        batsman,
        commentary,
        extraType
      });

    } catch (error) {
      console.error("Simulator error:", error.message);
    }
  }, 3000);
}

// --------------------------------------------------
// SOCKET.IO CONNECTION AND MISSED BALL RECOVERY
// --------------------------------------------------

io.on("connection", async (socket) => {
  console.log("A user connected:", socket.id);

  const matchId = socket.handshake.query.matchId;
  const since = Number(socket.handshake.query.since) || 0;

  if (matchId) {
    socket.join(matchId);
  }

  try {
    const result = await pool.query(
      `SELECT seq, innings_number AS "inningsNumber",
              runs, wickets, batsman, commentary,
              extra_type AS "extraType"
       FROM balls
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC`,
      [matchId, since]
    );

    socket.emit("missedBalls", result.rows);

  } catch (error) {
    console.error("Missed balls error:", error.message);
  }

  socket.on("disconnect", () => {
    console.log("A user disconnected:", socket.id);
  });
});

// --------------------------------------------------
// DATABASE INITIALIZATION
// --------------------------------------------------

async function initializeDatabase() {
  await pool.query(
    `INSERT INTO matches
     (id, team1, team2, status, runs, wickets, legal_ball_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO NOTHING`,
    [MATCH_ID, "India", "Australia", "live", 186, 4, 171]
  );

  const result = await pool.query(
    `SELECT runs, wickets, legal_ball_count, innings_number, status
     FROM matches WHERE id = $1`,
    [MATCH_ID]
  );

  const savedMatch = result.rows[0];

  matches[0].runs = Number(savedMatch.runs);
  matches[0].wickets = Number(savedMatch.wickets);
  matches[0].inningsNumber = Number(savedMatch.innings_number || 1);
  matches[0].status = savedMatch.status;

  legalBallCount = Number(savedMatch.legal_ball_count);

  matches[0].overs =
    `${Math.floor(legalBallCount / 6)}.${legalBallCount % 6}`;

  const ballResult = await pool.query(
    `SELECT COALESCE(MAX(seq), 0) AS last_seq
     FROM balls WHERE match_id = $1`,
    [MATCH_ID]
  );

  ballSequence = Number(ballResult.rows[0].last_seq);

  currentOverRuns = 0;

  let remaining = legalBallCount % 6;

  if (remaining > 0) {
    const recentBalls = await pool.query(
      `SELECT runs, extra_type
       FROM balls
       WHERE match_id = $1 AND innings_number = $2
       ORDER BY seq DESC`,
      [MATCH_ID, matches[0].inningsNumber]
    );

    for (const ball of recentBalls.rows) {
      currentOverRuns += Number(ball.runs) || 0;

      if (
        ball.extra_type !== "wide" &&
        ball.extra_type !== "no-ball"
      ) {
        remaining--;
      }

      if (remaining === 0) break;
    }
  }

  console.log("Latest ball sequence loaded:", ballSequence);
  console.log("Latest match score loaded from database!");
  console.log("Database initialized successfully!");
}

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

initializeDatabase()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Krikbuzz server running on port ${PORT}`);

      startSimulator();
    });
  })
  .catch(error => {
    console.error("Startup failed:", error);
    process.exit(1);
  });