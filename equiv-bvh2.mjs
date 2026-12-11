// node equiv-bvh.mjs <root> [seeds=300] [raysPerSeed=150] [firstSeed=1]
// Differential test of BVHMesh against Mesh: the same geometry, material and world matrix, random rays of many kinds. Every intersection list ( not sorted: the order of the pushes counts ) has to be identical
// ( numbers compared with Object.is, so that NaN equals NaN and -0 differs from 0 ). BVH_FILE overrides the addon ( mutants ).
console.error = console.warn = () => {};
const [ , , root, seedsArg = '300', raysArg = '150', firstArg = '1' ] = process.argv;
const T = await import( root + '/src/Three.Core.js' );
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const S = '/tmp/claude-0/s/109114456749/scratchpad';
mkdirSync( S + '/work/r20/p5/gen', { recursive: true } );
const genFile = S + '/work/r20/p5/gen/BVHMesh-equiv-' + process.pid + '.mjs';
writeFileSync( genFile, readFileSync( process.env.BVH_FILE || root + '/examples/jsm/objects/BVHMesh.js', 'utf8' ).replace( "from 'three'", `from '${root}/src/Three.Core.js'` ) );
const { BVHMesh } = await import( genFile );
const { Mesh, BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute, Vector3, Matrix4, Quaternion, Raycaster, MeshBasicMaterial, FrontSide, BackSide, DoubleSide } = T;

function lcg( seed ) { let s = seed >>> 0; return () => { s = ( s * 1664525 + 1013904223 ) >>> 0; return s / 4294967296; }; }

const same = ( a, b ) => ( typeof a === 'number' && typeof b === 'number' ) ? Object.is( a, b ) : a === b;
function sameHit( a, b ) {

	if ( ! same( a.distance, b.distance ) || ! same( a.faceIndex, b.faceIndex ) ) return 'distance/faceIndex';
	for ( const k of [ 'x', 'y', 'z' ] ) if ( ! same( a.point[ k ], b.point[ k ] ) || ! same( a.barycoord[ k ], b.barycoord[ k ] ) || ! same( a.face.normal[ k ], b.face.normal[ k ] ) ) return 'point/barycoord/face.normal';
	if ( ! same( a.face.a, b.face.a ) || ! same( a.face.b, b.face.b ) || ! same( a.face.c, b.face.c ) || ! same( a.face.materialIndex, b.face.materialIndex ) ) return 'face';
	if ( ( a.uv === undefined ) !== ( b.uv === undefined ) || ( a.uv1 === undefined ) !== ( b.uv1 === undefined ) || ( a.normal === undefined ) !== ( b.normal === undefined ) ) return 'attributes present';
	if ( a.uv && ( ! same( a.uv.x, b.uv.x ) || ! same( a.uv.y, b.uv.y ) ) ) return 'uv';
	if ( a.uv1 && ( ! same( a.uv1.x, b.uv1.x ) || ! same( a.uv1.y, b.uv1.y ) ) ) return 'uv1';
	if ( a.normal ) for ( const k of [ 'x', 'y', 'z' ] ) if ( ! same( a.normal[ k ], b.normal[ k ] ) ) return 'normal';
	return null;

}

