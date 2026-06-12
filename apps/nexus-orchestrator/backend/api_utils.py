import os

def get_auth_headers(endpoint: str, model_config: dict = None) -> dict:
    """
    Build headers with Bearer tokens for cloud LLM endpoints if keys are present.
    Supports model-specific api_key configs or standard env variables:
      - OPENAI_API_KEY (api.openai.com)
      - GEMINI_API_KEY (generativelanguage.googleapis.com)
      - OPENROUTER_API_KEY / OPEN_ROUTER_KEY (openrouter.ai)
      - DEEPSEEK_API_KEY (api.deepseek.com)
      - GROQ_API_KEY (api.groq.com)
    """
    headers = {"Content-Type": "application/json"}
    api_key = None
    if model_config:
        api_key = model_config.get("api_key")
        
    if not api_key:
        endpoint_lower = endpoint.lower()
        if "api.openai.com" in endpoint_lower:
            api_key = os.environ.get("OPENAI_API_KEY")
        elif "generativelanguage.googleapis.com" in endpoint_lower:
            api_key = os.environ.get("GEMINI_API_KEY")
        elif "openrouter.ai" in endpoint_lower:
            api_key = os.environ.get("OPENROUTER_API_KEY") or os.environ.get("OPEN_ROUTER_KEY")
        elif "api.deepseek.com" in endpoint_lower:
            api_key = os.environ.get("DEEPSEEK_API_KEY")
        elif "api.groq.com" in endpoint_lower:
            api_key = os.environ.get("GROQ_API_KEY")
            
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
        
    return headers
