import { Color, SRGBColorSpace } from 'three';
import { OBJLoader } from '../../../../examples/jsm/loaders/OBJLoader.js';

// The regular lines of the vertex data and of the faces are read by a scanner if the text is large, otherwise
// by the general parser, both must give the same result. A comment line at the end makes a text large.

const PADDING = '\n#' + ' '.repeat( 1 << 21 );

function parse( text, scanner = false ) {

	return new OBJLoader().parse( scanner === true ? text + PADDING : text );

}

function getGeometry( text, scanner = false ) {

	return parse( text, scanner ).children[ 0 ].geometry;

}

function getValues( geometry, name ) {

	const attribute = geometry.getAttribute( name );

	return attribute === undefined ? undefined : Array.from( attribute.array );

}

// the same values, -0 and NaN included

function sameValues( a, b ) {

	if ( a === undefined || b === undefined ) return a === b;
	if ( a.length !== b.length ) return false;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( Object.is( a[ i ], b[ i ] ) === false ) return false;

	}

	return true;

}

function sameGeometry( a, b ) {

	for ( const name of [ 'position', 'normal', 'uv', 'color' ] ) {

		if ( sameValues( getValues( a, name ), getValues( b, name ) ) === false ) return false;

	}

	return true;

}

// a mesh with faces of three to six vertices in all the forms of the vertex references, as lines of text

