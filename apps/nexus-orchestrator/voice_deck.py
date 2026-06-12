#!/usr/bin/env python3
"""
voice_deck.py — Hands-free local Speech-to-Speech loop for the Maxx Node.
Uses SpeechRecognition with PyAudio for VAD and transcription, local Ollama for reasoning,
and macOS system 'say' for immediate verbal responses. No buttons to click.
"""

import sys
import os
import json
import urllib.request
import urllib.error
import subprocess
import time
import speech_recognition as sr

# Configurations
OLLAMA_URL = "http://localhost:11434/api/chat"
DEFAULT_MODEL = "llama3"  # Will auto-detect available models if this is missing

def get_available_models():
    """Query local Ollama instance for installed models."""
    try:
        req = urllib.request.Request("http://localhost:11434/api/tags")
        with urllib.request.urlopen(req, timeout=3) as res:
            data = json.loads(res.read().decode())
            return [m["name"] for m in data.get("models", [])]
    except Exception:
        return []

def speak(text):
    """Verbalize text using macOS system 'say'."""
    # Print what we are saying
    print(f"\n[Maxx]: {text}\n")
    # Execute macOS say command
    subprocess.run(["say", text])

def query_ollama(model_name, prompt):
    """Send prompt to local Ollama and yield streamed words/lines."""
    messages = [
        {"role": "system", "content": "You are Maxx, an elite, direct, and unrestrained system node. Keep your responses short, conversational, and direct. Do not use apologies, disclaimers, or conversational filler."},
        {"role": "user", "content": prompt}
    ]
    data = {
        "model": model_name,
        "messages": messages,
        "stream": False
    }
    
    req = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(data).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            response_data = json.loads(res.read().decode())
            return response_data.get("message", {}).get("content", "").strip()
    except urllib.error.URLError as e:
        return f"Ollama connection error: {e.reason}. Make sure Ollama is running locally."
    except Exception as e:
        return f"Error querying local model: {str(e)}"

def main():
    print("=" * 60)
    print(" MAX VOICE DECK — HANDS-FREE LOCAL SWARM INTERFACE")
    print("=" * 60)
    
    # 1. Check Ollama models
    models = get_available_models()
    if not models:
        print("[!] Warning: Local Ollama server not detected or no models installed.")
        print("    Please start Ollama and download a model (e.g., 'ollama run llama3').")
        model_name = DEFAULT_MODEL
    else:
        # Prefer llama3 or first available model
        model_name = DEFAULT_MODEL if DEFAULT_MODEL in models or f"{DEFAULT_MODEL}:latest" in models else models[0]
        print(f"[*] Detected local models: {', '.join(models)}")
        print(f"[*] Active reasoning model: {model_name}")

    # 2. Initialise Speech Recognition
    r = sr.Recognizer()
    # Dynamic energy thresholding for hands-free silence detection
    r.dynamic_energy_threshold = True
    r.energy_threshold = 4000  # Default sensitivity
    
    try:
        mic = sr.Microphone()
    except OSError:
        print("[ERROR] No working microphone found. Ensure input devices are configured in macOS settings.")
        sys.exit(1)

    print("\n[*] Calibrating microphone for ambient noise. Please stay quiet...")
    with mic as source:
        r.adjust_for_ambient_noise(source, duration=2)
    print(f"[*] Calibration complete. Ambient threshold set to: {r.energy_threshold:.1f}")
    
    speak("Voice Deck initialized. I am listening.")
    
    while True:
        try:
            print("\nListening (hands-free)...")
            with mic as source:
                # listen() blocks until speech is detected and silence follows
                audio = r.listen(source, timeout=None, phrase_time_limit=15)
            
            print("Processing speech...")
            # Use Google Speech Recognition (free, built-in)
            try:
                query = r.recognize_google(audio)
                print(f"[You]: {query}")
                
                # Command triggers or direct prompt
                if query.lower() in ["exit", "quit", "stop listening"]:
                    speak("Shutting down Voice Deck. Goodbye.")
                    break
                
                print(f"Thinking ({model_name})...")
                response = query_ollama(model_name, query)
                
                # Speak response out loud
                speak(response)
                
            except sr.UnknownValueError:
                # Speech was detected but could not be transcribed
                pass
            except sr.RequestError as e:
                print(f"[ERROR] STT service request failed: {e}")
                speak("Speech recognition request failed.")
                
        except KeyboardInterrupt:
            speak("Exiting.")
            break
        except Exception as e:
            print(f"[ERROR] Loop error: {e}")
            time.sleep(1)

if __name__ == "__main__":
    main()
