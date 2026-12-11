import { TorusGeometry } from '../../../../src/geometries/TorusGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { runStdGeometryTests, checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'TorusGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				radius: 10,
				tube: 20,
				radialSegments: 30,
				tubularSegments: 10,
				arc: 2.0,
				thetaStart: Math.PI * 0.5,
				thetaLength: Math.PI
			};

			geometries = [
				new TorusGeometry(),
				new TorusGeometry( parameters.radius ),
				new TorusGeometry( parameters.radius, parameters.tube ),
				new TorusGeometry( parameters.radius, parameters.tube, parameters.radialSegments ),
				new TorusGeometry( parameters.radius, parameters.tube, parameters.radialSegments, parameters.tubularSegments ),
				new TorusGeometry( parameters.radius, parameters.tube, parameters.radialSegments, parameters.tubularSegments, parameters.arc ),
				new TorusGeometry( parameters.radius, parameters.tube, parameters.radialSegments, parameters.tubularSegments, parameters.arc, parameters.thetaStart ),
				new TorusGeometry( parameters.radius, parameters.tube, parameters.radialSegments, parameters.tubularSegments, parameters.arc, parameters.thetaStart, parameters.thetaLength ),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new TorusGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'TorusGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new TorusGeometry();
			assert.ok( object, 'Can instantiate a TorusGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new TorusGeometry();
			assert.ok(
				object.type === 'TorusGeometry',
				'TorusGeometry.type should be TorusGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'Segment counts below 1', ( assert ) => {

			// the angles are divided by the segment counts, so a count of 0 produced NaN positions and uvs
			for ( const [ radialSegments, tubularSegments, expectedRadial, expectedTubular ] of [[ 0, 8, 1, 8 ], [ 6, 0, 6, 1 ], [ 0, 0, 1, 1 ], [ 0.5, 1.9, 1, 1 ]] ) {

				const label = '( ' + radialSegments + ', ' + tubularSegments + ' ): ';
				const geometry = new TorusGeometry( 1, 0.4, radialSegments, tubularSegments );
				const expected = new TorusGeometry( 1, 0.4, expectedRadial, expectedTubular );

				checkGeometryFinite( assert, geometry, label + 'No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( expected.attributes.position.array ),
					label + 'The positions are the ones of a torus with ' + expectedRadial + ' and ' + expectedTubular + ' segments.'
				);

			}

			assert.strictEqual( new TorusGeometry( 1, 0.4, 0, 0 ).parameters.radialSegments, 0, 'The parameters keep the passed values.' );

		} );

	} );

} );
