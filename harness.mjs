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

// ---------------------------------------------------------------------------- operations: Object3D

const V3 = new Vector3(), Q1 = new Quaternion(), AX = new Vector3( 0.267, 0.534, 0.802 ).normalize();

add( 'OBJ-001', 'generateUUID', () => ( {} ), ( c, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += MathUtils.generateUUID().length; sinkBox.v += s; } );
add( 'OBJ-002', 'new Object3D', () => ( {} ), ( c, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new Object3D(); sinkBox.v += o.id; }, {
	floor: ( c, n ) => {

		let o;
		for ( let i = 0; i < n; i ++ ) o = { id: i, uuid: MathUtils.generateUUID(), name: '', type: 'Object3D', parent: null, children: [], up: new Vector3( 0, 1, 0 ), position: new Vector3(), rotation: new Euler(), quaternion: new Quaternion(), scale: new Vector3( 1, 1, 1 ), modelViewMatrix: new Matrix4(), normalMatrix: new Matrix3(), matrix: new Matrix4(), matrixWorld: new Matrix4(), layers: new Layers(), animations: [], userData: {}, pivot: null };
		sinkBox.v += o.id;

	}
} );
add( 'OBJ-002', 'new Mesh', () => ( { g: new BoxGeometry(), m: new MeshBasicMaterial() } ), ( c, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new Mesh( c.g, c.m ); sinkBox.v += o.id; } );
retained( 'OBJ-004', 'Object3D', () => new Object3D() );
retained( 'OBJ-004', 'Group', () => new Group() );
retained( 'OBJ-004', 'Mesh shared geometry+material', ( () => { const g = new BoxGeometry(), m = new MeshBasicMaterial(); return () => new Mesh( g, m ); } )() );
retained( 'X-002', 'Scene', () => new Scene(), 20000 );
retained( 'X-002', 'Bone', () => new Bone(), 20000 );
retained( 'X-002', 'PointLight', () => new PointLight(), 20000 );
retained( 'OBJ-003', 'Euler+Quaternion with the onChange closures', () => { const e = new Euler(), q = new Quaternion(); e._onChange( () => q.x ); q._onChange( () => e.x ); return [ e, q ]; } );
retained( 'OBJ-003', 'Euler+Quaternion without callbacks', () => [ new Euler(), new Quaternion() ] );
retained( 'OBJ-005', 'children[] + animations[] + userData{}', () => [ [], [], {} ] );
retained( 'OBJ-004', 'Matrix4', () => new Matrix4() );
retained( 'OBJ-004', 'Matrix3', () => new Matrix3() );
retained( 'OBJ-004', 'Vector3', () => new Vector3() );
retained( 'OBJ-004', 'Layers', () => new Layers() );
retained( 'OBJ-004', 'uuid string', () => MathUtils.generateUUID() );
retained( 'X-003', 'empty BufferGeometry', () => new BufferGeometry() );
retained( 'X-003', 'BufferAttribute(Float32Array(12),3)', () => new BufferAttribute( new Float32Array( 12 ), 3 ) );
retained( 'X-003', 'Float32Array(12) alone', () => new Float32Array( 12 ) );

for ( const c of [ 1, 100000 ] ) {

	add( 'OBJ-007', `leaf@${c}`, () => { const parent = new Object3D(); for ( let i = 0; i < c; i ++ ) parent.add( new Object3D() ); return { parent, leaf: new Object3D() }; },
		( x, n ) => { const { parent, leaf } = x; for ( let i = 0; i < n; i ++ ) { parent.add( leaf ); parent.children.pop(); leaf.parent = null; } },
		{ floor: ( x, n ) => { const { parent, leaf } = x; for ( let i = 0; i < n; i ++ ) { leaf.parent = parent; parent.children.push( leaf ); parent.children.pop(); leaf.parent = null; } } } );

}

add( 'OBJ-008', 'add(a,b,c)', () => ( { p: new Object3D(), a: new Object3D(), b: new Object3D(), c: new Object3D() } ),
	( x, n ) => { const { p, a, b, c } = x; for ( let i = 0; i < n; i ++ ) { p.add( a, b, c ); p.children.length = 0; a.parent = b.parent = c.parent = null; } },
	{ floor: ( x, n ) => { const { p, a, b, c } = x; for ( let i = 0; i < n; i ++ ) { p.add( a ); p.add( b ); p.add( c ); p.children.length = 0; a.parent = b.parent = c.parent = null; } } } );
add( 'OBJ-010', 'remove(a,b,c)', () => ( { p: new Object3D(), a: new Object3D(), b: new Object3D(), c: new Object3D() } ),
	( x, n ) => { const { p, a, b, c } = x; for ( let i = 0; i < n; i ++ ) { p.children.push( a, b, c ); a.parent = b.parent = c.parent = p; p.remove( a, b, c ); } },
	{ floor: ( x, n ) => { const { p, a, b, c } = x; for ( let i = 0; i < n; i ++ ) { p.children.push( a, b, c ); a.parent = b.parent = c.parent = p; p.remove( a ); p.remove( b ); p.remove( c ); } } } );

for ( const [ count, order ] of [ [ 10000, 'front' ], [ 10000, 'back' ], [ 50000, 'front' ], [ 50000, 'back' ] ] ) {

	const build = () => { const p = new Object3D(); for ( let i = 0; i < count; i ++ ) p.add( new Object3D() ); return { p, count }; };
	add( 'OBJ-009', `${order}@${count}`, build, ( x, n ) => { for ( let r = 0; r < n; r ++ ) { const p = x.p; x.saved = p.children.slice(); if ( order === 'front' ) while ( p.children.length ) p.remove( p.children[ 0 ] ); else while ( p.children.length ) p.remove( p.children[ p.children.length - 1 ] ); for ( const o of x.saved ) { o.parent = p; } p.children.push( ...x.saved ); } }, {
		floor: ( x, n ) => {

			for ( let r = 0; r < n; r ++ ) {

				const p = x.p; const ch = p.children; x.saved = ch.slice();
				// the same removal with lastIndexOf
				while ( ch.length ) { const o = order === 'front' ? ch[ 0 ] : ch[ ch.length - 1 ]; const i = ch.lastIndexOf( o ); o.parent = null; ch.splice( i, 1 ); }
				for ( const o of x.saved ) o.parent = p; ch.push( ...x.saved );

			}

		}, maxN: 4, noBytes: true } );

}

add( 'OBJ-011', 'lastIndexOf variant, remove newest of 100k', () => { const p = new Object3D(); for ( let i = 0; i < 100000; i ++ ) p.add( new Object3D() ); return { p, o: new Object3D() }; },
	( x, n ) => { const { p, o } = x; for ( let i = 0; i < n; i ++ ) { p.add( o ); p.remove( o ); } },
	{ floor: ( x, n ) => { const { p, o } = x; const ch = p.children; for ( let i = 0; i < n; i ++ ) { p.add( o ); const k = ch.lastIndexOf( o ); o.parent = null; ch.splice( k, 1 ); } } } );
add( 'OBJ-011', 'remove oldest of 100k', () => { const p = new Object3D(); for ( let i = 0; i < 100000; i ++ ) p.add( new Object3D() ); return { p, o: p.children[ 0 ] }; },
	( x, n ) => { const { p, o } = x; for ( let i = 0; i < n; i ++ ) { p.remove( o ); p.children.unshift( o ); o.parent = p; } },
	{ floor: ( x, n ) => { const { p, o } = x; const ch = p.children; for ( let i = 0; i < n; i ++ ) { const k = ch.lastIndexOf( o ); ch.splice( k, 1 ); ch.unshift( o ); } } } );

for ( const d of [ 1, 10, 50 ] ) {

	add( 'OBJ-012', `attach depth ${d}`, () => { const a = makeChain( d ), b = makeChain( d ); return { p1: a.leaf, p2: b.leaf, o: new Object3D() }; },
		( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.p1.attach( x.o ); x.p2.attach( x.o ); } }, { per: 2 } );

}

const treeA = () => { const root = makeTree( 10000, 8, 4 ); return { root }; };
const stackFind = ( root, key, value ) => { const st = [ root ]; while ( st.length ) { const o = st.pop(); if ( o[ key ] === value ) return o; for ( let i = o.children.length - 1; i >= 0; i -- ) st.push( o.children[ i ] ); } return undefined; };
add( 'OBJ-013', 'getObjectByProperty name miss 10k', treeA, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.root.getObjectByProperty( 'name', 'nope' ) === undefined ? 1 : 0; sinkBox.v += s; }, {
	per: 10000, floor: ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += stackFind( x.root, 'name', 'nope' ) === undefined ? 1 : 0; sinkBox.v += s; } } );
add( 'OBJ-061', 'getObjectById miss 10k', treeA, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.root.getObjectById( - 1 ) === undefined ? 1 : 0; sinkBox.v += s; }, { per: 10000 } );
add( 'OBJ-062', 'getObjectByName miss 10k', treeA, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.root.getObjectByName( 'nope' ) === undefined ? 1 : 0; sinkBox.v += s; }, { per: 10000 } );
add( 'OBJ-014', 'getObjectsByProperty 10 percent 10k', () => { const root = makeTree( 10000, 8, 4 ); let k = 0; root.traverse( o => { if ( ( k ++ ) % 10 === 0 ) o.renderOrder = 7; } ); return { root }; },
	( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.root.getObjectsByProperty( 'renderOrder', 7 ).length; sinkBox.v += s; }, { per: 10000 } );

