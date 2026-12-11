import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { Float32BufferAttribute, Uint16BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { Bone } from '../../../../src/objects/Bone.js';
import { Skeleton } from '../../../../src/objects/Skeleton.js';
import { SkinnedMesh } from '../../../../src/objects/SkinnedMesh.js';
import { AttachedBindMode } from '../../../../src/constants.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'SkinnedMesh', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const skinnedMesh = new SkinnedMesh();

			assert.strictEqual( skinnedMesh instanceof Object3D, true, 'SkinnedMesh extends from Object3D' );
			assert.strictEqual( skinnedMesh instanceof Mesh, true, 'SkinnedMesh extends from Mesh' );

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok( object, 'Can instantiate a SkinnedMesh.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok(
				object.type === 'SkinnedMesh',
				'SkinnedMesh.type should be SkinnedMesh'
			);

		} );

		QUnit.test( 'bindMode', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok(
				object.bindMode === AttachedBindMode,
				'SkinnedMesh.bindMode should be AttachedBindMode'
			);

		} );

		// PUBLIC
		QUnit.test( 'isSkinnedMesh', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok(
				object.isSkinnedMesh,
				'SkinnedMesh.isSkinnedMesh should be true'
			);

		} );

		QUnit.test( 'raycast/bones', ( assert ) => {

			// The vertices of a skinned mesh are moved by its bones, so the intersections have to follow the bones.
			// The first vertex of the triangle shares its weight between two bones, the other two follow the first bone.

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( [ - 1, - 1, 0, 1, - 1, 0, 0, 1, 0 ], 3 ) );
			geometry.setAttribute( 'skinIndex', new Uint16BufferAttribute( [ 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 ], 4 ) );
			geometry.setAttribute( 'skinWeight', new Float32BufferAttribute( [ 0.5, 0.5, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0 ], 4 ) );

			const mesh = new SkinnedMesh( geometry );
			const bones = [ new Bone(), new Bone() ];
			mesh.add( bones[ 0 ], bones[ 1 ] );
			mesh.bind( new Skeleton( bones ) );

			// this point has the weights 0.5, 0.25 and 0.25 in the triangle
			const raycaster = new Raycaster();
			raycaster.ray.origin.set( - 0.25, - 0.5, 5 );
			raycaster.ray.direction.set( 0, 0, - 1 );

			function distance() {

				mesh.updateMatrixWorld( true );
				mesh.computeBoundingBox();
				mesh.computeBoundingSphere();

				const intersections = raycaster.intersectObject( mesh );

				return intersections.length === 1 ? Number( intersections[ 0 ].distance.toFixed( 9 ) ) : intersections.length;

			}

			function check( z0, z1, expected, message ) {

				bones[ 0 ].position.z = z0;
				bones[ 1 ].position.z = z1;

				assert.strictEqual( distance(), expected, message );

			}

			check( 0, 0, 5, 'bind pose' );
			check( 1, 0, 4.25, 'the first bone moves two vertices and half of the third one' );
			check( 1, 1, 4, 'both bones move the triangle' );
			check( 0, 1, 4.75, 'the second bone moves half of one vertex' );
			check( 0, 0, 5, 'back in the bind pose' );

		} );

	} );

} );
