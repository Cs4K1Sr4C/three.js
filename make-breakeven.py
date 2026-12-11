# usage: python3 make-breakeven.py > breakeven-final.txt
# The build time divided by the time that one raycast saves: out-final-clean.jsonl ( median of the 5 rounds of Mesh minus median of BVHMesh ) and build-small-4.jsonl ( median of the 3 rounds ).
import collections, json, os, statistics

HERE = os.path.dirname( os.path.abspath( __file__ ) )


def load( name ): return [ json.loads( l ) for l in open( os.path.join( HERE, name ) ) if l.startswith( '{' ) ]


by = collections.defaultdict( lambda: { 'mesh': [], 'bvh': [] } )
for r in load( 'out-final-clean.jsonl' ):

	if r[ 'variant' ] in ( 'mesh', 'bvh' ): by[ ( r[ 'geom' ], r[ 'tris' ] ) ][ r[ 'variant' ] ].append( r[ 'medianNs' ] )

small = collections.defaultdict( list )
for r in load( 'build-small-4.jsonl' ): small[ ( r[ 'geom' ], r[ 'tris' ] ) ].append( r )

print( 'geom        tris    mesh ns     bvh ns  saved ns |  first ms  builds 2-21 ms  later ms |  raycasts (first)  raycasts (later)' )
for g in ( 'sphere', 'terrain', 'soup', 'soupbig' ):

	for k in sorted( [ k for k in small if k[ 0 ] == g ], key = lambda k: k[ 1 ] ):

		m, b = statistics.median( by[ k ][ 'mesh' ] ), statistics.median( by[ k ][ 'bvh' ] )
		v = small[ k ]
		cold, early, late = ( statistics.median( x[ f ] for x in v ) for f in ( 'coldMs', 'earlyMedianMs', 'lateMedianMs' ) )
		print( '%-8s %7d %10d %10d %9d | %9.2f %15.2f %9.3f | %18.0f %17.0f' % ( g, k[ 1 ], m, b, m - b, cold, early, late, cold * 1e6 / ( m - b ), late * 1e6 / ( m - b ) ) )
