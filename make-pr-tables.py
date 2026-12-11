import json, statistics as st, sys, re
from collections import defaultdict
R21 = '/tmp/claude-0/s/109114456749/scratchpad/work/r21'
F = R21 + '/fig/'

def fmt( x ):
	return ( '%.1f' % x ) if x >= 10 else ( '%.2f' % x if x >= 1 else '%.3f' % x )

def table_states():
	rows = [ json.loads( l ) for l in open( F + 'micro-export-states.jsonl' ) if l.strip() ]
	g = defaultdict( lambda: defaultdict( list ) )
	for r in rows:
		lab = r[ 'label' ].rsplit( '-p', 1 )[ 0 ]
		g[ ( r[ 'kind' ], r[ 'mode' ], r[ 'n' ] ) ][ lab ].append( r[ 'ms' ] )
	names = { 'plain': 'plain', 'int': 'quantized' }
	out = [ '| attributes | page | vertices | before | typed min / max | bytes copied | one buffer (final) | final / before | bytes |', '|---|---|---:|---:|---:|---:|---:|---:|---|' ]
	for k in sorted( g, key = lambda k: ( k[ 0 ] != 'plain', k[ 1 ] != 'clean', k[ 2 ] ) ):
		m = { l: st.median( g[ k ][ l ] ) for l in ( 'base', 's1', 's2', 's3' ) }
		out.append( '| %s | %s | %d | %s ms | %s ms | %s ms | %s ms | %.2fx | equal |' % ( names[ k[ 0 ] ], k[ 1 ], k[ 2 ], fmt( m[ 'base' ] ), fmt( m[ 's1' ] ), fmt( m[ 's2' ] ), fmt( m[ 's3' ] ), m[ 'base' ] / m[ 's3' ] ) )
	return '\n'.join( out )

def table_ablation():
	rows = [ json.loads( l ) for l in open( F + 'micro-export-ablation.jsonl' ) if l.strip() ]
	g = defaultdict( lambda: defaultdict( list ) )
	pas = defaultdict( lambda: defaultdict( lambda: defaultdict( list ) ) )
	for r in rows:
		lab, p = r[ 'label' ].rsplit( '-p', 1 )
		g[ ( r[ 'kind' ], r[ 'mode' ], r[ 'n' ] ) ][ lab ].append( r[ 'ms' ] )
		pas[ ( r[ 'kind' ], r[ 'mode' ], r[ 'n' ] ) ][ lab ][ p ].append( r[ 'ms' ] )
	names = { 'plain': 'plain', 'int': 'quantized' }
	out = [ '| attributes | page | vertices | final | final without the typed min / max | slower without it | the 4 passes |', '|---|---|---:|---:|---:|---:|---|' ]
	for k in sorted( g, key = lambda k: ( k[ 0 ] != 'plain', k[ 1 ] != 'clean', k[ 2 ] ) ):
		a = st.median( g[ k ][ 's3' ] ); b = st.median( g[ k ][ 's3m' ] )
		pw = [ st.median( pas[ k ][ 's3m' ][ p ] ) / st.median( pas[ k ][ 's3' ][ p ] ) for p in sorted( pas[ k ][ 's3' ] ) ]
		out.append( '| %s | %s | %d | %s ms | %s ms | %.2fx | %s |' % ( names[ k[ 0 ] ], k[ 1 ], k[ 2 ], fmt( a ), fmt( b ), b / a, ' '.join( '%.2f' % x for x in pw ) ) )
	return '\n'.join( out )

def table_skin():
	rows = [ json.loads( l ) for l in open( F + 'micro-skin-real.jsonl' ) if l.strip() ]
	g = defaultdict( lambda: defaultdict( list ) )
	for r in rows:
		g[ ( r[ 'kind' ], r[ 'mode' ], r[ 'N' ] ) ][ r[ 'variant' ] ].append( r )
	names = { 'f32': 'Float32, 4 components', 'f32-degenerate': 'Float32, sums of zero, NaN and negative weights', 'u8': 'Uint8 normalized (old loop)' }
	out = [ '| weights | page | vertices | before | after | faster | fastest calls | rounds faster | same code twice | result |', '|---|---|---:|---:|---:|---:|---:|---|---:|---|' ]
	for k in sorted( g, key = lambda k: ( [ 'f32', 'f32-degenerate', 'u8' ].index( k[ 0 ] ), k[ 1 ] != 'clean', k[ 2 ] ) ):
		o = g[ k ][ 'orig' ]; c = g[ k ][ 'cand' ]; o2 = g[ k ][ 'orig2' ]
		om = st.median( [ r[ 'median' ] for r in o ] ); cm = st.median( [ r[ 'median' ] for r in c ] ); o2m = st.median( [ r[ 'median' ] for r in o2 ] )
		of = st.median( [ r[ 'min' ] for r in o ] ); cf = st.median( [ r[ 'min' ] for r in c ] )
		ob = { r[ 'round' ]: r[ 'median' ] for r in o }; cb = { r[ 'round' ]: r[ 'median' ] for r in c }
		wins = sum( 1 for rd in cb if cb[ rd ] < ob[ rd ] )
		same = len( { r[ 'checksum' ] for r in o + c + o2 } ) == 1
		out.append( '| %s | %s | %d | %s ms | %s ms | %.2fx | %.2fx | %d of %d | %.2fx | %s |' % ( names[ k[ 0 ] ], k[ 1 ], k[ 2 ], fmt( om ), fmt( cm ), om / cm, of / cf, wins, len( cb ), om / o2m, 'equal' if same else 'DIFFERENT' ) )
	return '\n'.join( out )