function makeGeometry( r, seed ) {

	const kind = seed % 13;
	let g;
	const q = () => 1 + ( r() * 14 | 0 );
	switch ( kind ) {

		case 0: g = new T.SphereGeometry( 1, 3 + q() * 2, 2 + q() ); break;
		case 1: g = new T.TorusKnotGeometry( 1, 0.3, 20 + q() * 10, 3 + q() ); break;
		case 2: g = new T.BoxGeometry( 1, 2, 3, q(), q(), q() ); break;
		case 3: g = new T.PlaneGeometry( 4, 4, q() * 2, q() * 2 ); break; // a plane: lattice rays hit edges and vertices exactly
		case 4: g = new T.IcosahedronGeometry( 1, r() * 4 | 0 ); break; // not indexed
		case 5: g = new T.CylinderGeometry( 0.5, 1, 2, 3 + q(), 1 + ( r() * 5 | 0 ) ); break;
		case 6: g = new T.TorusGeometry( 1, 0.4, 3 + q(), 3 + q() * 2 ); break;
		case 7: { // a soup of random triangles, not indexed
			const n = 1 + ( r() * 400 | 0 ), p = new Float32Array( n * 9 );
			for ( let i = 0; i < p.length; i ++ ) p[ i ] = ( r() * 2 - 1 ) * 2;
			g = new BufferGeometry(); g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) ); break;
		}
		case 8: { // a soup of random small triangles around random centers, indexed with a shuffled order
			const n = 20 + ( r() * 600 | 0 ), p = new Float32Array( n * 9 );
			for ( let i = 0; i < n; i ++ ) { const cx = r() * 10 - 5, cy = r() * 10 - 5, cz = r() * 10 - 5; for ( let k = 0; k < 9; k += 3 ) { p[ i * 9 + k ] = cx + ( r() - 0.5 ) * 0.5; p[ i * 9 + k + 1 ] = cy + ( r() - 0.5 ) * 0.5; p[ i * 9 + k + 2 ] = cz + ( r() - 0.5 ) * 0.5; } }
			const idx = new Uint32Array( n * 3 ); for ( let i = 0; i < n; i ++ ) { idx[ i * 3 ] = i * 3; idx[ i * 3 + 1 ] = i * 3 + 1; idx[ i * 3 + 2 ] = i * 3 + 2; }
			for ( let i = n - 1; i > 0; i -- ) { const j = r() * ( i + 1 ) | 0; for ( let k = 0; k < 3; k ++ ) { const t = idx[ i * 3 + k ]; idx[ i * 3 + k ] = idx[ j * 3 + k ]; idx[ j * 3 + k ] = t; } }
			g = new BufferGeometry(); g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) ); g.setIndex( new Uint32BufferAttribute( idx, 1 ) ); break;
		}
		case 9: g = new T.SphereGeometry( 1, 40, 30 ).toNonIndexed(); break;
		case 10: { // a lattice of unit quads, integer coordinates, a mesh on the plane z = 0 and one more at z = 1 ( rays hit shared edges and vertices exactly )
			const n = 2 + ( r() * 6 | 0 ), p = [], idx = [];
			for ( let z = 0; z < 2; z ++ ) for ( let y = 0; y <= n; y ++ ) for ( let x = 0; x <= n; x ++ ) p.push( x, y, z );
			const w = n + 1;
			for ( let z = 0; z < 2; z ++ ) for ( let y = 0; y < n; y ++ ) for ( let x = 0; x < n; x ++ ) { const a = z * w * w + y * w + x, b = a + 1, c = a + w, d = c + 1; if ( r() < 0.5 ) idx.push( a, b, c, b, d, c ); else idx.push( a, b, d, a, d, c ); }
			g = new BufferGeometry(); g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) ); g.setIndex( new ( r() < 0.5 ? Uint16BufferAttribute : Uint32BufferAttribute )( idx, 1 ) ); break;
		}
		case 12: { // a lattice mesh in a tilted plane: vertices with integer coordinates, exactly in the plane; rays in the plane are coplanar with all the triangles
			const bases = [ [ [ 1, - 1, 0 ], [ 0, 1, - 1 ] ], [ [ 1, - 1, 0 ], [ 0, 0, 1 ] ], [ [ 1, 0, - 1 ], [ 0, 1, 0 ] ], [ [ 0, 1, - 1 ], [ 1, 0, 0 ] ], [ [ 1, 1, 0 ], [ 2, 0, - 1 ] ], [ [ 1, - 2, 0 ], [ 0, 1, 1 ] ] ];
			const [ u, v ] = bases[ r() * bases.length | 0 ];
			const o = [ Math.floor( r() * 5 ) - 2, Math.floor( r() * 5 ) - 2, Math.floor( r() * 5 ) - 2 ];
			const n = 2 + ( r() * 7 | 0 ), p = [], idx = [];
			for ( let j = 0; j <= n; j ++ ) for ( let i = 0; i <= n; i ++ ) p.push( o[ 0 ] + i * u[ 0 ] + j * v[ 0 ], o[ 1 ] + i * u[ 1 ] + j * v[ 1 ], o[ 2 ] + i * u[ 2 ] + j * v[ 2 ] );
			const w = n + 1;
			for ( let j = 0; j < n; j ++ ) for ( let i = 0; i < n; i ++ ) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ( r() < 0.5 ) idx.push( a, b, c, b, d, c ); else idx.push( a, b, d, a, d, c ); }
			g = new BufferGeometry(); g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) ); g.setIndex( new ( r() < 0.5 ? Uint16BufferAttribute : Uint32BufferAttribute )( idx, 1 ) );
			g.userData.plane = { u, v, o, n }; break;
		}
		default: g = new T.SphereGeometry( 1, 12 + q(), 8 + q() ); break;

	}

	if ( g.index && r() < 0.4 ) { const a = g.index.array; g.setIndex( new ( r() < 0.5 ? Uint16BufferAttribute : Uint32BufferAttribute )( Array.from( a ), 1 ) ); }
	if ( g.index === null && g.attributes.position.count < 60000 && r() < 0.15 ) { /* stays not indexed */ }

	// the attributes that the intersections interpolate
	const count = g.attributes.position.count;
	if ( g.attributes.uv === undefined && r() < 0.6 ) g.setAttribute( 'uv', new Float32BufferAttribute( Array.from( { length: count * 2 }, () => r() ), 2 ) );
	if ( r() < 0.4 ) g.setAttribute( 'uv1', new Float32BufferAttribute( Array.from( { length: count * 2 }, () => r() ), 2 ) );
	if ( g.attributes.normal === undefined && r() < 0.5 ) g.computeVertexNormals();

	return g;

}

