import {
	Color,
	ColorManagement,
	Float32BufferAttribute,
	Int8BufferAttribute,
	Int16BufferAttribute,
	Int32BufferAttribute,
	SRGBColorSpace,
	Uint8BufferAttribute,
	Uint16BufferAttribute,
	Uint32BufferAttribute
} from 'three';

import { PLYLoader } from '../../../../examples/jsm/loaders/PLYLoader.js';
import { LinearDisplayP3ColorSpace, LinearDisplayP3ColorSpaceImpl } from '../../../../examples/jsm/math/ColorSpaces.js';

// The types of PLY, their names, sizes, DataView methods, and the arrays and attributes that the loader makes of them

const TYPES = [
	{ names: [ 'char', 'int8' ], size: 1, method: 'Int8', array: Int8Array, attribute: Int8BufferAttribute, values: [ - 128, 127, 0, - 1, 1, 2, - 3, 4, 5 ] },
	{ names: [ 'uchar', 'uint8' ], size: 1, method: 'Uint8', array: Uint8Array, attribute: Uint8BufferAttribute, values: [ 0, 255, 1, 128, 127, 2, 3, 4, 5 ] },
	{ names: [ 'short', 'int16' ], size: 2, method: 'Int16', array: Int16Array, attribute: Int16BufferAttribute, values: [ - 32768, 32767, 258, - 2, 1, 2, 3, 4, 5 ] },
	{ names: [ 'ushort', 'uint16' ], size: 2, method: 'Uint16', array: Uint16Array, attribute: Uint16BufferAttribute, values: [ 0, 65535, 258, 513, 1, 2, 3, 4, 5 ] },
	{ names: [ 'int', 'int32' ], size: 4, method: 'Int32', array: Int32Array, attribute: Int32BufferAttribute, values: [ - 2147483648, 2147483647, 16909060, - 16909060, 1, 2, 3, 4, 5 ] },
	{ names: [ 'uint', 'uint32' ], size: 4, method: 'Uint32', array: Uint32Array, attribute: Uint32BufferAttribute, values: [ 0, 4294967295, 16909060, 3, 1, 2, 3, 4, 5 ] },
	{ names: [ 'float', 'float32' ], size: 4, method: 'Float32', array: Float32Array, attribute: Float32BufferAttribute, values: [ - 1.5, 2.25, 3.125e10, 1e-30, 0, 1, 2, 3, 4 ] },
	{ names: [ 'double', 'float64' ], size: 8, method: 'Float64', array: Float64Array, attribute: null, values: [ 0.1, - 0.2, 1e300, 5e-324, 1 / 3, 6, 7, 8, 9 ] }
];

const BINARY = [ 'binary_little_endian', 'binary_big_endian' ];

const XYZ = [[ 'float', 'x' ], [ 'float', 'y' ], [ 'float', 'z' ]];
const FACES = [[ 'list', 'uchar', 'int', 'vertex_indices' ]];

// the count of a list is its length, or the count that is set on it ( a negative count, for example )

function getCount( list ) {

	return list.count !== undefined ? list.count : list.length;

}

/*
 * Creates the bytes of a file. An element is { name, properties, rows } with the properties as [ type, name ] or
 * [ 'list', count type, item type, name ], and every row has a value for every property ( an array for a list ).
 * The values of a text are written as they are, so that they can be strings.
 */

function createPLY( format, elements, separator = ' ' ) {

	const lines = [ 'ply', `format ${ format } 1.0`, 'comment made by a test' ];

	for ( const element of elements ) {

		lines.push( `element ${ element.name } ${ element.rows.length }` );

		for ( const property of element.properties ) {

			lines.push( property[ 0 ] === 'list' ? `property list ${ property[ 1 ] } ${ property[ 2 ] } ${ property[ 3 ] }` : `property ${ property[ 0 ] } ${ property[ 1 ] }` );

		}

	}

	lines.push( 'end_header' );

	const head = new TextEncoder().encode( lines.join( '\n' ) + '\n' );
	let body;

	if ( format === 'ascii' ) {

		const rows = [];

		for ( const element of elements ) {

			for ( const row of element.rows ) {

				rows.push( row.map( value => Array.isArray( value ) ? [ getCount( value ), ...value ].join( separator ) : String( value ) ).join( separator ) );

			}

		}

		body = new TextEncoder().encode( rows.join( '\n' ) + '\n' );

	} else {

		const little = format === 'binary_little_endian';
		const bytes = [];
		const view = new DataView( new ArrayBuffer( 8 ) );

		const write = ( type, value ) => {

			const info = TYPES.find( t => t.names.includes( type ) );

			view[ 'set' + info.method ]( 0, value, little );

			for ( let i = 0; i < info.size; i ++ ) bytes.push( view.getUint8( i ) );

		};

		for ( const element of elements ) {

			for ( const row of element.rows ) {

				element.properties.forEach( ( property, i ) => {

					if ( property[ 0 ] === 'list' ) {

						write( property[ 1 ], getCount( row[ i ] ) );
						for ( const item of row[ i ] ) write( property[ 2 ], item );

					} else {

						write( property[ 0 ], row[ i ] );

					}

				} );

			}

		}

		body = Uint8Array.from( bytes );

	}

	const file = new Uint8Array( head.length + body.length );
	file.set( head );
	file.set( body, head.length );

	return file.buffer;

}

// the attribute of a type is a view on an array of that type, with the values that are given

function assertArray( assert, actual, ArrayClass, expected, message ) {

	if ( actual === undefined || actual === null ) {

		assert.ok( false, `${ message }: there is no array` );
		return;

	}

	if ( actual.constructor !== ArrayClass ) {

		assert.ok( false, `${ message }: ${ actual.constructor.name } instead of ${ ArrayClass.name }` );
		return;

	}

	if ( actual.length !== expected.length ) {

		assert.ok( false, `${ message }: ${ actual.length } values instead of ${ expected.length }` );
		return;

	}

	for ( let i = 0; i < expected.length; i ++ ) {

		if ( ! Object.is( actual[ i ], expected[ i ] ) ) {

			assert.ok( false, `${ message }: [ ${ i } ] is ${ actual[ i ] } instead of ${ expected[ i ] }` );
			return;

		}

	}

	assert.ok( true, message );

}

function assertAttribute( assert, attribute, AttributeClass, ArrayClass, itemSize, expected, message, normalized = false ) {

	if ( ! attribute ) {

		assert.ok( false, `${ message }: there is no attribute` );
		return;

	}

	if ( AttributeClass !== null ) assert.strictEqual( attribute.constructor, AttributeClass, `${ message }: class` );
	assert.strictEqual( attribute.itemSize, itemSize, `${ message }: item size` );
	assert.strictEqual( attribute.normalized, normalized, `${ message }: normalized` );
	assert.strictEqual( attribute.count, expected.length / itemSize, `${ message }: count` );
	assertArray( assert, attribute.array, ArrayClass, ArrayClass.from( expected ), message );

}

// the same geometry: the names of the attributes, their classes and values, the index and the bounding sphere

function assertSameGeometry( assert, actual, expected, message ) {

	assert.deepEqual( Object.keys( actual.attributes ), Object.keys( expected.attributes ), `${ message }: attributes` );

	for ( const name of Object.keys( expected.attributes ) ) {

		const a = actual.attributes[ name ];
		const b = expected.attributes[ name ];

		assert.strictEqual( a.constructor, b.constructor, `${ message }: class of ${ name }` );
		assert.strictEqual( a.itemSize, b.itemSize, `${ message }: item size of ${ name }` );
		assert.strictEqual( a.normalized, b.normalized, `${ message }: normalized of ${ name }` );
		assertArray( assert, a.array, b.array.constructor, b.array, `${ message }: ${ name }` );

	}

	if ( expected.index === null ) {

		assert.strictEqual( actual.index, null, `${ message }: no index` );

	} else {

		assert.strictEqual( actual.index.constructor, expected.index.constructor, `${ message }: class of the index` );
		assertArray( assert, actual.index.array, expected.index.array.constructor, expected.index.array, `${ message }: index` );

	}

	assert.strictEqual( actual.boundingSphere.radius, expected.boundingSphere.radius, `${ message }: radius` );
	assert.ok( actual.boundingSphere.center.equals( expected.boundingSphere.center ), `${ message }: center` );

}

function parse( buffer, setup ) {

	const loader = new PLYLoader();

	if ( setup ) setup( loader );

	return loader.parse( buffer );

}

// the sRGB to linear transfer function, as it is defined

function srgbToLinear( c ) {

	return c < 0.04045 ? c * 0.0773993808 : Math.pow( c * 0.9478672986 + 0.0521327014, 2.4 );

}

// a mesh for every kind of the data: a grid of vertices, with triangles and quads

