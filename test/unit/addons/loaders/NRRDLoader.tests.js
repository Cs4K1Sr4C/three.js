import { Matrix4 } from 'three';
import { gzipSync } from '../../../../examples/jsm/libs/fflate.module.js';
import { NRRDLoader } from '../../../../examples/jsm/loaders/NRRDLoader.js';
import { Volume } from '../../../../examples/jsm/misc/Volume.js';

// The types of the format, the type of the array that holds them and how a value is written to bytes
const types = [
	[ 'uchar', Uint8Array, 'setUint8', [ 0, 255, 17, 128, 1, 99, 200, 3, 4, 5, 6, 7 ]],
	[ 'signed char', Int8Array, 'setInt8', [ - 128, 127, 0, - 1, 5, 6, - 7, 8, 9, - 10, 11, 12 ]],
	[ 'short', Int16Array, 'setInt16', [ - 32768, 32767, 0, - 1, 300, - 301, 7, 8, 9, 10, 11, 12 ]],
	[ 'ushort', Uint16Array, 'setUint16', [ 0, 65535, 256, 1, 300, 301, 7, 8, 9, 10, 11, 12 ]],
	[ 'int', Int32Array, 'setInt32', [ - 2147483648, 2147483647, 0, - 1, 70000, - 70001, 7, 8, 9, 10, 11, 12 ]],
	[ 'uint', Uint32Array, 'setUint32', [ 0, 4294967295, 65536, 1, 70000, 70001, 7, 8, 9, 10, 11, 12 ]],
	[ 'float', Float32Array, 'setFloat32', [ - 1.5, 2.25, 0, Math.fround( 1e30 ), Math.fround( - 1e-30 ), 0.125, 7, 8, 9, 10, 11, 12 ]],
	[ 'double', Float64Array, 'setFloat64', [ - Math.PI, 1e300, 0, 2 ** - 1000, - 1e-300, 0.1, 7, 8, 9, 10, 11, 12 ]]
];

// The values as bytes, in the byte order that the files of the tests have: the least significant byte first
function encode( Type, setter, values ) {

	const bytes = new Uint8Array( values.length * Type.BYTES_PER_ELEMENT );
	const view = new DataView( bytes.buffer );

	values.forEach( ( value, i ) => view[ setter ]( i * Type.BYTES_PER_ELEMENT, value, true ) );

	return bytes;

}

// A file: the header, an empty line and the data. A field can be changed, or taken away by setting it to null.
function createFile( fields, payload ) {

	const all = Object.assign( {
		type: 'uchar',
		dimension: 3,
		space: 'left-posterior-superior',
		sizes: '3 2 2',
		'space directions': '(1,0,0) (0,1,0) (0,0,1)',
		kinds: 'domain domain domain',
		endian: 'little',
		encoding: 'raw',
		'space origin': '(0,0,0)'
	}, fields );

	let header = 'NRRD0004\n';

	for ( const key in all ) if ( all[ key ] !== null ) header += key + ': ' + all[ key ] + '\n';

	header += '\n';

	const bytes = new Uint8Array( header.length + payload.length );

	for ( let i = 0; i < header.length; i ++ ) bytes[ i ] = header.charCodeAt( i );

	bytes.set( payload, header.length );

	return bytes.buffer;

}

function text( values, separator = ' ' ) {

	return new TextEncoder().encode( values.join( separator ) + '\n' );

}