// the damage that a geometry can have
function damage( g, r ) {

	const pos = g.attributes.position.array;
	const nv = g.attributes.position.count;
	const kinds = [];
	const k = r() * 10 | 0;
	const pickTri = () => ( g.index ? g.index.count : nv ) / 3 | 0;
	const vertexOf = ( tri, c ) => g.index ? g.index.array[ tri * 3 + c ] : tri * 3 + c;
	const nTri = pickTri();
	if ( nTri < 2 ) return kinds;

	if ( k === 0 || k === 9 ) { // two equal vertices
		for ( let i = 0; i < 1 + ( r() * 3 | 0 ); i ++ ) { const t = r() * nTri | 0, a = vertexOf( t, 0 ), b = vertexOf( t, 1 ); if ( g.index ) { g.index.array[ t * 3 + 1 ] = g.index.array[ t * 3 ]; } else { pos[ b * 3 ] = pos[ a * 3 ]; pos[ b * 3 + 1 ] = pos[ a * 3 + 1 ]; pos[ b * 3 + 2 ] = pos[ a * 3 + 2 ]; } }
		kinds.push( 'equal' );
	}
	if ( k === 1 || k === 9 ) { // collinear vertices ( slivers )
		for ( let i = 0; i < 1 + ( r() * 3 | 0 ); i ++ ) { const t = r() * nTri | 0; const a = vertexOf( t, 0 ) * 3, b = vertexOf( t, 1 ) * 3, c = vertexOf( t, 2 ) * 3; const s = r(); for ( let j = 0; j < 3; j ++ ) pos[ c + j ] = Math.fround( pos[ a + j ] + ( pos[ b + j ] - pos[ a + j ] ) * s ); }
		kinds.push( 'collinear' );
	}
	if ( k === 8 || k === 9 ) { // exactly collinear vertices on a lattice: the test of the triangle reports hits far from the triangle for these
		const ri = ( n ) => Math.floor( r() * n );
		for ( let i = 0; i < 1 + ( r() * 3 | 0 ); i ++ ) {
			const t = r() * nTri | 0; const a = vertexOf( t, 0 ) * 3, b = vertexOf( t, 1 ) * 3, c = vertexOf( t, 2 ) * 3;
			const A = [ ri( 7 ) - 3, ri( 7 ) - 3, ri( 7 ) - 3 ], step = [ ri( 5 ) - 2, ri( 5 ) - 2, ri( 5 ) - 2 ], kk = [ - 1, 2, 3, 0.5, 1.5 ][ ri( 5 ) ];
			for ( let j = 0; j < 3; j ++ ) { pos[ a + j ] = A[ j ]; pos[ b + j ] = A[ j ] + step[ j ]; pos[ c + j ] = A[ j ] + step[ j ] * kk; }
		}
		kinds.push( 'exactcollinear' );
	}
	if ( k === 2 || k === 9 ) { // not a number / infinite
		for ( let i = 0; i < 1 + ( r() * 2 | 0 ); i ++ ) { const t = r() * nTri | 0, v = vertexOf( t, r() * 3 | 0 ) * 3 + ( r() * 3 | 0 ); pos[ v ] = r() < 0.5 ? NaN : ( r() < 0.5 ? Infinity : - Infinity ); }
		kinds.push( 'nan' );
	}
	if ( k === 3 && g.index ) { // an index out of range
		const t = r() * nTri | 0; g.index.array[ t * 3 + 2 ] = Math.min( nv + 5, g.index.array instanceof Uint16Array ? 65535 : nv + 1000 ); kinds.push( 'range' );
	}
	if ( k === 4 ) { // a tiny sliver, almost collinear
		for ( let i = 0; i < 1 + ( r() * 3 | 0 ); i ++ ) { const t = r() * nTri | 0; const a = vertexOf( t, 0 ) * 3, b = vertexOf( t, 1 ) * 3, c = vertexOf( t, 2 ) * 3; const s = r(); for ( let j = 0; j < 3; j ++ ) pos[ c + j ] = Math.fround( pos[ a + j ] + ( pos[ b + j ] - pos[ a + j ] ) * s + ( r() - 0.5 ) * 1e-6 ); }
		kinds.push( 'sliver' );
	}
	if ( k === 5 ) { // a last triangle that is not complete
		if ( ! g.index ) { const a = g.attributes.position; const p = new Float32Array( a.array.subarray( 0, a.array.length - ( 3 + 3 * ( r() * 2 | 0 ) ) ) ); const names = Object.keys( g.attributes ); for ( const n of names ) { const at = g.attributes[ n ]; g.setAttribute( n, new Float32BufferAttribute( n === 'position' ? p : new Float32Array( at.array ), at.itemSize ) ); } kinds.push( 'partial' ); }
		else { const a = g.index.array; const cut = 1 + ( r() * 2 | 0 ); g.setIndex( new ( a instanceof Uint16Array ? Uint16BufferAttribute : Uint32BufferAttribute )( a.slice( 0, a.length - 3 + cut ), 1 ) ); kinds.push( 'partial' ); }
	}
	if ( k === 6 ) { // coordinates far from the origin
		const off = [ ( r() - 0.5 ) * 2e5, ( r() - 0.5 ) * 2e5, ( r() - 0.5 ) * 2e5 ]; for ( let i = 0; i < nv; i ++ ) for ( let j = 0; j < 3; j ++ ) pos[ i * 3 + j ] += off[ j ]; kinds.push( 'far' );
	}
	if ( k === 7 ) { // tiny coordinates
		const s = Math.pow( 10, - 3 - ( r() * 6 | 0 ) ); for ( let i = 0; i < pos.length; i ++ ) pos[ i ] *= s; kinds.push( 'tiny' );
	}
	return kinds;

}

