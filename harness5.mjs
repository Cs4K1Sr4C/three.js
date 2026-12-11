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

// ---------------------------------------------------------------------------- batch 3 operations (Omega wave 1)
const { InstancedMesh } = T;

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


function affineMatrices( n, seed = 5 ) {

	const r = lcg( seed );
	const out = [];
	for ( let i = 0; i < n; i ++ ) out.push( new Matrix4().compose( new Vector3( r() * 100, r() * 100, r() * 100 ), new Quaternion().setFromEuler( new Euler( r() * 3, r() * 3, r() * 3 ) ), new Vector3( 0.5 + r(), 0.5 + r(), 0.5 + r() ) ) );
	return out;

}

const box0 = () => new Box3( new Vector3( - 1, - 2, - 3 ), new Vector3( 4, 5, 6 ) );

add( 'OM-BOX-1', 'Box3.applyMatrix4 rotation, scale and translation', () => ( { box: box0(), tmp: new Box3(), mats: affineMatrices( 64 ) } ),
	( x, n ) => { for ( let i = 0; i < n; i ++ ) x.tmp.copy( x.box ).applyMatrix4( x.mats[ i & 63 ] ); sinkBox.v += x.tmp.min.x; } );

add( 'OM-BOX-1', 'Box3.applyMatrix4 scale and translation only', () => {

	const r = lcg( 6 );
	const mats = [];
	for ( let i = 0; i < 64; i ++ ) mats.push( new Matrix4().makeScale( 0.5 + r(), 0.5 + r(), 0.5 + r() ).setPosition( r() * 100, r() * 100, r() * 100 ) );
	return { box: box0(), tmp: new Box3(), mats };

}, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.tmp.copy( x.box ).applyMatrix4( x.mats[ i & 63 ] ); sinkBox.v += x.tmp.min.x; } );

add( 'OM-BOX-1', 'Box3.applyMatrix4 perspective matrix (corner path, unchanged)', () => {

	const mats = [];
	for ( let i = 0; i < 64; i ++ ) mats.push( new Matrix4().makePerspective( - 1, 1, 1, - 1, 0.1 + i * 0.01, 1000 ).multiply( new Matrix4().makeTranslation( 0, 0, - 5 - i ) ) );
	return { box: box0(), tmp: new Box3(), mats };

}, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.tmp.copy( x.box ).applyMatrix4( x.mats[ i & 63 ] ); sinkBox.v += x.tmp.min.x; } );

add( 'OM-BOX-2', 'Box3.setFromObject 10000 meshes in a tree', () => {

	const root = makeTree( 10000, 8, 1 );
	root.updateMatrixWorld( true );
	for ( const o of [ root ] ) o.traverse( c => { if ( c.isMesh ) c.geometry.computeBoundingBox(); } );
	return { root, box: new Box3() };

}, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.box.setFromObject( x.root ); sinkBox.v += x.box.min.x; }, { per: 10000 } );

add( 'OM-BOX-3', 'InstancedMesh.computeBoundingBox 100000 instances', () => {

	const im = new InstancedMesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial(), 100000 );
	const mats = affineMatrices( 64 );
	for ( let i = 0; i < 100000; i ++ ) im.setMatrixAt( i, mats[ i & 63 ] );
	im.geometry.computeBoundingBox();
	return { im };

}, ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.im.boundingBox = null; x.im.computeBoundingBox(); } sinkBox.v += x.im.boundingBox.min.x; }, { per: 100000 } );

// toNonIndexed: gather of the items of every attribute in the order of the index
for ( const kind of [ 'f32', 'i16n', 'itl', 'f64' ] ) {

	add( 'OM-GATHER-1', `toNonIndexed grid 300k triangles, position ${ kind } + normal f32 + uv f32`, () => ( { g: gridKind( kind, 387, 387, true ) } ),
		( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.toNonIndexed().attributes.position.count; }, { per: 299538, maxN: 64 } );

}

add( 'OM-GATHER-1', 'toNonIndexed grid 300k triangles, position f32 + tangent f32 x4 + color u8 x4 (items of 3, 4 and 1 words)', () => {

	const g = grid( 387, 387, true );
	const n = g.attributes.position.count;
	g.deleteAttribute( 'normal' ); g.deleteAttribute( 'uv' );
	g.setAttribute( 'tangent', new BufferAttribute( floats( n * 4, 7 ), 4 ) );
	g.setAttribute( 'color', new BufferAttribute( Uint8Array.from( { length: n * 4 }, ( _, i ) => ( i * 7 ) & 255 ), 4, true ) );
	return { g };

}, ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.toNonIndexed().attributes.position.count; }, { per: 299538, maxN: 64 } );

