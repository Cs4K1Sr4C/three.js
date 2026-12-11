import { AnimationObjectGroup } from '../../../../src/animation/AnimationObjectGroup.js';

import { Object3D } from '../../../../src/core/Object3D.js';
import { PropertyBinding } from '../../../../src/animation/PropertyBinding.js';
import { getConsoleFunction, setConsoleFunction } from '../../../../src/utils.js';

export default QUnit.module( 'Animation', () => {

	QUnit.module( 'AnimationObjectGroup', () => {

		const ObjectA = new Object3D(),
			ObjectB = new Object3D(),
			ObjectC = new Object3D(),

			PathA = 'object.position',
			PathB = 'object.rotation',
			PathC = 'object.scale',

			ParsedPathA = PropertyBinding.parseTrackName( PathA ),
			ParsedPathB = PropertyBinding.parseTrackName( PathB ),
			ParsedPathC = PropertyBinding.parseTrackName( PathC );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const groupA = new AnimationObjectGroup();
			assert.ok(
				groupA instanceof AnimationObjectGroup,
				'AnimationObjectGroup can be instantiated'
			);

		} );

		// PUBLIC
		QUnit.test( 'isAnimationObjectGroup', ( assert ) => {

			const object = new AnimationObjectGroup();
			assert.ok(
				object.isAnimationObjectGroup,
				'AnimationObjectGroup.isAnimationObjectGroup should be true'
			);

		} );

		// PUBLIC
		QUnit.test( 'add', ( assert ) => {

			const consoleFunction = getConsoleFunction();
			const logged = [];

			setConsoleFunction( ( type, message ) => logged.push( message ) );

			try {

				const object = new Object3D();
				const group = new AnimationObjectGroup( object );
				const bindings = group.subscribe_( PathA, ParsedPathA );

				// an object that is added again is where it is wanted to be

				logged.length = 0;

				group.add( object );
				group.add( object, object );

				assert.strictEqual( logged.length, 0, 'Adding an active object again logs no error' );
				assert.strictEqual( bindings.length - group.nCachedObjects_, 1, 'The object is active once' );

				logged.length = 0;

				group.remove( object );
				group.add( object );

				assert.strictEqual( logged.length, 0, 'Adding a cached object again logs no error' );
				assert.strictEqual( bindings.length - group.nCachedObjects_, 1, 'The object is active again' );

				// another object with the uuid of an active object is an error

				const impostor = new Object3D();
				impostor.uuid = object.uuid;

				logged.length = 0;

				group.add( impostor );

				assert.strictEqual( logged.length, 1, 'Adding another object with the uuid of an active object logs an error' );
				assert.ok( logged[ 0 ].includes( 'Different objects with the same UUID' ), 'The error names the problem' );

			} finally {

				setConsoleFunction( consoleFunction );

			}

		} );

		QUnit.test( 'subscribe_ and unsubscribe_', ( assert ) => {

			const group = new AnimationObjectGroup( new Object3D(), new Object3D() );

			const bindingsA = group.subscribe_( PathA, ParsedPathA );
			const bindingsB = group.subscribe_( PathB, ParsedPathB );
			const bindingsC = group.subscribe_( PathC, ParsedPathC );

			const pathsOf = ( bindings ) => bindings.map( ( binding ) => binding.path );

			assert.strictEqual( group.subscribe_( PathB, ParsedPathB ), bindingsB, 'A path that is subscribed again returns its array' );

			// the last path takes the place of the path that is unsubscribed

			group.unsubscribe_( PathB );

			assert.strictEqual( group.subscribe_( PathA, ParsedPathA ), bindingsA, 'The path before the unsubscribed one keeps its array' );
			assert.strictEqual( group.subscribe_( PathC, ParsedPathC ), bindingsC, 'The path that took the place keeps its array' );

			const bindingsB2 = group.subscribe_( PathB, ParsedPathB );

			assert.notStrictEqual( bindingsB2, bindingsC, 'A path that is subscribed after unsubscribe_ does not get the array of another path' );
			assert.deepEqual( pathsOf( bindingsB2 ), [ PathB, PathB ], 'A path that is subscribed after unsubscribe_ has bindings of its path for each object' );

			// the last path is unsubscribed

			group.unsubscribe_( PathB );

			const bindingsB3 = group.subscribe_( PathB, ParsedPathB );

			assert.ok( Array.isArray( bindingsB3 ), 'The path that was the last one is subscribed again with an array' );
			assert.deepEqual( pathsOf( bindingsB3 ), [ PathB, PathB ], 'The path that was the last one has bindings of its path for each object' );

			// the arrays of the subscribed paths follow the objects of the group

			group.add( new Object3D() );

			assert.strictEqual( bindingsA.length, 3, 'The array of the first path follows the objects' );
			assert.strictEqual( bindingsC.length, 3, 'The array of the third path follows the objects' );
			assert.strictEqual( bindingsB3.length, 3, 'The array of the path that was subscribed again follows the objects' );

		} );

		// OTHERS
		QUnit.test( 'smoke test', ( assert ) => {

			var expect = function expect( testIndex, group, bindings, path, cached, roots ) {

				var rootNodes = [], pathsOk = true, nodesOk = true;

				for ( let i = group.nCachedObjects_, n = bindings.length; i !== n; ++ i ) {

					if ( bindings[ i ].path !== path ) pathsOk = false;
					rootNodes.push( bindings[ i ].rootNode );

				}

				for ( let i = 0, n = roots.length; i !== n; ++ i ) {

					if ( rootNodes.indexOf( roots[ i ] ) === - 1 ) nodesOk = false;

				}

				assert.ok( pathsOk, QUnit.testIndex + ' paths' );
				assert.ok( nodesOk, QUnit.testIndex + ' nodes' );
				assert.ok( group.nCachedObjects_ === cached, QUnit.testIndex + ' cache size' );
				assert.ok( bindings.length - group.nCachedObjects_ === roots.length, QUnit.testIndex + ' object count' );

			};

			// initial state

			const groupA = new AnimationObjectGroup();
			assert.ok( groupA instanceof AnimationObjectGroup, 'constructor (w/o args)' );

			const bindingsAA = groupA.subscribe_( PathA, ParsedPathA );
			expect( 0, groupA, bindingsAA, PathA, 0, [] );

			const groupB = new AnimationObjectGroup( ObjectA, ObjectB );
			assert.ok( groupB instanceof AnimationObjectGroup, 'constructor (with args)' );

			const bindingsBB = groupB.subscribe_( PathB, ParsedPathB );
			expect( 1, groupB, bindingsBB, PathB, 0, [ ObjectA, ObjectB ] );

			// add

			groupA.add( ObjectA, ObjectB );
			expect( 2, groupA, bindingsAA, PathA, 0, [ ObjectA, ObjectB ] );

			groupB.add( ObjectC );
			expect( 3, groupB, bindingsBB, PathB, 0, [ ObjectA, ObjectB, ObjectC ] );

			// remove

			groupA.remove( ObjectA, ObjectC );
			expect( 4, groupA, bindingsAA, PathA, 1, [ ObjectB ] );

			groupB.remove( ObjectA, ObjectB, ObjectC );
			expect( 5, groupB, bindingsBB, PathB, 3, [] );

			// subscribe after re-add

			groupA.add( ObjectC );
			expect( 6, groupA, bindingsAA, PathA, 1, [ ObjectB, ObjectC ] );
			const bindingsAC = groupA.subscribe_( PathC, ParsedPathC );
			expect( 7, groupA, bindingsAC, PathC, 1, [ ObjectB, ObjectC ] );

			// re-add after subscribe

			const bindingsBC = groupB.subscribe_( PathC, ParsedPathC );
			groupB.add( ObjectA, ObjectB );
			expect( 8, groupB, bindingsBB, PathB, 1, [ ObjectA, ObjectB ] );

			// unsubscribe

			const copyOfBindingsBC = bindingsBC.slice();
			groupB.unsubscribe_( PathC );
			groupB.add( ObjectC );
			assert.deepEqual( bindingsBC, copyOfBindingsBC, 'no more update after unsubscribe' );

			// uncache active

			groupB.uncache( ObjectA );
			expect( 9, groupB, bindingsBB, PathB, 0, [ ObjectB, ObjectC ] );

			// uncache cached

			groupA.uncache( ObjectA );
			expect( 10, groupA, bindingsAC, PathC, 0, [ ObjectB, ObjectC ] );

		} );

	} );

} );
