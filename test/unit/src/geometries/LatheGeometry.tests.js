import { LatheGeometry } from '../../../../src/geometries/LatheGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { runStdGeometryTests, checkGeometryFinite } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'LatheGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				points: [],
				segments: 0,
				phiStart: 0,
				phiLength: 0
			};

			geometries = [
				new LatheGeometry( parameters.points ),
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new LatheGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'LatheGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new LatheGeometry();
			assert.ok( object, 'Can instantiate a LatheGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new LatheGeometry();
			assert.ok(
				object.type === 'LatheGeometry',
				'LatheGeometry.type should be LatheGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'Segment counts below 1', ( assert ) => {

			// the angle step is 1 / segments, so a count of 0 produced NaN positions, uvs and normals
			const expected = new LatheGeometry( undefined, 1 );

			for ( const segments of [ 0, 0.5 ] ) {

				const geometry = new LatheGeometry( undefined, segments );

				checkGeometryFinite( assert, geometry, segments + ': No attribute holds a NaN or an infinite value.' );

				assert.deepEqual(
					Array.from( geometry.attributes.position.array ),
					Array.from( expected.attributes.position.array ),
					segments + ': The positions are the ones of a lathe with one segment.'
				);

				assert.deepEqual(
					Array.from( geometry.attributes.normal.array ),
					Array.from( expected.attributes.normal.array ),
					segments + ': The normals are the ones of a lathe with one segment.'
				);

			}

			assert.strictEqual( new LatheGeometry( undefined, 0 ).parameters.segments, 0, 'The parameters keep the passed values.' );

		} );

		QUnit.test( 'normals', ( assert ) => {

			const normals = new LatheGeometry().getAttribute( 'normal' );
			const normal = new Vector3();
			let nonUnitNormals = 0;

			for ( let i = 0; i < normals.count; i ++ ) {

				normal.fromBufferAttribute( normals, i );

				if ( Math.abs( normal.length() - 1 ) > 1e-6 ) nonUnitNormals ++;

			}

			assert.strictEqual( nonUnitNormals, 0, 'All normals have unit length.' );

		} );

	} );

} );
