import { ArrayCamera } from '../../../../src/cameras/ArrayCamera.js';

import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';

export default QUnit.module( 'Cameras', () => {

	QUnit.module( 'ArrayCamera', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ArrayCamera();
			assert.strictEqual(
				object instanceof PerspectiveCamera, true,
				'ArrayCamera extends from PerspectiveCamera'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ArrayCamera();
			assert.ok( object, 'Can instantiate an ArrayCamera.' );

		} );

		// PUBLIC
		QUnit.test( 'isArrayCamera', ( assert ) => {

			const object = new ArrayCamera();
			assert.ok(
				object.isArrayCamera,
				'ArrayCamera.isArrayCamera should be true'
			);

		} );

		QUnit.test( 'copy', ( assert ) => {

			const camera1 = new PerspectiveCamera();
			const camera2 = new PerspectiveCamera();

			const source = new ArrayCamera( [ camera1, camera2 ] );
			source.fov = 75;
			source.perCameraFrustumCulled = true;
			source.isMultiViewCamera = true;

			const object = new ArrayCamera().copy( source );

			assert.strictEqual( object.cameras.length, 2, 'The sub cameras are copied.' );
			assert.strictEqual( object.cameras[ 0 ], camera1, 'The first sub camera is the one of the source.' );
			assert.strictEqual( object.cameras[ 1 ], camera2, 'The second sub camera is the one of the source.' );
			assert.notStrictEqual( object.cameras, source.cameras, 'The array of the sub cameras is not shared with the source.' );

			assert.strictEqual( object.fov, 75, 'The properties of the perspective camera are copied.' );
			assert.strictEqual( object.perCameraFrustumCulled, true, 'perCameraFrustumCulled is copied.' );
			assert.strictEqual( object.isMultiViewCamera, true, 'isMultiViewCamera is copied.' );

			object.cameras.push( new PerspectiveCamera() );
			assert.strictEqual( source.cameras.length, 2, 'Adding a sub camera to the copy leaves the source alone.' );

		} );

		QUnit.test( 'clone', ( assert ) => {

			const camera1 = new PerspectiveCamera();
			const camera2 = new PerspectiveCamera();

			const source = new ArrayCamera( [ camera1, camera2 ] );
			const object = source.clone();

			assert.strictEqual( object.isArrayCamera, true, 'The clone is an array camera.' );
			assert.strictEqual( object.cameras.length, 2, 'The clone has the sub cameras of the source.' );
			assert.strictEqual( object.cameras[ 0 ], camera1, 'The first sub camera is the one of the source.' );
			assert.strictEqual( object.cameras[ 1 ], camera2, 'The second sub camera is the one of the source.' );

		} );

	} );

} );
