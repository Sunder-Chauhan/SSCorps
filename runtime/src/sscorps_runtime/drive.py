"""One-shot driver for tests and the pilot: runs a single worker/verifier action and prints JSON.

    python -m sscorps_runtime.drive worker work|review|settle [--crash-after N] [--fabricate]
    python -m sscorps_runtime.drive verifier

Workers and verifiers take only SSCORPS_WORKLOAD_CREDENTIAL (one employee, one role).
    python -m sscorps_runtime.drive gateway <port>      (serves until killed)
"""

from __future__ import annotations

import json
import os
import sys
import threading
from pathlib import Path

from .cli import refuse_trusted_settings
from .gateway import Gateway, GatewayConfig, serve
from .verifier import Verifier, VerifierConfig
from .worker import CrashForTest, Worker, WorkerConfig


def main(argv: list[str]) -> int:
    if os.environ.get("SSCORPS_ENV") not in ("development", "test"):
        print(json.dumps({"error": "local only"}))
        return 2
    env = os.environ
    role = argv[0]
    if len(argv) > 1 and argv[1] == "env-names":  # test: prove which settings a child process received (VER-P6R-002)
        print(json.dumps({"names": sorted(k for k in env if k.startswith("SSCORPS_"))}))
        return 0
    if role in ("worker", "verifier"):
        refuse_trusted_settings(env)
    if role == "gateway":
        cfg = GatewayConfig(env["SSCORPS_TOKEN_KEY"], env["SSCORPS_TENANT_ID"], Path(env.get("SSCORPS_SANDBOX_DIR", ".sscorps/sandbox")),
                            env.get("SSCORPS_CONNECTOR_FAULT", ""))
        serve(Gateway(cfg), int(argv[1]))
        print(json.dumps({"listening": int(argv[1])}), flush=True)
        threading.Event().wait()
        return 0
    control = env.get("SSCORPS_CONTROL_URL", "http://127.0.0.1:8787")
    if role == "verifier":
        v = Verifier(VerifierConfig(env["SSCORPS_WORKLOAD_CREDENTIAL"], control))
        print(json.dumps({"task": v.run_once()}))
        return 0
    crash = int(argv[argv.index("--crash-after") + 1]) if "--crash-after" in argv else -1
    w = Worker(WorkerConfig(env["SSCORPS_WORKLOAD_CREDENTIAL"], control, env.get("SSCORPS_GATEWAY_URL", "http://127.0.0.1:8788"),
                            crash, "--fabricate" in argv))
    try:
        action = argv[1]
        if action == "settle":
            w.settle()
            result = None
        else:
            result = w.run_once() if action == "work" else w.review_once()
    except CrashForTest as e:
        print(json.dumps({"crashed": str(e)}))
        return 3
    print(json.dumps({"task": result}))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
