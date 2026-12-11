// node --expose-gc --allow-natives-syntax proto-pages.mjs <codeRoot> [count=100000] [clean|polluted] [classes=1]
// Omega-RAM / Omega-Pages measurement, not product code: what would the world matrices of a scene graph cost if the transforms lived in
// typed-array pages instead of in the objects?
//   A  dev: Scene.updateMatrixWorld() of count objects whose matrices are all recomputed ( matrixAutoUpdate true, every object recomposed )
//   B1 pages as storage, full 4x4 multiply: position / quaternion / scale in Float64Array pages, one flat loop over the objects in parent-first
//      order writes the world matrices into a page ( what the loop costs when the page is the data )
//   B2 as B1 with the multiply written for affine matrices ( last row 0 0 0 1 ): 36 products instead of 64
//   C  the objects stay authoritative ( the public API: object.position.set() ... ): gather position / quaternion / scale of every object into the
//      pages, run B1, scatter the world matrices into object.matrixWorld.elements ( what the loop costs when the application keeps its objects )
// All four write the same world matrices ( checked against A below ), so the comparison is time only.
const root = process.argv[ 2 ];
const count = + ( process.argv[ 3 ] || 100000 );
const mode = process.argv[ 4 ] || 'clean';
const classes = + ( process.argv[ 5 ] || 1 ); // number of different classes of the 3D objects ( 1: Object3D only )

const T = await import( root + '/src/Three.Core.js' );
const { Object3D, Group, Scene, Mesh, Line, Points, Sprite, Bone, PointLight, Matrix4, Vector3, Quaternion, Euler, Float32BufferAttribute, BufferAttribute, BufferGeometry } = T;
const CLASSES = [ Object3D, Group, Mesh, Line, Points, Sprite, Bone, PointLight ];

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }
const med = a => [ ...a ].sort( ( x, y ) => x - y )[ a.length >> 1 ];

if ( mode === 'polluted' ) {

	// the same mix of typed-array kinds as the harness uses; it does not touch the transform code, which is on plain arrays and objects
	const order = [ Float32Array, Uint16Array, Uint32Array, Uint8Array, Int16Array, Int8Array, Float64Array ];
	for ( let r = 0; r < 100; r ++ ) for ( const C of order ) { const a = new BufferAttribute( new C( 3000 ), 3 ); for ( let i = 0; i < 200; i ++ ) { a.getX( i ); a.setX( i, 1 ); } }

}

// a tree of count objects, branching 8, breadth first
const scene = new Scene();
const objects = [];
{

	const r = lcg( 11 );
	const group = new Group();
	scene.add( group );
	const queue = [ group ];
	let made = 1, qi = 0;
	while ( made < count ) {

		const parent = queue[ qi ++ ];
		for ( let b = 0; b < 8 && made < count; b ++ ) {

			const o = new CLASSES[ made % classes ]();
			o.position.set( r(), r(), r() );
			o.rotation.set( r(), r(), r() );
			o.scale.set( 0.5 + r(), 0.5 + r(), 0.5 + r() );
			parent.add( o );
			queue.push( o );
			made ++;

		}

	}

	objects.push( group );
	for ( let i = 0; i < queue.length; i ++ ) if ( queue[ i ] !== group ) objects.push( queue[ i ] );

}

const N = objects.length;
const index = new Map(); objects.forEach( ( o, i ) => index.set( o, i ) );
const parent = new Int32Array( N ); for ( let i = 0; i < N; i ++ ) parent[ i ] = objects[ i ].parent === scene ? - 1 : index.get( objects[ i ].parent );

const P = new Float64Array( N * 3 ), Q = new Float64Array( N * 4 ), S = new Float64Array( N * 3 ), W = new Float64Array( N * 16 );

function gather() {

	for ( let i = 0; i < N; i ++ ) {

		const o = objects[ i ];
		const p = o.position, q = o.quaternion, s = o.scale;
		P[ i * 3 ] = p.x; P[ i * 3 + 1 ] = p.y; P[ i * 3 + 2 ] = p.z;
		Q[ i * 4 ] = q._x; Q[ i * 4 + 1 ] = q._y; Q[ i * 4 + 2 ] = q._z; Q[ i * 4 + 3 ] = q._w;
		S[ i * 3 ] = s.x; S[ i * 3 + 1 ] = s.y; S[ i * 3 + 2 ] = s.z;

	}

}

