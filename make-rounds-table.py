# Prints the ratio of the branch to dev of every paired round ( round r of dev against round r of the branch ), per key and mode.
# usage: python3 make-rounds-table.py <dev1.jsonl[,dev2.jsonl]> <branch1.jsonl[,branch2.jsonl]>
import collections, json, statistics, sys


def load( files ):

	rows = collections.OrderedDict()
	for f in files:

		for l in open( f ):

			l = l.strip()
			if not l.startswith( '{' ): continue
			r = json.loads( l )
			if r.get( 'error' ) or 'nsPerUnit' not in r: continue
			rows.setdefault( r[ 'key' ], {} ).setdefault( r[ 'mode' ], [] ).append( r )

	return rows


dev, new = load( sys.argv[ 1 ].split( ',' ) ), load( sys.argv[ 2 ].split( ',' ) )
print( '%-62s %-9s %6s   %s' % ( 'key', 'mode', 'rounds', 'branch / dev per round: min  median  max    spread of the 7 samples ( median )' ) )
for k in new:

	if k not in dev: continue
	for m in ( 'clean', 'polluted' ):

		a, b = [ r[ 'nsPerUnit' ] for r in dev[ k ][ m ] ], [ r[ 'nsPerUnit' ] for r in new[ k ][ m ] ]
		if len( a ) != len( b ): continue
		ratios = [ y / x for x, y in zip( a, b ) ]
		spread = statistics.median( [ r.get( 'spread', 0 ) for r in dev[ k ][ m ] + new[ k ][ m ] ] )
		print( '%-62s %-9s %6d   %5.2f %5.2f %5.2f    %4.0f %%' % ( k.split( '|', 1 )[ -1 ][ :62 ], m, len( a ), min( ratios ), statistics.median( ratios ), max( ratios ), spread * 100 ) )
