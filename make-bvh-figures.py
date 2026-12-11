# Figures of the pull request claude/bvh-mesh ( BVHMesh ).
# usage: python3 make-bvh-figures.py [outdir]     reads out-final-clean.jsonl, out-final-build.jsonl and build-small-4.jsonl next to this script and writes
#        fig-bvh-time.svg      time per ray of Mesh and BVHMesh against the number of triangles, one panel per geometry
#        fig-bvh-speedup.svg   Mesh / BVHMesh against the number of triangles: all sizes, and the sizes around the default of minTriangles
#        fig-bvh-build.svg     the time of a build and the memory of the hierarchy per triangle
# Colors: one hue per geometry ( slots 1 to 4 of the reference palette, validated in light mode, adjacent pairs ), Mesh in a dark grey; the text is always in the ink colors,
# every line has a direct label and the numbers are in the tables of the pull request ( the contrast of three hues is below 3:1, so the labels are not optional ).
import collections, html, json, math, os, statistics, sys

HERE = os.path.dirname( os.path.abspath( __file__ ) )
OUTDIR = sys.argv[ 1 ] if len( sys.argv ) > 1 else HERE
INK, INK2, GRID, SURF, MESH = '#191919', '#595959', '#e6e6e6', '#ffffff', '#595959'
HUE = { 'sphere': '#257de0', 'terrain': '#f47230', 'soup': '#00b894', 'soupbig': '#f2a600' }
ORDER = [ 'sphere', 'terrain', 'soup', 'soupbig' ]
NAME = { 'sphere': 'sphere', 'terrain': 'terrain', 'soup': 'small triangles', 'soupbig': 'large triangles' }
TITLE = { 'sphere': 'Sphere', 'terrain': 'Terrain ( a grid with heights )', 'soup': 'Small triangles at random', 'soupbig': 'Large triangles at random ( they all overlap )' }
FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"


def load( name ):

	path = os.path.join( HERE, name )
	return [ json.loads( l ) for l in open( path ) if l.startswith( '{' ) ] if os.path.exists( path ) else []


def rounds( rows ):

	by = collections.defaultdict( lambda: { 'mesh': [], 'bvh': [], 'bytes': 0, 'hpr': 0 } )
	for r in rows:

		if r[ 'variant' ] in ( 'mesh', 'bvh' ):

			k = ( r[ 'geom' ], r[ 'tris' ] )
			by[ k ][ r[ 'variant' ] ].append( r[ 'medianNs' ] )
			by[ k ][ 'hpr' ] = r[ 'hitsPerRay' ]
			if r[ 'variant' ] == 'bvh': by[ k ][ 'bytes' ] = r[ 'bvhBytes' ]

	return by


def keep( g, t ):

	return t >= 24 or g == 'terrain'


def stat( v ):

	ratios = [ a / b for a, b in zip( v[ 'mesh' ], v[ 'bvh' ] ) ]
	return statistics.median( v[ 'mesh' ] ), statistics.median( v[ 'bvh' ] ), statistics.median( v[ 'mesh' ] ) / statistics.median( v[ 'bvh' ] ), min( ratios ), max( ratios )


def fmt_ns( ns ):

	if ns >= 1e6: return '%.1f ms' % ( ns / 1e6 )
	if ns >= 1e3: return '%.1f µs' % ( ns / 1e3 )
	return '%d ns' % round( ns )


def fmt_x( x ):

	return ( '%.2f' % x if x < 10 else ( '%.1f' % x if x < 100 else '%d' % round( x ) ) ) + '×'


class Axis:

	def __init__( self, lo, hi, p0, p1, log = True ):

		self.lo, self.hi, self.p0, self.p1, self.log = lo, hi, p0, p1, log

	def __call__( self, v ):

		if self.log: f = ( math.log10( v ) - math.log10( self.lo ) ) / ( math.log10( self.hi ) - math.log10( self.lo ) )
		else: f = ( v - self.lo ) / ( self.hi - self.lo )
		return self.p0 + f * ( self.p1 - self.p0 )


