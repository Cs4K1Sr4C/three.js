import { Group, Matrix4, Object3D, Vector3 } from 'three';
import { StaticGroup } from '../../../../../examples/jsm/objects/StaticGroup.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Objects', () => {

		QUnit.module( 'StaticGroup', () => {

			// every 3D object counts how often its local matrix is updated

			function counting( object ) {

				object.updates = 0;

				const updateMatrix = object.updateMatrix;
				object.updateMatrix = function () {

					this.updates ++;
					updateMatrix.call( this );

				};

				return object;

			}

			const translation = ( x, y, z ) => new Matrix4().makeTranslation( x, y, z ).elements;

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const object = new StaticGroup();
				assert.ok( object, 'Can instantiate a StaticGroup.' );

				assert.strictEqual( object.type, 'StaticGroup', 'type is StaticGroup' );
				assert.ok( object.isStaticGroup, 'isStaticGroup is true' );
				assert.ok( object.isGroup, 'isGroup is true' );
				assert.ok( object instanceof Group && object instanceof Object3D, 'It is a Group and a 3D object' );

			} );

			// PUBLIC
			QUnit.test( 'updateMatrixWorld', ( assert ) => {

				// a scene with a branch that does not move ( branch > child > grandchild ) and a 3D object that does

				function build( staticBranch, staticRoot = false ) {

					const scene = counting( staticRoot ? new StaticGroup() : new Group() );
					const branch = counting( staticBranch ? new StaticGroup() : new Group() );
					const child = counting( new Object3D() );
					const grandchild = counting( new Object3D() );
					const mover = counting( new Object3D() );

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

					return { scene, branch, child, grandchild, mover };

				}

				const updates = ( t ) => [ t.scene.updates, t.branch.updates, t.child.updates, t.grandchild.updates, t.mover.updates ];

				let t = build( true );

				t.child.position.set( 0, 5, 0 );
				t.mover.position.set( 7, 0, 0 );
				t.scene.updateMatrixWorld();

				assert.deepEqual( updates( t ), [ 0, 0, 0, 0, 1 ], 'updateMatrixWorld() does not visit the descendants of the group' );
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

				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 12, 5, 3 ), 'the branch follows the group when it moves' );

				t.child.position.set( 0, 7, 0 );
				t.scene.updateMatrixWorld();

				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 12, 5, 3 ), 'a change inside of the branch is still not applied' );

				t.scene.updateMatrixWorld( true );

				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 12, 7, 3 ), 'updateMatrixWorld( true ) updates the branch' );

				// a group has the old behavior

				t = build( false );

				t.child.position.set( 0, 5, 0 );
				t.scene.updateMatrixWorld();

				assert.deepEqual( updates( t ), [ 0, 0, 1, 1, 1 ], 'every descendant of a group is visited' );
				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'and updated' );

				// a group that updates its own matrix marks its world matrix as outdated every frame, which updates the branch

				t = build( true );

				t.branch.matrixAutoUpdate = true;
				t.child.position.set( 0, 5, 0 );
				t.scene.updateMatrixWorld();

				assert.deepEqual( updates( t ), [ 0, 1, 1, 1, 1 ], 'a group that updates itself does not hold back the branch' );
				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'the branch is updated' );

				// at the root

				t = build( false, true );

				t.child.position.set( 0, 5, 0 );
				t.mover.position.set( 7, 0, 0 );
				t.scene.updateMatrixWorld();

				assert.deepEqual( updates( t ), [ 0, 0, 0, 0, 0 ], 'nothing is visited below a static group without a parent' );

				t.scene.matrixWorldNeedsUpdate = true;
				t.scene.updateMatrixWorld();

				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'matrixWorldNeedsUpdate updates everything below it' );
				assert.deepEqual( t.mover.matrixWorld.elements, translation( 7, 0, 0 ), 'the other 3D objects as well' );

			} );

			QUnit.test( 'updateMatrixWorld (nested)', ( assert ) => {

				// scene > outer > inner > leaf, none of them moves

				const scene = new Group(), outer = new StaticGroup(), inner = new StaticGroup(), leaf = new Object3D();

				scene.add( outer );
				outer.add( inner );
				inner.add( leaf );

				scene.updateMatrixWorld();

				scene.matrixAutoUpdate = false;
				outer.matrixAutoUpdate = false;
				inner.matrixAutoUpdate = false;

				leaf.position.set( 0, 0, 4 );
				inner.matrixWorldNeedsUpdate = true;
				scene.updateMatrixWorld();

				assert.deepEqual( leaf.matrixWorld.elements, translation( 0, 0, 0 ), 'the mark of the inner group is not seen, the outer group is left alone' );
				assert.strictEqual( inner.matrixWorldNeedsUpdate, true, 'and stays' );

				outer.matrixWorldNeedsUpdate = true;
				scene.updateMatrixWorld();

				assert.deepEqual( leaf.matrixWorld.elements, translation( 0, 0, 4 ), 'the mark of the outermost group updates the whole branch' );
				assert.strictEqual( outer.matrixWorldNeedsUpdate, false, 'the mark of the outer group is reset' );
				assert.strictEqual( inner.matrixWorldNeedsUpdate, false, 'and the one of the inner group' );

			} );

			QUnit.test( 'updateWorldMatrix', ( assert ) => {

				function build( staticBranch ) {

					const scene = counting( new Group() );
					const branch = counting( staticBranch ? new StaticGroup() : new Group() );
					const child = counting( new Object3D() );
					const grandchild = counting( new Object3D() );
					const mover = counting( new Object3D() );

					branch.position.set( 1, 0, 0 );
					child.position.set( 0, 2, 0 );
					grandchild.position.set( 0, 0, 3 );

					scene.add( branch, mover );
					branch.add( child );
					child.add( grandchild );

					scene.updateMatrixWorld();

					for ( const object of [ scene, branch, child, grandchild, mover ] ) object.updates = 0;

					scene.matrixAutoUpdate = false;
					branch.matrixAutoUpdate = false;

					return { scene, branch, child, grandchild, mover };

				}

				const updates = ( t ) => [ t.scene.updates, t.branch.updates, t.child.updates, t.grandchild.updates, t.mover.updates ];

				let t = build( true );

				t.child.position.set( 0, 5, 0 );
				t.mover.position.set( 7, 0, 0 );

				assert.strictEqual( t.scene.updateWorldMatrix( false, true ), false, 'updateWorldMatrix() reports that nothing has changed' );
				assert.deepEqual( updates( t ), [ 0, 0, 0, 0, 1 ], 'updateWorldMatrix( false, true ) does not visit the descendants of the group' );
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

				assert.deepEqual( updates( t ), [ 0, 0, 1, 1, 1 ], 'every descendant of a group is visited' );
				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 1, 5, 3 ), 'and updated' );

				// the group itself, with a child that does not update its own matrix and has to follow all the same

				t = build( true );

				t.child.matrixAutoUpdate = false;
				t.branch.position.set( 3, 0, 0 );
				t.branch.updateMatrix();

				assert.strictEqual( t.branch.updateWorldMatrix( true, true ), true, 'a group that has changed reports it' );
				assert.deepEqual( t.child.matrixWorld.elements, translation( 3, 2, 0 ), 'and updates its descendants, the ones that do not update their matrices as well' );
				assert.deepEqual( t.grandchild.matrixWorld.elements, translation( 3, 2, 3 ), 'down to the last one' );
				assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'its mark is reset by an update that visits them' );

			} );

			QUnit.test( 'updateWorldMatrix (updates that do not visit the descendants)', ( assert ) => {

				// scene > branch > ( left, right > leaf ), neither the scene nor the branch move

				function build( staticBranch ) {

					const scene = new Group(), branch = staticBranch ? new StaticGroup() : new Group();
					const left = new Object3D(), right = new Object3D(), leaf = new Object3D();

					scene.add( branch );
					branch.add( left, right );
					right.add( leaf );

					scene.updateMatrixWorld( true );

					scene.matrixAutoUpdate = false;
					branch.matrixAutoUpdate = false;

					return { scene, branch, left, right, leaf };

				}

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

				assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'updateWorldMatrix( false, true ) of the group visits the descendants and resets the mark' );
				assert.deepEqual( t.left.matrixWorld.elements, translation( 2, 0, 0 ), 'updating the descendants' );

				t.branch.matrixWorldNeedsUpdate = true;
				t.branch.updateWorldMatrix( true, false );

				assert.strictEqual( t.branch.matrixWorldNeedsUpdate, true, 'updateWorldMatrix( true, false ) of the group leaves the mark' );

				// a group resets the mark as before

				t = build( false );

				t.left.position.set( 1, 0, 0 );
				t.branch.matrixWorldNeedsUpdate = true;

				t.left.getWorldPosition( target );

				assert.strictEqual( t.branch.matrixWorldNeedsUpdate, false, 'a group resets the mark' );

			} );

			QUnit.test( 'clone, copy, toJSON', ( assert ) => {

				const a = new StaticGroup();
				const child = new Object3D();

				a.name = 'static';
				a.add( child );

				const b = a.clone();

				assert.ok( b instanceof StaticGroup, 'clone() creates a static group' );
				assert.strictEqual( b.name, 'static', 'with the properties of the source' );
				assert.strictEqual( b.children.length, 1, 'and the descendants' );

				const c = new StaticGroup().copy( a, false );

				assert.strictEqual( c.name, 'static', 'copy() copies the properties' );
				assert.strictEqual( c.children.length, 0, 'and the descendants only when it is asked to' );

				const json = a.toJSON();

				assert.strictEqual( json.object.type, 'StaticGroup', 'toJSON() writes the type' );

			} );

		} );

	} );

} );
