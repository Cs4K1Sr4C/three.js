import json, statistics, sys
prefix = sys.argv[1]
base = [json.loads(l) for l in open(prefix + '-base.jsonl')]
cand = [json.loads(l) for l in open(prefix + '-cand.jsonl')]
assert len(base) == len(cand)
keys = []
for r in base:
    if r['key'] not in keys: keys.append(r['key'])
def fmt(ns):
    if ns < 1000: return f'{ns:.0f} ns' if ns >= 100 else f'{ns:.1f} ns'
    if ns < 1e6: return f'{ns/1000:.2f} us' if ns < 1e4 else f'{ns/1000:.1f} us'
    return f'{ns/1e6:.2f} ms'
rows = {}
for k in keys:
    for mode in ('clean', 'polluted'):
        b = [r for r in base if r['key'] == k and r['mode'] == mode]
        c = [r for r in cand if r['key'] == k and r['mode'] == mode]
        assert len(b) == len(c)
        ratios = [ci['nsPerCall'] / bi['nsPerCall'] for bi, ci in zip(b, c)]
        rows[(k, mode)] = dict(b=statistics.median(r['nsPerCall'] for r in b), c=statistics.median(r['nsPerCall'] for r in c),
                               lo=min(ratios), md=statistics.median(ratios), hi=max(ratios), ratios=ratios,
                               sb=statistics.median(r['spread'] for r in b), sc=statistics.median(r['spread'] for r in c))
print('| key | mode | dev | PR | per-round PR/dev: min - median - max | per-round ratios | median spread within a process ( dev / PR ) |')
for k in keys:
    for mode in ('clean', 'polluted'):
        x = rows[(k, mode)]
        print(f"| {k} | {mode} | {fmt(x['b'])} | {fmt(x['c'])} | {x['lo']:.2f} - {x['md']:.2f} - {x['hi']:.2f} | {' '.join(f'{v:.2f}' for v in x['ratios'])} | {x['sb']*100:.0f} % / {x['sc']*100:.0f} % |")
