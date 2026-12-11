#!/usr/bin/env python3
# usage: make-r19-tables.py <dev1.jsonl[,dev2.jsonl]> <new1.jsonl[,new2.jsonl]>
# prints the text tables and the Mermaid charts of the pull request from the paired A/B records ( median over the rounds )
# Several files of one side are concatenated; a key that occurs in more than one file takes the records of all of them.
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


def rounds( k, mode ):

	a, b = [ r[ 'nsPerOp' ] for r in dev[ k ][ mode ] ], [ r[ 'nsPerOp' ] for r in new[ k ][ mode ] ]
	return [ y / x for x, y in zip( a, b ) ]


def noisy( k, mode ):

	rr = rounds( k, mode )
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
	if r >= 1:

		if r >= 1e4: return '%.1e' % r + 'x'
		if r >= 100: return '%.0fx' % r
		return '%.1fx' % r if r < 10 else '%.0fx' % r

	return '%.2fx slower' % ( 1 / r )


BOX = [
	( 'Box3.applyMatrix4 rotation, scale and translation', 'Box3.applyMatrix4(), rotation, scale and translation', 'applyMatrix4 TRS' ),
	( 'Box3.applyMatrix4 scale and translation only', 'Box3.applyMatrix4(), scale and translation', 'applyMatrix4 S+T' ),
	( 'Box3.setFromObject 10000 meshes in a tree', 'Box3.setFromObject(), 10,000 meshes', 'setFromObject' ),
	( 'InstancedMesh.computeBoundingBox 100000 instances', 'InstancedMesh.computeBoundingBox(), 100k instances', 'Instanced' ),
]

BOXCTRL = [
	( 'Box3.applyMatrix4 perspective matrix (corner path, unchanged)', 'Box3.applyMatrix4(), perspective matrix (control)' ),
]

GATHER = [
	( 'toNonIndexed grid 300k triangles, position f32 + normal f32 + uv f32', 'toNonIndexed(), 300k triangles, Float32 position, normal, uv', 'f32' ),
	( 'toNonIndexed grid 300k triangles, position i16n + normal f32 + uv f32', 'toNonIndexed(), position Int16 normalized', 'i16n' ),
	( 'toNonIndexed grid 300k triangles, position itl + normal f32 + uv f32', 'toNonIndexed(), position interleaved', 'interleaved' ),
	( 'toNonIndexed grid 300k triangles, position f64 + normal f32 + uv f32', 'toNonIndexed(), position Float64', 'f64' ),
	( 'toNonIndexed grid 300k triangles, position f32 + tangent f32 x4 + color u8 x4 (items of 3, 4 and 1 words)', 'toNonIndexed(), position, tangent x4, color Uint8 x4', 'mixed' ),
	( 'toNonIndexed 10k triangles, position f32 + normal f32 + uv f32 (small geometry)', 'toNonIndexed(), 10k triangles (small geometry)', 'small' ),
]

DELTA = [
	( 'Scene.updateMatrixWorld 100000 3D objects that do not move, scene flagged', 'updateMatrixWorld(), 100k static objects, scene flagged' ),
	( 'Scene.updateMatrixWorld 100000 3D objects that do not move (matrixAutoUpdate false on all), scene flagged', 'same, matrixAutoUpdate false on all objects' ),
	( 'Scene.updateMatrixWorld 100000 static + 1000 moving 3D objects, static group flagged', '100k static + 1000 moving, static group flagged' ),
	( 'Scene.updateMatrixWorld 100000 static (matrixAutoUpdate false on all) + 1000 moving 3D objects, static group flagged', 'same, matrixAutoUpdate false on the static objects' ),
]

DELTACTRL = [
	( 'Scene.updateMatrixWorld 100000 3D objects, flag never set (cost of the new check)', 'updateMatrixWorld(), 100k objects, flag never set' ),
	( 'Scene.updateMatrixWorld 2000 3D objects, flag never set (cost of the new check)', 'updateMatrixWorld(), 2000 objects, flag never set' ),
	( 'Scene.updateMatrixWorld 20000 3D objects that all move, flag never set', 'updateMatrixWorld(), 20,000 objects that all move' ),
]


