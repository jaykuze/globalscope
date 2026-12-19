# Global Scope tour narration: a soft, natural woman's voice (Kokoro, open model, Apache-2.0), one file per step.
# Run (from a folder holding kokoro-v1.0.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx releases):
#   python3 scripts/make-voice.py af_heart voice
import sys, subprocess, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin')
VOICE = sys.argv[1] if len(sys.argv) > 1 else 'af_heart'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/globalscope/voice'
L = [  # (computer, phone)
 ("Welcome to Global Scope. The three most watched videos right now play up here, on mute.", "Welcome to Global Scope. The three most watched videos right now play up here, on mute. Swipe sideways to see all three."),
 ("Click Unmute video to hear the sound. Previous and Next change the videos.", "Tap Unmute video to hear the sound. Previous and Next change the videos."),
 ("Search for a person, a place, or an event, and the three big videos switch to the top results.",)*2,
 ("Global is the whole world. National is one country. And Local is your city, or state.",)*2,
 ("Use Translate to see the whole site in your language.",)*2,
 ("Choose outlets lets you turn news outlets on, or off.",)*2,
 ("This button turns the background music on or off. Click it any time to mute the music, and your choice is remembered.", "This button turns the background music on or off. Tap it any time to mute the music, and your choice is remembered."),
 ("Pick a subject, like Live TV, Finance, Sports, Music, and more.", "Pick a subject, like Live TV, Finance, Sports, Music, and more. Swipe for more subjects."),
 ("Top stories shows one top video from each place, best first.",)*2,
 ("Each row is a country, or an outlet, ranked by today's views. Use the arrows for more videos.", "Each row is a country, or an outlet, ranked by today's views. Swipe a row sideways for more videos."),
 ("Click any video to play it in the pop-out player. Previous and Next move through the row.", "Tap any video to play it in the pop-out player. Previous and Next move through the row."),
 ("Chat lets you talk in guest, local, state and country rooms, and even go live on camera. Close it any time with the X.", "Chat lets you talk in guest, local, state and country rooms, and even go live on camera. Swipe the chat to the right to hide it, and in from the right edge to bring it back."),
 ("New chat messages scroll by, down here.",)*2,
 ("Tell us what to fix or add, with Feedback. That's it. Enjoy!",)*2,
]
for n, pair in enumerate(L):
    for tag, text in zip('dp', pair):
        a, sr = k.create(text, voice=VOICE, speed=0.9, lang='en-us')
        a = np.concatenate([np.zeros(int(0.12 * sr)), a, np.zeros(int(0.25 * sr))]).astype(np.float32)
        a = a / max(1e-6, np.abs(a).max()) * 0.85
        sf.write('tmp.wav', a, sr)
        subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', 'tmp.wav', '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', '64k', f'{OUT}/tour-{n}-{tag}.mp3'], check=True)
print('done', len(L))
