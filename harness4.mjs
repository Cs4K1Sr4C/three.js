// node --expose-gc --allow-natives-syntax --min-semi-space-size=64 --max-semi-space-size=64 harness.mjs <codeRoot> <clean|polluted> <outFile> <key | --list>
// One process per operation and mode, so that the accessors of the clean runs have only seen the kinds that the operation itself uses.
import { appendFileSync } from 'node:fs';

const root = process.argv[ 2 ];
const mode = process.argv[ 3 ];
const outFile = process.argv[ 4 ];
const selector = process.argv[ 5 ];

const T = await import( root + '/src/Three.Core.js' );
const {
	Object3D, Group, Scene, Mesh, Line, Points, Sprite, Bone, PointLight, EventDispatcher, Layers, Raycaster, PerspectiveCamera, OrthographicCamera,
	BufferGeometry, BufferAttribute, Float32BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute, Int16BufferAttribute, Float16BufferAttribute,
	InterleavedBuffer, InterleavedBufferAttribute, InstancedBufferAttribute, InstancedInterleavedBuffer, InstancedBufferGeometry, GLBufferAttribute,
	Vector2, Vector3, Matrix3, Matrix4, Quaternion, Euler, Box3, Sphere, Uniform, UniformsGroup, Clock, Timer, RenderTarget, RenderTarget3D,
	MeshBasicMaterial, SphereGeometry, BoxGeometry, MathUtils, DynamicDrawUsage
} = T;

const sinkBox = { v: 0 };
const med = a => [ ...a ].sort( ( x, y ) => x - y )[ a.length >> 1 ];
const gc = () => { globalThis.gc(); globalThis.gc(); };
const mem = () => { const m = process.memoryUsage(); return m.heapUsed + m.external; };

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }
function floats( n, seed = 1, scale = 200 ) { const r = lcg( seed ); const a = new Float32Array( n ); for ( let i = 0; i < n; i ++ ) a[ i ] = ( r() - 0.5 ) * scale; return a; }
function plain( n, seed = 1 ) { const r = lcg( seed ); const a = new Array( n ); for ( let i = 0; i < n; i ++ ) a[ i ] = ( r() - 0.5 ) * 200; return a; }

const KINDS = {
	f32: () => [ Float32Array, false ], f64: () => [ Float64Array, false ], i16n: () => [ Int16Array, true ], u16n: () => [ Uint16Array, true ],
	i8n: () => [ Int8Array, true ], u8n: () => [ Uint8Array, true ]
};

function attrOf( kind, count, itemSize = 3, seed = 3 ) {

	const [ C, normalized ] = KINDS[ kind ]();
	const n = count * itemSize;
	const a = new C( n );
	const r = lcg( seed );
	for ( let i = 0; i < n; i ++ ) a[ i ] = normalized ? ( C === Int16Array ? ( r() * 65535 - 32768 ) | 0 : C === Uint16Array ? ( r() * 65535 ) | 0 : C === Int8Array ? ( r() * 255 - 128 ) | 0 : ( r() * 255 ) | 0 ) : ( r() - 0.5 ) * 200;
	return new BufferAttribute( a, itemSize, normalized );

}

function interleavedOf( count, stride = 8, offset = 0, itemSize = 3 ) {

	const data = new InterleavedBuffer( floats( count * stride, 5 ), stride );
	return new InterleavedBufferAttribute( data, itemSize, offset );

}

// indexed grid with position, normal and uv (w x h quads)
function grid( w, h, U32 = true ) {

	const nx = w + 1, ny = h + 1, n = nx * ny;
	const p = new Float32Array( n * 3 ), nr = new Float32Array( n * 3 ), uv = new Float32Array( n * 2 );
	const r = lcg( 9 );
	for ( let y = 0; y < ny; y ++ ) for ( let x = 0; x < nx; x ++ ) {

		const i = y * nx + x;
		p[ i * 3 ] = x; p[ i * 3 + 1 ] = y; p[ i * 3 + 2 ] = r() * 0.5;
		nr[ i * 3 + 2 ] = 1;
		uv[ i * 2 ] = x / w; uv[ i * 2 + 1 ] = y / h;

	}

	const idx = new ( U32 ? Uint32Array : Uint16Array )( w * h * 6 );
	let k = 0;
	for ( let y = 0; y < h; y ++ ) for ( let x = 0; x < w; x ++ ) {

		const a = y * nx + x, b = a + 1, c = a + nx, d = c + 1;
		idx[ k ++ ] = a; idx[ k ++ ] = c; idx[ k ++ ] = b; idx[ k ++ ] = b; idx[ k ++ ] = c; idx[ k ++ ] = d;

	}

	const g = new BufferGeometry();
	g.setAttribute( 'position', new BufferAttribute( p, 3 ) );
	g.setAttribute( 'normal', new BufferAttribute( nr, 3 ) );
	g.setAttribute( 'uv', new BufferAttribute( uv, 2 ) );
	g.setIndex( new BufferAttribute( idx, 1 ) );
	return g;

}

