import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'InstancedMesh', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new InstancedMesh();
			assert.strictEqual(
				object instanceof Mesh, true,
				'InstancedMesh extends from Mesh'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new InstancedMesh();
			assert.ok( object, 'Can instantiate a InstancedMesh.' );

		} );

		// PUBLIC STUFF
		QUnit.test( 'isInstancedMesh', ( assert ) => {

			const object = new InstancedMesh();
			assert.ok(
				object.isInstancedMesh,
				'InstancedMesh.isInstancedMesh should be true'
			);

		} );

		QUnit.test( 'dispose', ( assert ) => {

			assert.expect( 0 );

			const object = new InstancedMesh();
			object.dispose();

		} );

		QUnit.test( 'clone', ( assert ) => {

			const mesh = new InstancedMesh( new BoxGeometry(), new MeshBasicMaterial(), 2 );
			const host = new Mesh();

			assert.strictEqual( mesh.clone().morphTexture, null, 'The clone of a mesh without morph data has none' );

			host.morphTargetInfluences = [ 0.25, 0.5 ];
			mesh.setMorphAt( 0, host );

			const clone = mesh.clone();

			assert.notStrictEqual( clone.morphTexture.source, mesh.morphTexture.source, 'The morph texture of the clone has a source of its own' );
			assert.notStrictEqual( clone.morphTexture.source.data.data, mesh.morphTexture.source.data.data, 'The morph texture of the clone has an array of its own' );
			assert.deepEqual( Array.from( clone.morphTexture.source.data.data ), Array.from( mesh.morphTexture.source.data.data ), 'The morph texture of the clone has the values of the original' );

			// editing the clone leaves the original as it was

			host.morphTargetInfluences = [ 0.75, 0.125 ];
			clone.setMorphAt( 0, host );

			const target = new Mesh();
			target.morphTargetInfluences = [ 0, 0 ];

			mesh.getMorphAt( 0, target );
			assert.deepEqual( target.morphTargetInfluences, [ 0.25, 0.5 ], 'The morph weights of the original are not changed' );

			clone.getMorphAt( 0, target );
			assert.deepEqual( target.morphTargetInfluences, [ 0.75, 0.125 ], 'The morph weights of the clone are changed' );

		} );

	} );

} );
