import { BackSide, FrontSide, Mesh, Triangle, Vector2, Vector3 } from 'three';

const _vA = /*@__PURE__*/ new Vector3();
const _vB = /*@__PURE__*/ new Vector3();
const _vC = /*@__PURE__*/ new Vector3();

const _intersectionPoint = /*@__PURE__*/ new Vector3();
const _intersectionPointWorld = /*@__PURE__*/ new Vector3();

// A node of the tree takes eight 32-bit words: the bounds of the node (minX, minY, minZ, maxX, maxY, maxZ) and two
// words that are read as integers. A leaf stores the offset of its first triangle in the list of triangles and the
// number of its triangles (at least one), an inner node stores the index of its right child and zero, its left child
// is the node that follows it.

const NODE_WORDS = 8;

const BINS = 16;

// The cost of testing a triangle against the cost of visiting a node, used to decide between a leaf and a split. A
// larger cost makes the tree bigger without making the raycast faster, a cost of one is the smallest tree with the
// same speed.

const TRIANGLE_COST = 1;

// A node with more triangles than this is always split.

const MAX_LEAF_SIZE = 4;

// The bounds of the nodes are enlarged by this part of the extent of the mesh, so that the rounding of the ray/triangle
// test (which is done with 64-bit floats on a ray that has been transformed to the local space of the mesh) can never
// reject a triangle that the test of the box has accepted.

const BOUNDS_PADDING = 3e-7;

// A triangle that is nearly a line is tested by every ray, like the ones with non finite coordinates. The hit that the
// ray/triangle test reports for those depends on the rounding of the test, not on where the triangle is.

const SLIVER_SINE_SQUARED = 1e-12;

/**
 * The bounding volume hierarchy of the triangles of a geometry.
 *
 * @private
 */
class TriangleBVH {

	constructor() {

		// what the tree was built from, to find out whether it is still current

		this.geometry = null;
		this.positionAttribute = null;
		this.positionArray = null;
		this.positionVersion = 0;
		this.indexAttribute = null;
		this.indexArray = null;
		this.indexVersion = 0;
		this.elementCount = 0;

		// the tree

		this.f32 = null;
		this.u32 = null;
		this.nodeCount = 0;
		this.triangles = null; // the triangle numbers, ordered by leaf
		this.always = null; // the triangle numbers that every ray tests
		this.maxDepth = 0;

	}

	get byteLength() {

		return this.f32.byteLength + this.triangles.byteLength + this.always.byteLength;

	}

}

/**
 * Returns the array of positions that a mesh is raycast with, or `null` if the vertices are not read from a plain
 * `Float32Array` or are changed by the mesh (morph targets, a changed `getVertexPosition()` or `getVertexAttribute()`).
 */
function getPositionArray( object, geometry ) {

	const position = geometry.attributes.position;

	if ( position === undefined || position.isBufferAttribute !== true || position.itemSize !== 3 || ! ( position.array instanceof Float32Array ) ) return null;

	if ( geometry.morphAttributes.position && object.morphTargetInfluences ) return null;

	if ( object.getVertexPosition !== Mesh.prototype.getVertexPosition || object.getVertexAttribute !== Mesh.prototype.getVertexAttribute ) return null;

	return position.array;

}

function getIndexArray( index ) {

	if ( index === null ) return null;

	if ( index.isBufferAttribute !== true || index.itemSize !== 1 || index.normalized === true ) return null;

	const array = index.array;

	return ( array instanceof Uint16Array || array instanceof Uint32Array ) ? array : null;

}

/**
 * Builds the tree of a geometry. Returns `null` if the geometry cannot be searched with it.
 *
 * @private
 */
