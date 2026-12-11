import { StereoCamera } from '../../../../src/cameras/StereoCamera.js';

import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';

export default QUnit.module( 'Cameras', () => {

	QUnit.module( 'StereoCamera', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new StereoCamera();
			assert.ok( object, 'Can instantiate a StereoCamera.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new StereoCamera();
			assert.ok(
				object.type === 'StereoCamera',
				'StereoCamera.type should be StereoCamera'
			);

		} );

		// PUBLIC
		QUnit.test( 'update', ( assert ) => {

			const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
			const narrow = new StereoCamera();
			const wide = new StereoCamera();

			wide.eyeSep = 1;

			narrow.update( camera );

			assert.strictEqual( narrow.cameraL.matrix.elements[ 12 ], - 0.032, 'The left eye is moved by half of the eye separation' );
			assert.strictEqual( narrow.cameraR.matrix.elements[ 12 ], 0.032, 'The right eye is moved by half of the eye separation' );

			// the stereo cameras share their matrices, a camera that was updated before keeps its eye separation

			wide.update( camera );

			assert.strictEqual( wide.cameraL.matrix.elements[ 12 ], - 0.5, 'The left eye of the second camera' );
			assert.strictEqual( wide.cameraR.matrix.elements[ 12 ], 0.5, 'The right eye of the second camera' );

			narrow.update( camera );

			assert.strictEqual( narrow.cameraL.matrix.elements[ 12 ], - 0.032, 'The left eye of the first camera after the second one was updated' );
			assert.strictEqual( narrow.cameraR.matrix.elements[ 12 ], 0.032, 'The right eye of the first camera after the second one was updated' );

			// the projection of an eye follows the eye separation as before

			assert.notStrictEqual( narrow.cameraL.projectionMatrix.elements[ 8 ], wide.cameraL.projectionMatrix.elements[ 8 ], 'The cameras have their own projection' );

		} );

	} );

} );
