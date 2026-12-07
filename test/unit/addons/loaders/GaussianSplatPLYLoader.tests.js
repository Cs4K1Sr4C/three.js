import { BufferGeometry } from 'three';

import { GaussianSplatPLYLoader } from '../../../../examples/jsm/loaders/GaussianSplatPLYLoader.js';
import { PLYLoader } from '../../../../examples/jsm/loaders/PLYLoader.js';
import { unpackSphericalHarmonicsBand } from '../utils/GaussianSplatTestUtils.js';

const EPS = 1e-6;

function closeTo( assert, actual, expected, message ) {

	assert.ok( Math.abs( actual - expected ) < EPS, `${ message }: ${ actual } ~= ${ expected }` );

}

function createGaussianSplatPLY( shRestCoefficientCount = 0 ) {

	const properties = [
		'property float x',
		'property float y',
		'property float z',
		'property float scale_0',
		'property float scale_1',
		'property float scale_2',
		'property float rot_0',
		'property float rot_1',
		'property float rot_2',
		'property float rot_3',
		'property float f_dc_0',
		'property float f_dc_1',
		'property float f_dc_2',
		'property float opacity'
	];

	for ( let i = 0; i < shRestCoefficientCount; i ++ ) {

		properties.push( `property float f_rest_${ i }` );

	}

	const values = [
		1, 2, 3,
		Math.log( 2 ), Math.log( 3 ), Math.log( 4 ),
		1, 0, 0, 0,
		0, 0, 0,
		0
	];

	for ( let i = 0; i < shRestCoefficientCount; i ++ ) {

		values.push( i / 128 );

	}

	return [
		'ply',
		'format ascii 1.0',
		'element vertex 1',
		...properties,
		'end_header',
		values.join( ' ' )
	].join( '\n' );

}

// The properties of the original implementation in its order, with values that are exact in a float.
function createRows( count, shRestCoefficientCount, seed = 1 ) {

	const names = [ 'x', 'y', 'z', 'nx', 'ny', 'nz', 'f_dc_0', 'f_dc_1', 'f_dc_2' ];

	for ( let i = 0; i < shRestCoefficientCount; i ++ ) names.push( `f_rest_${ i }` );

	names.push( 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3' );

	const random = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0 ) / 4294967296;
	const rows = [];

	for ( let i = 0; i < count; i ++ ) rows.push( names.map( () => Math.fround( random() * 2 - 1 ) ) );

	return { names, rows };

}

// The same splats with the properties in another order.
function reorder( { names, rows }, order ) {

	return { names: order.map( ( i ) => names[ i ] ), rows: rows.map( ( row ) => order.map( ( i ) => row[ i ] ) ) };

}

function createPLY( { names, rows }, options = {} ) {

	const { ascii = false, bigEndian = false, eol = '\n', headerEol = eol, headerLines = [], lastLines = [], types = {}, element = 'vertex', count = rows.length, extraElement = null } = options;

	const header = [
		'ply',
		`format ${ ascii ? 'ascii' : bigEndian ? 'binary_big_endian' : 'binary_little_endian' } 1.0`,
		...headerLines,
		...( extraElement === 'floats before' ? [ 'element extra 3', 'property float weight' ] : [] ),
		`element ${ element } ${ count }`,
		...names.map( ( name ) => `property ${ types[ name ] || 'float' } ${ name }` ),
		...( extraElement === 'faces' ? [ 'element face 0', 'property list uchar int vertex_indices' ] : [] ),
		...( extraElement === 'floats' ? [ 'element extra 3', 'property float weight' ] : [] ),
		...lastLines,
		'end_header'
	].join( eol ) + headerEol;

	if ( ascii ) return header + rows.map( ( row ) => row.join( ' ' ) ).join( eol ) + eol;

	const size = ( name ) => ( { uchar: 1, double: 8 } )[ types[ name ] ] || 4;
	const headerBytes = new TextEncoder().encode( header );
	const buffer = new ArrayBuffer( headerBytes.length + rows.length * names.reduce( ( sum, name ) => sum + size( name ), 0 ) + ( extraElement === 'floats' || extraElement === 'floats before' ? 12 : 0 ) );
	const view = new DataView( buffer );
	let offset = headerBytes.length + ( extraElement === 'floats before' ? 12 : 0 );

	new Uint8Array( buffer ).set( headerBytes );

	for ( const row of rows ) {

		row.forEach( ( value, i ) => {

			if ( types[ names[ i ] ] === 'uchar' ) view.setUint8( offset, 7 );
			else if ( types[ names[ i ] ] === 'double' ) view.setFloat64( offset, value, ! bigEndian );
			else view.setFloat32( offset, value, ! bigEndian );

			offset += size( names[ i ] );

		} );

	}

	return buffer;

}

