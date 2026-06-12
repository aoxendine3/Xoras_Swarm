import os
from cartesia import Cartesia
from dotenv import load_dotenv

load_dotenv()
CARTESIA_API_KEY = os.getenv("CARTESIA_API_KEY")
cartesia = Cartesia(api_key=CARTESIA_API_KEY)
VOICE_ID = "a0e99841-438c-4a64-b679-ae501e7d6091"

stream = cartesia.tts.sse(
    model_id="sonic-3.5",
    transcript="Test.",
    voice={"mode": "id", "id": VOICE_ID},
    output_format={
        "container": "raw",
        "encoding": "pcm_s16le",
        "sample_rate": 16000
    }
)
for event in stream:
    print(type(event))
    print(dir(event))
    break
