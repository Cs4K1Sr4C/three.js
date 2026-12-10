import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';

import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { Matrix3 } from '../../../../src/math/Matrix3.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Quaternion } from '../../../../src/math/Quaternion.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

export default QUnit.module( 'Core', () => {

	QUnit.module( 'InterleavedBufferAttribute', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new InterleavedBufferAttribute();
			assert.ok( object, 'Can instantiate an InterleavedBufferAttribute.' );

		} );

		// PROPERTIES

		QUnit.test( 'count', ( assert ) => {

			const buffer = new InterleavedBuffer( new Float32Array( [ 1, 2, 3, 7, 8, 9 ] ), 3 );
			const instance = new InterleavedBufferAttribute( buffer, 2, 0 );

			assert.ok( instance.count === 2, 'count is calculated via array length / stride' );

		} );

		// PUBLIC
		QUnit.test( 'isInterleavedBufferAttribute', ( assert ) => {

			const object = new InterleavedBufferAttribute();
			assert.ok(
				object.isInterleavedBufferAttribute,
				'InterleavedBufferAttribute.isInterleavedBufferAttribute should be true'
			);

		} );

		// setY, setZ and setW are calculated in the same way so not QUnit.testing this
		// TODO: ( you can't be sure that will be the case in future, or a mistake was introduce in one off them ! )
		QUnit.test( 'setX', ( assert ) => {

			let buffer = new InterleavedBuffer( new Float32Array( [ 1, 2, 3, 7, 8, 9 ] ), 3 );
			let instance = new InterleavedBufferAttribute( buffer, 2, 0 );

			instance.setX( 0, 123 );
			instance.setX( 1, 321 );

			assert.ok( instance.data.array[ 0 ] === 123 &&
				instance.data.array[ 3 ] === 321, 'x was calculated correct based on index and default offset' );

			buffer = new InterleavedBuffer( new Float32Array( [ 1, 2, 3, 7, 8, 9 ] ), 3 );
			instance = new InterleavedBufferAttribute( buffer, 2, 1 );

			instance.setX( 0, 123 );
			instance.setX( 1, 321 );

			// the offset was defined as 1, so go one step further in the array
			assert.ok( instance.data.array[ 1 ] === 123 &&
				instance.data.array[ 4 ] === 321, 'x was calculated correct based on index and default offset' );

		} );


		QUnit.test( 'applyMatrix4/applyNormalMatrix/transformDirection', ( assert ) => {

			const identical = ( a, b ) => {

				if ( a.length !== b.length ) return false;

				for ( let i = 0; i < a.length; i ++ ) if ( ! Object.is( a[ i ], b[ i ] ) ) return false;

				return true;

			};

			let seed = 5;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 - 0.5;

			const floats = new Float32Array( 8 * 100 + 5 ).map( () => random() * 100 );
			floats[ 11 ] = NaN;
			floats[ 12 ] = - 0;
			floats[ 21 ] = Infinity;
			floats[ 27 ] = 0;
			floats[ 28 ] = 0;
			floats[ 29 ] = 0;

			const int16 = new Int16Array( 8 * 100 + 5 ).map( () => random() * 60000 );

			// every case makes a new attribute, which has the data of the case in an interleaved buffer of its own
			const cases = {
				'float32, stride 8, offset 3': () => new InterleavedBufferAttribute( new InterleavedBuffer( floats.slice( 0, 800 ), 8 ), 3, 3 ),
				'float32, stride 6, offset 0': () => new InterleavedBufferAttribute( new InterleavedBuffer( floats.slice( 0, 600 ), 6 ), 3, 0 ),
				'float32, stride 3, offset 0': () => new InterleavedBufferAttribute( new InterleavedBuffer( floats.slice( 0, 600 ), 3 ), 3, 0 ),
				'normalized float32, stride 8, offset 3': () => new InterleavedBufferAttribute( new InterleavedBuffer( floats.slice( 0, 800 ), 8 ), 3, 3, true ),
				'float64, stride 8, offset 3': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Float64Array( floats.slice( 0, 800 ) ), 8 ), 3, 3 ),
				'normalized int16, stride 8, offset 2': () => new InterleavedBufferAttribute( new InterleavedBuffer( int16.slice( 0, 800 ), 8 ), 3, 2, true ),
				'uint16, stride 4, offset 1': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Uint16Array( int16.slice( 0, 800 ) ), 4 ), 3, 1 ),
				'five values left over at the end': () => new InterleavedBufferAttribute( new InterleavedBuffer( floats.slice(), 8 ), 3, 3 ),
				'empty': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 0 ), 8 ), 3, 3 )
			};

			// the result of the accessors: read a vector, transform it and write it back
			const reference = ( attribute, apply ) => {

				const v = new Vector3();

				for ( let i = 0; i < attribute.count; i ++ ) {

					apply( v.fromBufferAttribute( attribute, i ) );
					attribute.setXYZ( i, v.x, v.y, v.z );

				}

				return attribute.data.array;

			};

			const matrix = new Matrix4().compose( new Vector3( 1, - 2, 3 ), new Quaternion( 0.1, 0.2, 0.3, 0.9 ).normalize(), new Vector3( 1.5, 0.5, 2 ) );
			const perspective = new Matrix4().makePerspective( - 1, 1, 1, - 1, 0.5, 100 );
			const normalMatrix = new Matrix3().getNormalMatrix( matrix );

			const methods = {
				'applyMatrix4()': [ ( a ) => a.applyMatrix4( matrix ), ( v ) => v.applyMatrix4( matrix ) ],
				'applyMatrix4() with a projection': [ ( a ) => a.applyMatrix4( perspective ), ( v ) => v.applyMatrix4( perspective ) ],
				'applyNormalMatrix()': [ ( a ) => a.applyNormalMatrix( normalMatrix ), ( v ) => v.applyNormalMatrix( normalMatrix ) ],
				'transformDirection()': [ ( a ) => a.transformDirection( matrix ), ( v ) => v.transformDirection( matrix ) ]
			};

			for ( const name in cases ) {

				for ( const method in methods ) {

					const [ call, apply ] = methods[ method ];

					const attribute = cases[ name ]();
					const result = call( attribute );

					assert.strictEqual( result, attribute, name + ': ' + method + ' returns the attribute' );
					assert.ok( identical( attribute.data.array, reference( cases[ name ](), apply ) ), name + ': ' + method + ' writes what the accessors write' );

				}

			}

			// only the three values of the attribute change, the other values of every vertex stay where they are

			const buffer = new InterleavedBuffer( new Float32Array( [ 1, 2, 3, 3, 0, 4, 7, 8, 4, 5, 6, 0, 6, 8, 9, 11 ] ), 8 );
			const position = new InterleavedBufferAttribute( buffer, 3, 0 );
			const normal = new InterleavedBufferAttribute( buffer, 3, 3 );

			position.applyMatrix4( new Matrix4().makeTranslation( 100, 200, 300 ) );
			normal.transformDirection( new Matrix4().makeScale( 2, 2, 2 ) );

			const round = ( value ) => Math.round( value * 1e6 ) / 1e6;

			assert.deepEqual( Array.from( buffer.array ).map( round ), [ 101, 202, 303, 0.6, 0, 0.8, 7, 8, 104, 205, 306, 0, 0.6, 0.8, 9, 11 ],
				'Each attribute of the buffer changes its own values only.' );

		} );

		QUnit.test( 'applyMatrix4/applyNormalMatrix/transformDirection - Float32 data is transformed without the accessors', ( assert ) => {

			// the accessors are shared by every kind of attribute, and V8 gets slow at them as soon as an application has used several kinds of typed arrays

			const accessors = [ 'getX', 'getY', 'getZ', 'getW', 'setX', 'setY', 'setZ', 'setW', 'setXY', 'setXYZ', 'setXYZW' ];

			const calls = ( attribute, call ) => {

				let count = 0;

				for ( const name of accessors ) {

					const original = attribute[ name ];

					attribute[ name ] = function () {

						count ++;

						return original.apply( this, arguments );

					};

				}

				call( attribute );

				return count;

			};

			const matrix = new Matrix4().makeRotationX( 0.3 );
			const normalMatrix = new Matrix3().getNormalMatrix( matrix );

			const methods = {
				'applyMatrix4': ( attribute ) => attribute.applyMatrix4( matrix ),
				'applyNormalMatrix': ( attribute ) => attribute.applyNormalMatrix( normalMatrix ),
				'transformDirection': ( attribute ) => attribute.transformDirection( matrix )
			};

			for ( const name in methods ) {

				const float32 = new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 80 ).fill( 1 ), 8 ), 3, 2 );
				const float64 = new InterleavedBufferAttribute( new InterleavedBuffer( new Float64Array( 80 ).fill( 1 ), 8 ), 3, 2 );

				assert.strictEqual( calls( float32, methods[ name ] ), 0, name + ': a Float32Array is transformed without the accessors' );
				assert.ok( calls( float64, methods[ name ] ) > 0, name + ': other arrays still go through the accessors' );

			}

		} );

	} );

} );