const cbCount = { v: 0 };
const cb = o => { cbCount.v += o.renderOrder; };
add( 'OBJ-015', 'traverse 10k', treeA, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.root.traverse( cb ); }, {
	per: 10000, floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const st = [ x.root ]; while ( st.length ) { const o = st.pop(); cbCount.v += o.renderOrder; for ( let j = o.children.length - 1; j >= 0; j -- ) st.push( o.children[ j ] ); } } } } );
add( 'OBJ-016', 'traverseVisible 10k half invisible', () => { const root = makeTree( 10000, 8, 4 ); let k = 0; root.traverse( o => { if ( o !== root && ( k ++ ) % 4 === 0 ) o.visible = false; } ); return { root }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.root.traverseVisible( cb ); }, { per: 10000 } );
for ( const d of [ 100, 5000 ] ) {

	add( 'OBJ-017', `traverseAncestors depth ${d}`, () => makeChain( d ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.traverseAncestors( cb ); }, {
		per: d, floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { let p = x.leaf.parent; while ( p !== null ) { cb( p ); p = p.parent; } } } } );

}

const chainBuild = d => makeChain( d );
depth( 'OBJ-018', 'traverse', chainBuild, x => x.root.traverse( cb ) );
depth( 'OBJ-018', 'updateMatrixWorld', chainBuild, x => x.root.updateMatrixWorld( true ) );
depth( 'OBJ-018', 'updateWorldMatrix(false,true)', chainBuild, x => x.root.updateWorldMatrix( false, true, true ) );
depth( 'OBJ-018', 'getObjectByProperty', chainBuild, x => x.root.getObjectByProperty( 'name', 'nope' ) );
depth( 'OBJ-018', 'toJSON', chainBuild, x => x.root.toJSON() );
depth( 'OBJ-018', 'clone', chainBuild, x => x.root.clone() );
depth( 'OBJ-018', 'traverseAncestors', chainBuild, x => x.leaf.traverseAncestors( cb ) );
depth( 'RAY-009', 'Raycaster.intersectObject', chainBuild, x => new Raycaster().intersectObject( x.root, true ) );

add( 'OBJ-019', 'updateMatrix', () => { const o = new Object3D(); o.position.set( 1, 2, 3 ); o.rotation.set( 0.1, 0.2, 0.3 ); return { o }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.updateMatrix(); }, {
	floor: ( x, n ) => {

		const te = new Float64Array( 16 ); const p = x.o.position, q = x.o.quaternion, s = x.o.scale;
		for ( let i = 0; i < n; i ++ ) {

			const px = p.x, py = p.y, pz = p.z, qx = q._x, qy = q._y, qz = q._z, qw = q._w;
			const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz, xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
			const sx = s.x, sy = s.y, sz = s.z;
			te[ 0 ] = ( 1 - ( yy + zz ) ) * sx; te[ 1 ] = ( xy + wz ) * sx; te[ 2 ] = ( xz - wy ) * sx; te[ 3 ] = 0;
			te[ 4 ] = ( xy - wz ) * sy; te[ 5 ] = ( 1 - ( xx + zz ) ) * sy; te[ 6 ] = ( yz + wx ) * sy; te[ 7 ] = 0;
			te[ 8 ] = ( xz + wy ) * sz; te[ 9 ] = ( yz - wx ) * sz; te[ 10 ] = ( 1 - ( xx + yy ) ) * sz; te[ 11 ] = 0;
			te[ 12 ] = px; te[ 13 ] = py; te[ 14 ] = pz; te[ 15 ] = 1;

		}

		sinkBox.v += te[ 0 ];

	} } );
add( 'OBJ-020', 'updateMatrixWorld 10k defaults', treeA, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.root.updateMatrixWorld(); }, { per: 10000 } );
add( 'OBJ-020', 'updateMatrixWorld 10k matrixAutoUpdate=false', () => { const root = makeTree( 10000, 8, 4 ); root.traverse( o => { o.matrixAutoUpdate = false; } ); root.updateMatrixWorld( true ); return { root }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.root.updateMatrixWorld(); }, { per: 10000 } );
add( 'OBJ-020', 'updateMatrixWorld 100k defaults', () => ( { root: makeTree( 100000, 8, 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.root.updateMatrixWorld(); }, { per: 100000, noBytes: false } );
add( 'OBJ-063', 'updateWorldMatrix(false,true) 10k', treeA, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.root.updateWorldMatrix( false, true ); }, { per: 10000 } );
add( 'OBJ-065', 'Matrix4.multiplyMatrices', () => { const a = new Matrix4().makeRotationX( 0.3 ), b = new Matrix4().makeTranslation( 1, 2, 3 ); return { a, b, c: new Matrix4(), f: new Float64Array( 48 ) }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.c.multiplyMatrices( x.a, x.b ); }, {
	floor: ( x, n ) => { const f = x.f; const a = x.a.elements, b = x.b.elements; for ( let i = 0; i < 16; i ++ ) { f[ i ] = a[ i ]; f[ 16 + i ] = b[ i ]; } for ( let i = 0; i < n; i ++ ) { for ( let c = 0; c < 4; c ++ ) for ( let r = 0; r < 4; r ++ ) f[ 32 + c * 4 + r ] = f[ r ] * f[ 16 + c * 4 ] + f[ 4 + r ] * f[ 16 + c * 4 + 1 ] + f[ 8 + r ] * f[ 16 + c * 4 + 2 ] + f[ 12 + r ] * f[ 16 + c * 4 + 3 ]; } sinkBox.v += f[ 40 ]; } } );
add( 'OBJ-066', 'Matrix4.compose', () => ( { m: new Matrix4(), p: new Vector3( 1, 2, 3 ), q: new Quaternion().setFromEuler( new Euler( 0.1, 0.2, 0.3 ) ), s: new Vector3( 1, 2, 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.m.compose( x.p, x.q, x.s ); } );

for ( const d of [ 1, 10, 50, 200 ] ) {

	add( 'OBJ-022', `getWorldPosition depth ${d}`, () => { const c = makeChain( d ); return { leaf: c.leaf, t: new Vector3() }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldPosition( x.t ); }, { per: 1 } );

}

for ( const d of [ 1, 10 ] ) {

	const mk = () => { const c = makeChain( d ); return { leaf: c.leaf, v: new Vector3( 1, 2, 3 ), q: new Quaternion(), s: new Vector3() }; };
	add( 'OBJ-023', `getWorldPosition depth ${d}`, mk, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldPosition( x.v ); } );
	add( 'OBJ-024', `getWorldQuaternion depth ${d}`, mk, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldQuaternion( x.q ); } );
	add( 'OBJ-025', `getWorldScale depth ${d}`, mk, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldScale( x.s ); } );
	add( 'OBJ-026', `getWorldDirection depth ${d}`, mk, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.getWorldDirection( x.s ); } );
	add( 'OBJ-027', `worldToLocal depth ${d}`, mk, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.worldToLocal( x.v ); } );
	add( 'OBJ-028', `localToWorld depth ${d}`, mk, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.leaf.localToWorld( x.v ); } );

}

const standalone = () => { const o = new Object3D(); o.position.set( 1, 2, 3 ); const parent = new Object3D(); parent.rotation.set( 0.2, 0.3, 0.1 ); parent.updateMatrixWorld( true ); parent.add( o ); return { o, parent, q: new Quaternion().setFromAxisAngle( AX, 0.01 ), e: new Euler( 0.1, 0.2, 0.3 ), m: new Matrix4().makeRotationY( 0.01 ), t: new Vector3( 4, 5, 6 ) }; };
add( 'OBJ-029', 'rotateOnAxis', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.rotateOnAxis( AX, 0.001 ); }, {
	floor: ( x, n ) => { const q = new Quaternion(), r = new Quaternion(); for ( let i = 0; i < n; i ++ ) { r.setFromAxisAngle( AX, 0.001 ); q.multiply( r ); } sinkBox.v += q.x; } } );
