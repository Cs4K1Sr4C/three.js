import { Line } from './Line.js';
import { Vector3 } from '../math/Vector3.js';
import { Float32BufferAttribute } from '../core/BufferAttribute.js';
import { warn } from '../utils.js';

const _start = /*@__PURE__*/ new Vector3();
const _end = /*@__PURE__*/ new Vector3();

/**
 * A series of lines drawn between pairs of vertices.
 *
 * @augments Line
 */
class LineSegments extends Line {

	/**
	 * Constructs a new line segments.
	 *
	 * @param {BufferGeometry} [geometry] - The line geometry.
	 * @param {Material|Array<Material>} [material] - The line material.
	 */
	constructor( geometry, material ) {

		super( geometry, material );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isLineSegments = true;

		this.type = 'LineSegments';

	}

	computeLineDistances() {

		const geometry = this.geometry;

		// we assume non-indexed geometry

		if ( geometry.index === null ) {

			const positionAttribute = geometry.attributes.position;
			const positionArray = ( positionAttribute.isBufferAttribute === true && positionAttribute.itemSize === 3 && positionAttribute.array instanceof Float32Array ) ? positionAttribute.array : null;
			const count = positionAttribute.count;
			const lineDistances = new Float32Array( Math.ceil( count / 2 ) * 2 );

			let distance = 0;

			if ( positionArray !== null ) {

				for ( let i = 0; i < count; i += 2 ) {

					_start.x = positionArray[ i * 3 ]; _start.y = positionArray[ i * 3 + 1 ]; _start.z = positionArray[ i * 3 + 2 ];
					_end.x = positionArray[ i * 3 + 3 ]; _end.y = positionArray[ i * 3 + 4 ]; _end.z = positionArray[ i * 3 + 5 ];

					lineDistances[ i ] = distance;
					distance += _start.distanceTo( _end );
					lineDistances[ i + 1 ] = distance;

				}

			} else {

				for ( let i = 0; i < count; i += 2 ) {

					_start.fromBufferAttribute( positionAttribute, i );
					_end.fromBufferAttribute( positionAttribute, i + 1 );

					lineDistances[ i ] = distance;
					distance += _start.distanceTo( _end );
					lineDistances[ i + 1 ] = distance;

				}

			}

			geometry.setAttribute( 'lineDistance', new Float32BufferAttribute( lineDistances, 1 ) );

		} else {

			warn( 'LineSegments.computeLineDistances(): Computation only possible with non-indexed BufferGeometry.' );

		}

		return this;

	}

}

export { LineSegments };
