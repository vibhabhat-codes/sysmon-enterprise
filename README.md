# 🖥️ SysMon — AI-Powered Enterprise System Monitoring Platform

A full-stack, production-grade SaaS platform for real-time monitoring of multiple machines with AI-powered predictions, anomaly detection, and smart alerting.

---

## 🏗️ Architecture

```
Python Agent (each machine)
        ↓ HTTP (every 5s)
    Backend API (Node.js/Express)
        ↓                ↓
  MongoDB Atlas    ML Service (Python/FastAPI)
        ↑                ↑
    Backend API ──────────
        ↓
  Socket.IO WebSocket
        ↓
  React Dashboard (real-time)
```

---

## 📁 Project Structure

```
sysmon/
├── frontend/           # React + Tailwind dashboard
│   └── src/
│       ├── pages/      # Dashboard, Machines, Analytics, Alerts, Processes, Settings
│       ├── components/ # UI, Charts, Layout
│       ├── services/   # API client, Socket.IO
│       └── store/      # Zustand auth store
│
├── backend/            # Node.js + Express API
│   └── src/
│       ├── models/     # MongoDB Mongoose schemas
│       ├── routes/     # REST API endpoints
│       ├── services/   # Alert engine, ML client, Notifications
│       ├── socket/     # Socket.IO server
│       └── middleware/ # JWT auth, error handling
│
├── ml-service/         # Python FastAPI ML microservice
│   └── ml_service.py   # RandomForest + IsolationForest predictions
│
├── agent/              # Python monitoring agent (deploy per machine)
│   └── agent.py        # psutil-based metric collector
│
└── docs/               # Documentation
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Python 3.9+
- MongoDB Atlas account (or local MongoDB)

---

### 1. Clone & Setup

```bash
git clone https://github.com/yourorg/sysmon.git
cd sysmon
```

---

### 2. Backend Setup

```bash
cd backend
npm install

# Copy and edit environment variables
cp .env.example .env
# Edit .env with your MongoDB URI, JWT secret, etc.

npm run dev
# Backend runs on http://localhost:5000
```

---

### 3. ML Service Setup

```bash
cd ml-service
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

python ml_service.py
# ML service runs on http://localhost:8000
```

---

### 4. Frontend Setup

```bash
cd frontend
npm install

# Copy env
cp .env.example .env
# Edit VITE_API_URL and VITE_SOCKET_URL if needed

npm run dev
# Dashboard runs on http://localhost:3000
```

---

### 5. Agent Setup (on each machine to monitor)

```bash
cd agent
pip install psutil requests

python agent.py \
  --server http://your-backend-url:5000 \
  --key YOUR_AGENT_API_KEY \
  --name "My Server" \
  --interval 5
