import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { BufferAttribute, Float32BufferAttribute, Uint16BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { Vector4 } from '../../../../src/math/Vector4.js';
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

		QUnit.test( 'normalizeSkinWeights', ( assert ) => {

			// the loop of the method before it read the floats of a Float32Array directly: through the accessors of the attribute
			function reference( skinWeight ) {

				const vector = new Vector4();

				for ( let i = 0, l = skinWeight.count; i < l; i ++ ) {

					vector.fromBufferAttribute( skinWeight, i );

					const scale = 1.0 / vector.manhattanLength();

					if ( scale !== Infinity ) {

						vector.multiplyScalar( scale );

					} else {

						vector.set( 1, 0, 0, 0 );

					}

					skinWeight.setXYZW( i, vector.x, vector.y, vector.z, vector.w );

				}

			}

			function normalize( skinWeight ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'skinWeight', skinWeight );

				new SkinnedMesh( geometry ).normalizeSkinWeights();

			}

			function arrayOf( attribute ) {

				return attribute.isInterleavedBufferAttribute === true ? attribute.data.array : attribute.array;

			}

			// the same values, NaN and the sign of zero included
			function check( name, create ) {

				const expected = create();
				const actual = create();

				reference( expected );
				normalize( actual );

				const a = arrayOf( actual );
				const b = arrayOf( expected );

				let difference = - 1;

				for ( let i = 0; i < a.length; i ++ ) {

					if ( Object.is( a[ i ], b[ i ] ) === false ) {

						difference = i;
						break;

					}

				}

				assert.strictEqual( difference, - 1, name );

				return actual;

			}

			let seed = 1;

			function random() {

				seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;

				return seed / 4294967296;

			}

			const special = [
				0, 0, 0, 0, // without weights
				- 0, - 0, - 0, - 0,
				0.5, 0.5, 0, 0, // normalized already
				2, 2, 2, 2,
				- 1, 2, - 3, 4, // the weights are added up by their absolute values
				NaN, 1, 1, 1,
				Infinity, 1, 0, 0,
				1e-45, 0, 0, 0, // the smallest float
				3e38, 3e38, 3e38, 3e38, // the sum is out of the range of a float
				- 0.5, 0.25, 0.75, 1, // one negative weight in each of the components
				0.5, - 0.25, 0.75, 1,
				0.5, 0.25, - 0.75, 1,
				0.5, 0.25, 0.75, - 1,
				- 0.5, - 0.25, - 0.75, - 1,
				// a weight times the reciprocal of the sum is not the same float as the weight divided by the sum for these vertices
				0.5655116438865662, 0.05567974969744682, 0.6462596654891968, 0.21034635603427887,
				0.5480706095695496, 0.00044386996887624264, 0.7773326635360718, 0.23840416967868805,
				0.02457861416041851, 0.3456127941608429, 0.06434810906648636, 0.5459474921226501,
				0.29664427042007446, 0.008495715446770191, 0.5627339482307434, 0.46528759598731995,
				0.8581766486167908, 0.018757546320557594, 0.2501501441001892, 0.9116485118865967
			];

			const weights = new Float32Array( special.length + 4000 );
			weights.set( special );
			for ( let i = special.length; i < weights.length; i ++ ) weights[ i ] = random() < 0.25 ? 0 : random();

			const normalized = check( 'Float32Array', () => new Float32BufferAttribute( weights, 4 ) ).array;

			assert.deepEqual( Array.from( normalized.subarray( 0, 8 ) ), [ 1, 0, 0, 0, 1, 0, 0, 0 ], 'no weights: the first bone' );
			assert.deepEqual( Array.from( normalized.subarray( 8, 16 ) ), [ 0.5, 0.5, 0, 0, 0.25, 0.25, 0.25, 0.25 ], 'weights that are normalized or scaled' );
			assert.deepEqual( Array.from( normalized.subarray( 16, 20 ) ).map( ( value ) => Number( value.toFixed( 6 ) ) ), [ - 0.1, 0.2, - 0.3, 0.4 ], 'negative weights' );
			assert.deepEqual( Array.from( normalized.subarray( 20, 28 ) ).map( String ), [ 'NaN', 'NaN', 'NaN', 'NaN', 'NaN', '0', '0', '0' ], 'NaN and Infinity' );
			assert.deepEqual( Array.from( normalized.subarray( 36, 56 ) ).map( ( value ) => Number( value.toFixed( 6 ) ) ), [ - 0.2, 0.1, 0.3, 0.4, 0.2, - 0.1, 0.3, 0.4, 0.2, 0.1, - 0.3, 0.4, 0.2, 0.1, 0.3, - 0.4, - 0.2, - 0.1, - 0.3, - 0.4 ], 'a negative weight in each component' );

			for ( let i = special.length; i < weights.length; i += 4 ) {

				const sum = Math.abs( normalized[ i ] ) + Math.abs( normalized[ i + 1 ] ) + Math.abs( normalized[ i + 2 ] ) + Math.abs( normalized[ i + 3 ] );

				if ( Math.abs( sum - 1 ) > 1e-6 && sum !== 0 ) assert.ok( false, 'the weights of a vertex add up to 1 (' + sum + ')' );

			}

			check( 'no vertices', () => new Float32BufferAttribute( new Float32Array( 0 ), 4 ) );
			check( 'one vertex', () => new Float32BufferAttribute( weights.slice( 24, 28 ), 4 ) );
			check( 'an array that is not a multiple of 4', () => new BufferAttribute( weights.slice( 0, 38 ), 4 ) );

			// the count of an attribute can differ from the length of its array: the vertices behind the count stay as they are
			check( 'count smaller than the array', () => {

				const attribute = new BufferAttribute( weights.slice( 0, 400 ), 4 );
				attribute.count = 60;

				return attribute;

			} );

			check( 'count larger than the array', () => {

				const attribute = new BufferAttribute( weights.slice( 0, 400 ), 4 );
				attribute.count = 103;

				return attribute;

			} );

			check( 'a view of a larger buffer', () => {

				const buffer = new ArrayBuffer( 12 + weights.byteLength + 8 );
				new Float32Array( buffer, 12, weights.length ).set( weights );

				return new BufferAttribute( new Float32Array( buffer, 12, weights.length ), 4 );

			} );

			// everything else is read through the accessors of the attribute
			check( 'Float32Array with 3 components', () => new BufferAttribute( weights.slice( 0, 3000 ), 3 ) );
			check( 'Float32Array with 2 components', () => new BufferAttribute( weights.slice( 0, 2000 ), 2 ) );
			check( 'Float32Array that is normalized', () => new BufferAttribute( weights.slice(), 4, true ) );
			check( 'interleaved Float32Array', () => new InterleavedBufferAttribute( new InterleavedBuffer( weights.slice( 0, 3200 ), 8 ), 4, 4 ) );

			const bytes = new Uint8Array( 4000 );
			for ( let i = 0; i < bytes.length; i ++ ) bytes[ i ] = random() < 0.25 ? 0 : Math.floor( random() * 256 );

			check( 'Uint8Array that is normalized', () => new BufferAttribute( bytes.slice(), 4, true ) );
			check( 'Uint8Array', () => new BufferAttribute( bytes.slice(), 4 ) );
			check( 'Uint16Array that is normalized', () => new BufferAttribute( new Uint16Array( bytes.buffer.slice( 0 ) ), 4, true ) );

		} );

	} );

} );
