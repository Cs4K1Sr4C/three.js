import { Volume } from '../../../../examples/jsm/misc/Volume.js';

// The numbers that a volume of each type of data has: the smallest and the largest of the type among them
const typedValues = [
	[ Uint8Array, [ 7, 200, 0, 255, 128, 1 ]],
	[ Int8Array, [ - 128, 127, 0, 5, - 1 ]],
	[ Uint16Array, [ 1000, 0, 65535, 32768 ]],
	[ Int16Array, [ - 32768, 32767, 0, - 5, 300 ]],
	[ Uint32Array, [ 4294967295, 0, 70000, 2147483648 ]],
	[ Int32Array, [ - 2147483648, 2147483647, 0, - 70000, 1 ]],
	[ Float32Array, [ - 1.5, 2.25, 1e30, - 1e-30, 0.1 ]],
	[ Float64Array, [ - Math.PI, 1e300, - 1e300, 2 ** - 1000, 0 ]]
];

// The minimum and the maximum, as a loop that knows nothing about the class finds them
function minMax( values ) {

	let min = Infinity;
	let max = - Infinity;

	for ( const value of values ) {

		if ( Number.isNaN( value ) ) continue;
		if ( value < min ) min = value;
		if ( value > max ) max = value;

	}

	return [ min, max ];

}

