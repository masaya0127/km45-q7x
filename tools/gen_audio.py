"""data.js のクメール語すべてを男女2種類の声で audio/f, audio/m に mp3 生成する。
使い方: python tools/gen_audio.py   （既にあるファイルは飛ばす）"""
import asyncio, json, os, re, sys
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICES = {"f": "km-KH-SreymomNeural", "m": "km-KH-PisethNeural"}

def load():
    src = open(os.path.join(ROOT, "data.js"), encoding="utf-8").read()
    src = src[src.index("["):src.rindex("]") + 1]
    return json.loads(src)

async def one(sem, text, voice, path):
    async with sem:
        for attempt in range(4):
            try:
                await edge_tts.Communicate(text, voice, rate="-10%").save(path)
                if os.path.getsize(path) > 500:
                    return True
            except Exception as e:
                err = e
            await asyncio.sleep(1 + attempt * 2)
        print("FAILED", path, text, file=sys.stderr)
        if os.path.exists(path):
            os.remove(path)
        return False

async def main():
    course = load()
    sem = asyncio.Semaphore(3)  # 多すぎると音声サービスに断られる
    jobs, new = [], []
    entries = [(f"{d + 1}_{i}", item) for d, day in enumerate(course) for i, item in enumerate(day.get("items", []))]
    mix_src = open(os.path.join(ROOT, "mix.js"), encoding="utf-8").read()   # 入れ替え練習の文
    mix = json.loads(mix_src[mix_src.index("{"):mix_src.rindex("}") + 1])
    entries += [(f"{day}_m{i}", item) for day, items in mix.items() for i, item in enumerate(items)]
    for name, item in entries:
        km = re.sub(r"[?!]", "", item.split("|")[0]).strip()
        for g, voice in VOICES.items():
            folder = os.path.join(ROOT, "audio", g)
            os.makedirs(folder, exist_ok=True)
            path = os.path.join(folder, f"{name}.mp3")
            if not os.path.exists(path):
                jobs.append(one(sem, km, voice, path)); new.append(path)
    res = await asyncio.gather(*jobs)
    print(f"generated {sum(res)} / {len(res)} (skipped existing)")
    new = [p for p in new if os.path.exists(p)]
    if new:  # 新しく作った分だけ音量をそろえる（既存分を二重に加工しない）
        import subprocess
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "normalize_audio.py"), *new], check=False)

asyncio.run(main())
