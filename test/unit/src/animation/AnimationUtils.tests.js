import { AnimationUtils } from '../../../../src/animation/AnimationUtils.js';

import { Vector3 } from '../../../../src/math/Vector3.js';

export default QUnit.module( 'Animation', () => {

	QUnit.module( 'AnimationUtils', () => {

		// PUBLIC
		QUnit.test( 'flattenJSON', ( assert ) => {

			let times = [];
			let values = [];

			// arrays of values, a key without a value is skipped

			AnimationUtils.flattenJSON( [
				{ time: 0, value: [ 1, 2, 3 ] },
				{ time: 1 },
				{ time: 2, value: [ 4, 5, 6 ] }
			], times, values, 'value' );

			assert.smartEqual( times, [ 0, 2 ], 'The times of the keys that have a value' );
			assert.smartEqual( values, [ 1, 2, 3, 4, 5, 6 ], 'The elements of the values one after the other' );

			// an array with a hole gives undefined for it, like the elements of an iterated array

			times = [];
			values = [];

			AnimationUtils.flattenJSON( [ { time: 0, value: [ 1, , 3 ] } ], times, values, 'value' ); // eslint-disable-line no-sparse-arrays

			assert.strictEqual( values.length, 3, 'The hole of an array is kept as an element' );
			assert.strictEqual( values[ 1 ], undefined, 'The element of the hole is undefined' );

			// vectors and numbers

			times = [];
			values = [];

			AnimationUtils.flattenJSON( [ { time: 0, value: new Vector3( 1, 2, 3 ) }, { time: 1, value: new Vector3( 4, 5, 6 ) } ], times, values, 'value' );

			assert.smartEqual( times, [ 0, 1 ], 'The times of the vectors' );
			assert.smartEqual( values, [ 1, 2, 3, 4, 5, 6 ], 'The components of the vectors' );

			times = [];
			values = [];

			AnimationUtils.flattenJSON( [ { time: 0, value: 7 }, { time: 1, value: 8 } ], times, values, 'value' );

			assert.smartEqual( values, [ 7, 8 ], 'The numbers as they are' );

			// the number of the elements of a key is not limited by the number of arguments of a call

			for ( const count of [ 8191, 8192, 250000 ] ) {

				const big = new Array( count );

				for ( let i = 0; i < count; i ++ ) big[ i ] = i;

				times = [];
				values = [];

				let error = null;

				try {

					AnimationUtils.flattenJSON( [ { time: 0, value: big }, { time: 1, value: [ 1, 2, 3 ] } ], times, values, 'value' );

				} catch ( e ) {

					error = e;

				}

				assert.strictEqual( error, null, 'A key with ' + count + ' elements can be flattened' );
				assert.strictEqual( values.length, count + 3, count + ': All elements of both keys are in the values' );
				assert.strictEqual( values[ 0 ], 0, count + ': The first element of the first key' );
				assert.strictEqual( values[ count - 1 ], count - 1, count + ': The last element of the first key' );
				assert.strictEqual( values[ count + 2 ], 3, count + ': The last element of the second key' );

			}

		} );

	} );

} );