function sameValues( a, b ) {

	return a.length === b.length && Array.from( a ).every( ( value, i ) => Object.is( value, b[ i ] ) );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'NRRDLoader', () => {

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				assert.ok( new NRRDLoader() instanceof NRRDLoader, 'Can instantiate a NRRDLoader.' );

			} );

			// PUBLIC
			QUnit.test( 'parse() reads raw data of every type', ( assert ) => {

				for ( const [ name, Type, setter, values ] of types ) {

					const volume = new NRRDLoader().parse( createFile( { type: name }, encode( Type, setter, values ) ) );

					assert.ok( volume instanceof Volume, name + ': a volume is returned' );
					assert.ok( volume.data instanceof Type, name + ': the data has the type of the file' );
					assert.ok( sameValues( volume.data, values ), name + ': the values are the ones of the file' );
					assert.strictEqual( volume.data.byteOffset, 0, name + ': the data starts at the start of its buffer' );
					assert.strictEqual( volume.data.buffer.byteLength, values.length * Type.BYTES_PER_ELEMENT, name + ': the buffer has the data and nothing else' );
					assert.deepEqual( [ volume.xLength, volume.yLength, volume.zLength ], [ 3, 2, 2 ], name + ': the lengths' );
					assert.deepEqual( volume.dimensions, [ 3, 2, 2 ], name + ': the dimensions' );

					const min = Math.min( ...values );
					const max = Math.max( ...values );

					assert.strictEqual( volume.min, min, name + ': the minimum' );
					assert.strictEqual( volume.max, max, name + ': the maximum' );
					assert.strictEqual( volume.windowLow, min, name + ': the lower end of the window' );
					assert.strictEqual( volume.windowHigh, max, name + ': the upper end of the window' );
					assert.strictEqual( volume.lowerThreshold, min, name + ': the lower threshold' );
					assert.strictEqual( volume.upperThreshold, max, name + ': the upper threshold' );

				}

			} );

			QUnit.test( 'parse() reads raw data whatever the length of the header is', ( assert ) => {

				// the data starts at every position modulo 8 in turn: it is not aligned to the size of its values
				for ( const [ name, Type, setter, values ] of types ) {

					for ( let padding = 0; padding < 9; padding ++ ) {

						const file = createFile( { type: name, '# padding': null }, encode( Type, setter, values ) );
						const comment = new TextEncoder().encode( '#' + 'x'.repeat( padding ) + '\n' );
						const headerEnd = new Uint8Array( file ).findIndex( ( byte, i, bytes ) => byte === 10 && bytes[ i + 1 ] === 10 ) + 1;
						const bytes = new Uint8Array( file.byteLength + comment.length );

						bytes.set( new Uint8Array( file, 0, headerEnd ), 0 );
						bytes.set( comment, headerEnd );
						bytes.set( new Uint8Array( file, headerEnd ), headerEnd + comment.length );

						const volume = new NRRDLoader().parse( bytes.buffer );

						assert.ok( sameValues( volume.data, values ), name + ', header + ' + padding + ': the values' );
						assert.strictEqual( volume.data.buffer.byteLength, values.length * Type.BYTES_PER_ELEMENT, name + ', header + ' + padding + ': the buffer' );

					}

				}

			} );

			QUnit.test( 'parse() does not share the memory of the file with the volume', ( assert ) => {

				for ( const [ name, Type, setter, values ] of types ) {

					const file = createFile( { type: name }, encode( Type, setter, values ) );
					const copy = file.slice( 0 );
					const volume = new NRRDLoader().parse( file );

					assert.notStrictEqual( volume.data.buffer, file, name + ': the buffer of the volume is a new one' );
					assert.ok( new Uint8Array( file ).every( ( byte, i ) => byte === new Uint8Array( copy )[ i ] ), name + ': the file is not changed' );

					new Uint8Array( file ).fill( 0xAB );

					assert.ok( sameValues( volume.data, values ), name + ': the volume does not change when the file does' );

				}

			} );

			QUnit.test( 'parse() reads gzip data', ( assert ) => {

				for ( const [ name, Type, setter, values ] of types ) {

					for ( const encoding of [ 'gzip', 'gz' ] ) {

						const volume = new NRRDLoader().parse( createFile( { type: name, encoding: encoding }, gzipSync( encode( Type, setter, values ) ) ) );

						assert.ok( volume.data instanceof Type, name + ' ' + encoding + ': the type of the data' );
						assert.ok( sameValues( volume.data, values ), name + ' ' + encoding + ': the values' );
						assert.strictEqual( volume.min, Math.min( ...values ), name + ' ' + encoding + ': the minimum' );
						assert.strictEqual( volume.max, Math.max( ...values ), name + ' ' + encoding + ': the maximum' );

					}

				}

			} );

			QUnit.test( 'parse() reads data as text', ( assert ) => {

				const integers = [ 0, 255, 17, 128, 1, 99, 200, 3, 4, 5, 6, 7 ];
				const reals = [ - 1.5, 2.25, 0, 1000.5, - 0.125, 0.5, 7, 8, 9, 10, 11, 12 ];

				for ( const encoding of [ 'ascii', 'text', 'txt' ] ) {

					const volume = new NRRDLoader().parse( createFile( { encoding: encoding }, text( integers ) ) );

					assert.ok( volume.data instanceof Uint8Array, encoding + ': the type of the data' );
					assert.ok( sameValues( volume.data, integers ), encoding + ': the integers' );
					assert.deepEqual( [ volume.min, volume.max ], [ 0, 255 ], encoding + ': the range' );

					const floats = new NRRDLoader().parse( createFile( { type: 'float', encoding: encoding }, text( reals ) ) );

					assert.ok( floats.data instanceof Float32Array, encoding + ': the type of the floats' );
					assert.ok( sameValues( floats.data, reals ), encoding + ': the floats' );
					assert.deepEqual( [ floats.min, floats.max ], [ - 1.5, 1000.5 ], encoding + ': the range of the floats' );

					const lines = new NRRDLoader().parse( createFile( { type: 'short', encoding: encoding }, text( [ - 5, 6, - 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 ], '\n' ) ) );

					assert.ok( sameValues( lines.data, [ - 5, 6, - 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 ] ), encoding + ': the values on lines of their own' );

				}

				const hex = new NRRDLoader().parse( createFile( { encoding: 'hex' }, text( integers.map( ( value ) => value.toString( 16 ) ) ) ) );

				assert.ok( sameValues( hex.data, integers ), 'hex: the values' );
				assert.deepEqual( [ hex.min, hex.max ], [ 0, 255 ], 'hex: the range' );

			} );

			QUnit.test( 'parse() finds the range of data with NaN, infinite values and zeros', ( assert ) => {

				const make = ( values ) => new NRRDLoader().parse( createFile( { type: 'float', sizes: values.length + ' 1 1' }, encode( Float32Array, 'setFloat32', values ) ) );

				let volume = make( [ NaN, 3, NaN, - 2, 0, NaN ] );

				assert.deepEqual( [ volume.min, volume.max ], [ - 2, 3 ], 'NaN is left out' );
				assert.deepEqual( [ volume.windowLow, volume.windowHigh ], [ - 2, 3 ], 'NaN is left out of the window' );

				volume = make( [ - Infinity, 1, Infinity ] );

				assert.deepEqual( [ volume.min, volume.max ], [ - Infinity, Infinity ], 'infinite values' );

				volume = make( [ 5, 5, 5, 5 ] );

				assert.deepEqual( [ volume.min, volume.max ], [ 5, 5 ], 'equal values' );

				volume = make( [ - 5, - 3, - 9 ] );

				assert.deepEqual( [ volume.min, volume.max ], [ - 9, - 3 ], 'negative values' );

				volume = make( [ NaN, NaN ] );

				assert.deepEqual( [ volume.min, volume.max ], [ Infinity, - Infinity ], 'only NaN' );

			} );

			QUnit.test( 'parse() sets the spacing, the axes and the matrices from the header', ( assert ) => {

				let volume = new NRRDLoader().parse( createFile( { 'space directions': '(2,0,0) (0,3,0) (0,0,4)' }, new Uint8Array( 12 ) ) );

				assert.deepEqual( volume.spacing, [ 2, 3, 4 ], 'the spacing' );
				assert.deepEqual( volume.axisOrder, [ 'x', 'y', 'z' ], 'the order of the axes' );
				assert.deepEqual( volume.RASDimensions, [ 6, 6, 8 ], 'the dimensions in the space of the volume' );
				assert.deepEqual( volume.matrix.elements, new Matrix4().set( - 2, 0, 0, 0, 0, - 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1 ).elements, 'the matrix of the space left-posterior-superior' );
				assert.deepEqual( volume.inverseMatrix.elements, new Matrix4().copy( volume.matrix ).invert().elements, 'the inverse matrix' );

				volume = new NRRDLoader().parse( createFile( { space: 'left-anterior-superior' }, new Uint8Array( 12 ) ) );

				assert.deepEqual( volume.matrix.elements, new Matrix4().set( - 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 ).elements, 'the matrix of the space left-anterior-superior' );

				volume = new NRRDLoader().parse( createFile( { 'space directions': '(0,1,0) (1,0,0) (0,0,1)' }, new Uint8Array( 12 ) ) );

				assert.deepEqual( volume.axisOrder, [ 'y', 'x', 'z' ], 'the order of the axes of a file with swapped axes' );

				volume = new NRRDLoader().parse( createFile( { 'space directions': null, spacings: '0.5 2 3' }, new Uint8Array( 12 ) ) );

				assert.deepEqual( volume.spacing, [ 0.5, 2, 3 ], 'the spacing of a file without directions' );
				assert.deepEqual( volume.header.vectors, [[ 0.5, 0, 0 ], [ 0, 2, 0 ], [ 0, 0, 3 ]], 'the directions of a file without directions' );

				assert.strictEqual( volume.header.type, 'uchar', 'the header is kept: the type' );
				assert.deepEqual( volume.header.sizes, [ 3, 2, 2 ], 'the header is kept: the sizes' );
				assert.strictEqual( volume.header.encoding, 'raw', 'the header is kept: the encoding' );

			} );

			QUnit.test( 'parse() throws for a file that is not valid', ( assert ) => {

				assert.throws( () => new NRRDLoader().parse( new TextEncoder().encode( 'type: uchar\n\n123' ).buffer ), /Not an NRRD file/, 'a file without the NRRD line' );
				assert.throws( () => new NRRDLoader().parse( createFile( { type: 'complex' }, new Uint8Array( 12 ) ) ), /Unsupported NRRD data type: complex/, 'a type that is not supported' );
				assert.throws( () => new NRRDLoader().parse( createFile( { encoding: 'bzip2' }, new Uint8Array( 12 ) ) ), /Bzip is not supported/, 'bzip2' );

			} );

		} );

	} );

} );