add( 'OBJ-031', 'rotateOnWorldAxis', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.rotateOnWorldAxis( AX, 0.001 ); } );
add( 'OBJ-032', 'rotateX', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.rotateX( 0.001 ); } );
add( 'OBJ-033', 'rotateY', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.rotateY( 0.001 ); } );
add( 'OBJ-034', 'rotateZ', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.rotateZ( 0.001 ); } );
add( 'OBJ-035', 'translateOnAxis', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.translateOnAxis( AX, 0.001 ); } );
add( 'OBJ-036', 'translateX', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.translateX( 0.001 ); } );
add( 'OBJ-037', 'translateY', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.translateY( 0.001 ); } );
add( 'OBJ-038', 'translateZ', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.translateZ( 0.001 ); } );
add( 'OBJ-039', 'lookAt with parent', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.lookAt( 4, 5, 6 + ( i & 3 ) ); } );
add( 'OBJ-039', 'lookAt without parent', () => ( { o: new Object3D() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.lookAt( 4, 5, 6 + ( i & 3 ) ); } );
add( 'OBJ-040', 'applyMatrix4', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.applyMatrix4( x.m ); } );
add( 'OBJ-041', 'applyQuaternion', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.applyQuaternion( x.q ); } );
add( 'OBJ-042', 'setRotationFromAxisAngle', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.setRotationFromAxisAngle( AX, 0.1 + ( i & 7 ) ); } );
add( 'OBJ-043', 'setRotationFromEuler', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.setRotationFromEuler( x.e ); } );
add( 'OBJ-044', 'setRotationFromMatrix', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.setRotationFromMatrix( x.m ); } );
add( 'OBJ-045', 'setRotationFromQuaternion', standalone, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.setRotationFromQuaternion( x.q ); } );
add( 'OBJ-064', 'removeFromParent without parent', () => ( { o: new Object3D() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.removeFromParent(); } );
add( 'OBJ-057', 'dispose', () => ( { o: new Object3D() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.o.dispose(); } );

const sceneJson = ( count, meshEvery ) => () => { const root = makeTree( count, 8, meshEvery ); root.updateMatrixWorld( true ); return { root }; };
add( 'OBJ-046', 'toJSON 5k Object3D', sceneJson( 5000, 0 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.root.toJSON().object.children.length; }, { per: 5000 } );
add( 'OBJ-046', 'toJSON 5k half Mesh', sceneJson( 5000, 2 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.root.toJSON().object.children.length; }, { per: 5000 } );
add( 'OBJ-050', 'clone 5k Object3D', sceneJson( 5000, 0 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.root.clone().children.length; }, {
	per: 5000, floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { let o; for ( let k = 0; k < 5000; k ++ ) o = new Object3D(); sinkBox.v += o.id; } } } );
add( 'OBJ-050', 'clone 5k half Mesh', sceneJson( 5000, 2 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.root.clone().children.length; }, { per: 5000 } );
add( 'OBJ-048', 'JSON.parse( JSON.stringify( {} ) )', () => ( { u: {} } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = JSON.parse( JSON.stringify( x.u ) ); sinkBox.v += Object.keys( o ).length; }, { floor: ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = {}; sinkBox.v += Object.keys( o ).length; } } );
add( 'OBJ-049', 'animations.slice() of an empty array', () => ( { a: [] } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = x.a.slice(); sinkBox.v += o.length; } );
add( 'OBJ-046', 'Object.keys( {} )', () => ( { u: {} } ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += Object.keys( x.u ).length; sinkBox.v += s; } );
add( 'OBJ-051', 'add( fresh child )', () => ( { p: new Object3D() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.p.add( new Object3D() ); if ( x.p.children.length > 1000 ) x.p.children.length = 0; } },
	{ floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const o = new Object3D(); o.parent = x.p; x.p.children.push( o ); if ( x.p.children.length > 1000 ) x.p.children.length = 0; } } } );

// render hooks
for ( const k of [ 0, 1, 8 ] ) {

	add( 'OBJ-056', `onBeforeRender/AfterRender ${k} distinct overrides`, () => {

		const arr = [];
		for ( let i = 0; i < 4096; i ++ ) { const o = new Object3D(); if ( k > 0 && i % 4 === 0 ) { const j = ( i / 4 ) % k; o.onBeforeRender = new Function( 'a', 'b', 'c', 'd', 'e', 'f', 'return ' + j + ';' ); } arr.push( o ); }
		return { arr };

	}, ( x, n ) => { const a = x.arr; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 4096; i ++ ) { a[ i ].onBeforeRender( null, null, null, null, null, null ); a[ i ].onAfterRender( null, null, null, null, null, null ); } }, { per: 4096 } );

}

// ---------------------------------------------------------------------------- operations: EventDispatcher

const noop = () => { };
for ( const k of [ 0, 1, 3, 10 ] ) {

	add( 'EVT-001', `dispatchEvent ${k} listeners`, () => { const d = new EventDispatcher(); for ( let i = 0; i < k; i ++ ) d.addEventListener( 'a', ( () => { const j = i; return e => { sinkBox.v += j; }; } )() ); if ( k === 0 ) d.addEventListener( 'b', noop ); return { d, e: { type: 'a' } }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.d.dispatchEvent( x.e ); } );

}

add( 'EVT-002', '.call() against a direct call', () => ( { d: ( () => { const d = new EventDispatcher(); d.addEventListener( 'a', function ( e ) { sinkBox.v += e.x; } ); return d; } )(), e: { type: 'a', x: 1 } } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.d.dispatchEvent( x.e ); },
	{ floor: ( x, n ) => { const f = function ( e ) { sinkBox.v += e.x; }; for ( let i = 0; i < n; i ++ ) { x.e.target = x.d; f.call( x.d, x.e ); x.e.target = null; } } } );
for ( const c of [ 1000, 10000 ] ) {

	add( 'EVT-003', `add ${c} listeners to one type`, () => ( { fs: Array.from( { length: c }, ( _, i ) => () => i ) } ), ( x, n ) => { for ( let r = 0; r < n; r ++ ) { const d = new EventDispatcher(); for ( let i = 0; i < c; i ++ ) d.addEventListener( 'a', x.fs[ i ] ); x.d = d; } }, { noBytes: true, per: c } );
	add( 'EVT-004', `remove ${c} listeners front to back`, () => ( { fs: Array.from( { length: c }, ( _, i ) => () => i ) } ), ( x, n ) => { for ( let r = 0; r < n; r ++ ) { const d = new EventDispatcher(); for ( let i = 0; i < c; i ++ ) d.addEventListener( 'a', x.fs[ i ] ); for ( let i = 0; i < c; i ++ ) d.removeEventListener( 'a', x.fs[ i ] ); } }, { noBytes: true, per: c } );

}

add( 'EVT-005', 'hasEventListener', () => { const d = new EventDispatcher(); const f = () => 1; d.addEventListener( 'a', f ); return { d, f }; }, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.d.hasEventListener( 'a', x.f ) ? 1 : 0; sinkBox.v += s; } );
for ( const t of [ 1, 8, 64 ] ) {

	add( 'EVT-006', `dispatch with ${t} registered types`, () => { const d = new EventDispatcher(); const es = []; for ( let i = 0; i < t; i ++ ) { d.addEventListener( 't' + i, noop ); es.push( { type: 't' + i } ); } return { d, es }; }, ( x, n ) => { const es = x.es, l = es.length; for ( let i = 0; i < n; i ++ ) x.d.dispatchEvent( es[ i % l ] ); } );

}

retained( 'EVT-007', 'dispatcher after add and remove of 1 listener', () => { const d = new EventDispatcher(); const f = () => 1; d.addEventListener( 'a', f ); d.removeEventListener( 'a', f ); return d; } );
retained( 'EVT-007', 'plain dispatcher', () => new EventDispatcher() );
add( 'EVT-008', 'read after shape change (half the objects have listeners)', () => { const arr = []; for ( let i = 0; i < 4096; i ++ ) { const o = new Object3D(); if ( i & 1 ) o.addEventListener( 'x', noop ); arr.push( o ); } return { arr }; }, ( x, n ) => { const a = x.arr; let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 4096; i ++ ) s += a[ i ].renderOrder; sinkBox.v += s; }, { per: 4096 } );
add( 'EVT-008', 'read, no listeners', () => { const arr = []; for ( let i = 0; i < 4096; i ++ ) arr.push( new Object3D() ); return { arr }; }, ( x, n ) => { const a = x.arr; let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 4096; i ++ ) s += a[ i ].renderOrder; sinkBox.v += s; }, { per: 4096 } );
add( 'EVT-010', 'new EventDispatcher + first listener', () => ( {} ), ( x, n ) => { let d; for ( let i = 0; i < n; i ++ ) { d = new EventDispatcher(); d.addEventListener( 'a', noop ); } sinkBox.v += d._listeners.a.length; }, { floor: ( x, n ) => { let d; for ( let i = 0; i < n; i ++ ) d = new EventDispatcher(); sinkBox.v += i; } } );

repro( 'EVT-009', 'nested dispatch of the same event object', () => {

	const d1 = new EventDispatcher(), d2 = new EventDispatcher();
	const ev = { type: 'x' };
	const seen = [];
	d1.addEventListener( 'x', e => { d2.dispatchEvent( e ); seen.push( [ 'first, after the nested dispatch', e.target === d1 ] ); } );
	d1.addEventListener( 'x', e => { seen.push( [ 'second', e.target === d1 ] ); } );
	d2.addEventListener( 'x', () => { } );
	d1.dispatchEvent( ev );
	return { reproduced: seen.some( s => s[ 1 ] === false ), seen };

} );
repro( 'OBJ-058', 'childadded listener that adds another object', () => {

	const parent = new Object3D(), other = new Object3D(), helper = new Object3D();
	const seen = [];
	parent.addEventListener( 'childadded', e => { if ( e.child === helper ) return; other.add( helper ); seen.push( [ 'first listener after its own add()', e.child !== null ] ); } );
	parent.addEventListener( 'childadded', e => { seen.push( [ 'second listener', e.child !== null ] ); } );
	parent.add( new Object3D() );
	return { reproduced: seen.some( s => s[ 1 ] === false ), seen };

} );
repro( 'OBJ-059', 'childremoved listener that removes another object', () => {

	const parent = new Object3D(), other = new Object3D(), helper = new Object3D(), child = new Object3D();
	other.add( helper ); parent.add( child );
	const seen = [];
	parent.addEventListener( 'childremoved', e => { other.remove( helper ); seen.push( [ 'first listener after its own remove()', e.child !== null ] ); } );
	parent.addEventListener( 'childremoved', e => { seen.push( [ 'second listener', e.child !== null ] ); } );
	parent.remove( child );
	return { reproduced: seen.some( s => s[ 1 ] === false ), seen };

} );

