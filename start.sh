#!/bin/sh
/app/venv/bin/python3 -m uvicorn sovra.api.server:app --host 0.0.0.0 --port ${PORT:-8080}
