"""
SysMon Monitoring Agent
Collects system metrics using psutil and sends to SysMon backend.
Runs on each monitored machine.

Usage:
  pip install psutil requests
  python agent.py --server http://localhost:5000 --key YOUR_AGENT_KEY --name "My Server"
"""

import os
import sys
import time
import uuid
import socket
import platform
import argparse
import logging
import json
import threading
from datetime import datetime

import psutil
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

logging.basicConfig(
    level=logging.INFO,
    format='[%(asctime)s] %(levelname)s: %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S',
)
logger = logging.getLogger('sysmon-agent')

# ─── Configuration ─────────────────────────────────────────────────────────────

def parse_args():
    parser = argparse.ArgumentParser(description='SysMon Monitoring Agent')
    parser.add_argument('--server', default=os.getenv('SYSMON_SERVER', 'http://localhost:5000'),
                        help='Backend server URL')
    parser.add_argument('--key', default=os.getenv('SYSMON_AGENT_KEY', 'change-this-to-a-strong-random-key'),
                        help='Agent API key')
    parser.add_argument('--name', default=os.getenv('SYSMON_MACHINE_NAME', socket.gethostname()),
                        help='Machine display name')
    parser.add_argument('--interval', type=int, default=5,
                        help='Metric collection interval in seconds (default: 5)')
    parser.add_argument('--machine-id', default=None,
                        help='Unique machine ID (auto-generated if not set)')
    return parser.parse_args()


def get_or_create_machine_id(args):
    """Load or generate a persistent machine ID."""
    id_file = os.path.expanduser('~/.sysmon_machine_id')
    
    if args.machine_id:
        return args.machine_id
    
    if os.path.exists(id_file):
        with open(id_file) as f:
            return f.read().strip()
    
    new_id = f"machine-{uuid.uuid4().hex[:12]}"
    with open(id_file, 'w') as f:
        f.write(new_id)
    
    logger.info(f"Generated machine ID: {new_id}")
    return new_id


# ─── HTTP Session with Retry ───────────────────────────────────────────────────

def create_session(api_key: str) -> requests.Session:
    session = requests.Session()
    session.headers.update({
        'X-Agent-Key': api_key,
        'Content-Type': 'application/json',
        'User-Agent': 'SysMon-Agent/1.0',
    })
    
    retry_strategy = Retry(
        total=3,
        backoff_factor=1,
        status_forcelist=[429, 500, 502, 503, 504],
    )
    adapter = HTTPAdapter(max_retries=retry_strategy)
    session.mount('http://', adapter)
    session.mount('https://', adapter)
    return session


# ─── Metric Collection ─────────────────────────────────────────────────────────

_last_net_io = None
_last_net_time = None

def collect_metrics() -> dict:
    global _last_net_io, _last_net_time
    
    # CPU (non-blocking, uses interval internally)
    cpu_percent = psutil.cpu_percent(interval=None)
    
    # Memory
    mem = psutil.virtual_memory()
    ram_percent = mem.percent
    
    # Disk (root partition)
    try:
        disk = psutil.disk_usage('/')
        disk_percent = disk.percent
    except Exception:
        disk_percent = 0.0
    
    # Network I/O rates
    net_in_bps = 0.0
    net_out_bps = 0.0
    try:
        current_net = psutil.net_io_counters()
        current_time = time.time()
        
        if _last_net_io is not None and _last_net_time is not None:
            elapsed = current_time - _last_net_time
            if elapsed > 0:
                net_in_bps = (current_net.bytes_recv - _last_net_io.bytes_recv) / elapsed
                net_out_bps = (current_net.bytes_sent - _last_net_io.bytes_sent) / elapsed
        
        _last_net_io = current_net
        _last_net_time = current_time
    except Exception:
        pass
    
    # Process count
    process_count = len(psutil.pids())
    
    # Load average (Unix only)
    try:
        load1, load5, load15 = os.getloadavg()
    except (AttributeError, OSError):
        load1 = load5 = load15 = 0.0
    
    # System uptime
    uptime = time.time() - psutil.boot_time()
    
    return {
        'cpu': round(cpu_percent, 1),
        'ram': round(ram_percent, 1),
        'disk': round(disk_percent, 1),
        'netIn': round(max(0, net_in_bps), 2),
        'netOut': round(max(0, net_out_bps), 2),
        'processCount': process_count,
        'loadAvg1': round(load1, 2),
        'loadAvg5': round(load5, 2),
        'loadAvg15': round(load15, 2),
        'uptimeSeconds': int(uptime),
    }


