import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';

export default QUnit.module( 'Core', () => {

	QUnit.module( 'EventDispatcher', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new EventDispatcher();
			assert.ok( object, 'Can instantiate an EventDispatcher.' );

		} );

		// PUBLIC
		QUnit.test( 'addEventListener', ( assert ) => {

			const eventDispatcher = new EventDispatcher();

			const listener = {};
			eventDispatcher.addEventListener( 'anyType', listener );

			assert.ok( eventDispatcher._listeners.anyType.length === 1, 'listener with unknown type was added' );
			assert.ok( eventDispatcher._listeners.anyType[ 0 ] === listener, 'listener with unknown type was added' );

			eventDispatcher.addEventListener( 'anyType', listener );

			assert.ok( eventDispatcher._listeners.anyType.length === 1, 'can\'t add one listener twice to same type' );
			assert.ok( eventDispatcher._listeners.anyType[ 0 ] === listener, 'listener is still there' );

		} );

		QUnit.test( 'hasEventListener', ( assert ) => {

			const eventDispatcher = new EventDispatcher();

			const listener = {};
			eventDispatcher.addEventListener( 'anyType', listener );

			assert.ok( eventDispatcher.hasEventListener( 'anyType', listener ), 'listener was found' );
			assert.ok( ! eventDispatcher.hasEventListener( 'anotherType', listener ), 'listener was not found which is good' );

		} );

		QUnit.test( 'removeEventListener', ( assert ) => {

			const eventDispatcher = new EventDispatcher();

			const listener = {};

			assert.ok( eventDispatcher._listeners === undefined, 'there are no listeners by default' );

			eventDispatcher.addEventListener( 'anyType', listener );
			assert.ok( Object.keys( eventDispatcher._listeners ).length === 1 &&
				eventDispatcher._listeners.anyType.length === 1, 'if a listener was added, there is a new key' );

			eventDispatcher.removeEventListener( 'anyType', listener );
			assert.ok( eventDispatcher._listeners.anyType.length === 0, 'listener was deleted' );

			eventDispatcher.removeEventListener( 'unknownType', listener );
			assert.ok( eventDispatcher._listeners.unknownType === undefined, 'unknown types will be ignored' );

			eventDispatcher.removeEventListener( 'anyType', undefined );
			assert.ok( eventDispatcher._listeners.anyType.length === 0, 'undefined listeners are ignored' );

		} );

		QUnit.test( 'dispatchEvent', ( assert ) => {

			const eventDispatcher = new EventDispatcher();

			let callCount = 0;
			const listener = function () {

				callCount ++;

			};

			eventDispatcher.addEventListener( 'anyType', listener );
			assert.ok( callCount === 0, 'no event, no call' );

			eventDispatcher.dispatchEvent( { type: 'anyType' } );
			assert.ok( callCount === 1, 'one event, one call' );

			eventDispatcher.dispatchEvent( { type: 'anyType' } );
			assert.ok( callCount === 2, 'two events, two calls' );

		} );

		QUnit.test( 'dispatchEvent - an event that is dispatched again from a listener', ( assert ) => {

			const a = new EventDispatcher();
			const b = new EventDispatcher();
			const event = { type: 'test' };
			const log = [];

			const name = ( target ) => target === a ? 'a' : target === b ? 'b' : String( target );

			let nested = false;

			a.addEventListener( 'test', ( e ) => {

				log.push( 'a1 ' + name( e.target ) );

				if ( nested === false ) {

					nested = true;

					b.dispatchEvent( event );
					log.push( 'a1 after b ' + name( e.target ) );

					a.dispatchEvent( event );
					log.push( 'a1 after a ' + name( e.target ) );

				}

			} );

			a.addEventListener( 'test', ( e ) => {

				log.push( 'a2 ' + name( e.target ) );

			} );

			b.addEventListener( 'test', ( e ) => {

				log.push( 'b ' + name( e.target ) );

			} );

			assert.strictEqual( event.target, undefined, 'The event has no target before the first dispatch.' );

			a.dispatchEvent( event );

			assert.deepEqual( log, [ 'a1 a', 'b b', 'a1 after b a', 'a1 a', 'a2 a', 'a1 after a a', 'a2 a' ],
				'Every listener sees the dispatcher that is calling it, also after a nested dispatch.' );
			assert.strictEqual( event.target, null, 'The target is null after the dispatch.' );

			const unheard = { type: 'unheard' };
			a.dispatchEvent( unheard );

			assert.strictEqual( unheard.target, undefined, 'An event without listeners is not changed.' );

		} );

	} );

} );
