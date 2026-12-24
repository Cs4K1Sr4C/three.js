import { BufferGeometry } from '../../../src/core/BufferGeometry.js';
import { BufferAttribute } from '../../../src/core/BufferAttribute.js';
import { InterleavedBuffer } from '../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../src/core/InterleavedBufferAttribute.js';
import { BoxGeometry } from '../../../src/geometries/BoxGeometry.js';
import { CylinderGeometry } from '../../../src/geometries/CylinderGeometry.js';
import { PlaneGeometry } from '../../../src/geometries/PlaneGeometry.js';
import { SphereGeometry } from '../../../src/geometries/SphereGeometry.js';
import { TorusKnotGeometry } from '../../../src/geometries/TorusKnotGeometry.js';

/**
 * Meshes for the tests of the classes that look for the edges of a geometry ( EdgesGeometry and WireframeGeometry ):
 * a few shapes, and random meshes with the faults that such a class has to live with: triangles that are repeated, flipped
 * or degenerate, edges that three triangles share, positions that are the same, NaN, -0 and Infinity, an index buffer
 * that does not end with a whole triangle, groups, and attributes that are interleaved or normalized.
 */

function createRandom( seed ) {

	let state = seed;

	return function () {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;

		return state / 4294967296;

	};

}

function createShapes() {

	return [
		[ 'box', new BoxGeometry( 1, 1, 1, 3, 3, 3 ) ],
		[ 'box, not indexed', new BoxGeometry( 1, 1, 1, 2, 2, 2 ).toNonIndexed() ],
		[ 'sphere', new SphereGeometry( 1, 16, 12 ) ],
		[ 'sphere, not indexed', new SphereGeometry( 1, 16, 12 ).toNonIndexed() ],
		[ 'plane', new PlaneGeometry( 1, 1, 8, 8 ) ],
		[ 'cylinder', new CylinderGeometry( 1, 2, 3, 12, 4 ) ],
		[ 'torus knot', new TorusKnotGeometry( 1, 0.3, 64, 12 ) ]
	].map( ( [ name, geometry ] ) => ( { name, geometry } ) );

}

function createRandomMeshes( count, seed = 1, maxVertices = 40, maxTriangles = 60 ) {

	const random = createRandom( seed );
	const integer = ( n ) => Math.floor( random() * n );
	const meshes = [];

	for ( let n = 0; n < count; n ++ ) {

		const kind = integer( 8 );
		const vertexCount = 3 + integer( maxVertices );
		const scale = [ 1, 1e-3, 1e-5, 1000, 1e6, 3e9, 1e20 ][ integer( 7 ) ];
		const onGrid = random() < 0.5;

		// positions: on a grid, so that many are the same, or anywhere; some are 0 on purpose

		const positions = new Float32Array( vertexCount * 3 );

		for ( let i = 0; i < positions.length; i ++ ) {

			positions[ i ] = ( onGrid ? integer( 4 ) - 1.5 : random() * 2 - 1 ) * scale * ( random() < 0.05 ? 0 : 1 );

		}

		// invalid positions or invalid indices, not both ( a position that is NaN and an index that points past the end are
		// two different faults, and which of them two vertices have is not a thing to check )

		const invalidIndices = random() < 0.1;

		if ( ! invalidIndices && random() < 0.15 ) {

			for ( let i = 0, l = 1 + integer( 4 ); i < l; i ++ ) positions[ integer( positions.length ) ] = NaN;

		}

		if ( random() < 0.05 ) positions[ integer( positions.length ) ] = - 0;
		if ( random() < 0.03 ) positions[ integer( positions.length ) ] = Infinity;

		const geometry = new BufferGeometry();
		geometry.setAttribute( 'position', new BufferAttribute( positions, 3 ) );

		if ( kind < 6 ) {

			const index = [];

			for ( let t = 0, l = 1 + integer( maxTriangles ); t < l; t ++ ) {

				const a = integer( vertexCount );
				let b = integer( vertexCount ), c = integer( vertexCount );

				if ( random() < 0.85 ) {

					while ( b === a ) b = integer( vertexCount );
					while ( c === a || c === b ) c = integer( vertexCount );

				}

				index.push( a, b, c );

				if ( random() < 0.2 ) index.push( a, c, b ); // the same triangle, flipped
				if ( random() < 0.1 ) index.push( a, b, c ); // the same triangle again
				if ( random() < 0.1 ) index.push( b, a, c ); // an edge that three triangles share
				if ( invalidIndices && random() < 0.1 ) index.push( vertexCount + integer( 5 ), a, b );

			}

			if ( kind === 5 ) index.length -= 1 + integer( 2 ); // not a whole triangle at the end

			geometry.setIndex( index );

			if ( random() < 0.4 ) {

				// groups that overlap, repeat, and reach past the end of the index

				for ( let k = 0, l = 1 + integer( 3 ); k < l; k ++ ) geometry.addGroup( integer( index.length ), integer( index.length + 10 ), 0 );

			}

		} else if ( kind === 6 ) {

			// not indexed, and the number of positions is not always a multiple of 3

			const used = 3 * ( vertexCount - ( vertexCount % 3 === 0 ? 0 : integer( 3 ) ) );

			geometry.setAttribute( 'position', new BufferAttribute( positions.subarray( 0, used ), 3 ) );

		}

		meshes.push( { name: `random mesh ${ n } ( kind ${ kind }, ${ vertexCount } vertices, scale ${ scale } )`, geometry } );

	}

	return meshes;

}

