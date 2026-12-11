#!/usr/bin/env python3
# usage: make-kinds-mesh-table.py <prefix>    ( reads <prefix>-base.jsonl and <prefix>-cand.jsonl of run-kinds-mesh.sh )
# prints ns per triangle of Mesh.raycast() after the accessors have seen the first K of seven kinds of typed arrays, and the Mermaid chart of it
import json, statistics, sys


def load( path ):

	out = {}
	for l in open( path ):

		d = json.loads( l )
		out.setdefault( d[ 'r' ][ 'K' ], [] ).append( ( d[ 'round' ], d[ 'r' ][ 'nsPerTriangle' ] ) )

	return out


b, c = load( sys.argv[ 1 ] + '-base.jsonl' ), load( sys.argv[ 1 ] + '-cand.jsonl' )
med = {}
print( 'K | dev ns per triangle ( rounds ) | branch ns per triangle ( rounds ) | branch / dev of every round' )
for K in sorted( b ):

	bv, cv = [ v for _, v in sorted( b[ K ] ) ], [ v for _, v in sorted( c[ K ] ) ]
	med[ K ] = ( statistics.median( bv ), statistics.median( cv ) )
	print( f"{K} | {' '.join( f'{v:.1f}' for v in bv )} | {' '.join( f'{v:.1f}' for v in cv )} | {' '.join( f'{y / x:.2f}' for x, y in zip( bv, cv ) )}" )

print()
print( 'xychart-beta' )
print( '  title "Mesh.raycast(): ns per triangle after the accessors have seen K kinds of typed arrays"' )
print( '  x-axis "kinds of typed arrays seen before the call" [' + ', '.join( str( K ) for K in sorted( med ) ) + ']' )
print( '  y-axis "ns per triangle" 0 --> 140' )
print( '  line "dev" [' + ', '.join( f'{med[ K ][ 0 ]:.1f}' for K in sorted( med ) ) + ']' )
print( '  line "this PR" [' + ', '.join( f'{med[ K ][ 1 ]:.1f}' for K in sorted( med ) ) + ']' )
