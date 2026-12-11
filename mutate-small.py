import subprocess, re, sys, hashlib, json

S = '/tmp/claude-0/s/109114456749/scratchpad'
W2 = S + '/wt-merge-sf82'
RUNNER = S + '/tools/run-unit-wt.cjs'

SKIN = W2 + '/src/objects/SkinnedMesh.js'
UTIL = W2 + '/src/loaders/LoaderUtils.js'

# ( file, filter, name, old, new, expected )
M = [

	( SKIN, 'SkinnedMesh', 'S01 guard: item size >= 3 instead of 4', "skinWeight.itemSize === 4 && skinWeight.array instanceof Float32Array", "skinWeight.itemSize >= 3 && skinWeight.array instanceof Float32Array", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S02 guard: item size not checked', "skinWeight.itemSize === 4 && skinWeight.array instanceof Float32Array", "skinWeight.array instanceof Float32Array", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S03 guard: array type not checked', "skinWeight.itemSize === 4 && skinWeight.array instanceof Float32Array", "skinWeight.itemSize === 4", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S04 guard: isBufferAttribute not checked (interleaved)', "skinWeight.isBufferAttribute === true && skinWeight.itemSize === 4", "skinWeight.itemSize === 4", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S05 abs of x missing', "Math.abs( x ) + Math.abs( y )", "x + Math.abs( y )", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S06 abs of y missing', "Math.abs( y ) + Math.abs( z )", "y + Math.abs( z )", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S07 abs of z missing', "Math.abs( z ) + Math.abs( w )", "z + Math.abs( w )", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S08 abs of w missing', "+ Math.abs( w ) );", "+ w );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S09 w left out of the sum', "+ Math.abs( z ) + Math.abs( w ) );", "+ Math.abs( z ) );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S10a division instead of the reciprocal multiplication (x)', "array[ i ] = x * scale;", "array[ i ] = x / ( Math.abs( x ) + Math.abs( y ) + Math.abs( z ) + Math.abs( w ) );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S10b division instead of the reciprocal multiplication (y)', "array[ i + 1 ] = y * scale;", "array[ i + 1 ] = y / ( Math.abs( x ) + Math.abs( y ) + Math.abs( z ) + Math.abs( w ) );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S10c division instead of the reciprocal multiplication (z)', "array[ i + 2 ] = z * scale;", "array[ i + 2 ] = z / ( Math.abs( x ) + Math.abs( y ) + Math.abs( z ) + Math.abs( w ) );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S10d division instead of the reciprocal multiplication (w)', "array[ i + 3 ] = w * scale;", "array[ i + 3 ] = w / ( Math.abs( x ) + Math.abs( y ) + Math.abs( z ) + Math.abs( w ) );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S11 infinity test missing', "if ( scale !== Infinity ) {\n\n\t\t\tarray[ i ] = x * scale;", "if ( true ) {\n\n\t\t\tarray[ i ] = x * scale;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S12 infinity test with the wrong sign', "if ( scale !== Infinity ) {\n\n\t\t\tarray[ i ] = x * scale;", "if ( scale !== - Infinity ) {\n\n\t\t\tarray[ i ] = x * scale;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S13 reasonable value: x = 0', "array[ i ] = 1;\n\t\t\tarray[ i + 1 ] = 0;", "array[ i ] = 0;\n\t\t\tarray[ i + 1 ] = 0;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S14 reasonable value: y = 1', "array[ i + 1 ] = 0;\n\t\t\tarray[ i + 2 ] = 0;\n\t\t\tarray[ i + 3 ] = 0;\n\n\t\t}", "array[ i + 1 ] = 1;\n\t\t\tarray[ i + 2 ] = 0;\n\t\t\tarray[ i + 3 ] = 0;\n\n\t\t}", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S15 reasonable value: z = 1', "array[ i + 2 ] = 0;\n\t\t\tarray[ i + 3 ] = 0;\n\n\t\t}", "array[ i + 2 ] = 1;\n\t\t\tarray[ i + 3 ] = 0;\n\n\t\t}", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S16 reasonable value: w = 1', "array[ i + 3 ] = 0;\n\n\t\t}", "array[ i + 3 ] = 1;\n\n\t\t}", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S17 reasonable value is not written (y)', "array[ i + 1 ] = 0;\n\t\t\tarray[ i + 2 ] = 0;\n\t\t\tarray[ i + 3 ] = 0;\n\n\t\t}", "array[ i + 2 ] = 0;\n\t\t\tarray[ i + 3 ] = 0;\n\n\t\t}", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S18 y not scaled', "array[ i + 1 ] = y * scale;", "array[ i + 1 ] = y;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S19 z not scaled', "array[ i + 2 ] = z * scale;", "array[ i + 2 ] = z;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S20 w not scaled', "array[ i + 3 ] = w * scale;", "array[ i + 3 ] = w;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S21 x not scaled', "array[ i ] = x * scale;", "array[ i ] = x;", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S22 last vertex skipped', "i < l; i += 4 ) {\n\n\t\tconst x = array[ i ];", "i < l - 4; i += 4 ) {\n\n\t\tconst x = array[ i ];", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S23 the loop covers the whole array (a view of a larger buffer)', "let i = 0, l = count * 4; i < l; i += 4 ) {\n\n\t\tconst x = array[ i ];", "let i = 0, l = array.length; i < l; i += 4 ) {\n\n\t\tconst x = array[ i ];", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S24 step 3', "i < l; i += 4 ) {\n\n\t\tconst x = array[ i ];", "i < l; i += 3 ) {\n\n\t\tconst x = array[ i ];", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S25 count not multiplied by 4 (only the first quarter)', "l = count * 4; i < l; i += 4 ) {\n\n\t\tconst x = array[ i ];", "l = count; i < l; i += 4 ) {\n\n\t\tconst x = array[ i ];", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S26 the generic loop runs after the fast path as well (second pass over the data)', "\t\t} else {\n\n\t\t\tnormalizeGenericSkinWeights( skinWeight );\n\n\t\t}", "\t\t}\n\n\t\tnormalizeGenericSkinWeights( skinWeight );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S27 fast path never taken (original loop only)', "if ( skinWeight.isBufferAttribute === true && skinWeight.itemSize === 4 && skinWeight.array instanceof Float32Array ) {", "if ( false ) {", 'equivalent' ),
	( SKIN, 'SkinnedMesh', 'S28 normalized attributes excluded (Float32 normalize is the identity)', "skinWeight.itemSize === 4 && skinWeight.array instanceof Float32Array", "skinWeight.itemSize === 4 && skinWeight.normalized === false && skinWeight.array instanceof Float32Array", 'equivalent' ),
	( SKIN, 'SkinnedMesh', 'S29 the function gets the length of the array instead of the count (a view of a larger buffer)', "normalizeFloat32SkinWeights( skinWeight.array, skinWeight.count );", "normalizeFloat32SkinWeights( skinWeight.array, skinWeight.array.length / 4 );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S30 the last vertex is left out through the count that the function gets', "normalizeFloat32SkinWeights( skinWeight.array, skinWeight.count );", "normalizeFloat32SkinWeights( skinWeight.array, skinWeight.count - 1 );", 'caught' ),
	( SKIN, 'SkinnedMesh', 'S31 the other kinds of weights go to the Float32 function', "normalizeGenericSkinWeights( skinWeight );\n", "normalizeFloat32SkinWeights( skinWeight.array, skinWeight.count );\n", 'caught' ),
	( UTIL, 'LoaderUtils', 'L01 prefix test removed', "if ( /^data:/i.test( url ) && url.indexOf( ',', 5 )", "if ( url.indexOf( ',', 5 )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L02 prefix test case sensitive', "/^data:/i.test( url )", "/^data:/.test( url )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L03 prefix test not anchored', "/^data:/i.test( url )", "/data:/i.test( url )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L04 comma search from the start (the prefix has no comma)', "url.indexOf( ',', 5 )", "url.indexOf( ',' )", 'equivalent' ),
	( UTIL, 'LoaderUtils', 'L05 comma search starts behind a comma directly after the prefix', "url.indexOf( ',', 5 )", "url.indexOf( ',', 6 )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L06 comma search starts inside the prefix (impossible to see)', "url.indexOf( ',', 5 )", "url.indexOf( ',', 3 )", 'equivalent' ),
	( UTIL, 'LoaderUtils', 'L07 comma required, but result inverted', "url.indexOf( ',', 5 ) !== - 1", "url.indexOf( ',', 5 ) === - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L08 comma not required', "url.indexOf( ',', 5 ) !== - 1 && ", "", 'caught' ),
	( UTIL, 'LoaderUtils', 'L09a line feed not checked', " && url.indexOf( '\\n' ) === - 1", "", 'caught' ),
	( UTIL, 'LoaderUtils', 'L09b carriage return not checked', " && url.indexOf( '\\r' ) === - 1", "", 'caught' ),
	( UTIL, 'LoaderUtils', 'L09c line separator not checked', " && url.indexOf( '\\u2028' ) === - 1", "", 'caught' ),
	( UTIL, 'LoaderUtils', 'L09d paragraph separator not checked', " && url.indexOf( '\\u2029' ) === - 1", "", 'caught' ),
	( UTIL, 'LoaderUtils', 'L10a line feed test inverted', "url.indexOf( '\\n' ) === - 1", "url.indexOf( '\\n' ) !== - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L10b carriage return test inverted', "url.indexOf( '\\r' ) === - 1", "url.indexOf( '\\r' ) !== - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L10c line separator test inverted', "url.indexOf( '\\u2028' ) === - 1", "url.indexOf( '\\u2028' ) !== - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L10d paragraph separator test inverted', "url.indexOf( '\\u2029' ) === - 1", "url.indexOf( '\\u2029' ) !== - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L11a line feed: another character is searched', "url.indexOf( '\\n' )", "url.indexOf( '\\t' )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L11b carriage return: another character is searched', "url.indexOf( '\\r' )", "url.indexOf( '\\f' )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L11c line separator: another character is searched', "url.indexOf( '\\u2028' )", "url.indexOf( '\\u2027' )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L11d paragraph separator: another character is searched', "url.indexOf( '\\u2029' )", "url.indexOf( '\\u202a' )", 'caught' ),
	( UTIL, 'LoaderUtils', 'L12 line feed searched from the end of the prefix (the prefix has none)', "url.indexOf( '\\n' )", "url.indexOf( '\\n', 5 )", 'equivalent' ),
	( UTIL, 'LoaderUtils', 'L13 line feed only searched behind the first comma', "url.indexOf( '\\n' ) === - 1", "url.indexOf( '\\n', url.indexOf( ',' ) ) === - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L14 vertical tab treated as a terminator (it is not one)', " && url.indexOf( '\\u2029' ) === - 1", " && url.indexOf( '\\u2029' ) === - 1 && url.indexOf( '\\v' ) === - 1", 'caught' ),
	( UTIL, 'LoaderUtils', 'L15 carriage return only searched before the first comma', "url.indexOf( '\\r' ) === - 1", "url.slice( 0, url.indexOf( ',' ) ).indexOf( '\\r' ) === - 1", 'caught' ),


]

only = sys.argv[1:]
files = sorted( set( m[ 0 ] for m in M ) )
orig = { f: open( f ).read() for f in files }
digest = { f: hashlib.sha256( orig[ f ].encode() ).hexdigest() for f in files }
rows = []

try:

	for f, flt, name, old, new, expected in M:

		if only and not any( name.startswith( o ) for o in only ): continue

		src = orig[ f ]
		n = src.count( old )
		if n != 1:
			rows.append( ( name, expected, 'BAD-PATTERN(' + str( n ) + ')', '' ) )
			print( name, '-> BAD-PATTERN', n, flush=True )
			continue

		open( f, 'w' ).write( src.replace( old, new ) )
		r = subprocess.run( [ 'node', RUNNER, W2, flt, 'UnitTests.html', '120000' ], capture_output=True, text=True, timeout=400 )
		open( f, 'w' ).write( src )
		out = r.stdout + r.stderr
		m = re.search( r'"passed":(\d+),"failed":(\d+)', out )
		if m is None:
			rows.append( ( name, expected, 'NO-RESULT', out[ -200: ].replace( '\n', ' | ' ) ) )
			print( name, '-> NO-RESULT', flush=True )
			continue
		failed = int( m.group( 2 ) )
		names = [ l.strip()[ 8: ].split( ' > ' )[ -1 ] for l in out.split( '\n' ) if l.strip().startswith( 'FAILED' ) ]
		rows.append( ( name, expected, 'caught' if failed > 0 else 'SURVIVED', ' ; '.join( names ) ) )
		print( rows[ -1 ][ 0 ], '->', rows[ -1 ][ 2 ], '(failed ' + str( failed ) + ')', flush=True )

finally:

	for f in files:
		open( f, 'w' ).write( orig[ f ] )

for f in files:
	after = hashlib.sha256( open( f ).read().encode() ).hexdigest()
	print( 'restored', f.split( '/' )[ -1 ], ':', after == digest[ f ] )

def ok( r ):
	return ( r[ 2 ] == 'caught' and r[ 1 ] == 'caught' ) or ( r[ 2 ] == 'SURVIVED' and r[ 1 ] == 'equivalent' )

bad = [ r for r in rows if not ok( r ) ]
print( 'mutants:', len( rows ), ' unexpected:', len( bad ) )
for r in rows:
	print( ( 'OK   ' if ok( r ) else 'DIFF ' ) + r[ 0 ] + ' => ' + r[ 2 ] + ( '  [' + r[ 3 ][ :160 ] + ']' if r[ 3 ] else '' ) )

json.dump( rows, open( S + '/work/r21/mut/mutants-small.json', 'w' ), indent=1 )