add( 'OM-GATHER-1', 'toNonIndexed 10k triangles, position f32 + normal f32 + uv f32 (small geometry)', () => ( { g: grid( 71, 71, false ) } ),
	( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.toNonIndexed().attributes.position.count; }, { per: 10082 } );

// Object3D.updateMatrixWorld on scenes with a branch that does not move. The flag exists only on the candidate; the baseline is measured with the
// same settings but without the flag, so that the difference is the flag alone. As the documentation of the flag asks, the scene and the branch do not
// update their own matrices ( matrixAutoUpdate = false ); 'leaves' is the usual idiom for static 3D objects on top of that ( nothing below is recomputed ).
function flag( o ) { if ( 'matrixChildrenAutoUpdate' in o ) o.matrixChildrenAutoUpdate = false; }

function makeScene( staticCount, movingCount, { frozen = false, leaves = false, flagStatic = false, flagScene = false } = {} ) {

	const scene = new Scene();
	const still = makeTree( staticCount, 8, 0 );
	scene.add( still );
	const moving = new Group();
	const r = lcg( 21 );
	for ( let i = 0; i < movingCount; i ++ ) { const o = new Object3D(); o.position.set( r(), r(), r() ); moving.add( o ); }
	scene.add( moving );
	scene.updateMatrixWorld( true );
	if ( leaves ) still.traverse( o => { o.matrixAutoUpdate = false; } );
	if ( frozen ) { scene.matrixAutoUpdate = false; still.matrixAutoUpdate = false; }
	if ( flagStatic ) flag( still );
	if ( flagScene ) flag( scene );
	return { scene, moving: moving.children };

}

const still = ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.scene.updateMatrixWorld(); };
const moveSome = ( x, n ) => { const m = x.moving; for ( let i = 0; i < n; i ++ ) { for ( let k = 0; k < m.length; k ++ ) m[ k ].position.x += 0.001; x.scene.updateMatrixWorld(); } };
const moveAll = ( x, n ) => { const a = x.all; for ( let i = 0; i < n; i ++ ) { for ( let k = 0; k < a.length; k ++ ) a[ k ].position.x += 0.001; x.scene.updateMatrixWorld(); } };

// Every scene row exists twice. The traversal is bound by the memory layout of the 3D objects: right after they were allocated they lie in the order of
// their creation, after a garbage collection the scavenger has copied them in the order of the tree, which makes dev's own traversal up to 2x faster. A process
// that has run for a while is in the second state, a process that has just built its scene is in the first.
function addScene( id, label, make, run, per ) {

	add( id, label, make, run, { per, noBytes: true } );
	add( id, label + ', after a garbage collection', () => { const x = make(); gc(); return x; }, run, { per, noBytes: true } );

}

addScene( 'OM-DELTA-1', 'Scene.updateMatrixWorld 100000 3D objects that do not move, scene flagged', () => makeScene( 100000, 0, { frozen: true, flagScene: true } ), still, 100000 );
addScene( 'OM-DELTA-1', 'Scene.updateMatrixWorld 100000 3D objects that do not move (matrixAutoUpdate false on all), scene flagged', () => makeScene( 100000, 0, { frozen: true, leaves: true, flagScene: true } ), still, 100000 );
addScene( 'OM-DELTA-2', 'Scene.updateMatrixWorld 100000 static + 1000 moving 3D objects, static group flagged', () => makeScene( 100000, 1000, { frozen: true, flagStatic: true } ), moveSome, 101000 );
addScene( 'OM-DELTA-2', 'Scene.updateMatrixWorld 100000 static (matrixAutoUpdate false on all) + 1000 moving 3D objects, static group flagged', () => makeScene( 100000, 1000, { frozen: true, leaves: true, flagStatic: true } ), moveSome, 101000 );

// the cost of the new check, where the flag is never set: default 3D objects, nothing flagged
addScene( 'OM-DELTA-3', 'Scene.updateMatrixWorld 100000 3D objects, flag never set (cost of the new check)', () => makeScene( 100000, 0 ), still, 100000 );
addScene( 'OM-DELTA-3', 'Scene.updateMatrixWorld 2000 3D objects, flag never set (cost of the new check)', () => makeScene( 2000, 0 ), still, 2000 );
addScene( 'OM-DELTA-3', 'Scene.updateMatrixWorld 20000 3D objects that all move, flag never set', () => {

	const x = makeScene( 20000, 0 );
	x.all = []; x.scene.traverse( o => { if ( o !== x.scene ) x.all.push( o ); } );
	return x;

}, moveAll, 20000 );

