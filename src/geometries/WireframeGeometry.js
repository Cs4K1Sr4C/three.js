import { BufferGeometry } from '../core/BufferGeometry.js';
import { Float32BufferAttribute } from '../core/BufferAttribute.js';
import { Vector3 } from '../math/Vector3.js';
import { EdgeTable } from './EdgeTable.js';

/**
 * Can be used as a helper object to visualize a geometry as a wireframe.
 *
 * ```js
 * const geometry = new THREE.SphereGeometry();
 *
 * const wireframe = new THREE.WireframeGeometry( geometry );
 *
 * const line = new THREE.LineSegments( wireframe );
 * line.material.depthWrite = false;
 * line.material.opacity = 0.25;
 * line.material.transparent = true;
 *
 * scene.add( line );
 * ```
 *
 * Note: It is not yet possible to serialize/deserialize instances of this class.
 *
 * @augments BufferGeometry
 */
class WireframeGeometry extends BufferGeometry {

	/**
	 * Constructs a new wireframe geometry.
	 *
	 * @param {?BufferGeometry} [geometry=null] - The geometry.
	 */
	constructor( geometry = null ) {

		super();

		this.type = 'WireframeGeometry';

		/**
		 * Holds the constructor parameters that have been
		 * used to generate the geometry. Any modification
		 * after instantiation does not change the geometry.
		 *
		 * @type {Object}
		 */
		this.parameters = {
			geometry: geometry
		};

		if ( geometry !== null ) {

			// buffer

			let vertices = new Float32Array( 6 * 256 );
			let vertexLength = 0;

			// helper variables

			const start = new Vector3();
			const end = new Vector3();

			const position = geometry.attributes.position;
			const positionCount = position !== undefined ? position.count : 0;

			// Vertices at the same position get the same number, and an edge is found by the numbers of its two
			// vertices. The number of each position of the geometry is kept once it is known.

			const numbers = new Int32Array( positionCount );
			const table = new EdgeTable( positionCount, ( geometry.index !== null ? geometry.index.count : positionCount ) / 2 );

			const numberOf = ( index ) => {

				let number = numbers[ index ];

				if ( ! number ) {

					start.fromBufferAttribute( position, index );

					number = table.vertex( start.x, start.y, start.z );

					if ( index < positionCount ) numbers[ index ] = number;

				}

				return number;

			};

			// an edge is unique if no edge between the same two positions ( in either direction ) was seen before

			const isUniqueEdge = ( index1, index2 ) => {

				const offset = table.edge( numberOf( index1 ), numberOf( index2 ) );

				if ( table.edges[ offset + 2 ] !== 0 ) return false;

				table.edges[ offset + 2 ] = 1;

				return true;

			};

			// adds the segment from start to end

			const addSegment = () => {

				if ( vertexLength + 6 > vertices.length ) {

					const grown = new Float32Array( vertices.length * 2 );
					grown.set( vertices );
					vertices = grown;

				}

				vertices[ vertexLength ] = start.x;
				vertices[ vertexLength + 1 ] = start.y;
				vertices[ vertexLength + 2 ] = start.z;
				vertices[ vertexLength + 3 ] = end.x;
				vertices[ vertexLength + 4 ] = end.y;
				vertices[ vertexLength + 5 ] = end.z;
				vertexLength += 6;

			};

			if ( geometry.index !== null ) {

				// indexed BufferGeometry

				const indices = geometry.index;
				let groups = geometry.groups;

				if ( groups.length === 0 ) {

					groups = [ { start: 0, count: indices.count, materialIndex: 0 } ];

				}

				// create a data structure that contains all edges without duplicates

				for ( let o = 0, ol = groups.length; o < ol; ++ o ) {

					const group = groups[ o ];

					const groupStart = group.start;
					const groupCount = group.count;

					for ( let i = groupStart, l = Math.min( indices.count, ( groupStart + groupCount ) ); i < l; i += 3 ) {

						for ( let j = 0; j < 3; j ++ ) {

							const index1 = indices.getX( i + j );
							const index2 = indices.getX( i + ( j + 1 ) % 3 );

							if ( isUniqueEdge( index1, index2 ) === true ) {

								start.fromBufferAttribute( position, index1 );
								end.fromBufferAttribute( position, index2 );

								addSegment();

							}

						}

					}

				}

			} else {

				// non-indexed BufferGeometry

				for ( let i = 0, l = ( position.count / 3 ); i < l; i ++ ) {

					for ( let j = 0; j < 3; j ++ ) {

						// three edges per triangle, an edge is represented as (index1, index2)
						// e.g. the first triangle has the following edges: (0,1),(1,2),(2,0)

						const index1 = 3 * i + j;
						const index2 = 3 * i + ( ( j + 1 ) % 3 );

						if ( isUniqueEdge( index1, index2 ) === true ) {

							start.fromBufferAttribute( position, index1 );
							end.fromBufferAttribute( position, index2 );

							addSegment();

						}

					}

				}

			}

			// build geometry

			this.setAttribute( 'position', new Float32BufferAttribute( vertices.subarray( 0, vertexLength ), 3 ) );

		}

	}

	copy( source ) {

		super.copy( source );

		this.parameters = Object.assign( {}, source.parameters );

		return this;

	}

}

export { WireframeGeometry };