function createGrid( n ) {

	const positions = [], normals = [], uvs = [], colors = [], vertices = [];

	for ( let j = 0; j <= n; j ++ ) {

		for ( let i = 0; i <= n; i ++ ) {

			const k = j * ( n + 1 ) + i;

			const row = [ i * 0.5, j * 0.25, ( ( i * 7 + j * 3 ) % 5 ) * 0.125 - 0.25, 0.5, - 0.25, 0.75, i / n, j / n, ( k * 37 ) % 256, ( k * 11 ) % 256, ( k * 5 + 3 ) % 256 ];

			vertices.push( row );
			positions.push( ...row.slice( 0, 3 ) );
			normals.push( ...row.slice( 3, 6 ) );
			uvs.push( ...row.slice( 6, 8 ) );
			colors.push( ...row.slice( 8 ) );

		}

	}

	const faces = [], indices = [];

	for ( let j = 0; j < n; j ++ ) {

		for ( let i = 0; i < n; i ++ ) {

			const a = j * ( n + 1 ) + i, b = a + 1, c = a + n + 2, d = a + n + 1;

			if ( ( i + j ) % 2 === 0 ) {

				faces.push( [ a, b, c, d ] );
				indices.push( a, b, c, a, c, d );

			} else {

				faces.push( [ a, b, c ], [ a, c, d ] );
				indices.push( a, b, c, a, c, d );

			}

		}

	}

	const properties = [
		[ 'float', 'x' ], [ 'float', 'y' ], [ 'float', 'z' ],
		[ 'float', 'nx' ], [ 'float', 'ny' ], [ 'float', 'nz' ],
		[ 'float', 's' ], [ 'float', 't' ],
		[ 'uchar', 'red' ], [ 'uchar', 'green' ], [ 'uchar', 'blue' ]
	];

	return {
		positions, normals, uvs, colors, indices,
		elements: [
			{ name: 'vertex', properties, rows: vertices },
			{ name: 'face', properties: FACES, rows: faces.map( face => [ face ] ) }
		]
	};

}

// the colors of the bytes, as the loader converts them