// local matrix of object i and the world matrix of its parent, full 4x4 multiply in the order and with the products of Matrix4.multiplyMatrices()
function kernel( affine ) {

	for ( let i = 0; i < N; i ++ ) {

		const x = Q[ i * 4 ], y = Q[ i * 4 + 1 ], z = Q[ i * 4 + 2 ], w = Q[ i * 4 + 3 ];
		const x2 = x + x, y2 = y + y, z2 = z + z;
		const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
		const sx = S[ i * 3 ], sy = S[ i * 3 + 1 ], sz = S[ i * 3 + 2 ];

		const b11 = ( 1 - ( yy + zz ) ) * sx, b21 = ( xy + wz ) * sx, b31 = ( xz - wy ) * sx;
		const b12 = ( xy - wz ) * sy, b22 = ( 1 - ( xx + zz ) ) * sy, b32 = ( yz + wx ) * sy;
		const b13 = ( xz + wy ) * sz, b23 = ( yz - wx ) * sz, b33 = ( 1 - ( xx + yy ) ) * sz;
		const b14 = P[ i * 3 ], b24 = P[ i * 3 + 1 ], b34 = P[ i * 3 + 2 ];

		const o = i * 16, pi = parent[ i ];

		if ( pi < 0 ) {

			// parent is the scene whose matrixWorld is the identity: dev multiplies the identity too
			W[ o ] = b11; W[ o + 1 ] = b21; W[ o + 2 ] = b31; W[ o + 3 ] = 0;
			W[ o + 4 ] = b12; W[ o + 5 ] = b22; W[ o + 6 ] = b32; W[ o + 7 ] = 0;
			W[ o + 8 ] = b13; W[ o + 9 ] = b23; W[ o + 10 ] = b33; W[ o + 11 ] = 0;
			W[ o + 12 ] = b14; W[ o + 13 ] = b24; W[ o + 14 ] = b34; W[ o + 15 ] = 1;
			continue;

		}

		const m = pi * 16;
		const a11 = W[ m ], a21 = W[ m + 1 ], a31 = W[ m + 2 ], a41 = W[ m + 3 ];
		const a12 = W[ m + 4 ], a22 = W[ m + 5 ], a32 = W[ m + 6 ], a42 = W[ m + 7 ];
		const a13 = W[ m + 8 ], a23 = W[ m + 9 ], a33 = W[ m + 10 ], a43 = W[ m + 11 ];
		const a14 = W[ m + 12 ], a24 = W[ m + 13 ], a34 = W[ m + 14 ], a44 = W[ m + 15 ];

		if ( affine ) {

			W[ o ] = a11 * b11 + a12 * b21 + a13 * b31; W[ o + 4 ] = a11 * b12 + a12 * b22 + a13 * b32;
			W[ o + 8 ] = a11 * b13 + a12 * b23 + a13 * b33; W[ o + 12 ] = a11 * b14 + a12 * b24 + a13 * b34 + a14;
			W[ o + 1 ] = a21 * b11 + a22 * b21 + a23 * b31; W[ o + 5 ] = a21 * b12 + a22 * b22 + a23 * b32;
			W[ o + 9 ] = a21 * b13 + a22 * b23 + a23 * b33; W[ o + 13 ] = a21 * b14 + a22 * b24 + a23 * b34 + a24;
			W[ o + 2 ] = a31 * b11 + a32 * b21 + a33 * b31; W[ o + 6 ] = a31 * b12 + a32 * b22 + a33 * b32;
			W[ o + 10 ] = a31 * b13 + a32 * b23 + a33 * b33; W[ o + 14 ] = a31 * b14 + a32 * b24 + a33 * b34 + a34;
			W[ o + 3 ] = 0; W[ o + 7 ] = 0; W[ o + 11 ] = 0; W[ o + 15 ] = 1;

		} else {

			W[ o ] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * 0; W[ o + 4 ] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * 0;
			W[ o + 8 ] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * 0; W[ o + 12 ] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * 1;
			W[ o + 1 ] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * 0; W[ o + 5 ] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * 0;
			W[ o + 9 ] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * 0; W[ o + 13 ] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * 1;
			W[ o + 2 ] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * 0; W[ o + 6 ] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * 0;
			W[ o + 10 ] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * 0; W[ o + 14 ] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * 1;
			W[ o + 3 ] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * 0; W[ o + 7 ] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * 0;
			W[ o + 11 ] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * 0; W[ o + 15 ] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * 1;

		}

	}

}

function scatter() {

	for ( let i = 0; i < N; i ++ ) {

		const e = objects[ i ].matrixWorld.elements, o = i * 16;
		for ( let k = 0; k < 16; k ++ ) e[ k ] = W[ o + k ];

	}

}

const ops = {
	A: () => scene.updateMatrixWorld(),
	B1: () => kernel( false ),
	B2: () => kernel( true ),
	C: () => { gather(); kernel( false ); scatter(); }
};

// equal results: world matrices of A against the page of B1 and B2, compared bit for bit through Object.is on every element
scene.updateMatrixWorld();
gather(); kernel( false );
let diff1 = 0, diff2 = 0;
for ( let i = 0; i < N; i ++ ) { const e = objects[ i ].matrixWorld.elements; for ( let k = 0; k < 16; k ++ ) if ( ! Object.is( e[ k ], W[ i * 16 + k ] ) ) diff1 ++; }
kernel( true );
for ( let i = 0; i < N; i ++ ) { const e = objects[ i ].matrixWorld.elements; for ( let k = 0; k < 16; k ++ ) if ( ! Object.is( e[ k ], W[ i * 16 + k ] ) ) diff2 ++; }

function measure( fn ) {

	let n = 1;
	const tm = k => { const t0 = performance.now(); for ( let i = 0; i < k; i ++ ) fn(); return performance.now() - t0; };
	for ( let i = 0; i < 3; i ++ ) tm( 1 );
	let t = tm( n );
	while ( t < 100 && n < 4096 ) { n *= 2; t = tm( n ); }
	const samples = []; for ( let i = 0; i < 7; i ++ ) samples.push( tm( n ) / n );
	return med( samples );

}

const out = { count: N, mode, classes, differentElementsB1: diff1, differentElementsB2: diff2 };
for ( const k of [ 'A', 'B1', 'B2', 'C' ] ) { globalThis.gc && globalThis.gc(); out[ k + '_ns_per_object' ] = measure( ops[ k ] ) * 1e6 / N; }
console.log( JSON.stringify( out ) );
