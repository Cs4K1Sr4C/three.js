# Figures of the pull request claude/performance-round-19 ( Box3.applyMatrix4(), BufferGeometry.toNonIndexed(), Object3D.matrixChildrenAutoUpdate ).
# usage: python3 make-b3-figures.py [outdir]     reads the *.jsonl and steady-dist.txt next to this script and writes
#        fig-b3-time.svg ( Box3 and toNonIndexed ), fig-b3-scenes.svg ( updateMatrixWorld ) and fig-b3-steady.svg ( the scene of ten classes, one dot per process )
# Time figures: each dot is the median of the branch as a fraction of the median of dev ( dev = 1, logarithmic axis, left is better ); the grey bar is the range of the
# paired rounds ( round r of dev against round r of the branch ). Colors: one series ( blue ) and neutrals, slower rows in a dark red; every dot has a text label.
import collections, html, json, math, os, statistics, sys

HERE = os.path.dirname( os.path.abspath( __file__ ) )
OUTDIR = sys.argv[ 1 ] if len( sys.argv ) > 1 else HERE
BLUE = '#257de0'
INK, INK2, GRID, SURF, LINK, RED, GREY = '#191919', '#595959', '#e6e6e6', '#ffffff', '#b9d4f3', '#a32a1d', '#8a8a8a'


def load( stem, side ):

	rows = collections.OrderedDict()
	for l in open( os.path.join( HERE, '%s-%s.jsonl' % ( stem, side ) ) ):

		l = l.strip()
		if not l.startswith( '{' ): continue
		r = json.loads( l )
		if r.get( 'error' ) or 'nsPerOp' not in r: continue
		rows.setdefault( r[ 'key' ].split( '|', 1 )[ -1 ], {} ).setdefault( r[ 'mode' ], [] ).append( r )

	return rows


CACHE = {}


def data( stem ):

	if stem not in CACHE: CACHE[ stem ] = ( load( stem, 'base' ), load( stem, 'cand' ) )
	return CACHE[ stem ]


def find( rows, text ):

	if text in rows: return text
	hits = [ k for k in rows if k.startswith( text ) ]
	return hits[ 0 ] if len( hits ) == 1 else None


def med( rs, field ):

	v = [ r[ field ] for r in rs if r.get( field ) is not None ]
	return statistics.median( v ) if v else None


def fmt( ns ):

	if ns >= 1e6: return '%.2f ms' % ( ns / 1e6 ) if ns < 1e7 else '%.1f ms' % ( ns / 1e6 )
	if ns >= 1e3: return '%.1f us' % ( ns / 1e3 )
	return '%.1f ns' % ns


def factor( dv, nv ):

	if nv == 0: return '0 B'
	f = dv / nv
	if 0.95 <= f <= 1.05: return 'same'
	if f < 1: return '%.2f x slower' % ( 1 / f ) if 1 / f < 10 else '%.0f x slower' % ( 1 / f )
	if f >= 1e4:

		mantissa, exponent = ( '%.1e' % f ).split( 'e' )
		return '%se%d x' % ( mantissa, int( exponent ) )

	return ( '%.1f x' if f < 10 else '%.0f x' ) % f


