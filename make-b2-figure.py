# Figure of the R17 batch 2 ( raycast direct reads, generateUUID, computeLineDistances ): time ( clean and polluted process ) and allocation, dev against the branch.
# Each dot is the median of the branch as a percentage of the median of dev ( dev = 100 %, logarithmic axis, left is better ); the dashed line marks 50 %.
# Colors: one series ( blue #257de0 ) and neutrals, slower rows in a dark red; every dot has a text label, so nothing depends on color alone.
# usage: python3 make-b2-figure.py <dev1.jsonl[,dev2.jsonl]> <new1.jsonl[,new2.jsonl]> <out.svg>
import collections, html, json, math, statistics, sys, textwrap

DEV, NEW, OUT = sys.argv[ 1 ].split( ',' ), sys.argv[ 2 ].split( ',' ), sys.argv[ 3 ]
BLUE = '#257de0'
INK, INK2, GRID, SURF, LINK, RED = '#191919', '#595959', '#e6e6e6', '#ffffff', '#b9d4f3', '#a32a1d'

# ( group title, [ ( label, key text ) ] )
GROUPS = [
	( 'Float32 positions: read straight from the typed array', [
		( 'Mesh.raycast(), indexed Uint32, 180k triangles', 'Mesh.raycast indexed u32 f32 180000 tris' ),
		( 'Mesh.raycast(), indexed Uint16, 80k triangles', 'Mesh.raycast indexed u16 f32 80000 tris' ),
		( 'Mesh.raycast(), non-indexed, 120k triangles', 'Mesh.raycast non-indexed f32 120000 tris' ),
		( 'Mesh.raycast(), two materials, 180k triangles', 'Mesh.raycast indexed f32 two materials 180000 tris' ),
		( 'Raycaster, 20 x 20 rays, every ray hits two triangles', 'Mesh.raycast 20x20 grid' ),
		( 'Line.raycast(), 200k points', 'Line.raycast f32 200000 points' ),
		( 'Line.raycast(), indexed, 200k points', 'Line.raycast indexed f32 200000 points' ),
		( 'LineSegments.raycast(), 200k points', 'LineSegments.raycast f32 200000 points' ),
		( 'LineLoop.raycast(), 200k points', 'LineLoop.raycast f32 200000 points' ),
		( 'Points.raycast(), 500k points', 'Points.raycast f32 500000 points' ),
		( 'Points.raycast(), indexed, 500k points', 'Points.raycast indexed f32 500000 points' ),
		( 'Line.computeLineDistances(), 200k points', 'Line.computeLineDistances f32 200000 points' ),
		( 'LineSegments.computeLineDistances(), 200k points', 'LineSegments.computeLineDistances f32 200000 points' ),
		( 'MathUtils.generateUUID()', 'generateUUID' ),
	] ),
	( 'Other position types ( generic accessors )', [
		( 'Mesh.raycast(), Float64 positions', 'Mesh.raycast indexed u32 f64 180000 tris' ),
		( 'Mesh.raycast(), Int16 normalized positions', 'Mesh.raycast indexed u32 i16n 180000 tris' ),
		( 'Mesh.raycast(), Uint16 normalized, 80k triangles', 'Mesh.raycast indexed u32 u16n 80000 tris' ),
		( 'Mesh.raycast(), interleaved positions', 'Mesh.raycast indexed u32 itl 180000 tris' ),
		( 'Mesh.raycast(), non-indexed Int16 normalized', 'Mesh.raycast non-indexed i16n 120000 tris' ),
		( 'Mesh.raycast(), with a morph target', 'Mesh.raycast indexed f32 with morph target 180000 tris' ),
		( 'Line.raycast(), Int16 normalized', 'Line.raycast i16n 200000 points' ),
		( 'Points.raycast(), Int16 normalized', 'Points.raycast i16n 500000 points' ),
		( 'Line.computeLineDistances(), Int16 normalized', 'Line.computeLineDistances i16n 200000 points' ),
		( 'LineSegments.computeLineDistances(), Int16 normalized', 'LineSegments.computeLineDistances i16n 200000 points' ),
	] ),
]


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


def med( rs, field ):

	v = [ r[ field ] for r in rs if r.get( field ) is not None ]
	return statistics.median( v ) if v else None


dev, new = load( DEV ), load( NEW )


