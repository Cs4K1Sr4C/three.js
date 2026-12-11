import { NumberKeyframeTrack } from '../../../../src/animation/tracks/NumberKeyframeTrack.js';

import { KeyframeTrack } from '../../../../src/animation/KeyframeTrack.js';
import { InterpolateBezier } from '../../../../src/constants.js';
import { CONSOLE_LEVEL } from '../../utils/console-wrapper.js';

export default QUnit.module( 'Animation', () => {

	QUnit.module( 'KeyframeTrack', () => {

		const parameters = {
			name: '.material.opacity',
			times: [ 0, 1 ],
			values: [ 0, 0.5 ],
			interpolation: NumberKeyframeTrack.DefaultInterpolation
		};

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new NumberKeyframeTrack( parameters.name, parameters.times, parameters.values );
			assert.strictEqual(
				object instanceof KeyframeTrack, true,
				'NumberKeyframeTrack extends from KeyframeTrack'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			// name, times, values
			const object = new NumberKeyframeTrack( parameters.name, parameters.times, parameters.values );
			assert.ok( object, 'Can instantiate a NumberKeyframeTrack.' );

			// name, times, values, interpolation
			const object_all = new NumberKeyframeTrack( parameters.name, parameters.times, parameters.values, parameters.interpolation );
			assert.ok( object_all, 'Can instantiate a NumberKeyframeTrack with name, times, values, interpolation.' );

		} );

		// PROPERTIES

		// PROPERTIES - PROTOTYPE

		// PUBLIC

		QUnit.test( 'shift', ( assert ) => {

			const track = new NumberKeyframeTrack( '.material.opacity', [ 0, 1 ], [ 0, 1 ], InterpolateBezier );
			track.settings = {
				inTangents: new Float32Array( [ - 0.5, 0, 0.5, 1 ] ),
				outTangents: new Float32Array( [ 0.5, 0, 1.5, 1 ] )
			};

			track.shift( 2 );

			assert.smartEqual( Array.from( track.settings.inTangents ), [ 1.5, 0, 2.5, 1 ] );
			assert.smartEqual( Array.from( track.settings.outTangents ), [ 2.5, 0, 3.5, 1 ] );
			assert.strictEqual( track.createInterpolant().evaluate( 2.5 )[ 0 ], 0.5, 'Shifted curve keeps its shape.' );

		} );

		QUnit.test( 'shift and scale with shared times', ( assert ) => {

			// tracks that were created with the same typed array share it, like the tracks of a glTF animation do

			const times = new Float32Array( [ 0, 1, 2 ] );
			const trackA = new NumberKeyframeTrack( '.a', times, [ 0, 1, 2 ] );
			const trackB = new NumberKeyframeTrack( '.b', times, [ 0, 1, 2 ] );

			assert.strictEqual( trackA.times, trackB.times, 'The tracks share the times that were passed in' );

			trackA.scale( 2 );
			trackB.scale( 2 );

			assert.smartEqual( Array.from( trackA.times ), [ 0, 2, 4 ], 'scale() of the first track' );
			assert.smartEqual( Array.from( trackB.times ), [ 0, 2, 4 ], 'scale() of the second track does not scale the times again' );

			trackA.shift( 1 );
			trackB.shift( 1 );

			assert.smartEqual( Array.from( trackA.times ), [ 1, 3, 5 ], 'shift() of the first track' );
			assert.smartEqual( Array.from( trackB.times ), [ 1, 3, 5 ], 'shift() of the second track does not shift the times again' );

			assert.smartEqual( Array.from( times ), [ 0, 1, 2 ], 'The times that were passed in are not changed' );

			// a track that is not changed keeps its times

			const trackC = new NumberKeyframeTrack( '.c', times, [ 0, 1, 2 ] );

			assert.strictEqual( trackC.scale( 1 ).times, times, 'scale( 1 ) keeps the times' );
			assert.strictEqual( trackC.shift( 0 ).times, times, 'shift( 0 ) keeps the times' );

		} );

		QUnit.test( 'validate', ( assert ) => {

			const validTrack = new NumberKeyframeTrack( '.material.opacity', [ 0, 1 ], [ 0, 0.5 ] );
			const invalidTrack = new NumberKeyframeTrack( '.material.opacity', [ 0, 1 ], [ 0, NaN ] );

			assert.ok( validTrack.validate() );

			console.level = CONSOLE_LEVEL.OFF;
			assert.notOk( invalidTrack.validate() );
			console.level = CONSOLE_LEVEL.DEFAULT;

		} );

		QUnit.test( 'optimize', ( assert ) => {

			const track = new NumberKeyframeTrack( '.material.opacity', [ 0, 1, 2, 3, 4 ], [ 0, 0, 0, 0, 1 ] );

			assert.equal( track.values.length, 5 );

			track.optimize();

			assert.smartEqual( Array.from( track.times ), [ 0, 3, 4 ] );
			assert.smartEqual( Array.from( track.values ), [ 0, 0, 1 ] );

		} );

	} );

} );
