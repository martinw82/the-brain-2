#!/usr/bin/env python3
"""Python agent runtime for the Brain (Spine).

A zero-dependency worker that speaks the Spine worker REST contract:
  register -> poll -> execute -> result, plus heartbeat.

Scope (A2): worker-capability jobs only (shell.execute, web.scrape, ...).
Agentic/LLM steps are handled server-side by /api/agent-execute, not here.

Config resolution order: CLI args > env vars > config JSON.

Env / config keys:
  BRAIN_URL / spine_url        base URL of the Spine API (default http://127.0.0.1:3100)
  JWT_SECRET                   shared secret, used to mint the registration JWT
  AUTH_TOKEN                   pre-minted user JWT (overrides JWT_SECRET minting)
  USER_ID / user_id            user to register as (required for minting)
  WORKER_ID / worker_id        default "brain-python-runtime"
  POLL_INTERVAL                seconds between polls (default 3)
  HEARTBEAT_INTERVAL           seconds between heartbeats (default 20)

Usage:
  python3 agent_runtime.py [--config config.json] [--once]
"""

import argparse
import base64
import hashlib
import hmac
import json
import os
import signal
import socket
import sys
import threading
import time
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from executors import get_executor, supported_job_types  # noqa: E402

VERSION = "0.1.0"
_running = True


def _log(msg):
    print(f"[agent-runtime {time.strftime('%H:%M:%S')}] {msg}", flush=True)


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def mint_jwt(secret: str, user_id: str, ttl_seconds: int = 30 * 24 * 3600) -> str:
    """Mint an HS256 JWT (stdlib only) for worker registration."""
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {"userId": user_id, "iat": now, "exp": now + ttl_seconds}
    segments = [
        _b64url(json.dumps(header, separators=(",", ":")).encode()),
        _b64url(json.dumps(payload, separators=(",", ":")).encode()),
    ]
    signing_input = ".".join(segments).encode()
    sig = hmac.new(secret.encode(), signing_input, hashlib.sha256).digest()
    segments.append(_b64url(sig))
    return ".".join(segments)


def http_json(method, url, token=None, body=None, timeout=30):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read().decode() or "{}"
            return r.status, json.loads(raw)
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except ValueError:
            return e.code, {"error": raw}