function makeTree( count, branching = 8, meshEvery = 0 ) {

	const geometry = meshEvery ? new BoxGeometry( 1, 1, 1 ) : null;
	const material = meshEvery ? new MeshBasicMaterial() : null;
	const root = new Group();
	const queue = [ root ];
	let made = 1, qi = 0;
	const r = lcg( 11 );
	while ( made < count ) {

		const parent = queue[ qi ++ ];
		for ( let b = 0; b < branching && made < count; b ++ ) {

			const o = ( meshEvery && made % meshEvery === 0 ) ? new Mesh( geometry, material ) : new Object3D();
			o.position.set( r(), r(), r() );
			o.rotation.set( r(), r(), r() );
			o.name = 'n' + made;
			parent.add( o );
			queue.push( o );
			made ++;

		}

	}

	return root;

}

function makeChain( depth ) {

	const root = new Group();
	let cur = root;
	for ( let i = 0; i < depth; i ++ ) { const o = new Object3D(); o.position.set( 0.01, 0.02, 0.03 ); cur.add( o ); cur = o; }
	return { root, leaf: cur };

}

// ---------------------------------------------------------------------------- registry

const OPS = [];
// run( ctx, n ) performs the operation n times and returns nothing; floor( ctx, n ) is an optional lower bound implementation
function add( id, label, make, run, o = {} ) { OPS.push( { type: 'time', id, label, make, run, ...o } ); }
function retained( id, label, factory, N = 40000, o = {} ) { OPS.push( { type: 'retained', id, label, factory, N, ...o } ); }
function repro( id, label, fn ) { OPS.push( { type: 'repro', id, label, fn } ); }
function depth( id, label, build, call ) { OPS.push( { type: 'depth', id, label, build, call } ); }

// ---------------------------------------------------------------------------- measurement

function measureTime( o, ctx, run ) {

	// calibrate
	let n = 1;
	const tm = k => { const t0 = performance.now(); run( ctx, k ); return performance.now() - t0; };
	for ( let i = 0; i < 3; i ++ ) tm( 1 );
	let t = tm( n );
	while ( t < 25 && n < ( o.maxN || 4e6 ) ) { n *= 2; t = tm( n ); }
	tm( n );
	const samples = [];
	for ( let i = 0; i < 7; i ++ ) samples.push( tm( n ) / n );
	return { n, ms: med( samples ), samples };

}

function measureBytes( ctx, run, nMax ) {

	// grow the batch (x4) while the expected allocation stays below 12 MB, so that no scavenge or external memory GC runs inside the batch
	let nB = 1;
	for ( let step = 0; step < 16; step ++ ) {

		gc(); const m0 = mem(); run( ctx, nB ); const d = mem() - m0;
		if ( d < 0 ) break;
		const est = d / nB;
		const next = Math.min( nMax, nB * 4, Math.max( 1, Math.floor( 12e6 / Math.max( est, 1 ) ) ) );
		if ( next <= nB ) break;
		nB = next;

	}

	const vals = [];
	for ( let a = 0; a < 5; a ++ ) {

		gc(); const m0 = mem(); run( ctx, nB ); const d = mem() - m0;
		if ( d >= 0 ) vals.push( d / nB );

	}

	return vals.length ? med( vals ) : null;

}

function measureRetained( o ) {

	const arr = new Array( o.N );
	gc(); const m0 = mem();
	for ( let i = 0; i < o.N; i ++ ) arr[ i ] = o.factory( i );
	gc(); const m1 = mem();
	sinkBox.v += arr.length;
	return ( m1 - m0 ) / o.N - 8; // minus the slot of the holding array

}

