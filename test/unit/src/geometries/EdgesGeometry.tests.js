import { EdgesGeometry } from '../../../../src/geometries/EdgesGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { PlaneGeometry } from '../../../../src/geometries/PlaneGeometry.js';
import { DEG2RAD } from '../../../../src/math/MathUtils.js';
import { Triangle } from '../../../../src/math/Triangle.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

import { createAttributeTypes, createRandomMeshes, createShapes, firstDifference } from '../../utils/mesh-utils.js';

//
// HELPERS
//

function testEdges( vertList, idxList, numAfter, assert ) {

	const geoms = createGeometries( vertList, idxList );

	for ( let i = 0; i < geoms.length; i ++ ) {

		const geom = geoms[ i ];

		const numBefore = idxList.length;
		assert.equal( countEdges( geom ), numBefore, 'Edges before!' );

		const egeom = new EdgesGeometry( geom );

		assert.equal( countEdges( egeom ), numAfter, 'Edges after!' );

	}

}

function createGeometries( vertList, idxList ) {

	const geomIB = createIndexedBufferGeometry( vertList, idxList );
	const geomDC = addDrawCalls( geomIB.clone() );
	return [ geomIB, geomDC ];

}

function createIndexedBufferGeometry( vertList, idxList ) {

	const geom = new BufferGeometry();

	const indexTable = [];
	const numTris = idxList.length / 3;
	let numVerts = 0;

	const indices = new Uint32Array( numTris * 3 );
	let vertices = new Float32Array( vertList.length * 3 );

	for ( let i = 0; i < numTris; i ++ ) {

		for ( let j = 0; j < 3; j ++ ) {

			const idx = idxList[ 3 * i + j ];
			if ( indexTable[ idx ] === undefined ) {

				const v = vertList[ idx ];
				vertices[ 3 * numVerts ] = v.x;
				vertices[ 3 * numVerts + 1 ] = v.y;
				vertices[ 3 * numVerts + 2 ] = v.z;

				indexTable[ idx ] = numVerts;

				numVerts ++;

			}

			indices[ 3 * i + j ] = indexTable[ idx ];

		}

	}

	vertices = vertices.subarray( 0, 3 * numVerts );

	geom.setIndex( new BufferAttribute( indices, 1 ) );
	geom.setAttribute( 'position', new BufferAttribute( vertices, 3 ) );

	return geom;

}

function addDrawCalls( geometry ) {

	const numTris = geometry.index.count / 3;

	for ( let i = 0; i < numTris; i ++ ) {

		const start = i * 3;
		const count = 3;

		geometry.addGroup( start, count );

	}

	return geometry;

}

function countEdges( geom ) {

	if ( geom instanceof EdgesGeometry ) {

		return geom.getAttribute( 'position' ).count / 2;

	}

	if ( geom.faces !== undefined ) {

		return geom.faces.length * 3;

	}

	const indices = geom.index;
	if ( indices ) {

		return indices.count;

	}

	return geom.getAttribute( 'position' ).count;

}

// The segments of the edges of a geometry as they were found when the vertices and the edges were compared as text:
// a vertex by its rounded position, an edge by the text of its two vertices. It is slow, and it is the specification of
// what the class returns, down to the order of the segments.

