#!/usr/bin/env python3
# usage: make-tables-all.py <stem> [<stem> ...]      stem = ab-r19f, ab-uwm, ab-g, ab-gc, ab-frz, ab-mix4, ab-ctl, ab-r19 ( reads <stem>-base.jsonl and <stem>-cand.jsonl )
# Prints one block per stem: for every key the median of the rounds of dev and of the branch in a clean and in a polluted process, the ratio ( or "noise" when the paired
# rounds do not agree on the direction ), the ratio of every paired round, and the bytes allocated per call in the polluted process.
import collections, json, os, statistics, sys

HERE = os.path.dirname( os.path.abspath( __file__ ) )


def load( stem, side ):

	rows = collections.OrderedDict()
	for l in open( os.path.join( HERE, '%s-%s.jsonl' % ( stem, side ) ) ):

		l = l.strip()
		if not l.startswith( '{' ): continue
		r = json.loads( l )
		if r.get( 'error' ) or 'nsPerOp' not in r: continue
		rows.setdefault( r[ 'key' ], {} ).setdefault( r[ 'mode' ], [] ).append( r )

	return rows


def t( ns ):

	if ns >= 1e6: return '%.2f ms' % ( ns / 1e6 ) if ns < 1e7 else '%.1f ms' % ( ns / 1e6 )
	if ns >= 1e3: return '%.1f us' % ( ns / 1e3 )
	return '%.1f ns' % ns


def b( x ):

	if x < 1: return 'none'
	if x >= 1e6: return '%.2f MB' % ( x / 1e6 )
	if x >= 1e3: return '%.2f KB' % ( x / 1e3 )
	return '%d B' % round( x )


for stem in sys.argv[ 1: ]:

	dev, new = load( stem, 'base' ), load( stem, 'cand' )
	print( '### %s ( %s paired rounds )' % ( stem, '/'.join( sorted( { str( len( v[ m ] ) ) for v in dev.values() for m in v } ) ) ) )
	for k in dev:

		if k not in new: continue
		cells = []
		for m in ( 'clean', 'polluted' ):

			a, c = [ r[ 'nsPerOp' ] for r in dev[ k ][ m ] ], [ r[ 'nsPerOp' ] for r in new[ k ][ m ] ]
			rr = [ y / x for x, y in zip( a, c ) ]
			ratio = statistics.median( c ) / statistics.median( a )
			word = 'noise' if min( rr ) <= 1.0 <= max( rr ) else ( ( '%.3gx' % ( 1 / ratio ) ) if ratio <= 1 else ( '%.3gx slower' % ratio ) )
			cells.append( '%s %s %s [%s]' % ( t( statistics.median( a ) ), t( statistics.median( c ) ), word, ' '.join( '%.2f' % x for x in rr ) ) )

		bd = [ r[ 'bytesPerOp' ] for r in dev[ k ][ 'polluted' ] if r.get( 'bytesPerOp' ) is not None ]
		bn = [ r[ 'bytesPerOp' ] for r in new[ k ][ 'polluted' ] if r.get( 'bytesPerOp' ) is not None ]
		alloc = '    alloc ( polluted, median ): %s %s' % ( b( statistics.median( bd ) ), b( statistics.median( bn ) ) ) if bd and bn else '    alloc: not recorded'
		print( '%s\n    clean: %s\n    polluted: %s\n%s' % ( k.split( '|', 1 )[ -1 ], cells[ 0 ], cells[ 1 ], alloc ) )

	print()
