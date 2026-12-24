import { BufferAttribute, Color, ColorManagement, Float32BufferAttribute, SRGBColorSpace, Uint16BufferAttribute, Uint32BufferAttribute } from 'three';
import { VOXLoader, buildMesh } from '../../../../examples/jsm/loaders/VOXLoader.js';

// An opaque color for each of the entries 1 to 256 of the palette ( the first entry is not used ), as the number of a file: a, b, g, r
const palette = [ 0 ];

for ( let i = 1; i <= 256; i ++ ) palette.push( ( 0xff000000 | ( ( i * 37 & 255 ) << 16 ) | ( ( i * 91 & 255 ) << 8 ) | ( i * 53 & 255 ) ) >>> 0 );

// The color of a palette entry as a mesh has it: linear, as float numbers
function linearColor( hex ) {

	const color = new Color().setRGB( ( hex >> 0 & 0xff ) / 255, ( hex >> 8 & 0xff ) / 255, ( hex >> 16 & 0xff ) / 255, SRGBColorSpace );

	return [ Math.fround( color.r ), Math.fround( color.g ), Math.fround( color.b ) ].join();

}

// A chunk of a VOX file: the size, and the voxels as the numbers x, y, z and the index of the color, one voxel after the other
function createChunk( size, voxels, chunkPalette = palette ) {

	return { size: { x: size[ 0 ], y: size[ 1 ], z: size[ 2 ] }, data: new Uint8Array( voxels ), palette: chunkPalette };

}

// The parts of a VOX file
function u32( value ) {

	return [ value & 255, value >> 8 & 255, value >> 16 & 255, value >>> 24 ];

}

function text( string ) {

	return Array.from( string, ( character ) => character.charCodeAt( 0 ) );

}

function dict( entries ) {

	return [ ...u32( entries.length ), ...entries.flatMap( ( [ key, value ] ) => [ ...u32( key.length ), ...text( key ), ...u32( value.length ), ...text( value ) ] ) ];

}

function chunk( id, content ) {

	return [ ...text( id ), ...u32( content.length ), ...u32( 0 ), ...content ];

}

function createVox( models, { colors = null, nodes = [] } = {} ) {

	const chunks = [];

	for ( const { size, voxels } of models ) {

		chunks.push( ...chunk( 'SIZE', [ ...u32( size[ 0 ] ), ...u32( size[ 1 ] ), ...u32( size[ 2 ] ) ] ) );
		chunks.push( ...chunk( 'XYZI', [ ...u32( voxels.length / 4 ), ...voxels ] ) );

	}

	if ( colors !== null ) chunks.push( ...chunk( 'RGBA', colors.slice( 1, 257 ).flatMap( u32 ) ) );

	chunks.push( ...nodes );

	return new Uint8Array( [ ...text( 'VOX ' ), ...u32( 150 ), ...text( 'MAIN' ), ...u32( 0 ), ...u32( chunks.length ), ...chunks ] ).buffer;

}

// The faces that voxels show: those between a voxel and an empty place or the edge of the volume. A face is described by its
// center ( doubled, so that it is a whole number, in the coordinates of Three.js ) and its normal, and has the index of the color
// of its voxel.
const directions = [[ 1, 0, 0 ], [ - 1, 0, 0 ], [ 0, 1, 0 ], [ 0, - 1, 0 ], [ 0, 0, 1 ], [ 0, 0, - 1 ]];

function exposedFaces( size, voxels ) {

	const [ sx, sy, sz ] = size;
	const volume = new Uint8Array( sx * sy * sz );

	for ( let i = 0; i < voxels.length; i += 4 ) volume[ voxels[ i ] + voxels[ i + 1 ] * sx + voxels[ i + 2 ] * sx * sy ] = voxels[ i + 3 ];

	const faces = new Map();

	for ( let z = 0; z < sz; z ++ ) {

		for ( let y = 0; y < sy; y ++ ) {

			for ( let x = 0; x < sx; x ++ ) {

				const c = volume[ x + y * sx + z * sx * sy ];

				if ( c === 0 ) continue;

				for ( const [ dx, dy, dz ] of directions ) {

					const nx = x + dx, ny = y + dy, nz = z + dz;
					const outside = nx < 0 || ny < 0 || nz < 0 || nx >= sx || ny >= sy || nz >= sz;

					if ( ! outside && volume[ nx + ny * sx + nz * sx * sy ] !== 0 ) continue;

					// VOX: X right, Y forward, Z up -> Three.js: X right, Y up, Z back
					faces.set( [ 2 * x + 1 + dx - sx, 2 * z + 1 + dz - sz, - 2 * y - 1 - dy + sy, dx, dz, - dy ].join(), c );

				}

			}

		}

	}

	return faces;

}

