import { Object3D } from '../../../../src/core/Object3D.js';
import { Sprite } from '../../../../src/objects/Sprite.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { SpriteMaterial } from '../../../../src/materials/SpriteMaterial.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { getConsoleFunction, setConsoleFunction } from '../../../../src/utils.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'Sprite', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const sprite = new Sprite();
			assert.strictEqual(
				sprite instanceof Object3D, true,
				'Sprite extends from Object3D'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Sprite();
			assert.ok( object, 'Can instantiate a Sprite.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new Sprite();
			assert.ok(
				object.type === 'Sprite',
				'Sprite.type should be Sprite'
			);

		} );

		// PUBLIC
		QUnit.test( 'isSprite', ( assert ) => {

			const object = new Sprite();
			assert.ok(
				object.isSprite,
				'Sprite.isSprite should be true'
			);

		} );

		QUnit.test( 'raycast without a camera', ( assert ) => {

			const consoleFunction = getConsoleFunction();
			const logged = [];

			setConsoleFunction( ( type, message ) => logged.push( type + ' ' + message ) );

			try {

				const sprite = new Sprite( new SpriteMaterial() );
				const mesh = new Mesh( new BoxGeometry(), new MeshBasicMaterial() );

				mesh.position.z = - 5;
				sprite.updateMatrixWorld( true );
				mesh.updateMatrixWorld( true );

				const raycaster = new Raycaster( new Vector3( 0, 0, 5 ), new Vector3( 0, 0, - 1 ) );

				let hits = [];
				let thrown = null;

				try {

					hits = raycaster.intersectObjects( [ sprite, mesh ], false );

				} catch ( error ) {

					thrown = error;

				}

				assert.strictEqual( thrown, null, 'The raycast does not throw without a camera' + ( thrown ? ': ' + thrown.message : '' ) );
				assert.strictEqual( logged.length, 1, 'The missing camera is logged once' );
				assert.ok( logged[ 0 ] !== undefined && logged[ 0 ].startsWith( 'error ' ) && logged[ 0 ].includes( 'Raycaster.camera' ), 'The error names Raycaster.camera' );
				assert.ok( hits.length > 0 && hits[ 0 ].object === mesh, 'The mesh behind the sprite is still tested' );

			} finally {

				setConsoleFunction( consoleFunction );

			}

		} );

	} );

} );
