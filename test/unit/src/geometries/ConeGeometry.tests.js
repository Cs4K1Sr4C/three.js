import { ConeGeometry } from '../../../../src/geometries/ConeGeometry.js';

import { CylinderGeometry } from '../../../../src/geometries/CylinderGeometry.js';
import { runStdGeometryTests, checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'ConeGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			geometries = [
				new ConeGeometry(),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ConeGeometry();
			assert.strictEqual(
				object instanceof CylinderGeometry, true,
				'ConeGeometry extends from CylinderGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ConeGeometry();
			assert.ok( object, 'Can instantiate a ConeGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new ConeGeometry();
			assert.ok(
				object.type === 'ConeGeometry',
				'ConeGeometry.type should be ConeGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'Segment counts below 1', ( assert ) => {

			// the size is divided by the segment count, so a count of 0 produced NaN positions and uvs
			for ( const [ radialSegments, heightSegments, expectedRadial, expectedHeight ] of [[ 0, 3, 1, 3 ], [ 8, 0, 8, 1 ], [ 0, 0, 1, 1 ]] ) {

				const label = '( ' + radialSegments + ', ' + heightSegments + ' ): ';
				const geometry = new ConeGeometry( 1, 2, radialSegments, heightSegments );
				const expected = new ConeGeometry( 1, 2, expectedRadial, expectedHeight );

				checkGeometryFinite( assert, geometry, label + 'No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( expected.attributes.position.array ),
					label + 'The positions are the ones of a cone with ' + expectedRadial + ' and ' + expectedHeight + ' segments.'
				);

			}

		} );

	} );

} );
