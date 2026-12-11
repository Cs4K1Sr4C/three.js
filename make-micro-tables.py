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

# the same records as the text table of the pull request ( median of the rounds; "noise" = the paired rounds do not agree on the direction )
print()


def tm( ns ):

	if ns >= 1e6: return '%.2f ms' % ( ns / 1e6 )
	if ns >= 1e3: return '%.2f us' % ( ns / 1e3 )
	return '%.1f ns' % ns if ns < 100 else '%.0f ns' % ns


def fr( x ):

	if x[ 'lo' ] <= 1.0 <= x[ 'hi' ]: return 'noise'
	r = x[ 'b' ] / x[ 'c' ]
	if 0.95 <= r <= 1.05: return 'same'
	if r >= 1: return '%.1fx' % r if r < 10 else '%.0fx' % r
	return '%.2fx slower' % ( 1 / r )


W = max( len( k ) for k in keys )
print( '%-*s | %9s %9s %6s | %9s %9s %6s' % ( W, '', 'clean dev', 'clean PR', '', 'poll. dev', 'poll. PR', '' ) )
for k in keys:

	c, p = rows[ ( k, 'clean' ) ], rows[ ( k, 'polluted' ) ]
	print( '%-*s | %9s %9s %6s | %9s %9s %6s' % ( W, k, tm( c[ 'b' ] ), tm( c[ 'c' ] ), fr( c ), tm( p[ 'b' ] ), tm( p[ 'c' ] ), fr( p ) ) )
