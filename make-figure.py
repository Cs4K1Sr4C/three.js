# Figure of the R17 core batch: time ( clean and polluted process ) and allocation of dev against the branch, from the harness records.
# Each dot is the value of the branch as a percentage of dev ( dev = 100 %, logarithmic axis, left is better ); the dashed line marks 50 %.
# Colors: one series ( blue #257de0 ) and neutrals; every dot has a value label, so nothing depends on color alone.
# usage: python3 make-r17-figure.py <dev.jsonl> <new.jsonl> <out.svg> [title suffix]
import html, json, math, sys

DEV, NEW, OUT = sys.argv[ 1 ], sys.argv[ 2 ], sys.argv[ 3 ]
BLUE = '#257de0'
INK, INK2, GRID, SURF, LINK = '#191919', '#595959', '#e6e6e6', '#ffffff', '#b9d4f3'

ROWS = [
	( 'BufferAttribute.clone(), Float32, 900k floats', 'BAT-003|clone Float32BufferAttribute 900k' ),
	( 'BufferAttribute.clone(), Uint16, 900k values', 'BAT-003|clone Uint16BufferAttribute 900k' ),
	( 'Object3D.remove(), last of 10,000 children', 'OBJ-009|back@10000' ),
	( 'Object3D.remove(), last of 50,000 children', 'OBJ-009|back@50000' ),
	( 'BufferAttribute.applyMatrix3(), Float32 x 3', 'BAT-007|applyMatrix3 itemSize 3 f32' ),
	( 'BufferAttribute.transformDirection(), Float32 x 3', 'BAT-008|transformDirection itemSize 3 f32' ),
	( 'InterleavedBufferAttribute.applyMatrix4()', 'INT-001|' ),
	( 'InterleavedBufferAttribute.applyNormalMatrix()', 'INT-002|' ),
	( 'InterleavedBufferAttribute.transformDirection()', 'INT-003|' ),
	( 'InterleavedBufferAttribute.clone(), 300k vertices', 'INT-004|' ),
	( 'InterleavedBufferAttribute.toJSON(), 300k vertices', 'INT-005|' ),
	( 'BufferAttribute.toJSON(), 1M floats', 'BAT-024|' ),
	( 'InterleavedBuffer.toJSON(), 1M floats', 'INT-011|' ),
	( 'InstancedBufferAttribute.toJSON(), 900k values', 'INT-018|' ),
	( 'BufferGeometry.toJSON(), 3M indices', 'GEO-026|' ),
	( 'BufferGeometry.computeTangents(), 100k vertices', 'GEO-019|computeTangents grid 100489' ),
	( 'BufferGeometry.computeTangents(), 1M vertices', 'GEO-019|computeTangents grid 1002001' ),
	( 'BufferGeometry.setFromPoints(), existing Float32 position', 'GEO-016|' ),
	( 'Object3D.getWorldQuaternion(), depth 10', 'OBJ-024|getWorldQuaternion depth 10' ),
	( 'Object3D.getWorldScale(), depth 10', 'OBJ-025|getWorldScale depth 10' ),
]


def load( f ):

	rows = {}
	for l in open( f ):

		l = l.strip()
		if not l.startswith( '{' ): continue
		r = json.loads( l )
		if 'nsPerUnit' in r: rows.setdefault( r[ 'key' ], {} )[ r[ 'mode' ] ] = r

	return rows


dev, new = load( DEV ), load( NEW )


def find( rows, prefix ):

	for k in rows:

		if k.startswith( prefix ): return k

	raise SystemExit( 'no record for ' + prefix )


data = []
for label, prefix in ROWS:

	k = find( new, prefix )
	d, n = dev[ k ], new[ k ]
	data.append( ( label, k, d, n ) )

els = []


def text( x, y, s, size = 13, fill = INK, weight = 400, anchor = 'start' ):

	els.append( '<text x="%s" y="%s" font-size="%s" fill="%s" font-weight="%s" text-anchor="%s">%s</text>' % ( x, y, size, fill, weight, anchor, html.escape( s ) ) )


def line( x1, y1, x2, y2, stroke = GRID, w = 1, dash = None ):

	els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"%s/>' % ( x1, y1, x2, y2, stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )


def dot( x, y, r = 5.5 ):

	els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2"/>' % ( x, y, r, BLUE, SURF ) )


LO, HI = 0.005, 1.5
PW = 220
RH = 27
Y0 = 150
LAB = 24
PX = [ 360, 665, 970 ]
W = PX[ 2 ] + PW + 70
H = Y0 + RH * len( data ) + 150


