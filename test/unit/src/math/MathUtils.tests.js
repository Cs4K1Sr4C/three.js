import * as MathUtils from '../../../../src/math/MathUtils.js';

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'Math', () => {

		// PUBLIC STUFF
		QUnit.test( 'generateUUID', ( assert ) => {

			const a = MathUtils.generateUUID();
			const regex = /[A-Z0-9]{8}-[A-Z0-9]{4}-4[A-Z0-9]{3}-[A-Z0-9]{4}-[A-Z0-9]{12}/i;
			// note the fixed '4' here ----------^

			assert.ok( regex.test( a ), 'Generated UUID matches the expected pattern' );

		} );

		QUnit.test( 'generateUUID/random numbers', ( assert ) => {

			// The reference builds the id from a table of byte strings. For the same four random numbers
			// the library has to return exactly the same lowercase string, whatever the numbers are.

			const table = [];
			for ( let i = 0; i < 256; i ++ ) table[ i ] = ( i < 16 ? '0' : '' ) + i.toString( 16 );

			function reference( d0, d1, d2, d3 ) {

				return ( table[ d0 & 0xff ] + table[ d0 >> 8 & 0xff ] + table[ d0 >> 16 & 0xff ] + table[ d0 >> 24 & 0xff ] + '-' +
					table[ d1 & 0xff ] + table[ d1 >> 8 & 0xff ] + '-' + table[ d1 >> 16 & 0x0f | 0x40 ] + table[ d1 >> 24 & 0xff ] + '-' +
					table[ d2 & 0x3f | 0x80 ] + table[ d2 >> 8 & 0xff ] + '-' + table[ d2 >> 16 & 0xff ] + table[ d2 >> 24 & 0xff ] +
					table[ d3 & 0xff ] + table[ d3 >> 8 & 0xff ] + table[ d3 >> 16 & 0xff ] + table[ d3 >> 24 & 0xff ] ).toLowerCase();

			}

			// the smallest and the largest numbers first, then a pseudo random sequence

			const numbers = [ 0, 0, 0, 0, 1 - Number.EPSILON / 2, 1 - Number.EPSILON / 2, 1 - Number.EPSILON / 2, 1 - Number.EPSILON / 2, 0.5, 0.25, 0.125, 0.0625 ];
			let state = 12345;

			for ( let i = 0; i < 4000; i ++ ) {

				state = ( state * 1664525 + 1013904223 ) >>> 0;
				numbers.push( state / 4294967296 );

			}

			const random = Math.random;
			let next = 0;
			const consumed = [];

			Math.random = () => {

				consumed.push( numbers[ next ] );
				return numbers[ next ++ ];

			};

			const ids = [];

			try {

				for ( let i = 0; i < numbers.length / 4; i ++ ) ids.push( MathUtils.generateUUID() );

			} finally {

				Math.random = random;

			}

			let different = 0;

			for ( let i = 0; i < ids.length; i ++ ) {

				const [ d0, d1, d2, d3 ] = consumed.slice( i * 4, i * 4 + 4 ).map( v => v * 0xffffffff | 0 );

				if ( ids[ i ] !== reference( d0, d1, d2, d3 ) ) different ++;

			}

			assert.strictEqual( ids.length, 1003, 'every call takes four random numbers' );
			assert.strictEqual( different, 0, 'same ids as the reference for the same random numbers' );
			assert.strictEqual( ids[ 0 ], '00000000-0000-4000-8000-000000000000', 'smallest numbers' );
			assert.strictEqual( ids[ 1 ], 'feffffff-feff-4fff-beff-fffffeffffff', 'largest numbers, 0xfffffffe is the largest value of a random number' );

		} );

		QUnit.test( 'clamp', ( assert ) => {

			assert.strictEqual( MathUtils.clamp( 0.5, 0, 1 ), 0.5, 'Value already within limits' );
			assert.strictEqual( MathUtils.clamp( 0, 0, 1 ), 0, 'Value equal to one limit' );
			assert.strictEqual( MathUtils.clamp( - 0.1, 0, 1 ), 0, 'Value too low' );
			assert.strictEqual( MathUtils.clamp( 1.1, 0, 1 ), 1, 'Value too high' );

		} );

		QUnit.test( 'euclideanModulo', ( assert ) => {

			assert.ok( isNaN( MathUtils.euclideanModulo( 6, 0 ) ), 'Division by zero returns NaN' );
			assert.strictEqual( MathUtils.euclideanModulo( 6, 1 ), 0, 'Division by trivial divisor' );
			assert.strictEqual( MathUtils.euclideanModulo( 6, 2 ), 0, 'Division by non-trivial divisor' );
			assert.strictEqual( MathUtils.euclideanModulo( 6, 5 ), 1, 'Division by itself - 1' );
			assert.strictEqual( MathUtils.euclideanModulo( 6, 6 ), 0, 'Division by itself' );
			assert.strictEqual( MathUtils.euclideanModulo( 6, 7 ), 6, 'Division by itself + 1' );

		} );

		QUnit.test( 'mapLinear', ( assert ) => {

			assert.strictEqual( MathUtils.mapLinear( 0.5, 0, 1, 0, 10 ), 5, 'Value within range' );
			assert.strictEqual( MathUtils.mapLinear( 0.0, 0, 1, 0, 10 ), 0, 'Value equal to lower boundary' );
			assert.strictEqual( MathUtils.mapLinear( 1.0, 0, 1, 0, 10 ), 10, 'Value equal to upper boundary' );

		} );

		QUnit.test( 'inverseLerp', ( assert ) => {

			assert.strictEqual( MathUtils.inverseLerp( 1, 2, 1.5 ), 0.5, '50% Percentage' );
			assert.strictEqual( MathUtils.inverseLerp( 1, 2, 2 ), 1, '100% Percentage' );
			assert.strictEqual( MathUtils.inverseLerp( 1, 2, 1 ), 0, '0% Percentage' );
			assert.strictEqual( MathUtils.inverseLerp( 1, 1, 1 ), 0, '0% Percentage, no NaN value' );

		} );

		QUnit.test( 'lerp', ( assert ) => {

			assert.strictEqual( MathUtils.lerp( 1, 2, 0 ), 1, 'Value equal to lower boundary' );
			assert.strictEqual( MathUtils.lerp( 1, 2, 1 ), 2, 'Value equal to upper boundary' );
			assert.strictEqual( MathUtils.lerp( 1, 2, 0.4 ), 1.4, 'Value within range' );

		} );

		QUnit.test( 'damp', ( assert ) => {

			assert.strictEqual( MathUtils.damp( 1, 2, 0, 0.016 ), 1, 'Value equal to lower boundary' );
			assert.strictEqual( MathUtils.damp( 1, 2, 10, 0.016 ), 1.1478562110337887, 'Value within range' );

		} );

		QUnit.test( 'pingpong', ( assert ) => {

			assert.strictEqual( MathUtils.pingpong( 2.5 ), 0.5, 'Value at 2.5 is 0.5' );
			assert.strictEqual( MathUtils.pingpong( 2.5, 2 ), 1.5, 'Value at 2.5 with length of 2 is 1.5' );
			assert.strictEqual( MathUtils.pingpong( - 1.5 ), 0.5, 'Value at -1.5 is 0.5' );

		} );

		QUnit.test( 'smoothstep', ( assert ) => {

			assert.strictEqual( MathUtils.smoothstep( - 1, 0, 2 ), 0, 'Value lower than minimum' );
			assert.strictEqual( MathUtils.smoothstep( 0, 0, 2 ), 0, 'Value equal to minimum' );
			assert.strictEqual( MathUtils.smoothstep( 0.5, 0, 2 ), 0.15625, 'Value within limits' );
			assert.strictEqual( MathUtils.smoothstep( 1, 0, 2 ), 0.5, 'Value within limits' );
			assert.strictEqual( MathUtils.smoothstep( 1.5, 0, 2 ), 0.84375, 'Value within limits' );
			assert.strictEqual( MathUtils.smoothstep( 2, 0, 2 ), 1, 'Value equal to maximum' );
			assert.strictEqual( MathUtils.smoothstep( 3, 0, 2 ), 1, 'Value higher than maximum' );

		} );

		QUnit.test( 'smootherstep', ( assert ) => {

			assert.strictEqual( MathUtils.smootherstep( - 1, 0, 2 ), 0, 'Value lower than minimum' );
			assert.strictEqual( MathUtils.smootherstep( 0, 0, 2 ), 0, 'Value equal to minimum' );
			assert.strictEqual( MathUtils.smootherstep( 0.5, 0, 2 ), 0.103515625, 'Value within limits' );
			assert.strictEqual( MathUtils.smootherstep( 1, 0, 2 ), 0.5, 'Value within limits' );
			assert.strictEqual( MathUtils.smootherstep( 1.5, 0, 2 ), 0.896484375, 'Value within limits' );
			assert.strictEqual( MathUtils.smootherstep( 2, 0, 2 ), 1, 'Value equal to maximum' );
			assert.strictEqual( MathUtils.smootherstep( 3, 0, 2 ), 1, 'Value higher than maximum' );

		} );

		QUnit.test( 'randInt', ( assert ) => {

			const low = 1, high = 3;
			const a = MathUtils.randInt( low, high );

			assert.ok( a >= low, 'Value equal to or higher than lower limit' );
			assert.ok( a <= high, 'Value equal to or lower than upper limit' );

		} );

		QUnit.test( 'randFloat', ( assert ) => {

			const low = 1, high = 3;
			const a = MathUtils.randFloat( low, high );

			assert.ok( a >= low, 'Value equal to or higher than lower limit' );
			assert.ok( a <= high, 'Value equal to or lower than upper limit' );

		} );

		QUnit.test( 'randFloatSpread', ( assert ) => {

			const a = MathUtils.randFloatSpread( 3 );

			assert.ok( a > - 3 / 2, 'Value higher than lower limit' );
			assert.ok( a < 3 / 2, 'Value lower than upper limit' );

		} );

		QUnit.test( 'seededRandom', ( assert ) => {

			// The reference is Mulberry32 with a 32 bit state.

			function mulberry32( seed ) {

				let a = seed | 0;

				return function () {

					a = a + 0x6D2B79F5 | 0;

					let t = Math.imul( a ^ a >>> 15, 1 | a );
					t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;

					return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

				};

			}

			// The last seed puts the state three calls below 2^53. The state grows by 0x6D2B79F5 per call, so a sequence
			// of 4.9 million values from a small seed passes through the same point.

			const seeds = [ 0, 1, 1234567, - 7, 0x7fffffff, 0xffffffff, 1700000000000, 2 ** 53 - 3 * 0x6D2B79F5 ];

			for ( const seed of seeds ) {

				const next = mulberry32( seed );
				let differences = 0;

				for ( let i = 0; i < 16; i ++ ) {

					const value = i === 0 ? MathUtils.seededRandom( seed ) : MathUtils.seededRandom();

					if ( value !== next() ) differences ++;

				}

				assert.strictEqual( differences, 0, 'The first 16 values of seed ' + seed + ' equal those of Mulberry32' );

			}

			MathUtils.seededRandom( 42 );
			const a = MathUtils.seededRandom();
			MathUtils.seededRandom( 42 );
			const b = MathUtils.seededRandom();

			assert.strictEqual( a, b, 'The same seed gives the same sequence' );
			assert.ok( a >= 0 && a < 1, 'A value is in [0, 1)' );

		} );

		QUnit.test( 'degToRad', ( assert ) => {

			assert.strictEqual( MathUtils.degToRad( 0 ), 0, '0 degrees' );
			assert.strictEqual( MathUtils.degToRad( 90 ), Math.PI / 2, '90 degrees' );
			assert.strictEqual( MathUtils.degToRad( 180 ), Math.PI, '180 degrees' );
			assert.strictEqual( MathUtils.degToRad( 360 ), Math.PI * 2, '360 degrees' );

		} );

		QUnit.test( 'radToDeg', ( assert ) => {

			assert.strictEqual( MathUtils.radToDeg( 0 ), 0, '0 radians' );
			assert.strictEqual( MathUtils.radToDeg( Math.PI / 2 ), 90, 'Math.PI / 2 radians' );
			assert.strictEqual( MathUtils.radToDeg( Math.PI ), 180, 'Math.PI radians' );
			assert.strictEqual( MathUtils.radToDeg( Math.PI * 2 ), 360, 'Math.PI * 2 radians' );

		} );

		QUnit.test( 'isPowerOfTwo', ( assert ) => {

			assert.strictEqual( MathUtils.isPowerOfTwo( 0 ), false, '0 is not a PoT' );
			assert.strictEqual( MathUtils.isPowerOfTwo( 1 ), true, '1 is a PoT' );
			assert.strictEqual( MathUtils.isPowerOfTwo( 2 ), true, '2 is a PoT' );
			assert.strictEqual( MathUtils.isPowerOfTwo( 3 ), false, '3 is not a PoT' );
			assert.strictEqual( MathUtils.isPowerOfTwo( 4 ), true, '4 is a PoT' );
			assert.strictEqual( MathUtils.isPowerOfTwo( 2 ** 40 ), true, 'Large PoT' );
			assert.strictEqual( MathUtils.isPowerOfTwo( 3 * 2 ** 32 ), false, 'Large non-PoT' );

		} );

		QUnit.test( 'ceilPowerOfTwo', ( assert ) => {

			assert.strictEqual( MathUtils.ceilPowerOfTwo( 1 ), 1, 'Closest higher PoT to 1 is 1' );
			assert.strictEqual( MathUtils.ceilPowerOfTwo( 3 ), 4, 'Closest higher PoT to 3 is 4' );
			assert.strictEqual( MathUtils.ceilPowerOfTwo( 4 ), 4, 'Closest higher PoT to 4 is 4' );

		} );

		QUnit.test( 'floorPowerOfTwo', ( assert ) => {

			assert.strictEqual( MathUtils.floorPowerOfTwo( 1 ), 1, 'Closest lower PoT to 1 is 1' );
			assert.strictEqual( MathUtils.floorPowerOfTwo( 3 ), 2, 'Closest lower PoT to 3 is 2' );
			assert.strictEqual( MathUtils.floorPowerOfTwo( 4 ), 4, 'Closest lower PoT to 4 is 4' );

		} );

	} );

} );