function buildBVH( object ) {

	const geometry = object.geometry;
	const positionArray = getPositionArray( object, geometry );

	if ( positionArray === null ) return null;

	const index = geometry.index;
	const indexArray = getIndexArray( index );

	if ( index !== null && indexArray === null ) return null;

	const elementCount = index !== null ? index.count : geometry.attributes.position.count;
	const triangleCount = Math.ceil( elementCount / 3 );

	if ( triangleCount === 0 ) return null;

	// the bounds and the centers of the triangles, the triangles that are not part of the tree are put aside: the ones
	// with two equal vertices, which no ray can hit, and the ones that every ray has to test

	const bounds = new Float32Array( triangleCount * 6 );
	const centers = new Float32Array( triangleCount * 3 );
	const triangles = new Uint32Array( triangleCount );
	const always = [];

	let count = 0;

	let minX = Infinity, minY = Infinity, minZ = Infinity;
	let maxX = - Infinity, maxY = - Infinity, maxZ = - Infinity;

	for ( let t = 0; t < triangleCount; t ++ ) {

		let a, b, c;

		if ( indexArray !== null ) {

			a = indexArray[ t * 3 ] * 3; b = indexArray[ t * 3 + 1 ] * 3; c = indexArray[ t * 3 + 2 ] * 3;

		} else {

			a = t * 9; b = a + 3; c = a + 6;

		}

		const ax = positionArray[ a ], ay = positionArray[ a + 1 ], az = positionArray[ a + 2 ];
		const bx = positionArray[ b ], by = positionArray[ b + 1 ], bz = positionArray[ b + 2 ];
		const cx = positionArray[ c ], cy = positionArray[ c + 1 ], cz = positionArray[ c + 2 ];

		// a missing coordinate is undefined, which is not a number either

		const sum = ax + ay + az + bx + by + bz + cx + cy + cz;

		if ( sum - sum !== 0 ) {

			always.push( t );
			continue;

		}

		// two vertices that are equal give a zero area, whichever way the ray comes: the test of the triangle reports no
		// hit (the edge functions of the two edges that share the vertex are the same value with different signs)

		if ( ( ax === bx && ay === by && az === bz ) || ( bx === cx && by === cy && bz === cz ) || ( ax === cx && ay === cy && az === cz ) ) continue;

		const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
		const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;

		const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;

		if ( nx * nx + ny * ny + nz * nz <= SLIVER_SINE_SQUARED * ( e1x * e1x + e1y * e1y + e1z * e1z ) * ( e2x * e2x + e2y * e2y + e2z * e2z ) ) {

			always.push( t );
			continue;

		}

		const i = t * 6;

		const tMinX = Math.min( ax, bx, cx ), tMinY = Math.min( ay, by, cy ), tMinZ = Math.min( az, bz, cz );
		const tMaxX = Math.max( ax, bx, cx ), tMaxY = Math.max( ay, by, cy ), tMaxZ = Math.max( az, bz, cz );

		bounds[ i ] = tMinX; bounds[ i + 1 ] = tMinY; bounds[ i + 2 ] = tMinZ;
		bounds[ i + 3 ] = tMaxX; bounds[ i + 4 ] = tMaxY; bounds[ i + 5 ] = tMaxZ;

		centers[ t * 3 ] = ( tMinX + tMaxX ) * 0.5;
		centers[ t * 3 + 1 ] = ( tMinY + tMaxY ) * 0.5;
		centers[ t * 3 + 2 ] = ( tMinZ + tMaxZ ) * 0.5;

		if ( tMinX < minX ) minX = tMinX;
		if ( tMinY < minY ) minY = tMinY;
		if ( tMinZ < minZ ) minZ = tMinZ;
		if ( tMaxX > maxX ) maxX = tMaxX;
		if ( tMaxY > maxY ) maxY = tMaxY;
		if ( tMaxZ > maxZ ) maxZ = tMaxZ;

		triangles[ count ++ ] = t;

	}

	// a mesh with many triangles that every ray tests is not faster with a tree

	if ( always.length > Math.max( 16, triangleCount * 0.002 ) ) return null;

	const bvh = new TriangleBVH();

	bvh.geometry = geometry;
	bvh.positionAttribute = geometry.attributes.position;
	bvh.positionArray = positionArray;
	bvh.positionVersion = bvh.positionAttribute.version;
	bvh.indexAttribute = index;
	bvh.indexArray = indexArray;
	bvh.indexVersion = index !== null ? index.version : 0;
	bvh.elementCount = elementCount;
	bvh.always = new Int32Array( always );

	if ( count === 0 ) {

		bvh.f32 = new Float32Array( 0 );
		bvh.u32 = new Uint32Array( 0 );
		bvh.triangles = new Uint32Array( 0 );

		return bvh;

	}

	const padding = BOUNDS_PADDING * Math.max( maxX - minX, maxY - minY, maxZ - minZ, Math.abs( minX ), Math.abs( minY ), Math.abs( minZ ), Math.abs( maxX ), Math.abs( maxY ), Math.abs( maxZ ) );

	// the tree is built from the top, with a stack of the ranges of triangles that are left to do

	// every node is a leaf with a triangle or has two children with at least one, so there are fewer nodes than twice
	// the number of triangles

	const buffer = new ArrayBuffer( ( 2 * count - 1 ) * NODE_WORDS * 4 );
	const f32 = new Float32Array( buffer );
	const u32 = new Uint32Array( buffer );

	let nodeCount = 0;
	let maxDepth = 0;

	const jobs = []; // start, count, depth, parent (the node that gets this range as its right child, or - 1)

	jobs.push( 0, count, 0, - 1 );

	const binCount = new Uint32Array( BINS );
	const binBounds = new Float32Array( BINS * 6 );
	const rightArea = new Float64Array( BINS );
	const rightCount = new Uint32Array( BINS );

	while ( jobs.length > 0 ) {

		const parent = jobs.pop();
		const depth = jobs.pop();
		const length = jobs.pop();
		const start = jobs.pop();

		const end = start + length;

		if ( depth > maxDepth ) maxDepth = depth;

		const node = nodeCount ++;
		const o = node * NODE_WORDS;

		if ( parent >= 0 ) u32[ parent * NODE_WORDS + 6 ] = node;

		// the bounds of the triangles and of their centers

		let bMinX = Infinity, bMinY = Infinity, bMinZ = Infinity;
		let bMaxX = - Infinity, bMaxY = - Infinity, bMaxZ = - Infinity;
		let cMinX = Infinity, cMinY = Infinity, cMinZ = Infinity;
		let cMaxX = - Infinity, cMaxY = - Infinity, cMaxZ = - Infinity;

		for ( let k = start; k < end; k ++ ) {

			const t = triangles[ k ];
			const i = t * 6;
			const j = t * 3;

			if ( bounds[ i ] < bMinX ) bMinX = bounds[ i ];
			if ( bounds[ i + 1 ] < bMinY ) bMinY = bounds[ i + 1 ];
			if ( bounds[ i + 2 ] < bMinZ ) bMinZ = bounds[ i + 2 ];
			if ( bounds[ i + 3 ] > bMaxX ) bMaxX = bounds[ i + 3 ];
			if ( bounds[ i + 4 ] > bMaxY ) bMaxY = bounds[ i + 4 ];
			if ( bounds[ i + 5 ] > bMaxZ ) bMaxZ = bounds[ i + 5 ];

			if ( centers[ j ] < cMinX ) cMinX = centers[ j ];
			if ( centers[ j + 1 ] < cMinY ) cMinY = centers[ j + 1 ];
			if ( centers[ j + 2 ] < cMinZ ) cMinZ = centers[ j + 2 ];
			if ( centers[ j ] > cMaxX ) cMaxX = centers[ j ];
			if ( centers[ j + 1 ] > cMaxY ) cMaxY = centers[ j + 1 ];
			if ( centers[ j + 2 ] > cMaxZ ) cMaxZ = centers[ j + 2 ];

		}

		f32[ o ] = bMinX - padding; f32[ o + 1 ] = bMinY - padding; f32[ o + 2 ] = bMinZ - padding;
		f32[ o + 3 ] = bMaxX + padding; f32[ o + 4 ] = bMaxY + padding; f32[ o + 5 ] = bMaxZ + padding;

		u32[ o + 6 ] = start;
		u32[ o + 7 ] = length;

		if ( length === 1 ) continue;

		// the axis with the widest extent of the centers

		const extentX = cMaxX - cMinX, extentY = cMaxY - cMinY, extentZ = cMaxZ - cMinZ;

		let axis = 0, extent = extentX, centerMin = cMinX;

		if ( extentY > extent ) {

			axis = 1; extent = extentY; centerMin = cMinY;

		}

		if ( extentZ > extent ) {

			axis = 2; extent = extentZ; centerMin = cMinZ;

		}

		let mid = - 1;

		if ( extent > 0 ) {

			// binned surface area heuristic

			binCount.fill( 0 );
			binBounds.fill( 0 );

			const scale = BINS * ( 1 - 1e-6 ) / extent;

			for ( let k = start; k < end; k ++ ) {

				const t = triangles[ k ];
				const i = t * 6;

				let bin = ( ( centers[ t * 3 + axis ] - centerMin ) * scale ) | 0;

				if ( bin > BINS - 1 ) bin = BINS - 1;

				const q = bin * 6;

				if ( binCount[ bin ] === 0 ) {

					binBounds[ q ] = bounds[ i ]; binBounds[ q + 1 ] = bounds[ i + 1 ]; binBounds[ q + 2 ] = bounds[ i + 2 ];
					binBounds[ q + 3 ] = bounds[ i + 3 ]; binBounds[ q + 4 ] = bounds[ i + 4 ]; binBounds[ q + 5 ] = bounds[ i + 5 ];

				} else {

					if ( bounds[ i ] < binBounds[ q ] ) binBounds[ q ] = bounds[ i ];
					if ( bounds[ i + 1 ] < binBounds[ q + 1 ] ) binBounds[ q + 1 ] = bounds[ i + 1 ];
					if ( bounds[ i + 2 ] < binBounds[ q + 2 ] ) binBounds[ q + 2 ] = bounds[ i + 2 ];
					if ( bounds[ i + 3 ] > binBounds[ q + 3 ] ) binBounds[ q + 3 ] = bounds[ i + 3 ];
					if ( bounds[ i + 4 ] > binBounds[ q + 4 ] ) binBounds[ q + 4 ] = bounds[ i + 4 ];
					if ( bounds[ i + 5 ] > binBounds[ q + 5 ] ) binBounds[ q + 5 ] = bounds[ i + 5 ];

				}

				binCount[ bin ] ++;

			}

			// the areas of the right sides, from the last bin to the first

			let rMinX = Infinity, rMinY = Infinity, rMinZ = Infinity;
			let rMaxX = - Infinity, rMaxY = - Infinity, rMaxZ = - Infinity;
			let rCount = 0;

			for ( let b = BINS - 1; b > 0; b -- ) {

				if ( binCount[ b ] > 0 ) {

					const q = b * 6;

					if ( binBounds[ q ] < rMinX ) rMinX = binBounds[ q ];
					if ( binBounds[ q + 1 ] < rMinY ) rMinY = binBounds[ q + 1 ];
					if ( binBounds[ q + 2 ] < rMinZ ) rMinZ = binBounds[ q + 2 ];
					if ( binBounds[ q + 3 ] > rMaxX ) rMaxX = binBounds[ q + 3 ];
					if ( binBounds[ q + 4 ] > rMaxY ) rMaxY = binBounds[ q + 4 ];
					if ( binBounds[ q + 5 ] > rMaxZ ) rMaxZ = binBounds[ q + 5 ];

					rCount += binCount[ b ];

				}

				rightCount[ b ] = rCount;

				const dx = rMaxX - rMinX, dy = rMaxY - rMinY, dz = rMaxZ - rMinZ;

				rightArea[ b ] = rCount > 0 ? dx * dy + dy * dz + dz * dx : 0;

			}

			// the plane between the bin b - 1 and the bin b with the lowest cost

			let lMinX = Infinity, lMinY = Infinity, lMinZ = Infinity;
			let lMaxX = - Infinity, lMaxY = - Infinity, lMaxZ = - Infinity;
			let lCount = 0;

			let bestCost = Infinity, bestBin = - 1;

			for ( let b = 1; b < BINS; b ++ ) {

				if ( binCount[ b - 1 ] > 0 ) {

					const q = ( b - 1 ) * 6;

					if ( binBounds[ q ] < lMinX ) lMinX = binBounds[ q ];
					if ( binBounds[ q + 1 ] < lMinY ) lMinY = binBounds[ q + 1 ];
					if ( binBounds[ q + 2 ] < lMinZ ) lMinZ = binBounds[ q + 2 ];
					if ( binBounds[ q + 3 ] > lMaxX ) lMaxX = binBounds[ q + 3 ];
					if ( binBounds[ q + 4 ] > lMaxY ) lMaxY = binBounds[ q + 4 ];
					if ( binBounds[ q + 5 ] > lMaxZ ) lMaxZ = binBounds[ q + 5 ];

					lCount += binCount[ b - 1 ];

				}

				if ( lCount === 0 || rightCount[ b ] === 0 ) continue;

				const dx = lMaxX - lMinX, dy = lMaxY - lMinY, dz = lMaxZ - lMinZ;

				const cost = ( dx * dy + dy * dz + dz * dx ) * lCount + rightArea[ b ] * rightCount[ b ];

				if ( cost < bestCost ) {

					bestCost = cost;
					bestBin = b;

				}

			}

			if ( bestBin > 0 ) {

				const dx = bMaxX - bMinX, dy = bMaxY - bMinY, dz = bMaxZ - bMinZ;

				const area = dx * dy + dy * dz + dz * dx;

				// a leaf, if the tree does not get cheaper with the split

				if ( length <= MAX_LEAF_SIZE && ( area <= 0 || 1 + TRIANGLE_COST * bestCost / area >= TRIANGLE_COST * length ) ) continue;

				// partition the triangles of the range around the plane

				let left = start, right = end - 1;

				while ( left <= right ) {

					const t = triangles[ left ];

					let bin = ( ( centers[ t * 3 + axis ] - centerMin ) * scale ) | 0;

					if ( bin > BINS - 1 ) bin = BINS - 1;

					if ( bin < bestBin ) {

						left ++;

					} else {

						triangles[ left ] = triangles[ right ];
						triangles[ right ] = t;
						right --;

					}

				}

				mid = left;

			}

		} else if ( length <= MAX_LEAF_SIZE ) {

			// the centers are the same, the triangles are not told apart by position

			continue;

		}

		if ( mid <= start || mid >= end ) {

			// the range is cut in the middle, which is the only way to make progress with the same centers

			mid = start + ( length >> 1 );

		}

		u32[ o + 7 ] = 0;

		jobs.push( mid, end - mid, depth + 1, node );
		jobs.push( start, mid - start, depth + 1, - 1 );

	}

	bvh.f32 = f32.slice( 0, nodeCount * NODE_WORDS );
	bvh.u32 = new Uint32Array( bvh.f32.buffer );
	bvh.nodeCount = nodeCount;
	bvh.triangles = triangles.slice( 0, count );
	bvh.maxDepth = maxDepth;

	return bvh;

}

