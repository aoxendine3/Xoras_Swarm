import urllib.request
import json
import ssl

def main():
    # Bypass SSL verification if needed, standard urlopen
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    
    url = "https://api.elevenlabs.io/v1/voices"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, context=ctx) as response:
            data = json.loads(response.read().decode())
            voices = []
            for v in data.get("voices", []):
                voices.append({
                    "name": v.get("name"),
                    "voice_id": v.get("voice_id"),
                    "category": v.get("category"),
                    "labels": v.get("labels", {}),
                    "description": v.get("description", "")
                })
            
            output_path = "/Users/ajoxendine68/.gemini/antigravity/brain/5f113204-5ecc-4efe-baf7-afbc1f579bd6/scratch/elevenlabs_voices.json"
            with open(output_path, "w") as f:
                json.dump(voices, f, indent=2)
            print("Successfully retrieved voices and wrote to scratch.")
    except Exception as e:
        print(f"Error fetching voices: {e}")

if __name__ == "__main__":
    main()