```

The agent auto-generates a persistent machine ID in `~/.sysmon_machine_id`.

---

## ⚙️ Environment Variables

### Backend `.env`

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port (default: 5000) | No |
| `MONGODB_URI` | MongoDB connection string | **Yes** |
| `JWT_SECRET` | JWT signing key (use long random string) | **Yes** |
| `JWT_EXPIRES_IN` | Token expiry (default: 7d) | No |
| `AGENT_API_KEY` | Shared key for agent authentication | **Yes** |
| `ML_SERVICE_URL` | URL of Python ML service | No |
| `SMTP_HOST` | SMTP server for email alerts | No |
| `SMTP_USER` | SMTP username | No |
| `SMTP_PASS` | SMTP password | No |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token | No |
| `TELEGRAM_CHAT_ID` | Telegram chat ID | No |
| `DISCORD_WEBHOOK_URL` | Discord webhook URL | No |
| `FRONTEND_URL` | Frontend URL for CORS | No |

---

## 🔌 API Reference

### Authentication
```
POST /api/auth/register   { name, email, password }
POST /api/auth/login      { email, password }
GET  /api/auth/me         (Bearer token required)
```

### Machines
```
GET    /api/machines
GET    /api/machines/:id
POST   /api/machines
PATCH  /api/machines/:id
DELETE /api/machines/:id
```

### Metrics
```
GET /api/metrics/latest/:machineId
GET /api/metrics/history/:machineId?range=1h&limit=500
GET /api/metrics/compare
GET /api/metrics/heatmap/:machineId
```

### Agent Ingestion (API Key auth)
```
POST /api/agent/heartbeat    { machineId, machineName, ip, os, ... }
POST /api/agent/metrics      { machineId, cpu, ram, disk, netIn, netOut, ... }
POST /api/agent/processes    { machineId, processes: [...] }
```

### Alerts
```
GET   /api/alerts?severity=high&resolved=false&page=1
GET   /api/alerts/summary
PATCH /api/alerts/:id/resolve
PATCH /api/alerts/resolve-all
```

### Predictions
```
GET /api/predictions/:machineId
GET /api/predictions/:machineId/history
```

---

## 🤖 AI/ML Features

The ML service (`ml-service/ml_service.py`) provides:

| Feature | Model | Description |
|---------|-------|-------------|
| CPU Prediction | RandomForestRegressor | Predicts CPU % for next 5 min |
| RAM Prediction | RandomForestRegressor | Predicts RAM % for next 5 min |
| Anomaly Detection | IsolationForest | Detects unusual system behavior |
| Health Score | Rule-based + ML | 0-100 system health score |
| Crash Probability | Composite model | Probability of failure in 10 min |
| Forecast Points | Trend extrapolation | 5-point forecast curve |

### ML Endpoint

```
POST /predict
{
  "machineId": "machine-abc123",
  "metrics": [
    { "cpu": 45, "ram": 60, "disk": 70, "netIn": 1024, "netOut": 512, "timestamp": "..." },
    ...
  ]
}
```

---

## 📡 WebSocket Events

### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `metric:update` | `{ machineId, metric }` | Live metric data |
| `metric:global` | `{ machineId, cpu, ram, disk }` | Global feed |
| `alert:new` | Alert object | New alert fired |
| `machine:status` | `{ machineId, status }` | Status change |
| `machine:offline` | `{ machineId, machineName }` | Machine went offline |
| `prediction:update` | `{ machineId, prediction }` | New AI prediction |
| `processes:update` | `{ machineId, processes }` | Process list update |

### Client → Server
| Event | Payload | Description |
|-------|---------|-------------|
| `machine:subscribe` | `machineId` | Watch a specific machine |
| `machine:unsubscribe` | `machineId` | Stop watching |

---

## 🛡️ Security

- JWT authentication for all API endpoints
- Shared API key (`X-Agent-Key`) for agent data ingestion
- Password hashing with bcrypt (12 rounds)
- Rate limiting (500 req/15min global, 20 req/15min for auth)
- CORS restricted to frontend URL
- Helmet.js security headers
- MongoDB TTL indexes for automatic data cleanup (90 days metrics, 24h predictions)

---

## 🌐 Deployment

### Frontend → Vercel

```bash
cd frontend
npm run build
# Deploy dist/ to Vercel
# Set VITE_API_URL and VITE_SOCKET_URL in Vercel env vars
```

### Backend → Render / Railway

1. Connect your GitHub repo
2. Set root directory to `backend/`
3. Build command: `npm install`
4. Start command: `node src/server.js`
5. Add all environment variables

### ML Service → Render (Python)

1. Connect repo, set root to `ml-service/`
2. Build: `pip install -r requirements.txt`
3. Start: `uvicorn ml_service:app --host 0.0.0.0 --port 8000`

### Database → MongoDB Atlas

1. Create free cluster at [mongodb.com/atlas](https://mongodb.com/atlas)
2. Create database user
3. Whitelist IPs (or use 0.0.0.0/0 for cloud deployments)
4. Copy connection string to `MONGODB_URI`

### Agent → Each Machine

```bash
# As a service on Linux (systemd):
sudo nano /etc/systemd/system/sysmon-agent.service

[Unit]
Description=SysMon Monitoring Agent
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/opt/sysmon-agent
ExecStart=/usr/bin/python3 /opt/sysmon-agent/agent.py \
  --server https://your-backend.onrender.com \
  --key YOUR_AGENT_KEY \
  --name "Production Server"
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target

sudo systemctl enable sysmon-agent
sudo systemctl start sysmon-agent
```

---

## 🗄️ MongoDB Collections & Indexes

| Collection | TTL | Key Indexes |
|------------|-----|-------------|
| `machines` | Never | `machineId` (unique), `status + lastSeen` |
| `metrics` | 90 days | `machineId + timestamp` |
| `processes` | 24 hours | `machineId + timestamp` |
| `predictions` | 24 hours | `machineId + timestamp` |
| `alerts` | Never | `machineId + resolved + createdAt`, `severity + resolved` |
| `users` | Never | `email` (unique) |

---

## 📊 Dashboard Pages

| Page | Features |
|------|----------|
| Dashboard | Live gauges, multi-machine overview, AI forecast, recent alerts |
| Machines | All machines table, compare CPU/RAM/Disk, status badges |
| Machine Detail | Deep dive: gauges, charts, AI scores, system info, active alerts |
| Analytics | Historical trends, heatmap (hour/day), network I/O |
| Alert Center | Full alert history, filters, bulk resolve, real-time updates |
| Processes | Top processes by CPU/RAM, root cause suggestions |
| Settings | Alert thresholds, notification prefs, agent setup guide |

---

## 🔧 Troubleshooting

**Agent can't connect:**
- Check `AGENT_API_KEY` matches in both `.env` and agent `--key` argument
- Ensure backend URL is reachable from agent machine

**No real-time updates:**
- Check Socket.IO connection in browser console
- Ensure `FRONTEND_URL` in backend `.env` matches your frontend URL

**ML predictions missing:**
- ML service is optional; backend gracefully skips if unreachable
- Start ML service: `python ml_service.py`
- Predictions require ≥20 data points per machine

**MongoDB connection fails:**
- Check IP whitelist in Atlas
- Verify connection string format

---

## 📄 License

MIT