function pollute() {

	const order = [ Float32Array, Uint16Array, Uint32Array, Uint8Array, Int16Array, Int8Array, Float64Array ];
	const m = new Matrix4().compose( new Vector3( 1, 2, 3 ), new Quaternion().setFromEuler( new Euler( 0.3, 0.2, 0.1 ) ), new Vector3( 1.5, 1.5, 1.5 ) );
	const m3 = new Matrix3().getNormalMatrix( m );
	for ( let r = 0; r < 250; r ++ ) {

		for ( let k = 1; k < order.length; k ++ ) {

			const norm = k !== 0 && k !== 6 && k % 2 === 0;
			const a = new BufferAttribute( new order[ k ]( 3000 ), 3, norm );
			a.getX( 5 ); a.getY( 5 ); a.getZ( 5 ); a.getW( 5 ); a.setX( 5, 1 ); a.setY( 5, 1 ); a.setZ( 5, 1 ); a.setW( 5, 1 );
			a.setXY( 5, 1, 2 ); a.setXYZ( 5, 1, 2, 3 ); a.setXYZW( 5, 1, 2, 3, 4 ); a.getComponent( 5, 1 ); a.setComponent( 5, 1, 0.5 ); a.copyAt( 1, a, 2 );
			const v = new Vector3(); for ( let i = 0; i < 1000; i ++ ) v.fromBufferAttribute( a, i );
			new Box3().setFromBufferAttribute( a );
			if ( r % 5 === 0 ) { a.applyMatrix4( m ); a.applyNormalMatrix( m3 ); a.transformDirection( m ); }
			const ib = new InterleavedBuffer( new order[ k ]( 3200 ), 4 );
			const ia = new InterleavedBufferAttribute( ib, 3, 0, norm );
			ia.getX( 5 ); ia.getY( 5 ); ia.getZ( 5 ); ia.setX( 5, 1 ); ia.setXYZ( 5, 1, 2, 3 ); ia.setXY( 5, 1, 2 ); ia.setXYZW( 5, 1, 2, 3, 4 );
			for ( let i = 0; i < 300; i ++ ) v.fromBufferAttribute( ia, i );
			if ( r % 5 === 0 ) { ia.applyMatrix4( m ); ia.applyNormalMatrix( m3 ); ia.transformDirection( m ); }

		}

	}

	// loops that live inside geometry methods
	for ( let r = 0; r < 40; r ++ ) {

		for ( let k = 0; k < order.length; k ++ ) {

			const g = new BufferGeometry();
			const norm = k % 2 === 1 && k !== 6;
			g.setAttribute( 'position', new BufferAttribute( new order[ k ]( 900 ), 3, norm ) );
			g.setAttribute( 'normal', new BufferAttribute( new order[ k ]( 900 ), 3, norm ) );
			g.setAttribute( 'uv', new BufferAttribute( new order[ k ]( 600 ), 2, norm ) );
			g.setIndex( new BufferAttribute( new ( r % 2 ? Uint16Array : Uint32Array )( 600 ).map( ( _, i ) => i % 300 ), 1 ) );
			g.computeBoundingBox(); g.computeBoundingSphere(); g.toNonIndexed(); g.computeVertexNormals(); g.normalizeNormals(); g.clone();
			if ( k === 0 || k === 6 ) g.computeTangents();
			g.applyMatrix4( m );
			g.attributes.uv.applyMatrix3( m3 );

		}

	}

}

// ---------------------------------------------------------------------------- batch 2 operations (family A: UUID and raycast)
const { LineSegments, LineLoop, LineBasicMaterial, PointsMaterial } = T;

add( 'C2-ARCH-001', 'generateUUID', () => ( {} ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += MathUtils.generateUUID().length; sinkBox.v += s; } );

