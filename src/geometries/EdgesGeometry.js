import { BufferGeometry } from '../core/BufferGeometry.js';
import { Float32BufferAttribute } from '../core/BufferAttribute.js';
import { DEG2RAD } from '../math/MathUtils.js';
import { Triangle } from '../math/Triangle.js';
import { Vector3 } from '../math/Vector3.js';
import { EdgeTable } from './EdgeTable.js';

const _v0 = /*@__PURE__*/ new Vector3();
const _v1 = /*@__PURE__*/ new Vector3();
const _normal = /*@__PURE__*/ new Vector3();
const _sibling = /*@__PURE__*/ new Vector3();
const _triangle = /*@__PURE__*/ new Triangle();

/**
 * Can be used as a helper object to view the edges of a geometry.
 *
 * ```js
 * const geometry = new THREE.BoxGeometry();
 * const edges = new THREE.EdgesGeometry( geometry );
 * const line = new THREE.LineSegments( edges );
 * scene.add( line );
 * ```
 *
 * Note: It is not yet possible to serialize/deserialize instances of this class.
 *
 * @augments BufferGeometry
 */
class EdgesGeometry extends BufferGeometry {

	/**
	 * Constructs a new edges geometry.
	 *
	 * @param {?BufferGeometry} [geometry=null] - The geometry.
	 * @param {number} [thresholdAngle=1] - An edge is only rendered if the angle (in degrees)
	 * between the face normals of the adjoining faces exceeds this value.
	 */
	constructor( geometry = null, thresholdAngle = 1 ) {

		super();

		this.type = 'EdgesGeometry';

		/**
		 * Holds the constructor parameters that have been
		 * used to generate the geometry. Any modification
		 * after instantiation does not change the geometry.
		 *
		 * @type {Object}
		 */
		this.parameters = {
			geometry: geometry,
			thresholdAngle: thresholdAngle
		};

		if ( geometry !== null ) {

			const precisionPoints = 4;
			const precision = Math.pow( 10, precisionPoints );
			const thresholdDot = Math.cos( DEG2RAD * thresholdAngle );

			const indexAttr = geometry.getIndex();
			const positionAttr = geometry.getAttribute( 'position' );
			const indexCount = indexAttr ? indexAttr.count : positionAttr.count;

			const indexArr = [ 0, 0, 0 ];
			const vertKeys = [ 'a', 'b', 'c' ];
			const ids = [ 0, 0, 0 ];

			// A corner of a triangle is numbered by its place in the index ( or in the positions ), and so is the edge that
			// starts at the corner. The normals are stored at the first corner of their triangle, and 'open' is 1 for an
			// edge that has not found its sibling ( the edge between the same vertices in the other direction ) yet.

			const cornerCount = Math.ceil( indexCount / 3 ) * 3;
			const normals = new Float64Array( cornerCount );
			const open = new Uint8Array( cornerCount );

			// Vertices that have the same rounded position get the same number, and an edge is found by the numbers of
			// its two vertices. The number of each position of the geometry is kept once it is known.

			const positionCount = positionAttr.count;
			const numbers = new Int32Array( positionCount );
			const table = new EdgeTable( Math.min( positionCount, cornerCount ), cornerCount / 2 );

			const numberOf = ( index, v ) => {

				let number = numbers[ index ];

				if ( ! number ) {

					number = table.vertex( Math.round( v.x * precision ), Math.round( v.y * precision ), Math.round( v.z * precision ) );

					if ( index < positionCount ) numbers[ index ] = number;

				}

				return number;

			};

			// the segments, two vertices of three values each
			let vertices = new Float32Array( 6 * 256 );
			let vertexLength = 0;

			const addSegment = ( v0, v1 ) => {

				if ( vertexLength + 6 > vertices.length ) {

					const grown = new Float32Array( vertices.length * 2 );
					grown.set( vertices );
					vertices = grown;

				}

				vertices[ vertexLength ] = v0.x;
				vertices[ vertexLength + 1 ] = v0.y;
				vertices[ vertexLength + 2 ] = v0.z;
				vertices[ vertexLength + 3 ] = v1.x;
				vertices[ vertexLength + 4 ] = v1.y;
				vertices[ vertexLength + 5 ] = v1.z;
				vertexLength += 6;

			};

			for ( let i = 0; i < indexCount; i += 3 ) {

				if ( indexAttr ) {

					indexArr[ 0 ] = indexAttr.getX( i );
					indexArr[ 1 ] = indexAttr.getX( i + 1 );
					indexArr[ 2 ] = indexAttr.getX( i + 2 );

				} else {

					indexArr[ 0 ] = i;
					indexArr[ 1 ] = i + 1;
					indexArr[ 2 ] = i + 2;

				}

				const { a, b, c } = _triangle;
				a.fromBufferAttribute( positionAttr, indexArr[ 0 ] );
				b.fromBufferAttribute( positionAttr, indexArr[ 1 ] );
				c.fromBufferAttribute( positionAttr, indexArr[ 2 ] );

				// number the vertices from their rounded positions
				ids[ 0 ] = numberOf( indexArr[ 0 ], a );
				ids[ 1 ] = numberOf( indexArr[ 1 ], b );
				ids[ 2 ] = numberOf( indexArr[ 2 ], c );

				// skip degenerate triangles
				if ( ids[ 0 ] === ids[ 1 ] || ids[ 1 ] === ids[ 2 ] || ids[ 2 ] === ids[ 0 ] ) {

					continue;

				}

				_triangle.getNormal( _normal );

				normals[ i ] = _normal.x;
				normals[ i + 1 ] = _normal.y;
				normals[ i + 2 ] = _normal.z;

				// iterate over every edge
				for ( let j = 0; j < 3; j ++ ) {

					// get the first and next vertex making up the edge
					const jNext = ( j + 1 ) % 3;
					const forward = ids[ j ] < ids[ jNext ];

					// the edge holds the corner of each direction, plus one ( 0 if there is none )
					const offset = table.edge( ids[ j ], ids[ jNext ] );
					const edges = table.edges;
					const siblingOffset = offset + ( forward ? 3 : 2 );
					const ownOffset = offset + ( forward ? 2 : 3 );

					const sibling = edges[ siblingOffset ] - 1;

					if ( sibling >= 0 && open[ sibling ] === 1 ) {

						// if we found a sibling edge add it into the vertex array if
						// it meets the angle threshold and forget the edge.
						const first = sibling - sibling % 3;

						_sibling.set( normals[ first ], normals[ first + 1 ], normals[ first + 2 ] );

						if ( _normal.dot( _sibling ) <= thresholdDot ) {

							addSegment( _triangle[ vertKeys[ j ] ], _triangle[ vertKeys[ jNext ] ] );

						}

						open[ sibling ] = 0;

					} else if ( edges[ ownOffset ] === 0 ) {

						// if we've already got an edge here then skip adding a new one
						edges[ ownOffset ] = i + j + 1;
						open[ i + j ] = 1;

					}

				}

			}

			// iterate over all remaining, unmatched edges ( in the order of their corners ) and add them to the vertex array
			for ( let corner = 0; corner < cornerCount; corner ++ ) {

				if ( open[ corner ] === 1 ) {

					const first = corner - corner % 3;
					const next = first + ( corner - first + 1 ) % 3;

					_v0.fromBufferAttribute( positionAttr, indexAttr ? indexAttr.getX( corner ) : corner );
					_v1.fromBufferAttribute( positionAttr, indexAttr ? indexAttr.getX( next ) : next );

					addSegment( _v0, _v1 );

				}

			}

			this.setAttribute( 'position', new Float32BufferAttribute( vertices.subarray( 0, vertexLength ), 3 ) );

		}

	}

	copy( source ) {

		super.copy( source );

		this.parameters = Object.assign( {}, source.parameters );

		return this;

	}

}

export { EdgesGeometry };
