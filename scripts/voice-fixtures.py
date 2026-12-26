"""Records the sample stories with offline Piper voices.

This is a one-off authoring tool. The app never runs it: the MP3 files it
writes to public/audio are committed. Needs: piper-tts, numpy, imageio-ffmpeg.
Usage: python3 scripts/voice-fixtures.py <folder with .onnx voices> [languages]
For example: python3 scripts/voice-fixtures.py ~/voices hi ta en
Lines that already have an MP3 are skipped, so it is safe to run again.
"""
import json, os, subprocess, sys, wave
from piper import PiperVoice, SynthesisConfig
import imageio_ffmpeg

VOICES = sys.argv[1]
ONLY = sys.argv[2:]
ROOT = os.path.join(os.path.dirname(__file__), "..")
FF = imageio_ffmpeg.get_ffmpeg_exe()

# Punjabi and Odia have no offline voice, so those play with captions only.
MODELS = {  # (model, speaker prefix or name) for narrator, man, woman
    "hi": [("hi_IN-rohan-medium", None), ("hi_IN-pratham-medium", None), ("hi_IN-priyamvada-medium", None)],
    "te": [("te_IN-padmavathi-medium", None), ("te_IN-venkatesh-medium", None), ("te_IN-padmavathi-medium", None)],
    "ml": [("ml_IN-meera-medium", None), ("ml_IN-arjun-medium", None), ("ml_IN-meera-medium", None)],
    "bn": [("bn_BD-google-medium", 0), ("bn_BD-google-medium", 3), ("bn_BD-google-medium", 5)],
    "mr": [("mr_IN-google-medium", 0), ("mr_IN-google-medium", 3), ("mr_IN-google-medium", 5)],
    "gu": [("gu_IN-google-medium", "guf"), ("gu_IN-google-medium", "gum"), ("gu_IN-google-medium", "guf_04693")],
    "kn": [("kn_IN-google-medium", "knf"), ("kn_IN-google-medium", "knm"), ("kn_IN-google-medium", "knf_01493")],
    "ta": [("ta_IN-google-medium", "taf"), ("ta_IN-google-medium", "tag_09162"), ("ta_IN-google-medium", "taf_03219")],
    "en": [("en_GB-vctk-medium", "p248"), ("en_GB-vctk-medium", "p251"), ("en_GB-vctk-medium", "p248")],
}
N, M, W = 0, 1, 2
# line -> (voice, pitch)
def cast(narr, a, a_voice, b, b_voice):
    out = {k: (N, 1.0) for k in narr.split()}
    out.update({k: a_voice for k in a.split()})
    out.update({k: b_voice for k in b.split()})
    return out
STORIES = {
    "peacock": cast("s1a s2a unsafe1a", "s1b s3a q re safe1a unsafe2a", (M, 1.07), "s2b s3b safe2a unsafe1b", (W, 1.18)),
    "elephant": cast("s1a s2a unsafe1a", "s1b s3a q re safe2a unsafe2a", (M, 0.88), "s2b s3b safe1a unsafe1b", (W, 1.2)),
    "kite": cast("s1a s2a unsafe1a", "s2b s3a safe1a unsafe1b", (W, 1.18), "s1b s3b q re safe2a unsafe2a", (M, 1.14)),
    "spill": cast("s1a unsafe1b", "s1b s2b s3b safe1a unsafe2a", (M, 0.98), "s2a s3a q re safe2a unsafe1a", (W, 1.04)),
}
cache = {}
def voice(name):
    if name not in cache:
        cache.clear()
        cache[name] = PiperVoice.load(os.path.join(VOICES, name + ".onnx"))
    return cache[name]
def spk(name, sel):
    if sel is None or isinstance(sel, int):
        return sel
    ids = json.load(open(os.path.join(VOICES, name + ".onnx.json")))["speaker_id_map"]
    return next(i for k, i in ids.items() if k.startswith(sel))

for lang, models in MODELS.items():
    if ONLY and lang not in ONLY:
        continue
    jobs = []
    for story, who in STORIES.items():
        text = json.load(open(os.path.join(ROOT, "src/fixtures/text", story + ".json"), encoding="utf-8"))
        for key, line in zip(text["order"], text[lang]):
            if key in who:
                jobs.append((models[who[key][0]], who[key][1], story, key, line))
    jobs.sort(key=lambda j: j[0][0])
    for (model, sel), pitch, story, key, line in jobs:
        out = os.path.join(ROOT, "public/audio", story, lang, key + ".mp3")
        if os.path.exists(out):
            continue
        os.makedirs(os.path.dirname(out), exist_ok=True)
        v = voice(model)
        tmp = f"/tmp/line-{os.getpid()}.wav"
        with wave.open(tmp, "wb") as w:
            v.synthesize_wav(line, w, syn_config=SynthesisConfig(speaker_id=spk(model, sel), length_scale=1.08))
        rate = v.config.sample_rate
        af = (f"asetrate={int(rate * pitch)},aresample={rate},atempo={1 / pitch ** 0.7:.4f},"
              "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-17:TP=-2,aresample=22050")
        subprocess.run([FF, "-y", "-loglevel", "error", "-i", tmp, "-af", af, "-ac", "1", "-b:a", "40k", out], check=True)
    print(lang, len(jobs), flush=True)
print("DONE", flush=True)