/**
 * Collects the triangles whose boxes are crossed by a ray, in ascending order. Returns their number, the numbers are
 * in `scratch.candidates`.
 *
 * @private
 */
function collectCandidates( bvh, scratch, ox, oy, oz, dx, dy, dz, tMax, padding ) {

	const f32 = bvh.f32;
	const u32 = bvh.u32;
	const triangles = bvh.triangles;
	const always = bvh.always;
	const stack = scratch.stack;

	let candidates = scratch.candidates;
	let count = 0;

	// 1 / 0 is infinite and gives no NaN, unless the origin is on the plane of the box, which is a hit

	const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;

	const loX = ox + padding, loY = oy + padding, loZ = oz + padding;
	const hiX = ox - padding, hiY = oy - padding, hiZ = oz - padding;

	let sp = 0;
	let node = 0;

	if ( bvh.nodeCount > 0 ) {

		while ( true ) {

			const o = node * NODE_WORDS;

			let t1 = ( f32[ o ] - loX ) * ix;
			let t2 = ( f32[ o + 3 ] - hiX ) * ix;
			let tNear = - Infinity, tFar = tMax, tmp;

			if ( t1 > t2 ) {

				tmp = t1; t1 = t2; t2 = tmp;

			}

			if ( t1 > tNear ) tNear = t1;
			if ( t2 < tFar ) tFar = t2;

			t1 = ( f32[ o + 1 ] - loY ) * iy;
			t2 = ( f32[ o + 4 ] - hiY ) * iy;

			if ( t1 > t2 ) {

				tmp = t1; t1 = t2; t2 = tmp;

			}

			if ( t1 > tNear ) tNear = t1;
			if ( t2 < tFar ) tFar = t2;

			t1 = ( f32[ o + 2 ] - loZ ) * iz;
			t2 = ( f32[ o + 5 ] - hiZ ) * iz;

			if ( t1 > t2 ) {

				tmp = t1; t1 = t2; t2 = tmp;

			}

			if ( t1 > tNear ) tNear = t1;
			if ( t2 < tFar ) tFar = t2;

			if ( tNear <= tFar && tFar >= 0 ) {

				const length = u32[ o + 7 ];

				if ( length === 0 ) {

					stack[ sp ++ ] = u32[ o + 6 ];
					node ++;

					continue;

				}

				if ( count + length > candidates.length ) {

					const grown = new Int32Array( Math.max( candidates.length * 2, count + length ) );

					grown.set( candidates );
					candidates = scratch.candidates = grown;

				}

				const start = u32[ o + 6 ];

				for ( let k = 0; k < length; k ++ ) candidates[ count ++ ] = triangles[ start + k ];

			}

			if ( sp === 0 ) break;

			node = stack[ -- sp ];

		}

	}

	if ( always.length > 0 ) {

		if ( count + always.length > candidates.length ) {

			const grown = new Int32Array( Math.max( candidates.length * 2, count + always.length ) );

			grown.set( candidates );
			candidates = scratch.candidates = grown;

		}

		for ( let k = 0; k < always.length; k ++ ) candidates[ count ++ ] = always[ k ];

	}

	// the intersections are in the order of the triangles, as the ones of a mesh

	if ( count < 32 ) {

		for ( let i = 1; i < count; i ++ ) {

			const value = candidates[ i ];

			let j = i - 1;

			while ( j >= 0 && candidates[ j ] > value ) {

				candidates[ j + 1 ] = candidates[ j ];
				j --;

			}

			candidates[ j + 1 ] = value;

		}

	} else {

		candidates.subarray( 0, count ).sort();

	}

	return count;

}

