import json, sys, statistics as st
from collections import defaultdict
rows = [ json.loads( l ) for l in open( sys.argv[ 1 ] ) if l.strip() ]
# label like base-p1, s1-p2 ...
g = defaultdict( lambda: defaultdict( list ) )
chk = defaultdict( lambda: defaultdict( set ) )
pas = defaultdict( lambda: defaultdict( lambda: defaultdict( list ) ) )
for r in rows:
	lab, p = r[ 'label' ].rsplit( '-p', 1 )
	k = ( r[ 'kind' ], r[ 'mode' ], r[ 'n' ] )
	g[ k ][ lab ].append( r[ 'ms' ] )
	pas[ k ][ lab ][ p ].append( r[ 'ms' ] )
	chk[ k ][ lab ].add( ( r[ 'checksum' ], r[ 'bytes' ] ) )
labs = [ 'base', 's1', 's2', 's3' ]
print( 'kind  mode      n        ' + ' '.join( ( l + ' med ( min )' ).rjust( 20 ) for l in labs ) + '   x s1   x s2   x s3 ( final )   pass-wise x s3   bytes equal' )
for k in sorted( g ):
	meds = { l: st.median( g[ k ][ l ] ) for l in labs }
	mins = { l: min( g[ k ][ l ] ) for l in labs }
	same = all( chk[ k ][ l ] == chk[ k ][ 'base' ] for l in labs )
	pw = []
	for p in sorted( pas[ k ][ 'base' ] ):
		pw.append( st.median( pas[ k ][ 'base' ][ p ] ) / st.median( pas[ k ][ 's3' ][ p ] ) )
	print( k[ 0 ].ljust( 5 ), k[ 1 ].ljust( 9 ), str( k[ 2 ] ).rjust( 8 ), ' '.join( ( '%.1f ( %.1f )' % ( meds[ l ], mins[ l ] ) ).rjust( 20 ) for l in labs ),
		'  %.2f   %.2f   %.2f' % ( meds[ 'base' ] / meds[ 's1' ], meds[ 'base' ] / meds[ 's2' ], meds[ 'base' ] / meds[ 's3' ] ), '   ' + ' '.join( '%.2f' % x for x in pw ), '   ' + ( 'yes' if same else 'NO' ) )