def collect_processes(top_n: int = 20) -> list:
    """Collect top N processes by CPU usage."""
    processes = []
    
    try:
        for proc in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_percent', 'status']):
            try:
                info = proc.info
                processes.append({
                    'pid': info['pid'],
                    'name': info['name'] or 'unknown',
                    'cpu': round(info.get('cpu_percent') or 0, 1),
                    'memory': round(info.get('memory_percent') or 0, 1),
                    'status': info.get('status', 'unknown'),
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                continue
        
        # Sort by CPU descending
        processes.sort(key=lambda x: x['cpu'], reverse=True)
    except Exception as e:
        logger.warning(f"Process collection error: {e}")
    
    return processes[:top_n]


def get_system_info() -> dict:
    """Collect static system information for heartbeat."""
    uname = platform.uname()
    mem = psutil.virtual_memory()
    
    try:
        disk = psutil.disk_usage('/')
        total_disk_gb = round(disk.total / (1024 ** 3), 1)
    except Exception:
        total_disk_gb = 0
    
    return {
        'machineName': socket.gethostname(),
        'hostname': socket.gethostname(),
        'ip': _get_local_ip(),
        'os': uname.system,
        'osVersion': f"{uname.system} {uname.release}",
        'cpuCores': psutil.cpu_count(logical=True),
        'totalRam': round(mem.total / (1024 ** 3), 1),
        'totalDisk': total_disk_gb,
        'agentVersion': '1.0.0',
    }


def _get_local_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return '127.0.0.1'


# ─── Main Agent Loop ───────────────────────────────────────────────────────────

class SysMonAgent:
    def __init__(self, server_url: str, api_key: str, machine_id: str, machine_name: str, interval: int):
        self.server_url = server_url.rstrip('/')
        self.api_key = api_key
        self.machine_id = machine_id
        self.machine_name = machine_name
        self.interval = interval
        self.session = create_session(api_key)
        self.running = False
        self._process_interval = 30  # Send process data every 30 seconds
        self._last_process_send = 0
    
    def send_heartbeat(self):
        info = get_system_info()
        info['machineId'] = self.machine_id
        info['machineName'] = self.machine_name
        
        try:
            resp = self.session.post(f"{self.server_url}/api/agent/heartbeat", json=info, timeout=10)
            resp.raise_for_status()
            logger.info(f"Heartbeat OK — {self.machine_name} ({self.machine_id})")
        except requests.RequestException as e:
            logger.error(f"Heartbeat failed: {e}")
    
    def send_metrics(self, metrics: dict):
        payload = {'machineId': self.machine_id, **metrics}
        try:
            resp = self.session.post(f"{self.server_url}/api/agent/metrics", json=payload, timeout=10)
            resp.raise_for_status()
        except requests.RequestException as e:
            logger.error(f"Metrics send failed: {e}")
    
    def send_processes(self, processes: list):
        payload = {'machineId': self.machine_id, 'processes': processes}
        try:
            resp = self.session.post(f"{self.server_url}/api/agent/processes", json=payload, timeout=10)
            resp.raise_for_status()
        except requests.RequestException as e:
            logger.debug(f"Process send failed: {e}")
    
    def run(self):
        self.running = True
        logger.info(f"SysMon Agent starting — Server: {self.server_url}, Interval: {self.interval}s")
        
        # Initial CPU reading (first call always returns 0.0)
        psutil.cpu_percent(interval=1)
        
        # Send initial heartbeat
        self.send_heartbeat()
        
        heartbeat_interval = 60  # Send heartbeat every 60 seconds
        last_heartbeat = time.time()
        
        while self.running:
            loop_start = time.time()
            
            try:
                # Collect and send metrics
                metrics = collect_metrics()
                self.send_metrics(metrics)
                
                # Log brief summary
                logger.debug(
                    f"CPU: {metrics['cpu']}% | RAM: {metrics['ram']}% | "
                    f"Disk: {metrics['disk']}% | Net↓: {metrics['netIn']/1024:.1f}KB/s"
                )
                
                # Send heartbeat periodically
                if time.time() - last_heartbeat >= heartbeat_interval:
                    self.send_heartbeat()
                    last_heartbeat = time.time()
                
                # Send process data periodically
                if time.time() - self._last_process_send >= self._process_interval:
                    processes = collect_processes()
                    self.send_processes(processes)
                    self._last_process_send = time.time()
                
            except KeyboardInterrupt:
                break
            except Exception as e:
                logger.error(f"Agent loop error: {e}")
            
            # Sleep for remaining interval time
            elapsed = time.time() - loop_start
            sleep_time = max(0, self.interval - elapsed)
            time.sleep(sleep_time)
        
        logger.info("Agent stopped")
    
    def stop(self):
        self.running = False


# ─── Entry Point ───────────────────────────────────────────────────────────────

if __name__ == '__main__':
    args = parse_args()
    machine_id = get_or_create_machine_id(args)
    
    agent = SysMonAgent(
        server_url=args.server,
        api_key=args.key,
        machine_id=machine_id,
        machine_name=args.name,
        interval=args.interval,
    )
    
    try:
        agent.run()
    except KeyboardInterrupt:
        logger.info("Interrupted by user")
        agent.stop()
