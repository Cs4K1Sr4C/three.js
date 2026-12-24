// Numbers the positions of a mesh, and finds its edges by the two numbers of their ends. EdgesGeometry and
// WireframeGeometry use it to tell whether two vertices or two edges are the same without making a string for each
// of them. The tables are typed arrays with open addressing, so a lookup costs a few memory accesses and makes no
// objects. This class is not part of the public API.

const _buffer = /*@__PURE__*/ new ArrayBuffer( 8 );
const _float = /*@__PURE__*/ new Float64Array( _buffer );
const _words = /*@__PURE__*/ new Uint32Array( _buffer );

// the hash of a position: the bits of its three values, mixed one after the other ( rounded positions have many
// zero bits at the bottom of the first word, and mixing them all at once would leave many slots unused )

function hashPosition( x, y, z ) {

	_float[ 0 ] = x;
	let hash = Math.imul( 0x9e3779b9 ^ _words[ 0 ], 0x85ebca6b );
	hash = Math.imul( hash ^ _words[ 1 ], 0xc2b2ae35 );
	hash ^= hash >>> 15;

	_float[ 0 ] = y;
	hash = Math.imul( hash ^ _words[ 0 ], 0x85ebca6b );
	hash = Math.imul( hash ^ _words[ 1 ], 0xc2b2ae35 );
	hash ^= hash >>> 15;

	_float[ 0 ] = z;
	hash = Math.imul( hash ^ _words[ 0 ], 0x85ebca6b );
	hash = Math.imul( hash ^ _words[ 1 ], 0xc2b2ae35 );

	return hash ^ ( hash >>> 15 );

}

// the hash of an edge: the numbers of its two ends ( the numbers are small and follow each other, so they are mixed too )

function hashEdge( lo, hi ) {

	let hash = ( Math.imul( lo, 0x9e3779b1 ) + hi ) | 0;

	hash ^= hash >>> 16;
	hash = Math.imul( hash, 0x85ebca6b );

	return hash ^ ( hash >>> 13 );

}

class EdgeTable {

	// vertexCount and edgeCount are the sizes that are expected: the tables grow if there are more

	constructor( vertexCount = 0, edgeCount = 0 ) {

		let vertexMask = 3;
		let edgeMask = 3;

		while ( vertexMask < 2 * vertexCount + 2 ) vertexMask = vertexMask * 2 + 1;
		while ( edgeMask < edgeCount ) edgeMask = edgeMask * 2 + 1;

		// the vertices: the slots hold the numbers, and the values of the number n are keys[ 3 * n ] to keys[ 3 * n + 2 ]
		this.vertices = 0;
		this.vertexMask = vertexMask;
		this.vertexSlots = new Int32Array( vertexMask + 1 );
		this.vertexKeys = new Float64Array( 3 * ( ( vertexMask + 1 ) / 2 + 1 ) );

		// the edges: four values per slot, the numbers of the two ends ( the smaller first, 0 if the slot is free )
		// and two values for the use of the caller, one for each direction
		this.edgeCount = 0;
		this.edgeMask = edgeMask;
		this.edges = new Int32Array( 4 * ( edgeMask + 1 ) );

	}

	// The number, from 1 on, of the position x, y, z. The same position always has the same number. 0 and -0 are the
	// same value, and so are NaN and NaN, as they are when the values are written as text.

	vertex( x, y, z ) {

		x = x !== x ? NaN : x + 0;
		y = y !== y ? NaN : y + 0;
		z = z !== z ? NaN : z + 0;

		const hash = hashPosition( x, y, z );

		let mask = this.vertexMask;
		let slots = this.vertexSlots;
		let keys = this.vertexKeys;
		let slot = hash & mask;
		let number;

		while ( ( number = slots[ slot ] ) !== 0 ) {

			const key = 3 * number;
			const kx = keys[ key ], ky = keys[ key + 1 ], kz = keys[ key + 2 ];

			if ( ( kx === x || ( kx !== kx && x !== x ) ) && ( ky === y || ( ky !== ky && y !== y ) ) && ( kz === z || ( kz !== kz && z !== z ) ) ) return number;

			slot = ( slot + 1 ) & mask;

		}

		if ( 2 * ( this.vertices + 1 ) > mask ) {

			this._growVertices();

			mask = this.vertexMask;
			slots = this.vertexSlots;
			keys = this.vertexKeys;
			slot = hash & mask;

			while ( slots[ slot ] !== 0 ) slot = ( slot + 1 ) & mask;

		}

		number = ++ this.vertices;

		keys[ 3 * number ] = x;
		keys[ 3 * number + 1 ] = y;
		keys[ 3 * number + 2 ] = z;
		slots[ slot ] = number;

		return number;

	}

	// The index in this.edges of the edge between the vertices a and b ( in any order ), which is made if there is
	// none. The index is only valid until the next call: the table moves when it grows.

	edge( a, b ) {

		const lo = a < b ? a : b;
		const hi = a < b ? b : a;
		const hash = hashEdge( lo, hi );

		let mask = this.edgeMask;
		let edges = this.edges;
		let slot = hash & mask;

		while ( edges[ 4 * slot ] !== 0 ) {

			if ( edges[ 4 * slot ] === lo && edges[ 4 * slot + 1 ] === hi ) return 4 * slot;

			slot = ( slot + 1 ) & mask;

		}

		if ( 4 * ( this.edgeCount + 1 ) > 3 * ( mask + 1 ) ) {

			this._growEdges();

			mask = this.edgeMask;
			edges = this.edges;
			slot = hash & mask;

			while ( edges[ 4 * slot ] !== 0 ) slot = ( slot + 1 ) & mask;

		}

		this.edgeCount ++;

		edges[ 4 * slot ] = lo;
		edges[ 4 * slot + 1 ] = hi;

		return 4 * slot;

	}

	// twice the slots, and every vertex to a new slot

	_growVertices() {

		const oldKeys = this.vertexKeys;
		const mask = this.vertexMask * 2 + 1;
		const slots = new Int32Array( mask + 1 );
		const keys = new Float64Array( 3 * ( ( mask + 1 ) / 2 + 1 ) );

		keys.set( oldKeys );

		for ( let number = 1; number <= this.vertices; number ++ ) {

			let slot = hashPosition( keys[ 3 * number ], keys[ 3 * number + 1 ], keys[ 3 * number + 2 ] ) & mask;

			while ( slots[ slot ] !== 0 ) slot = ( slot + 1 ) & mask;

			slots[ slot ] = number;

		}

		this.vertexMask = mask;
		this.vertexSlots = slots;
		this.vertexKeys = keys;

	}

	// twice the slots, and every edge to a new slot

	_growEdges() {

		const oldEdges = this.edges;
		const oldSlots = this.edgeMask + 1;
		const mask = this.edgeMask * 2 + 1;
		const edges = new Int32Array( 4 * ( mask + 1 ) );

		for ( let i = 0; i < oldSlots; i ++ ) {

			const lo = oldEdges[ 4 * i ];

			if ( lo === 0 ) continue;

			const hi = oldEdges[ 4 * i + 1 ];

			let slot = hashEdge( lo, hi ) & mask;

			while ( edges[ 4 * slot ] !== 0 ) slot = ( slot + 1 ) & mask;

			edges[ 4 * slot ] = lo;
			edges[ 4 * slot + 1 ] = hi;
			edges[ 4 * slot + 2 ] = oldEdges[ 4 * i + 2 ];
			edges[ 4 * slot + 3 ] = oldEdges[ 4 * i + 3 ];

		}

		this.edgeMask = mask;
		this.edges = edges;

	}

}

export { EdgeTable };