class Svg:

	def __init__( self, w, h, title, desc ):

		self.w, self.h, self.els, self.title, self.desc = w, h, [], title, desc

	def text( self, x, y, s, size = 13, fill = INK, weight = 400, anchor = 'start' ):

		self.els.append( '<text x="%.1f" y="%.1f" font-size="%s" fill="%s" font-weight="%s" text-anchor="%s">%s</text>' % ( x, y, size, fill, weight, anchor, html.escape( s ) ) )

	def line( self, x1, y1, x2, y2, stroke = GRID, w = 1, dash = None ):

		self.els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"%s/>' % ( x1, y1, x2, y2, stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )

	def poly( self, pts, stroke, w = 2, dash = None ):

		self.els.append( '<polyline points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"%s/>' % ( ' '.join( '%.1f,%.1f' % p for p in pts ), stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )

	def dot( self, x, y, color, r = 4.5, hollow = False, tip = None ):

		inner = '<title>%s</title>' % html.escape( tip ) if tip else ''
		if hollow: self.els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2.5">%s</circle>' % ( x, y, r, SURF, color, inner ) )
		else: self.els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2">%s</circle>' % ( x, y, r, color, SURF, inner ) )

	def rect( self, x, y, w, h, fill, opacity = 1 ):

		self.els.append( '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" fill-opacity="%s"/>' % ( x, y, w, h, fill, opacity ) )

	def write( self, name ):

		body = '\n'.join( self.els )
		svg = ( '<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="%s" role="img" aria-labelledby="t d">\n<title id="t">%s</title>\n<desc id="d">%s</desc>\n'
		        '<rect width="%d" height="%d" fill="%s"/>\n%s\n</svg>\n' ) % ( self.w, self.h, self.w, self.h, FONT, html.escape( self.title ), html.escape( self.desc ), self.w, self.h, SURF, body )
		open( os.path.join( OUTDIR, name ), 'w' ).write( svg )
		print( 'wrote', name )


def spread( items, gap, lo, hi ):

	# items: [ ( y, key ) ]; moves the labels apart by at least gap, keeps them inside lo..hi
	items = sorted( items )
	ys = [ y for y, _ in items ]
	for i in range( 1, len( ys ) ): ys[ i ] = max( ys[ i ], ys[ i - 1 ] + gap )
	over = ys[ -1 ] - hi
	if over > 0:

		ys = [ y - over for y in ys ]
		for i in range( len( ys ) - 2, -1, -1 ): ys[ i ] = min( ys[ i ], ys[ i + 1 ] - gap )

	return { k: max( lo, y ) for y, ( _, k ) in zip( ys, items ) }


def legend_geoms( svg, x, y ):

	for g in ORDER:

		svg.dot( x, y - 4, HUE[ g ], 5 )
		svg.text( x + 12, y, NAME[ g ], 13, INK )
		x += 12 + 6.9 * len( NAME[ g ] ) + 30

	return x


# ---------------------------------------------------------------------------------------------------------------------------------------------------------------

clean = rounds( load( 'out-final-clean.jsonl' ) )
sizes = { g: sorted( t for ( gg, t ) in clean if gg == g and keep( g, t ) ) for g in ORDER }


def figure_time():

	W, PW, PH, LM, RM, GAP = 1180, 372, 236, 62, 128, 14
	svg = Svg( W, 880, 'BVHMesh: time of one raycast against the number of triangles',
	           'Four panels, one per geometry. Each has two lines, the time of Mesh and the time of BVHMesh for one ray, against the number of triangles, both axes logarithmic. '
	           'The two lines are as far apart as the speedup in the table of the pull request.' )
	svg.text( 24, 36, 'BVHMesh: time of one raycast against the number of triangles', 22, INK, 600 )
	svg.text( 24, 62, 'raycaster.intersectObject( mesh ), median of 5 rounds that alternate between the two classes, Node 22 on a shared four-core machine, lower is better.', 14, INK2 )
	svg.text( 24, 82, 'Both axes are logarithmic and the same in every panel. The dashed line is 100 triangles, the default of minTriangles: a geometry with fewer triangles gets no hierarchy.', 14, INK2 )

	svg.dot( 34, 108, MESH, 5 )
	svg.text( 46, 112, 'Mesh', 13, INK )
	x = 112
	for g in ORDER:

		svg.dot( x, 108, HUE[ g ], 5 )
		x += 12
	svg.text( x, 112, 'BVHMesh, in the color of the geometry', 13, INK )

	ya = lambda top: Axis( 5e2, 5e7, top + PH, top )
	xa = lambda left: Axis( 14, 7e5, left, left + PW )
	yticks = [ ( 1e3, '1 µs' ), ( 1e4, '10 µs' ), ( 1e5, '100 µs' ), ( 1e6, '1 ms' ), ( 1e7, '10 ms' ) ]
	xticks = [ ( 100, '100' ), ( 1e3, '1,000' ), ( 1e4, '10,000' ), ( 1e5, '100,000' ) ]

	for i, g in enumerate( ORDER ):

		col, row = i % 2, i // 2
		left = 24 + LM + col * ( LM + PW + RM + GAP )
		top = 176 + row * ( PH + 112 )
		X, Y = xa( left ), ya( top )
		svg.text( left - LM + 14, top - 40, TITLE[ g ], 15, INK, 600 )
		hits = [ clean[ ( g, t ) ][ 'hpr' ] for t in sizes[ g ] ]
		lo, hi = min( hits ), max( hits )
		svg.text( left - LM + 14, top - 20, ( 'about %d hits per ray' % round( statistics.mean( hits ) ) ) if lo > 1.5 and hi < 3 else ( '%.1f to %s hits per ray' % ( lo, ( '%d' % round( hi ) ) if hi >= 10 else '%.1f' % hi ) ), 12, INK2 )

		for v, t in yticks:

			svg.line( left, Y( v ), left + PW, Y( v ), GRID )
			svg.text( left - 8, Y( v ) + 4, t, 11, INK2, 400, 'end' )

		for v, t in xticks:

			svg.line( X( v ), top, X( v ), top + PH, GRID )
			svg.text( X( v ), top + PH + 18, t, 11, INK2, 400, 'middle' )

		svg.line( X( 100 ), top, X( 100 ), top + PH, INK2, 1.2, '5 4' )
		svg.text( X( 100 ) + 6, top + 12, 'minTriangles', 11, INK2 )
		svg.text( left + PW / 2, top + PH + 38, 'triangles', 12, INK2, 400, 'middle' )

		pm, pb = [], []
		for t in sizes[ g ]:

			m, b, ratio, lo, hi = stat( clean[ ( g, t ) ] )
			pm.append( ( X( t ), Y( m ), t, m, b, ratio ) )
			pb.append( ( X( t ), Y( b ), t, m, b, ratio ) )

		svg.poly( [ ( p[ 0 ], p[ 1 ] ) for p in pm ], MESH, 2 )
		svg.poly( [ ( p[ 0 ], p[ 1 ] ) for p in pb ], HUE[ g ], 2 )
		for p in pm: svg.dot( p[ 0 ], p[ 1 ], MESH, 4.5, False, '%s, %d triangles: Mesh %s per ray, BVHMesh %s per ray, %s' % ( NAME[ g ], p[ 2 ], fmt_ns( p[ 3 ] ), fmt_ns( p[ 4 ] ), fmt_x( p[ 5 ] ) ) )
		for p in pb: svg.dot( p[ 0 ], p[ 1 ], HUE[ g ], 4.5, False, '%s, %d triangles: Mesh %s per ray, BVHMesh %s per ray, %s' % ( NAME[ g ], p[ 2 ], fmt_ns( p[ 3 ] ), fmt_ns( p[ 4 ] ), fmt_x( p[ 5 ] ) ) )

		last = pm[ -1 ]
		ly = spread( [ ( pm[ -1 ][ 1 ], 'mesh' ), ( pb[ -1 ][ 1 ], 'bvh' ) ], 17, top + 8, top + PH - 4 )
		svg.text( last[ 0 ] + 12, ly[ 'mesh' ] + 4, 'Mesh  %s' % fmt_ns( last[ 3 ] ), 12, INK )
		svg.text( last[ 0 ] + 12, ly[ 'bvh' ] + 4, 'BVHMesh  %s' % fmt_ns( last[ 4 ] ), 12, INK )

	svg.text( 24, 856, 'The tables of the pull request have every row: the two times, the ratio, the lowest and the highest ratio of the 5 rounds, and the hits per ray.', 12, INK2 )
	svg.write( 'fig-bvh-time.svg' )


def figure_speedup():

	W, H = 1180, 600
	svg = Svg( W, H, 'BVHMesh: how many times as fast as Mesh, against the number of triangles',
	           'Two panels with the same four lines, one per geometry. Left: all sizes, both axes logarithmic. Right: the sizes up to 260 triangles, where BVHMesh starts to pay, with a linear axis and '
	           'the lowest and the highest ratio of the 5 rounds; an open marker is a row whose rounds are on both sides of 1.')
	svg.text( 24, 36, 'BVHMesh: how many times as fast as Mesh', 22, INK, 600 )
	svg.text( 24, 62, 'Time of Mesh divided by the time of BVHMesh for one ray, median of 5 rounds, Node 22 on a shared four-core machine, higher is better, 1 is the same time.', 14, INK2 )
	svg.text( 24, 82, 'Right: the sizes around the default of minTriangles ( dashed ); the bars are the lowest and the highest ratio of a single round, an open marker has rounds on both sides of 1.', 14, INK2 )
	legend_geoms( svg, 34, 112 )

	PH, top = 330, 160
	# left: everything
	left, PW = 70, 470
	X, Y = Axis( 14, 7e5, left, left + PW ), Axis( 0.5, 2e4, top + PH, top )
	for v, t in ( ( 1, '1×' ), ( 10, '10×' ), ( 100, '100×' ), ( 1e3, '1,000×' ), ( 1e4, '10,000×' ) ):

		svg.line( left, Y( v ), left + PW, Y( v ), GRID if v != 1 else INK, 1 if v != 1 else 1.5 )
		svg.text( left - 8, Y( v ) + 4, t, 11, INK2, 400, 'end' )

	for v, t in ( ( 100, '100' ), ( 1e3, '1,000' ), ( 1e4, '10,000' ), ( 1e5, '100,000' ) ):

		svg.line( X( v ), top, X( v ), top + PH, GRID )
		svg.text( X( v ), top + PH + 18, t, 11, INK2, 400, 'middle' )

	svg.line( X( 100 ), top, X( 100 ), top + PH, INK2, 1.2, '5 4' )
	svg.text( X( 100 ) + 6, top + 12, 'minTriangles', 11, INK2 )
	svg.text( left + PW / 2, top + PH + 38, 'triangles', 12, INK2, 400, 'middle' )
	svg.text( left + PW - 4, Y( 1 ) + 16, 'the same time as Mesh', 11, INK2, 400, 'end' )
	ends = []
	for g in ORDER:

		pts = []
		for t in sizes[ g ]:

			m, b, ratio, lo, hi = stat( clean[ ( g, t ) ] )
			pts.append( ( X( t ), Y( ratio ), t, m, b, ratio ) )

		svg.poly( [ ( p[ 0 ], p[ 1 ] ) for p in pts ], HUE[ g ], 2 )
		for p in pts: svg.dot( p[ 0 ], p[ 1 ], HUE[ g ], 4.5, False, '%s, %d triangles: Mesh %s per ray, BVHMesh %s per ray, %s' % ( NAME[ g ], p[ 2 ], fmt_ns( p[ 3 ] ), fmt_ns( p[ 4 ] ), fmt_x( p[ 5 ] ) ) )
		ends.append( ( pts[ -1 ][ 1 ], g, { 'x': pts[ -1 ][ 0 ], 'r': pts[ -1 ][ 5 ] } ) )

	ly = spread( [ ( y, g ) for y, g, _ in ends ], 17, top + 8, top + PH - 4 )
	for y, g, last in ends: svg.text( last[ 'x' ] + 12, ly[ g ] + 4, '%s  %s' % ( NAME[ g ], fmt_x( last[ 'r' ] ) ), 12, INK )

	# right: the crossover
	left2, PW2 = 760, 270
	X2, Y2 = Axis( 16, 300, left2, left2 + PW2 ), Axis( 0.5, 8.5, top + PH, top, False )
	for v in range( 1, 9 ):

		svg.line( left2, Y2( v ), left2 + PW2, Y2( v ), GRID if v != 1 else INK, 1 if v != 1 else 1.5 )
		svg.text( left2 - 8, Y2( v ) + 4, '%d×' % v, 11, INK2, 400, 'end' )

	for v, t in ( ( 20, '20' ), ( 50, '50' ), ( 100, '100' ), ( 200, '200' ) ):

		svg.line( X2( v ), top, X2( v ), top + PH, GRID )
		svg.text( X2( v ), top + PH + 18, t, 11, INK2, 400, 'middle' )

	svg.line( X2( 100 ), top, X2( 100 ), top + PH, INK2, 1.2, '5 4' )
	svg.text( X2( 100 ) + 6, top + 12, 'minTriangles', 11, INK2 )
	svg.text( left2 + PW2 / 2, top + PH + 38, 'triangles', 12, INK2, 400, 'middle' )
	svg.text( left2 + PW2 - 4, Y2( 1 ) + 15, 'slower than Mesh', 11, INK2, 400, 'end' )
	ends = []
	for g in ORDER:

		pts = []
		for t in sizes[ g ]:

			if t > 260: continue
			m, b, ratio, lo, hi = stat( clean[ ( g, t ) ] )
			pts.append( ( X2( t ), Y2( ratio ), t, m, b, ratio, lo, hi ) )

		for p in pts: svg.line( p[ 0 ], Y2( p[ 6 ] ), p[ 0 ], Y2( p[ 7 ] ), '#8a8a8a', 1.5 )
		svg.poly( [ ( p[ 0 ], p[ 1 ] ) for p in pts ], HUE[ g ], 2 )
		for p in pts: svg.dot( p[ 0 ], p[ 1 ], HUE[ g ], 4.5, p[ 6 ] < 1 < p[ 7 ], '%s, %d triangles: Mesh %s per ray, BVHMesh %s per ray, %s ( the 5 rounds: %.2f to %.2f )' % ( NAME[ g ], p[ 2 ], fmt_ns( p[ 3 ] ), fmt_ns( p[ 4 ] ), fmt_x( p[ 5 ] ), p[ 6 ], p[ 7 ] ) )
		ends.append( ( pts[ -1 ][ 1 ], g, { 'x': pts[ -1 ][ 0 ], 'r': pts[ -1 ][ 5 ], 't': pts[ -1 ][ 2 ] } ) )

	ly = spread( [ ( y, g ) for y, g, _ in ends ], 17, top + 8, top + PH - 4 )
	for y, g, last in ends: svg.text( left2 + PW2 + 12, ly[ g ] + 4, '%s  %s' % ( NAME[ g ], fmt_x( last[ 'r' ] ) ), 12, INK )

	svg.text( 24, 572, 'Open marker: the 5 rounds of that row are on both sides of 1, so it makes no claim. The same numbers are in the tables of the pull request.', 12, INK2 )
	svg.write( 'fig-bvh-speedup.svg' )


def figure_build():

	small = collections.defaultdict( lambda: { 'cold': [], 'late': [], 'early': [], 'reps': 0 } )
	for r in load( 'build-small-4.jsonl' ):

		v = small[ ( r[ 'geom' ], r[ 'tris' ] ) ]
		v[ 'cold' ].append( r[ 'coldMs' ] )
		v[ 'late' ].append( r[ 'lateMedianMs' ] )
		v[ 'early' ].append( r[ 'earlyMedianMs' ] )
		v[ 'reps' ] = r[ 'reps' ]

	mem = collections.defaultdict( list )
	for r in load( 'out-final-build.jsonl' ):

		if r.get( 'variant' ) == 'build': mem[ r[ 'geom' ] ].append( ( r[ 'tris' ], r[ 'bytesPerTri' ], r[ 'peakBytesPerTri' ] ) )

	W, H = 1180, 560
	svg = Svg( W, H, 'BVHMesh: the time of a build and the memory of the hierarchy',
	           'Left: microseconds per triangle that building the hierarchy takes, against the number of triangles, one line per geometry, for builds after the first one ( solid ) and for the first build '
	           'of the page ( hollow ), both axes logarithmic. Right: bytes per triangle of the hierarchy that stays and of the arrays that exist while it is built, one row per geometry.' )
	svg.text( 24, 36, 'BVHMesh: what the hierarchy costs to build and to keep', 22, INK, 600 )
	svg.text( 24, 62, 'Build time per triangle ( left ) and memory per triangle ( right ). Node 22 on a shared four-core machine, one process for every row, lower is better.', 14, INK2 )
	svg.text( 24, 82, 'Solid: a build after the first one, the median of the second half of 20 to 400 builds. Hollow: the first build of the process, which also has to compile the code of the builder.', 14, INK2 )
	legend_geoms( svg, 34, 112 )

	PH, top = 300, 160
	left, PW = 80, 440
	X, Y = Axis( 60, 7e5, left, left + PW ), Axis( 0.3, 30, top + PH, top )
	for v, t in ( ( 0.5, '0.5 µs' ), ( 1, '1 µs' ), ( 2, '2 µs' ), ( 5, '5 µs' ), ( 10, '10 µs' ), ( 20, '20 µs' ) ):

		svg.line( left, Y( v ), left + PW, Y( v ), GRID )
		svg.text( left - 8, Y( v ) + 4, t, 11, INK2, 400, 'end' )

	for v, t in ( ( 100, '100' ), ( 1e3, '1,000' ), ( 1e4, '10,000' ), ( 1e5, '100,000' ) ):

		svg.line( X( v ), top, X( v ), top + PH, GRID )
		svg.text( X( v ), top + PH + 18, t, 11, INK2, 400, 'middle' )

	svg.text( left + PW / 2, top + PH + 38, 'triangles', 12, INK2, 400, 'middle' )
	svg.text( left - 56, top - 14, 'microseconds per triangle', 12, INK2, 400, 'start' )
	ends = []
	for g in ORDER:

		keys = sorted( k for k in small if k[ 0 ] == g )
		late = [ ( X( t ), Y( statistics.median( small[ ( g, t ) ][ 'late' ] ) * 1e3 / t ), t, statistics.median( small[ ( g, t ) ][ 'late' ] ), statistics.median( small[ ( g, t ) ][ 'early' ] ) ) for _, t in keys ]
		cold = [ ( X( t ), Y( statistics.median( small[ ( g, t ) ][ 'cold' ] ) * 1e3 / t ), t, statistics.median( small[ ( g, t ) ][ 'cold' ] ) ) for _, t in keys ]
		svg.poly( [ ( p[ 0 ], p[ 1 ] ) for p in cold ], HUE[ g ], 1.2, '4 4' )
		svg.poly( [ ( p[ 0 ], p[ 1 ] ) for p in late ], HUE[ g ], 2 )
		for p in cold: svg.dot( p[ 0 ], p[ 1 ], HUE[ g ], 4.5, True, '%s, %d triangles: the first build took %.1f ms ( %.2f µs per triangle )' % ( NAME[ g ], p[ 2 ], p[ 3 ], p[ 3 ] * 1e3 / p[ 2 ] ) )
		for p in late: svg.dot( p[ 0 ], p[ 1 ], HUE[ g ], 4.5, False, '%s, %d triangles: a later build took %.2f ms ( %.2f µs per triangle ), builds 2 to 21 took %.2f ms' % ( NAME[ g ], p[ 2 ], p[ 3 ], p[ 3 ] * 1e3 / p[ 2 ], p[ 4 ] ) )
		ends.append( ( late[ -1 ][ 1 ], g, { 'x': late[ -1 ][ 0 ], 'v': late[ -1 ][ 3 ] * 1e3 / late[ -1 ][ 2 ] } ) )

	ly = spread( [ ( y, g ) for y, g, _ in ends ], 17, top + 8, top + PH - 4 )
	for y, g, last in ends: svg.text( last[ 'x' ] + 12, ly[ g ] + 4, '%s  %.2f µs' % ( NAME[ g ], last[ 'v' ] ), 12, INK )

	# right: memory
	left2, PW2 = 800, 300
	X2 = Axis( 0, 180, left2, left2 + PW2, False )
	rows = { g: top + 56 + i * 62 for i, g in enumerate( ORDER ) }
	for v in range( 0, 181, 30 ):

		svg.line( X2( v ), top + 18, X2( v ), top + PH, GRID )
		svg.text( X2( v ), top + PH + 18, '%d' % v, 11, INK2, 400, 'middle' )

	svg.text( left2 + PW2 / 2, top + PH + 38, 'bytes per triangle', 12, INK2, 400, 'middle' )
	svg.text( left2 - 16, top - 14, 'memory per triangle, the largest size of each geometry', 12, INK2, 400, 'start' )
	svg.text( left2 - 16, top + 4, 'small grey numbers: the range over its four sizes', 11, INK2, 400, 'start' )
	for g in ORDER:

		y = rows[ g ]
		r = sorted( mem[ g ] )
		kept, peak = r[ -1 ][ 1 ], r[ -1 ][ 2 ]
		kr = ( min( v[ 1 ] for v in r ), max( v[ 1 ] for v in r ) )
		pr = ( min( v[ 2 ] for v in r ), max( v[ 2 ] for v in r ) )
		svg.text( left2 - 16, y + 4, NAME[ g ], 13, INK, 400, 'end' )
		svg.line( X2( kept ), y, X2( peak ), y, '#8a8a8a', 1.5 )
		tip = '%s, %d triangles: the hierarchy takes %.1f bytes per triangle ( %.1f to %.1f from %d to %d triangles ), the arrays while it is built %.1f ( %.1f to %.1f )' % ( NAME[ g ], r[ -1 ][ 0 ], kept, kr[ 0 ], kr[ 1 ], r[ 0 ][ 0 ], r[ -1 ][ 0 ], peak, pr[ 0 ], pr[ 1 ] )
		svg.dot( X2( kept ), y, HUE[ g ], 6, False, tip )
		svg.dot( X2( peak ), y, HUE[ g ], 6, True, tip )
		svg.text( X2( kept ) - 11, y - 12, '%d' % round( kept ), 13, INK, 400, 'end' )
		svg.text( X2( peak ) + 11, y - 12, '%d' % round( peak ), 13, INK )
		if round( kr[ 0 ] ) != round( kr[ 1 ] ): svg.text( X2( kept ), y + 24, '%d to %d' % ( round( kr[ 0 ] ), round( kr[ 1 ] ) ), 11, INK2, 400, 'middle' )
		if round( pr[ 0 ] ) != round( pr[ 1 ] ): svg.text( X2( peak ), y + 24, '%d to %d' % ( round( pr[ 0 ] ), round( pr[ 1 ] ) ), 11, INK2, 400, 'middle' )

	svg.dot( left2 + 4, top + PH + 64, INK2, 5, False )
	svg.text( left2 + 16, top + PH + 68, 'the hierarchy that stays', 12, INK )
	svg.dot( left2 + 170, top + PH + 64, INK2, 5, True )
	svg.text( left2 + 182, top + PH + 68, 'the arrays while it is built', 12, INK )
	svg.text( 24, 536, 'The tables of the pull request have every row. The sizes of the right panel are 960 or more triangles.', 12, INK2 )
	svg.write( 'fig-bvh-build.svg' )


figure_time()
figure_speedup()
figure_build()