function createAttributeTypes() {

	const index = [ 0, 1, 2, 1, 3, 2, 0, 2, 4, 0, 4, 1 ];

	// interleaved: the position is at the start of every five values

	const interleaved = new BufferGeometry();
	const buffer = new InterleavedBuffer( new Float32Array( [ 0, 0, 0, 9, 9, 1, 0, 0, 9, 9, 0, 1, 0, 9, 9, 1, 1, 0, 9, 9, 0, 0, 1, 9, 9 ] ), 5 );
	interleaved.setAttribute( 'position', new InterleavedBufferAttribute( buffer, 3, 0 ) );
	interleaved.setIndex( index );

	// normalized integers

	const normalized = new BufferGeometry();
	normalized.setAttribute( 'position', new BufferAttribute( new Int16Array( [ 0, 0, 0, 32767, 0, 0, 0, 32767, 0, 32767, 32767, 0, 0, 0, 32767 ] ), 3, true ) );
	normalized.setIndex( index );

	// two values per position: the third is read from the next position, or is undefined

	const twoValues = new BufferGeometry();
	twoValues.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1, 5, 5, 5 ] ), 2 ) );
	twoValues.setIndex( [ 0, 1, 2, 1, 3, 2, 0, 2, 4 ] );

	// no positions at all

	const empty = new BufferGeometry();
	empty.setAttribute( 'position', new BufferAttribute( new Float32Array( 0 ), 3 ) );

	return [
		{ name: 'interleaved positions', geometry: interleaved },
		{ name: 'normalized positions', geometry: normalized },
		{ name: 'two values per position', geometry: twoValues },
		{ name: 'empty positions', geometry: empty }
	];

}

// the position of the first difference between two arrays ( NaN is the same as NaN, 0 is not the same as -0 ), or -1

function firstDifference( a, b ) {

	if ( a.length !== b.length ) return Math.min( a.length, b.length );

	for ( let i = 0; i < a.length; i ++ ) {

		if ( ! Object.is( a[ i ], b[ i ] ) && ! ( a[ i ] !== a[ i ] && b[ i ] !== b[ i ] ) ) return i;

	}

	return - 1;

}

export { createRandom, createRandomMeshes, createShapes, createAttributeTypes, firstDifference };
