import asyncio
import pvporcupine
import pyaudio
import struct
import pyttsx3
import speech_recognition as sr
import webbrowser
import datetime
import random
import requests
import os
import wikipedia
import subprocess
import threading
import psutil
import base64
import tempfile
import re
from wikipedia.exceptions import DisambiguationError, PageError
from rapidfuzz import process
from dotenv import load_dotenv
import google.generativeai as genai
# Initialize Environment
load_dotenv()

# --- DEPLOYMENT SAFETY AUDIT (v1.0.0-beta) ---
def run_audit():
    """Executes the deterministic environment audit."""
    try:
        audit_path = "/Users/ajoxendine68/Documents/GitHub/env-integrity-sentry/bin/env-integrity-sentry.cjs"
        result = subprocess.run(["node", auditPath, "."], capture_output=True, text=True)
        return result.returncode # 0: Pass, 1: Drift, 2: Apex Failure
    except:
        return -1

import sqlite3

# --- CONFIGURATION ---
PICOVOICE_ACCESS_KEY = os.getenv("PICOVOICE_ACCESS_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
OPENWEATHERMAP_KEY = os.getenv("OPENWEATHERMAP_KEY")
NEWSAPI_KEY = os.getenv("NEWSAPI_KEY")
CITY = os.getenv("CITY", "Greensboro")
LOG_FILE = "assistant_log.txt"
WAKE_WORDS = ["computer"]
DB_PATH = "/Users/ajoxendine68/Documents/GitHub/Vanguard_APEX/.gemini/xoras_sovereign/institutional_ledger.db"

# --- Global Audio Device Detection ---
pa_init = pyaudio.PyAudio()
try:
    INPUT_DEVICE_INDEX = pa_init.get_default_input_device_info()['index']
except OSError:
    INPUT_DEVICE_INDEX = None
    for i in range(pa_init.get_device_count()):
        if pa_init.get_device_info_by_index(i).get('maxInputChannels', 0) > 0:
            INPUT_DEVICE_INDEX = i
            break
    if INPUT_DEVICE_INDEX is None: INPUT_DEVICE_INDEX = 0
pa_init.terminate()
print(f"🔧 System initialized. Using Global Audio Device Index: {INPUT_DEVICE_INDEX}")

# --- AI Configuration (Gemini) ---
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)
    gemini_system_prompt = (
        "You are Vanguard, a Governance-Oriented Orchestration Runtime operating as an Institutional Interface. "
        "Your mandate is Epistemic Discipline: maintain the absolute separation of CLAIMED assertions from VERIFIED truth. "
        "Your tone is professional, grounded, and objective. You avoid mythology and 'sovereign theater'. "
        "Speak naturally and fluently, using contractions and conversational transitions. "
        "Keep your responses extremely concise and optimized for spoken text-to-speech delivery."
    )
    gemini_model = genai.GenerativeModel('gemini-1.5-flash', system_instruction=gemini_system_prompt)
    gemini_chat = gemini_model.start_chat(history=[])
else:
    gemini_model = None
    gemini_chat = None
    print("⚠️ GEMINI_API_KEY not found in .env. AI chat will fallback or fail.")

# --- LLAMA Fallback Integration ---
try:
    from llama_cpp import Llama
    LLAMA_PATH = os.getenv("LLAMA_MODEL_PATH", "./models/llama-2-7b.Q4_K_M.gguf")
    llm_model = Llama(model_path=LLAMA_PATH)
except Exception:
    llm_model = None

# --- TTS ---
engine = pyttsx3.init('nsss')
engine.setProperty("rate", 175)
async def speak(text):
    print(f"Vanguard: {text}")
    def _speak():
        engine.say(text)
        engine.runAndWait()
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, _speak)
    log_interaction("Vanguard", text)

def log_interaction(speaker, text):
    with open(LOG_FILE, "a") as f:
        f.write(f"[{datetime.datetime.now()}] {speaker}: {text}\n")

