import {
	BufferAttribute,
	Int8BufferAttribute,
	Uint8BufferAttribute,
	Uint8ClampedBufferAttribute,
	Int16BufferAttribute,
	Uint16BufferAttribute,
	Int32BufferAttribute,
	Uint32BufferAttribute,
	Float16BufferAttribute,
	Float32BufferAttribute
} from '../../../../src/core/BufferAttribute.js';
import { InstancedBufferAttribute } from '../../../../src/core/InstancedBufferAttribute.js';

import { DynamicDrawUsage, StaticDrawUsage, FloatType } from '../../../../src/constants.js';
import { Vector2 } from '../../../../src/math/Vector2.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { Matrix3 } from '../../../../src/math/Matrix3.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Quaternion } from '../../../../src/math/Quaternion.js';

export default QUnit.module( 'Core', () => {

	QUnit.module( 'BufferAttribute', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			assert.throws(
				function () {

					new BufferAttribute( [ 1, 2, 3, 4 ], 2, false );

				},
				/array should be a Typed Array/,
				'Calling constructor with a simple array throws Error'
			);

		} );

		// PUBLIC
		QUnit.test( 'isBufferAttribute', ( assert ) => {

			const object = new BufferAttribute();
			assert.ok(
				object.isBufferAttribute,
				'BufferAttribute.isBufferAttribute should be true'
			);

		} );

		QUnit.test( 'setUsage', ( assert ) => {

			const attr = new BufferAttribute();
			attr.setUsage( DynamicDrawUsage );

			assert.strictEqual( attr.usage, DynamicDrawUsage, 'Usage was set' );

		} );

		QUnit.test( 'copy', ( assert ) => {

			const attr = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 );
			attr.setUsage( DynamicDrawUsage );
			attr.needsUpdate = true;

			const attrCopy = new BufferAttribute().copy( attr );

			assert.ok( attr.count === attrCopy.count, 'count is equal' );
			assert.ok( attr.itemSize === attrCopy.itemSize, 'itemSize is equal' );
			assert.ok( attr.usage === attrCopy.usage, 'usage is equal' );
			assert.ok( attr.array.length === attrCopy.array.length, 'array length is equal' );
			assert.ok( attr.version === 1 && attrCopy.version === 0, 'version is not copied which is good' );

		} );

		QUnit.test( 'copyAt', ( assert ) => {

			const attr = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3 );
			const attr2 = new BufferAttribute( new Float32Array( 9 ), 3 );

			attr2.copyAt( 1, attr, 2 );
			attr2.copyAt( 0, attr, 1 );
			attr2.copyAt( 2, attr, 0 );

			const i = attr.array;
			const i2 = attr2.array; // should be [4, 5, 6, 7, 8, 9, 1, 2, 3]

			assert.ok( i2[ 0 ] === i[ 3 ] && i2[ 1 ] === i[ 4 ] && i2[ 2 ] === i[ 5 ], 'chunk copied to correct place' );
			assert.ok( i2[ 3 ] === i[ 6 ] && i2[ 4 ] === i[ 7 ] && i2[ 5 ] === i[ 8 ], 'chunk copied to correct place' );
			assert.ok( i2[ 6 ] === i[ 0 ] && i2[ 7 ] === i[ 1 ] && i2[ 8 ] === i[ 2 ], 'chunk copied to correct place' );

		} );

		QUnit.test( 'copyArray', ( assert ) => {

			const f32a = new Float32Array( [ 5, 6, 7, 8 ] );
			const a = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4 ] ), 2, false );

			a.copyArray( f32a );

			assert.deepEqual( a.array, f32a, 'Check array has new values' );

		} );

		QUnit.test( 'set', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4 ] );
			const a = new BufferAttribute( f32a, 2, false );
			const expected = new Float32Array( [ 9, 2, 8, 4 ] );

			a.set( [ 9 ] );
			a.set( [ 8 ], 2 );

			assert.deepEqual( a.array, expected, 'Check array has expected values' );

		} );

		QUnit.test( 'set[X, Y, Z, W, XYZ, XYZW]/get[X, Y, Z, W]', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8 ] );
			const a = new BufferAttribute( f32a, 4, false );
			const expected = new Float32Array( [ 1, 2, - 3, - 4, - 5, - 6, 7, 8 ] );

			a.setX( 1, a.getX( 1 ) * - 1 );
			a.setY( 1, a.getY( 1 ) * - 1 );
			a.setZ( 0, a.getZ( 0 ) * - 1 );
			a.setW( 0, a.getW( 0 ) * - 1 );

			assert.deepEqual( a.array, expected, 'Check all set* calls set the correct values' );

		} );

		QUnit.test( 'setXY', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4 ] );
			const a = new BufferAttribute( f32a, 2, false );
			const expected = new Float32Array( [ - 1, - 2, 3, 4 ] );

			a.setXY( 0, - 1, - 2 );

			assert.deepEqual( a.array, expected, 'Check for the correct values' );

		} );

		QUnit.test( 'setXYZ', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4, 5, 6 ] );
			const a = new BufferAttribute( f32a, 3, false );
			const expected = new Float32Array( [ 1, 2, 3, - 4, - 5, - 6 ] );

			a.setXYZ( 1, - 4, - 5, - 6 );

			assert.deepEqual( a.array, expected, 'Check for the correct values' );

		} );

		QUnit.test( 'setXYZW', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4 ] );
			const a = new BufferAttribute( f32a, 4, false );
			const expected = new Float32Array( [ - 1, - 2, - 3, - 4 ] );

			a.setXYZW( 0, - 1, - 2, - 3, - 4 );

			assert.deepEqual( a.array, expected, 'Check for the correct values' );

		} );

		QUnit.test( 'applyMatrix4/applyNormalMatrix', ( assert ) => {

			const identical = ( a, b ) => {

				if ( a.length !== b.length ) return false;

				for ( let i = 0; i < a.length; i ++ ) if ( ! Object.is( a[ i ], b[ i ] ) ) return false;

				return true;

			};

			// the result of the accessors: read a vector, transform it and write it back
			const reference = ( attribute, apply ) => {

				const result = attribute.clone();
				const v = new Vector3();

				for ( let i = 0; i < result.count; i ++ ) {

					apply( v.fromBufferAttribute( result, i ) );
					result.setXYZ( i, v.x, v.y, v.z );

				}

				return result.array;

			};

			let seed = 7;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 - 0.5;

			const matrix = new Matrix4().compose( new Vector3( 1, - 2, 3 ), new Quaternion( 0.1, 0.2, 0.3, 0.9 ).normalize(), new Vector3( 1.5, 0.5, 2 ) );
			const perspective = new Matrix4().makePerspective( - 1, 1, 1, - 1, 0.5, 100 );
			const normalMatrix = new Matrix3().getNormalMatrix( matrix );

			const floats = new Float32Array( 3 * 300 ).map( () => random() * 100 );
			floats[ 5 ] = NaN;
			floats[ 7 ] = - 0;
			floats[ 11 ] = Infinity;

			const attributes = {
				'float32': new BufferAttribute( floats, 3 ),
				'normalized float32': new BufferAttribute( floats, 3, true ),
				'float64': new BufferAttribute( new Float64Array( floats ), 3 ),
				'normalized int16': new Int16BufferAttribute( new Int16Array( 3 * 300 ).map( () => random() * 60000 ), 3, true ),
				'four components': new BufferAttribute( new Float32Array( 4 * 300 ).map( () => random() * 100 ), 4 ),
				'one value left over at the end': new BufferAttribute( floats.slice( 0, 3 * 100 + 1 ), 3 ),
				'two values left over at the end': new BufferAttribute( floats.slice( 0, 3 * 100 + 2 ), 3 )
			};

			for ( const name in attributes ) {

				const attribute = attributes[ name ];

				assert.ok( identical( attribute.clone().applyMatrix4( matrix ).array, reference( attribute, v => v.applyMatrix4( matrix ) ) ), name + ': applyMatrix4() writes what the accessors write' );
				assert.ok( identical( attribute.clone().applyMatrix4( perspective ).array, reference( attribute, v => v.applyMatrix4( perspective ) ) ), name + ': applyMatrix4() with a projection writes what the accessors write' );
				assert.ok( identical( attribute.clone().applyNormalMatrix( normalMatrix ).array, reference( attribute, v => v.applyNormalMatrix( normalMatrix ) ) ), name + ': applyNormalMatrix() writes what the accessors write' );

			}

			const moved = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ).applyMatrix4( new Matrix4().makeTranslation( 10, 20, 30 ) );
			assert.deepEqual( Array.from( moved.array ), [ 11, 22, 33, 14, 25, 36 ], 'applyMatrix4() translates the vectors in place' );
			assert.strictEqual( moved.applyMatrix4( new Matrix4() ), moved, 'applyMatrix4() returns the attribute' );

		} );

		QUnit.test( 'applyMatrix3/transformDirection', ( assert ) => {

			const identical = ( a, b ) => {

				if ( a.length !== b.length ) return false;

				for ( let i = 0; i < a.length; i ++ ) if ( ! Object.is( a[ i ], b[ i ] ) ) return false;

				return true;

			};

			// the result of the accessors: read a vector, transform it and write it back
			const reference = ( attribute, apply ) => {

				const result = attribute.clone();
				const v = new Vector3();

				for ( let i = 0; i < result.count; i ++ ) {

					apply( v.fromBufferAttribute( result, i ) );
					result.setXYZ( i, v.x, v.y, v.z );

				}

				return result.array;

			};

			const reference2 = ( attribute, apply ) => {

				const result = attribute.clone();
				const v = new Vector2();

				for ( let i = 0; i < result.count; i ++ ) {

					apply( v.fromBufferAttribute( result, i ) );
					result.setXY( i, v.x, v.y );

				}

				return result.array;

			};

			let seed = 11;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647 - 0.5;

			const matrix3 = new Matrix3().set( 1.5, - 0.5, 2, 0.25, 0.75, - 1, 3, 0.1, 0.5 );
			const matrix4 = new Matrix4().compose( new Vector3( 1, - 2, 3 ), new Quaternion( 0.1, 0.2, 0.3, 0.9 ).normalize(), new Vector3( 1.5, 0.5, 2 ) );

			const floats = new Float32Array( 12 * 100 ).map( () => random() * 100 );
			floats[ 5 ] = NaN;
			floats[ 7 ] = - 0;
			floats[ 11 ] = Infinity;
			floats[ 14 ] = 0;
			floats[ 15 ] = 0;
			floats[ 16 ] = 0;

			const int16 = new Int16Array( 12 * 100 ).map( () => random() * 60000 );

			const attributes = {
				'float32': ( itemSize ) => new BufferAttribute( floats.slice(), itemSize ),
				'normalized float32': ( itemSize ) => new BufferAttribute( floats.slice(), itemSize, true ),
				'float64': ( itemSize ) => new BufferAttribute( new Float64Array( floats ), itemSize ),
				'normalized int16': ( itemSize ) => new Int16BufferAttribute( int16.slice(), itemSize, true ),
				'uint16': ( itemSize ) => new Uint16BufferAttribute( new Uint16Array( int16 ), itemSize ),
				'one value left over at the end': ( itemSize ) => new BufferAttribute( floats.slice( 0, itemSize * 100 + 1 ), itemSize ),
				'two values left over at the end': ( itemSize ) => new BufferAttribute( floats.slice( 0, itemSize * 100 + 2 ), itemSize ),
				'empty': ( itemSize ) => new BufferAttribute( new Float32Array( 0 ), itemSize )
			};

			for ( const name in attributes ) {

				const three = attributes[ name ]( 3 );
				const two = attributes[ name ]( 2 );
				const four = attributes[ name ]( 4 );
				const one = attributes[ name ]( 1 );

				assert.ok( identical( three.clone().applyMatrix3( matrix3 ).array, reference( three, v => v.applyMatrix3( matrix3 ) ) ), name + ', three components: applyMatrix3() writes what the accessors write' );
				assert.ok( identical( two.clone().applyMatrix3( matrix3 ).array, reference2( two, v => v.applyMatrix3( matrix3 ) ) ), name + ', two components: applyMatrix3() writes what the accessors write' );
				assert.ok( identical( four.clone().applyMatrix3( matrix3 ).array, four.array ), name + ', four components: applyMatrix3() leaves the values alone' );
				assert.ok( identical( one.clone().applyMatrix3( matrix3 ).array, one.array ), name + ', one component: applyMatrix3() leaves the values alone' );

				assert.ok( identical( three.clone().transformDirection( matrix4 ).array, reference( three, v => v.transformDirection( matrix4 ) ) ), name + ', three components: transformDirection() writes what the accessors write' );
				assert.ok( identical( four.clone().transformDirection( matrix4 ).array, reference( four, v => v.transformDirection( matrix4 ) ) ), name + ', four components: transformDirection() writes what the accessors write' );
				assert.ok( identical( two.clone().transformDirection( matrix4 ).array, reference( two, v => v.transformDirection( matrix4 ) ) ), name + ', two components: transformDirection() writes what the accessors write' );
				assert.ok( identical( one.clone().transformDirection( matrix4 ).array, reference( one, v => v.transformDirection( matrix4 ) ) ), name + ', one component: transformDirection() writes what the accessors write' );

			}

			const scaled = new BufferAttribute( new Float32Array( [ 1, 0, 0, 0, 1, 0 ] ), 3 ).applyMatrix3( new Matrix3().set( 2, 0, 0, 0, 3, 0, 0, 0, 4 ) );
			assert.deepEqual( Array.from( scaled.array ), [ 2, 0, 0, 0, 3, 0 ], 'applyMatrix3() transforms the vectors in place' );

			const planar = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4 ] ), 2 ).applyMatrix3( new Matrix3().set( 2, 0, 0, 0, 3, 0, 0, 0, 1 ) );
			assert.deepEqual( Array.from( planar.array ), [ 2, 6, 6, 12 ], 'applyMatrix3() transforms the vectors of two components in place' );
			assert.strictEqual( planar.applyMatrix3( new Matrix3() ), planar, 'applyMatrix3() returns the attribute' );

			const tangents = new BufferAttribute( new Float32Array( [ 5, 0, 0, - 1, 0, 0, 7, 1 ] ), 4 ).transformDirection( new Matrix4().makeScale( 2, 2, 2 ) );
			assert.deepEqual( Array.from( tangents.array ), [ 1, 0, 0, - 1, 0, 0, 1, 1 ], 'transformDirection() normalizes the vectors and keeps the fourth component' );
			assert.strictEqual( tangents.transformDirection( new Matrix4() ), tangents, 'transformDirection() returns the attribute' );

		} );

		QUnit.test( 'applyMatrix3/transformDirection - Float32 data is transformed without the accessors', ( assert ) => {

			// the accessors are shared by every kind of attribute, and V8 gets slow at them as soon as an application has used several kinds of typed arrays

			const accessors = [ 'getX', 'getY', 'getZ', 'getW', 'setX', 'setY', 'setZ', 'setW', 'setXY', 'setXYZ', 'setXYZW' ];

			const calls = ( attribute, method ) => {

				let count = 0;

				for ( const name of accessors ) {

					const original = attribute[ name ];

					attribute[ name ] = function () {

						count ++;

						return original.apply( this, arguments );

					};

				}

				attribute[ method.name ]( method.matrix );

				return count;

			};

			const m3 = new Matrix3().set( 1.5, - 0.5, 2, 0.25, 0.75, - 1, 3, 0.1, 0.5 );
			const m4 = new Matrix4().makeRotationX( 0.3 );

			const cases = [
				{ name: 'applyMatrix3 with two components', itemSize: 2, method: { name: 'applyMatrix3', matrix: m3 } },
				{ name: 'applyMatrix3 with three components', itemSize: 3, method: { name: 'applyMatrix3', matrix: m3 } },
				{ name: 'transformDirection with three components', itemSize: 3, method: { name: 'transformDirection', matrix: m4 } },
				{ name: 'transformDirection with four components', itemSize: 4, method: { name: 'transformDirection', matrix: m4 } }
			];

			for ( const { name, itemSize, method } of cases ) {

				const float32 = new BufferAttribute( new Float32Array( itemSize * 10 ).fill( 1 ), itemSize );
				const float64 = new BufferAttribute( new Float64Array( itemSize * 10 ).fill( 1 ), itemSize );

				assert.strictEqual( calls( float32, method ), 0, name + ': a Float32Array is transformed without the accessors' );
				assert.ok( calls( float64, method ) > 0, name + ': other arrays still go through the accessors' );

			}

		} );

		QUnit.test( 'onUpload', ( assert ) => {

			const a = new BufferAttribute();
			const func = function () { };

			a.onUpload( func );

			assert.strictEqual( a.onUploadCallback, func, 'Check callback was set properly' );

		} );

		QUnit.test( 'clone', ( assert ) => {

			const attr = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 0.12, - 12 ] ), 2 );
			const attrCopy = attr.clone();

			assert.ok( attr.array.length === attrCopy.array.length, 'attribute was cloned' );
			for ( let i = 0; i < attr.array.length; i ++ ) {

				assert.ok( attr.array[ i ] === attrCopy.array[ i ], 'array item is equal' );

			}

		} );

		QUnit.test( 'clone - every kind of attribute', ( assert ) => {

			const kinds = {
				BufferAttribute: () => new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ),
				Int8BufferAttribute: () => new Int8BufferAttribute( [ 1, - 2, 3, 4, 5, - 6 ], 3, true ),
				Uint8BufferAttribute: () => new Uint8BufferAttribute( [ 1, 2, 3, 4, 5, 255 ], 3, true ),
				Uint8ClampedBufferAttribute: () => new Uint8ClampedBufferAttribute( [ 1, 2, 3, 4, 5, 255 ], 3 ),
				Int16BufferAttribute: () => new Int16BufferAttribute( [ 1, - 2, 3, 4, 5, - 6 ], 2, true ),
				Uint16BufferAttribute: () => new Uint16BufferAttribute( [ 1, 2, 3, 4, 5, 6 ], 1 ),
				Int32BufferAttribute: () => new Int32BufferAttribute( [ 1, - 2, 3, 4, 5, - 6 ], 3 ),
				Uint32BufferAttribute: () => new Uint32BufferAttribute( [ 1, 2, 3, 4, 5, 6 ], 3 ),
				Float16BufferAttribute: () => new Float16BufferAttribute( [ 1, 0.5, 3, 4, 0.25, - 6 ], 3 ),
				Float32BufferAttribute: () => new Float32BufferAttribute( [ 1, 0.1, 3, 4, 5, - 6.5 ], 3 ),
				InstancedBufferAttribute: () => new InstancedBufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 2, false, 3 )
			};

			for ( const name in kinds ) {

				const source = kinds[ name ]();
				source.name = 'name';
				source.usage = DynamicDrawUsage;
				source.gpuType = 1015;

				const result = source.clone();

				assert.ok( result !== source, name + ': a new attribute' );
				assert.strictEqual( result.constructor, source.constructor, name + ': the same class' );
				assert.ok( result.array !== source.array, name + ': a new array' );
				assert.strictEqual( result.array.constructor, source.array.constructor, name + ': the same kind of array' );
				assert.deepEqual( Array.from( result.array ), Array.from( source.array ), name + ': the same values' );
				assert.strictEqual( result.itemSize, source.itemSize, name + ': itemSize' );
				assert.strictEqual( result.count, source.count, name + ': count' );
				assert.strictEqual( result.normalized, source.normalized, name + ': normalized' );
				assert.strictEqual( result.name, 'name', name + ': name' );
				assert.strictEqual( result.usage, DynamicDrawUsage, name + ': usage' );
				assert.strictEqual( result.gpuType, 1015, name + ': gpuType' );
				assert.strictEqual( result._normalizationScale, source._normalizationScale, name + ': normalization scale' );
				if ( source.isInstancedBufferAttribute ) assert.strictEqual( result.meshPerAttribute, 3, name + ': meshPerAttribute' );

				result.array[ 0 ] = 99;
				assert.notStrictEqual( source.array[ 0 ], 99, name + ': the arrays are independent' );

			}

		} );

		QUnit.test( 'clone - the array is copied once', ( assert ) => {

			// The constructors of the typed subclasses copy the array they are given, clone() used to hand them the whole array before copy() copied it again.

			const OriginalFloat32Array = globalThis.Float32Array;
			const OriginalUint16Array = globalThis.Uint16Array;
			const copied = [];

			const spy = ( Original ) => class extends Original {

				constructor( ...args ) {

					super( ...args );
					if ( this.length > 0 ) copied.push( this.length );

				}

			};

			const float32 = new Float32BufferAttribute( new Array( 3000 ).fill( 0.5 ), 3 );
			const uint16 = new Uint16BufferAttribute( new Array( 3000 ).fill( 7 ), 1 );

			let float32Clone, uint16Clone;

			try {

				globalThis.Float32Array = spy( OriginalFloat32Array );
				globalThis.Uint16Array = spy( OriginalUint16Array );

				float32Clone = float32.clone();
				uint16Clone = uint16.clone();

			} finally {

				globalThis.Float32Array = OriginalFloat32Array;
				globalThis.Uint16Array = OriginalUint16Array;

			}

			assert.deepEqual( copied, [], 'the constructors of the subclasses do not copy the array of the source' );
			assert.strictEqual( float32Clone.array.length, 3000, 'the Float32 clone has the data' );
			assert.strictEqual( uint16Clone.array.length, 3000, 'the Uint16 clone has the data' );

		} );

		QUnit.test( 'toJSON', ( assert ) => {

			const attr = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 );
			assert.deepEqual( attr.toJSON(), {
				itemSize: 3,
				type: 'Float32Array',
				array: [ 1, 2, 3, 4, 5, 6 ],
				normalized: false,
				name: '',
				usage: StaticDrawUsage,
				gpuType: FloatType
			}, 'Serialized to JSON as expected' );

			const attr2 = new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3, true );
			attr2.name = 'attributeName';
			attr2.setUsage( DynamicDrawUsage );
			attr2.addUpdateRange( 1, 2 );
			assert.deepEqual( attr2.toJSON(), {
				itemSize: 3,
				type: 'Float32Array',
				array: [ 1, 2, 3, 4, 5, 6 ],
				normalized: true,
				name: 'attributeName',
				usage: DynamicDrawUsage,
				gpuType: FloatType
			}, 'Serialized to JSON as expected with non-default values' );

		} );

		QUnit.test( 'toJSON - every kind of array', ( assert ) => {

			const same = ( a, b ) => a.length === b.length && Array.prototype.every.call( a, ( value, i ) => Object.is( value, b[ i ] ) );

			const arrays = [
				Float32Array.of( 1.5, - 0, NaN, Infinity, - Infinity, 0.1, - 2, 3e38, 1e-45 ),
				Float64Array.of( 1.5, - 0, NaN, Infinity, - Infinity, 0.1, - 2, 1e308, 5e-324 ),
				Int8Array.of( - 128, - 1, 0, 1, 127 ),
				Uint8Array.of( 0, 1, 127, 128, 255 ),
				Uint8ClampedArray.of( 0, 1, 127, 128, 255 ),
				Int16Array.of( - 32768, - 1, 0, 1, 32767 ),
				Uint16Array.of( 0, 1, 32767, 32768, 65535 ),
				Int32Array.of( - 2147483648, - 1, 0, 1, 2147483647 ),
				Uint32Array.of( 0, 1, 2147483647, 2147483648, 4294967295 ),
				new Float32Array( 0 )
			];

			for ( const array of arrays ) {

				const name = array.constructor.name + '( ' + array.length + ' ): ';
				const json = new BufferAttribute( array, 1 ).toJSON();
				const expected = Array.from( array );

				assert.strictEqual( json.type, array.constructor.name, name + 'the type is the name of the constructor' );
				assert.ok( Array.isArray( json.array ), name + 'the values are in a plain array' );
				assert.ok( same( json.array, expected ), name + 'the values are those of the array, NaN, -0 and the infinities too' );
				assert.ok( expected.every( ( value, i ) => i in json.array ), name + 'the array has no hole' );
				assert.strictEqual( JSON.stringify( json.array ), JSON.stringify( expected ), name + 'the JSON text is the same' );

			}

			const instanced = new InstancedBufferAttribute( Float32Array.of( 1, 2, 3, 4 ), 2, false, 3 ).toJSON();

			assert.deepEqual( instanced.array, [ 1, 2, 3, 4 ], 'the values of an instanced attribute' );
			assert.strictEqual( instanced.meshPerAttribute, 3, 'meshPerAttribute of an instanced attribute' );

		} );

		QUnit.test( 'toJSON - the values are copied without Array.from()', ( assert ) => {

			const from = Array.from;
			let calls = 0;

			Array.from = function () {

				calls ++;

				return from.apply( this, arguments );

			};

			try {

				new BufferAttribute( new Float32Array( 12 ), 3 ).toJSON();

			} finally {

				Array.from = from;

			}

			assert.strictEqual( calls, 0, 'toJSON() does not go through Array.from(), which takes 30 ns per value' );

		} );

		// OTHERS
		QUnit.test( 'count', ( assert ) => {

			assert.ok(
				new BufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6 ] ), 3 ).count === 2,
				'count is equal to the number of chunks'
			);

		} );

	} );

	QUnit.module( 'Int8BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Int8BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Int8BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Int8BufferAttribute();
			assert.ok( object, 'Can instantiate an Int8BufferAttribute.' );

		} );

	} );

	QUnit.module( 'Uint8BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Uint8BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Uint8BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Uint8BufferAttribute();
			assert.ok( object, 'Can instantiate a Uint8BufferAttribute.' );

		} );

	} );

	QUnit.module( 'Uint8ClampedBufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Uint8ClampedBufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Uint8ClampedBufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Uint8ClampedBufferAttribute();
			assert.ok( object, 'Can instantiate a Uint8ClampedBufferAttribute.' );

		} );

	} );

	QUnit.module( 'Int16BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Int16BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Int16BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Int16BufferAttribute();
			assert.ok( object, 'Can instantiate an Int16BufferAttribute.' );

		} );

	} );

	QUnit.module( 'Uint16BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Uint16BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Uint16BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Uint16BufferAttribute();
			assert.ok( object, 'Can instantiate a Uint16BufferAttribute.' );

		} );

	} );

	QUnit.module( 'Int32BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Int32BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Int32BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Int32BufferAttribute();
			assert.ok( object, 'Can instantiate an Int32BufferAttribute.' );

		} );

	} );

	QUnit.module( 'Uint32BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Uint32BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Uint32BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Uint32BufferAttribute();
			assert.ok( object, 'Can instantiate a Uint32BufferAttribute.' );

		} );

	} );

	QUnit.module( 'Float16BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Float16BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Float16BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Float16BufferAttribute();
			assert.ok( object, 'Can instantiate a Float16BufferAttribute.' );

		} );

		QUnit.test( 'set[X, Y, Z, W, XYZ, XYZW]/get[X, Y, Z, W]', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8 ] );
			const a = new Float16BufferAttribute( f32a, 4, false );
			const expected = new Float32Array( [ 1, 2, - 3, - 4, - 5, - 6, 7, 8 ] );

			a.setX( 1, a.getX( 1 ) * - 1 );
			a.setY( 1, a.getY( 1 ) * - 1 );
			a.setZ( 0, a.getZ( 0 ) * - 1 );
			a.setW( 0, a.getW( 0 ) * - 1 );

			assert.deepEqual( Array.from( a.array ), Array.from( expected ), 'Check all set* calls set the correct values' );

		} );

		QUnit.test( 'setXY', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4 ] );
			const a = new Float16BufferAttribute( f32a, 2, false );
			const expected = new Float32Array( [ - 1, - 2, 3, 4 ] );

			a.setXY( 0, - 1, - 2 );

			assert.deepEqual( Array.from( a.array ), Array.from( expected ), 'Check for the correct values' );

		} );

		QUnit.test( 'setXYZ', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4, 5, 6 ] );
			const a = new Float16BufferAttribute( f32a, 3, false );
			const expected = new Float32Array( [ 1, 2, 3, - 4, - 5, - 6 ] );

			a.setXYZ( 1, - 4, - 5, - 6 );

			assert.deepEqual( Array.from( a.array ), Array.from( expected ), 'Check for the correct values' );

		} );

		QUnit.test( 'setXYZW', ( assert ) => {

			const f32a = new Float32Array( [ 1, 2, 3, 4 ] );
			const a = new Float16BufferAttribute( f32a, 4, false );
			const expected = new Float32Array( [ - 1, - 2, - 3, - 4 ] );

			a.setXYZW( 0, - 1, - 2, - 3, - 4 );

			assert.deepEqual( Array.from( a.array ), Array.from( expected ), 'Check for the correct values' );

		} );

	} );

	QUnit.module( 'Float32BufferAttribute', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Float32BufferAttribute();
			assert.strictEqual(
				object instanceof BufferAttribute, true,
				'Float32BufferAttribute extends from BufferAttribute'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Float32BufferAttribute();
			assert.ok( object, 'Can instantiate a Float32BufferAttribute.' );

		} );

	} );

} );