// grid geometry whose position attribute has the given element kind; the mesh scale restores the size of the normalized kinds
function gridKind( kind, w, h, U32 ) {

	const g = grid( w, h, U32 );
	const p = g.attributes.position.array;

	if ( kind === 'f64' ) g.setAttribute( 'position', new BufferAttribute( new Float64Array( p ), 3 ) );
	else if ( kind === 'i16n' ) g.setAttribute( 'position', new BufferAttribute( Int16Array.from( p, v => Math.round( v / 512 * 32767 ) ), 3, true ) );
	else if ( kind === 'u16n' ) g.setAttribute( 'position', new BufferAttribute( Uint16Array.from( p, v => Math.round( v / 512 * 65535 ) ), 3, true ) );
	else if ( kind === 'itl' ) {

		const n = p.length / 3, data = new Float32Array( n * 4 );
		for ( let i = 0; i < n; i ++ ) { data[ i * 4 ] = p[ i * 3 ]; data[ i * 4 + 1 ] = p[ i * 3 + 1 ]; data[ i * 4 + 2 ] = p[ i * 3 + 2 ]; }
		g.setAttribute( 'position', new InterleavedBufferAttribute( new InterleavedBuffer( data, 4 ), 3, 0 ) );

	}

	g.computeBoundingSphere(); g.computeBoundingBox();
	return g;

}

const kindScale = kind => ( kind === 'i16n' || kind === 'u16n' ) ? 512 : 1;

const meshCase = ( kind, w, h, U32, nonIndexed ) => () => {

	let g = gridKind( kind, w, h, U32 );
	if ( nonIndexed ) { g = g.toNonIndexed(); g.computeBoundingSphere(); g.computeBoundingBox(); }
	const mesh = new Mesh( g, new MeshBasicMaterial() );
	mesh.scale.setScalar( kindScale( kind ) );
	mesh.updateMatrixWorld( true );
	const rc = new Raycaster( new Vector3( w / 2 + 0.25, h / 2 + 0.25, 100 ), new Vector3( 0, 0, - 1 ) );
	return { mesh, rc };

};

const meshRun = ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.rc.intersectObject( x.mesh, false ).length; };
const triCount = ( w, h ) => w * h * 2;

for ( const kind of [ 'f32', 'f64', 'i16n', 'u16n', 'itl' ] ) {

	const sizeKey = kind === 'u16n' ? 200 : 300;
	add( 'C2-OBJ-RAY', `Mesh.raycast indexed u32 ${kind} ${triCount( sizeKey, sizeKey )} tris`, meshCase( kind, sizeKey, sizeKey, true, false ), meshRun, { per: triCount( sizeKey, sizeKey ) } );

}

add( 'C2-OBJ-RAY', 'Mesh.raycast indexed u16 f32 80000 tris', meshCase( 'f32', 200, 200, false, false ), meshRun, { per: triCount( 200, 200 ) } );
add( 'C2-OBJ-RAY', 'Mesh.raycast non-indexed f32 120000 tris', meshCase( 'f32', 245, 245, true, true ), meshRun, { per: triCount( 245, 245 ) } );
add( 'C2-OBJ-RAY', 'Mesh.raycast non-indexed i16n 120000 tris', meshCase( 'i16n', 245, 245, true, true ), meshRun, { per: triCount( 245, 245 ) } );

// groups (multi material) and a draw range
add( 'C2-OBJ-RAY', 'Mesh.raycast indexed f32 two materials 180000 tris', () => {

	const g = gridKind( 'f32', 300, 300, true ); g.addGroup( 0, 270000, 0 ); g.addGroup( 270000, 270000, 1 );
	const mesh = new Mesh( g, [ new MeshBasicMaterial(), new MeshBasicMaterial() ] ); mesh.updateMatrixWorld( true );
	return { mesh, rc: new Raycaster( new Vector3( 150.25, 150.25, 100 ), new Vector3( 0, 0, - 1 ) ) };

}, meshRun, { per: triCount( 300, 300 ) } );

// a mesh with a morph target (stays on the generic path)
add( 'C2-OBJ-RAY', 'Mesh.raycast indexed f32 with morph target 180000 tris', () => {

	const g = gridKind( 'f32', 300, 300, true );
	g.morphAttributes.position = [ new BufferAttribute( new Float32Array( g.attributes.position.array ).map( v => v + 0.1 ), 3 ) ];
	const mesh = new Mesh( g, new MeshBasicMaterial() ); mesh.morphTargetInfluences = [ 0.5 ]; mesh.updateMatrixWorld( true );
	return { mesh, rc: new Raycaster( new Vector3( 150.25, 150.25, 100 ), new Vector3( 0, 0, - 1 ) ) };

}, meshRun, { per: triCount( 300, 300 ) } );