function toLinearBytes( colors ) {

	return colors.map( c => Math.round( srgbToLinear( c / 255 ) * 255 ) );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'PLYLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new PLYLoader();

				assert.ok( loader instanceof PLYLoader, 'Can instantiate a PLYLoader.' );

			} );

			QUnit.test( 'parse() reads positions, normals, uvs, colors and faces of binary files', ( assert ) => {

				const grid = createGrid( 6 );

				for ( const format of BINARY ) {

					const geometry = parse( createPLY( format, grid.elements ) );
					const name = format.replace( 'binary_', '' );

					assert.deepEqual( Object.keys( geometry.attributes ), [ 'position', 'normal', 'uv', 'color' ], `${ name }: the attributes` );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, grid.positions, `${ name }: position` );
					assertAttribute( assert, geometry.attributes.normal, Float32BufferAttribute, Float32Array, 3, grid.normals, `${ name }: normal` );
					assertAttribute( assert, geometry.attributes.uv, Float32BufferAttribute, Float32Array, 2, grid.uvs, `${ name }: uv` );
					assertAttribute( assert, geometry.attributes.color, Uint8BufferAttribute, Uint8Array, 3, toLinearBytes( grid.colors ), `${ name }: color`, true );

					assert.strictEqual( geometry.index.constructor, Uint16BufferAttribute, `${ name }: class of the index` );
					assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( grid.indices ), `${ name }: index` );

					// the bounding sphere is around the box of the positions

					assert.ok( geometry.boundingSphere !== null, `${ name }: has a bounding sphere` );

					let radius = 0;
					const center = [ 1.5, 0.75, 0 ];

					for ( let i = 0; i < grid.positions.length; i += 3 ) {

						// the middle of the box: x from 0 to 3, y from 0 to 1.5, z from -0.25 to 0.25

						radius = Math.max( radius, Math.hypot( grid.positions[ i ] - center[ 0 ], grid.positions[ i + 1 ] - center[ 1 ], grid.positions[ i + 2 ] - center[ 2 ] ) );

					}

					assert.ok( Math.abs( geometry.boundingSphere.radius - radius ) < 1e-6, `${ name }: radius of the bounding sphere` );
					assert.ok( geometry.boundingSphere.center.distanceTo( { x: center[ 0 ], y: center[ 1 ], z: center[ 2 ] } ) < 1e-6, `${ name }: center of the bounding sphere` );

				}

			} );

			QUnit.test( 'parse() reads every type of the vertex positions', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const type of TYPES ) {

						for ( const typeName of type.names ) {

							const v = type.values;
							const properties = [[ typeName, 'x' ], [ typeName, 'y' ], [ typeName, 'z' ]];
							const rows = [ v.slice( 0, 3 ), v.slice( 3, 6 ), v.slice( 6, 9 ) ];

							const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );
							const message = `${ format } ${ typeName }`;

							assertAttribute( assert, geometry.attributes.position, type.attribute, type.array, 3, v, message );
							assert.strictEqual( geometry.index, null, `${ message }: no index` );

						}

					}

				}

			} );

			QUnit.test( 'parse() orders the properties by their names and skips the unknown ones', ( assert ) => {

				// the order of the properties, a property that is not used, and the names that are alternatives

				const properties = [
					[ 'uchar', 'diffuse_blue' ], [ 'int', 'unused' ], [ 'float', 'py' ], [ 'short', 'confidence' ], [ 'float', 'px' ],
					[ 'uchar', 'diffuse_red' ], [ 'float', 'pz' ], [ 'double', 'texture_v' ], [ 'uchar', 'diffuse_green' ], [ 'float', 'normaly' ],
					[ 'double', 'texture_u' ], [ 'float', 'normalz' ], [ 'float', 'normalx' ], [ 'uchar', 'alpha' ]
				];

				const rows = [
					[ 10, 99, 2, 98, 1, 20, 3, 0.25, 30, 0.5, 0.125, 0.75, 0.375, 255 ],
					[ 11, 99, 5, 98, 4, 21, 6, 0.5, 31, 0.5, 0.375, 0.75, 0.625, 255 ]
				];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6 ], `${ format }: position` );
					assertAttribute( assert, geometry.attributes.normal, Float32BufferAttribute, Float32Array, 3, [ 0.375, 0.5, 0.75, 0.625, 0.5, 0.75 ], `${ format }: normal` );
					assertAttribute( assert, geometry.attributes.uv, null, Float64Array, 2, [ 0.125, 0.25, 0.375, 0.5 ], `${ format }: uv` );
					assertAttribute( assert, geometry.attributes.color, Uint8BufferAttribute, Uint8Array, 3, toLinearBytes( [ 20, 30, 10, 21, 31, 11 ] ), `${ format }: color`, true );

				}

			} );

			QUnit.test( 'parse() uses the mapping of the property names', ( assert ) => {

				const properties = [[ 'float', 'a' ], [ 'float', 'b' ], [ 'float', 'c' ], [ 'uchar', 'q' ]];
				const rows = [[ 1, 2, 3, 4 ], [ 5, 6, 7, 8 ]];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ), loader => loader.setPropertyNameMapping( { a: 'x', b: 'y', c: 'z' } ) );

					assert.deepEqual( Object.keys( geometry.attributes ), [ 'position' ], `${ format }: the attributes` );
					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 5, 6, 7 ], `${ format }: position` );

				}

			} );

			QUnit.test( 'parse() makes the attributes of the custom properties', ( assert ) => {

				const properties = [[ 'float', 'x' ], [ 'float', 'y' ], [ 'float', 'z' ], [ 'short', 'w0' ], [ 'short', 'w1' ], [ 'uchar', 'unused' ]];
				const rows = [[ 1, 2, 3, - 7, 8, 1 ], [ 4, 5, 6, 9, - 10, 2 ]];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ), loader => loader.setCustomPropertyNameMapping( { weights: [ 'w0', 'w1' ] } ) );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6 ], `${ format }: position` );
					assertAttribute( assert, geometry.attributes.weights, Int16BufferAttribute, Int16Array, 2, [ - 7, 8, 9, - 10 ], `${ format }: weights` );

				}

			} );

			QUnit.test( 'parse() makes triangles of triangles and quads and leaves the other polygons out', ( assert ) => {

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ], [ 2, 2, 2 ], [ 3, 3, 3 ]];

				// a triangle, a quad, a pentagon, a line, an empty polygon, a hexagon, a quad and a triangle

				const faces = [[ 0, 1, 2 ], [ 0, 1, 2, 3 ], [ 0, 1, 2, 3, 4 ], [ 4, 5 ], [], [ 0, 1, 2, 3, 4, 5 ], [ 5, 4, 3, 2 ], [ 1, 2, 5 ]];
				const indices = [ 0, 1, 2, 0, 1, 2, 0, 2, 3, 5, 4, 3, 5, 3, 2, 1, 2, 5 ];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const countType of [ 'uchar', 'char', 'ushort', 'short', 'int', 'uint' ] ) {

						// a list with a negative count is empty, as long as the count type has a sign

						const rows = faces.map( face => [ face ] );

						if ( [ 'char', 'short', 'int' ].includes( countType ) ) rows.splice( 4, 0, [ Object.assign( [], { count: - 3 } ) ] );

						const elements = [
							{ name: 'vertex', properties: XYZ, rows: vertices },
							{ name: 'face', properties: [[ 'list', countType, 'int', 'vertex_indices' ]], rows }
						];

						const geometry = parse( createPLY( format, elements ) );
						const message = `${ format }, counts of ${ countType }`;

						assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, vertices.flat(), `${ message }: position` );
						assert.strictEqual( geometry.index.constructor, Uint16BufferAttribute, `${ message }: class of the index` );
						assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( indices ), `${ message }: index` );

					}

				}

			} );

			QUnit.test( 'parse() reads the indices of every type, by the name vertex_indices or vertex_index', ( assert ) => {

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ]];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const type of TYPES.slice( 0, 6 ) ) {

						for ( const name of [ 'vertex_indices', 'vertex_index' ] ) {

							const elements = [
								{ name: 'vertex', properties: XYZ, rows: vertices },
								{ name: 'face', properties: [[ 'list', 'uchar', type.names[ 0 ], name ]], rows: [[[ 0, 1, 2 ]], [[ 3, 2, 1, 0 ]]] }
							];

							const geometry = parse( createPLY( format, elements ) );

							assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 3, 2, 1, 3, 1, 0 ] ), `${ format }, ${ type.names[ 0 ] }, ${ name }: index` );

						}

					}

				}

			} );

			QUnit.test( 'parse() makes the index of 32 bits when an index is 65535 or more', ( assert ) => {

				// the indices are not checked against the number of the vertices

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]];

				const cases = [
					{ faces: [[ 0, 1, 2 ]], big: false },
					{ faces: [[ 0, 1, 65534 ]], big: false },
					{ faces: [[ 0, 1, 65535 ]], big: true },
					{ faces: [[ 70000, 1, 2 ]], big: true },
					{ faces: [[ 0, 1, 2 ], [ 1, 2, 65534, 3 ]], big: false },
					{ faces: [[ 0, 1, 2 ], [ 1, 2, 3, 65535 ]], big: true },
					{ faces: [[ 0, 1, 2 ], [ 1, 2, 3, 4, 70000 ]], big: false },
					{ faces: [[ 0, 1, 2, 3, 4, 70000 ], [ 4, 3, 2 ]], big: false },
					{ faces: [[ 0, 1, 2 ], [ 65535, 1, 2 ], [ 0, 1, 2 ]], big: true },
					{ faces: [[ 0, 1, 70000 ], [ 0, 1, 2, 3, 4 ]], big: true },
					{ faces: [[ 70000, 1, 2 ], [ 3, 2 ], [ 1 ]], big: true },
					{ faces: [[ 0, 1, 2, 3, 4 ], [ 0, 1, 70000 ], [ 0, 1, 2, 3, 4, 5 ], [ 5, 3, 2, 70000 ]], big: true },
					{ faces: [[ 4294967295, 1, 2 ]], big: true, types: [ 'uint' ] }
				];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const { faces, big, types = [ 'uint', 'int', 'float' ] } of cases ) {

						for ( const itemType of types ) {

							const elements = [
								{ name: 'vertex', properties: XYZ, rows: vertices },
								{ name: 'face', properties: [[ 'list', 'uchar', itemType, 'vertex_indices' ]], rows: faces.map( face => [ face ] ) }
							];

							const geometry = parse( createPLY( format, elements ) );
							const expected = [];

							for ( const face of faces ) {

								if ( face.length === 3 ) expected.push( ...face );
								if ( face.length === 4 ) expected.push( face[ 0 ], face[ 1 ], face[ 2 ], face[ 0 ], face[ 2 ], face[ 3 ] );

							}

							const message = `${ format } ${ itemType } ${ JSON.stringify( faces ) }`;

							assert.strictEqual( geometry.index.constructor, big ? Uint32BufferAttribute : Uint16BufferAttribute, `${ message }: class of the index` );
							assertArray( assert, geometry.index.array, big ? Uint32Array : Uint16Array, ( big ? Uint32Array : Uint16Array ).from( expected ), `${ message }: index` );

						}

					}

				}

			} );

			QUnit.test( 'parse() keeps the indices that are negative or of 16 bits', ( assert ) => {

				// the signed types are signed, and an index below 65535 goes into 16 bits

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const itemType of [ 'char', 'short', 'int' ] ) {

						const elements = [
							{ name: 'vertex', properties: XYZ, rows: vertices },
							{ name: 'face', properties: [[ 'list', 'uchar', itemType, 'vertex_indices' ]], rows: [[[ - 1, 1, 2 ]], [[ 2, - 2, 1 ]]] }
						];

						const geometry = parse( createPLY( format, elements ) );

						assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( [ 65535, 1, 2, 2, 65534, 1 ] ), `${ format } ${ itemType }: index` );

					}

					for ( const itemType of [ 'uchar', 'ushort', 'uint' ] ) {

						const elements = [
							{ name: 'vertex', properties: XYZ, rows: vertices },
							{ name: 'face', properties: [[ 'list', 'uchar', itemType, 'vertex_indices' ]], rows: [[[ 255, 1, 2 ]], [[ 2, 128, 1 ]]] }
						];

						const geometry = parse( createPLY( format, elements ) );

						assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( [ 255, 1, 2, 2, 128, 1 ] ), `${ format } ${ itemType }: index` );

					}

				}

			} );

			QUnit.test( 'parse() reads many faces, of every shape', ( assert ) => {

				// quads make more indices than the triangles that fit the first allocation, polygons that are left out make fewer

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ]];

				const shapes = {
					'only quads': i => [ i % 4, ( i + 1 ) % 4, ( i + 2 ) % 4, ( i + 3 ) % 4 ],
					'only pentagons': i => [ 0, 1, 2, 3, i % 4 ],
					'only triangles': i => [ i % 4, ( i + 1 ) % 4, ( i + 2 ) % 4 ],
					'quads and pentagons': i => i % 3 === 0 ? [ 0, 1, 2, 3, 0 ] : [ i % 4, ( i + 1 ) % 4, ( i + 2 ) % 4, ( i + 3 ) % 4 ],
					'triangles, quads and lines': i => [[ 0, 1, 2 ], [ 3, 2, 1, 0 ], [ 0, 1 ], [ 2 ]][ i % 4 ]
				};

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const name of Object.keys( shapes ) ) {

						for ( const count of [ 1, 2, 7, 100, 1000 ] ) {

							const faces = [];
							const expected = [];

							for ( let i = 0; i < count; i ++ ) {

								const face = shapes[ name ]( i );

								faces.push( face );

								if ( face.length === 3 ) expected.push( ...face );
								if ( face.length === 4 ) expected.push( face[ 0 ], face[ 1 ], face[ 2 ], face[ 0 ], face[ 2 ], face[ 3 ] );

							}

							const elements = [
								{ name: 'vertex', properties: XYZ, rows: vertices },
								{ name: 'face', properties: FACES, rows: faces.map( face => [ face ] ) }
							];

							const geometry = parse( createPLY( format, elements ) );
							const message = `${ format }, ${ count } faces, ${ name }`;

							if ( expected.length === 0 ) {

								assert.strictEqual( geometry.index, null, `${ message }: no index` );

							} else {

								assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( expected ), `${ message }: index` );

							}

						}

					}

				}

			} );

			QUnit.test( 'parse() reads many faces with large indices', ( assert ) => {

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ]];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const quads of [ false, true ] ) {

						const faces = [];
						const expected = [];

						for ( let i = 0; i < 700; i ++ ) {

							const face = quads ? [ i, 70000 + i, 2, 3 ] : [ i, 1, 70000 + i ];

							faces.push( face );

							if ( quads ) expected.push( face[ 0 ], face[ 1 ], face[ 2 ], face[ 0 ], face[ 2 ], face[ 3 ] );
							else expected.push( ...face );

						}

						const elements = [
							{ name: 'vertex', properties: XYZ, rows: vertices },
							{ name: 'face', properties: [[ 'list', 'uchar', 'uint', 'vertex_indices' ]], rows: faces.map( face => [ face ] ) }
						];

						const geometry = parse( createPLY( format, elements ) );
						const message = `${ format }, ${ quads ? 'quads' : 'triangles' }`;

						assert.strictEqual( geometry.index.constructor, Uint32BufferAttribute, `${ message }: class of the index` );
						assertArray( assert, geometry.index.array, Uint32Array, Uint32Array.from( expected ), `${ message }: index` );

					}

				}

			} );

			QUnit.test( 'parse() skips the elements that are not used and reads the elements in any order', ( assert ) => {

				const vertices = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]];
				const faces = [[[ 0, 1, 2 ]]];

				const edge = {
					name: 'edge',
					properties: [[ 'int', 'a' ], [ 'int', 'b' ], [ 'list', 'ushort', 'short', 'list' ], [ 'double', 'w' ]],
					rows: [[ 1, 2, [ 5, 6, 7 ], 0.5 ], [ 3, 4, [], 1.5 ], [ 5, 6, [ - 1 ], 2.5 ]]
				};

				const materials = {
					name: 'material',
					properties: [[ 'uchar', 'red' ], [ 'list', 'uchar', 'float', 'values' ]],
					rows: [[ 255, [ 1, 2 ]], [ 7, [ 3 ]]]
				};

				const empty = { name: 'range_grid', properties: [[ 'list', 'uchar', 'int', 'indices' ]], rows: [] };

				// lists with a negative count are empty

				const negatives = {
					name: 'tristrips',
					properties: [[ 'list', 'char', 'int', 'strip' ], [ 'short', 'id' ]],
					rows: [[ Object.assign( [], { count: - 1 } ), 4 ], [[ 1, 2, 3 ], 5 ], [ Object.assign( [], { count: - 128 } ), 6 ]]
				};

				const orders = [
					[ 'vertex', 'face' ],
					[ 'face', 'vertex' ],
					[ 'edge', 'vertex', 'face' ],
					[ 'vertex', 'edge', 'face', 'material' ],
					[ 'material', 'face', 'edge', 'vertex', 'range_grid' ],
					[ 'range_grid', 'vertex', 'face' ],
					[ 'tristrips', 'vertex', 'tristrips', 'face', 'tristrips' ]
				];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const order of orders ) {

						const all = {
							vertex: { name: 'vertex', properties: XYZ, rows: vertices },
							face: { name: 'face', properties: FACES, rows: faces },
							edge, material: materials, range_grid: empty, tristrips: negatives
						};

						const geometry = parse( createPLY( format, order.map( name => all[ name ] ) ) );
						const message = `${ format }, ${ order.join( ', ' ) }`;

						assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, vertices.flat(), `${ message }: position` );
						assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2 ] ), `${ message }: index` );

					}

				}

			} );

			QUnit.test( 'parse() reads files that have no vertices, no faces or nothing at all', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const noFaces = parse( createPLY( format, [ { name: 'vertex', properties: XYZ, rows: [[ 1, 2, 3 ]] } ] ) );

					assert.strictEqual( noFaces.index, null, `${ format }: no index without faces` );
					assertAttribute( assert, noFaces.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3 ], `${ format }: position` );

					const noFaceRows = parse( createPLY( format, [ { name: 'vertex', properties: XYZ, rows: [[ 1, 2, 3 ]] }, { name: 'face', properties: FACES, rows: [] } ] ) );

					assert.strictEqual( noFaceRows.index, null, `${ format }: no index with zero faces` );

					const noVertices = parse( createPLY( format, [ { name: 'vertex', properties: XYZ, rows: [] }, { name: 'face', properties: FACES, rows: [] } ] ) );

					assert.deepEqual( Object.keys( noVertices.attributes ), [ 'position' ], `${ format }: only the position without vertices` );
					assertAttribute( assert, noVertices.attributes.position, Float32BufferAttribute, Float32Array, 3, [], `${ format }: empty position` );
					assert.strictEqual( noVertices.index, null, `${ format }: no index without vertices` );
					assert.strictEqual( noVertices.boundingSphere.radius, 0, `${ format }: the bounding sphere is empty` );

					const onlyFaces = parse( createPLY( format, [ { name: 'face', properties: FACES, rows: [[[ 0, 1, 2 ]]] } ] ) );

					assertAttribute( assert, onlyFaces.attributes.position, Float32BufferAttribute, Float32Array, 3, [], `${ format }: empty position without a vertex element` );
					assertArray( assert, onlyFaces.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2 ] ), `${ format }: index without a vertex element` );

				}

				const header = 'ply\nformat binary_little_endian 1.0\nelement vertex 0\nproperty float x\nproperty float y\nproperty float z\nend_header\n';
				const geometry = parse( new TextEncoder().encode( header ).buffer );

				assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [], 'a header only' );

			} );

			QUnit.test( 'parse() reads duplicate properties and elements like before', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					// the last of the properties that share a name is the one that is read

					const duplicates = parse( createPLY( format, [ { name: 'vertex', properties: [ ...XYZ, [ 'float', 'x' ]], rows: [[ 1, 2, 3, 4 ], [ 5, 6, 7, 8 ]] } ] ) );

					assertAttribute( assert, duplicates.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 4, 2, 3, 8, 6, 7 ], `${ format }: duplicate properties` );

					// elements of one name make one geometry

					const vertices = parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 1, 2, 3 ], [ 4, 5, 6 ]] },
						{ name: 'vertex', properties: XYZ, rows: [[ 7, 8, 9 ]] },
						{ name: 'face', properties: FACES, rows: [[[ 0, 1, 2 ]]] }
					] ) );

					assertAttribute( assert, vertices.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], `${ format }: two vertex elements` );
					assertArray( assert, vertices.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2 ] ), `${ format }: index of two vertex elements` );

					const faces = parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 1, 2, 3 ], [ 4, 5, 6 ], [ 7, 8, 9 ]] },
						{ name: 'face', properties: FACES, rows: [[[ 0, 1, 2 ]]] },
						{ name: 'face', properties: FACES, rows: [[[ 2, 1, 0 ]], [[ 1, 2, 0, 1 ]]] }
					] ) );

					assertAttribute( assert, faces.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], `${ format }: position of two face elements` );
					assertArray( assert, faces.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 2, 1, 0, 1, 2, 0, 1, 0, 1 ] ), `${ format }: two face elements` );

				}

			} );

			QUnit.test( 'parse() does not read a list that is not named vertex_indices as the indices', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const elements = [
						{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]] },
						{ name: 'face', properties: [[ 'list', 'uchar', 'int', 'something' ]], rows: [[[ 0, 1, 2 ]]] }
					];

					let geometry = null;

					try {

						geometry = parse( createPLY( format, elements ) );

					} catch ( error ) {

						// the generic reader does not accept faces without indices

					}

					assert.ok( geometry === null || geometry.index === null, `${ format }: not the indices` );

				}

			} );

			QUnit.test( 'parse() does not read a property that is no list as the indices, and does not accept unknown types of binary files', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const vertices = { name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]] };

					// the numbers look like the count and the items of a triangle ( a scalar of 0 is no value to the generic reader, which throws then )

					const faces = { name: 'face', properties: [[ 'int', 'vertex_indices' ]], rows: [[ 3 ], [ 1 ], [ 2 ], [ 1 ]] };

					for ( const elements of [[ vertices, faces ], [ faces, vertices ]] ) {

						const geometry = parse( createPLY( format, elements ) );

						assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 0, 0, 0, 1, 0, 0, 1, 1, 0 ], `${ format }: position of faces with scalars` );
						assert.strictEqual( geometry.index, null, `${ format }: a scalar is no list of indices` );

					}

				}

				// the numbers of a type that is not known are numbers in a text, and no data of a binary file

				const unknown = [ 'ply', 'format ascii 1.0', 'element vertex 2', 'property float x', 'property float y', 'property float z', 'property int64 foo', 'end_header', '1 2 3 4', '5 6 7 8' ];

				assertAttribute( assert, parse( new TextEncoder().encode( unknown.join( '\n' ) + '\n' ).buffer ).attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 5, 6, 7 ], 'unknown type of a text' );

				const header = new TextEncoder().encode( unknown.join( '\n' ).replace( 'ascii', 'binary_little_endian' ) + '\n' );
				const file = new Uint8Array( header.length + 64 );

				file.set( header );

				assert.throws( () => parse( file.buffer ), 'unknown type of a binary file' );

			} );

			QUnit.test( 'parse() reads the counts and the items of 8 and 16 bits as unsigned numbers', ( assert ) => {

				// 200 and 40000 items are more than the signed types of the same size can count

				const list = ( length, value ) => new Array( length ).fill( value );

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const [ type, polygon ] of [[ 'uchar', list( 200, 1 ) ], [ 'ushort', list( 40000, 2 ) ]] ) {

						const geometry = parse( createPLY( format, [
							{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ]] },
							{ name: 'face', properties: [[ 'list', type, 'uchar', 'vertex_indices' ]], rows: [[[ 0, 1, 2 ]], [ polygon ], [[ 3, 2, 1, 0 ]], [[ 2, 1, 0 ]]] }
						] ) );

						assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 3, 2, 1, 3, 1, 0, 2, 1, 0 ] ), `${ format }, ${ type } counts: index` );

					}

					// the same for the lists of elements that are not used

					const skipped = parse( createPLY( format, [
						{ name: 'extra', properties: [[ 'list', 'ushort', 'uchar', 'data' ], [ 'list', 'uchar', 'short', 'more' ]], rows: [[ list( 40000, 7 ), list( 200, - 3 ) ], [[ 1 ], [ 2 ]]] },
						{ name: 'vertex', properties: XYZ, rows: [[ 5, 6, 7 ]] }
					] ) );

					assertAttribute( assert, skipped.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 5, 6, 7 ], `${ format }: position after the lists of 8 and 16 bits` );

					// the indices are unsigned too: 65535 and more is a reason for 32 bits, anything below is not

					const faces = [[ 0, 40000, 65534 ], [ 33000, 32768, 32767 ]];
					const unsigned = parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ]] },
						{ name: 'face', properties: [[ 'list', 'ushort', 'ushort', 'vertex_indices' ]], rows: faces.map( face => [ face ] ) }
					] ) );

					assertArray( assert, unsigned.index.array, Uint16Array, Uint16Array.from( faces.flat() ), `${ format }: ushort indices below 65535` );

					faces[ 1 ][ 2 ] = 65535;

					const wide = parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ]] },
						{ name: 'face', properties: [[ 'list', 'ushort', 'ushort', 'vertex_indices' ]], rows: faces.map( face => [ face ] ) }
					] ) );

					assertArray( assert, wide.index.array, Uint32Array, Uint32Array.from( faces.flat() ), `${ format }: ushort indices up to 65535` );

				}

			} );

			QUnit.test( 'parse() reads lists of types that are not known like before', ( assert ) => {

				const create = ( format, list, faces, body ) => {

					const lines = [ 'ply', `format ${ format } 1.0`, 'element vertex 3', 'property float x', 'property float y', 'property float z', `element face ${ faces }`, `property list ${ list } vertex_indices`, 'end_header' ];
					const head = new TextEncoder().encode( lines.join( '\n' ) + '\n' );
					const data = format === 'ascii' ? new TextEncoder().encode( '1 2 3\n4 5 6\n7 8 9\n' + body ) : Uint8Array.from( [ ...new Array( 36 ).fill( 0 ), ...body ] );
					const file = new Uint8Array( head.length + data.length );

					file.set( head );
					file.set( data, head.length );

					return file.buffer;

				};

				// the numbers of a text have no value then, and the indices are 0

				const items = parse( create( 'ascii', 'uchar int64', 2, '3 1 2 0\n3 0 1 2\n' ) );

				assertAttribute( assert, items.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], 'ascii, unknown items: position' );
				assertArray( assert, items.index.array, Uint16Array, Uint16Array.from( [ 0, 0, 0, 0, 0, 0 ] ), 'ascii, unknown items: index' );

				const counts = parse( create( 'ascii', 'int64 uchar', 2, '3 1 2 0\n3 0 1 2\n' ) );

				assert.strictEqual( counts.index, null, 'ascii, unknown counts: no index' );

				// a binary file has no data of them, as soon as there is a list

				for ( const format of BINARY ) {

					assert.throws( () => parse( create( format, 'uchar int64', 1, [ 3, ...new Array( 24 ).fill( 1 ) ] ) ), `${ format }: unknown items` );
					assert.throws( () => parse( create( format, 'int64 uchar', 1, new Array( 16 ).fill( 1 ) ) ), `${ format }: unknown counts` );
					assert.strictEqual( parse( create( format, 'uchar int64', 1, [ 0 ] ) ).index, null, `${ format }: unknown items of an empty list` );

				}

			} );

			QUnit.test( 'parse() reads indices that are floats like before', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					const create = faces => parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]] },
						{ name: 'face', properties: [[ 'list', 'uchar', 'float', 'vertex_indices' ]], rows: faces.map( face => [ face ] ) }
					] ) );

					// the arrays of 16 and 32 bits make integers of the numbers, and a negative number is no reason for 32 bits

					assertArray( assert, create( [[ 0, 1, 2 ], [ - 1, 0.5, 2.7 ]] ).index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 65535, 0, 2 ] ), `${ format }: floats` );
					assertArray( assert, create( [[ 0, 1, 2 ], [ - 1, 0.5, 2.7 ], [ 65534.9, 65535.5, 3 ]] ).index.array, Uint32Array, Uint32Array.from( [ 0, 1, 2, 4294967295, 0, 2, 65534, 65535, 3 ] ), `${ format }: floats up to 65535.5` );

				}

			} );

			QUnit.test( 'parse() reads lists with counts that are floats like before', ( assert ) => {

				// the number of the indices of a face is the count that is a float

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const count of [ 3, 2.5, 3.5 ] ) {

						const elements = [
							{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ], [ 0, 1, 0 ]] },
							{ name: 'face', properties: [[ 'list', 'float', 'int', 'vertex_indices' ]], rows: [[ Object.assign( [ 0, 1, 2, 3 ], { count } ) ]] }
						];

						const geometry = parse( createPLY( format, elements ) );

						// 2.5 and 3.5 are three and four items, as the generic reader counts up to the count

						const expected = count === 3.5 ? [ 0, 1, 2, 0, 2, 3 ] : [ 0, 1, 2 ];

						assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( expected ), `${ format }, count ${ count }: index` );

					}

				}

			} );

			QUnit.test( 'parse() does not reserve the memory of the counts that a file does not have the data for', ( assert ) => {

				const vertices = [ 'ply', 'format ascii 1.0', 'element vertex 2000000000', 'property float x', 'property float y', 'property float z', 'end_header', '1 2 3', '4 5 6' ];
				const geometry = parse( new TextEncoder().encode( vertices.join( '\n' ) + '\n' ).buffer );

				assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6 ], 'vertices of a text' );

				const faces = [ 'ply', 'format ascii 1.0', 'element vertex 3', 'property float x', 'property float y', 'property float z', 'element face 2000000000', 'property list uchar int vertex_indices', 'end_header', '0 0 0', '1 0 0', '1 1 0', '3 0 1 2' ];
				const mesh = parse( new TextEncoder().encode( faces.join( '\n' ) + '\n' ).buffer );

				assertArray( assert, mesh.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2 ] ), 'faces of a text' );

				for ( const format of BINARY ) {

					const buffer = createPLY( format, [ { name: 'vertex', properties: XYZ, rows: [[ 1, 2, 3 ], [ 4, 5, 6 ]] } ] );
					const text = new TextDecoder().decode( buffer ).replace( 'element vertex 2', 'element vertex 2000000000' );

					assert.throws( () => parse( new TextEncoder().encode( text ).buffer ), RangeError, `${ format }: vertices of a binary file` );

				}

			} );

			QUnit.test( 'parse() reads attributes of mixed types, faces with more properties and other layouts', ( assert ) => {

				const faces = [[[ 0, 1, 2 ]], [[ 0, 2, 1, 0 ]]];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					// positions that are not of one type: the type of the first one is the type of the attribute

					const mixed = parse( createPLY( format, [ { name: 'vertex', properties: [[ 'float', 'x' ], [ 'double', 'y' ], [ 'float', 'z' ]], rows: [[ 1, 2, 3 ], [ 4, 5, 6 ]] } ] ) );

					assertAttribute( assert, mixed.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6 ], `${ format }: mixed position` );

					// faces with a flag

					const flagged = parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]] },
						{ name: 'face', properties: [[ 'uchar', 'flags' ], ...FACES, [ 'short', 'material_index' ]], rows: [[ 9, [ 0, 1, 2 ], 4 ], [ 8, [ 0, 2, 1, 0 ], 5 ]] }
					] ) );

					assertArray( assert, flagged.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 0, 2, 1, 0, 1, 0 ] ), `${ format }: index of flagged faces` );

					// a property after the list

					const labeled = parse( createPLY( format, [
						{ name: 'vertex', properties: XYZ, rows: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 1, 1, 0 ]] },
						{ name: 'face', properties: [ ...FACES, [ 'short', 'material_index' ]], rows: [[[ 0, 1, 2 ], 4 ], [[ 2, 1, 0 ], 5 ]] }
					] ) );

					assertArray( assert, labeled.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 2, 1, 0 ] ), `${ format }: index of faces with a property after the list` );

					// a list among the properties of the vertices

					const listed = parse( createPLY( format, [
						{ name: 'vertex', properties: [ ...XYZ, [ 'list', 'uchar', 'float', 'texcoord' ]], rows: [[ 1, 2, 3, [ 0.5, 0.25 ]], [ 4, 5, 6, [ 0.5, 0.25 ]]] },
						{ name: 'face', properties: FACES, rows: faces }
					] ) );

					assertAttribute( assert, listed.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6 ], `${ format }: position with a list` );
					assertArray( assert, listed.index.array, Uint16Array, Uint16Array.from( [ 0, 1, 2, 0, 2, 1, 0, 1, 0 ] ), `${ format }: index with a list among the vertex properties` );

				}

			} );

			QUnit.test( 'parse() converts the colors from sRGB to the working color space', ( assert ) => {

				// more than 256 colors, and fewer

				for ( const count of [ 3, 300 ] ) {

					const rows = [];
					const bytes = [];

					for ( let i = 0; i < count; i ++ ) {

						const color = [ ( i * 7 ) % 256, 255 - ( i % 256 ), ( i * 13 + 5 ) % 256 ];

						rows.push( [ i, 0, 0, ...color ] );
						bytes.push( ...color );

					}

					const properties = [ ...XYZ, [ 'uchar', 'red' ], [ 'uint8', 'green' ], [ 'uchar', 'blue' ]];

					for ( const format of [ ...BINARY, 'ascii' ] ) {

						const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );

						assertAttribute( assert, geometry.attributes.color, Uint8BufferAttribute, Uint8Array, 3, toLinearBytes( bytes ), `${ format }, ${ count } colors`, true );

					}

					// no conversion without the color management

					ColorManagement.enabled = false;

					try {

						for ( const format of [ ...BINARY, 'ascii' ] ) {

							const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );

							assertAttribute( assert, geometry.attributes.color, Uint8BufferAttribute, Uint8Array, 3, bytes, `${ format }, ${ count } colors without color management`, true );

						}

					} finally {

						ColorManagement.enabled = true;

					}

					// another working color space

					const workingColorSpace = ColorManagement.workingColorSpace;

					ColorManagement.define( { [ LinearDisplayP3ColorSpace ]: LinearDisplayP3ColorSpaceImpl } );
					ColorManagement.workingColorSpace = LinearDisplayP3ColorSpace;

					try {

						const color = new Color();
						const expected = [];

						for ( let i = 0; i < bytes.length; i += 3 ) {

							color.setRGB( bytes[ i ] / 255, bytes[ i + 1 ] / 255, bytes[ i + 2 ] / 255, SRGBColorSpace );
							expected.push( Math.round( color.r * 255 ), Math.round( color.g * 255 ), Math.round( color.b * 255 ) );

						}

						for ( const format of [ ...BINARY, 'ascii' ] ) {

							const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );

							assertAttribute( assert, geometry.attributes.color, Uint8BufferAttribute, Uint8Array, 3, expected, `${ format }, ${ count } colors in display-p3-linear`, true );

						}

					} finally {

						ColorManagement.workingColorSpace = workingColorSpace;

					}

				}

			} );

			QUnit.test( 'parse() reads colors of other types', ( assert ) => {

				const values = [ 0, 1, 0.5, 0.25, 0.75, 1, 0.125, 0.0125, 0.5 ];

				// floats are converted, but not scaled or rounded, and are not normalized

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const type of [ 'float', 'float32', 'double', 'float64' ] ) {

						const rows = [ values.slice( 0, 3 ), values.slice( 3, 6 ), values.slice( 6, 9 ) ];
						const geometry = parse( createPLY( format, [ { name: 'vertex', properties: [[ type, 'red' ], [ type, 'green' ], [ type, 'blue' ]], rows } ] ) );

						const isDouble = type === 'double' || type === 'float64';
						const expected = values.map( srgbToLinear );
						const message = `${ format } ${ type }`;

						assert.strictEqual( geometry.attributes.color.normalized, false, `${ message }: not normalized` );
						assert.strictEqual( geometry.attributes.color.array.constructor, isDouble ? Float64Array : Float32Array, `${ message }: array` );

						for ( let i = 0; i < 9; i ++ ) {

							assert.ok( Math.abs( geometry.attributes.color.array[ i ] - expected[ i ] ) < 1e-6, `${ message }: [ ${ i } ] ${ geometry.attributes.color.array[ i ] } ~= ${ expected[ i ] }` );

						}

					}

				}

				// 16 bits are scaled by 65535, the others by 255, and the colors are rounded

				const cases = [
					{ type: 'ushort', max: 65535, attribute: Uint16BufferAttribute, array: Uint16Array, values: [ 0, 65535, 1000, 40000, 7, 65534, 30000, 12345, 55555 ] },
					{ type: 'uint16', max: 65535, attribute: Uint16BufferAttribute, array: Uint16Array, values: [ 0, 65535, 1000, 40000, 7, 65534, 30000, 12345, 55555 ] },
					{ type: 'short', max: 255, attribute: Int16BufferAttribute, array: Int16Array, values: [ 0, 255, 100, 40, 7, 254, 30, 123, 55 ] },
					{ type: 'int', max: 255, attribute: Int32BufferAttribute, array: Int32Array, values: [ 0, 255, 100, 40, 7, 254, 30, 123, 55 ] },
					{ type: 'char', max: 255, attribute: Int8BufferAttribute, array: Int8Array, values: [ 0, 127, 100, 40, 7, 126, 30, 123, 55 ] },
					{ type: 'uint', max: 255, attribute: Uint32BufferAttribute, array: Uint32Array, values: [ 0, 255, 100, 40, 7, 254, 30, 123, 55 ] }
				];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const { type, max, attribute, array, values } of cases ) {

						const rows = [ values.slice( 0, 3 ), values.slice( 3, 6 ), values.slice( 6, 9 ) ];
						const geometry = parse( createPLY( format, [ { name: 'vertex', properties: [[ type, 'red' ], [ type, 'green' ], [ type, 'blue' ]], rows } ] ) );

						const expected = values.map( v => Math.round( srgbToLinear( v / max ) * max ) );

						assertAttribute( assert, geometry.attributes.color, attribute, array, 3, expected, `${ format } ${ type }`, true );

					}

				}

			} );

			QUnit.test( 'parse() reads any number of vertices, up to the end of the data', ( assert ) => {

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const count of [ 1, 2, 1023, 1024, 1025, 2047, 2048, 2049, 2500 ] ) {

						const rows = [];
						const positions = [];
						const normals = [];

						for ( let i = 0; i < count; i ++ ) {

							rows.push( [ i, 0 - i, i * 0.5, 0.5, - 0.25, i / 8 ] );
							positions.push( i, 0 - i, i * 0.5 );
							normals.push( 0.5, - 0.25, i / 8 );

						}

						const properties = [ ...XYZ, [ 'float', 'nx' ], [ 'float', 'ny' ], [ 'float', 'nz' ]];
						const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );

						assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, positions, `${ format }, ${ count } vertices: position` );
						assertAttribute( assert, geometry.attributes.normal, Float32BufferAttribute, Float32Array, 3, normals, `${ format }, ${ count } vertices: normal` );

					}

				}

			} );

			QUnit.test( 'parse() reads many colors of other types', ( assert ) => {

				// 300 colors are more than the table of an 8 bit color can describe for any other type

				const cases = [
					{ type: 'ushort', max: 65535, attribute: Uint16BufferAttribute, array: Uint16Array, value: i => ( i * 211 ) % 65536 },
					{ type: 'short', max: 255, attribute: Int16BufferAttribute, array: Int16Array, value: i => ( i * 7 ) % 256 },
					{ type: 'int', max: 255, attribute: Int32BufferAttribute, array: Int32Array, value: i => ( i * 11 ) % 256 },
					{ type: 'uint', max: 255, attribute: Uint32BufferAttribute, array: Uint32Array, value: i => ( i * 13 ) % 256 },
					{ type: 'char', max: 255, attribute: Int8BufferAttribute, array: Int8Array, value: i => ( i * 5 ) % 128 }
				];

				for ( const format of [ ...BINARY, 'ascii' ] ) {

					for ( const { type, max, attribute, array, value } of cases ) {

						const rows = [];
						const values = [];

						for ( let i = 0; i < 300; i ++ ) {

							const color = [ value( i ), value( i + 1 ), value( i + 2 ) ];

							rows.push( [ i, 0, 0, ...color ] );
							values.push( ...color );

						}

						const properties = [ ...XYZ, [ type, 'red' ], [ type, 'green' ], [ type, 'blue' ]];
						const geometry = parse( createPLY( format, [ { name: 'vertex', properties, rows } ] ) );

						assertAttribute( assert, geometry.attributes.color, attribute, array, 3, values.map( v => Math.round( srgbToLinear( v / max ) * max ) ), `${ format } ${ type }`, true );

					}

					// floats

					const rows = [];
					const values = [];

					for ( let i = 0; i < 300; i ++ ) {

						const color = [ ( i % 10 ) / 10, ( i % 7 ) / 7, ( i % 3 ) / 3 ];

						rows.push( [ i, 0, 0, ...color ] );
						values.push( ...color );

					}

					const geometry = parse( createPLY( format, [ { name: 'vertex', properties: [ ...XYZ, [ 'float', 'red' ], [ 'float', 'green' ], [ 'float', 'blue' ]], rows } ] ) );

					assert.strictEqual( geometry.attributes.color.normalized, false, `${ format } float: not normalized` );
					// the colors of a text are converted as they are, and stored as floats then, those of a binary file are floats already

					const source = format === 'ascii' ? v => v : Math.fround;

					assertArray( assert, geometry.attributes.color.array, Float32Array, Float32Array.from( values.map( v => srgbToLinear( source( v ) ) ) ), `${ format } float` );

				}

			} );

			QUnit.test( 'parse() reads the same geometry of a binary and an ASCII file', ( assert ) => {

				for ( const n of [ 1, 3, 16, 40 ] ) {

					const grid = createGrid( n );
					const little = parse( createPLY( 'binary_little_endian', grid.elements ) );
					const big = parse( createPLY( 'binary_big_endian', grid.elements ) );
					const ascii = parse( createPLY( 'ascii', grid.elements ) );
					const tabbed = parse( createPLY( 'ascii', grid.elements, '\t' ) );

					assertSameGeometry( assert, big, little, `${ n }: big endian` );
					assertSameGeometry( assert, ascii, little, `${ n }: ASCII` );
					assertSameGeometry( assert, tabbed, little, `${ n }: ASCII with tabs` );

					assertArray( assert, little.attributes.position.array, Float32Array, Float32Array.from( grid.positions ), `${ n }: positions` );
					assertArray( assert, little.index.array, Uint16Array, Uint16Array.from( grid.indices ), `${ n }: indices` );

				}

			} );

			QUnit.test( 'parse() reads the numbers of ASCII files like parseFloat and parseInt', ( assert ) => {

				let seed = 20260101;

				const random = () => {

					seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
					return seed / 4294967296;

				};

				const pick = ( array ) => array[ Math.floor( random() * array.length ) ];

				const digits = ( n ) => {

					let digits = '';
					for ( let i = 0; i < n; i ++ ) digits += Math.floor( random() * 10 );
					return digits;

				};

				// the forms of numbers that a text can have

				const fixed = [
					'0', '-0', '+0', '1', '-1', '+1', '.5', '-.5', '+.5', '5.', '-5.', '0.5', '00.5', '1e3', '1E3', '1e+3', '1e-3', '1.5e3', '.5e1', '5.e1', '1e', '1e+', '1e-', 'e5',
					'.', '-', '+', '--1', '1-', '1.2.3', '1,5', 'abc', 'nan', 'NaN', 'inf', 'Infinity', '-Infinity', '+Infinity', '1e999', '-1e999', '1e-999', '-1e-999', '5e-324', '1.7976931348623157e308',
					'0x10', '0x', '1x', '12abc', '1.5abc', '9007199254740993', '9007199254740992', '123456789012345', '1234567890123456', '12345678901234567890', '0.1', '0.2', '0.3', '0.30000000000000004',
					'1e22', '1e23', '1e-22', '1e-23', '123456789012345e22', '123456789012345e-22', '1e0', '0e0', '0e5', '000', '0.000000000000000000000001', '4.35', '1.005', '2.675'
				];

				const tokens = [ ...fixed ];

				for ( let i = 0; i < 3000; i ++ ) {

					const sign = pick( [ '', '', '-', '+' ] );
					const whole = digits( Math.floor( random() * 21 ) );
					const fraction = random() < 0.7 ? '.' + digits( Math.floor( random() * 21 ) ) : '';
					const exponent = random() < 0.3 ? pick( [ 'e', 'E' ] ) + pick( [ '', '', '-', '+' ] ) + digits( Math.floor( random() * 4 ) ) : '';

					// a number has a character at least

					if ( sign + whole + fraction + exponent !== '' ) tokens.push( sign + whole + fraction + exponent );

				}

				while ( tokens.length % 3 !== 0 ) tokens.push( '1' );

				const rows = [];

				for ( let i = 0; i < tokens.length; i += 3 ) rows.push( tokens.slice( i, i + 3 ) );

				// the numbers of doubles are the numbers of parseFloat(), and the numbers of integers are those of parseInt()

				const doubles = parse( createPLY( 'ascii', [ { name: 'vertex', properties: [[ 'double', 'x' ], [ 'double', 'y' ], [ 'double', 'z' ]], rows } ] ) );

				assertArray( assert, doubles.attributes.position.array, Float64Array, Float64Array.from( tokens, token => parseFloat( token ) ), 'doubles' );

				const floats = parse( createPLY( 'ascii', [ { name: 'vertex', properties: XYZ, rows } ] ) );

				assertArray( assert, floats.attributes.position.array, Float32Array, Float32Array.from( tokens, token => parseFloat( token ) ), 'floats' );

				const ints = parse( createPLY( 'ascii', [ { name: 'vertex', properties: [[ 'int', 'x' ], [ 'int', 'y' ], [ 'int', 'z' ]], rows } ] ) );

				assertArray( assert, ints.attributes.position.array, Int32Array, Int32Array.from( tokens, token => parseInt( token ) ), 'ints' );

				for ( const [ type, ArrayClass ] of [[ 'uint', Uint32Array ], [ 'short', Int16Array ], [ 'ushort', Uint16Array ], [ 'char', Int8Array ], [ 'uchar', Uint8Array ]] ) {

					const geometry = parse( createPLY( 'ascii', [ { name: 'vertex', properties: [[ type, 'x' ], [ type, 'y' ], [ type, 'z' ]], rows } ] ) );

					assertArray( assert, geometry.attributes.position.array, ArrayClass, ArrayClass.from( tokens, token => parseInt( token ) ), type );

				}

			} );

			QUnit.test( 'parse() reads the numbers of integer lists in ASCII files like parseInt', ( assert ) => {

				const cases = [
					{ face: [ '0', '1', '2' ], index: [ 0, 1, 2 ] },
					{ face: [ '+0', '+1', '+2' ], index: [ 0, 1, 2 ] },
					{ face: [ '0.9', '1.5', '2.1' ], index: [ 0, 1, 2 ] },
					{ face: [ '1.', '2.', '0.' ], index: [ 1, 2, 0 ] },
					{ face: [ '0x1', '1', '2' ], index: [ 1, 1, 2 ] },
					{ face: [ '0x10', '1', '2' ], index: [ 16, 1, 2 ] },
					{ face: [ '007', '01', '002' ], index: [ 7, 1, 2 ] },
					{ face: [ '1e1', '2', '3' ], index: [ 1, 2, 3 ] },
					{ face: [ 'abc', '1', '2' ], index: [ 0, 1, 2 ] },
					{ face: [ '1abc', '2x', '3-' ], index: [ 1, 2, 3 ] },
					{ face: [ '-1', '1', '2' ], index: [ 65535, 1, 2 ] },
					{ face: [ '65534', '1', '2' ], index: [ 65534, 1, 2 ], big: false },
					{ face: [ '65535', '1', '2' ], index: [ 65535, 1, 2 ], big: true },
					{ face: [ '65535.9', '1', '2' ], index: [ 65535, 1, 2 ], big: true },
					{ face: [ '1e5', '1', '2' ], index: [ 1, 1, 2 ] },
					{ face: [ '4294967296', '1', '2' ], index: [ 0, 1, 2 ], big: true },
					{ face: [ '123456789012345678', '1', '2' ], index: [ Uint32Array.of( parseInt( '123456789012345678' ) )[ 0 ], 1, 2 ], big: true }
				];

				for ( const { face, index, big = false } of cases ) {

					const header = [ 'ply', 'format ascii 1.0', 'element vertex 3', 'property float x', 'property float y', 'property float z', 'element face 1', 'property list uchar int vertex_indices', 'end_header' ];
					const text = header.join( '\n' ) + '\n0 0 0\n1 0 0\n1 1 0\n3 ' + face.join( ' ' ) + '\n';
					const geometry = parse( new TextEncoder().encode( text ).buffer );
					const message = JSON.stringify( face );

					assert.strictEqual( geometry.index.constructor, big ? Uint32BufferAttribute : Uint16BufferAttribute, `${ message }: class of the index` );
					assertArray( assert, geometry.index.array, big ? Uint32Array : Uint16Array, ( big ? Uint32Array : Uint16Array ).from( index ), `${ message }: index` );

				}

			} );

			QUnit.test( 'parse() reads ASCII files with any spaces and lines', ( assert ) => {

				const expected = [ 1, 2, 3, 4, 5, 6 ];
				const header = 'ply\nformat ascii 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nend_header';

				const bodies = [
					'\n1 2 3\n4 5 6\n',
					'\n1 2 3\n4 5 6',
					'\r\n1 2 3\r\n4 5 6\r\n',
					'\n\n\n  1 2 3  \n\n  4 5 6  \n\n\n',
					'\n 1\t2\t3\n4\t5\t6 ',
					'\n1\n2\n3\n4\n5\n6\n',
					'\n1 2 3 4 5 6',
					'\n1  \t 2 \v 3 \f 4 \r 5 \r\n\r\n 6 \n',
					'\n\u00a01\u00a02 3 4 5 6',
					'\n1 2 3\u00a04 5 6\n',
					'\n1 2\u20283 4 5\u30006\n',
					'\n1 2 3 4 5 6 \u00e9\n',
					'\n1 2 3 4 5 6 and some text of the file\n',
					'\n1\u00a02 3 4 5 6 7 8 9',
					'\n1 2 3\u00a04 5 6 7 8 9',
					'\n1 2\u20283 4 5\u30006 7 8 9',
					'\n1\u00a0\u00a02 3 4 5 6\ufeff7 8 9'
				];

				for ( const body of bodies ) {

					const geometry = parse( new TextEncoder().encode( header + body ).buffer );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, expected, JSON.stringify( body ) );

				}

				// the numbers of other elements are skipped, with spaces of Unicode among them

				const skipped = [ 'ply', 'format ascii 1.0', 'element other 2', 'property int a', 'property int b', 'element vertex 2', 'property float x', 'property float y', 'property float z', 'end_header' ].join( '\n' ) + '\n';
				const other = parse( new TextEncoder().encode( skipped + '7\u00a08 9 10\n1 2 3\n4 5 6\n99 99 99\n' ).buffer );

				assertAttribute( assert, other.attributes.position, Float32BufferAttribute, Float32Array, 3, expected, 'skipped numbers with a space of Unicode' );

				// a comment that has end_header in a word does not end the header, and no body starts in it

				const comment = [ 'ply', 'format ascii 1.0', 'comment end_header2 and end_headers are no end', 'element vertex 2', 'property float x', 'property float y', 'property float z', 'end_header' ].join( '\n' ) + '\n';
				const commented = parse( new TextEncoder().encode( comment + '1 2 3\n4 5 6\n' ).buffer );

				assertAttribute( assert, commented.attributes.position, Float32BufferAttribute, Float32Array, 3, expected, 'a comment with end_header in a word' );

				// the header ends with the first line break after end_header, whatever the line endings are

				const geometry = parse( new TextEncoder().encode( header.replace( /\n/g, '\r\n' ) + '\r\n1 2 3\r\n4 5 6\r\n' ).buffer );

				assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, expected, 'a header with CRLF' );

			} );

			QUnit.test( 'parse() reads ASCII files that end before their elements do like before', ( assert ) => {

				const header = [ 'ply', 'format ascii 1.0', 'element vertex 3', 'property float x', 'property float y', 'property float z', 'element face 2', 'property list uchar int vertex_indices', 'end_header' ].join( '\n' ) + '\n';

				const cases = [
					{ body: '1 2 3\n4 5 6\n', position: [ 1, 2, 3, 4, 5, 6 ], index: null },
					{ body: '1 2 3\n4 5 6\n7 8', position: [ 1, 2, 3, 4, 5, 6 ], index: null },
					{ body: '1 2 3\n4 5 6\n7 8 9\n3 0 1 2\n', position: [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], index: [ 0, 1, 2 ] },
					{ body: '1 2 3\n4 5 6\n7 8 9\n3 0 1 2\n3 0 1', position: [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], index: [ 0, 1, 2 ] },
					{ body: '1 2 3\n4 5 6\n7 8 9\n3 0 1 2\n4 0 1 2 0\n', position: [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], index: [ 0, 1, 2, 0, 1, 2, 0, 2, 0 ] },
					{ body: '1 2 3\n4 5 6\n7 8 9\n3 0 1 2\n3 0 1 2 3 4 5\n', position: [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], index: [ 0, 1, 2, 0, 1, 2 ] }
				];

				for ( const { body, position, index } of cases ) {

					const geometry = parse( new TextEncoder().encode( header + body ).buffer );
					const message = JSON.stringify( body );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, position, `${ message }: position` );

					if ( index === null ) assert.strictEqual( geometry.index, null, `${ message }: no index` );
					else assertArray( assert, geometry.index.array, Uint16Array, Uint16Array.from( index ), `${ message }: index` );

				}

				// the same without faces

				const vertexHeader = [ 'ply', 'format ascii 1.0', 'element vertex 3', 'property float x', 'property float y', 'property float z', 'end_header' ].join( '\n' ) + '\n';

				for ( const body of [ '1 2 3\n4 5 6\n', '1 2 3\n4 5 6\n7 8', '1 2 3\n4 5 6\n7', '1 2 3\n' ] ) {

					const geometry = parse( new TextEncoder().encode( vertexHeader + body ).buffer );
					const expected = [ 1, 2, 3, 4, 5, 6 ].slice( 0, body.startsWith( '1 2 3\n4' ) ? 6 : 3 );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, expected, `vertices only ${ JSON.stringify( body ) }` );

				}

				// the properties that are not used belong to the rows

				const unused = [ 'ply', 'format ascii 1.0', 'element vertex 3', 'property float x', 'property float y', 'property float z', 'property float intensity', 'end_header' ].join( '\n' ) + '\n';

				for ( const { body, count } of [
					{ body: '1 2 3 9\n4 5 6 9\n7 8 9 9\n', count: 3 },
					{ body: '1 2 3 9\n4 5 6 9\n7 8 9\n', count: 2 },
					{ body: '1 2 3 9\n4 5 6 9\n7 8 9', count: 2 }
				] ) {

					const geometry = parse( new TextEncoder().encode( unused + body ).buffer );

					assertAttribute( assert, geometry.attributes.position, Float32BufferAttribute, Float32Array, 3, [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ].slice( 0, 3 * count ), `unused property ${ JSON.stringify( body ) }` );

				}

				// no data of the vertices at all

				const none = parse( new TextEncoder().encode( header ).buffer );

				assertAttribute( assert, none.attributes.position, Float32BufferAttribute, Float32Array, 3, [], 'no body' );

			} );

			QUnit.test( 'parse() reads colors of ASCII files that are no bytes like before', ( assert ) => {

				const header = ( count ) => [ 'ply', 'format ascii 1.0', `element vertex ${ count }`, 'property float x', 'property float y', 'property float z', 'property uchar red', 'property uchar green', 'property uchar blue', 'end_header' ].join( '\n' ) + '\n';

				// the colors of the generic reader are the numbers of parseInt(), converted from sRGB to the working color space,
				// rounded, and cut to a byte

				const convert = ( values ) => Uint8Array.from( values.map( c => Math.round( srgbToLinear( c / 255 ) * 255 ) ) );

				const cases = [
					{ tokens: [ '255', '0', '128' ], values: [ 255, 0, 128 ] },
					{ tokens: [ '300', '0', '128' ], values: [ 300, 0, 128 ] },
					{ tokens: [ '-1', '0', '128' ], values: [ - 1, 0, 128 ] },
					{ tokens: [ '12.5', '0', '128' ], values: [ 12, 0, 128 ] },
					{ tokens: [ 'abc', '0', '128' ], values: [ NaN, 0, 128 ] },
					{ tokens: [ '0x10', '0', '128' ], values: [ 16, 0, 128 ] },
					{ tokens: [ '1e2', '0', '128' ], values: [ 1, 0, 128 ] },
					{ tokens: [ '+7', '0', '128' ], values: [ 7, 0, 128 ] },
					{ tokens: [ '99999999999', '0', '128' ], values: [ 99999999999, 0, 128 ] },
					{ tokens: [ '2', '256', '3' ], values: [ 2, 256, 3 ] }
				];

				for ( const { tokens, values } of cases ) {

					// few colors, and many of them with the odd one somewhere

					for ( const count of [ 3, 300 ] ) {

						const rows = [];
						const expected = [];

						for ( let i = 0; i < count; i ++ ) {

							const color = i === Math.floor( count / 2 ) ? tokens : [ String( i % 256 ), String( ( i * 3 ) % 256 ), String( 255 - ( i % 256 ) ) ];

							rows.push( [ i, 0, 0, ...color ] );
							expected.push( ...( i === Math.floor( count / 2 ) ? values : color.map( Number ) ) );

						}

						const body = rows.map( row => row.join( ' ' ) ).join( '\n' ) + '\n';
						const geometry = parse( new TextEncoder().encode( header( count ) + body ).buffer );

						assertAttribute( assert, geometry.attributes.color, Uint8BufferAttribute, Uint8Array, 3, convert( expected ), `${ count } colors, ${ JSON.stringify( tokens ) }`, true );

					}

				}

			} );

			QUnit.test( 'parse() throws when a binary file is too short', ( assert ) => {

				const grid = createGrid( 4 );

				for ( const format of BINARY ) {

					const buffer = createPLY( format, grid.elements );

					// the data of the vertices ends early, the data of the faces ends early, or the file has no data

					const headerLength = new TextDecoder().decode( new Uint8Array( buffer ) ).indexOf( 'end_header\n' ) + 'end_header\n'.length;
					const vertexBytes = 25 * 35;

					for ( const length of [ headerLength + 7, headerLength + vertexBytes - 1, headerLength + vertexBytes + 1, headerLength + vertexBytes + 2, buffer.byteLength - 1 ] ) {

						assert.throws( () => parse( buffer.slice( 0, length ) ), RangeError, `${ format }: ${ length } of ${ buffer.byteLength } bytes` );

					}

					assert.throws( () => parse( buffer.slice( 0, headerLength ) ), RangeError, `${ format }: no data` );

					// the elements that are not used have to be there as well

					const edge = { name: 'edge', properties: [[ 'int', 'a' ], [ 'list', 'uchar', 'short', 'b' ]], rows: [[ 1, [ 2, 3 ]], [ 4, [ 5 ]]] };
					const elements = [ ...grid.elements, edge ];
					const complete = createPLY( format, elements );

					assert.ok( parse( complete ).index !== null, `${ format }: the complete file` );

					for ( let cut = 1; cut <= 9; cut ++ ) {

						assert.throws( () => parse( complete.slice( 0, complete.byteLength - cut ) ), RangeError, `${ format }: ${ cut } bytes are missing in the last element` );

					}

				}

			} );

			QUnit.test( 'parse() reads the same of a string and of an ArrayBuffer', ( assert ) => {

				const grid = createGrid( 5 );
				const buffer = createPLY( 'ascii', grid.elements );
				const text = new TextDecoder().decode( buffer );

				assertSameGeometry( assert, parse( text ), parse( buffer ), 'string' );

			} );

		} );

	} );

} );