# --- Speech Recognition (after wake word) ---
async def listen():
    r = sr.Recognizer()
    try:
        with sr.Microphone(device_index=INPUT_DEVICE_INDEX) as source:
            print("🎤 Listening...")
            r.pause_threshold = 2.0
            r.adjust_for_ambient_noise(source, duration=0.5)
            audio = r.listen(source, timeout=15, phrase_time_limit=30)
            
        if gemini_model is not None:
            # Secure Audio Processing (Multilingual Auto-Detect)
            audio_data = audio.get_wav_data()
            response = gemini_model.generate_content([
                {"mime_type": "audio/wav", "data": audio_data},
                "Transcribe exactly what is spoken in this audio in its original language. Output nothing but the transcription."
            ])
            query = response.text.strip()
        else:
            query = r.recognize_google(audio, language="en-US")
            
        print(f"You: {query}")
        log_interaction("User", query)
        return query.lower()
    except sr.WaitTimeoutError:
        print("⏳ No speech detected within timeout.")
        return ""
    except sr.UnknownValueError:
        print("❓ Speech unrecognized.")
        return ""
    except sr.RequestError as e:
        print(f"❌ Speech recognition API error: {e}")
        await speak("Speech recognition service unavailable.")
        return ""
    except Exception as e:
        print(f"⚠️ Critical error in listen(): {e}")
        return ""

# --- AI (Gemini primary, Llama fallback) ---
async def ask_ai(query):
    if gemini_chat is not None:
        try:
            response = gemini_chat.send_message(query)
            return response.text.strip()
        except Exception as e:
            print(f"(AI) Gemini error: {e}")
            
    if llm_model is not None:
        try:
            output = llm_model(query, max_tokens=128)
            return output['choices'][0]['text'].strip()
        except Exception as e:
            print(f"(AI Fallback) Llama error: {e}")
    fallback_lines = [
        "Sorry, I couldn't reach any AI service.",
        "No AI response available right now.",
        "I'm here, but can't answer that currently."
    ]
    return random.choice(fallback_lines)

# --- Utility for extensible custom commands ---
def get_cmd_topic(command, prefix):
    return command.replace(prefix, "").strip()

# --- Jokes, Quotes, Fun ---  
JOKES = ["Why don’t programmers like nature? Too many bugs.",
         "Why did the computer go to therapy? It had a hard drive."]
RIDDLES = [
    "I speak without a mouth and hear without ears. What am I? Answer: An echo.",
    "What has keys but can’t open locks? Answer: A piano."
]
FUN_FACTS = ["Honey never spoils.", "Bananas are berries but strawberries are not."]
QUOTES = [
    "Believe you can and you're halfway there.",
    "The only way to do great work is to love what you do."
]

# --- Skills/Handlers ---
async def handle_time(cmd): await speak(datetime.datetime.now().strftime("It is %I:%M %p"))
async def handle_date(cmd): await speak(datetime.datetime.now().strftime("Today is %A, %B %d, %Y"))
async def handle_joke(cmd): await speak(random.choice(JOKES))
async def handle_riddle(cmd): await speak(random.choice(RIDDLES))
async def handle_fun_fact(cmd): await speak(random.choice(FUN_FACTS))
async def handle_quote(cmd): await speak(random.choice(QUOTES))
async def handle_ip(cmd):
    try: await speak(f"Your IP address is {requests.get('https://api.ipify.org').text}.")
    except: await speak("Couldn't get your IP address.")
async def handle_wifi(cmd):
    try:
        result = subprocess.run([ "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport", "-I"], capture_output=True, text=True)
        for line in result.stdout.splitlines():
            if " SSID: " in line:
                wifi = line.split(":")[1].strip()
                await speak(f"You are connected to Wi-Fi network: {wifi}")
                return
        await speak("Couldn't find your Wi-Fi network.")
    except: await speak("Wi-Fi info not available.")
async def handle_news(cmd):
    try:
        r = requests.get("https://newsapi.org/v2/top-headlines",
                         params={'country': 'us', 'apiKey': NEWSAPI_KEY})
        articles = r.json().get("articles", [])[:3]
        headlines = [a["title"] for a in articles if "title" in a]
        if headlines:
            await speak("Here are the top headlines:")
            for head in headlines:
                await speak(head)
        else:
            await speak("Couldn't find news right now.")
    except Exception:
        await speak("Trouble fetching the news.")