function checkIntersection( object, material, raycaster, ray, pA, pB, pC, point ) {

	let intersect;

	if ( material.side === BackSide ) {

		intersect = ray.intersectTriangle( pC, pB, pA, true, point );

	} else {

		intersect = ray.intersectTriangle( pA, pB, pC, ( material.side === FrontSide ), point );

	}

	if ( intersect === null ) return null;

	_intersectionPointWorld.copy( point );
	_intersectionPointWorld.applyMatrix4( object.matrixWorld );

	const distance = raycaster.ray.origin.distanceTo( _intersectionPointWorld );

	if ( distance < raycaster.near || distance > raycaster.far ) return null;

	return {
		distance: distance,
		point: _intersectionPointWorld.clone(),
		object: object
	};

}

function checkGeometryIntersection( object, material, raycaster, ray, uv, uv1, normal, a, b, c, positionArray ) {

	_vA.x = positionArray[ a * 3 ]; _vA.y = positionArray[ a * 3 + 1 ]; _vA.z = positionArray[ a * 3 + 2 ];
	_vB.x = positionArray[ b * 3 ]; _vB.y = positionArray[ b * 3 + 1 ]; _vB.z = positionArray[ b * 3 + 2 ];
	_vC.x = positionArray[ c * 3 ]; _vC.y = positionArray[ c * 3 + 1 ]; _vC.z = positionArray[ c * 3 + 2 ];

	const intersection = checkIntersection( object, material, raycaster, ray, _vA, _vB, _vC, _intersectionPoint );

	if ( intersection ) {

		const barycoord = new Vector3();
		Triangle.getBarycoord( _intersectionPoint, _vA, _vB, _vC, barycoord );

		if ( uv ) {

			intersection.uv = Triangle.getInterpolatedAttribute( uv, a, b, c, barycoord, new Vector2() );

		}

		if ( uv1 ) {

			intersection.uv1 = Triangle.getInterpolatedAttribute( uv1, a, b, c, barycoord, new Vector2() );

		}

		if ( normal ) {

			intersection.normal = Triangle.getInterpolatedAttribute( normal, a, b, c, barycoord, new Vector3() );

			if ( intersection.normal.dot( ray.direction ) > 0 ) {

				intersection.normal.multiplyScalar( - 1 );

			}

		}

		const face = {
			a: a,
			b: b,
			c: c,
			normal: new Vector3(),
			materialIndex: 0
		};

		Triangle.getNormal( _vA, _vB, _vC, face.normal );

		intersection.face = face;
		intersection.barycoord = barycoord;

	}

	return intersection;

}