class Figure:

	def __init__( self, title, subtitles, panels, lo, hi, ticks, pw, gap, notes, absolute, margin = 85 ):

		self.els, self.title, self.subtitles, self.panels, self.lo, self.hi, self.ticks, self.pw, self.notes, self.absolute = [], title, subtitles, panels, lo, hi, ticks, pw, notes, absolute
		self.px = [ 430 + i * ( pw + gap ) for i in range( len( panels ) ) ]
		self.w = self.px[ -1 ] + pw + margin
		self.rh = 26

	def text( self, x, y, s, size = 13, fill = INK, weight = 400, anchor = 'start' ):

		self.els.append( '<text x="%s" y="%s" font-size="%s" fill="%s" font-weight="%s" text-anchor="%s">%s</text>' % ( x, y, size, fill, weight, anchor, html.escape( s ) ) )

	def line( self, x1, y1, x2, y2, stroke = GRID, w = 1, dash = None ):

		self.els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"%s/>' % ( x1, y1, x2, y2, stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )

	def whisker( self, x1, x2, y ):

		self.line( x1, y, x2, y, INK2, 1.5 )
		for x in ( x1, x2 ): self.line( x, y - 4, x, y + 4, INK2, 1.5 )

	def dot( self, x, y, r = 5.5, fill = BLUE ):

		self.els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2"/>' % ( x, y, r, fill, SURF ) )

	def sx( self, p, v ):

		v = min( max( v, self.lo ), self.hi )
		return self.px[ p ] + ( math.log10( v ) - math.log10( self.lo ) ) / ( math.log10( self.hi ) - math.log10( self.lo ) ) * self.pw

	def render( self, layout, out ):

		y0 = 120 + 18 * len( self.subtitles )
		bottom = y0 + self.rh * len( layout ) - 8
		self.text( 24, 34, self.title, 22, INK, 600 )
		for i, s in enumerate( self.subtitles ): self.text( 24, 58 + 20 * i, s, 14, INK2 )

		for p, ( ptitle, mode, field ) in enumerate( self.panels ):

			self.text( self.px[ p ], y0 - 44, ptitle, 15, INK, 600 )
			for v, t in self.ticks:

				x = self.sx( p, v )
				self.line( x, y0 - 22, x, bottom, GRID )
				self.text( x, bottom + 18, t, 11, INK2, 400, 'middle' )

			self.line( self.sx( p, 1.0 ), y0 - 22, self.sx( p, 1.0 ), bottom, INK, 1.5 )

		stripe = 0
		for i, item in enumerate( layout ):

			y = y0 + self.rh * i
			if item[ 0 ] == 'group':

				self.text( 24, y + 4, item[ 1 ], 13, INK, 600 )
				stripe = 0
				continue

			_, label, stem, key, opts = item
			dev, new = data( stem )
			k = find( new, key )
			if stripe % 2 == 0: self.els.append( '<rect x="16" y="%s" width="%s" height="%s" fill="#f7f7f7"/>' % ( y - self.rh / 2 - 1, self.w - 28, self.rh ) )
			stripe += 1
			self.text( 34, y + 4, label, 13, INK )
			if k is None or k not in dev:

				self.text( self.px[ 0 ], y + 4, 'no data: ' + key, 12, RED )
				continue

			for p, ( ptitle, mode, field ) in enumerate( self.panels ):

				d, n = dev[ k ].get( mode, [] ), new[ k ].get( mode, [] )
				if field == 'bytesPerOp' and opts.get( 'bytes_text' ):

					self.text( self.sx( p, 1.0 ) + 10, y + 4, opts[ 'bytes_text' ], 12, INK2 )
					continue

				dv, nv = med( d, field ), med( n, field )
				if dv is None or nv is None:

					self.text( self.sx( p, 1.0 ) + 10, y + 4, 'n/m', 12, INK2 )
					continue

				if field == 'bytesPerOp':

					dv = 0 if dv < 0.5 else dv
					nv = 0 if nv < 0.5 else nv
					if not dv and not nv:

						self.text( self.sx( p, 1.0 ) + 10, y + 4, 'none', 12, INK2 )
						continue

				ratio = ( nv / dv ) if dv else 1.0
				x = self.sx( p, ratio if nv else self.lo )
				self.line( x, y, self.sx( p, 1.0 ), y, LINK, 3 )

				noisy, wx = False, 0
				if field == 'nsPerOp':

					da, na = [ r[ field ] for r in d ], [ r[ field ] for r in n ]
					if len( da ) == len( na ) and len( da ) > 1:

						rr = [ b / a for a, b in zip( da, na ) ]
						self.whisker( self.sx( p, min( rr ) ), self.sx( p, max( rr ) ), y )
						wx = self.sx( p, max( rr ) )
						noisy = min( rr ) <= 1.0 <= max( rr )

				self.dot( x, y )
				slower = nv > dv * 1.05 and not noisy
				words = 'within noise' if noisy else factor( dv, nv )
				if self.absolute and field == 'nsPerOp': words = '%s to %s, %s' % ( fmt( dv ), fmt( nv ), words )
				self.text( max( self.sx( p, 1.0 ), x, wx ) + 10, y + 4, words, 12, INK2 if noisy else ( INK if not slower else RED ), 400 if noisy or abs( 1 - ratio ) <= 0.05 else 600 )

		self.footer( bottom + 52 )
		self.write( out, bottom + 52 + self.notes_height() )

	def notes_height( self ):

		return 30 + 22 * sum( len( self.wrapped( t ) ) for t in self.notes )

	def wrapped( self, t ):

		import textwrap
		return textwrap.wrap( t, 205, subsequent_indent = '    ' )

	def footer( self, y ):

		for t in self.notes:

			for part in self.wrapped( t ):

				self.text( 24, y, part, 12, INK2 )
				y += 18

			y += 4

	def write( self, out, h ):

		svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" font-family="Inter, Helvetica, Arial, sans-serif"><rect width="%d" height="%d" fill="%s"/>%s</svg>' % ( self.w, h, self.w, h, self.w, h, SURF, ''.join( self.els ) )
		open( os.path.join( OUTDIR, out ), 'w' ).write( svg )
		print( 'wrote', out, len( svg ) // 1024, 'KiB', self.w, h, 'rows', sum( 1 for x in self.layout_rows ) if hasattr( self, 'layout_rows' ) else '' )


def group( title ):

	return ( 'group', title )


def row( label, stem, key, **opts ):

	return ( 'row', label, stem, key, opts )


# ---------------------------------------------------------------------------------------------- figure 1: Box3 and toNonIndexed

TIME = [
	group( 'Box3.applyMatrix4() and the code that calls it' ),
	row( 'Box3.applyMatrix4(), rotation, scale, translation', 'ab-r19f', 'Box3.applyMatrix4 rotation, scale and translation' ),
	row( 'Box3.applyMatrix4(), scale and translation', 'ab-r19f', 'Box3.applyMatrix4 scale and translation only' ),
	row( 'Box3.setFromObject(), 10,000 meshes', 'ab-uwm', 'Box3.setFromObject 10000 meshes in a tree', bytes_text = 'bimodal, see note' ),
	row( 'InstancedMesh.computeBoundingBox(), 100k instances', 'ab-uwm', 'InstancedMesh.computeBoundingBox 100000 instances', bytes_text = 'bimodal, see note' ),
	row( 'control: perspective matrix ( the old code runs )', 'ab-r19f', 'Box3.applyMatrix4 perspective matrix' ),
	group( 'BufferGeometry.toNonIndexed(), 300k triangles' ),
	row( 'Float32 position, normal, uv', 'ab-g', 'toNonIndexed grid 300k triangles, position f32 + normal f32 + uv f32' ),
	row( 'position Int16 normalized', 'ab-g', 'toNonIndexed grid 300k triangles, position i16n' ),
	row( 'position interleaved', 'ab-g', 'toNonIndexed grid 300k triangles, position itl' ),
	row( 'position Float64', 'ab-g', 'toNonIndexed grid 300k triangles, position f64' ),
	row( 'position, tangent x4, color Uint8 x4', 'ab-g', 'toNonIndexed grid 300k triangles, position f32 + tangent' ),
	row( '10k triangles ( small geometry )', 'ab-g', 'toNonIndexed 10k triangles' ),
]

fig = Figure(
	'Box3.applyMatrix4() and toNonIndexed(): time and allocation, dev against the branch',
	[
		'Each dot is the median of the branch as a fraction of the median of dev ( dev = 1, logarithmic axis, left is better ); the text is dev divided by the branch. The grey bar is the range of the paired rounds',
		'( round r of dev against round r of the branch ); "within noise" = the rounds do not agree on the direction. Node 22.23.5, one process per measurement.',
		'Clean: the accessors have seen one kind of typed array. Polluted: they have seen seven ( Float32, Uint16, Uint32, Uint8, Int16, Int8, Float64 ), as in an application that loads models.',
	],
	[ ( 'time, clean process', 'clean', 'nsPerOp' ), ( 'time, polluted process', 'polluted', 'nsPerOp' ), ( 'bytes allocated per call, polluted process', 'polluted', 'bytesPerOp' ) ],
	0.04, 1.5, [ ( 0.05, '0.05' ), ( 0.1, '0.1' ), ( 0.2, '0.2' ), ( 0.5, '0.5' ), ( 1.0, 'dev' ) ], 220, 85,
	[
		'Source: ab-r19f ( applyMatrix4 rows, 3 paired rounds ), ab-uwm ( setFromObject and computeBoundingBox, 5 rounds ) and ab-g ( toNonIndexed, 5 rounds ); dev = 0af19d9ab9. Allocation = change of heapUsed + external per call in the polluted process.',
		'Bytes panel: none = nothing allocated before and after. The garbage of dev in the two rows of setFromObject() and computeBoundingBox() is bimodal from process to process ( 471 B or 1.92 MB, and 1.96 KB or 19.2 MB per call ), so no ratio is drawn; the branch allocates 266 B and 671 B in every process.',
		'The control row runs the corner code on both sides: its clean rounds read 0.78 to 0.95 and its polluted rounds 1.02, which is the size of the noise of this shared 4-core VM. Normalized Int16 and Float64 positions are not faster in a clean process ( the rounds scatter around 1.0 ); their gain is in the polluted column.',
		'V8 only ( Node 22 ); no GPU is involved in any of these paths.',
	],
	False,
	margin = 150,
)
fig.layout_rows = [ x for x in TIME if x[ 0 ] == 'row' ]
fig.render( TIME, 'fig-b3-time.svg' )

# ---------------------------------------------------------------------------------------------- figure 2: updateMatrixWorld

SC = 'Scene.updateMatrixWorld '
GCS = ', after a garbage collection'
SCENES = [
	group( 'Flag set on the static branch ( the contract kept )' ),
	row( '100k static objects, scene flagged', 'ab-r19f', SC + '100000 3D objects that do not move, scene flagged' ),
	row( 'same, matrixAutoUpdate false on all objects', 'ab-r19f', SC + '100000 3D objects that do not move (matrixAutoUpdate false on all), scene flagged' ),
	row( '100k static + 1000 moving, static group flagged', 'ab-r19f', SC + '100000 static + 1000 moving 3D objects, static group flagged' ),
	row( 'same, matrixAutoUpdate false on the static objects', 'ab-r19f', SC + '100000 static (matrixAutoUpdate false on all) + 1000 moving 3D objects, static group flagged' ),
	group( 'Flag never set, matrixAutoUpdate true ( every existing application )' ),
	row( '100k objects', 'ab-r19f', SC + '100000 3D objects, flag never set' ),
	row( '2000 objects', 'ab-r19f', SC + '2000 3D objects, flag never set' ),
	row( '20,000 objects that all move', 'ab-r19f', SC + '20000 3D objects that all move, flag never set' ),
	row( '100k objects, after a garbage collection', 'ab-gc', SC + '100000 3D objects, flag never set (cost of the new check)' + GCS ),
	row( '2000 objects, after a garbage collection', 'ab-gc', SC + '2000 3D objects, flag never set (cost of the new check)' + GCS ),
	row( '20,000 objects that all move, after a garbage collection', 'ab-gc', SC + '20000 3D objects that all move, flag never set' + GCS ),
	group( 'Flag never set, matrixAutoUpdate false on every object ( frozen scenes )' ),
	row( '100k frozen objects', 'ab-frz', SC + '100000 frozen 3D objects (matrixAutoUpdate false on all), flag never set' ),
	row( '100k frozen + 1000 moving', 'ab-frz', SC + '100000 frozen (matrixAutoUpdate false on all) + 1000 moving 3D objects, flag never set' ),
	row( '100k frozen objects, after a garbage collection', 'ab-frz', SC + '100000 frozen 3D objects (matrixAutoUpdate false on all), flag never set' + GCS ),
	row( '100k frozen + 1000 moving, after a garbage collection', 'ab-frz', SC + '100000 frozen (matrixAutoUpdate false on all) + 1000 moving 3D objects, flag never set' + GCS ),
	group( 'updateWorldMatrix( true, false ) of the ancestors' ),
	row( 'getWorldPosition(), leaf of a chain of 20', 'ab-uwm', 'Object3D.getWorldPosition of the leaf of a chain of 20, nothing has changed' ),
]

fig = Figure(
	'Object3D.matrixChildrenAutoUpdate: updateMatrixWorld() of a scene, dev against the branch',
	[
		'Each dot is the median of the branch as a fraction of the median of dev ( dev = 1, logarithmic axis, left is better ); the text gives both medians and dev divided by the branch.',
		'The grey bar is the range of the paired rounds ( round r of dev against round r of the branch ); "within noise" = the rounds do not agree on the direction; red = slower in every round.',
		'Clean = a fresh process, polluted = the accessors have seen seven kinds of typed arrays. Node 22.23.5, one process per measurement.',
	],
	[ ( 'time, clean process', 'clean', 'nsPerOp' ), ( 'time, polluted process', 'polluted', 'nsPerOp' ) ],
	5e-8, 2.2, [ ( 1e-7, '1e-7' ), ( 1e-5, '1e-5' ), ( 1e-3, '0.001' ), ( 0.1, '0.1' ), ( 1.0, 'dev' ) ], 300, 190,
	[
		'Source: ab-r19f ( 3 paired rounds ), ab-gc and ab-frz ( 5 rounds ), ab-uwm ( 5 rounds ); dev = 0af19d9ab9. The first group is one call that returns at its first check: the 100k objects are not visited. The realistic rows are the third and fourth: 1000 objects move next to 100,000 that do not.',
		'Second and third group: the code path of an application that does not use the flag. The rows with matrixAutoUpdate true recompute the world matrix of every object, so the walk does not read the new field; in a frozen scene it reads it once per object, which is the +2 to +12 % of the polluted rows ( 8 bytes more per object in a walk that is bound by memory ).',
		'The polluted row "2000 objects" of the second group reads 1.67 x slower in this run; after a garbage collection the same row reads 169.8 and 173.2 us ( clean: 144.2 and 144.4 us ): a position of the objects in memory, not the check. getWorldPosition(): 26 ns more per call for a chain of 20 plain objects.',
		'The scene of ten classes built a moment before its first call in a polluted process is not drawn here, see fig-b3-steady.svg. V8 only; no GPU is involved.',
	],
	True,
	margin = 280,
)
fig.layout_rows = [ x for x in SCENES if x[ 0 ] == 'row' ]
fig.render( SCENES, 'fig-b3-scenes.svg' )

# ---------------------------------------------------------------------------------------------- figure 3: steady state of the scene of ten classes, one dot per process

rows = collections.defaultdict( list )
for l in open( os.path.join( HERE, 'steady-dist.txt' ) ):

	p = l.split()
	if len( p ) < 10: continue
	rows[ ( p[ 1 ], p[ 2 ], p[ 0 ] ) ].append( statistics.median( [ float( x ) for x in p[ 3: ][ -15: ] ] ) )

els = []
W, LEFT, PW0, X0, X1, SLOW = 1180, 330, 560, 3.5, 11.0, 6.5


def tx( s, x, y, size = 13, fill = INK, weight = 400, anchor = 'start' ): els.append( '<text x="%s" y="%s" font-size="%s" fill="%s" font-weight="%s" text-anchor="%s">%s</text>' % ( x, y, size, fill, weight, anchor, html.escape( s ) ) )


def ln( x1, y1, x2, y2, stroke = GRID, w = 1, dash = None ): els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"%s/>' % ( x1, y1, x2, y2, stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )


def xs( v ): return LEFT + ( min( max( v, X0 ), X1 ) - X0 ) / ( X1 - X0 ) * PW0


conds = [
	( 'clean', 'fresh', 'clean process, scene built a moment ago' ),
	( 'clean', 'gc', 'clean process, after a garbage collection' ),
	( 'polluted', 'fresh', 'polluted process, scene built a moment ago' ),
	( 'polluted', 'gc', 'polluted process, after a garbage collection' ),
]
Y0, GH = 160, 92
tx( 'Scene of 20,000 objects of ten classes: steady state of updateMatrixWorld() per process', 24, 34, 22, INK, 600 )
import textwrap
yS = 58
for t in [
	'One dot per process: the median of the last 15 of 40 timed calls ( 20 processes per row and side ). Every process settles at about 4.3 ms or, in some processes, at 7 to 10 ms, with the old and with the new code alike. The dashed line at 6.5 ms separates the two states ( "slow" ).',
	'Flag never set. Scene built a moment ago = the first call follows the construction of the scene; after a garbage collection = a collection ran in between. Node 22.23.5.',
]:

	for part in textwrap.wrap( t, 150 ):

		tx( part, 24, yS, 14, INK2 )
		yS += 20

bottom = Y0 + GH * len( conds ) - 14
for v in range( 4, 12 ):

	ln( xs( v ), Y0 - 28, xs( v ), bottom, GRID )
	tx( '%d ms' % v, xs( v ), bottom + 18, 11, INK2, 400, 'middle' )

ln( xs( SLOW ), Y0 - 28, xs( SLOW ), bottom, INK2, 1.5, '5 4' )
tx( 'slow above 6.5 ms', xs( SLOW ) + 6, Y0 - 32, 11, INK2, 600 )
for g, ( mode, state, title ) in enumerate( conds ):

	top = Y0 + GH * g
	if g % 2 == 0: els.append( '<rect x="16" y="%s" width="%s" height="%s" fill="#f7f7f7"/>' % ( top - 22, W - 28, GH - 6 ) )
	tx( title, 24, top + 4, 13, INK, 600 )
	for s, ( side, name, fill ) in enumerate( [ ( 'base', 'dev', GREY ), ( 'cand', 'this branch', BLUE ) ] ):

		vals = sorted( rows[ ( mode, state, side ) ] )
		yc = top + 18 + 30 * s
		tx( name, LEFT - 14, yc + 4, 12, INK2, 400, 'end' )
		slow = sum( 1 for v in vals if v > SLOW )
		for i, v in enumerate( vals ):

			els.append( '<circle cx="%.1f" cy="%.1f" r="4.6" fill="%s" stroke="%s" stroke-width="1.5"/>' % ( xs( v ), yc + ( ( i % 4 ) - 1.5 ) * 5, fill, SURF ) )

		tx( '%d of %d slow, median %.2f ms' % ( slow, len( vals ), statistics.median( vals ) ), LEFT + PW0 + 18, yc + 4, 12, INK, 600 if slow >= 5 else 400 )

yF = bottom + 48
for t in [
	'Source: steady-dist.txt ( mix-steady.mjs, run by run-steady.sh ); the table of the counts is steady-dist.tables.txt. Only the third condition differs between the two sides ( 2 of 20 slow with the old code, 11 of 20 with the new; Fisher\'s exact test p = 0.006 ).',
	'Ablations ( steady-abl.txt, steady-neutral.txt, steady-copy.txt, variants/ ): in three series of this condition the old code had 2, 2 and 0 slow processes of 20, a byte-identical copy of it 0 of 20, the old code with an unrelated field 2 of 20 and the old code with a statement that never runs 0 of 20; the branch without the constructor field, without the early return of updateMatrixWorld(), and the old code with only the field, copy() and toJSON() had 3, 3 and 7 of 20. No part of the change reproduces the 11 of 20; the cause is not established.',
]:

	for part in textwrap.wrap( t, 185, subsequent_indent = '    ' ):

		tx( part, 24, yF, 12, INK2 )
		yF += 18

	yF += 4

H = yF + 12
svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" font-family="Inter, Helvetica, Arial, sans-serif"><rect width="%d" height="%d" fill="%s"/>%s</svg>' % ( W, H, W, H, W, H, SURF, ''.join( els ) )
open( os.path.join( OUTDIR, 'fig-b3-steady.svg' ), 'w' ).write( svg )
print( 'wrote fig-b3-steady.svg', len( svg ) // 1024, 'KiB', W, H )
