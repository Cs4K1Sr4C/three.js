import subprocess, re, sys, hashlib, json

S = '/tmp/claude-0/s/109114456749/scratchpad'
W2 = S + '/wt-merge-sf82'
FILE = W2 + '/examples/jsm/exporters/GLTFExporter.js'
RUNNER = S + '/tools/run-unit-wt.cjs'

orig = open( FILE ).read()
digest = hashlib.sha256( orig.encode() ).hexdigest()

# ( name, old, new, expected ) expected: 'caught' or 'equivalent'
M = [

	( 'M01 min/max: lowest clamp removed', "\t\t\t\tif ( value < lowest ) value = lowest;\n", "", 'caught' ),
	( 'M02 min/max: start ignored', "for ( let i = start * itemSize + a; i < end; i += itemSize ) {", "for ( let i = a; i < end; i += itemSize ) {", 'caught' ),
	( 'M03 min/max: end one element too far', "const end = ( start + count ) * itemSize;", "const end = ( start + count ) * itemSize + 1;", 'caught' ),
	( 'M04 min/max: min uses Math.max', "min = Math.min( min, value );", "min = Math.max( min, value );", 'caught' ),
	( 'M05 min/max: max not stored', "\t\t\toutput.max[ a ] = max;\n", "", 'caught' ),
	( 'M06 min/max: last component skipped', "for ( let a = 0; a < itemSize; a ++ ) {\n\n\t\t\tlet min = output.min[ a ];", "for ( let a = 0; a < itemSize - 1; a ++ ) {\n\n\t\t\tlet min = output.min[ a ];", 'caught' ),

	( 'M10 copy: byteOffset dropped (contiguous)', "array.byteOffset + start * itemSize * componentSize", "start * itemSize * componentSize", 'caught' ),
	( 'M11 copy: start dropped (contiguous)', "array.byteOffset + start * itemSize * componentSize", "array.byteOffset", 'caught' ),
	( 'M12 copy: one byte missing (contiguous)', "count * itemSize * componentSize ) );", "count * itemSize * componentSize - 1 ) );", 'caught' ),
	( 'M13 copy: contiguous although stride is padded', "if ( byteStride === itemSize * componentSize && lowest === Number.NEGATIVE_INFINITY ) {", "if ( lowest === Number.NEGATIVE_INFINITY ) {", 'caught' ),
	( 'M14 copy: contiguous although the lowest value needs a change', "if ( byteStride === itemSize * componentSize && lowest === Number.NEGATIVE_INFINITY ) {", "if ( byteStride === itemSize * componentSize ) {", 'caught' ),
	( 'M15 copy 16 bit: stride in elements', "const stride = byteStride / 2;", "const stride = itemSize;", 'caught' ),
	( 'M16 copy 16 bit: lowest bits', "lowest === - 32767 ? 0x8000 : - 1", "lowest === - 32767 ? 0x8001 : - 1", 'caught' ),
	( 'M17 copy 8 bit: lowest bits', "lowest === - 127 ? 0x80 : - 1", "lowest === - 127 ? 0x81 : - 1", 'caught' ),
	( 'M18 copy 16 bit: lowest value not changed', "target[ i * stride + a ] = value === lowestBits ? value + 1 : value;", "target[ i * stride + a ] = value;", 'caught' ),
	( 'M19 copy 8 bit: lowest value not changed', "target[ i * byteStride + a ] = value === lowestBits ? value + 1 : value;", "target[ i * byteStride + a ] = value;", 'caught' ),
	( 'M20 copy 8 bit: element offset uses itemSize', "target[ i * byteStride + a ] = value === lowestBits", "target[ i * itemSize + a ] = value === lowestBits", 'caught' ),
	( 'M21 copy 16 bit: byteOffset dropped', "const source = new Uint16Array( array.buffer, array.byteOffset, array.length );", "const source = new Uint16Array( array.buffer, 0, array.length );", 'caught' ),
	( 'M22 copy 8 bit: byteOffset dropped', "const source = new Uint8Array( array.buffer, array.byteOffset, array.length );", "const source = new Uint8Array( array.buffer, 0, array.length );", 'caught' ),
	( 'M23 copy 16 bit: start dropped', "\t\t\t\tconst value = source[ ( start + i ) * itemSize + a ];\n\n\t\t\t\ttarget[ i * stride + a ]", "\t\t\t\tconst value = source[ i * itemSize + a ];\n\n\t\t\t\ttarget[ i * stride + a ]", 'caught' ),
	( 'M24 copy 8 bit: start dropped', "\t\t\t\tconst value = source[ ( start + i ) * itemSize + a ];\n\n\t\t\t\ttarget[ i * byteStride + a ]", "\t\t\t\tconst value = source[ i * itemSize + a ];\n\n\t\t\t\ttarget[ i * byteStride + a ]", 'caught' ),
	( 'M25 copy: 16 and 8 bit branches swapped', "if ( componentSize === 2 ) {", "if ( componentSize === 1 ) {", 'caught' ),

	( 'M30 plain: getX not compared', "attribute.getX !== prototype.getX || ", "", 'caught' ),
	( 'M31 plain: getY not compared', " || attribute.getY !== prototype.getY", "", 'caught' ),
	( 'M32 plain: getZ not compared', " || attribute.getZ !== prototype.getZ", "", 'caught' ),
	( 'M33 plain: getW not compared', " || attribute.getW !== prototype.getW", "", 'caught' ),
	( 'M34 plain: integer ranges not checked', "Number.isInteger( start ) === false || Number.isInteger( count ) === false || start < 0 || count < 0", "start < 0 || count < 0", 'caught' ),
	( 'M35 plain: negative start not checked', "Number.isInteger( start ) === false || Number.isInteger( count ) === false || start < 0 || count < 0", "Number.isInteger( start ) === false || Number.isInteger( count ) === false || count < 0", 'caught' ),
	( 'M36 plain: negative count not checked', "Number.isInteger( start ) === false || Number.isInteger( count ) === false || start < 0 || count < 0", "Number.isInteger( start ) === false || Number.isInteger( count ) === false || start < 0", 'equivalent' ),
	( 'M37 plain: normalized types not restricted', "\tif ( attribute.normalized === true && attribute.itemSize <= 4 ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Uint8Array:", "\tif ( false ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Uint8Array:", 'caught' ),
	( 'M38 plain: normalized restriction for 4 components dropped', "\tif ( attribute.normalized === true && attribute.itemSize <= 4 ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Uint8Array:", "\tif ( attribute.normalized === true && attribute.itemSize < 4 ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Uint8Array:", 'caught' ),
	( 'M39 plain: Int16 not in the list of normalized types (generic loops instead)', "\t\t\tcase Int8Array:\n\t\t\tcase Uint16Array:\n\t\t\tcase Int16Array:\n\n\t\t\t\treturn true;", "\t\t\tcase Int8Array:\n\t\t\tcase Uint16Array:\n\n\t\t\t\treturn true;", 'equivalent' ),

	( 'M40 lowest: Int8', "case Int8Array: return - 127;", "case Int8Array: return - 128;", 'caught' ),
	( 'M41 lowest: Int16', "case Int16Array: return - 32767;", "case Int16Array: return - 32768;", 'caught' ),
	( 'M42 lowest: more than 4 components', "\tif ( attribute.normalized === true && attribute.itemSize <= 4 ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Int8Array: return", "\tif ( attribute.normalized === true ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Int8Array: return", 'caught' ),
	( 'M43 lowest: not normalized', "\tif ( attribute.normalized === true && attribute.itemSize <= 4 ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Int8Array: return", "\tif ( attribute.itemSize <= 4 ) {\n\n\t\tswitch ( attribute.array.constructor ) {\n\n\t\t\tcase Int8Array: return", 'caught' ),

	( 'M50 canCopy: range is not checked against the array', "return arrayComponentType === componentType && ( start + count ) * attribute.itemSize <= array.length;", "return arrayComponentType === componentType;", 'caught' ),
	( 'M51 canCopy: component type is not compared', "return arrayComponentType === componentType && ( start + count ) * attribute.itemSize <= array.length;", "return ( start + count ) * attribute.itemSize <= array.length;", 'caught' ),
	( 'M52 canCopy: range may be one element too long', "( start + count ) * attribute.itemSize <= array.length;", "( start + count - 1 ) * attribute.itemSize <= array.length;", 'caught' ),
	( 'M53 canCopy: endianness not checked (little endian host)', "if ( IS_LITTLE_ENDIAN === false || isPlainRange( attribute, start, count ) === false ) return false;", "if ( isPlainRange( attribute, start, count ) === false ) return false;", 'equivalent' ),
	( 'M54 canCopy: Int16 mapped to the wrong component type (generic loops instead)', "case Int16Array: arrayComponentType = WEBGL_CONSTANTS.SHORT; break;", "case Int16Array: arrayComponentType = WEBGL_CONSTANTS.UNSIGNED_SHORT; break;", 'equivalent' ),

	( 'M60 bufferView: stride argument', "copyAttribute( attribute, dataView.buffer, componentSize, byteStride, start, count );", "copyAttribute( attribute, dataView.buffer, componentSize, attribute.itemSize * componentSize, start, count );", 'caught' ),
	( 'M61 bufferView: always the generic loops', "if ( canCopyAttribute( attribute, componentType, start, count ) ) {", "if ( false ) {", 'equivalent' ),

	( 'M70 GLB: total length', "view.setUint32( 8, totalByteLength, true );", "view.setUint32( 8, totalByteLength - 4, true );", 'caught' ),
	( 'M71 GLB: JSON padded with zeros', "bytes.fill( 0x20, offset + jsonBytes.byteLength, offset + jsonChunkLength );", "bytes.fill( 0x00, offset + jsonBytes.byteLength, offset + jsonChunkLength );", 'caught' ),
	( 'M72 GLB: binary chunk type', "view.setUint32( offset + 4, GLB_CHUNK_TYPE_BIN, true );", "view.setUint32( offset + 4, GLB_CHUNK_TYPE_JSON, true );", 'caught' ),
	( 'M73 GLB: JSON chunk type', "view.setUint32( offset + 4, GLB_CHUNK_TYPE_JSON, true );", "view.setUint32( offset + 4, GLB_CHUNK_TYPE_BIN, true );", 'caught' ),
	( 'M74 GLB: view offset dropped', "new Uint8Array( buffer.buffer, buffer.byteOffset, buffer.byteLength )", "new Uint8Array( buffer.buffer, 0, buffer.byteLength )", 'caught' ),
	( 'M75 GLB: binary chunk length not padded', "const binaryChunkLength = getPaddedBufferSize( buffersByteLength );", "const binaryChunkLength = buffersByteLength;", 'caught' ),
	( 'M76 GLB: JSON chunk length not padded', "const jsonChunkLength = getPaddedBufferSize( jsonBytes.byteLength );", "const jsonChunkLength = jsonBytes.byteLength;", 'caught' ),
	( 'M77 GLB: binary chunk length field', "view.setUint32( offset, binaryChunkLength, true );", "view.setUint32( offset, buffersByteLength, true );", 'caught' ),
	( 'M78 GLB: buffers are not copied', "\t\tbytes.set( source, offset );\n\t\toffset += source.byteLength;", "\t\toffset += source.byteLength;", 'caught' ),
	( 'M79 GLB: copy at the start of the chunk', "\t\tbytes.set( source, offset );", "\t\tbytes.set( source, GLB_HEADER_BYTES );", 'caught' ),

	( 'M80 buffers: others than ArrayBuffers are not detected', "if ( buffer instanceof ArrayBuffer === false && ArrayBuffer.isView( buffer ) === false ) return - 1;", "", 'caught' ),
	( 'M81 buffers: views are sent to the fallback (Blob)', "if ( buffer instanceof ArrayBuffer === false && ArrayBuffer.isView( buffer ) === false ) return - 1;", "if ( buffer instanceof ArrayBuffer === false ) return - 1;", 'equivalent' ),
	( 'M82 buffers: size of the views', "byteLength += buffer.byteLength;", "byteLength += buffer.buffer ? buffer.buffer.byteLength : buffer.byteLength;", 'caught' ),

	( 'M90 write: byteLength of the buffer is padded', "json.buffers[ 0 ].byteLength = blob !== null ? blob.size : buffersByteLength;", "json.buffers[ 0 ].byteLength = blob !== null ? blob.size : getPaddedBufferSize( buffersByteLength );", 'caught' ),
	( 'M91 write: the JSON mode writes a container', "const buffersByteLength = options.binary === true ? getBuffersByteLength( buffers ) : - 1;", "const buffersByteLength = getBuffersByteLength( buffers );", 'caught' ),
	( 'M92 write: onDone is called in the promise (not observable by a test)', "queueMicrotask( function () {\n\n\t\t\t\tonDone( glb );\n\n\t\t\t} );", "onDone( glb );", 'equivalent' ),

]