function createVolume( data ) {

	const volume = new Volume();
	volume.data = data;

	return volume;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Misc', () => {

		QUnit.module( 'Volume', () => {

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				assert.ok( new Volume() instanceof Volume, 'Can instantiate a Volume.' );

				const volume = new Volume( 2, 3, 4, 'float32', new ArrayBuffer( 96 ) );

				assert.deepEqual( [ volume.xLength, volume.yLength, volume.zLength ], [ 2, 3, 4 ], 'The lengths are set.' );
				assert.ok( volume.data instanceof Float32Array, 'The data has the type of the volume.' );
				assert.strictEqual( volume.data.length, 24, 'The data has a number for each voxel.' );

			} );

			// PUBLIC
			QUnit.test( 'computeMinMax() finds the smallest and the largest value of every type of data', ( assert ) => {

				for ( const [ Type, values ] of typedValues ) {

					const volume = createVolume( new Type( values ) );
					const expected = minMax( volume.data );
					const result = volume.computeMinMax();

					assert.deepEqual( result, expected, Type.name + ': the minimum and the maximum are returned' );
					assert.strictEqual( volume.min, result[ 0 ], Type.name + ': the minimum is stored' );
					assert.strictEqual( volume.max, result[ 1 ], Type.name + ': the maximum is stored' );

				}

			} );

			QUnit.test( 'computeMinMax() does not depend on where the values are', ( assert ) => {

				for ( const [ Type, values ] of typedValues ) {

					// every order of the values is a rotation or a reversal of this one, and the extremes are in every place in turn
					const base = Array.from( new Type( values ) );
					const expected = minMax( base );

					for ( let shift = 0; shift < base.length; shift ++ ) {

						const rotated = base.slice( shift ).concat( base.slice( 0, shift ) );

						assert.deepEqual( createVolume( new Type( rotated ) ).computeMinMax(), expected, Type.name + ': rotated by ' + shift );
						assert.deepEqual( createVolume( new Type( rotated.reverse() ) ).computeMinMax(), expected, Type.name + ': rotated by ' + shift + ' and reversed' );

					}

				}

			} );

			QUnit.test( 'computeMinMax() has the first and the last value too, and lengths that are not a multiple of anything', ( assert ) => {

				for ( const length of [ 1, 2, 3, 4, 5, 7, 8, 9, 15, 16, 17, 31, 33, 100, 1001 ] ) {

					for ( const place of [ 0, length - 1, length >> 1 ] ) {

						// the smallest value is in one place, all others are larger
						const small = new Float32Array( length ).fill( 10 );
						small[ place ] = - 3;

						assert.deepEqual( createVolume( small ).computeMinMax(), length === 1 ? [ - 3, - 3 ] : [ - 3, 10 ], length + ' values, the smallest in ' + place );

						// the largest value is in one place, all others are smaller
						const large = new Float32Array( length ).fill( - 10 );
						large[ place ] = 3;

						assert.deepEqual( createVolume( large ).computeMinMax(), length === 1 ? [ 3, 3 ] : [ - 10, 3 ], length + ' values, the largest in ' + place );

					}

				}

			} );

			QUnit.test( 'computeMinMax() skips NaN', ( assert ) => {

				assert.deepEqual( createVolume( new Float32Array( [ NaN, 3, NaN, - 2, NaN ] ) ).computeMinMax(), [ - 2, 3 ], 'NaN between the values' );
				assert.deepEqual( createVolume( new Float32Array( [ NaN, 1, 2 ] ) ).computeMinMax(), [ 1, 2 ], 'NaN first' );
				assert.deepEqual( createVolume( new Float64Array( [ 1, 2, NaN ] ) ).computeMinMax(), [ 1, 2 ], 'NaN last' );
				assert.deepEqual( createVolume( new Float64Array( [ NaN, NaN, 5, NaN ] ) ).computeMinMax(), [ 5, 5 ], 'one number between the NaN' );

				const volume = createVolume( new Float32Array( [ NaN, NaN ] ) );

				assert.deepEqual( volume.computeMinMax(), [ Infinity, - Infinity ], 'only NaN: nothing was found' );
				assert.strictEqual( volume.min, Infinity, 'only NaN: the minimum' );
				assert.strictEqual( volume.max, - Infinity, 'only NaN: the maximum' );

			} );

			QUnit.test( 'computeMinMax() with infinite values', ( assert ) => {

				assert.deepEqual( createVolume( new Float32Array( [ - Infinity, 1, Infinity ] ) ).computeMinMax(), [ - Infinity, Infinity ], 'both' );
				assert.deepEqual( createVolume( new Float32Array( [ 1, Infinity, 2 ] ) ).computeMinMax(), [ 1, Infinity ], 'plus infinity' );
				assert.deepEqual( createVolume( new Float64Array( [ 1, - Infinity, 2 ] ) ).computeMinMax(), [ - Infinity, 2 ], 'minus infinity' );
				assert.deepEqual( createVolume( new Float64Array( [ Infinity, NaN ] ) ).computeMinMax(), [ Infinity, Infinity ], 'only plus infinity' );
				assert.deepEqual( createVolume( new Float64Array( [ NaN, - Infinity ] ) ).computeMinMax(), [ - Infinity, - Infinity ], 'only minus infinity' );

			} );

			QUnit.test( 'computeMinMax() of values of one sign and of equal values', ( assert ) => {

				// the maximum of negative values is not 0 and the minimum of positive values is not 0
				assert.deepEqual( createVolume( new Float32Array( [ - 5, - 3, - 9 ] ) ).computeMinMax(), [ - 9, - 3 ], 'negative values' );
				assert.deepEqual( createVolume( new Int16Array( [ 5, 3, 9 ] ) ).computeMinMax(), [ 3, 9 ], 'positive values' );
				assert.deepEqual( createVolume( new Uint8Array( [ 4, 4, 4, 4 ] ) ).computeMinMax(), [ 4, 4 ], 'equal values' );
				assert.deepEqual( createVolume( new Float64Array( [ 2.5 ] ) ).computeMinMax(), [ 2.5, 2.5 ], 'one value' );

				const zeros = createVolume( new Float32Array( 6 ) ).computeMinMax();

				assert.ok( zeros[ 0 ] === 0 && zeros[ 1 ] === 0, 'zeros' );

			} );

			QUnit.test( 'computeMinMax() of an empty volume', ( assert ) => {

				const volume = createVolume( new Uint8Array( 0 ) );

				assert.deepEqual( volume.computeMinMax(), [ Infinity, - Infinity ], 'nothing was found' );
				assert.strictEqual( volume.min, Infinity, 'the minimum' );
				assert.strictEqual( volume.max, - Infinity, 'the maximum' );

			} );

			QUnit.test( 'computeMinMax() of data that is not a typed array', ( assert ) => {

				assert.deepEqual( createVolume( [ 3, - 1, NaN, 8, 0 ] ).computeMinMax(), [ - 1, 8 ], 'an array of numbers' );

			} );

			QUnit.test( 'computeMinMax() does not change the data, and gives the same result each time', ( assert ) => {

				const data = new Float32Array( [ 3, NaN, - 7, 0, 12, 1e-20 ] );
				const copy = new Float32Array( data );
				const volume = createVolume( data );

				const first = volume.computeMinMax();
				const second = volume.computeMinMax();

				assert.deepEqual( first, second, 'the same result' );
				assert.notStrictEqual( first, second, 'a new array for each call' );
				assert.ok( data.every( ( value, i ) => Object.is( value, copy[ i ] ) ), 'the data is not changed' );

				// the data can be replaced
				volume.data = new Float32Array( [ 1, 2 ] );

				assert.deepEqual( volume.computeMinMax(), [ 1, 2 ], 'the data of the moment' );
				assert.deepEqual( [ volume.min, volume.max ], [ 1, 2 ], 'the stored values are the ones of the moment' );

			} );

			QUnit.test( 'computeMinMax() of volumes with many values', ( assert ) => {

				let seed = 12345;
				const random = () => {

					seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
					return seed / 4294967296;

				};

				for ( const [ Type ] of typedValues ) {

					const isFloat = Type === Float32Array || Type === Float64Array;

					for ( const length of [ 1000, 4097 ] ) {

						const data = new Type( length );
						const scale = Type.BYTES_PER_ELEMENT > 2 ? 1e6 : 100;

						for ( let i = 0; i < length; i ++ ) {

							data[ i ] = ( random() - 0.3 ) * scale;

							// a few NaN and some ranges of the same value in the data of floats
							if ( isFloat && random() < 0.01 ) data[ i ] = NaN;
							if ( i > 10 && random() < 0.3 ) data[ i ] = data[ i - 1 ];

						}

						assert.deepEqual( createVolume( data ).computeMinMax(), minMax( data ), Type.name + ' ' + length + ' random values' );

					}

				}

			} );

		} );

	} );

} );
