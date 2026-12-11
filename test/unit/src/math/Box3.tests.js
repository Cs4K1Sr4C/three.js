import { Box3 } from '../../../../src/math/Box3.js';
import { Sphere } from '../../../../src/math/Sphere.js';
import { Triangle } from '../../../../src/math/Triangle.js';
import { Plane } from '../../../../src/math/Plane.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { BatchedMesh } from '../../../../src/objects/BatchedMesh.js';
import { BufferAttribute, Int16BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import {
	SphereGeometry,
} from '../../../../src/geometries/SphereGeometry.js';
import {
	negInf3,
	posInf3,
	zero3,
	one3,
	two3
} from '../../utils/math-constants.js';

function compareBox( a, b, threshold ) {

	threshold = threshold || 0.0001;
	return ( a.min.distanceTo( b.min ) < threshold &&
	a.max.distanceTo( b.max ) < threshold );

}

// The separating axis test of Box3.intersectsTriangle() when it passed the axes as arrays, as a reference

function satForAxesReference( axes, v0, v1, v2, extents ) {

	const testAxis = new Vector3();

	for ( let i = 0, j = axes.length - 3; i <= j; i += 3 ) {

		testAxis.fromArray( axes, i );
		// project the aabb onto the separating axis
		const r = extents.x * Math.abs( testAxis.x ) + extents.y * Math.abs( testAxis.y ) + extents.z * Math.abs( testAxis.z );
		// project all 3 vertices of the triangle onto the separating axis
		const p0 = v0.dot( testAxis );
		const p1 = v1.dot( testAxis );
		const p2 = v2.dot( testAxis );
		// actual test, basically see if either of the most extreme of the triangle points intersects r
		if ( Math.max( - Math.max( p0, p1, p2 ), Math.min( p0, p1, p2 ) ) > r ) {

			// points of the projected triangle are outside the projected half-length of the aabb
			// the axis is separating and we can exit
			return false;

		}

	}

	return true;

}

function intersectsTriangleReference( box, triangle ) {

	if ( box.isEmpty() ) {

		return false;

	}

	const center = new Vector3();
	const extents = new Vector3();
	const v0 = new Vector3();
	const v1 = new Vector3();
	const v2 = new Vector3();
	const f0 = new Vector3();
	const f1 = new Vector3();
	const f2 = new Vector3();
	const triangleNormal = new Vector3();

	// compute box center and extents
	box.getCenter( center );
	extents.subVectors( box.max, center );

	// translate triangle to aabb origin
	v0.subVectors( triangle.a, center );
	v1.subVectors( triangle.b, center );
	v2.subVectors( triangle.c, center );

	// compute edge vectors for triangle
	f0.subVectors( v1, v0 );
	f1.subVectors( v2, v1 );
	f2.subVectors( v0, v2 );

	// test against axes that are given by cross product combinations of the edges of the triangle and the edges of the aabb
	let axes = [
		0, - f0.z, f0.y, 0, - f1.z, f1.y, 0, - f2.z, f2.y,
		f0.z, 0, - f0.x, f1.z, 0, - f1.x, f2.z, 0, - f2.x,
		- f0.y, f0.x, 0, - f1.y, f1.x, 0, - f2.y, f2.x, 0
	];
	if ( ! satForAxesReference( axes, v0, v1, v2, extents ) ) {

		return false;

	}

	// test 3 face normals from the aabb
	axes = [ 1, 0, 0, 0, 1, 0, 0, 0, 1 ];
	if ( ! satForAxesReference( axes, v0, v1, v2, extents ) ) {

		return false;

	}

	// finally testing the face normal of the triangle
	triangleNormal.crossVectors( f0, f1 );
	axes = [ triangleNormal.x, triangleNormal.y, triangleNormal.z ];

	return satForAxesReference( axes, v0, v1, v2, extents );

}

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'Box3', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			let a = new Box3();
			assert.ok( a.min.equals( posInf3 ), 'Passed!' );
			assert.ok( a.max.equals( negInf3 ), 'Passed!' );

			a = new Box3( zero3.clone(), zero3.clone() );
			assert.ok( a.min.equals( zero3 ), 'Passed!' );
			assert.ok( a.max.equals( zero3 ), 'Passed!' );

			a = new Box3( zero3.clone(), one3.clone() );
			assert.ok( a.min.equals( zero3 ), 'Passed!' );
			assert.ok( a.max.equals( one3 ), 'Passed!' );

		} );

		// PUBLIC STUFF
		QUnit.test( 'isBox3', ( assert ) => {

			const a = new Box3();
			assert.ok( a.isBox3 === true, 'Passed!' );

			const b = new Sphere();
			assert.ok( ! b.isBox3, 'Passed!' );

		} );

		QUnit.test( 'set', ( assert ) => {

			const a = new Box3();

			a.set( zero3, one3 );
			assert.ok( a.min.equals( zero3 ), 'Passed!' );
			assert.ok( a.max.equals( one3 ), 'Passed!' );

		} );

		QUnit.test( 'setFromArray', ( assert ) => {

			const a = new Box3();

			a.setFromArray( [ 0, 0, 0, 1, 1, 1, 2, 2, 2 ] );
			assert.ok( a.min.equals( zero3 ), 'Passed!' );
			assert.ok( a.max.equals( two3 ), 'Passed!' );

		} );

		QUnit.test( 'setFromBufferAttribute', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const bigger = new BufferAttribute( new Float32Array( [
				- 2, - 2, - 2, 2, 2, 2, 1.5, 1.5, 1.5, 0, 0, 0
			] ), 3 );
			const smaller = new BufferAttribute( new Float32Array( [
				- 0.5, - 0.5, - 0.5, 0.5, 0.5, 0.5, 0, 0, 0
			] ), 3 );
			const newMin = new Vector3( - 2, - 2, - 2 );
			const newMax = new Vector3( 2, 2, 2 );

			a.setFromBufferAttribute( bigger );
			assert.ok( a.min.equals( newMin ), 'Bigger box: correct new minimum' );
			assert.ok( a.max.equals( newMax ), 'Bigger box: correct new maximum' );

			newMin.set( - 0.5, - 0.5, - 0.5 );
			newMax.set( 0.5, 0.5, 0.5 );

			a.setFromBufferAttribute( smaller );
			assert.ok( a.min.equals( newMin ), 'Smaller box: correct new minimum' );
			assert.ok( a.max.equals( newMax ), 'Smaller box: correct new maximum' );

		} );

		QUnit.test( 'setFromBufferAttribute - reads the same bounds from every kind of attribute', ( assert ) => {

			const identical = ( a, b ) => Object.is( a.min.x, b.min.x ) && Object.is( a.min.y, b.min.y ) && Object.is( a.min.z, b.min.z ) &&
				Object.is( a.max.x, b.max.x ) && Object.is( a.max.y, b.max.y ) && Object.is( a.max.z, b.max.z );

			// the bounds that the accessors of the attribute give
			const reference = ( attribute ) => {

				const box = new Box3();
				const point = new Vector3();

				for ( let i = 0; i < attribute.count; i ++ ) box.expandByPoint( point.fromBufferAttribute( attribute, i ) );

				return box;

			};

			let seed = 1;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 - 0.5;

			const floats = new Float32Array( 3 * 500 ).map( () => random() * 100 );
			const attributes = {
				'float32': new BufferAttribute( floats, 3 ),
				'float32 with a NaN': new BufferAttribute( floats.slice().fill( NaN, 301, 302 ), 3 ),
				'float32 with infinities and -0': new BufferAttribute( floats.slice().fill( Infinity, 40, 41 ).fill( - 0, 80, 81 ).fill( - Infinity, 400, 401 ), 3 ),
				'interleaved float32': new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 8 * 500 ).map( () => random() * 100 ), 8 ), 3, 2 ),
				'interleaved float32 at the end of the stride': new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 6 * 500 ).map( () => random() * 100 ), 6 ), 3, 3 ),
				'normalized float32': new BufferAttribute( floats, 3, true ),
				'float64': new BufferAttribute( new Float64Array( floats ), 3 ),
				'normalized int16': new Int16BufferAttribute( new Int16Array( 3 * 500 ).map( () => random() * 60000 ), 3, true ),
				'two components': new BufferAttribute( floats, 2 ),
				'one value left over at the end': new BufferAttribute( floats.slice( 0, 3 * 100 + 1 ), 3 ),
				'two values left over at the end': new BufferAttribute( floats.slice( 0, 3 * 100 + 2 ), 3 ),
				'empty': new BufferAttribute( new Float32Array( 0 ), 3 )
			};

			for ( const name in attributes ) {

				const attribute = attributes[ name ];
				assert.ok( identical( new Box3().setFromBufferAttribute( attribute ), reference( attribute ) ), name + ': same bounds as the accessors' );

			}

			assert.ok( new Box3().setFromBufferAttribute( attributes.empty ).isEmpty(), 'An empty attribute gives an empty box' );

			const box = new Box3( zero3.clone(), one3.clone() );
			box.setFromBufferAttribute( attributes.float32 );
			assert.ok( identical( box, reference( attributes.float32 ) ), 'The previous bounds of the box are replaced' );

		} );

		QUnit.test( 'setFromPoints', ( assert ) => {

			const a = new Box3();

			a.setFromPoints( [ zero3, one3, two3 ] );
			assert.ok( a.min.equals( zero3 ), 'Passed!' );
			assert.ok( a.max.equals( two3 ), 'Passed!' );

			a.setFromPoints( [ one3 ] );
			assert.ok( a.min.equals( one3 ), 'Passed!' );
			assert.ok( a.max.equals( one3 ), 'Passed!' );

			a.setFromPoints( [] );
			assert.ok( a.isEmpty(), 'Passed!' );

		} );

		QUnit.test( 'setFromCenterAndSize', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const b = a.clone();
			const centerA = new Vector3();
			const sizeA = new Vector3();
			const sizeB = new Vector3();
			const newCenter = one3;
			const newSize = two3;

			a.getCenter( centerA );
			a.getSize( sizeA );
			a.setFromCenterAndSize( centerA, sizeA );
			assert.ok( a.equals( b ), 'Same values: no changes' );

			a.setFromCenterAndSize( newCenter, sizeA );
			a.getCenter( centerA );
			a.getSize( sizeA );
			b.getSize( sizeB );

			assert.ok( centerA.equals( newCenter ), 'Move center: correct new center' );
			assert.ok( sizeA.equals( sizeB ), 'Move center: no change in size' );
			assert.notOk( a.equals( b ), 'Move center: no longer equal to old values' );

			a.setFromCenterAndSize( centerA, newSize );
			a.getCenter( centerA );
			a.getSize( sizeA );
			assert.ok( centerA.equals( newCenter ), 'Resize: no change to center' );
			assert.ok( sizeA.equals( newSize ), 'Resize: correct new size' );
			assert.notOk( a.equals( b ), 'Resize: no longer equal to old values' );

		} );

		QUnit.test( 'setFromObject/BufferGeometry', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const object = new Mesh( new BoxGeometry( 2, 2, 2 ) );
			const child = new Mesh( new BoxGeometry( 1, 1, 1 ) );
			object.add( child );

			a.setFromObject( object );
			assert.ok( a.min.equals( new Vector3( - 1, - 1, - 1 ) ), 'Correct new minimum' );
			assert.ok( a.max.equals( new Vector3( 1, 1, 1 ) ), 'Correct new maximum' );

		} );

		QUnit.test( 'setFromObject/Precise', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const object = new Mesh( new SphereGeometry( 1, 32, 32 ) );
			const child = new Mesh( new SphereGeometry( 2, 32, 32 ) );
			object.add( child );

			object.rotation.setFromVector3( new Vector3( 0, 0, Math.PI / 4.0 ) );

			a.setFromObject( object );
			const rotatedBox = new Box3(
				new Vector3( - 2 * Math.SQRT2, - 2 * Math.SQRT2, - 2 ),
				new Vector3( 2 * Math.SQRT2, 2 * Math.SQRT2, 2 )
			);
			assert.ok( compareBox( a, rotatedBox ), 'Passed!' );

			a.setFromObject( object, true );
			const rotatedMinBox = new Box3(
				new Vector3( - 2, - 2, - 2 ),
				new Vector3( 2, 2, 2 )
			);
			assert.ok( compareBox( a, rotatedMinBox ), 'Passed!' );

		} );

		QUnit.test( 'setFromObject/Precise/BatchedMesh', ( assert ) => {

			const geometry = new BoxGeometry( 2, 2, 2 );
			const object = new BatchedMesh( 2, 100, 100 );
			const geometryId = object.addGeometry( geometry );
			object.setMatrixAt( object.addInstance( geometryId ), new Matrix4().makeTranslation( 10, 0, 0 ) );
			object.setMatrixAt( object.addInstance( geometryId ), new Matrix4().makeTranslation( 20, 0, 0 ) );
			object.position.set( 0, 5, 0 );

			const box = new Box3().setFromObject( object, true );

			assert.ok( box.min.equals( new Vector3( 9, 4, - 1 ) ), 'Minimum includes instance and world transforms' );
			assert.ok( box.max.equals( new Vector3( 21, 6, 1 ) ), 'Maximum includes instance and world transforms' );

		} );

		QUnit.test( 'clone', ( assert ) => {

			let a = new Box3( zero3.clone(), one3.clone() );

			let b = a.clone();
			assert.ok( b.min.equals( zero3 ), 'Passed!' );
			assert.ok( b.max.equals( one3 ), 'Passed!' );

			a = new Box3();
			b = a.clone();
			assert.ok( b.min.equals( posInf3 ), 'Passed!' );
			assert.ok( b.max.equals( negInf3 ), 'Passed!' );

		} );

		QUnit.test( 'copy', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const b = new Box3().copy( a );
			assert.ok( b.min.equals( zero3 ), 'Passed!' );
			assert.ok( b.max.equals( one3 ), 'Passed!' );

			// ensure that it is a true copy
			a.min = zero3;
			a.max = one3;
			assert.ok( b.min.equals( zero3 ), 'Passed!' );
			assert.ok( b.max.equals( one3 ), 'Passed!' );

		} );

		QUnit.test( 'empty/makeEmpty', ( assert ) => {

			let a = new Box3();

			assert.ok( a.isEmpty(), 'Passed!' );

			a = new Box3( zero3.clone(), one3.clone() );
			assert.ok( ! a.isEmpty(), 'Passed!' );

			a.makeEmpty();
			assert.ok( a.isEmpty(), 'Passed!' );

		} );

		QUnit.test( 'isEmpty', ( assert ) => {

			let a = new Box3( zero3.clone(), zero3.clone() );
			assert.ok( ! a.isEmpty(), 'Passed!' );

			a = new Box3( zero3.clone(), one3.clone() );
			assert.ok( ! a.isEmpty(), 'Passed!' );

			a = new Box3( two3.clone(), one3.clone() );
			assert.ok( a.isEmpty(), 'Passed!' );

			a = new Box3( posInf3.clone(), negInf3.clone() );
			assert.ok( a.isEmpty(), 'Passed!' );

		} );

		QUnit.test( 'getCenter', ( assert ) => {

			let a = new Box3( zero3.clone(), zero3.clone() );
			const center = new Vector3();

			assert.ok( a.getCenter( center ).equals( zero3 ), 'Passed!' );

			a = new Box3( zero3.clone(), one3.clone() );
			const midpoint = one3.clone().multiplyScalar( 0.5 );
			assert.ok( a.getCenter( center ).equals( midpoint ), 'Passed!' );

		} );

		QUnit.test( 'getSize', ( assert ) => {

			let a = new Box3( zero3.clone(), zero3.clone() );
			const size = new Vector3();

			assert.ok( a.getSize( size ).equals( zero3 ), 'Passed!' );

			a = new Box3( zero3.clone(), one3.clone() );
			assert.ok( a.getSize( size ).equals( one3 ), 'Passed!' );

		} );

		QUnit.test( 'expandByPoint', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const center = new Vector3();
			const size = new Vector3();

			a.expandByPoint( zero3 );
			assert.ok( a.getSize( size ).equals( zero3 ), 'Passed!' );

			a.expandByPoint( one3 );
			assert.ok( a.getSize( size ).equals( one3 ), 'Passed!' );

			a.expandByPoint( one3.clone().negate() );
			assert.ok( a.getSize( size ).equals( one3.clone().multiplyScalar( 2 ) ), 'Passed!' );
			assert.ok( a.getCenter( center ).equals( zero3 ), 'Passed!' );

		} );

		QUnit.test( 'expandByVector', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const center = new Vector3();
			const size = new Vector3();

			a.expandByVector( zero3 );
			assert.ok( a.getSize( size ).equals( zero3 ), 'Passed!' );

			a.expandByVector( one3 );
			assert.ok( a.getSize( size ).equals( one3.clone().multiplyScalar( 2 ) ), 'Passed!' );
			assert.ok( a.getCenter( center ).equals( zero3 ), 'Passed!' );

		} );

		QUnit.test( 'expandByScalar', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const center = new Vector3();
			const size = new Vector3();

			a.expandByScalar( 0 );
			assert.ok( a.getSize( size ).equals( zero3 ), 'Passed!' );

			a.expandByScalar( 1 );
			assert.ok( a.getSize( size ).equals( one3.clone().multiplyScalar( 2 ) ), 'Passed!' );
			assert.ok( a.getCenter( center ).equals( zero3 ), 'Passed!' );

		} );

		QUnit.test( 'expandByObject', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const b = a.clone();
			const bigger = new Mesh( new BoxGeometry( 2, 2, 2 ) );
			const smaller = new Mesh( new BoxGeometry( 0.5, 0.5, 0.5 ) );
			const child = new Mesh( new BoxGeometry( 1, 1, 1 ) );

			// just a bigger box to begin with
			a.expandByObject( bigger );
			assert.ok( a.min.equals( new Vector3( - 1, - 1, - 1 ) ), 'Bigger box: correct new minimum' );
			assert.ok( a.max.equals( new Vector3( 1, 1, 1 ) ), 'Bigger box: correct new maximum' );

			// a translated, bigger box
			a.copy( b );
			bigger.translateX( 2 );
			a.expandByObject( bigger );
			assert.ok( a.min.equals( new Vector3( 0, - 1, - 1 ) ), 'Translated, bigger box: correct new minimum' );
			assert.ok( a.max.equals( new Vector3( 3, 1, 1 ) ), 'Translated, bigger box: correct new maximum' );

			// a translated, bigger box with child
			a.copy( b );
			bigger.add( child );
			a.expandByObject( bigger );
			assert.ok( a.min.equals( new Vector3( 0, - 1, - 1 ) ), 'Translated, bigger box with child: correct new minimum' );
			assert.ok( a.max.equals( new Vector3( 3, 1, 1 ) ), 'Translated, bigger box with child: correct new maximum' );

			// a translated, bigger box with a translated child
			a.copy( b );
			child.translateX( 2 );
			a.expandByObject( bigger );
			assert.ok( a.min.equals( new Vector3( 0, - 1, - 1 ) ), 'Translated, bigger box with translated child: correct new minimum' );
			assert.ok( a.max.equals( new Vector3( 4.5, 1, 1 ) ), 'Translated, bigger box with translated child: correct new maximum' );

			// a smaller box
			a.copy( b );
			a.expandByObject( smaller );
			assert.ok( a.min.equals( new Vector3( - 0.25, - 0.25, - 0.25 ) ), 'Smaller box: correct new minimum' );
			assert.ok( a.max.equals( new Vector3( 1, 1, 1 ) ), 'Smaller box: correct new maximum' );

			//
			assert.ok( new Box3().expandByObject( new Mesh() ).isEmpty() === true, 'The AABB of a mesh with initial geometry is empty.' );

		} );

		QUnit.test( 'containsPoint', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );

			assert.ok( a.containsPoint( zero3 ), 'Passed!' );
			assert.ok( ! a.containsPoint( one3 ), 'Passed!' );

			a.expandByScalar( 1 );
			assert.ok( a.containsPoint( zero3 ), 'Passed!' );
			assert.ok( a.containsPoint( one3 ), 'Passed!' );
			assert.ok( a.containsPoint( one3.clone().negate() ), 'Passed!' );

		} );

		QUnit.test( 'containsBox', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), one3.clone() );

			assert.ok( a.containsBox( a ), 'Passed!' );
			assert.ok( ! a.containsBox( b ), 'Passed!' );
			assert.ok( ! a.containsBox( c ), 'Passed!' );

			assert.ok( b.containsBox( a ), 'Passed!' );
			assert.ok( c.containsBox( a ), 'Passed!' );
			assert.ok( ! b.containsBox( c ), 'Passed!' );

		} );

		QUnit.test( 'getParameter', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const b = new Box3( one3.clone().negate(), one3.clone() );
			const parameter = new Vector3();

			a.getParameter( zero3, parameter );
			assert.ok( parameter.equals( zero3 ), 'Passed!' );
			a.getParameter( one3, parameter );
			assert.ok( parameter.equals( one3 ), 'Passed!' );

			b.getParameter( one3.clone().negate(), parameter );
			assert.ok( parameter.equals( zero3 ), 'Passed!' );
			b.getParameter( zero3, parameter );
			assert.ok( parameter.equals( new Vector3( 0.5, 0.5, 0.5 ) ), 'Passed!' );
			b.getParameter( one3, parameter );
			assert.ok( parameter.equals( one3 ), 'Passed!' );

		} );

		QUnit.test( 'intersectsBox', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), one3.clone() );

			assert.ok( a.intersectsBox( a ), 'Passed!' );
			assert.ok( a.intersectsBox( b ), 'Passed!' );
			assert.ok( a.intersectsBox( c ), 'Passed!' );

			assert.ok( b.intersectsBox( a ), 'Passed!' );
			assert.ok( c.intersectsBox( a ), 'Passed!' );
			assert.ok( b.intersectsBox( c ), 'Passed!' );

			b.translate( new Vector3( 2, 2, 2 ) );
			assert.ok( ! a.intersectsBox( b ), 'Passed!' );
			assert.ok( ! b.intersectsBox( a ), 'Passed!' );
			assert.ok( ! b.intersectsBox( c ), 'Passed!' );

		} );

		QUnit.test( 'intersectsSphere', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const b = new Sphere( zero3.clone(), 1 );

			assert.ok( a.intersectsSphere( b ), 'Passed!' );

			b.translate( new Vector3( 2, 2, 2 ) );
			assert.ok( ! a.intersectsSphere( b ), 'Passed!' );

			const c = new Sphere( new Vector3( 0.5, 0.5, 0.5 ) );
			assert.ok( ! a.intersectsSphere( c ), 'Empty sphere does not intersect.' );

		} );

		QUnit.test( 'intersectsPlane', ( assert ) => {

			const a = new Box3( zero3.clone(), one3.clone() );
			const b = new Plane( new Vector3( 0, 1, 0 ), 1 );
			const c = new Plane( new Vector3( 0, 1, 0 ), 1.25 );
			const d = new Plane( new Vector3( 0, - 1, 0 ), 1.25 );
			const e = new Plane( new Vector3( 0, 1, 0 ), 0.25 );
			const f = new Plane( new Vector3( 0, 1, 0 ), - 0.25 );
			const g = new Plane( new Vector3( 0, 1, 0 ), - 0.75 );
			const h = new Plane( new Vector3( 0, 1, 0 ), - 1 );
			const i = new Plane( new Vector3( 1, 1, 1 ).normalize(), - 1.732 );
			const j = new Plane( new Vector3( 1, 1, 1 ).normalize(), - 1.733 );

			assert.ok( ! a.intersectsPlane( b ), 'Passed!' );
			assert.ok( ! a.intersectsPlane( c ), 'Passed!' );
			assert.ok( ! a.intersectsPlane( d ), 'Passed!' );
			assert.ok( ! a.intersectsPlane( e ), 'Passed!' );
			assert.ok( a.intersectsPlane( f ), 'Passed!' );
			assert.ok( a.intersectsPlane( g ), 'Passed!' );
			assert.ok( a.intersectsPlane( h ), 'Passed!' );
			assert.ok( a.intersectsPlane( i ), 'Passed!' );
			assert.ok( ! a.intersectsPlane( j ), 'Passed!' );

		} );

		QUnit.test( 'intersectsTriangle', ( assert ) => {

			const a = new Box3( one3.clone(), two3.clone() );
			const b = new Triangle( new Vector3( 1.5, 1.5, 2.5 ), new Vector3( 2.5, 1.5, 1.5 ), new Vector3( 1.5, 2.5, 1.5 ) );
			const c = new Triangle( new Vector3( 1.5, 1.5, 3.5 ), new Vector3( 3.5, 1.5, 1.5 ), new Vector3( 1.5, 1.5, 1.5 ) );
			const d = new Triangle( new Vector3( 1.5, 1.75, 3 ), new Vector3( 3, 1.75, 1.5 ), new Vector3( 1.5, 2.5, 1.5 ) );
			const e = new Triangle( new Vector3( 1.5, 1.8, 3 ), new Vector3( 3, 1.8, 1.5 ), new Vector3( 1.5, 2.5, 1.5 ) );
			const f = new Triangle( new Vector3( 1.5, 2.5, 3 ), new Vector3( 3, 2.5, 1.5 ), new Vector3( 1.5, 2.5, 1.5 ) );

			assert.ok( a.intersectsTriangle( b ), 'Passed!' );
			assert.ok( a.intersectsTriangle( c ), 'Passed!' );
			assert.ok( a.intersectsTriangle( d ), 'Passed!' );
			assert.ok( ! a.intersectsTriangle( e ), 'Passed!' );
			assert.ok( ! a.intersectsTriangle( f ), 'Passed!' );

		} );

		QUnit.test( 'intersectsTriangle matches the reference implementation', ( assert ) => {

			let seed = 1;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;

			const specials = [ 0, - 0, 1, - 1, 0.5, Infinity, - Infinity, NaN, 1e-300, 1e300, - 1e300 ];

			// mostly random coordinates, some on a coarse grid (touching and collinear cases), some special values
			const coordinate = () => {

				const r = random();

				if ( r < 0.05 ) return specials[ Math.floor( random() * specials.length ) ];
				if ( r < 0.35 ) return Math.round( ( random() * 2 - 1 ) * 4 ) / 2;

				return ( random() * 2 - 1 ) * 3;

			};

			const vector = () => new Vector3( coordinate(), coordinate(), coordinate() );

			let intersecting = 0;
			let separated = 0;
			let differences = 0;

			for ( let i = 0; i < 20000; i ++ ) {

				// some boxes are inverted and thus empty
				const box = random() < 0.8 ? new Box3().setFromPoints( [ vector(), vector() ] ) : new Box3( vector(), vector() );
				const triangle = new Triangle( vector(), vector(), vector() );

				const r = random();

				if ( r < 0.1 ) {

					// a degenerate triangle
					triangle.b.copy( triangle.a );

				} else if ( r < 0.3 ) {

					// a triangle within the box
					triangle.a.lerpVectors( box.min, box.max, random() );
					triangle.b.lerpVectors( box.min, box.max, random() );
					triangle.c.lerpVectors( box.min, box.max, random() );

				}

				const expected = intersectsTriangleReference( box, triangle );

				if ( box.intersectsTriangle( triangle ) !== expected ) differences ++;

				if ( expected ) intersecting ++; else separated ++;

			}

			assert.ok( intersecting > 1000 && separated > 1000, 'triangles intersect and miss the boxes (' + intersecting + ' / ' + separated + ')' );
			assert.strictEqual( differences, 0, 'the results are the same as the ones of the reference' );

		} );

		QUnit.test( 'intersectsTriangle does not create arrays of axes', ( assert ) => {

			// the axes were read from arrays that were created for every call
			const fromArray = Vector3.prototype.fromArray;
			let calls = 0;

			Vector3.prototype.fromArray = function ( array, offset ) {

				calls ++;

				return fromArray.call( this, array, offset );

			};

			try {

				const box = new Box3( one3.clone(), two3.clone() );
				const b = new Triangle( new Vector3( 1.5, 1.5, 2.5 ), new Vector3( 2.5, 1.5, 1.5 ), new Vector3( 1.5, 2.5, 1.5 ) );
				const f = new Triangle( new Vector3( 1.5, 2.5, 3 ), new Vector3( 3, 2.5, 1.5 ), new Vector3( 1.5, 2.5, 1.5 ) );

				assert.ok( box.intersectsTriangle( b ), 'the box intersects a triangle' );
				assert.ok( ! box.intersectsTriangle( f ), 'the box does not intersect a triangle' );

			} finally {

				Vector3.prototype.fromArray = fromArray;

			}

			assert.strictEqual( calls, 0, 'no axis is read from an array' );

		} );

		QUnit.test( 'clampPoint', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( one3.clone().negate(), one3.clone() );
			const point = new Vector3();

			a.clampPoint( zero3, point );
			assert.ok( point.equals( zero3 ), 'Passed!' );
			a.clampPoint( one3, point );
			assert.ok( point.equals( zero3 ), 'Passed!' );
			a.clampPoint( one3.clone().negate(), point );
			assert.ok( point.equals( zero3 ), 'Passed!' );

			b.clampPoint( new Vector3( 2, 2, 2 ), point );
			assert.ok( point.equals( one3 ), 'Passed!' );
			b.clampPoint( one3, point );
			assert.ok( point.equals( one3 ), 'Passed!' );
			b.clampPoint( zero3, point );
			assert.ok( point.equals( zero3 ), 'Passed!' );
			b.clampPoint( one3.clone().negate(), point );
			assert.ok( point.equals( one3.clone().negate() ), 'Passed!' );
			b.clampPoint( new Vector3( - 2, - 2, - 2 ), point );
			assert.ok( point.equals( one3.clone().negate() ), 'Passed!' );

		} );

		QUnit.test( 'distanceToPoint', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( one3.clone().negate(), one3.clone() );

			assert.ok( a.distanceToPoint( new Vector3( 0, 0, 0 ) ) == 0, 'Passed!' );
			assert.ok( a.distanceToPoint( new Vector3( 1, 1, 1 ) ) == Math.sqrt( 3 ), 'Passed!' );
			assert.ok( a.distanceToPoint( new Vector3( - 1, - 1, - 1 ) ) == Math.sqrt( 3 ), 'Passed!' );

			assert.ok( b.distanceToPoint( new Vector3( 2, 2, 2 ) ) == Math.sqrt( 3 ), 'Passed!' );
			assert.ok( b.distanceToPoint( new Vector3( 1, 1, 1 ) ) == 0, 'Passed!' );
			assert.ok( b.distanceToPoint( new Vector3( 0, 0, 0 ) ) == 0, 'Passed!' );
			assert.ok( b.distanceToPoint( new Vector3( - 1, - 1, - 1 ) ) == 0, 'Passed!' );
			assert.ok( b.distanceToPoint( new Vector3( - 2, - 2, - 2 ) ) == Math.sqrt( 3 ), 'Passed!' );

		} );

		QUnit.test( 'getBoundingSphere', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), one3.clone() );
			const sphere = new Sphere();

			assert.ok( a.getBoundingSphere( sphere ).equals( new Sphere( zero3, 0 ) ), 'Passed!' );
			assert.ok( b.getBoundingSphere( sphere ).equals( new Sphere( one3.clone().multiplyScalar( 0.5 ), Math.sqrt( 3 ) * 0.5 ) ), 'Passed!' );
			assert.ok( c.getBoundingSphere( sphere ).equals( new Sphere( zero3, Math.sqrt( 12 ) * 0.5 ) ), 'Passed!' );

			const d = new Box3().makeEmpty();
			assert.ok( d.getBoundingSphere( sphere ).isEmpty(), 'Empty box\'s bounding sphere is empty' );

		} );

		QUnit.test( 'intersect', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), one3.clone() );

			assert.ok( a.clone().intersect( a ).equals( a ), 'Passed!' );
			assert.ok( a.clone().intersect( b ).equals( a ), 'Passed!' );
			assert.ok( b.clone().intersect( b ).equals( b ), 'Passed!' );
			assert.ok( a.clone().intersect( c ).equals( a ), 'Passed!' );
			assert.ok( b.clone().intersect( c ).equals( b ), 'Passed!' );
			assert.ok( c.clone().intersect( c ).equals( c ), 'Passed!' );

		} );

		QUnit.test( 'union', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), one3.clone() );

			assert.ok( a.clone().union( a ).equals( a ), 'Passed!' );
			assert.ok( a.clone().union( b ).equals( b ), 'Passed!' );
			assert.ok( a.clone().union( c ).equals( c ), 'Passed!' );
			assert.ok( b.clone().union( c ).equals( c ), 'Passed!' );

		} );

		QUnit.test( 'applyMatrix4', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), one3.clone() );
			const d = new Box3( one3.clone().negate(), zero3.clone() );

			const m = new Matrix4().makeTranslation( 1, - 2, 1 );
			const t1 = new Vector3( 1, - 2, 1 );

			assert.ok( compareBox( a.clone().applyMatrix4( m ), a.clone().translate( t1 ) ), 'Passed!' );
			assert.ok( compareBox( b.clone().applyMatrix4( m ), b.clone().translate( t1 ) ), 'Passed!' );
			assert.ok( compareBox( c.clone().applyMatrix4( m ), c.clone().translate( t1 ) ), 'Passed!' );
			assert.ok( compareBox( d.clone().applyMatrix4( m ), d.clone().translate( t1 ) ), 'Passed!' );

		} );

		QUnit.test( 'applyMatrix4() bounds of the transformed corners', ( assert ) => {

			// the bounds of the eight transformed corners, the definition that applyMatrix4() has to keep
			function corners( box, matrix ) {

				const result = new Box3();

				for ( let i = 0; i < 8; i ++ ) {

					const corner = new Vector3( i & 4 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 1 ? box.max.z : box.min.z );
					result.expandByPoint( corner.applyMatrix4( matrix ) );

				}

				return result;

			}

			const same = ( a, b ) => Object.is( a.min.x, b.min.x ) && Object.is( a.min.y, b.min.y ) && Object.is( a.min.z, b.min.z ) &&
				Object.is( a.max.x, b.max.x ) && Object.is( a.max.y, b.max.y ) && Object.is( a.max.z, b.max.z );

			const box = ( x0, y0, z0, x1, y1, z1 ) => new Box3( new Vector3( x0, y0, z0 ), new Vector3( x1, y1, z1 ) );

			const rotation = new Matrix4().makeRotationX( 0.3 ).multiply( new Matrix4().makeRotationY( - 1.1 ) ).multiply( new Matrix4().makeRotationZ( 2.2 ) );
			rotation.scale( new Vector3( 2, 0.5, - 3 ) ).setPosition( 4, - 5, 6 );

			const shear = new Matrix4().makeShear( 0.5, - 0.25, 2, 0.75, - 1.5, 0.125 );
			const flip = new Matrix4().makeScale( - 1, 1, - 1 );
			const flat = new Matrix4().makeScale( 1, 0, 1 );
			const perspective = new Matrix4().makePerspective( - 1, 1, 1, - 1, 1, 100 );
			const turn = new Matrix4().makeRotationZ( Math.PI / 2 );

			const nan = new Matrix4().makeTranslation( 1, 2, 3 );
			nan.elements[ 5 ] = NaN;

			// an affine matrix with one entry of the last row changed
			const row = ( k, value ) => {

				const matrix = rotation.clone();
				matrix.elements[ k ] = value;
				return matrix;

			};

			const wide = new Matrix4().set(
				2, 2, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			);

			const cases = [
				[ box( - 1, - 2, - 3, 4, 5, 6 ), rotation, 'rotation, scale, mirror and translation' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), shear, 'shear' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), flip, 'mirror' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), flat, 'zero scale' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), turn, 'quarter turn (cos is not exactly zero)' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), perspective, 'perspective' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), row( 3, 0.25 ), 'x in the last row' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), row( 7, 0.25 ), 'y in the last row' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), row( 11, 0.125 ), 'z in the last row' ],
				[ box( - 1, - 2, - 3, 4, 5, 6 ), row( 15, 2 ), 'w that is not one' ],
				[ box( - 0, - 0, - 0, 0, 0, 0 ), new Matrix4().makeScale( - 1, - 2, - 3 ), 'signed zeros' ],
				[ box( 0, 0, 0, 0, 0, 0 ), new Matrix4().makeTranslation( - 0, - 0, - 0 ), 'point at the origin' ],
				[ box( - Infinity, - 1, 0, Infinity, 1, 1 ), rotation, 'infinite bounds' ],
				[ box( 0, 0, 0, Infinity, 1, 1 ), new Matrix4().makeTranslation( 1, 2, 3 ), 'infinite maximum in x (the corners are not finite, the other sums are)' ],
				[ box( 0, 0, 0, 1, Infinity, 1 ), new Matrix4().makeTranslation( 1, 2, 3 ), 'infinite maximum in y' ],
				[ box( 0, 0, 0, 1, 1, Infinity ), new Matrix4().makeScale( 2, 3, 4 ), 'infinite maximum in z' ],
				[ box( - Infinity, 0, 0, 1, 1, 1 ), new Matrix4().makeScale( - 2, 3, 4 ), 'infinite minimum in x and a mirror' ],
				[ box( - 1, - 1, - 1, 1, 1, 1 ), nan, 'NaN in the matrix' ],
				[ box( NaN, 0, 0, 1, 1, 1 ), rotation, 'NaN in the box' ],
				[ box( - 1e308, - 1e308, 0, 1e308, 1e308, 0 ), wide, 'products that overflow to opposite infinities' ],
				[ box( - 1e300, - 1e300, - 1e300, 1e300, 1e300, 1e300 ), new Matrix4().makeScale( 1e10, 1e10, 1e10 ), 'products that overflow to infinity' ]
			];

			for ( const [ source, matrix, name ] of cases ) {

				const actual = source.clone().applyMatrix4( matrix );
				const expected = corners( source, matrix );
				assert.ok( same( actual, expected ), name + ': ' + JSON.stringify( [ actual.min, actual.max ] ) + ' = ' + JSON.stringify( [ expected.min, expected.max ] ) );

			}

			// random boxes and matrices, bit for bit, also for non affine matrices
			let seed = 4242;
			const random = () => {

				seed = ( seed * 1664525 + 1013904223 ) >>> 0;
				return seed / 4294967296 - 0.5;

			};

			let mismatches = 0;

			for ( let i = 0; i < 2000; i ++ ) {

				const scale = i % 2 ? 200 : 2;
				const b = new Box3().setFromPoints( [
					new Vector3( random() * scale, random() * scale, random() * scale ),
					new Vector3( random() * scale, random() * scale, random() * scale )
				] );

				const m = new Matrix4();
				const e = m.elements;

				for ( let k = 0; k < 16; k ++ ) e[ k ] = random() * scale;

				if ( i % 4 !== 0 ) {

					// affine: the last row is ( 0, 0, 0, 1 )
					e[ 3 ] = 0; e[ 7 ] = 0; e[ 11 ] = 0; e[ 15 ] = 1;

				}

				// axis aligned: only the diagonal and the translation are left
				if ( i % 8 === 1 ) for ( const k of [ 1, 2, 4, 6, 8, 9 ] ) e[ k ] = 0;

				if ( ! same( b.clone().applyMatrix4( m ), corners( b, m ) ) ) mismatches ++;

			}

			assert.strictEqual( mismatches, 0, 'random boxes and matrices: no bound differs from the transformed corners' );

			// the same with a few special values: bounds that are not finite, coefficients that are zero, NaN, or that overflow
			const special = [ 0, - 0, Infinity, - Infinity, NaN, 1e308, - 1e308 ];
			const plain = [ 1, - 1, 2, - 0.5, 0, 3, 0.25 ];

			let specialMismatches = 0;

			for ( let i = 0; i < 6000; i ++ ) {

				// six bounds, nine matrix entries and three entries of the translation
				const values = [];

				for ( let k = 0; k < 18; k ++ ) values.push( k < 6 ? random() * 8 : plain[ Math.floor( ( random() + 0.5 ) * plain.length ) ] );

				const n = 1 + ( i % 3 === 0 ? 1 : 0 );

				for ( let k = 0; k < n; k ++ ) values[ Math.floor( ( random() + 0.5 ) * 18 ) ] = special[ Math.floor( ( random() + 0.5 ) * special.length ) ];

				const b = new Box3( new Vector3( Math.min( values[ 0 ], values[ 3 ] ), Math.min( values[ 1 ], values[ 4 ] ), Math.min( values[ 2 ], values[ 5 ] ) ), new Vector3( Math.max( values[ 0 ], values[ 3 ] ), Math.max( values[ 1 ], values[ 4 ] ), Math.max( values[ 2 ], values[ 5 ] ) ) );

				// Math.min() and Math.max() spread NaN, the bounds above are put in place by hand where a value is not a number
				for ( let k = 0; k < 3; k ++ ) {

					if ( Number.isNaN( values[ k ] ) || Number.isNaN( values[ k + 3 ] ) ) {

						b.min.setComponent( k, values[ k ] );
						b.max.setComponent( k, values[ k + 3 ] );

					}

				}

				const m = new Matrix4().set(
					values[ 6 ], values[ 9 ], values[ 12 ], values[ 15 ],
					values[ 7 ], values[ 10 ], values[ 13 ], values[ 16 ],
					values[ 8 ], values[ 11 ], values[ 14 ], values[ 17 ],
					0, 0, 0, 1
				);

				if ( ! same( b.clone().applyMatrix4( m ), corners( b, m ) ) ) specialMismatches ++;

			}

			assert.strictEqual( specialMismatches, 0, 'random boxes and matrices with special values: no bound differs from the transformed corners' );

			// an empty box stays empty
			assert.ok( new Box3().applyMatrix4( rotation ).isEmpty(), 'empty box' );

		} );

		QUnit.test( 'translate', ( assert ) => {

			const a = new Box3( zero3.clone(), zero3.clone() );
			const b = new Box3( zero3.clone(), one3.clone() );
			const c = new Box3( one3.clone().negate(), zero3.clone() );

			assert.ok( a.clone().translate( one3 ).equals( new Box3( one3, one3 ) ), 'Passed!' );
			assert.ok( a.clone().translate( one3 ).translate( one3.clone().negate() ).equals( a ), 'Passed!' );
			assert.ok( c.clone().translate( one3 ).equals( b ), 'Passed!' );
			assert.ok( b.clone().translate( one3.clone().negate() ).equals( c ), 'Passed!' );

		} );

		QUnit.test( 'equals', ( assert ) => {

			let a = new Box3();
			let b = new Box3();
			assert.ok( b.equals( a ), 'Passed!' );
			assert.ok( a.equals( b ), 'Passed!' );

			a = new Box3( one3, two3 );
			b = new Box3( one3, two3 );
			assert.ok( b.equals( a ), 'Passed!' );
			assert.ok( a.equals( b ), 'Passed!' );

			a = new Box3( one3, two3 );
			b = a.clone();
			assert.ok( b.equals( a ), 'Passed!' );
			assert.ok( a.equals( b ), 'Passed!' );

			a = new Box3( one3, two3 );
			b = new Box3( one3, one3 );
			assert.ok( ! b.equals( a ), 'Passed!' );
			assert.ok( ! a.equals( b ), 'Passed!' );

			a = new Box3();
			b = new Box3( one3, one3 );
			assert.ok( ! b.equals( a ), 'Passed!' );
			assert.ok( ! a.equals( b ), 'Passed!' );

		} );

	} );

} );