// a Mesh that hits many triangles (every triangle: ray along the surface normal of a dense patch is not possible, so use a small dense grid and a wide pick)
add( 'C2-OBJ-RAY', 'Mesh.raycast 20x20 grid, every ray hits 2 triangles (hit path)', () => {

	const g = gridKind( 'f32', 20, 20, true ); const mesh = new Mesh( g, new MeshBasicMaterial( { side: 2 } ) ); mesh.updateMatrixWorld( true );
	return { mesh, rc: new Raycaster( new Vector3( 10.25, 10.25, 100 ), new Vector3( 0, 0, - 1 ) ) };

}, meshRun, { per: 1 } );

const lineCase = ( kind, count, indexed, Cls ) => () => {

	const n = count, a = new Float32Array( n * 3 );
	const r = lcg( 21 );
	for ( let i = 0; i < n; i ++ ) { a[ i * 3 ] = i * 0.01; a[ i * 3 + 1 ] = Math.sin( i * 0.01 ) * 5 + r() * 0.01; a[ i * 3 + 2 ] = r() * 0.01; }
	const g = new BufferGeometry();
	if ( kind === 'f32' ) g.setAttribute( 'position', new BufferAttribute( a, 3 ) );
	else if ( kind === 'i16n' ) g.setAttribute( 'position', new BufferAttribute( Int16Array.from( a, v => Math.round( v / 8192 * 32767 ) ), 3, true ) );
	if ( indexed ) { const idx = new Uint32Array( n ); for ( let i = 0; i < n; i ++ ) idx[ i ] = i; g.setIndex( new BufferAttribute( idx, 1 ) ); }
	g.computeBoundingSphere(); g.computeBoundingBox();
	const line = new Cls( g, new LineBasicMaterial() );
	if ( kind === 'i16n' ) line.scale.setScalar( 8192 );
	line.updateMatrixWorld( true );
	const rc = new Raycaster( new Vector3( n * 0.005, 100, 0 ), new Vector3( 0, - 1, 0 ) );
	rc.params.Line.threshold = 0.5;
	return { line, rc };

};

const lineRun = ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.rc.intersectObject( x.line, false ).length; };
add( 'C2-OBJ-RAY', 'Line.raycast f32 200000 points', lineCase( 'f32', 200000, false, Line ), lineRun, { per: 200000 } );
add( 'C2-OBJ-RAY', 'Line.raycast indexed f32 200000 points', lineCase( 'f32', 200000, true, Line ), lineRun, { per: 200000 } );
add( 'C2-OBJ-RAY', 'Line.raycast i16n 200000 points', lineCase( 'i16n', 200000, false, Line ), lineRun, { per: 200000 } );
add( 'C2-OBJ-RAY', 'LineSegments.raycast f32 200000 points', lineCase( 'f32', 200000, false, LineSegments ), lineRun, { per: 100000 } );
add( 'C2-OBJ-RAY', 'LineLoop.raycast f32 200000 points', lineCase( 'f32', 200000, false, LineLoop ), lineRun, { per: 200000 } );

const pointsCase = ( kind, count, indexed ) => () => {

	const r = lcg( 23 ), a = new Float32Array( count * 3 );
	for ( let i = 0; i < count; i ++ ) { a[ i * 3 ] = ( r() - 0.5 ) * 1000; a[ i * 3 + 1 ] = ( r() - 0.5 ) * 1000; a[ i * 3 + 2 ] = ( r() - 0.5 ) * 1000; }
	const g = new BufferGeometry();
	if ( kind === 'f32' ) g.setAttribute( 'position', new BufferAttribute( a, 3 ) );
	else if ( kind === 'i16n' ) g.setAttribute( 'position', new BufferAttribute( Int16Array.from( a, v => Math.round( v / 512 * 32767 ) ), 3, true ) );
	if ( indexed ) { const idx = new Uint32Array( count ); for ( let i = 0; i < count; i ++ ) idx[ i ] = count - 1 - i; g.setIndex( new BufferAttribute( idx, 1 ) ); }
	g.computeBoundingSphere(); g.computeBoundingBox();
	const pts = new Points( g, new PointsMaterial() );
	if ( kind === 'i16n' ) pts.scale.setScalar( 512 );
	pts.updateMatrixWorld( true );
	const rc = new Raycaster( new Vector3( 0, 0, 2000 ), new Vector3( 0, 0, - 1 ) );
	rc.params.Points.threshold = 2;
	return { pts, rc };

};

