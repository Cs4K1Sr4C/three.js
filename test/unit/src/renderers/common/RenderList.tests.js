import RenderList from '../../../../../src/renderers/common/RenderList.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';

// Runs the callback with a wrapper around the comparator that Array.prototype.sort() receives. Sort only uses the sign of the result of
// a comparator, but a result that is not a small integer ( the difference of two distances ) is a number that V8 allocates on the heap.

function captureSort( callback ) {

	const sort = Array.prototype.sort;
	const result = { comparisons: 0, nonIntegerResults: 0 };

	Array.prototype.sort = function ( comparator ) {

		return sort.call( this, ( a, b ) => {

			const value = comparator( a, b );

			result.comparisons ++;
			if ( Number.isInteger( value ) === false ) result.nonIntegerResults ++;

			return value;

		} );

	};

	try {

		callback();

	} finally {

		Array.prototype.sort = sort;

	}

	return result;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'RenderList', () => {

			// PUBLIC
			QUnit.test( 'sort with the default comparators', ( assert ) => {

				// The default comparators order the items by their distance, then by their id. They have to return integers:
				// the difference of two distances is a new number for every comparison, which is garbage in every frame.

				const list = new RenderList( { getNode: () => null }, new Scene(), new PerspectiveCamera() );

				const opaqueMaterial = { transparent: false };
				const transparentMaterial = { transparent: true };

				let seed = 1;
				const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;

				// NaN is a distance without an order, the comparators have to treat it as they did with the difference of the distances ( as equal )
				const distances = [ NaN, Infinity, - Infinity, 0, - 0, NaN, Infinity, - Infinity ];

				// every other distance is on a coarse grid, which results in ties
				for ( let i = 0; i < 64; i ++ ) distances.push( i % 2 === 0 ? Math.floor( random() * 6 ) * 0.7 : random() * 4 - 2 );

				list.begin();

				distances.forEach( ( z, i ) => {

					const object = { id: i + 1, renderOrder: 0 };

					list.push( object, {}, opaqueMaterial, 0, z, null, null );
					list.push( object, {}, transparentMaterial, 0, z, null, null );

				} );

				// the order with the difference of the distances
				const expectedOpaque = list.opaque.slice().sort( ( a, b ) => a.z !== b.z ? a.z - b.z : a.id - b.id ).map( item => item.id );
				const expectedTransparent = list.transparent.slice().sort( ( a, b ) => a.z !== b.z ? b.z - a.z : a.id - b.id ).map( item => item.id );

				const result = captureSort( () => list.sort() );

				assert.ok( result.comparisons > 100, 'The default comparators were used.' );
				assert.strictEqual( result.nonIntegerResults, 0, 'The default comparators return integers.' );
				assert.deepEqual( list.opaque.map( item => item.id ), expectedOpaque, 'The opaque items are sorted front to back.' );
				assert.deepEqual( list.transparent.map( item => item.id ), expectedTransparent, 'The transparent items are sorted back to front.' );

			} );

		} );

	} );

} );
