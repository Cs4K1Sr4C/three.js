#!/usr/bin/env python3
# usage: make-b2-tables.py <dev1.jsonl[,dev2.jsonl]> <new1.jsonl[,new2.jsonl]>
# prints the text tables and the Mermaid charts of the pull request from the paired A/B records ( median over the rounds )
import collections, json, statistics, sys


def load( files ):

	rows = collections.OrderedDict()
	for f in files:

		for l in open( f ):

			l = l.strip()
			if not l.startswith( '{' ): continue
			r = json.loads( l )
			if r.get( 'error' ) or 'nsPerOp' not in r: continue
			rows.setdefault( r[ 'key' ].split( '|', 1 )[ -1 ], {} ).setdefault( r[ 'mode' ], [] ).append( r )

	return rows


dev, new = load( sys.argv[ 1 ].split( ',' ) ), load( sys.argv[ 2 ].split( ',' ) )


def med( k, side, mode, field ):

	v = [ r[ field ] for r in side[ k ][ mode ] if r.get( field ) is not None ]
	return statistics.median( v ) if v else None


def noisy( k, mode ):

	a, b = [ r[ 'nsPerOp' ] for r in dev[ k ][ mode ] ], [ r[ 'nsPerOp' ] for r in new[ k ][ mode ] ]
	rr = [ y / x for x, y in zip( a, b ) ]
	return min( rr ) <= 1.0 <= max( rr )


def t( ns ):

	if ns is None: return '-'
	if ns >= 1e6: return '%.2f ms' % ( ns / 1e6 ) if ns < 1e7 else '%.1f ms' % ( ns / 1e6 )
	if ns >= 1e3: return '%.1f us' % ( ns / 1e3 )
	return '%.1f ns' % ns


def b( x ):

	if x is None: return '-'
	if x < 1: return 'none'
	if x >= 1e6: return '%.2f MB' % ( x / 1e6 )
	if x >= 1e4: return '%.1f KB' % ( x / 1e3 )
	if x >= 1e3: return '%.2f KB' % ( x / 1e3 )
	return '%d B' % round( x )


def f( a, c, nz = False ):

	if a is None or c is None or c == 0: return '-'
	if nz: return 'noise'
	r = a / c
	if 0.95 <= r <= 1.05: return 'same'
	if r >= 1: return '%.1fx' % r if r < 10 else '%.0fx' % r
	return '%.2fx slower' % ( 1 / r )


MAIN = [
	( 'Mesh.raycast indexed u32 f32 180000 tris', 'Mesh.raycast(), indexed Uint32, Float32, 180k triangles', 'Mesh u32' ),
	( 'Mesh.raycast indexed u16 f32 80000 tris', 'Mesh.raycast(), indexed Uint16, Float32, 80k triangles', 'Mesh u16' ),
	( 'Mesh.raycast non-indexed f32 120000 tris', 'Mesh.raycast(), non-indexed, Float32, 120k triangles', 'Mesh flat' ),
	( 'Mesh.raycast indexed f32 two materials 180000 tris', 'Mesh.raycast(), two materials, 180k triangles', 'Mesh 2 mat' ),
	( 'Mesh.raycast 20x20 grid, every ray hits 2 triangles (hit path)', 'Raycaster.intersectObject(), 800 triangles, one hit', 'hit path' ),
	( 'Line.raycast f32 200000 points', 'Line.raycast(), Float32, 200k points', 'Line' ),
	( 'Line.raycast indexed f32 200000 points', 'Line.raycast(), indexed, 200k points', 'Line idx' ),
	( 'LineSegments.raycast f32 200000 points', 'LineSegments.raycast(), 200k points', 'LineSeg' ),
	( 'LineLoop.raycast f32 200000 points', 'LineLoop.raycast(), 200k points', 'LineLoop' ),
	( 'Points.raycast f32 500000 points', 'Points.raycast(), Float32, 500k points', 'Points' ),
	( 'Points.raycast indexed f32 500000 points', 'Points.raycast(), indexed, 500k points', 'Points idx' ),
	( 'Line.computeLineDistances f32 200000 points', 'Line.computeLineDistances(), Float32, 200k points', 'LD Line' ),
	( 'LineSegments.computeLineDistances f32 200000 points', 'LineSegments.computeLineDistances(), Float32, 200k points', 'LD Seg' ),
	( 'generateUUID', 'MathUtils.generateUUID()', 'UUID' ),
]