def present( rows ):

	return [ r for r in rows if r[ 0 ] in dev and r[ 0 ] in new ]


def table( rows, bytes_ = True ):

	rows = present( rows )
	if not rows: return '(no rows)'
	W = max( len( r[ 1 ] ) for r in rows )
	head = '%-*s | %9s %9s %7s | %9s %9s %7s' % ( W, '', 'clean dev', 'clean PR', '', 'poll. dev', 'poll. PR', '' )
	if bytes_: head += ' | %9s %9s' % ( 'alloc dev', 'alloc PR' )
	out = [ head ]
	for r in rows:

		k, label = r[ 0 ], r[ 1 ]
		cd, cn = med( k, dev, 'clean', 'nsPerOp' ), med( k, new, 'clean', 'nsPerOp' )
		pd, pn = med( k, dev, 'polluted', 'nsPerOp' ), med( k, new, 'polluted', 'nsPerOp' )
		line = '%-*s | %9s %9s %7s | %9s %9s %7s' % ( W, label, t( cd ), t( cn ), f( cd, cn, noisy( k, 'clean' ) ), t( pd ), t( pn ), f( pd, pn, noisy( k, 'polluted' ) ) )
		if bytes_:

			bd, bn = med( k, dev, 'polluted', 'bytesPerOp' ), med( k, new, 'polluted', 'bytesPerOp' )
			line += ' | %9s %9s' % ( b( bd ), b( bn ) )

		out.append( line )

	return '\n'.join( out )


def rounds_table( rows ):

	rows = present( rows )
	out = []
	for r in rows:

		k = r[ 0 ]
		out.append( '%-60s clean %s | polluted %s' % ( r[ 1 ][ :60 ], ' '.join( '%.2f' % x for x in rounds( k, 'clean' ) ), ' '.join( '%.2f' % x for x in rounds( k, 'polluted' ) ) ) )

	return '\n'.join( out )


print( '### TABLE box' ); print( table( BOX ) ); print()
print( '### TABLE box control' ); print( table( BOXCTRL ) ); print()
print( '### TABLE gather' ); print( table( GATHER ) ); print()
print( '### TABLE scenes' ); print( table( DELTA, False ) ); print()
print( '### TABLE scene controls' ); print( table( DELTACTRL, False ) ); print()

# the same rows of the scene tables measured after a garbage collection
GC = [ ( k + ', after a garbage collection', l + ', after a garbage collection' ) for k, l in DELTA + DELTACTRL ]
if any( k in dev and k in new for k, _ in GC ):

	print( '### TABLE scenes after gc' ); print( table( GC, False ) ); print()

print( '### ROUNDS ( PR / dev per paired round )' )
print( rounds_table( BOX + BOXCTRL + GATHER + DELTA + DELTACTRL + [ ( a, a ) for a, _ in GC ] ) ); print()

MAIN = present( BOX + GATHER )

for mode in ( 'clean', 'polluted' ):

	cats = [ '"%s"' % r[ 2 ] for r in MAIN ]
	vals = [ round( 100.0 * med( r[ 0 ], new, mode, 'nsPerOp' ) / med( r[ 0 ], dev, mode, 'nsPerOp' ), 1 ) for r in MAIN ]
	print( '### MERMAID time %s' % mode )
	print( 'xychart-beta' )
	print( '  title "%s process: time of this PR as a percentage of dev ( lower is better )"' % ( 'Clean' if mode == 'clean' else 'Polluted' ) )
	print( '  x-axis [%s]' % ', '.join( cats ) )
	print( '  y-axis "percent of dev" 0 --> %d' % ( 10 * ( int( max( vals ) / 10 ) + 1 ) + ( 10 if max( vals ) > 100 else 0 ) ) )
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
