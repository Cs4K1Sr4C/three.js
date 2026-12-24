import { Vector3 } from 'three';
import { LDrawLoader } from '../../../../examples/jsm/loaders/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from '../../../../examples/jsm/materials/LDrawConditionalLineMaterial.js';

// the colors are strings because the loader sorts the faces by the color code, as strings

const HEADER = [
	'0 BFC CERTIFY CCW',
	'0 !COLOUR Blue CODE 1 VALUE #0055BF EDGE #FFFFFF',
	'0 !COLOUR Red CODE 4 VALUE #C91A09 EDGE #333333'
];

function createLines( faces, lines ) {

	const text = [];

	for ( const [ color, vertices ] of faces ) {

		text.push( vertices.length + ' ' + color + ' ' + vertices.map( ( v ) => v.join( ' ' ) ).join( ' ' ) );

	}

	for ( const [ a, b ] of lines ) {

		text.push( '2 24 ' + a.join( ' ' ) + ' ' + b.join( ' ' ) );

	}

	return text;

}

// the faces ( [ color, [ [ x, y, z ], ... ] ] ) and the line segments ( [ [ x, y, z ], [ x, y, z ] ] ) of a model
function createModel( faces, lines ) {

	return [ ...HEADER, ...createLines( faces, lines ) ].join( '\n' ) + '\n';

}

// A model with a part that has the line segments and a primitive for each group of faces ( [ color, [ vertices, ... ] ] ),
// the primitives are used with the colors of the groups. The faces of the primitives have the main color, so they take the
// color of the instance, and the loader looks at the colors of the faces of the primitives for the line segments.
function createPartModel( groups, lines ) {

	const text = [ '0 FILE model.ldr', ...HEADER, '1 16 0 0 0 1 0 0 0 1 0 0 0 1 part.dat', '0 FILE part.dat', '0 !LDRAW_ORG Part', '0 BFC CERTIFY CCW' ];

	groups.forEach( ( [ color ], i ) => text.push( '1 ' + color + ' 0 0 0 1 0 0 0 1 0 0 0 1 primitive' + i + '.dat' ) );

	text.push( ...createLines( [], lines ) );

	groups.forEach( ( [ , polygons ], i ) => {

		text.push( '0 FILE primitive' + i + '.dat', '0 !LDRAW_ORG Primitive', '0 BFC CERTIFY CCW', ...createLines( polygons.map( ( vertices ) => [ '16', vertices ] ), [] ) );

	} );

	return text.join( '\n' ) + '\n';

}

// the faces ( [ color, vertices ] ) of the groups of a part model
function getFaces( groups ) {

	return groups.flatMap( ( [ color, polygons ] ) => polygons.map( ( vertices ) => [ color, vertices ] ) );

}

async function parse( text ) {

	const loader = new LDrawLoader();
	loader.setConditionalLineMaterial( LDrawConditionalLineMaterial );
	loader.addDefaultMaterials();

	const group = await new Promise( ( resolve, reject ) => loader.parse( text, resolve, reject ) );

	let mesh = null;
	group.traverse( ( object ) => {

		if ( object.isMesh && mesh === null ) mesh = object;

	} );

	return mesh.geometry;

}

const vector = ( v ) => new Vector3().fromArray( v );

// the normal of a face with the vertices v, that are counterclockwise
function getNormal( v ) {

	return new Vector3().crossVectors( vector( v[ 1 ] ).sub( vector( v[ 0 ] ) ), vector( v[ 2 ] ).sub( vector( v[ 1 ] ) ) ).normalize();

}

