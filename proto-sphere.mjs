const [ , , root, variant ] = process.argv;
const T = await import( root + '/src/Three.Core.js' );
const { Sphere, Matrix4, Vector3, Quaternion, Euler, Frustum, PerspectiveCamera } = T;
function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }
const r = lcg( 5 );
const mats = []; for ( let i = 0; i < 64; i ++ ) { const m = new Matrix4(); m.compose( new Vector3( r() * 100, r() * 100, r() * 100 ), new Quaternion().setFromEuler( new Euler( r() * 3, r() * 3, r() * 3 ) ), new Vector3( 0.5 + r(), 0.5 + r(), 0.5 + r() ) ); mats.push( m ); }
const base = new Sphere( new Vector3( 1, 2, 3 ), 5 );
const tmp = new Sphere();
function sphereAffine( s, m ) {

	const e = m.elements;
	if ( e[ 3 ] !== 0 || e[ 7 ] !== 0 || e[ 11 ] !== 0 || e[ 15 ] !== 1 ) return s.applyMatrix4( m );
	const c = s.center, x = c.x, y = c.y, z = c.z;
	c.x = e[ 0 ] * x + e[ 4 ] * y + e[ 8 ] * z + e[ 12 ];
	c.y = e[ 1 ] * x + e[ 5 ] * y + e[ 9 ] * z + e[ 13 ];
	c.z = e[ 2 ] * x + e[ 6 ] * y + e[ 10 ] * z + e[ 14 ];
	const sx = e[ 0 ] * e[ 0 ] + e[ 1 ] * e[ 1 ] + e[ 2 ] * e[ 2 ], sy = e[ 4 ] * e[ 4 ] + e[ 5 ] * e[ 5 ] + e[ 6 ] * e[ 6 ], sz = e[ 8 ] * e[ 8 ] + e[ 9 ] * e[ 9 ] + e[ 10 ] * e[ 10 ];
	s.radius *= Math.sqrt( Math.max( sx, sy, sz ) );
	return s;

}
function bench( fn, iters = 3e6 ) { for ( let k = 0; k < 3; k ++ ) for ( let i = 0; i < 2e5; i ++ ) fn( i & 63 ); const out = []; for ( let rep = 0; rep < 7; rep ++ ) { const t0 = process.hrtime.bigint(); for ( let i = 0; i < iters; i ++ ) fn( i & 63 ); out.push( Number( process.hrtime.bigint() - t0 ) / iters ); } out.sort( ( a, b ) => a - b ); return out[ 3 ]; }
const f = variant === 'dev' ? i => { tmp.copy( base ).applyMatrix4( mats[ i ] ); } : i => { tmp.copy( base ); sphereAffine( tmp, mats[ i ] ); };
let bits = true; for ( let i = 0; i < 64; i ++ ) { const a = base.clone().applyMatrix4( mats[ i ] ), b = base.clone(); sphereAffine( b, mats[ i ] ); if ( a.center.x !== b.center.x || a.center.y !== b.center.y || a.center.z !== b.center.z || a.radius !== b.radius ) bits = false; }
console.log( JSON.stringify( { variant, nsPerOp: + bench( f ).toFixed( 1 ), bitIdentical: bits } ) );
