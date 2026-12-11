import json, sys, statistics as st
from collections import defaultdict
rows = [ json.loads( l ) for l in open( sys.argv[ 1 ] ) if l.strip() ]
g = defaultdict( lambda: defaultdict( list ) )
pas = defaultdict( lambda: defaultdict( lambda: defaultdict( list ) ) )
chk = defaultdict( lambda: defaultdict( set ) )
for r in rows:
	lab, p = r[ 'label' ].rsplit( '-p', 1 )
	k = ( r[ 'kind' ], r[ 'mode' ], r[ 'n' ] )
	g[ k ][ lab ].append( r[ 'ms' ] )
	pas[ k ][ lab ][ p ].append( r[ 'ms' ] )
	chk[ k ][ lab ].add( ( r[ 'checksum' ], r[ 'bytes' ] ) )
print( 'kind  mode      n        s3 med ( min )   s3m med ( min )   s3m / s3 ( med )   ( min )   pass-wise   bytes equal' )
for k in sorted( g ):
	a = g[ k ][ 's3' ]; b = g[ k ][ 's3m' ]
	pw = [ st.median( pas[ k ][ 's3m' ][ p ] ) / st.median( pas[ k ][ 's3' ][ p ] ) for p in sorted( pas[ k ][ 's3' ] ) ]
	print( k[ 0 ].ljust( 5 ), k[ 1 ].ljust( 9 ), str( k[ 2 ] ).rjust( 8 ), ( '%.1f ( %.1f )' % ( st.median( a ), min( a ) ) ).rjust( 16 ), ( '%.1f ( %.1f )' % ( st.median( b ), min( b ) ) ).rjust( 16 ),
		'   %.2f   %.2f' % ( st.median( b ) / st.median( a ), min( b ) / min( a ) ), '   ' + ' '.join( '%.2f' % x for x in pw ), '   ' + ( 'yes' if chk[ k ][ 's3' ] == chk[ k ][ 's3m' ] else 'NO' ) )
