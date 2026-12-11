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

// steady-state probe: the same scene as OM-MIX-2, every call timed on its own
const MIX = [ Object3D, Group, Mesh, Line, Points, Sprite, Bone, PerspectiveCamera, OrthographicCamera, PointLight ];
function mixedScene( count ) {

	const scene = new Scene();
	const all = [];
	const r = lcg( 5 );
	for ( let i = 0; i < count; i ++ ) {

		const o = new MIX[ i % MIX.length ]();
		o.position.set( r(), r(), r() );
		o.rotation.set( r(), r(), r() );
		o.scale.set( 0.5 + r(), 0.5 + r(), 0.5 + r() );
		( i < 8 ? scene : all[ ( i >> 3 ) - 1 ] ).add( o );
		all.push( o );

	}

	scene.updateMatrixWorld( true );
	return scene;

}

if ( mode === 'polluted' ) pollute();
const scene = mixedScene( 20000 );
if ( process.argv[ 6 ] === 'gc' ) gc();
const t = [];
for ( let i = 0; i < Number( process.argv[ 5 ] || 60 ); i ++ ) { const t0 = performance.now(); scene.updateMatrixWorld(); t.push( performance.now() - t0 ); }
console.log( ( process.argv[ 7 ] || root ) + ' ' + mode + ' ' + ( process.argv[ 6 ] === 'gc' ? 'gc' : 'fresh' ), t.map( x => x.toFixed( 1 ) ).join( ' ' ) );
