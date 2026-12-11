import json, sys, statistics as st
from collections import defaultdict
path=sys.argv[1]; field=sys.argv[2] if len(sys.argv)>2 else 'totalMs'
rows=[json.loads(l) for l in open(path) if l.strip()]
g=defaultdict(lambda: defaultdict(list))
for r in rows: g[r['asset']][r['label']].append(r[field])
print('asset | base med (min) | cand med (min) | ratio med | ratio min | n')
for a,d in g.items():
    b=d['base']; c=d['cand']
    if not b or not c: continue
    print('%s | %.1f (%.1f) | %.1f (%.1f) | %.2fx | %.2fx | %d/%d'%(a,st.median(b),min(b),st.median(c),min(c),st.median(b)/st.median(c),min(b)/min(c),len(b),len(c)))
