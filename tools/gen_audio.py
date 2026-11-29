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
    sem = asyncio.Semaphore(6)
    jobs = []
    for d, day in enumerate(course):
        for i, item in enumerate(day.get("items", [])):
            km = re.sub(r"[?!]", "", item.split("|")[0]).strip()
            for g, voice in VOICES.items():
                folder = os.path.join(ROOT, "audio", g)
                os.makedirs(folder, exist_ok=True)
                path = os.path.join(folder, f"{d + 1}_{i}.mp3")
                if not os.path.exists(path):
                    jobs.append(one(sem, km, voice, path))
    res = await asyncio.gather(*jobs)
    print(f"generated {sum(res)} / {len(res)} (skipped existing)")

asyncio.run(main())