class AgentRuntime:
    def __init__(self, config):
        self.base = config["spine_url"].rstrip("/")
        self.worker_id = config["worker_id"]
        self.user_id = config.get("user_id")
        self.auth_token = config.get("auth_token")
        self.jwt_secret = config.get("jwt_secret")
        self.poll_interval = float(config.get("poll_interval", 3))
        self.heartbeat_interval = float(config.get("heartbeat_interval", 20))
        self.worker_token = None
        self.capabilities = {jt: True for jt in supported_job_types()}
        self._last_heartbeat = 0.0

    def _registration_token(self):
        if self.auth_token:
            return self.auth_token
        if self.jwt_secret and self.user_id:
            return mint_jwt(self.jwt_secret, self.user_id)
        raise RuntimeError(
            "No auth: set AUTH_TOKEN, or JWT_SECRET + USER_ID to mint one"
        )

    def register(self):
        status, data = http_json(
            "POST",
            f"{self.base}/api/worker?action=register",
            token=self._registration_token(),
            body={
                "worker_id": self.worker_id,
                "capabilities": self.capabilities,
                "worker_type": "smart",
                "platform": f"python/{sys.version_info.major}.{sys.version_info.minor}",
                "hostname": socket.gethostname(),
                "supported_protocols": ["polling"],
                "metadata": {"runtime": "agent-runtime", "version": VERSION},
            },
        )
        if status != 200 or not data.get("token"):
            raise RuntimeError(f"registration failed ({status}): {data}")
        self.worker_token = data["token"]
        _log(
            f"registered as {data.get('worker_id', self.worker_id)} "
            f"caps={list(self.capabilities)}"
        )
        return data

    def heartbeat(self, force=False):
        now = time.time()
        if not force and now - self._last_heartbeat < self.heartbeat_interval:
            return
        self._last_heartbeat = now
        try:
            http_json(
                "POST",
                f"{self.base}/api/worker?action=heartbeat",
                token=self.worker_token,
                body={"status": "online"},
                timeout=15,
            )
        except Exception as e:  # noqa: BLE001 - heartbeat must never crash the loop
            _log(f"heartbeat error: {e}")

    def poll(self):
        status, data = http_json(
            "GET", f"{self.base}/api/worker?action=poll", token=self.worker_token
        )
        if status != 200:
            raise RuntimeError(f"poll failed ({status}): {data}")
        return data.get("jobs", [])

    def report(self, job_id, ok, result=None, error=None, logs=None):
        status, data = http_json(
            "POST",
            f"{self.base}/api/worker?action=result",
            token=self.worker_token,
            body={
                "job_id": job_id,
                "status": "success" if ok else "failed",
                "result": result,
                "error": error,
                "logs": logs or [],
            },
        )
        if status != 200:
            _log(f"result report failed ({status}): {data}")
        return status, data

    def handle_job(self, job):
        job_id = job.get("job_id")
        job_type = job.get("job_type")
        _log(f"job {job_id} ({job_type})")
        logs = [{"level": "info", "message": f"executing {job_type}"}]
        executor = get_executor(job_type)
        if executor is None:
            msg = f"no executor for job_type '{job_type}'"
            _log(msg)
            self.report(job_id, False, error=msg)
            return
        try:
            result = executor.execute(job)
            self.report(job_id, True, result=result, logs=logs)
            _log(f"job {job_id} done: {result.get('summary', 'ok')}")
        except Exception as e:  # noqa: BLE001
            _log(f"job {job_id} failed: {e}")
            logs.append({"level": "error", "message": str(e)})
            self.report(job_id, False, error=str(e), logs=logs)

    def run_once(self):
        self.heartbeat()
        jobs = self.poll()
        for job in jobs:
            self.handle_job(job)
        return len(jobs)

    def run_forever(self):
        while _running:
            try:
                if not self.worker_token:
                    self.register()
                processed = self.run_once()
                if processed == 0:
                    time.sleep(self.poll_interval)
            except Exception as e:  # noqa: BLE001
                _log(f"loop error: {e}; re-registering in 5s")
                self.worker_token = None
                time.sleep(5)
        _log("stopped")


def load_config(args):
    cfg = {}
    if args.config and os.path.exists(args.config):
        with open(args.config) as fh:
            cfg.update(json.load(fh))
    env_map = {
        "spine_url": os.environ.get("BRAIN_URL"),
        "worker_id": os.environ.get("WORKER_ID"),
        "user_id": os.environ.get("USER_ID"),
        "auth_token": os.environ.get("AUTH_TOKEN"),
        "jwt_secret": os.environ.get("JWT_SECRET"),
        "poll_interval": os.environ.get("POLL_INTERVAL"),
        "heartbeat_interval": os.environ.get("HEARTBEAT_INTERVAL"),
    }
    for key, value in env_map.items():
        if value:
            cfg[key] = value
    cfg.setdefault("spine_url", "http://127.0.0.1:3100")
    cfg.setdefault("worker_id", "brain-python-runtime")
    return cfg


def _handle_signal(signum, _frame):
    global _running
    _log(f"signal {signum}, shutting down")
    _running = False


def main():
    parser = argparse.ArgumentParser(description="Brain Python agent runtime")
    parser.add_argument("--config", help="path to config JSON")
    parser.add_argument("--once", action="store_true", help="poll once and exit")
    args = parser.parse_args()

    config = load_config(args)
    signal.signal(signal.SIGTERM, _handle_signal)
    signal.signal(signal.SIGINT, _handle_signal)

    runtime = AgentRuntime(config)
    runtime.register()
    if args.once:
        n = runtime.run_once()
        _log(f"processed {n} job(s)")
        return
    runtime.run_forever()


if __name__ == "__main__":
    main()