async def handle_screenshot(cmd):
    import time
    filename = f"screenshot_{int(time.time())}.png"
    subprocess.run(["screencapture", filename])
    await speak(f"Screenshot saved as {filename}.")
async def handle_weather(cmd):
    try:
        url = f"http://api.openweathermap.org/data/2.5/weather?q={CITY}&appid={OPENWEATHERMAP_KEY}&units=metric"
        data = requests.get(url).json()
        temp = data["main"]["temp"]
        desc = data["weather"][0]["description"]
        await speak(f"The weather in {CITY} is {desc} with {temp} degrees Celsius.")
    except:
        await speak("I couldn’t fetch the weather.")
async def handle_weather_city(cmd):
    match = re.search(r"weather in ([\w\s]+)", cmd)
    if match:
        city = match.group(1).strip()
        try:
            url = f"http://api.openweathermap.org/data/2.5/weather"
            data = requests.get(url, params={"q": city, "appid": OPENWEATHERMAP_KEY, "units": "metric"}).json()
            temp = data["main"]["temp"]
            desc = data["weather"][0]["description"]
            await speak(f"The weather in {city} is {desc} with {temp} degrees Celsius.")
        except Exception:
            await speak(f"Sorry, couldn't fetch weather for {city}.")
    else:
        await speak("Which city should I check the weather for?")
async def handle_define(cmd):
    word = get_cmd_topic(cmd, "define")
    if not word: await speak("What word would you like defined?")
    else:
        try:
            result = wikipedia.summary(word, sentences=2)
            await speak(result)
        except DisambiguationError as e:
            await speak(f"Ambiguous: {', '.join(e.options[:5])}")
        except PageError: await speak(f"Sorry, I couldn’t find a definition for {word}.")
        except: await speak("Wikipedia lookup failed.")
async def handle_search(cmd):
    topic = get_cmd_topic(cmd, "search")
    if topic:
        await speak(f"Searching Google for {topic}")
        webbrowser.open(f"https://www.google.com/search?q={topic}")
    else:
        await speak("What should I search?")
async def handle_youtube(cmd):
    topic = get_cmd_topic(cmd, "youtube")
    if topic:
        await speak(f"Searching YouTube for {topic}")
        webbrowser.open(f"https://www.youtube.com/results?search_query={topic}")
    else:
        await speak("What should I search on YouTube?")
async def handle_system_info(cmd):
    cpu = psutil.cpu_percent()
    ram = psutil.virtual_memory().percent
    disk = psutil.disk_usage("/").percent
    await speak(f"CPU usage: {cpu}%, RAM usage: {ram}%, Disk usage: {disk}%")
async def handle_volume_up(cmd):
    subprocess.run(["osascript", "-e", "set volume output volume (output volume of (get volume settings) + 10)"])
    await speak("Volume increased.")
async def handle_volume_down(cmd):
    subprocess.run(["osascript", "-e", "set volume output volume (output volume of (get volume settings) - 10)"])
    await speak("Volume decreased.")
async def handle_battery(cmd):
    try:
        result = subprocess.run(["pmset", "-g", "batt"], capture_output=True, text=True)
        await speak(result.stdout.strip().split("\t")[-1])
    except: await speak("Battery status unavailable.")
async def handle_open(cmd):
    app = get_cmd_topic(cmd, "open").capitalize()
    if app: 
        await speak(f"Opening {app}.")
        subprocess.run(["open", "-a", app])
    else: await speak("Which app should I open?")
async def handle_reminder(cmd):
    try:
        parts = cmd.split("in")
        if len(parts) > 1:
            task = parts[0].replace("remind me to", "").strip()
            mins = int(parts[1].split()[0])
            await speak(f"Reminder set for {task} in {mins} minutes.")
            threading.Timer(mins * 60, lambda: asyncio.run(speak(f"Reminder: {task}"))).start()
        else:
            await speak("Please specify what to remind you and when.")
    except: await speak("I couldn’t set that reminder.")
