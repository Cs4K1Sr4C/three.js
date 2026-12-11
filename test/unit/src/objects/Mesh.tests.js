import { Object3D } from '../../../../src/core/Object3D.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { BufferAttribute, Float32BufferAttribute, Int16BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { PlaneGeometry } from '../../../../src/geometries/PlaneGeometry.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Vector2 } from '../../../../src/math/Vector2.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { BackSide, DoubleSide, FrontSide } from '../../../../src/constants.js';
import { Material } from '../../../../src/materials/Material.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'Mesh', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const mesh = new Mesh();
			assert.strictEqual(
				mesh instanceof Object3D, true,
				'Mesh extends from Object3D'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Mesh();
			assert.ok( object, 'Can instantiate a Mesh.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new Mesh();
			assert.ok(
				object.type === 'Mesh',
				'Mesh.type should be Mesh'
			);

		} );

		// PUBLIC
		QUnit.test( 'isMesh', ( assert ) => {

			const object = new Mesh();
			assert.ok(
				object.isMesh,
				'Mesh.isMesh should be true'
			);

		} );

		QUnit.test( 'copy/material', ( assert ) => {

			// Material arrays are cloned
			const mesh1 = new Mesh();
			mesh1.material = [ new Material() ];

			const copy1 = mesh1.clone();
			assert.notStrictEqual( mesh1.material, copy1.material );

			// Non arrays are not cloned
			const mesh2 = new Mesh();
			mesh1.material = new Material();
			const copy2 = mesh2.clone();
			assert.strictEqual( mesh2.material, copy2.material );

		} );

		QUnit.todo( 'raycast', ( assert ) => {

			const geometry = new PlaneGeometry();
			const material = new MeshBasicMaterial();

			const mesh = new Mesh( geometry, material );

			const raycaster = new Raycaster();
			raycaster.ray.origin.set( 0.25, 0.25, 1 );
			raycaster.ray.direction.set( 0, 0, - 1 );

			const intersections = [];

			mesh.raycast( raycaster, intersections );

			const intersection = intersections[ 0 ];

			assert.equal( intersection.object, mesh, 'intersection object' );
			assert.equal( intersection.distance, 1, 'intersection distance' );
			assert.equal( intersection.faceIndex, 1, 'intersection face index' );
			assert.deepEqual( intersection.face, { a: 0, b: 2, c: 1 }, 'intersection vertex indices' );
			assert.deepEqual( intersection.point, new Vector3( 0.25, 0.25, 0 ), 'intersection point' );
			assert.deepEqual( intersection.uv, new Vector2( 0.75, 0.75 ), 'intersection uv' );

		} );

		QUnit.test( 'raycast/range', ( assert ) => {

			const geometry = new BoxGeometry( 1, 1, 1 );
			const material = new MeshBasicMaterial( { side: DoubleSide } );
			const mesh = new Mesh( geometry, material );
			const raycaster = new Raycaster();
			const intersections = [];

			raycaster.ray.origin.set( 0, 0, 0 );
			raycaster.ray.direction.set( 1, 0, 0 );
			raycaster.near = 100;
			raycaster.far = 200;

			mesh.matrixWorld.identity();
			mesh.position.setX( 150 );
			mesh.updateMatrixWorld( true );
			intersections.length = 0;
			mesh.raycast( raycaster, intersections );
			assert.ok( intersections.length > 0, 'bounding sphere between near and far' );

			mesh.matrixWorld.identity();
			mesh.position.setX( raycaster.near );
			mesh.updateMatrixWorld( true );
			intersections.length = 0;
			mesh.raycast( raycaster, intersections );
			assert.ok( intersections.length > 0, 'bounding sphere across near' );

			mesh.matrixWorld.identity();
			mesh.position.setX( raycaster.far );
			mesh.updateMatrixWorld( true );
			intersections.length = 0;
			mesh.raycast( raycaster, intersections );
			assert.ok( intersections.length > 0, 'bounding sphere across far' );

			mesh.matrixWorld.identity();
			mesh.position.setX( 150 );
			mesh.scale.setY( 9999 );
			mesh.updateMatrixWorld( true );
			intersections.length = 0;
			mesh.raycast( raycaster, intersections );
			assert.ok( intersections.length > 0, 'bounding sphere across near and far' );

			mesh.matrixWorld.identity();
			mesh.position.setX( - 9999 );
			mesh.updateMatrixWorld( true );
			intersections.length = 0;
			mesh.raycast( raycaster, intersections );
			assert.ok( intersections.length === 0, 'bounding sphere behind near' );

			mesh.matrixWorld.identity();
			mesh.position.setX( 9999 );
			mesh.updateMatrixWorld( true );
			intersections.length = 0;
			mesh.raycast( raycaster, intersections );
			assert.ok( intersections.length === 0, 'bounding sphere beyond far' );

		} );

		QUnit.test( 'raycast/attributes', ( assert ) => {

			// A square of two triangles. The raycast reads plain Float32 positions and plain indices straight
			// from their arrays, every other attribute type has to return exactly the same intersections.

			const coordinates = [ - 1, - 1, 0, 1, - 1, 0, 1, 1, 0, - 1, 1, 0 ];
			const uvs = [ 0, 0, 1, 0, 1, 1, 0, 1 ];
			const indices = [ 0, 1, 2, 0, 2, 3 ];

			const positions = {

				'Float32': () => new Float32BufferAttribute( coordinates, 3 ),
				'Float32 normalized': () => new BufferAttribute( new Float32Array( coordinates ), 3, true ),
				'Float32 with four components': () => new Float32BufferAttribute( coordinates.flatMap( ( v, i ) => i % 3 === 2 ? [ v, 1 ] : [ v ] ), 4 ),
				'Float64': () => new BufferAttribute( new Float64Array( coordinates ), 3 ),
				'Int16 normalized': () => new Int16BufferAttribute( coordinates.map( v => v * 32767 ), 3, true ),
				'interleaved': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( coordinates.flatMap( ( v, i ) => i % 3 === 0 ? [ 9, v ] : [ v ] ) ), 4 ), 3, 1 )

			};

			const indexTypes = {

				'Uint32': () => new Uint32BufferAttribute( indices, 1 ),
				'Uint16': () => new Uint16BufferAttribute( indices, 1 ),
				'Uint8': () => new BufferAttribute( new Uint8Array( indices ), 1 ),
				'Int32': () => new BufferAttribute( new Int32Array( indices ), 1 ),
				'Float32': () => new BufferAttribute( new Float32Array( indices ), 1 ),
				'none': () => null

			};

			const raycaster = new Raycaster();
			const material = new MeshBasicMaterial( { side: DoubleSide } );

			// one ray per triangle: (0.5, - 0.25) is in triangle 0, ( - 0.5, 0.5) in triangle 1
			const rays = [[ 0.5, - 0.25 ], [ - 0.5, 0.5 ]];

			function cast( position, index, x, y ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', position );
				geometry.setAttribute( 'uv', new Float32BufferAttribute( uvs, 2 ) );
				geometry.setIndex( index );

				// without an index the square is expanded to six vertices
				const mesh = new Mesh( index === null ? geometry.toNonIndexed() : geometry, material );

				raycaster.ray.origin.set( x, y, 5 );
				raycaster.ray.direction.set( 0, 0, - 1 );

				const intersections = [];
				mesh.raycast( raycaster, intersections );

				return intersections.map( i => ( {

					distance: i.distance,
					point: i.point.toArray(),
					uv: i.uv.toArray(),
					face: { a: i.face.a, b: i.face.b, c: i.face.c, normal: i.face.normal.toArray(), materialIndex: i.face.materialIndex },
					faceIndex: i.faceIndex,
					barycoord: i.barycoord.toArray()

				} ) );

			}

			for ( const [ x, y ] of rays ) {

				const reference = cast( positions[ 'Float32' ](), indexTypes[ 'Uint32' ](), x, y );

				assert.strictEqual( reference.length, 1, `(${x}, ${y}): the ray hits one triangle` );
				assert.strictEqual( reference[ 0 ].distance, 5, `(${x}, ${y}): distance` );
				assert.deepEqual( reference[ 0 ].point, [ x, y, 0 ], `(${x}, ${y}): point` );

				for ( const positionName in positions ) {

					for ( const indexName in indexTypes ) {

						if ( indexName === 'none' && positionName === 'Int16 normalized' ) continue; // toNonIndexed() copies the array type, normalized attributes are covered by the indexed cases

						const result = cast( positions[ positionName ](), indexTypes[ indexName ](), x, y );
						const expected = indexName === 'none' ? cast( positions[ 'Float32' ](), null, x, y ) : reference;

						assert.deepEqual( result, expected, `(${x}, ${y}): ${positionName} positions, ${indexName} index` );

					}

				}

			}

			const first = cast( positions[ 'Float32' ](), indexTypes[ 'Uint32' ](), 0.5, - 0.25 )[ 0 ];
			const second = cast( positions[ 'Float32' ](), indexTypes[ 'Uint32' ](), - 0.5, 0.5 )[ 0 ];

			assert.strictEqual( first.faceIndex, 0, 'faceIndex of the first triangle' );
			assert.deepEqual( [ first.face.a, first.face.b, first.face.c ], [ 0, 1, 2 ], 'face of the first triangle' );
			assert.strictEqual( second.faceIndex, 1, 'faceIndex of the second triangle' );
			assert.deepEqual( [ second.face.a, second.face.b, second.face.c ], [ 0, 2, 3 ], 'face of the second triangle' );
			assert.ok( Math.abs( first.uv[ 0 ] - 0.75 ) < 1e-12 && Math.abs( first.uv[ 1 ] - 0.375 ) < 1e-12, 'uv of the first triangle' );

		} );

		QUnit.test( 'raycast/groups and draw range', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( [ - 1, - 1, 0, 1, - 1, 0, 1, 1, 0, - 1, 1, 0 ], 3 ) );
			geometry.setIndex( [ 0, 1, 2, 0, 2, 3 ] );
			geometry.addGroup( 0, 3, 0 );
			geometry.addGroup( 3, 3, 1 );

			const front = new MeshBasicMaterial( { side: FrontSide } );
			const back = new MeshBasicMaterial( { side: BackSide } );
			const mesh = new Mesh( geometry, [ front, back ] );

			const raycaster = new Raycaster();
			raycaster.ray.direction.set( 0, 0, - 1 );

			const cast = ( x, y ) => {

				raycaster.ray.origin.set( x, y, 5 );

				const intersections = [];
				mesh.raycast( raycaster, intersections );
				return intersections;

			};

			// both triangles face the camera: the front side material of the first group is hit, the back side material of the second group is not
			assert.strictEqual( cast( 0.5, - 0.25 ).length, 1, 'triangle of the front side group is hit' );
			assert.strictEqual( cast( 0.5, - 0.25 )[ 0 ].face.materialIndex, 0, 'materialIndex of the first group' );
			assert.strictEqual( cast( - 0.5, 0.5 ).length, 0, 'triangle of the back side group is not hit from the front' );

			mesh.material = [ back, front ];
			assert.strictEqual( cast( 0.5, - 0.25 ).length, 0, 'swapped materials: the first group is culled' );
			assert.strictEqual( cast( - 0.5, 0.5 ).length, 1, 'swapped materials: the second group is hit' );
			assert.strictEqual( cast( - 0.5, 0.5 )[ 0 ].face.materialIndex, 1, 'materialIndex of the second group' );

			// a draw range removes the triangles outside of it
			mesh.material = new MeshBasicMaterial( { side: DoubleSide } );
			geometry.groups.length = 0;
			geometry.setDrawRange( 3, 3 );

			assert.strictEqual( cast( 0.5, - 0.25 ).length, 0, 'first triangle is outside of the draw range' );
			assert.strictEqual( cast( - 0.5, 0.5 ).length, 1, 'second triangle is inside of the draw range' );
			assert.strictEqual( cast( - 0.5, 0.5 )[ 0 ].faceIndex, 1, 'faceIndex inside of the draw range' );

		} );

		QUnit.test( 'raycast/morph targets', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( [ - 1, - 1, 0, 1, - 1, 0, 1, 1, 0, - 1, 1, 0 ], 3 ) );
			geometry.setIndex( [ 0, 1, 2, 0, 2, 3 ] );

			// the morph target lifts the square by two units
			geometry.morphAttributes.position = [ new Float32BufferAttribute( [ 0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0, 2 ], 3 ) ];
			geometry.morphTargetsRelative = true;

			const mesh = new Mesh( geometry, new MeshBasicMaterial( { side: DoubleSide } ) );

			const raycaster = new Raycaster();
			raycaster.ray.origin.set( 0.5, - 0.25, 5 );
			raycaster.ray.direction.set( 0, 0, - 1 );

			const distance = ( influence ) => {

				mesh.morphTargetInfluences[ 0 ] = influence;

				const intersections = [];
				mesh.raycast( raycaster, intersections );

				return intersections.length === 1 ? intersections[ 0 ].distance : - 1;

			};

			assert.strictEqual( distance( 0 ), 5, 'no influence' );
			assert.strictEqual( distance( 0.5 ), 4, 'half of the target' );
			assert.strictEqual( distance( 1 ), 3, 'the whole target' );
			assert.strictEqual( distance( 0 ), 5, 'no influence again' );

			// absolute morph targets
			geometry.morphTargetsRelative = false;
			geometry.morphAttributes.position = [ new Float32BufferAttribute( [ - 1, - 1, 2, 1, - 1, 2, 1, 1, 2, - 1, 1, 2 ], 3 ) ];

			assert.strictEqual( distance( 0.5 ), 4, 'absolute target, half influence' );
			assert.strictEqual( distance( 1 ), 3, 'absolute target, full influence' );

		} );

	} );

} );