/**
 * A mesh that finds the triangles that a ray hits with a bounding volume hierarchy, instead of testing all of them.
 *
 * The hierarchy is built by {@link BVHMesh#buildBVH} and is not part of the mesh until then, a mesh without it is
 * raycast as a {@link Mesh}. The intersections are the same ones that {@link Mesh#raycast} finds, with the same
 * values in the same order: only the triangles that cannot be hit are not tested. The time to find them depends on
 * the triangles near the ray instead of the number of triangles of the mesh.
 *
 * The hierarchy is made for the geometry as it is when it is built. A mesh falls back to the raycast of the
 * {@link Mesh} as long as
 *
 * - the geometry, its positions or its indices have been replaced or marked with `needsUpdate` after the hierarchy was
 *   built (build it again, see {@link BVHMesh#buildBVH}),
 * - the positions are not three-component `Float32Array`s, or the indices are not a `Uint16Array` or a `Uint32Array`,
 * - the mesh has a list of materials, a draw range, morph targets that are in use, or a changed `getVertexPosition()` or `getVertexAttribute()`,
 * - or the ray is not a ray of a unit direction in the local space of the mesh (a world matrix that cannot be
 *   inverted).
 *
 * Changes of the vertices that do not mark the attribute are not noticed, they give the intersections of the mesh at
 * the time the hierarchy was built.
 *
 * The hierarchy takes 30 to 55 bytes for every triangle. Building it takes as long as 15 to 60 raycasts of the mesh
 * without it, and as long as 50 to 2000 for the first mesh of a page, because the code that builds it has to be
 * compiled first. A mesh with fewer triangles than `minTriangles` does not get a hierarchy, see
 * {@link BVHMesh#buildBVH}.
 *
 * ```js
 * const mesh = new BVHMesh( geometry, material );
 * mesh.buildBVH();
 *
 * raycaster.intersectObject( mesh );
 * ```
 *
 * The {@link ObjectLoader} loads the mesh as a {@link Mesh} (without the hierarchy), as the mesh is saved with the
 * type `Mesh`.
 *
 * @augments Mesh
 */
