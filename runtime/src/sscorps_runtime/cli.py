"""Entry points for the three process roles. Each role runs with its own workload identity and DB role.

Configuration comes from the environment (.env in local development). Local credentials are stubs
for OQ-ARC-01 (identity) and OQ-ARC-05 (vault); they refuse to run outside development/test.
"""

from __future__ import annotations

import os
import sys
import threading
import time
from pathlib import Path
from typing import Any

from .gateway import Gateway, GatewayConfig, serve
from .verifier import Verifier, VerifierConfig
from .worker import Worker, WorkerConfig


def _env(name: str) -> str:
    value = os.environ.get(name, "")
    if not value:
        raise SystemExit(f"{name} is not set")
    return value


def _require_local() -> None:
    # Runtime processes hold no human identity and get secrets only from the sscorps supervisor (D7/D8),
    # so they run in production too; an unknown environment still fails closed.
    if os.environ.get("SSCORPS_ENV") not in ("development", "test", "production"):
        raise SystemExit("SSCORPS_ENV must be development, test or production")


# Settings only trusted zones (control plane, gateway, operator) may hold. An AI worker or verifier that
# can see one could mint credentials or tokens, or connect as the database owner (VER-P6R2-002).
TRUSTED_ONLY = ("SSCORPS_DATABASE_URL", "SSCORPS_CONTROL_DATABASE_URL", "SSCORPS_GATEWAY_DATABASE_URL", "SSCORPS_AUDIT_DATABASE_URL",
                "SSCORPS_WORKLOAD_KEY", "SSCORPS_TOKEN_KEY", "SSCORPS_SESSION_KEY")


def watch_supervisor(env: dict[str, str] | os._Environ[str] = os.environ) -> None:
    """Exit when the sscorps supervisor dies, even if it was killed without cleaning up (PILOT-002).

    On Windows a killed `uv` leaves its Python child running with no parent for `taskkill /T` to
    follow, so each process watches the supervisor itself. Windows: a handle opened now keeps naming
    that process, so a reused PID cannot fool the watch. Elsewhere: poll the PID.
    """
    pid = int(env.get("SSCORPS_SUPERVISOR_PID") or 0)
    if pid <= 0:
        return
    if os.name == "nt":
        import ctypes

        kernel32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
        handle = kernel32.OpenProcess(0x00100000, False, pid)  # SYNCHRONIZE
        if not handle:
            os._exit(3)  # the supervisor is already gone

        def wait() -> None:
            kernel32.WaitForSingleObject(handle, 0xFFFFFFFF)
            os._exit(3)
    else:

        def wait() -> None:
            while True:
                try:
                    os.kill(pid, 0)
                except ProcessLookupError:
                    os._exit(3)
                time.sleep(2)

    threading.Thread(target=wait, name="supervisor-watch", daemon=True).start()


def refuse_trusted_settings(env: dict[str, str] | os._Environ[str]) -> None:
    present = sorted(k for k in TRUSTED_ONLY if env.get(k))
    if present:
        raise SystemExit(f"refusing to start an AI workload with trusted settings in its environment: {', '.join(present)}; "
                         "start it through 'sscorps start', which passes each process only its own settings")


def _loop(step, label: str, interval: float = 1.0) -> int:
    while True:
        try:
            if not step():
                time.sleep(interval)
        except KeyboardInterrupt:
            return 0
        except Exception as e:  # noqa: BLE001 - keep the loop alive; the engine owns retries
            print(f"{label}: {type(e).__name__}: {e}", file=sys.stderr)
            time.sleep(interval)


def worker_main() -> int:
    watch_supervisor()
    _require_local()
    refuse_trusted_settings(os.environ)
    w = Worker(WorkerConfig(_env("SSCORPS_WORKLOAD_CREDENTIAL"), os.environ.get("SSCORPS_CONTROL_URL", "http://127.0.0.1:8787"),
                            os.environ.get("SSCORPS_GATEWAY_URL", "http://127.0.0.1:8788")))
    employee = w.employee_id

    def step() -> bool:
        did = w.run_once() or w.review_once()
        w.settle()
        return bool(did)

    return _loop(step, f"worker[{employee}]")


def _provider() -> Any:
    """The mock unless SSCORPS_MODEL_PROVIDER=anthropic and the secret store supplied a key (D6)."""
    choice = os.environ.get("SSCORPS_MODEL_PROVIDER", "mock")
    if choice == "mock":
        return None
    if choice != "anthropic":
        raise SystemExit(f"unknown SSCORPS_MODEL_PROVIDER {choice!r}")
    from .anthropic_provider import AnthropicProvider
    return AnthropicProvider(_env("ANTHROPIC_API_KEY"), os.environ.get("SSCORPS_MODEL_ID", "claude-sonnet-5-5"))


def gateway_main() -> int:
    watch_supervisor()
    _require_local()
    gw = Gateway(GatewayConfig(_env("SSCORPS_TOKEN_KEY"), _env("SSCORPS_TENANT_ID"),
                               Path(os.environ.get("SSCORPS_SANDBOX_DIR", ".sscorps/sandbox"))), _provider())
    port = int(os.environ.get("SSCORPS_GATEWAY_PORT", "8788"))
    serve(gw, port)
    print(f"gateway listening on 127.0.0.1:{port} (provider {gw.provider.model_id})")
    threading.Event().wait()
    return 0


def verifier_main() -> int:
    watch_supervisor()
    _require_local()
    refuse_trusted_settings(os.environ)
    v = Verifier(VerifierConfig(_env("SSCORPS_WORKLOAD_CREDENTIAL"), os.environ.get("SSCORPS_CONTROL_URL", "http://127.0.0.1:8787")))
    return _loop(lambda: bool(v.run_once()), f"verifier[{v.employee_id}]")
