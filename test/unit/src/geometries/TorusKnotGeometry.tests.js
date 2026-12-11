import { TorusKnotGeometry } from '../../../../src/geometries/TorusKnotGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { runStdGeometryTests, checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'TorusKnotGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				radius: 10,
				tube: 20,
				tubularSegments: 30,
				radialSegments: 10,
				p: 3,
				q: 2
			};

			geometries = [
				new TorusKnotGeometry(),
				new TorusKnotGeometry( parameters.radius ),
				new TorusKnotGeometry( parameters.radius, parameters.tube ),
				new TorusKnotGeometry( parameters.radius, parameters.tube, parameters.tubularSegments ),
				new TorusKnotGeometry( parameters.radius, parameters.tube, parameters.tubularSegments, parameters.radialSegments ),
				new TorusKnotGeometry( parameters.radius, parameters.tube, parameters.tubularSegments, parameters.radialSegments, parameters.p, parameters.q ),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new TorusKnotGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'TorusKnotGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new TorusKnotGeometry();
			assert.ok( object, 'Can instantiate a TorusKnotGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new TorusKnotGeometry();
			assert.ok(
				object.type === 'TorusKnotGeometry',
				'TorusKnotGeometry.type should be TorusKnotGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'Segment counts below 1', ( assert ) => {

			// the knot is sampled at i / tubularSegments, so a count of 0 produced NaN positions and uvs
			for ( const [ tubularSegments, radialSegments, expectedTubular, expectedRadial ] of [[ 0, 8, 1, 8 ], [ 12, 0, 12, 1 ], [ 0, 0, 1, 1 ], [ 0.5, 1.9, 1, 1 ]] ) {

				const label = '( ' + tubularSegments + ', ' + radialSegments + ' ): ';
				const geometry = new TorusKnotGeometry( 1, 0.4, tubularSegments, radialSegments );
				const expected = new TorusKnotGeometry( 1, 0.4, expectedTubular, expectedRadial );

				checkGeometryFinite( assert, geometry, label + 'No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( expected.attributes.position.array ),
					label + 'The positions are the ones of a torus knot with ' + expectedTubular + ' and ' + expectedRadial + ' segments.'
				);

			}

			assert.strictEqual( new TorusKnotGeometry( 1, 0.4, 0, 0 ).parameters.tubularSegments, 0, 'The parameters keep the passed values.' );

		} );

	} );

} );