class BVHMesh extends Mesh {

	/**
	 * Constructs a new mesh with a hierarchy.
	 *
	 * @param {BufferGeometry} [geometry] - The mesh geometry.
	 * @param {Material|Array<Material>} [material] - The mesh material.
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
		this.isBVHMesh = true;

		/**
		 * The hierarchy, `null` until {@link BVHMesh#buildBVH} has built it.
		 *
		 * @type {?Object}
		 * @default null
		 */
		this.bvh = null;

		// the memory that a raycast needs, made when it is needed

		this._bvhScratch = null;

	}

	/**
	 * Builds the hierarchy of the triangles of the geometry, in place of the one that the mesh has. A hierarchy that
	 * cannot be used is not built: `bvh` is `null` afterwards. That is the case for a geometry that the hierarchy is not
	 * made for (see the list in the description of the class) and for one with fewer triangles than `minTriangles`, which
	 * are tested faster one by one.
	 *
	 * @param {Object} [options] - The options of the hierarchy.
	 * @param {number} [options.minTriangles=100] - The smallest number of triangles of a geometry that gets a hierarchy.
	 * @return {BVHMesh} A reference to this mesh.
	 */
	buildBVH( options = {} ) {

		const minTriangles = options.minTriangles !== undefined ? options.minTriangles : 100;

		this.bvh = null;

		if ( Array.isArray( this.material ) ) return this;

		const drawRange = this.geometry.drawRange;

		if ( drawRange.start !== 0 || drawRange.count !== Infinity ) return this;

		const geometry = this.geometry;
		const count = geometry.index !== null ? geometry.index.count : ( geometry.attributes.position !== undefined ? geometry.attributes.position.count : 0 );

		if ( count / 3 < minTriangles ) return this;

		this.bvh = buildBVH( this );

		return this;

	}

	/**
	 * Releases the hierarchy. The mesh is raycast as a {@link Mesh} afterwards.
	 *
	 * @return {BVHMesh} A reference to this mesh.
	 */
	disposeBVH() {

		this.bvh = null;

		return this;

	}

	copy( source, recursive ) {

		super.copy( source, recursive );

		// the hierarchy belongs to the geometry, which the copy shares with the source

		this.bvh = source.bvh;

		return this;

	}

	_computeIntersections( raycaster, intersects, rayLocalSpace ) {

		const bvh = this.bvh;

		if ( bvh === null || this._isBVHCurrent( bvh ) === false ) {

			super._computeIntersections( raycaster, intersects, rayLocalSpace );

			return;

		}

		const origin = rayLocalSpace.origin;
		const direction = rayLocalSpace.direction;

		const ox = origin.x, oy = origin.y, oz = origin.z;
		const dx = direction.x, dy = direction.y, dz = direction.z;

		// a ray of a unit direction, anything else is left to the mesh

		const lengthSq = dx * dx + dy * dy + dz * dz;

		if ( ! ( lengthSq > 0.999999 && lengthSq < 1.000001 ) || ! Number.isFinite( ox + oy + oz ) ) {

			super._computeIntersections( raycaster, intersects, rayLocalSpace );

			return;

		}

		const e = this.matrixWorld.elements;

		// the distance of an intersection is the length of the world space vector that a local one of the ray gets
		// transformed to, so the far plane is a distance along the local ray as well, if the matrix is affine

		let tMax = Infinity;

		const far = raycaster.far;

		if ( far < Infinity && e[ 3 ] === 0 && e[ 7 ] === 0 && e[ 11 ] === 0 && e[ 15 ] === 1 ) {

			const x = e[ 0 ] * dx + e[ 4 ] * dy + e[ 8 ] * dz;
			const y = e[ 1 ] * dx + e[ 5 ] * dy + e[ 9 ] * dz;
			const z = e[ 2 ] * dx + e[ 6 ] * dy + e[ 10 ] * dz;

			const scale = Math.sqrt( x * x + y * y + z * z );

			const worldOrigin = raycaster.ray.origin;

			if ( scale > 0 && Number.isFinite( scale ) ) {

				const reach = Math.abs( worldOrigin.x ) + Math.abs( worldOrigin.y ) + Math.abs( worldOrigin.z ) + Math.abs( far );

				tMax = ( far * ( 1 + 1e-6 ) + reach * 1e-9 ) / scale;

			}

		}

		const geometry = this.geometry;
		const material = this.material;

		const positionArray = bvh.positionArray;
		const indexArray = bvh.indexArray;
		const uv = geometry.attributes.uv;
		const uv1 = geometry.attributes.uv1;
		const normal = geometry.attributes.normal;

		const padding = ( Math.abs( ox ) + Math.abs( oy ) + Math.abs( oz ) ) * 1e-12;

		let scratch = this._bvhScratch;

		if ( scratch === null || scratch.stack.length < bvh.maxDepth + 8 ) {

			scratch = this._bvhScratch = { stack: new Int32Array( bvh.maxDepth + 8 ), candidates: new Int32Array( 64 ) };

		}

		const count = collectCandidates( bvh, scratch, ox, oy, oz, dx, dy, dz, tMax, padding );
		const candidates = scratch.candidates;

		for ( let i = 0; i < count; i ++ ) {

			const t = candidates[ i ];

			let a, b, c;

			if ( indexArray !== null ) {

				a = indexArray[ t * 3 ]; b = indexArray[ t * 3 + 1 ]; c = indexArray[ t * 3 + 2 ];

			} else {

				a = t * 3; b = a + 1; c = a + 2;

			}

			const intersection = checkGeometryIntersection( this, material, raycaster, rayLocalSpace, uv, uv1, normal, a, b, c, positionArray );

			if ( intersection ) {

				intersection.faceIndex = t;
				intersects.push( intersection );

			}

		}

	}

	_isBVHCurrent( bvh ) {

		const geometry = this.geometry;

		if ( geometry !== bvh.geometry || Array.isArray( this.material ) ) return false;

		const position = geometry.attributes.position;
		const index = geometry.index;

		if ( position !== bvh.positionAttribute || position.array !== bvh.positionArray || position.version !== bvh.positionVersion ) return false;

		if ( index !== bvh.indexAttribute ) return false;

		if ( index !== null && ( index.array !== bvh.indexArray || index.version !== bvh.indexVersion ) ) return false;

		const drawRange = geometry.drawRange;

		if ( drawRange.start !== 0 || drawRange.count !== Infinity ) return false;

		// what the faces are read from can change without a new attribute

		return getPositionArray( this, geometry ) === bvh.positionArray;

	}

}

export { BVHMesh };
