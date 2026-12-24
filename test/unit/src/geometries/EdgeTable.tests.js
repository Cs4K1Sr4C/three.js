import { EdgeTable } from '../../../../src/geometries/EdgeTable.js';

import { createRandom } from '../../utils/mesh-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'EdgeTable', () => {

		// vertex

		QUnit.test( 'vertex numbers', ( assert ) => {

			const table = new EdgeTable();

			assert.strictEqual( table.vertex( 1, 2, 3 ), 1, 'the first position has the number 1' );
			assert.strictEqual( table.vertex( 3, 2, 1 ), 2, 'a position with the same values in another order is another position' );
			assert.strictEqual( table.vertex( 1, 2, 4 ), 3, 'a position that differs in one value is another position' );
			assert.strictEqual( table.vertex( 1, 2, 3 ), 1, 'the same position has the same number' );
			assert.strictEqual( table.vertex( 3, 2, 1 ), 2, 'again' );
			assert.strictEqual( table.vertex( 0, 0, 0 ), 4, 'the numbers follow the order of the first use' );

		} );

		QUnit.test( 'vertex values that are equal', ( assert ) => {

			const table = new EdgeTable();

			const zero = table.vertex( 0, 0, 0 );

			assert.strictEqual( table.vertex( - 0, 0, 0 ), zero, '-0 is 0 in x' );
			assert.strictEqual( table.vertex( 0, - 0, 0 ), zero, '-0 is 0 in y' );
			assert.strictEqual( table.vertex( - 0, - 0, - 0 ), zero, '-0 is 0 in all values' );

			const nan = table.vertex( NaN, 1, NaN );

			assert.notStrictEqual( nan, zero, 'NaN is not 0' );
			assert.strictEqual( table.vertex( NaN, 1, NaN ), nan, 'NaN is NaN' );
			assert.strictEqual( table.vertex( - NaN, 1, 0 / 0 ), nan, 'every NaN is NaN' );
			assert.strictEqual( table.vertex( new Float64Array( new Uint32Array( [ 1, 0x7ff00000 ] ).buffer )[ 0 ], 1, NaN ), nan, 'a NaN with other bits is NaN' );
			assert.notStrictEqual( table.vertex( NaN, NaN, 1 ), nan, 'NaN in another value is another position' );

			const infinity = table.vertex( Infinity, 1, 1 );

			assert.notStrictEqual( table.vertex( - Infinity, 1, 1 ), infinity, 'Infinity and -Infinity are not the same' );
			assert.strictEqual( table.vertex( Infinity, 1, 1 ), infinity, 'Infinity is Infinity' );

			const values = [ 1e21, 1e-7, 1.0000000000000002, 1, 5e-324, 1.7976931348623157e308, - 1e21 ];
			const numbers = new Set( values.map( ( v ) => table.vertex( v, v, v ) ) );

			assert.strictEqual( numbers.size, values.length, 'values that are close or large or small are not the same' );

		} );

		QUnit.test( 'vertex numbers when the table grows', ( assert ) => {

			const random = createRandom( 11 );
			const pool = [];

			for ( let i = 0; i < 2000; i ++ ) pool.push( [ Math.round( random() * 40 ) - 20, random() < 0.9 ? random() : NaN, random() < 0.1 ? - 0 : Math.round( random() * 3 ) ] );

			// the numbers must be the same as the numbers of the text of the values, which is how equal positions were found

			for ( const [ name, table ] of [[ 'without a hint', new EdgeTable() ], [ 'with a hint that is too small', new EdgeTable( 10, 10 ) ], [ 'with a hint that is enough', new EdgeTable( 2000, 2000 ) ]] ) {

				const numbers = new Map();
				const failures = [];

				for ( let i = 0; i < 6000; i ++ ) {

					const [ x, y, z ] = pool[ Math.floor( random() * pool.length ) ];
					const key = `${ x },${ y },${ z }`;

					if ( ! numbers.has( key ) ) numbers.set( key, numbers.size + 1 );

					const number = table.vertex( x, y, z );

					if ( number !== numbers.get( key ) ) failures.push( `${ key }: ${ number } instead of ${ numbers.get( key ) }` );

				}

				assert.deepEqual( failures.slice( 0, 5 ), [], `${ name }: ${ numbers.size } different positions, all with their number` );

			}

		} );

		// edge

		QUnit.test( 'edge slots', ( assert ) => {

			const table = new EdgeTable();

			const offset = table.edge( 2, 5 );

			assert.strictEqual( offset % 4, 0, 'the slot is in a table of four values per edge' );
			assert.strictEqual( table.edge( 5, 2 ), offset, 'the edge between two vertices is the same in both directions' );
			assert.notStrictEqual( table.edge( 2, 6 ), offset, 'another edge' );
			assert.notStrictEqual( table.edge( 3, 5 ), offset, 'another edge, with the other vertex' );
			assert.strictEqual( table.edge( 2, 5 ), offset, 'the same edge again' );

			assert.strictEqual( table.edges[ offset + 2 ], 0, 'the first value for the user starts as 0' );
			assert.strictEqual( table.edges[ offset + 3 ], 0, 'the second value for the user starts as 0' );

			table.edges[ offset + 2 ] = 7;
			table.edges[ offset + 3 ] = 9;

			const other = table.edge( 2, 6 );
			table.edges[ other + 2 ] = 1;

			assert.strictEqual( table.edges[ table.edge( 5, 2 ) + 2 ], 7, 'the first value stays' );
			assert.strictEqual( table.edges[ table.edge( 2, 5 ) + 3 ], 9, 'the second value stays' );
			assert.strictEqual( table.edges[ table.edge( 6, 2 ) + 2 ], 1, 'the value of the other edge' );
			assert.strictEqual( table.edges[ table.edge( 6, 2 ) + 3 ], 0, 'the other value of the other edge' );
			assert.strictEqual( table.edgeCount, 3, 'the edges that have been made' );

			const loop = table.edge( 4, 4 );

			assert.strictEqual( table.edge( 4, 4 ), loop, 'an edge from a vertex to itself is an edge' );
			assert.strictEqual( table.edgeCount, 4, 'it is counted' );

		} );

		QUnit.test( 'edge values when the table grows', ( assert ) => {

			const random = createRandom( 5 );

			for ( const [ name, table ] of [[ 'without a hint', new EdgeTable() ], [ 'with a hint that is too small', new EdgeTable( 10, 10 ) ], [ 'with a hint that is enough', new EdgeTable( 400, 20000 ) ]] ) {

				// every edge gets the values it was given, whichever way it is looked up and however often the table moved

				const expected = new Map();
				const failures = [];

				for ( let i = 0; i < 20000; i ++ ) {

					const a = 1 + Math.floor( random() * 400 );
					const b = 1 + Math.floor( random() * 400 );
					const key = a < b ? `${ a }_${ b }` : `${ b }_${ a }`;
					const forward = a < b;

					let values = expected.get( key );

					if ( values === undefined ) {

						values = [ 0, 0 ];
						expected.set( key, values );

					}

					const offset = table.edge( a, b );

					if ( table.edges[ offset + 2 ] !== values[ 0 ] || table.edges[ offset + 3 ] !== values[ 1 ] ) failures.push( `${ key } at ${ i }: ${ table.edges[ offset + 2 ] }, ${ table.edges[ offset + 3 ] } instead of ${ values }` );

					// the values of the two directions are kept apart by the caller: a value for ( lo, hi ) and one for ( hi, lo )
					const slot = forward ? 2 : 3;
					const value = 1 + Math.floor( random() * 1000 );

					table.edges[ offset + slot ] = value;
					values[ slot - 2 ] = value;

				}

				assert.deepEqual( failures.slice( 0, 5 ), [], `${ name }: ${ expected.size } different edges, all with their values` );
				assert.strictEqual( table.edgeCount, expected.size, `${ name }: the number of edges` );

			}

		} );

	} );

} );
