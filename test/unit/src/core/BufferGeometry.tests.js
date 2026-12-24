import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';

import {
	BufferAttribute,
	Float16BufferAttribute,
	Float32BufferAttribute,
	Int16BufferAttribute,
	Uint16BufferAttribute,
	Uint32BufferAttribute
} from '../../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { Vector2 } from '../../../../src/math/Vector2.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Matrix3 } from '../../../../src/math/Matrix3.js';
import { Quaternion } from '../../../../src/math/Quaternion.js';
import { Sphere } from '../../../../src/math/Sphere.js';
import { x, y, z } from '../../utils/math-constants.js';
import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';
import { StaticDrawUsage, FloatType } from '../../../../src/constants.js';
import { getConsoleFunction, setConsoleFunction } from '../../../../src/utils.js';

const DegToRad = Math.PI / 180;

function arraysIdentical( a, b ) {

	if ( a.length !== b.length ) return false;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( ! Object.is( a[ i ], b[ i ] ) ) return false;

	}

	return true;

}

// A bumpy grid of triangles, either with shared vertices or as unconnected triangles. The positions are
// stored as a plain Float32 attribute or interleaved with uvs, which can only be read via the accessors.

function createGridGeometry( size, indexed, interleaved ) {

	const grid = [];

	for ( let j = 0; j <= size; j ++ ) {

		for ( let i = 0; i <= size; i ++ ) {

			grid.push( i + 0.1 * Math.sin( 7 * j ), 0.5 * Math.sin( i * 1.3 ) * Math.cos( j * 0.7 ), j + 0.1 * Math.cos( 5 * i ) );

		}

	}

	const indices = [];

	for ( let j = 0; j < size; j ++ ) {

		for ( let i = 0; i < size; i ++ ) {

			const a = j * ( size + 1 ) + i, b = a + 1, c = a + size + 1, d = c + 1;

			indices.push( a, c, b, b, c, d );

		}

	}

	let vertices = grid;

	if ( indexed === false ) {

		vertices = [];

		for ( const index of indices ) vertices.push( grid[ index * 3 ], grid[ index * 3 + 1 ], grid[ index * 3 + 2 ] );

	}

	const geometry = new BufferGeometry();

	if ( interleaved ) {

		const count = vertices.length / 3;
		const data = new Float32Array( count * 5 );

		for ( let i = 0; i < count; i ++ ) data.set( [ vertices[ i * 3 ], vertices[ i * 3 + 1 ], vertices[ i * 3 + 2 ], 0.5, 0.25 ], i * 5 );

		geometry.setAttribute( 'position', new InterleavedBufferAttribute( new InterleavedBuffer( data, 5 ), 3, 0 ) );

	} else {

		geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( vertices ), 3 ) );

	}

	if ( indexed ) geometry.setIndex( indices );

	return geometry;

}

function bufferAttributeEquals( a, b, tolerance ) {

	tolerance = tolerance || 0.0001;

	if ( a.count !== b.count || a.itemSize !== b.itemSize ) {

		return false;

	}

	for ( let i = 0, il = a.count * a.itemSize; i < il; i ++ ) {

		const delta = Math.abs( a.array[ i ] - b.array[ i ] );
		if ( delta > tolerance ) {

			return false;

		}

	}

	return true;

}

function getBBForVertices( vertices ) {

	const geometry = new BufferGeometry();

	geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( vertices ), 3 ) );
	geometry.computeBoundingBox();

	return geometry.boundingBox;

}

function getBSForVertices( vertices ) {

	const geometry = new BufferGeometry();

	geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( vertices ), 3 ) );
	geometry.computeBoundingSphere();

	return geometry.boundingSphere;

}

function getNormalsForVertices( vertices, assert ) {

	const geometry = new BufferGeometry();

	geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( vertices ), 3 ) );

	geometry.computeVertexNormals();

	assert.ok( geometry.attributes.normal !== undefined, 'normal attribute was created' );

	return geometry.attributes.normal.array;

}