// the frozen scene of an existing application: matrixAutoUpdate false on every 3D object, the flag never set. The walk reads the new field of every 3D object here ( force is false )
addScene( 'OM-DELTA-4', 'Scene.updateMatrixWorld 100000 frozen 3D objects (matrixAutoUpdate false on all), flag never set', () => makeScene( 100000, 0, { frozen: true, leaves: true } ), still, 100000 );
addScene( 'OM-DELTA-4', 'Scene.updateMatrixWorld 100000 frozen (matrixAutoUpdate false on all) + 1000 moving 3D objects, flag never set', () => makeScene( 100000, 1000, { frozen: true, leaves: true } ), moveSome, 101000 );

// ---------------------------------------------------------------------------- the update of the ancestors ( getWorldPosition() and friends ), after the mark of a flagged branch was made to survive them

function chainOf( depth ) {

	const root = new T.Object3D();
	let p = root;

	for ( let i = 0; i < depth; i ++ ) {

		const c = new T.Object3D();
		c.position.set( i, 1, 0 );
		c.rotation.set( 0.1 * i, 0.2, 0.3 );
		p.add( c );
		p = c;

	}

	root.updateMatrixWorld( true );
	return { root, leaf: p, v: new T.Vector3() };

}

add( 'OM-UWM-1', 'Object3D.getWorldPosition of the leaf of a chain of 20, nothing has changed', () => chainOf( 20 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldPosition( x.v ); sinkBox.v += x.v.x; } );

add( 'OM-UWM-2', 'Object3D.getWorldPosition of the leaf of a chain of 20, the root is marked before every call (20 world matrices are recomputed)', () => chainOf( 20 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.root.matrixWorldNeedsUpdate = true; x.leaf.getWorldPosition( x.v ); } sinkBox.v += x.v.x; } );

// ---------------------------------------------------------------------------- the same with ten classes of 3D objects: every property that updateWorldMatrix and updateMatrixWorld read is then megamorphic

const MIX = [ Object3D, Group, Mesh, Line, Points, Sprite, Bone, PerspectiveCamera, OrthographicCamera, PointLight ];

function mixedChain( depth ) {

	const root = new Scene();
	let p = root;

	for ( let i = 0; i < depth; i ++ ) {

		const c = new MIX[ i % MIX.length ]();
		c.position.set( i, 1, 0 );
		c.rotation.set( 0.1 * i, 0.2, 0.3 );
		p.add( c );
		p = c;

	}

	root.updateMatrixWorld( true );
	return { root, leaf: p, v: new T.Vector3() };

}

function mixedScene( count ) {

	const scene = new Scene();
	const all = [];
	const r = lcg( 5 );

	for ( let i = 0; i < count; i ++ ) {

		const o = new MIX[ i % MIX.length ]();
		o.position.set( r(), r(), r() );
		o.rotation.set( r(), r(), r() ); // a scene in which no quaternion ever holds a fraction sends V8 into a loop of deoptimizations: 800 ns per object instead of 200 ns
		o.scale.set( 0.5 + r(), 0.5 + r(), 0.5 + r() );
		( i < 8 ? scene : all[ ( i >> 3 ) - 1 ] ).add( o );
		all.push( o );

	}

	scene.updateMatrixWorld( true );
	return { scene, all };

}

add( 'OM-UWM-3', 'Object3D.getWorldPosition of the leaf of a chain of 20 objects of ten classes, nothing has changed', () => mixedChain( 20 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldPosition( x.v ); sinkBox.v += x.v.x; } );

add( 'OM-UWM-4', 'Object3D.getWorldPosition of the leaf of a chain of 20 objects of ten classes, the root is marked before every call', () => mixedChain( 20 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.root.matrixWorldNeedsUpdate = true; x.leaf.getWorldPosition( x.v ); } sinkBox.v += x.v.x; } );

addScene( 'OM-MIX-1', 'Scene.updateMatrixWorld 20000 objects of ten classes with rotation and scale that all move, flag never set', () => mixedScene( 20000 ), moveAll, 20000 );
addScene( 'OM-MIX-2', 'Scene.updateMatrixWorld 20000 objects of ten classes with rotation and scale, nothing moves, flag never set', () => mixedScene( 20000 ), still, 20000 );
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

