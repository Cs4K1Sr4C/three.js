import { PlaneGeometry } from '../../../../src/geometries/PlaneGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { runStdGeometryTests, checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'PlaneGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				width: 10,
				height: 30,
				widthSegments: 3,
				heightSegments: 5
			};

			geometries = [
				new PlaneGeometry(),
				new PlaneGeometry( parameters.width ),
				new PlaneGeometry( parameters.width, parameters.height ),
				new PlaneGeometry( parameters.width, parameters.height, parameters.widthSegments ),
				new PlaneGeometry( parameters.width, parameters.height, parameters.widthSegments, parameters.heightSegments ),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new PlaneGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'PlaneGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new PlaneGeometry();
			assert.ok( object, 'Can instantiate a PlaneGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new PlaneGeometry();
			assert.ok(
				object.type === 'PlaneGeometry',
				'PlaneGeometry.type should be PlaneGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'Segment counts below 1', ( assert ) => {

			// the size is divided by the segment count, so a count of 0 produced NaN positions and uvs
			const reference = new PlaneGeometry( 2, 3 );

			for ( const [ widthSegments, heightSegments ] of [[ 0, 1 ], [ 1, 0 ], [ 0, 0 ], [ 0.5, 1.9 ]] ) {

				const label = '( ' + widthSegments + ', ' + heightSegments + ' ): ';
				const geometry = new PlaneGeometry( 2, 3, widthSegments, heightSegments );

				checkGeometryFinite( assert, geometry, label + 'No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( reference.attributes.position.array ),
					label + 'The positions are the ones of a plane with one segment.'
				);

			}

			assert.strictEqual( new PlaneGeometry( 1, 1, 0, 1 ).parameters.widthSegments, 0, 'The parameters keep the passed values.' );

		} );

	} );

} );