// The positions and the normals that the loader has to make for the faces, in the order of the loader. Each vertex has the normal
// of its face, except when an edge of the face is shared with another face and is not a hard edge. A hard edge is an edge with the
// two vertices of a line segment, or, when the faces of the primitives of a part have more than one color, an edge on a line
// segment. The faces that share the edge have the same normal at the two vertices of the edge, if the angle between the faces is
// less than about 67.5 degrees, and so the normal of a vertex is the sum of the normals of all the faces that are connected to it
// this way, normalized.
function createExpected( faces, lines, primitives ) {

	// the vertices are the same when they are equal after this quantization
	const quantize = ( v ) => v.map( ( c ) => Math.trunc( c * ( 1 + 1e-10 ) * 100 ) ).join( ',' );
	const faceNormals = faces.map( ( [ , v ] ) => getNormal( v ) );

	const hardEdges = new Set();

	for ( const [ a, b ] of lines ) {

		hardEdges.add( quantize( a ) + '|' + quantize( b ) );
		hardEdges.add( quantize( b ) + '|' + quantize( a ) );

	}

	const checkSubSegments = primitives && new Set( faces.map( ( [ color ] ) => color ) ).size > 1;

	function isHard( p, q ) {

		if ( hardEdges.has( quantize( p ) + '|' + quantize( q ) ) ) return true;

		if ( checkSubSegments === false ) return false;

		for ( const [ a, b ] of lines ) {

			const direction = vector( b ).sub( vector( a ) );
			const length = direction.length();
			direction.normalize();

			const isOnLine = ( v ) => {

				const w = vector( v ).sub( vector( a ) );
				const t = w.dot( direction );

				return w.addScaledVector( direction, - t ).length() < 1e-6 && t > - 1e-9 && t < length + 1e-9;

			};

			if ( isOnLine( p ) && isOnLine( q ) ) return true;

		}

		return false;

	}

	// the corner k of the face i is i * 4 + k, the corners that have the same normal are joined
	const parents = Array.from( { length: faces.length * 4 }, ( _, i ) => i );
	const find = ( i ) => parents[ i ] === i ? i : ( parents[ i ] = find( parents[ i ] ) );
	const join = ( i, j ) => {

		parents[ find( i ) ] = find( j );

	};

	const edges = new Map();

	faces.forEach( ( [ , v ], i ) => {

		v.forEach( ( p, k ) => edges.set( quantize( p ) + '|' + quantize( v[ ( k + 1 ) % v.length ] ), [ i, k ] ) );

	} );

	faces.forEach( ( [ , v ], i ) => {

		v.forEach( ( p, k ) => {

			const next = ( k + 1 ) % v.length;
			const q = v[ next ];
			const other = isHard( p, q ) ? undefined : edges.get( quantize( q ) + '|' + quantize( p ) );

			if ( other === undefined || Math.abs( faceNormals[ i ].dot( faceNormals[ other[ 0 ] ] ) ) < 0.25 ) return;

			const [ j, m ] = other;

			join( i * 4 + k, j * 4 + ( m + 1 ) % faces[ j ][ 1 ].length );
			join( i * 4 + next, j * 4 + m );

		} );

	} );

	const sums = new Map();

	faces.forEach( ( [ , v ], i ) => v.forEach( ( p, k ) => {

		const root = find( i * 4 + k );
		sums.set( root, ( sums.get( root ) || new Vector3() ).add( faceNormals[ i ] ) );

	} ) );

	const order = faces.map( ( _, i ) => i ).sort( ( a, b ) => faces[ a ][ 0 ] < faces[ b ][ 0 ] ? - 1 : faces[ a ][ 0 ] > faces[ b ][ 0 ] ? 1 : 0 );

	const positions = [];
	const normals = [];

	for ( const i of order ) {

		const v = faces[ i ][ 1 ];

		// a quad is made of the triangles 0 1 2 and 0 2 3
		for ( const k of ( v.length === 4 ? [ 0, 1, 2, 0, 2, 3 ] : [ 0, 1, 2 ] ) ) {

			positions.push( ...v[ k ] );
			normals.push( ...sums.get( find( i * 4 + k ) ).clone().normalize().toArray() );

		}

	}

	return { positions: Float32Array.from( positions ), normals };

}

function maxDifference( array, expected ) {

	if ( array.length !== expected.length ) return Infinity;

	let max = 0;

	for ( let i = 0; i < array.length; i ++ ) max = Math.max( max, Math.abs( array[ i ] - expected[ i ] ) );

	return max;

}

async function check( assert, text, faces, lines, message, primitives = false ) {

	const geometry = await parse( text );
	const expected = createExpected( faces, lines, primitives );

	assert.deepEqual( geometry.attributes.position.array, expected.positions, message + ': positions' );
	assert.ok( maxDifference( geometry.attributes.normal.array, expected.normals ) < 1e-6, message + ': normals' );

	return geometry;

}