function toObject( geometry ) {

	const attributes = {};

	for ( const name of Object.keys( geometry.attributes ) ) {

		const { array, itemSize, normalized } = geometry.attributes[ name ];

		attributes[ name ] = { type: array.constructor.name, itemSize, normalized, values: Array.from( array ) };

	}

	return attributes;

}

// Parses, returning the result or the error and how often the generic PLYLoader was used for it.
function parseCountingPLYLoader( data ) {

	const parse = PLYLoader.prototype.parse;
	const result = { plyLoaderCalls: 0, geometry: null, error: null };

	PLYLoader.prototype.parse = function ( ...args ) {

		result.plyLoaderCalls ++;

		return parse.apply( this, args );

	};

	try {

		result.geometry = new GaussianSplatPLYLoader().parse( data );

	} catch ( error ) {

		result.error = error;

	} finally {

		PLYLoader.prototype.parse = parse;

	}

	return result;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'GaussianSplatPLYLoader', () => {

			QUnit.test( 'parses a Gaussian splat PLY with no spherical harmonics', ( assert ) => {

				const loader = new GaussianSplatPLYLoader();
				const data = loader.parse( createGaussianSplatPLY() );
				const covariances = data.getAttribute( 'covariance' ).array;

				assert.ok( data instanceof BufferGeometry, 'returns BufferGeometry' );
				assert.deepEqual( Array.from( data.getAttribute( 'position' ).array ), [ 1, 2, 3 ], 'centers' );
				closeTo( assert, covariances[ 0 ], 4, 'covariance xx' );
				closeTo( assert, covariances[ 3 ], 9, 'covariance yy' );
				closeTo( assert, covariances[ 5 ], 16, 'covariance zz' );
				assert.deepEqual( Array.from( data.getAttribute( 'color' ).array ), [ 128, 128, 128, 128 ], 'degree-0 color and opacity' );

			} );

			QUnit.test( 'detects spherical harmonics degree from the header and converts f_rest', ( assert ) => {

				const loader = new GaussianSplatPLYLoader();
				const data = loader.parse( createGaussianSplatPLY( 9 ) );

				assert.deepEqual(
					Array.from( unpackSphericalHarmonicsBand( data.getAttribute( 'sphericalHarmonics1' ).array, 1, 1 ) ),
					[ 128, 131, 134, 129, 132, 135, 130, 133, 136 ],
					'channel-blocked coefficients are remapped to RGB triplets'
				);

			} );

			QUnit.test( 'requires no pre-setup for each supported spherical harmonics degree', ( assert ) => {

				const loader = new GaussianSplatPLYLoader();

				for ( const [ degree, count ] of [[ 0, 0 ], [ 1, 9 ], [ 2, 24 ], [ 3, 45 ]] ) {

					const data = loader.parse( createGaussianSplatPLY( count ) );
					assert.strictEqual( data.getAttribute( 'position' ).count, 1, `degree ${ degree } parses` );

				}

			} );

			QUnit.test( 'reads binary little endian files without the generic PLYLoader', ( assert ) => {

				for ( const [ degree, count ] of [[ 0, 0 ], [ 1, 9 ], [ 2, 24 ], [ 3, 45 ]] ) {

					const rows = createRows( 40, count );
					const expected = parseCountingPLYLoader( createPLY( rows, { ascii: true } ) );
					const actual = parseCountingPLYLoader( createPLY( rows ) );

					assert.strictEqual( expected.plyLoaderCalls, 1, `degree ${ degree }: the ASCII file is read by PLYLoader` );
					assert.strictEqual( actual.plyLoaderCalls, 0, `degree ${ degree }: the binary file is not` );
					assert.deepEqual( toObject( actual.geometry ), toObject( expected.geometry ), `degree ${ degree }: the same geometry` );

				}

			} );

			QUnit.test( 'reads the properties declared as float32', ( assert ) => {

				const rows = createRows( 10, 9 );
				const expected = parseCountingPLYLoader( createPLY( rows, { ascii: true } ) ).geometry;
				const actual = parseCountingPLYLoader( createPLY( rows, { types: Object.fromEntries( rows.names.map( ( name ) => [ name, 'float32' ] ) ) } ) );

				assert.strictEqual( actual.plyLoaderCalls, 0, 'read directly' );
				assert.deepEqual( toObject( actual.geometry ), toObject( expected ), 'the same geometry' );

			} );

			QUnit.test( 'does not depend on the order of the properties or on those it does not use', ( assert ) => {

				const rows = createRows( 30, 45 );
				const expected = parseCountingPLYLoader( createPLY( rows ) ).geometry;
				const order = rows.names.map( ( _, i ) => i ).sort( ( a, b ) => ( a * 7 + 3 ) % 61 - ( b * 7 + 3 ) % 61 );

				assert.notDeepEqual( order, rows.names.map( ( _, i ) => i ), 'the order is shuffled' );

				const shuffled = parseCountingPLYLoader( createPLY( reorder( rows, order ) ) );

				assert.strictEqual( shuffled.plyLoaderCalls, 0, 'shuffled properties are read directly' );
				assert.deepEqual( toObject( shuffled.geometry ), toObject( expected ), 'shuffled properties' );

				const withoutNormals = rows.names.map( ( _, i ) => i ).filter( ( i ) => ! [ 3, 4, 5 ].includes( i ) );
				const reduced = parseCountingPLYLoader( createPLY( reorder( rows, withoutNormals ) ) );

				assert.strictEqual( reduced.plyLoaderCalls, 0, 'a file without normals is read directly' );
				assert.deepEqual( toObject( reduced.geometry ), toObject( expected ), 'a file without normals' );

			} );

			QUnit.test( 'reads files with CRLF line endings, comments and a header of any length', ( assert ) => {

				const rows = createRows( 20, 9 );
				const expected = parseCountingPLYLoader( createPLY( rows, { ascii: true } ) ).geometry;

				for ( const eol of [ '\n', '\r\n' ] ) {

					for ( let padding = 0; padding < 4; padding ++ ) {

						const headerLines = [ 'comment made by a test', 'obj_info 3DGS', '', 'comment ' + 'p'.repeat( padding ) ];
						const actual = parseCountingPLYLoader( createPLY( rows, { eol, headerLines } ) );
						const name = `${ eol === '\n' ? 'LF' : 'CRLF' }, ${ padding } extra bytes`;

						assert.strictEqual( actual.plyLoaderCalls, 0, `${ name }: read directly` );
						assert.deepEqual( toObject( actual.geometry ), toObject( expected ), name );

					}

				}

			} );

			QUnit.test( 'reads the values of special cases like PLYLoader', ( assert ) => {

				const rows = createRows( 8, 24 );
				const index = ( name ) => rows.names.indexOf( name );

				rows.rows[ 0 ].fill( 0, index( 'rot_0' ) ); // a quaternion of length zero
				rows.rows[ 1 ][ index( 'opacity' ) ] = 100;
				rows.rows[ 2 ][ index( 'opacity' ) ] = - 100;
				rows.rows[ 3 ][ index( 'scale_0' ) ] = - 100;
				rows.rows[ 4 ][ index( 'scale_1' ) ] = 100;
				rows.rows[ 5 ][ index( 'f_dc_0' ) ] = Math.fround( 1e30 );
				rows.rows[ 6 ][ index( 'f_rest_0' ) ] = Math.fround( - 1e30 );
				rows.rows[ 7 ][ index( 'x' ) ] = Math.fround( 1e30 );

				const expected = parseCountingPLYLoader( createPLY( rows, { ascii: true } ) );
				const actual = parseCountingPLYLoader( createPLY( rows ) );

				assert.strictEqual( actual.plyLoaderCalls, 0, 'read directly' );
				assert.deepEqual( toObject( actual.geometry ), toObject( expected.geometry ), 'the same geometry' );

			} );

			QUnit.test( 'leaves files in other layouts to PLYLoader', ( assert ) => {

				const rows = createRows( 12, 9 );
				const expected = parseCountingPLYLoader( createPLY( rows, { ascii: true } ) ).geometry;

				const layouts = {
					'big endian': createPLY( rows, { bigEndian: true } ),
					'a face element': createPLY( rows, { extraElement: 'faces' } ),
					'a second element of floats': createPLY( rows, { extraElement: 'floats' } ),
					'an element of floats before the vertices': createPLY( rows, { extraElement: 'floats before' } ),
					'a property of a byte': createPLY( rows, { types: { nx: 'uchar' } } ),
					'a property of a double': createPLY( rows, { types: { nx: 'double' } } ),
					'a property declared twice': createPLY( { names: [ ...rows.names, 'nx' ], rows: rows.rows.map( ( row ) => [ ...row, 0 ] ) } ),
					'a comment that ends with end_header': createPLY( rows, { lastLines: [ 'comment the next line is end_header' ] } )
				};

				for ( const name in layouts ) {

					const actual = parseCountingPLYLoader( layouts[ name ] );

					assert.strictEqual( actual.plyLoaderCalls, 1, `${ name }: read by PLYLoader` );
					assert.strictEqual( actual.error, null, `${ name }: no error` );

					assert.deepEqual( toObject( actual.geometry ), toObject( expected ), `${ name }: the same geometry` );

				}

				// With fewer vertices than the rows of the element before them, the file is long enough to be read as a single element
				const few = createRows( 2, 9 );
				const afterExtra = parseCountingPLYLoader( createPLY( few, { extraElement: 'floats before' } ) );

				assert.strictEqual( afterExtra.plyLoaderCalls, 1, 'fewer vertices than the rows of an element before them: read by PLYLoader' );
				assert.deepEqual( toObject( afterExtra.geometry ), toObject( parseCountingPLYLoader( createPLY( few, { ascii: true } ) ).geometry ), 'fewer vertices than the rows of an element before them: the same geometry' );

				// PLYLoader makes up the coefficient that is missing from f_rest_0 to f_rest_8
				const gap = createPLY( { names: rows.names.map( ( name ) => name === 'f_rest_8' ? 'f_rest_9' : name ), rows: rows.rows } );

				assert.strictEqual( parseCountingPLYLoader( gap ).plyLoaderCalls, 1, 'f_rest properties with a gap in the numbering' );

				// PLYLoader reads the vertices of a file that mixes line endings from the wrong byte
				assert.strictEqual( parseCountingPLYLoader( createPLY( rows, { eol: '\n', headerEol: '\r\n' } ) ).plyLoaderCalls, 1, 'LF header, CRLF end' );
				assert.strictEqual( parseCountingPLYLoader( createPLY( rows, { eol: '\r\n', headerEol: '\n' } ) ).plyLoaderCalls, 1, 'CRLF header, LF end' );

				const other = parseCountingPLYLoader( createPLY( rows, { element: 'splat' } ) );

				assert.strictEqual( other.plyLoaderCalls, 1, 'an element that is not the vertex: read by PLYLoader' );
				assert.ok( other.error !== null, 'an element that is not the vertex: rejected' );

			} );

			QUnit.test( 'leaves a file with fewer bytes than vertices to PLYLoader, which throws', ( assert ) => {

				const buffer = createPLY( createRows( 12, 0 ) );
				const actual = parseCountingPLYLoader( buffer.slice( 0, buffer.byteLength - 4 ) );

				assert.strictEqual( actual.plyLoaderCalls, 1, 'read by PLYLoader' );
				assert.ok( actual.error instanceof RangeError, 'throws a RangeError' );

			} );

			QUnit.test( 'leaves a file without a vertex count to PLYLoader, which throws', ( assert ) => {

				const files = [
					{ name: 'no vertices', rows: createRows( 0, 0 ), count: 0 },
					{ name: 'a count that is not a number', rows: createRows( 3, 0 ), count: 'many' }
				];

				for ( const { name, rows, count } of files ) {

					const actual = parseCountingPLYLoader( createPLY( rows, { count } ) );

					assert.strictEqual( actual.plyLoaderCalls, 1, `${ name }: read by PLYLoader` );
					assert.ok( actual.error !== null, `${ name }: rejected` );

				}

			} );

			QUnit.test( 'rejects an unsupported number of f_rest coefficients', ( assert ) => {

				const loader = new GaussianSplatPLYLoader();

				assert.throws(
					() => loader.parse( createGaussianSplatPLY( 5 ) ),
					/Unsupported number of f_rest spherical harmonics coefficients/,
					'non-table f_rest counts are rejected'
				);

			} );

			QUnit.test( 'rejects PLY data missing required Gaussian splat properties', ( assert ) => {

				const ply = [
					'ply',
					'format ascii 1.0',
					'element vertex 1',
					'property float x',
					'property float y',
					'property float z',
					'end_header',
					'1 2 3'
				].join( '\n' );

				const loader = new GaussianSplatPLYLoader();

				assert.throws(
					() => loader.parse( ply ),
					/requires position, scale, rotation, f_dc and opacity properties/,
					'missing properties are rejected'
				);

			} );

		} );

	} );

} );
