import json, statistics as st
from collections import defaultdict
# Tables of the three prototypes that were measured and not shipped ( run-protos.sh ): medians over the rounds and the ratio of every round.
def rows(path): return [json.loads(l) for l in open(path) if l.strip()]
print('proto-umw.jsonl: Scene.updateMatrixWorld() of 20,000 objects, ns per object ( median of the rounds ); A, B = per-object change detection; ratio = variant / dev, per round in brackets')
r = rows('proto-umw.jsonl'); g = defaultdict(dict)
for x in r: g[( x['shape'], x['FRAC'], x['round'] )][x['variant']] = x
ks = sorted({( s, f ) for s, f, _ in g})
print('%-6s %-6s %8s %8s %8s   %-34s %-34s  checksums' % ( 'shape', 'moving', 'dev', 'A', 'B', 'A / dev', 'B / dev' ))
for s, f in ks:
    rr = sorted( rn for ss, ff, rn in g if ss == s and ff == f )
    med = lambda v: st.median( g[( s, f, rn )][v]['nsPerObject'] for rn in rr )
    ra = [ g[( s, f, rn )]['A']['nsPerObject'] / g[( s, f, rn )]['dev']['nsPerObject'] for rn in rr ]
    rb = [ g[( s, f, rn )]['B']['nsPerObject'] / g[( s, f, rn )]['dev']['nsPerObject'] for rn in rr ]
    same = all( g[( s, f, rn )]['A']['sum'] == g[( s, f, rn )]['dev']['sum'] == g[( s, f, rn )]['B']['sum'] for rn in rr )
    print('%-6s %5.0f %% %8.1f %8.1f %8.1f   %-34s %-34s  %s' % ( s, f * 100, med( 'dev' ), med( 'A' ), med( 'B' ),
        '%.2f ( %s )' % ( st.median( ra ), ' '.join( '%.2f' % q for q in ra ) ), '%.2f ( %s )' % ( st.median( rb ), ' '.join( '%.2f' % q for q in rb ) ), 'equal' if same else 'DIFFERENT' ))
print()
print('proto-pages.jsonl: world matrices of 20,000 objects, ns per object ( median of the rounds ); A = dev traversal, B1 / B2 = the transforms live in pages ( full 4x4 / affine ),')
print('C = the objects stay authoritative: gather into the pages, kernel, scatter back; classes = number of different classes of the objects; differences against A in the world matrices: B1 / B2')
r = rows('proto-pages.jsonl'); g = defaultdict(list)
for x in r: g[( x['mode'], x['classes'] )].append( x )
print('%-9s %-7s %8s %8s %8s %8s   %8s %8s %8s   %s' % ( 'mode', 'classes', 'A', 'B1', 'B2', 'C', 'A / B1', 'A / B2', 'A / C', 'differences' ))
for ( m, c ), xs in sorted( g.items(), key = lambda kv: ( kv[0][0] != 'clean', kv[0][1] ) ):
    med = lambda k: st.median( x[k] for x in xs )
    a, b1, b2, cc = med( 'A_ns_per_object' ), med( 'B1_ns_per_object' ), med( 'B2_ns_per_object' ), med( 'C_ns_per_object' )
    d = sum( x['differentElementsB1'] + x['differentElementsB2'] for x in xs )
    print('%-9s %-7d %8.1f %8.1f %8.1f %8.1f   %7.1fx %7.1fx %7.2fx   %d  ( %d rounds )' % ( m, c, a, b1, b2, cc, a / b1, a / b2, a / cc, d, len( xs ) ))
print()
print('proto-sphere.jsonl: Sphere.applyMatrix4() of one sphere, ns per call ( median of the rounds )')
r = rows('proto-sphere.jsonl'); g = defaultdict(list)
for x in r: g[x['variant']].append( x )
for v in ( 'dev', 'affine' ): print('  %-7s %6.1f ns   bit identical: %s   rounds: %s' % ( v, st.median( x['nsPerOp'] for x in g[v] ), all( x['bitIdentical'] for x in g[v] ), ' '.join( '%.1f' % x['nsPerOp'] for x in g[v] ) ))
