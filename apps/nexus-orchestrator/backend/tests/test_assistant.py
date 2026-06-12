import pytest

def test_tts_route_exists(base_url, api_client):
    # Verify the route exists and returns 400 when missing parameters
    url = f"{base_url}/api/assistant/tts"
    res = api_client.get(url)
    assert res.status_code == 400
