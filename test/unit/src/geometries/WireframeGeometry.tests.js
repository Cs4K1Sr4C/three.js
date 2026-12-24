import { WireframeGeometry } from '../../../../src/geometries/WireframeGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { PlaneGeometry } from '../../../../src/geometries/PlaneGeometry.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
// import { runStdGeometryTests } from '../../utils/qunit-utils.js';

import { createAttributeTypes, createRandomMeshes, createShapes, firstDifference } from '../../utils/mesh-utils.js';

// The segments of the wireframe of a geometry as they were found when the edges were compared as text: an edge by the
// text of the exact values of its two vertices, in either order. It is slow, and it is the specification of what the
// class returns, down to the order of the segments.

function findSegments( geometry ) {

	const vertices = [];
	const edges = new Set();

	const start = new Vector3();
	const end = new Vector3();

	const position = geometry.attributes.position;

	const addEdge = ( index1, index2 ) => {

		start.fromBufferAttribute( position, index1 );
		end.fromBufferAttribute( position, index2 );

		const hash1 = `${ start.x },${ start.y },${ start.z }-${ end.x },${ end.y },${ end.z }`;
		const hash2 = `${ end.x },${ end.y },${ end.z }-${ start.x },${ start.y },${ start.z }`; // coincident edge

		if ( edges.has( hash1 ) === true || edges.has( hash2 ) === true ) return;

		edges.add( hash1 );
		edges.add( hash2 );

		vertices.push( start.x, start.y, start.z );
		vertices.push( end.x, end.y, end.z );

	};

	if ( geometry.index !== null ) {

		const indices = geometry.index;
		const groups = geometry.groups.length > 0 ? geometry.groups : [ { start: 0, count: indices.count } ];

		for ( const group of groups ) {

			for ( let i = group.start, l = Math.min( indices.count, group.start + group.count ); i < l; i += 3 ) {

				for ( let j = 0; j < 3; j ++ ) addEdge( indices.getX( i + j ), indices.getX( i + ( j + 1 ) % 3 ) );

			}

		}

	} else {

		for ( let i = 0, l = position.count / 3; i < l; i ++ ) {

			for ( let j = 0; j < 3; j ++ ) addEdge( 3 * i + j, 3 * i + ( ( j + 1 ) % 3 ) );

		}

	}

	return new Float32Array( vertices );

}

// the meshes whose wireframe differs from the specification, and where

function compareWithSpecification( meshes ) {

	const failures = [];

	for ( const { name, geometry } of meshes ) {

		const difference = firstDifference( new WireframeGeometry( geometry ).getAttribute( 'position' ).array, findSegments( geometry ) );

		if ( difference !== - 1 ) failures.push( `${ name }, first difference at ${ difference }` );

	}

	return failures;

}

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'WireframeGeometry', ( hooks ) => {

		let geometries = undefined; // eslint-disable-line no-unused-vars
		hooks.beforeEach( function () {

			geometries = [
				new WireframeGeometry()
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new WireframeGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'WireframeGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new WireframeGeometry();
			assert.ok( object, 'Can instantiate a WireframeGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new WireframeGeometry();
			assert.ok(
				object.type === 'WireframeGeometry',
				'WireframeGeometry.type should be WireframeGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'number of segments', ( assert ) => {

			const count = ( geometry ) => new WireframeGeometry( geometry ).getAttribute( 'position' ).count / 2;

			// the 12 edges of a box and the diagonal of each of its 6 faces
			assert.strictEqual( count( new BoxGeometry( 1, 1, 1 ) ), 18, 'box' );
			assert.strictEqual( count( new BoxGeometry( 1, 1, 1 ).toNonIndexed() ), 18, 'box, not indexed' );
			assert.strictEqual( count( new BoxGeometry( 1, 1, 1, 3, 3, 3 ) ), 162, 'box with 3 segments' );
			assert.strictEqual( count( new PlaneGeometry( 1, 1, 8, 8 ) ), 208, 'plane with 8 segments' );
			assert.strictEqual( count( new PlaneGeometry( 1, 1, 8, 8 ).toNonIndexed() ), 208, 'plane with 8 segments, not indexed' );

		} );

		QUnit.test( 'segments of two triangles', ( assert ) => {

			// the triangles 0, 1, 2 and 2, 1, 3 share the edge between the vertices 1 and 2, which comes once and in the
			// direction of the first triangle that has it

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0 ] ), 3 ) );
			geometry.setIndex( [ 0, 1, 2, 2, 1, 3 ] );

			assert.deepEqual( Array.from( new WireframeGeometry( geometry ).getAttribute( 'position' ).array ), [
				0, 0, 0, 1, 0, 0,
				1, 0, 0, 0, 1, 0,
				0, 1, 0, 0, 0, 0,
				1, 0, 0, 1, 1, 0,
				1, 1, 0, 0, 1, 0
			] );

			// the same edges from vertices that are not shared but are at the same positions

			const soup = geometry.toNonIndexed();

			assert.deepEqual( Array.from( new WireframeGeometry( soup ).getAttribute( 'position' ).array ), Array.from( new WireframeGeometry( geometry ).getAttribute( 'position' ).array ) );

		} );

		QUnit.test( 'groups', ( assert ) => {

			// only the triangles in the groups are used, and a triangle in two groups is used once

			const geometry = new BoxGeometry( 1, 1, 1 );
			const count = ( g ) => new WireframeGeometry( g ).getAttribute( 'position' ).count / 2;

			geometry.clearGroups();
			geometry.addGroup( 0, 6, 0 );

			assert.strictEqual( count( geometry ), 5, 'the two triangles of a face: 4 edges and a diagonal' );

			geometry.addGroup( 3, 6, 1 );

			assert.strictEqual( count( geometry ), 8, 'a second group that has one of those triangles and a triangle of another face: 3 more' );

		} );

		QUnit.test( 'same segments as the edges found from text, shapes', ( assert ) => {

			assert.deepEqual( compareWithSpecification( createShapes().concat( createAttributeTypes() ) ), [], 'every shape' );

		} );

		QUnit.test( 'same segments as the edges found from text, random meshes', ( assert ) => {

			// meshes with repeated, flipped and degenerate triangles, edges of three triangles, positions that are the same,
			// NaN, -0 and Infinity, indices past the end, partial triangles and groups

			assert.deepEqual( compareWithSpecification( createRandomMeshes( 400, 1 ) ), [], '400 small meshes' );
			assert.deepEqual( compareWithSpecification( createRandomMeshes( 400, 2, 12, 30 ) ), [], '400 meshes with few vertices' );
			assert.deepEqual( compareWithSpecification( createRandomMeshes( 12, 3, 2500, 3000 ) ), [], '12 meshes with thousands of triangles' );

		} );

	} );

} );