function randomMatrix( r, kind ) {

	const m = new Matrix4();
	const p = new Vector3( ( r() - 0.5 ) * 20, ( r() - 0.5 ) * 20, ( r() - 0.5 ) * 20 );
	const q = new Quaternion( r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5 ).normalize();
	const sc = () => ( r() < 0.2 ? - 1 : 1 ) * Math.pow( 10, ( r() - 0.5 ) * 2 );
	const s = new Vector3( sc(), sc(), sc() );
	if ( kind === 0 ) { s.set( 1, 1, 1 ); p.set( 0, 0, 0 ); q.identity(); }
	else if ( kind === 1 ) { const u = sc(); s.set( u, u, u ); }
	else if ( kind === 2 ) { s.set( 1, 1, 1 ); }
	m.compose( p, q, s );
	if ( kind === 6 ) { // a shear, not a transform of the scene graph
		for ( const i of [ 1, 2, 4, 6, 8, 9 ] ) m.elements[ i ] += ( r() - 0.5 ) * 0.7;
	}
	if ( kind === 7 ) m.elements[ 0 ] = m.elements[ 5 ] = m.elements[ 10 ] = 0; // a matrix that cannot be inverted
	if ( kind === 8 ) { m.elements[ 5 ] = 0; } // flat
	if ( kind === 9 ) { m.elements[ 3 ] = ( r() - 0.5 ) * 0.02; m.elements[ 7 ] = ( r() - 0.5 ) * 0.02; m.elements[ 11 ] = ( r() - 0.5 ) * 0.02; m.elements[ 15 ] = 1 + ( r() - 0.5 ) * 0.2; } // not affine
	return m;

}

const seeds = parseInt( seedsArg ), raysPer = parseInt( raysArg ), first = parseInt( firstArg );
let directed = 0, queries = 0, bvhPath = 0, hitsTotal = 0, nanHits = 0, rayless = 0, differences = 0, seedsRun = 0, seedsWithBVH = 0;
const byKind = {};
const firstDiffs = [];