const pointsRun = ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.rc.intersectObject( x.pts, false ).length; };
add( 'C2-OBJ-RAY', 'Points.raycast f32 500000 points', pointsCase( 'f32', 500000, false ), pointsRun, { per: 500000 } );
add( 'C2-OBJ-RAY', 'Points.raycast indexed f32 500000 points', pointsCase( 'f32', 500000, true ), pointsRun, { per: 500000 } );
add( 'C2-OBJ-RAY', 'Points.raycast i16n 500000 points', pointsCase( 'i16n', 500000, false ), pointsRun, { per: 500000 } );

// ---------------------------------------------------------------------------- batch 2 operations (family B: computeLineDistances)

const lineDistCase = ( kind, count, Type ) => () => {

	const r = lcg( 31 ), a = new Float32Array( count * 3 );
	for ( let i = 0; i < count; i ++ ) { a[ i * 3 ] = ( r() - 0.5 ) * 1000; a[ i * 3 + 1 ] = ( r() - 0.5 ) * 1000; a[ i * 3 + 2 ] = ( r() - 0.5 ) * 1000; }
	const g = new BufferGeometry();
	if ( kind === 'f32' ) g.setAttribute( 'position', new BufferAttribute( a, 3 ) );
	else if ( kind === 'i16n' ) g.setAttribute( 'position', new BufferAttribute( Int16Array.from( a, v => Math.round( v / 512 * 32767 ) ), 3, true ) );
	return { line: new Type( g ) };

};

const lineDistRun = ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.line.computeLineDistances(); sinkBox.v += x.line.geometry.attributes.lineDistance.count; } };
add( 'C2-OBJ-LD', 'Line.computeLineDistances f32 200000 points', lineDistCase( 'f32', 200000, Line ), lineDistRun, { per: 200000 } );
add( 'C2-OBJ-LD', 'Line.computeLineDistances i16n 200000 points', lineDistCase( 'i16n', 200000, Line ), lineDistRun, { per: 200000 } );
add( 'C2-OBJ-LD', 'LineSegments.computeLineDistances f32 200000 points', lineDistCase( 'f32', 200000, LineSegments ), lineDistRun, { per: 200000 } );
add( 'C2-OBJ-LD', 'LineSegments.computeLineDistances i16n 200000 points', lineDistCase( 'i16n', 200000, LineSegments ), lineDistRun, { per: 200000 } );
// ---------------------------------------------------------------------------- batch 2 operations (family C: experiment, computeLineDistances variants reimplemented in the harness)

const _ldS = new Vector3(), _ldE = new Vector3();

function ldPlain( line ) {

	// control: the typed read path of the branch, output through the plain array as in the library
	const geometry = line.geometry, positionAttribute = geometry.attributes.position, positionArray = positionAttribute.array;
	const lineDistances = [ 0 ];

	for ( let i = 1, l = positionAttribute.count; i < l; i ++ ) {

		_ldS.x = positionArray[ i * 3 - 3 ]; _ldS.y = positionArray[ i * 3 - 2 ]; _ldS.z = positionArray[ i * 3 - 1 ];
		_ldE.x = positionArray[ i * 3 ]; _ldE.y = positionArray[ i * 3 + 1 ]; _ldE.z = positionArray[ i * 3 + 2 ];

		lineDistances[ i ] = lineDistances[ i - 1 ];
		lineDistances[ i ] += _ldS.distanceTo( _ldE );

	}

	geometry.setAttribute( 'lineDistance', new Float32BufferAttribute( lineDistances, 1 ) );

}

