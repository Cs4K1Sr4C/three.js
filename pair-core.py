#!/usr/bin/env python3
# usage: pair-core.py <unfixed.jsonl> <fixed.jsonl>   ( bench-bvh2.mjs mesh, rows in the same order: the rounds alternate unfixed/fixed )
import json, sys, collections, statistics as st
a = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
b = [json.loads(l) for l in open(sys.argv[2]) if l.strip()]
g = collections.defaultdict(list)
for x, y in zip(a, b):
    assert (x['geom'], x['tris'], x['mode']) == (y['geom'], y['tris'], y['mode'])
    g[(x['geom'], int(x['tris']))].append((x, y))
print('%-8s %8s | %10s %10s | %9s %9s %9s | %s' % ('geom', 'tris', 'unfixed ns', 'fixed ns', 'ratio f/u', 'min f/u', 'worst', 'hits'))
for key in sorted(g):
    p = g[key]
    um = st.median([x['medianNs'] for x, y in p]); fm = st.median([y['medianNs'] for x, y in p])
    per = [y['medianNs'] / x['medianNs'] for x, y in p]
    print('%-8s %8d | %10.0f %10.0f | %9.3f %9.3f %9.3f | %s' % (key[0], key[1], um, fm, fm / um, min(y['minNs'] for x, y in p) / min(x['minNs'] for x, y in p), max(per), 'ok' if all(x['hitsSum'] == y['hitsSum'] for x, y in p) else 'DIFF'))