def table_resolve():
	rows = []
	for f in ( 'resolve-focus-a.jsonl', 'resolve-focus-b.jsonl' ):
		rows += [ json.loads( l ) for l in open( F + f ) if l.strip() ]
	g = defaultdict( lambda: defaultdict( list ) )
	for r in rows:
		g[ ( r[ 'kind' ], r[ 'size' ] ) ][ r[ 'variant' ] ].append( r )
	names = { 'b64': 'base64 payload', 'b64-nl': 'a line feed 64 KB into the payload' }
	out = [ '| URL | size | before | one character class | after (this pull request) | faster | by the minima | rounds faster | result |', '|---|---:|---:|---:|---:|---:|---:|---|---|' ]
	def size( n ):
		return ( '%d KB' % ( n // 1024 ) ) if n < 1048576 else ( '%d MB' % ( n // 1048576 ) )
	for k in sorted( g, key = lambda k: ( k[ 0 ] != 'b64', k[ 1 ] ) ):
		o = g[ k ][ 'orig' ]; c = g[ k ][ 'cand' ]; d = g[ k ][ 'cand3' ]
		med = lambda v: st.median( [ r[ 'median' ] for r in v ] )
		mn = lambda v: min( r[ 'min' ] for r in v )
		ob = { r[ 'round' ]: r[ 'median' ] for r in o }; db = { r[ 'round' ]: r[ 'median' ] for r in d }
		wins = sum( 1 for rd in db if db[ rd ] < ob[ rd ] )
		same = len( { r[ 'identity' ] for r in o + c + d } ) == 1
		out.append( '| %s | %s | %s ms | %s ms | %s ms | %.1fx | %.1fx | %d of %d | %s |' % ( names[ k[ 0 ] ], size( k[ 1 ] ), fmt( med( o ) ), fmt( med( c ) ), fmt( med( d ) ), med( o ) / med( d ), mn( o ) / mn( d ), wins, len( db ), 'equal' if same else 'DIFFERENT' ) )
	return '\n'.join( out )

def table_embedded():
	import glob
	base = [ json.load( open( f ) ) for f in sorted( glob.glob( F + 'el-base-*.json' ) ) ]
	cand = [ json.load( open( f ) ) for f in sorted( glob.glob( F + 'el-cand-*.json' ) ) ]
	files = [ r[ 'file' ] for r in base[ 0 ][ 'results' ] ]
	col = lambda runs, f, key: [ next( r for r in run[ 'results' ] if r[ 'file' ] == f )[ key ] for run in runs ]
	out = [ '| file | base64 (MB) | `resolveURL()` of the buffer | `parseAsync()` before | after | faster | the 3 pairs of processes | geometry |', '|---|---:|---:|---:|---:|---:|---|---|' ]
	for f in files:
		r0 = next( r for r in base[ 0 ][ 'results' ] if r[ 'file' ] == f )
		mb = st.median( col( base, f, 'ms' ) ); mc = st.median( col( cand, f, 'ms' ) )
		rb = st.median( col( base, f, 'resolveMs' ) ); rc = st.median( col( cand, f, 'resolveMs' ) )
		pairs = [ b / c for b, c in zip( col( base, f, 'ms' ), col( cand, f, 'ms' ) ) ]
		same = len( set( col( base, f, 'geometrySha' ) + col( cand, f, 'geometrySha' ) ) ) == 1
		out.append( '| %s | %.1f | %.1f ms to %.1f ms | %s ms | %s ms | %.2fx | %s | %s |' % ( f.replace( '.gltf', '' ), r0[ 'chars' ] / 1048576, rb, rc, fmt( mb ), fmt( mc ), mb / mc, ', '.join( '%.2f' % x for x in pairs[ :-1 ] ) + ' and %.2f' % pairs[ -1 ], 'equal' if same else 'DIFFERENT' ) )
	return '\n'.join( out )

if __name__ == '__main__':
	for name in sys.argv[ 1: ]:
		print( '### ' + name ); print( globals()[ 'table_' + name ]() ); print()
