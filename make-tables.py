#!/usr/bin/env python3
# usage: make-pr-tables.py <dev.jsonl> <new.jsonl>
# prints the text tables, the text bar diagram and the Mermaid charts of the PR from the paired A/B records
import json, sys, collections

def load( f ):

	rows = collections.OrderedDict()
	for l in open( f ):

		l = l.strip()
		if not l: continue
		r = json.loads( l )
		rows.setdefault( r[ 'key' ], {} )[ r[ 'mode' ] ] = r

	return rows

dev = load( sys.argv[ 1 ] ); new = load( sys.argv[ 2 ] )

def t( ns ):

	if ns is None: return '-'
	if ns >= 1e6: return '%.2f ms' % ( ns / 1e6 ) if ns < 1e7 else '%.1f ms' % ( ns / 1e6 )
	if ns >= 1e3: return '%.1f us' % ( ns / 1e3 )
	return '%.1f ns' % ns

def b( x ):

	if x is None: return '-'
	if x < 64: return 'none'
	if x >= 1e6: return '%.2f MB' % ( x / 1e6 )
	if x >= 1e3: return '%.1f KB' % ( x / 1e3 )
	return '%d B' % x

def f( a, c ):

	if a is None or c is None or c == 0: return '-'
	r = a / c
	if 0.93 <= r <= 1.07: return 'same'
	if r >= 1: return '%.1fx' % r if r < 10 else '%.0fx' % r
	return '%.2fx' % r

ROWS = [
	( 'BAT-003|clone Float32BufferAttribute 900k', 'BufferAttribute.clone(), Float32, 900k floats', 'clone f32' ),
	( 'BAT-003|clone Uint16BufferAttribute 900k', 'BufferAttribute.clone(), Uint16, 900k values', 'clone u16' ),
	( 'BAT-003|clone BufferAttribute 900k', 'BufferAttribute.clone(), base class ( control )', None ),
	( 'OBJ-009|back@10000', 'Object3D.remove() of 10,000 children, newest first', 'remove 10k' ),
	( 'OBJ-009|back@50000', 'Object3D.remove() of 50,000 children, newest first', 'remove 50k' ),
	( 'OBJ-009|front@10000', 'Object3D.remove() of 10,000 children, oldest first ( control )', None ),
	( 'BAT-007|applyMatrix3 itemSize 3 f32', 'BufferAttribute.applyMatrix3(), Float32 x 3, 200k vertices', 'applyMatrix3' ),
	( 'BAT-008|transformDirection itemSize 3 f32', 'BufferAttribute.transformDirection(), Float32 x 3', 'transformDirection' ),
	( 'BAT-007|applyMatrix3 itemSize 3 i16n', 'BufferAttribute.applyMatrix3(), Int16 normalized ( control )', None ),
	( 'INT-001|interleaved applyMatrix4 stride 8', 'InterleavedBufferAttribute.applyMatrix4(), 200k vertices', 'interleaved applyMatrix4' ),
	( 'INT-002|interleaved applyNormalMatrix stride 8', 'InterleavedBufferAttribute.applyNormalMatrix()', 'interleaved applyNormalMatrix' ),
	( 'INT-003|interleaved transformDirection stride 8', 'InterleavedBufferAttribute.transformDirection()', 'interleaved transformDirection' ),
	( 'INT-004|InterleavedBufferAttribute.clone() 300k verts', 'InterleavedBufferAttribute.clone(), 300k vertices', 'interleaved clone' ),
	( 'INT-005|InterleavedBufferAttribute.toJSON() 300k verts', 'InterleavedBufferAttribute.toJSON(), 300k vertices', 'interleaved toJSON' ),
	( 'BAT-024|toJSON 1M floats (Array.from)', 'BufferAttribute.toJSON(), 1M floats', 'toJSON 1M' ),
	( 'INT-011|InterleavedBuffer.toJSON( data ) 1M floats', 'InterleavedBuffer.toJSON(), 1M floats', 'InterleavedBuffer toJSON' ),
	( 'INT-018|InstancedBufferAttribute.toJSON 900k', 'InstancedBufferAttribute.toJSON(), 900k values', 'Instanced toJSON' ),
	( 'GEO-026|geometry.toJSON() index 3M (slice.call) + positions', 'BufferGeometry.toJSON(), 3M indices + positions', 'geometry toJSON' ),
	( 'GEO-019|computeTangents grid 100489 vertices', 'BufferGeometry.computeTangents(), 100,489 vertices', 'tangents 100k' ),
	( 'GEO-019|computeTangents grid 1002001 vertices', 'BufferGeometry.computeTangents(), 1,002,001 vertices', 'tangents 1M' ),
	( 'GEO-016|setFromPoints into an existing position attribute 300k', 'BufferGeometry.setFromPoints(), 300k points, existing Float32 position', 'setFromPoints' ),
	( 'OBJ-024|getWorldQuaternion depth 10', 'Object3D.getWorldQuaternion(), chain of 10', 'getWorldQuaternion 10' ),
	( 'OBJ-025|getWorldScale depth 10', 'Object3D.getWorldScale(), chain of 10', 'getWorldScale 10' ),
]

