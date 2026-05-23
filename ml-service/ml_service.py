"""
SysMon ML Service
FastAPI microservice for AI predictions, anomaly detection, and health scoring.
Uses RandomForestRegressor + IsolationForest.
"""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor, IsolationForest
from sklearn.preprocessing import StandardScaler
import joblib
import os
import logging
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="SysMon ML Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Request / Response Models ─────────────────────────────────────────────────

class MetricPoint(BaseModel):
    cpu: float
    ram: float
    disk: float
    netIn: float
    netOut: float
    timestamp: str

class PredictionRequest(BaseModel):
    machineId: str
    metrics: List[MetricPoint]

class ForecastPoint(BaseModel):
    minutesAhead: int
    predictedCpu: float
    predictedRam: float

class PredictionResponse(BaseModel):
    machineId: str
    predictedCpu: float
    predictedRam: float
    confidence: float
    riskScore: float
    healthScore: float
    crashProbability: float
    anomalyScore: float
    isAnomaly: bool
    forecastPoints: List[ForecastPoint]

# ─── ML Models (trained on-demand, cached in memory) ─────────────────────────

model_cache = {}

def get_features(df: pd.DataFrame) -> np.ndarray:
    """Extract time-series features for ML models."""
    features = []
    
    for col in ['cpu', 'ram', 'disk', 'netIn', 'netOut']:
        if col in df.columns:
            series = df[col].fillna(0)
            features.extend([
                series.mean(),
                series.std() if len(series) > 1 else 0,
                series.max(),
                series.min(),
                series.iloc[-1],                          # latest value
                series.iloc[-1] - series.mean(),         # deviation from mean
                series.diff().mean() if len(series) > 1 else 0,  # trend
            ])
    
    return np.array(features).reshape(1, -1)


def compute_health_score(cpu: float, ram: float, disk: float, trend_cpu: float, trend_ram: float) -> float:
    """
    Health Score = 100 - weighted penalty for high usage and rising trends.
    Returns 0-100.
    """
    # Base penalties
    cpu_penalty = max(0, (cpu - 50) / 50) * 35     # up to 35 pts penalty
    ram_penalty = max(0, (ram - 60) / 40) * 30     # up to 30 pts penalty
    disk_penalty = max(0, (disk - 70) / 30) * 15   # up to 15 pts penalty
    
    # Trend penalties (rising usage)
    trend_penalty = max(0, trend_cpu * 5) + max(0, trend_ram * 3)
    
    score = 100 - cpu_penalty - ram_penalty - disk_penalty - min(trend_penalty, 20)
    return max(0, min(100, round(score, 1)))


def compute_crash_probability(cpu: float, ram: float, health_score: float, anomaly_score: float) -> float:
    """
    Estimate probability of system crash/failure in next 10 minutes.
    Returns 0.0-1.0
    """
    prob = 0.0
    
    if cpu > 95: prob += 0.35
    elif cpu > 90: prob += 0.20
    elif cpu > 80: prob += 0.08
    
    if ram > 95: prob += 0.40
    elif ram > 90: prob += 0.25
    elif ram > 85: prob += 0.10
    
    # Health score penalty
    prob += max(0, (80 - health_score) / 80) * 0.25
    
    # Anomaly penalty
    if anomaly_score < -0.5: prob += 0.15
    
    return min(1.0, round(prob, 3))


def train_or_get_model(machineId: str, df: pd.DataFrame):
    """Train or retrieve cached ML models for a machine."""
    cache_key = f"{machineId}_models"
    
    # Simple sliding window model: predict next value from last N values
    # Using RandomForest with lag features
    
    if len(df) < 20:
        return None
    
    # Build lag features for CPU and RAM prediction
    window = min(10, len(df) - 1)
    
    X_cpu, y_cpu = [], []
    X_ram, y_ram = [], []
    
    cpu_vals = df['cpu'].values
    ram_vals = df['ram'].values
    
    for i in range(window, len(cpu_vals)):
        X_cpu.append(cpu_vals[i-window:i])
        y_cpu.append(cpu_vals[i])
        X_ram.append(ram_vals[i-window:i])
        y_ram.append(ram_vals[i])
    
    if len(X_cpu) < 5:
        return None
    
    X_cpu, y_cpu = np.array(X_cpu), np.array(y_cpu)
    X_ram, y_ram = np.array(X_ram), np.array(y_ram)
    
    rf_cpu = RandomForestRegressor(n_estimators=50, random_state=42, n_jobs=-1)
    rf_cpu.fit(X_cpu, y_cpu)
    
    rf_ram = RandomForestRegressor(n_estimators=50, random_state=42, n_jobs=-1)
    rf_ram.fit(X_ram, y_ram)
    
    # IsolationForest for anomaly detection
    iso = IsolationForest(contamination=0.1, random_state=42)
    iso.fit(df[['cpu', 'ram', 'disk']].values)
    
    models = {
        'cpu': rf_cpu,
        'ram': rf_ram,
        'iso': iso,
        'window': window,
        'last_cpu': cpu_vals[-window:],
        'last_ram': ram_vals[-window:],
    }
    
    model_cache[cache_key] = models
    return models


# ─── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "healthy", "service": "sysmon-ml", "timestamp": datetime.now().isoformat()}


