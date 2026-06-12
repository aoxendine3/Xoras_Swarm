import subprocess

text = """Before the breath... before the breaking of the void... there was only the Deep. A silence so absolute, it was heavy. A dark that consumed even the memory of what could be. We call it nothingness. But it was not empty. It was waiting. The Spirit hovered over the face of the waters, not as a gentle wind, but as a violent storm of intent. The unformed cosmos trembled beneath the weight of an unuttered thought. And then, the great decree. The tearing of the veil. He spoke. And the Word was a blade. Let there be light. It was not a peaceful dawn. It was an invasion. Light conquered the abyss. And the Creator saw the light, that it was good. But the dark, the dark was only pushed back. Watching. Waiting, just beyond the edge of the fire."""

try:
    subprocess.run(["node", "scripts/maxx_speak.mjs", text], check=True)
    print("Genesis voiceover executed.")
except Exception as e:
    print(f"Error: {e}")
