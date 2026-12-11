import { Object3D } from '../../../../src/core/Object3D.js';

import { Vector3 } from '../../../../src/math/Vector3.js';
import { Euler } from '../../../../src/math/Euler.js';
import { Quaternion } from '../../../../src/math/Quaternion.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import {
	x,
	y,
	z,
	w,
	eps
} from '../../utils/math-constants.js';
import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';

const matrixEquals4 = ( a, b ) => {

	for ( let i = 0; i < 16; i ++ ) {

		if ( Math.abs( a.elements[ i ] - b.elements[ i ] ) >= eps ) {

			return false;

		}

	}

	return true;

};

export default QUnit.module( 'Core', () => {

	QUnit.module( 'Object3D', () => {

		const RadToDeg = 180 / Math.PI;

		const eulerEquals = function ( a, b, tolerance ) {

			tolerance = tolerance || 0.0001;

			if ( a.order != b.order ) {

				return false;

			}

			return (
				Math.abs( a.x - b.x ) <= tolerance &&
				Math.abs( a.y - b.y ) <= tolerance &&
				Math.abs( a.z - b.z ) <= tolerance
			);

		};

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new Object3D();
			assert.strictEqual(
				object instanceof EventDispatcher, true,
				'Object3D extends from EventDispatcher'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Object3D();
			assert.ok( object, 'Can instantiate an Object3D.' );

		} );

		// PROPERTIES

		QUnit.test( 'type', ( assert ) => {

			const object = new Object3D();
			assert.ok(
				object.type === 'Object3D',
				'Object3D.type should be Object3D'
			);

		} );

		// STATIC
		QUnit.test( 'DEFAULT_UP', ( assert ) => {

			const currentDefaultUp = new Vector3().copy( Object3D.DEFAULT_UP );
			const v = new Vector3();

			try {

				assert.deepEqual( Object3D.DEFAULT_UP, v.set( 0, 1, 0 ), 'default DEFAULT_UP is Y-up' );

				const object = new Object3D();

				assert.deepEqual( object.up, v.set( 0, 1, 0 ), '.up of a new object inherits Object3D.DEFAULT_UP = Y-up' );

				Object3D.DEFAULT_UP.set( 0, 0, 1 );

				const object2 = new Object3D();

				assert.deepEqual( object2.up, v.set( 0, 0, 1 ), '.up of a new object inherits Object3D.DEFAULT_UP = Z-up' );

			} finally {

				Object3D.DEFAULT_UP.copy( currentDefaultUp );

			}

		} );

		QUnit.test( 'DEFAULT_MATRIX_AUTO_UPDATE', ( assert ) => {

			const currentDefaultMatrixAutoUpdate = Object3D.DEFAULT_MATRIX_AUTO_UPDATE;

			try {

				assert.equal( currentDefaultMatrixAutoUpdate, true, 'default DEFAULT_MATRIX_AUTO_UPDATE is true' );

				const object = new Object3D();

				assert.equal(
					object.matrixAutoUpdate, true,
					'.matrixAutoUpdate of a new object inherits Object3D.DEFAULT_MATRIX_AUTO_UPDATE = true'
				);

				Object3D.DEFAULT_MATRIX_AUTO_UPDATE = false;

				const object2 = new Object3D();

				assert.equal(
					object2.matrixAutoUpdate, false,
					'.matrixAutoUpdate of a new object inherits Object3D.DEFAULT_MATRIX_AUTO_UPDATE = false'
				);

			} finally {

				Object3D.DEFAULT_MATRIX_AUTO_UPDATE = currentDefaultMatrixAutoUpdate;

			}

		} );

		// PUBLIC
		QUnit.test( 'isObject3D', ( assert ) => {

			const object = new Object3D();
			assert.ok(
				object.isObject3D,
				'Object3D.isObject3D should be true'
			);

			const object2 = {};
			assert.ok(
				object2.isObject3D === undefined,
				'other object isObject3D should be undefined'
			);

		} );

		QUnit.test( 'applyMatrix4', ( assert ) => {

			const a = new Object3D();
			const m = new Matrix4();
			const expectedPos = new Vector3( x, y, z );
			const expectedQuat = new Quaternion( 0.5 * Math.sqrt( 2 ), 0, 0, 0.5 * Math.sqrt( 2 ) );

			m.makeRotationX( Math.PI / 2 );
			m.setPosition( new Vector3( x, y, z ) );

			a.applyMatrix4( m );

			assert.deepEqual( a.position, expectedPos, 'Position has the expected values' );
			assert.ok(
				Math.abs( a.quaternion.x - expectedQuat.x ) <= eps &&
				Math.abs( a.quaternion.y - expectedQuat.y ) <= eps &&
				Math.abs( a.quaternion.z - expectedQuat.z ) <= eps,
				'Quaternion has the expected values'
			);

		} );

		QUnit.test( 'applyMatrix4 (pivot)', ( assert ) => {

			const object = new Object3D();
			object.position.set( 1, 2, 3 );
			object.rotation.set( 0.3, - 0.7, 1.2 );
			object.scale.set( 2, 3, 4 );
			object.pivot = new Vector3( 1, - 2, 3 );
			object.updateMatrix();

			const m = new Matrix4().makeRotationY( 0.4 ).setPosition( 3, - 2, 1 );
			const expectedMatrix = m.clone().multiply( object.matrix );

			object.applyMatrix4( m );
			object.updateMatrix();

			assert.ok( matrixEquals4( object.matrix, expectedMatrix ), 'Transformation is applied correctly with pivot' );

		} );

		QUnit.test( 'applyQuaternion', ( assert ) => {

			const a = new Object3D();
			const sqrt = 0.5 * Math.sqrt( 2 );
			const quat = new Quaternion( 0, sqrt, 0, sqrt );
			const expected = new Quaternion( sqrt / 2, sqrt / 2, 0, 0 );

			a.quaternion.set( 0.25, 0.25, 0.25, 0.25 );
			a.applyQuaternion( quat );

			assert.ok(
				Math.abs( a.quaternion.x - expected.x ) <= eps &&
				Math.abs( a.quaternion.y - expected.y ) <= eps &&
				Math.abs( a.quaternion.z - expected.z ) <= eps,
				'Quaternion has the expected values'
			);

		} );

		QUnit.test( 'setRotationFromAxisAngle', ( assert ) => {

			const a = new Object3D();
			const axis = new Vector3( 0, 1, 0 );
			let angle = Math.PI;
			const expected = new Euler( - Math.PI, 0, - Math.PI );
			const euler = new Euler();

			a.setRotationFromAxisAngle( axis, angle );
			euler.setFromQuaternion( a.getWorldQuaternion( new Quaternion() ) );
			assert.ok( eulerEquals( euler, expected ), 'Correct values after rotation' );

			axis.set( 1, 0, 0 );
			angle = 0;
			expected.set( 0, 0, 0 );

			a.setRotationFromAxisAngle( axis, angle );
			euler.setFromQuaternion( a.getWorldQuaternion( new Quaternion() ) );
			assert.ok( eulerEquals( euler, expected ), 'Correct values after zeroing' );

		} );

		QUnit.test( 'setRotationFromEuler', ( assert ) => {

			const a = new Object3D();
			const rotation = new Euler( ( 45 / RadToDeg ), 0, Math.PI );
			const expected = rotation.clone(); // bit obvious
			const euler = new Euler();

			a.setRotationFromEuler( rotation );
			euler.setFromQuaternion( a.getWorldQuaternion( new Quaternion() ) );
			assert.ok( eulerEquals( euler, expected ), 'Correct values after rotation' );

		} );

		QUnit.test( 'setRotationFromMatrix', ( assert ) => {

			const a = new Object3D();
			const m = new Matrix4();
			const eye = new Vector3( 0, 0, 0 );
			const target = new Vector3( 0, 1, - 1 );
			const up = new Vector3( 0, 1, 0 );
			const euler = new Euler();

			m.lookAt( eye, target, up );
			a.setRotationFromMatrix( m );
			euler.setFromQuaternion( a.getWorldQuaternion( new Quaternion() ) );
			assert.numEqual( euler.x * RadToDeg, 45, 'Correct rotation angle' );

		} );

		QUnit.test( 'setRotationFromQuaternion', ( assert ) => {

			const a = new Object3D();
			const rotation = new Quaternion().setFromEuler( new Euler( Math.PI, 0, - Math.PI ) );
			const euler = new Euler();

			a.setRotationFromQuaternion( rotation );
			euler.setFromQuaternion( a.getWorldQuaternion( new Quaternion() ) );
			assert.ok( eulerEquals( euler, new Euler( Math.PI, 0, - Math.PI ) ), 'Correct values after rotation' );

		} );

		QUnit.test( 'rotateX', ( assert ) => {

			const obj = new Object3D();
			const angleInRad = 1.562;
			obj.rotateX( angleInRad );

			assert.numEqual( obj.rotation.x, angleInRad, 'x is equal' );

		} );

		QUnit.test( 'rotateY', ( assert ) => {

			const obj = new Object3D();
			const angleInRad = - 0.346;
			obj.rotateY( angleInRad );

			assert.numEqual( obj.rotation.y, angleInRad, 'y is equal' );

		} );

		QUnit.test( 'rotateZ', ( assert ) => {

			const obj = new Object3D();
			const angleInRad = 1;
			obj.rotateZ( angleInRad );

			assert.numEqual( obj.rotation.z, angleInRad, 'z is equal' );

		} );

		QUnit.test( 'translateOnAxis', ( assert ) => {

			const obj = new Object3D();
			obj.translateOnAxis( new Vector3( 1, 0, 0 ), 1 );
			obj.translateOnAxis( new Vector3( 0, 1, 0 ), 1.23 );
			obj.translateOnAxis( new Vector3( 0, 0, 1 ), - 4.56 );

			assert.propEqual( obj.position, {
				x: 1,
				y: 1.23,
				z: - 4.56,
			} );

		} );

		QUnit.test( 'translateX', ( assert ) => {

			const obj = new Object3D();
			obj.translateX( 1.234 );

			assert.numEqual( obj.position.x, 1.234, 'x is equal' );

		} );

		QUnit.test( 'translateY', ( assert ) => {

			const obj = new Object3D();
			obj.translateY( 1.234 );

			assert.numEqual( obj.position.y, 1.234, 'y is equal' );

		} );

		QUnit.test( 'translateZ', ( assert ) => {

			const obj = new Object3D();
			obj.translateZ( 1.234 );

			assert.numEqual( obj.position.z, 1.234, 'z is equal' );

		} );

		QUnit.test( 'localToWorld', ( assert ) => {

			const v = new Vector3();
			const expectedPosition = new Vector3( 5, - 1, - 4 );

			const parent = new Object3D();
			const child = new Object3D();

			parent.position.set( 1, 0, 0 );
			parent.rotation.set( 0, Math.PI / 2, 0 );
			parent.scale.set( 2, 1, 1 );

			child.position.set( 0, 1, 0 );
			child.rotation.set( Math.PI / 2, 0, 0 );
			child.scale.set( 1, 2, 1 );

			parent.add( child );
			parent.updateMatrixWorld();

			child.localToWorld( v.set( 2, 2, 2 ) );

			assert.ok(
				Math.abs( v.x - expectedPosition.x ) <= eps &&
				Math.abs( v.y - expectedPosition.y ) <= eps &&
				Math.abs( v.z - expectedPosition.z ) <= eps,
				'local vector is converted to world'
			);

		} );

		QUnit.test( 'worldToLocal', ( assert ) => {

			const v = new Vector3();
			const expectedPosition = new Vector3( - 1, 0.5, - 1 );

			const parent = new Object3D();
			const child = new Object3D();

			parent.position.set( 1, 0, 0 );
			parent.rotation.set( 0, Math.PI / 2, 0 );
			parent.scale.set( 2, 1, 1 );

			child.position.set( 0, 1, 0 );
			child.rotation.set( Math.PI / 2, 0, 0 );
			child.scale.set( 1, 2, 1 );

			parent.add( child );
			parent.updateMatrixWorld();

			child.worldToLocal( v.set( 2, 2, 2 ) );

			assert.ok(
				Math.abs( v.x - expectedPosition.x ) <= eps &&
				Math.abs( v.y - expectedPosition.y ) <= eps &&
				Math.abs( v.z - expectedPosition.z ) <= eps,
				'world vector is converted to local'
			);

		} );

		QUnit.test( 'lookAt', ( assert ) => {

			const obj = new Object3D();
			obj.lookAt( new Vector3( 0, - 1, 1 ) );

			assert.numEqual( obj.rotation.x * RadToDeg, 45, 'x is equal' );

		} );

		QUnit.test( 'add/remove/removeFromParent/clear', ( assert ) => {

			const a = new Object3D();
			const child1 = new Object3D();
			const child2 = new Object3D();

			assert.strictEqual( a.children.length, 0, 'Starts with no children' );

			a.add( child1 );
			assert.strictEqual( a.children.length, 1, 'The first child was added' );
			assert.strictEqual( a.children[ 0 ], child1, 'It\'s the right one' );

			a.add( child2 );
			assert.strictEqual( a.children.length, 2, 'The second child was added' );
			assert.strictEqual( a.children[ 1 ], child2, 'It\'s the right one' );
			assert.strictEqual( a.children[ 0 ], child1, 'The first one is still there' );

			a.remove( child1 );
			assert.strictEqual( a.children.length, 1, 'The first child was removed' );
			assert.strictEqual( a.children[ 0 ], child2, 'The second one is still there' );

			a.add( child1 );
			a.remove( child1, child2 );
			assert.strictEqual( a.children.length, 0, 'Both children were removed at once' );

			child1.add( child2 );
			assert.strictEqual( child1.children.length, 1, 'The second child was added to the first one' );
			a.add( child2 );
			assert.strictEqual( a.children.length, 1, 'The second one was added to the parent (no remove)' );
			assert.strictEqual( a.children[ 0 ], child2, 'The second one is now the parent\'s child again' );
			assert.strictEqual( child1.children.length, 0, 'The first one no longer has any children' );

			a.add( child1 );
			assert.strictEqual( a.children.length, 2, 'The first child was added to the parent' );
			a.clear();
			assert.strictEqual( a.children.length, 0, 'All children were removed' );
			assert.strictEqual( child1.parent, null, 'First child has no parent' );
			assert.strictEqual( child2.parent, null, 'Second child has no parent' );

			a.add( child1 );
			assert.strictEqual( a.children.length, 1, 'The child was added to the parent' );
			child1.removeFromParent();
			assert.strictEqual( a.children.length, 0, 'The child was removed' );
			assert.strictEqual( child1.parent, null, 'Child has no parent' );

		} );

		QUnit.test( 'clear() behaves like remove( ...children )', ( assert ) => {

			// Creates a parent with the given number of children (every other child has a child of its own)
			// and listeners that log what they see. The listener of the child with the index `throwAt` throws,
			// `addEach` adds a child for each removed child and `refill` adds one when no children are left.

			function run( count, method, { throwAt = - 1, addEach = false, refill = false } = {} ) {

				const log = [];
				const parent = new Object3D();
				const objects = [];

				parent.name = 'parent';

				for ( let i = 0; i < count; i ++ ) {

					const child = new Object3D();
					child.name = 'child' + i;
					child.userData.index = i;

					if ( i % 2 === 0 ) child.add( new Object3D() );

					child.addEventListener( 'removed', function () {

						const attached = objects.filter( ( object ) => object.parent === parent ).length;

						log.push( `removed ${ this.name } parentIsNull=${ this.parent === null } children=${ parent.children.length } index=${ parent.children.indexOf( this ) } attached=${ attached }` );

						if ( this.userData.index === throwAt ) throw new Error( 'listener ' + this.name );

					} );

					parent.add( child );
					objects.push( child );

				}

				parent.addEventListener( 'childremoved', ( event ) => {

					log.push( `childremoved ${ event.child.name } parentIsNull=${ event.child.parent === null } children=${ parent.children.length }` );

					if ( addEach === true ) parent.add( new Object3D() );
					if ( refill === true && parent.children.length === 0 ) parent.add( new Object3D() );

				} );

				let result = null;
				let error = null;

				try {

					result = method( parent );

				} catch ( e ) {

					error = e.message;

				}

				return JSON.stringify( {
					log,
					error,
					returnsParent: result === parent,
					children: parent.children.map( ( object ) => object.name + '/' + ( object.parent === null ? null : object.parent.name ) ),
					parents: objects.map( ( object ) => object.parent === null ? null : object.parent.name ),
					grandchildren: objects.map( ( object ) => object.children.length )
				} );

			}

			const clear = ( parent ) => parent.clear();
			const remove = ( parent ) => parent.remove( ... parent.children );

			const differences = [];
			let scenarios = 0;

			for ( const count of [ 0, 1, 2, 3, 4, 7, 16, 33 ] ) {

				const options = [ {}, { addEach: true }, { refill: true } ];

				for ( let i = 0; i < count; i ++ ) options.push( { throwAt: i } );

				for ( const option of options ) {

					const expected = run( count, remove, option );
					const actual = run( count, clear, option );

					scenarios ++;

					if ( actual !== expected ) differences.push( `${ count } children, ${ JSON.stringify( option ) }:\n${ actual }\n${ expected }` );

				}

			}

			assert.strictEqual( scenarios, 90, 'All scenarios were compared.' );
			assert.deepEqual( differences, [], 'clear() logs the same events and leaves the same state as remove( ...children ).' );

		} );

		QUnit.test( 'clear() does not move the remaining children for each removed child', ( assert ) => {

			const count = 2000;
			const parent = new Object3D();

			for ( let i = 0; i < count; i ++ ) parent.add( new Object3D() );

			// the number of children that splice() has to move, which is quadratic when
			// the children are removed one by one from the start of the array

			let moved = 0;
			const splice = parent.children.splice;

			parent.children.splice = function ( start, deleteCount ) {

				moved += this.length - start - deleteCount;

				return splice.apply( this, arguments );

			};

			parent.clear();

			assert.strictEqual( parent.children.length, 0, 'All children were removed.' );
			assert.ok( moved < count, 'The children are not moved once per removed child (moved: ' + moved + ').' );

		} );

		QUnit.test( 'clear() removes more children than a function call accepts as arguments', ( assert ) => {

			const count = 150000;
			const parent = new Object3D();

			let removed = 0;

			class Child {

				constructor() {

					this.parent = parent;

				}

				dispatchEvent() {

					removed ++;

				}

			}

			for ( let i = 0; i < count; i ++ ) parent.children.push( new Child() );

			assert.strictEqual( parent.clear(), parent, 'clear() returns the object.' );
			assert.strictEqual( parent.children.length, 0, 'All children were removed.' );
			assert.strictEqual( removed, count, 'Every child dispatched the removed event.' );

		} );

		QUnit.test( 'added and removed keep their target when a listener adds or removes another object', ( assert ) => {

			const log = [];
			const name = ( target ) => target === null ? 'null' : target.name;

			const object = new Object3D();
			const nested = new Object3D();
			const otherParent = new Object3D();
			const parent = new Object3D();

			object.name = 'object';
			nested.name = 'nested';

			nested.addEventListener( 'added', ( event ) => log.push( 'nested added ' + name( event.target ) ) );
			nested.addEventListener( 'removed', ( event ) => log.push( 'nested removed ' + name( event.target ) ) );

			// added

			object.addEventListener( 'added', ( event ) => {

				log.push( 'one ' + name( event.target ) );

				if ( nested.parent === null ) {

					otherParent.add( nested );
					log.push( 'one after add() ' + name( event.target ) );

				}

			} );

			object.addEventListener( 'added', ( event ) => log.push( 'two ' + name( event.target ) ) );

			parent.add( object );

			assert.deepEqual( log, [ 'one object', 'nested added nested', 'one after add() object', 'two object' ],
				'The listener that follows the one that adds an object sees the target of the added event.' );

			// removed

			log.length = 0;

			object.addEventListener( 'removed', ( event ) => {

				log.push( 'one ' + name( event.target ) );

				if ( nested.parent !== null ) {

					otherParent.remove( nested );
					log.push( 'one after remove() ' + name( event.target ) );

				}

			} );

			object.addEventListener( 'removed', ( event ) => log.push( 'two ' + name( event.target ) ) );

			parent.remove( object );

			assert.deepEqual( log, [ 'one object', 'nested removed nested', 'one after remove() object', 'two object' ],
				'The listener that follows the one that removes an object sees the target of the removed event.' );

		} );

		QUnit.test( 'childadded keeps its child when a listener adds another object', ( assert ) => {

			for ( const method of [ 'add', 'attach' ] ) {

				for ( const nestedMethod of [ 'add', 'attach' ] ) {

					const parent = new Object3D();
					const first = new Object3D();
					const second = new Object3D();
					const log = [];

					first.name = 'first';
					second.name = 'second';

					const name = ( child ) => child === null ? 'null' : child.name;

					parent.addEventListener( 'childadded', ( event ) => {

						log.push( 'one ' + name( event.child ) );

						if ( second.parent === null ) {

							parent[ nestedMethod ]( second );
							log.push( 'one after ' + nestedMethod + '() ' + name( event.child ) );

						}

					} );

					parent.addEventListener( 'childadded', ( event ) => log.push( 'two ' + name( event.child ) ) );

					parent[ method ]( first );

					assert.deepEqual( log, [ 'one first', 'one second', 'two second', 'one after ' + nestedMethod + '() first', 'two first' ],
						method + '() and ' + nestedMethod + '(): the listener that follows the one that adds an object sees the child that was added first.' );

				}

			}

		} );

		QUnit.test( 'childremoved keeps its child when a listener removes another object', ( assert ) => {

			for ( const method of [ 'remove', 'clear' ] ) {

				for ( const nestedMethod of [ 'remove', 'clear' ] ) {

					const parent = new Object3D();
					const a = new Object3D();
					const b = new Object3D();
					const log = [];

					a.name = 'a';
					b.name = 'b';
					parent.add( a, b );

					const name = ( child ) => child === null ? 'null' : child.name;

					parent.addEventListener( 'childremoved', ( event ) => {

						log.push( 'one ' + name( event.child ) );

						if ( b.parent !== null ) {

							parent[ nestedMethod ]( b );
							log.push( 'one after ' + nestedMethod + '() ' + name( event.child ) );

						}

					} );

					parent.addEventListener( 'childremoved', ( event ) => log.push( 'two ' + name( event.child ) ) );

					parent[ method ]( a );

					assert.deepEqual( log, [ 'one a', 'one b', 'two b', 'one after ' + nestedMethod + '() a', 'two a' ],
						method + '() and ' + nestedMethod + '(): the listener that follows the one that removes an object sees the child that was removed first.' );
					assert.strictEqual( parent.children.length, 0, method + '() and ' + nestedMethod + '(): both children were removed.' );

				}

			}

		} );

		QUnit.test( 'remove() does not search for the last child', ( assert ) => {

			const count = 2000;
			const parent = new Object3D();
			const children = [];

			for ( let i = 0; i < count; i ++ ) {

				const child = new Object3D();
				children.push( child );
				parent.add( child );

			}

			// the number of searches, each of which looks at every child that comes before the one it finds

			let searches = 0;
			const indexOf = parent.children.indexOf;

			parent.children.indexOf = function () {

				searches ++;

				return indexOf.apply( this, arguments );

			};

			let wrong = 0;

			for ( let i = count - 1; i >= 0; i -- ) {

				parent.remove( children[ i ] );

				if ( parent.children.length !== i || children[ i ].parent !== null ) wrong ++;

			}

			assert.strictEqual( wrong, 0, 'Each child was removed and has no parent.' );
			assert.strictEqual( parent.children.length, 0, 'All children were removed.' );
			assert.strictEqual( searches, 0, 'The array was not searched for the last child.' );

		} );

		QUnit.test( 'remove() removes the child at any position', ( assert ) => {

			const parent = new Object3D();
			const other = new Object3D();
			const [ a, b, c, d, e ] = [ 'a', 'b', 'c', 'd', 'e' ].map( ( name ) => {

				const child = new Object3D();
				child.name = name;
				parent.add( child );
				return child;

			} );

			const names = () => parent.children.map( ( child ) => child.name ).join( '' );
			const log = [];

			for ( const child of [ a, b, c, d, e ] ) {

				child.addEventListener( 'removed', function () {

					log.push( 'removed ' + this.name + ' (parent: ' + this.parent + ')' );

				} );

			}

			parent.addEventListener( 'childremoved', ( event ) => {

				log.push( 'childremoved ' + event.child.name );

			} );

			assert.strictEqual( parent.remove( c ), parent, 'remove() returns the object.' );
			assert.strictEqual( names(), 'abde', 'A child in the middle was removed.' );

			parent.remove( a );
			assert.strictEqual( names(), 'bde', 'The first child was removed.' );

			parent.remove( e );
			assert.strictEqual( names(), 'bd', 'The last child was removed.' );
			assert.strictEqual( parent.children[ 1 ], d, 'The new last child is the one before it.' );

			parent.remove( d );
			assert.strictEqual( names(), 'b', 'The last child was removed again.' );

			assert.deepEqual( log, [
				'removed c (parent: null)', 'childremoved c',
				'removed a (parent: null)', 'childremoved a',
				'removed e (parent: null)', 'childremoved e',
				'removed d (parent: null)', 'childremoved d'
			], 'Every removal dispatched both events, after the parent was reset.' );

			// objects that are not children of the parent

			log.length = 0;
			other.add( new Object3D() );
			const stranger = other.children[ 0 ];

			parent.remove( a );
			parent.remove( stranger );
			parent.remove( other );
			parent.remove( null );
			parent.remove( undefined );

			assert.strictEqual( names(), 'b', 'The children did not change.' );
			assert.strictEqual( stranger.parent, other, 'The child of another parent kept its parent.' );
			assert.strictEqual( other.children[ 0 ], stranger, 'The other parent kept its child.' );
			assert.deepEqual( log, [], 'No event was dispatched.' );

			parent.remove( b );
			assert.strictEqual( parent.children.length, 0, 'The only child was removed.' );

			parent.remove( b );
			assert.strictEqual( parent.children.length, 0, 'An empty object ignores remove().' );

		} );

		QUnit.test( 'attach', ( assert ) => {

			const object = new Object3D();
			const oldParent = new Object3D();
			const newParent = new Object3D();
			const expectedMatrixWorld = new Matrix4();

			// Attach to a parent

			object.position.set( 1, 2, 3 );
			object.rotation.set( Math.PI / 2, Math.PI / 3, Math.PI / 4 );
			object.scale.set( 2, 3, 4 );
			newParent.position.set( 4, 5, 6 );
			newParent.rotation.set( Math.PI / 5, Math.PI / 6, Math.PI / 7 );
			newParent.scale.set( 5, 5, 5 );

			object.updateMatrixWorld();
			newParent.updateMatrixWorld();
			expectedMatrixWorld.copy( object.matrixWorld );

			newParent.attach( object );

			assert.ok( object.parent && object.parent == newParent &&
				oldParent.children.indexOf( object ) === - 1,
			'object is a child of a new parent' );

			assert.ok( matrixEquals4( expectedMatrixWorld, object.matrixWorld ), 'object\'s world matrix is maintained' );

			// Attach to a new parent from an old parent

			object.position.set( 1, 2, 3 );
			object.rotation.set( Math.PI / 2, Math.PI / 3, Math.PI / 4 );
			object.scale.set( 2, 3, 4 );
			oldParent.position.set( 4, 5, 6 );
			oldParent.rotation.set( Math.PI / 5, Math.PI / 6, Math.PI / 7 );
			oldParent.scale.set( 5, 5, 5 );
			newParent.position.set( 7, 8, 9 );
			newParent.rotation.set( Math.PI / 8, Math.PI / 9, Math.PI / 10 );
			newParent.scale.set( 6, 6, 6 );

			oldParent.add( object );
			oldParent.updateMatrixWorld();
			newParent.updateMatrixWorld();
			expectedMatrixWorld.copy( object.matrixWorld );

			newParent.attach( object );

			assert.ok( object.parent && object.parent == newParent &&
				newParent.children.indexOf( object ) !== - 1 &&
				oldParent.children.indexOf( object ) === - 1,
			'object is no longer a child of an old parent and is a child of a new parent now' );

			assert.ok( matrixEquals4( expectedMatrixWorld, object.matrixWorld ),
				'object\'s world matrix is maintained even it had a parent' );

		} );

		QUnit.test( 'attach (pivot)', ( assert ) => {

			const object = new Object3D();
			object.position.set( 1, 2, 3 );
			object.rotation.set( 0.3, - 0.7, 1.2 );
			object.scale.set( 2, 3, 4 );
			object.pivot = new Vector3( 1, - 2, 3 );
			object.updateMatrixWorld();

			const expectedMatrixWorld = object.matrixWorld.clone();

			const parent = new Object3D();
			parent.position.set( 4, 5, 6 );
			parent.rotation.set( 0.2, 0.4, 0.6 );
			parent.attach( object );

			assert.ok( matrixEquals4( object.matrixWorld, expectedMatrixWorld ), 'World matrix is maintained with pivot' );

		} );

		QUnit.test( 'getObjectById/getObjectByName/getObjectByProperty', ( assert ) => {

			const parent = new Object3D();
			const childName = new Object3D();
			const childId = new Object3D(); // id = parent.id + 2
			const childNothing = new Object3D();

			parent.prop = true;
			childName.name = 'foo';
			parent.add( childName, childId, childNothing );

			assert.strictEqual( parent.getObjectByProperty( 'prop', true ), parent, 'Get parent by its own property' );
			assert.strictEqual( parent.getObjectByName( 'foo' ), childName, 'Get child by name' );
			assert.strictEqual( parent.getObjectById( parent.id + 2 ), childId, 'Get child by Id' );
			assert.strictEqual(
				parent.getObjectByProperty( 'no-property', 'no-value' ), undefined,
				'Unknown property results in undefined'
			);

		} );

		QUnit.test( 'getObjectsByProperty', ( assert ) => {

			const parent = new Object3D();
			const childName = new Object3D();
			const childNothing = new Object3D();
			const childName2 = new Object3D();
			const childName3 = new Object3D();

			parent.prop = true;
			childName.name = 'foo';
			childName2.name = 'foo';
			childName3.name = 'foo';
			childName2.add( childName3 );
			childName.add( childName2 );
			parent.add( childName, childNothing );

			assert.strictEqual( parent.getObjectsByProperty( 'name', 'foo' ).length, 3, 'Count the number of children with name "foo"' );
			assert.strictEqual( parent.getObjectsByProperty( 'name', 'foo' ).some( obj => obj.name !== 'foo' ), false, 'Get all children with name "foo"' );

		} );

		QUnit.test( 'getWorldPosition', ( assert ) => {

			const a = new Object3D();
			const b = new Object3D();
			const expectedSingle = new Vector3( x, y, z );
			const expectedParent = new Vector3( x, y, 0 );
			const expectedChild = new Vector3( x, y, 7 );
			const position = new Vector3();

			a.translateX( x );
			a.translateY( y );
			a.translateZ( z );

			assert.deepEqual( a.getWorldPosition( position ), expectedSingle, 'WorldPosition as expected for single object' );

			// translate child and then parent
			b.translateZ( 7 );
			a.add( b );
			a.translateZ( - z );

			assert.deepEqual( a.getWorldPosition( position ), expectedParent, 'WorldPosition as expected for parent' );
			assert.deepEqual( b.getWorldPosition( position ), expectedChild, 'WorldPosition as expected for child' );

		} );

		QUnit.test( 'getWorldScale', ( assert ) => {

			const a = new Object3D();
			const m = new Matrix4().makeScale( x, y, z );
			const expected = new Vector3( x, y, z );

			a.applyMatrix4( m );

			assert.deepEqual( a.getWorldScale( new Vector3() ), expected, 'WorldScale as expected' );

		} );

		QUnit.test( 'getWorldDirection', ( assert ) => {

			const a = new Object3D();
			const expected = new Vector3( 0, - 0.5 * Math.sqrt( 2 ), 0.5 * Math.sqrt( 2 ) );
			const direction = new Vector3();

			a.lookAt( new Vector3( 0, - 1, 1 ) );
			a.getWorldDirection( direction );

			assert.ok(
				Math.abs( direction.x - expected.x ) <= eps &&
				Math.abs( direction.y - expected.y ) <= eps &&
				Math.abs( direction.z - expected.z ) <= eps,
				'Direction has the expected values'
			);

		} );

		QUnit.test( 'localTransformVariableInstantiation', ( assert ) => {

			const a = new Object3D();
			const b = new Object3D();
			const c = new Object3D();
			const d = new Object3D();

			a.getWorldDirection( new Vector3() );
			a.lookAt( new Vector3( 0, - 1, 1 ) );

			assert.ok( true, 'Calling lookAt after getWorldDirection does not create errors' );

			b.getWorldPosition( new Vector3() );
			b.lookAt( new Vector3( 0, - 1, 1 ) );

			assert.ok( true, 'Calling lookAt after getWorldPosition does not create errors' );

			c.getWorldQuaternion( new Quaternion() );
			c.lookAt( new Vector3( 0, - 1, 1 ) );

			assert.ok( true, 'Calling lookAt after getWorldQuaternion does not create errors' );

			d.getWorldScale( new Vector3() );
			d.lookAt( new Vector3( 0, - 1, 1 ) );

			assert.ok( true, 'Calling lookAt after getWorldScale does not create errors' );

		} );

		QUnit.test( 'traverse/traverseVisible/traverseAncestors', ( assert ) => {

			const a = new Object3D();
			const b = new Object3D();
			const c = new Object3D();
			const d = new Object3D();
			let names = [];
			const expectedNormal = [ 'parent', 'child', 'childchild 1', 'childchild 2' ];
			const expectedVisible = [ 'parent', 'child', 'childchild 2' ];
			const expectedAncestors = [ 'child', 'parent' ];

			a.name = 'parent';
			b.name = 'child';
			c.name = 'childchild 1';
			c.visible = false;
			d.name = 'childchild 2';

			b.add( c );
			b.add( d );
			a.add( b );

			a.traverse( function ( obj ) {

				names.push( obj.name );

			} );
			assert.deepEqual( names, expectedNormal, 'Traversed objects in expected order' );

			names = [];
			a.traverseVisible( function ( obj ) {

				names.push( obj.name );

			} );
			assert.deepEqual( names, expectedVisible, 'Traversed visible objects in expected order' );

			names = [];
			c.traverseAncestors( function ( obj ) {

				names.push( obj.name );

			} );
			assert.deepEqual( names, expectedAncestors, 'Traversed ancestors in expected order' );

		} );

		QUnit.test( 'updateMatrix', ( assert ) => {

			const a = new Object3D();
			a.position.set( 2, 3, 4 );
			a.quaternion.set( 5, 6, 7, 8 );
			a.scale.set( 9, 10, 11 );

			assert.deepEqual( a.matrix.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'Updating position, quaternion, or scale has no effect to matrix until calling updateMatrix()' );

			a.updateMatrix();

			assert.deepEqual( a.matrix.elements, [
				- 1521, 1548, - 234, 0,
				- 520, - 1470, 1640, 0,
				1826, 44, - 1331, 0,
				2, 3, 4, 1
			], 'matrix is calculated from position, quaternion, and scale' );

			assert.equal( a.matrixWorldNeedsUpdate, true, 'The flag indicating world matrix needs to be updated should be true' );

		} );

		QUnit.test( 'updateMatrixWorld', ( assert ) => {

			const parent = new Object3D();
			const child = new Object3D();

			// -- Standard usage test

			parent.position.set( 1, 2, 3 );
			child.position.set( 4, 5, 6 );
			parent.add( child );

			parent.updateMatrixWorld();

			assert.deepEqual( parent.matrix.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				1, 2, 3, 1
			], 'updateMatrixWorld() updates local matrix' );

			assert.deepEqual( parent.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				1, 2, 3, 1
			], 'updateMatrixWorld() updates world matrix' );

			assert.deepEqual( child.matrix.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				4, 5, 6, 1
			], 'updateMatrixWorld() updates children\'s local matrix' );

			assert.deepEqual( child.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				5, 7, 9, 1
			], 'updateMatrixWorld() updates children\'s world matrices from their parent world matrix and their local matrices' );

			assert.equal( parent.matrixWorldNeedsUpdate || child.matrixWorldNeedsUpdate, false, 'The flag indicating world matrix needs to be updated should be false after updating world matrix' );

			// -- No sync between local position/quaternion/scale/matrix and world matrix test

			parent.position.set( 0, 0, 0 );
			parent.updateMatrix();

			assert.deepEqual( parent.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				1, 2, 3, 1
			], 'Updating position, quaternion, scale, or local matrix has no effect to world matrix until calling updateWorldMatrix()' );

			// -- matrixAutoUpdate = false test

			// Resetting local and world matrices to the origin
			child.position.set( 0, 0, 0 );
			parent.updateMatrixWorld();

			parent.position.set( 1, 2, 3 );
			parent.matrixAutoUpdate = false;
			child.matrixAutoUpdate = false;
			parent.updateMatrixWorld();

			assert.deepEqual( parent.matrix.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'updateMatrixWorld() doesn\'t update local matrix if matrixAutoUpdate is false' );

			assert.deepEqual( parent.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'World matrix isn\'t updated because local matrix isn\'t updated and the flag indicating world matrix needs to be updated didn\'t rise' );

			assert.deepEqual( child.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'No effect to child world matrix if parent local and world matrices and child local matrix are not updated' );

			// -- matrixWorldAutoUpdate = false test

			parent.position.set( 3, 2, 1 );
			parent.updateMatrix();

			parent.matrixAutoUpdate = true;
			child.matrixAutoUpdate = true;
			parent.matrixWorldNeedsUpdate = true;
			child.matrixWorldAutoUpdate = false;
			parent.updateMatrixWorld();

			assert.deepEqual( child.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'No effect to child world matrix when matrixWorldAutoUpdate is set to false' );

			// -- Propagation to children world matrices test

			child.position.set( 0, 0, 0 );
			parent.position.set( 1, 2, 3 );
			child.matrixWorldAutoUpdate = true;
			parent.updateMatrixWorld();

			assert.deepEqual( child.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				1, 2, 3, 1
			], 'Updating parent world matrix has effect to children world matrices even if children local matrices aren\'t changed' );

			// -- force argument test

			// Resetting the local and world matrices to the origin
			child.position.set( 0, 0, 0 );
			child.matrixAutoUpdate = true;
			parent.updateMatrixWorld();

			parent.position.set( 1, 2, 3 );
			parent.updateMatrix();
			parent.matrixAutoUpdate = false;
			parent.matrixWorldNeedsUpdate = false;

			parent.updateMatrixWorld( true );

			assert.deepEqual( parent.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				1, 2, 3, 1
			], 'force = true forces to update world matrix even if local matrix is not changed' );

			// -- Restriction test: No effect to parent matrices

			// Resetting the local and world matrices to the origin
			parent.position.set( 0, 0, 0 );
			child.position.set( 0, 0, 0 );
			parent.matrixAutoUpdate = true;
			child.matrixAutoUpdate = true;
			parent.updateMatrixWorld();

			parent.position.set( 1, 2, 3 );
			child.position.set( 4, 5, 6 );

			child.updateMatrixWorld();

			assert.deepEqual( parent.matrix.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'updateMatrixWorld() doesn\'t update parent local matrix' );

			assert.deepEqual( parent.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				0, 0, 0, 1
			], 'updateMatrixWorld() doesn\'t update parent world matrix' );

			assert.deepEqual( child.matrixWorld.elements, [
				1, 0, 0, 0,
				0, 1, 0, 0,
				0, 0, 1, 0,
				4, 5, 6, 1
			], 'updateMatrixWorld() calculates world matrix from the current parent world matrix' );

		} );

		QUnit.test( 'updateWorldMatrix', ( assert ) => {

			const object = new Object3D();
			const parent = new Object3D();
			const child = new Object3D();

			const m = new Matrix4();
			const v = new Vector3();

			parent.add( object );
			object.add( child );

			parent.position.set( 1, 2, 3 );
			object.position.set( 4, 5, 6 );
			child.position.set( 7, 8, 9 );

			// Update the world matrix of an object

			object.updateWorldMatrix();

			assert.deepEqual( parent.matrix.elements,
				m.elements,
				'No effect to parents\' local matrices' );

			assert.deepEqual( parent.matrixWorld.elements,
				m.elements,
				'No effect to parents\' world matrices' );

			assert.deepEqual( object.matrix.elements,
				m.setPosition( object.position ).elements,
				'Object\'s local matrix is updated' );

			assert.deepEqual( object.matrixWorld.elements,
				m.setPosition( object.position ).elements,
				'Object\'s world matrix is updated' );

			assert.deepEqual( child.matrix.elements,
				m.identity().elements,
				'No effect to children\'s local matrices' );

			assert.deepEqual( child.matrixWorld.elements,
				m.elements,
				'No effect to children\'s world matrices' );

			// Update the world matrices of an object and its parents

			object.matrix.identity();
			object.matrixWorld.identity();

			object.updateWorldMatrix( true, false );

			assert.deepEqual( parent.matrix.elements,
				m.setPosition( parent.position ).elements,
				'Parents\' local matrices are updated' );

			assert.deepEqual( parent.matrixWorld.elements,
				m.setPosition( parent.position ).elements,
				'Parents\' world matrices are updated' );

			assert.deepEqual( object.matrix.elements,
				m.setPosition( object.position ).elements,
				'Object\'s local matrix is updated' );

			assert.deepEqual( object.matrixWorld.elements,
				m.setPosition( v.copy( parent.position ).add( object.position ) ).elements,
				'Object\'s world matrix is updated' );

			assert.deepEqual( child.matrix.elements,
				m.identity().elements,
				'No effect to children\'s local matrices' );

			assert.deepEqual( child.matrixWorld.elements,
				m.identity().elements,
				'No effect to children\'s world matrices' );

			// Update the world matrices of an object and its children

			parent.matrix.identity();
			parent.matrixWorld.identity();
			object.matrix.identity();
			object.matrixWorld.identity();

			object.updateWorldMatrix( false, true );

			assert.deepEqual( parent.matrix.elements,
				m.elements,
				'No effect to parents\' local matrices' );

			assert.deepEqual( parent.matrixWorld.elements,
				m.elements,
				'No effect to parents\' world matrices' );

			assert.deepEqual( object.matrix.elements,
				m.setPosition( object.position ).elements,
				'Object\'s local matrix is updated' );

			assert.deepEqual( object.matrixWorld.elements,
				m.setPosition( object.position ).elements,
				'Object\'s world matrix is updated' );

			assert.deepEqual( child.matrix.elements,
				m.setPosition( child.position ).elements,
				'Children\'s local matrices are updated' );

			assert.deepEqual( child.matrixWorld.elements,
				m.setPosition( v.copy( object.position ).add( child.position ) ).elements,
				'Children\'s world matrices are updated' );

			// Update the world matrices of an object and its parents and children

			object.matrix.identity();
			object.matrixWorld.identity();
			child.matrix.identity();
			child.matrixWorld.identity();

			object.updateWorldMatrix( true, true );

			assert.deepEqual( parent.matrix.elements,
				m.setPosition( parent.position ).elements,
				'Parents\' local matrices are updated' );

			assert.deepEqual( parent.matrixWorld.elements,
				m.setPosition( parent.position ).elements,
				'Parents\' world matrices are updated' );

			assert.deepEqual( object.matrix.elements,
				m.setPosition( object.position ).elements,
				'Object\'s local matrix is updated' );

			assert.deepEqual( object.matrixWorld.elements,
				m.setPosition( v.copy( parent.position ).add( object.position ) ).elements,
				'Object\'s world matrix is updated' );

			assert.deepEqual( child.matrix.elements,
				m.setPosition( child.position ).elements,
				'Children\'s local matrices are updated' );

			assert.deepEqual( child.matrixWorld.elements,
				m.setPosition( v.copy( parent.position ).add( object.position ).add( child.position ) ).elements,
				'Children\'s world matrices are updated' );

			// object.matrixAutoUpdate = false test

			object.matrix.identity();
			object.matrixWorld.identity();

			object.matrixAutoUpdate = false;
			object.matrixWorldNeedsUpdate = true;
			object.updateWorldMatrix( true, false );

			assert.deepEqual( object.matrix.elements,
				m.identity().elements,
				'No effect to object\'s local matrix if matrixAutoUpdate is false' );

			assert.deepEqual( object.matrixWorld.elements,
				m.setPosition( parent.position ).elements,
				'object\'s world matrix is updated even if matrixAutoUpdate is false' );

			// object.matrixWorldAutoUpdate = false test

			parent.matrixWorldAutoUpdate = false;
			child.matrixWorldAutoUpdate = false;

			child.matrixWorld.identity();
			parent.matrixWorld.identity();

			child.updateWorldMatrix( true, true );

			assert.deepEqual( child.matrixWorld.elements,
				m.identity().elements,
				'No effect to child\'s world matrix if matrixWorldAutoUpdate is false' );

			assert.deepEqual( parent.matrixWorld.elements,
				m.identity().elements,
				'No effect to parent\'s world matrix if matrixWorldAutoUpdate is false' );

		} );

		QUnit.test( 'updateWorldMatrix - ancestor changes', ( assert ) => {

			const parent = new Object3D();
			const object = new Object3D();
			const child = new Object3D();

			const m = new Matrix4();

			parent.add( object );
			object.add( child );

			object.position.set( 1, 0, 0 );
			object.updateMatrix();
			object.matrixAutoUpdate = false;

			child.position.set( 0, 0, 1 );

			parent.updateMatrixWorld();

			// moving the parent must be reflected in the world matrices of
			// descendants, even if their local matrices did not change

			parent.position.set( 0, 2, 0 );

			object.updateWorldMatrix( true, false );

			assert.deepEqual( object.matrixWorld.elements,
				m.makeTranslation( 1, 2, 0 ).elements,
				'Object\'s world matrix is updated when an ancestor changes even if matrixAutoUpdate is false' );

			parent.position.set( 0, 3, 0 );

			child.updateWorldMatrix( true, false );

			assert.deepEqual( object.matrixWorld.elements,
				m.makeTranslation( 1, 3, 0 ).elements,
				'Intermediate ancestors are updated when a higher ancestor changes' );

			assert.deepEqual( child.matrixWorld.elements,
				m.makeTranslation( 1, 3, 1 ).elements,
				'Child\'s world matrix includes all ancestor changes' );

			// no ancestor changed, so nothing must be recomputed

			parent.matrixAutoUpdate = false;
			object.matrixWorld.identity();

			object.updateWorldMatrix( true, false );

			assert.deepEqual( object.matrixWorld.elements,
				m.identity().elements,
				'Object\'s world matrix is not recomputed if neither the object nor its ancestors need an update' );

		} );

		QUnit.test( 'matrixChildrenAutoUpdate', ( assert ) => {

			// a scene with a branch that does not move ( branch > child > grandchild ) and a 3D object that does,
			// every 3D object counts how often its local matrix is updated

			function Counting() {

				const object = new Object3D();
				object.updates = 0;

				const updateMatrix = object.updateMatrix;
				object.updateMatrix = function () {

					this.updates ++;
					updateMatrix.call( this );

				};

				return object;

			}

			function build( flagged ) {

				const scene = new Counting(), branch = new Counting(), child = new Counting(), grandchild = new Counting(), mover = new Counting();

				branch.position.set( 1, 0, 0 );
				child.position.set( 0, 2, 0 );
				grandchild.position.set( 0, 0, 3 );

				scene.add( branch, mover );
				branch.add( child );
				child.add( grandchild );

				scene.updateMatrixWorld();

				for ( const object of [ scene, branch, child, grandchild, mover ] ) object.updates = 0;

				// neither the scene nor the branch move, so their matrices are not updated every frame

				scene.matrixAutoUpdate = false;
				branch.matrixAutoUpdate = false;
				branch.matrixChildrenAutoUpdate = ! flagged;

				return { scene, branch, child, grandchild, mover };

			}

			const updates = ( t ) => [ t.scene.updates, t.branch.updates, t.child.updates, t.grandchild.updates, t.mover.updates ];
			const translation = ( x, y, z ) => new Matrix4().makeTranslation( x, y, z ).elements;

			assert.strictEqual( new Object3D().matrixChildrenAutoUpdate, true, 'default value is true' );

			// updateMatrixWorld()

			let t = build( true );

			t.child.position.set( 0, 5, 0 );
			t.mover.position.set( 7, 0, 0 );
			t.scene.updateMatrixWorld();

			assert.deepEqual( updates( t ), [ 0, 0, 0, 0, 1 ], 'updateMatrixWorld() does not visit the descendants of the 3D object' );
			assert.deepEqual( t.child.matrixWorld.elements, translation( 1, 2, 0 ), 'a change inside of the branch is not applied' );
			assert.deepEqual( t.mover.matrixWorld.elements, translation( 7, 0, 0 ), 'the other 3D objects are updated' );

			t.branch.matrixWorldNeedsUpdate = true;
			t.scene.updateMatrixWorld();

			assert.deepEqual( t.child.matrixWorld.elements, translation( 1, 5, 0 ), 'matrixWorldNeedsUpdate updates the branch' );
			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'down to the last descendant' );
			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'and is reset' );

			t.scene.position.set( 10, 0, 0 );
			t.scene.updateMatrix();
			t.scene.updateMatrixWorld();

			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 11, 5, 3 ), 'the branch follows an ancestor that changes' );

			t.branch.position.set( 2, 0, 0 );
			t.branch.updateMatrix();
			t.scene.updateMatrixWorld();

			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 12, 5, 3 ), 'the branch follows the 3D object that carries the flag' );

			t.child.position.set( 0, 7, 0 );
			t.scene.updateMatrixWorld();

			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 12, 5, 3 ), 'a change inside of the branch is still not applied' );

			t.scene.updateMatrixWorld( true );

			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 12, 7, 3 ), 'updateMatrixWorld( true ) updates the branch' );

			// without the flag the descendants are visited as before

			t = build( false );

			t.child.position.set( 0, 5, 0 );
			t.scene.updateMatrixWorld();

			assert.deepEqual( updates( t ), [ 0, 0, 1, 1, 1 ], 'every descendant is visited if the flag is true' );
			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'and updated' );

			// a 3D object that updates its own matrix marks its world matrix as outdated every frame, which updates the branch

			t = build( true );

			t.branch.matrixAutoUpdate = true;
			t.child.position.set( 0, 5, 0 );
			t.scene.updateMatrixWorld();

			assert.deepEqual( updates( t ), [ 0, 1, 1, 1, 1 ], 'the flag does not hold back a 3D object that updates itself' );
			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'the branch is updated' );

			// the flag works at the root as well

			t = build( false );

			t.scene.matrixChildrenAutoUpdate = false;
			t.child.position.set( 0, 5, 0 );
			t.mover.position.set( 7, 0, 0 );
			t.scene.updateMatrixWorld();

			assert.deepEqual( updates( t ), [ 0, 0, 0, 0, 0 ], 'nothing is visited below the scene' );

			// updateWorldMatrix()

			t = build( true );

			t.child.position.set( 0, 5, 0 );
			t.mover.position.set( 7, 0, 0 );

			assert.strictEqual( t.scene.updateWorldMatrix( false, true ), false, 'updateWorldMatrix() reports that nothing has changed' );
			assert.deepEqual( updates( t ), [ 0, 0, 0, 0, 1 ], 'updateWorldMatrix( false, true ) does not visit the descendants of the 3D object' );
			assert.deepEqual( t.child.matrixWorld.elements, translation( 1, 2, 0 ), 'a change inside of the branch is not applied' );
			assert.deepEqual( t.mover.matrixWorld.elements, translation( 7, 0, 0 ), 'the other 3D objects are updated' );

			t.branch.matrixWorldNeedsUpdate = true;

			assert.strictEqual( t.scene.updateWorldMatrix( false, true ), false, 'the scene has not changed' );
			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'matrixWorldNeedsUpdate updates the branch' );

			t.scene.position.set( 4, 0, 0 );
			t.scene.updateMatrix();

			assert.strictEqual( t.scene.updateWorldMatrix( false, true ), true, 'the scene has changed' );
			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 5, 5, 3 ), 'the branch follows an ancestor that changes' );

			t.child.position.set( 0, 6, 0 );
			t.scene.updateWorldMatrix( false, true );

			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 5, 5, 3 ), 'a change inside of the branch is still not applied' );

			t.scene.updateWorldMatrix( false, true, true );

			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 5, 6, 3 ), 'force updates the branch' );

			t = build( false );

			t.child.position.set( 0, 5, 0 );
			t.scene.updateWorldMatrix( false, true );

			assert.deepEqual( updates( t ), [ 0, 0, 1, 1, 1 ], 'every descendant is visited if the flag is true' );
			assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'and updated' );

		} );

		QUnit.test( 'matrixChildrenAutoUpdate (updates that do not visit the descendants)', ( assert ) => {

			// scene > branch > ( left, right > leaf ), neither the scene nor the branch move

			function build( flagged ) {

				const scene = new Object3D(), branch = new Object3D(), left = new Object3D(), right = new Object3D(), leaf = new Object3D();

				scene.add( branch );
				branch.add( left, right );
				right.add( leaf );

				scene.updateMatrixWorld( true );

				scene.matrixAutoUpdate = false;
				branch.matrixAutoUpdate = false;
				branch.matrixChildrenAutoUpdate = ! flagged;

				return { scene, branch, left, right, leaf };

			}

			const translation = ( x, y, z ) => new Matrix4().makeTranslation( x, y, z ).elements;
			const target = new Vector3();

			// the app changes two descendants and marks the branch, then asks for a world position inside of the branch,
			// which updates the ancestors of the 3D object but not the other descendants

			let t = build( true );

			t.left.position.set( 1, 0, 0 );
			t.leaf.position.set( 0, 5, 0 );
			t.branch.matrixWorldNeedsUpdate = true;

			t.left.getWorldPosition( target );

			assert.deepEqual( target.toArray(), [ 1, 0, 0 ], 'the 3D object itself is up to date' );
			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, true, 'the mark stays, the other descendants have not been visited' );

			t.scene.updateMatrixWorld();

			assert.deepEqual( t.leaf.matrixWorld.elements, translation( 0, 5, 0 ), 'the next update of the scene applies the other change' );
			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'and resets the mark' );

			// an ancestor changes, a world position inside of the branch is asked for

			t = build( true );

			t.scene.position.set( 10, 0, 0 );
			t.scene.updateMatrix();

			t.right.getWorldPosition( target );

			assert.deepEqual( target.toArray(), [ 10, 0, 0 ], 'the 3D object follows the ancestor' );
			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, true, 'the branch is marked, its other descendants have not seen the change' );

			t.scene.updateMatrixWorld();

			assert.deepEqual( t.left.matrixWorld.elements, translation( 10, 0, 0 ), 'the next update of the scene brings them up to date' );
			assert.deepEqual( t.leaf.matrixWorld.elements, translation( 10, 0, 0 ), 'down to the last descendant' );

			// updating the descendants of the branch as well

			t = build( true );

			t.left.position.set( 2, 0, 0 );
			t.leaf.position.set( 0, 3, 0 );
			t.branch.matrixWorldNeedsUpdate = true;

			t.right.updateWorldMatrix( true, true );

			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, true, 'updateWorldMatrix( true, true ) of a descendant leaves the mark' );

			t.branch.updateWorldMatrix( false, true );

			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'updateWorldMatrix( false, true ) of the branch visits the descendants and resets the mark' );
			assert.deepEqual( t.left.matrixWorld.elements, translation( 2, 0, 0 ), 'updating the descendants' );

			t.branch.matrixWorldNeedsUpdate = true;
			t.branch.updateWorldMatrix( true, false );

			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, true, 'updateWorldMatrix( true, false ) of the branch leaves the mark' );

			// without the flag the mark is reset as before

			t = build( false );

			t.left.position.set( 1, 0, 0 );
			t.branch.matrixWorldNeedsUpdate = true;

			t.left.getWorldPosition( target );

			assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'a 3D object without the flag resets the mark' );

		} );

		QUnit.test( 'matrixChildrenAutoUpdate (clone, copy, toJSON)', ( assert ) => {

			const a = new Object3D();
			const b = new Object3D();

			assert.strictEqual( a.toJSON().object.matrixChildrenAutoUpdate, undefined, 'toJSON() writes nothing for the default' );

			a.matrixChildrenAutoUpdate = false;

			assert.strictEqual( a.toJSON().object.matrixChildrenAutoUpdate, false, 'toJSON() writes false' );
			assert.strictEqual( a.clone().matrixChildrenAutoUpdate, false, 'clone() keeps false' );
			assert.strictEqual( b.copy( a ).matrixChildrenAutoUpdate, false, 'copy() copies false' );

			a.matrixChildrenAutoUpdate = true;

			assert.strictEqual( b.copy( a ).matrixChildrenAutoUpdate, true, 'copy() copies true' );

		} );

		QUnit.test( 'toJSON', ( assert ) => {

			const a = new Object3D();
			const child = new Object3D();
			const childChild = new Object3D();

			a.name = 'a\'s name';
			a.matrix.set( 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1 );
			a.visible = false;
			a.castShadow = true;
			a.receiveShadow = true;
			a.userData[ 'foo' ] = 'bar';
			a.up.set( 1, 0, 0 );

			child.uuid = '5D4E9AE8-DA61-4912-A575-71A5BE3D72CD';
			childChild.uuid = 'B43854B3-E970-4E85-BD41-AAF8D7BFA189';
			child.add( childChild );
			a.add( child );

			const gold = {
				'metadata': {
					'version': 4.7,
					'type': 'Object',
					'generator': 'Object3D.toJSON'
				},
				'object': {
					'uuid': '0A1E4F43-CB5B-4097-8F82-DC2969C0B8C2',
					'type': 'Object3D',
					'name': 'a\'s name',
					'castShadow': true,
					'receiveShadow': true,
					'visible': false,
					'frustumCulled': true,
					'renderOrder': 0,
					'static': false,
					'matrixAutoUpdate': true,
					'matrixWorldAutoUpdate': true,
					'userData': { 'foo': 'bar' },
					'layers': 1,
					'matrix': [ 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1 ],
					'children': [
						{
							'uuid': '5D4E9AE8-DA61-4912-A575-71A5BE3D72CD',
							'type': 'Object3D',
							'name': '',
							'castShadow': false,
							'receiveShadow': false,
							'visible': true,
							'frustumCulled': true,
							'renderOrder': 0,
							'static': false,
							'matrixAutoUpdate': true,
							'matrixWorldAutoUpdate': true,
							'layers': 1,
							'matrix': [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 ],
							'children': [
								{
									'uuid': 'B43854B3-E970-4E85-BD41-AAF8D7BFA189',
									'type': 'Object3D',
									'name': '',
									'castShadow': false,
									'receiveShadow': false,
									'visible': true,
									'frustumCulled': true,
									'renderOrder': 0,
									'static': false,
									'matrixAutoUpdate': true,
									'matrixWorldAutoUpdate': true,
									'layers': 1,
									'matrix': [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 ],
									'up': [ 0, 1, 0 ]
								}
							],
							'up': [ 0, 1, 0 ]
						}
					],
					'up': [ 1, 0, 0 ]
				}
			};

			// hacks
			const out = a.toJSON();
			out.object.uuid = '0A1E4F43-CB5B-4097-8F82-DC2969C0B8C2';

			assert.deepEqual( out, gold, 'JSON is as expected' );

		} );

		QUnit.test( 'clone', ( assert ) => {

			/* eslint-disable prefer-const*/
			let a;
			const b = new Object3D();

			assert.strictEqual( a, undefined, 'Undefined pre-clone()' );

			a = b.clone();
			assert.notStrictEqual( a, b, 'Defined but separate instances post-clone()' );

			a.uuid = b.uuid;
			assert.deepEqual( a, b, 'But identical properties' );

		} );

		QUnit.test( 'copy', ( assert ) => {

			const a = new Object3D();
			const b = new Object3D();
			const child = new Object3D();
			const childChild = new Object3D();

			a.name = 'original';
			b.name = 'to-be-copied';

			b.position.set( x, y, z );
			b.quaternion.set( x, y, z, w );
			b.scale.set( 2, 3, 4 );

			// bogus QUnit.test values
			b.matrix.set( 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1 );
			b.matrixWorld.set( 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2 );

			b.matrixAutoUpdate = false;
			b.matrixWorldNeedsUpdate = true;

			b.layers.mask = 2;
			b.visible = false;

			b.castShadow = true;
			b.receiveShadow = true;

			b.frustumCulled = false;
			b.renderOrder = 1;

			b.userData[ 'foo' ] = 'bar';

			child.add( childChild );
			b.add( child );

			assert.notDeepEqual( a, b, 'Objects are not equal pre-copy()' );
			a.copy( b, true );

			// check they're all unique instances
			assert.ok(
				a.uuid !== b.uuid &&
				a.children[ 0 ].uuid !== b.children[ 0 ].uuid &&
				a.children[ 0 ].children[ 0 ].uuid !== b.children[ 0 ].children[ 0 ].uuid,
				'UUIDs are all different'
			);

			// and now fix that
			a.uuid = b.uuid;
			a.children[ 0 ].uuid = b.children[ 0 ].uuid;
			a.children[ 0 ].children[ 0 ].uuid = b.children[ 0 ].children[ 0 ].uuid;

			assert.deepEqual( a, b, 'Objects are equal post-copy()' );

		} );

	} );

} );
