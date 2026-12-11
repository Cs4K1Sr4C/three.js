// node equiv-raycast.mjs <baselineRoot> <candidateRoot> [rays=1500]
// Builds identical scenes (same seeded data) in two copies of the library and compares the raycast results bit for bit.
const [ , , rootA, rootB, raysArg ] = process.argv;
const RAYS = parseInt( raysArg || '1500' );

const A = await import( rootA + '/src/Three.Core.js' );
const B = await import( rootB + '/src/Three.Core.js' );

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }

// ---------------------------------------------------------------- scene specs (library independent)

function sphereSpec() {

	// a UV sphere with positions, normals, uvs, two uv sets, an index and two groups
	const w = 40, h = 28;
	const n = ( w + 1 ) * ( h + 1 );
	const position = new Float32Array( n * 3 ), normal = new Float32Array( n * 3 ), uv = new Float32Array( n * 2 ), uv1 = new Float32Array( n * 2 );
	let k = 0;

	for ( let y = 0; y <= h; y ++ ) for ( let x = 0; x <= w; x ++ ) {

		const u = x / w, v = y / h;
		const px = - Math.cos( u * Math.PI * 2 ) * Math.sin( v * Math.PI ), py = Math.cos( v * Math.PI ), pz = Math.sin( u * Math.PI * 2 ) * Math.sin( v * Math.PI );
		position.set( [ px, py, pz ], k * 3 ); normal.set( [ px, py, pz ], k * 3 ); uv.set( [ u, 1 - v ], k * 2 ); uv1.set( [ v, u ], k * 2 ); k ++;

	}

	const index = [];
	for ( let y = 0; y < h; y ++ ) for ( let x = 0; x < w; x ++ ) {

		const a = y * ( w + 1 ) + x, b = a + 1, c = a + ( w + 1 ), d = c + 1;
		index.push( a, c, b, b, c, d );

	}

	return { position, normal, uv, uv1, index: Uint32Array.from( index ), groups: [ [ 0, index.length / 2, 0 ], [ index.length / 2, index.length / 2, 1 ] ], radius: 1 };

}

function soupSpec( triangles, seed, indexed = false ) {

	// random triangles in [-1,1]^3 (optionally with a shuffled index)
	const r = lcg( seed );
	const position = new Float32Array( triangles * 9 );
	for ( let i = 0; i < position.length; i ++ ) position[ i ] = ( r() - 0.5 ) * 2;
	if ( ! indexed ) return { position, radius: 1.8 };

	const index = Array.from( { length: triangles * 3 }, ( v, i ) => i );
	for ( let i = index.length - 1; i > 0; i -- ) { const j = Math.floor( r() * ( i + 1 ) ); [ index[ i ], index[ j ] ] = [ index[ j ], index[ i ] ]; }
	return { position, index: Uint32Array.from( index ), radius: 1.8 };

}

// ---------------------------------------------------------------- instantiation in one library

function positionAttribute( T, kind, f32, itemSize = 3 ) {

	switch ( kind ) {

		case 'f32': return new T.Float32BufferAttribute( f32.slice(), itemSize );
		case 'f32n': return new T.BufferAttribute( f32.slice(), itemSize, true );
		case 'f64': return new T.BufferAttribute( Float64Array.from( f32 ), itemSize );
		case 'i16n': return new T.BufferAttribute( Int16Array.from( f32, v => Math.round( v * 32767 / 2 ) ), itemSize, true );
		case 'u16n': return new T.BufferAttribute( Uint16Array.from( f32, v => Math.round( ( v / 4 + 0.5 ) * 65535 ) ), itemSize, true );
		case 'i8n': return new T.BufferAttribute( Int8Array.from( f32, v => Math.round( v * 127 / 2 ) ), itemSize, true );
		case 'f16': return new T.Float16BufferAttribute( f32.slice(), itemSize );
		case 'itl': {

			const count = f32.length / itemSize, stride = itemSize + 3, data = new Float32Array( count * stride );
			for ( let i = 0; i < count; i ++ ) for ( let j = 0; j < itemSize; j ++ ) data[ i * stride + 3 + j ] = f32[ i * itemSize + j ];
			return new T.InterleavedBufferAttribute( new T.InterleavedBuffer( data, stride ), itemSize, 3 );

		}
		default: throw new Error( kind );

	}

}

