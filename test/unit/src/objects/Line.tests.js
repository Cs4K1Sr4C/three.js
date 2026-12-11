import { Line } from '../../../../src/objects/Line.js';
import { LineLoop } from '../../../../src/objects/LineLoop.js';
import { LineSegments } from '../../../../src/objects/LineSegments.js';

import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { BufferAttribute, Float32BufferAttribute, Int16BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { Material } from '../../../../src/materials/Material.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'Line', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const line = new Line();
			assert.strictEqual(
				line instanceof Object3D, true,
				'Line extends from Object3D'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new Line();
			assert.ok( object, 'Can instantiate a Line.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new Line();
			assert.ok(
				object.type === 'Line',
				'Line.type should be Line'
			);

		} );

		// PUBLIC
		QUnit.test( 'isLine', ( assert ) => {

			const object = new Line();
			assert.ok(
				object.isLine,
				'Line.isLine should be true'
			);

		} );

		QUnit.test( 'copy/material', ( assert ) => {

			// Material arrays are cloned
			const mesh1 = new Line();
			mesh1.material = [ new Material() ];

			const copy1 = mesh1.clone();
			assert.notStrictEqual( mesh1.material, copy1.material );

			// Non arrays are not cloned
			const mesh2 = new Line();
			mesh1.material = new Material();
			const copy2 = mesh2.clone();
			assert.strictEqual( mesh2.material, copy2.material );

		} );

		QUnit.test( 'copy/morphTargets', ( assert ) => {

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( [ 0, 0, 0, 1, 1, 1 ], 3 ) );
			geometry.morphAttributes.position = [ new Float32BufferAttribute( [ 1, 0, 0, 0, 1, 0 ], 3 ) ];
			geometry.morphAttributes.position[ 0 ].name = 'target';

			const line = new Line( geometry );
			line.morphTargetInfluences[ 0 ] = 0.5;

			const copy = line.clone();
			assert.deepEqual( copy.morphTargetInfluences, [ 0.5 ], 'morphTargetInfluences are copied' );
			assert.notStrictEqual( copy.morphTargetInfluences, line.morphTargetInfluences, 'morphTargetInfluences are not shared' );
			assert.deepEqual( copy.morphTargetDictionary, { target: 0 }, 'morphTargetDictionary is copied' );
			assert.notStrictEqual( copy.morphTargetDictionary, line.morphTargetDictionary, 'morphTargetDictionary is not shared' );

		} );

		QUnit.test( 'raycast/attributes', ( assert ) => {

			// Plain Float32 positions and plain indices are read straight from their arrays while a line is raycast,
			// every other attribute type has to return exactly the same intersections.

			const coordinates = [ - 1, 0, 0, 1, 0, 0, 1, 1, 0 ];

			const positions = {

				'Float32': () => new Float32BufferAttribute( coordinates, 3 ),
				'Float32 normalized': () => new BufferAttribute( new Float32Array( coordinates ), 3, true ),
				'Float32 with four components': () => new Float32BufferAttribute( coordinates.flatMap( ( v, i ) => i % 3 === 2 ? [ v, 1 ] : [ v ] ), 4 ),
				'Float64': () => new BufferAttribute( new Float64Array( coordinates ), 3 ),
				'Int16 normalized': () => new Int16BufferAttribute( coordinates.map( v => v * 32767 ), 3, true ),
				'interleaved': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( coordinates.flatMap( ( v, i ) => i % 3 === 0 ? [ 9, v ] : [ v ] ) ), 4 ), 3, 1 )

			};

			const indexTypes = {

				'Uint32': () => new Uint32BufferAttribute( [ 0, 1, 2 ], 1 ),
				'Uint16': () => new Uint16BufferAttribute( [ 0, 1, 2 ], 1 ),
				'Uint8': () => new BufferAttribute( new Uint8Array( [ 0, 1, 2 ] ), 1 ),
				'Int32': () => new BufferAttribute( new Int32Array( [ 0, 1, 2 ] ), 1 ),
				'none': () => null

			};

			const raycaster = new Raycaster();
			raycaster.params.Line.threshold = 0.5;
			raycaster.ray.direction.set( 0, 0, - 1 );

			function cast( Type, position, index, x, y, drawRange ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', position );
				if ( index !== null ) geometry.setIndex( index );
				if ( drawRange !== undefined ) geometry.setDrawRange( drawRange[ 0 ], drawRange[ 1 ] );

				raycaster.ray.origin.set( x, y, 5 );

				const intersections = [];
				new Type( geometry ).raycast( raycaster, intersections );

				return intersections.map( i => ( { distance: i.distance, point: i.point.toArray(), index: i.index } ) );

			}

			for ( const positionName in positions ) {

				for ( const indexName in indexTypes ) {

					const test = ( Type, x, y, drawRange ) => cast( Type, positions[ positionName ](), indexTypes[ indexName ](), x, y, drawRange );
					const name = `${positionName} positions, ${indexName} index`;

					// (0.25, 0.25) is near the first segment only, (0.9, 0.1) near both
					assert.deepEqual( test( Line, 0.25, 0.25 ), [ { distance: 5, point: [ 0.25, 0, 0 ], index: 0 } ], `Line, first segment: ${name}` );
					assert.deepEqual( test( Line, 0.9, 0.1 ).map( i => i.index ), [ 0, 1 ], `Line, both segments: ${name}` );
					assert.deepEqual( test( Line, 0.9, 0.1, [ 1, 2 ] ).map( i => i.index ), [ 1 ], `Line, draw range of the second segment: ${name}` );
					assert.deepEqual( test( Line, 0.9, 0.1, [ 0, 2 ] ).map( i => i.index ), [ 0 ], `Line, draw range of the first segment: ${name}` );

					// a line segment pairs the vertices, the third vertex has no partner
					assert.deepEqual( test( LineSegments, 0.9, 0.1 ).map( i => i.index ), [ 0 ], `LineSegments: ${name}` );

					// a line loop closes the strip from the last vertex to the first one
					assert.deepEqual( test( Line, 0.25, 0.75 ), [], `Line, the closing segment is missing: ${name}` );
					assert.deepEqual( test( LineLoop, 0.25, 0.75 ).map( i => i.index ), [ 2 ], `LineLoop, closing segment: ${name}` );

				}

			}

		} );

		QUnit.test( 'computeLineDistances/attributes', ( assert ) => {

			// Plain Float32 positions are read straight from their array while the distances are computed,
			// every other attribute type has to give exactly the same distances.

			const coordinates = [ 0, 0, 0, 1, 0, 0, 1, 1, - 1, - 1, 1, 1, 0, - 1, 1, 0, 0, 1 ];

			const positions = {

				'Float32': () => new Float32BufferAttribute( coordinates, 3 ),
				'Float32 normalized': () => new BufferAttribute( new Float32Array( coordinates ), 3, true ),
				'Float32 with four components': () => new Float32BufferAttribute( coordinates.flatMap( ( v, i ) => i % 3 === 2 ? [ v, 1 ] : [ v ] ), 4 ),
				'Float64': () => new BufferAttribute( new Float64Array( coordinates ), 3 ),
				'Int16 normalized': () => new Int16BufferAttribute( coordinates.map( v => v * 32767 ), 3, true ),
				'interleaved': () => new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( coordinates.flatMap( ( v, i ) => i % 3 === 0 ? [ 9, v ] : [ v ] ) ), 4 ), 3, 1 )

			};

			function distance( a, b ) {

				const x = coordinates[ a * 3 ] - coordinates[ b * 3 ];
				const y = coordinates[ a * 3 + 1 ] - coordinates[ b * 3 + 1 ];
				const z = coordinates[ a * 3 + 2 ] - coordinates[ b * 3 + 2 ];

				return Math.sqrt( x * x + y * y + z * z );

			}

			// a strip adds up the distance of every vertex to its predecessor
			const strip = [ 0 ];
			for ( let i = 1; i < 6; i ++ ) strip[ i ] = strip[ i - 1 ] + distance( i - 1, i );

			// the segments start where the previous segment ended
			const segments = [ 0, distance( 0, 1 ) ];
			for ( let i = 2; i < 6; i += 2 ) segments.push( segments[ i - 1 ], segments[ i - 1 ] + distance( i, i + 1 ) );

			const types = [

				[ 'Line', Line, strip ],
				[ 'LineLoop', LineLoop, strip ],
				[ 'LineSegments', LineSegments, segments ]

			];

			for ( const positionName in positions ) {

				for ( const [ typeName, Type, expected ] of types ) {

					const geometry = new BufferGeometry();
					geometry.setAttribute( 'position', positions[ positionName ]() );

					const line = new Type( geometry );
					assert.strictEqual( line.computeLineDistances(), line, `${typeName}: returns the line, ${positionName} positions` );

					const attribute = geometry.getAttribute( 'lineDistance' );
					assert.strictEqual( attribute.itemSize, 1, `${typeName}: one distance per vertex, ${positionName} positions` );
					assert.deepEqual( Array.from( attribute.array ), Array.from( new Float32Array( expected ) ), `${typeName}: distances, ${positionName} positions` );

				}

			}

			assert.strictEqual( new Float32Array( strip )[ 1 ], 1, 'the first segment is one unit long' );
			assert.strictEqual( new Float32Array( segments )[ 2 ], 1, 'the second segment starts where the first one ended' );

		} );

		QUnit.test( 'computeLineDistances/few vertices', ( assert ) => {

			function distances( Type, coordinates ) {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new Float32BufferAttribute( coordinates, 3 ) );

				new Type( geometry ).computeLineDistances();

				return Array.from( geometry.getAttribute( 'lineDistance' ).array );

			}

			assert.deepEqual( distances( Line, [] ), [ 0 ], 'Line without vertices' );
			assert.deepEqual( distances( Line, [ 1, 2, 3 ] ), [ 0 ], 'Line with one vertex' );
			assert.deepEqual( distances( Line, [ 0, 0, 0, 3, 4, 0 ] ), [ 0, 5 ], 'Line with two vertices' );

			assert.deepEqual( distances( LineSegments, [] ), [], 'LineSegments without vertices' );
			assert.deepEqual( distances( LineSegments, [ 0, 0, 0, 3, 4, 0 ] ), [ 0, 5 ], 'LineSegments with one segment' );
			assert.deepEqual( distances( LineSegments, [ 0, 0, 0, 3, 4, 0, 9, 9, 9, 9, 9, 21 ] ), [ 0, 5, 5, 17 ], 'LineSegments with two segments' );

		} );

	} );

} );
