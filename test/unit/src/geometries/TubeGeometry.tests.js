import { TubeGeometry } from '../../../../src/geometries/TubeGeometry.js';

import { LineCurve3 } from '../../../../src/extras/curves/LineCurve3.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'TubeGeometry', ( hooks ) => {

		let geometries = undefined; // eslint-disable-line no-unused-vars
		hooks.beforeEach( function () {

			const path = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 0, 1, 0 ) );

			geometries = [
				new TubeGeometry( path ),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new TubeGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'TubeGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new TubeGeometry();
			assert.ok( object, 'Can instantiate a TubeGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new TubeGeometry();
			assert.ok(
				object.type === 'TubeGeometry',
				'TubeGeometry.type should be TubeGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Segment counts below 1 and fractions', ( assert ) => {

			// the path is sampled at i / tubularSegments, so a count of 0 produced NaN positions and uvs,
			// and a fraction was no index of the Frenet frames (the constructor threw for tubularSegments of 2.5 and 0.5)
			const path = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 0, 1, 0 ) );

			for ( const [ tubularSegments, radialSegments, expectedTubular, expectedRadial ] of [[ 0, 8, 1, 8 ], [ 6, 0, 6, 1 ], [ 0, 0, 1, 1 ], [ 0.5, 0.5, 1, 1 ], [ 2.5, 2.5, 2, 2 ]] ) {

				const label = '( ' + tubularSegments + ', ' + radialSegments + ' ): ';
				const geometry = new TubeGeometry( path, tubularSegments, 1, radialSegments );
				const expected = new TubeGeometry( path, expectedTubular, 1, expectedRadial );

				checkGeometryFinite( assert, geometry, label + 'No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( expected.attributes.position.array ),
					label + 'The positions are the ones of a tube with ' + expectedTubular + ' and ' + expectedRadial + ' segments.'
				);

			}

			assert.strictEqual( new TubeGeometry( path, 0, 1, 0 ).parameters.tubularSegments, 0, 'The parameters keep the passed values.' );

		} );

	} );

} );