function indexAttribute( T, kind, indices ) {

	switch ( kind ) {

		case 'u32': return new T.Uint32BufferAttribute( Uint32Array.from( indices ), 1 );
		case 'u16': return new T.Uint16BufferAttribute( Uint16Array.from( indices ), 1 );
		case 'u8': return new T.BufferAttribute( Uint8Array.from( indices ), 1 );
		case 'i32': return new T.BufferAttribute( Int32Array.from( indices ), 1 );
		case 'f32': return new T.BufferAttribute( Float32Array.from( indices ), 1 );
		case 'u16n': return new T.BufferAttribute( Uint16Array.from( indices ), 1, true );
		default: throw new Error( kind );

	}

}

// ---------------------------------------------------------------- the cases

const sphere = sphereSpec();
const soup = soupSpec( 600, 7 );
const smallSoup = soupSpec( 80, 11, true );

function meshGeometry( T, c ) {

	const base = c.spec;
	const g = new T.BufferGeometry();
	g.setAttribute( 'position', positionAttribute( T, c.kind || 'f32', base.position, c.itemSize || 3 ) );
	if ( base.normal && c.attributes !== false ) { g.setAttribute( 'normal', new T.Float32BufferAttribute( base.normal.slice(), 3 ) ); g.setAttribute( 'uv', new T.Float32BufferAttribute( base.uv.slice(), 2 ) ); g.setAttribute( 'uv1', new T.Float32BufferAttribute( base.uv1.slice(), 2 ) ); }

	if ( base.index ) {

		let idx = Array.from( base.index );
		if ( c.badIndex ) { for ( let i = 0; i < idx.length; i += 97 ) idx[ i ] = 1e5; }
		if ( c.index !== 'none' ) g.setIndex( indexAttribute( T, c.index || 'u32', idx ) );

	}

	if ( base.groups && c.groups !== false ) for ( const gr of base.groups ) g.addGroup( gr[ 0 ], gr[ 1 ], gr[ 2 ] );
	if ( c.drawRange ) g.setDrawRange( c.drawRange[ 0 ], c.drawRange[ 1 ] );

	if ( c.morph ) {

		const rr = lcg( 99 ), m = base.position.map( v => c.morphRelative ? ( rr() - 0.5 ) * 0.2 : v + ( rr() - 0.5 ) * 0.2 );
		g.morphAttributes.position = [ new T.Float32BufferAttribute( m, 3 ) ];
		g.morphTargetsRelative = !! c.morphRelative;

	}

	return g;

}