def find( rows, text ):

	hits = [ k for k in rows if k.split( '|', 1 )[ -1 ].startswith( text ) ]
	return hits[ 0 ] if hits else None


layout = []  # ( 'group', title ) or ( 'row', label, key, dev rows, new rows )
for title, rows in GROUPS:

	entries = []
	for label, text in rows:

		k = find( new, text )
		if k is None or k not in dev: continue
		entries.append( ( 'row', label, k, dev[ k ], new[ k ] ) )

	if entries:

		layout.append( ( 'group', title ) )
		layout.extend( entries )

els = []


def text( x, y, s, size = 13, fill = INK, weight = 400, anchor = 'start' ):

	els.append( '<text x="%s" y="%s" font-size="%s" fill="%s" font-weight="%s" text-anchor="%s">%s</text>' % ( x, y, size, fill, weight, anchor, html.escape( s ) ) )


def line( x1, y1, x2, y2, stroke = GRID, w = 1, dash = None ):

	els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"%s/>' % ( x1, y1, x2, y2, stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )


def whisker( x1, x2, y ):

	els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5"/>' % ( x1, y, x2, y, INK2 ) )
	for x in ( x1, x2 ): els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="1.5"/>' % ( x, y - 4, x, y + 4, INK2 ) )


def dot( x, y, r = 5.5 ):

	els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2"/>' % ( x, y, r, BLUE, SURF ) )


LO, HI = 0.05, 1.5
PW = 220
RH = 26
Y0 = 172
LAB = 24
PX = [ 410, 715, 1020 ]
W = PX[ 2 ] + PW + 80
H = Y0 + RH * len( layout ) + 250


def sx( p, v ):

	v = min( max( v, LO ), HI )
	return PX[ p ] + ( math.log10( v ) - math.log10( LO ) ) / ( math.log10( HI ) - math.log10( LO ) ) * PW


def factor( dv, nv ):

	if nv == 0: return '0 B'
	f = dv / nv
	if 0.95 <= f <= 1.05: return 'same'
	if f < 1: return '%.2f x slower' % ( 1 / f ) if 1 / f < 10 else '%.0f x slower' % ( 1 / f )
	return ( '%.1f x' if f < 10 else '%.0f x' ) % f


text( LAB, 34, 'Raycast, computeLineDistances and generateUUID: time and allocation, dev against the branch', 22, INK, 600 )
text( LAB, 58, 'Each dot is the median of the branch as a percentage of the median of dev ( dev = 100 %, logarithmic axis, left is better ); the text is dev divided by the branch.', 14, INK2 )
text( LAB, 78, 'The grey bar is the range of the paired rounds ( round r of dev against round r of the branch ); Node 22.23.5, one process per measurement.', 14, INK2 )
text( LAB, 98, 'Clean: the accessors have seen one kind of typed array. Polluted: they have seen seven, as in an application with many attribute types.', 14, INK2 )

titles = [ 'time, clean process', 'time, polluted process', 'bytes allocated, polluted process' ]
ticks = [ ( 0.05, '5%' ), ( 0.1, '10%' ), ( 0.2, '20%' ), ( 0.5, '50%' ), ( 1.0, 'dev' ) ]
bottom = Y0 + RH * len( layout ) - 8
for p in range( 3 ):

	text( PX[ p ], Y0 - 44, titles[ p ], 15, INK, 600 )
	for v, t in ticks:

		x = sx( p, v )
		line( x, Y0 - 22, x, bottom, GRID )
		text( x, bottom + 18, t, 11, INK2, 400, 'middle' )

	line( sx( p, 1.0 ), Y0 - 22, sx( p, 1.0 ), bottom, INK, 1.5 )
	line( sx( p, 0.5 ), Y0 - 22, sx( p, 0.5 ), bottom, INK2, 1.5, '5 4' )
	text( sx( p, 0.5 ), Y0 - 28, '50 %', 11, INK2, 600, 'middle' )