function findEdges( geometry, thresholdAngle = 1 ) {

	const precision = Math.pow( 10, 4 );
	const thresholdDot = Math.cos( DEG2RAD * thresholdAngle );

	const indexAttr = geometry.getIndex();
	const positionAttr = geometry.getAttribute( 'position' );
	const indexCount = indexAttr ? indexAttr.count : positionAttr.count;

	const triangle = new Triangle();
	const normal = new Vector3();
	const v0 = new Vector3();
	const v1 = new Vector3();

	const edgeData = new Map();
	const vertices = [];

	for ( let i = 0; i < indexCount; i += 3 ) {

		const indices = [ 0, 1, 2 ].map( ( j ) => indexAttr ? indexAttr.getX( i + j ) : i + j );
		const corners = [ triangle.a, triangle.b, triangle.c ];

		corners.forEach( ( corner, j ) => corner.fromBufferAttribute( positionAttr, indices[ j ] ) );
		triangle.getNormal( normal );

		const hashes = corners.map( ( v ) => `${ Math.round( v.x * precision ) },${ Math.round( v.y * precision ) },${ Math.round( v.z * precision ) }` );

		// skip degenerate triangles
		if ( hashes[ 0 ] === hashes[ 1 ] || hashes[ 1 ] === hashes[ 2 ] || hashes[ 2 ] === hashes[ 0 ] ) continue;

		for ( let j = 0; j < 3; j ++ ) {

			const jNext = ( j + 1 ) % 3;
			const hash = `${ hashes[ j ] }_${ hashes[ jNext ] }`;
			const reverseHash = `${ hashes[ jNext ] }_${ hashes[ j ] }`;

			const sibling = edgeData.get( reverseHash );

			if ( sibling ) {

				if ( normal.dot( sibling.normal ) <= thresholdDot ) {

					vertices.push( corners[ j ].x, corners[ j ].y, corners[ j ].z );
					vertices.push( corners[ jNext ].x, corners[ jNext ].y, corners[ jNext ].z );

				}

				edgeData.set( reverseHash, null );

			} else if ( ! edgeData.has( hash ) ) {

				edgeData.set( hash, { index0: indices[ j ], index1: indices[ jNext ], normal: normal.clone() } );

			}

		}

	}

	// the edges that have no sibling
	for ( const edge of edgeData.values() ) {

		if ( edge ) {

			v0.fromBufferAttribute( positionAttr, edge.index0 );
			v1.fromBufferAttribute( positionAttr, edge.index1 );

			vertices.push( v0.x, v0.y, v0.z );
			vertices.push( v1.x, v1.y, v1.z );

		}

	}

	return new Float32Array( vertices );

}

// the meshes whose edges differ from the specification, and where