def sx( p, v ):

	v = min( max( v, LO ), HI )
	return PX[ p ] + ( math.log10( v ) - math.log10( LO ) ) / ( math.log10( HI ) - math.log10( LO ) ) * PW


def factor( dv, nv ):

	if nv == 0: return '0 B'
	f = dv / nv
	if 0.95 <= f <= 1.05: return 'same'
	if f < 1: return '%.2f x slower' % ( 1 / f ) if 1 / f < 10 else '%.0f x slower' % ( 1 / f )
	return ( '%.1f x' if f < 10 else '%.0f x' ) % f


text( LAB, 34, 'src/core batch: time and allocation, dev against the branch', 22, INK, 600 )
text( LAB, 58, 'Each dot is the value of the branch as a percentage of dev ( dev = 100 %, logarithmic axis, left is better ); the text is dev divided by the branch.', 14, INK2 )
text( LAB, 78, 'Node 22.23.5, one process per measurement. Clean: the accessors have seen one kind of typed array. Polluted: they have seen seven, as in an application with many attribute types.', 14, INK2 )

titles = [ 'time, clean process', 'time, polluted process', 'bytes allocated, clean process' ]
ticks = [ ( 0.005, '0.5%' ), ( 0.01, '1%' ), ( 0.02, '2%' ), ( 0.05, '5%' ), ( 0.1, '10%' ), ( 0.2, '20%' ), ( 0.5, '50%' ), ( 1.0, 'dev' ) ]
for p in range( 3 ):

	text( PX[ p ], Y0 - 44, titles[ p ], 15, INK, 600 )
	for v, t in ticks:

		x = sx( p, v )
		line( x, Y0 - 22, x, Y0 + RH * len( data ) - 8, GRID )
		text( x, Y0 + RH * len( data ) + 10, t, 11, INK2, 400, 'middle' )

	line( sx( p, 1.0 ), Y0 - 22, sx( p, 1.0 ), Y0 + RH * len( data ) - 8, INK, 1.5 )
	line( sx( p, 0.5 ), Y0 - 22, sx( p, 0.5 ), Y0 + RH * len( data ) - 8, INK2, 1.5, '5 4' )
	text( sx( p, 0.5 ), Y0 - 28, '50 %', 11, INK2, 600, 'middle' )

for i, ( label, k, d, n ) in enumerate( data ):

	y = Y0 + RH * i
	if i % 2 == 0: els.append( '<rect x="%s" y="%s" width="%s" height="%s" fill="#f7f7f7"/>' % ( LAB - 8, y - RH / 2 - 1, W - LAB - 12, RH ) )
	text( LAB, y + 4, label, 13, INK )
	for p, mode, field in ( ( 0, 'clean', 'nsPerUnit' ), ( 1, 'polluted', 'nsPerUnit' ), ( 2, 'clean', 'bytesPerUnit' ) ):

		if p == 0 and k.startswith( 'GEO-016|' ):

			text( sx( p, 1.0 ) + 10, y + 4, 'varies *', 12, INK2 )
			continue

		dv, nv = d[ mode ].get( field ), n[ mode ].get( field )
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
		dot( x, y )
		slower = nv > dv * 1.05
		text( sx( p, 1.0 ) + 10, y + 4, factor( dv, nv ), 12, INK if not slower else '#a32a1d', 600 if abs( 1 - ratio ) > 0.05 else 400 )

yF = Y0 + RH * len( data ) + 44
notes = [
	'Source: the batch harness of this PR ( harness.mjs ), one record per key and mode; the same keys run on dev ( 0af19d9ab9 ) and on the branch. Allocation is the change of heapUsed + external per unit.',
	'Single runs on a shared 4-core VM, noise about +/- 10 % ( sub-millisecond cases +/- 30 % ). V8 only ( Node 22 ); no GPU is involved in any of these paths.',
	'In the bytes panel: none = the path allocates nothing before and after, n/m = not measured.',
	'* setFromPoints() in a clean process varies from process to process on both sides ( ten runs: 4.5 to 9.3 ns per point ), so no ratio is shown for it.',
	'Polluted column: the accessors setX/getX of BufferAttribute and Vector3.fromBufferAttribute have gone megamorphic ( seven kinds of typed arrays seen ).',
]
for t in notes:

	text( LAB, yF, t, 12, INK2 )
	yF += 19

svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" font-family="Inter, Helvetica, Arial, sans-serif"><rect width="%d" height="%d" fill="%s"/>%s</svg>' % ( W, H, W, H, W, H, SURF, ''.join( els ) )
open( OUT, 'w' ).write( svg )
print( 'wrote', OUT, len( svg ) // 1024, 'KiB', W, H )
