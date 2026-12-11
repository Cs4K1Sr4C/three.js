import subprocess, shutil, json, re, os, sys
S = '/tmp/claude-0/s/109114456749/scratchpad'
WT = S + '/wt-r14'
KEEP = S + '/work/r19/keep'

# ( label, file, filter, old, new ) - every needle must occur exactly once in the file
M = [
	# Box3.applyMatrix4, affine path
	( 'Box3: x of the last row not checked', 'src/math/Box3.js', '/Box3/i', 'if ( e[ 3 ] === 0 && e[ 7 ] === 0', 'if ( e[ 7 ] === 0' ),
	( 'Box3: y of the last row not checked', 'src/math/Box3.js', '/Box3/i', 'e[ 3 ] === 0 && e[ 7 ] === 0 && e[ 11 ] === 0', 'e[ 3 ] === 0 && e[ 11 ] === 0' ),
	( 'Box3: z of the last row not checked', 'src/math/Box3.js', '/Box3/i', 'e[ 7 ] === 0 && e[ 11 ] === 0 && e[ 15 ] === 1', 'e[ 7 ] === 0 && e[ 15 ] === 1' ),
	( 'Box3: w of the last row not checked', 'src/math/Box3.js', '/Box3/i', 'e[ 11 ] === 0 && e[ 15 ] === 1 ) {', 'e[ 11 ] === 0 ) {' ),
	( 'Box3: finite check removed', 'src/math/Box3.js', '/Box3/i', 'if ( sum - sum === 0 ) {', 'if ( true ) {' ),
	( 'Box3: finite check only on the minimum', 'src/math/Box3.js', '/Box3/i', 'const sum = nx + ny + nz + px + py + pz;', 'const sum = nx + ny + nz;' ),
	( 'Box3: sum order of the minimum changed', 'src/math/Box3.js', '/Box3/i', 'const nx = xx0 + xy0 + xz0 + e[ 12 ]', 'const nx = xx0 + ( xy0 + xz0 ) + e[ 12 ]' ),
	( 'Box3: sum order of the maximum changed', 'src/math/Box3.js', '/Box3/i', 'py = yx1 + yy1 + yz1 + e[ 13 ]', 'py = yx1 + ( yy1 + yz1 ) + e[ 13 ]' ),
	( 'Box3: translation of x forgotten', 'src/math/Box3.js', '/Box3/i', 'const nx = xx0 + xy0 + xz0 + e[ 12 ]', 'const nx = xx0 + xy0 + xz0' ),
	( 'Box3: translation of the maximum in z forgotten', 'src/math/Box3.js', '/Box3/i', 'pz = zx1 + zy1 + zz1 + e[ 14 ]', 'pz = zx1 + zy1 + zz1' ),
	( 'Box3: minimum and maximum of one product swapped', 'src/math/Box3.js', '/Box3/i', 'const yz0 = Math.min( a, b ), yz1 = Math.max( a, b );', 'const yz0 = Math.max( a, b ), yz1 = Math.min( a, b );' ),
	( 'Box3: wrong matrix element in a product', 'src/math/Box3.js', '/Box3/i', 'a = e[ 6 ] * y0; b = e[ 6 ] * y1;', 'a = e[ 5 ] * y0; b = e[ 5 ] * y1;' ),
	( 'Box3: wrong bound of the box in a product', 'src/math/Box3.js', '/Box3/i', 'a = e[ 9 ] * z0; b = e[ 9 ] * z1;', 'a = e[ 9 ] * z0; b = e[ 9 ] * z0;' ),
	( 'Box3: Math.min and Math.max replaced by comparisons, products of x (e0, e1, e2)', 'src/math/Box3.js', '/Box3/i', ['const xx0 = Math.min( a, b ), xx1 = Math.max( a, b );', 'const yx0 = Math.min( a, b ), yx1 = Math.max( a, b );', 'const zx0 = Math.min( a, b ), zx1 = Math.max( a, b );'], ['const xx0 = a < b ? a : b, xx1 = a > b ? a : b;', 'const yx0 = a < b ? a : b, yx1 = a > b ? a : b;', 'const zx0 = a < b ? a : b, zx1 = a > b ? a : b;'] ),
	( 'Box3: Math.min and Math.max replaced by comparisons, products of y (e4, e5, e6)', 'src/math/Box3.js', '/Box3/i', ['const xy0 = Math.min( a, b ), xy1 = Math.max( a, b );', 'const yy0 = Math.min( a, b ), yy1 = Math.max( a, b );', 'const zy0 = Math.min( a, b ), zy1 = Math.max( a, b );'], ['const xy0 = a < b ? a : b, xy1 = a > b ? a : b;', 'const yy0 = a < b ? a : b, yy1 = a > b ? a : b;', 'const zy0 = a < b ? a : b, zy1 = a > b ? a : b;'] ),
	( 'Box3: Math.min and Math.max replaced by comparisons, products of z (e8, e9, e10)', 'src/math/Box3.js', '/Box3/i', ['const xz0 = Math.min( a, b ), xz1 = Math.max( a, b );', 'const yz0 = Math.min( a, b ), yz1 = Math.max( a, b );', 'const zz0 = Math.min( a, b ), zz1 = Math.max( a, b );'], ['const xz0 = a < b ? a : b, xz1 = a > b ? a : b;', 'const yz0 = a < b ? a : b, yz1 = a > b ? a : b;', 'const zz0 = a < b ? a : b, zz1 = a > b ? a : b;'] ),
	( 'Box3: Math.min and Math.max replaced by comparisons, all nine pairs', 'src/math/Box3.js', '/Box3/i', ['const xx0 = Math.min( a, b ), xx1 = Math.max( a, b );', 'const yx0 = Math.min( a, b ), yx1 = Math.max( a, b );', 'const zx0 = Math.min( a, b ), zx1 = Math.max( a, b );', 'const xy0 = Math.min( a, b ), xy1 = Math.max( a, b );', 'const yy0 = Math.min( a, b ), yy1 = Math.max( a, b );', 'const zy0 = Math.min( a, b ), zy1 = Math.max( a, b );', 'const xz0 = Math.min( a, b ), xz1 = Math.max( a, b );', 'const yz0 = Math.min( a, b ), yz1 = Math.max( a, b );', 'const zz0 = Math.min( a, b ), zz1 = Math.max( a, b );'], ['const xx0 = a < b ? a : b, xx1 = a > b ? a : b;', 'const yx0 = a < b ? a : b, yx1 = a > b ? a : b;', 'const zx0 = a < b ? a : b, zx1 = a > b ? a : b;', 'const xy0 = a < b ? a : b, xy1 = a > b ? a : b;', 'const yy0 = a < b ? a : b, yy1 = a > b ? a : b;', 'const zy0 = a < b ? a : b, zy1 = a > b ? a : b;', 'const xz0 = a < b ? a : b, xz1 = a > b ? a : b;', 'const yz0 = a < b ? a : b, yz1 = a > b ? a : b;', 'const zz0 = a < b ? a : b, zz1 = a > b ? a : b;'] ),

	# BufferGeometry.toNonIndexed: maxIndex() and gatherItems()
	( 'maxIndex: signed and float index arrays accepted', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'indices instanceof Uint16Array || indices instanceof Uint32Array || indices instanceof Uint8Array ) ) return Infinity;', 'true ) ) return Infinity;' ),
	( 'maxIndex: Float32 index arrays accepted as well', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'indices instanceof Uint16Array || indices instanceof Uint32Array || indices instanceof Uint8Array ) ) return Infinity;', 'indices instanceof Uint16Array || indices instanceof Uint32Array || indices instanceof Uint8Array || indices instanceof Float32Array ) ) return Infinity;' ),
	( 'maxIndex: Int32 index arrays accepted as well', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'indices instanceof Uint16Array || indices instanceof Uint32Array || indices instanceof Uint8Array ) ) return Infinity;', 'indices instanceof Uint16Array || indices instanceof Uint32Array || indices instanceof Uint8Array || indices instanceof Int32Array ) ) return Infinity;' ),
	( 'maxIndex: first index not examined', 'src/core/BufferGeometry.js', '/BufferGeometry/i', '\tlet max = 0;\n\n\tfor ( let i = 0, l = indices.length; i < l; i ++ ) {', '\tlet max = 0;\n\n\tfor ( let i = 1, l = indices.length; i < l; i ++ ) {' ),
	( 'maxIndex: last index not examined', 'src/core/BufferGeometry.js', '/BufferGeometry/i', '\tlet max = 0;\n\n\tfor ( let i = 0, l = indices.length; i < l; i ++ ) {', '\tlet max = 0;\n\n\tfor ( let i = 0, l = indices.length - 1; i < l; i ++ ) {' ),
	( 'maxIndex: position of the largest index returned', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'if ( indices[ i ] > max ) max = indices[ i ];', 'if ( indices[ i ] > max ) max = i;' ),
	( 'toNonIndexed: largest index not computed', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'const max = maxIndex( indices );', 'const max = 0;' ),
	( 'gather: word of 4 bytes without checking the offset of the array', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'if ( array.byteOffset % 4 === 0 && itemBytes % 4 === 0', 'if ( itemBytes % 4 === 0' ),
	( 'gather: word of 4 bytes without checking the item size', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'array.byteOffset % 4 === 0 && itemBytes % 4 === 0 && strideBytes', 'array.byteOffset % 4 === 0 && strideBytes' ),
	( 'gather: word of 4 bytes without checking the stride', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'itemBytes % 4 === 0 && strideBytes % 4 === 0 && offsetBytes % 4 === 0 ) shift = 2;', 'itemBytes % 4 === 0 && offsetBytes % 4 === 0 ) shift = 2;' ),
	( 'gather: word of 4 bytes without checking the offset', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'strideBytes % 4 === 0 && offsetBytes % 4 === 0 ) shift = 2;', 'strideBytes % 4 === 0 ) shift = 2;' ),
	( 'gather: word of 2 bytes without checking the offset of the array', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'else if ( array.byteOffset % 2 === 0 && itemBytes % 2 === 0', 'else if ( itemBytes % 2 === 0' ),
	( 'gather: word of 2 bytes without checking the item size', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'array.byteOffset % 2 === 0 && itemBytes % 2 === 0 && strideBytes', 'array.byteOffset % 2 === 0 && strideBytes' ),
	( 'gather: word of 2 bytes without checking the stride', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'itemBytes % 2 === 0 && strideBytes % 2 === 0 && offsetBytes % 2 === 0 ) shift = 1;', 'itemBytes % 2 === 0 && offsetBytes % 2 === 0 ) shift = 1;' ),
	( 'gather: word of 2 bytes without checking the offset', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'strideBytes % 2 === 0 && offsetBytes % 2 === 0 ) shift = 1;', 'strideBytes % 2 === 0 ) shift = 1;' ),
	( 'gather: words of 2 bytes never used', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'else if ( array.byteOffset % 2 === 0 && itemBytes % 2 === 0 && strideBytes % 2 === 0 && offsetBytes % 2 === 0 ) shift = 1;', 'else if ( false ) shift = 1;' ),
	( 'gather: end of the data rounded up to a whole word', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'const length = Math.floor( array.byteLength / word );', 'const length = Math.ceil( array.byteLength / word );' ),
	( 'gather: offset of the attribute ignored', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'let s = indices[ i ] * strideWords + offsetWords;', 'let s = indices[ i ] * strideWords;' ),
	( 'gather: stride of an interleaved buffer ignored', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'let s = indices[ i ] * strideWords + offsetWords;', 'let s = indices[ i ] * words + offsetWords;' ),
	( 'gather: stride of a plain attribute is one item too long', 'src/core/BufferGeometry.js', '/BufferGeometry/i', ': itemSize;\n\tconst offset', ': itemSize + 1;\n\tconst offset' ),
	( 'gather: offset of an interleaved attribute ignored', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'attribute.isInterleavedBufferAttribute ? attribute.offset : 0;', '0;' ),
	( 'gather: offset of a plain attribute is one element', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'attribute.isInterleavedBufferAttribute ? attribute.offset : 0;', 'attribute.isInterleavedBufferAttribute ? attribute.offset : 1;' ),
	( 'gather: item of 3 words with one word too few', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'if ( words === 3 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else', 'if ( words === 3 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else' ),
	( 'gather: item of 3 words reads the first word twice', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'if ( words === 3 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else', 'if ( words === 3 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else' ),
	( 'gather: item of 2 words with one word too few', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'else if ( words === 2 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else', 'else if ( words === 2 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else' ),
	( 'gather: item of 2 words reads the first word twice', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'else if ( words === 2 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else', 'else if ( words === 2 ) {\n\n\t\t\ttarget[ d ++ ] = source[ s ];\n\t\t\ttarget[ d ++ ] = source[ s ++ ];\n\n\t\t} else' ),
	( 'gather: other items with one word too few', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'for ( let j = 0; j < words; j ++ ) target[ d ++ ] = source[ s ++ ];', 'for ( let j = 0; j < words - 1; j ++ ) target[ d ++ ] = source[ s ++ ];' ),
	( 'gather: index beyond the data not reported', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'if ( ! ( max * strideWords + offsetWords + words <= length ) ) return false;', '' ),
	( 'gather: bound of the data ignores the offset', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'max * strideWords + offsetWords + words <= length', 'max * strideWords + words <= length' ),
	( 'gather: bound of the data ignores the item', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'max * strideWords + offsetWords + words <= length', 'max * strideWords + offsetWords <= length' ),
	( 'gather: bound of the data ignores the stride', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'max * strideWords + offsetWords + words <= length', 'max * words + offsetWords + words <= length' ),
	( 'gather: bound of the data one word too wide', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'max * strideWords + offsetWords + words <= length', 'max * strideWords + offsetWords + words <= length + 1' ),
	( 'gather: bound of the data two words too wide', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'max * strideWords + offsetWords + words <= length', 'max * strideWords + offsetWords + words <= length + 2' ),
	( 'gather: Float64 and Float32 arrays viewed as 2-byte words', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'const Words = shift === 2 ? Uint32Array : ( shift === 1 ? Uint16Array : Uint8Array );', 'const Words = shift === 2 ? Uint16Array : ( shift === 1 ? Uint16Array : Uint8Array );' ),
	( 'gather: normalized flag lost', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'if ( gatherItems( attribute, array2, indices, max ) ) return new BufferAttribute( array2, itemSize, normalized );', 'if ( gatherItems( attribute, array2, indices, max ) ) return new BufferAttribute( array2, itemSize, false );' ),
	( 'gather: result of the gather ignored for the morph targets', 'src/core/BufferGeometry.js', '/BufferGeometry/i', 'const newAttribute = convertBufferAttribute( attribute, indices, max );\n\n\t\t\t\tmorphArray.push( newAttribute );', 'const newAttribute = convertBufferAttribute( attribute, indices, 0 );\n\n\t\t\t\tmorphArray.push( newAttribute );' ),

	# Object3D.matrixChildrenAutoUpdate
	( 'Object3D: flag ignored by updateMatrixWorld', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( ! force && this.matrixChildrenAutoUpdate === false ) return;', '' ),
	( 'Object3D: force ignored by updateMatrixWorld', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( ! force && this.matrixChildrenAutoUpdate === false ) return;', 'if ( this.matrixChildrenAutoUpdate === false ) return;' ),
	( 'Object3D: flag inverted in updateMatrixWorld', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( ! force && this.matrixChildrenAutoUpdate === false ) return;', 'if ( ! force && this.matrixChildrenAutoUpdate === true ) return;' ),
	( 'Object3D: flag ignored by updateWorldMatrix', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( updateChildren === true && ( force || this.matrixChildrenAutoUpdate !== false ) ) {', 'if ( updateChildren === true ) {' ),
	( 'Object3D: force ignored by updateWorldMatrix', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( updateChildren === true && ( force || this.matrixChildrenAutoUpdate !== false ) ) {', 'if ( updateChildren === true && this.matrixChildrenAutoUpdate !== false ) {' ),
	( 'Object3D: flag inverted in updateWorldMatrix', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( updateChildren === true && ( force || this.matrixChildrenAutoUpdate !== false ) ) {', 'if ( updateChildren === true && ( force || this.matrixChildrenAutoUpdate === false ) ) {' ),
	( 'Object3D: mark always cleared by updateWorldMatrix', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'this.matrixWorldNeedsUpdate = updateChildren !== true && this.matrixChildrenAutoUpdate === false;', 'this.matrixWorldNeedsUpdate = false;' ),
	( 'Object3D: mark kept after every partial update', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'this.matrixWorldNeedsUpdate = updateChildren !== true && this.matrixChildrenAutoUpdate === false;', 'this.matrixWorldNeedsUpdate = updateChildren !== true;' ),
	( 'Object3D: mark kept after a visit of the descendants', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'this.matrixWorldNeedsUpdate = updateChildren !== true && this.matrixChildrenAutoUpdate === false;', 'this.matrixWorldNeedsUpdate = this.matrixChildrenAutoUpdate === false;' ),
	( 'Object3D: mark kept without the flag only', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'this.matrixWorldNeedsUpdate = updateChildren !== true && this.matrixChildrenAutoUpdate === false;', 'this.matrixWorldNeedsUpdate = updateChildren !== true && this.matrixChildrenAutoUpdate !== false;' ),
	( 'Object3D: default value false', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'this.matrixChildrenAutoUpdate = true;', 'this.matrixChildrenAutoUpdate = false;' ),
	( 'Object3D: flag not copied', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'this.matrixChildrenAutoUpdate = source.matrixChildrenAutoUpdate;', '' ),
	( 'Object3D: flag not serialized', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( this.matrixChildrenAutoUpdate === false ) object.matrixChildrenAutoUpdate = false;', '' ),
	( 'Object3D: default serialized as well', 'src/core/Object3D.js', '/Object3D|ObjectLoader/i', 'if ( this.matrixChildrenAutoUpdate === false ) object.matrixChildrenAutoUpdate = false;', 'object.matrixChildrenAutoUpdate = this.matrixChildrenAutoUpdate;' ),
	( 'ObjectLoader: flag not restored', 'src/loaders/ObjectLoader.js', '/Object3D|ObjectLoader/i', 'if ( data.matrixChildrenAutoUpdate !== undefined ) object.matrixChildrenAutoUpdate = data.matrixChildrenAutoUpdate;', '' ),
]

def run( filt ):
	out = subprocess.run( [ 'node', S + '/tools/run-unit-wt.cjs', WT, filt, 'UnitTests.html', '300000' ], capture_output=True, text=True, timeout=400 ).stdout
	m = re.search( r'\{"passed":(\d+),"failed":(\d+)', out )
	failed = [ re.sub( r'\s+\(\d+ms\)$', '', l.strip() ) for l in out.splitlines() if l.strip().startswith( 'FAILED' ) ]
	return ( int( m.group( 1 ) ) if m else -1, int( m.group( 2 ) ) if m else -1, failed )

if __name__ == '__main__':
	only = sys.argv[ 1: ]
	os.makedirs( KEEP, exist_ok=True )
	for f in sorted( set( x[ 1 ] for x in M ) ):
		shutil.copy( WT + '/' + f, KEEP + '/' + f.replace( '/', '__' ) )
	results = []
	for n, ( label, f, filt, old, new ) in enumerate( M ):
		if only and str( n ) not in only: continue
		path = WT + '/' + f
		src = open( path ).read()
		olds, news = ( old, new ) if isinstance( old, list ) else ( [ old ], [ new ] )
		counts = [ src.count( o ) for o in olds ]
		if any( c != 1 for c in counts ):
			results.append( ( n, label, 'NEEDLE MISMATCH %s' % counts, [] ) )
			print( results[ -1 ], flush=True )
			continue
		mutated = src
		for o, nw in zip( olds, news ): mutated = mutated.replace( o, nw )
		open( path, 'w' ).write( mutated )
		try:
			p, fl, names = run( filt )
			results.append( ( n, label, 'caught' if fl > 0 else ( 'SURVIVED' if p > 0 else 'RUN ERROR' ), names ) )
		finally:
			shutil.copy( KEEP + '/' + f.replace( '/', '__' ), path )
		print( results[ -1 ], flush=True )
	json.dump( results, open( S + '/work/r19/mutation-r19.json', 'w' ), indent=1 )
	open( S + '/work/r19/mutation-r19.done', 'w' ).write( 'done' )