// The same for a mesh: each quad gives the faces that it covers, with the color of its first vertex. The problems that are found on
// the way are listed: a quad that is not flat, a face that two quads cover, vertices with other normals or colors than the first.
function meshFaces( geometry, problems ) {

	const position = geometry.getAttribute( 'position' ).array;
	const normal = geometry.getAttribute( 'normal' ).array;
	const colorAttribute = geometry.getAttribute( 'color' );
	const color = colorAttribute ? colorAttribute.array : null;

	const faces = new Map();

	for ( let q = 0; q < position.length / 12; q ++ ) {

		const o = q * 12;
		const min = [ Infinity, Infinity, Infinity ];
		const max = [ - Infinity, - Infinity, - Infinity ];

		for ( let k = 0; k < 4; k ++ ) {

			for ( let a = 0; a < 3; a ++ ) {

				min[ a ] = Math.min( min[ a ], position[ o + k * 3 + a ] );
				max[ a ] = Math.max( max[ a ], position[ o + k * 3 + a ] );

				if ( normal[ o + k * 3 + a ] !== normal[ o + a ] ) problems.push( 'quad ' + q + ': the normals differ' );
				if ( color !== null && color[ o + k * 3 + a ] !== color[ o + a ] ) problems.push( 'quad ' + q + ': the colors differ' );

			}

		}

		const flat = [ 0, 1, 2 ].filter( ( a ) => min[ a ] === max[ a ] );

		if ( flat.length !== 1 ) {

			problems.push( 'quad ' + q + ' is not flat' );
			continue;

		}

		const axis = flat[ 0 ];
		const [ a, b ] = [ 0, 1, 2 ].filter( ( x ) => x !== axis );
		const quadColor = color === null ? '' : Array.from( color.subarray( o, o + 3 ) ).join();

		for ( let i = 0; i < max[ a ] - min[ a ]; i ++ ) {

			for ( let j = 0; j < max[ b ] - min[ b ]; j ++ ) {

				const center = [ 0, 0, 0 ];
				center[ axis ] = 2 * min[ axis ];
				center[ a ] = 2 * min[ a ] + 2 * i + 1;
				center[ b ] = 2 * min[ b ] + 2 * j + 1;

				const key = [ ...center, normal[ o ], normal[ o + 1 ], normal[ o + 2 ] ].join();

				if ( faces.has( key ) ) problems.push( 'quad ' + q + ': the face ' + key + ' is covered twice' );

				faces.set( key, quadColor );

			}

		}

	}

	return faces;

}