// a sphere of triangles at the poles and quads in between, the vertices are shared
function createSphere( segments, rings, radius, color ) {

	const faces = [];
	const rows = [];

	for ( let r = 1; r < rings; r ++ ) {

		const row = [];

		for ( let s = 0; s < segments; s ++ ) {

			const phi = Math.PI * r / rings;
			const theta = 2 * Math.PI * s / segments;
			row.push( [ radius * Math.sin( phi ) * Math.cos( theta ), radius * Math.cos( phi ), radius * Math.sin( phi ) * Math.sin( theta ) ] );

		}

		rows.push( row );

	}

	const top = [ 0, radius, 0 ];
	const bottom = [ 0, - radius, 0 ];

	for ( let s = 0; s < segments; s ++ ) {

		const n = ( s + 1 ) % segments;
		faces.push( [ color, [ top, rows[ 0 ][ n ], rows[ 0 ][ s ] ]] );
		faces.push( [ color, [ bottom, rows[ rows.length - 1 ][ s ], rows[ rows.length - 1 ][ n ] ]] );

		for ( let r = 0; r < rows.length - 1; r ++ ) {

			faces.push( [ color, [ rows[ r ][ n ], rows[ r + 1 ][ n ], rows[ r + 1 ][ s ], rows[ r ][ s ] ]] );

		}

	}

	return { faces, rows };

}

// two quads that share an edge, the second one is folded around it by the angle ( in degrees ), the edge is at x
function createFold( angle, color, x = 10 ) {

	const a = angle * Math.PI / 180;

	return [
		[ color, [[ x - 10, 0, 0 ], [ x, 0, 0 ], [ x, 10, 0 ], [ x - 10, 10, 0 ]]],
		[ color, [[ x, 0, 0 ], [ x + 10 * Math.cos( a ), 0, 10 * Math.sin( a ) ], [ x + 10 * Math.cos( a ), 10, 10 * Math.sin( a ) ], [ x, 10, 0 ]]]
	];

}

// two strips of 4 quads, the second one is folded by 40 degrees around the common side, which is along x at y = 10
function createStrips() {

	const a = 40 * Math.PI / 180;
	const bottom = [];
	const top = [];

	for ( let i = 0; i < 4; i ++ ) {

		bottom.push( [[ i * 10, 0, 0 ], [ i * 10 + 10, 0, 0 ], [ i * 10 + 10, 10, 0 ], [ i * 10, 10, 0 ]] );
		top.push( [[ i * 10, 10, 0 ], [ i * 10 + 10, 10, 0 ], [ i * 10 + 10, 10 + 10 * Math.cos( a ), 10 * Math.sin( a ) ], [ i * 10, 10 + 10 * Math.cos( a ), 10 * Math.sin( a ) ]] );

	}

	return { bottom, top };

}