function buildMesh( T, c ) {

	const g = meshGeometry( T, c );
	const materials = c.groups === false || ! c.spec.groups ? new T.MeshBasicMaterial( { side: c.side ?? T.DoubleSide } ) : [ new T.MeshBasicMaterial( { side: c.side ?? T.DoubleSide } ), new T.MeshBasicMaterial( { side: c.side ?? T.DoubleSide } ) ];
	let mesh;

	if ( c.skinned ) {

		const b0 = new T.Bone(), b1 = new T.Bone(); b1.position.y = 0.5; b0.add( b1 );
		const n = g.attributes.position.count;
		const si = new Uint16Array( n * 4 ), sw = new Float32Array( n * 4 );
		for ( let i = 0; i < n; i ++ ) { const y = g.attributes.position.getY( i ); const wgt = Math.min( 1, Math.max( 0, ( y + 1 ) / 2 ) ); si.set( [ 0, 1, 0, 0 ], i * 4 ); sw.set( [ 1 - wgt, wgt, 0, 0 ], i * 4 ); }
		g.setAttribute( 'skinIndex', new T.Uint16BufferAttribute( si, 4 ) ); g.setAttribute( 'skinWeight', new T.Float32BufferAttribute( sw, 4 ) );
		mesh = new T.SkinnedMesh( g, materials );
		mesh.add( b0 ); mesh.bind( new T.Skeleton( [ b0, b1 ] ) );
		b1.rotation.z = 0.7; b1.position.x = 0.1;

	} else {

		mesh = new T.Mesh( g, materials );

	}

	if ( c.morph && c.influences !== false ) mesh.morphTargetInfluences = [ 0.5 ];
	if ( c.morph && c.influences === false ) mesh.morphTargetInfluences = undefined;

	mesh.position.set( 0.3, - 0.2, 0.1 ); mesh.rotation.set( 0.4, 0.8, 0.1 ); mesh.scale.set( 1.3, 0.9, 1.1 );
	mesh.updateMatrixWorld( true );
	return mesh;

}

function buildPoints( T, c ) {

	const base = c.spec;
	const g = new T.BufferGeometry();
	g.setAttribute( 'position', positionAttribute( T, c.kind || 'f32', base.position, c.itemSize || 3 ) );
	const count = g.attributes.position.count;

	if ( c.index ) {

		const r = lcg( 5 ), idx = []; for ( let i = 0; i < count * 2; i ++ ) idx.push( Math.floor( r() * count ) );
		if ( c.badIndex ) for ( let i = 0; i < idx.length; i += 53 ) idx[ i ] = 1e5;
		g.setIndex( indexAttribute( T, c.index, idx ) );

	}

	if ( c.drawRange ) g.setDrawRange( c.drawRange[ 0 ], c.drawRange[ 1 ] );
	const o = new T.Points( g, new T.PointsMaterial() );
	o.position.set( 0.3, - 0.2, 0.1 ); o.rotation.set( 0.4, 0.8, 0.1 ); o.scale.set( 1.3, 0.9, 1.1 ); o.updateMatrixWorld( true );
	return o;

}

function buildLine( T, c ) {

	const base = c.spec;
	const g = new T.BufferGeometry();
	g.setAttribute( 'position', positionAttribute( T, c.kind || 'f32', base.position, c.itemSize || 3 ) );
	const count = g.attributes.position.count;

	if ( c.index ) {

		const r = lcg( 6 ), idx = []; for ( let i = 0; i < count * 2; i ++ ) idx.push( Math.floor( r() * count ) );
		if ( c.badIndex ) for ( let i = 0; i < idx.length; i += 53 ) idx[ i ] = 1e5;
		g.setIndex( indexAttribute( T, c.index, idx ) );

	}

	if ( c.drawRange ) g.setDrawRange( c.drawRange[ 0 ], c.drawRange[ 1 ] );
	const Ctor = c.type === 'segments' ? T.LineSegments : c.type === 'loop' ? T.LineLoop : T.Line;
	const o = new Ctor( g, new T.LineBasicMaterial() );
	o.position.set( 0.3, - 0.2, 0.1 ); o.rotation.set( 0.4, 0.8, 0.1 ); o.scale.set( 1.3, 0.9, 1.1 ); o.updateMatrixWorld( true );
	return o;

}

const cases = [];
const mesh = ( name, c ) => cases.push( { name: 'Mesh ' + name, build: buildMesh, cls: 'mesh', ...c } );
const points = ( name, c ) => cases.push( { name: 'Points ' + name, build: buildPoints, cls: 'points', ...c } );
const line = ( name, c ) => cases.push( { name: 'Line ' + name, build: buildLine, cls: 'line', ...c } );

