
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

const MATCH_ID = "demo";

function App() {
  const [serverStatus, setServerStatus] = useState("Checking...");
  const [match, setMatch] = useState(null);
  const [ballFeed, setBallFeed] = useState([]);
  const lastSeqRef = useRef(0);

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user"));
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(
    () => localStorage.getItem("token") || ""
  );

  const [authMode, setAuthMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [chatMessage, setChatMessage] = useState("");

  const [prediction, setPrediction] = useState("0-5");
  const [predictionMessage, setPredictionMessage] = useState("");
  const [myPredictions, setMyPredictions] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [askLoading, setAskLoading] = useState(false);

  const [adminMessage, setAdminMessage] = useState("");
  const [adminVerified, setAdminVerified] = useState(false);

  const [adminRuns, setAdminRuns] = useState("0");
  const [adminWicket, setAdminWicket] = useState("0");
  const [adminBatsman, setAdminBatsman] = useState("");
  const [adminCommentary, setAdminCommentary] = useState("");
  const [adminExtra, setAdminExtra] = useState("");
  const [adminBallMessage, setAdminBallMessage] = useState("");

  // LIVE MATCH AND SOCKET CONNECTION
  useEffect(() => {
    let socket;
    let isActive = true;

    const fetchMatch = async () => {
      try {
        const response = await fetch(`${API}/api/matches`);
        const data = await response.json();

        if (isActive && response.ok && data.length > 0) {
          setMatch(data[0]);
        }
      } catch (error) {
        console.log("Match fetch error:", error);
      }
    };

    const fetchBalls = async () => {
      try {
        const response = await fetch(
          `${API}/api/matches/${MATCH_ID}/balls`
        );

        const data = await response.json();

        if (isActive && response.ok && Array.isArray(data)) {
          setBallFeed(data.slice(-100));

          if (data.length > 0) {
            lastSeqRef.current = Math.max(
              lastSeqRef.current,
              Number(data[data.length - 1].seq)
            );
          }
        }
      } catch (error) {
        console.log("Ball fetch error:", error);
      }
    };

    const startLiveConnection = async () => {
      try {
        const healthResponse = await fetch(`${API}/api/health`);
        const healthData = await healthResponse.json();

        if (isActive) {
          setServerStatus(healthData.status);
        }

        await Promise.all([fetchMatch(), fetchBalls()]);

        if (!isActive) return;

        socket = io(API, {
          query: {
            matchId: MATCH_ID,
            since: lastSeqRef.current
          }
        });

        // Browser Console se socket control karne ke liye
        window.krikbuzzSocket = socket;

        socket.io.on("reconnect_attempt", () => {
          socket.io.opts.query = {
            matchId: MATCH_ID,
            since: lastSeqRef.current
          };
        });

        socket.on("connect", () => {
          console.log("Connected to Krikbuzz Live!", socket.id);
        });

        socket.on("connect_error", (error) => {
          console.log("Socket connection error:", error.message);
        });

        socket.on("newBall", (newBall) => {
          setBallFeed((prev) => {
            if (prev.some((ball) => Number(ball.seq) === Number(newBall.seq))) {
              return prev;
            }

            return [...prev, newBall]
              .sort((a, b) => Number(a.seq) - Number(b.seq))
              .slice(-100);
          });

          lastSeqRef.current = Math.max(
            lastSeqRef.current,
            Number(newBall.seq)
          );

          fetchMatch();
        });

        socket.on("missedBalls", (missedBalls) => {
          setBallFeed((prev) => {
            const combined = [...prev, ...missedBalls];

            const unique = Array.from(
              new Map(
                combined.map((ball) => [Number(ball.seq), ball])
              ).values()
            );

            return unique
              .sort((a, b) => Number(a.seq) - Number(b.seq))
              .slice(-100);
          });

          if (missedBalls.length > 0) {
            lastSeqRef.current = Math.max(
              lastSeqRef.current,
              ...missedBalls.map((ball) => Number(ball.seq))
            );
          }
        });

        socket.on("newChatMessage", (message) => {
          setChatMessages((prev) => {
            if (prev.some((chat) => chat.id === message.id)) {
              return prev;
            }

            return [...prev, message];
          });
        });

        socket.on("commentaryUpdate", (data) => {
          setBallFeed((prev) =>
            prev.map((ball) =>
              Number(ball.seq) === Number(data.seq)
                ? { ...ball, commentary: data.commentary }
                : ball
            )
          );
        });

      } catch (error) {
        if (isActive) {
          setServerStatus("offline");
        }

        console.log("Live connection setup error:", error);
      }
    };

    startLiveConnection();

    const interval = setInterval(fetchMatch, 3000);

    return () => {
      isActive = false;
      clearInterval(interval);

      if (socket) {
        socket.disconnect();
      }

      if (window.krikbuzzSocket === socket) {
        delete window.krikbuzzSocket;
      }
    };
  }, []);

  // LOAD USER DATA AFTER LOGIN
  useEffect(() => {
    if (!token) {
      setChatMessages([]);
      setMyPredictions([]);
      setAdminVerified(false);
      return;
    }

    const loadUserData = async () => {
      try {
        const headers = {
          Authorization: `Bearer ${token}`
        };

        const [chatRes, predictionRes] = await Promise.all([
          fetch(`${API}/api/chat/${MATCH_ID}`),
          fetch(`${API}/api/predictions/${MATCH_ID}`, { headers })
        ]);

        if (chatRes.ok) {
          const chats = await chatRes.json();
          setChatMessages(chats);
        }

        if (predictionRes.ok) {
          const predictions = await predictionRes.json();
          setMyPredictions(predictions);
        }
      } catch (error) {
        console.log("User data error:", error);
      }
    };

    loadUserData();
  }, [token]);

  // LOAD LEADERBOARD
  const loadLeaderboard = async () => {
    try {
      const response = await fetch(
        `${API}/api/leaderboard/${MATCH_ID}`
      );

      const data = await response.json();

      if (response.ok) {
        setLeaderboard(data);
      }
    } catch (error) {
      console.log("Leaderboard error:", error);
    }
  };

  useEffect(() => {
    loadLeaderboard();

    const interval = setInterval(loadLeaderboard, 10000);

    return () => clearInterval(interval);
  }, []);

  // LOGIN AND SIGNUP
  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthMessage("Please wait...");

    const endpoint =
      authMode === "login"
        ? "/api/auth/login"
        : "/api/auth/signup";

    const body =
      authMode === "login"
        ? { email, password }
        : { name, email, password };

    try {
      const response = await fetch(`${API}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      const data = await response.json();

      if (!response.ok) {
        setAuthMessage(data.message || "Authentication failed");
        return;
      }

      if (authMode === "signup") {
        setAuthMessage("Signup successful! Please login.");
        setAuthMode("login");
        setPassword("");
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      setToken(data.token);
      setUser(data.user);
      setAuthMessage("Login successful!");
      setPassword("");
      setAdminVerified(false);
    } catch (error) {
      setAuthMessage("Server connection failed");
    }
  };

  // LOGOUT
  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    setToken("");
    setUser(null);
    setAuthMessage("Logged out successfully");
    setAdminVerified(false);
    setAdminMessage("");
  };

  // LIVE CHAT
  const sendChatMessage = async (e) => {
    e.preventDefault();

    if (!chatInput.trim() || !token) return;

    setChatMessage("Sending...");

    try {
      const response = await fetch(
        `${API}/api/chat/${MATCH_ID}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            message: chatInput.trim()
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setChatMessage(data.message || "Message failed");
        return;
      }

      setChatMessages((prev) => {
        if (prev.some((chat) => chat.id === data.chat.id)) {
          return prev;
        }

        return [...prev, {
          ...data.chat,
          name: user?.name
        }];
      });

      setChatInput("");
      setChatMessage("Message sent!");
    } catch (error) {
      setChatMessage("Chat server connection failed");
    }
  };

  // SUBMIT OVER PREDICTION
  const submitPrediction = async (e) => {
    e.preventDefault();

    if (!token) {
      setPredictionMessage("Please login first.");
      return;
    }

    try {
      const response = await fetch(
        `${API}/api/predictions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            matchId: MATCH_ID,
            prediction
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setPredictionMessage(
          data.message || "Prediction failed"
        );
        return;
      }

      setPredictionMessage(
        `Prediction submitted for Over ${data.prediction.over_number}!`
      );

      const predictionRes = await fetch(
        `${API}/api/predictions/${MATCH_ID}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (predictionRes.ok) {
        setMyPredictions(await predictionRes.json());
      }
    } catch (error) {
      setPredictionMessage("Server connection failed");
    }
  };

  // ASK THE MATCH
  const askMatch = async (e) => {
    e.preventDefault();

    if (!question.trim()) return;

    setAskLoading(true);
    setAnswer("");

    try {
      const response = await fetch(
        `${API}/api/ask/${MATCH_ID}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            question: question.trim()
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setAnswer(data.message || "Unable to answer right now");
        return;
      }

      setAnswer(data.answer);
    } catch (error) {
      setAnswer("Server connection failed");
    } finally {
      setAskLoading(false);
    }
  };

  // ADMIN VERIFICATION
  const checkAdmin = async () => {
    if (!token) {
      setAdminMessage("Please login first.");
      return;
    }

    setAdminMessage("Checking admin access...");
    setAdminVerified(false);

    try {
      const response = await fetch(
        `${API}/api/admin/check`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setAdminMessage(
          data.message || "Admin access denied"
        );
        return;
      }

      setAdminVerified(true);
      setAdminMessage(data.message);
    } catch (error) {
      setAdminMessage("Unable to connect to server");
    }
  };

  // ADMIN ADD BALL
  const addAdminBall = async (e) => {
    e.preventDefault();

    if (!adminVerified || !token) {
      setAdminBallMessage("Verify admin access first.");
      return;
    }

    setAdminBallMessage("Adding ball...");

    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/balls`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            runs: Number(adminRuns),
            wickets: Number(adminWicket),
            batsman: adminBatsman,
            commentary: adminCommentary,
            extraType: adminExtra || null
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setAdminBallMessage(
          data.message || "Ball submission failed"
        );
        return;
      }

      setAdminBallMessage("Ball added successfully!");

      setAdminRuns("0");
      setAdminWicket("0");
      setAdminBatsman("");
      setAdminCommentary("");
      setAdminExtra("");

    } catch (error) {
      setAdminBallMessage("Server connection failed");
    }
  };

  return (
    <div className="app">
      <h1>KRIKBUZZ LIVE 🏏</h1>

      <p>
        Server Status:{" "}
        <strong>{serverStatus}</strong>
      </p>

      {/* USER ACCOUNT */}
      <div className="score-card">
        {user && token ? (
          <>
            <h2>Welcome, {user.name}!</h2>
            <p>Role: {user.role}</p>
            <button onClick={handleLogout}>Logout</button>
          </>
        ) : (
          <>
            <h2>
              {authMode === "login" ? "Login" : "Create Account"}
            </h2>

            <form onSubmit={handleAuth}>
              {authMode === "signup" && (
                <input
                  type="text"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              )}

              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <button type="submit">
                {authMode === "login" ? "Login" : "Signup"}
              </button>
            </form>

            <p>{authMessage}</p>

            <button
              onClick={() => {
                setAuthMode(
                  authMode === "login" ? "signup" : "login"
                );
                setAuthMessage("");
              }}
            >
              {authMode === "login"
                ? "Create new account"
                : "Already have an account? Login"}
            </button>
          </>
        )}
      </div>

      {/* LIVE SCOREBOARD */}
      {match && (
        <div className="score-card">
          <h2>
            {match.team1} vs {match.team2}
          </h2>

          <h1>
            {match.runs}/{match.wickets}
          </h1>

          <p>Overs: {match.overs}</p>
          <p>Run Rate: {match.runRate}</p>
          <p>Status: {match.status}</p>
        </div>
      )}

      {/* LIVE BALL COMMENTARY */}
      <div className="score-card">
        <h2>Live Ball Commentary 🏏</h2>

        {ballFeed.length === 0 && <p>Waiting for balls...</p>}

        {[...ballFeed].reverse().map((ball) => (
          <div key={ball.seq}>
            <p>
              <strong>
                Ball {ball.seq} —{" "}
                {ball.wickets > 0
                  ? "WICKET"
                  : `${ball.runs} Runs`}
              </strong>
            </p>

            <p>{ball.batsman}</p>
            <p>{ball.commentary}</p>
            <hr />
          </div>
        ))}
      </div>

      {/* OVER PREDICTION */}
      <div className="score-card">
        <h2>Over Prediction 🎯</h2>
        <p>Predict the total runs in the upcoming over.</p>

        <form onSubmit={submitPrediction}>
          <select
            value={prediction}
            onChange={(e) => setPrediction(e.target.value)}
          >
            <option value="0-5">0–5 Runs</option>
            <option value="6-10">6–10 Runs</option>
            <option value="11+">11+ Runs</option>
          </select>

          <button type="submit">
            Submit Prediction
          </button>
        </form>

        <p>{predictionMessage}</p>

        <h3>My Predictions</h3>

        {myPredictions.length === 0 ? (
          <p>No predictions submitted yet.</p>
        ) : (
          myPredictions.map((item, index) => (
            <p key={index}>
              Over {item.over_number}: {item.prediction}
              {" — "}
              {item.points} points
            </p>
          ))
        )}
      </div>

      {/* LEADERBOARD */}
      <div className="score-card">
        <h2>Prediction Leaderboard 🏆</h2>

        <button onClick={loadLeaderboard}>
          Refresh Leaderboard
        </button>

        {leaderboard.length === 0 ? (
          <p>No leaderboard data yet.</p>
        ) : (
          leaderboard.map((item, index) => (
            <p key={item.user_id}>
              <strong>#{index + 1}</strong>{" "}
              {item.name} — {item.total_points} points
            </p>
          ))
        )}
      </div>

      {/* ASK THE MATCH */}
      <div className="score-card">
        <h2>Ask the Match 🤖</h2>

        <form onSubmit={askMatch}>
          <input
            type="text"
            placeholder="Ask something about this match..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />

          <button type="submit" disabled={askLoading}>
            {askLoading ? "Thinking..." : "Ask"}
          </button>
        </form>

        {answer && (
          <p>
            <strong>Answer:</strong> {answer}
          </p>
        )}
      </div>

      {/* LIVE CHAT */}
      <div className="score-card">
        <h2>Live Chat 💬</h2>

        <div>
          {chatMessages.map((chat) => (
            <p key={chat.id}>
              <strong>{chat.name || "User"}:</strong>{" "}
              {chat.message}
            </p>
          ))}
        </div>

        {user && token ? (
          <form onSubmit={sendChatMessage}>
            <input
              type="text"
              placeholder="Write a message..."
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
            />

            <button type="submit">Send</button>
          </form>
        ) : (
          <p>Please login to join the chat.</p>
        )}

        <p>{chatMessage}</p>
      </div>

      {/* ADMIN CONTROL PANEL */}
      <div className="score-card">
        <h2>Admin Control Panel ⚙️</h2>

        {user && token ? (
          <>
            <p>Logged in as: {user.name}</p>
            <p>Account role: {user.role}</p>

            <button onClick={checkAdmin}>
              Verify Admin Access
            </button>

            <p>{adminMessage}</p>

            {adminVerified && (
              <div>
                <h3>Admin Dashboard</h3>
                <p>Admin authentication successful.</p>
                <p>Match: {MATCH_ID}</p>

                <hr />

                <h3>Manual Ball Control 🏏</h3>

                <form onSubmit={addAdminBall}>
                  <label>Runs</label>
                  <select
                    value={adminRuns}
                    onChange={(e) => setAdminRuns(e.target.value)}
                  >
                    <option value="0">0 Runs</option>
                    <option value="1">1 Run</option>
                    <option value="2">2 Runs</option>
                    <option value="3">3 Runs</option>
                    <option value="4">4 Runs</option>
                    <option value="6">6 Runs</option>
                  </select>

                  <label>Wicket</label>
                  <select
                    value={adminWicket}
                    onChange={(e) => setAdminWicket(e.target.value)}
                  >
                    <option value="0">No Wicket</option>
                    <option value="1">Wicket</option>
                  </select>

                  <label>Batsman</label>
                  <input
                    type="text"
                    placeholder="Batsman name"
                    value={adminBatsman}
                    onChange={(e) => setAdminBatsman(e.target.value)}
                    required
                  />

                  <label>Commentary</label>
                  <input
                    type="text"
                    placeholder="Enter commentary"
                    value={adminCommentary}
                    onChange={(e) => setAdminCommentary(e.target.value)}
                    required
                  />

                  <label>Extra Type</label>
                  <select
                    value={adminExtra}
                    onChange={(e) => setAdminExtra(e.target.value)}
                  >
                    <option value="">No Extra</option>
                    <option value="wide">Wide</option>
                    <option value="no-ball">No Ball</option>
                  </select>

                  <button type="submit">
                    Add Ball to Live Match
                  </button>
                </form>

                <p>{adminBallMessage}</p>
              </div>
            )}
          </>
        ) : (
          <p>Please login to access admin controls.</p>
        )}
      </div>
    </div>
  );
}

export default App;
