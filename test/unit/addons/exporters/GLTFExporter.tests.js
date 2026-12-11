import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import { GLTFExporter } from '../../../../examples/jsm/exporters/GLTFExporter.js';

// The exporter reads the typed array of a plain BufferAttribute directly. An attribute with an own accessor is read
// element by element through the generic loops of the exporter, which are the reference of these tests.
class AccessorAttribute extends BufferAttribute {

	getX( index ) {

		return super.getX( index );

	}

}

const GLB_HEADER_BYTES = 12;
const GLB_CHUNK_PREFIX_BYTES = 8;

function random( seed ) {

	let state = seed;

	return function () {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;

		return state / 4294967296;

	};

}

// Every attribute is [ name, TypedArray, itemSize, normalized ]
function createGeometry( attributes, index, AttributeClass, groups = [] ) {

	const geometry = new BufferGeometry();

	for ( const [ name, array, itemSize, normalized ] of attributes ) {

		// copies, so that no export sees the array of another one
		geometry.setAttribute( name, new AttributeClass( array.slice(), itemSize, normalized === true ) );

	}

	if ( index !== null ) geometry.setIndex( new AttributeClass( index.slice(), 1 ) );

	for ( const group of groups ) geometry.addGroup( group.start, group.count, group.materialIndex );

	return geometry;

}

function createMesh( geometry ) {

	const groups = geometry.groups.length;

	return new Mesh( geometry, groups > 0 ? Array.from( { length: groups }, () => new MeshBasicMaterial() ) : new MeshBasicMaterial() );

}

function exportGLB( geometry, options ) {

	return new GLTFExporter().parseAsync( createMesh( geometry ), Object.assign( { binary: true }, options ) );

}

function firstDifference( a, b ) {

	const x = new Uint8Array( a );
	const y = new Uint8Array( b );

	if ( x.length !== y.length ) return Math.min( x.length, y.length );

	for ( let i = 0; i < x.length; i ++ ) {

		if ( x[ i ] !== y[ i ] ) return i;

	}

	return - 1;

}

// returns the JSON and the binary chunk of a .glb
function parseGLB( glb ) {

	const view = new DataView( glb );
	const jsonLength = view.getUint32( GLB_HEADER_BYTES, true );
	const json = JSON.parse( new TextDecoder().decode( new Uint8Array( glb, GLB_HEADER_BYTES + GLB_CHUNK_PREFIX_BYTES, jsonLength ) ) );
	const binaryOffset = GLB_HEADER_BYTES + GLB_CHUNK_PREFIX_BYTES + jsonLength;
	const binaryLength = view.getUint32( binaryOffset, true );

	return {
		json,
		jsonLength,
		binaryLength,
		binary: new Uint8Array( glb, binaryOffset + GLB_CHUNK_PREFIX_BYTES, binaryLength )
	};

}

// the bytes of the bufferView of an accessor
function readAccessorBytes( parsed, accessorIndex ) {

	const bufferView = parsed.json.bufferViews[ parsed.json.accessors[ accessorIndex ].bufferView ];

	return Array.from( parsed.binary.subarray( bufferView.byteOffset, bufferView.byteOffset + bufferView.byteLength ) );

}

function readAccessorFloats( parsed, accessorIndex ) {

	return Array.from( new Float32Array( new Uint8Array( readAccessorBytes( parsed, accessorIndex ) ).buffer ) );

}

// exports a mesh and one more accessor that a plugin writes directly: the exporter does not read the elements of an
// attribute that are out of range, and a vertex buffer view is only padded when the accessor has a geometry
function exportRange( AttributeClass, array, itemSize, normalized, start, count, vertex ) {

	const exporter = new GLTFExporter();

	exporter.register( ( writer ) => ( {
		afterParse() {

			writer.processAccessor( new AttributeClass( array.slice(), itemSize, normalized ), vertex === true ? new BufferGeometry() : undefined, start, count );

		}
	} ) );

	return exporter.parseAsync( createMesh( createGeometry( [[ 'position', createPositions( 3, 1 ), 3 ]], null, BufferAttribute ) ), { binary: true } );

}

