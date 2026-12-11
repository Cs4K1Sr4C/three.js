import { AnimationMixer } from '../../../../src/animation/AnimationMixer.js';

import { AnimationObjectGroup } from '../../../../src/animation/AnimationObjectGroup.js';
import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';
import { AnimationClip } from '../../../../src/animation/AnimationClip.js';
import { VectorKeyframeTrack } from '../../../../src/animation/tracks/VectorKeyframeTrack.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { AdditiveAnimationBlendMode, NormalAnimationBlendMode } from '../../../../src/constants.js';
import { zero3, one3, two3 } from '../../utils/math-constants.js';

function getClips( pos1, pos2, scale1, scale2, dur ) {

	const clips = [];

	let track = new VectorKeyframeTrack( '.scale', [ 0, dur ], [ scale1.x, scale1.y, scale1.z, scale2.x, scale2.y, scale2.z ] );
	clips.push( new AnimationClip( 'scale', dur, [ track ] ) );

	track = new VectorKeyframeTrack( '.position', [ 0, dur ], [ pos1.x, pos1.y, pos1.z, pos2.x, pos2.y, pos2.z ] );
	clips.push( new AnimationClip( 'position', dur, [ track ] ) );

	return clips;

}

export default QUnit.module( 'Animation', () => {

	QUnit.module( 'AnimationMixer', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new AnimationMixer();
			assert.strictEqual(
				object instanceof EventDispatcher, true,
				'AnimationMixer extends from EventDispatcher'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new AnimationMixer();
			assert.ok( object, 'Can instantiate a AnimationMixer.' );

		} );

		// PUBLIC

		QUnit.test( 'stopAllAction', ( assert ) => {

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			const clips = getClips( zero3, one3, two3, one3, 1 );
			const actionA = animMixer.clipAction( clips[ 0 ] );
			const actionB = animMixer.clipAction( clips[ 1 ] );

			actionA.play();
			actionB.play();
			animMixer.update( 0.1 );
			animMixer.stopAllAction();

			assert.ok(
				! actionA.isRunning() &&
				! actionB.isRunning(),
				'All actions stopped' );
			assert.ok(
				obj.position.x == 0 &&
				obj.position.y == 0 &&
				obj.position.z == 0,
				'Position reset as expected'
			);
			assert.ok(
				obj.scale.x == 1 &&
				obj.scale.y == 1 &&
				obj.scale.z == 1,
				'Scale reset as expected'
			);

		} );

		QUnit.test( 'clipAction', ( assert ) => {

			const obj = new Object3D();
			const other = new Object3D();
			const animMixer = new AnimationMixer( obj );
			const clip = getClips( zero3, one3, two3, one3, 1 )[ 1 ];

			const normal = animMixer.clipAction( clip, undefined, NormalAnimationBlendMode );
			const additive = animMixer.clipAction( clip, undefined, AdditiveAnimationBlendMode );

			assert.notStrictEqual( normal, additive, 'Another blend mode is another action' );

			// an action is found again when the blend mode changes back and forth

			let sameActions = true;

			for ( let i = 0; i < 4; i ++ ) {

				const normalAgain = animMixer.clipAction( clip, undefined, NormalAnimationBlendMode );
				const additiveAgain = animMixer.clipAction( clip, undefined, AdditiveAnimationBlendMode );

				sameActions = sameActions && normalAgain === normal && additiveAgain === additive;

			}

			assert.strictEqual( sameActions, true, 'The action of a blend mode is returned again' );
			assert.strictEqual( animMixer.stats.actions.total, 2, 'One action is cached for each blend mode' );

			// the actions of another root are not mistaken for them

			const otherNormal = animMixer.clipAction( clip, other, NormalAnimationBlendMode );
			const otherAdditive = animMixer.clipAction( clip, other, AdditiveAnimationBlendMode );

			assert.strictEqual( [ normal, additive ].includes( otherNormal ), false, 'The action of the other root is not one of the first root' );
			assert.strictEqual( [ normal, additive ].includes( otherAdditive ), false, 'The other blend mode of the other root is not one of the first root' );
			assert.strictEqual( animMixer.clipAction( clip, other, NormalAnimationBlendMode ), otherNormal, 'The action of the other root is returned again' );
			assert.strictEqual( animMixer.clipAction( clip, undefined, NormalAnimationBlendMode ), normal, 'The action of the first root is returned again' );
			assert.strictEqual( animMixer.stats.actions.total, 4, 'One action is cached for each root and blend mode' );

		} );

		QUnit.test( 'uncacheAction', ( assert ) => {

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			const clip = getClips( zero3, one3, two3, one3, 1 )[ 1 ];
			const action = animMixer.clipAction( clip );

			action.play();
			animMixer.update( 0.5 );
			action.stop();
			animMixer.uncacheAction( clip );

			assert.strictEqual( animMixer.existingAction( clip ), null, 'The action is not cached any more' );

			// the action keeps its property bindings, they have to be cached again when it is played again

			action.play();
			animMixer.update( 0.5 );

			assert.strictEqual( obj.position.x, 0.5, 'An action that was uncached plays again' );

		} );

		QUnit.test( 'uncacheClip', ( assert ) => {

			const obj = new Object3D();
			const other = new Object3D();
			const animMixer = new AnimationMixer( obj );
			const clips = getClips( zero3, one3, two3, one3, 1 );

			// the actions of the clip are the last ones of the cache

			const actionA = animMixer.clipAction( clips[ 0 ] );
			const actionB = animMixer.clipAction( clips[ 1 ] );
			const actionC = animMixer.clipAction( clips[ 1 ], other );

			animMixer.uncacheClip( clips[ 1 ] );

			assert.strictEqual( animMixer.existingAction( clips[ 1 ] ), null, 'The action of the mixer root is not cached any more' );
			assert.strictEqual( animMixer.existingAction( clips[ 1 ], other ), null, 'The action of the other root is not cached any more' );
			assert.strictEqual( animMixer.existingAction( clips[ 0 ] ), actionA, 'The actions of the other clip stay' );

			// the actions that were uncached have to be cached again when they are played again

			actionA.play();
			actionB.play();
			actionC.play();
			animMixer.update( 0.5 );

			assert.strictEqual( obj.scale.x, 1.5, 'The action of the other clip plays' );
			assert.strictEqual( obj.position.x, 0.5, 'An action of the clip that was uncached plays again' );
			assert.strictEqual( other.position.x, 0.5, 'An action of the clip for another root plays again' );

			// the only action of the mixer is the last one of the cache

			const single = new Object3D();
			const singleMixer = new AnimationMixer( single );
			const singleAction = singleMixer.clipAction( clips[ 1 ] );

			singleMixer.uncacheClip( clips[ 1 ] );
			singleAction.play();
			singleMixer.update( 0.5 );

			assert.strictEqual( single.position.x, 0.5, 'The only action of a mixer plays again after its clip was uncached' );

		} );

		QUnit.test( 'uncacheAction, uncacheClip and uncacheRoot with an AnimationObjectGroup', ( assert ) => {

			const clip = getClips( zero3, one3, two3, one3, 1 )[ 1 ];

			const uncache = {

				uncacheAction: ( animMixer, group ) => animMixer.uncacheAction( clip, group ),
				uncacheClip: ( animMixer ) => animMixer.uncacheClip( clip ),
				uncacheRoot: ( animMixer, group ) => animMixer.uncacheRoot( group )

			};

			for ( const name in uncache ) {

				const objA = new Object3D();
				const objB = new Object3D();
				const group = new AnimationObjectGroup( objA, objB );
				const animMixer = new AnimationMixer( new Object3D() );
				const action = animMixer.clipAction( clip, group );

				action.play();
				animMixer.update( 0.5 );

				assert.strictEqual( objB.position.x, 0.5, name + ': The action animates the objects of the group' );

				action.stop();

				assert.strictEqual( animMixer.stats.bindings.total, 1, name + ': The binding of the group is cached' );

				// the cache has to find the bindings of a group by its uuid and the name of the track

				let error = null;

				try {

					uncache[ name ]( animMixer, group );

				} catch ( e ) {

					error = e;

				}

				assert.strictEqual( error, null, name + ': The action of a group can be uncached' );

				assert.strictEqual( animMixer.existingAction( clip, group ), null, name + ': The action is not cached any more' );
				assert.strictEqual( animMixer.stats.bindings.total, 0, name + ': The binding of the group is not cached any more' );

				action.play();
				animMixer.update( 0.5 );

				assert.strictEqual( objA.position.x, 0.5, name + ': The action plays again' );
				assert.strictEqual( animMixer.stats.bindings.total, 1, name + ': The binding of the group is cached again' );

			}

		} );

		QUnit.test( 'getRoot', ( assert ) => {

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			assert.strictEqual( obj, animMixer.getRoot(), 'Get original root object' );

		} );

	} );

} );