CONTROLS = [
	( 'OBJ-024|getWorldQuaternion depth 1', 'Object3D.getWorldQuaternion(), chain of 1' ),
	( 'OBJ-025|getWorldScale depth 1', 'Object3D.getWorldScale(), chain of 1' ),
	( 'EVT-001|dispatchEvent 0 listeners', 'dispatchEvent(), 0 listeners' ),
	( 'EVT-001|dispatchEvent 1 listeners', 'dispatchEvent(), 1 listener' ),
	( 'EVT-001|dispatchEvent 3 listeners', 'dispatchEvent(), 3 listeners' ),
	( 'EVT-001|dispatchEvent 10 listeners', 'dispatchEvent(), 10 listeners' ),
	( 'OBJ-008|add(a,b,c)', 'Object3D.add( a, b, c )' ),
	( 'OBJ-010|remove(a,b,c)', 'Object3D.remove( a, b, c )' ),
	( 'OBJ-012|attach depth 10', 'Object3D.attach(), depth 10' ),
	( 'OBJ-051|add( fresh child )', 'Object3D.add( new Object3D() )' ),
	( 'OBJ-019|updateMatrix', 'Object3D.updateMatrix()' ),
	( 'OBJ-022|getWorldPosition depth 10', 'Object3D.getWorldPosition(), chain of 10' ),
	( 'OBJ-020|updateMatrixWorld 10k defaults', 'Scene.updateMatrixWorld(), 10,000 objects' ),
]

def table( rows, with_bytes = True ):

	W = max( len( r[ 1 ] ) for r in rows )
	out = []
	hdr = '%-*s | %9s %9s %6s | %9s %9s %6s' % ( W, '', 'clean dev', 'clean PR', '', 'poll. dev', 'poll. PR', '' )
	if with_bytes: hdr += ' | %9s %9s' % ( 'alloc dev', 'alloc PR' )
	out.append( hdr )
	for r in rows:

		k, label = r[ 0 ], r[ 1 ]
		d = dev[ k ]; n = new[ k ]
		dc, nc, dp, np_ = d[ 'clean' ], n[ 'clean' ], d[ 'polluted' ], n[ 'polluted' ]
		cells = ( t( dc[ 'nsPerOp' ] ), t( nc[ 'nsPerOp' ] ), f( dc[ 'nsPerOp' ], nc[ 'nsPerOp' ] ) )
		if k.startswith( 'GEO-016|' ): cells = ( 'varies *', 'varies *', '' )
		line = '%-*s | %9s %9s %6s | %9s %9s %6s' % ( W, label, cells[ 0 ], cells[ 1 ], cells[ 2 ], t( dp[ 'nsPerOp' ] ), t( np_[ 'nsPerOp' ] ), f( dp[ 'nsPerOp' ], np_[ 'nsPerOp' ] ) )
		if with_bytes: line += ' | %9s %9s' % ( b( dc.get( 'bytesPerOp' ) ), b( nc.get( 'bytesPerOp' ) ) )
		out.append( line )

	return '\n'.join( out )

print( '### TABLE main' )
print( table( [ r for r in ROWS ] ) )
print()
print( '### TABLE controls' )
print( table( [ ( k, l ) for k, l in CONTROLS ] ) )
print()

# text bar diagram: branch time as a percentage of dev, polluted process
print( '### BARS polluted' )
for r in ROWS:

	if r[ 2 ] is None: continue
	d = dev[ r[ 0 ] ][ 'polluted' ][ 'nsPerOp' ]; n = new[ r[ 0 ] ][ 'polluted' ][ 'nsPerOp' ]
	pct = 100.0 * n / d
	print( '%-30s dev %s %s | PR %s %s' % ( r[ 2 ], '█' * 20, t( d ), '█' * max( 1, int( round( pct / 5 ) ) ), t( n ) ) )

print()
print( '### BARS clean' )
for r in ROWS:

	if r[ 2 ] is None: continue
	d = dev[ r[ 0 ] ][ 'clean' ][ 'nsPerOp' ]; n = new[ r[ 0 ] ][ 'clean' ][ 'nsPerOp' ]
	pct = 100.0 * n / d
	print( '%-30s dev %s %s | PR %s %s' % ( r[ 2 ], '█' * 20, t( d ), '█' * max( 1, int( round( pct / 5 ) ) ), t( n ) ) )

print()
for mode in ( 'clean', 'polluted' ):

	cats = []; vals = []
	for r in ROWS:

		if r[ 2 ] is None: continue
		if mode == 'clean' and r[ 0 ].startswith( 'GEO-016|' ): continue
		d = dev[ r[ 0 ] ][ mode ][ 'nsPerOp' ]; n = new[ r[ 0 ] ][ mode ][ 'nsPerOp' ]
		cats.append( '"%s"' % r[ 2 ] ); vals.append( round( 100.0 * n / d, 1 ) )

	print( '### MERMAID time %s' % mode )
	print( 'xychart-beta' )
	print( '  title "Time of the branch as a percentage of dev, %s process ( lower is better )"' % mode )
	print( '  x-axis [%s]' % ', '.join( cats ) )
	print( '  y-axis "percent of dev" 0 --> 110' )
	print( '  bar [%s]' % ', '.join( str( v ) for v in vals ) )
	print()

cats = []; vals = []
for r in ROWS:

	if r[ 2 ] is None: continue
	d = dev[ r[ 0 ] ][ 'clean' ].get( 'bytesPerOp' ); n = new[ r[ 0 ] ][ 'clean' ].get( 'bytesPerOp' )
	if d is None or n is None or d < 1e5: continue
	cats.append( '"%s"' % r[ 2 ] ); vals.append( round( 100.0 * n / d, 1 ) )

print( '### MERMAID bytes' )
print( 'xychart-beta' )
print( '  title "Memory allocated per call, branch as a percentage of dev ( lower is better )"' )
print( '  x-axis [%s]' % ', '.join( cats ) )
print( '  y-axis "percent of dev" 0 --> 110' )
print( '  bar [%s]' % ', '.join( str( v ) for v in vals ) )