export default QUnit.module( 'Core', () => {

	QUnit.module( 'BufferGeometry', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new BufferGeometry();
			assert.strictEqual(
				object instanceof EventDispatcher, true,
				'BufferGeometry extends from EventDispatcher'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new BufferGeometry();
			assert.ok( object, 'Can instantiate a BufferGeometry.' );

		} );

		// PROPERTIES

		QUnit.test( 'type', ( assert ) => {

			const object = new BufferGeometry();
			assert.ok(
				object.type === 'BufferGeometry',
				'BufferGeometry.type should be BufferGeometry'
			);

		} );

		// PUBLIC
		QUnit.test( 'isBufferGeometry', ( assert ) => {

			const object = new BufferGeometry();
			assert.ok(
				object.isBufferGeometry,
				'BufferGeometry.isBufferGeometry should be true'
			);

		} );

		QUnit.test( 'setIndex/getIndex', ( assert ) => {

			const a = new BufferGeometry();
			const uint16 = [ 1, 2, 3 ];
			const uint32 = [ 65535, 65536, 65537 ];
			const str = 'foo';

			a.setIndex( uint16 );
			assert.ok( a.getIndex() instanceof Uint16BufferAttribute, 'Index has the right type' );
			assert.deepEqual( a.getIndex().array, new Uint16Array( uint16 ), 'Small index gets stored correctly' );

			a.setIndex( uint32 );
			assert.ok( a.getIndex() instanceof Uint32BufferAttribute, 'Index has the right type' );
			assert.deepEqual( a.getIndex().array, new Uint32Array( uint32 ), 'Large index gets stored correctly' );

			a.setIndex( str );
			assert.strictEqual( a.getIndex(), str, 'Weird index gets stored correctly' );

		} );

		QUnit.test( 'set / delete Attribute', ( assert ) => {

			const geometry = new BufferGeometry();
			const attributeName = 'position';

			assert.ok( geometry.attributes[ attributeName ] === undefined, 'no attribute defined' );

			geometry.setAttribute( attributeName, new BufferAttribute( new Float32Array( [ 1, 2, 3 ], 1 ) ) );

			assert.ok( geometry.attributes[ attributeName ] !== undefined, 'attribute is defined' );

			geometry.deleteAttribute( attributeName );

			assert.ok( geometry.attributes[ attributeName ] === undefined, 'no attribute defined' );

		} );

		QUnit.test( 'addGroup', ( assert ) => {

			const a = new BufferGeometry();
			const expected = [
				{
					start: 0,
					count: 1,
					materialIndex: 0
				},
				{
					start: 1,
					count: 2,
					materialIndex: 2
				}
			];

			a.addGroup( 0, 1, 0 );
			a.addGroup( 1, 2, 2 );

			assert.deepEqual( a.groups, expected, 'Check groups were stored correctly and in order' );

			a.clearGroups();
			assert.strictEqual( a.groups.length, 0, 'Check groups were deleted correctly' );

		} );

		QUnit.test( 'setDrawRange', ( assert ) => {

			const a = new BufferGeometry();

			a.setDrawRange( 1.0, 7 );

			assert.deepEqual( a.drawRange, {
				start: 1,
				count: 7
			}, 'Check draw range was stored correctly' );

		} );

		QUnit.test( 'applyMatrix4', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( 6 ), 3 ) );

			const matrix = new Matrix4().set(
				1, 0, 0, 1.5,
				0, 1, 0, - 2,
				0, 0, 1, 3,
				0, 0, 0, 1
			);
			geometry.applyMatrix4( matrix );

			const position = geometry.attributes.position.array;
			const m = matrix.elements;
			assert.ok( position[ 0 ] === m[ 12 ] && position[ 1 ] === m[ 13 ] && position[ 2 ] === m[ 14 ], 'position was extracted from matrix' );
			assert.ok( position[ 3 ] === m[ 12 ] && position[ 4 ] === m[ 13 ] && position[ 5 ] === m[ 14 ], 'position was extracted from matrix twice' );
			assert.ok( geometry.attributes.position.version === 1, 'version was increased during update' );

		} );

		QUnit.test( 'applyQuaternion', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ) );

			const q = new Quaternion( 0.5, 0.5, 0.5, 0.5 );
			geometry.applyQuaternion( q );

			const pos = geometry.attributes.position.array;

			// geometry was rotated around the (1, 1, 1) axis.
			assert.ok( pos[ 0 ] === 3 && pos[ 1 ] === 1 && pos[ 2 ] === 2 &&
				pos[ 3 ] === 6 && pos[ 4 ] === 4 && pos[ 5 ] === 5, 'vertices were rotated properly' );

		} );

		QUnit.test( 'rotateX/Y/Z', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ) );

			const pos = geometry.attributes.position.array;

			geometry.rotateX( 180 * DegToRad );

			// object was rotated around x so all items should be flipped but the x ones
			assert.ok( pos[ 0 ] === 1 && pos[ 1 ] === - 2 && pos[ 2 ] === - 3 &&
				pos[ 3 ] === 4 && pos[ 4 ] === - 5 && pos[ 5 ] === - 6, 'vertices were rotated around x by 180 degrees' );

			geometry.rotateY( 180 * DegToRad );

			// vertices were rotated around y so all items should be flipped again but the y ones
			assert.ok( pos[ 0 ] === - 1 && pos[ 1 ] === - 2 && pos[ 2 ] === 3 &&
				pos[ 3 ] === - 4 && pos[ 4 ] === - 5 && pos[ 5 ] === 6, 'vertices were rotated around y by 180 degrees' );

			geometry.rotateZ( 180 * DegToRad );

			// vertices were rotated around z so all items should be flipped again but the z ones
			assert.ok( pos[ 0 ] === 1 && pos[ 1 ] === 2 && pos[ 2 ] === 3 &&
				pos[ 3 ] === 4 && pos[ 4 ] === 5 && pos[ 5 ] === 6, 'vertices were rotated around z by 180 degrees' );

		} );

		QUnit.test( 'translate', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ) );

			const pos = geometry.attributes.position.array;

			geometry.translate( 10, 20, 30 );

			assert.ok( pos[ 0 ] === 11 && pos[ 1 ] === 22 && pos[ 2 ] === 33 &&
				pos[ 3 ] === 14 && pos[ 4 ] === 25 && pos[ 5 ] === 36, 'vertices were translated' );

		} );

		QUnit.test( 'scale', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ - 1, - 1, - 1, 2, 2, 2 ] ), 3 ) );

			const pos = geometry.attributes.position.array;

			geometry.scale( 1, 2, 3 );

			assert.ok( pos[ 0 ] === - 1 && pos[ 1 ] === - 2 && pos[ 2 ] === - 3 &&
				pos[ 3 ] === 2 && pos[ 4 ] === 4 && pos[ 5 ] === 6, 'vertices were scaled' );

		} );

		QUnit.test( 'lookAt', ( assert ) => {

			const a = new BufferGeometry();
			const vertices = new Float32Array( [
				- 1.0, - 1.0, 1.0,
				1.0, - 1.0, 1.0,
				1.0, 1.0, 1.0,

				1.0, 1.0, 1.0,
				- 1.0, 1.0, 1.0,
				- 1.0, - 1.0, 1.0
			] );
			a.setAttribute( 'position', new BufferAttribute( vertices, 3 ) );

			const sqrt = Math.sqrt( 2 );
			const expected = new BufferAttribute( new Float32Array( [
				1, 0, - sqrt,
				- 1, 0, - sqrt,
				- 1, sqrt, 0,

				- 1, sqrt, 0,
				1, sqrt, 0,
				1, 0, - sqrt
			] ), 3 );

			a.lookAt( new Vector3( 0, 1, - 1 ) );

			assert.ok( bufferAttributeEquals( a.attributes.position, expected ), 'Rotation is correct' );

		} );

		QUnit.test( 'center', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [
				- 1, - 1, - 1,
				1, 1, 1,
				4, 4, 4
			] ), 3 ) );

			geometry.center();

			const pos = geometry.attributes.position.array;

			// the boundingBox should go from (-1, -1, -1) to (4, 4, 4) so it has a size of (5, 5, 5)
			// after centering it the vertices should be placed between (-2.5, -2.5, -2.5) and (2.5, 2.5, 2.5)
			assert.ok( pos[ 0 ] === - 2.5 && pos[ 1 ] === - 2.5 && pos[ 2 ] === - 2.5 &&
				pos[ 3 ] === - 0.5 && pos[ 4 ] === - 0.5 && pos[ 5 ] === - 0.5 &&
				pos[ 6 ] === 2.5 && pos[ 7 ] === 2.5 && pos[ 8 ] === 2.5, 'vertices were replaced by boundingBox dimensions' );

		} );

		QUnit.test( 'setFromPoints', ( assert ) => {

			const geometry = new BufferGeometry().setFromPoints( [ new Vector3( 1, 2, 3 ), new Vector2( 4, 5 ) ] );
			const position = geometry.getAttribute( 'position' );

			assert.ok( position.array instanceof Float32Array && position.itemSize === 3, 'The first call creates a Float32 position attribute with three components' );
			assert.deepEqual( Array.from( position.array ), [ 1, 2, 3, 4, 5, 0 ], 'A point without z gets 0' );

			const version = position.version;

			geometry.setFromPoints( [ new Vector3( 6, 7, 8 ) ] );

			assert.strictEqual( geometry.getAttribute( 'position' ), position, 'A later call writes into the position attribute' );
			assert.deepEqual( Array.from( position.array ), [ 6, 7, 8, 4, 5, 0 ], 'The vertices after the last point keep their values' );
			assert.strictEqual( position.version, version + 1, 'The attribute is uploaded again' );

		} );

		QUnit.test( 'setFromPoints - the same values as the accessors in every kind of position attribute', ( assert ) => {

			// the values that a typed array stores differently from a number, and points without z
			const points = [
				new Vector3( 1.5, - 2.25, 3.125 ),
				new Vector2( 0.1, 0.2 ),
				new Vector3( - 0, 0.3, - 0 ),
				new Vector3( NaN, Infinity, - Infinity ),
				new Vector3( 1e40, - 1e-50, 16777217 ),
				new Vector3( 0.5, 0.25, NaN ),
				new Vector3( 300, - 300, 0.5 ),
				new Vector3( 0.123456789, 1 / 3, - 2 / 3 )
			];

			const attributes = {
				'Float32': count => new Float32BufferAttribute( new Float32Array( count * 3 ).fill( 7 ), 3 ),
				'normalized Float32': count => new BufferAttribute( new Float32Array( count * 3 ).fill( 7 ), 3, true ),
				'Float16': count => new Float16BufferAttribute( new Array( count * 3 ).fill( 7 ), 3 ),
				'Float64': count => new BufferAttribute( new Float64Array( count * 3 ).fill( 7 ), 3 ),
				'Int16': count => new Int16BufferAttribute( new Int16Array( count * 3 ).fill( 7 ), 3 ),
				'normalized Int16': count => new Int16BufferAttribute( new Int16Array( count * 3 ).fill( 7 ), 3, true ),
				'Uint16': count => new Uint16BufferAttribute( new Uint16Array( count * 3 ).fill( 7 ), 3 ),
				'Float32 with four components': count => new Float32BufferAttribute( new Float32Array( count * 4 ).fill( 7 ), 4 ),
				'interleaved Float32': count => new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( count * 5 ).fill( 7 ), 5 ), 3, 1 )
			};

			const read = ( attribute ) => attribute.isInterleavedBufferAttribute === true ? attribute.data.array : attribute.array;

			const consoleFunction = getConsoleFunction();
			let warnings = 0;

			setConsoleFunction( () => warnings ++ );

			try {

				// as many vertices as points, more vertices than points, fewer vertices than points
				for ( const count of [ points.length, points.length + 3, points.length - 3 ] ) {

					for ( const name in attributes ) {

						const message = name + ' with ' + count + ' vertices: ';
						const expected = attributes[ name ]( count );
						const actual = attributes[ name ]( count );

						// the same loop with the accessors, the vertices that no point reaches stay as they are
						for ( let i = 0, l = Math.min( points.length, count ); i < l; i ++ ) {

							expected.setXYZ( i, points[ i ].x, points[ i ].y, points[ i ].z || 0 );

						}

						const geometry = new BufferGeometry();
						geometry.setAttribute( 'position', actual );

						const version = actual.isInterleavedBufferAttribute === true ? actual.data.version : actual.version;
						warnings = 0;

						assert.strictEqual( geometry.setFromPoints( points ), geometry, message + 'returns the geometry' );

						assert.ok( arraysIdentical( read( actual ), read( expected ) ), message + 'same values as the accessors' );
						assert.strictEqual( warnings, count < points.length ? 1 : 0, message + 'warns when the buffer is too small' );
						assert.strictEqual( ( actual.isInterleavedBufferAttribute === true ? actual.data.version : actual.version ), version + 1, message + 'is uploaded again' );

					}

				}

			} finally {

				setConsoleFunction( consoleFunction );

			}

		} );

		QUnit.test( 'setFromPoints - a Float32 position attribute is written without the accessors', ( assert ) => {

			const points = [ new Vector3( 1, 2, 3 ), new Vector3( 4, 5, 6 ), new Vector3( 7, 8, 9 ) ];
			const accessors = [ 'setX', 'setY', 'setZ', 'setXY', 'setXYZ', 'setXYZW' ];

			const calls = ( attribute ) => {

				let count = 0;

				for ( const method of accessors ) {

					const original = attribute[ method ];

					attribute[ method ] = function () {

						count ++;

						return original.apply( this, arguments );

					};

				}

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', attribute );
				geometry.setFromPoints( points );

				return count;

			};

			assert.strictEqual( calls( new Float32BufferAttribute( 9, 3 ) ), 0, 'Float32 does not call the accessors' );
			assert.strictEqual( calls( new BufferAttribute( new Float32Array( 9 ), 3, true ) ), 0, 'normalized Float32 does not call the accessors' );

			assert.strictEqual( calls( new BufferAttribute( new Float64Array( 9 ), 3 ) ), 3, 'Float64 still goes through the accessors' );
			assert.strictEqual( calls( new Int16BufferAttribute( new Int16Array( 9 ), 3, true ) ), 3, 'normalized Int16 still goes through the accessors' );
			assert.strictEqual( calls( new Float32BufferAttribute( 12, 4 ) ), 3, 'Float32 with four components still goes through the accessors' );
			assert.strictEqual( calls( new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 12 ), 4 ), 3, 0 ) ), 3, 'an interleaved attribute still goes through the accessors' );

		} );

		QUnit.test( 'computeBoundingBox', ( assert ) => {

			let bb = getBBForVertices( [ - 1, - 2, - 3, 13, - 2, - 3.5, - 1, - 20, 0, - 4, 5, 6 ] );

			assert.ok( bb.min.x === - 4 && bb.min.y === - 20 && bb.min.z === - 3.5, 'min values are set correctly' );
			assert.ok( bb.max.x === 13 && bb.max.y === 5 && bb.max.z === 6, 'max values are set correctly' );

			bb = getBBForVertices( [ - 1, - 1, - 1 ] );

			assert.ok( bb.min.x === bb.max.x && bb.min.y === bb.max.y && bb.min.z === bb.max.z, 'since there is only one vertex, max and min are equal' );
			assert.ok( bb.min.x === - 1 && bb.min.y === - 1 && bb.min.z === - 1, 'since there is only one vertex, min and max are this vertex' );

		} );

		QUnit.test( 'computeBoundingSphere', ( assert ) => {

			let bs = getBSForVertices( [ - 10, 0, 0, 10, 0, 0 ] );

			assert.ok( bs.radius === 10, 'radius is equal to deltaMinMax / 2' );
			assert.ok( bs.center.x === 0 && bs.center.y === 0 && bs.center.y === 0, 'bounding sphere is at ( 0, 0, 0 )' );

			bs = getBSForVertices( [ - 5, 11, - 3, 5, - 11, 3 ] );
			const radius = new Vector3( 5, 11, 3 ).length();

			assert.ok( bs.radius === radius, 'radius is equal to directionLength' );
			assert.ok( bs.center.x === 0 && bs.center.y === 0 && bs.center.y === 0, 'bounding sphere is at ( 0, 0, 0 )' );

		} );

		QUnit.test( 'computeBoundingBox - Float16', ( assert ) => {

			const vertices = [ - 1, - 2, - 3, 13, - 2, - 3.5, - 1, - 20, 0, - 4, 5, 6 ];
			const geometry = new BufferGeometry();

			geometry.setAttribute( 'position', new Float16BufferAttribute( vertices, 3 ) );
			geometry.computeBoundingBox();

			let bb = geometry.boundingBox;

			assert.ok( bb.min.x === - 4 && bb.min.y === - 20 && bb.min.z === - 3.5, 'min values are set correctly' );
			assert.ok( bb.max.x === 13 && bb.max.y === 5 && bb.max.z === 6, 'max values are set correctly' );

			bb = getBBForVertices( [ - 1, - 1, - 1 ] );

			assert.ok( bb.min.x === bb.max.x && bb.min.y === bb.max.y && bb.min.z === bb.max.z, 'since there is only one vertex, max and min are equal' );
			assert.ok( bb.min.x === - 1 && bb.min.y === - 1 && bb.min.z === - 1, 'since there is only one vertex, min and max are this vertex' );

		} );

		QUnit.test( 'computeBoundingSphere - Float16', ( assert ) => {

			const vertices = [ - 10, 0, 0, 10, 0, 0 ];
			const geometry = new BufferGeometry();

			geometry.setAttribute( 'position', new Float16BufferAttribute( vertices, 3 ) );
			geometry.computeBoundingSphere();

			let bs = geometry.boundingSphere;

			assert.ok( bs.radius === 10, 'radius is equal to deltaMinMax / 2' );
			assert.ok( bs.center.x === 0 && bs.center.y === 0 && bs.center.y === 0, 'bounding sphere is at ( 0, 0, 0 )' );

			bs = getBSForVertices( [ - 5, 11, - 3, 5, - 11, 3 ] );
			const radius = new Vector3( 5, 11, 3 ).length();

			assert.ok( bs.radius === radius, 'radius is equal to directionLength' );
			assert.ok( bs.center.x === 0 && bs.center.y === 0 && bs.center.y === 0, 'bounding sphere is at ( 0, 0, 0 )' );

		} );

		QUnit.test( 'computeBoundingBox/computeBoundingSphere - read the same bounds from every kind of attribute', ( assert ) => {

			const identical = ( a, b ) => a.length === b.length && a.every( ( value, i ) => Object.is( value, b[ i ] ) );

			// the bounds that the accessors of the position attribute give
			const reference = ( position ) => {

				const point = new Vector3();
				const min = new Vector3( Infinity, Infinity, Infinity );
				const max = new Vector3( - Infinity, - Infinity, - Infinity );

				for ( let i = 0; i < position.count; i ++ ) {

					point.fromBufferAttribute( position, i );
					min.min( point );
					max.max( point );

				}

				const center = new Vector3().addVectors( min, max ).multiplyScalar( 0.5 );
				let radiusSq = 0;

				for ( let i = 0; i < position.count; i ++ ) {

					point.fromBufferAttribute( position, i );
					radiusSq = Math.max( radiusSq, center.distanceToSquared( point ) );

				}

				return [ ...min.toArray(), ...max.toArray(), ...center.toArray(), Math.sqrt( radiusSq ) ];

			};

			let seed = 3;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 - 0.5;

			const floats = new Float32Array( 3 * 400 ).map( () => random() * 100 );
			const positions = {
				'float32': new BufferAttribute( floats, 3 ),
				'float32 with a NaN': new BufferAttribute( floats.slice().fill( NaN, 301, 302 ), 3 ),
				'float32 with infinities and -0': new BufferAttribute( floats.slice().fill( Infinity, 40, 41 ).fill( - 0, 80, 81 ).fill( - Infinity, 400, 401 ), 3 ),
				'float32 with values left over at the end': new BufferAttribute( floats.slice( 0, 3 * 100 + 2 ), 3 ),
				'interleaved float32': new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 8 * 400 ).map( () => random() * 100 ), 8 ), 3, 2 ),
				'normalized float32': new BufferAttribute( floats, 3, true ),
				'float64': new BufferAttribute( new Float64Array( floats ), 3 ),
				'uint16': new Uint16BufferAttribute( new Uint16Array( 3 * 400 ).map( () => ( random() + 0.5 ) * 60000 ), 3 ),
				'normalized int16': new Int16BufferAttribute( new Int16Array( 3 * 400 ).map( () => random() * 60000 ), 3, true )
			};

			// the positions with a NaN make the computation report an error, on purpose
			const consoleFunction = getConsoleFunction();
			setConsoleFunction( () => {} );

			for ( const name in positions ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', positions[ name ] );
				geometry.computeBoundingBox();
				geometry.computeBoundingSphere();

				const { min, max } = geometry.boundingBox;
				const { center, radius } = geometry.boundingSphere;

				assert.ok( identical( [ ...min.toArray(), ...max.toArray(), ...center.toArray(), radius ], reference( positions[ name ] ) ), name + ': same box and sphere as the accessors' );

			}

			setConsoleFunction( consoleFunction );

			// the morph targets are still taken into account, absolute and relative to the position
			for ( const morphTargetsRelative of [ false, true ] ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ - 1, 0, 0, 1, 0, 0 ] ), 3 ) );
				geometry.morphAttributes.position = [ new BufferAttribute( new Float32Array( [ 0, 5, 0, 0, 0, 0 ] ), 3 ) ];
				geometry.morphTargetsRelative = morphTargetsRelative;
				geometry.computeBoundingBox();
				geometry.computeBoundingSphere();

				assert.strictEqual( geometry.boundingBox.max.y, 5, 'morphTargetsRelative ' + morphTargetsRelative + ': the box contains the morph target' );
				assert.ok( geometry.boundingSphere.radius >= 2.5, 'morphTargetsRelative ' + morphTargetsRelative + ': the sphere contains the morph target' );

			}

		} );

		QUnit.test( 'applyMatrix4 - transforms positions, normals and tangents like the accessors do', ( assert ) => {

			const matrix = new Matrix4().compose( new Vector3( 1, - 2, 3 ), new Quaternion( 0.3, 0.2, 0.1, 0.9 ).normalize(), new Vector3( 1.5, 0.5, 2 ) );
			const count = 200;

			const create = () => {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( 3 * count ).map( ( _, i ) => ( ( i * 7919 ) % 2000 ) / 10 - 100 ), 3 ) );
				geometry.setAttribute( 'normal', new BufferAttribute( new Float32Array( 3 * count ).map( ( _, i ) => ( ( i * 104729 ) % 200 ) / 100 - 1 ), 3 ) );
				geometry.setAttribute( 'tangent', new BufferAttribute( new Float32Array( 4 * count ).map( ( _, i ) => ( ( i * 1299709 ) % 200 ) / 100 - 1 ), 4 ) );
				return geometry;

			};

			// the same transformation written with the accessors
			const expected = create();
			const v = new Vector3();
			const normalMatrix = new Matrix3().getNormalMatrix( matrix );

			const transforms = {
				position: v => v.applyMatrix4( matrix ),
				normal: v => v.applyNormalMatrix( normalMatrix ),
				tangent: v => v.transformDirection( matrix )
			};

			for ( const name in transforms ) {

				const attribute = expected.attributes[ name ];
				const apply = transforms[ name ];

				for ( let i = 0; i < count; i ++ ) {

					apply( v.fromBufferAttribute( attribute, i ) );
					attribute.setXYZ( i, v.x, v.y, v.z );

				}

			}

			const geometry = create().applyMatrix4( matrix );

			for ( const name of [ 'position', 'normal', 'tangent' ] ) {

				const actual = geometry.attributes[ name ].array;

				assert.ok( actual.every( ( value, i ) => Object.is( value, expected.attributes[ name ].array[ i ] ) ), name + ': same values as the accessors' );

			}

			geometry.computeBoundingSphere();
			const sphere = geometry.boundingSphere.clone();
			geometry.translate( 10, 0, 0 ).computeBoundingSphere();
			assert.ok( Math.abs( geometry.boundingSphere.center.x - sphere.center.x - 10 ) < 1e-3, 'translate() moves the bounding sphere' );

			// bounds that are computed already are updated by a transformation
			const bounded = create();
			bounded.computeBoundingBox();
			bounded.computeBoundingSphere();
			bounded.applyMatrix4( matrix );
			const box = bounded.boundingBox.clone();
			bounded.computeBoundingBox();
			assert.ok( box.equals( bounded.boundingBox ), 'The bounding box follows the transformation' );

		} );

		QUnit.test( 'computeVertexNormals', ( assert ) => {

			// get normals for a counter clockwise created triangle
			let normals = getNormalsForVertices( [ - 1, 0, 0, 1, 0, 0, 0, 1, 0 ], assert );

			assert.ok( normals[ 0 ] === 0 && normals[ 1 ] === 0 && normals[ 2 ] === 1,
				'first normal is pointing to screen since the triangle was created counter clockwise' );

			assert.ok( normals[ 3 ] === 0 && normals[ 4 ] === 0 && normals[ 5 ] === 1,
				'second normal is pointing to screen since the triangle was created counter clockwise' );

			assert.ok( normals[ 6 ] === 0 && normals[ 7 ] === 0 && normals[ 8 ] === 1,
				'third normal is pointing to screen since the triangle was created counter clockwise' );

			// get normals for a clockwise created triangle
			normals = getNormalsForVertices( [ 1, 0, 0, - 1, 0, 0, 0, 1, 0 ], assert );

			assert.ok( normals[ 0 ] === 0 && normals[ 1 ] === 0 && normals[ 2 ] === - 1,
				'first normal is pointing to screen since the triangle was created clockwise' );

			assert.ok( normals[ 3 ] === 0 && normals[ 4 ] === 0 && normals[ 5 ] === - 1,
				'second normal is pointing to screen since the triangle was created clockwise' );

			assert.ok( normals[ 6 ] === 0 && normals[ 7 ] === 0 && normals[ 8 ] === - 1,
				'third normal is pointing to screen since the triangle was created clockwise' );

			normals = getNormalsForVertices( [ 0, 0, 1, 0, 0, - 1, 1, 1, 0 ], assert );

			// the triangle is rotated by 45 degrees to the right so the normals of the three vertices
			// should point to (1, -1, 0).normalized(). The simplest solution is to check against a normalized
			// vector (1, -1, 0) but you will get calculation errors because of floating calculations so another
			// valid technique is to create a vector which stands in 90 degrees to the normals and calculate the
			// dot product which is the cos of the angle between them. This should be < floating calculation error
			// which can be taken from Number.EPSILON
			const direction = new Vector3( 1, 1, 0 ).normalize(); // a vector which should have 90 degrees difference to normals
			const difference = direction.dot( new Vector3( normals[ 0 ], normals[ 1 ], normals[ 2 ] ) );
			assert.ok( difference < Number.EPSILON, 'normal is equal to reference vector' );

			// get normals for a line should be NAN because you need min a triangle to calculate normals
			normals = getNormalsForVertices( [ 1, 0, 0, - 1, 0, 0 ], assert );
			for ( let i = 0; i < normals.length; i ++ ) {

				assert.ok( ! normals[ i ], 'normals can\'t be calculated which is good' );

			}

		} );

		QUnit.test( 'computeVertexNormals (indexed)', ( assert ) => {

			const sqrt = 0.5 * Math.sqrt( 2 );
			const normal = new BufferAttribute( new Float32Array( [
				- 1, 0, 0, - 1, 0, 0, - 1, 0, 0,
				sqrt, sqrt, 0, sqrt, sqrt, 0, sqrt, sqrt, 0
			] ), 3 );
			const position = new BufferAttribute( new Float32Array( [
				0.5, 0.5, 0.5, 0.5, 0.5, - 0.5, 0.5, - 0.5, 0.5,
				0.5, - 0.5, - 0.5, - 0.5, 0.5, - 0.5, - 0.5, 0.5, 0.5
			] ), 3 );
			// the index buffer defines the same two triangles but in counter-clockwise order,
			// which should result in flipped normals.
			const flippedNormals = normal.clone().applyMatrix4( new Matrix4().makeScale( - 1, - 1, - 1 ) );
			const index = new BufferAttribute( new Uint16Array( [
				0, 2, 1, 3, 5, 4
			] ), 1 );

			let a = new BufferGeometry();
			a.setAttribute( 'position', position );
			a.computeVertexNormals();
			assert.ok(
				bufferAttributeEquals( normal, a.getAttribute( 'normal' ) ),
				'Regular geometry: first computed normals are correct'
			);

			// a second time to see if the existing normals get properly deleted
			a.computeVertexNormals();
			assert.ok(
				bufferAttributeEquals( normal, a.getAttribute( 'normal' ) ),
				'Regular geometry: second computed normals are correct'
			);

			// indexed geometry
			a = new BufferGeometry();
			a.setAttribute( 'position', position );
			a.setIndex( index );
			a.computeVertexNormals();
			assert.ok( bufferAttributeEquals( flippedNormals, a.getAttribute( 'normal' ) ), 'Indexed geometry: computed normals are correct' );

		} );

		QUnit.test( 'computeVertexNormals (Float32 attributes match the accessor path)', ( assert ) => {

			// interleaved positions are read via the accessors, plain Float32 attributes directly from their arrays

			for ( const indexed of [ true, false ] ) {

				const direct = createGridGeometry( 6, indexed, false );
				const accessors = createGridGeometry( 6, indexed, true );

				direct.computeVertexNormals();
				accessors.computeVertexNormals();

				assert.ok(
					arraysIdentical( direct.getAttribute( 'normal' ).array, accessors.getAttribute( 'normal' ).array ),
					( indexed ? 'Indexed' : 'Non-indexed' ) + ' geometry: both paths compute identical normals'
				);

				// existing interleaved normals are reset and written via the accessors
				const interleavedNormals = createGridGeometry( 6, indexed, false );
				const count = interleavedNormals.getAttribute( 'position' ).count;
				const normal = new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( count * 4 ).fill( 7 ), 4 ), 3, 1 );

				interleavedNormals.setAttribute( 'normal', normal );
				interleavedNormals.computeVertexNormals();

				const expected = direct.getAttribute( 'normal' );
				let identical = true;

				for ( let i = 0; i < count; i ++ ) {

					identical = identical && Object.is( normal.getX( i ), expected.getX( i ) ) && Object.is( normal.getY( i ), expected.getY( i ) ) && Object.is( normal.getZ( i ), expected.getZ( i ) );

				}

				assert.ok( identical, ( indexed ? 'Indexed' : 'Non-indexed' ) + ' geometry: interleaved normals are identical as well' );

			}

		} );

		QUnit.test( 'computeVertexNormals (replaces existing normals)', ( assert ) => {

			for ( const indexed of [ true, false ] ) {

				const expected = createGridGeometry( 6, indexed, false );
				expected.computeVertexNormals();

				const geometry = createGridGeometry( 6, indexed, false );
				const normal = new BufferAttribute( new Float32Array( geometry.getAttribute( 'position' ).array.length ).fill( 7 ), 3 );
				geometry.setAttribute( 'normal', normal );

				const version = normal.version;

				geometry.computeVertexNormals();

				assert.strictEqual( geometry.getAttribute( 'normal' ), normal, 'The existing normal attribute is reused' );
				assert.ok( normal.version > version, 'The normal attribute is flagged for upload' );
				assert.ok(
					arraysIdentical( normal.array, expected.getAttribute( 'normal' ).array ),
					( indexed ? 'Indexed' : 'Non-indexed' ) + ' geometry: previous normals do not leak into the result'
				);

			}

		} );

		QUnit.test( 'computeVertexNormals (half float positions)', ( assert ) => {

			// positions that are not stored as Float32 are read via the accessors

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float16BufferAttribute( [ 1, 0, 0, 0, 2, 0, 0, 0, 4 ], 3 ) );
			geometry.computeVertexNormals();

			const length = Math.sqrt( 8 * 8 + 4 * 4 + 2 * 2 );
			const normal = geometry.getAttribute( 'normal' );

			for ( let i = 0; i < 3; i ++ ) {

				assert.ok(
					Math.abs( normal.getX( i ) - 8 / length ) < 1e-6 && Math.abs( normal.getY( i ) - 4 / length ) < 1e-6 && Math.abs( normal.getZ( i ) - 2 / length ) < 1e-6,
					'The normal of vertex ' + i + ' is computed from the decoded positions'
				);

			}

		} );

		QUnit.test( 'normalizeNormals', ( assert ) => {

			const values = [ 3, 0, 4, 0, 0, 0, 0.5, 0.5, 0.5, 1e-30, 0, 0, - 2e20, 1e20, 0, 0, 0, - 9 ];

			const direct = new BufferGeometry();
			direct.setAttribute( 'normal', new BufferAttribute( new Float32Array( values ), 3 ) );
			direct.normalizeNormals();

			// interleaved normals are processed via the accessors
			const data = new Float32Array( values.length / 3 * 4 );
			for ( let i = 0; i < values.length / 3; i ++ ) data.set( values.slice( i * 3, i * 3 + 3 ), i * 4 );

			const accessors = new BufferGeometry();
			accessors.setAttribute( 'normal', new InterleavedBufferAttribute( new InterleavedBuffer( data, 4 ), 3, 0 ) );
			accessors.normalizeNormals();

			const normal = direct.getAttribute( 'normal' );

			assert.ok( Math.abs( normal.getX( 0 ) - 0.6 ) < 1e-6 && Math.abs( normal.getZ( 0 ) - 0.8 ) < 1e-6, 'Vectors are scaled to a length of one' );
			assert.ok( normal.getX( 1 ) === 0 && normal.getY( 1 ) === 0 && normal.getZ( 1 ) === 0, 'Zero vectors stay zero' );
			assert.ok( Math.abs( normal.getZ( 5 ) + 1 ) < 1e-6, 'Vectors are scaled to a length of one' );

			for ( let i = 0; i < 6; i ++ ) {

				const a = [ normal.getX( i ), normal.getY( i ), normal.getZ( i ) ];
				const b = [ accessors.getAttribute( 'normal' ).getX( i ), accessors.getAttribute( 'normal' ).getY( i ), accessors.getAttribute( 'normal' ).getZ( i ) ];

				assert.ok( arraysIdentical( a, b ), 'Both paths normalize vector ' + i + ' identically' );

			}

		} );

		QUnit.test( 'computeTangents', ( assert ) => {

			// a quad in the xy plane, u along x and v along y: the tangents point along +x and the bitangents along +y

			const quad = ( flip ) => {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new Float32BufferAttribute( [ 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0 ], 3 ) );
				geometry.setAttribute( 'normal', new Float32BufferAttribute( [ 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1 ], 3 ) );
				geometry.setAttribute( 'uv', new Float32BufferAttribute( flip ? [ 0, 1, 1, 1, 1, 0, 0, 0 ] : [ 0, 0, 1, 0, 1, 1, 0, 1 ], 2 ) );
				geometry.setIndex( [ 0, 1, 2, 0, 2, 3 ] );
				geometry.computeTangents();

				return geometry.getAttribute( 'tangent' );

			};

			assert.deepEqual( Array.from( quad( false ).array ), [ 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1 ], 'tangents along u with the handedness +1' );
			assert.deepEqual( Array.from( quad( true ).array ), [ 1, 0, 0, - 1, 1, 0, 0, - 1, 1, 0, 0, - 1, 1, 0, 0, - 1 ], 'tangents along u with the handedness -1 when v points the other way' );

		} );

		QUnit.test( 'computeTangents - the same tangents as with the accessors', ( assert ) => {

			// the algorithm of the Vector3 based implementation that read every value through the accessors

			const computeTangentsReference = ( geometry ) => {

				const index = geometry.index;
				const positionAttribute = geometry.attributes.position;
				const normalAttribute = geometry.attributes.normal;
				const uvAttribute = geometry.attributes.uv;

				let tangentAttribute = geometry.getAttribute( 'tangent' );

				if ( tangentAttribute === undefined || tangentAttribute.count !== positionAttribute.count ) {

					tangentAttribute = new BufferAttribute( new Float32Array( 4 * positionAttribute.count ), 4 );
					geometry.setAttribute( 'tangent', tangentAttribute );

				}

				const tan1 = [], tan2 = [];
				const used = new Uint8Array( positionAttribute.count );

				for ( let i = 0; i < positionAttribute.count; i ++ ) {

					tan1[ i ] = new Vector3();
					tan2[ i ] = new Vector3();

				}

				const vA = new Vector3(), vB = new Vector3(), vC = new Vector3();
				const uvA = new Vector2(), uvB = new Vector2(), uvC = new Vector2();
				const sdir = new Vector3(), tdir = new Vector3();

				const handleTriangle = ( a, b, c ) => {

					used[ a ] = used[ b ] = used[ c ] = 1;

					vA.fromBufferAttribute( positionAttribute, a );
					vB.fromBufferAttribute( positionAttribute, b );
					vC.fromBufferAttribute( positionAttribute, c );

					uvA.fromBufferAttribute( uvAttribute, a );
					uvB.fromBufferAttribute( uvAttribute, b );
					uvC.fromBufferAttribute( uvAttribute, c );

					vB.sub( vA );
					vC.sub( vA );

					uvB.sub( uvA );
					uvC.sub( uvA );

					const r = 1.0 / ( uvB.x * uvC.y - uvC.x * uvB.y );

					if ( ! isFinite( r ) ) return;

					sdir.copy( vB ).multiplyScalar( uvC.y ).addScaledVector( vC, - uvB.y ).multiplyScalar( r );
					tdir.copy( vC ).multiplyScalar( uvB.x ).addScaledVector( vB, - uvC.x ).multiplyScalar( r );

					tan1[ a ].add( sdir );
					tan1[ b ].add( sdir );
					tan1[ c ].add( sdir );

					tan2[ a ].add( tdir );
					tan2[ b ].add( tdir );
					tan2[ c ].add( tdir );

				};

				const groups = geometry.groups.length === 0 ? [ { start: 0, count: index.count } ] : geometry.groups;

				for ( const group of groups ) {

					for ( let j = group.start, jl = Math.min( index.count, group.start + group.count ); j < jl; j += 3 ) {

						handleTriangle( index.getX( j ), index.getX( j + 1 ), index.getX( j + 2 ) );

					}

				}

				const tmp = new Vector3(), tmp2 = new Vector3(), n = new Vector3(), n2 = new Vector3();

				for ( let v = 0; v < positionAttribute.count; v ++ ) {

					if ( ! used[ v ] ) continue;

					n.fromBufferAttribute( normalAttribute, v );
					n2.copy( n );

					const t = tan1[ v ];

					tmp.copy( t );
					tmp.sub( n.multiplyScalar( n.dot( t ) ) ).normalize();

					if ( tmp.lengthSq() === 0 ) {

						if ( Math.abs( n2.x ) < 0.9 ) tmp.set( 1, 0, 0 ); else tmp.set( 0, 1, 0 );

						tmp.crossVectors( n2, tmp ).normalize();

					}

					tmp2.crossVectors( n2, t );

					tangentAttribute.setXYZW( v, tmp.x, tmp.y, tmp.z, ( tmp2.dot( tan2[ v ] ) < 0.0 ) ? - 1.0 : 1.0 );

				}

			};

			const create = ( variant ) => {

				let seed = 20240607;
				const random = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0 ) / 4294967296;

				const count = 3 + Math.floor( random() * 60 );
				const position = Array.from( { length: count * 3 }, () => ( random() - 0.5 ) * 20 );
				const normal = [];

				for ( let i = 0; i < count; i ++ ) {

					const x = random() - 0.5, y = random() - 0.5, z = random() - 0.5, length = Math.hypot( x, y, z );
					normal.push( x / length, y / length, z / length );

				}

				const uv = Array.from( { length: count * 2 }, () => random() );
				const indices = Array.from( { length: count * 3 }, () => Math.floor( random() * count ) );

				if ( variant === 'degenerate uvs' ) for ( let i = 0; i + 2 < count; i += 3 ) uv[ i * 2 ] = uv[ i * 2 + 2 ] = uv[ i * 2 + 4 ] = 0.5;
				if ( variant === 'zero normals and normals along x' ) for ( let i = 0; i < count; i += 2 ) normal.splice( i * 3, 3, ...( i % 4 ? [ 0, 0, 0 ] : [ 1, 0, 0 ] ) );
				if ( variant === 'tiny positions' ) for ( let i = 0; i < position.length; i ++ ) position[ i ] *= 1e-20;
				if ( variant === 'NaN and Infinity' ) {

					position[ 4 ] = NaN; uv[ 5 ] = Infinity;

				}

				const geometry = new BufferGeometry();
				const float32 = ( array, itemSize ) => new Float32BufferAttribute( array, itemSize );

				geometry.setAttribute( 'position', float32( position, 3 ) );
				geometry.setAttribute( 'normal', float32( normal, 3 ) );
				geometry.setAttribute( 'uv', float32( uv, 2 ) );
				geometry.setIndex( new BufferAttribute( variant === 'Uint32 index' ? new Uint32Array( indices ) : new Uint16Array( indices ), 1 ) );

				if ( variant === 'Float64 positions' ) geometry.setAttribute( 'position', new BufferAttribute( new Float64Array( position ), 3 ) );
				if ( variant === 'normalized Int16 normals' ) geometry.setAttribute( 'normal', new BufferAttribute( new Int16Array( normal.map( ( x ) => Math.round( x * 32767 ) ) ), 3, true ) );
				if ( variant === 'normalized Uint16 uvs' ) geometry.setAttribute( 'uv', new BufferAttribute( new Uint16Array( uv.map( ( x ) => Math.round( x * 65535 ) ) ), 2, true ) );
				if ( variant === 'positions with an item size of 4' ) geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( count * 4 ).map( ( _, i ) => i % 4 === 3 ? 1 : position[ i - Math.floor( i / 4 ) ] ), 4 ) );
				if ( variant === 'groups' ) {

					geometry.addGroup( 0, 30, 0 ); geometry.addGroup( 60, 99999, 1 );

				}

				if ( variant === 'tangents of a Float32 attribute' ) geometry.setAttribute( 'tangent', float32( new Array( count * 4 ).fill( 7 ), 4 ) );
				if ( variant === 'tangents of a normalized Int16 attribute' ) geometry.setAttribute( 'tangent', new BufferAttribute( new Int16Array( count * 4 ), 4, true ) );
				if ( variant === 'tangents with a wrong count' ) geometry.setAttribute( 'tangent', float32( new Array( 8 ).fill( 7 ), 4 ) );

				if ( variant === 'interleaved' ) {

					const data = new Float32Array( count * 8 );

					for ( let i = 0; i < count; i ++ ) {

						data.set( position.slice( i * 3, i * 3 + 3 ), i * 8 );
						data.set( normal.slice( i * 3, i * 3 + 3 ), i * 8 + 3 );
						data.set( uv.slice( i * 2, i * 2 + 2 ), i * 8 + 6 );

					}

					const buffer = new InterleavedBuffer( data, 8 );

					geometry.setAttribute( 'position', new InterleavedBufferAttribute( buffer, 3, 0 ) );
					geometry.setAttribute( 'normal', new InterleavedBufferAttribute( buffer, 3, 3 ) );
					geometry.setAttribute( 'uv', new InterleavedBufferAttribute( buffer, 2, 6 ) );

				}

				return geometry;

			};

			const variants = [
				'Float32', 'Uint32 index', 'groups', 'degenerate uvs', 'zero normals and normals along x', 'tiny positions', 'NaN and Infinity',
				'Float64 positions', 'normalized Int16 normals', 'normalized Uint16 uvs', 'positions with an item size of 4', 'interleaved',
				'tangents of a Float32 attribute', 'tangents of a normalized Int16 attribute', 'tangents with a wrong count'
			];

			for ( const variant of variants ) {

				const expected = create( variant );
				computeTangentsReference( expected );

				const actual = create( variant );
				actual.computeTangents();

				const e = expected.getAttribute( 'tangent' ), a = actual.getAttribute( 'tangent' );

				assert.ok( a.array.constructor === e.array.constructor && a.itemSize === 4 && a.normalized === e.normalized && a.count === e.count, variant + ': the tangent attribute' );
				assert.ok( Array.prototype.some.call( e.array, ( value ) => value !== 0 ), variant + ': the tangents are not all zero' );
				assert.ok( Array.prototype.every.call( e.array, ( value, i ) => Object.is( value, a.array[ i ] ) ), variant + ': every tangent has the value of the accessors, NaN included' );

			}

		} );

		QUnit.test( 'computeTangents - Float32 attributes are read and written without the accessors', ( assert ) => {

			const accessors = [ 'getX', 'getY', 'getZ', 'getW', 'setX', 'setY', 'setZ', 'setW', 'setXY', 'setXYZ', 'setXYZW' ];

			const calls = ( Type ) => {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new BufferAttribute( new Type( [ 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0 ] ), 3 ) );
				geometry.setAttribute( 'normal', new Float32BufferAttribute( [ 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1 ], 3 ) );
				geometry.setAttribute( 'uv', new Float32BufferAttribute( [ 0, 0, 1, 0, 1, 1, 0, 1 ], 2 ) );
				geometry.setAttribute( 'tangent', new Float32BufferAttribute( new Array( 16 ).fill( 0 ), 4 ) );
				geometry.setIndex( [ 0, 1, 2, 0, 2, 3 ] );

				let count = 0;

				for ( const name of [ 'position', 'normal', 'uv', 'tangent' ] ) {

					const attribute = geometry.getAttribute( name );

					for ( const method of accessors ) {

						const original = attribute[ method ];

						attribute[ method ] = function () {

							count ++;

							return original.apply( this, arguments );

						};

					}

				}

				geometry.computeTangents();

				return count;

			};

			assert.strictEqual( calls( Float32Array ), 0, 'a geometry of Float32 attributes does not call the accessors' );
			assert.ok( calls( Float64Array ) > 0, 'other kinds of arrays still go through the accessors' );

		} );

		QUnit.test( 'toNonIndexed', ( assert ) => {

			const geometry = new BufferGeometry();
			const vertices = new Float32Array( [
				0.5, 0.5, 0.5, 0.5, 0.5, - 0.5, 0.5, - 0.5, 0.5, 0.5, - 0.5, - 0.5
			] );
			const index = new BufferAttribute( new Uint16Array( [ 0, 2, 1, 2, 3, 1 ] ) );
			const expected = new Float32Array( [
				0.5, 0.5, 0.5, 0.5, - 0.5, 0.5, 0.5, 0.5, - 0.5,
				0.5, - 0.5, 0.5, 0.5, - 0.5, - 0.5, 0.5, 0.5, - 0.5
			] );

			geometry.setAttribute( 'position', new BufferAttribute( vertices, 3 ) );
			geometry.setIndex( index );

			const nonIndexed = geometry.toNonIndexed();

			assert.deepEqual( nonIndexed.getAttribute( 'position' ).array, expected, 'Expected vertices' );

		} );

		QUnit.test( 'toNonIndexed (layouts of the data)', ( assert ) => {

			// the items of every attribute are copied in the order of the index, whatever the type of the array, the
			// interleaving and the alignment of the data are

			function fill( array ) {

				for ( let i = 0; i < array.length; i ++ ) {

					array[ i ] = ( i % 11 === 0 ) ? NaN : ( ( i % 13 === 0 ) ? - 0 : i * 0.37 - 5 );

				}

				return array;

			}

			// an array that starts after a number of bytes in front of it; the bytes in front of it and behind it are not zero, so that
			// a copy that reads them cannot pass for an item that does not exist

			function view( Type, byteOffset, length ) {

				const buffer = new ArrayBuffer( byteOffset + length * Type.BYTES_PER_ELEMENT + 8 );

				new Uint8Array( buffer ).fill( 0xA5 );

				return fill( new Type( buffer, byteOffset, length ) );

			}

			function interleaved( Type, stride, offset, itemSize, normalized, count ) {

				const buffer = new InterleavedBuffer( fill( new Type( count * stride ) ), stride );

				return new InterleavedBufferAttribute( buffer, itemSize, offset, normalized );

			}

			function expected( attribute, indices ) {

				const itemSize = attribute.itemSize;
				const stride = attribute.isInterleavedBufferAttribute ? attribute.data.stride : itemSize;
				const offset = attribute.isInterleavedBufferAttribute ? attribute.offset : 0;
				const array = new attribute.array.constructor( indices.length * itemSize );

				for ( let i = 0, k = 0; i < indices.length; i ++ ) {

					for ( let j = 0; j < itemSize; j ++ ) array[ k ++ ] = attribute.array[ indices[ i ] * stride + offset + j ];

				}

				return array;

			}

			const count = 9;

			const layouts = {
				'Float32Array': new BufferAttribute( view( Float32Array, 0, count * 3 ), 3 ),
				'Float64Array': new BufferAttribute( view( Float64Array, 0, count * 3 ), 3 ),
				'Int8Array': new BufferAttribute( view( Int8Array, 0, count * 2 ), 2, true ),
				'Uint8Array': new BufferAttribute( view( Uint8Array, 0, count * 4 ), 4, true ),
				'Uint8ClampedArray': new BufferAttribute( view( Uint8ClampedArray, 0, count * 3 ), 3 ),
				'Int16Array': new BufferAttribute( view( Int16Array, 0, count * 3 ), 3, true ),
				'Uint16Array': new BufferAttribute( view( Uint16Array, 0, count ), 1 ),
				'Int32Array': new BufferAttribute( view( Int32Array, 0, count * 2 ), 2 ),
				'Uint32Array': new BufferAttribute( view( Uint32Array, 0, count ), 1 ),
				'Float32Array that starts at byte 4': new BufferAttribute( view( Float32Array, 4, count * 3 ), 3 ),
				'Int16Array that starts at byte 2': new BufferAttribute( view( Int16Array, 2, count * 3 ), 3 ),
				'Uint8Array that starts at byte 1': new BufferAttribute( view( Uint8Array, 1, count * 4 ), 4 ),
				'Float32Array with a stray element': new BufferAttribute( view( Float32Array, 0, count * 3 + 1 ), 3 ),
				'Uint8Array with a stray byte': new BufferAttribute( view( Uint8Array, 0, count * 4 + 1 ), 4, true ),
				'Float32Array with more items than the indices use': new BufferAttribute( view( Float32Array, 0, count * 3 * 2 ), 3 ),
				'Int16Array with more items than the indices use': new BufferAttribute( view( Int16Array, 0, count * 3 * 2 ), 3, true ),
				'Uint8Array with more items than the indices use': new BufferAttribute( view( Uint8Array, 0, count * 4 * 2 ), 4, true ),
				'interleaved Float32Array, stride 5, offset 2': interleaved( Float32Array, 5, 2, 3, false, count ),
				'interleaved Float64Array, stride 4, offset 1': interleaved( Float64Array, 4, 1, 3, false, count ),
				'interleaved Int16Array, stride 6, offset 1': interleaved( Int16Array, 6, 1, 2, true, count ),
				'interleaved Uint8Array, stride 7, offset 3': interleaved( Uint8Array, 7, 3, 2, false, count ),
				'interleaved Uint8Array, stride 8, offset 4': interleaved( Uint8Array, 8, 4, 4, true, count ),
				'interleaved Uint8Array, stride 8, offset 0, three bytes': interleaved( Uint8Array, 8, 0, 3, false, count ),
				'interleaved Uint8Array, stride 6, offset 0': interleaved( Uint8Array, 6, 0, 4, true, count ),
				'interleaved Uint8Array, stride 8, offset 2': interleaved( Uint8Array, 8, 2, 4, true, count ),
				'interleaved Uint8Array, stride 7, offset 2': interleaved( Uint8Array, 7, 2, 2, false, count ),
				'interleaved Uint8Array, stride 8, offset 3': interleaved( Uint8Array, 8, 3, 2, false, count ),
				'interleaved Float32Array whose last item ends behind the data': interleaved( Float32Array, 4, 3, 3, false, count ),
				'interleaved Float32Array with more items than the indices use': interleaved( Float32Array, 5, 2, 3, false, count * 2 ),
				'interleaved Uint8Array with more items than the indices use': interleaved( Uint8Array, 8, 4, 4, true, count * 2 )
			};

			// the indices and the types of the arrays they are stored in. Items that do not exist read as undefined: NaN in an array of
			// floats, 0 in an array of integers.

			const lists = {
				'index': [[ 8, 0, 3, 3, 5, 1, 8, 7, 2, 4, 6 ], [ Uint16Array, Uint32Array, Uint8Array ]],
				'an index beyond the data': [[ 2, 9, 40, 0, 255 ], [ Uint16Array, Uint32Array, Uint8Array ]],
				'only the first index beyond the data': [[ 9, 0, 1, 2 ], [ Uint16Array, Uint32Array, Uint8Array ]],
				'only the last index beyond the data': [[ 0, 1, 2, 8, 9 ], [ Uint16Array, Uint32Array, Uint8Array ]],
				'a negative index': [[ 2, - 1, 0, 8, - 9 ], [ Int16Array, Int32Array, Int8Array ]],
				'a fractional index': [[ 2, 0.5, 0, 8, 3.25 ], [ Float32Array, Float64Array ]]
			};

			for ( const name in layouts ) {

				const attribute = layouts[ name ];

				for ( const list in lists ) {

					const [ indices, types ] = lists[ list ];

					for ( const Type of types ) {

						const geometry = new BufferGeometry();
						geometry.setAttribute( 'position', attribute );
						geometry.setIndex( new BufferAttribute( new Type( indices ), 1 ) );

						const result = geometry.toNonIndexed().getAttribute( 'position' );

						assert.ok(
							result.array.constructor === attribute.array.constructor && result.itemSize === attribute.itemSize &&
							result.normalized === attribute.normalized && arraysIdentical( result.array, expected( attribute, indices ) ),
							name + ', ' + list + ' in a ' + Type.name
						);

					}

				}

			}

		} );

		QUnit.test( 'toNonIndexed (morph attributes and groups)', ( assert ) => {

			const geometry = new BufferGeometry();

			geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0 ] ), 3 ) );
			geometry.setAttribute( 'uv', new BufferAttribute( new Float32Array( [ 0, 0, 1, 0, 0, 1, 1, 1 ] ), 2 ) );
			geometry.morphAttributes.position = [
				new BufferAttribute( new Float32Array( [ 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1 ] ), 3 ),
				new BufferAttribute( new Float32Array( [ 0, 0, 2, 1, 0, 2, 0, 1, 2, 1, 1, 2 ] ), 3 )
			];
			geometry.morphTargetsRelative = true;
			geometry.setIndex( [ 0, 1, 2, 2, 1, 3 ] );
			geometry.addGroup( 0, 3, 0 );
			geometry.addGroup( 3, 3, 1 );

			const nonIndexed = geometry.toNonIndexed();

			assert.strictEqual( nonIndexed.index, null, 'The geometry is not indexed' );
			assert.deepEqual( Array.from( nonIndexed.getAttribute( 'uv' ).array ), [ 0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1 ], 'uv is copied in the order of the index' );
			assert.deepEqual( Array.from( nonIndexed.morphAttributes.position[ 0 ].array ), [ 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1 ], 'First morph target is copied in the order of the index' );
			assert.deepEqual( Array.from( nonIndexed.morphAttributes.position[ 1 ].array ), [ 0, 0, 2, 1, 0, 2, 0, 1, 2, 0, 1, 2, 1, 0, 2, 1, 1, 2 ], 'Second morph target is copied in the order of the index' );
			assert.strictEqual( nonIndexed.morphTargetsRelative, true, 'morphTargetsRelative is kept' );
			assert.deepEqual( nonIndexed.groups, [ { start: 0, count: 3, materialIndex: 0 }, { start: 3, count: 3, materialIndex: 1 } ], 'The groups are kept' );

			// an index behind the data reads as undefined in the attributes and in the morph targets alike: NaN in an array of floats

			geometry.setIndex( [ 0, 1, 7, 2, 1, 3 ] );

			const beyond = geometry.toNonIndexed();

			assert.deepEqual( Array.from( beyond.getAttribute( 'position' ).array.slice( 3, 9 ) ), [ 1, 0, 0, NaN, NaN, NaN ], 'position: the item behind the data is NaN' );
			assert.deepEqual( Array.from( beyond.getAttribute( 'uv' ).array.slice( 2, 6 ) ), [ 1, 0, NaN, NaN ], 'uv: the item behind the data is NaN' );
			assert.deepEqual( Array.from( beyond.morphAttributes.position[ 0 ].array.slice( 3, 9 ) ), [ 1, 0, 1, NaN, NaN, NaN ], 'first morph target: the item behind the data is NaN' );
			assert.deepEqual( Array.from( beyond.morphAttributes.position[ 1 ].array.slice( 3, 9 ) ), [ 1, 0, 2, NaN, NaN, NaN ], 'second morph target: the item behind the data is NaN' );
			assert.deepEqual( Array.from( beyond.morphAttributes.position[ 1 ].array.slice( 9 ) ), [ 0, 1, 2, 1, 0, 2, 1, 1, 2 ], 'the items after it are in place' );

		} );

		QUnit.test( 'toJSON', ( assert ) => {

			const index = new BufferAttribute( new Uint16Array( [ 0, 1, 2, 3 ] ), 1 );
			const attribute1 = new BufferAttribute( new Uint16Array( [ 1, 3, 5, 7 ] ), 1 );
			attribute1.name = 'attribute1';
			const a = new BufferGeometry();
			a.name = 'JSONQUnit.test';
			// a.parameters = { "placeholder": 0 };
			a.setAttribute( 'attribute1', attribute1 );
			a.setIndex( index );
			a.addGroup( 0, 1, 2 );
			a.boundingSphere = new Sphere( new Vector3( x, y, z ), 0.5 );
			let j = a.toJSON();
			const gold = {
				'metadata': {
					'version': 4.7,
					'type': 'BufferGeometry',
					'generator': 'BufferGeometry.toJSON'
				},
				'uuid': a.uuid,
				'type': 'BufferGeometry',
				'name': 'JSONQUnit.test',
				'data': {
					'attributes': {
						'attribute1': {
							'itemSize': 1,
							'type': 'Uint16Array',
							'array': [ 1, 3, 5, 7 ],
							'normalized': false,
							'name': 'attribute1',
							'usage': StaticDrawUsage,
							'gpuType': FloatType
						}
					},
					'index': {
						'type': 'Uint16Array',
						'array': [ 0, 1, 2, 3 ]
					},
					'groups': [
						{
							'start': 0,
							'count': 1,
							'materialIndex': 2
						}
					],
					'boundingSphere': {
						'center': [ 2, 3, 4 ],
						'radius': 0.5
					}
				}
			};

			assert.deepEqual( j, gold, 'Generated JSON is as expected' );

			// add morphAttributes
			a.morphAttributes.attribute1 = [];
			a.morphAttributes.attribute1.push( attribute1.clone() );
			j = a.toJSON();
			gold.data.morphAttributes = {
				'attribute1': [ {
					'itemSize': 1,
					'type': 'Uint16Array',
					'array': [ 1, 3, 5, 7 ],
					'normalized': false,
					'name': 'attribute1',
					'usage': StaticDrawUsage,
					'gpuType': FloatType
				} ]
			};
			gold.data.morphTargetsRelative = false;

			assert.deepEqual( j, gold, 'Generated JSON with morphAttributes is as expected' );

		} );

		QUnit.test( 'clone', ( assert ) => {

			const a = new BufferGeometry();
			a.setAttribute( 'attribute1', new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ) );
			a.setAttribute( 'attribute2', new BufferAttribute( new Float32Array( [ 0, 1, 3, 5, 6 ] ), 1 ) );
			a.addGroup( 0, 1, 2 );
			a.computeBoundingBox();
			a.computeBoundingSphere();
			a.setDrawRange( 0, 1 );
			const b = a.clone();

			assert.notEqual( a, b, 'A new object was created' );
			assert.notEqual( a.id, b.id, 'New object has a different GUID' );

			assert.strictEqual(
				Object.keys( a.attributes ).count, Object.keys( b.attributes ).count,
				'Both objects have the same amount of attributes'
			);
			assert.ok(
				bufferAttributeEquals( a.getAttribute( 'attribute1' ), b.getAttribute( 'attribute1' ) ),
				'First attributes buffer is identical'
			);
			assert.ok(
				bufferAttributeEquals( a.getAttribute( 'attribute2' ), b.getAttribute( 'attribute2' ) ),
				'Second attributes buffer is identical'
			);

			assert.deepEqual( a.groups, b.groups, 'Groups are identical' );

			assert.ok( a.boundingBox.equals( b.boundingBox ), 'BoundingBoxes are equal' );
			assert.ok( a.boundingSphere.equals( b.boundingSphere ), 'BoundingSpheres are equal' );

			assert.strictEqual( a.drawRange.start, b.drawRange.start, 'DrawRange start is identical' );
			assert.strictEqual( a.drawRange.count, b.drawRange.count, 'DrawRange count is identical' );

		} );

		QUnit.test( 'copy', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'attrName', new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ) );
			geometry.setAttribute( 'attrName2', new BufferAttribute( new Float32Array( [ 0, 1, 3, 5, 6 ] ), 1 ) );

			const copy = new BufferGeometry().copy( geometry );

			assert.ok( copy !== geometry && geometry.id !== copy.id, 'new object was created' );

			Object.keys( geometry.attributes ).forEach( function ( key ) {

				const attribute = geometry.attributes[ key ];
				assert.ok( attribute !== undefined, 'all attributes where copied' );

				for ( let i = 0; i < attribute.array.length; i ++ ) {

					assert.ok( attribute.array[ i ] === copy.attributes[ key ].array[ i ], 'values of the attribute are equal' );

				}

			} );

		} );

		QUnit.test( 'toJSON - the index of every kind of array', ( assert ) => {

			const same = ( a, b ) => a.length === b.length && Array.prototype.every.call( a, ( value, i ) => Object.is( value, b[ i ] ) );

			const arrays = [
				Uint8Array.of( 0, 1, 2, 255 ),
				Uint16Array.of( 0, 1, 2, 65535 ),
				Uint32Array.of( 0, 1, 70000, 4294967295 ),
				Int16Array.of( 0, 1, 2, 32767 ),
				new Uint16Array( 0 )
			];

			for ( const array of arrays ) {

				const name = array.constructor.name + '( ' + array.length + ' ): ';
				const geometry = new BufferGeometry();
				geometry.setIndex( new BufferAttribute( array, 1 ) );

				const index = geometry.toJSON().data.index;

				assert.deepEqual( Object.keys( index ), [ 'type', 'array' ], name + 'the index has a type and an array' );
				assert.strictEqual( index.type, array.constructor.name, name + 'the type is the name of the constructor' );
				assert.ok( Array.isArray( index.array ) && same( index.array, Array.from( array ) ), name + 'the values are in a plain array' );
				assert.ok( Array.from( array ).every( ( value, i ) => i in index.array ), name + 'the array has no hole' );

			}

		} );

		QUnit.test( 'toJSON - the index is copied without Array.prototype.slice()', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setIndex( new BufferAttribute( new Uint32Array( 300 ), 1 ) );

			const slice = Array.prototype.slice;
			let calls = 0;

			Array.prototype.slice = function () {

				calls ++;

				return slice.apply( this, arguments );

			};

			try {

				geometry.toJSON();

			} finally {

				Array.prototype.slice = slice;

			}

			assert.strictEqual( calls, 0, 'toJSON() does not go through Array.prototype.slice(), which takes 26 ns per index' );

		} );

		QUnit.test( 'dispose', ( assert ) => {

			assert.expect( 0 );

			const object = new BufferGeometry();
			object.dispose();

		} );

	} );

} );