// Checks a mesh against the voxels: it has all the faces that they show, and no others, the colors are those of the palette, the
// triangles turn their front to the normals, and the indices are those of 2 triangles for each quad.
function checkMesh( assert, mesh, size, voxels, chunkPalette, label ) {

	const geometry = mesh.geometry;
	const expected = exposedFaces( size, voxels );
	const problems = [];
	const faces = meshFaces( geometry, problems );

	let missing = 0;
	let wrongColor = 0;

	for ( const [ key, c ] of expected ) {

		if ( ! faces.has( key ) ) missing ++;
		else if ( geometry.getAttribute( 'color' ) && faces.get( key ) !== linearColor( chunkPalette[ c ] ) ) wrongColor ++;

	}

	assert.strictEqual( faces.size, expected.size, label + ': number of faces' );
	assert.strictEqual( missing, 0, label + ': faces that are missing' );
	assert.strictEqual( wrongColor, 0, label + ': faces with the wrong color' );
	assert.strictEqual( problems.length, 0, label + ': ' + problems.slice( 0, 3 ).join( '; ' ) );

	// the triangles
	const position = geometry.getAttribute( 'position' ).array;
	const normal = geometry.getAttribute( 'normal' ).array;
	const index = geometry.index.array;
	const quadCount = position.length / 12;

	let wrongTriangles = 0;
	let wrongIndices = 0;

	for ( let t = 0; t < index.length; t += 3 ) {

		const a = index[ t ] * 3, b = index[ t + 1 ] * 3, c = index[ t + 2 ] * 3;
		const abx = position[ b ] - position[ a ], aby = position[ b + 1 ] - position[ a + 1 ], abz = position[ b + 2 ] - position[ a + 2 ];
		const acx = position[ c ] - position[ a ], acy = position[ c + 1 ] - position[ a + 1 ], acz = position[ c + 2 ] - position[ a + 2 ];
		const cross = [ aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx ];

		if ( cross[ 0 ] * normal[ a ] + cross[ 1 ] * normal[ a + 1 ] + cross[ 2 ] * normal[ a + 2 ] <= 0 ) wrongTriangles ++;

	}

	for ( let q = 0; q < quadCount; q ++ ) {

		const v = q * 4;
		const pattern = [ v, v + 1, v + 2, v, v + 2, v + 3 ];

		for ( let k = 0; k < 6; k ++ ) if ( index[ q * 6 + k ] !== pattern[ k ] ) wrongIndices ++;

	}

	assert.strictEqual( index.length, quadCount * 6, label + ': number of indices' );
	assert.strictEqual( wrongTriangles, 0, label + ': triangles that face away from their normal' );
	assert.strictEqual( wrongIndices, 0, label + ': indices that are not those of 2 triangles for each quad' );

}

// Volumes that are made from a number: random voxels, a chessboard, the shell of a box, a ball, stripes, columns of random heights
function createVolume( seed, extent = 14 ) {

	let state = seed * 2654435761 >>> 0;

	function random() {

		state = ( state + 0x6D2B79F5 ) >>> 0;
		let t = state;
		t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
		t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );

		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	}

	const randomInt = ( n ) => Math.floor( random() * n );

	const size = [ 1 + randomInt( extent ), 1 + randomInt( extent ), 1 + randomInt( extent ) ];
	const kind = seed % 6;
	const colors = [ 1, 2, 3, 8, 255 ][ randomInt( 5 ) ];
	const density = [ 0.05, 0.3, 0.6, 0.95 ][ randomInt( 4 ) ];
	const voxels = [];

	for ( let z = 0; z < size[ 2 ]; z ++ ) {

		for ( let y = 0; y < size[ 1 ]; y ++ ) {

			for ( let x = 0; x < size[ 0 ]; x ++ ) {

				let solid;

				if ( kind === 0 ) solid = random() < density;
				else if ( kind === 1 ) solid = ( ( x + y + z ) & 1 ) === 0 && random() < density + 0.3;
				else if ( kind === 2 ) solid = x === 0 || y === 0 || z === 0 || x === size[ 0 ] - 1 || y === size[ 1 ] - 1 || z === size[ 2 ] - 1;
				else if ( kind === 3 ) solid = Math.hypot( x - size[ 0 ] / 2, y - size[ 1 ] / 2, z - size[ 2 ] / 2 ) < Math.min( ...size ) * ( 0.3 + density / 3 );
				else if ( kind === 4 ) solid = ( x >> 1 ) % 2 === ( z >> 1 ) % 2 && random() < density + 0.3;
				else solid = z < 1 + ( ( x * 7 + y * 13 + seed ) % size[ 2 ] );

				if ( solid ) voxels.push( x, y, z, 1 + randomInt( colors ) );

			}

		}

	}

	return { size, voxels };

}

// A hash of the numbers of a mesh, to compare it with the one that an earlier version of the loader made
function hashMesh( mesh ) {

	const geometry = mesh.geometry;
	const color = geometry.getAttribute( 'color' );
	let hash = 2166136261;

	for ( const array of [ geometry.getAttribute( 'position' ).array, geometry.getAttribute( 'normal' ).array, color ? color.array : new Float32Array( 0 ), geometry.index.array ] ) {

		const bytes = new Uint8Array( array.buffer, array.byteOffset, array.byteLength );

		for ( let i = 0; i < bytes.length; i ++ ) hash = Math.imul( hash ^ bytes[ i ], 16777619 ) >>> 0;

		hash = Math.imul( hash ^ array.length, 16777619 ) >>> 0;

	}

	return hash;

}

