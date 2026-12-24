import json
import sys
import time

import psutil


def sample(root):
    total = cpu = 0
    for proc in [root, *root.children(recursive=True)]:
        try:
            total += proc.memory_full_info().pss
            t = proc.cpu_times()
            cpu += t.user + t.system
        except psutil.NoSuchProcess:
            pass
    return [time.time(), total / 1048576, cpu]


root = psutil.Process(int(sys.argv[1]))
denied = 0
while root.is_running():
    try:
        print(json.dumps(sample(root)), flush=True)
        denied = 0
    except psutil.NoSuchProcess:
        break
    except psutil.AccessDenied as error:
        # The sandbox helper may be short-lived. Never report a partial tree.
        denied += 1
        if denied >= 5:
            sys.exit(f"Cannot measure PSS of PID {error.pid}. Check /proc permissions.")
    time.sleep(0.1)
