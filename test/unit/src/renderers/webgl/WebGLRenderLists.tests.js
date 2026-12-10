import { WebGLRenderLists, WebGLRenderList } from '../../../../../src/renderers/webgl/WebGLRenderLists.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Camera } from '../../../../../src/cameras/Camera.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLRenderLists', () => {

			// PUBLIC
			QUnit.test( 'get', ( assert ) => {

				const renderLists = new WebGLRenderLists();
				const sceneA = new Scene();
				const sceneB = new Scene();

				const listA = renderLists.get( sceneA );
				const listB = renderLists.get( sceneB );

				assert.propEqual( listA, new WebGLRenderList(), 'listA is type of WebGLRenderList.' );
				assert.propEqual( listB, new WebGLRenderList(), 'listB is type of WebGLRenderList.' );
				assert.ok( listA !== listB, 'Render lists are different.' );

			} );

		} );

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

		QUnit.module( 'WebGLRenderList', () => {

			QUnit.test( 'init', ( assert ) => {

				const list = new WebGLRenderList();
				const camera = new Camera();

				assert.ok( list.transparent.length === 0, 'Transparent list defaults to length 0.' );
				assert.ok( list.opaque.length === 0, 'Opaque list defaults to length 0.' );

				list.push( {}, {}, { transparent: true }, 0, 0, {}, camera );
				list.push( {}, {}, { transparent: false }, 0, 0, {}, camera );

				assert.ok( list.transparent.length === 1, 'Transparent list is length 1 after adding transparent item.' );
				assert.ok( list.opaque.length === 1, 'Opaque list is length 1 after adding opaque item.' );

				list.init();

				assert.ok( list.transparent.length === 0, 'Transparent list is length 0 after calling init.' );
				assert.ok( list.opaque.length === 0, 'Opaque list is length 0 after calling init.' );

			} );

			QUnit.test( 'push', ( assert ) => {

				const list = new WebGLRenderList();
				const camera = new Camera();

				const objA = { id: 'A', renderOrder: 0 };
				const matA = { transparent: true };
				const geoA = {};

				const objB = { id: 'B', renderOrder: 0 };
				const matB = { transparent: true };
				const geoB = {};

				const objC = { id: 'C', renderOrder: 0 };
				const matC = { transparent: false };
				const geoC = {};

				const objD = { id: 'D', renderOrder: 0 };
				const matD = { transparent: false };
				const geoD = {};

				list.push( objA, geoA, matA, 0, 0.5, {}, camera );
				assert.ok( list.transparent.length === 1, 'Transparent list is length 1 after adding transparent item.' );
				assert.ok( list.opaque.length === 0, 'Opaque list is length 0 after adding transparent item.' );
				assert.deepEqual(
					list.transparent[ 0 ],
					{
						id: 'A',
						object: objA,
						geometry: geoA,
						material: matA,
						materialVariant: 0,
						groupOrder: 0,
						renderOrder: 0,
						z: 0.5,
						group: {}
					},
					'The first transparent render list item is structured correctly.'
				);

				list.push( objB, geoB, matB, 1, 1.5, {}, camera );
				assert.ok( list.transparent.length === 2, 'Transparent list is length 2 after adding second transparent item.' );
				assert.ok( list.opaque.length === 0, 'Opaque list is length 0 after adding second transparent item.' );
				assert.deepEqual(
					list.transparent[ 1 ],
					{
						id: 'B',
						object: objB,
						geometry: geoB,
						material: matB,
						materialVariant: 0,
						groupOrder: 1,
						renderOrder: 0,
						z: 1.5,
						group: {}
					},
					'The second transparent render list item is structured correctly.'
				);

				list.push( objC, geoC, matC, 2, 2.5, {}, camera );
				assert.ok( list.transparent.length === 2, 'Transparent list is length 2 after adding first opaque item.' );
				assert.ok( list.opaque.length === 1, 'Opaque list is length 1 after adding first opaque item.' );
				assert.deepEqual(
					list.opaque[ 0 ],
					{
						id: 'C',
						object: objC,
						geometry: geoC,
						material: matC,
						materialVariant: 0,
						groupOrder: 2,
						renderOrder: 0,
						z: 2.5,
						group: {}
					},
					'The first opaque render list item is structured correctly.'
				);

				list.push( objD, geoD, matD, 3, 3.5, {}, camera );
				assert.ok( list.transparent.length === 2, 'Transparent list is length 2 after adding second opaque item.' );
				assert.ok( list.opaque.length === 2, 'Opaque list is length 2 after adding second opaque item.' );
				assert.deepEqual(
					list.opaque[ 1 ],
					{
						id: 'D',
						object: objD,
						geometry: geoD,
						material: matD,
						materialVariant: 0,
						groupOrder: 3,
						renderOrder: 0,
						z: 3.5,
						group: {}
					},
					'The second opaque render list item is structured correctly.'
				);

			} );

			QUnit.test( 'unshift', ( assert ) => {

				const list = new WebGLRenderList();
				const objA = { id: 'A', renderOrder: 0 };
				const matA = { transparent: true };
				const geoA = {};

				const objB = { id: 'B', renderOrder: 0 };
				const matB = { transparent: true };
				const geoB = {};

				const objC = { id: 'C', renderOrder: 0 };
				const matC = { transparent: false };
				const geoC = {};

				const objD = { id: 'D', renderOrder: 0 };
				const matD = { transparent: false };
				const geoD = {};


				list.unshift( objA, geoA, matA, 0, 0.5, {} );
				assert.ok( list.transparent.length === 1, 'Transparent list is length 1 after adding transparent item.' );
				assert.ok( list.opaque.length === 0, 'Opaque list is length 0 after adding transparent item.' );
				assert.deepEqual(
					list.transparent[ 0 ],
					{
						id: 'A',
						object: objA,
						geometry: geoA,
						material: matA,
						materialVariant: 0,
						groupOrder: 0,
						renderOrder: 0,
						z: 0.5,
						group: {}
					},
					'The first transparent render list item is structured correctly.'
				);

				list.unshift( objB, geoB, matB, 1, 1.5, {} );
				assert.ok( list.transparent.length === 2, 'Transparent list is length 2 after adding second transparent item.' );
				assert.ok( list.opaque.length === 0, 'Opaque list is length 0 after adding second transparent item.' );
				assert.deepEqual(
					list.transparent[ 0 ],
					{
						id: 'B',
						object: objB,
						geometry: geoB,
						material: matB,
						materialVariant: 0,
						groupOrder: 1,
						renderOrder: 0,
						z: 1.5,
						group: {}
					},
					'The second transparent render list item is structured correctly.'
				);

				list.unshift( objC, geoC, matC, 2, 2.5, {} );
				assert.ok( list.transparent.length === 2, 'Transparent list is length 2 after adding first opaque item.' );
				assert.ok( list.opaque.length === 1, 'Opaque list is length 1 after adding first opaque item.' );
				assert.deepEqual(
					list.opaque[ 0 ],
					{
						id: 'C',
						object: objC,
						geometry: geoC,
						material: matC,
						materialVariant: 0,
						groupOrder: 2,
						renderOrder: 0,
						z: 2.5,
						group: {}
					},
					'The first opaque render list item is structured correctly.'
				);

				list.unshift( objD, geoD, matD, 3, 3.5, {} );
				assert.ok( list.transparent.length === 2, 'Transparent list is length 2 after adding second opaque item.' );
				assert.ok( list.opaque.length === 2, 'Opaque list is length 2 after adding second opaque item.' );
				assert.deepEqual(
					list.opaque[ 0 ],
					{
						id: 'D',
						object: objD,
						geometry: geoD,
						material: matD,
						materialVariant: 0,
						groupOrder: 3,
						renderOrder: 0,
						z: 3.5,
						group: {}
					},
					'The second opaque render list item is structured correctly.'
				);

			} );

			QUnit.test( 'sort', ( assert ) => {

				const list = new WebGLRenderList();
				const camera = new Camera();

				const items = [ { id: 4 }, { id: 5 }, { id: 2 }, { id: 3 } ];

				items.forEach( item => {

					list.push( item, {}, { transparent: true }, 0, 0, {}, camera );
					list.push( item, {}, { transparent: false }, 0, 0, {}, camera );

				} );

				list.sort( ( a, b ) => a.id - b.id, ( a, b ) => b.id - a.id );

				assert.deepEqual(
					list.opaque.map( item => item.id ),
					[ 2, 3, 4, 5 ],
					'The opaque sort is applied to the opaque items list.'
				);

				assert.deepEqual(
					list.transparent.map( item => item.id ),
					[ 5, 4, 3, 2 ],
					'The transparent sort is applied to the transparent items list.'
				);

			} );

			QUnit.test( 'sort with the default comparators', ( assert ) => {

				// The default comparators order the items of one material by their distance, then by their id. They have to return integers:
				// the difference of two distances is a new number for every comparison, which is garbage in every frame.

				const list = new WebGLRenderList();
				const camera = new Camera();

				const opaqueMaterial = { id: 1, transparent: false };
				const transparentMaterial = { id: 2, transparent: true };

				let seed = 1;
				const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;

				// NaN is a distance without an order, the comparators have to treat it as they did with the difference of the distances ( as equal )
				const distances = [ NaN, Infinity, - Infinity, 0, - 0, NaN, Infinity, - Infinity ];

				// every other distance is on a coarse grid, which results in ties
				for ( let i = 0; i < 64; i ++ ) distances.push( i % 2 === 0 ? Math.floor( random() * 6 ) * 0.7 : random() * 4 - 2 );

				distances.forEach( ( z, i ) => {

					const item = { id: i + 1, renderOrder: 0 };

					list.push( item, {}, opaqueMaterial, 0, z, {}, camera );
					list.push( item, {}, transparentMaterial, 0, z, {}, camera );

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
