import json, sys, statistics as st
# usage: analyze-multi.py <jsonl> <keys comma list> [baseline variant=orig]
path = sys.argv[1]
keys = sys.argv[2].split(',')
base = sys.argv[3] if len(sys.argv) > 3 else 'orig'
rows = [json.loads(l) for l in open(path) if l.strip()]
groups = {}
for r in rows:
    k = tuple(r[x] for x in keys)
    groups.setdefault(k, {}).setdefault(r['variant'], []).append(r)
variants = sorted({r['variant'] for r in rows}, key=lambda v: (v != base, v))
print(' | '.join(keys) + ' | ' + ' | '.join(f'{v} med (min)' for v in variants) + ' | ' + ' | '.join(f'{v}/{base} med,min,wins' for v in variants if v != base) + ' | checksum')
for k in sorted(groups):
    g = groups[k]
    cells = []
    for v in variants:
        ms = [r['median'] for r in g.get(v, [])]
        mn = [r['min'] for r in g.get(v, [])]
        cells.append(f'{st.median(ms):.3f} ({min(mn):.3f})' if ms else '-')
    ratios = []
    b = {r['round']: r['median'] for r in g.get(base, [])}
    bmin = min(r['min'] for r in g.get(base, []))
    bmed = st.median([r['median'] for r in g.get(base, [])])
    for v in variants:
        if v == base: continue
        vs = {r['round']: r['median'] for r in g.get(v, [])}
        vmed = st.median(vs.values()); vmin = min(r['min'] for r in g[v])
        wins = sum(1 for rd in vs if rd in b and vs[rd] < b[rd])
        ratios.append(f'{bmed / vmed:.2f}x, {bmin / vmin:.2f}x, {wins}/{len(vs)}')
    cs = {r.get('checksum', r.get('identity')) for v in g for r in g[v]}
    print(' | '.join(str(x) for x in k) + ' | ' + ' | '.join(cells) + ' | ' + ' | '.join(ratios) + ' | ' + ('equal' if len(cs) == 1 else 'DIFFERENT ' + str(cs)))
