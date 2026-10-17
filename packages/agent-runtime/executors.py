"""Executors for the Python agent runtime.

Each executor takes a job dict (as returned by the worker poll API) and returns
a result dict shaped for the Spine result API:

    {
      "summary": str,
      "files": [{"path": str, "content": str, "content_type": str}],
      "execution_stats": {"provider", "cost_usd", "tokens_used", "duration_ms"},
      "output": str,
    }

Raise an exception to signal job failure.
"""

import subprocess
import time
import urllib.request


def _stats(job_type, started, provider="python-runtime"):
    return {
        "provider": provider,
        "cost_usd": 0,
        "tokens_used": {"input": 0, "output": 0},
        "duration_ms": int((time.time() - started) * 1000),
        "job_type": job_type,
    }


class ShellExecutor:
    """Runs a shell command. Payload keys: command|script, cwd, timeout, output_path."""

    job_types = ["shell.execute"]

    def execute(self, job):
        started = time.time()
        payload = job.get("payload") or {}
        command = payload.get("command") or payload.get("script")
        if not command:
            raise ValueError("shell.execute requires payload.command")
        cwd = payload.get("cwd")
        timeout = int(payload.get("timeout") or 300)
        proc = subprocess.run(
            command,
            shell=True,
            cwd=cwd,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        stdout = proc.stdout or ""
        stderr = proc.stderr or ""
        if proc.returncode != 0:
            raise RuntimeError(
                f"command exited {proc.returncode}: {stderr.strip()[:500]}"
            )
        files = []
        output_path = payload.get("output_path")
        if output_path:
            files.append(
                {
                    "path": output_path,
                    "content": stdout,
                    "content_type": "text/plain",
                }
            )
        return {
            "summary": f"ran shell command ({len(stdout)} bytes stdout)",
            "files": files,
            "output": stdout,
            "stderr": stderr,
            "execution_stats": _stats("shell.execute", started),
        }


class WebScrapeExecutor:
    """Fetches a URL. Payload keys: url, output_path, content_type."""

    job_types = ["web.scrape"]

    def execute(self, job):
        started = time.time()
        payload = job.get("payload") or {}
        url = payload.get("url")
        if not url:
            raise ValueError("web.scrape requires payload.url")
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (BrainAgentRuntime)",
                "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
            },
        )
        with urllib.request.urlopen(req, timeout=int(payload.get("timeout") or 60)) as r:
            body = r.read().decode("utf-8", errors="replace")
            content_type = r.headers.get("Content-Type", "text/html")
        output_path = payload.get("output_path")
        if not output_path:
            slug = "".join(c if c.isalnum() else "-" for c in url)[-60:].strip("-")
            output_path = f"scrape-{slug}.txt"
        return {
            "summary": f"fetched {url} ({len(body)} bytes)",
            "files": [
                {
                    "path": output_path,
                    "content": body,
                    "content_type": payload.get("output_content_type", "text/plain"),
                }
            ],
            "execution_stats": _stats("web.scrape", started),
        }


EXECUTORS = {}
for _executor in (ShellExecutor(), WebScrapeExecutor()):
    for _jt in _executor.job_types:
        EXECUTORS[_jt] = _executor


def get_executor(job_type):
    return EXECUTORS.get(job_type)


def supported_job_types():
    return sorted(EXECUTORS.keys())
