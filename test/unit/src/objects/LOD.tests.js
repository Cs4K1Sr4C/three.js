import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { LOD } from '../../../../src/objects/LOD.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { Group } from '../../../../src/objects/Group.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { DoubleSide } from '../../../../src/constants.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'LOD', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const lod = new LOD();

			assert.strictEqual( ( lod instanceof Object3D ), true, 'LOD extends from Object3D' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new LOD();
			assert.ok(
				object.type === 'LOD',
				'LOD.type should be LOD'
			);

		} );

		QUnit.test( 'levels', ( assert ) => {

			const lod = new LOD();
			const levels = lod.levels;

			assert.strictEqual( Array.isArray( levels ), true, 'LOD.levels is of type array.' );
			assert.strictEqual( levels.length, 0, 'LOD.levels is empty by default.' );

		} );

		QUnit.test( 'autoUpdate', ( assert ) => {

			const lod = new LOD();

			assert.strictEqual( lod.autoUpdate, true, 'LOD.autoUpdate is of type boolean and true by default.' );

		} );

		// PUBLIC
		QUnit.test( 'isLOD', ( assert ) => {

			const lod = new LOD();

			assert.strictEqual( lod.isLOD, true, '.isLOD property is defined.' );

		} );

		QUnit.test( 'copy', ( assert ) => {

			const lod1 = new LOD();
			const lod2 = new LOD();

			const high = new Object3D();
			const mid = new Object3D();
			const low = new Object3D();

			lod1.addLevel( high, 5 );
			lod1.addLevel( mid, 25 );
			lod1.addLevel( low, 50 );

			lod1.autoUpdate = false;

			lod2.copy( lod1 );

			assert.strictEqual( lod2.autoUpdate, false, 'LOD.autoUpdate is correctly copied.' );
			assert.strictEqual( lod2.levels.length, 3, 'LOD.levels has the correct length after the copy.' );

		} );

		QUnit.test( 'addLevel', ( assert ) => {

			const lod = new LOD();

			const high = new Object3D();
			const mid = new Object3D();
			const low = new Object3D();

			lod.addLevel( high, 5, 0.00 );
			lod.addLevel( mid, 25, 0.05 );
			lod.addLevel( low, 50, 0.10 );

			assert.strictEqual( lod.levels.length, 3, 'LOD.levels has the correct length.' );
			assert.deepEqual( lod.levels[ 0 ], { distance: 5, object: high, hysteresis: 0.00 }, 'First entry correct.' );
			assert.deepEqual( lod.levels[ 1 ], { distance: 25, object: mid, hysteresis: 0.05 }, 'Second entry correct.' );
			assert.deepEqual( lod.levels[ 2 ], { distance: 50, object: low, hysteresis: 0.10 }, 'Third entry correct.' );

		} );

		QUnit.test( 'getObjectForDistance', ( assert ) => {

			const lod = new LOD();

			const high = new Object3D();
			const mid = new Object3D();
			const low = new Object3D();

			assert.strictEqual( lod.getObjectForDistance( 5 ), null, 'Returns null if no LOD levels are defined.' );

			lod.addLevel( high, 5 );

			assert.strictEqual( lod.getObjectForDistance( 0 ), high, 'Returns always the same object if only one LOD level is defined.' );
			assert.strictEqual( lod.getObjectForDistance( 10 ), high, 'Returns always the same object if only one LOD level is defined.' );

			lod.addLevel( mid, 25 );
			lod.addLevel( low, 50 );

			assert.strictEqual( lod.getObjectForDistance( 0 ), high, 'Returns the high resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 10 ), high, 'Returns the high resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 25 ), mid, 'Returns the mid resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 50 ), low, 'Returns the low resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 60 ), low, 'Returns the low resolution object.' );

		} );

		QUnit.test( 'update with transition', ( assert ) => {

			const lod = new LOD();
			const camera = new PerspectiveCamera();

			const high = new Object3D();
			const low = new Object3D();

			lod.transition = true;
			lod.addLevel( high, 0 );
			lod.addLevel( low, 50, 0.2 ); // fades in from 40 to 50

			const updateAt = ( distance ) => {

				camera.position.set( 0, 0, distance );
				camera.updateMatrixWorld();
				lod.update( camera );

			};

			updateAt( 30 );

			assert.ok( high.visible && ! low.visible, 'Only the first level before the transition.' );
			assert.strictEqual( lod.getTransitionProgress(), 0, 'No transition before the band.' );

			updateAt( 45 );

			assert.ok( high.visible && low.visible, 'Both levels in the transition.' );
			assert.strictEqual( lod.getCurrentLevel(), 0, 'The current level is the first one in the transition.' );
			assert.strictEqual( lod.getTransitionProgress(), 0.5, 'The progress of the transition.' );

			updateAt( 60 );

			assert.ok( ! high.visible && low.visible, 'Only the second level after the transition.' );
			assert.strictEqual( lod.getTransitionProgress(), 0, 'No transition after the band.' );

		} );

		QUnit.test( 'raycast', ( assert ) => {

			const lod = new LOD();
			const raycaster = new Raycaster();
			const intersections = [];

			lod.raycast( raycaster, intersections );

			assert.strictEqual( intersections.length, 0, 'Does not fail if raycasting is used with a LOD object without levels.' );

		} );

		QUnit.test( 'raycast/levels', ( assert ) => {

			const createBox = () => new Mesh( new BoxGeometry(), new MeshBasicMaterial( { side: DoubleSide } ) );

			// three boxes in the same place: a ray along the z axis hits the two faces of each box

			const lod = new LOD();
			const boxes = [ createBox(), createBox(), createBox() ];

			boxes.forEach( ( box, i ) => lod.addLevel( box, i * 100 ) );
			lod.updateMatrixWorld( true );

			const raycaster = new Raycaster( new Vector3( 0.2, 0.1, 5 ), new Vector3( 0, 0, - 1 ) );

			let hits = raycaster.intersectObject( lod, true );

			assert.strictEqual( hits.length, 2, 'A recursive raycast hits the level for the distance once, front and back face' );
			assert.ok( hits.every( ( hit ) => hit.object === boxes[ 0 ] ), 'The hits belong to the level for the distance' );
			assert.strictEqual( raycaster.intersectObject( lod, false ).length, hits.length, 'A raycast without recursion finds the same hits' );

			// the level follows the distance between the origin of the ray and the LOD

			raycaster.ray.origin.z = 150;
			hits = raycaster.intersectObject( lod, true );

			assert.strictEqual( hits.length, 2, 'The middle level is hit once from the middle distance' );
			assert.ok( hits.every( ( hit ) => hit.object === boxes[ 1 ] ), 'The hits belong to the middle level' );

			// the objects of a level that is a group are hit when the level is the one for the distance

			const group = new Group();
			const near = createBox();
			const far = createBox();

			far.position.x = 3;
			group.add( near, far );

			const groupLod = new LOD();

			groupLod.addLevel( group, 0 );
			groupLod.addLevel( createBox(), 100 );
			groupLod.updateMatrixWorld( true );

			raycaster.ray.origin.set( 0.2, 0.1, 5 );
			hits = raycaster.intersectObject( groupLod, true );

			assert.strictEqual( hits.length, 2, 'The children of the group level are hit once' );
			assert.ok( hits.every( ( hit ) => hit.object === near ), 'The hits belong to the child in the ray' );

			// a level has to be in the layers of the raycaster

			boxes[ 0 ].layers.set( 1 );
			raycaster.ray.origin.set( 0.2, 0.1, 5 );

			assert.strictEqual( raycaster.intersectObject( lod, true ).length, 0, 'The level for the distance is not hit when it is not in the layers of the raycaster' );

		} );

	} );

} );
