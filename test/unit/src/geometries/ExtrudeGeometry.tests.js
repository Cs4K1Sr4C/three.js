import { ExtrudeGeometry } from '../../../../src/geometries/ExtrudeGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { Shape } from '../../../../src/extras/core/Shape.js';
import { Path } from '../../../../src/extras/core/Path.js';
import { LineCurve3 } from '../../../../src/extras/curves/LineCurve3.js';
import { Vector2 } from '../../../../src/math/Vector2.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
// import { runStdGeometryTests } from '../../utils/qunit-utils.js';

function checksum( array ) {

	let sum = 0;

	for ( let i = 0; i < array.length; i ++ ) sum += array[ i ] * ( 1 + i % 13 );

	return sum;

}

function closeTo( assert, actual, expected, message ) {

	assert.ok( Math.abs( actual - expected ) <= 1e-6 * Math.max( 1, Math.abs( expected ) ), message + ' (' + actual + ' vs ' + expected + ')' );

}

function closeToValues( assert, actual, expected, message ) {

	assert.strictEqual( actual.length, expected.length, message + ': length' );

	for ( let i = 0; i < expected.length; i ++ ) {

		if ( Math.abs( actual[ i ] - expected[ i ] ) > 1e-6 ) {

			assert.ok( false, message + ': value ' + i + ' is ' + actual[ i ] + ', expected ' + expected[ i ] );
			return;

		}

	}

	assert.ok( true, message );

}

function sameValues( actual, expected ) {

	if ( actual.length !== expected.length ) return false;

	for ( let i = 0; i < expected.length; i ++ ) {

		if ( actual[ i ] !== expected[ i ] ) return false;

	}

	return true;

}

// expected: the number of vertices, the groups, the first and the last triangle with their uvs,
// the normal of the first triangle and a checksum of the three attributes

function checkGeometry( assert, geometry, expected ) {

	const position = geometry.attributes.position;
	const uv = geometry.attributes.uv;
	const normal = geometry.attributes.normal;

	assert.strictEqual( position.count, expected.count, 'position count' );
	assert.strictEqual( uv.count, expected.count, 'uv count' );
	assert.strictEqual( normal.count, expected.count, 'normal count' );
	assert.strictEqual( position.itemSize, 3, 'position item size' );
	assert.strictEqual( uv.itemSize, 2, 'uv item size' );
	assert.strictEqual( position.array.length, expected.count * 3, 'position array length' );
	assert.strictEqual( uv.array.length, expected.count * 2, 'uv array length' );
	assert.ok( position.array instanceof Float32Array && uv.array instanceof Float32Array && normal.array instanceof Float32Array, 'float32 arrays' );
	assert.strictEqual( geometry.index, null, 'not indexed' );
	assert.deepEqual( geometry.groups, expected.groups, 'groups' );

	if ( expected.count === 0 ) return;

	closeToValues( assert, position.array.slice( 0, 9 ), expected.first, 'first triangle' );
	closeToValues( assert, uv.array.slice( 0, 6 ), expected.firstUV, 'uvs of the first triangle' );
	closeToValues( assert, normal.array.slice( 0, 3 ), expected.firstNormal, 'normal of the first triangle' );
	closeToValues( assert, position.array.slice( - 9 ), expected.last, 'last triangle' );
	closeToValues( assert, uv.array.slice( - 6 ), expected.lastUV, 'uvs of the last triangle' );

	closeTo( assert, checksum( position.array ), expected.sums[ 0 ], 'checksum of the positions' );
	closeTo( assert, checksum( uv.array ), expected.sums[ 1 ], 'checksum of the uvs' );
	closeTo( assert, checksum( normal.array ), expected.sums[ 2 ], 'checksum of the normals' );

}

function createRectangle() {

	const shape = new Shape();
	shape.moveTo( 0, 0 );
	shape.lineTo( 4, 0 );
	shape.lineTo( 4, 2 );
	shape.lineTo( 0, 2 );
	shape.lineTo( 0, 0 );

	return shape;

}

// an L with a square hole

function createLShape() {

	const shape = new Shape();
	shape.moveTo( 0, 0 );
	shape.lineTo( 3, 0 );
	shape.lineTo( 3, 1 );
	shape.lineTo( 1, 1 );
	shape.lineTo( 1, 3 );
	shape.lineTo( 0, 3 );
	shape.lineTo( 0, 0 );

	const hole = new Path();
	hole.moveTo( 0.2, 0.2 );
	hole.lineTo( 0.2, 0.6 );
	hole.lineTo( 0.6, 0.6 );
	hole.lineTo( 0.6, 0.2 );
	hole.lineTo( 0.2, 0.2 );

	shape.holes.push( hole );

	return shape;

}

