"""Opt-in smoke test. Only run on a disposable BridgeQA.prproj with Sample.mp4."""
import json
from pathlib import Path
import subprocess
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from bridge import runtime

p = subprocess.Popen(runtime("27"), stdin=-1, stdout=-1, text=True, encoding="utf8")


def rpc(method, **params):
    p.stdin.write(json.dumps(dict(jsonrpc="2.0", id=1, method=method, params=params))+"\n")
    p.stdin.flush()
    return json.loads(p.stdout.readline())["result"]


def call(name, /, **args):
    r = rpc("tools/call", name=name, arguments=args)
    if r.get("isError"):
        raise RuntimeError(name+" "+r["content"][0]["text"])
    data = json.loads(r["content"][0]["text"])
    print(name, str(data)[:350], flush=True)
    return data


paired = "--paired" in sys.argv
filename = "Paired.mp4" if paired else "Sample.mp4"
sequence = "Paired Test" if paired else "Bridge Test"
try:
    rpc("initialize", protocolVersion="2025-06-18")
    assert len(rpc("tools/list")["tools"]) == 11
    info = call("project_info")
    if info["name"] != "BridgeQA.prproj":
        raise RuntimeError("Wrong project")
    media = next(i for i in call("project_items") if i["name"] == filename)
    if "--edit" in sys.argv:
        if sequence in info["sequences"]:
            raise RuntimeError("Use a fresh copy")
        call("sequence_create", name=sequence)
        if call("timeline")["sequence"] != sequence:
            raise RuntimeError("New sequence is not active")
        call("clip_insert", itemId=media["id"], seconds=0)
        call("marker_add", name="Bridge marker", seconds=1)
        clip = dict(track=0, index=0, expectedName=filename)
        assert len(call("timeline")["clips"]) == 1
        call("clip_trim", **clip, edge="end", seconds=3)
        assert abs(call("timeline")["clips"][0]["end"] - 3) < 0.05
        call("clip_move", **clip, seconds=1)
        assert abs(call("timeline")["clips"][0]["start"] - 1) < 0.05
        call("clip_split", **clip, seconds=2)
        halves = call("timeline")["clips"]
        assert len(halves) == 2 and abs(halves[0]["end"] - halves[1]["start"]) < 0.001
        assert abs(halves[1]["end"] - 4) < 0.06
        assert rpc("tools/call", name="clip_move", arguments=dict(clip, seconds=2))["isError"]
        assert rpc("tools/call", name="clip_trim", arguments=dict(clip, expectedName="Wrong", edge="end", seconds=1.5))["isError"]
        transitions = call("transition_list")
        dissolve = next(t for t in transitions if "dissolve" in t.lower() and "cross" in t.lower())
        call("transition_apply", **clip, duration=0.25, edge="start", matchName=dissolve)
    call("timeline")
finally:
    p.terminate()