@app.post("/predict", response_model=PredictionResponse)
def predict(request: PredictionRequest):
    try:
        if len(request.metrics) < 10:
            raise HTTPException(status_code=400, detail="Need at least 10 data points")
        
        # Build DataFrame
        df = pd.DataFrame([m.dict() for m in request.metrics])
        df['cpu'] = df['cpu'].clip(0, 100)
        df['ram'] = df['ram'].clip(0, 100)
        df['disk'] = df['disk'].clip(0, 100)
        
        # Train/retrieve models
        models = train_or_get_model(request.machineId, df)
        
        latest_cpu = df['cpu'].iloc[-1]
        latest_ram = df['ram'].iloc[-1]
        latest_disk = df['disk'].iloc[-1]
        
        # Trends
        trend_cpu = df['cpu'].diff().tail(5).mean()
        trend_ram = df['ram'].diff().tail(5).mean()
        
        # Predictions
        predicted_cpu = latest_cpu
        predicted_ram = latest_ram
        confidence = 0.5
        
        if models:
            window = models['window']
            last_cpu = models['last_cpu']
            last_ram = models['last_ram']
            
            pred_cpu_arr = models['cpu'].predict(last_cpu.reshape(1, -1))
            pred_ram_arr = models['ram'].predict(last_ram.reshape(1, -1))
            
            predicted_cpu = float(np.clip(pred_cpu_arr[0], 0, 100))
            predicted_ram = float(np.clip(pred_ram_arr[0], 0, 100))
            
            # Confidence based on recent variance
            cpu_std = df['cpu'].tail(10).std()
            confidence = max(0.3, min(0.95, 1.0 - (cpu_std / 50)))
        
        # Anomaly detection
        anomaly_score = 0.0
        is_anomaly = False
        if models and 'iso' in models:
            iso_input = np.array([[latest_cpu, latest_ram, latest_disk]])
            anomaly_score = float(models['iso'].score_samples(iso_input)[0])
            is_anomaly = bool(models['iso'].predict(iso_input)[0] == -1)
        
        # Health & crash probability
        health_score = compute_health_score(latest_cpu, latest_ram, latest_disk, trend_cpu, trend_ram)
        crash_prob = compute_crash_probability(latest_cpu, latest_ram, health_score, anomaly_score)
        
        # Risk score (0-100)
        risk_score = round(crash_prob * 100, 1)
        
        # 5-point forecast (1, 2, 3, 4, 5 minutes ahead)
        forecast_points = []
        sim_cpu = latest_cpu
        sim_ram = latest_ram
        
        for mins in [1, 2, 3, 5, 10]:
            # Simple linear trend projection with decay
            decay = 0.85 ** mins
            proj_cpu = float(np.clip(latest_cpu + trend_cpu * mins * decay, 0, 100))
            proj_ram = float(np.clip(latest_ram + trend_ram * mins * decay, 0, 100))
            
            # Blend with ML prediction
            if models:
                proj_cpu = proj_cpu * 0.4 + predicted_cpu * 0.6
                proj_ram = proj_ram * 0.4 + predicted_ram * 0.6
            
            forecast_points.append(ForecastPoint(
                minutesAhead=mins,
                predictedCpu=round(proj_cpu, 1),
                predictedRam=round(proj_ram, 1),
            ))
        
        return PredictionResponse(
            machineId=request.machineId,
            predictedCpu=round(predicted_cpu, 1),
            predictedRam=round(predicted_ram, 1),
            confidence=round(confidence, 3),
            riskScore=risk_score,
            healthScore=health_score,
            crashProbability=crash_prob,
            anomalyScore=round(anomaly_score, 4),
            isAnomaly=is_anomaly,
            forecastPoints=forecast_points,
        )
    
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Prediction failed for {request.machineId}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/detect-seasonal")
def detect_seasonal(request: PredictionRequest):
    """Detect hourly usage patterns (seasonal/daily cycles)."""
    if len(request.metrics) < 100:
        return {"patterns": [], "message": "Not enough data for seasonal analysis"}
    
    df = pd.DataFrame([m.dict() for m in request.metrics])
    df['timestamp'] = pd.to_datetime(df['timestamp'])
    df['hour'] = df['timestamp'].dt.hour
    
    hourly_cpu = df.groupby('hour')['cpu'].mean().to_dict()
    hourly_ram = df.groupby('hour')['ram'].mean().to_dict()
    
    # Find peak hours
    peak_cpu_hour = max(hourly_cpu, key=hourly_cpu.get)
    peak_ram_hour = max(hourly_ram, key=hourly_ram.get)
    
    patterns = []
    if hourly_cpu.get(peak_cpu_hour, 0) > 70:
        patterns.append({
            "type": "cpu_spike",
            "hour": peak_cpu_hour,
            "avgValue": round(hourly_cpu[peak_cpu_hour], 1),
            "message": f"CPU typically spikes around {peak_cpu_hour}:00 ({round(hourly_cpu[peak_cpu_hour], 1)}%)"
        })
    
    return {
        "patterns": patterns,
        "hourlyCpu": {str(k): round(v, 1) for k, v in hourly_cpu.items()},
        "hourlyRam": {str(k): round(v, 1) for k, v in hourly_ram.items()},
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("ml_service:app", host="0.0.0.0", port=8000, reload=True)