function createCircle() {

	const shape = new Shape();
	shape.absarc( 0, 0, 2, 0, Math.PI * 2, false );

	return shape;

}

// shapes of 3 to 14 corners, every third one with a hole

function createShapes() {

	const shapes = [];

	for ( let i = 0; i < 12; i ++ ) {

		const shape = new Shape();
		const corners = 3 + i;

		for ( let j = 0; j < corners; j ++ ) {

			const angle = j / corners * Math.PI * 2;
			const radius = 2 + ( j % 2 ) * 0.5 + i * 0.1;
			const x = Math.cos( angle ) * radius + i * 6;
			const y = Math.sin( angle ) * radius;

			if ( j === 0 ) shape.moveTo( x, y ); else shape.lineTo( x, y );

		}

		shape.closePath();

		if ( i % 3 === 0 ) {

			const hole = new Path();
			hole.moveTo( i * 6 + 0.3, 0.3 );
			hole.lineTo( i * 6 + 0.3, - 0.3 );
			hole.lineTo( i * 6 - 0.3, - 0.3 );
			hole.closePath();

			shape.holes.push( hole );

		}

		shapes.push( shape );

	}

	return shapes;

}

// the same uvs as the default uv generator

const worldUVGenerator = {

	generateTopUV: function ( geometry, vertices, indexA, indexB, indexC ) {

		return [
			new Vector2( vertices[ indexA * 3 ], vertices[ indexA * 3 + 1 ] ),
			new Vector2( vertices[ indexB * 3 ], vertices[ indexB * 3 + 1 ] ),
			new Vector2( vertices[ indexC * 3 ], vertices[ indexC * 3 + 1 ] )
		];

	},

	generateSideWallUV: function ( geometry, vertices, indexA, indexB, indexC, indexD ) {

		const a_x = vertices[ indexA * 3 ];
		const a_y = vertices[ indexA * 3 + 1 ];
		const a_z = vertices[ indexA * 3 + 2 ];
		const b_x = vertices[ indexB * 3 ];
		const b_y = vertices[ indexB * 3 + 1 ];
		const b_z = vertices[ indexB * 3 + 2 ];
		const c_x = vertices[ indexC * 3 ];
		const c_y = vertices[ indexC * 3 + 1 ];
		const c_z = vertices[ indexC * 3 + 2 ];
		const d_x = vertices[ indexD * 3 ];
		const d_y = vertices[ indexD * 3 + 1 ];
		const d_z = vertices[ indexD * 3 + 2 ];

		if ( Math.abs( a_y - b_y ) < Math.abs( a_x - b_x ) ) {

			return [
				new Vector2( a_x, 1 - a_z ),
				new Vector2( b_x, 1 - b_z ),
				new Vector2( c_x, 1 - c_z ),
				new Vector2( d_x, 1 - d_z )
			];

		} else {

			return [
				new Vector2( a_y, 1 - a_z ),
				new Vector2( b_y, 1 - b_z ),
				new Vector2( c_y, 1 - c_z ),
				new Vector2( d_y, 1 - d_z )
			];

		}

	}

};

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'ExtrudeGeometry', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ExtrudeGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'ExtrudeGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ExtrudeGeometry();
			assert.ok( object, 'Can instantiate an ExtrudeGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new ExtrudeGeometry();
			assert.ok(
				object.type === 'ExtrudeGeometry',
				'ExtrudeGeometry.type should be ExtrudeGeometry'
			);

		} );

		// GEOMETRY
		QUnit.test( 'default shape', ( assert ) => {

			checkGeometry( assert, new ExtrudeGeometry(), {
				count: 180,
				groups: [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: 168, materialIndex: 1 } ],
				first: [ 0.5, 0.5, - 0.2, 0.5, - 0.5, - 0.2, - 0.5, - 0.5, - 0.2 ],
				firstUV: [ 0.5, 0.5, 0.5, - 0.5, - 0.5, - 0.5 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 0.55, 0.55, 1.1732051, 0.5, 0.5, 1.2, 0.5, - 0.5, 1.2 ],
				lastUV: [ 0.55, - 0.17320508, 0.5, - 0.2, - 0.5, - 0.2 ],
				sums: [ 604.1464292481542, 584.092133462429, 6.261701434850693 ]
			} );

		} );

		QUnit.test( 'shape with a hole, steps and bevel', ( assert ) => {

			const geometry = new ExtrudeGeometry( createLShape(), { depth: 1.5, steps: 2, bevelThickness: 0.3, bevelSize: 0.2, bevelOffset: 0.05, bevelSegments: 2 } );

			checkGeometry( assert, geometry, {
				count: 420,
				groups: [ { start: 0, count: 60, materialIndex: 0 }, { start: 60, count: 360, materialIndex: 1 } ],
				first: [ 0.25, 0.55, - 0.3, 0.25, 0.25, - 0.3, - 0.05, - 0.05, - 0.3 ],
				firstUV: [ 0.25, 0.55, 0.25, 0.25, - 0.05, - 0.05 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 0.39142135, 0.39142135, 1.712132, 0.25, 0.25, 1.8, 0.55, 0.25, 1.8 ],
				lastUV: [ 0.39142135, - 0.712132, 0.25, - 0.8, 0.55, - 0.8 ],
				sums: [ 7947.084367066622, 3749.531001843512, 412.4216330945492 ]
			} );

		} );

		QUnit.test( 'without bevel', ( assert ) => {

			const geometry = new ExtrudeGeometry( createRectangle(), { depth: 2, steps: 3, bevelEnabled: false } );

			checkGeometry( assert, geometry, {
				count: 84,
				groups: [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: 72, materialIndex: 1 } ],
				first: [ 0, 0, 0, 0, 2, 0, 4, 2, 0 ],
				firstUV: [ 0, 0, 0, 2, 4, 2 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 0, 0, 1.3333334, 0, 0, 2, 0, 2, 2 ],
				lastUV: [ 0, - 0.33333334, 0, - 1, 2, - 1 ],
				sums: [ 2400.6666771173477, 921.9999998509884, 4 ]
			} );

		} );

		QUnit.test( 'without depth', ( assert ) => {

			const geometry = new ExtrudeGeometry( createRectangle(), { depth: 0, bevelEnabled: false } );

			checkGeometry( assert, geometry, {
				count: 36,
				groups: [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: 24, materialIndex: 1 } ],
				first: [ 0, 0, 0, 0, 2, 0, 4, 2, 0 ],
				firstUV: [ 0, 0, 0, 2, 4, 2 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 0, 0, 0, 0, 0, 0, 0, 2, 0 ],
				lastUV: [ 0, 1, 0, 1, 2, 1 ],
				sums: [ 754, 662, 4 ]
			} );

		} );

		QUnit.test( 'bevel without segments', ( assert ) => {

			const geometry = new ExtrudeGeometry( createRectangle(), { depth: 1, bevelEnabled: true, bevelSegments: 0, bevelSize: 0.5, bevelThickness: 0.4 } );

			checkGeometry( assert, geometry, {
				count: 36,
				groups: [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: 24, materialIndex: 1 } ],
				first: [ - 0.5, - 0.5, 0, - 0.5, 2.5, 0, 4.5, 2.5, 0 ],
				firstUV: [ - 0.5, - 0.5, - 0.5, 2.5, 4.5, 2.5 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ - 0.5, - 0.5, 0, - 0.5, - 0.5, 1, - 0.5, 2.5, 1 ],
				lastUV: [ - 0.5, 1, - 0.5, 0, 2.5, 0 ],
				sums: [ 880.5, 598.5, 4 ]
			} );

		} );

		QUnit.test( 'curved shape', ( assert ) => {

			const geometry = new ExtrudeGeometry( createCircle(), { depth: 1, curveSegments: 6, bevelSegments: 1, bevelThickness: 0.1, bevelSize: 0.1 } );

			checkGeometry( assert, geometry, {
				count: 276,
				groups: [ { start: 0, count: 60, materialIndex: 0 }, { start: 60, count: 216, materialIndex: 1 } ],
				first: [ 2, 0, - 0.1, 1.7320508, - 1, - 0.1, 1, - 1.7320508, - 0.1 ],
				firstUV: [ 2, 0, 1.7320508, - 1, 1, - 1.7320508 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 2.1035275, 0, 1, 2, 0, 1.1, 1.7320508, - 1, 1.1 ],
				lastUV: [ 0, 0, 0, - 0.1, - 1, - 0.1 ],
				sums: [ 983.6187567487359, 551.1057896092534, - 6.59161052107811 ]
			} );

		} );

		QUnit.test( 'extrudePath', ( assert ) => {

			const extrudePath = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 1, 2, 3 ) );
			const geometry = new ExtrudeGeometry( createRectangle(), { steps: 2, extrudePath: extrudePath } );

			checkGeometry( assert, geometry, {
				count: 60,
				groups: [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: 48, materialIndex: 1 } ],
				first: [ 0, 0, 0, 0, - 1.6641007, 1.1094004, - 3.8544965, - 1.0711012, 1.9988996 ],
				firstUV: [ 0, 0, 0, - 1.6641007, - 3.8544965, - 1.0711012 ],
				firstNormal: [ - 0.2672612, - 0.5345225, - 0.8017837 ],
				last: [ 0.5, 1, 1.5, 1, 2, 3, 1, 0.3358994, 4.1094003 ],
				lastUV: [ 1, - 0.5, 2, - 2, 0.3358994, - 3.1094005 ],
				sums: [ 598.7883247360587, - 704.4407840892673, 4.6570957695935675 ]
			} );

		} );

		QUnit.test( 'triangle without bevel', ( assert ) => {

			const shape = new Shape();
			shape.moveTo( 0, 0 );
			shape.lineTo( 2, 0 );
			shape.lineTo( 0, 3 );
			shape.lineTo( 0, 0 );

			checkGeometry( assert, new ExtrudeGeometry( shape, { depth: 1, bevelEnabled: false } ), {
				count: 24,
				groups: [ { start: 0, count: 6, materialIndex: 0 }, { start: 6, count: 18, materialIndex: 1 } ],
				first: [ 0, 0, 0, 0, 3, 0, 2, 0, 0 ],
				firstUV: [ 0, 0, 0, 3, 2, 0 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 0, 0, 0, 0, 0, 1, 0, 3, 1 ],
				lastUV: [ 0, 1, 0, 0, 3, 0 ],
				sums: [ 342, 250, - 24.092377483844757 ]
			} );

		} );

		QUnit.test( 'fractional and negative steps', ( assert ) => {

			// not sensible values, the vertices of the layers that do not exist are NaN, but the faces are all there

			for ( const [ steps, count ] of [[ 2.5, 84 ], [ 0.5, 36 ], [ - 1, 12 ]] ) {

				const geometry = new ExtrudeGeometry( createRectangle(), { depth: 1, steps: steps, bevelEnabled: false } );

				assert.strictEqual( geometry.attributes.position.count, count, 'position count of ' + steps + ' steps' );
				assert.strictEqual( geometry.attributes.uv.count, count, 'uv count of ' + steps + ' steps' );
				assert.strictEqual( geometry.attributes.normal.count, count, 'normal count of ' + steps + ' steps' );
				assert.deepEqual( geometry.groups, [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: count - 12, materialIndex: 1 } ], 'groups of ' + steps + ' steps' );
				closeToValues( assert, geometry.attributes.position.array.slice( 0, 9 ), [ 0, 0, 0, 0, 2, 0, 4, 2, 0 ], 'first triangle of ' + steps + ' steps' );

			}

		} );

		QUnit.test( 'without shapes', ( assert ) => {

			checkGeometry( assert, new ExtrudeGeometry( [] ), { count: 0, groups: [] } );

		} );

		QUnit.test( 'several shapes', ( assert ) => {

			// the vertices, uvs and normals of the shapes follow each other, in groups of their own

			const shapes = createShapes();
			const options = { depth: 1.5, steps: 2, bevelThickness: 0.2, bevelSize: 0.1, bevelSegments: 2 };

			const geometry = new ExtrudeGeometry( shapes, options );

			const positions = [], uvs = [], normals = [], groups = [];
			let count = 0;

			for ( let i = 0; i < shapes.length; i ++ ) {

				const single = new ExtrudeGeometry( shapes[ i ], options );

				positions.push( ...single.attributes.position.array );
				uvs.push( ...single.attributes.uv.array );
				normals.push( ...single.attributes.normal.array );

				for ( const group of single.groups ) groups.push( { start: group.start + count, count: group.count, materialIndex: group.materialIndex } );

				count += single.attributes.position.count;

			}

			assert.strictEqual( geometry.attributes.position.count, count, 'position count' );
			assert.ok( count > 4000, 'enough vertices to grow the arrays several times' );
			assert.ok( sameValues( geometry.attributes.position.array, positions ), 'positions' );
			assert.ok( sameValues( geometry.attributes.uv.array, uvs ), 'uvs' );
			assert.ok( sameValues( geometry.attributes.normal.array, normals ), 'normals' );
			assert.deepEqual( geometry.groups, groups, 'groups' );

		} );

		QUnit.test( 'default uv generator', ( assert ) => {

			// the same as a generator that does what the default generator does

			const shapes = [ createLShape(), createCircle(), createRectangle() ];
			const options = { depth: 1.5, steps: 2, curveSegments: 8, bevelThickness: 0.3, bevelSize: 0.2, bevelSegments: 2 };

			const geometry = new ExtrudeGeometry( shapes, options );
			const reference = new ExtrudeGeometry( shapes, Object.assign( { UVGenerator: worldUVGenerator }, options ) );

			assert.ok( geometry.attributes.position.count > 0, 'has vertices' );
			assert.ok( sameValues( geometry.attributes.position.array, reference.attributes.position.array ), 'positions' );
			assert.ok( sameValues( geometry.attributes.uv.array, reference.attributes.uv.array ), 'uvs' );
			assert.ok( sameValues( geometry.attributes.normal.array, reference.attributes.normal.array ), 'normals' );
			assert.deepEqual( geometry.groups, reference.groups, 'groups' );

		} );

		QUnit.test( 'custom uv generator', ( assert ) => {

			const calls = [];
			let vertices = null;

			const UVGenerator = {

				generateTopUV: function ( geometry, array, indexA, indexB, indexC ) {

					vertices = array;
					calls.push( [ 'top', array.length, indexA, indexB, indexC ] );

					return [
						new Vector2( array[ indexA * 3 ] * 0.5, array[ indexA * 3 + 2 ] ),
						new Vector2( array[ indexB * 3 ] * 0.5, array[ indexB * 3 + 2 ] ),
						new Vector2( array[ indexC * 3 ] * 0.5, array[ indexC * 3 + 2 ] )
					];

				},

				generateSideWallUV: function ( geometry, array, indexA, indexB, indexC, indexD ) {

					vertices = array;
					calls.push( [ 'side', array.length, indexA, indexB, indexC, indexD ] );

					return [
						new Vector2( array[ indexA * 3 + 1 ], array[ indexA * 3 + 2 ] ),
						new Vector2( array[ indexB * 3 + 1 ], array[ indexB * 3 + 2 ] ),
						new Vector2( array[ indexC * 3 + 1 ], array[ indexC * 3 + 2 ] ),
						new Vector2( array[ indexD * 3 + 1 ], array[ indexD * 3 + 2 ] )
					];

				}

			};

			const geometry = new ExtrudeGeometry( createRectangle(), { depth: 1, bevelEnabled: false, UVGenerator: UVGenerator } );

			// the generator is called for every triangle of the lids and every quad of the sides,
			// with the vertices that were added so far (all of them at the end)

			assert.deepEqual( calls, [
				[ 'top', 9, 0, 1, 2 ],
				[ 'top', 18, 3, 4, 5 ],
				[ 'top', 27, 6, 7, 8 ],
				[ 'top', 36, 9, 10, 11 ],
				[ 'side', 54, 12, 15, 16, 17 ],
				[ 'side', 72, 18, 21, 22, 23 ],
				[ 'side', 90, 24, 27, 28, 29 ],
				[ 'side', 108, 30, 33, 34, 35 ]
			], 'calls' );

			assert.strictEqual( vertices.length, 108, 'all vertices' );

			const position = geometry.attributes.position;

			let positionsMatch = position.array.length === vertices.length;

			for ( let i = 0; i < vertices.length; i ++ ) {

				if ( position.array[ i ] !== Math.fround( vertices[ i ] ) ) positionsMatch = false;

			}

			assert.ok( positionsMatch, 'the positions are the vertices' );

			checkGeometry( assert, geometry, {
				count: 36,
				groups: [ { start: 0, count: 12, materialIndex: 0 }, { start: 12, count: 24, materialIndex: 1 } ],
				first: [ 0, 0, 0, 0, 2, 0, 4, 2, 0 ],
				firstUV: [ 0, 0, 0, 0, 2, 0 ],
				firstNormal: [ 0, 0, - 1 ],
				last: [ 0, 0, 0, 0, 0, 1, 0, 2, 1 ],
				lastUV: [ 0, 0, 0, 1, 2, 1 ],
				sums: [ 874, 388, 4 ]
			} );

		} );

	} );

} );
