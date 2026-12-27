"""Records every spoken line of the game with Kokoro-82M (Apache-2.0), on this computer and for free.

Run after changing the broadcast or Nadia's call in src/i18n/en.ts:
    python tools/record-voices.py <folder with the unpacked kokoro wheel> <folder with af_heart.pt and af_bella.pt> [only names that start with this]
Needs: torch, transformers, piper-tts (for pronunciation), ffmpeg, and the model in the Hugging Face cache.
Writes public/voice/*.sound (MP3s) and src/story/recordings.json.
"""
import json, re, subprocess, sys, types
from pathlib import Path

sys.stdout.reconfigure(encoding='utf8')
import numpy as np
import torch

ROOT = Path(__file__).resolve().parent.parent
LIB, VOICES = Path(sys.argv[1]), Path(sys.argv[2])
MODEL = next((Path.home() / '.cache/huggingface/hub/models--hexgrad--Kokoro-82M/snapshots').iterdir())

# Only the model itself is needed, not the rest of the package or its extra dependencies.
class Quiet:
    def __getattr__(self, _): return lambda *a, **k: None
sys.modules['loguru'] = types.SimpleNamespace(logger=Quiet())
package = types.ModuleType('kokoro'); package.__path__ = [str(LIB / 'kokoro')]; sys.modules['kokoro'] = package
from kokoro.model import KModel
from piper.phonemize_espeak import EspeakPhonemizer

model = KModel('hexgrad/Kokoro-82M', str(MODEL / 'config.json'), str(MODEL / 'kokoro-v1_0.pth')).eval()
espeak = EspeakPhonemizer()

# From the signs of espeak to the ones this model learned.
SIGNS = [('aɪ', 'I'), ('aʊ', 'W'), ('eɪ', 'A'), ('oʊ', 'O'), ('ɔɪ', 'Y'), ('dʒ', 'ʤ'), ('tʃ', 'ʧ'), ('ɜːɹ', 'ɜɹ'), ('ɜː', 'ɜɹ'), ('ɚ', 'əɹ'),
         ('ɪə', 'iə'), ('ɐ', 'ə'), ('ɾ', 'T'), ('ʔ', 't'), ('r', 'ɹ'), ('x', 'k'), ('ː', ''), ('\u0329', ''), ('\u0303', '')]

def phonemes(text: str) -> str:
    out = ' '.join(''.join(sentence) for sentence in espeak.phonemize('en-us', text))
    for a, b in SIGNS: out = out.replace(a, b)
    # A syllable without a vowel, as in "people", but not the start of "alone".
    out = re.sub(r'əl(?=[\s.,?!zd]|$)', 'ᵊl', out)
    # What espeak runs together or doubles.
    for a, b in [('ʲ', ''), ('əɹɹ', 'əɹ'), ('dunˌɑt', 'dˈu nˌɑt'), ('ɔnðə', 'ɔn ðə'), ('ɪnðə', 'ɪn ðə'), ('həz ', 'hæz ')]: out = out.replace(a, b)
    unknown = {c for c in out if c not in model.vocab}
    assert not unknown, f'No sound for {unknown} in: {text}'
    return out

def speak(voice: torch.Tensor, text: str, speed: float) -> np.ndarray:
    sounds = phonemes(text)
    torch.manual_seed(7)
    audio = model(sounds, voice[len(sounds) - 1], speed).numpy()
    # Without the silence before and after.
    loud = np.flatnonzero(np.abs(audio) > 0.012)
    return audio[max(0, loud[0] - 900):loud[-1] + 2600]

def save(name: str, audio: np.ndarray, sound: str) -> None:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-af', sound + ',loudnorm=I=-18:TP=-2,aresample=24000',
                    '-c:a', 'libmp3lame', '-b:a', '48k', '-f', 'mp3', str(ROOT / 'public/voice' / f'{name}.sound')], input=audio.astype(np.float32).tobytes(), check=True)

script = "import('./src/i18n/en.ts').then(({en}) => process.stdout.write(JSON.stringify({news: en.broadcast.programmes, call: en.call.lines, street: en.people.lines, night: en.news.lines, warning: en.news.warning.spoken})))"
texts = json.loads(subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '-e', script], cwd=ROOT, capture_output=True, check=True).stdout)
# The television has small speakers. The phone only carries the middle of a voice, a little overdriven.
TV = 'highpass=f=130,lowpass=f=7500,acompressor=threshold=-20dB:ratio=3:attack=8:release=120'
PHONE = 'highpass=f=320,lowpass=f=3500,acompressor=threshold=-24dB:ratio=5:attack=4:release=80'
michael = torch.load(MODEL / 'voices/am_michael.pt', weights_only=True)
heart = torch.load(VOICES / 'af_heart.pt', weights_only=True)
bella = torch.load(VOICES / 'af_bella.pt', weights_only=True)
jobs = [(f'{name}-{i}', [text], michael, 0.95, TV) for name, lines in texts['news'].items() for i, text in enumerate(lines)]
# Someone who is out of breath stops between sentences.
jobs += [(f'call-{i}', re.split(r'(?<=[.?!]) ', text), heart, 0.9, PHONE) for i, text in enumerate(texts['call'])]
jobs += [('warning-0', [texts['warning']], michael, 0.95, TV)]
# People in the street, each line in two voices, a little hoarse and with nothing between them and the listener.
STREET = 'highpass=f=90,acompressor=threshold=-22dB:ratio=2.5:attack=8:release=120'
jobs += [(f'street-{who}-{name}', re.split(r'(?<=[.?!]) ', text), voice, 0.88, STREET) for who, voice in (('m', michael), ('f', bella)) for name, text in texts['street'].items()]
# The newsreader slows down as the night goes on.
jobs += [(f'news-{i}', re.split(r'(?<=[.?!]) ', text), bella, [1.08, 1.08, 1.06, 1.06, 1.06, 1.0, 0.96, 0.9][i], TV if i < 5 else TV + ',highpass=f=240,lowpass=f=4600') for i, text in enumerate(texts['night'])]
only = sys.argv[3] if len(sys.argv) > 3 else ''
file = ROOT / 'src/story/recordings.json'
book = {k: v for k, v in json.loads(file.read_text(encoding='utf8')).items() if k in {name for name, *_ in jobs}} if only else {}
for old in (ROOT / 'public/voice').glob('*.sound'):
    if old.stem not in book: old.unlink()
jobs = [job for job in jobs if job[0].startswith(tuple(only.split(',')))]
PAUSE = np.zeros(int(0.28 * 24000), np.float32)
for name, parts, voice, speed, sound in jobs:
    text = ' '.join(parts)
    spoken = [speak(voice, part, speed) for part in parts]
    audio = np.concatenate([piece for part in spoken for piece in (part, PAUSE)][:-1])
    save(name, audio, sound)
    book[name] = {'text': text, 'seconds': round(len(audio) / 24000, 2)}
    print(name, book[name]['seconds'], phonemes(text))
file.write_text(json.dumps(book, indent=1, ensure_ascii=False) + '\n', encoding='utf8')
