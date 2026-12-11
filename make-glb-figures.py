# Figures of the pull request claude/draco-glb-round-21 ( GLTFExporter, SkinnedMesh.normalizeSkinWeights, LoaderUtils.resolveURL ).
# usage: python3 make-glb-figures.py <datadir> [outdir]
#   reads  micro-export-states.jsonl   ( Chromium: GLTFExporter, binary, synthetic geometry; base / s1 / s2 / s3 )
#          ee-none-base.json, ee-none-cand.json, ee-none-base2.json, ee-none-cand2.json   ( 40 real glb files, textures removed )
#          micro-skin-real.jsonl   ( Node: the real sources of both trees )
#          resolve-focus-a.jsonl, resolve-focus-b.jsonl   ( Node: the real sources of three trees: old, a character class regexp, new ( indexOf ) )
#   writes fig-glb-export.svg, fig-glb-assets.svg, fig-glb-small.svg
# Colors: the stages of the exporter are one hue ( blue ) from light to dark, the baseline is grey; the text is always in the ink colors; every bar and line has a direct label or
# a value, the numbers are in the tables of the pull request.
import collections, html, json, math, os, statistics, sys

DATA = sys.argv[ 1 ]
OUTDIR = sys.argv[ 2 ] if len( sys.argv ) > 2 else os.getcwd()
INK, INK2, GRID, SURF = '#191919', '#595959', '#e6e6e6', '#ffffff'
BASE = '#8c8c8c'
BLUE = [ '#a9cdf4', '#5b9fe8', '#1f6fc9' ]   # s1, s2, s3 : light to dark
HUE_A, HUE_B, HUE_C = '#257de0', '#f47230', '#00b894'
FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"


def jl( name ):

	p = os.path.join( DATA, name )
	return [ json.loads( l ) for l in open( p ) if l.startswith( '{' ) ] if os.path.exists( p ) else []


def fmt_ms( ms ):

	if ms >= 1000: return '%.2f s' % ( ms / 1000 )
	if ms >= 100: return '%d ms' % round( ms )
	if ms >= 10: return '%.1f ms' % ms
	return '%.2f ms' % ms


def fmt_us( us ):

	if us >= 1000: return fmt_ms( us / 1000 )
	if us >= 10: return '%.1f µs' % us
	return '%.2f µs' % us


def fmt_tick_us( us ):

	if us >= 1e6: return '%g s' % ( us / 1e6 )
	if us >= 1e3: return '%g ms' % ( us / 1e3 )
	return '%g µs' % us