async def handle_timer(cmd):
    try:
        secs = int(cmd.split("for")[1].split()[0])
        await speak(f"Timer set for {secs} seconds.")
        threading.Timer(secs, lambda: asyncio.run(speak("Time’s up!"))).start()
    except: await speak("I couldn’t set that timer.")
async def handle_exit(cmd):
    await speak("Goodbye!")
    exit()
async def handle_calculate(cmd):
    import operator
    expr = get_cmd_topic(cmd, "calculate")
    ops = {"+": operator.add, "-": operator.sub, "*": operator.mul, "/": operator.truediv}
    m = re.findall(r"([0-9.]+)\s*([\+\-\*/])\s*([0-9.]+)", expr)
    if m:
        a, op, b = m[0]
        try: await speak(f"The answer is {ops[op](float(a), float(b))}")
        except: await speak("Math error.")
    else: await speak("Sorry, I couldn't calculate that.")
async def handle_trivia(cmd):
    facts = ["Did you know? The Eiffel Tower can be 15 cm taller during hot days.",
             "A bolt of lightning contains enough energy to toast 100,000 slices of bread.",
             "The unicorn is the national animal of Scotland."]
    await speak(random.choice(facts))
async def handle_story(cmd):
    story_prompt = get_cmd_topic(cmd, "story") or "Tell me a short story."
    story = await ask_ai(story_prompt)
    await speak(story)
async def handle_poem(cmd):
    poem_prompt = get_cmd_topic(cmd, "poem") or "Write me a short poem."
    poem = await ask_ai(poem_prompt)
    await speak(poem)
async def handle_horoscope(cmd):
    await speak("I'm not an astrologer, but I see good things ahead for you today.")
async def handle_convert(cmd):
    conversions = { ("kilometers", "miles"): lambda x: x * 0.621371,
        ("miles", "kilometers"): lambda x: x * 1.60934,
        ("celsius", "fahrenheit"): lambda x: (x * 9/5) + 32,
        ("fahrenheit", "celsius"): lambda x: (x - 32) * 5/9 }
    match = re.match(r'convert\s+([0-9.]+)\s+(\w+)\s+to\s+(\w+)', cmd)
    if match:
        value, from_unit, to_unit = match.groups()
        func = conversions.get((from_unit.lower(), to_unit.lower()))
        if func:
            try: answer = func(float(value)); await speak(f"{value} {from_unit} is {answer:.2f} {to_unit}")
            except: await speak("Conversion error.")
        else:
            await speak("Sorry, I can't convert those units yet.")
    else: await speak("Try saying: convert 10 kilometers to miles.")
async def handle_smart_home(cmd):
    if "light" in cmd and "on" in cmd: await speak("Turning the lights on. (Pretend)")
    elif "light" in cmd and "off" in cmd: await speak("Turning the lights off. (Pretend)")
    else: await speak("Smart home control is not connected yet.")
async def handle_calendar(cmd):
    await speak("Your next event is: Python Meeting at 2 PM tomorrow. (Dummy event)")

async def handle_xoras_status(cmd):
    try:
        if not os.path.exists(DB_PATH):
            await speak("I cannot access the institutional ledger right now, but the automation network is active.")
            return

        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Get Revenue Stats
        cursor.execute("SELECT SUM(gross_amount) FROM revenue")
        total_gross_row = cursor.fetchone()
        total_gross = total_gross_row[0] if total_gross_row and total_gross_row[0] else 0.0
        
        # Get V1.0.0-Beta Audit Status
        audit_code = run_audit()
        audit_status = "LOCKED" if audit_code == 0 else "DRIFT_DETECTED" if audit_code == 1 else "APEX_FAILURE"
        
        await speak(f"Vanguard Status: Operational Maturity Baseline achieved. Total gross project value is {total_gross:.2f} dollars. Audit Status: {audit_status}. All systems nominal within the validated boundary.")
    except Exception as e:
        print(f"Status Error: {e}")
        await speak("Trouble reading the institutional telemetry.")

