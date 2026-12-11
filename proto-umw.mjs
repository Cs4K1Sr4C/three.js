// node --expose-gc --allow-natives-syntax proto-umw.mjs <codeRoot> <variant: dev|A|B> <shape: flat|deep|tree> <N> <movingFraction>
const [ , , root, variant, shape, nArg, fracArg ] = process.argv;
const N = + nArg, FRAC = + fracArg;
const T = await import( root + '/src/Three.Core.js' );
const { Object3D, Scene, Matrix4 } = T;

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }
const rnd = lcg( 7 );

function build() {

	const scene = new Scene();
	const all = [];
	const mk = parent => {

		const o = new Object3D();
		o.position.set( rnd() * 100, rnd() * 100, rnd() * 100 );
		o.rotation.set( rnd() * 3, rnd() * 3, rnd() * 3 );
		o.scale.set( 0.5 + rnd(), 0.5 + rnd(), 0.5 + rnd() );
		parent.add( o );
		all.push( o );
		return o;

	};

	if ( shape === 'flat' ) { for ( let i = 0; i < N; i ++ ) mk( scene ); }
	else if ( shape === 'deep' ) { const chains = Math.max( 1, N / 1000 | 0 ); for ( let c = 0; c < chains; c ++ ) { let p = scene; for ( let d = 0; d < N / chains; d ++ ) p = mk( p ); } }
	else { const q = [ scene ]; let made = 0; for ( let qi = 0; qi < q.length && made < N; qi ++ ) for ( let b = 0; b < 10 && made < N; b ++ ) { q.push( mk( q[ qi ] ) ); made ++; } }
	return { scene, all };

}

const { scene, all } = build();

// ---- variants -------------------------------------------------------------------------------
const _m = new Matrix4();

function umwA( o, force ) {

	if ( o.matrixAutoUpdate ) {

		if ( o.pivot !== null ) o.updateMatrix();
		else {

			_m.compose( o.position, o.quaternion, o.scale );
			const a = _m.elements, b = o.matrix.elements;
			if ( a[ 0 ] !== b[ 0 ] || a[ 1 ] !== b[ 1 ] || a[ 2 ] !== b[ 2 ] || a[ 4 ] !== b[ 4 ] || a[ 5 ] !== b[ 5 ] || a[ 6 ] !== b[ 6 ] ||
				a[ 8 ] !== b[ 8 ] || a[ 9 ] !== b[ 9 ] || a[ 10 ] !== b[ 10 ] || a[ 12 ] !== b[ 12 ] || a[ 13 ] !== b[ 13 ] || a[ 14 ] !== b[ 14 ] ) {

				o.matrix.copy( _m );
				o.matrixWorldNeedsUpdate = true;

			}

		}

	}

	if ( o.matrixWorldNeedsUpdate || force ) {

		if ( o.matrixWorldAutoUpdate === true ) {

			if ( o.parent === null ) o.matrixWorld.copy( o.matrix );
			else o.matrixWorld.multiplyMatrices( o.parent.matrixWorld, o.matrix );

		}

		o.matrixWorldNeedsUpdate = false;
		force = true;

	}

	const children = o.children;
	for ( let i = 0, l = children.length; i < l; i ++ ) umwA( children[ i ], force );

}

function umwB( o, force ) {

	if ( o.matrixAutoUpdate ) {

		let s = o._s;
		const p = o.position, q = o.quaternion, sc = o.scale;
		if ( s === undefined || s[ 0 ] !== p.x || s[ 1 ] !== p.y || s[ 2 ] !== p.z || s[ 3 ] !== q._x || s[ 4 ] !== q._y || s[ 5 ] !== q._z || s[ 6 ] !== q._w ||
			s[ 7 ] !== sc.x || s[ 8 ] !== sc.y || s[ 9 ] !== sc.z || o.pivot !== null ) {

			if ( s === undefined ) s = o._s = new Float64Array( 10 );
			s[ 0 ] = p.x; s[ 1 ] = p.y; s[ 2 ] = p.z; s[ 3 ] = q._x; s[ 4 ] = q._y; s[ 5 ] = q._z; s[ 6 ] = q._w; s[ 7 ] = sc.x; s[ 8 ] = sc.y; s[ 9 ] = sc.z;
			o.updateMatrix();

		}

	}

	if ( o.matrixWorldNeedsUpdate || force ) {

		if ( o.matrixWorldAutoUpdate === true ) {

			if ( o.parent === null ) o.matrixWorld.copy( o.matrix );
			else o.matrixWorld.multiplyMatrices( o.parent.matrixWorld, o.matrix );

		}

		o.matrixWorldNeedsUpdate = false;
		force = true;

	}

	const children = o.children;
	for ( let i = 0, l = children.length; i < l; i ++ ) umwB( children[ i ], force );

}

// default objects keep matrixWorldNeedsUpdate false; B must treat the first call like dev
if ( variant === 'B' ) for ( const o of all ) o._s = undefined;

if ( variant === 'W' ) for ( const o of all ) o.matrixAutoUpdate = false;
function umwC( o, force ) {

	if ( o.matrixAutoUpdate ) o.updateMatrix();

	if ( o.matrixWorldNeedsUpdate || force ) {

		if ( o.matrixWorldAutoUpdate === true ) {

			if ( o.parent === null ) o.matrixWorld.copy( o.matrix );
			else o.matrixWorld.multiplyMatrices( o.parent.matrixWorld, o.matrix );

		}

		o.matrixWorldNeedsUpdate = false;
		force = true;

	}

	if ( o._frozen === true && force === false ) return;
	const children = o.children;
	for ( let i = 0, l = children.length; i < l; i ++ ) umwC( children[ i ], force );

}

if ( variant === 'C' ) { for ( const o of scene.children ) o._frozen = true; }
const run = variant === 'W' ? () => scene.updateMatrixWorld() : variant === 'C' ? () => umwC( scene, false ) : variant === 'dev' ? () => scene.updateMatrixWorld() : variant === 'A' ? () => umwA( scene, false ) : () => umwB( scene, false );

// settle and select movers
run(); run();
const movers = []; const r2 = lcg( 11 );
const nm = Math.round( all.length * FRAC );
for ( let i = 0; i < nm; i ++ ) movers.push( all[ ( r2() * all.length ) | 0 ] );

const times = [];
const FR = N >= 100000 ? 15 : 60;
for ( let rep = 0; rep < 3; rep ++ ) for ( let f = 0; f < FR; f ++ ) {

	for ( let i = 0; i < movers.length; i ++ ) movers[ i ].position.x += 0.01;
	const t0 = process.hrtime.bigint();
	run();
	const t1 = process.hrtime.bigint();
	if ( rep > 0 ) times.push( Number( t1 - t0 ) );

}

times.sort( ( a, b ) => a - b );
const med = times[ times.length >> 1 ];
// checksum of world matrices for equivalence
let sum = 0; for ( const o of all ) { const e = o.matrixWorld.elements; sum += e[ 12 ] + e[ 0 ] * 0.5; }
console.log( JSON.stringify( { variant, shape, N, FRAC, nsPerObject: + ( med / all.length ).toFixed( 1 ), msPerFrame: + ( med / 1e6 ).toFixed( 3 ), sum: + sum.toFixed( 3 ) } ) );