// ---------------------------------------------------------------------------- operations: Layers

const ly = () => ( { a: new Layers(), b: ( () => { const l = new Layers(); l.enable( 3 ); return l; } )() } );
add( 'LAY-001', 'test', ly, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.a.test( x.b ) ? 1 : 0; sinkBox.v += s; } );
add( 'LAY-002', 'set', ly, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.set( i & 15 ); } );
add( 'LAY-003', 'enable', ly, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.enable( i & 15 ); } );
add( 'LAY-004', 'toggle', ly, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.toggle( i & 15 ); } );
add( 'LAY-005', 'disable', ly, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.disable( i & 15 ); } );
add( 'LAY-006', 'isEnabled', ly, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.a.isEnabled( i & 15 ) ? 1 : 0; sinkBox.v += s; } );

// ---------------------------------------------------------------------------- operations: BufferAttribute

add( 'BAT-001', 'BufferAttribute( Float32Array )', () => ( { a: new Float32Array( 12 ) } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new BufferAttribute( x.a, 3 ); sinkBox.v += o.count; } );
add( 'BAT-001', 'BufferAttribute( Uint16Array )', () => ( { a: new Uint16Array( 12 ) } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new BufferAttribute( x.a, 3 ); sinkBox.v += o.count; } );
const NP = 300000;
add( 'BAT-002', 'Float32BufferAttribute( plain 900k )', () => ( { a: plain( NP * 3 ) } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new Float32BufferAttribute( x.a, 3 ); sinkBox.v += o.count; }, {
	floor: ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) { o = new Float32Array( x.a.length ); for ( let k = 0, l = x.a.length; k < l; k ++ ) o[ k ] = x.a[ k ]; } sinkBox.v += o.length; } } );
add( 'BAT-003', 'clone Float32BufferAttribute 900k', () => ( { a: new Float32BufferAttribute( floats( NP * 3 ), 3 ) } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = x.a.clone(); sinkBox.v += o.count; }, {
	floor: ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new Float32Array( x.a.array ); sinkBox.v += o.length; } } );
add( 'BAT-003', 'clone BufferAttribute 900k', () => ( { a: new BufferAttribute( floats( NP * 3 ), 3 ) } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = x.a.clone(); sinkBox.v += o.count; }, {
	floor: ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new Float32Array( x.a.array ); sinkBox.v += o.length; } } );
add( 'BAT-003', 'clone Uint16BufferAttribute 900k', () => ( { a: new Uint16BufferAttribute( new Uint16Array( NP * 3 ), 3 ) } ), ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = x.a.clone(); sinkBox.v += o.count; }, {
	floor: ( x, n ) => { let o; for ( let i = 0; i < n; i ++ ) o = new Uint16Array( x.a.array ); sinkBox.v += o.length; } } );
