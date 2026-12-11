import { CylinderGeometry } from '../../../../src/geometries/CylinderGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { runStdGeometryTests, checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'CylinderGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				radiusTop: 10,
				radiusBottom: 20,
				height: 30,
				radialSegments: 20,
				heightSegments: 30,
				openEnded: true,
				thetaStart: 0.1,
				thetaLength: 2.0,
			};

			geometries = [
				new CylinderGeometry(),
				new CylinderGeometry( parameters.radiusTop ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom, parameters.height ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom, parameters.height, parameters.radialSegments ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom, parameters.height, parameters.radialSegments, parameters.heightSegments ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom, parameters.height, parameters.radialSegments, parameters.heightSegments, parameters.openEnded ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom, parameters.height, parameters.radialSegments, parameters.heightSegments, parameters.openEnded, parameters.thetaStart ),
				new CylinderGeometry( parameters.radiusTop, parameters.radiusBottom, parameters.height, parameters.radialSegments, parameters.heightSegments, parameters.openEnded, parameters.thetaStart, parameters.thetaLength ),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new CylinderGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'CylinderGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new CylinderGeometry();
			assert.ok( object, 'Can instantiate a CylinderGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new CylinderGeometry();
			assert.ok(
				object.type === 'CylinderGeometry',
				'CylinderGeometry.type should be CylinderGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'Segment counts below 1', ( assert ) => {

			// the size is divided by the segment count, so a count of 0 produced NaN positions and uvs
			for ( const [ radialSegments, heightSegments, expectedRadial, expectedHeight ] of [[ 0, 3, 1, 3 ], [ 8, 0, 8, 1 ], [ 0, 0, 1, 1 ], [ 0.5, 1.9, 1, 1 ]] ) {

				const label = '( ' + radialSegments + ', ' + heightSegments + ' ): ';
				const geometry = new CylinderGeometry( 1, 2, 3, radialSegments, heightSegments );
				const expected = new CylinderGeometry( 1, 2, 3, expectedRadial, expectedHeight );

				checkGeometryFinite( assert, geometry, label + 'No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( expected.attributes.position.array ),
					label + 'The positions are the ones of a cylinder with ' + expectedRadial + ' and ' + expectedHeight + ' segments.'
				);

			}

			assert.strictEqual( new CylinderGeometry( 1, 1, 1, 0, 0 ).parameters.radialSegments, 0, 'The parameters keep the passed values.' );

		} );

	} );

} );