function ldF32( line ) {

	// variant: double accumulator, Float32Array output ( the values stay bit-identical: one rounding per value )
	const geometry = line.geometry, positionAttribute = geometry.attributes.position, positionArray = positionAttribute.array;
	const count = positionAttribute.count;
	const out = new Float32Array( count > 0 ? count : 1 );
	let distance = 0;

	for ( let i = 1; i < count; i ++ ) {

		_ldS.x = positionArray[ i * 3 - 3 ]; _ldS.y = positionArray[ i * 3 - 2 ]; _ldS.z = positionArray[ i * 3 - 1 ];
		_ldE.x = positionArray[ i * 3 ]; _ldE.y = positionArray[ i * 3 + 1 ]; _ldE.z = positionArray[ i * 3 + 2 ];

		distance += _ldS.distanceTo( _ldE );
		out[ i ] = distance;

	}

	geometry.setAttribute( 'lineDistance', new Float32BufferAttribute( out, 1 ) );

}

const ldVarCase = () => () => {

	const count = 200000, r = lcg( 31 ), a = new Float32Array( count * 3 );
	for ( let i = 0; i < count; i ++ ) { a[ i * 3 ] = ( r() - 0.5 ) * 1000; a[ i * 3 + 1 ] = ( r() - 0.5 ) * 1000; a[ i * 3 + 2 ] = ( r() - 0.5 ) * 1000; }
	const g = new BufferGeometry();
	g.setAttribute( 'position', new BufferAttribute( a, 3 ) );
	return { line: new Line( g ) };

};

const ldVarRun = fn => ( x, n ) => { for ( let i = 0; i < n; i ++ ) { fn( x.line ); sinkBox.v += x.line.geometry.attributes.lineDistance.count; } };
add( 'C2-OBJ-LD', 'VARIANT plain array typed 200000 points', ldVarCase(), ldVarRun( ldPlain ), { per: 200000 } );
add( 'C2-OBJ-LD', 'VARIANT Float32Array output 200000 points', ldVarCase(), ldVarRun( ldF32 ), { per: 200000 } );

// ---------------------------------------------------------------------------- driver

const keyOf = o => `${o.id}|${o.label}`;
if ( selector === '--list' ) {

	for ( const o of OPS ) console.log( keyOf( o ) );
	process.exit( 0 );

}

if ( mode === 'polluted' ) pollute();

const op = OPS.find( o => keyOf( o ) === selector );
if ( op === undefined ) { console.error( 'unknown key', selector ); process.exit( 2 ); }

const rec = { key: keyOf( op ), id: op.id, label: op.label, mode, type: op.type };
try {

	if ( op.type === 'time' ) {

		const ctx = op.make();
		const per = op.per || 1;
		const t = measureTime( op, ctx, op.run );
		rec.nsPerOp = t.ms * 1e6;
		rec.nsPerUnit = rec.nsPerOp / per;
		rec.calls = t.n;
		rec.spread = ( Math.max( ...t.samples ) - Math.min( ...t.samples ) ) / t.ms;
		if ( op.noBytes !== true ) { rec.bytesPerOp = measureBytes( ctx, op.run, Math.max( 1, Math.min( t.n, 100000 ) ) ); rec.bytesPerUnit = rec.bytesPerOp === null ? null : rec.bytesPerOp / per; }
		if ( op.floor ) {

			const fctx = op.make();
			const ft = measureTime( op, fctx, op.floor );
			rec.floorNsPerOp = ft.ms * 1e6; rec.floorNsPerUnit = rec.floorNsPerOp / per;
			if ( op.noBytes !== true ) { rec.floorBytesPerOp = measureBytes( fctx, op.floor, Math.max( 1, Math.min( ft.n, 100000 ) ) ); }

		}

	} else if ( op.type === 'retained' ) {

		rec.bytesRetained = measureRetained( op );

	} else if ( op.type === 'repro' ) {

		Object.assign( rec, op.fn() );

	} else if ( op.type === 'depth' ) {

		let lo = 100, hi = 400000, ok = 0;
		const tryDepth = d => { try { const x = op.build( d ); op.call( x ); return true; } catch ( e ) { if ( e instanceof RangeError ) return false; throw e; } };
		// grow, then bisect
		while ( lo < hi && tryDepth( lo ) ) { ok = lo; lo *= 2; }
		let a = ok, b = Math.min( lo, hi );
		while ( b - a > Math.max( 50, a / 50 ) ) { const m = ( a + b ) >> 1; if ( tryDepth( m ) ) a = m; else b = m; }
		rec.maxDepth = a;

	}

} catch ( e ) {

	rec.error = String( e && e.message || e );

}

appendFileSync( outFile, JSON.stringify( rec ) + '\n' );

