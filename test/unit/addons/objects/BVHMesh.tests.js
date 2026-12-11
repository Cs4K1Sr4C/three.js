import {
	BackSide,
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	DoubleSide,
	Float32BufferAttribute,
	FrontSide,
	IcosahedronGeometry,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	Quaternion,
	Raycaster,
	SphereGeometry,
	TorusKnotGeometry,
	Uint8BufferAttribute,
	Uint16BufferAttribute,
	Uint32BufferAttribute,
	Vector3
} from 'three';
import { BVHMesh } from '../../../../examples/jsm/objects/BVHMesh.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Objects', () => {

		QUnit.module( 'BVHMesh', () => {

			// the numbers have to be the same ones, NaN included, and the zeros of the same sign

			function compare( a, b, path ) {

				if ( typeof a === 'number' || typeof b === 'number' ) return Object.is( a, b ) ? null : path + ': ' + a + ' and ' + b;

				if ( a === null || b === null || typeof a !== 'object' || typeof b !== 'object' ) return a === b ? null : path + ': ' + a + ' and ' + b;

				for ( const key of new Set( [ ...Object.keys( a ), ...Object.keys( b ) ] ) ) {

					if ( key === 'object' ) continue;

					const difference = compare( a[ key ], b[ key ], path + '.' + key );

					if ( difference !== null ) return difference;

				}

				return null;

			}

			// the first difference between two lists of intersections, or null

			function difference( expected, actual, mesh, bvhMesh ) {

				if ( expected.length !== actual.length ) return 'the numbers of intersections differ: ' + expected.length + ' and ' + actual.length;

				for ( let i = 0; i < expected.length; i ++ ) {

					if ( expected[ i ].object !== mesh || actual[ i ].object !== bvhMesh ) return 'the object of the intersection ' + i;

					const d = compare( expected[ i ], actual[ i ], 'intersection ' + i );

					if ( d !== null ) return d;

				}

				return null;

			}

			function lcg( seed ) {

				let s = seed >>> 0;

				return () => {

					s = ( s * 1664525 + 1013904223 ) >>> 0;

					return s / 4294967296;

				};

			}

			// a mesh and a BVHMesh with the same geometry, material and world matrix

			function pair( geometry, side = DoubleSide, matrix = null, options = { minTriangles: 1 } ) {

				const material = new MeshBasicMaterial( { side: side } );

				const mesh = new Mesh( geometry, material );
				const bvhMesh = new BVHMesh( geometry, material );

				if ( matrix !== null ) {

					mesh.matrixWorld.copy( matrix );
					bvhMesh.matrixWorld.copy( matrix );

				}

				bvhMesh.buildBVH( options );

				return { mesh, bvhMesh };

			}

			// the intersections of both with the ray, in the order of the raycast and the order of the raycaster

			function check( assert, { mesh, bvhMesh }, origin, direction, near, far, message ) {

				const raycaster = new Raycaster( origin, direction.clone().normalize(), near, far );

				const expected = [];
				const actual = [];

				mesh.raycast( raycaster, expected );
				bvhMesh.raycast( raycaster, actual );

				const d = difference( expected, actual, mesh, bvhMesh );

				if ( d === null ) {

					const sortedExpected = raycaster.intersectObject( mesh );
					const sortedActual = raycaster.intersectObject( bvhMesh );

					assert.strictEqual( difference( sortedExpected, sortedActual, mesh, bvhMesh ), null, message + ', sorted' );

				} else {

					assert.strictEqual( d, null, message );

				}

				return expected.length;

			}

			// rays from random points around the geometry towards random points of its surface and of its neighborhood

			function checkRandomRays( assert, subject, random, count, label ) {

				const geometry = subject.mesh.geometry;
				const position = geometry.attributes.position;
				const index = geometry.index;

				geometry.computeBoundingSphere();

				const radius = geometry.boundingSphere.radius;
				const center = geometry.boundingSphere.center;

				const triangles = Math.floor( ( index !== null ? index.count : position.count ) / 3 );

				let hits = 0;

				for ( let i = 0; i < count; i ++ ) {

					const origin = new Vector3( random() - 0.5, random() - 0.5, random() - 0.5 ).normalize().multiplyScalar( radius * ( 1 + random() * 3 ) ).add( center );
					const target = new Vector3();

					const t = Math.floor( random() * triangles );
					const mode = i % 4;

					for ( let k = 0; k < 3; k ++ ) {

						const v = index !== null ? index.getX( t * 3 + k ) : t * 3 + k;
						const p = new Vector3().fromBufferAttribute( position, v );

						if ( mode === 0 ) {

							target.add( p.multiplyScalar( 1 / 3 ) ); // the center of the triangle

						} else if ( mode === 1 && k === 0 ) {

							target.copy( p ); // a vertex

						} else if ( mode === 2 && k < 2 ) {

							target.add( p.multiplyScalar( 0.5 ) ); // the middle of an edge

						}

					}

					if ( mode === 3 ) target.set( random() - 0.5, random() - 0.5, random() - 0.5 ).multiplyScalar( radius * 2 ).add( center );

					target.applyMatrix4( subject.mesh.matrixWorld );
					origin.applyMatrix4( subject.mesh.matrixWorld );

					if ( target.distanceTo( origin ) === 0 ) continue;

					const near = random() < 0.7 ? 0 : random() * radius * 0.5;
					const far = random() < 0.6 ? Infinity : radius * ( 0.5 + random() * 6 );

					hits += check( assert, subject, origin, target.sub( origin ), near, far, label + ', ray ' + i );

				}

				return hits;

			}

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const object = new BVHMesh();

				assert.ok( object, 'Can instantiate a BVHMesh.' );
				assert.ok( object instanceof Mesh, 'It is a Mesh.' );
				assert.strictEqual( object.isBVHMesh, true, 'isBVHMesh is true.' );
				assert.strictEqual( object.isMesh, true, 'isMesh is true.' );
				assert.strictEqual( object.type, 'Mesh', 'The type is the type of a Mesh, so that it is saved and loaded as one.' );
				assert.strictEqual( object.bvh, null, 'There is no hierarchy before it is built.' );

			} );

			// PUBLIC
			QUnit.test( 'buildBVH() and disposeBVH()', ( assert ) => {

				const mesh = new BVHMesh( new SphereGeometry( 1, 24, 16 ) );

				assert.strictEqual( mesh.buildBVH(), mesh, 'buildBVH() returns the mesh.' );
				assert.ok( mesh.bvh !== null, 'The hierarchy of a sphere with 720 triangles is built.' );

				const bvh = mesh.bvh;

				assert.ok( bvh.nodeCount > 1 && bvh.nodeCount < 2 * 720, 'The tree has fewer nodes than twice the number of triangles: ' + bvh.nodeCount );
				assert.strictEqual( bvh.triangles.length + bvh.always.length > 0, true, 'The triangles are in the tree.' );
				assert.ok( bvh.byteLength > 0, 'The hierarchy knows its size.' );

				mesh.buildBVH();
				assert.ok( mesh.bvh !== bvh, 'A second call builds a new hierarchy.' );

				assert.strictEqual( mesh.disposeBVH(), mesh, 'disposeBVH() returns the mesh.' );
				assert.strictEqual( mesh.bvh, null, 'The hierarchy is released.' );

				const box = new BVHMesh( new BoxGeometry( 1, 1, 1 ) );

				box.buildBVH();
				assert.strictEqual( box.bvh, null, 'A box with 12 triangles gets no hierarchy by default (minTriangles).' );

				box.buildBVH( { minTriangles: 12 } );
				assert.ok( box.bvh !== null, 'minTriangles can be set.' );

				box.buildBVH( { minTriangles: 13 } );
				assert.strictEqual( box.bvh, null, 'A hierarchy that is not wanted is released.' );

				const single = new BVHMesh( new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ], 3 ) ) );

				single.buildBVH( { minTriangles: 1 } );
				assert.ok( single.bvh !== null && single.bvh.nodeCount === 1, 'A single triangle is a tree of one leaf.' );

				const empty = new BVHMesh( new BufferGeometry() );

				empty.buildBVH( { minTriangles: 0 } );
				assert.strictEqual( empty.bvh, null, 'A geometry without positions gets no hierarchy.' );

			} );

			QUnit.test( 'buildBVH() - geometries that are raycast as a Mesh', ( assert ) => {

				const sphere = () => new SphereGeometry( 1, 24, 16 );

				let mesh = new BVHMesh( sphere(), [ new MeshBasicMaterial(), new MeshBasicMaterial() ] );
				mesh.buildBVH();
				assert.strictEqual( mesh.bvh, null, 'A list of materials is not supported.' );

				mesh = new BVHMesh( sphere() );
				mesh.geometry.setDrawRange( 6, 300 );
				mesh.buildBVH();
				assert.strictEqual( mesh.bvh, null, 'A draw range is not supported.' );

				let geometry = sphere();
				geometry.setAttribute( 'position', new BufferAttribute( new Float64Array( geometry.attributes.position.array ), 3 ) );
				mesh = new BVHMesh( geometry );
				mesh.buildBVH();
				assert.strictEqual( mesh.bvh, null, 'Positions of 64 bits are not supported.' );

				geometry = sphere();
				geometry.setIndex( new Uint8BufferAttribute( [ 0, 1, 2, 2, 1, 3 ], 1 ) );
				mesh = new BVHMesh( geometry );
				mesh.buildBVH( { minTriangles: 1 } );
				assert.strictEqual( mesh.bvh, null, 'Indices of 8 bits are not supported.' );

				geometry = sphere();
				geometry.morphAttributes.position = [ geometry.attributes.position.clone() ];
				mesh = new BVHMesh( geometry );
				mesh.buildBVH();
				assert.strictEqual( mesh.bvh, null, 'Morph targets are not supported.' );

				mesh = new BVHMesh( sphere() );
				mesh.getVertexPosition = function ( index, target ) {

					return target.set( 0, 0, 0 );

				};

				mesh.buildBVH();
				assert.strictEqual( mesh.bvh, null, 'A mesh with its own getVertexPosition() is not supported.' );

				// too many triangles that every ray tests: a line of triangles that are thin as a hair

				const positions = [];

				for ( let i = 0; i < 500; i ++ ) positions.push( i, 0, 0, i + 0.5, 0, 0, i + 1, 0, 0 );

				geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );
				mesh = new BVHMesh( geometry );
				mesh.buildBVH( { minTriangles: 1 } );
				assert.strictEqual( mesh.bvh, null, 'A geometry with more than a few of triangles that every ray has to test gets none.' );

			} );

			QUnit.test( 'raycast() - the intersections of a Mesh', ( assert ) => {

				const random = lcg( 4711 );

				const geometries = {
					'sphere (16 bit indices)': () => new SphereGeometry( 1, 32, 20 ),
					'torus knot': () => new TorusKnotGeometry( 1, 0.3, 80, 12 ),
					'box with segments': () => new BoxGeometry( 1, 2, 3, 4, 5, 6 ),
					'plane grid': () => new PlaneGeometry( 4, 4, 12, 12 ),
					'icosahedron (not indexed)': () => new IcosahedronGeometry( 1, 3 ),
					'sphere (32 bit indices)': () => {

						const geometry = new SphereGeometry( 1, 24, 16 );

						geometry.setIndex( new Uint32BufferAttribute( geometry.index.array, 1 ) );

						return geometry;

					},
					'with a second set of uvs': () => {

						const geometry = new SphereGeometry( 1, 24, 16 );

						geometry.setAttribute( 'uv1', new Float32BufferAttribute( Array.from( geometry.attributes.uv.array, ( v ) => 1 - v ), 2 ) );

						return geometry;

					},
					'without normals and uvs': () => {

						const geometry = new TorusKnotGeometry( 1, 0.3, 60, 8 );

						geometry.deleteAttribute( 'normal' );
						geometry.deleteAttribute( 'uv' );

						return geometry;

					}
				};

				const matrices = [
					null,
					new Matrix4().compose( new Vector3( 1, 2, 3 ), new Quaternion().setFromAxisAngle( new Vector3( 1, 1, 0 ).normalize(), 0.7 ), new Vector3( 1, 1, 1 ) ),
					new Matrix4().compose( new Vector3( - 4, 0, 1 ), new Quaternion().setFromAxisAngle( new Vector3( 0, 1, 1 ).normalize(), 2.1 ), new Vector3( 2, 0.25, 3 ) ),
					new Matrix4().compose( new Vector3( 0, 0, 0 ), new Quaternion(), new Vector3( - 1, 1, 1 ) ),
					new Matrix4().compose( new Vector3( 5, - 2, 0.5 ), new Quaternion().setFromAxisAngle( new Vector3( 1, 0, 0 ), 1.2 ), new Vector3( - 0.01, - 3, 100 ) )
				];

				for ( const name in geometries ) {

					for ( const side of [ FrontSide, BackSide, DoubleSide ] ) {

						const matrix = matrices[ ( side + name.length ) % matrices.length ];
						const subject = pair( geometries[ name ](), side, matrix );

						assert.ok( subject.bvhMesh.bvh !== null, name + ': the hierarchy is built' );

						const hits = checkRandomRays( assert, subject, random, 24, name + ', side ' + side );

						assert.ok( hits > 0, name + ', side ' + side + ': the rays hit something (' + hits + ' intersections)' );

					}

				}

			} );

			QUnit.test( 'raycast() - the order of the intersections is the order of the triangles', ( assert ) => {

				// triangles that are not ordered in space: the tree finds them in another order

				const random = lcg( 99 );
				const positions = [];

				for ( let i = 0; i < 300; i ++ ) {

					const x = random() * 6 - 3, y = random() * 6 - 3;

					positions.push( x, y, 0, x + 0.4, y, 0, x, y + 0.4, 0 );

				}

				const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );
				const subject = pair( geometry );

				let total = 0;

				for ( let i = 0; i < 50; i ++ ) {

					const x = random() * 6 - 3, y = random() * 6 - 3;
					const raycaster = new Raycaster( new Vector3( x, y, 5 ), new Vector3( 0, 0, - 1 ) );

					const hits = [];

					subject.bvhMesh.raycast( raycaster, hits );

					for ( let k = 1; k < hits.length; k ++ ) {

						assert.ok( hits[ k ].faceIndex > hits[ k - 1 ].faceIndex, 'ascending face index' );

					}

					total += hits.length;
					check( assert, subject, raycaster.ray.origin, raycaster.ray.direction, 0, Infinity, 'vertical ray ' + i );

				}

				assert.ok( total > 20, 'The rays hit something (' + total + ' intersections).' );

			} );

			QUnit.test( 'raycast() - near, far and the scale of the world matrix', ( assert ) => {

				const geometry = new PlaneGeometry( 2, 2, 8, 8 );
				const matrix = new Matrix4().makeScale( 3, 3, 3 ).setPosition( 0, 0, 1 );
				const subject = pair( geometry, DoubleSide, matrix );

				const origin = new Vector3( 0.3, 0.2, 11 );
				const down = new Vector3( 0, 0, - 1 );

				// the plane is at z = 1, so that the distance is 10 in the world

				for ( const [ near, far, count ] of [[ 0, Infinity, 1 ], [ 0, 10.5, 1 ], [ 0, 9.5, 0 ], [ 10.5, Infinity, 0 ], [ 9.5, 10.5, 1 ], [ 9.5, 9.9, 0 ]] ) {

					const hits = check( assert, subject, origin, down, near, far, 'near ' + near + ', far ' + far );

					assert.strictEqual( hits, count, 'near ' + near + ', far ' + far + ': ' + count + ' intersection(s)' );

				}

				const raycaster = new Raycaster( origin, down, 0, 10.5 );

				assert.ok( Math.abs( raycaster.intersectObject( subject.bvhMesh )[ 0 ].distance - 10 ) < 1e-9, 'The distance is measured in the world.' );

			} );

			QUnit.test( 'raycast() - vertices, edges and the plane of the triangles', ( assert ) => {

				// the rays of a lattice of quads along the axes: they go through vertices and along edges

				const subject = pair( new PlaneGeometry( 4, 4, 4, 4 ) );

				let hits = 0;

				for ( let x = - 2; x <= 2; x += 0.5 ) {

					for ( let y = - 2; y <= 2; y += 0.5 ) {

						hits += check( assert, subject, new Vector3( x, y, 3 ), new Vector3( 0, 0, - 1 ), 0, Infinity, 'down at ' + x + ', ' + y );
						check( assert, subject, new Vector3( x, y, - 3 ), new Vector3( 0, 0, 1 ), 0, Infinity, 'up at ' + x + ', ' + y );
						check( assert, subject, new Vector3( x, - 3, 0 ), new Vector3( 0, 1, 0 ), 0, Infinity, 'in the plane at ' + x );
						check( assert, subject, new Vector3( - 3, y, 0 ), new Vector3( 1, 0, 0 ), 0, Infinity, 'in the plane at ' + y );
						check( assert, subject, new Vector3( x, y, 0 ), new Vector3( 1, 1, 1 ), 0, Infinity, 'from the plane at ' + x + ', ' + y );
						check( assert, subject, new Vector3( x - 1, y - 1, - 1 ), new Vector3( 1, 1, 1 ), 0, Infinity, 'diagonal at ' + x + ', ' + y );

					}

				}

				assert.ok( hits > 81, 'The rays through the vertices hit the triangles around them (' + hits + ').' );

			} );

			QUnit.test( 'raycast() - triangles that are not triangles', ( assert ) => {

				const positions = [
					0, 0, 0, 1, 0, 0, 0, 1, 0, // a triangle
					2, 0, 0, 2, 0, 0, 3, 1, 0, // two vertices that are the same
					4, 0, 0, 5, 0, 0, 6, 0, 0, // a line
					7, 0, 0, 8, 0, 0, 7.5, 0.0000001, 0, // almost a line
					NaN, 0, 0, 1, 1, 0, 0, 1, 1, // not a number
					Infinity, 0, 0, 1, 1, 1, 0, 1, 1, // infinite
					0, 0, 0.5, 1, 0, 0.5, 0, 1, 0.5, // a triangle above the first one
					1, 1, 1 // the first vertex of a triangle that is not complete
				];

				const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );

				assert.strictEqual( geometry.attributes.position.count, 22, 'There is a last triangle that is not complete.' );

				for ( const side of [ FrontSide, BackSide, DoubleSide ] ) {

					const subject = pair( geometry, side );

					for ( let x = - 1; x < 9; x += 0.25 ) {

						for ( const y of [ - 0.5, 0, 0.1, 0.5, 1 ] ) {

							check( assert, subject, new Vector3( x, y, 2 ), new Vector3( 0.1, 0.2, - 1 ), 0, Infinity, 'side ' + side + ', from ' + x + ', ' + y );
							check( assert, subject, new Vector3( x, y, 2 ), new Vector3( 0, 0, - 1 ), 0, 5, 'side ' + side + ', down at ' + x + ', ' + y );

						}

					}

				}

				// the indices

				const index = new Uint16BufferAttribute( [ 0, 1, 2, 3, 4, 5, 0, 1, 2, 9, 9, 9, 22, 23, 24, 3, 4 ], 1 );

				geometry.setIndex( index );

				const subject = pair( geometry );

				for ( let x = - 1; x < 9; x += 0.5 ) {

					check( assert, subject, new Vector3( x, 0.25, 2 ), new Vector3( 0.1, 0.2, - 1 ), 0, Infinity, 'indexed, from ' + x );

				}

			} );

			QUnit.test( 'raycast() - triangles with three points on a line', ( assert ) => {

				// a triangle with three points on a line has no area and the edge functions of the test of a ray are rounding
				// errors there: whether Ray.intersectTriangle() reports hits of some rays or none, a BVHMesh has to report the
				// same ones as a Mesh

				const a = new Vector3( 2, 1, - 2 );
				const b = new Vector3( 2, 0, 0 );
				const c = new Vector3( 2, 0.5, - 1 );

				const single = pair( new BufferGeometry().setFromPoints( [ a, b, c ] ) );

				// the triangle is in the plane x = 2: two rays that go away from the plane and one that goes to it

				check( assert, single, new Vector3( 1, 0, - 1 ), new Vector3( - 7, 1, - 9 ), 0, Infinity, 'a ray that goes away from the plane' );
				check( assert, single, new Vector3( 3, 1, - 1 ), new Vector3( 7, - 1, 9 ), 0, Infinity, 'a ray that goes away from the plane, from the other side' );
				check( assert, single, new Vector3( 1, 0, - 3 ), new Vector3( 4, 3, 6 ), 0, Infinity, 'a ray that goes to the plane' );

				// triangles with vertices on the lattice of the integers, rays to the points of the lattice and of the lines

				const random = lcg( 11 );
				const integer = ( n ) => Math.floor( random() * n );

				const positions = [];
				const lines = [];

				for ( let i = 0; i < 24; i ++ ) {

					const start = new Vector3( integer( 7 ) - 3, integer( 7 ) - 3, integer( 7 ) - 3 );
					const step = new Vector3( integer( 5 ) - 2, integer( 5 ) - 2, integer( 5 ) - 2 );

					if ( step.lengthSq() === 0 ) step.x = 1;

					const end = start.clone().addScaledVector( step, 1 + integer( 3 ) );
					const third = start.clone().addScaledVector( end.clone().sub( start ), [ - 1, 2, 3, 0.5, - 0.5, 1.5, 4 ][ integer( 7 ) ] );

					positions.push( start.x, start.y, start.z, end.x, end.y, end.z, third.x, third.y, third.z );
					lines.push( [ start, end ] );

				}

				const subject = pair( new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) ) );

				for ( let i = 0; i < lines.length; i ++ ) {

					for ( let j = 0; j < 50; j ++ ) {

						const origin = new Vector3( integer( 15 ) - 7 + ( random() < 0.5 ? 0 : random() - 0.5 ), integer( 15 ) - 7, integer( 15 ) - 7 );
						const target = random() < 0.5 ? lines[ i ][ 0 ].clone().lerp( lines[ i ][ 1 ], integer( 9 ) / 2 - 1.5 ) : new Vector3( integer( 7 ) - 3, integer( 7 ) - 3, integer( 7 ) - 3 );

						if ( target.distanceTo( origin ) === 0 ) continue;

						check( assert, subject, origin, target.sub( origin ), 0, Infinity, 'triangle ' + i + ', ray ' + j );

					}

				}

			} );

			QUnit.test( 'raycast() - many intersections', ( assert ) => {

				// the ray crosses the boxes of all the triangles, and the triangles themselves

				const positions = [];

				for ( let i = 0; i < 200; i ++ ) positions.push( - 1, - 1, i * 0.1, 1, - 1, i * 0.1, 0, 1, i * 0.1 );

				const subject = pair( new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) ) );

				const hits = check( assert, subject, new Vector3( 0, 0, - 5 ), new Vector3( 0, 0, 1 ), 0, Infinity, 'up through all' );

				assert.strictEqual( hits, 200, 'All the triangles are hit.' );

				check( assert, subject, new Vector3( 0, 0, 30 ), new Vector3( 0, 0, - 1 ), 3, 20, 'down with near and far' );
				check( assert, subject, new Vector3( 0.2, 0.1, - 5 ), new Vector3( 0.001, 0.002, 1 ), 0, Infinity, 'slightly slanted' );

			} );

			QUnit.test( 'raycast() - the options of the hierarchy', ( assert ) => {

				// minTriangles is 100 by default, a mesh with fewer triangles is not raycast faster with a hierarchy

				const small = new BVHMesh( new PlaneGeometry( 1, 1, 7, 7 ) );
				const large = new BVHMesh( new PlaneGeometry( 1, 1, 10, 5 ) );

				small.buildBVH();
				large.buildBVH();

				assert.strictEqual( small.bvh, null, '98 triangles get no hierarchy.' );
				assert.ok( large.bvh !== null, '100 triangles get a hierarchy.' );

				small.buildBVH( { minTriangles: 98 } );
				large.buildBVH( { minTriangles: 101 } );

				assert.ok( small.bvh !== null, 'minTriangles can be lower.' );
				assert.strictEqual( large.bvh, null, 'minTriangles can be higher.' );

				// a geometry of triangles of the same position, the triangles cannot be told apart by it

				const positions = [];

				for ( let i = 0; i < 100; i ++ ) positions.push( 0, 0, 0, 1, 0, 0, 0, 1, 0 );

				const subject = pair( new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) ), DoubleSide, null, { minTriangles: 1 } );

				assert.ok( subject.bvhMesh.bvh !== null, 'triangles of the same position: built' );
				assert.ok( subject.bvhMesh.bvh.nodeCount <= 2 * 100 - 1, 'A tree has fewer nodes than twice the number of triangles: ' + subject.bvhMesh.bvh.nodeCount );
				assert.strictEqual( check( assert, subject, new Vector3( 0.2, 0.2, 1 ), new Vector3( 0, 0, - 1 ), 0, Infinity, 'same triangles' ), 100, 'All of them are hit.' );

				// the leaves of the tree are small, whatever the triangles are

				const knot = new BVHMesh( new TorusKnotGeometry( 1, 0.3, 60, 8 ) );

				knot.buildBVH( { minTriangles: 1 } );

				for ( const bvh of [ knot.bvh, subject.bvhMesh.bvh ] ) {

					let largest = 0;

					for ( let i = 0; i < bvh.nodeCount; i ++ ) largest = Math.max( largest, bvh.u32[ i * 8 + 7 ] );

					assert.ok( largest >= 1 && largest <= 4, 'A leaf has at most four triangles: ' + largest );

				}

			} );

			QUnit.test( 'raycast() - triangles that are far apart', ( assert ) => {

				// every triangle is the leaf of a tree that has the most nodes that a tree of its triangles can have

				const random = lcg( 8 );

				for ( const count of [ 2, 3, 4, 5, 8, 49, 200 ] ) {

					const positions = [];

					for ( let k = 0; k < count; k ++ ) {

						const x = 10 * ( k % 7 ), y = 10 * ( Math.floor( k / 7 ) % 7 ), z = 10 * Math.floor( k / 49 );

						positions.push( x, y, z, x + 1, y, z, x, y + 1, z );

					}

					const subject = pair( new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) ), DoubleSide, null, { minTriangles: 1 } );

					assert.strictEqual( subject.bvhMesh.bvh.nodeCount, 2 * count - 1, count + ' triangles: a node for every triangle and one for every split' );

					for ( let k = 0; k < count; k ++ ) {

						const x = positions[ k * 9 ], y = positions[ k * 9 + 1 ], z = positions[ k * 9 + 2 ];

						assert.strictEqual( check( assert, subject, new Vector3( x + 0.25, y + 0.25, z + 0.5 ), new Vector3( 0, 0, - 1 ), 0, 1, count + ' triangles, the ray to the triangle ' + k ), 1, 'The triangle ' + k + ' is hit.' );

					}

					checkRandomRays( assert, subject, random, 10, count + ' triangles' );

				}

			} );

			QUnit.test( 'raycast() - a hierarchy that is not current is not used', ( assert ) => {

				const random = lcg( 123 );
				const geometry = new SphereGeometry( 1, 32, 20 );
				const subject = pair( geometry );

				const down = new Vector3( 0, 0, - 1 );

				assert.strictEqual( check( assert, subject, new Vector3( 0.013, 0.021, 5 ), down, 0, Infinity, 'current' ), 2, 'The ray goes through the sphere.' );

				// the positions change, on the same array

				const position = geometry.attributes.position;

				for ( let i = 0; i < position.count; i ++ ) position.setX( i, position.getX( i ) + 10 );

				position.needsUpdate = true;
				geometry.computeBoundingSphere();

				assert.strictEqual( check( assert, subject, new Vector3( 0.013, 0.021, 5 ), down, 0, Infinity, 'moved, old place' ), 0, 'The old place is empty.' );
				assert.strictEqual( check( assert, subject, new Vector3( 10.013, 0.021, 5 ), down, 0, Infinity, 'moved, new place' ), 2, 'The new place is hit.' );

				// a new hierarchy is current again

				subject.bvhMesh.buildBVH( { minTriangles: 1 } );

				assert.ok( subject.bvhMesh.bvh !== null && subject.bvhMesh._isBVHCurrent( subject.bvhMesh.bvh ), 'The new hierarchy is current.' );
				checkRandomRays( assert, subject, random, 20, 'rebuilt' );

				// the indices change

				const index = geometry.index;

				for ( let i = 0; i < index.count; i += 6 ) index.setX( i + 1, index.getX( i + 2 ) );

				index.needsUpdate = true;

				assert.ok( subject.bvhMesh._isBVHCurrent( subject.bvhMesh.bvh ) === false, 'The hierarchy is not current after the indices changed.' );
				checkRandomRays( assert, subject, random, 20, 'new indices' );

				// the geometry, the positions and the indices are replaced

				subject.bvhMesh.buildBVH( { minTriangles: 1 } );

				const other = new TorusKnotGeometry( 1, 0.3, 40, 8 );

				subject.mesh.geometry = other;
				subject.bvhMesh.geometry = other;

				assert.ok( subject.bvhMesh._isBVHCurrent( subject.bvhMesh.bvh ) === false, 'A new geometry.' );
				checkRandomRays( assert, subject, random, 20, 'new geometry' );

				subject.bvhMesh.buildBVH( { minTriangles: 1 } );
				other.setAttribute( 'position', other.attributes.position.clone() );
				other.setIndex( new Uint32BufferAttribute( other.index.array, 1 ) );

				assert.ok( subject.bvhMesh._isBVHCurrent( subject.bvhMesh.bvh ) === false, 'New attributes.' );
				checkRandomRays( assert, subject, random, 20, 'new attributes' );

				// a draw range, a list of materials, morph targets

				subject.bvhMesh.buildBVH( { minTriangles: 1 } );
				other.setDrawRange( 30, 300 );
				checkRandomRays( assert, subject, random, 20, 'draw range' );

				other.setDrawRange( 0, Infinity );
				subject.bvhMesh.buildBVH( { minTriangles: 1 } );
				assert.ok( subject.bvhMesh.bvh !== null, 'built again' );

				const materials = [ new MeshBasicMaterial( { side: DoubleSide } ), new MeshBasicMaterial( { side: DoubleSide } ) ];

				subject.mesh.material = materials;
				subject.bvhMesh.material = materials;
				other.addGroup( 0, 150, 0 );
				other.addGroup( 150, 100000, 1 );
				checkRandomRays( assert, subject, random, 20, 'materials' );

				subject.mesh.material = materials[ 0 ];
				subject.bvhMesh.material = materials[ 0 ];
				other.clearGroups();

				const morphed = other.attributes.position.clone();

				for ( let i = 0; i < morphed.count; i ++ ) morphed.setXYZ( i, morphed.getX( i ) * 2, morphed.getY( i ), morphed.getZ( i ) );

				other.morphAttributes.position = [ morphed ];

				subject.mesh.updateMorphTargets();
				subject.bvhMesh.updateMorphTargets();
				subject.mesh.morphTargetInfluences[ 0 ] = 0.5;
				subject.bvhMesh.morphTargetInfluences[ 0 ] = 0.5;

				assert.ok( subject.bvhMesh._isBVHCurrent( subject.bvhMesh.bvh ) === false, 'Morph targets in use.' );
				checkRandomRays( assert, subject, random, 20, 'morph targets' );

				subject.bvhMesh.disposeBVH();
				checkRandomRays( assert, subject, random, 5, 'no hierarchy' );

			} );

			QUnit.test( 'raycast() - random geometries, rays and matrices', ( assert ) => {

				let hits = 0;

				for ( let seed = 1; seed <= 30; seed ++ ) {

					const random = lcg( seed * 7919 );
					const count = 20 + Math.floor( random() * 300 );

					// a soup of triangles of random sizes

					const size = Math.pow( 10, - 1 + random() * 1.5 );
					const positions = [];

					for ( let i = 0; i < count; i ++ ) {

						const cx = ( random() - 0.5 ) * 10, cy = ( random() - 0.5 ) * 10, cz = ( random() - 0.5 ) * 10;

						for ( let k = 0; k < 3; k ++ ) positions.push( Math.fround( cx + ( random() - 0.5 ) * size ), Math.fround( cy + ( random() - 0.5 ) * size ), Math.fround( cz + ( random() - 0.5 ) * size ) );

					}

					const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );

					if ( seed % 3 === 0 ) {

						const order = Array.from( { length: count * 3 }, ( _, i ) => i );

						for ( let i = count - 1; i > 0; i -- ) {

							const j = Math.floor( random() * ( i + 1 ) );

							for ( let k = 0; k < 3; k ++ ) [ order[ i * 3 + k ], order[ j * 3 + k ] ] = [ order[ j * 3 + k ], order[ i * 3 + k ] ];

						}

						geometry.setIndex( new ( seed % 2 === 0 ? Uint16BufferAttribute : Uint32BufferAttribute )( order, 1 ) );

					}

					if ( seed % 2 === 0 ) geometry.setAttribute( 'uv', new Float32BufferAttribute( Array.from( { length: count * 6 }, random ), 2 ) );
					if ( seed % 4 === 0 ) geometry.computeVertexNormals();

					const sign = () => ( random() < 0.2 ? - 1 : 1 );
					const matrix = new Matrix4().compose(
						new Vector3( random() * 4 - 2, random() * 4 - 2, random() * 4 - 2 ),
						new Quaternion( random() - 0.5, random() - 0.5, random() - 0.5, random() - 0.5 ).normalize(),
						new Vector3( sign() * ( 0.2 + random() * 3 ), sign() * ( 0.2 + random() * 3 ), sign() * ( 0.2 + random() * 3 ) )
					);

					const subject = pair( geometry, [ FrontSide, BackSide, DoubleSide ][ seed % 3 ], matrix, { minTriangles: 1 } );

					hits += checkRandomRays( assert, subject, random, 40, 'seed ' + seed );

				}

				assert.ok( hits > 100, 'The rays hit the triangles (' + hits + ' intersections).' );

			} );

			QUnit.test( 'copy() and clone()', ( assert ) => {

				const random = lcg( 77 );
				const subject = pair( new TorusKnotGeometry( 1, 0.3, 60, 8 ) );

				const clone = subject.bvhMesh.clone();

				assert.ok( clone.isBVHMesh, 'The clone is a BVHMesh.' );
				assert.strictEqual( clone.geometry, subject.bvhMesh.geometry, 'The clone shares the geometry.' );
				assert.strictEqual( clone.bvh, subject.bvhMesh.bvh, 'The clone shares the hierarchy of the geometry.' );

				const raycaster = new Raycaster( new Vector3( 0.3, 0.2, 5 ), new Vector3( 0, 0, - 1 ) );

				const expected = [];
				const actual = [];

				subject.mesh.raycast( raycaster, expected );
				clone.matrixWorld.copy( subject.mesh.matrixWorld );
				clone.raycast( raycaster, actual );

				assert.strictEqual( difference( expected, actual, subject.mesh, clone ), null, 'The clone finds the intersections of the mesh.' );
				assert.ok( expected.length > 0, 'There are intersections (' + expected.length + ').' );

				checkRandomRays( assert, { mesh: subject.mesh, bvhMesh: clone }, random, 10, 'clone' );

			} );

		} );

	} );

} );