add( 'BAT-004', 'copy 900k', () => ( { a: new BufferAttribute( floats( NP * 3 ), 3 ), b: new BufferAttribute( new Float32Array( NP * 3 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.b.copy( x.a ); }, {
	floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.b.array.set( x.a.array ); } } );

for ( const k of [ 'f32', 'i16n' ] ) {

	add( 'BAT-005', `copyAt itemSize 3 ${k}`, () => ( { a: attrOf( k, 4096 ), b: attrOf( k, 4096, 3, 4 ) } ), ( x, n ) => { for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 1024; i ++ ) x.a.copyAt( i, x.b, 1023 - i ); }, { per: 1024 } );

}

add( 'BAT-006', 'copyArray( typed 900k )', () => ( { a: new BufferAttribute( new Float32Array( NP * 3 ), 3 ), s: floats( NP * 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.copyArray( x.s ); } );
add( 'BAT-034', 'copyArray( plain 900k )', () => ( { a: new BufferAttribute( new Float32Array( NP * 3 ), 3 ), s: plain( NP * 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.copyArray( x.s ); } );
add( 'BAT-035', 'set( typed 900k, 0 )', () => ( { a: new BufferAttribute( new Float32Array( NP * 3 ), 3 ), s: floats( NP * 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.set( x.s, 0 ); } );

const NV = 200000;
const mat4 = new Matrix4().compose( new Vector3( 1, 2, 3 ), new Quaternion().setFromEuler( new Euler( 0.3, 0.2, 0.1 ) ), new Vector3( 1.5, 1.5, 1.5 ) );
const mat3 = new Matrix3().getNormalMatrix( mat4 );
const uvm = new Matrix3().setUvTransform( 0.1, 0.2, 2, 2, 0.3, 0.5, 0.5 );
const loop3 = ( a, fn ) => { const arr = a.array, s = a.itemSize, l = a.count, v = new Vector3(); for ( let i = 0; i < l; i ++ ) { const j = i * s; v.x = arr[ j ]; v.y = arr[ j + 1 ]; v.z = arr[ j + 2 ]; fn( v ); arr[ j ] = v.x; arr[ j + 1 ] = v.y; arr[ j + 2 ] = v.z; } };
for ( const k of [ 'f32', 'i16n' ] ) {

	add( 'BAT-007', `applyMatrix3 itemSize 3 ${k}`, () => ( { a: attrOf( k, NV, 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.applyMatrix3( mat3 ); }, { per: NV, floor: k === 'f32' ? ( x, n ) => { for ( let i = 0; i < n; i ++ ) loop3( x.a, v => v.applyMatrix3( mat3 ) ); } : undefined } );
	add( 'BAT-007', `applyMatrix3 itemSize 2 ${k}`, () => ( { a: attrOf( k, NV, 2 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.applyMatrix3( uvm ); }, { per: NV } );
	add( 'BAT-008', `transformDirection itemSize 3 ${k}`, () => ( { a: attrOf( k, NV, 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.transformDirection( mat4 ); }, { per: NV, floor: k === 'f32' ? ( x, n ) => { for ( let i = 0; i < n; i ++ ) loop3( x.a, v => v.transformDirection( mat4 ) ); } : undefined } );
	add( 'BAT-008', `transformDirection itemSize 4 ${k}`, () => ( { a: attrOf( k, NV, 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.transformDirection( mat4 ); }, { per: NV, floor: k === 'f32' ? ( x, n ) => { for ( let i = 0; i < n; i ++ ) loop3( x.a, v => v.transformDirection( mat4 ) ); } : undefined } );

}

for ( const k of [ 'f32', 'i16n', 'f64' ] ) {

	add( 'BAT-009', `applyMatrix4 ${k}`, () => ( { a: attrOf( k, NV, 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.applyMatrix4( mat4 ); }, { per: NV } );
	add( 'BAT-010', `applyNormalMatrix ${k}`, () => ( { a: attrOf( k, NV, 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.applyNormalMatrix( mat3 ); }, { per: NV } );

}

const acc = ( id, name, fn ) => {

	for ( const k of [ 'f32', 'i16n' ] ) add( id, `${name} ${k}`, () => ( { a: attrOf( k, 4096, 4 ) } ), ( x, n ) => { let s = 0; const a = x.a; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 1024; i ++ ) s += fn( a, i ); sinkBox.v += s; }, { per: 1024 } );

};

acc( 'BAT-011', 'getX', ( a, i ) => a.getX( i ) ); acc( 'BAT-012', 'getY', ( a, i ) => a.getY( i ) ); acc( 'BAT-013', 'getZ', ( a, i ) => a.getZ( i ) ); acc( 'BAT-014', 'getW', ( a, i ) => a.getW( i ) );
acc( 'BAT-015', 'setX', ( a, i ) => { a.setX( i, 0.5 ); return 0; } ); acc( 'BAT-016', 'setY', ( a, i ) => { a.setY( i, 0.5 ); return 0; } ); acc( 'BAT-017', 'setZ', ( a, i ) => { a.setZ( i, 0.5 ); return 0; } ); acc( 'BAT-018', 'setW', ( a, i ) => { a.setW( i, 0.5 ); return 0; } );
acc( 'BAT-019', 'setXY', ( a, i ) => { a.setXY( i, 0.5, 0.25 ); return 0; } ); acc( 'BAT-020', 'setXYZ', ( a, i ) => { a.setXYZ( i, 0.5, 0.25, 0.125 ); return 0; } ); acc( 'BAT-021', 'setXYZW', ( a, i ) => { a.setXYZW( i, 0.5, 0.25, 0.125, 1 ); return 0; } );
acc( 'BAT-022', 'getComponent', ( a, i ) => a.getComponent( i, 2 ) ); acc( 'BAT-023', 'setComponent', ( a, i ) => { a.setComponent( i, 2, 0.5 ); return 0; } );
add( 'BAT-036', 'getX Int16 normalized against Float32', () => ( { a: attrOf( 'i16n', 4096 ), b: attrOf( 'f32', 4096 ) } ), ( x, n ) => { let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 1024; i ++ ) s += x.a.getX( i ); sinkBox.v += s; }, { per: 1024, floor: ( x, n ) => { let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 1024; i ++ ) s += x.b.getX( i ); sinkBox.v += s; } } );

const NJ = 1000000;
add( 'BAT-024', 'toJSON 1M floats (Array.from)', () => ( { a: new BufferAttribute( floats( NJ ), 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.a.toJSON().array.length; }, { per: NJ } );
add( 'BAT-024', 'slice.call', () => ( { a: new BufferAttribute( floats( NJ ), 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += Array.prototype.slice.call( x.a.array ).length; }, { per: NJ } );
add( 'BAT-024', 'indexed loop', () => ( { a: new BufferAttribute( floats( NJ ), 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const s = x.a.array, l = s.length, o = new Array( l ); for ( let k = 0; k < l; k ++ ) o[ k ] = s[ k ]; sinkBox.v += o.length; } }, { per: NJ } );
add( 'BAT-024', 'push loop', () => ( { a: new BufferAttribute( floats( NJ ), 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const s = x.a.array, o = []; for ( let k = 0, l = s.length; k < l; k ++ ) o.push( s[ k ] ); sinkBox.v += o.length; } }, { per: NJ } );
add( 'BAT-024', 'spread [ ...typed ]', () => ( { a: new BufferAttribute( floats( NJ ), 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += [ ...x.a.array ].length; }, { per: NJ } );

add( 'BAT-025', 'addUpdateRange + clearUpdateRanges', () => ( { a: new BufferAttribute( new Float32Array( 30 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.a.addUpdateRange( 0, 3 ); x.a.clearUpdateRanges(); } } );
add( 'BAT-026', 'needsUpdate = true', () => ( { a: new BufferAttribute( new Float32Array( 30 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.needsUpdate = true; } );
add( 'BAT-027', 'setUsage', () => ( { a: new BufferAttribute( new Float32Array( 30 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.setUsage( DynamicDrawUsage ); } );
add( 'BAT-032', 'onUpload', () => ( { a: new BufferAttribute( new Float32Array( 30 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.onUpload( noop ); } );
add( 'BAT-028', 'Float16BufferAttribute( plain 300k x 3 )', () => ( { a: plain( NP * 3 ).map( v => v / 10 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new Float16BufferAttribute( x.a, 3 ).count; } );
add( 'BAT-028', 'Float16BufferAttribute getX + setXYZ', () => ( { a: new Float16BufferAttribute( plain( 4096 * 3 ).map( v => v / 10 ), 3 ) } ), ( x, n ) => { let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 1024; i ++ ) { s += x.a.getX( i ); x.a.setXYZ( i, 0.5, 0.25, 0.125 ); } sinkBox.v += s; }, { per: 1024 } );
for ( const [ name, C ] of [ [ 'Int16BufferAttribute', Int16BufferAttribute ], [ 'Uint32BufferAttribute', Uint32BufferAttribute ] ] ) {

	add( 'BAT-033', `${name}( plain 900k )`, () => ( { a: plain( NP * 3 ).map( v => Math.abs( v | 0 ) ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new C( x.a, 3 ).count; } );
	add( 'BAT-033', `${name}( typed 900k )`, () => ( { a: ( C === Int16BufferAttribute ? new Int16Array( NP * 3 ) : new Uint32Array( NP * 3 ) ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new C( x.a, 3 ).count; }, { floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.a.slice().length; } } );

}

// ---------------------------------------------------------------------------- operations: interleaved

for ( const [ id, name, call ] of [ [ 'INT-001', 'applyMatrix4', a => a.applyMatrix4( mat4 ) ], [ 'INT-002', 'applyNormalMatrix', a => a.applyNormalMatrix( mat3 ) ], [ 'INT-003', 'transformDirection', a => a.transformDirection( mat4 ) ] ] ) {

	add( id, `interleaved ${name} stride 8`, () => ( { a: interleavedOf( NV ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) call( x.a ); }, { per: NV, floor: ( x, n ) => {

		const arr = x.a.data.array, st = x.a.data.stride, off = x.a.offset, v = new Vector3(), l = x.a.data.count;
		for ( let i = 0; i < n; i ++ ) for ( let k = 0; k < l; k ++ ) { const j = k * st + off; v.x = arr[ j ]; v.y = arr[ j + 1 ]; v.z = arr[ j + 2 ]; if ( id === 'INT-001' ) v.applyMatrix4( mat4 ); else if ( id === 'INT-002' ) v.applyNormalMatrix( mat3 ); else v.transformDirection( mat4 ); arr[ j ] = v.x; arr[ j + 1 ] = v.y; arr[ j + 2 ] = v.z; }

	} } );

}

add( 'INT-004', 'InterleavedBufferAttribute.clone() 300k verts', () => ( { a: interleavedOf( 300000, 8, 0 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.a.clone().count; }, {
	floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const a = x.a, arr = a.data.array, st = a.data.stride, l = a.count, o = new Float32Array( l * 3 ); let q = 0; for ( let k = 0; k < l; k ++ ) { const j = k * st + a.offset; o[ q ++ ] = arr[ j ]; o[ q ++ ] = arr[ j + 1 ]; o[ q ++ ] = arr[ j + 2 ]; } sinkBox.v += o.length; } } } );
add( 'INT-005', 'InterleavedBufferAttribute.toJSON() 300k verts', () => ( { a: interleavedOf( 300000, 8, 0 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.a.toJSON().array.length; } );
for ( const k of [ 'f32', 'i16n' ] ) {

	const ia = () => { const [ C, nm ] = KINDS[ k ](); const data = new InterleavedBuffer( new C( 4096 * 8 ), 8 ); return { a: new InterleavedBufferAttribute( data, 4, 0, nm ) }; };
	const acc2 = ( id, name, fn ) => add( id, `interleaved ${name} ${k}`, ia, ( x, n ) => { let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 1024; i ++ ) s += fn( x.a, i ); sinkBox.v += s; }, { per: 1024 } );
	acc2( 'INT-006', 'getX', ( a, i ) => a.getX( i ) ); acc2( 'INT-021', 'getY', ( a, i ) => a.getY( i ) ); acc2( 'INT-007', 'setXYZ', ( a, i ) => { a.setXYZ( i, 0.5, 0.25, 0.125 ); return 0; } );
	acc2( 'INT-009', 'getComponent', ( a, i ) => a.getComponent( i, 2 ) ); acc2( 'INT-010', 'setXYZW', ( a, i ) => { a.setXYZW( i, 0.5, 0.25, 0.125, 1 ); return 0; } );
	acc2( 'INT-022', 'setX', ( a, i ) => { a.setX( i, 0.5 ); return 0; } ); acc2( 'INT-023', 'setXY', ( a, i ) => { a.setXY( i, 0.5, 0.25 ); return 0; } );

}

add( 'INT-008', 'count and array getters', () => ( { a: interleavedOf( 1024 ) } ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.a.count + x.a.array.length; sinkBox.v += s; } );
add( 'INT-011', 'InterleavedBuffer.toJSON( data ) 1M floats', () => ( { b: new InterleavedBuffer( floats( NJ ), 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.b.toJSON( {} ).stride; }, {
	floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const u = new Uint32Array( x.b.array.buffer, x.b.array.byteOffset, x.b.array.length ); const l = u.length, o = new Array( l ); for ( let k = 0; k < l; k ++ ) o[ k ] = u[ k ]; sinkBox.v += o.length; } } } );
repro( 'INT-012', 'InterleavedBuffer.toJSON of Uint8Array( 10 ), stride 2', () => {

	const b = new InterleavedBuffer( new Uint8Array( 10 ), 2 );
	try { b.toJSON( {} ); return { reproduced: false }; } catch ( e ) { return { reproduced: true, error: String( e ) }; }

} );
add( 'INT-013', 'InterleavedBuffer.copyAt', () => ( { a: new InterleavedBuffer( floats( 4096 * 8 ), 8 ), b: new InterleavedBuffer( floats( 4096 * 8, 2 ), 8 ) } ), ( x, n ) => { for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 512; i ++ ) x.a.copyAt( i, x.b, 511 - i ); }, { per: 512 } );
add( 'INT-014', 'InterleavedBuffer.clone( data ) 1M floats', () => ( { b: new InterleavedBuffer( floats( NJ ), 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.b.clone( {} ).stride; }, { floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.b.array.slice( 0 ).length; } } );
add( 'INT-015', 'InterleavedBuffer.toJSON( data ) sub array view', () => ( { b: new InterleavedBuffer( floats( 4096 ).subarray( 4, 4000 ), 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.b.toJSON( {} ).stride; } );
add( 'INT-016', 'InterleavedBuffer.copy 1M floats', () => ( { a: new InterleavedBuffer( floats( NJ ), 4 ), b: new InterleavedBuffer( new Float32Array( NJ ), 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.b.copy( x.a ); }, { floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.b.array.set( x.a.array ); } } );
add( 'INT-017', 'InstancedBufferAttribute.clone 900k', () => ( { a: new InstancedBufferAttribute( floats( NP * 3 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.a.clone().count; }, { floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new Float32Array( x.a.array ).length; } } );
add( 'INT-018', 'InstancedBufferAttribute.toJSON 900k', () => ( { a: new InstancedBufferAttribute( floats( NP * 3 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.a.toJSON().array.length; }, { per: NP * 3 } );
add( 'INT-019', 'InstancedInterleavedBuffer.clone( data ) 1M floats', () => ( { b: new InstancedInterleavedBuffer( floats( NJ ), 4, 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.b.clone( {} ).stride; } );
add( 'INT-024', 'InstancedBufferGeometry.copy 100k instances', () => { const g = new InstancedBufferGeometry(); g.setAttribute( 'position', new BufferAttribute( floats( 36 ), 3 ) ); g.setAttribute( 'offset', new InstancedBufferAttribute( floats( 300000 ), 3 ) ); g.setAttribute( 'color', new InstancedBufferAttribute( floats( 400000 ), 4 ) ); return { g }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.clone().instanceCount; } );
add( 'INT-025', 'GLBufferAttribute setters', () => ( { a: new GLBufferAttribute( {}, 5126, 3, 4, 100 ), b: {} } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.a.setBuffer( x.b ); x.a.setType( 5126, 4 ); x.a.setItemSize( 3 ); x.a.setCount( 100 ); } } );

// ---------------------------------------------------------------------------- operations: BufferGeometry

add( 'GEO-001', 'new BufferGeometry', () => ( {} ), ( x, n ) => { let g; for ( let i = 0; i < n; i ++ ) g = new BufferGeometry(); sinkBox.v += g.id; } );
for ( const orders of [ 1, 8 ] ) {

	add( 'GEO-002', `geometry.attributes.position read, ${orders} insertion orders`, () => {

		const names = [ 'position', 'normal', 'uv', 'color', 'uv1', 'tangent' ]; const arr = [];
		for ( let i = 0; i < 2048; i ++ ) { const g = new BufferGeometry(); const o = names.slice(); const rot = i % orders; o.push( ...o.splice( 0, rot % names.length ) ); if ( orders > 1 && rot > 3 ) o.reverse(); for ( const nme of o ) g.setAttribute( nme, new BufferAttribute( new Float32Array( 6 ), 3 ) ); arr.push( g ); }
		return { arr };

	}, ( x, n ) => { const a = x.arr; let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 2048; i ++ ) s += a[ i ].attributes.position.count; sinkBox.v += s; }, { per: 2048 } );

}

add( 'GEO-003', 'attributes.position read after deleteAttribute', () => { const arr = []; for ( let i = 0; i < 2048; i ++ ) { const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( 6 ), 3 ) ); g.setAttribute( 'uv', new BufferAttribute( new Float32Array( 4 ), 2 ) ); g.setAttribute( 'normal', new BufferAttribute( new Float32Array( 6 ), 3 ) ); g.deleteAttribute( 'uv' ); arr.push( g ); } return { arr }; },
	( x, n ) => { const a = x.arr; let s = 0; for ( let r = 0; r < n; r ++ ) for ( let i = 0; i < 2048; i ++ ) s += a[ i ].attributes.position.count; sinkBox.v += s; }, { per: 2048, floor: ( x, n ) => { /* fresh geometries without delete are measured in GEO-002 */ sinkBox.v += n; } } );
add( 'GEO-004', 'getAttribute( constant )', () => { const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( 6 ), 3 ) ); return { g }; }, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.g.getAttribute( 'position' ).count; sinkBox.v += s; } );
add( 'GEO-005', 'setAttribute', () => ( { g: new BufferGeometry(), a: new BufferAttribute( new Float32Array( 6 ), 3 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.setAttribute( 'position', x.a ); } );
add( 'GEO-006', 'hasAttribute', () => { const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( new Float32Array( 6 ), 3 ) ); return { g }; }, ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.g.hasAttribute( 'position' ) ? 1 : 0; sinkBox.v += s; } );
add( 'GEO-007', 'setIndex( plain 3M )', () => { const a = new Array( 3000000 ); for ( let i = 0; i < a.length; i ++ ) a[ i ] = i % 60000; return { a }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new BufferGeometry().setIndex( x.a ).index.count; } );
add( 'GEO-007', 'setIndex( Uint32Array 3M )', () => ( { a: new BufferAttribute( new Uint32Array( 3000000 ), 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new BufferGeometry().setIndex( x.a ).index.count; } );
add( 'GEO-008', 'addGroup + clearGroups', () => ( { g: new BufferGeometry() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.g.addGroup( 0, 3, 1 ); x.g.clearGroups(); } } );
add( 'GEO-009', 'setDrawRange', () => ( { g: new BufferGeometry() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.setDrawRange( 0, 3 ); } );

const bigGeo = ( count, withTangent = false ) => () => {

	const g = new BufferGeometry();
	g.setAttribute( 'position', new BufferAttribute( floats( count * 3 ), 3 ) );
	g.setAttribute( 'normal', new BufferAttribute( floats( count * 3, 2, 2 ), 3 ) );
	if ( withTangent ) g.setAttribute( 'tangent', new BufferAttribute( floats( count * 4, 3, 2 ), 4 ) );
	g.computeBoundingBox(); g.computeBoundingSphere();
	return { g };

};

add( 'GEO-010', 'applyMatrix4 position+normal, bounds set, 200k', bigGeo( NV ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.applyMatrix4( mat4 ); }, { per: NV } );
add( 'GEO-010', 'applyMatrix4 position+normal+tangent, bounds set, 200k', bigGeo( NV, true ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.applyMatrix4( mat4 ); }, { per: NV } );
add( 'GEO-010', 'applyMatrix4 position+normal, no bounds, 200k', () => { const x = bigGeo( NV )(); x.g.boundingBox = null; x.g.boundingSphere = null; return x; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.applyMatrix4( mat4 ); }, { per: NV } );
add( 'GEO-011', 'applyMatrix4 of a 3 vertex geometry (Matrix3 allocation)', () => { const g = new BufferGeometry(); g.setAttribute( 'position', new BufferAttribute( floats( 9 ), 3 ) ); g.setAttribute( 'normal', new BufferAttribute( floats( 9 ), 3 ) ); return { g }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.applyMatrix4( mat4 ); } );
add( 'GEO-012', 'tangent pass: transformDirection itemSize 4 f32', () => ( { a: attrOf( 'f32', NV, 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.a.transformDirection( mat4 ); }, { per: NV } );
add( 'GEO-013', 'rotateX().translate().scale() with bounds, 200k', bigGeo( NV ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.rotateX( 0.1 ).translate( 1, 2, 3 ).scale( 1.001, 1.001, 1.001 ); }, { per: NV } );
add( 'GEO-014', 'center() 200k', bigGeo( NV ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.center(); }, { per: NV } );
add( 'GEO-038', 'lookAt', bigGeo( 3 ), ( x, n ) => { const v = new Vector3( 1, 2, 3 ); for ( let i = 0; i < n; i ++ ) x.g.lookAt( v ); } );

const pts = c => () => { const r = lcg( 5 ); const arr = []; for ( let i = 0; i < c; i ++ ) arr.push( new Vector3( r(), r(), r() ) ); return { pts: arr }; };
const typedPoints = ( p ) => { const a = new Float32Array( p.length * 3 ); for ( let i = 0, l = p.length; i < l; i ++ ) { const q = p[ i ]; a[ i * 3 ] = q.x; a[ i * 3 + 1 ] = q.y; a[ i * 3 + 2 ] = q.z || 0; } return new BufferAttribute( a, 3 ); };
for ( const c of [ 100, 10000, 300000 ] ) {

	add( 'GEO-015', `setFromPoints ${c} (no position yet)`, pts( c ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new BufferGeometry().setFromPoints( x.pts ).attributes.position.count; }, {
		per: c, floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const g = new BufferGeometry(); g.setAttribute( 'position', typedPoints( x.pts ) ); sinkBox.v += g.attributes.position.count; } } } );

}

add( 'GEO-016', 'setFromPoints into an existing position attribute 300k', () => { const x = pts( 300000 )(); x.g = new BufferGeometry().setFromPoints( x.pts ); return x; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.setFromPoints( x.pts ); }, { per: 300000 } );

const morphGeo = ( count, targets, relative ) => () => {

	const g = new BufferGeometry();
	g.setAttribute( 'position', new BufferAttribute( floats( count * 3 ), 3 ) );
	g.morphAttributes.position = []; for ( let t = 0; t < targets; t ++ ) g.morphAttributes.position.push( new BufferAttribute( floats( count * 3, 20 + t, 10 ), 3 ) );
	g.morphTargetsRelative = relative;
	return { g };

};

add( 'GEO-017', 'computeBoundingSphere 20k x 50 morph targets (relative)', morphGeo( 20000, 50, true ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.computeBoundingSphere(); }, { per: 1000000, floor: ( x, n ) => {

	const g = x.g, c = new Vector3(), box = new Box3().setFromBufferAttribute( g.attributes.position ); box.getCenter( c );
	for ( let i = 0; i < n; i ++ ) { let m = 0; const p = g.attributes.position.array; for ( const t of g.morphAttributes.position ) { const a = t.array; for ( let j = 0, l = t.count; j < l; j ++ ) { const k = j * 3; const px = a[ k ] + p[ k ] - c.x, py = a[ k + 1 ] + p[ k + 1 ] - c.y, pz = a[ k + 2 ] + p[ k + 2 ] - c.z; m = Math.max( m, px * px + py * py + pz * pz ); } } sinkBox.v += m; }

} } );
add( 'GEO-018', 'computeBoundingBox 20k x 50 morph targets', morphGeo( 20000, 50, false ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.computeBoundingBox(); }, { per: 1000000 } );

// computeTangents and the typed floor (same algorithm, Float64Array accumulators, direct reads of Float32 attributes)
function computeTangentsTyped( geometry ) {

	const index = geometry.index, attributes = geometry.attributes;
	const pos = attributes.position.array, nor = attributes.normal.array, uv = attributes.uv.array;
	const count = attributes.position.count;
	let tangentAttribute = geometry.getAttribute( 'tangent' );
	if ( tangentAttribute === undefined || tangentAttribute.count !== count ) { tangentAttribute = new BufferAttribute( new Float32Array( 4 * count ), 4 ); geometry.setAttribute( 'tangent', tangentAttribute ); }
	const tan1 = new Float64Array( count * 3 ), tan2 = new Float64Array( count * 3 ), used = new Uint8Array( count );
	const ia = index.array;
	for ( let j = 0, jl = Math.min( index.count, ia.length ); j < jl; j += 3 ) {

		const a = ia[ j ], b = ia[ j + 1 ], c = ia[ j + 2 ];
		used[ a ] = used[ b ] = used[ c ] = 1;
		const ax = pos[ a * 3 ], ay = pos[ a * 3 + 1 ], az = pos[ a * 3 + 2 ];
		const bx = pos[ b * 3 ] - ax, by = pos[ b * 3 + 1 ] - ay, bz = pos[ b * 3 + 2 ] - az;
		const cx = pos[ c * 3 ] - ax, cy = pos[ c * 3 + 1 ] - ay, cz = pos[ c * 3 + 2 ] - az;
		const ubx = uv[ b * 2 ] - uv[ a * 2 ], uby = uv[ b * 2 + 1 ] - uv[ a * 2 + 1 ], ucx = uv[ c * 2 ] - uv[ a * 2 ], ucy = uv[ c * 2 + 1 ] - uv[ a * 2 + 1 ];
		const r = 1.0 / ( ubx * ucy - ucx * uby );
		if ( ! isFinite( r ) ) continue;
		const sx = ( bx * ucy + cx * - uby ) * r, sy = ( by * ucy + cy * - uby ) * r, sz = ( bz * ucy + cz * - uby ) * r;
		const tx = ( cx * ubx + bx * - ucx ) * r, ty = ( cy * ubx + by * - ucx ) * r, tz = ( cz * ubx + bz * - ucx ) * r;
		for ( const v of [ a, b, c ] ) { tan1[ v * 3 ] += sx; tan1[ v * 3 + 1 ] += sy; tan1[ v * 3 + 2 ] += sz; tan2[ v * 3 ] += tx; tan2[ v * 3 + 1 ] += ty; tan2[ v * 3 + 2 ] += tz; }

	}

	const out = tangentAttribute.array;
	for ( let v = 0; v < count; v ++ ) {

		if ( ! used[ v ] ) continue;
		let nx = nor[ v * 3 ], ny = nor[ v * 3 + 1 ], nz = nor[ v * 3 + 2 ];
		const tx = tan1[ v * 3 ], ty = tan1[ v * 3 + 1 ], tz = tan1[ v * 3 + 2 ];
		const d = nx * tx + ny * ty + nz * tz;
		let px = tx - nx * d, py = ty - ny * d, pz = tz - nz * d;
		const l = Math.sqrt( px * px + py * py + pz * pz ) || 1;
		px /= l; py /= l; pz /= l;
		const cx = ny * tz - nz * ty, cy = nz * tx - nx * tz, cz = nx * ty - ny * tx;
		const w = ( cx * tan2[ v * 3 ] + cy * tan2[ v * 3 + 1 ] + cz * tan2[ v * 3 + 2 ] ) < 0 ? - 1 : 1;
		out[ v * 4 ] = px; out[ v * 4 + 1 ] = py; out[ v * 4 + 2 ] = pz; out[ v * 4 + 3 ] = w;

	}

}

for ( const w of [ 316, 1000 ] ) {

	add( 'GEO-019', `computeTangents grid ${( w + 1 ) * ( w + 1 )} vertices`, () => ( { g: grid( w, w ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.computeTangents(); }, {
		per: ( w + 1 ) * ( w + 1 ), floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) computeTangentsTyped( x.g ); }, maxN: 2 } );

}

for ( const w of [ 316, 1000 ] ) {

	add( 'GEO-022', `computeVertexNormals indexed grid ${( w + 1 ) * ( w + 1 )} vertices`, () => ( { g: grid( w, w ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.computeVertexNormals(); }, { per: ( w + 1 ) * ( w + 1 ) } );

}

add( 'GEO-022', 'computeVertexNormals non indexed 300k triangles', () => ( { g: grid( 387, 387 ).toNonIndexed() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.computeVertexNormals(); }, { per: 900000 } );
add( 'GEO-023', 'normalizeNormals 1M', bigGeo( 1000000 ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.normalizeNormals(); }, { per: 1000000 } );

const toNonIndexedFloor = ( geometry ) => {

	const indices = geometry.index.array; const g2 = new BufferGeometry();
	for ( const name in geometry.attributes ) {

		const a = geometry.attributes[ name ], array = a.array, itemSize = a.itemSize, array2 = new array.constructor( indices.length * itemSize );
		let q = 0;
		if ( a.isInterleavedBufferAttribute ) { const st = a.data.stride, off = a.offset; for ( let i = 0, l = indices.length; i < l; i ++ ) { let k = indices[ i ] * st + off; for ( let j = 0; j < itemSize; j ++ ) array2[ q ++ ] = array[ k ++ ]; } }
		else for ( let i = 0, l = indices.length; i < l; i ++ ) { let k = indices[ i ] * itemSize; for ( let j = 0; j < itemSize; j ++ ) array2[ q ++ ] = array[ k ++ ]; }
		g2.setAttribute( name, new BufferAttribute( array2, itemSize, a.normalized ) );

	}

	return g2;

};

for ( const k of [ 'f32', 'i16n' ] ) {

	add( 'GEO-024', `toNonIndexed grid 300k triangles ${k}`, () => { const g = grid( 387, 387 ); if ( k !== 'f32' ) { const p = g.attributes.position; const q = attrOf( k, p.count, 3 ); g.setAttribute( 'position', q ); } return { g }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.toNonIndexed().attributes.position.count; }, { per: 900000, floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += toNonIndexedFloor( x.g ).attributes.position.count; } } );

}

add( 'GEO-039', 'toNonIndexed peak: bytes allocated for 300k triangles x 3 attributes', () => ( { g: grid( 387, 387 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.toNonIndexed().attributes.position.count; }, { per: 900000 } );
add( 'GEO-026', 'geometry.toJSON() index 3M (slice.call) + positions', () => ( { g: grid( 707, 707 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.toJSON().data.index.array.length; }, { per: 3000000 } );
add( 'GEO-026', 'index only: slice.call 3M', () => ( { a: new Uint32Array( 3000000 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += Array.prototype.slice.call( x.a ).length; }, { per: 3000000 } );
add( 'GEO-026', 'index only: Array.from 3M', () => ( { a: new Uint32Array( 3000000 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += Array.from( x.a ).length; }, { per: 3000000 } );
add( 'GEO-026', 'index only: indexed loop 3M', () => ( { a: new Uint32Array( 3000000 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const s = x.a, l = s.length, o = new Array( l ); for ( let k = 0; k < l; k ++ ) o[ k ] = s[ k ]; sinkBox.v += o.length; } }, { per: 3000000 } );
add( 'GEO-027', 'JSON.parse( JSON.stringify( 10k groups ) )', () => ( { groups: Array.from( { length: 10000 }, ( _, i ) => ( { start: i * 3, count: 3, materialIndex: i & 3 } ) ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += JSON.parse( JSON.stringify( x.groups ) ).length; } );
add( 'GEO-028', 'Object.keys( userData ).length', () => ( { u: {} } ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += Object.keys( x.u ).length; sinkBox.v += s; } );
add( 'GEO-029', 'geometry.clone() grid 300k triangles', () => ( { g: grid( 387, 387 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.clone().attributes.position.count; }, {
	floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const g = x.g, g2 = new BufferGeometry(); for ( const name in g.attributes ) g2.setAttribute( name, new BufferAttribute( new g.attributes[ name ].array.constructor( g.attributes[ name ].array ), g.attributes[ name ].itemSize ) ); g2.setIndex( new BufferAttribute( new g.index.array.constructor( g.index.array ), 1 ) ); sinkBox.v += g2.attributes.position.count; } } } );
add( 'GEO-030', 'SphereGeometry().clone()', () => ( { g: new SphereGeometry() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.g.clone().attributes.position.count; }, { floor: ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new BufferGeometry().copy( x.g ).attributes.position.count; } } );
add( 'GEO-032', 'dispose', () => ( { g: new BufferGeometry() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.dispose(); } );
for ( const k of [ 'f32', 'i16n' ] ) {

	add( 'GEO-034', `Box3.setFromBufferAttribute ${k} 200k`, () => ( { a: attrOf( k, NV ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += new Box3().setFromBufferAttribute( x.a ).min.x; }, { per: NV } );
	add( 'GEO-041', `computeBoundingSphere ${k} 200k`, () => { const g = new BufferGeometry(); g.setAttribute( 'position', attrOf( k, NV ) ); return { g }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.computeBoundingSphere(); }, { per: NV } );

}

add( 'GEO-036', 'index scan: max of a 3M Uint32 index (cost of a 16 bit check)', () => ( { a: new Uint32Array( 3000000 ).map( ( _, i ) => i % 60000 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const a = x.a; let m = 0; for ( let k = 0, l = a.length; k < l; k ++ ) if ( a[ k ] > m ) m = a[ k ]; sinkBox.v += m; } }, { per: 3000000 } );

// ---------------------------------------------------------------------------- operations: Raycaster

const rcTree = kind => () => {

	const root = new Group(); const g = new BoxGeometry(); g.computeBoundingSphere(); g.computeBoundingBox(); const m = new MeshBasicMaterial();
	const rc = new Raycaster( new Vector3( 0, 0, 100 ), new Vector3( 0, 0, 1 ) );
	for ( let i = 0; i < 10000; i ++ ) {

		let o;
		if ( kind === 'groups' ) o = new Group(); else if ( kind === 'meshes' ) o = new Mesh( g, m ); else { const c = i % 5; o = c === 0 ? new Group() : c === 1 ? new Mesh( g, m ) : c === 2 ? new Line( g, m ) : c === 3 ? new Points( g, m ) : new Sprite(); }
		o.position.set( 10 + ( i % 7 ), 10, 0 ); root.add( o );

	}

	root.updateMatrixWorld( true );
	return { root, rc };

};

for ( const kind of [ 'groups', 'meshes', 'mixed' ] ) {

	add( 'RAY-002', `intersectObject 10k ${kind}`, rcTree( kind ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.rc.intersectObject( x.root, true ).length; }, { per: 10000 } );

}

for ( const k of [ 0, 1, 10, 1000 ] ) {

	add( 'RAY-001', `intersectObject with ${k} hits`, () => { const o = new Object3D(); o.raycast = ( rc, out ) => { for ( let i = 0; i < k; i ++ ) out.push( { distance: ( ( i * 7919 ) % 1000 ) / 10, object: o } ); }; return { o, rc: new Raycaster() }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.rc.intersectObject( x.o, false ).length; } );

}

add( 'RAY-004', 'new Raycaster', () => ( {} ), ( x, n ) => { let r; for ( let i = 0; i < n; i ++ ) r = new Raycaster(); sinkBox.v += r.near; } );
add( 'RAY-005', 'setFromCamera perspective', () => { const c = new PerspectiveCamera(); c.position.set( 0, 0, 5 ); c.updateMatrixWorld( true ); return { c, rc: new Raycaster(), v: new Vector2( 0.2, 0.3 ) }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.rc.setFromCamera( x.v, x.c ); } );
add( 'RAY-005', 'setFromCamera orthographic', () => { const c = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 ); c.position.set( 0, 0, 5 ); c.updateMatrixWorld( true ); return { c, rc: new Raycaster(), v: new Vector2( 0.2, 0.3 ) }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.rc.setFromCamera( x.v, x.c ); } );
add( 'RAY-006', 'setFromXRController', () => ( { c: new Object3D(), rc: new Raycaster() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.rc.setFromXRController( x.c ); } );
add( 'RAY-010', 'set', () => ( { rc: new Raycaster(), o: new Vector3( 1, 2, 3 ), d: new Vector3( 0, 0, 1 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.rc.set( x.o, x.d ); } );
add( 'RAY-011', 'intersectObjects 100 roots of one Group each', () => { const roots = []; for ( let i = 0; i < 100; i ++ ) roots.push( new Group() ); return { roots, rc: new Raycaster() }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) sinkBox.v += x.rc.intersectObjects( x.roots, true ).length; }, { per: 100 } );

// ---------------------------------------------------------------------------- operations: RenderTarget, Uniform, Timer

add( 'RT-001', 'new RenderTarget( 256, 256 )', () => ( {} ), ( x, n ) => { let r; for ( let i = 0; i < n; i ++ ) r = new RenderTarget( 256, 256 ); sinkBox.v += r.width; } );
add( 'RT-002', '_setTextureOptions', () => ( { r: new RenderTarget( 4, 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.r._setTextureOptions( { magFilter: 1006 } ); } );
add( 'RT-003', 'setSize unchanged', () => ( { r: new RenderTarget( 64, 64 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.r.setSize( 64, 64 ); } );
add( 'RT-003', 'setSize changed', () => ( { r: new RenderTarget( 64, 64 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.r.setSize( 64 + ( i & 1 ), 64 ); } );
add( 'RT-005', 'clone 1 texture', () => ( { r: new RenderTarget( 64, 64 ) } ), ( x, n ) => { let c; for ( let i = 0; i < n; i ++ ) c = x.r.clone(); sinkBox.v += c.width; } );
add( 'RT-005', 'clone 4 textures', () => ( { r: new RenderTarget( 64, 64, { count: 4 } ) } ), ( x, n ) => { let c; for ( let i = 0; i < n; i ++ ) c = x.r.clone(); sinkBox.v += c.width; } );
add( 'RT-006', 'dispose', () => ( { r: new RenderTarget( 4, 4 ) } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.r.dispose(); } );
add( 'RT-008', 'new RenderTarget3D', () => ( {} ), ( x, n ) => { let r; for ( let i = 0; i < n; i ++ ) r = new RenderTarget3D( 8, 8, 8 ); sinkBox.v += r.width; } );
add( 'RT-009', 'texture getter and setter', () => { const r = new RenderTarget( 4, 4 ); return { r, t: r.texture }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.r.texture = x.t; sinkBox.v += x.r.texture === x.t ? 1 : 0; } } );
repro( 'RT-004', 'copy() does not dispose the textures it replaces', () => {

	const a = new RenderTarget( 4, 4 ), b = new RenderTarget( 4, 4 );
	let disposed = 0; const old = a.texture; old.addEventListener( 'dispose', () => disposed ++ );
	a.copy( b );
	return { reproduced: a.texture !== old && disposed === 0, detail: 'old texture replaced: ' + ( a.texture !== old ) + ', dispose events: ' + disposed };

} );

add( 'UNI-001', 'Uniform.clone number', () => ( { u: new Uniform( 1 ) } ), ( x, n ) => { let c; for ( let i = 0; i < n; i ++ ) c = x.u.clone(); sinkBox.v += c.value; } );
add( 'UNI-001', 'Uniform.clone Vector3', () => ( { u: new Uniform( new Vector3() ) } ), ( x, n ) => { let c; for ( let i = 0; i < n; i ++ ) c = x.u.clone(); sinkBox.v += c.value.x; } );
add( 'UNI-001', 'Uniform.clone Matrix4', () => ( { u: new Uniform( new Matrix4() ) } ), ( x, n ) => { let c; for ( let i = 0; i < n; i ++ ) c = x.u.clone(); sinkBox.v += c.value.elements[ 0 ]; } );
add( 'UNI-005', 'new Uniform', () => ( {} ), ( x, n ) => { let c; for ( let i = 0; i < n; i ++ ) c = new Uniform( 1 ); sinkBox.v += c.value; } );
add( 'UNI-002', 'UniformsGroup.copy 100 uniforms', () => { const g = new UniformsGroup(); for ( let i = 0; i < 100; i ++ ) g.add( new Uniform( i & 1 ? new Vector3() : 1 ) ); return { g, t: new UniformsGroup() }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.t.copy( x.g ); }, { per: 100 } );
add( 'UNI-003', 'UniformsGroup.remove (100 uniforms)', () => { const g = new UniformsGroup(); const us = []; for ( let i = 0; i < 100; i ++ ) { const u = new Uniform( 1 ); us.push( u ); g.add( u ); } return { g, us }; }, ( x, n ) => { for ( let i = 0; i < n; i ++ ) { const u = x.us[ 99 ]; x.g.remove( u ); x.g.add( u ); } } );
add( 'UNI-004', 'UniformsGroup.dispose', () => ( { g: new UniformsGroup() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.g.dispose(); } );
add( 'TIM-001', 'Clock.getDelta', () => ( { c: new Clock() } ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.c.getDelta(); sinkBox.v += s; } );
add( 'TIM-002', 'Clock.getElapsedTime', () => ( { c: new Clock() } ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.c.getElapsedTime(); sinkBox.v += s; } );
add( 'TIM-003', 'Timer.update() with performance.now()', () => ( { t: new Timer() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.t.update(); } );
add( 'TIM-003', 'Timer.update( timestamp )', () => ( { t: new Timer() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) x.t.update( i ); } );
add( 'TIM-004', 'Timer.getDelta + getElapsed', () => ( { t: new Timer() } ), ( x, n ) => { let s = 0; for ( let i = 0; i < n; i ++ ) s += x.t.getDelta() + x.t.getElapsed(); sinkBox.v += s; } );
add( 'TIM-005', 'Timer.setTimescale + reset', () => ( { t: new Timer() } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.t.setTimescale( 1 ); x.t.reset(); } } );
add( 'TIM-006', 'Timer.connect + disconnect', () => ( { t: new Timer(), d: { hidden: false, addEventListener() { }, removeEventListener() { } } } ), ( x, n ) => { for ( let i = 0; i < n; i ++ ) { x.t.connect( x.d ); x.t.disconnect(); } } );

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
