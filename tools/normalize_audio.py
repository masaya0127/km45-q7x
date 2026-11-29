"""audio/ 以下の全mp3の音量をそろえて大きくする（スマホのスピーカーで聞き取りやすい水準）。
使い方: gen_audio.py が新しく作ったファイルに対して自動で呼ぶ。手動なら python tools/normalize_audio.py [ファイル...]（要 ffmpeg）
軽く圧縮 → 平均音量を TARGET dB に合わせる → リミッターで音割れを防ぐ。"""
import glob, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = -15.0
COMP = "acompressor=threshold=-24dB:ratio=3:attack=3:release=60"

def mean_volume(path, af):
    err = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", af + ",volumedetect", "-f", "null", "-"],
                         capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    return float(re.search(r"mean_volume: ([-\d.]+)", err).group(1))

def fix(path):
    gain = min(TARGET - mean_volume(path, COMP), 20.0)
    tmp = path + ".tmp.mp3"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", path,
                        "-af", f"{COMP},volume={gain:.1f}dB,alimiter=limit=0.89:level=false",
                        "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", tmp], capture_output=True, text=True)
    if r.returncode or os.path.getsize(tmp) < 500:
        print("FAILED", path, r.stderr, file=sys.stderr)
        return False
    os.replace(tmp, path)
    return True

# 引数でファイルを指定するとそれだけ処理する。引数なしは全ファイル（加工済みのものに二度かけないこと）
files = sys.argv[1:] or sorted(glob.glob(os.path.join(ROOT, "audio", "*", "*.mp3")))
with ThreadPoolExecutor(8) as ex:
    ok = sum(ex.map(fix, files))
print(f"normalized {ok} / {len(files)}")
