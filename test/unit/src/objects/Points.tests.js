import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { BufferAttribute, Float32BufferAttribute, Int16BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { Material } from '../../../../src/materials/Material.js';
import { Points } from '../../../../src/objects/Points.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'Points', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const points = new Points();
			assert.strictEqual(
				points instanceof Object3D, true,
				'Points extends from Object3D'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Points();
			assert.ok( object, 'Can instantiate a Points.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new Points();
			assert.ok(
				object.type === 'Points',
				'Points.type should be Points'
			);

		} );

		// PUBLIC
		QUnit.test( 'isPoints', ( assert ) => {

			const object = new Points();
			assert.ok(
				object.isPoints,
				'Points.isPoints should be true'
			);

		} );

		QUnit.test( 'copy/material', ( assert ) => {

			// Material arrays are cloned
			const mesh1 = new Points();
			mesh1.material = [ new Material() ];

			const copy1 = mesh1.clone();
			assert.notStrictEqual( mesh1.material, copy1.material );

			// Non arrays are not cloned
			const mesh2 = new Points();
			mesh1.material = new Material();
			const copy2 = mesh2.clone();
			assert.strictEqual( mesh2.material, copy2.material );

		} );

		QUnit.test( 'copy/morphTargets', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( [ 0, 0, 0, 1, 1, 1 ], 3 ) );
			geometry.morphAttributes.position = [ new Float32BufferAttribute( [ 1, 0, 0, 0, 1, 0 ], 3 ) ];
			geometry.morphAttributes.position[ 0 ].name = 'target';

			const points = new Points( geometry );
			points.morphTargetInfluences[ 0 ] = 0.5;

			const copy = points.clone();
			assert.deepEqual( copy.morphTargetInfluences, [ 0.5 ], 'morphTargetInfluences are copied' );
			assert.notStrictEqual( copy.morphTargetInfluences, points.morphTargetInfluences, 'morphTargetInfluences are not shared' );
			assert.deepEqual( copy.morphTargetDictionary, { target: 0 }, 'morphTargetDictionary is copied' );
			assert.notStrictEqual( copy.morphTargetDictionary, points.morphTargetDictionary, 'morphTargetDictionary is not shared' );

		} );

		QUnit.test( 'raycast/attributes', ( assert ) => {

			// Plain Float32 positions and plain indices are read straight from their arrays while points are raycast,
			// every other attribute type has to return exactly the same intersections. Only the fourth point is near the ray.

			const coordinates = [ - 1, 1, - 1, - 1, - 1, 0, 1, 1, - 1, 1, - 1, 1 ];

			const positions = {

				'Float32': () => new Float32BufferAttribute( coordinates, 3 ),
				'Float32 normalized': () => new BufferAttribute( new Float32Array( coordinates ), 3, true ),
				'Float32 with four components': () => new Float32BufferAttribute( coordinates.flatMap( ( v, i ) => i % 3 === 2 ? [ v, 1 ] : [ v ] ), 4 ),
				'Float64': () => new BufferAttribute( new Float64Array( coordinates ), 3 ),
				'Int16 normalized': () => new Int16BufferAttribute( coordinates.map( v => v * 32767 ), 3, true ),
				'interleaved': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( coordinates.flatMap( ( v, i ) => i % 3 === 0 ? [ 9, v ] : [ v ] ) ), 4 ), 3, 1 )

			};

			const indexTypes = {

				'Uint32': () => new Uint32BufferAttribute( [ 3, 0, 3 ], 1 ),
				'Uint16': () => new Uint16BufferAttribute( [ 3, 0, 3 ], 1 ),
				'Uint8': () => new BufferAttribute( new Uint8Array( [ 3, 0, 3 ] ), 1 ),
				'Int32': () => new BufferAttribute( new Int32Array( [ 3, 0, 3 ] ), 1 )

			};

			const raycaster = new Raycaster();
			raycaster.params.Points.threshold = 0.5;
			raycaster.ray.origin.set( 0.75, - 0.75, 5 );
			raycaster.ray.direction.set( 0, 0, - 1 );

			function cast( position, index, drawRange ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', position );
				if ( index !== null ) geometry.setIndex( index );
				if ( drawRange !== undefined ) geometry.setDrawRange( drawRange[ 0 ], drawRange[ 1 ] );

				const intersections = [];
				new Points( geometry ).raycast( raycaster, intersections );

				return intersections.map( i => ( { distance: i.distance, distanceToRay: i.distanceToRay, point: i.point.toArray(), index: i.index } ) );

			}

			const reference = cast( positions[ 'Float32' ](), null );

			assert.strictEqual( reference.length, 1, 'the ray is near one point' );
			assert.strictEqual( reference[ 0 ].index, 3, 'index of the point' );
			assert.strictEqual( reference[ 0 ].distance, 4, 'distance' );
			assert.deepEqual( reference[ 0 ].point, [ 0.75, - 0.75, 1 ], 'point on the ray' );
			assert.ok( Math.abs( reference[ 0 ].distanceToRay - Math.sqrt( 0.125 ) ) < 1e-12, 'distanceToRay' );

			for ( const positionName in positions ) {

				assert.deepEqual( cast( positions[ positionName ](), null ), reference, `${positionName} positions` );
				assert.deepEqual( cast( positions[ positionName ](), null, [ 2, 2 ] ), reference, `${positionName} positions, draw range around the point` );
				assert.deepEqual( cast( positions[ positionName ](), null, [ 0, 3 ] ), [], `${positionName} positions, draw range before the point` );

				for ( const indexName in indexTypes ) {

					const result = cast( positions[ positionName ](), indexTypes[ indexName ]() );

					// the index lists the point twice
					assert.deepEqual( result, [ reference[ 0 ], reference[ 0 ] ], `${positionName} positions, ${indexName} index` );
					assert.deepEqual( cast( positions[ positionName ](), indexTypes[ indexName ](), [ 1, 2 ] ), [ reference[ 0 ] ], `${positionName} positions, ${indexName} index, draw range` );

				}

			}

		} );

	} );

} );