def spread( labels, gap ):

	# labels: lists that start with a y; pushes the labels apart so that they are at least gap apart
	out, last = [], None
	for l in sorted( labels, key = lambda l: l[ 0 ] ):

		y = l[ 0 ] if last is None else max( l[ 0 ], last + gap )
		out.append( [ y ] + list( l[ 1: ] ) )
		last = y

	return out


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

	def text( self, x, y, s, size = 13, fill = INK, weight = 400, anchor = 'start', halo = False ):

		h = ' stroke="%s" stroke-width="4" stroke-linejoin="round" paint-order="stroke"' % SURF if halo else ''
		self.els.append( '<text x="%.1f" y="%.1f" font-size="%s" fill="%s" font-weight="%s" text-anchor="%s"%s>%s</text>' % ( x, y, size, fill, weight, anchor, h, html.escape( s ) ) )

	def line( self, x1, y1, x2, y2, stroke = GRID, w = 1, dash = None ):

		self.els.append( '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"%s/>' % ( x1, y1, x2, y2, stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )

	def poly( self, pts, stroke, w = 2, dash = None ):

		self.els.append( '<polyline points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"%s/>' % ( ' '.join( '%.1f,%.1f' % p for p in pts ), stroke, w, ' stroke-dasharray="%s"' % dash if dash else '' ) )

	def dot( self, x, y, color, r = 4.5, hollow = False, tip = None ):

		inner = '<title>%s</title>' % html.escape( tip ) if tip else ''
		if hollow: self.els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2.5">%s</circle>' % ( x, y, r, SURF, color, inner ) )
		else: self.els.append( '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="%s" stroke-width="2">%s</circle>' % ( x, y, r, color, SURF, inner ) )

	def rect( self, x, y, w, h, fill, tip = None, rx = 0 ):

		inner = '<title>%s</title>' % html.escape( tip ) if tip else ''
		self.els.append( '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="%s" fill="%s">%s</rect>' % ( x, y, w, h, rx, fill, inner ) )

	def write( self, name ):

		body = '\n'.join( self.els )
		svg = ( '<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" font-family="%s" role="img" aria-labelledby="t d">\n<title id="t">%s</title>\n<desc id="d">%s</desc>\n'
		        '<rect width="%d" height="%d" fill="%s"/>\n%s\n</svg>\n' ) % ( self.w, self.h, self.w, self.h, FONT, html.escape( self.title ), html.escape( self.desc ), self.w, self.h, SURF, body )
		open( os.path.join( OUTDIR, name ), 'w' ).write( svg )
		print( 'wrote', name )


def legend( svg, x, y, items ):

	for color, label in items:

		svg.rect( x, y - 10, 12, 12, color, rx = 2 )
		svg.text( x + 18, y, label, 13, INK )
		x += 18 + 7.2 * len( label ) + 24

	return x


# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# Figure 1: the exporter on synthetic geometry ( Chromium )
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_export():

	rows = jl( 'micro-export-states.jsonl' )
	if not rows: return

	by = collections.defaultdict( list )
	for r in rows:

		lab = r[ 'label' ].rsplit( '-p', 1 )[ 0 ]
		by[ ( r[ 'kind' ], r[ 'mode' ], r[ 'n' ], lab ) ].append( r[ 'ms' ] )

	def med( kind, mode, n, lab ): return statistics.median( by[ ( kind, mode, n, lab ) ] )

	sizes = sorted( { k[ 2 ] for k in by } )
	big = sizes[ -1 ]
	cases = [ ( 'plain', 'clean', 'Float32 attributes', 'clean page', 'Float32, clean' ), ( 'plain', 'polluted', 'Float32 attributes', 'polluted page', 'Float32, polluted' ),
	          ( 'int', 'clean', 'quantized attributes', 'clean page', 'quantized, clean' ), ( 'int', 'polluted', 'quantized attributes', 'polluted page', 'quantized, polluted' ) ]
	labs = [ ( 'base', BASE, 'before' ), ( 's1', BLUE[ 0 ], '+ min and max from the typed array' ), ( 's2', BLUE[ 1 ], '+ bytes copied into the buffer views' ), ( 's3', BLUE[ 2 ], '+ the glb written into one buffer' ) ]

	svg = Svg( 1180, 700, 'GLTFExporter: time of a binary export of a mesh with 1,048,576 vertices, before and after each change',
	           'Left: horizontal bars for four cases and four versions of the exporter, in milliseconds. Right: the speedup of the final version against the number of vertices, one line for each case.' )
	svg.text( 24, 36, 'GLTFExporter: binary export of a mesh with %s vertices' % format( big, ',' ), 22, INK, 600 )
	svg.text( 24, 62, 'Median of 15 exports ( 3 processes x 5 ), Chromium 158 headless, shared four-core machine; shorter is faster. The files are identical byte for byte.', 14, INK2 )
	svg.text( 24, 84, 'Polluted page: it has also used attributes of other typed array types, which makes the accessors of BufferAttribute megamorphic. Clean page: Float32 only.', 14, INK2 )
	legend( svg, 24, 122, [ ( c, l ) for _, c, l in labs ] )

	x0, x1 = 250, 700
	vmax = max( med( k, m, big, 'base' ) for k, m, _, _, _ in cases )
	ax = Axis( 0, vmax * 1.0, x0, x1, False )
	y = 170
	for kind, mode, name, sub, short in cases:

		svg.text( 24, y + 3, name, 13, INK, 600 )
		svg.text( 24, y + 22, sub, 13, INK2 )
		for i, ( lab, color, text ) in enumerate( labs ):

			v = med( kind, mode, big, lab )
			w = ax( v ) - x0
			svg.rect( x0, y + i * 22 - 8, w, 16, color, '%s, %s, %s: %s ( median of %d exports )' % ( name, sub, text, fmt_ms( v ), len( by[ ( kind, mode, big, lab ) ] ) ), 2 )
			svg.text( x0 + w + 8, y + i * 22 + 5, fmt_ms( v ) + ( '   %s' % fmt_x( med( kind, mode, big, 'base' ) / v ) if lab != 'base' else '' ), 12, INK2 )

		y += 112

	# right panel: the speedup of the final version, one line for each case
	px0, px1, py0, py1 = 800, 1000, 190, 580
	ax_x = Axis( sizes[ 0 ], sizes[ -1 ], px0 + 14, px1, True )
	allx = []
	for kind, mode, name, sub, short in cases:

		allx += [ med( kind, mode, n, 'base' ) / med( kind, mode, n, 's3' ) for n in sizes ]

	ymax = max( 6, math.ceil( max( allx ) ) )
	ax_y = Axis( 0, ymax, py1, py0, False )
	svg.text( px0 - 30, 160, 'Speedup of the final version', 14, INK, 600 )
	for t in range( 0, int( ymax ) + 1 ):

		svg.line( px0, ax_y( t ), px1, ax_y( t ), ( INK2 if t == 1 else GRID ) if t else INK, 1.5 if t < 2 else 1, '5 4' if t == 1 else None )
		svg.text( px0 - 8, ax_y( t ) + 4, '%d×' % t, 11, INK2, 400, 'end' )

	svg.text( px0 + 4, ax_y( 1 ) - 6, 'the same time as before', 11, INK2 )
	for n in sizes:

		svg.text( ax_x( n ), py1 + 20, format( n, ',' ), 11, INK2, 400, 'middle' )

	svg.text( ( px0 + px1 ) / 2, py1 + 42, 'vertices', 12, INK2, 400, 'middle' )
	hues = { 'plain': HUE_B, 'int': HUE_C }
	labels = []
	for kind, mode, name, sub, short in cases:

		hue, dash = hues[ kind ], ( '6 4' if mode == 'polluted' else None )
		pts = [ ( ax_x( n ), ax_y( med( kind, mode, n, 'base' ) / med( kind, mode, n, 's3' ) ) ) for n in sizes ]
		svg.poly( pts, hue, 2, dash )
		for n, p in zip( sizes, pts ): svg.dot( p[ 0 ], p[ 1 ], hue, 4.5, mode == 'polluted', '%s, %s, %s vertices: %s' % ( name, sub, format( n, ',' ), fmt_x( med( kind, mode, n, 'base' ) / med( kind, mode, n, 's3' ) ) ) )
		labels.append( [ pts[ -1 ][ 1 ], short, pts[ -1 ][ 0 ] ] )

	for yv, text, xv in spread( labels, 15 ):

		svg.text( xv + 10, yv + 4, text, 11, INK2 )

	svg.text( px0, py1 + 66, 'Orange: Float32 attributes. Green: quantized.', 11, INK2 )
	svg.text( px0, py1 + 82, 'Solid line, filled dots: clean page.', 11, INK2 )
	svg.text( px0, py1 + 98, 'Dashed line, open dots: polluted page.', 11, INK2 )
	svg.write( 'fig-glb-export.svg' )


# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# Figure 2: real files
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_assets():

	def load( name ):

		p = os.path.join( DATA, name )
		if not os.path.exists( p ): return None
		d = json.load( open( p ) )
		rs = d[ 'results' ]
		rs = rs if isinstance( rs, list ) else list( rs.values() )
		return { r[ 'asset' ]: r for r in rs if not r.get( 'error' ) }

	b1, c1, b2, c2 = load( 'ee-none-base.json' ), load( 'ee-none-cand.json' ), load( 'ee-none-base2.json' ), load( 'ee-none-cand2.json' )
	if not ( b1 and c1 and b2 and c2 ): return

	pts = []
	for a in b1:

		bm = ( b1[ a ][ 'ms' ] + b2[ a ][ 'ms' ] ) / 2
		cm = ( c1[ a ][ 'ms' ] + c2[ a ][ 'ms' ] ) / 2
		pts.append( ( a.replace( '.glb', '' ), bm, cm, b1[ a ][ 'bytes' ], b1[ a ][ 'verts' ] ) )

	svg = Svg( 1180, 640, 'GLTFExporter: export time of 37 real glb files, before and after',
	           'Scatter: every dot is a file; the horizontal axis is the time of the export before the change, the vertical axis how many times as fast the export is after it.' )
	svg.text( 24, 36, 'GLTFExporter on 37 real glb files from examples/models/gltf', 22, INK, 600 )
	svg.text( 24, 62, 'The files are loaded with GLTFLoader and exported again with { binary: true }; the textures are left out. Median of 5 exports, two processes per version.', 14, INK2 )
	svg.text( 24, 82, 'Every export is byte-identical to the one of the old code. Higher is faster; the dots have the name of the file on hover.', 14, INK2 )

	x0, x1, y0, y1 = 90, 1100, 130, 560
	lo = 10 ** math.floor( math.log10( min( p[ 1 ] for p in pts ) ) )
	hi = 10 ** math.ceil( math.log10( max( p[ 1 ] for p in pts ) ) )
	ax = Axis( lo, hi, x0, x1, True )
	ymax = max( 6, math.ceil( max( p[ 1 ] / p[ 2 ] for p in pts ) ) )
	ay = Axis( 0, ymax, y1, y0, False )
	for t in range( 0, int( ymax ) + 1 ):

		svg.line( x0, ay( t ), x1, ay( t ), GRID if t != 1 else INK2, 1 if t != 1 else 1.5, None if t != 1 else '5 4' )
		svg.text( x0 - 10, ay( t ) + 4, '%d×' % t, 12, INK2, 400, 'end' )

	svg.text( x1 - 4, ay( 1 ) - 6, 'the same time as before', 11, INK2, 400, 'end' )
	e = int( math.log10( lo ) )
	while 10 ** e <= hi:

		xx = ax( 10 ** e )
		svg.line( xx, y0, xx, y1, GRID, 1 )
		svg.text( xx, y1 + 20, ( '%g ms' % ( 10 ** e ) ), 12, INK2, 400, 'middle' )
		e += 1

	svg.text( ( x0 + x1 ) / 2, y1 + 46, 'time of the export before the change ( median )', 12, INK2, 400, 'middle' )
	sp = [ p[ 1 ] / p[ 2 ] for p in pts ]
	geo = math.exp( sum( math.log( s ) for s in sp ) / len( sp ) )
	svg.line( x0, ay( geo ), x1, ay( geo ), HUE_A, 1.5, '2 4' )
	svg.text( x1 - 4, ay( geo ) - 6, 'geometric mean %s' % fmt_x( geo ), 12, HUE_A, 600, 'end' )
	for name, bm, cm, nbytes, verts in pts:

		s = bm / cm
		svg.dot( ax( bm ), ay( s ), HUE_A, 5, False, '%s: %s before, %s after, %s ( %s vertices, %.2f MB )' % ( name, fmt_ms( bm ), fmt_ms( cm ), fmt_x( s ), format( verts, ',' ), nbytes / 1048576 ) )

	# labels for a few files: the slowest, the fastest and the ones below 2x
	named = set( sorted( pts, key = lambda p: -p[ 1 ] )[ :4 ] ) | set( sorted( pts, key = lambda p: p[ 1 ] / p[ 2 ] )[ :3 ] ) | set( sorted( pts, key = lambda p: -p[ 1 ] / p[ 2 ] )[ :2 ] )
	placed = []
	for name, bm, cm, nbytes, verts in sorted( named, key = lambda p: p[ 1 ] ):

		xx, yy = ax( bm ), ay( bm / cm )
		for ox, oy in placed:

			if abs( ox - xx ) < 80 and abs( oy - yy ) < 14: yy += 15

		placed.append( ( xx, yy ) )
		svg.text( xx + 8, yy - 8, name, 11, INK2, 400, 'start', True )

	tb, tc = sum( p[ 1 ] for p in pts ), sum( p[ 2 ] for p in pts )
	svg.text( x0, 110, 'All 37 files together: %s before, %s after ( %s )' % ( fmt_ms( tb ), fmt_ms( tc ), fmt_x( tb / tc ) ), 14, INK, 600 )
	svg.write( 'fig-glb-assets.svg' )


# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
# Figure 3: normalizeSkinWeights and resolveURL ( Node )
# ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
def figure_small():

	skin = jl( 'micro-skin-real.jsonl' )
	res = jl( 'resolve-focus-a.jsonl' ) + jl( 'resolve-focus-b.jsonl' )
	if not skin or not res: return

	svg = Svg( 1180, 620, 'SkinnedMesh.normalizeSkinWeights() and LoaderUtils.resolveURL(), before and after',
	           'Left: nanoseconds per vertex of normalizeSkinWeights for Float32 weights, clean and polluted process. Right: time of resolveURL for a data URI of growing size: the old expression, one character class expression, and the indexOf calls of the pull request.' )
	svg.text( 24, 36, 'Two loader paths: skin weights and data URIs', 22, INK, 600 )
	svg.text( 24, 62, 'Node 22 ( V8 ), one process per measurement, median of 8 ( skin weights ) and 6 ( data URIs, 3 at 64 MB ) alternating rounds. Both axes are logarithmic.', 14, INK2 )
	svg.text( 24, 84, 'The old code is grey, the new code blue. Dashed: the clean process ( left ) and the expression with a character class that is not used ( right ).', 14, INK2 )
	svg.text( 24, 106, 'Polluted process: it has also used attributes of other typed array types, which makes the accessors megamorphic. Clean process: Float32 only.', 14, INK2 )

	# left: ns per vertex
	by = collections.defaultdict( list )
	for r in skin:

		if r[ 'kind' ] == 'f32': by[ ( r[ 'variant' ], r[ 'mode' ], r[ 'N' ] ) ].append( r[ 'nsPerVertexMedian' ] )

	m = lambda k: statistics.median( by[ k ] )
	ns = sorted( { k[ 2 ] for k in by } )
	lx0, lx1, ly0, ly1 = 150, 570, 160, 480
	allv = [ m( k ) for k in by ]
	lo, hi = 10 ** math.floor( math.log10( min( allv ) ) ), 10 ** math.ceil( math.log10( max( allv ) ) )
	ax, ay = Axis( ns[ 0 ], ns[ -1 ], lx0 + 20, lx1 - 110, True ), Axis( lo, hi, ly1, ly0, True )
	svg.text( lx0 - 30, 140, 'normalizeSkinWeights(), Float32 weights: nanoseconds per vertex', 14, INK, 600 )
	e = int( math.log10( lo ) )
	while 10 ** e <= hi:

		svg.line( lx0, ay( 10 ** e ), lx1, ay( 10 ** e ), GRID, 1 )
		svg.text( lx0 - 8, ay( 10 ** e ) + 4, '%g' % ( 10 ** e ), 11, INK2, 400, 'end' )
		e += 1

	for n in ns: svg.text( ax( n ), ly1 + 20, format( n, ',' ), 11, INK2, 400, 'middle' )
	svg.text( ( lx0 + lx1 ) / 2, ly1 + 82, 'vertices', 12, INK2, 400, 'middle' )
	labels = []
	for variant, mode, color, dash in [ ( 'orig', 'clean', BASE, '5 4' ), ( 'orig', 'polluted', BASE, None ), ( 'cand', 'clean', BLUE[ 1 ], '5 4' ), ( 'cand', 'polluted', BLUE[ 2 ], None ) ]:

		pts = [ ( ax( n ), ay( m( ( variant, mode, n ) ) ) ) for n in ns ]
		svg.poly( pts, color, 2, dash )
		for n, p in zip( ns, pts ): svg.dot( p[ 0 ], p[ 1 ], color, 4, False, '%s, %s, %s vertices: %.1f ns per vertex' % ( 'old' if variant == 'orig' else 'new', mode, format( n, ',' ), m( ( variant, mode, n ) ) ) )
		labels.append( [ pts[ -1 ][ 1 ], ( 'old' if variant == 'orig' else 'new' ) + ', ' + mode, pts[ -1 ][ 0 ] ] )

	for yv, text, xv in spread( labels, 15 ): svg.text( xv + 10, yv + 4, text, 11, INK2 )
	# ratios of the medians below the axis
	for row, mode in enumerate( [ 'polluted', 'clean' ] ):

		yy = ly1 + 40 + row * 16
		svg.text( lx0 - 8, yy, 'old ÷ new, ' + mode, 11, INK2, 400, 'end' )
		for n in ns: svg.text( ax( n ), yy, fmt_x( m( ( 'orig', mode, n ) ) / m( ( 'cand', mode, n ) ) ), 11, INK, 600, 'middle' )

	# right: resolveURL
	by = collections.defaultdict( list )
	for r in res:

		if r[ 'kind' ] == 'b64': by[ ( r[ 'variant' ], r[ 'size' ] ) ].append( r[ 'median' ] * 1000 )   # microseconds

	sz = sorted( { k[ 1 ] for k in by } )
	rx0, rx1 = 700, 1100
	allv = [ statistics.median( v ) for v in by.values() ]
	lo, hi = 10 ** math.floor( math.log10( min( allv ) ) ), 10 ** math.ceil( math.log10( max( allv ) ) )
	ax, ay = Axis( sz[ 0 ], sz[ -1 ], rx0 + 20, rx1 - 90, True ), Axis( lo, hi, ly1, ly0, True )
	svg.text( rx0 - 40, 140, 'resolveURL() of a data URI: time of one call', 14, INK, 600 )
	e = int( math.log10( lo ) )
	while 10 ** e <= hi:

		svg.line( rx0, ay( 10 ** e ), rx1, ay( 10 ** e ), GRID, 1 )
		svg.text( rx0 - 8, ay( 10 ** e ) + 4, fmt_tick_us( 10 ** e ), 11, INK2, 400, 'end' )
		e += 1

	mm = lambda k: statistics.median( by[ k ] )
	for s in sz: svg.text( ax( s ), ly1 + 20, ( '%g KB' % ( s / 1024 ) if s < 1048576 else '%g MB' % ( s / 1048576 ) ), 11, INK2, 400, 'middle' )
	svg.text( rx0 - 8, ly1 + 40, 'old ÷ new', 11, INK2, 400, 'end' )
	for s in sz: svg.text( ax( s ), ly1 + 40, fmt_x( mm( ( 'orig', s ) ) / mm( ( 'cand3', s ) ) ), 11, INK, 600, 'middle' )
	svg.text( ( rx0 + rx1 ) / 2, ly1 + 82, 'size of the data URI ( base64 payload )', 12, INK2, 400, 'middle' )
	names = { 'orig': 'old', 'cand': 'one character class', 'cand3': 'new' }
	labels = []
	for variant, color, dash in [ ( 'orig', BASE, None ), ( 'cand', BLUE[ 1 ], '5 4' ), ( 'cand3', BLUE[ 2 ], None ) ]:

		pts = [ ( ax( s ), ay( mm( ( variant, s ) ) ) ) for s in sz ]
		svg.poly( pts, color, 2, dash )
		for s, p in zip( sz, pts ): svg.dot( p[ 0 ], p[ 1 ], color, 4, False, '%s, %s bytes: %s' % ( names[ variant ], format( s, ',' ), fmt_us( mm( ( variant, s ) ) ) ) )
		labels.append( [ pts[ -1 ][ 1 ], names[ variant ], pts[ -1 ][ 0 ] ] )

	for yv, text, xv in spread( labels, 15 ): svg.text( xv + 10, yv + 4, text, 11, INK2 )

	svg.write( 'fig-glb-small.svg' )


figure_export()
figure_assets()
figure_small()
