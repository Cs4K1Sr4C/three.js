import json, sys, statistics as st, glob
out = sys.argv[1]
base = [ json.load( open( f ) ) for f in sorted( glob.glob( out + '/el-base-*.json' ) ) ]
cand = [ json.load( open( f ) ) for f in sorted( glob.glob( out + '/el-cand-*.json' ) ) ]
files = [ r[ 'file' ] for r in base[ 0 ][ 'results' ] ]
def col( runs, f, key ):
	return [ next( r for r in run[ 'results' ] if r[ 'file' ] == f )[ key ] for run in runs ]
print( 'file                      chars MB   resolveURL base -> cand ( ms )    parseAsync base med ( min )   cand med ( min )   x med   x min   pairs ( med )   geometry equal' )
tb = tc = 0
for f in files:
	r0 = next( r for r in base[ 0 ][ 'results' ] if r[ 'file' ] == f )
	mb = st.median( col( base, f, 'ms' ) ); mc = st.median( col( cand, f, 'ms' ) )
	nb = min( col( base, f, 'min' ) ); nc = min( col( cand, f, 'min' ) )
	rb = st.median( col( base, f, 'resolveMs' ) ); rc = st.median( col( cand, f, 'resolveMs' ) )
	pairs = ' '.join( '%.2f' % ( b / c ) for b, c in zip( col( base, f, 'ms' ), col( cand, f, 'ms' ) ) )
	same = len( set( col( base, f, 'geometrySha' ) + col( cand, f, 'geometrySha' ) ) ) == 1
	tb += mb; tc += mc
	print( f.ljust( 26 ), ( '%.1f' % ( r0[ 'chars' ] / 1048576 ) ).rjust( 6 ), ( '%.3f -> %.3f' % ( rb, rc ) ).rjust( 24 ), ( '%.1f ( %.1f )' % ( mb, nb ) ).rjust( 22 ), ( '%.1f ( %.1f )' % ( mc, nc ) ).rjust( 16 ), ( '%.2f' % ( mb / mc ) ).rjust( 8 ), ( '%.2f' % ( nb / nc ) ).rjust( 7 ), ' ', pairs, '  ', 'yes' if same else 'NO' )
print( 'total parseAsync base %.1f ms, cand %.1f ms, ratio %.3f' % ( tb, tc, tb / tc ) )