mesh( 'sphere f32 u32 groups', { spec: sphere } );
mesh( 'sphere f32 u16', { spec: sphere, index: 'u16' } );
mesh( 'small soup indexed u8', { spec: smallSoup, index: 'u8' } );
mesh( 'small soup indexed u16', { spec: smallSoup, index: 'u16' } );
mesh( 'sphere f32 front side', { spec: sphere, side: 0 } );
mesh( 'sphere f32 back side', { spec: sphere, side: 1 } );
mesh( 'sphere f32 normalized flag on positions', { spec: sphere, kind: 'f32n' } );
mesh( 'sphere f64', { spec: sphere, kind: 'f64' } );
mesh( 'sphere i16n', { spec: sphere, kind: 'i16n' } );
mesh( 'sphere u16n', { spec: sphere, kind: 'u16n' } );
mesh( 'sphere i8n', { spec: sphere, kind: 'i8n' } );
mesh( 'sphere f16', { spec: sphere, kind: 'f16' } );
mesh( 'sphere interleaved', { spec: sphere, kind: 'itl' } );
mesh( 'sphere index i32', { spec: sphere, index: 'i32' } );
mesh( 'sphere index f32', { spec: sphere, index: 'f32' } );
mesh( 'sphere index normalized u16', { spec: sphere, index: 'u16n' } );
mesh( 'sphere bad index (out of range)', { spec: sphere, badIndex: true } );
mesh( 'sphere draw range', { spec: sphere, drawRange: [ 300, 1500 ] } );
mesh( 'sphere draw range, no groups', { spec: sphere, drawRange: [ 300, 1500 ], groups: false } );
mesh( 'sphere no attributes (position only)', { spec: sphere, attributes: false } );
mesh( 'sphere morph absolute', { spec: sphere, morph: true } );
mesh( 'sphere morph relative', { spec: sphere, morph: true, morphRelative: true } );
mesh( 'sphere morph without influences', { spec: sphere, morph: true, influences: false } );
mesh( 'sphere skinned', { spec: sphere, skinned: true } );
mesh( 'sphere position itemSize 2', { spec: { ...sphere, position: sphere.position.filter( ( v, i ) => i % 3 !== 2 ) }, itemSize: 2 } );
mesh( 'soup non-indexed f32', { spec: soup } );
mesh( 'soup non-indexed f64', { spec: soup, kind: 'f64' } );
mesh( 'soup non-indexed i16n', { spec: soup, kind: 'i16n' } );
mesh( 'soup non-indexed interleaved', { spec: soup, kind: 'itl' } );
mesh( 'soup non-indexed draw range', { spec: soup, drawRange: [ 30, 900 ] } );

points( 'f32', { spec: soup } );
points( 'f32 indexed u32', { spec: soup, index: 'u32' } );
points( 'f32 indexed u16', { spec: soup, index: 'u16' } );
points( 'f32 indexed bad', { spec: soup, index: 'u32', badIndex: true } );
points( 'f32 indexed normalized', { spec: soup, index: 'u16n' } );
points( 'f32 draw range', { spec: soup, drawRange: [ 100, 700 ] } );
points( 'f32 indexed draw range', { spec: soup, index: 'u32', drawRange: [ 100, 700 ] } );
points( 'f64', { spec: soup, kind: 'f64' } );
points( 'i16n', { spec: soup, kind: 'i16n' } );
points( 'u16n', { spec: soup, kind: 'u16n' } );
points( 'interleaved', { spec: soup, kind: 'itl' } );
points( 'itemSize 2', { spec: { position: soup.position.filter( ( v, i ) => i % 3 !== 2 ), radius: 1.8 }, itemSize: 2 } );

