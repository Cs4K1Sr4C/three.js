import { Curve } from '../../../../../src/extras/core/Curve.js';

import { CatmullRomCurve3 } from '../../../../../src/extras/curves/CatmullRomCurve3.js';
import { LineCurve3 } from '../../../../../src/extras/curves/LineCurve3.js';
import { Vector3 } from '../../../../../src/math/Vector3.js';

export default QUnit.module( 'Extras', () => {

	QUnit.module( 'Core', () => {

		QUnit.module( 'Curve', () => {

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const object = new Curve();
				assert.ok( object, 'Can instantiate a Curve.' );

			} );

			// PROPERTIES
			QUnit.test( 'type', ( assert ) => {

				const object = new Curve();
				assert.ok(
					object.type === 'Curve',
					'Curve.type should be Curve'
				);

			} );

			// PUBLIC
			QUnit.test( 'getUtoTmapping', ( assert ) => {

				const curve = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 10, 0, 0 ) );

				assert.strictEqual( curve.getUtoTmapping( 0 ), 0, 'The start of the curve is 0.' );
				assert.strictEqual( curve.getUtoTmapping( 1 ), 1, 'The end of the curve is 1.' );
				assert.strictEqual( Math.abs( curve.getUtoTmapping( 0.3 ) - 0.3 ) < 1e-12, true, 'A point in between is found.' );
				assert.strictEqual( Math.abs( curve.getUtoTmapping( 0, 7 ) - 0.7 ) < 1e-12, true, 'A distance is found.' );

				// the search needs a target inside of the arc lengths, it returned NaN for a target outside
				assert.strictEqual( curve.getUtoTmapping( 1.0000001 ), 1, 'A little more than 1 is the end of the curve.' );
				assert.strictEqual( curve.getUtoTmapping( - 1e-7 ), 0, 'A little less than 0 is the start of the curve.' );
				assert.strictEqual( curve.getUtoTmapping( 5 ), 1, 'More than 1 is the end of the curve.' );
				assert.strictEqual( curve.getUtoTmapping( - 5 ), 0, 'Less than 0 is the start of the curve.' );
				assert.strictEqual( curve.getUtoTmapping( 0, 11 ), 1, 'A distance behind the end is the end of the curve.' );
				assert.strictEqual( curve.getUtoTmapping( 0, - 1 ), 0, 'A negative distance is the start of the curve.' );

			} );

			QUnit.test( 'getPointAt with a value a little outside of 0 .. 1', ( assert ) => {

				// getPoint() of a CatmullRomCurve3 reads the points of the curve at the index of t, it threw for NaN
				const curve = new CatmullRomCurve3( [ new Vector3( 0, 0, 0 ), new Vector3( 1, 1, 0 ), new Vector3( 2, 0, 1 ) ] );
				const start = curve.getPointAt( 0 );
				const end = curve.getPointAt( 1 );

				let error = null;
				let after, before;

				try {

					after = curve.getPointAt( 1.0000001 );
					before = curve.getPointAt( - 1e-7 );

				} catch ( e ) {

					error = e;

				}

				assert.strictEqual( error, null, 'getPointAt() does not throw.' );

				if ( error === null ) {

					assert.deepEqual( after, end, 'A little more than 1 is the end point.' );
					assert.deepEqual( before, start, 'A little less than 0 is the start point.' );

				}

			} );

		} );

	} );

} );
