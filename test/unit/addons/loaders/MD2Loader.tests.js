import { AnimationClip, Float32BufferAttribute, Loader } from 'three';
import { MD2Loader } from '../../../../examples/jsm/loaders/MD2Loader.js';

function createRandom( seed ) {

	let a = seed;

	return function () {

		a = a + 0x6D2B79F5 | 0;
		let t = Math.imul( a ^ a >>> 15, 1 | a );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

// A file in the MD2 format: the header, the texture coordinates ( 2 shorts ), the triangles ( 3 indices of vertices and 3 of texture coordinates, as
// shorts ) and the frames ( the scale, the translation, the name of 16 characters and for each vertex 3 bytes and the index of a normal ).
//
// spec.header replaces the fields of the header ( ident, version, num_vertices, offset_end... ), spec.end cuts the file ( the offset_end is the
// new length ).

function createFile( spec = {} ) {

	const st = spec.st || [];
	const triangles = spec.triangles || [];
	const frames = spec.frames || [];
	const numVertices = spec.numVertices !== undefined ? spec.numVertices : ( frames.length > 0 ? frames[ 0 ].vertices.length : 0 );

	const stOffset = 68;
	const trisOffset = stOffset + st.length * 4;
	const framesOffset = trisOffset + triangles.length * 12;
	const frameSize = 40 + numVertices * 4;
	const size = framesOffset + frames.length * frameSize;

	const fields = {
		ident: 844121161, version: 8,
		skinwidth: spec.skinwidth !== undefined ? spec.skinwidth : 64, skinheight: spec.skinheight !== undefined ? spec.skinheight : 32,
		framesize: frameSize,
		num_skins: 0, num_vertices: numVertices, num_st: st.length, num_tris: triangles.length, num_glcmds: 0, num_frames: frames.length,
		offset_skins: 68, offset_st: stOffset, offset_tris: trisOffset, offset_frames: framesOffset, offset_glcmds: size, offset_end: size
	};

	Object.assign( fields, spec.header );

	const bytes = new Uint8Array( size );
	const view = new DataView( bytes.buffer );

	Object.keys( fields ).forEach( ( key, i ) => view.setInt32( i * 4, fields[ key ], true ) );

	st.forEach( ( pair, i ) => {

		view.setInt16( stOffset + i * 4, pair[ 0 ], true );
		view.setInt16( stOffset + i * 4 + 2, pair[ 1 ], true );

	} );

	triangles.forEach( ( triangle, i ) => {

		for ( let k = 0; k < 6; k ++ ) view.setUint16( trisOffset + i * 12 + k * 2, triangle[ k ], true );

	} );

	frames.forEach( ( frame, i ) => {

		const offset = framesOffset + i * frameSize;
		const scale = frame.scale || [ 1, 1, 1 ];
		const translation = frame.translation || [ 0, 0, 0 ];

		for ( let k = 0; k < 3; k ++ ) {

			view.setFloat32( offset + k * 4, scale[ k ], true );
			view.setFloat32( offset + 12 + k * 4, translation[ k ], true );

		}

		for ( let k = 0; k < 16; k ++ ) bytes[ offset + 24 + k ] = k < frame.name.length ? frame.name.charCodeAt( k ) : 0;

		frame.vertices.forEach( ( vertex, j ) => bytes.set( vertex, offset + 40 + j * 4 ) );

	} );

	if ( spec.end !== undefined ) {

		const cut = bytes.slice( 0, spec.end );
		new DataView( cut.buffer ).setInt32( 64, spec.end, true );
		return cut.buffer;

	}

	return bytes.buffer;

}

// Calls parse() of the loader, with the result or the error and the messages that it sent to the console.

function run( parse ) {

	const log = [];
	const error = console.error, warn = console.warn;

	console.error = ( ...args ) => log.push( 'error: ' + args.join( ' ' ) );
	console.warn = ( ...args ) => log.push( 'warn: ' + args.join( ' ' ) );

	let result, thrown = null;

	try {

		result = parse();

	} catch ( e ) {

		thrown = e;

	}

	console.error = error;
	console.warn = warn;

	return { result, thrown, log };

}

// The 162 normals of the format, in the order of the table, as the loader gives them ( x, y, z of the loader are the x, z, y of the table ): one
// vertex and one corner for each of them.

let _normals = null;

function getNormals() {

	if ( _normals === null ) {

		const vertices = [];
		const triangles = [];

		for ( let i = 0; i < 162; i ++ ) vertices.push( [ 0, 0, 0, i ] );
		for ( let i = 0; i < 54; i ++ ) triangles.push( [ i * 3, i * 3 + 1, i * 3 + 2, 0, 0, 0 ] );

		const geometry = new MD2Loader().parse( createFile( { st: [[ 0, 0 ]], triangles, frames: [ { name: 'a', vertices } ] } ) );
		const array = geometry.attributes.normal.array;

		_normals = [];

		for ( let i = 0; i < 162; i ++ ) _normals.push( [ array[ i * 3 ], array[ i * 3 + 2 ], array[ i * 3 + 1 ] ] );

	}

	return _normals;

}

// The parse() of the loader as it was before the frames were decoded into typed arrays: the vertices and the normals of the frames and the attributes
// are made with push() into arrays. It is the specification of the format for the files that the tests below do not calculate by hand.

function reference( buffer ) {

	const _normalData = getNormals();

	const data = new DataView( buffer );

	const header = {};
	const headerNames = [
		'ident', 'version',
		'skinwidth', 'skinheight',
		'framesize',
		'num_skins', 'num_vertices', 'num_st', 'num_tris', 'num_glcmds', 'num_frames',
		'offset_skins', 'offset_st', 'offset_tris', 'offset_frames', 'offset_glcmds', 'offset_end'
	];

	for ( let i = 0; i < headerNames.length; i ++ ) {

		header[ headerNames[ i ] ] = data.getInt32( i * 4, true );

	}

	if ( header.ident !== 844121161 || header.version !== 8 ) {

		console.error( 'Not a valid MD2 file' );
		return;

	}

	if ( header.offset_end !== data.byteLength ) {

		console.error( 'Corrupted MD2 file' );
		return;

	}

	const uvsTemp = [];
	let offset = header.offset_st;

	for ( let i = 0, l = header.num_st; i < l; i ++ ) {

		const u = data.getInt16( offset + 0, true );
		const v = data.getInt16( offset + 2, true );

		uvsTemp.push( u / header.skinwidth, 1 - ( v / header.skinheight ) );

		offset += 4;

	}

	offset = header.offset_tris;

	const vertexIndices = [];
	const uvIndices = [];

	for ( let i = 0, l = header.num_tris; i < l; i ++ ) {

		vertexIndices.push(
			data.getUint16( offset + 0, true ),
			data.getUint16( offset + 2, true ),
			data.getUint16( offset + 4, true )
		);

		uvIndices.push(
			data.getUint16( offset + 6, true ),
			data.getUint16( offset + 8, true ),
			data.getUint16( offset + 10, true )
		);

		offset += 12;

	}

	const frames = [];

	offset = header.offset_frames;

	for ( let i = 0, l = header.num_frames; i < l; i ++ ) {

		const scale = [ data.getFloat32( offset + 0, true ), data.getFloat32( offset + 4, true ), data.getFloat32( offset + 8, true ) ];
		const translation = [ data.getFloat32( offset + 12, true ), data.getFloat32( offset + 16, true ), data.getFloat32( offset + 20, true ) ];

		offset += 24;

		const string = [];

		for ( let j = 0; j < 16; j ++ ) {

			const character = data.getUint8( offset + j );
			if ( character === 0 ) break;

			string[ j ] = character;

		}

		const frame = {
			name: String.fromCharCode.apply( null, string ),
			vertices: [],
			normals: []
		};

		offset += 16;

		for ( let j = 0; j < header.num_vertices; j ++ ) {

			let x = data.getUint8( offset ++ );
			let y = data.getUint8( offset ++ );
			let z = data.getUint8( offset ++ );
			const n = _normalData[ data.getUint8( offset ++ ) ];

			x = x * scale[ 0 ] + translation[ 0 ];
			y = y * scale[ 1 ] + translation[ 1 ];
			z = z * scale[ 2 ] + translation[ 2 ];

			frame.vertices.push( x, z, y );
			frame.normals.push( n[ 0 ], n[ 2 ], n[ 1 ] );

		}

		frames.push( frame );

	}

	const positions = [];
	const normals = [];
	const uvs = [];

	const verticesTemp = frames[ 0 ].vertices;
	const normalsTemp = frames[ 0 ].normals;

	for ( let i = 0, l = vertexIndices.length; i < l; i ++ ) {

		let stride = vertexIndices[ i ] * 3;

		positions.push( verticesTemp[ stride ], verticesTemp[ stride + 1 ], verticesTemp[ stride + 2 ] );
		normals.push( normalsTemp[ stride ], normalsTemp[ stride + 1 ], normalsTemp[ stride + 2 ] );

		stride = uvIndices[ i ] * 2;

		uvs.push( uvsTemp[ stride ], uvsTemp[ stride + 1 ] );

	}

	const attributes = {
		position: new Float32BufferAttribute( positions, 3 ),
		normal: new Float32BufferAttribute( normals, 3 ),
		uv: new Float32BufferAttribute( uvs, 2 )
	};

	const morphPositions = [];
	const morphNormals = [];

	for ( let i = 0, l = frames.length; i < l; i ++ ) {

		const frame = frames[ i ];

		if ( frame.vertices.length > 0 ) {

			const positions = [];

			for ( let j = 0, jl = vertexIndices.length; j < jl; j ++ ) {

				const stride = vertexIndices[ j ] * 3;

				positions.push( frame.vertices[ stride ], frame.vertices[ stride + 1 ], frame.vertices[ stride + 2 ] );

			}

			const attribute = new Float32BufferAttribute( positions, 3 );
			attribute.name = frame.name;

			morphPositions.push( attribute );

		}

		if ( frame.normals.length > 0 ) {

			const normals = [];

			for ( let j = 0, jl = vertexIndices.length; j < jl; j ++ ) {

				const stride = vertexIndices[ j ] * 3;

				normals.push( frame.normals[ stride ], frame.normals[ stride + 1 ], frame.normals[ stride + 2 ] );

			}

			const attribute = new Float32BufferAttribute( normals, 3 );
			attribute.name = frame.name;

			morphNormals.push( attribute );

		}

	}

	return {
		attributes,
		morphAttributes: { position: morphPositions, normal: morphNormals },
		morphTargetsRelative: false,
		animations: AnimationClip.CreateClipsFromMorphTargetSequences( frames, 10, false )
	};

}

// Tells the first difference of two attributes, or null.

function describeAttribute( a, b, label ) {

	if ( a.constructor !== b.constructor ) return label + ': ' + a.constructor.name + ' and ' + b.constructor.name;
	if ( a.array.constructor !== b.array.constructor ) return label + ': the class of the array';
	if ( a.itemSize !== b.itemSize || a.normalized !== b.normalized || a.name !== b.name ) return label + ': item size, normalized or name ' + a.name + ' ' + b.name;
	if ( a.array.length !== b.array.length ) return label + ': ' + a.array.length + ' and ' + b.array.length + ' values';

	for ( let i = 0; i < a.array.length; i ++ ) {

		if ( Object.is( a.array[ i ], b.array[ i ] ) === false ) return label + '[ ' + i + ' ]: ' + a.array[ i ] + ' and ' + b.array[ i ];

	}

	return null;

}

// Tells the first difference of two results ( a geometry and the object that reference() gives ), or null.

function describeDifference( a, b ) {

	if ( a === undefined || b === undefined ) return a === b ? null : 'only one of them is undefined';

	for ( const name of [ 'position', 'normal', 'uv' ] ) {

		const difference = describeAttribute( a.attributes[ name ], b.attributes[ name ], name );
		if ( difference !== null ) return difference;

	}

	if ( Object.keys( a.attributes ).join() !== 'position,normal,uv' ) return 'the attributes ' + Object.keys( a.attributes );
	if ( a.index !== null ) return 'an index';

	for ( const name of [ 'position', 'normal' ] ) {

		if ( a.morphAttributes[ name ].length !== b.morphAttributes[ name ].length ) return 'the number of the morph attributes of ' + name;

		for ( let i = 0; i < a.morphAttributes[ name ].length; i ++ ) {

			const difference = describeAttribute( a.morphAttributes[ name ][ i ], b.morphAttributes[ name ][ i ], 'morph ' + name + ' ' + i );
			if ( difference !== null ) return difference;

		}

	}

	if ( a.morphTargetsRelative !== b.morphTargetsRelative ) return 'morphTargetsRelative';
	if ( a.animations.length !== b.animations.length ) return 'the number of clips';

	for ( let i = 0; i < a.animations.length; i ++ ) {

		const x = a.animations[ i ], y = b.animations[ i ];

		if ( x.name !== y.name || Object.is( x.duration, y.duration ) === false || x.tracks.length !== y.tracks.length ) return 'clip ' + i;

		for ( let t = 0; t < x.tracks.length; t ++ ) {

			if ( x.tracks[ t ].name !== y.tracks[ t ].name ) return 'track name';
			if ( x.tracks[ t ].times.join() !== y.tracks[ t ].times.join() ) return 'track times';
			if ( x.tracks[ t ].values.join() !== y.tracks[ t ].values.join() ) return 'track values';

		}

	}

	return null;

}

// The loader and reference() have the same result, or an error of the same class, and the same messages to the console.

function compareWithReference( buffer ) {

	const a = run( () => new MD2Loader().parse( buffer ) );
	const b = run( () => reference( buffer ) );

	if ( a.log.join() !== b.log.join() ) return 'the messages: ' + a.log + ' and ' + b.log;
	if ( ( a.thrown === null ) !== ( b.thrown === null ) ) return a.thrown === null ? 'only reference() throws: ' + b.thrown : 'only the loader throws: ' + a.thrown;
	if ( a.thrown !== null ) return a.thrown.constructor === b.thrown.constructor ? null : 'the errors ' + a.thrown + ' and ' + b.thrown;

	return describeDifference( a.result, b.result );

}

// A random file: counts, bytes, names, indices ( some of them out of range ), scales and translations; a fifth of the files have a field of the
// header that lies, a changed byte, or are cut.

const NAMES = [ 'stand', 'run', 'attack', 'pain', 'jump', 'a' ];

function createRandomFile( random ) {

	const integer = ( low, high ) => low + Math.floor( random() * ( high - low + 1 ) );
	const pick = ( array ) => array[ Math.floor( random() * array.length ) ];

	const numVertices = random() < 0.05 ? 0 : integer( 1, 40 );
	const numSt = random() < 0.05 ? 0 : integer( 1, 20 );
	const numTriangles = random() < 0.05 ? 0 : integer( 1, 30 );
	const numFrames = random() < 0.03 ? 0 : integer( 1, 12 );
	const wrongIndices = random() < 0.1;
	const wrongNormals = random() < 0.05;

	const st = [];
	const triangles = [];
	const frames = [];

	for ( let i = 0; i < numSt; i ++ ) st.push( [ integer( - 100, 200 ), integer( - 100, 200 ) ] );

	for ( let i = 0; i < numTriangles; i ++ ) {

		const triangle = [];

		for ( let k = 0; k < 6; k ++ ) {

			const limit = k < 3 ? numVertices : numSt;
			triangle.push( wrongIndices && random() < 0.2 ? integer( 0, 65535 ) : integer( 0, Math.max( 0, limit - 1 ) ) );

		}

		triangles.push( triangle );

	}

	const baseName = pick( NAMES );

	for ( let i = 0; i < numFrames; i ++ ) {

		const vertices = [];

		for ( let j = 0; j < numVertices; j ++ ) vertices.push( [ integer( 0, 255 ), integer( 0, 255 ), integer( 0, 255 ), wrongNormals && random() < 0.1 ? integer( 162, 255 ) : integer( 0, 161 ) ] );

		const r = random();
		const name = r < 0.6 ? baseName + String( i ).padStart( 2, '0' ) : ( r < 0.75 ? pick( NAMES ) + integer( 0, 99 ) : ( r < 0.85 ? pick( NAMES ) : ( r < 0.9 ? '' : 'abcdefghijklmnop' ) ) );

		frames.push( {
			name,
			scale: [ random() * 0.2, random() * 0.2, random() * 0.2 ],
			translation: [ ( random() - 0.5 ) * 60, ( random() - 0.5 ) * 60, ( random() - 0.5 ) * 60 ],
			vertices
		} );

	}

	const spec = { skinwidth: random() < 0.05 ? pick( [ 0, - 64 ] ) : 64, skinheight: random() < 0.05 ? pick( [ 0, - 32 ] ) : 32, st, triangles, frames };

	if ( random() < 0.2 ) {

		const kind = integer( 0, 5 );

		if ( kind === 0 ) spec.header = { ident: integer( 0, 1000 ) };
		else if ( kind === 1 ) spec.header = { version: integer( 0, 12 ) };
		else if ( kind === 2 ) spec.header = { offset_end: integer( 0, 5000 ) };
		else if ( kind === 3 ) spec.header = { [ pick( [ 'num_vertices', 'num_st', 'num_tris', 'num_frames' ] ) ]: pick( [ - 1, - 100, 1000, 65535, 2147483647, integer( 0, 100 ) ] ) };
		else if ( kind === 4 ) spec.header = { [ pick( [ 'offset_st', 'offset_tris', 'offset_frames' ] ) ]: pick( [ - 4, 0, 67, 100000, integer( 0, 2000 ) ] ) };
		else spec.end = integer( 68, 68 + numSt * 4 + numTriangles * 12 + numFrames * ( 40 + numVertices * 4 ) );

	}

	return createFile( spec );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'MD2Loader', () => {

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const object = new MD2Loader();
				assert.strictEqual( object instanceof Loader, true, 'MD2Loader extends from Loader' );

			} );

			// PUBLIC
			QUnit.test( 'parse() - the attributes of a file', ( assert ) => {

				// the vertex ( x, y, z ) of a frame is ( x * scale + translation ) and is ( x, z, y ) in the geometry

				const file = createFile( {
					skinwidth: 64, skinheight: 32,
					st: [[ 0, 0 ], [ 64, 0 ], [ 0, 32 ], [ 32, 16 ]],
					triangles: [[ 0, 1, 2, 0, 1, 2 ], [ 3, 2, 1, 3, 2, 1 ]],
					frames: [
						{ name: 'stand01', scale: [ 0.5, 1, 2 ], translation: [ 10, 20, 30 ], vertices: [[ 0, 0, 0, 0 ], [ 2, 0, 0, 5 ], [ 0, 4, 0, 32 ], [ 0, 0, 8, 161 ]] },
						{ name: 'stand02', scale: [ 0.5, 1, 2 ], translation: [ 10, 20, 30 ], vertices: [[ 1, 1, 1, 5 ], [ 2, 2, 2, 0 ], [ 3, 3, 3, 161 ], [ 4, 4, 4, 32 ]] }
					]
				} );

				const geometry = new MD2Loader().parse( file );

				assert.strictEqual( geometry.isBufferGeometry, true, 'a BufferGeometry' );
				assert.strictEqual( geometry.index, null, 'without an index' );
				assert.deepEqual( Object.keys( geometry.attributes ), [ 'position', 'normal', 'uv' ], 'the attributes' );

				// the corners of the triangles, the vertices of the first frame

				const x = [ 10, 11, 10, 10 ], y = [ 20, 20, 24, 20 ], z = [ 30, 30, 30, 46 ];
				const corners = [ 0, 1, 2, 3, 2, 1 ];

				const expected = [];
				corners.forEach( ( c ) => expected.push( x[ c ], z[ c ], y[ c ] ) );

				assert.strictEqual( geometry.attributes.position.constructor.name, 'Float32BufferAttribute', 'position is a Float32BufferAttribute' );
				assert.strictEqual( geometry.attributes.position.itemSize, 3, 'position has 3 values for each vertex' );
				assert.strictEqual( geometry.attributes.position.count, 6, '6 vertices' );
				assert.deepEqual( Array.from( geometry.attributes.position.array ), expected, 'the positions' );

				// the normals 0, 5, 32 and 161 of the table, as ( x, z, y )

				const normals = [[ - 0.525731, 0, 0.850651 ], [ 0, 0, 1 ], [ 0, 1, 0 ], [ - 0.688191, - 0.587785, - 0.425325 ]];
				const indices = [ 0, 1, 2, 3 ];
				const expectedNormals = [];

				corners.forEach( ( c ) => expectedNormals.push( Math.fround( normals[ indices[ c ] ][ 0 ] ), Math.fround( normals[ indices[ c ] ][ 2 ] ), Math.fround( normals[ indices[ c ] ][ 1 ] ) ) );

				assert.strictEqual( geometry.attributes.normal.itemSize, 3, 'normal has 3 values for each vertex' );
				assert.deepEqual( Array.from( geometry.attributes.normal.array ), expectedNormals, 'the normals' );

				// the texture coordinates ( s / width, 1 - t / height ) of the indices of the triangles

				const u = [ 0, 1, 0, 0.5 ], v = [ 1, 1, 0, 0.5 ];
				const expectedUvs = [];

				[ 0, 1, 2, 3, 2, 1 ].forEach( ( c ) => expectedUvs.push( u[ c ], v[ c ] ) );

				assert.strictEqual( geometry.attributes.uv.itemSize, 2, 'uv has 2 values for each vertex' );
				assert.deepEqual( Array.from( geometry.attributes.uv.array ), expectedUvs, 'the uvs' );

			} );

			QUnit.test( 'parse() - the morph targets of the frames', ( assert ) => {

				const file = createFile( {
					st: [[ 0, 0 ]],
					triangles: [[ 0, 1, 2, 0, 0, 0 ], [ 2, 1, 0, 0, 0, 0 ]],
					frames: [
						{ name: 'stand01', scale: [ 1, 1, 1 ], translation: [ 0, 0, 0 ], vertices: [[ 1, 2, 3, 0 ], [ 4, 5, 6, 5 ], [ 7, 8, 9, 32 ]] },
						{ name: 'stand02', scale: [ 2, 2, 2 ], translation: [ 1, 1, 1 ], vertices: [[ 1, 2, 3, 5 ], [ 4, 5, 6, 32 ], [ 7, 8, 9, 0 ]] },
						{ name: 'run1', scale: [ 1, 1, 1 ], translation: [ 0, 0, 0 ], vertices: [[ 0, 0, 0, 32 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 5 ]] }
					]
				} );

				const geometry = new MD2Loader().parse( file );

				assert.strictEqual( geometry.morphTargetsRelative, false, 'the morph targets are not relative' );
				assert.strictEqual( geometry.morphAttributes.position.length, 3, 'a position attribute for each frame' );
				assert.strictEqual( geometry.morphAttributes.normal.length, 3, 'a normal attribute for each frame' );
				assert.deepEqual( geometry.morphAttributes.position.map( ( a ) => a.name ), [ 'stand01', 'stand02', 'run1' ], 'the names of the positions' );
				assert.deepEqual( geometry.morphAttributes.normal.map( ( a ) => a.name ), [ 'stand01', 'stand02', 'run1' ], 'the names of the normals' );

				// the vertices ( x, z, y ) of the corners 0, 1, 2, 2, 1, 0

				assert.deepEqual( Array.from( geometry.morphAttributes.position[ 0 ].array ), [ 1, 3, 2, 4, 6, 5, 7, 9, 8, 7, 9, 8, 4, 6, 5, 1, 3, 2 ], 'the positions of the first frame' );
				assert.deepEqual( Array.from( geometry.morphAttributes.position[ 1 ].array ), [ 3, 7, 5, 9, 13, 11, 15, 19, 17, 15, 19, 17, 9, 13, 11, 3, 7, 5 ], 'the positions of the second frame' );
				assert.deepEqual( Array.from( geometry.morphAttributes.position[ 2 ].array ), new Array( 18 ).fill( 0 ), 'the positions of the third frame' );

				const n0 = [ Math.fround( - 0.525731 ), Math.fround( 0.850651 ), 0 ], n5 = [ 0, 1, 0 ], n32 = [ 0, 0, 1 ];

				assert.deepEqual( Array.from( geometry.morphAttributes.normal[ 0 ].array ), [ ...n0, ...n5, ...n32, ...n32, ...n5, ...n0 ], 'the normals of the first frame' );
				assert.deepEqual( Array.from( geometry.morphAttributes.normal[ 1 ].array ), [ ...n5, ...n32, ...n0, ...n0, ...n32, ...n5 ], 'the normals of the second frame' );

				// the positions and the normals of the geometry are those of the first frame

				assert.deepEqual( Array.from( geometry.attributes.position.array ), Array.from( geometry.morphAttributes.position[ 0 ].array ), 'the first frame is the geometry' );
				assert.deepEqual( Array.from( geometry.attributes.normal.array ), Array.from( geometry.morphAttributes.normal[ 0 ].array ), 'the first frame has the normals of the geometry' );

			} );

			QUnit.test( 'parse() - the clips of the frames named like sequences', ( assert ) => {

				const names = [ 'walk01', 'walk02', 'walk03', 'run01', 'run02', 'idle', 'jump_001', 'jump_002', '', '12', 'abcdefghijklmno1' ];
				const vertices = [[ 1, 2, 3, 0 ], [ 4, 5, 6, 1 ], [ 7, 8, 9, 2 ]];

				const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 1, 2, 0, 0, 0 ]], frames: names.map( ( name ) => ( { name, vertices } ) ) } );
				const geometry = new MD2Loader().parse( file );

				const expected = AnimationClip.CreateClipsFromMorphTargetSequences( names.map( ( name ) => ( { name } ) ), 10, false );

				assert.deepEqual( expected.map( ( clip ) => clip.name ), [ 'walk', 'run', 'jump_', '', 'abcdefghijklmno' ], 'the clips that the frames make' );
				assert.deepEqual( geometry.animations.map( ( clip ) => clip.name ), expected.map( ( clip ) => clip.name ), 'the names of the clips' );
				assert.deepEqual( geometry.animations.map( ( clip ) => clip.duration ), expected.map( ( clip ) => clip.duration ), 'the durations of the clips' );

				geometry.animations.forEach( ( clip, i ) => {

					assert.strictEqual( clip.tracks.length, expected[ i ].tracks.length, 'the tracks of ' + clip.name );

					clip.tracks.forEach( ( track, t ) => {

						assert.strictEqual( track.name, expected[ i ].tracks[ t ].name, 'the name of the track ' + t + ' of ' + clip.name );
						assert.deepEqual( Array.from( track.times ), Array.from( expected[ i ].tracks[ t ].times ), 'the times of the track ' + t + ' of ' + clip.name );
						assert.deepEqual( Array.from( track.values ), Array.from( expected[ i ].tracks[ t ].values ), 'the values of the track ' + t + ' of ' + clip.name );

					} );

				} );

				// ten frames a second

				assert.strictEqual( geometry.animations[ 0 ].tracks[ 0 ].name, '.morphTargetInfluences[walk01]', 'a track for each frame of the clip' );
				assert.strictEqual( geometry.animations[ 0 ].tracks.length, 3, 'walk has 3 frames' );
				assert.ok( Math.abs( geometry.animations[ 0 ].duration - 0.3 ) < 1e-6, 'walk lasts 3 / 10 seconds' );

			} );

			QUnit.test( 'parse() - the name of a frame ends with the first 0, has 16 characters at most', ( assert ) => {

				const names = [ 'a', 'abcdefghijklmnop', 'abc\0def', '\u00e9\u00ff1', '' ];
				const vertices = [[ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ], [ 0, 0, 0, 0 ]];

				const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 1, 2, 0, 0, 0 ]], frames: names.map( ( name ) => ( { name, vertices } ) ) } );
				const geometry = new MD2Loader().parse( file );

				assert.deepEqual( geometry.morphAttributes.position.map( ( a ) => a.name ), [ 'a', 'abcdefghijklmnop', 'abc', '\u00e9\u00ff1', '' ], 'the names of the attributes' );

			} );

			QUnit.test( 'parse() - the scale and the translation are numbers of 32 bits, the vertices are rounded to 32 bits once', ( assert ) => {

				const vertices = [[ 255, 255, 255, 0 ], [ 3, 7, 1, 0 ], [ 0, 0, 0, 0 ]];

				// the numbers of the file are numbers of 32 bits, x * scale + translation is calculated in 64 bits and the result is rounded to 32 bits

				const expectedPositions = ( scale, translation ) => {

					const s = scale.map( Math.fround ), t = translation.map( Math.fround );
					const expected = [];

					vertices.forEach( ( v ) => expected.push( Math.fround( v[ 0 ] * s[ 0 ] + t[ 0 ] ), Math.fround( v[ 2 ] * s[ 2 ] + t[ 2 ] ), Math.fround( v[ 1 ] * s[ 1 ] + t[ 1 ] ) ) );

					return expected;

				};

				[
					[[ 0.1, - 0.3, 1e10 ], [ 0.7, - 12.3, 1e-10 ]],
					[[ 0.003921568859368563, 0.1, 1 / 3 ], [ - 1.1, 100.7, 1e30 ]],
					[[ 0, Infinity, 1 ], [ 5, 0, - Infinity ]],
					[[ NaN, 2, - Infinity ], [ 0, NaN, 3 ]]
				].forEach( ( [ scale, translation ] ) => {

					const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 1, 2, 0, 0, 0 ]], frames: [ { name: 'a', scale, translation, vertices } ] } );
					const geometry = new MD2Loader().parse( file );

					assert.deepEqual( Array.from( geometry.attributes.position.array ), expectedPositions( scale, translation ), 'scale ' + scale + ' and translation ' + translation );
					assert.deepEqual( Array.from( geometry.morphAttributes.position[ 0 ].array ), expectedPositions( scale, translation ), 'the same in the morph target' );

				} );

			} );

			QUnit.test( 'parse() - the normals of the table', ( assert ) => {

				const normals = getNormals();

				assert.strictEqual( normals.length, 162, '162 normals' );

				// the normals of the table have the length 1

				let longest = 0;

				normals.forEach( ( n ) => {

					longest = Math.max( longest, Math.abs( Math.hypot( n[ 0 ], n[ 1 ], n[ 2 ] ) - 1 ) );

				} );

				assert.ok( longest < 1e-5, 'the normals are unit vectors (' + longest + ' at most from 1)' );

				// the first, a middle one and the last ( x, y, z of the table )

				assert.deepEqual( normals[ 0 ], [ Math.fround( - 0.525731 ), 0, Math.fround( 0.850651 ) ], 'normal 0' );
				assert.deepEqual( normals[ 5 ], [ 0, 0, 1 ], 'normal 5' );
				assert.deepEqual( normals[ 32 ], [ 0, 1, 0 ], 'normal 32' );
				assert.deepEqual( normals[ 161 ], [ Math.fround( - 0.688191 ), Math.fround( - 0.587785 ), Math.fround( - 0.425325 ) ], 'normal 161' );

			} );

			QUnit.test( 'parse() - an index of a normal beyond the table throws a TypeError', ( assert ) => {

				[ 162, 200, 255 ].forEach( ( n ) => {

					const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 0, 0, 0, 0, 0 ]], frames: [ { name: 'a', vertices: [[ 1, 2, 3, n ]] } ] } );
					const { thrown } = run( () => new MD2Loader().parse( file ) );

					assert.strictEqual( thrown instanceof TypeError, true, 'the normal ' + n );

				} );

				// a vertex that no triangle uses has a normal as well

				const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 0, 0, 0, 0, 0 ]], frames: [ { name: 'a', vertices: [[ 1, 2, 3, 0 ], [ 1, 2, 3, 255 ]] } ] } );

				assert.strictEqual( run( () => new MD2Loader().parse( file ) ).thrown instanceof TypeError, true, 'in a vertex of the file that is not used' );

			} );

			QUnit.test( 'parse() - the corners of the triangles use the vertices and the texture coordinates by their own indices', ( assert ) => {

				const vertices = [[ 0, 0, 0, 5 ], [ 1, 0, 0, 5 ], [ 0, 1, 0, 5 ], [ 0, 0, 1, 5 ]];
				const st = [[ 0, 0 ], [ 16, 0 ], [ 0, 8 ], [ 16, 8 ], [ 8, 4 ]];

				// the same vertices with other texture coordinates, and the other way round

				const file = createFile( {
					skinwidth: 16, skinheight: 8, st,
					triangles: [[ 0, 1, 2, 4, 3, 2 ], [ 3, 3, 3, 0, 1, 4 ], [ 1, 0, 0, 3, 3, 3 ]],
					frames: [ { name: 'a', vertices } ]
				} );

				const geometry = new MD2Loader().parse( file );

				assert.deepEqual( Array.from( geometry.attributes.position.array ), [ 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0 ], 'the vertices of the corners' );
				assert.deepEqual( Array.from( geometry.attributes.uv.array ), [ 0.5, 0.5, 1, 0, 0, 0, 0, 1, 1, 1, 0.5, 0.5, 1, 0, 1, 0, 1, 0 ], 'the texture coordinates of the corners' );

			} );

			QUnit.test( 'parse() - an index that is out of range gives NaN', ( assert ) => {

				const vertices = [[ 1, 2, 3, 0 ], [ 4, 5, 6, 0 ]];

				// vertices 2 and 65535 and texture coordinates 1 and 40000 do not exist

				const file = createFile( {
					st: [[ 0, 0 ]],
					triangles: [[ 0, 2, 65535, 0, 1, 40000 ]],
					frames: [ { name: 'a', vertices }, { name: 'b', vertices } ]
				} );

				const geometry = new MD2Loader().parse( file );

				assert.deepEqual( Array.from( geometry.attributes.position.array ).map( String ), [ '1', '3', '2', 'NaN', 'NaN', 'NaN', 'NaN', 'NaN', 'NaN' ], 'the positions' );
				assert.deepEqual( Array.from( geometry.attributes.normal.array ).map( String ), [ String( Math.fround( - 0.525731 ) ), String( Math.fround( 0.850651 ) ), '0', 'NaN', 'NaN', 'NaN', 'NaN', 'NaN', 'NaN' ], 'the normals' );
				assert.deepEqual( Array.from( geometry.attributes.uv.array ).map( String ), [ '0', '1', 'NaN', 'NaN', 'NaN', 'NaN' ], 'the texture coordinates' );
				assert.deepEqual( Array.from( geometry.morphAttributes.position[ 1 ].array ).map( String ), [ '1', '3', '2', 'NaN', 'NaN', 'NaN', 'NaN', 'NaN', 'NaN' ], 'the positions of a morph target' );

			} );

			QUnit.test( 'parse() - a file without vertices, triangles or texture coordinates', ( assert ) => {

				// no vertices: the corners have no position, and the frames no morph target

				let file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 1, 2, 0, 0, 0 ]], frames: [ { name: 'a', vertices: [] }, { name: 'b', vertices: [] } ] } );
				let geometry = new MD2Loader().parse( file );

				assert.strictEqual( geometry.attributes.position.count, 3, 'the 3 corners of the triangle' );
				assert.strictEqual( Array.from( geometry.attributes.position.array ).every( Number.isNaN ), true, 'have no position' );
				assert.strictEqual( Array.from( geometry.attributes.normal.array ).every( Number.isNaN ), true, 'have no normal' );
				assert.strictEqual( geometry.morphAttributes.position.length, 0, 'no morph target for the positions' );
				assert.strictEqual( geometry.morphAttributes.normal.length, 0, 'no morph target for the normals' );

				// no triangles: no corners, but morph targets that have no values

				file = createFile( { st: [[ 0, 0 ]], triangles: [], frames: [ { name: 'a', vertices: [[ 1, 2, 3, 0 ]] }, { name: 'b', vertices: [[ 1, 2, 3, 0 ]] } ] } );
				geometry = new MD2Loader().parse( file );

				assert.strictEqual( geometry.attributes.position.count, 0, 'no corner' );
				assert.strictEqual( geometry.attributes.position.array.length, 0, 'no position' );
				assert.strictEqual( geometry.attributes.uv.count, 0, 'no texture coordinate' );
				assert.strictEqual( geometry.morphAttributes.position.length, 2, 'a morph target for each frame' );
				assert.strictEqual( geometry.morphAttributes.position[ 1 ].count, 0, 'without values' );
				assert.strictEqual( geometry.morphAttributes.position[ 1 ].name, 'b', 'with the name of the frame' );

				// no texture coordinates: the corners have none

				file = createFile( { st: [], triangles: [[ 0, 0, 0, 0, 0, 0 ]], frames: [ { name: 'a', vertices: [[ 1, 2, 3, 0 ]] } ] } );
				geometry = new MD2Loader().parse( file );

				assert.strictEqual( Array.from( geometry.attributes.uv.array ).every( Number.isNaN ), true, 'no texture coordinate' );
				assert.strictEqual( geometry.attributes.uv.array.length, 6, 'for each of the 3 corners' );

			} );

			QUnit.test( 'parse() - a file with one frame has all of its vertices', ( assert ) => {

				// the vertices are most of the bytes of a model without an animation

				const vertices = [];

				for ( let i = 0; i < 300; i ++ ) vertices.push( [ i % 256, ( i * 7 ) % 256, ( i * 13 ) % 256, i % 162 ] );

				const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 299, 298, 297, 0, 0, 0 ], [ 150, 1, 0, 0, 0, 0 ]], frames: [ { name: 'a', vertices } ] } );
				const geometry = new MD2Loader().parse( file );

				const expected = [];

				[ 299, 298, 297, 150, 1, 0 ].forEach( ( i ) => expected.push( vertices[ i ][ 0 ], vertices[ i ][ 2 ], vertices[ i ][ 1 ] ) );

				assert.deepEqual( Array.from( geometry.attributes.position.array ), expected, 'the first and the last vertices' );
				assert.strictEqual( file.byteLength, 68 + 4 + 24 + 40 + 1200, 'the vertices are 1,200 of the 1,336 bytes of the file' );

			} );

			QUnit.test( 'parse() - a file without frames throws a TypeError', ( assert ) => {

				const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 0, 0, 0, 0, 0 ]], frames: [], numVertices: 1 } );

				assert.strictEqual( run( () => new MD2Loader().parse( file ) ).thrown instanceof TypeError, true, 'the first frame is the geometry' );

			} );

			QUnit.test( 'parse() - a file that is not an MD2 file, or that is corrupted, gives an error message and no geometry', ( assert ) => {

				const frames = [ { name: 'a', vertices: [[ 1, 2, 3, 0 ]] } ];
				const cases = [
					[ { ident: 844121160 }, 'Not a valid MD2 file' ],
					[ { version: 7 }, 'Not a valid MD2 file' ],
					[ { version: 9 }, 'Not a valid MD2 file' ],
					[ { ident: 0, version: 0 }, 'Not a valid MD2 file' ],
					[ { offset_end: 1 }, 'Corrupted MD2 file' ],
					[ { offset_end: 68 + 4 + 12 + 44 + 1 }, 'Corrupted MD2 file' ],
					[ { offset_end: 68 + 4 + 12 + 44 - 1 }, 'Corrupted MD2 file' ],
					[ { ident: 1, offset_end: 1 }, 'Not a valid MD2 file' ]
				];

				cases.forEach( ( [ header, message ] ) => {

					const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 0, 0, 0, 0, 0 ]], frames, header } );
					const { result, thrown, log } = run( () => new MD2Loader().parse( file ) );

					assert.strictEqual( result, undefined, JSON.stringify( header ) + ': no geometry' );
					assert.strictEqual( thrown, null, JSON.stringify( header ) + ': no error' );
					assert.deepEqual( log, [ 'error: ' + message ], JSON.stringify( header ) + ': the message' );

				} );

			} );

			QUnit.test( 'parse() - a file that has fewer bytes than its header says throws a RangeError', ( assert ) => {

				const vertices = [];
				for ( let i = 0; i < 6; i ++ ) vertices.push( [ i, i, i, i ] );

				const spec = { st: [[ 0, 0 ], [ 8, 8 ]], triangles: [[ 0, 1, 2, 0, 1, 0 ], [ 3, 4, 5, 1, 1, 1 ]], frames: [ { name: 'a1', vertices }, { name: 'a2', vertices }, { name: 'a3', vertices } ] };
				const length = createFile( spec ).byteLength;

				// every length from the end of the header to the length of the file

				let thrown = 0, total = 0;

				for ( let end = 68; end < length; end ++ ) {

					const result = run( () => new MD2Loader().parse( createFile( Object.assign( { end }, spec ) ) ) );

					total ++;

					if ( result.thrown instanceof RangeError ) thrown ++;
					else assert.strictEqual( result.thrown, 'a RangeError', 'a file of ' + end + ' bytes: ' + result.thrown );

				}

				assert.strictEqual( thrown, total, 'a RangeError for each of the ' + total + ' lengths' );

				// counts that are more than the file has, 2147483647 vertices need no memory before the file is read

				[ 'num_vertices', 'num_st', 'num_tris', 'num_frames' ].forEach( ( name ) => {

					[ 1000, 65536, 100000000, 2147483647 ].forEach( ( count ) => {

						const file = createFile( Object.assign( { header: { [ name ]: count } }, spec ) );
						const result = run( () => new MD2Loader().parse( file ) );

						assert.strictEqual( result.thrown instanceof RangeError, true, name + ' ' + count + ': ' + result.thrown );

					} );

				} );

			} );

			QUnit.test( 'parse() - a negative count is no data', ( assert ) => {

				const vertices = [[ 1, 2, 3, 0 ], [ 4, 5, 6, 0 ], [ 7, 8, 9, 0 ]];
				const spec = { st: [[ 0, 0 ]], triangles: [[ 0, 1, 2, 0, 0, 0 ]], frames: [ { name: 'a1', vertices }, { name: 'a2', vertices } ] };

				// vertices: the frames have none, the geometry has NaN as the positions

				let geometry = new MD2Loader().parse( createFile( Object.assign( { header: { num_vertices: - 1 } }, spec ) ) );

				assert.strictEqual( geometry.attributes.position.count, 3, '3 corners' );
				assert.strictEqual( Array.from( geometry.attributes.position.array ).every( Number.isNaN ), true, 'without positions' );
				assert.strictEqual( geometry.morphAttributes.position.length, 0, 'without morph targets' );

				// triangles and texture coordinates

				geometry = new MD2Loader().parse( createFile( Object.assign( { header: { num_tris: - 7 } }, spec ) ) );

				assert.strictEqual( geometry.attributes.position.count, 0, 'no triangle' );
				assert.strictEqual( geometry.morphAttributes.position.length, 2, 'the frames are read' );

				geometry = new MD2Loader().parse( createFile( Object.assign( { header: { num_st: - 2147483648 } }, spec ) ) );

				assert.strictEqual( Array.from( geometry.attributes.uv.array ).every( Number.isNaN ), true, 'no texture coordinate' );

				// frames

				assert.strictEqual( run( () => new MD2Loader().parse( createFile( Object.assign( { header: { num_frames: - 1 } }, spec ) ) ) ).thrown instanceof TypeError, true, 'no frame' );

			} );

			QUnit.test( 'parse() - every attribute has an array and a buffer of its own', ( assert ) => {

				const vertices = [[ 1, 2, 3, 0 ], [ 4, 5, 6, 5 ], [ 7, 8, 9, 32 ]];
				const file = createFile( { st: [[ 0, 0 ]], triangles: [[ 0, 1, 2, 0, 0, 0 ], [ 2, 1, 0, 0, 0, 0 ]], frames: [ { name: 'a1', vertices }, { name: 'a2', vertices }, { name: 'a3', vertices } ] } );

				const geometry = new MD2Loader().parse( file );
				const second = new MD2Loader().parse( file );

				const attributes = [ ...Object.values( geometry.attributes ), ...geometry.morphAttributes.position, ...geometry.morphAttributes.normal ];
				const buffers = new Set();

				attributes.forEach( ( attribute ) => {

					assert.strictEqual( attribute.array.constructor, Float32Array, 'a Float32Array' );
					assert.strictEqual( attribute.array.byteOffset, 0, 'at the start of its buffer' );
					assert.strictEqual( attribute.array.buffer.byteLength, attribute.array.byteLength, 'and as long as its buffer' );
					assert.strictEqual( attribute.array.buffer === file, false, 'not the buffer of the file' );
					buffers.add( attribute.array.buffer );

				} );

				assert.strictEqual( buffers.size, attributes.length, 'no buffer is shared (' + attributes.length + ' attributes)' );

				// a change of one geometry changes no other

				const before = Array.from( second.morphAttributes.position[ 1 ].array );

				geometry.morphAttributes.position[ 1 ].array.fill( 123 );
				geometry.attributes.position.array.fill( 123 );

				assert.deepEqual( Array.from( second.morphAttributes.position[ 1 ].array ), before, 'a second parse is not changed' );
				assert.deepEqual( Array.from( geometry.morphAttributes.position[ 0 ].array ), Array.from( second.morphAttributes.position[ 0 ].array ), 'the other morph targets are not changed' );
				assert.strictEqual( geometry.morphAttributes.position[ 0 ].array.some( ( value ) => value === 123 ), false, 'the first morph target is not the geometry' );

			} );

			QUnit.test( 'parse() - the same as before for random files, valid and not', ( assert ) => {

				const random = createRandom( 11 );

				let valid = 0, invalid = 0, threw = 0, failures = 0;

				for ( let i = 0; i < 600; i ++ ) {

					const buffer = createRandomFile( random );
					const difference = compareWithReference( buffer );

					if ( difference !== null ) {

						failures ++;
						if ( failures <= 3 ) assert.strictEqual( difference, null, 'file ' + i );

					}

					const { result, thrown } = run( () => new MD2Loader().parse( buffer ) );

					if ( thrown !== null ) threw ++;
					else if ( result === undefined ) invalid ++;
					else valid ++;

				}

				assert.strictEqual( failures, 0, '600 files' );
				assert.ok( valid > 300 && invalid > 20 && threw > 20, 'the files are results (' + valid + '), not an MD2 file (' + invalid + ') and errors (' + threw + ')' );

			} );

			QUnit.test( 'parse() - the same as before for the frames of a large model', ( assert ) => {

				// 200 frames of 300 vertices and 1,000 triangles, as the models of the examples

				const random = createRandom( 5 );
				const numVertices = 300;
				const frames = [];

				for ( let f = 0; f < 200; f ++ ) {

					const vertices = [];

					for ( let j = 0; j < numVertices; j ++ ) vertices.push( [ Math.floor( random() * 256 ), Math.floor( random() * 256 ), Math.floor( random() * 256 ), Math.floor( random() * 162 ) ] );

					frames.push( { name: 'frame' + String( f ).padStart( 3, '0' ), scale: [ 0.05, 0.06, 0.07 ], translation: [ - 12.5, - 10.25, - 20.125 ], vertices } );

				}

				const triangles = [];

				for ( let t = 0; t < 1000; t ++ ) triangles.push( [ Math.floor( random() * numVertices ), Math.floor( random() * numVertices ), Math.floor( random() * numVertices ), Math.floor( random() * 100 ), Math.floor( random() * 100 ), Math.floor( random() * 100 ) ] );

				const st = [];

				for ( let s = 0; s < 100; s ++ ) st.push( [ Math.floor( random() * 256 ), Math.floor( random() * 256 ) ] );

				const buffer = createFile( { skinwidth: 256, skinheight: 256, st, triangles, frames } );

				assert.strictEqual( compareWithReference( buffer ), null, 'the same geometry and clips' );

				const geometry = new MD2Loader().parse( buffer );

				assert.strictEqual( geometry.morphAttributes.position.length, 200, '200 morph targets' );
				assert.strictEqual( geometry.morphAttributes.position[ 199 ].count, 3000, 'of 3,000 corners' );
				assert.strictEqual( geometry.animations.length, 1, 'one clip' );
				assert.strictEqual( geometry.animations[ 0 ].tracks.length, 200, 'with a track for each frame' );

			} );

		} );

	} );

} );
