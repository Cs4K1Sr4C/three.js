import { BufferGeometryLoader } from '../../../../src/loaders/BufferGeometryLoader.js';

import { BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { DynamicDrawUsage } from '../../../../src/constants.js';
import { Loader } from '../../../../src/loaders/Loader.js';

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'BufferGeometryLoader', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new BufferGeometryLoader();
			assert.strictEqual(
				object instanceof Loader, true,
				'BufferGeometryLoader extends from Loader'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new BufferGeometryLoader();
			assert.ok( object, 'Can instantiate a BufferGeometryLoader.' );

		} );

		// OTHERS
		QUnit.test( 'parser - attributes - circlable', ( assert ) => {

			const loader = new BufferGeometryLoader();
			const geometry = new BufferGeometry();
			const attr = new BufferAttribute( new Float32Array( [ 7, 8, 9, 10, 11, 12 ] ), 2, true );
			attr.name = 'attribute';
			attr.setUsage( DynamicDrawUsage );

			geometry.setAttribute( 'attr', attr );

			const geometry2 = loader.parse( geometry.toJSON() );

			assert.ok( geometry2.getAttribute( 'attr' ),
				'Serialized attribute can be deserialized under the same attribute key.' );

			assert.deepEqual(
				geometry.getAttribute( 'attr' ),
				geometry2.getAttribute( 'attr' ),
				'Serialized attribute can be deserialized correctly.'
			);

		} );

		QUnit.test( 'parser - interleaved attributes - views into a shared array buffer', ( assert ) => {

			// e.g. GLTFLoader creates interleaved buffers as views at different offsets into one array buffer

			const buffer = new Float32Array( [ 1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0, 10, 11, 12, 0 ] ).buffer;
			const position = new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( buffer, 0, 8 ), 4 ), 3, 0 );
			const normal = new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( buffer, 32, 8 ), 4 ), 3, 0 );

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', position );
			geometry.setAttribute( 'normal', normal );

			const geometry2 = new BufferGeometryLoader().parse( geometry.toJSON() );

			assert.deepEqual( Array.from( geometry2.getAttribute( 'position' ).data.array ), [ 1, 2, 3, 0, 4, 5, 6, 0 ], 'first view was deserialized' );
			assert.deepEqual( Array.from( geometry2.getAttribute( 'normal' ).data.array ), [ 7, 8, 9, 0, 10, 11, 12, 0 ], 'second view was deserialized' );
			assert.strictEqual( geometry2.getAttribute( 'normal' ).count, 2, 'count is preserved' );

		} );

		QUnit.test( 'parser - the index and the attributes of every kind of array', ( assert ) => {

			const geometry = new BufferGeometry();

			geometry.setIndex( new BufferAttribute( Uint32Array.of( 0, 1, 70000, 4294967295 ), 1 ) );
			geometry.setAttribute( 'position', new BufferAttribute( Float32Array.of( 1.5, - 2, 0.1, 3e38, 1e-45, 0 ), 3 ) );
			geometry.setAttribute( 'normal', new BufferAttribute( Int8Array.of( - 128, - 1, 0, 127 ), 2, true ) );
			geometry.setAttribute( 'uv', new BufferAttribute( Uint16Array.of( 0, 1, 32768, 65535 ), 2, true ) );
			geometry.setAttribute( 'color', new BufferAttribute( Uint8Array.of( 0, 1, 128, 255 ), 4 ) );
			geometry.setAttribute( 'weight', new BufferAttribute( Float64Array.of( 0.1, 1e308, - 5e-324, 4 ), 4 ) );

			// through the text of the JSON like a file
			const parsed = new BufferGeometryLoader().parse( JSON.parse( JSON.stringify( geometry.toJSON() ) ) );

			assert.strictEqual( parsed.index.array.constructor, Uint32Array, 'the index has the type that was written' );
			assert.deepEqual( Array.from( parsed.index.array ), Array.from( geometry.index.array ), 'the index has the values that were written' );

			for ( const name in geometry.attributes ) {

				const expected = geometry.attributes[ name ];
				const attribute = parsed.attributes[ name ];

				assert.strictEqual( attribute.array.constructor, expected.array.constructor, name + ' has the type that was written' );
				assert.ok( attribute.itemSize === expected.itemSize && attribute.normalized === expected.normalized, name + ' has the item size and normalized that were written' );
				assert.deepEqual( Array.from( attribute.array ), Array.from( expected.array ), name + ' has the values that were written' );

			}

		} );

	} );

} );