stripe = 0
for i, item in enumerate( layout ):

	y = Y0 + RH * i
	if item[ 0 ] == 'group':

		text( LAB, y + 4, item[ 1 ], 13, INK, 600 )
		stripe = 0
		continue

	_, label, k, d, n = item
	if stripe % 2 == 0: els.append( '<rect x="%s" y="%s" width="%s" height="%s" fill="#f7f7f7"/>' % ( LAB - 8, y - RH / 2 - 1, W - LAB - 12, RH ) )
	stripe += 1
	text( LAB + 10, y + 4, label, 13, INK )

	for p, mode, field in ( ( 0, 'clean', 'nsPerUnit' ), ( 1, 'polluted', 'nsPerUnit' ), ( 2, 'polluted', 'bytesPerUnit' ) ):

		dv, nv = med( d.get( mode, [] ), field ), med( n.get( mode, [] ), field )
		if dv is None or nv is None:

			text( sx( p, 1.0 ) + 10, y + 4, 'n/m', 12, INK2 )
			continue

		if field == 'bytesPerUnit':

			dv = 0 if dv < 0.5 else dv
			nv = 0 if nv < 0.5 else nv

		if not dv and not nv:

			text( sx( p, 1.0 ) + 10, y + 4, 'none', 12, INK2 )
			continue

		ratio = ( nv / dv ) if dv else 1.0
		x = sx( p, ratio if nv else LO )
		line( x, y, sx( p, 1.0 ), y, LINK, 3 )

		# time panels: the range of the paired rounds ( round r of dev against round r of the branch ); a row whose rounds disagree on the direction is labeled as noise
		noisy = False
		wx = 0
		if field == 'nsPerUnit':

			da, na = [ r_[ field ] for r_ in d.get( mode, [] ) ], [ r_[ field ] for r_ in n.get( mode, [] ) ]
			if len( da ) == len( na ) and len( da ) > 1:

				rr = [ b / a for a, b in zip( da, na ) ]
				whisker( sx( p, min( rr ) ), sx( p, max( rr ) ), y )
				wx = sx( p, max( rr ) )
				noisy = min( rr ) <= 1.0 <= max( rr )

		dot( x, y )
		slower = nv > dv * 1.05 and not noisy
		label = 'within noise' if noisy else factor( dv, nv )
		text( max( sx( p, 1.0 ), x, wx ) + 10, y + 4, label, 12, INK2 if noisy else ( INK if not slower else RED ), 400 if noisy or abs( 1 - ratio ) <= 0.05 else 600 )

yF = bottom + 52
notes = [
	'Source: the harness of this PR, five rounds per key and mode ( seven for computeLineDistances ), dev and branch run back to back in alternating order; dev = 0af19d9ab9. Allocation = change of heapUsed + external per unit.',
	'Shared 4-core VM. "within noise" = the paired rounds do not agree on the direction ( the bar crosses dev ); "same" = the rounds agree and the medians are within 5 %. V8 only ( Node 22 ); no GPU is involved in any of these paths. 0 B and ratios below 5 % are drawn at the left edge of the panel; the text gives the factor.',
	'Bytes panel: 0 B = under half a byte per unit; none = nothing allocated before and after. The clean process is not drawn: Mesh and Points allocate under 0.2 B per unit on both sides ( V8 removes the temporary numbers while the accessors are monomorphic; the hit path of the Raycaster row about 1 kB per ray ), Line and LineSegments 16 B per segment on both sides ( Ray.distanceSqToSegment ), computeLineDistances 43 to 44 B per point on dev and 8 B on the branch, generateUUID 760 B per call on dev and 120 B on the branch.',
	'Second group: the vertices keep the generic accessors ( normalized, interleaved, four components or Float64 would be wrong or slower when read raw ); the indexed rows read the index directly. A row in red would be slower than dev in every round by more than 5 %: none is. The single rounds of these rows vary by a factor of 2 to 4 in a clean process ( the bars ).',
	'Polluted column: the accessors getX/getY/getZ of BufferAttribute and Vector3.fromBufferAttribute have gone megamorphic ( seven kinds of typed arrays seen ).',
]
for t in notes:

	for n, part in enumerate( textwrap.wrap( t, 198, subsequent_indent = '    ' ) ):

		text( LAB, yF, part, 12, INK2 )
		yF += 18

	yF += 4

svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" font-family="Inter, Helvetica, Arial, sans-serif"><rect width="%d" height="%d" fill="%s"/>%s</svg>' % ( W, H, W, H, W, H, SURF, ''.join( els ) )
open( OUT, 'w' ).write( svg )
print( 'wrote', OUT, len( svg ) // 1024, 'KiB', W, H, 'rows', sum( 1 for x in layout if x[ 0 ] == 'row' ) )
