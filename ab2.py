import json, sys, collections, statistics
def load(f):
	rows = collections.OrderedDict()
	for l in open(f):
		l = l.strip()
		if not l: continue
		r = json.loads(l)
		rows.setdefault(r['key'], {}).setdefault(r['mode'], []).append(r)
	return rows
def med(rs, f):
	v = [r[f] for r in rs if r.get(f) is not None and not r.get('error')]
	return statistics.median(v) if v else None
def fmt(x, d = 1):
	if x is None: return '-'
	if abs(x) >= 1e6: return f'{x/1e6:.2f}M'
	if abs(x) >= 1e4: return f'{x/1e3:.1f}k'
	return f'{x:.{d}f}'
def ratio(a, b):
	return f'{b / a * 100:5.0f}%' if a and b is not None else '    -'
base = load(sys.argv[1]); cand = load(sys.argv[2])
print(f"{'key':64} {'base cl':>8} {'cand cl':>8} {'c/b':>6} | {'base pol':>8} {'cand pol':>8} {'c/b':>6} | {'B/unit base':>11} {'cand':>8}")
for k, m in cand.items():
	b = base.get(k, {})
	bc, cc = med(b.get('clean', []), 'nsPerUnit'), med(m.get('clean', []), 'nsPerUnit')
	bp, cp = med(b.get('polluted', []), 'nsPerUnit'), med(m.get('polluted', []), 'nsPerUnit')
	bb, cb = med(b.get('polluted', []), 'bytesPerUnit'), med(m.get('polluted', []), 'bytesPerUnit')
	print(f"{k.split('|', 1)[1][:64]:64} {fmt(bc):>8} {fmt(cc):>8} {ratio(bc, cc):>6} | {fmt(bp):>8} {fmt(cp):>8} {ratio(bp, cp):>6} | {fmt(bb, 2):>11} {fmt(cb, 2):>8}")
