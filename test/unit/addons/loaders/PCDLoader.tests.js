import { Color, ColorManagement, Float32BufferAttribute, Int32BufferAttribute, LinearSRGBColorSpace, SRGBColorSpace } from 'three';
import { PCDLoader } from '../../../../examples/jsm/loaders/PCDLoader.js';
import { DisplayP3ColorSpace, DisplayP3ColorSpaceImpl, LinearDisplayP3ColorSpace, LinearDisplayP3ColorSpaceImpl } from '../../../../examples/jsm/math/ColorSpaces.js';
import { CONSOLE_LEVEL } from '../../utils/console-wrapper.js';

// The files are made from points, the expected values are calculated from the points one at a time, without the loader.

function createRandom( seed ) {

	let a = seed;

	return function () {

		a = a + 0x6D2B79F5 | 0;
		let t = Math.imul( a ^ a >>> 15, 1 | a );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const encoder = new TextEncoder();

function field( name, type = 'F', size = 4, count = 1 ) {

	return { name, type, size, count };

}

// the text of a number, with the sign of the zero

function format( value ) {

	return Object.is( value, - 0 ) ? '-0' : String( value );

}

const XYZ = [ field( 'x' ), field( 'y' ), field( 'z' ) ];

const ALL = [
	field( 'x' ), field( 'y' ), field( 'z' ), field( 'rgb' ),
	field( 'normal_x' ), field( 'normal_y' ), field( 'normal_z' ), field( 'curvature' ),
	field( 'intensity' ), field( 'label', 'U' )
];

function createHeader( fields, points, data ) {

	return [
		'# .PCD v0.7 - Point Cloud Data file format',
		'VERSION 0.7',
		'FIELDS ' + fields.map( ( f ) => f.name ).join( ' ' ),
		'SIZE ' + fields.map( ( f ) => f.size ).join( ' ' ),
		'TYPE ' + fields.map( ( f ) => f.type ).join( ' ' ),
		'COUNT ' + fields.map( ( f ) => f.count ).join( ' ' ),
		'WIDTH ' + points,
		'HEIGHT 1',
		'VIEWPOINT 0 0 0 1 0 0 0',
		'POINTS ' + points,
		'DATA ' + data,
		''
	].join( '\n' );

}

// the points: the numbers of the fields, the first ones are special values

function createPoints( count, seed = 1 ) {

	const random = createRandom( seed );
	const special = [ 0, - 0, 1, - 1, 1e-45, 3.4028235e38, 123456.789, Infinity, - Infinity, NaN ];
	const points = [];

	for ( let i = 0; i < count; i ++ ) {

		const value = () => i < special.length ? special[ ( i + points.length ) % special.length ] : ( random() - 0.5 ) * Math.pow( 10, random() * 8 - 4 );

		points.push( {
			x: value(), y: value(), z: value(),
			rgb: Math.floor( random() * 0x1000000 ),
			normal_x: random() * 2 - 1, normal_y: random() * 2 - 1, normal_z: random() * 2 - 1,
			curvature: random(),
			intensity: random() * 255,
			label: Math.floor( random() * 1000 )
		} );

	}

	return points;

}

function write( view, at, f, value, littleEndian ) {

	if ( f.name === 'rgb' ) {

		// the bytes are blue, green, red

		view.setUint8( at, value & 255 );
		view.setUint8( at + 1, ( value >> 8 ) & 255 );
		view.setUint8( at + 2, ( value >> 16 ) & 255 );

	} else if ( f.type === 'F' ) {

		if ( f.size === 8 ) view.setFloat64( at, value, littleEndian ); else view.setFloat32( at, value, littleEndian );

	} else if ( f.type === 'I' ) {

		if ( f.size === 1 ) view.setInt8( at, value ); else if ( f.size === 2 ) view.setInt16( at, value, littleEndian ); else view.setInt32( at, value, littleEndian );

	} else {

		if ( f.size === 1 ) view.setUint8( at, value ); else if ( f.size === 2 ) view.setUint16( at, value, littleEndian ); else view.setUint32( at, value, littleEndian );

	}

}

function concat( a, b ) {

	const out = new Uint8Array( a.length + b.length );
	out.set( a );
	out.set( b, a.length );

	return out;

}

// a file with the data binary: the fields of a point are one after the other ( an array of structures )

function createBinary( points, fields, littleEndian = true, count = points.length ) {

	const rowSize = fields.reduce( ( sum, f ) => sum + f.size * f.count, 0 );
	const data = new Uint8Array( points.length * rowSize + 8 );
	const view = new DataView( data.buffer );

	points.forEach( ( point, i ) => {

		let at = i * rowSize;

		for ( const f of fields ) {

			if ( f.name in point ) write( view, at, f, point[ f.name ], littleEndian );

			at += f.size * f.count;

		}

	} );

	return concat( encoder.encode( createHeader( fields, count, 'binary' ) ), data.slice( 0, points.length * rowSize ) ).buffer;

}

// a file with the data binary_compressed: the values of a field are one after the other ( a structure of arrays ), compressed by lzf

function createCompressed( points, fields, littleEndian = true ) {

	const rowSize = fields.reduce( ( sum, f ) => sum + f.size * f.count, 0 );
	const data = new Uint8Array( points.length * rowSize + 8 );
	const view = new DataView( data.buffer );

	let column = 0;

	for ( const f of fields ) {

		points.forEach( ( point, i ) => {

			if ( f.name in point ) write( view, column + i * f.size, f, point[ f.name ], littleEndian );

		} );

		column += points.length * f.size * f.count;

	}

	const raw = data.slice( 0, points.length * rowSize );
	const packed = compress( raw );
	const sizes = new Uint8Array( 8 );

	new DataView( sizes.buffer ).setUint32( 0, packed.length, true );
	new DataView( sizes.buffer ).setUint32( 4, raw.length, true );

	return concat( concat( encoder.encode( createHeader( fields, points.length, 'binary_compressed' ) ), sizes ), packed ).buffer;

}

// lzf: the control byte is the number of the literal bytes - 1 ( up to 31 ), or the length of a copy - 2 in the 3 high bits ( 7 and a byte for a
// longer one ) and the distance - 1 in the 5 low bits and the next byte

function compress( input ) {

	const out = [];
	const table = new Map();

	let literals = 0;
	let at = 0;

	const flush = ( end ) => {

		while ( literals < end ) {

			const run = Math.min( 32, end - literals );

			out.push( run - 1 );

			for ( let k = 0; k < run; k ++ ) out.push( input[ literals + k ] );

			literals += run;

		}

	};

	while ( at + 2 < input.length ) {

		const key = input[ at ] | input[ at + 1 ] << 8 | input[ at + 2 ] << 16;
		const reference = table.get( key );

		table.set( key, at );

		if ( reference !== undefined && at - reference - 1 < 8192 ) {

			let length = 3;

			while ( length < 264 && at + length < input.length && input[ reference + length ] === input[ at + length ] ) length ++;

			flush( at );

			const distance = at - reference - 1;

			if ( length - 2 < 7 ) {

				out.push( ( length - 2 ) << 5 | distance >> 8 );

			} else {

				out.push( 7 << 5 | distance >> 8, length - 2 - 7 );

			}

			out.push( distance & 255 );

			at += length;
			literals = at;

		} else {

			at ++;

		}

	}

	flush( input.length );

	return new Uint8Array( out );

}

// a file with the data ascii: the lines are given

function createASCII( fields, lines, points = lines.length, separator = '\n' ) {

	return encoder.encode( createHeader( fields, points, 'ascii' ) + lines.join( separator ) ).buffer;

}

// the expected arrays of the attributes, from the points

function toColor( rgb ) {

	return new Color().setRGB( ( ( rgb >> 16 ) & 255 ) / 255, ( ( rgb >> 8 ) & 255 ) / 255, ( rgb & 255 ) / 255, SRGBColorSpace );

}

function expected( points, fields ) {

	const names = fields.map( ( f ) => f.name );
	const result = {};

	if ( names.includes( 'x' ) ) result.position = new Float32Array( points.flatMap( ( p ) => [ p.x, p.y, p.z ] ) );
	if ( names.includes( 'normal_x' ) ) result.normal = new Float32Array( points.flatMap( ( p ) => [ p.normal_x, p.normal_y, p.normal_z ] ) );
	if ( names.includes( 'intensity' ) ) result.intensity = new Float32Array( points.map( ( p ) => p.intensity ) );
	if ( names.includes( 'label' ) ) result.label = new Int32Array( points.map( ( p ) => p.label ) );
	if ( names.includes( 'rgb' ) ) result.color = new Float32Array( points.flatMap( ( p ) => toColor( p.rgb ).toArray() ) );

	return result;

}

// the index of the first value that is not the same ( the numbers are the same when Object.is says it, so - 0 is not 0 ), or - 1

function firstDifference( actual, wanted ) {

	if ( actual.length !== wanted.length ) return Math.min( actual.length, wanted.length );

	for ( let i = 0; i < actual.length; i ++ ) {

		if ( ! Object.is( actual[ i ], wanted[ i ] ) ) return i;

	}

	return - 1;

}

function checkAttributes( assert, points, wanted, message ) {

	const sizes = { position: 3, normal: 3, color: 3, intensity: 1, label: 1 };

	for ( const name of [ 'position', 'normal', 'color', 'intensity', 'label' ] ) {

		const attribute = points.geometry.getAttribute( name );

		if ( wanted[ name ] === undefined ) {

			assert.ok( attribute === undefined, message + ': no ' + name );
			continue;

		}

		assert.ok( attribute !== undefined, message + ': ' + name );

		if ( attribute === undefined ) continue;

		const index = firstDifference( attribute.array, wanted[ name ] );

		assert.ok( index === - 1, message + ': ' + name + ( index === - 1 ? '' : ' differs at ' + index + ': ' + attribute.array[ index ] + ' instead of ' + wanted[ name ][ index ] ) );
		assert.strictEqual( attribute.itemSize, sizes[ name ], message + ': item size of ' + name );
		assert.strictEqual( attribute.count, wanted[ name ].length / sizes[ name ], message + ': count of ' + name );
		assert.ok( attribute.constructor === ( name === 'label' ? Int32BufferAttribute : Float32BufferAttribute ), message + ': class of ' + name );
		assert.ok( attribute.array.byteOffset === 0 && attribute.array.buffer.byteLength === wanted[ name ].byteLength, message + ': ' + name + ' has a buffer of its own size' );

	}

}

function parse( buffer, littleEndian = true, loader = new PCDLoader() ) {

	loader.littleEndian = littleEndian;

	// the points with NaN and Infinity make computeBoundingSphere() log an error
	console.level = CONSOLE_LEVEL.OFF;

	try {

		return loader.parse( buffer );

	} finally {

		console.level = CONSOLE_LEVEL.DEFAULT;

	}

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'PCDLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new PCDLoader();

				assert.ok( loader instanceof PCDLoader, 'Can instantiate a PCDLoader.' );
				assert.strictEqual( loader.littleEndian, true, 'The data is little endian by default.' );

			} );

			QUnit.test( 'reads the positions of a binary file', ( assert ) => {

				const points = createPoints( 40 );
				const result = parse( createBinary( points, XYZ ) );

				assert.ok( result.isPoints, 'The result is a Points object.' );
				assert.strictEqual( result.material.size, 0.005, 'The material has the size of points of the loader.' );
				assert.strictEqual( result.material.vertexColors, false, 'No vertex colors without the rgb field.' );
				assert.strictEqual( Object.keys( result.geometry.attributes ).join(), 'position', 'There is only the position.' );
				assert.ok( result.geometry.boundingSphere !== null, 'The bounding sphere is computed.' );

				checkAttributes( assert, result, expected( points, XYZ ), 'binary xyz' );

			} );

			QUnit.test( 'reads every field of a binary file, in any order and with fields that it does not use', ( assert ) => {

				const points = createPoints( 60, 2 );
				const fields = [ field( 'rgb' ), field( 'label', 'U' ), field( 'curvature' ), field( 'z' ), field( '_', 'U', 1, 3 ), field( 'intensity' ), field( 'normal_y' ), field( 'x' ), field( 'normal_z' ), field( 'y' ), field( 'normal_x' ) ];
				const result = parse( createBinary( points, fields ) );

				assert.strictEqual( result.material.vertexColors, true, 'The material uses the vertex colors.' );
				assert.strictEqual( Object.keys( result.geometry.attributes ).sort().join(), 'color,intensity,label,normal,position', 'All the attributes are there.' );

				checkAttributes( assert, result, expected( points, fields ), 'binary, in another order' );

			} );

			QUnit.test( 'reads the fields of a binary file in each type and size', ( assert ) => {

				const random = createRandom( 5 );
				const points = [];

				for ( let i = 0; i < 80; i ++ ) {

					points.push( {
						x: ( random() - 0.5 ) * 1e6 + 1e-3, y: Math.floor( random() * 65536 ) - 32768, z: Math.floor( random() * 256 ),
						normal_x: Math.floor( random() * 4294967296 ), normal_y: Math.floor( random() * 4294967296 ) - 2147483648, normal_z: ( random() - 0.5 ) * 100,
						intensity: Math.floor( random() * 65536 ), label: Math.floor( random() * 256 ) - 128, rgb: Math.floor( random() * 0x1000000 )
					} );

				}

				const layouts = [
					[ field( 'x', 'F', 8 ), field( 'y', 'I', 2 ), field( 'z', 'U', 1 ), field( 'normal_x', 'U', 4 ), field( 'normal_y', 'I', 4 ), field( 'normal_z', 'F', 8 ), field( 'intensity', 'U', 2 ), field( 'label', 'I', 1 ), field( 'rgb', 'U' ) ],
					[ field( 'x', 'U', 2 ), field( 'y', 'I', 1 ), field( 'z', 'I', 2 ), field( 'normal_x', 'F', 8 ), field( 'normal_y', 'U', 1 ), field( 'normal_z', 'I', 1 ), field( 'intensity', 'I', 4 ), field( 'label', 'U', 2 ), field( 'rgb', 'I' ) ]
				];

				layouts.forEach( ( fields, i ) => {

					const used = points.map( ( p ) => {

						const q = { ...p };

						// the values that the layout can hold

						q.x = fields[ 0 ].type === 'F' ? p.x : fields[ 0 ].size === 2 ? p.intensity : p.x;
						q.y = fields[ 1 ].size === 1 ? ( p.y & 127 ) : p.y;
						q.z = fields[ 2 ].size === 2 ? p.y : p.z;
						q.normal_y = fields[ 4 ].size === 1 ? p.z : p.normal_y;
						q.normal_z = fields[ 5 ].size === 1 ? p.label : p.normal_z;
						q.intensity = fields[ 6 ].size === 4 ? p.normal_y : p.intensity;
						q.label = fields[ 7 ].size === 2 ? p.intensity : p.label;
						q.rgb = fields[ 8 ].type === 'I' ? p.rgb - 0x800000 : p.rgb;

						return q;

					} );

					const result = parse( createBinary( used, fields ) );
					const wanted = expected( used, fields );

					wanted.color = new Float32Array( used.flatMap( ( p ) => toColor( p.rgb & 0xffffff ).toArray() ) );

					checkAttributes( assert, result, wanted, 'layout ' + i );

				} );

			} );

			QUnit.test( 'reads big endian data when littleEndian is false', ( assert ) => {

				const points = createPoints( 30, 3 );
				const fields = [ ...ALL ];
				const result = parse( createBinary( points, fields, false ), false );

				checkAttributes( assert, result, expected( points, fields ), 'big endian' );

			} );

			QUnit.test( 'reads a file with the data binary_compressed', ( assert ) => {

				// a surface of a grid, which has many repeats for the compression

				const points = [];

				for ( let i = 0; i < 700; i ++ ) {

					points.push( {
						x: ( i % 25 ) * 0.5, y: Math.floor( i / 25 ) * 0.25, z: Math.sin( ( i % 25 ) * 0.5 ),
						rgb: ( ( i % 7 ) * 36 << 16 ) | ( ( i % 5 ) * 50 << 8 ) | 128,
						normal_x: 0, normal_y: 0, normal_z: 1, curvature: 0, intensity: i % 40, label: i % 9
					} );

				}

				const fields = [ ...ALL ];
				const buffer = createCompressed( points, fields );
				const header = createHeader( fields, points.length, 'binary_compressed' ).length;
				const packed = new DataView( buffer ).getUint32( header, true );
				const raw = new DataView( buffer ).getUint32( header + 4, true );

				assert.ok( packed < raw / 2, 'The test file is compressed with copies ( ' + packed + ' of ' + raw + ' bytes ).' );

				checkAttributes( assert, parse( buffer ), expected( points, fields ), 'binary_compressed' );

				// and with other types, too

				const typed = [ field( 'x', 'F', 8 ), field( 'y', 'U', 2 ), field( 'z', 'I', 2 ), field( 'rgb' ), field( 'intensity', 'U', 1 ), field( 'label', 'I' ) ];
				const used = points.map( ( p ) => ( { ...p, y: p.y * 4, z: Math.round( p.z * 100 ), label: p.label - 4 } ) );

				checkAttributes( assert, parse( createCompressed( used, typed ) ), expected( used, typed ), 'binary_compressed with types' );

				// big endian

				checkAttributes( assert, parse( createCompressed( points, fields, false ), false ), expected( points, fields ), 'binary_compressed, big endian' );

			} );

			QUnit.test( 'reads the colors in the working color space', ( assert ) => {

				ColorManagement.define( {
					[ DisplayP3ColorSpace ]: DisplayP3ColorSpaceImpl,
					[ LinearDisplayP3ColorSpace ]: LinearDisplayP3ColorSpaceImpl
				} );

				const points = createPoints( 300, 4 );
				const fields = [ ...XYZ, field( 'rgb' ) ];
				const text = points.slice( 0, 60 ).map( ( p ) => [ p.x, p.y, p.z, p.rgb ].map( format ).join( ' ' ) );

				const files = {
					'binary': createBinary( points, fields ),
					'binary_compressed': createCompressed( points, fields ),
					'ascii': createASCII( [ ...XYZ, field( 'rgb', 'U' ) ], text )
				};

				try {

					for ( const [ name, enabled, space ] of [[ 'sRGB to linear', true, LinearSRGBColorSpace ], [ 'no color management', false, LinearSRGBColorSpace ], [ 'sRGB', true, SRGBColorSpace ], [ 'Display P3', true, LinearDisplayP3ColorSpace ]] ) {

						ColorManagement.enabled = enabled;
						ColorManagement.workingColorSpace = space;

						for ( const type in files ) {

							const used = type === 'ascii' ? points.slice( 0, 60 ) : points;
							const result = parse( files[ type ] );
							const wanted = expected( used, fields );
							const index = firstDifference( result.geometry.getAttribute( 'color' ).array, wanted.color );

							assert.ok( index === - 1, name + ', ' + type + ': the colors are the ones of Color.setRGB()' + ( index === - 1 ? '' : ' ( differ at ' + index + ' )' ) );

						}

					}

					// a different color for each of the 3 channels, to tell the channels apart in the P3 conversion

					const one = createBinary( [ { x: 0, y: 0, z: 0, rgb: 0x2060c0 } ], fields );
					const color = parse( one ).geometry.getAttribute( 'color' ).array;

					assert.ok( color[ 0 ] !== color[ 1 ] && color[ 1 ] !== color[ 2 ], 'The 3 channels of a color are not mixed up.' );

				} finally {

					ColorManagement.enabled = true;
					ColorManagement.workingColorSpace = LinearSRGBColorSpace;

				}

			} );

			QUnit.test( 'reads the positions, the colors and the other fields of a file with the data ascii', ( assert ) => {

				const points = createPoints( 40, 6 ).map( ( p ) => ( { ...p, x: Math.round( p.x * 1e4 ) / 1e4, y: Math.round( p.y * 1e3 ) / 1e3, z: Math.round( p.z * 1e5 ) / 1e5 } ) );

				for ( const [ fields, rgbText ] of [
					[ ALL.map( ( f ) => f.name === 'rgb' ? field( 'rgb', 'U' ) : f ), ( p ) => String( p.rgb ) ],
					[ ALL, ( p ) => String( new Float32Array( new Uint32Array( [ p.rgb ] ).buffer )[ 0 ] ) ]
				] ) {

					const lines = points.map( ( p ) => fields.map( ( f ) => f.name === 'rgb' ? rgbText( p ) : format( p[ f.name ] ) ).join( ' ' ) );
					const result = parse( createASCII( fields, lines ) );

					checkAttributes( assert, result, expected( points, ALL ), 'ascii with rgb of type ' + fields.find( ( f ) => f.name === 'rgb' ).type );

				}

				// not all of the fields

				const some = [ field( 'normal_y' ), field( 'normal_x' ), field( 'label', 'U' ), field( 'y' ), field( 'normal_z' ), field( 'x' ), field( 'z' ) ];
				const result = parse( createASCII( some, points.map( ( p ) => [ p.normal_y, p.normal_x, p.label, p.y, p.normal_z, p.x, p.z ].map( format ).join( ' ' ) ) ) );

				checkAttributes( assert, result, expected( points, some ), 'ascii, in another order' );

			} );

			QUnit.test( 'reads the numbers of a file with the data ascii like parseFloat() and parseInt()', ( assert ) => {

				const tokens = [
					'0', '-0', '1', '+1', '-1', '0.5', '.5', '-.5', '5.', '-5.', '1e3', '1E3', '1e+3', '1e-3', '1.5e2', '+1.5E-2', '1e0', '10e-1',
					'123456789012345', '1234567890123456', '12345678901234567890', '0.000000000000000123456', '0.123456789012345', '0.1234567890123456',
					'1e22', '1e23', '1e-22', '1e-23', '1e21', '99999999999999e8', '123456789012345e8', '1e308', '1e309', '-1e309', '4.2108e+06', '2.3418052e-38',
					'1.4e-45', '3.4028235e38', '3.5e38', '5e-324', '2e-324', '9007199254740993', '0.1', '0.3', '2.675', '1.005', '123.456e-5', '0.000001', '1e-7',
					'nan', 'NaN', '-nan', 'inf', '-inf', 'Infinity', '-Infinity', '+Infinity', '0x10', '1_000', '5abc', '5.5.5', 'abc', '1e', '1e+', 'e5', '.', '-', '+',
					'1.2.3', '--1', '+-1', '00012', '-00.5', '0e0', '1e0004', '1e00005', '1e-00005', '1e12345', '.e1', '5e.',
					'1:2', '1/2', '1./2', '1e:', '1e/', '1e5:', '1.5:', '1ee5', '1e5e5', '1..5', '1e5.5', '1e-', '1e--5', '1e+-5'
				];

				// the numbers in the middle between 2 numbers of 32 bits are rounded to the even one, a change in the last bit of the number of
				// 64 bits would round them to the other one

				for ( let j = 0; j <= 14; j ++ ) {

					for ( const odd of [ 16777217, 16777219, 25165825, 33554431, 20000001, 33333333 ] ) tokens.push( String( odd / Math.pow( 2, j ) ) );

				}

				const random = createRandom( 11 );

				// the same for the numbers of 16 and 17 digits that a number of 64 bits needs to be in the middle of 2 neighbors of 32 bits

				const float = new Float32Array( 1 );
				const bits = new Uint32Array( float.buffer );

				for ( let i = 0; i < 3000; i ++ ) {

					bits[ 0 ] = 0x2f000000 + Math.floor( random() * 0x20000000 );

					const low = float[ 0 ];

					bits[ 0 ] ++;

					tokens.push( String( ( low + float[ 0 ] ) / 2 ) );

				}

				for ( let i = 0; i < 1500; i ++ ) {

					let text = random() < 0.4 ? '-' : '';

					for ( let k = 1 + Math.floor( random() * 17 ); k > 0; k -- ) text += Math.floor( random() * 10 );

					if ( random() < 0.7 ) text += '.' + String( Math.floor( random() * 1e9 ) ).padStart( Math.floor( random() * 12 ), '0' );
					if ( random() < 0.3 ) text += ( random() < 0.5 ? 'e' : 'E' ) + ( random() < 0.5 ? '-' : '+' ) + Math.floor( random() * 40 );

					tokens.push( text );

				}

				const lines = tokens.map( ( t ) => t + ' ' + t + ' 7' );
				const result = parse( createASCII( XYZ, lines ) );
				const position = result.geometry.getAttribute( 'position' ).array;

				let bad = - 1;

				for ( let i = 0; i < tokens.length && bad === - 1; i ++ ) {

					const value = Math.fround( parseFloat( tokens[ i ] ) );

					if ( ! Object.is( position[ i * 3 ], value ) || ! Object.is( position[ i * 3 + 1 ], value ) || position[ i * 3 + 2 ] !== 7 ) bad = i;

				}

				assert.ok( bad === - 1, 'The numbers are the ones of parseFloat()' + ( bad === - 1 ? '' : ': ' + tokens[ bad ] + ' is ' + position[ bad * 3 ] + ', not ' + Math.fround( parseFloat( tokens[ bad ] ) ) ) );
				assert.strictEqual( position.length, tokens.length * 3, 'There is a point for each line.' );

				// the label is read by parseInt() into an Int32Array

				const labels = [ '0', '7', '-7', '+7', '12.9', '-12.9', '1e3', '0x1f', '00012', '123456789012345', '1234567890123456', '99999999999', '4294967296', '2147483648', '-2147483649',
					'abc', '12abc', '-', '+5', '5.', '.5', '-0', '9.99999999999999999', '0.9', '1e-5', '123e2', '12345678901234567890', '3.7e5',
					'1:2', '1/2', '-12abc', '+12abc', '-1e3', '-0x10', '12.5.5', '9999999999999999',
					'9007199254740969', '9007199254740971', '9007199254740973', '9007199254740991' ];

				const labelFields = [ ...XYZ, field( 'label', 'I' ) ];
				const resultLabels = parse( createASCII( labelFields, labels.map( ( t ) => '1 1 1 ' + t ) ) );

				const wantedLabels = new Int32Array( labels.map( ( t ) => parseInt( t ) ) );
				const index = firstDifference( resultLabels.geometry.getAttribute( 'label' ).array, wantedLabels );

				assert.ok( index === - 1, 'The labels are the ones of parseInt()' + ( index === - 1 ? '' : ': ' + labels[ index ] + ' is ' + resultLabels.geometry.getAttribute( 'label' ).array[ index ] ) );

				// the rgb field

				const rgbTokens = [ '4.2108e+06', '2.3418052e-38', '5.60519e-45', '1e-44', '0', '-0', '1', '16711680', '4278190080', '-1', '255', '1e7', '3.5e9', '7.9e-39', 'nan', 'abc' ];

				for ( const type of [ 'F', 'U', 'I' ] ) {

					const rgbFields = [ ...XYZ, field( 'rgb', type ) ];
					const colors = parse( createASCII( rgbFields, rgbTokens.map( ( t ) => '1 1 1 ' + t ) ) ).geometry.getAttribute( 'color' ).array;

					const wanted = new Float32Array( rgbTokens.flatMap( ( t ) => {

						let rgb = parseFloat( t );

						if ( type === 'F' ) rgb = new Int32Array( new Float32Array( [ rgb ] ).buffer )[ 0 ];

						return toColor( rgb ).toArray();

					} ) );

					const different = firstDifference( colors, wanted );

					assert.ok( different === - 1, 'The colors of the rgb tokens of type ' + type + ' are the ones of the old reader' + ( different === - 1 ? '' : ' ( differ at ' + different + ' )' ) );

				}

			} );

			QUnit.test( 'reads the lines of a file with the data ascii as the string reader did', ( assert ) => {

				const wantedPositions = [
					1, 2, 3,
					4, 5, 6,
					NaN, NaN, NaN,
					7, 8, NaN,
					NaN, NaN, NaN,
					9, 10, 11,
					12, 13, 14,
					18, 19, 20,
					21, 22, 23,
					24, 25, 26,
					15, 16, 17
				];

				// a tab, spaces, the end of a line of Windows, a line with a space or a return only ( a point of NaN ), a line with less and with more
				// values, spaces before and after, vertical tab and form feed, returns between the values ( a return is a space for split() ), and
				// no end of line after the last line

				const text = '1 2 3\r\n  4\t5   6 \r\n\r\n7 8\n   \n9 10 11 12\n\n12\v13\f14\n18\r19 20\n21 22\r23\n24\r\r25\r26\n15 16 17';
				const result = parse( createASCII( XYZ, [ text ], 8 ) );

				assert.ok( firstDifference( result.geometry.getAttribute( 'position' ).array, new Float32Array( wantedPositions ) ) === - 1, 'The lines are read as before.' );

				// a file with returns only ( no line feed ) is a single line, the first point is its first 3 values

				const returns = parse( createASCII( XYZ, [ '1 2 3\r4 5 6\r7 8 9' ], 3 ) );

				assert.ok( firstDifference( returns.geometry.getAttribute( 'position' ).array, new Float32Array( [ 1, 2, 3 ] ) ) === - 1, 'A file with returns only has 1 point.' );

				// the missing values of the other fields

				const fields = [ field( 'x' ), field( 'y' ), field( 'z' ), field( 'rgb', 'U' ), field( 'normal_x' ), field( 'normal_y' ), field( 'normal_z' ), field( 'intensity' ), field( 'label', 'U' ) ];
				const short = parse( createASCII( fields, [ '1 2 3 255 4 5 6 7 8', '1 2 3', '', '9 8 7 6 5' ], 3 ) );

				assert.ok( firstDifference( short.geometry.getAttribute( 'intensity' ).array, new Float32Array( [ 7, NaN, NaN ] ) ) === - 1, 'A value that a line does not have is NaN.' );
				assert.ok( firstDifference( short.geometry.getAttribute( 'label' ).array, new Int32Array( [ 8, 0, 0 ] ) ) === - 1, 'A label that a line does not have is 0.' );
				assert.ok( firstDifference( short.geometry.getAttribute( 'normal' ).array, new Float32Array( [ 4, 5, 6, NaN, NaN, NaN, 5, NaN, NaN ] ) ) === - 1, 'The normals of the short lines.' );
				assert.strictEqual( short.geometry.getAttribute( 'color' ).count, 3, 'A point for each line, a color, too.' );

				// no points

				for ( const lines of [[], [ '' ], [ '', '' ]] ) {

					const empty = parse( createASCII( XYZ, lines, 0, '\n' ) );

					assert.strictEqual( Object.keys( empty.geometry.attributes ).length, 0, 'A file without lines has no attributes.' );

				}

			} );

			QUnit.test( 'reads a line with a space of Unicode, or a header with characters that are not ASCII, with the string reader', ( assert ) => {

				// a no-break space is a space for split(), and a character with 2 bytes makes the header of the string 1 shorter

				const lines = [ '1\u00a02 3', '4 5\u20036', '\u00a07 8 9', ' 10 11 12\u00a0' ];
				const result = parse( createASCII( XYZ, lines ) );

				assert.ok( firstDifference( result.geometry.getAttribute( 'position' ).array, new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 ] ) ) === - 1, 'A space of Unicode is a space.' );

				// digits and letters that are not ASCII are no numbers for parseFloat()

				const tokens = createASCII( XYZ, [ '\u0663 2 3', '1\u0663 2 3', '\u00e9 2 3', '4 5 \u00e9' ] );

				assert.ok( firstDifference( parse( tokens ).geometry.getAttribute( 'position' ).array, new Float32Array( [ NaN, 2, 3, 1, 2, 3, NaN, 2, 3, 4, 5, NaN ] ) ) === - 1, 'A token with a character that is not ASCII is read by parseFloat().' );

				// The string reader cuts the text of the file at the length of the header in bytes, so a character with 2 bytes in the header
				// cuts a character off the first line of the data ( 12 is read as 2 ). The loader keeps this for these files.

				const header = createHeader( XYZ, 2, 'ascii' ).replace( '# .PCD', '# \u00f6 .PCD' );
				const text = encoder.encode( header + '12 2 3\n4 5 6\n' ).buffer;

				assert.ok( firstDifference( parse( text ).geometry.getAttribute( 'position' ).array, new Float32Array( [ 2, 2, 3, 4, 5, 6 ] ) ) === - 1, 'A header with a character that is not ASCII is read as before.' );

			} );

			QUnit.test( 'finds the points of a file with the data ascii, whatever the header says about them', ( assert ) => {

				const points = createPoints( 3000, 8 ).map( ( p ) => ( { ...p, x: Math.round( p.x ), y: Math.round( p.y * 100 ) / 100 } ) );
				const lines = points.map( ( p ) => [ p.x, p.y, p.z ].map( format ).join( ' ' ) );

				// more lines than points in the header, and less, none, and a wrong header

				for ( const count of [ 3000, 2999, 3001, 1, 0, 5000, 12 ] ) {

					const result = parse( createASCII( XYZ, lines, count ) );

					checkAttributes( assert, result, expected( points, XYZ ), 'ascii with POINTS ' + count );

				}

				const noPoints = createASCII( XYZ, lines, 0 );
				const text = new TextDecoder().decode( noPoints ).replace( 'POINTS 0\n', '' );

				checkAttributes( assert, parse( encoder.encode( text ).buffer ), expected( points, XYZ ), 'ascii without POINTS' );

				const garbage = new TextDecoder().decode( noPoints ).replace( 'POINTS 0', 'POINTS x' );

				checkAttributes( assert, parse( encoder.encode( garbage ).buffer ), expected( points, XYZ ), 'ascii with POINTS that is not a number' );

			} );

			QUnit.test( 'reads the points of the header, for a file with the data binary', ( assert ) => {

				const points = createPoints( 50, 9 );
				const fields = [ ...XYZ, field( 'rgb' ) ];

				// fewer points than the data has

				checkAttributes( assert, parse( createBinary( points, fields, true, 20 ) ), expected( points.slice( 0, 20 ), fields ), 'binary, 20 of 50 points' );

				// more points than the data has

				assert.throws( () => parse( createBinary( points, fields, true, 51 ) ), RangeError, 'More points than the data has throw.' );
				assert.throws( () => parse( createBinary( points, fields, true, 1000 ) ), RangeError, 'Many more points than the data has throw.' );

				// the header has no points but the file has data

				const none = parse( createBinary( points, fields, true, 0 ) );

				assert.strictEqual( Object.keys( none.geometry.attributes ).length, 0, 'A binary file with data and 0 points has no attributes.' );

				// no points

				for ( const count of [ 0, - 2 ] ) {

					const result = parse( createBinary( [], fields, true, count ) );

					assert.strictEqual( Object.keys( result.geometry.attributes ).length, 0, 'A binary file with ' + count + ' points has no attributes.' );
					assert.ok( result.isPoints, 'It is a Points object.' );

				}

				// a truncated file

				const full = createBinary( points, XYZ );

				assert.throws( () => parse( full.slice( 0, full.byteLength - 5 ) ), RangeError, 'A truncated file throws.' );

			} );

			QUnit.test( 'reads the header and the lines of a file with the ends of the lines of Windows', ( assert ) => {

				// the end of the header is a return and a line feed, the data starts with the line feed

				const lines = [ '1 2 3', '4\t5 6', '7 8 9' ];
				const text = createHeader( XYZ, 3, 'ascii' ).replace( /\n/g, '\r\n' ) + lines.join( '\r\n' ) + '\r\n';
				const result = parse( encoder.encode( text ).buffer );

				assert.ok( firstDifference( result.geometry.getAttribute( 'position' ).array, new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ) ) === - 1, 'The points of a file of Windows.' );

			} );

			QUnit.test( 'reads a file with the data ascii that is not an array buffer', ( assert ) => {

				const buffer = createASCII( XYZ, [ '1 2 3', '4 5 6', '7 8 9' ] );
				const wanted = new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] );

				assert.ok( firstDifference( parse( new Uint8Array( buffer ) ).geometry.getAttribute( 'position' ).array, wanted ) === - 1, 'A typed array.' );

				// a view of a part of a buffer

				const padded = concat( new Uint8Array( 7 ).fill( 33 ), new Uint8Array( buffer ) );

				assert.ok( firstDifference( parse( new Uint8Array( padded.buffer, 7 ) ).geometry.getAttribute( 'position' ).array, wanted ) === - 1, 'A view of a part of an array buffer.' );

			} );

			QUnit.test( 'skips the tokens of the fields that are not used', ( assert ) => {

				const fields = [ field( 'curvature' ), ...XYZ ];

				// a line that ends with a token that is skipped

				const result = parse( createASCII( fields, [ '9', '9 1 2 3', '9 4', '9 5 6' ], 4 ) );

				assert.ok( firstDifference( result.geometry.getAttribute( 'position' ).array, new Float32Array( [ NaN, NaN, NaN, 1, 2, 3, 4, NaN, NaN, 5, 6, NaN ] ) ) === - 1, 'The line of a token that is skipped has no more tokens.' );

				// a space of Unicode splits a token that is skipped in 2 tokens

				const split = parse( createASCII( fields, [ 'a\u00a0b 1 2 3' ], 1 ) );

				assert.ok( firstDifference( split.geometry.getAttribute( 'position' ).array, new Float32Array( [ NaN, 1, 2 ] ) ) === - 1, 'A space of Unicode in a token that is skipped.' );

			} );

			QUnit.test( 'reads the points of a file with the data ascii that has the x only, or a single character', ( assert ) => {

				// a file without the fields y and z gets NaN for them

				const x = parse( createASCII( [ field( 'x' ) ], [ '1', '2' ] ) );

				assert.ok( firstDifference( x.geometry.getAttribute( 'position' ).array, new Float32Array( [ 1, NaN, NaN, 2, NaN, NaN ] ) ) === - 1, 'A file with the x only.' );

				// a field without values ( COUNT 0 ) has the token of the next field

				const shared = parse( createASCII( [ { ...field( 'x' ), count: 0 }, field( 'y' ), field( 'z' ) ], [ '1 2', '3 4' ] ) );

				assert.ok( firstDifference( shared.geometry.getAttribute( 'position' ).array, new Float32Array( [ 1, 1, 2, 3, 3, 4 ] ) ) === - 1, 'Fields with the same token.' );

				// a file without position

				const other = [ field( 'intensity' ), field( 'label', 'U' ) ];

				checkAttributes( assert, parse( createASCII( other, [ '1.5 2', '3 4' ] ) ), { intensity: new Float32Array( [ 1.5, 3 ] ), label: new Int32Array( [ 2, 4 ] ) }, 'ascii without position' );

				// a file with the fields that are not used has no attributes

				const unused = parse( createASCII( [ field( 'curvature' ), field( '_', 'U', 1, 3 ) ], [ '1 2 3 4', '5 6 7 8' ] ) );

				assert.strictEqual( Object.keys( unused.geometry.attributes ).length, 0, 'A file without the fields that the loader uses has no attributes.' );

				// the type of rgb is read for a line only

				const noType = createHeader( [ ...XYZ, field( 'rgb', 'U' ) ], 2, 'ascii' ).replace( /^TYPE .*\n/m, '' );

				assert.strictEqual( Object.keys( parse( encoder.encode( noType ).buffer ).geometry.attributes ).length, 0, 'A file without TYPE and without lines has no attributes.' );
				assert.throws( () => parse( encoder.encode( noType + '1 2 3 4\n' ).buffer ), TypeError, 'A file without TYPE and with a line throws.' );

				// the data have 1 byte, with 3 values of the point

				const one = parse( createASCII( XYZ, [ '5' ], 1 ) );

				assert.ok( firstDifference( one.geometry.getAttribute( 'position' ).array, new Float32Array( [ 5, NaN, NaN ] ) ) === - 1, 'A file with 1 character of data.' );

				// the last line has no end of line, the file has another line of a space

				const last = parse( createASCII( XYZ, [ '1 2 3', '4 5 6 ' ], 2 ) );

				assert.ok( firstDifference( last.geometry.getAttribute( 'position' ).array, new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ) ) === - 1, 'A last line with a space and no end of line.' );

			} );

			QUnit.test( 'reads the fields of 8 bytes of a binary file in both byte orders', ( assert ) => {

				const wide = [ field( 'x', 'F', 8 ), field( 'y', 'F', 8 ), field( 'z', 'F', 8 ), field( 'rgb', 'U', 8 ), field( 'intensity', 'U', 2 ), field( 'label', 'I', 2 ) ];
				const points = createPoints( 90, 14 ).map( ( p ) => ( { ...p, intensity: Math.floor( p.intensity * 200 ), label: p.label - 500 } ) );

				for ( const littleEndian of [ true, false ] ) {

					const order = littleEndian ? 'little endian' : 'big endian';

					checkAttributes( assert, parse( createBinary( points, wide, littleEndian ), littleEndian ), expected( points, wide ), 'binary, ' + order );
					checkAttributes( assert, parse( createCompressed( points, wide, littleEndian ), littleEndian ), expected( points, wide ), 'binary_compressed, ' + order );

				}

			} );

			QUnit.test( 'reads the arrays of all the fields of a file with the data ascii that grow with the lines', ( assert ) => {

				const fields = ALL.map( ( f ) => f.name === 'rgb' ? field( 'rgb', 'U' ) : f );
				const points = createPoints( 200, 13 );
				const lines = points.map( ( p ) => fields.map( ( f ) => format( p[ f.name ] ) ).join( ' ' ) );

				// the header has fewer points, no points, the points, more points, and more than the data can have

				for ( const count of [ 3, 1, 0, 200, 250, 4294967295, 99999999999999 ] ) {

					checkAttributes( assert, parse( createASCII( fields, lines, count ) ), expected( points, fields ), 'ascii, all the fields, POINTS ' + count );

				}

			} );

			QUnit.test( 'reads each file on its own', ( assert ) => {

				const points = createPoints( 100, 12 );
				const buffer = createBinary( points, ALL );
				const loader = new PCDLoader();
				const a = parse( buffer, true, loader );
				const b = parse( buffer, true, loader );

				assert.ok( a.geometry.getAttribute( 'position' ).array !== b.geometry.getAttribute( 'position' ).array, 'The arrays of 2 parses are not the same.' );
				assert.ok( firstDifference( a.geometry.getAttribute( 'position' ).array, b.geometry.getAttribute( 'position' ).array ) === - 1, 'But they have the same values.' );

				// the input is not changed

				const copy = buffer.slice( 0 );

				parse( buffer, true, loader );

				assert.ok( firstDifference( new Uint8Array( buffer ), new Uint8Array( copy ) ) === - 1, 'The data of the file is not changed.' );

			} );

		} );

	} );

} );