for ( const type of [ 'line', 'segments', 'loop' ] ) {

	line( type + ' f32', { spec: soup, type } );
	line( type + ' f32 indexed u32', { spec: soup, type, index: 'u32' } );
	line( type + ' f32 indexed u16', { spec: soup, type, index: 'u16' } );
	line( type + ' f32 indexed bad', { spec: soup, type, index: 'u32', badIndex: true } );
	line( type + ' f32 draw range', { spec: soup, type, drawRange: [ 100, 701 ] } );
	line( type + ' f32 indexed draw range', { spec: soup, type, index: 'u32', drawRange: [ 100, 701 ] } );
	line( type + ' f64', { spec: soup, type, kind: 'f64' } );
	line( type + ' i16n', { spec: soup, type, kind: 'i16n' } );
	line( type + ' interleaved', { spec: soup, type, kind: 'itl' } );

}

// ---------------------------------------------------------------- comparison

function snap( v, seen = new Set() ) {

	if ( typeof v === 'number' ) return Object.is( v, - 0 ) ? '-0' : Number.isNaN( v ) ? 'NaN' : v;
	if ( v === null || v === undefined || typeof v === 'string' || typeof v === 'boolean' ) return v === undefined ? 'undefined' : v;
	if ( v.isObject3D ) return 'object:' + v.type;
	if ( Array.isArray( v ) ) return v.map( x => snap( x, seen ) );
	const out = {};
	for ( const k of Object.keys( v ).sort() ) out[ k ] = snap( v[ k ], seen );
	return out;

}

function rays( T, c, seed ) {

	const r = lcg( seed ), out = [];
	for ( let i = 0; i < RAYS; i ++ ) {

		// a random origin on a sphere and a direction towards a random point near the object
		const u = r() * 2 - 1, phi = r() * Math.PI * 2, s = Math.sqrt( 1 - u * u ), d = 3 + r() * 2;
		const origin = new T.Vector3( s * Math.cos( phi ) * d, u * d, s * Math.sin( phi ) * d );
		const target = new T.Vector3( ( r() - 0.5 ) * 2, ( r() - 0.5 ) * 2, ( r() - 0.5 ) * 2 );
		const rc = new T.Raycaster( origin, target.sub( origin ).normalize() );
		if ( r() < 0.15 ) rc.far = 3 + r() * 2;
		if ( r() < 0.15 ) rc.near = 2 + r() * 2;
		rc.params.Points.threshold = 0.02 + r() * 0.1;
		rc.params.Line.threshold = 0.02 + r() * 0.1;
		out.push( rc );

	}

	return out;

}

let failed = 0, totalHits = 0, rowsPrinted = 0;

for ( const c of cases ) {

	const oa = c.build( A, c ), ob = c.build( B, c );
	const ra = rays( A, c, 123 ), rb = rays( B, c, 123 );
	let hits = 0, mismatches = 0, first = null;

	for ( let i = 0; i < ra.length; i ++ ) {

		let sa, sb;
		try { sa = JSON.stringify( snap( ra[ i ].intersectObject( oa, false ) ) ); } catch ( e ) { sa = 'throw:' + e.constructor.name + ':' + e.message; }
		try { sb = JSON.stringify( snap( rb[ i ].intersectObject( ob, false ) ) ); } catch ( e ) { sb = 'throw:' + e.constructor.name + ':' + e.message; }
		if ( sa !== '[]' ) hits ++;
		if ( sa !== sb ) { mismatches ++; if ( first === null ) first = { i, a: sa.slice( 0, 300 ), b: sb.slice( 0, 300 ) }; }

	}

	totalHits += hits;
	console.log( ( mismatches === 0 ? 'ok   ' : 'FAIL ' ) + c.name.padEnd( 48 ) + ' rays ' + ra.length + ' with hits ' + String( hits ).padStart( 5 ) + ( mismatches ? '  mismatches ' + mismatches + '  first ' + JSON.stringify( first ) : '' ) );
	if ( mismatches ) failed ++;
	rowsPrinted ++;

}

console.log( `\n${rowsPrinted} cases, ${failed} failed, ${totalHits} rays with hits in total` );
process.exit( failed ? 1 : 0 );