function createMeshLines() {

	let seed = 7;
	const random = () => {

		seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	};

	const lines = [ '# a mesh' ];

	for ( let i = 0; i < 30; i ++ ) lines.push( `v ${ ( random() * 20 - 10 ).toFixed( 6 ) } ${ ( random() * 20 - 10 ).toFixed( 4 ) } ${ ( random() * 2000 - 1000 ).toFixed( 2 ) }` );
	for ( let i = 0; i < 20; i ++ ) lines.push( `vt ${ random().toFixed( 6 ) } ${ random().toFixed( 6 ) }` );
	for ( let i = 0; i < 12; i ++ ) lines.push( `vn ${ ( random() * 2 - 1 ).toFixed( 6 ) } ${ ( random() * 2 - 1 ).toFixed( 6 ) } ${ ( random() * 2 - 1 ).toFixed( 6 ) }` );

	const forms = [
		( v ) => `${ v }`,
		( v, t ) => `${ v }/${ t }`,
		( v, t, n ) => `${ v }//${ n }`,
		( v, t, n ) => `${ v }/${ t }/${ n }`
	];

	for ( let i = 0; i < 40; i ++ ) {

		const form = forms[ i % 4 ];
		const negative = i % 7 === 3;
		const parts = [ 'f' ];

		for ( let j = 0, l = 3 + i % 4; j < l; j ++ ) {

			const v = 1 + Math.floor( random() * 30 );
			const t = 1 + Math.floor( random() * 20 );
			const n = 1 + Math.floor( random() * 12 );

			parts.push( negative ? form( v - 31, t - 21, n - 13 ) : form( v, t, n ) );

		}

		lines.push( parts.join( ' ' ) );

	}

	return lines;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'OBJLoader', () => {

			QUnit.test( 'parse() builds the attributes of a quad from the indices of the vertices, the uvs and the normals', ( assert ) => {

				const text = [
					'v 0 0 0', 'v 1 0 0', 'v 1 1 0', 'v 0 1 0',
					'vt 0 0', 'vt 1 0', 'vt 1 1', 'vt 0 1',
					'vn 0 0 1',
					'f 1/1/1 2/2/1 3/3/1 4/4/1'
				].join( '\n' );

				for ( const scanner of [ false, true ] ) {

					const geometry = getGeometry( text, scanner );

					// the quad is drawn as a fan of two triangles around the first vertex

					assert.deepEqual( getValues( geometry, 'position' ), [ 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0 ], `positions, scanner ${ scanner }` );
					assert.deepEqual( getValues( geometry, 'uv' ), [ 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1 ], `uvs, scanner ${ scanner }` );
					assert.deepEqual( getValues( geometry, 'normal' ), [ 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1 ], `normals, scanner ${ scanner }` );

				}

			} );

			QUnit.test( 'parse() reads the forms v, v/vt, v//vn and v/vt/vn of a face', ( assert ) => {

				const header = [ 'v 0 0 0', 'v 1 0 0', 'v 1 1 0', 'vt 0 0', 'vt 1 0', 'vt 1 1', 'vn 0 0 1' ];

				for ( const scanner of [ false, true ] ) {

					const plain = getGeometry( [ ...header, 'f 1 2 3' ].join( '\n' ), scanner );
					const withUV = getGeometry( [ ...header, 'f 1/1 2/2 3/3' ].join( '\n' ), scanner );
					const withNormal = getGeometry( [ ...header, 'f 1//1 2//1 3//1' ].join( '\n' ), scanner );
					const withBoth = getGeometry( [ ...header, 'f 1/1/1 2/2/1 3/3/1' ].join( '\n' ), scanner );

					assert.strictEqual( plain.getAttribute( 'uv' ), undefined, `v has no uvs, scanner ${ scanner }` );
					assert.strictEqual( withNormal.getAttribute( 'uv' ), undefined, `v//vn has no uvs, scanner ${ scanner }` );
					assert.deepEqual( getValues( withUV, 'uv' ), [ 0, 0, 1, 0, 1, 1 ], `v/vt has uvs, scanner ${ scanner }` );
					assert.deepEqual( getValues( withBoth, 'uv' ), [ 0, 0, 1, 0, 1, 1 ], `v/vt/vn has uvs, scanner ${ scanner }` );

					// the normal of the face is computed if the vertices have none

					assert.deepEqual( getValues( plain, 'normal' ), [ 0, 0, 1, 0, 0, 1, 0, 0, 1 ], `v has the normal of the face, scanner ${ scanner }` );
					assert.deepEqual( getValues( withUV, 'normal' ), [ 0, 0, 1, 0, 0, 1, 0, 0, 1 ], `v/vt has the normal of the face, scanner ${ scanner }` );
					assert.deepEqual( getValues( withNormal, 'normal' ), [ 0, 0, 1, 0, 0, 1, 0, 0, 1 ], `v//vn has the normals, scanner ${ scanner }` );
					assert.deepEqual( getValues( withBoth, 'normal' ), [ 0, 0, 1, 0, 0, 1, 0, 0, 1 ], `v/vt/vn has the normals, scanner ${ scanner }` );

				}

			} );

			QUnit.test( 'parse() counts negative indices from the end of the data read so far', ( assert ) => {

				const positions = [
					'v 0 0 0', 'v 1 0 0', 'v 2 0 0',
					'f 1 2 3',
					'v 5 5 5',
					'f -4 -2 -1'
				].join( '\n' );

				const textured = [
					'v 0 0 0', 'v 1 0 0', 'v 1 1 0',
					'vt 0.1 0.2', 'vt 0.3 0.4', 'vt 0.5 0.6',
					'vn 1 0 0', 'vn 0 1 0', 'vn 0 0 1',
					'f -3/-3/-3 -2/-2/-2 -1/-1/-1',
					'f 1/-1/-2 2/-3/-1 3/2/-3'
				].join( '\n' );

				for ( const scanner of [ false, true ] ) {

					assert.deepEqual( getValues( getGeometry( positions, scanner ), 'position' ), [ 0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 0, 2, 0, 0, 5, 5, 5 ], `positions, scanner ${ scanner }` );

					const geometry = getGeometry( textured, scanner );

					assert.deepEqual( getValues( geometry, 'uv' ), Array.from( new Float32Array( [ 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.5, 0.6, 0.1, 0.2, 0.3, 0.4 ] ) ), `uvs, scanner ${ scanner }` );
					assert.deepEqual( getValues( geometry, 'normal' ), [ 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1, 1, 0, 0 ], `normals, scanner ${ scanner }` );

				}

			} );

			QUnit.test( 'parse() reads the color of a vertex from the three numbers behind its position', ( assert ) => {

				const text = [
					'v 0 0 0 1 0.5 0.25',
					'v 1 0 0 0 1 0.5',
					'v 1 1 0 0.25 0.5 1',
					'f 1 2 3'
				].join( '\n' );

				const expected = [];
				const color = new Color();

				for ( const rgb of [[ 1, 0.5, 0.25 ], [ 0, 1, 0.5 ], [ 0.25, 0.5, 1 ]] ) {

					color.setRGB( rgb[ 0 ], rgb[ 1 ], rgb[ 2 ], SRGBColorSpace );
					expected.push( color.r, color.g, color.b );

				}

				for ( const scanner of [ false, true ] ) {

					assert.deepEqual( getValues( getGeometry( text, scanner ), 'color' ), Array.from( new Float32Array( expected ) ), `colors, scanner ${ scanner }` );
					assert.strictEqual( getGeometry( 'v 0 0 0 1\nv 1 0 0 1\nv 1 1 0 1\nf 1 2 3', scanner ).getAttribute( 'color' ), undefined, `a fourth number is no color, scanner ${ scanner }` );

				}

			} );

			QUnit.test( 'parse() reads numbers like parseFloat() does', ( assert ) => {

				const tokens = [
					'0', '-0', '0.0', '-0.0', '1', '-1', '0.1', '-0.1', '0.5', '123456789', '0.123456', '-0.000001', '123456.789012',
					'1e5', '1E-5', '2.5e+3', '1e-7', '.5', '-.5', '5.', '+1.5', '4.35', '8.41e21', '1e22', '1e23', '1e-22', '1e-23',
					'0.30000000000000004', '123456789012345', '1234567890123456', '9007199254740993', '0.1234567890123456789',
					'1.7976931348623157e308', '1e400', '2.2250738585072014e-308', '5e-324', '00012.5000', '1.5abc', '0x10', 'abc'
				];

				for ( const scanner of [ false, true ] ) {

					for ( const token of tokens ) {

						const geometry = getGeometry( `v ${ token } 0 0\nv 1 0 0\nv 1 1 0\nf 1 2 3`, scanner );
						const position = getValues( geometry, 'position' );

						assert.ok( Object.is( position[ 0 ], Math.fround( parseFloat( token ) ) ), `${ token } is read as ${ parseFloat( token ) }, scanner ${ scanner }` );

					}

				}

			} );

			QUnit.test( 'parse() gives the same result for every way of writing the white space of the lines', ( assert ) => {

				const lines = createMeshLines();
				const expected = getGeometry( lines.join( '\n' ) );

				assert.ok( expected.getAttribute( 'position' ).count > 100, 'the mesh has faces' );
				assert.ok( expected.getAttribute( 'uv' ) !== undefined && expected.getAttribute( 'normal' ) !== undefined, 'the mesh has uvs and normals' );

				const variants = {
					'LF at the end': lines.join( '\n' ) + '\n',
					'CRLF': lines.join( '\r\n' ),
					'tabs': lines.map( ( line ) => line.replace( / /g, '\t' ) ).join( '\n' ),
					'wide': lines.map( ( line ) => line.replace( / /g, '   ' ) ).join( '\n' ),
					'trailing space': lines.map( ( line ) => line + ' \t' ).join( '\n' ),
					'leading space': lines.map( ( line ) => '  \t' + line ).join( '\n' ),
					'blank lines': lines.join( '\n\n   \n' ),
					'line continuation': lines.map( ( line ) => line.replace( / /, ' \\\n' ) ).join( '\n' ),
					'no-break space': lines.map( ( line ) => line.replace( / /g, '\u00a0' ) ).join( '\n' ),
					'mixed': lines.map( ( line, i ) => i % 3 === 0 ? line.replace( / /g, '\u00a0' ) : ( i % 3 === 1 ? line + ' ' : line ) ).join( '\r\n' )
				};

				assert.ok( sameGeometry( getGeometry( lines.join( '\n' ), true ), expected ), 'the scanner reads the regular lines' );

				for ( const name in variants ) {

					assert.ok( sameGeometry( getGeometry( variants[ name ], false ), expected ), `${ name }, general parser` );
					assert.ok( sameGeometry( getGeometry( variants[ name ], true ), expected ), `${ name }, scanner` );

				}

			} );

			QUnit.test( 'parse() reads five numbers and a trailing space of a vertex like the general parser does', ( assert ) => {

				// the empty token behind the space makes seven tokens including the v, the sixth number is read from it

				const text = 'v 1 2 3 0.5 0.25 \nv 4 5 6 0.5 0.25 \nv 7 8 9 0.5 0.25 \nf 1 2 3';
				const expected = getGeometry( text.replace( / /g, '\u00a0' ) );

				assert.ok( getValues( expected, 'color' ) !== undefined, 'the color is read' );
				assert.ok( sameGeometry( getGeometry( text, false ), expected ), 'general parser' );
				assert.ok( sameGeometry( getGeometry( text, true ), expected ), 'scanner' );

			} );

			QUnit.test( 'parse() reads the missing numbers of an incomplete line as NaN', ( assert ) => {

				const text = [ 'v 0 0 0', 'v 1 2', 'v 1 0 0', 'vt 0.5', 'vt 0.25 0.75', 'vt 1 1', 'vn 1 2', 'vn 0 0 1', 'vn 0 1 0', 'f 1/1/1 2/2/2 3/3/3' ].join( '\n' );

				for ( const scanner of [ false, true ] ) {

					const geometry = getGeometry( text, scanner );

					assert.deepEqual( getValues( geometry, 'position' ).map( String ), [ '0', '0', '0', '1', '2', 'NaN', '1', '0', '0' ], `positions, scanner ${ scanner }` );
					assert.deepEqual( getValues( geometry, 'uv' ).map( String ), [ '0.5', 'NaN', '0.25', '0.75', '1', '1' ], `uvs, scanner ${ scanner }` );
					assert.deepEqual( getValues( geometry, 'normal' ).map( String ), [ '1', '2', 'NaN', '0', '0', '1', '0', '1', '0' ], `normals, scanner ${ scanner }` );

				}

			} );

			QUnit.test( 'parse() gives the same result for faces with inconsistent or invalid vertices', ( assert ) => {

				const header = [ 'v 0 0 0', 'v 1 0 0', 'v 1 1 0', 'v 0 1 0', 'vt 0 0', 'vt 1 0', 'vt 1 1', 'vt 0 1', 'vn 0 0 1' ];

				const faces = [
					'f 1/1/1 2 3/3/1', 'f 1//1 2/2/1 3//1', 'f 1/1/1 2/2 3/3/1 4', 'f 1 2', 'f 1', 'f 1/1/1/4 2/2/1 3/3/1', 'f 1/ 2/ 3/', 'f 5 6 7',
					'f 0 1 2', 'f 1.5 2 3', 'f 4294967297 2 3', 'f -4294967295 2 3', 'f 1/4294967297/1 2/2/1 3/3/1', 'f 1/1/4294967297 2/2/1 3/3/1'
				];

				for ( const face of faces ) {

					const text = [ ...header, face ].join( '\n' );
					const expected = parse( text.replace( / /g, '\u00a0' ), false );
					const actual = parse( text, true );

					assert.strictEqual( actual.children.length, expected.children.length, `${ face }: objects` );

					if ( expected.children.length > 0 ) assert.ok( sameGeometry( actual.children[ 0 ].geometry, expected.children[ 0 ].geometry ), `${ face }: attributes` );

				}

			} );

			QUnit.test( 'parse() still reads objects, groups, materials, lines and points', ( assert ) => {

				const text = [
					'mtllib materials.mtl',
					'o first', 'v 0 0 0', 'v 1 0 0', 'v 1 1 0', 'usemtl red', 'f 1 2 3',
					'g second', 'usemtl blue', 's off', 'f 1 2 3',
					'o lines', 'l 1 2 3',
					'o points', 'p 1 2'
				].join( '\n' );

				for ( const scanner of [ false, true ] ) {

					const group = parse( text, scanner );

					assert.deepEqual( group.materialLibraries, [ 'materials.mtl' ], `material libraries, scanner ${ scanner }` );
					assert.deepEqual( group.children.map( ( child ) => child.name ), [ 'first', 'second', 'lines', 'points' ], `object names, scanner ${ scanner }` );
					assert.strictEqual( group.children[ 0 ].material.name, 'red', `material of the first object, scanner ${ scanner }` );
					assert.strictEqual( group.children[ 1 ].material.name, 'blue', `material of the second object, scanner ${ scanner }` );
					assert.ok( group.children[ 2 ].isLineSegments, `lines, scanner ${ scanner }` );
					assert.ok( group.children[ 3 ].isPoints, `points, scanner ${ scanner }` );

				}

			} );

		} );

	} );

} );