// Voxels that are 2 places apart, so that no face is shared and each of them gives 6 quads, and a row of voxels of different colors
// that touch each other and are away from those: 2 voxels give 10 quads, and 3 voxels give 14.
function createSeparateVoxels( count, row ) {

	const cells = Math.ceil( Math.cbrt( count ) );
	const voxels = [];

	for ( let i = 0; i < count; i ++ ) voxels.push( 2 * ( i % cells ), 2 * ( Math.floor( i / cells ) % cells ), 2 * Math.floor( i / ( cells * cells ) ), 1 );

	for ( let i = 0; i < row; i ++ ) voxels.push( i, 2 * cells + 1, 0, 2 + i );

	return { size: [ 2 * cells, 2 * cells + 2, 2 * cells ], voxels };

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'VOXLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new VOXLoader();

				assert.ok( loader instanceof VOXLoader, 'Can instantiate a VOXLoader.' );

			} );

			QUnit.test( 'parse() reads the models, their voxels and the palette', ( assert ) => {

				const models = [
					{ size: [ 2, 3, 4 ], voxels: [ 0, 1, 2, 5, 1, 2, 3, 6 ] },
					{ size: [ 1, 1, 1 ], voxels: [ 0, 0, 0, 255 ] }
				];

				const loader = new VOXLoader();
				const standard = loader.parse( createVox( models ) );

				assert.strictEqual( standard.chunks.length, 2, 'number of models' );
				assert.deepEqual( standard.chunks[ 0 ].size, { x: 2, y: 3, z: 4 }, 'size of the first model' );
				assert.deepEqual( Array.from( standard.chunks[ 0 ].data ), models[ 0 ].voxels, 'voxels of the first model' );
				assert.deepEqual( standard.chunks[ 1 ].size, { x: 1, y: 1, z: 1 }, 'size of the second model' );
				assert.deepEqual( Array.from( standard.chunks[ 1 ].data ), models[ 1 ].voxels, 'voxels of the second model' );
				assert.strictEqual( standard.chunks[ 0 ].palette[ 1 ], 0xffffffff, 'the standard palette starts with white' );
				assert.strictEqual( standard.scene, null, 'a file without nodes has no scene' );

				const custom = loader.parse( createVox( models, { colors: palette } ) );

				assert.strictEqual( custom.chunks[ 1 ].palette[ 255 ], palette[ 255 ], 'the palette of the file' );
				assert.strictEqual( custom.chunks[ 0 ].palette, custom.chunks[ 1 ].palette, 'the palette is shared by the models' );

			} );

			QUnit.test( 'parse() builds the scene of the nodes from meshes', ( assert ) => {

				const voxels = [ 0, 0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 2 ];

				// a transform with a translation, a group, a transform without one, and a shape of the first model
				const nodes = [
					...chunk( 'nTRN', [ ...u32( 0 ), ...dict( [] ), ...u32( 1 ), ...u32( - 1 ), ...u32( - 1 ), ...u32( 1 ), ...dict( [[ '_t', '1 2 3' ]] ) ] ),
					...chunk( 'nGRP', [ ...u32( 1 ), ...dict( [] ), ...u32( 1 ), ...u32( 2 ) ] ),
					...chunk( 'nTRN', [ ...u32( 2 ), ...dict( [] ), ...u32( 3 ), ...u32( - 1 ), ...u32( - 1 ), ...u32( 1 ), ...dict( [] ) ] ),
					...chunk( 'nSHP', [ ...u32( 3 ), ...dict( [] ), ...u32( 1 ), ...u32( 0 ), ...dict( [] ) ] )
				];

				const result = new VOXLoader().parse( createVox( [ { size: [ 2, 2, 1 ], voxels } ], { nodes } ) );
				const expected = buildMesh( result.chunks[ 0 ] );

				let mesh = null;
				result.scene.traverse( ( object ) => {

					if ( object.isMesh ) mesh = object;

				} );

				assert.strictEqual( result.scene.position.x, 1, 'translation x' );
				assert.strictEqual( result.scene.position.y, 3, 'translation y ( the z of VOX )' );
				assert.strictEqual( result.scene.position.z, - 2, 'translation z ( the y of VOX, mirrored )' );
				assert.ok( mesh !== null, 'The scene has a mesh.' );
				assert.strictEqual( hashMesh( mesh ), hashMesh( expected ), 'The mesh of the scene is the one of buildMesh().' );

			} );

			QUnit.test( 'buildMesh() makes the 6 quads of a single voxel', ( assert ) => {

				const mesh = buildMesh( createChunk( [ 3, 4, 5 ], [ 1, 2, 3, 1 ] ) );
				const geometry = mesh.geometry;

				assert.ok( mesh.isMesh, 'It is a mesh.' );
				assert.ok( mesh.material.isMeshStandardMaterial, 'The material is a MeshStandardMaterial.' );
				assert.strictEqual( mesh.material.vertexColors, true, 'The material uses the colors of the vertices.' );

				// 4 vertices for each quad: the faces to the negative and to the positive side of the axes x, y and z of VOX ( the axes x,
				// - z and y of Three.js ), in this order, with the voxel in the middle of its place of the volume
				assert.deepEqual( Array.from( geometry.getAttribute( 'position' ).array ), [
					- 0.5, 0.5, 0, - 0.5, 1.5, 0, - 0.5, 1.5, - 1, - 0.5, 0.5, - 1,
					0.5, 0.5, 0, 0.5, 0.5, - 1, 0.5, 1.5, - 1, 0.5, 1.5, 0,
					- 0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, 1.5, 0, - 0.5, 1.5, 0,
					- 0.5, 0.5, - 1, - 0.5, 1.5, - 1, 0.5, 1.5, - 1, 0.5, 0.5, - 1,
					- 0.5, 0.5, 0, - 0.5, 0.5, - 1, 0.5, 0.5, - 1, 0.5, 0.5, 0,
					- 0.5, 1.5, 0, 0.5, 1.5, 0, 0.5, 1.5, - 1, - 0.5, 1.5, - 1
				], 'positions' );

				const normals = [[ - 1, 0, 0 ], [ 1, 0, 0 ], [ 0, 0, 1 ], [ 0, 0, - 1 ], [ 0, - 1, 0 ], [ 0, 1, 0 ]];

				assert.deepEqual( Array.from( geometry.getAttribute( 'normal' ).array ), normals.flatMap( ( normal ) => [ ...normal, ...normal, ...normal, ...normal ] ), 'normals' );
				assert.deepEqual( Array.from( geometry.getAttribute( 'color' ).array ), new Array( 24 ).fill( linearColor( palette[ 1 ] ).split( ',' ).map( Number ) ).flat(), 'colors' );
				assert.deepEqual( Array.from( geometry.index.array ), [ 0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12, 14, 15, 16, 17, 18, 16, 18, 19, 20, 21, 22, 20, 22, 23 ], 'indices' );

				assert.deepEqual( Object.keys( geometry.attributes ), [ 'position', 'normal', 'color' ], 'The attributes are in this order.' );

				for ( const name of [ 'position', 'normal', 'color' ] ) {

					assert.strictEqual( geometry.getAttribute( name ).itemSize, 3, 'The items of the ' + name + ' attribute have 3 numbers.' );
					assert.strictEqual( geometry.getAttribute( name ).count, 24, 'The ' + name + ' attribute has a vertex for each corner of the quads.' );

				}

				assert.strictEqual( geometry.index.itemSize, 1, 'The index has 1 number per item.' );
				assert.strictEqual( geometry.index.count, 36, 'The index has 6 numbers for each quad.' );
				assert.ok( geometry.getAttribute( 'position' ) instanceof Float32BufferAttribute, 'The positions are a Float32BufferAttribute.' );
				assert.ok( geometry.getAttribute( 'color' ) instanceof Float32BufferAttribute, 'The colors are a Float32BufferAttribute.' );
				assert.ok( geometry.getAttribute( 'normal' ) instanceof BufferAttribute && ! ( geometry.getAttribute( 'normal' ) instanceof Float32BufferAttribute ), 'The normals are a BufferAttribute.' );
				assert.ok( geometry.getAttribute( 'normal' ).array instanceof Float32Array, 'The normals are float numbers.' );
				assert.ok( geometry.index instanceof Uint16BufferAttribute && geometry.index.array instanceof Uint16Array, 'The index has 16 bits.' );

			} );

			QUnit.test( 'buildMesh() merges the faces of one color into quads, first along the width and then along the height', ( assert ) => {

				// a row of 4 voxels: 6 quads
				const row = buildMesh( createChunk( [ 4, 1, 1 ], [ 0, 0, 0, 1, 1, 0, 0, 1, 2, 0, 0, 1, 3, 0, 0, 1 ] ) );

				assert.strictEqual( row.geometry.getAttribute( 'position' ).count, 24, 'a row of one color has 6 quads' );
				assert.deepEqual( Array.from( row.geometry.getAttribute( 'position' ).array.subarray( 24, 36 ) ), [ - 2, - 0.5, 0.5, 2, - 0.5, 0.5, 2, 0.5, 0.5, - 2, 0.5, 0.5 ], 'one quad covers the whole side' );

				// the same with 2 colors: the faces that a color has are not merged with those of the other
				const colors = buildMesh( createChunk( [ 4, 1, 1 ], [ 0, 0, 0, 1, 1, 0, 0, 1, 2, 0, 0, 2, 3, 0, 0, 2 ] ) );

				assert.strictEqual( colors.geometry.getAttribute( 'position' ).count, 40, 'a row of 2 colors has 10 quads' );

				// 3 voxels of an L: the sides show 2 faces next to each other, then 1 below, and give 2 quads
				const l = buildMesh( createChunk( [ 2, 2, 1 ], [ 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1 ] ) );

				assert.deepEqual( Array.from( l.geometry.getAttribute( 'position' ).array ), [
					- 1, - 0.5, 1, - 1, 0.5, 1, - 1, 0.5, - 1, - 1, - 0.5, - 1,
					0, - 0.5, 0, 0, - 0.5, - 1, 0, 0.5, - 1, 0, 0.5, 0,
					1, - 0.5, 1, 1, - 0.5, 0, 1, 0.5, 0, 1, 0.5, 1,
					- 1, - 0.5, 1, 1, - 0.5, 1, 1, 0.5, 1, - 1, 0.5, 1,
					0, - 0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, - 0.5, 0,
					- 1, - 0.5, - 1, - 1, 0.5, - 1, 0, 0.5, - 1, 0, - 0.5, - 1,
					- 1, - 0.5, 1, - 1, - 0.5, 0, 1, - 0.5, 0, 1, - 0.5, 1,
					- 1, - 0.5, 0, - 1, - 0.5, - 1, 0, - 0.5, - 1, 0, - 0.5, 0,
					- 1, 0.5, 1, 1, 0.5, 1, 1, 0.5, 0, - 1, 0.5, 0,
					- 1, 0.5, 0, 0, 0.5, 0, 0, 0.5, - 1, - 1, 0.5, - 1
				], 'the quads of an L' );

			} );

			QUnit.test( 'buildMesh() shows the faces of voxels that are next to empty places, and only those', ( assert ) => {

				for ( let seed = 0; seed < 60; seed ++ ) {

					const { size, voxels } = createVolume( seed );

					checkMesh( assert, buildMesh( createChunk( size, voxels ) ), size, voxels, palette, 'volume ' + seed );

				}

			} );

			QUnit.test( 'buildMesh() makes the same numbers as it did before ( volumes that were made with the earlier mesher )', ( assert ) => {

				const expected = [
					[ 6, 14, 3294152929 ],
					[ 13, 14, 2155975693 ],
					[ 8, 14, 4186388821 ],
					[ 3, 14, 1782823769 ],
					[ 22, 14, 3983903197 ],
					[ 29, 14, 4176292333 ],
					[ 100, 36, 69239177 ],
					[ 101, 36, 2110790669 ],
					[ 102, 36, 224137629 ],
					[ 103, 36, 2616880213 ],
					[ 104, 36, 2960746141 ],
					[ 105, 36, 2714715853 ]
				];

				for ( const [ seed, extent, hash ] of expected ) {

					const { size, voxels } = createVolume( seed, extent );

					assert.strictEqual( hashMesh( buildMesh( createChunk( size, voxels ) ) ), hash, 'volume ' + seed + ' of up to ' + extent + ' places' );

				}

			} );

			QUnit.test( 'buildMesh() takes the last of the voxels that are in one place, and leaves places with the color 0 empty', ( assert ) => {

				const mesh = buildMesh( createChunk( [ 2, 1, 1 ], [ 0, 0, 0, 5, 0, 0, 0, 7, 1, 0, 0, 3, 1, 0, 0, 0 ] ) );
				const faces = meshFaces( mesh.geometry, [] );

				assert.strictEqual( mesh.geometry.getAttribute( 'position' ).count, 24, 'one voxel, 6 quads' );
				assert.deepEqual( [ ...new Set( faces.values() ) ], [ linearColor( palette[ 7 ] ) ], 'The color is the one of the last voxel.' );

			} );

			QUnit.test( 'buildMesh() converts the colors of the palette to linear colors', ( assert ) => {

				const chunkPalette = palette.slice();
				chunkPalette[ 2 ] = 0xff000000 | 0x40 << 16 | 0xff << 8 | 0x80; // r 128, g 255, b 64
				chunkPalette[ 3 ] = 0xff000000; // black

				const mesh = buildMesh( createChunk( [ 3, 1, 1 ], [ 0, 0, 0, 2, 2, 0, 0, 3 ], chunkPalette ) );
				const colors = mesh.geometry.getAttribute( 'color' ).array;

				const expected = new Color().setRGB( 128 / 255, 1, 64 / 255, SRGBColorSpace );

				assert.deepEqual( Array.from( colors.subarray( 0, 3 ) ), [ Math.fround( expected.r ), Math.fround( expected.g ), Math.fround( expected.b ) ], 'the first voxel' );
				assert.ok( colors[ 0 ] < 128 / 255 && colors[ 1 ] === 1, 'The values are not those of the palette.' );
				assert.deepEqual( Array.from( colors.subarray( colors.length - 3 ) ), [ 0, 0, 0 ], 'black stays black' );

				// the conversion is done by the color management as it is when the mesh is built
				const enabled = ColorManagement.enabled;
				ColorManagement.enabled = false;

				const plain = buildMesh( createChunk( [ 1, 1, 1 ], [ 0, 0, 0, 2 ], chunkPalette ) );

				ColorManagement.enabled = enabled;

				assert.deepEqual( Array.from( plain.geometry.getAttribute( 'color' ).array.subarray( 0, 3 ) ), [ Math.fround( 128 / 255 ), 1, Math.fround( 64 / 255 ) ], 'without color management' );

			} );

			QUnit.test( 'buildMesh() has colors if a color that faces use is not black, and does not otherwise', ( assert ) => {

				const black = new Array( 257 ).fill( 0xff000000 );
				black[ 0 ] = 0xff0000ff; // the entry 0 and the entries that the voxels do not have are not used
				black[ 9 ] = 0xff0000ff;
				black[ 256 ] = 0xff0000ff;

				const without = buildMesh( createChunk( [ 2, 1, 1 ], [ 0, 0, 0, 1, 1, 0, 0, 2 ], black ) );

				assert.strictEqual( without.geometry.getAttribute( 'color' ), undefined, 'no colors if all colors of the faces are black' );
				assert.strictEqual( without.material.vertexColors, false, 'The material does not use the colors of the vertices.' );
				assert.deepEqual( Object.keys( without.geometry.attributes ), [ 'position', 'normal' ], 'position and normal' );
				assert.strictEqual( without.geometry.getAttribute( 'position' ).count, 40, 'The 2 voxels have 10 quads.' );

				const withColors = buildMesh( createChunk( [ 2, 1, 1 ], [ 0, 0, 0, 1, 1, 0, 0, 9 ], black ) );

				assert.strictEqual( withColors.material.vertexColors, true, 'colors if one of the colors is not black' );
				assert.strictEqual( withColors.geometry.getAttribute( 'color' ).count, 40, 'a color for each vertex' );

				// a color that has only a red, a green or a blue part is not black
				for ( const [ name, hex ] of [[ 'red', 0xff0000ff ], [ 'green', 0xff00ff00 ], [ 'blue', 0xffff0000 ]] ) {

					const single = buildMesh( createChunk( [ 1, 1, 1 ], [ 0, 0, 0, 9 ], black.map( ( _, i ) => i === 9 ? hex : 0xff000000 ) ) );

					assert.strictEqual( single.material.vertexColors, true, 'A ' + name + ' color is not black.' );

				}

				// the entries that the palette does not have are black
				const short = buildMesh( createChunk( [ 1, 1, 1 ], [ 0, 0, 0, 5 ], [ 0, 0xff0000ff ] ) );

				assert.strictEqual( short.material.vertexColors, false, 'A color that the palette does not have is black.' );

			} );

			QUnit.test( 'buildMesh() makes an empty mesh from a model without voxels', ( assert ) => {

				const mesh = buildMesh( createChunk( [ 3, 3, 3 ], [] ) );
				const geometry = mesh.geometry;

				assert.deepEqual( Object.keys( geometry.attributes ), [ 'position', 'normal' ], 'position and normal' );
				assert.strictEqual( geometry.getAttribute( 'position' ).count, 0, 'no vertices' );
				assert.strictEqual( geometry.getAttribute( 'normal' ).count, 0, 'no normals' );
				assert.strictEqual( geometry.index.count, 0, 'no indices' );
				assert.strictEqual( mesh.material.vertexColors, false, 'no colors' );

			} );

			QUnit.test( 'buildMesh() has an index of 32 bits when the vertices need it', ( assert ) => {

				// 16382 quads have 65528 vertices, the last of them has the index 65527, and 16384 quads have 65536 vertices
				for ( const [ count, row, quads ] of [[ 2728, 3, 16382 ], [ 2729, 2, 16384 ]] ) {

					const { size, voxels } = createSeparateVoxels( count, row );
					const mesh = buildMesh( createChunk( size, voxels ) );
					const geometry = mesh.geometry;

					assert.strictEqual( geometry.getAttribute( 'position' ).count, quads * 4, quads + ' quads' );
					assert.strictEqual( geometry.index.itemSize, 1, quads + ' quads: 1 number per item of the index' );
					assert.strictEqual( geometry.index.count, quads * 6, quads + ' quads: 6 numbers of the index for each' );

					if ( quads * 4 > 65535 ) {

						assert.ok( geometry.index instanceof Uint32BufferAttribute && geometry.index.array instanceof Uint32Array, quads + ' quads: an index of 32 bits' );

					} else {

						assert.ok( geometry.index instanceof Uint16BufferAttribute && geometry.index.array instanceof Uint16Array, quads + ' quads: an index of 16 bits' );

					}

					checkMesh( assert, mesh, size, voxels, palette, quads + ' quads' );

				}

			} );

			QUnit.test( 'buildMesh() makes a mesh of a volume that is bigger than the places that a voxel can have', ( assert ) => {

				const voxels = [ 0, 0, 0, 1, 255, 0, 0, 2 ];
				const mesh = buildMesh( createChunk( [ 300, 2, 1 ], voxels ) );

				assert.strictEqual( mesh.geometry.getAttribute( 'position' ).count, 48, '2 separate voxels have 12 quads' );

				checkMesh( assert, mesh, [ 300, 2, 1 ], voxels, palette, 'a volume of 300 places' );

			} );

			QUnit.test( 'buildMesh() makes the same mesh each time, and does not change the model', ( assert ) => {

				const { size, voxels } = createVolume( 7, 20 );
				const chunk = createChunk( size, voxels );
				const other = createVolume( 8, 20 );

				const first = hashMesh( buildMesh( chunk ) );

				buildMesh( createChunk( other.size, other.voxels ) );

				assert.strictEqual( hashMesh( buildMesh( chunk ) ), first, 'the same mesh after the mesh of another model' );
				assert.deepEqual( Array.from( chunk.data ), voxels, 'The voxels are not changed.' );
				assert.strictEqual( chunk.palette, palette, 'The palette is not changed.' );

			} );

		} );

	} );

} );
