"""X11 end-to-end timings for the three fixed-size review viewers."""

import itertools
import json
import math
import os
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import psutil
from PIL import ImageGrab

base = Path("release/native")
sys.path.insert(0, str(base / "sdk/usr/lib/python3/dist-packages"))
from Xlib import XK, X, display
from Xlib.ext import xtest

os.environ["LIBGL_ALWAYS_SOFTWARE"] = "1"
os.environ["VK_DRIVER_FILES"] = "/usr/share/vulkan/icd.d/lvp_icd.json"
if not Path(os.environ["VK_DRIVER_FILES"]).is_file():
    raise RuntimeError("Mesa lavapipe ICD required")
x = display.Display()
root = x.screen().root
out = base / str(time.time_ns())
out.mkdir()
print(out, flush=True)
clock = time.perf_counter


def marker():
    # Read the status stripe from the X server after the toolkit presents its frame.
    return root.get_image(8, 10, 1, 1, X.ZPixmap, 0xFFFFFF).data[:3]


def wait_frame(process, orange=False):
    color = bytes.fromhex("4594f2" if orange else "96b816")
    deadline = clock() + 12
    while marker() != color:
        if process.poll() is not None or clock() > deadline:
            ImageGrab.grab().save(out / "failure.png")
            raise RuntimeError(
                f"Frame timeout, color {marker().hex()}, exit {process.poll()}"
            )
        time.sleep(0.001)
    return clock()


def key_frame(process, name, orange):
    code = x.keysym_to_keycode(XK.string_to_keysym(name))
    start = clock()
    xtest.fake_input(x, X.KeyPress, code)
    xtest.fake_input(x, X.KeyRelease, code)
    x.flush()
    return 1000 * (wait_frame(process, orange) - start)


def sample(process):
    app = psutil.Process(process.pid)
    pss = cpu = 0
    for p in [app, *app.children(recursive=True)]:
        try:
            pss += p.memory_full_info().pss
            t = p.cpu_times()
            cpu += t.user + t.system
        except psutil.NoSuchProcess:
            pass
        except psutil.AccessDenied as error:
            raise RuntimeError(
                f"Cannot measure PSS of PID {error.pid}. Check /proc permissions."
            ) from error
    return clock(), pss / 2**20, cpu


def run(tool, case, repeat):
    env = dict(os.environ, REVIEW_CASE=case)
    with tempfile.TemporaryDirectory(dir=out) as profile:
        env["HOME"] = str(Path(profile).resolve())
        # Isolate the Xvfb run from the user's Wayland compositor.
        env.pop("WAYLAND_DISPLAY", None)
        env.pop("WAYLAND_SOCKET", None)
        env["XDG_RUNTIME_DIR"] = env["HOME"]
        for folder in ("CACHE", "CONFIG", "DATA"):
            env["XDG_" + folder + "_HOME"] = env["HOME"] + "/" + folder
        cmd = [str(base / tool)]
        # Exercise launching from the file manager during the 255-file warmup.
        if case != "255" or repeat:
            cmd.append(str(base / "data" / f"{case}.json"))
        if tool == "electron":
            engine = (
                os.environ.get("ELECTRON_OVERRIDE_DIST_PATH")
                or "node_modules/electron/dist"
            )
            cmd = [
                str(Path(engine) / "electron"),
                "experiments/electron/main.cjs",
                "--force-device-scale-factor=1",
            ]
            if os.getenv("BENCH_NO_SANDBOX") == "1":
                cmd.append("--no-sandbox")
        start = clock()
        proc = subprocess.Popen(cmd, env=env, stdout=log, stderr=log)
        try:
            # Xvfb has no window manager. Focus the new window so GPUI draws its first frame.
            while True:
                windows = [
                    w
                    for w in root.query_tree().children
                    if w.get_attributes().map_state == X.IsViewable
                    and w.get_geometry().width == 1280
                ]
                if windows:
                    break
                if proc.poll() is not None or clock() - start > 12:
                    raise RuntimeError("Missing window")
                time.sleep(0.001)
            win = windows[0]
            assert win.get_geometry().height == 800
            win.set_input_focus(X.RevertToParent, X.CurrentTime)
            ready = wait_frame(proc)
            metrics = {"launchMs": 1000 * (ready - start)}
            x.sync()
            time.sleep(0.25)
            if case == "255":
                time.sleep(1)
                t0, _, c0 = sample(proc)
                time.sleep(1)
                t1, _, c1 = sample(proc)
                metrics["idleCPU"] = 100 * (c1 - c0) / (t1 - t0)
            elif case == "5000":
                metrics["jumpMs"] = key_frame(proc, "End", True)
            elif case == "lines":
                times = [key_frame(proc, "Page_Down", i % 2 == 0) for i in range(60)]
                metrics["pageMedianMs"] = statistics.median(times)
                metrics["page95Ms"] = sorted(times)[56]
            metrics["pssMiB"] = sample(proc)[1]
            if repeat == 0:
                ImageGrab.grab().save(out / f"{tool}-{case}.png")
            return metrics
        finally:
            proc.terminate()
            try:
                proc.wait(3)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
            deadline = clock() + 3
            while marker() != bytes(3):
                if clock() > deadline:
                    raise RuntimeError("Window did not close")
                time.sleep(0.01)


def summarize(rows):
    result = {}
    for row in rows:
        if row["repeat"] == 0:
            continue
        group = result.setdefault(row["tool"] + "-" + row["case"], {})
        for name, value in row["metrics"].items():
            group.setdefault(name, []).append(value)
    for group in result.values():
        for name, values in group.items():
            group[name] = [
                round(statistics.median(values), 2),
                round(sorted(values)[math.ceil(len(values) * 0.95) - 1], 2),
            ]
    return result


rows = []
orders = list(itertools.permutations(("gio", "gpui", "electron")))
with (out / "apps.log").open("w") as log, (out / "samples.jsonl").open("w") as raw:
    for repeat in range(int(os.getenv("RUNS", "20")) + 1):
        for case in ("255", "1000", "5000", "lines"):
            for tool in orders[repeat % len(orders)]:
                print(repeat, case, tool, flush=True)
                metrics = run(tool, case, repeat)
                row = {"tool": tool, "case": case, "repeat": repeat, "metrics": metrics}
                rows.append(row)
                print(json.dumps(row), file=raw, flush=True)
summary = json.dumps(summarize(rows), indent=2)
(out / "summary.json").write_text(summary + "\n")
print(summary)
