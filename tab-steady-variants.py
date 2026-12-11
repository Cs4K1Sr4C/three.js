import statistics as st, sys
from collections import defaultdict
# Counts the slow processes of every name in the steady-state files written by run-steady-variants.sh or run-steady.sh.
# A process is slow when the median of its last 15 of 40 timed calls is above 6.5 ms ( same rule as tab-steady.py ).
# usage: tab-steady-variants.py file [file ...]
for path in sys.argv[1:]:
    rows = defaultdict(list)
    for l in open(path):
        p = l.split()
        if len(p) < 10: continue
        name, mode, g = p[0], p[1], p[2]
        v = [float(x) for x in p[3:]]
        rows[(name, mode, g)].append(st.median(v[-15:]))
    print(path)
    for (name, mode, g), s in rows.items():
        slow = sum(1 for x in s if x > 6.5)
        print(f'  {name:8s} {mode:9s} {g:6s} n={len(s):2d}  slow {slow:2d}/{len(s):2d}  steady median {st.median(s):5.2f} ms  min..max {min(s):5.2f}..{max(s):5.2f}')