function createRandom( seed ) {

	let state = seed;

	return () => {

		state = ( state + 0x6D2B79F5 ) | 0;
		let t = Math.imul( state ^ ( state >>> 15 ), 1 | state );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

// a surface with heights over a grid of triangles, a mixture of smooth parts and folds, and random hard edges
function createRandomSurface( seed, size, colors ) {

	const random = createRandom( seed );
	const heights = [];

	for ( let i = 0; i <= size; i ++ ) {

		heights.push( [] );

		for ( let j = 0; j <= size; j ++ ) heights[ i ].push( [ i * 10, j === 1 ? 0 : random() < 0.2 ? random() * 40 : random() * 6, j * 10 ] );

	}

	const faces = [];
	const edges = [];

	for ( let i = 0; i < size; i ++ ) {

		for ( let j = 0; j < size; j ++ ) {

			const a = heights[ i ][ j ], b = heights[ i + 1 ][ j ], c = heights[ i + 1 ][ j + 1 ], d = heights[ i ][ j + 1 ];
			const color = colors[ Math.floor( random() * colors.length ) ];

			if ( random() < 0.3 ) {

				faces.push( [ color, [ a, d, c, b ]] );

			} else {

				faces.push( [ color, [ a, d, c ]], [ color, [ a, c, b ]] );

			}

			if ( random() < 0.25 ) edges.push( [ a, b ] );
			if ( random() < 0.25 ) edges.push( [ b, c ] );

		}

	}

	// some of the edges and, over the row of vertices with the height 0, a long line over several edges
	const lines = edges.slice( 0, 8 ).map( ( [ a, b ] ) => random() < 0.5 ? [ a, b ] : [ b, a ] );
	lines.push( [ heights[ 1 ][ 1 ], heights[ size - 2 ][ 1 ] ] );

	return { faces, lines };

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'LDrawLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				assert.ok( new LDrawLoader() instanceof LDrawLoader, 'Can instantiate an LDrawLoader.' );

			} );

			QUnit.test( 'smooths the normals of a closed mesh', async ( assert ) => {

				const { faces } = createSphere( 8, 6, 20, '16' );
				const geometry = await check( assert, createModel( faces, [] ), faces, [], 'sphere' );

				// the normals of a sphere point away from the center
				const position = geometry.attributes.position.array;
				const normal = geometry.attributes.normal.array;
				let min = Infinity;

				for ( let i = 0; i < position.length; i += 3 ) {

					const p = new Vector3( position[ i ], position[ i + 1 ], position[ i + 2 ] ).normalize();
					min = Math.min( min, p.dot( new Vector3( normal[ i ], normal[ i + 1 ], normal[ i + 2 ] ) ) );

				}

				assert.ok( min > 0.9, 'the normals of the vertices are close to the normals of the sphere' );

			} );

			QUnit.test( 'keeps the edges of the line segments hard', async ( assert ) => {

				const { faces, rows } = createSphere( 8, 6, 20, '16' );
				const equator = rows[ 2 ];
				const lines = equator.map( ( v, i ) => [ v, equator[ ( i + 1 ) % equator.length ] ] );

				// the same edges with the two vertices in the other order are hard too
				lines[ 1 ].reverse();

				await check( assert, createModel( faces, lines ), faces, lines, 'sphere with a ring of line segments' );
				await check( assert, createModel( faces, lines.slice( 0, 3 ) ), faces, lines.slice( 0, 3 ), 'sphere with some of the line segments' );

			} );

			QUnit.test( 'keeps the edges between faces with an angle of more than 67.5 degrees hard', async ( assert ) => {

				for ( const angle of [ 0, 20, 60, 70, 80, 90, 100, 150 ] ) {

					const faces = createFold( angle, '16' );
					await check( assert, createModel( faces, [] ), faces, [], 'fold of ' + angle + ' degrees' );

				}

			} );

			QUnit.test( 'keeps the sub segments of a line segment hard when the faces have different colors', async ( assert ) => {

				// A line segment is over the first 3 quads of the common side of the strips, so that no quad has the two vertices of it.
				const { bottom, top } = createStrips();
				const lines = [[[ 0, 10, 0 ], [ 30, 10, 0 ]]];
				const colors = [[ '4', bottom ], [ '16', top ]];
				const sameColor = [[ '16', bottom ], [ '16', top ]];

				const geometry1 = await check( assert, createPartModel( colors, lines ), getFaces( colors ), lines, 'two colors', true );
				const geometry2 = await check( assert, createPartModel( sameColor, lines ), getFaces( sameColor ), lines, 'one color', true );

				assert.notDeepEqual( geometry1.attributes.normal.array, geometry2.attributes.normal.array, 'the line segment is only used for the sub segments when there are different colors' );

			} );

			QUnit.test( 'joins the vertices that are equal after the quantization', async ( assert ) => {

				// the shared vertices are 0.004 or 0.02 away: the vertices are the same when they are in the same step of 0.01. The
				// last offset moves them below the step, which they are on, by an error of a calculation: they are the same too.
				for ( const offset of [ 0, 0.004, 0.02, 1.5, - 1e-13 ] ) {

					const faces = createFold( 50, '16' );
					faces[ 1 ][ 1 ][ 0 ][ 0 ] += offset;
					faces[ 1 ][ 1 ][ 3 ][ 0 ] += offset;
					faces[ 1 ][ 1 ][ 3 ][ 1 ] += offset;

					await check( assert, createModel( faces, [] ), faces, [], 'shared vertices with an offset of ' + offset );

				}

			} );

			QUnit.test( 'does not join the vertices that are different in one coordinate only', async ( assert ) => {

				// A triangle, and a triangle that has the edge from a vertex of the first one that is moved along an axis to the
				// vertex before it: it is the reverse of an edge of the first triangle, if the moved vertex is not told apart from the
				// vertex that it was moved from. The vertices are looked for in a table: some of the distances make the moved vertex
				// meet the vertex in the table, so that the distances are many.
				for ( let axis = 0; axis < 3; axis ++ ) {

					for ( let i = 1; i <= 60; i ++ ) {

						const moved = [ 3, 6, 0 ];
						moved[ axis ] += 0.5 + i * 0.37;

						const faces = [[ '16', [[ 0, 0, 0 ], [ 10, 0, 0 ], [ 3, 6, 0 ]]], [ '16', [ moved, [ 10, 0, 0 ], [ 12, 7, 3 ]]]];

						await check( assert, createModel( faces, [] ), faces, [], 'vertex moved along the axis ' + axis + ' by ' + ( 0.5 + i * 0.37 ) );

					}

				}

			} );

			QUnit.test( 'quantizes the vertices to steps of 0.01, towards zero', async ( assert ) => {

				// the x of the edge of the first quad, the x of the edge of the second quad, and whether they are the same vertices
				const cases = [[ 10.004, 10.006, true ], [ 10.009, 10.011, false ], [ - 0.004, 0.004, true ], [ 0.006, 0.014, false ]];

				for ( const [ x1, x2, joined ] of cases ) {

					const faces = createFold( 50, '16', x1 );
					faces[ 1 ][ 1 ][ 0 ][ 0 ] = x2;
					faces[ 1 ][ 1 ][ 3 ][ 0 ] = x2;

					const geometry = await check( assert, createModel( faces, [] ), faces, [], 'edge at ' + x1 + ' and ' + x2 );

					// the quads have a normal each, and the vertices of the edge have a normal that is the same only when they are joined
					const normals = new Set();
					const array = geometry.attributes.normal.array;

					for ( let i = 0; i < array.length; i += 3 ) normals.add( [ array[ i ], array[ i + 1 ], array[ i + 2 ] ].map( ( n ) => n.toFixed( 4 ) ).join() );

					assert.strictEqual( normals.size, joined ? 3 : 2, 'the vertices at ' + x1 + ' and ' + x2 + ( joined ? ' are' : ' are not' ) + ' joined' );

				}

			} );

			QUnit.test( 'finds the sub segments of a line segment only on the line of the line segment', async ( assert ) => {

				// The common side of the strips is not on a line segment. One line segment is parallel to it, and the other has
				// the point nearest to the origin, which belongs to the ray of a line, in common with it, but another direction.
				const { bottom, top } = createStrips();
				const groups = [[ '4', bottom ], [ '16', top ]];
				const cases = [[ 'parallel line segment', [[[ 0, 50, 0 ], [ 40, 50, 0 ]]]], [ 'line segment through the nearest point', [[[ 0, 10, 0 ], [ 0, 10, 5 ]]]]];

				for ( const [ name, lines ] of cases ) {

					await check( assert, createPartModel( groups, lines ), getFaces( groups ), lines, name, true );

				}

			} );

			QUnit.test( 'smooths the last faces of a model with many faces that do not touch', async ( assert ) => {

				// 6 quads that do not touch, then two quads that have an edge in common: the tables of the loader are full when the
				// last quad is added, if the vertices and the edges of the faces are all different
				const random = createRandom( 3 );
				const faces = [];

				for ( let i = 0; i < 6; i ++ ) {

					// the edges of the quad are in other directions and places than the edges of the other quads
					const quad = [ 0, 1, 2, 3 ].map( ( k ) => {

						const angle = ( k + random() / 2 ) * Math.PI / 2;
						const radius = 2 + random() * 3;

						return [ i * 20 + Math.cos( angle ) * radius, Math.sin( angle ) * radius, 100 + i ];

					} );

					faces.push( [ '16', quad ] );

				}

				faces.push( ...createFold( 40, '16' ) );

				const geometry = await check( assert, createModel( faces, [] ), faces, [], 'separate quads' );

				// the last quad has the normal of the shared vertices at its first vertex, and the normal of its face at the second
				const normal = geometry.attributes.normal.array;

				assert.ok( normal[ 42 * 3 ] > normal[ 43 * 3 ] + 0.1, 'the normals of the common edge are shared' );

				// the same faces in a part with two colors, where the loader looks for the sub segments of the line segments, of which
				// there are none, for every edge of the faces
				const groups = [[ '4', faces.slice( 0, 7 ).map( ( [ , v ] ) => v ) ], [ '16', [ faces[ 7 ][ 1 ] ]]];
				const part = await check( assert, createPartModel( groups, [] ), getFaces( groups ), [], 'separate quads of a part', true );

				// the color 16 is first in the geometry
				assert.ok( part.attributes.normal.array[ 0 ] > part.attributes.normal.array[ 3 ] + 0.1, 'the normals of the common edge of the part are shared' );

			} );

			QUnit.test( 'smooths the faces of a model with many line segments', async ( assert ) => {

				// The loader makes the vertices of the line segments, and the rays of the line segments when the faces have different
				// colors, before the vertices of the faces: the line segments are in different places and directions, away from the faces.
				const random = createRandom( 5 );
				const lines = [];

				for ( let i = 0; i < 8; i ++ ) {

					lines.push( [[ 100 + random() * 50, 100 + random() * 50, 100 + random() * 50 ], [ 100 + random() * 50, 100 + random() * 50, 100 + random() * 50 ]] );

				}

				const fold = createFold( 40, '16' );
				const groups = [[ '4', [ fold[ 0 ][ 1 ] ]], [ '16', [ fold[ 1 ][ 1 ] ]]];

				const geometry = await check( assert, createPartModel( groups, lines ), getFaces( groups ), lines, 'line segments', true );

				// the first quad has the color 16: its normals at the edge are shared with the other quad
				const normal = geometry.attributes.normal.array;

				assert.ok( normal[ 0 ] > normal[ 3 ] + 0.1, 'the normals of the common edge are shared' );

			} );

			QUnit.test( 'pairs one of the faces that have the same edge, in the same direction, with the face on the other side', async ( assert ) => {

				// The faces A and B have the edge from a to b, and the face C has the edge from b to a. C is smoothed with the face that
				// the loader finds for the edge: the last of the faces, or the face of the edge that the loader starts with.
				const a = [ 10, 0, 0 ];
				const b = [ 10, 10, 0 ];
				const sheets = {
					A: [[ 0, 0, 0 ], a, b, [ 0, 10, 0 ]],
					B: [ a, b, [ 1.34, 10, - 5 ], [ 1.34, 0, - 5 ]],
					C: [ b, a, [ 18.66, 0, 5 ], [ 18.66, 10, 5 ]]
				};

				for ( const [ order, paired ] of [[ 'BAC', 'A' ], [ 'CBA', 'A' ], [ 'CAB', 'B' ]] ) {

					const faces = order.split( '' ).map( ( name ) => [ '16', sheets[ name ] ] );
					const geometry = await parse( createModel( faces, [] ) );

					const shared = getNormal( sheets[ paired ] ).add( getNormal( sheets.C ) ).normalize();
					const expected = [];

					for ( const name of order ) {

						const own = getNormal( sheets[ name ] );

						for ( const k of [ 0, 1, 2, 0, 2, 3 ] ) {

							const isShared = ( name === paired || name === 'C' ) && [ a, b ].includes( sheets[ name ][ k ] );

							expected.push( ...( isShared ? shared : own ).toArray() );

						}

					}

					assert.ok( maxDifference( geometry.attributes.normal.array, expected ) < 1e-6, 'C is smoothed with ' + paired + ' for the faces in the order ' + order );

				}

			} );

			QUnit.test( 'smooths the normals of faces that have the edges of more than two faces as it did before', async ( assert ) => {

				// Triangles that meet in a vertex with more than two triangles on an edge. The faces that the loader smooths together
				// depend on the order in which it visits the faces and the edges, and so do the normals. These are the normals that the
				// loader made when it still looked for the vertices and the edges with strings.
				const models = [
					[
						[[[ 10, 10, 6 ], [ 0, 10, 6 ], [ 0, 0, 0 ]], [ 0, - 0.514, 0.857, 0, - 0.514, 0.857, 0, - 0.514, 0.857 ]],
						[[[ 0, 10, 0 ], [ 0, 0, 0 ], [ 0, 10, 6 ]], [ - 1, 0, 0, - 1, 0, 0, - 1, 0, 0 ]],
						[[[ 0, 10, 6 ], [ 0, 0, 0 ], [ 10, 0, 6 ]], [ - 0.457, - 0.457, 0.762, - 0.457, - 0.457, 0.762, - 0.457, - 0.457, 0.762 ]]
					],
					[
						[[[ 0, 10, 4 ], [ 10, 10, 0 ], [ 10, 0, 4 ]], [ 0.348, - 0.348, 0.87, 0.131, - 0.131, - 0.983, 0.348, - 0.348, - 0.87 ]],
						[[[ 0, 10, 4 ], [ 10, 10, 0 ], [ 10, 20, 4 ]], [ 0.348, - 0.348, 0.87, 0.369, - 0.123, 0.921, 0.707, - 0.707, 0 ]],
						[[[ 10, 20, 4 ], [ 20, 20, 0 ], [ 20, 10, 4 ]], [ 0.707, - 0.707, 0, 0, - 1, 0, 0.131, - 0.131, - 0.983 ]],
						[[[ 10, 0, 4 ], [ 10, 10, 0 ], [ 20, 10, 4 ]], [ 0.348, - 0.348, - 0.87, 0.131, - 0.131, - 0.983, 0.131, - 0.131, - 0.983 ]],
						[[[ 20, 10, 4 ], [ 10, 10, 0 ], [ 10, 20, 4 ]], [ 0.131, - 0.131, - 0.983, 0.131, - 0.131, - 0.983, 0.707, - 0.707, 0 ]],
						[[[ 10, 0, 4 ], [ 10, 10, 0 ], [ 0, 10, 4 ]], [ 0.348, - 0.348, - 0.87, 0.369, - 0.123, 0.921, 0.348, - 0.348, 0.87 ]],
						[[[ 20, 20, 0 ], [ 10, 20, 4 ], [ 10, 10, 0 ]], [ 0, - 1, 0, 0.707, - 0.707, 0, 0.369, - 0.123, 0.921 ]]
					]
				];

				for ( const triangles of models ) {

					const faces = triangles.map( ( [ vertices ] ) => [ '16', vertices ] );
					const geometry = await parse( createModel( faces, [] ) );
					const expected = triangles.flatMap( ( [ , normals ] ) => normals );

					assert.ok( maxDifference( geometry.attributes.normal.array, expected ) < 1e-3, 'the normals of the model with ' + triangles.length + ' triangles' );

				}

			} );

			QUnit.test( 'smooths the normals of surfaces made of many faces, with hard edges', async ( assert ) => {

				for ( let seed = 1; seed <= 12; seed ++ ) {

					const { faces, lines } = createRandomSurface( seed, 12, seed % 2 === 0 ? [ '16' ] : [ '16', '4' ] );

					await check( assert, createModel( faces, lines ), faces, lines, 'surface ' + seed );

				}

				// the same kind of surface in the primitives of a part, with three colors
				const { faces, lines } = createRandomSurface( 99, 12, [ '16' ] );
				const groups = [[ '16', faces.slice( 0, 100 ).map( ( [ , v ] ) => v ) ], [ '4', faces.slice( 100, 200 ).map( ( [ , v ] ) => v ) ], [ '1', faces.slice( 200 ).map( ( [ , v ] ) => v ) ]];

				await check( assert, createPartModel( groups, lines ), getFaces( groups ), lines, 'surface of a part with three colors', true );

			} );

		} );

	} );

} );
