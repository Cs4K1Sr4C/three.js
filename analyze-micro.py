import json, sys, statistics as st
from collections import defaultdict
path = sys.argv[1]
keys = sys.argv[2].split(',')   # grouping keys besides variant, e.g. kind,mode,N
rows = [json.loads(l) for l in open(path) if l.strip()]
g = defaultdict(lambda: defaultdict(list))
chk = defaultdict(lambda: defaultdict(set))
for r in rows:
    k = tuple(r[x] for x in keys)
    g[k][r['variant']].append((r['round'], r['median'], r['min']))
    if 'checksum' in r: chk[k][r['variant']].add(r['checksum'])
print(' | '.join(keys), '| orig med (min) | cand med (min) | ratio med | ratio min | rounds cand<orig | checksum')
for k in sorted(g):
    o = g[k]['orig']; c = g[k]['cand']
    om = st.median([x[1] for x in o]); cm = st.median([x[1] for x in c])
    omin = min(x[2] for x in o); cmin = min(x[2] for x in c)
    by = defaultdict(dict)
    for rd, m, mi in o: by[rd]['o'] = m
    for rd, m, mi in c: by[rd]['c'] = m
    wins = sum(1 for rd in by if 'o' in by[rd] and 'c' in by[rd] and by[rd]['c'] < by[rd]['o'])
    n = sum(1 for rd in by if 'o' in by[rd] and 'c' in by[rd])
    same = 'equal' if chk[k]['orig'] == chk[k]['cand'] else ('DIFF %s vs %s' % (sorted(chk[k]['orig']), sorted(chk[k]['cand'])))
    print(' | '.join(str(x) for x in k), '| %.3f (%.3f) | %.3f (%.3f) | %.2fx | %.2fx | %d/%d | %s' % (om, omin, cm, cmin, om/cm, omin/cmin, wins, n, same))
