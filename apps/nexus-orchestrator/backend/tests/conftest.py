import os
from pathlib import Path

import pytest
import requests
from dotenv import dotenv_values


def _resolve_base_url() -> str:
    # Backend API base URL resolution from environment/public frontend env file
    url = os.environ.get("EXPO_BACKEND_URL") or os.environ.get("EXPO_PUBLIC_BACKEND_URL")
    if not url:
        frontend_env = Path("/Users/ajoxendine68/Documents/GitHub/Active/nexus-orchestrator/frontend/.env")
        if frontend_env.exists():
            env_vals = dotenv_values(frontend_env)
            url = env_vals.get("EXPO_BACKEND_URL") or env_vals.get("EXPO_PUBLIC_BACKEND_URL")
    if not url:
        pytest.skip("Missing EXPO_BACKEND_URL/EXPO_PUBLIC_BACKEND_URL; cannot run API tests")
    return str(url).rstrip("/")


@pytest.fixture(scope="session")
def base_url() -> str:
    return _resolve_base_url()


@pytest.fixture(scope="session")
def api_client():
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session