function compareWithSpecification( meshes, angles ) {

	const failures = [];

	meshes.forEach( ( { name, geometry }, n ) => {

		const thresholdAngle = angles[ n % angles.length ];

		const edges = new EdgesGeometry( geometry, thresholdAngle );
		const difference = firstDifference( edges.getAttribute( 'position' ).array, findEdges( geometry, thresholdAngle ) );

		if ( difference !== - 1 ) failures.push( `${ name }, ${ thresholdAngle } degrees, first difference at ${ difference }` );

	} );

	return failures;

}

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'EdgesGeometry', () => {

		const vertList = [
			new Vector3( 0, 0, 0 ),
			new Vector3( 1, 0, 0 ),
			new Vector3( 1, 1, 0 ),
			new Vector3( 0, 1, 0 ),
			new Vector3( 1, 1, 1 ),
		];

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new EdgesGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'EdgesGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new EdgesGeometry();
			assert.ok( object, 'Can instantiate an EdgesGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new EdgesGeometry();
			assert.ok(
				object.type === 'EdgesGeometry',
				'EdgesGeometry.type should be EdgesGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'singularity', ( assert ) => {

			testEdges( vertList, [ 1, 1, 1 ], 0, assert );

		} );

		QUnit.test( 'needle', ( assert ) => {

			testEdges( vertList, [ 0, 0, 1 ], 0, assert );

		} );

		QUnit.test( 'single triangle', ( assert ) => {

			testEdges( vertList, [ 0, 1, 2 ], 3, assert );

		} );

		QUnit.test( 'two isolated triangles', ( assert ) => {

			const vertList = [
				new Vector3( 0, 0, 0 ),
				new Vector3( 1, 0, 0 ),
				new Vector3( 1, 1, 0 ),
				new Vector3( 0, 0, 1 ),
				new Vector3( 1, 0, 1 ),
				new Vector3( 1, 1, 1 ),
			];

			testEdges( vertList, [ 0, 1, 2, 3, 4, 5 ], 6, assert );

		} );

		QUnit.test( 'two flat triangles', ( assert ) => {

			testEdges( vertList, [ 0, 1, 2, 0, 2, 3 ], 4, assert );

		} );

		QUnit.test( 'two flat triangles, inverted', ( assert ) => {

			testEdges( vertList, [ 0, 1, 2, 0, 3, 2 ], 5, assert );

		} );

		QUnit.test( 'two non-coplanar triangles', ( assert ) => {

			testEdges( vertList, [ 0, 1, 2, 0, 4, 2 ], 5, assert );

		} );

		QUnit.test( 'three triangles, coplanar first', ( assert ) => {

			testEdges( vertList, [ 0, 2, 3, 0, 1, 2, 0, 4, 2 ], 7, assert );

		} );

		QUnit.test( 'three triangles, coplanar last', ( assert ) => {

			testEdges( vertList, [ 0, 1, 2, 0, 4, 2, 0, 2, 3 ], 6, assert ); // Should be 7

		} );

		QUnit.test( 'tetrahedron', ( assert ) => {

			testEdges( vertList, [ 0, 1, 2, 0, 1, 4, 0, 4, 2, 1, 2, 4 ], 6, assert );

		} );

		QUnit.test( 'number of segments of a box and a plane', ( assert ) => {

			const box = new BoxGeometry( 1, 1, 1 );
			const grid = new BoxGeometry( 1, 1, 1, 3, 3, 3 );
			const plane = new PlaneGeometry( 1, 1, 8, 8 );

			// with a threshold of 0 every edge is a segment: the diagonals of the faces too
			assert.strictEqual( countEdges( new EdgesGeometry( box, 0 ) ), 18, 'box, threshold 0' );
			assert.strictEqual( countEdges( new EdgesGeometry( grid, 0 ) ), 162, 'box with 3 segments, threshold 0' );
			assert.strictEqual( countEdges( new EdgesGeometry( plane, 0 ) ), 208, 'plane with 8 segments, threshold 0' );

			// with the default threshold only the edges between faces that are not coplanar are segments
			assert.strictEqual( countEdges( new EdgesGeometry( box ) ), 12, 'box' );
			assert.strictEqual( countEdges( new EdgesGeometry( grid ) ), 36, 'box with 3 segments' );
			assert.strictEqual( countEdges( new EdgesGeometry( plane ) ), 32, 'plane with 8 segments' );

		} );

		QUnit.test( 'segments of a square', ( assert ) => {

			// the triangles 0, 1, 2 and 0, 2, 3 of a square: the edge between them is coplanar and is left out, the
			// four edges of the border come in the order of their corners

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0 ] ), 3 ) );
			geometry.setIndex( [ 0, 1, 2, 0, 2, 3 ] );

			assert.deepEqual( Array.from( new EdgesGeometry( geometry ).getAttribute( 'position' ).array ), [
				0, 0, 0, 1, 0, 0,
				1, 0, 0, 1, 1, 0,
				1, 1, 0, 0, 1, 0,
				0, 1, 0, 0, 0, 0
			] );

			// the same square with the second triangle bent along the diagonal: the edge between them is a segment, and it
			// comes first, as the second triangle finds its sibling

			geometry.getAttribute( 'position' ).setZ( 3, 1 );

			assert.deepEqual( Array.from( new EdgesGeometry( geometry ).getAttribute( 'position' ).array ), [
				0, 0, 0, 1, 1, 0,
				0, 0, 0, 1, 0, 0,
				1, 0, 0, 1, 1, 0,
				1, 1, 0, 0, 1, 1,
				0, 1, 1, 0, 0, 0
			] );

		} );

		QUnit.test( 'same segments as the edges found from text, shapes', ( assert ) => {

			const shapes = createShapes().concat( createAttributeTypes() );

			assert.deepEqual( compareWithSpecification( shapes.concat( shapes ).concat( shapes ).concat( shapes ), [ 0, 1, 20, 90 ] ), [], 'every shape with every threshold' );

		} );

		QUnit.test( 'same segments as the edges found from text, random meshes', ( assert ) => {

			// meshes with repeated, flipped and degenerate triangles, edges of three triangles, positions that are the same,
			// NaN, -0 and Infinity, indices past the end, partial triangles and groups

			const angles = [ 0, 1, 1, 10, 30, 89, 120 ];

			assert.deepEqual( compareWithSpecification( createRandomMeshes( 400, 1 ), angles ), [], '400 small meshes' );
			assert.deepEqual( compareWithSpecification( createRandomMeshes( 400, 2, 12, 30 ), angles ), [], '400 meshes with few vertices' );
			assert.deepEqual( compareWithSpecification( createRandomMeshes( 12, 3, 2500, 3000 ), angles ), [], '12 meshes with thousands of triangles' );

		} );

	} );

} );
