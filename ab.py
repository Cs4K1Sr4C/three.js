import json, sys, collections
def load(f):
	rows = collections.OrderedDict()
	for l in open(f):
		l = l.strip()
		if not l: continue
		r = json.loads(l)
		rows.setdefault(r['key'], {})[r['mode']] = r
	return rows
def fmt(x, d = 1):
	if x is None: return '-'
	if abs(x) >= 1e6: return f'{x/1e6:.2f}M'
	if abs(x) >= 1e4: return f'{x/1e3:.1f}k'
	return f'{x:.{d}f}'
dev = load(sys.argv[1]); br = load(sys.argv[2])
print(f"{'key':58} {'dev cl':>9} {'new cl':>9} {'dev pol':>9} {'new pol':>9} {'fl':>9} {'devB':>9} {'newB':>9} {'flB':>9}")
for k, m in br.items():
	d = dev.get(k, {})
	c = m.get('clean', {}); p = m.get('polluted', {}); dc = d.get('clean', {}); dp = d.get('polluted', {})
	t = c.get('type') or p.get('type')
	if t == 'time':
		per = lambda r: (r.get('nsPerOp') / r.get('nsPerUnit')) if r.get('nsPerUnit') else 1
		fb = dc.get('floorBytesPerOp')
		print(f"{k[:58]:58} {fmt(dc.get('nsPerUnit')):>9} {fmt(c.get('nsPerUnit')):>9} {fmt(dp.get('nsPerUnit')):>9} {fmt(p.get('nsPerUnit')):>9} {fmt(dc.get('floorNsPerUnit')):>9} {fmt(dc.get('bytesPerUnit')):>9} {fmt(c.get('bytesPerUnit')):>9} {fmt(fb/per(dc) if fb is not None else None):>9}" + (f"  ERR {c.get('error') or p.get('error')}" if (c.get('error') or p.get('error')) else ''))
	elif t == 'retained':
		print(f"{k[:58]:58} retained dev {fmt(dc.get('bytesRetained'))} new {fmt(c.get('bytesRetained'))}")
	elif t == 'repro':
		print(f"{k[:58]:58} REPRO dev {dc.get('reproduced')} new {c.get('reproduced')} / polluted dev {dp.get('reproduced')} new {p.get('reproduced')}  {json.dumps(c.get('seen') or c.get('error') or c.get('detail'))[:120]}")
	else:
		print(k, c.get('error') or c, p.get('error') or '')
