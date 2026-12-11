import { BatchedMesh } from '../../../../src/objects/BatchedMesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Color } from '../../../../src/math/Color.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'BatchedMesh', () => {

		// PUBLIC

		QUnit.test( 'setInstanceCount', ( assert ) => {

			const box = new BoxGeometry( 1, 1, 1 );
			const material = new MeshBasicMaterial( { color: 0x00ff00 } );

			// initialize and add a geometry into the batched mesh
			const batchedMesh = new BatchedMesh( 4, 5000, 10000, material );
			const boxGeometryId = batchedMesh.addGeometry( box );

			// create instances of this geometry
			const boxInstanceIds = [];
			for ( let i = 0; i < 4; i ++ ) {

				boxInstanceIds.push( batchedMesh.addInstance( boxGeometryId ) );

			}

			batchedMesh.deleteInstance( boxInstanceIds[ 2 ] );
			batchedMesh.deleteInstance( boxInstanceIds[ 3 ] );

			// shrink the instance count
			batchedMesh.setInstanceCount( 2 );

			assert.ok( batchedMesh.instanceCount === 2, 'instance count unequal 2' );

		} );

		QUnit.test( 'addInstance reuses the smallest deleted id', ( assert ) => {

			const material = new MeshBasicMaterial();
			const batchedMesh = new BatchedMesh( 8, 1000, 2000, material );
			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );

			for ( let i = 0; i < 8; i ++ ) batchedMesh.addInstance( geometryId );

			const deleted = [ 6, 2, 5, 0, 7, 3 ];
			for ( const id of deleted ) batchedMesh.deleteInstance( id );

			const reused = deleted.map( () => batchedMesh.addInstance( geometryId ) );
			assert.deepEqual( reused, [ 0, 2, 3, 5, 6, 7 ], 'ids are reused in ascending order' );

		} );

		QUnit.test( 'addGeometry reuses the smallest deleted id', ( assert ) => {

			const material = new MeshBasicMaterial();
			const batchedMesh = new BatchedMesh( 1, 5000, 10000, material );

			for ( let i = 0; i < 4; i ++ ) batchedMesh.addGeometry( new BoxGeometry() );

			batchedMesh.deleteGeometry( 2 );
			batchedMesh.deleteGeometry( 1 );

			assert.strictEqual( batchedMesh.addGeometry( new BoxGeometry() ), 1, 'reuses id 1 first' );

		} );

		QUnit.test( 'addInstance validates the geometry id', ( assert ) => {

			const batchedMesh = new BatchedMesh( 4, 64, 128, new MeshBasicMaterial() );
			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );

			for ( const id of [ - 1, 1, 99 ] ) {

				assert.throws( () => batchedMesh.addInstance( id ), /Invalid geometryId/, 'addInstance( ' + id + ' ) throws for a geometry that was not added' );

			}

			assert.strictEqual( batchedMesh.instanceCount, 0, 'No instance was added for an invalid id' );

			batchedMesh.deleteGeometry( geometryId );

			assert.throws( () => batchedMesh.addInstance( geometryId ), /Invalid geometryId/, 'addInstance() throws for a deleted geometry' );
			assert.strictEqual( batchedMesh.instanceCount, 0, 'No instance was added for a deleted geometry' );

			assert.strictEqual( batchedMesh.addInstance( batchedMesh.addGeometry( new BoxGeometry() ) ), 0, 'A valid geometry id adds the instance' );
			assert.strictEqual( batchedMesh.instanceCount, 1, 'The instance is counted' );

		} );

		QUnit.test( 'setGeometrySize', ( assert ) => {

			const material = new MeshBasicMaterial();
			const camera = new PerspectiveCamera();
			camera.updateMatrixWorld();

			const batchedMesh = new BatchedMesh( 4, 1000, 2000, material );
			batchedMesh.perObjectFrustumCulled = false;
			batchedMesh.sortObjects = false;
			batchedMesh.addGeometry( new BoxGeometry() );
			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );
			batchedMesh.addInstance( geometryId );

			batchedMesh.onBeforeRender( {}, null, camera, batchedMesh.geometry, material );

			// growing beyond 65535 vertices switches the index buffer to 32 bit
			batchedMesh.setGeometrySize( 70000, 2000 );
			batchedMesh.onBeforeRender( {}, null, camera, batchedMesh.geometry, material );

			const { start } = batchedMesh.getGeometryRangeAt( geometryId );
			assert.strictEqual( batchedMesh._multiDrawStarts[ 0 ], start * 4, 'draw offsets are updated for the new index type' );

			assert.throws( () => batchedMesh.setGeometrySize( 10, 2000 ), /outside the range 10\./, 'error reports the vertex limit' );

		} );

		QUnit.test( 'clone', ( assert ) => {

			const batchedMesh = new BatchedMesh( 4, 64, 128, new MeshBasicMaterial() );
			const instanceId = batchedMesh.addInstance( batchedMesh.addGeometry( new BoxGeometry() ) );

			batchedMesh.setMatrixAt( instanceId, new Matrix4().makeTranslation( 1, 0, 0 ) );
			batchedMesh.setColorAt( instanceId, new Color( 1, 0, 0 ) );

			const clone = batchedMesh.clone();

			// every texture of the clone has a source and an array of its own, with the values of the original

			for ( const name of [ '_matricesTexture', '_colorsTexture', '_indirectTexture' ] ) {

				assert.notStrictEqual( clone[ name ].source, batchedMesh[ name ].source, name + ' has a source of its own' );
				assert.notStrictEqual( clone[ name ].image.data, batchedMesh[ name ].image.data, name + ' has an array of its own' );
				assert.deepEqual( Array.from( clone[ name ].image.data ), Array.from( batchedMesh[ name ].image.data ), name + ' has the values of the original' );

			}

			// editing the clone leaves the original as it was

			clone.setMatrixAt( instanceId, new Matrix4().makeTranslation( 7, 0, 0 ) );
			clone.setColorAt( instanceId, new Color( 0, 0, 1 ) );

			const matrix = new Matrix4();
			const color = new Color();

			assert.strictEqual( batchedMesh.getMatrixAt( instanceId, matrix ).elements[ 12 ], 1, 'The matrix of the original is not changed' );
			assert.strictEqual( batchedMesh.getColorAt( instanceId, color ).b, 0, 'The color of the original is not changed' );
			assert.strictEqual( clone.getMatrixAt( instanceId, matrix ).elements[ 12 ], 7, 'The matrix of the clone is changed' );
			assert.strictEqual( clone.getColorAt( instanceId, color ).b, 1, 'The color of the clone is changed' );

			// a mesh without colors has none in the clone

			assert.strictEqual( new BatchedMesh( 1, 4, 4, new MeshBasicMaterial() ).clone()._colorsTexture, null, 'The clone of a mesh without colors has none' );

		} );

	} );

} );
