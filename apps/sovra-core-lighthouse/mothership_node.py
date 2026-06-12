from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.responses import FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import os
import uvicorn

app = FastAPI(title="Xoras Mothership Vault")
security = HTTPBearer()

# The master skeleton key required by the USBs
XORAS_MASTER_TOKEN = "xoras-alpha-protocol-9938"

# The directory where the heavy MLX weights ("the fat") are stored
VAULT_DIR = "/Users/ajoxendine68/Documents/GitHub/Active/sovra-core-lighthouse/vault"

# Ensure vault exists
os.makedirs(VAULT_DIR, exist_ok=True)

# Create a mock heavy payload for testing
mock_payload_path = os.path.join(VAULT_DIR, "xoras_payload.tar.gz")
if not os.path.exists(mock_payload_path):
    with open(mock_payload_path, "wb") as f:
        # 10MB mock fat
        f.write(os.urandom(10 * 1024 * 1024))

def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if credentials.credentials != XORAS_MASTER_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Skeleton Key. Access to the Sovereign Vault denied.",
        )
    return credentials.credentials

@app.get("/ping")
def ping():
    return {"status": "Mothership Online", "version": "1.0.0"}

@app.get("/vault/download/{filename}")
def download_payload(filename: str, token: str = Depends(verify_token)):
    """
    Securely serves the massive payload to authenticated USB thin clients.
    """
    file_path = os.path.join(VAULT_DIR, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Payload not found in vault.")
        
    print(f"[+] Authorized download initiated for {filename}")
    return FileResponse(file_path, filename=filename)

if __name__ == "__main__":
    print("[*] Initialising Xoras Mothership Node...")
    uvicorn.run(app, host="0.0.0.0", port=8080)
