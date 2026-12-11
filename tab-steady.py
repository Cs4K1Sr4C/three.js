import statistics as st, sys
from collections import defaultdict
rows = defaultdict(list)
for l in open(sys.argv[1]):
    p = l.split()
    if len(p) < 10: continue
    side, mode, g = p[0], p[1], p[2]
    v = [float(x) for x in p[3:]]
    steady = st.median(v[-15:])           # median of the last 15 of 40 timed calls
    warm = sum(v[:15])                    # time of the first 15 calls
    rows[(mode, g, side)].append((steady, warm))
print('mode      state  side  n   slow(>6.5ms)   steady median   steady min..max     first 15 calls median')
for mode in ('clean', 'polluted'):
    for g in ('fresh', 'gc'):
        for side in ('base', 'cand'):
            r = rows[(mode, g, side)]
            if not r: continue
            s = [x[0] for x in r]; w = [x[1] for x in r]
            slow = sum(1 for x in s if x > 6.5)
            print(f'{mode:9s} {g:6s} {side:5s} {len(r):2d}  {slow:2d}/{len(r):2d}          {st.median(s):5.2f} ms       {min(s):5.2f}..{max(s):5.2f}        {st.median(w):6.1f} ms')
