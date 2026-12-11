import json, sys, statistics as st
# R21: ratios of the runs of the four copies ( orig, orig2 = the control, cand, cand2 ) from the median of the rounds
#   usage: analyze-rounds.py <jsonl> <keys comma list> [baseline variant=orig]
#   med  = ratio of the medians of the rounds ( every row of the file is the median of 15 calls of one process )
#   fast = ratio of the medians over the rounds of the fastest call of each process ( less sensitive to one lucky call than the fastest of all )
#   wins = rounds in which the version is faster than the baseline of the same round
path = sys.argv[1]
keys = sys.argv[2].split(',')
base = sys.argv[3] if len(sys.argv) > 3 else 'orig'
rows = [json.loads(l) for l in open(path) if l.strip()]
groups = {}
for r in rows:
	groups.setdefault(tuple(r[x] for x in keys), {}).setdefault(r['variant'], []).append(r)
variants = sorted({r['variant'] for r in rows}, key=lambda v: (v != base, v))
print(' | '.join(keys) + ' | ' + ' | '.join(f'{v}/{base} med, fast, wins' for v in variants if v != base) + ' | rounds')
for k in sorted(groups):
	g = groups[k]
	b = {r['round']: r['median'] for r in g[base]}
	bmed = st.median(b.values())
	bfast = st.median(r['min'] for r in g[base])
	cells = []
	for v in variants:
		if v == base: continue
		vs = {r['round']: r['median'] for r in g[v]}
		vmed = st.median(vs.values())
		vfast = st.median(r['min'] for r in g[v])
		wins = sum(1 for rd in vs if rd in b and vs[rd] < b[rd])
		cells.append(f'{bmed / vmed:.2f}x, {bfast / vfast:.2f}x, {wins}/{len(vs)}')
	print(' | '.join(str(x) for x in k) + ' | ' + ' | '.join(cells) + ' | ' + str(len(b)))