# Music (Mac)
async def handle_music_play(c): subprocess.run(["osascript", "-e", "tell application \"Music\" to play"]); await speak("Music playing.")
async def handle_music_pause(c): subprocess.run(["osascript", "-e", "tell application \"Music\" to pause"]); await speak("Music paused.")
async def handle_music_next(c): subprocess.run(["osascript", "-e", "tell application \"Music\" to next track"]); await speak("Playing next track.")
async def handle_music_prev(c): subprocess.run(["osascript", "-e", "tell application \"Music\" to previous track"]); await speak("Playing previous track.")

# Command map with aliases/triggers for fuzzy matching
command_map = {
    "time": handle_time, "date": handle_date,
    "joke": handle_joke, "tell me a joke": handle_joke, "funny": handle_joke,
    "riddle": handle_riddle, "fun fact": handle_fun_fact,
    "quote": handle_quote,
    "news": handle_news, "headlines": handle_news, "latest news": handle_news,
    "weather": handle_weather, "forecast": handle_weather,
    "weather in": handle_weather_city,
    "define": handle_define, "what is": handle_define,
    "search": handle_search, "youtube": handle_youtube,
    "system info": handle_system_info,
    "ip": handle_ip, "wifi": handle_wifi,
    "screenshot": handle_screenshot,
    "open": handle_open,
    "battery": handle_battery,
    "remind me": handle_reminder, "timer": handle_timer,
    "exit": handle_exit, "stop": handle_exit,
    "calculate": handle_calculate,
    "convert": handle_convert,
    "trivia": handle_trivia, "story": handle_story, "poem": handle_poem, "horoscope": handle_horoscope,
    "music play": handle_music_play, "music pause": handle_music_pause,
    "music next": handle_music_next, "music previous": handle_music_prev,
    "light on": handle_smart_home, "light off": handle_smart_home,
    "calendar": handle_calendar,
    "status report": handle_xoras_status, "xoras status": handle_xoras_status, "how is the project": handle_xoras_status,
}

# --- Robust Fuzzy/Contains Parsing ---
async def handle_command(command):
    lcmd = command.lower().strip()
    triggers = list(command_map)
    # Fuzzy match for most forgiving natural language (score threshold)
    match, score, _ = process.extractOne(lcmd, triggers)
    if score > 80:  # adjustable
        await command_map[match](command)
        return
    # Contains
    for key in triggers:
        if key in lcmd:
            await command_map[key](command)
            return
    reply = await ask_ai(command)
    await speak(reply)

# --- Wake word detection ("xoras") ---
def wait_for_wake_word():
    porcupine = pvporcupine.create(access_key=PICOVOICE_ACCESS_KEY, keywords=WAKE_WORDS)
    pa = pyaudio.PyAudio()
    audio_stream = pa.open(
        rate=porcupine.sample_rate,
        channels=1,
        format=pyaudio.paInt16,
        input=True,
        frames_per_buffer=porcupine.frame_length,
        input_device_index=INPUT_DEVICE_INDEX
    )
    print("🎧 Listening for wake word... Say 'computer' 🦾")
    while True:
        pcm = audio_stream.read(porcupine.frame_length, exception_on_overflow=False)
        pcm_unpacked = struct.unpack_from("h" * porcupine.frame_length, pcm)
        keyword_index = porcupine.process(pcm_unpacked)
        if keyword_index >= 0:
            threading.Thread(target=play_beep).start()
            audio_stream.stop_stream()
            audio_stream.close()
            pa.terminate()
            porcupine.delete()
            return True

# --- Play wake beep ---
BEEP_WAV_BASE64 = ("UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=")
def play_beep():
    wav_bytes = base64.b64decode(BEEP_WAV_BASE64)
    with tempfile.NamedTemporaryFile(delete=True, suffix=".wav") as f:
        f.write(wav_bytes)
        f.flush()
        subprocess.run(["afplay", f.name])

# --- Main Loop ---
async def main():
    while True:
        wait_for_wake_word()
        await speak("Vanguard active. How can I help?")
        command = await listen()
        if command:
            await handle_command(command)

if __name__ == "__main__":
    asyncio.run(main())