for ( let seed = first; seed < first + seeds; seed ++ ) {

	const r = lcg( seed * 7919 + 17 );
	const g = makeGeometry( r, seed );
	const kinds = r() < 0.55 ? damage( g, r ) : [];
	const sideRoll = r();
	const material = new MeshBasicMaterial( { side: sideRoll < 0.34 ? FrontSide : ( sideRoll < 0.67 ? BackSide : DoubleSide ) } );
	const matKind = r() * 10 | 0;
	const M = randomMatrix( r, matKind );

	const ref = new Mesh( g, material );
	const bvh = new BVHMesh( g, material );
	ref.matrixWorld.copy( M ); bvh.matrixWorld.copy( M );
	bvh.buildBVH( { minTriangles: 1, maxLeafSize: 1 + ( r() * 8 | 0 ) } );
	seedsRun ++;
	if ( bvh.bvh !== null ) seedsWithBVH ++;

	// the points that the rays go through
	const pos = g.attributes.position.array;
	const odd = [];
	{
		const nT = ( g.index ? g.index.count : g.attributes.position.count ) / 3 | 0;
		for ( let t = 0; t < nT && odd.length < 60; t ++ ) {
			const v = ( c ) => g.index ? g.index.array[ t * 3 + c ] * 3 : ( t * 3 + c ) * 3;
			const A = v( 0 ), B = v( 1 ), C = v( 2 );
			const e1 = [ pos[ B ] - pos[ A ], pos[ B + 1 ] - pos[ A + 1 ], pos[ B + 2 ] - pos[ A + 2 ] ], e2 = [ pos[ C ] - pos[ A ], pos[ C + 1 ] - pos[ A + 1 ], pos[ C + 2 ] - pos[ A + 2 ] ];
			const cx = e1[ 1 ] * e2[ 2 ] - e1[ 2 ] * e2[ 1 ], cy = e1[ 2 ] * e2[ 0 ] - e1[ 0 ] * e2[ 2 ], cz = e1[ 0 ] * e2[ 1 ] - e1[ 1 ] * e2[ 0 ];
			const c2 = cx * cx + cy * cy + cz * cz, l = ( e1[ 0 ] ** 2 + e1[ 1 ] ** 2 + e1[ 2 ] ** 2 ) * ( e2[ 0 ] ** 2 + e2[ 1 ] ** 2 + e2[ 2 ] ** 2 );
			if ( ! ( c2 > 1e-8 * l ) ) odd.push( t );
		}
	}
	const nTri = ( g.index ? g.index.count : g.attributes.position.count ) / 3 | 0;
	const vertexAt = ( t, c ) => { const v = g.index ? g.index.array[ t * 3 + c ] : t * 3 + c; return new Vector3( pos[ v * 3 ], pos[ v * 3 + 1 ], pos[ v * 3 + 2 ] ); };
	g.computeBoundingBox();
	const bb = g.boundingBox;
	const cen = new Vector3(); const size = new Vector3();
	if ( Number.isFinite( bb.min.x + bb.max.x + bb.min.y + bb.max.y + bb.min.z + bb.max.z ) ) { bb.getCenter( cen ); bb.getSize( size ); }
	const reach = Math.max( size.length(), 1e-3 );

	for ( let k = 0; k < raysPer; k ++ ) {

		const kind = r() * ( g.userData.plane ? 15 : 13 ) | 0;
		const origin = new Vector3(), dir = new Vector3();
		const t0 = ( odd.length > 0 && ( kind >= 9 ? r() < 0.6 : r() < 0.1 ) ) ? odd[ r() * odd.length | 0 ] : ( nTri > 0 ? ( r() * nTri | 0 ) : 0 );
		const a = vertexAt( t0, 0 ), b = vertexAt( t0, 1 ), c = vertexAt( t0, 2 );
		const target = new Vector3();
		const world = ( v ) => v.clone().applyMatrix4( M );
		const randomOrigin = ( d ) => new Vector3( ( r() - 0.5 ), ( r() - 0.5 ), ( r() - 0.5 ) ).normalize().multiplyScalar( d ).add( cen );
		if ( kind === 0 ) { target.copy( a ).add( b ).add( c ).multiplyScalar( 1 / 3 ); origin.copy( randomOrigin( reach * ( 0.5 + r() * 3 ) ) ); }
		else if ( kind === 1 ) { target.copy( [ a, b, c ][ r() * 3 | 0 ] ); origin.copy( randomOrigin( reach * ( 0.5 + r() * 3 ) ) ); }
		else if ( kind === 2 ) { const s = r(); target.copy( a ).lerp( b, s ); origin.copy( randomOrigin( reach * ( 0.5 + r() * 3 ) ) ); }
		else if ( kind === 3 ) { target.set( r() - 0.5, r() - 0.5, r() - 0.5 ).multiplyScalar( reach ).add( cen ); origin.copy( randomOrigin( reach * ( 0.2 + r() * 2 ) ) ); }
		else if ( kind === 4 ) { // along an axis, through a lattice point of the geometry
			const ax = r() * 3 | 0; const v = [ a, b, c ][ r() * 3 | 0 ]; origin.copy( v ); origin.setComponent( ax, v.getComponent( ax ) - reach * ( 0.5 + r() ) ); target.copy( v ); target.setComponent( ax, v.getComponent( ax ) + 1 ); if ( r() < 0.5 ) { const s = r() < 0.5 ? - 1 : 1; target.setComponent( ax, v.getComponent( ax ) + s ); origin.setComponent( ax, v.getComponent( ax ) - s * reach * ( 0.5 + r() ) ); }
		}
		else if ( kind === 5 ) { origin.copy( a ).add( b ).add( c ).multiplyScalar( 1 / 3 ); target.set( r() - 0.5, r() - 0.5, r() - 0.5 ).add( origin ); } // from a triangle
		else if ( kind === 6 ) { target.copy( a ).add( b ).add( c ).multiplyScalar( 1 / 3 ); origin.copy( randomOrigin( 1e5 + r() * 1e7 ) ); }
		else if ( kind === 7 ) { origin.copy( cen ).add( new Vector3( r() - 0.5, r() - 0.5, r() - 0.5 ).multiplyScalar( reach * 0.6 ) ); target.set( r() - 0.5, r() - 0.5, r() - 0.5 ).multiplyScalar( reach ).add( cen ); }
		else if ( kind === 9 || kind === 10 ) { // within a few ulps of a vertex ( 9 ) or of a point of an edge ( 10 ): the rounding of the tests decides
			if ( kind === 9 ) target.copy( [ a, b, c ][ r() * 3 | 0 ] ); else target.copy( a ).lerp( [ b, c ][ r() * 2 | 0 ], r() );
			const e = Math.pow( 10, - 16 + r() * 6 ) * ( reach + target.length() );
			target.add( new Vector3( r() - 0.5, r() - 0.5, r() - 0.5 ).multiplyScalar( e ) );
			origin.copy( randomOrigin( reach * ( 0.5 + r() * 3 ) * ( r() < 0.3 ? Math.pow( 10, 2 + r() * 5 ) : 1 ) ) );
		}
		else if ( kind === 12 ) { // lattice rays: from lattice points to lattice points of the line of an edge
			const ri = ( n ) => Math.floor( r() * n );
			origin.set( ri( 15 ) - 7 + ( r() < 0.4 ? r() - 0.5 : 0 ), ri( 15 ) - 7, ri( 15 ) - 7 + ( r() < 0.3 ? r() - 0.5 : 0 ) );
			if ( r() < 0.5 ) target.copy( a ).lerp( b, ri( 9 ) / 2 - 1.5 ); else target.set( ri( 7 ) - 3, ri( 7 ) - 3, ri( 7 ) - 3 );
		}
		else if ( kind === 11 ) { // on the line of an edge, beyond the ends as well: slivers have their hits there
			target.copy( a ).lerp( [ b, c ][ r() * 2 | 0 ], - 1.5 + r() * 4 );
			if ( r() < 0.5 ) target.add( new Vector3( r() - 0.5, r() - 0.5, r() - 0.5 ).multiplyScalar( Math.pow( 10, - 16 + r() * 8 ) * ( reach + target.length() ) ) );
			origin.copy( randomOrigin( reach * ( 0.5 + r() * 3 ) ) );
		}
		else if ( kind === 13 || kind === 14 ) { // a ray in the plane of the lattice mesh: from a lattice point of the plane to another one ( 13 ), or along the line of an edge ( 14 )
			const { u, v, o, n } = g.userData.plane; const ri = ( m ) => Math.floor( r() * m );
			const at = ( i, j ) => new Vector3( o[ 0 ] + i * u[ 0 ] + j * v[ 0 ], o[ 1 ] + i * u[ 1 ] + j * v[ 1 ], o[ 2 ] + i * u[ 2 ] + j * v[ 2 ] );
			if ( kind === 13 ) { origin.copy( at( ri( 4 * n + 1 ) - 2 * n, ri( 4 * n + 1 ) - 2 * n ) ); let p = ri( 9 ) - 4, q2 = ri( 9 ) - 4; if ( p === 0 && q2 === 0 ) p = 1; target.copy( origin ).add( at( p, q2 ) ).sub( at( 0, 0 ) ); if ( r() < 0.3 ) origin.lerp( target, - ri( 4 ) ); }
			else { origin.copy( a ).sub( b ).multiplyScalar( 1 + r() * 3 ).add( a ); target.copy( b ); if ( r() < 0.3 ) target.copy( a ); }
		}
		else { // along an edge ( the line through two vertices of a triangle )
			origin.copy( a ).sub( b ).multiplyScalar( 1 + r() * 3 ).add( a ); target.copy( b ); if ( r() < 0.3 ) target.copy( a ); }

		const wo = world( origin ), wt = world( target );
		dir.subVectors( wt, wo );
		if ( dir.lengthSq() === 0 || ! Number.isFinite( dir.lengthSq() ) ) dir.set( 0, 0, 1 );
		dir.normalize();
		const near = r() < 0.7 ? 0 : r() * reach * 0.3;
		const farRoll = r();
		const far = farRoll < 0.6 ? Infinity : ( farRoll < 0.9 ? reach * ( 0.5 + r() * 4 ) * ( 0.1 + Math.abs( M.elements[ 0 ] ) ) : reach * 1e-3 );
		const raycaster = new Raycaster( wo, dir, near, far );

		const run = ( rc, tag ) => {
			const ha = [], hb = [];
			const used = bvh.bvh !== null && bvh._isBVHCurrent( bvh.bvh );
			ref.raycast( rc, ha ); bvh.raycast( rc, hb );
			queries ++; if ( used ) bvhPath ++;
			hitsTotal += ha.length; for ( const h of ha ) if ( Number.isNaN( h.distance ) ) nanHits ++;
			let bad = null;
			if ( ha.length !== hb.length ) bad = 'length ' + ha.length + ' vs ' + hb.length;
			else for ( let i = 0; i < ha.length && bad === null; i ++ ) { const d = sameHit( ha[ i ], hb[ i ] ); if ( d ) bad = 'hit ' + i + ': ' + d; }
			// the same through the Raycaster: sorted by distance
			if ( bad === null ) {
				const sa = rc.intersectObject( ref ), sb = rc.intersectObject( bvh );
				if ( sa.length !== sb.length ) bad = 'sorted length'; else for ( let i = 0; i < sa.length && bad === null; i ++ ) { const d = sameHit( sa[ i ], sb[ i ] ); if ( d ) bad = 'sorted hit ' + i + ': ' + d; }
			}
			if ( bad !== null ) { differences ++; byKind[ 'k' + kind + '/m' + matKind ] = ( byKind[ 'k' + kind + '/m' + matKind ] || 0 ) + 1; if ( firstDiffs.length < 8 ) firstDiffs.push( { seed, ray: k, kind, matKind, kinds, bad, tris: nTri, tag } ); }
			return ha;
		};

		const hits = run( raycaster, 'ray' );

		// near and far at the distances of the intersections: the rounding of the distance decides
		let shown = 0;
		for ( const h of hits ) {
			if ( shown ++ >= 2 || ! Number.isFinite( h.distance ) ) continue;
			const d = h.distance;
			for ( const [ n2, f2 ] of [ [ 0, d ], [ 0, d * ( 1 - 1e-15 ) ], [ 0, d * ( 1 + 1e-15 ) ], [ d, Infinity ], [ d * ( 1 + 1e-15 ), Infinity ], [ d * ( 1 - 1e-15 ), d * ( 1 + 1e-15 ) ], [ 0, d * ( 1 - 1e-9 ) ] ] ) { directed ++; run( new Raycaster( wo, dir, n2, f2 ), 'distance' ); }
		}

	}

}

console.log( JSON.stringify( { root, seeds, first, raysPer, seedsRun, seedsWithBVH, queries, directed, bvhPath, hitsTotal, nanHits, differences, byKind, firstDiffs } ) );