only = sys.argv[1:] 
rows = []

try:

	for name, old, new, expected in M:

		if only and not any( name.startswith( o ) for o in only ): continue

		n = orig.count( old )
		if n != 1:
			rows.append( ( name, expected, 'BAD-PATTERN(' + str( n ) + ')', '' ) )
			continue

		open( FILE, 'w' ).write( orig.replace( old, new ) )
		r = subprocess.run( [ 'node', RUNNER, W2, 'GLTFExporter', 'UnitTestsAddons.html', '120000' ], capture_output=True, text=True, timeout=400 )
		out = r.stdout + r.stderr
		m = re.search( r'"passed":(\d+),"failed":(\d+)', out )
		if m is None:
			rows.append( ( name, expected, 'NO-RESULT', out[-200:].replace( '\n', ' | ' ) ) )
			continue
		failed = int( m.group( 2 ) )
		names = [ l.strip()[ 8: ].replace( 'Addons > Exporters > GLTFExporter > ', '' ) for l in out.split( '\n' ) if l.strip().startswith( 'FAILED' ) ]
		rows.append( ( name, expected, 'caught' if failed > 0 else 'SURVIVED', ' ; '.join( names ) ) )
		print( rows[ -1 ][ 0 ], '->', rows[ -1 ][ 2 ], '(failed ' + str( failed ) + ')', flush=True )

finally:

	open( FILE, 'w' ).write( orig )

after = hashlib.sha256( open( FILE ).read().encode() ).hexdigest()
print( 'restored:', after == digest )

def ok( r ):
	return ( r[ 2 ] == 'caught' and r[ 1 ] == 'caught' ) or ( r[ 2 ] == 'SURVIVED' and r[ 1 ] == 'equivalent' )

bad = [ r for r in rows if not ok( r ) ]
print( 'mutants:', len( rows ), ' unexpected:', len( bad ) )
for r in rows:
	print( ( 'OK   ' if ok( r ) else 'DIFF ' ) + r[ 0 ] + ' => ' + r[ 2 ] + ( '  [' + r[ 3 ][ :160 ] + ']' if r[ 3 ] else '' ) )

json.dump( rows, open( S + '/work/r21/mut/mutants-exporter.json', 'w' ), indent=1 )