OTHER = [
	( 'Mesh.raycast indexed u32 f64 180000 tris', 'Mesh.raycast(), Float64 positions, 180k triangles' ),
	( 'Mesh.raycast indexed u32 i16n 180000 tris', 'Mesh.raycast(), Int16 normalized positions' ),
	( 'Mesh.raycast indexed u32 u16n 80000 tris', 'Mesh.raycast(), Uint16 normalized, 80k triangles' ),
	( 'Mesh.raycast indexed u32 itl 180000 tris', 'Mesh.raycast(), interleaved positions' ),
	( 'Mesh.raycast non-indexed i16n 120000 tris', 'Mesh.raycast(), non-indexed, Int16 normalized' ),
	( 'Mesh.raycast indexed f32 with morph target 180000 tris', 'Mesh.raycast(), Float32 with a morph target' ),
	( 'Line.raycast i16n 200000 points', 'Line.raycast(), Int16 normalized, 200k points' ),
	( 'Points.raycast i16n 500000 points', 'Points.raycast(), Int16 normalized, 500k points' ),
	( 'Line.computeLineDistances i16n 200000 points', 'Line.computeLineDistances(), Int16 normalized' ),
	( 'LineSegments.computeLineDistances i16n 200000 points', 'LineSegments.computeLineDistances(), Int16 normalized' ),
]


def table( rows ):

	W = max( len( r[ 1 ] ) for r in rows )
	out = [ '%-*s | %9s %9s %6s | %9s %9s %6s | %9s %9s' % ( W, '', 'clean dev', 'clean PR', '', 'poll. dev', 'poll. PR', '', 'alloc dev', 'alloc PR' ) ]
	for r in rows:

		k, label = r[ 0 ], r[ 1 ]
		cd, cn = med( k, dev, 'clean', 'nsPerOp' ), med( k, new, 'clean', 'nsPerOp' )
		pd, pn = med( k, dev, 'polluted', 'nsPerOp' ), med( k, new, 'polluted', 'nsPerOp' )
		bd, bn = med( k, dev, 'polluted', 'bytesPerOp' ), med( k, new, 'polluted', 'bytesPerOp' )
		out.append( '%-*s | %9s %9s %6s | %9s %9s %6s | %9s %9s' % ( W, label, t( cd ), t( cn ), f( cd, cn, noisy( k, 'clean' ) ), t( pd ), t( pn ), f( pd, pn, noisy( k, 'polluted' ) ), b( bd ), b( bn ) ) )

	return '\n'.join( out )


print( '### TABLE main' ); print( table( MAIN ) ); print()
print( '### TABLE other' ); print( table( OTHER ) ); print()

for mode in ( 'clean', 'polluted' ):

	cats = [ '"%s"' % r[ 2 ] for r in MAIN ]
	vals = [ round( 100.0 * med( r[ 0 ], new, mode, 'nsPerOp' ) / med( r[ 0 ], dev, mode, 'nsPerOp' ), 1 ) for r in MAIN ]
	print( '### MERMAID time %s' % mode )
	print( 'xychart-beta' )
	print( '  title "%s process: time of this PR as a percentage of dev ( lower is better )"' % ( 'Clean' if mode == 'clean' else 'Polluted' ) )
	print( '  x-axis [%s]' % ', '.join( cats ) )
	print( '  y-axis "percent of dev" 0 --> 110' )
	print( '  bar [%s]' % ', '.join( str( v ) for v in vals ) )
	print()

cats = [ '"%s"' % r[ 2 ] for r in MAIN ]
vals = [ round( 100.0 * med( r[ 0 ], new, 'polluted', 'bytesPerOp' ) / med( r[ 0 ], dev, 'polluted', 'bytesPerOp' ), 1 ) for r in MAIN ]
print( '### MERMAID bytes' )
print( 'xychart-beta' )
print( '  title "Polluted process: memory allocated per call, this PR as a percentage of dev ( lower is better )"' )
print( '  x-axis [%s]' % ', '.join( cats ) )
print( '  y-axis "percent of dev" 0 --> 110' )
print( '  bar [%s]' % ', '.join( str( v ) for v in vals ) )