async function assertSameExport( assert, attributes, index, message, groups, options ) {

	const exported = await exportGLB( createGeometry( attributes, index, BufferAttribute, groups ), options );
	const reference = await exportGLB( createGeometry( attributes, index, AccessorAttribute, groups ), options );

	assert.strictEqual( exported.byteLength, reference.byteLength, message + ': same length' );
	assert.strictEqual( firstDifference( exported, reference ), - 1, message + ': same bytes' );

	return exported;

}

function createPositions( count, seed ) {

	const next = random( seed );
	const positions = new Float32Array( count * 3 );

	for ( let i = 0; i < positions.length; i ++ ) positions[ i ] = next() * 200 - 100;

	return positions;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Exporters', () => {

		QUnit.module( 'GLTFExporter', () => {

			QUnit.test( 'binary container', async ( assert ) => {

				const positions = new Float32Array( [ 0, 0, 0, 1, 0, 0, 0, 1, 0, - 3, 5, 7 ] );
				const indices = new Uint16Array( [ 0, 1, 2, 2, 1, 3, 3 ] ); // 7 indices: the bufferView is padded

				const glb = await exportGLB( createGeometry( [[ 'position', positions, 3 ]], indices, BufferAttribute ) );
				const view = new DataView( glb );
				const parsed = parseGLB( glb );

				assert.strictEqual( view.getUint32( 0, true ), 0x46546C67, 'magic is glTF' );
				assert.strictEqual( view.getUint32( 4, true ), 2, 'version 2' );
				assert.strictEqual( view.getUint32( 8, true ), glb.byteLength, 'the header states the total length' );
				assert.strictEqual( view.getUint32( GLB_HEADER_BYTES + 4, true ), 0x4E4F534A, 'JSON chunk' );
				assert.strictEqual( parsed.jsonLength % 4, 0, 'the JSON chunk is padded to 4 bytes' );
				assert.strictEqual( view.getUint32( GLB_HEADER_BYTES + GLB_CHUNK_PREFIX_BYTES + parsed.jsonLength + 4, true ), 0x004E4942, 'binary chunk' );
				assert.strictEqual( parsed.binaryLength % 4, 0, 'the binary chunk is padded to 4 bytes' );
				assert.strictEqual( GLB_HEADER_BYTES + 2 * GLB_CHUNK_PREFIX_BYTES + parsed.jsonLength + parsed.binaryLength, glb.byteLength, 'the chunks fill the file' );

				assert.strictEqual( parsed.json.buffers[ 0 ].byteLength, 48 + 16, 'the buffer is made of the position bufferView and the padded index bufferView' );
				assert.strictEqual( parsed.binaryLength, 48 + 16, 'the binary chunk has the size of the buffer' );

				const positionBytes = readAccessorBytes( parsed, parsed.json.meshes[ 0 ].primitives[ 0 ].attributes.POSITION );
				assert.deepEqual( positionBytes, Array.from( new Uint8Array( positions.buffer ) ), 'positions' );

				const indexAccessor = parsed.json.meshes[ 0 ].primitives[ 0 ].indices;
				assert.strictEqual( parsed.json.accessors[ indexAccessor ].count, 7, 'seven indices' );
				assert.deepEqual( readAccessorBytes( parsed, indexAccessor ), Array.from( new Uint8Array( indices.buffer ) ).concat( [ 0, 0 ] ), 'indices and two bytes of zero padding' );

				assert.deepEqual( parsed.json.accessors[ parsed.json.meshes[ 0 ].primitives[ 0 ].attributes.POSITION ].min, [ - 3, 0, 0 ], 'min' );
				assert.deepEqual( parsed.json.accessors[ parsed.json.meshes[ 0 ].primitives[ 0 ].attributes.POSITION ].max, [ 1, 5, 7 ], 'max' );

			} );

			QUnit.test( 'Float32 attributes with 16 and 32 bit indices', async ( assert ) => {

				const next = random( 7 );

				for ( const count of [ 3, 1000, 70000 ] ) {

					const attributes = [
						[ 'position', createPositions( count, count ), 3 ],
						[ 'normal', createPositions( count, count + 1 ), 3 ],
						[ 'uv', createPositions( count, count + 2 ).subarray( 0, count * 2 ), 2 ],
						[ 'color', createPositions( count, count + 3 ), 3 ],
						[ '_scalar', createPositions( count, count + 4 ).subarray( 0, count ), 1 ],
						[ '_matrix', createPositions( count, count + 5 ).subarray( 0, 8 * Math.floor( count * 3 / 8 ) ), 8 ]
					];

					const index = count > 65535 ? new Uint32Array( count * 2 ) : new Uint16Array( count * 2 );
					for ( let i = 0; i < index.length; i ++ ) index[ i ] = Math.floor( next() * count );

					await assertSameExport( assert, attributes, index, count + ' vertices' );
					await assertSameExport( assert, attributes, null, count + ' vertices, not indexed' );

				}

			} );

			QUnit.test( 'index ranges of geometry groups', async ( assert ) => {

				const count = 300;
				const index = new Uint16Array( 900 );
				for ( let i = 0; i < index.length; i ++ ) index[ i ] = ( i * 7 ) % count;

				const attributes = [[ 'position', createPositions( count, 3 ), 3 ]];

				const groups = [ { start: 0, count: 301, materialIndex: 0 }, { start: 301, count: 599, materialIndex: 1 } ];

				const glb = await assertSameExport( assert, attributes, index, 'two groups', groups );
				const parsed = parseGLB( glb );
				const primitives = parsed.json.meshes[ 0 ].primitives;

				assert.strictEqual( primitives.length, 2, 'a primitive per group' );
				assert.deepEqual( readAccessorBytes( parsed, primitives[ 1 ].indices ).slice( 0, 6 ), Array.from( new Uint8Array( index.buffer, 301 * 2, 6 ) ), 'the second range starts at its first index' );

			} );

			QUnit.test( 'typed arrays with a byte offset', async ( assert ) => {

				const count = 50;
				const storage = new ArrayBuffer( 4096 );
				const next = random( 11 );
				const positions = new Float32Array( storage, 24, count * 3 );
				for ( let i = 0; i < positions.length; i ++ ) positions[ i ] = next();
				const indices = new Uint16Array( storage, 1002, 90 );
				for ( let i = 0; i < indices.length; i ++ ) indices[ i ] = Math.floor( next() * count );
				const ids = new Uint8Array( storage, 2001, count * 3 );
				for ( let i = 0; i < ids.length; i ++ ) ids[ i ] = Math.floor( next() * 256 );
				const shorts = new Uint16Array( storage, 3010, count * 3 );
				for ( let i = 0; i < shorts.length; i ++ ) shorts[ i ] = Math.floor( next() * 65536 );
				const snorm = new Int16Array( storage, 3500, count * 2 );
				for ( let i = 0; i < snorm.length; i ++ ) snorm[ i ] = Math.floor( next() * 65536 ) - 32768;
				snorm[ 0 ] = - 32768;

				const attributes = [[ 'position', positions, 3 ], [ '_ids', ids, 3 ], [ '_shorts', shorts, 3 ], [ '_snorm', snorm, 2, true ]];

				// createGeometry() copies the arrays with slice(), so the views are used directly here
				const exported = await exportGLB( viewGeometry( attributes, indices, BufferAttribute ) );
				const reference = await exportGLB( viewGeometry( attributes, indices, AccessorAttribute ) );

				assert.strictEqual( firstDifference( exported, reference ), - 1, 'same bytes' );

				const parsed = parseGLB( exported );
				assert.deepEqual( readAccessorBytes( parsed, parsed.json.meshes[ 0 ].primitives[ 0 ].attributes.POSITION ), Array.from( new Uint8Array( positions.buffer, positions.byteOffset, positions.byteLength ) ), 'positions of the view' );

			} );

			QUnit.test( 'integer attributes: every value, normalized or not, 1 to 5 components', async ( assert ) => {

				const types = [ Uint8Array, Int8Array, Uint16Array, Int16Array ];
				const different = [];

				for ( const TypedArray of types ) {

					const values = TypedArray.BYTES_PER_ELEMENT === 1 ? 256 : 65536;

					for ( const normalized of [ false, true ] ) {

						for ( let itemSize = 1; itemSize <= 5; itemSize ++ ) {

							const count = Math.ceil( values / itemSize );
							const array = new TypedArray( count * itemSize );
							const bits = new ( TypedArray.BYTES_PER_ELEMENT === 1 ? Uint8Array : Uint16Array )( array.buffer );

							// every bit pattern once, the rest of the last element stays 0
							for ( let i = 0; i < values; i ++ ) bits[ i ] = i;

							const attributes = [[ 'position', createPositions( 3, 1 ), 3 ], [ '_values', array, itemSize, normalized ]];

							const exported = await exportGLB( createGeometry( attributes, null, BufferAttribute ) );
							const reference = await exportGLB( createGeometry( attributes, null, AccessorAttribute ) );

							if ( firstDifference( exported, reference ) !== - 1 ) different.push( TypedArray.name + ' ' + itemSize + ( normalized ? ' normalized' : '' ) );

						}

					}

				}

				assert.deepEqual( different, [], 'all 40 combinations have the bytes of the generic loops' );

			} );

			QUnit.test( 'normalized integers: the lowest value of a signed type is written as the next higher one', async ( assert ) => {

				// the generic loops normalize Math.max( value / max, - 1 ) again: - 128 / 127 is clamped to - 1 and written as - 127
				const attributes = [
					[ 'position', createPositions( 3, 1 ), 3 ],
					[ '_a', new Int8Array( [ - 128, - 127, 0, 127 ] ), 4, true ],
					[ '_b', new Int16Array( [ - 32768, - 32767, 0, 32767 ] ), 4, true ],
					[ '_c', new Int8Array( [ - 128, - 127, 0, 127 ] ), 4, false ]
				];

				const glb = await assertSameExport( assert, attributes, null, 'signed integers' );
				const parsed = parseGLB( glb );
				const accessors = parsed.json.meshes[ 0 ].primitives[ 0 ].attributes;

				assert.deepEqual( readAccessorBytes( parsed, accessors._A ), [ 0x81, 0x81, 0, 127 ], 'Int8 normalized' );
				assert.deepEqual( readAccessorBytes( parsed, accessors._B ), [ 0x01, 0x80, 0x01, 0x80, 0, 0, 0xFF, 0x7F ], 'Int16 normalized' );
				assert.deepEqual( readAccessorBytes( parsed, accessors._C ), [ 0x80, 0x81, 0, 127 ], 'Int8 not normalized' );

				assert.strictEqual( parsed.json.accessors[ accessors._A ].min[ 0 ], - 127, 'min of Int8 normalized' );
				assert.strictEqual( parsed.json.accessors[ accessors._C ].min[ 0 ], - 128, 'min of Int8' );

			} );

			QUnit.test( 'elements are padded to 4 bytes inside a vertex buffer view', async ( assert ) => {

				const attributes = [
					[ 'position', createPositions( 3, 1 ), 3 ],
					[ '_a', new Uint8Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3 ],
					[ '_b', new Uint16Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3 ],
					[ '_c', new Uint16Array( [ 1, 2, 3 ] ), 1 ]
				];

				const glb = await assertSameExport( assert, attributes, null, 'padded elements' );
				const parsed = parseGLB( glb );
				const accessors = parsed.json.meshes[ 0 ].primitives[ 0 ].attributes;

				assert.deepEqual( readAccessorBytes( parsed, accessors._A ), [ 1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0 ], 'three Uint8 components' );
				assert.deepEqual( readAccessorBytes( parsed, accessors._B ), [ 1, 0, 2, 0, 3, 0, 0, 0, 4, 0, 5, 0, 6, 0, 0, 0, 7, 0, 8, 0, 9, 0, 0, 0 ], 'three Uint16 components' );
				assert.deepEqual( readAccessorBytes( parsed, accessors._C ), [ 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0 ], 'one Uint16 component' );

			} );

			QUnit.test( 'values that are not finite, minimum and maximum', async ( assert ) => {

				// the first column has a NaN, the second one infinities, the third one the two zeros
				const positions = new Float32Array( [ NaN, - Infinity, - 0, 1, Infinity, 0, 2, 3, 4 ] );
				const zeros = new Float32Array( [ - 0, 0, 0, - 0, - 0, - 0 ] );

				const exported = await assertSameExport( assert, [[ 'position', positions, 3 ], [ '_zeros', zeros, 2 ]], null, 'values that are not finite' );
				const parsed = parseGLB( exported );

				// JSON writes NaN and the infinities as null
				assert.deepEqual( parsed.json.accessors[ 0 ].min, [ null, null, 0 ], 'min' );
				assert.deepEqual( parsed.json.accessors[ 0 ].max, [ null, null, 4 ], 'max' );
				assert.deepEqual( parsed.json.accessors[ 1 ].min, [ 0, 0 ], 'min of the zeros' );
				assert.deepEqual( parsed.json.accessors[ 1 ].max, [ 0, 0 ], 'max of the zeros' );

			} );

			QUnit.test( 'an accessor is not created for attributes without elements', async ( assert ) => {

				const exported = await exportGLB( createGeometry( [[ 'position', createPositions( 3, 1 ), 3 ], [ '_empty', new Float32Array( 0 ), 1 ]], null, BufferAttribute ) );
				const parsed = parseGLB( exported );

				assert.strictEqual( parsed.json.meshes[ 0 ].primitives[ 0 ].attributes._EMPTY, undefined, 'no accessor' );
				assert.strictEqual( parsed.json.accessors.length, 1, 'only the positions' );

			} );

			QUnit.test( 'buffers that are ArrayBuffers, views or Blobs', async ( assert ) => {

				const createBuffer = () => new Uint8Array( [ 1, 2, 3, 4 ] ).buffer;
				const createView = () => new Uint8Array( [ 1, 2, 3, 4, 5, 6, 7, 8 ] ).subarray( 1, 6 ); // 2, 3, 4, 5, 6: not a multiple of 4
				const createBlob = () => new Blob( [ new Uint8Array( [ 9, 8, 7 ] ) ] );

				const exportBuffers = ( buffers ) => {

					const exporter = new GLTFExporter();
					exporter.register( ( writer ) => ( {
						afterParse() {

							for ( const buffer of buffers ) writer.processBuffer( buffer );

						}
					} ) );

					return exporter.parseAsync( createMesh( createGeometry( [[ 'position', createPositions( 3, 1 ), 3 ]], null, BufferAttribute ) ), { binary: true } );

				};

				for ( const [ name, create, expected ] of [
					[ 'an ArrayBuffer', () => [ createBuffer() ], [ 1, 2, 3, 4 ]],
					[ 'a view', () => [ createView() ], [ 2, 3, 4, 5, 6 ]],
					[ 'a Blob', () => [ createBlob() ], [ 9, 8, 7 ]],
					[ 'an ArrayBuffer, a view and a Blob', () => [ createBuffer(), createView(), createBlob() ], [ 1, 2, 3, 4, 2, 3, 4, 5, 6, 9, 8, 7 ]]
				] ) {

					const glb = await exportBuffers( create() );
					const parsed = parseGLB( glb );

					// the positions use 36 bytes
					assert.deepEqual( Array.from( parsed.binary.subarray( 36 ) ), expected.concat( new Array( ( 4 - expected.length % 4 ) % 4 ).fill( 0 ) ), name + ': the bytes after the positions and zeros as padding' );
					assert.strictEqual( parsed.json.buffers[ 0 ].byteLength, 36 + expected.length, name + ': byteLength of the buffer' );
					assert.strictEqual( parsed.binaryLength % 4, 0, name + ': the binary chunk is padded to 4 bytes' );
					assert.strictEqual( new DataView( glb ).getUint32( 8, true ), glb.byteLength, name + ': total length' );

					// Blobs are assembled by the fallback of the exporter
					const blobs = await exportBuffers( create().map( ( buffer ) => new Blob( [ buffer ] ) ) );

					assert.strictEqual( firstDifference( glb, blobs ), - 1, name + ': the bytes of the fallback' );

				}

			} );

			QUnit.test( 'the JSON chunk is padded with spaces', async ( assert ) => {

				// the length of the name changes the length of the JSON text: every padding from 0 to 3 bytes occurs
				const paddings = new Set();

				for ( let length = 0; length < 8; length ++ ) {

					const mesh = createMesh( createGeometry( [[ 'position', createPositions( 3, 1 ), 3 ]], null, BufferAttribute ) );
					mesh.name = 'x'.repeat( length );

					const glb = await new GLTFExporter().parseAsync( mesh, { binary: true } );
					const parsed = parseGLB( glb );
					const chunk = new Uint8Array( glb, GLB_HEADER_BYTES + GLB_CHUNK_PREFIX_BYTES, parsed.jsonLength );

					let end = chunk.length;
					while ( chunk[ end - 1 ] === 0x20 ) end --;

					assert.strictEqual( chunk[ end - 1 ], 0x7D, 'the JSON ends with a brace, the rest of the chunk is made of spaces (' + length + ')' );
					assert.strictEqual( new TextDecoder().decode( chunk.subarray( 0, end ) ), JSON.stringify( parsed.json ), 'the text is the JSON (' + length + ')' );

					paddings.add( chunk.length - end );

				}

				assert.deepEqual( Array.from( paddings ).sort(), [ 0, 1, 2, 3 ], 'all paddings were tested' );

			} );

			QUnit.test( 'elements that an accessor of the attribute overrides are read through it', async ( assert ) => {

				// the getters of the attribute are the interface, the typed array is only its storage
				class DoubledX extends BufferAttribute {

					getX( index ) {

						return super.getX( index ) * 2;

					}

				}

				class ShiftedY extends BufferAttribute {

					getY( index ) {

						return super.getY( index ) + 100;

					}

				}

				class ShiftedZ extends BufferAttribute {

					getZ( index ) {

						return super.getZ( index ) + 100;

					}

				}

				class ShiftedW extends BufferAttribute {

					getW( index ) {

						return super.getW( index ) + 100;

					}

				}

				const values = new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8 ] );

				for ( const [ AttributeClass, expected ] of [
					[ BufferAttribute, [ 1, 2, 3, 4, 5, 6, 7, 8 ]],
					[ DoubledX, [ 2, 2, 3, 4, 10, 6, 7, 8 ]],
					[ ShiftedY, [ 1, 102, 3, 4, 5, 106, 7, 8 ]],
					[ ShiftedZ, [ 1, 2, 103, 4, 5, 6, 107, 8 ]],
					[ ShiftedW, [ 1, 2, 3, 104, 5, 6, 7, 108 ]]
				] ) {

					const geometry = new BufferGeometry();
					geometry.setAttribute( 'position', new BufferAttribute( createPositions( 2, 1 ), 3 ) );
					geometry.setAttribute( '_custom', new AttributeClass( values.slice(), 4 ) );

					const parsed = parseGLB( await exportGLB( geometry ) );
					const accessor = parsed.json.meshes[ 0 ].primitives[ 0 ].attributes._CUSTOM;

					assert.deepEqual( readAccessorFloats( parsed, accessor ), expected, AttributeClass.name + ': values' );
					assert.deepEqual( parsed.json.accessors[ accessor ].min, expected.slice( 0, 4 ).map( ( value, i ) => Math.min( value, expected[ 4 + i ] ) ), AttributeClass.name + ': min' );
					assert.deepEqual( parsed.json.accessors[ accessor ].max, expected.slice( 0, 4 ).map( ( value, i ) => Math.max( value, expected[ 4 + i ] ) ), AttributeClass.name + ': max' );

				}

			} );

			QUnit.test( 'interleaved attributes', async ( assert ) => {

				const count = 20;
				const next = random( 3 );
				const data = new Float32Array( count * 5 );
				for ( let i = 0; i < data.length; i ++ ) data[ i ] = next() * 10 - 5;

				const buffer = new InterleavedBuffer( data, 5 );
				const interleaved = new BufferGeometry();
				interleaved.setAttribute( 'position', new InterleavedBufferAttribute( buffer, 3, 0 ) );
				interleaved.setAttribute( 'uv', new InterleavedBufferAttribute( buffer, 2, 3 ) );

				const positions = new Float32Array( count * 3 );
				const uvs = new Float32Array( count * 2 );

				for ( let i = 0; i < count; i ++ ) {

					positions.set( data.subarray( i * 5, i * 5 + 3 ), i * 3 );
					uvs.set( data.subarray( i * 5 + 3, i * 5 + 5 ), i * 2 );

				}

				const plain = createGeometry( [[ 'position', positions, 3 ], [ 'uv', uvs, 2 ]], null, BufferAttribute );

				const exported = await exportGLB( interleaved );
				const reference = await exportGLB( plain );

				assert.strictEqual( firstDifference( exported, reference ), - 1, 'the elements of an interleaved attribute are not the array of the buffer' );

				const parsed = parseGLB( exported );
				assert.deepEqual( readAccessorFloats( parsed, parsed.json.meshes[ 0 ].primitives[ 0 ].attributes.POSITION ).slice( 0, 6 ), Array.from( positions.subarray( 0, 6 ) ), 'the first positions' );

			} );

			QUnit.test( 'ranges that are out of the array, negative or fractional, and accessors without a vertex buffer', async ( assert ) => {

				const values = new Uint16Array( [ 10, 11, 12, 13, 14, 15 ] );
				const floats = new Float32Array( [ 1.5, 2.5, 3.5, 4.5, 5.5, 6.5 ] );
				const snorm8 = new Int8Array( [ - 128, - 127, 0, 1, - 128, 127 ] );
				const snorm16 = new Int16Array( [ - 32768, 5, - 32768, 7, - 32768, 9 ] );

				// the bytes that the accessor must have when they are given
				for ( const [ name, array, itemSize, normalized, start, count, vertex, expected ] of [
					[ 'the whole array', values, 1, false, 0, 6, false, [ 10, 0, 11, 0, 12, 0, 13, 0, 14, 0, 15, 0 ]],
					[ 'a range inside', values, 1, false, 2, 3, false, [ 12, 0, 13, 0, 14, 0, 0, 0 ]],
					[ 'a range beyond the end', values, 1, false, 3, 6, false, [ 13, 0, 14, 0, 15, 0, 0, 0, 0, 0, 0, 0 ]],
					[ 'a range beyond the end of vectors', floats, 3, false, 1, 2, false, null ],
					[ 'a range that starts beyond the end', values, 1, false, 10, 2, false, [ 0, 0, 0, 0 ]],
					[ 'a negative start', values, 1, false, - 2, 4, false, [ 0, 0, 0, 0, 10, 0, 11, 0 ]],
					[ 'a fractional start', values, 1, false, 1.5, 2, false, [ 0, 0, 0, 0 ]],
					[ 'a fractional count', floats, 1, false, 1, 2.5, false, null ],
					[ 'elements that are not padded', new Uint8Array( [ 1, 2, 3, 4, 5, 6 ] ), 3, false, 0, 2, false, [ 1, 2, 3, 4, 5, 6, 0, 0 ]],
					[ '16 bit elements that are not padded', values, 3, false, 0, 2, false, [ 10, 0, 11, 0, 12, 0, 13, 0, 14, 0, 15, 0 ]],
					[ 'padded 8 bit elements from the middle', new Uint8Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3, false, 1, 2, true, [ 4, 5, 6, 0, 7, 8, 9, 0 ]],
					[ 'padded 16 bit elements from the middle', new Uint16Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3, false, 1, 2, true, [ 4, 0, 5, 0, 6, 0, 0, 0, 7, 0, 8, 0, 9, 0, 0, 0 ]],
					[ 'normalized 8 bit elements from the middle', snorm8, 2, true, 1, 2, false, [ 0, 1, 0x81, 127 ]],
					[ 'normalized 16 bit elements from the middle', snorm16, 1, true, 2, 3, false, [ 1, 0x80, 7, 0, 1, 0x80, 0, 0 ]],
					[ 'padded and normalized 16 bit elements from the middle', snorm16, 3, true, 1, 1, true, [ 7, 0, 1, 0x80, 9, 0, 0, 0 ]]
				] ) {

					const exported = await exportRange( BufferAttribute, array, itemSize, normalized, start, count, vertex );
					const reference = await exportRange( AccessorAttribute, array, itemSize, normalized, start, count, vertex );

					assert.strictEqual( firstDifference( exported, reference ), - 1, name );

					if ( expected !== null ) {

						const parsed = parseGLB( exported );

						assert.deepEqual( readAccessorBytes( parsed, parsed.json.accessors.length - 1 ), expected, name + ': bytes' );

					}

				}

			} );

			QUnit.test( 'a component type that is not the one of the array', async ( assert ) => {

				const UNSIGNED_SHORT = 5123;

				const exporter = new GLTFExporter();

				exporter.register( ( writer ) => ( {
					afterParse() {

						writer.processBufferView( new BufferAttribute( new Float32Array( [ 1.5, 2.5, 3.5, - 4.5 ] ), 1 ), UNSIGNED_SHORT, 0, 4 );

					}
				} ) );

				const parsed = parseGLB( await exporter.parseAsync( createMesh( createGeometry( [[ 'position', createPositions( 3, 1 ), 3 ]], null, BufferAttribute ) ), { binary: true } ) );
				const bufferView = parsed.json.bufferViews[ parsed.json.bufferViews.length - 1 ];

				assert.deepEqual( Array.from( parsed.binary.subarray( bufferView.byteOffset, bufferView.byteOffset + bufferView.byteLength ) ), [ 1, 0, 2, 0, 3, 0, 0xFC, 0xFF ], 'the values are converted' );

			} );

			QUnit.test( 'normalized 32 bit integers: the lowest value is written as the next higher one', async ( assert ) => {

				const values = new Int32Array( [ - 2147483648, - 2147483647, 0, 2147483647 ] );
				const glb = await assertSameExport( assert, [[ 'position', createPositions( 4, 1 ), 3 ], [ '_one', values, 1, true ], [ '_four', values, 4, true ]], null, 'Int32' );
				const parsed = parseGLB( glb );
				const attributes = parsed.json.meshes[ 0 ].primitives[ 0 ].attributes;
				const bytes = [ 1, 0, 0, 0x80, 1, 0, 0, 0x80, 0, 0, 0, 0, 0xFF, 0xFF, 0xFF, 0x7F ];

				assert.deepEqual( readAccessorBytes( parsed, attributes._ONE ), bytes, 'Int32 normalized, 1 component' );
				assert.deepEqual( readAccessorBytes( parsed, attributes._FOUR ), bytes, 'Int32 normalized, 4 components' );

			} );

			QUnit.test( 'an empty scene', async ( assert ) => {

				const glb = await new GLTFExporter().parseAsync( new Mesh(), { binary: true } );
				const parsed = parseGLB( glb );

				assert.strictEqual( parsed.binaryLength, 0, 'empty binary chunk' );
				assert.strictEqual( new DataView( glb ).getUint32( 8, true ), glb.byteLength, 'total length' );

			} );

			QUnit.test( 'json output', async ( assert ) => {

				const attributes = [[ 'position', createPositions( 20, 5 ), 3 ], [ '_ids', new Uint8Array( 60 ).fill( 7 ), 3 ]];
				const index = new Uint16Array( [ 0, 1, 2, 3, 4 ] );

				const exported = await new GLTFExporter().parseAsync( createMesh( createGeometry( attributes, index, BufferAttribute ) ) );
				const reference = await new GLTFExporter().parseAsync( createMesh( createGeometry( attributes, index, AccessorAttribute ) ) );

				assert.deepEqual( exported, reference, 'the same JSON, the same base64 buffer' );
				assert.ok( exported.buffers[ 0 ].uri.startsWith( 'data:' ), 'an embedded buffer' );

			} );

			QUnit.test( 'parse() calls onDone once and onError never', async ( assert ) => {

				const calls = [];

				await new Promise( ( resolve ) => {

					new GLTFExporter().parse( createMesh( createGeometry( [[ 'position', createPositions( 3, 1 ), 3 ]], null, BufferAttribute ) ), ( result ) => {

						calls.push( 'done:' + result.constructor.name );
						resolve();

					}, () => calls.push( 'error' ), { binary: true } );

				} );

				await new Promise( ( resolve ) => setTimeout( resolve, 20 ) );

				assert.deepEqual( calls, [ 'done:ArrayBuffer' ], 'one call with an ArrayBuffer' );

			} );

			QUnit.test( 'parse() calls onError once and onDone never when an attribute is not supported', async ( assert ) => {

				const calls = [];
				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new BufferAttribute( new Float64Array( 9 ), 3 ) );

				await new Promise( ( resolve ) => {

					new GLTFExporter().parse( createMesh( geometry ), () => {

						calls.push( 'done' );
						resolve();

					}, ( error ) => {

						calls.push( 'error:' + error.message );
						resolve();

					}, { binary: true } );

				} );

				await new Promise( ( resolve ) => setTimeout( resolve, 20 ) );

				assert.deepEqual( calls, [ 'error:THREE.GLTFExporter: Unsupported bufferAttribute component type: Float64Array' ], 'one call with the error' );

			} );

		} );

	} );

} );

// like createGeometry(), but the arrays are used as they are ( views of one memory )
function viewGeometry( attributes, index, AttributeClass ) {

	const geometry = new BufferGeometry();

	for ( const [ name, array, itemSize, normalized ] of attributes ) geometry.setAttribute( name, new AttributeClass( array, itemSize, normalized === true ) );

	geometry.setIndex( new AttributeClass( index, 1 ) );

	return geometry;

}
