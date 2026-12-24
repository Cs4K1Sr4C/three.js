import {
	BufferGeometry,
	FileLoader,
	Float32BufferAttribute,
	Group,
	LineBasicMaterial,
	LineSegments,
	Loader,
	Material,
	Mesh,
	MeshPhongMaterial,
	Points,
	PointsMaterial,
	Vector3,
	Color,
	SRGBColorSpace
} from 'three';

// o object_name | g group_name
const _object_pattern = /^[og]\s*(.+)?/;
// mtllib file_reference
const _material_library_pattern = /^mtllib /;
// usemtl material_name
const _material_use_pattern = /^usemtl /;
// usemap map_name
const _map_use_pattern = /^usemap /;
const _face_vertex_data_separator_pattern = /\s+/;

const _vA = new Vector3();
const _vB = new Vector3();
const _vC = new Vector3();

const _ab = new Vector3();
const _cb = new Vector3();

const _color = new Color();

// The lines of the vertex data and of the faces are read directly from the text, without splitting it into lines
// and tokens first. Only the regular lines are handled ( numbers in plain decimal notation, separated by spaces
// or tabs, faces with indices of the same form ), every other line is left to the general parser of OBJLoader.parse()
// so that the result is the same for any input.

const _powersOfTen = [ 1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 ];
const _scanMinLength = 524288; // the length of the text from which the scanner is used
const _numbers = new Float64Array( 6 );
const _faceIndices = new Int32Array( 32 * 3 ); // v, vt and vn of each vertex of the face

let _cursor = 0; // the end of the last number or index that was read

// Reads a decimal number like parseFloat() does and sets _cursor behind it, or returns NaN if the token is not a plain
// number that ends with a space, a tab or the end of the line. The value is exact: a mantissa of at most 15 digits and
// a power of ten up to 1e22 are both exact doubles, so a single division or multiplication gives the correctly rounded
// value that parseFloat() returns.

function readNumber( text, p, end ) {

	let c = text.charCodeAt( p );

	const negative = ( c === 45 ); // -

	if ( negative === true ) c = text.charCodeAt( ++ p );

	let mantissa = 0;
	let digits = 0;
	let exponent = 0;

	while ( c >= 48 && c <= 57 ) { // 0-9

		mantissa = mantissa * 10 + ( c - 48 );
		digits ++;
		c = text.charCodeAt( ++ p );

	}

	if ( c === 46 ) { // .

		c = text.charCodeAt( ++ p );

		while ( c >= 48 && c <= 57 ) {

			mantissa = mantissa * 10 + ( c - 48 );
			digits ++;
			exponent --;
			c = text.charCodeAt( ++ p );

		}

	}

	if ( digits === 0 || digits > 15 ) return NaN;

	if ( c === 101 || c === 69 ) { // e E

		c = text.charCodeAt( ++ p );

		const negativeExponent = ( c === 45 );

		if ( negativeExponent === true || c === 43 ) c = text.charCodeAt( ++ p ); // - +

		let exponentDigits = 0;
		let value = 0;

		while ( c >= 48 && c <= 57 ) {

			value = value * 10 + ( c - 48 );
			exponentDigits ++;
			c = text.charCodeAt( ++ p );

		}

		if ( exponentDigits === 0 ) return NaN;

		exponent += negativeExponent === true ? - value : value;

	}

	if ( ( p < end && c !== 32 && c !== 9 ) || exponent < - 22 || exponent > 22 ) return NaN;

	let result = mantissa;

	if ( exponent < 0 ) result = mantissa / _powersOfTen[ - exponent ];
	else if ( exponent > 0 ) result = mantissa * _powersOfTen[ exponent ];

	_cursor = p;

	return negative === true ? - result : result;

}

// Reads an integer of at most 9 digits like parseInt() does and sets _cursor behind it, or returns NaN.

function readInteger( text, p ) {

	let c = text.charCodeAt( p );

	const negative = ( c === 45 ); // -

	if ( negative === true ) c = text.charCodeAt( ++ p );

	let value = 0;
	let digits = 0;

	while ( c >= 48 && c <= 57 ) {

		value = value * 10 + ( c - 48 );
		digits ++;
		c = text.charCodeAt( ++ p );

	}

	if ( digits === 0 || digits > 9 ) return NaN;

	_cursor = p;

	return negative === true ? - value : value;

}

// Reads the first count numbers of a line into _numbers and returns how many were found ( at most count ), or - 1
// if one of the tokens is not a plain number. _cursor is behind the last number that was read.

function readNumbers( text, p, end, count ) {

	let found = 0;

	while ( found < count ) {

		let c = text.charCodeAt( p );

		while ( c === 32 || c === 9 ) c = text.charCodeAt( ++ p );

		if ( p >= end ) break;

		const value = readNumber( text, p, end );

		if ( value !== value ) return - 1;

		_numbers[ found ++ ] = value;
		p = _cursor;

	}

	return found;

}

// v x y z [ r g b ]

function scanVertex( state, text, p, end ) {

	const found = readNumbers( text, p, end, 6 );

	// not enough numbers or a token that is no number, or five numbers followed by a space: the general parser
	// reads a color from the empty token behind that space ( it counts seven tokens including the v )

	if ( found < 3 || ( found === 5 && _cursor < end ) ) return false;

	state.vertices.push( _numbers[ 0 ], _numbers[ 1 ], _numbers[ 2 ] );

	if ( found === 6 ) {

		_color.setRGB( _numbers[ 3 ], _numbers[ 4 ], _numbers[ 5 ], SRGBColorSpace );

		state.colors.push( _color.r, _color.g, _color.b );

	} else {

		state.colors.push( undefined, undefined, undefined );

	}

	return true;

}

// vn x y z

function scanNormal( state, text, p, end ) {

	const found = readNumbers( text, p, end, 3 );

	if ( found !== 3 ) return false;

	state.normals.push( _numbers[ 0 ], _numbers[ 1 ], _numbers[ 2 ] );

	return true;

}

// vt u v [ w ]

function scanUV( state, text, p, end ) {

	const found = readNumbers( text, p, end, 2 );

	if ( found !== 2 ) return false;

	state.uvs.push( _numbers[ 0 ], _numbers[ 1 ] );

	return true;

}

// f v v v ...  /  f v/vt v/vt v/vt ...  /  f v//vn ...  /  f v/vt/vn ...

function scanFace( state, text, p, end ) {

	let count = 0;
	let shape = 0; // 1: has uvs, 2: has normals

	while ( true ) {

		let c = text.charCodeAt( p );

		while ( c === 32 || c === 9 ) c = text.charCodeAt( ++ p );

		if ( p >= end ) break;

		if ( count === 32 ) return false;

		let vertexShape = 0;

		const index = count * 3;
		const v = readInteger( text, p );

		if ( v !== v ) return false;

		_faceIndices[ index ] = v;
		p = _cursor;

		if ( text.charCodeAt( p ) === 47 ) { // /

			p ++;

			if ( text.charCodeAt( p ) !== 47 ) { // v/vt

				const vt = readInteger( text, p );

				if ( vt !== vt ) return false;

				_faceIndices[ index + 1 ] = vt;
				p = _cursor;
				vertexShape = 1;

			}

			if ( text.charCodeAt( p ) === 47 ) { // v//vn or v/vt/vn

				p ++;

				const vn = readInteger( text, p );

				if ( vn !== vn ) return false;

				_faceIndices[ index + 2 ] = vn;
				p = _cursor;
				vertexShape |= 2;

			}

		}

		c = text.charCodeAt( p );

		if ( p < end && c !== 32 && c !== 9 ) return false;

		// all vertices of the face must have the same form

		if ( count === 0 ) shape = vertexShape;
		else if ( vertexShape !== shape ) return false;

		count ++;

	}

	if ( count < 3 ) return false;

	const hasUV = ( shape & 1 ) !== 0;
	const hasNormal = ( shape & 2 ) !== 0;

	// draw an edge between the first vertex and all subsequent vertices to form an n-gon

	for ( let j = 3, jl = count * 3 - 3; j < jl; j += 3 ) {

		const k = j + 3;

		state.addFaceIndexed(
			_faceIndices[ 0 ], _faceIndices[ j ], _faceIndices[ k ],
			_faceIndices[ 1 ], _faceIndices[ j + 1 ], _faceIndices[ k + 1 ],
			_faceIndices[ 2 ], _faceIndices[ j + 2 ], _faceIndices[ k + 2 ],
			hasUV, hasNormal
		);

	}

	return true;

}

// Handles the line from start to end if it is a regular v, vn, vt or f line and returns true then,
// otherwise nothing is changed and false is returned

function scanLine( state, text, start, end ) {

	let p = start;
	let c = text.charCodeAt( p );

	while ( c === 32 || c === 9 ) c = text.charCodeAt( ++ p );

	if ( c === 118 ) { // v

		c = text.charCodeAt( p + 1 );

		if ( c === 32 || c === 9 ) return scanVertex( state, text, p + 2, end );

		if ( c === 110 || c === 116 ) { // n t

			const next = text.charCodeAt( p + 2 );

			if ( next === 32 || next === 9 ) {

				return c === 110 ? scanNormal( state, text, p + 3, end ) : scanUV( state, text, p + 3, end );

			}

		}

	} else if ( c === 102 ) { // f

		c = text.charCodeAt( p + 1 );

		if ( c === 32 || c === 9 ) return scanFace( state, text, p + 2, end );

	}

	return false;

}

function ParserState() {

	const state = {
		objects: [],
		object: {},

		vertices: [],
		normals: [],
		colors: [],
		uvs: [],

		materials: {},
		materialLibraries: [],

		startObject: function ( name, fromDeclaration ) {

			// If the current object (initial from reset) is not from a g/o declaration in the parsed
			// file. We need to use it for the first parsed g/o to keep things in sync.
			if ( this.object && this.object.fromDeclaration === false ) {

				this.object.name = name;
				this.object.fromDeclaration = ( fromDeclaration !== false );
				return;

			}

			const previousMaterial = ( this.object && typeof this.object.currentMaterial === 'function' ? this.object.currentMaterial() : undefined );

			if ( this.object && typeof this.object._finalize === 'function' ) {

				this.object._finalize( true );

			}

			this.object = {
				name: name || '',
				fromDeclaration: ( fromDeclaration !== false ),

				geometry: {
					vertices: [],
					normals: [],
					colors: [],
					uvs: [],
					hasUVIndices: false
				},
				materials: [],
				smooth: true,

				startMaterial: function ( name, libraries ) {

					const previous = this._finalize( false );

					// New usemtl declaration overwrites an inherited material, except if faces were declared
					// after the material, then it must be preserved for proper MultiMaterial continuation.
					if ( previous && ( previous.inherited || previous.groupCount <= 0 ) ) {

						this.materials.splice( previous.index, 1 );

					}

					const material = {
						index: this.materials.length,
						name: name || '',
						mtllib: ( Array.isArray( libraries ) && libraries.length > 0 ? libraries[ libraries.length - 1 ] : '' ),
						smooth: ( previous !== undefined ? previous.smooth : this.smooth ),
						groupStart: ( previous !== undefined ? previous.groupEnd : 0 ),
						groupEnd: - 1,
						groupCount: - 1,
						inherited: false,

						clone: function ( index ) {

							const cloned = {
								index: ( typeof index === 'number' ? index : this.index ),
								name: this.name,
								mtllib: this.mtllib,
								smooth: this.smooth,
								groupStart: 0,
								groupEnd: - 1,
								groupCount: - 1,
								inherited: false
							};
							cloned.clone = this.clone.bind( cloned );
							return cloned;

						}
					};

					this.materials.push( material );

					return material;

				},

				currentMaterial: function () {

					if ( this.materials.length > 0 ) {

						return this.materials[ this.materials.length - 1 ];

					}

					return undefined;

				},

				_finalize: function ( end ) {

					const lastMultiMaterial = this.currentMaterial();
					if ( lastMultiMaterial && lastMultiMaterial.groupEnd === - 1 ) {

						lastMultiMaterial.groupEnd = this.geometry.vertices.length / 3;
						lastMultiMaterial.groupCount = lastMultiMaterial.groupEnd - lastMultiMaterial.groupStart;
						lastMultiMaterial.inherited = false;

					}

					// Ignore objects tail materials if no face declarations followed them before a new o/g started.
					if ( end && this.materials.length > 1 ) {

						for ( let mi = this.materials.length - 1; mi >= 0; mi -- ) {

							if ( this.materials[ mi ].groupCount <= 0 ) {

								this.materials.splice( mi, 1 );

							}

						}

					}

					// Guarantee at least one empty material, this makes the creation later more straight forward.
					if ( end && this.materials.length === 0 ) {

						this.materials.push( {
							name: '',
							smooth: this.smooth
						} );

					}

					return lastMultiMaterial;

				}
			};

			// Inherit previous objects material.
			// Spec tells us that a declared material must be set to all objects until a new material is declared.
			// If a usemtl declaration is encountered while this new object is being parsed, it will
			// overwrite the inherited material. Exception being that there was already face declarations
			// to the inherited material, then it will be preserved for proper MultiMaterial continuation.

			if ( previousMaterial && previousMaterial.name && typeof previousMaterial.clone === 'function' ) {

				const declared = previousMaterial.clone( 0 );
				declared.inherited = true;
				this.object.materials.push( declared );

			}

			this.objects.push( this.object );

		},

		finalize: function () {

			if ( this.object && typeof this.object._finalize === 'function' ) {

				this.object._finalize( true );

			}

		},

		parseVertexIndex: function ( value, len ) {

			const index = parseInt( value, 10 );
			return ( index >= 0 ? index - 1 : index + len / 3 ) * 3;

		},

		parseUVIndex: function ( value, len ) {

			const index = parseInt( value, 10 );
			return ( index >= 0 ? index - 1 : index + len / 2 ) * 2;

		},

		addVertex: function ( a, b, c ) {

			const src = this.vertices;
			const dst = this.object.geometry.vertices;

			dst.push(
				src[ a + 0 ], src[ a + 1 ], src[ a + 2 ],
				src[ b + 0 ], src[ b + 1 ], src[ b + 2 ],
				src[ c + 0 ], src[ c + 1 ], src[ c + 2 ]
			);

		},

		addVertexPoint: function ( a ) {

			const src = this.vertices;
			const dst = this.object.geometry.vertices;

			dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );

		},

		addVertexLine: function ( a ) {

			const src = this.vertices;
			const dst = this.object.geometry.vertices;

			dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );

		},

		addNormal: function ( a, b, c ) {

			const src = this.normals;
			const dst = this.object.geometry.normals;

			dst.push(
				src[ a + 0 ], src[ a + 1 ], src[ a + 2 ],
				src[ b + 0 ], src[ b + 1 ], src[ b + 2 ],
				src[ c + 0 ], src[ c + 1 ], src[ c + 2 ]
			);

		},

		addFaceNormal: function ( a, b, c ) {

			const src = this.vertices;
			const dst = this.object.geometry.normals;

			_vA.fromArray( src, a );
			_vB.fromArray( src, b );
			_vC.fromArray( src, c );

			_cb.subVectors( _vC, _vB );
			_ab.subVectors( _vA, _vB );
			_cb.cross( _ab );

			_cb.normalize();

			dst.push( _cb.x, _cb.y, _cb.z );
			dst.push( _cb.x, _cb.y, _cb.z );
			dst.push( _cb.x, _cb.y, _cb.z );

		},

		addColor: function ( a, b, c ) {

			const src = this.colors;
			const dst = this.object.geometry.colors;

			if ( src[ a ] !== undefined ) dst.push( src[ a + 0 ], src[ a + 1 ], src[ a + 2 ] );
			if ( src[ b ] !== undefined ) dst.push( src[ b + 0 ], src[ b + 1 ], src[ b + 2 ] );
			if ( src[ c ] !== undefined ) dst.push( src[ c + 0 ], src[ c + 1 ], src[ c + 2 ] );

		},

		addUV: function ( a, b, c ) {

			const src = this.uvs;
			const dst = this.object.geometry.uvs;

			dst.push(
				src[ a + 0 ], src[ a + 1 ],
				src[ b + 0 ], src[ b + 1 ],
				src[ c + 0 ], src[ c + 1 ]
			);

		},

		addDefaultUV: function () {

			const dst = this.object.geometry.uvs;

			dst.push( 0, 0 );
			dst.push( 0, 0 );
			dst.push( 0, 0 );

		},

		addUVLine: function ( a ) {

			const src = this.uvs;
			const dst = this.object.geometry.uvs;

			dst.push( src[ a + 0 ], src[ a + 1 ] );

		},

		addFace: function ( a, b, c, ua, ub, uc, na, nb, nc ) {

			this.addFaceIndexed(
				parseInt( a, 10 ), parseInt( b, 10 ), parseInt( c, 10 ),
				parseInt( ua, 10 ), parseInt( ub, 10 ), parseInt( uc, 10 ),
				parseInt( na, 10 ), parseInt( nb, 10 ), parseInt( nc, 10 ),
				ua !== undefined && ua !== '',
				na !== undefined && na !== ''
			);

		},

		// the indices are the numbers of the file, counted from 1 or from the end of the data if negative

		addFaceIndexed: function ( a, b, c, ua, ub, uc, na, nb, nc, hasUV, hasNormal ) {

			const vLen = this.vertices.length;

			const ia = ( a >= 0 ? a - 1 : a + vLen / 3 ) * 3;
			const ib = ( b >= 0 ? b - 1 : b + vLen / 3 ) * 3;
			const ic = ( c >= 0 ? c - 1 : c + vLen / 3 ) * 3;

			this.addVertex( ia, ib, ic );
			this.addColor( ia, ib, ic );

			// normals

			if ( hasNormal === true ) {

				const nLen = this.normals.length;

				this.addNormal(
					( na >= 0 ? na - 1 : na + nLen / 3 ) * 3,
					( nb >= 0 ? nb - 1 : nb + nLen / 3 ) * 3,
					( nc >= 0 ? nc - 1 : nc + nLen / 3 ) * 3
				);

			} else {

				this.addFaceNormal( ia, ib, ic );

			}

			// uvs

			if ( hasUV === true ) {

				const uvLen = this.uvs.length;

				this.addUV(
					( ua >= 0 ? ua - 1 : ua + uvLen / 2 ) * 2,
					( ub >= 0 ? ub - 1 : ub + uvLen / 2 ) * 2,
					( uc >= 0 ? uc - 1 : uc + uvLen / 2 ) * 2
				);

				this.object.geometry.hasUVIndices = true;

			} else {

				// add placeholder values (for inconsistent face definitions)

				this.addDefaultUV();

			}

		},

		addPointGeometry: function ( vertices ) {

			this.object.geometry.type = 'Points';

			const vLen = this.vertices.length;

			for ( let vi = 0, l = vertices.length; vi < l; vi ++ ) {

				const index = this.parseVertexIndex( vertices[ vi ], vLen );

				this.addVertexPoint( index );
				this.addColor( index );

			}

		},

		addLineGeometry: function ( vertices, uvs ) {

			this.object.geometry.type = 'Line';

			const vLen = this.vertices.length;
			const uvLen = this.uvs.length;

			// a line statement defines a polyline, so convert it to pairs of vertices for line segments

			for ( let vi = 0, l = vertices.length - 1; vi < l; vi ++ ) {

				this.addVertexLine( this.parseVertexIndex( vertices[ vi ], vLen ) );
				this.addVertexLine( this.parseVertexIndex( vertices[ vi + 1 ], vLen ) );

			}

			for ( let uvi = 0, l = uvs.length - 1; uvi < l; uvi ++ ) {

				this.addUVLine( this.parseUVIndex( uvs[ uvi ], uvLen ) );
				this.addUVLine( this.parseUVIndex( uvs[ uvi + 1 ], uvLen ) );

			}

		}

	};

	state.startObject( '', false );

	return state;

}


/**
 * A loader for the OBJ format.
 *
 * The [OBJ format](https://en.wikipedia.org/wiki/Wavefront_.obj_file) is a simple data-format that
 * represents 3D geometry in a human readable format as the position of each vertex, the UV position of
 * each texture coordinate vertex, vertex normals, and the faces that make each polygon defined as a list
 * of vertices, and texture vertices.
 *
 * ```js
 * const loader = new OBJLoader();
 * const object = await loader.loadAsync( 'models/monster.obj' );
 * scene.add( object );
 * ```
 *
 * @augments Loader
 * @three_import import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
 */
class OBJLoader extends Loader {

	/**
	 * Constructs a new OBJ loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * A reference to a material creator.
		 *
		 * @type {?MaterialCreator}
		 * @default null
		 */
		this.materials = null;

	}

	/**
	 * Starts loading from the given URL and passes the loaded OBJ asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(Group)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader( this.manager );
		loader.setPriority( this.priority );
		loader.setCache( this.cache );
		loader.setPath( this.path );
		loader.setRequestHeader( this.requestHeader );
		loader.setWithCredentials( this.withCredentials );
		loader.load( url, function ( text ) {

			try {

				onLoad( scope.parse( text ) );

			} catch ( e ) {

				if ( onError ) {

					onError( e );

				} else {

					console.error( e );

				}

				scope.manager.itemError( url );

			}

		}, onProgress, onError );

	}

	/**
	 * Sets the material creator for this OBJ. This object is loaded via {@link MTLLoader}.
	 *
	 * @param {MaterialCreator} materials - An object that creates the materials for this OBJ.
	 * @return {OBJLoader} A reference to this loader.
	 */
	setMaterials( materials ) {

		this.materials = materials;

		return this;

	}

	/**
	 * Parses the given OBJ data and returns the resulting group.
	 *
	 * @param {string} text - The raw OBJ data as a string.
	 * @return {Group} The parsed OBJ.
	 */
	parse( text ) {

		const state = new ParserState();

		if ( text.indexOf( '\r\n' ) !== - 1 ) {

			// This is faster than String.split with regex that splits on both
			text = text.replace( /\r\n/g, '\n' );

		}

		if ( text.indexOf( '\\\n' ) !== - 1 ) {

			// join lines separated by a line continuation character (\)
			text = text.replace( /\\\n/g, '' );

		}

		let result = [];

		// the scanner has to be optimized by the JavaScript engine first, which pays off for a large text only

		const scan = text.length >= _scanMinLength;

		for ( let lineStart = 0, lineEnd = 0, l = text.length; lineStart <= l; lineStart = lineEnd + 1 ) {

			lineEnd = text.indexOf( '\n', lineStart );

			if ( lineEnd === - 1 ) lineEnd = l;

			// the regular lines of the vertex data and of the faces, the others are parsed below

			if ( scan === true && scanLine( state, text, lineStart, lineEnd ) === true ) continue;

			const line = text.substring( lineStart, lineEnd ).trimStart();

			if ( line.length === 0 ) continue;

			const lineFirstChar = line.charAt( 0 );

			// @todo invoke passed in handler if any
			if ( lineFirstChar === '#' ) continue; // skip comments

			if ( lineFirstChar === 'v' ) {

				const data = line.split( _face_vertex_data_separator_pattern );

				switch ( data[ 0 ] ) {

					case 'v':
						state.vertices.push(
							parseFloat( data[ 1 ] ),
							parseFloat( data[ 2 ] ),
							parseFloat( data[ 3 ] )
						);
						if ( data.length >= 7 ) {

							_color.setRGB(
								parseFloat( data[ 4 ] ),
								parseFloat( data[ 5 ] ),
								parseFloat( data[ 6 ] ),
								SRGBColorSpace
							);

							state.colors.push( _color.r, _color.g, _color.b );

						} else {

							// if no colors are defined, add placeholders so color and vertex indices match

							state.colors.push( undefined, undefined, undefined );

						}

						break;
					case 'vn':
						state.normals.push(
							parseFloat( data[ 1 ] ),
							parseFloat( data[ 2 ] ),
							parseFloat( data[ 3 ] )
						);
						break;
					case 'vt':
						state.uvs.push(
							parseFloat( data[ 1 ] ),
							parseFloat( data[ 2 ] )
						);
						break;

				}

			} else if ( lineFirstChar === 'f' ) {

				const lineData = line.slice( 1 ).trim();
				const vertexData = lineData.split( _face_vertex_data_separator_pattern );
				const faceVertices = [];

				// Parse the face vertex data into an easy to work with format

				for ( let j = 0, jl = vertexData.length; j < jl; j ++ ) {

					const vertex = vertexData[ j ];

					if ( vertex.length > 0 ) {

						const vertexParts = vertex.split( '/' );
						faceVertices.push( vertexParts );

					}

				}

				// Draw an edge between the first vertex and all subsequent vertices to form an n-gon

				const v1 = faceVertices[ 0 ];

				for ( let j = 1, jl = faceVertices.length - 1; j < jl; j ++ ) {

					const v2 = faceVertices[ j ];
					const v3 = faceVertices[ j + 1 ];

					state.addFace(
						v1[ 0 ], v2[ 0 ], v3[ 0 ],
						v1[ 1 ], v2[ 1 ], v3[ 1 ],
						v1[ 2 ], v2[ 2 ], v3[ 2 ]
					);

				}

			} else if ( lineFirstChar === 'l' ) {

				const lineParts = line.substring( 1 ).trim().split( _face_vertex_data_separator_pattern );
				let lineVertices = [];
				const lineUVs = [];

				if ( line.indexOf( '/' ) === - 1 ) {

					lineVertices = lineParts;

				} else {

					for ( let li = 0, llen = lineParts.length; li < llen; li ++ ) {

						const parts = lineParts[ li ].split( '/' );

						if ( parts[ 0 ] !== '' ) lineVertices.push( parts[ 0 ] );
						if ( parts[ 1 ] !== '' ) lineUVs.push( parts[ 1 ] );

					}

				}

				state.addLineGeometry( lineVertices, lineUVs );

			} else if ( lineFirstChar === 'p' ) {

				const lineData = line.slice( 1 ).trim();
				const pointData = lineData.split( _face_vertex_data_separator_pattern );

				state.addPointGeometry( pointData );

			} else if ( ( result = _object_pattern.exec( line ) ) !== null ) {

				// o object_name
				// or
				// g group_name

				// WORKAROUND: https://bugs.chromium.org/p/v8/issues/detail?id=2869
				// let name = result[ 0 ].slice( 1 ).trim();
				const name = ( ' ' + result[ 0 ].slice( 1 ).trim() ).slice( 1 );

				state.startObject( name );

			} else if ( _material_use_pattern.test( line ) ) {

				// material

				state.object.startMaterial( line.substring( 7 ).trim(), state.materialLibraries );

			} else if ( _material_library_pattern.test( line ) ) {

				// mtl file

				state.materialLibraries.push( line.substring( 7 ).trim() );

			} else if ( _map_use_pattern.test( line ) ) {

				// the line is parsed but ignored since the loader assumes textures are defined MTL files
				// (according to https://www.okino.com/conv/imp_wave.htm, 'usemap' is the old-style Wavefront texture reference method)

				console.warn( 'THREE.OBJLoader: Rendering identifier "usemap" not supported. Textures must be defined in MTL files.' );

			} else if ( lineFirstChar === 's' ) {

				result = line.split( ' ' );

				// smooth shading

				// @todo Handle files that have varying smooth values for a set of faces inside one geometry,
				// but does not define a usemtl for each face set.
				// This should be detected and a dummy material created (later MultiMaterial and geometry groups).
				// This requires some care to not create extra material on each smooth value for "normal" obj files.
				// where explicit usemtl defines geometry groups.
				// Example asset: examples/models/obj/cerberus/Cerberus.obj

				/*
					 * http://paulbourke.net/dataformats/obj/
					 *
					 * From chapter "Grouping" Syntax explanation "s group_number":
					 * "group_number is the smoothing group number. To turn off smoothing groups, use a value of 0 or off.
					 * Polygonal elements use group numbers to put elements in different smoothing groups. For free-form
					 * surfaces, smoothing groups are either turned on or off; there is no difference between values greater
					 * than 0."
					 */
				if ( result.length > 1 ) {

					const value = result[ 1 ].trim().toLowerCase();
					state.object.smooth = ( value !== '0' && value !== 'off' );

				} else {

					// ZBrush can produce "s" lines #11707
					state.object.smooth = true;

				}

				const material = state.object.currentMaterial();
				if ( material ) material.smooth = state.object.smooth;

			} else {

				// Handle null terminated files without exception
				if ( line === '\0' ) continue;

				console.warn( 'THREE.OBJLoader: Unexpected line: "' + line + '"' );

			}

		}

		state.finalize();

		const container = new Group();
		container.materialLibraries = [].concat( state.materialLibraries );

		const hasPrimitives = ! ( state.objects.length === 1 && state.objects[ 0 ].geometry.vertices.length === 0 );

		if ( hasPrimitives === true ) {

			for ( let i = 0, l = state.objects.length; i < l; i ++ ) {

				const object = state.objects[ i ];
				const geometry = object.geometry;
				const materials = object.materials;
				const isLine = ( geometry.type === 'Line' );
				const isPoints = ( geometry.type === 'Points' );
				let hasVertexColors = false;

				// Skip o/g line declarations that did not follow with any faces
				if ( geometry.vertices.length === 0 ) continue;

				const buffergeometry = new BufferGeometry();

				buffergeometry.setAttribute( 'position', new Float32BufferAttribute( geometry.vertices, 3 ) );

				if ( geometry.normals.length > 0 ) {

					buffergeometry.setAttribute( 'normal', new Float32BufferAttribute( geometry.normals, 3 ) );

				}

				if ( geometry.colors.length > 0 ) {

					hasVertexColors = true;
					buffergeometry.setAttribute( 'color', new Float32BufferAttribute( geometry.colors, 3 ) );

				}

				if ( geometry.hasUVIndices === true ) {

					buffergeometry.setAttribute( 'uv', new Float32BufferAttribute( geometry.uvs, 2 ) );

				}

				// Create materials

				const createdMaterials = [];

				for ( let mi = 0, miLen = materials.length; mi < miLen; mi ++ ) {

					const sourceMaterial = materials[ mi ];
					const materialHash = sourceMaterial.name + '_' + sourceMaterial.smooth + '_' + hasVertexColors;
					let material = state.materials[ materialHash ];

					if ( this.materials !== null ) {

						material = this.materials.create( sourceMaterial.name );

						// mtl etc. loaders probably can't create line materials correctly, copy properties to a line material.
						if ( isLine && material && ! ( material instanceof LineBasicMaterial ) ) {

							const materialLine = new LineBasicMaterial();
							Material.prototype.copy.call( materialLine, material );
							materialLine.color.copy( material.color );
							material = materialLine;

						} else if ( isPoints && material && ! ( material instanceof PointsMaterial ) ) {

							const materialPoints = new PointsMaterial( { size: 10, sizeAttenuation: false } );
							Material.prototype.copy.call( materialPoints, material );
							materialPoints.color.copy( material.color );
							materialPoints.map = material.map;
							material = materialPoints;

						}

					}

					if ( material === undefined ) {

						if ( isLine ) {

							material = new LineBasicMaterial();

						} else if ( isPoints ) {

							material = new PointsMaterial( { size: 1, sizeAttenuation: false } );

						} else {

							material = new MeshPhongMaterial();

						}

						material.name = sourceMaterial.name;
						material.flatShading = sourceMaterial.smooth ? false : true;
						material.vertexColors = hasVertexColors;

						state.materials[ materialHash ] = material;

					}

					createdMaterials.push( material );

				}

				// Create mesh

				let mesh;

				if ( createdMaterials.length > 1 ) {

					for ( let mi = 0, miLen = materials.length; mi < miLen; mi ++ ) {

						const sourceMaterial = materials[ mi ];
						buffergeometry.addGroup( sourceMaterial.groupStart, sourceMaterial.groupCount, mi );

					}

					if ( isLine ) {

						mesh = new LineSegments( buffergeometry, createdMaterials );

					} else if ( isPoints ) {

						mesh = new Points( buffergeometry, createdMaterials );

					} else {

						mesh = new Mesh( buffergeometry, createdMaterials );

					}

				} else {

					if ( isLine ) {

						mesh = new LineSegments( buffergeometry, createdMaterials[ 0 ] );

					} else if ( isPoints ) {

						mesh = new Points( buffergeometry, createdMaterials[ 0 ] );

					} else {

						mesh = new Mesh( buffergeometry, createdMaterials[ 0 ] );

					}

				}

				mesh.name = object.name;

				container.add( mesh );

			}

		} else {

			// if there is only the default parser state object with no geometry data, interpret data as point cloud

			if ( state.vertices.length > 0 ) {

				const material = new PointsMaterial( { size: 1, sizeAttenuation: false } );

				const buffergeometry = new BufferGeometry();

				buffergeometry.setAttribute( 'position', new Float32BufferAttribute( state.vertices, 3 ) );

				if ( state.colors.length > 0 && state.colors[ 0 ] !== undefined ) {

					buffergeometry.setAttribute( 'color', new Float32BufferAttribute( state.colors, 3 ) );
					material.vertexColors = true;

				}

				const points = new Points( buffergeometry, material );
				container.add( points );

			}

		}

		return container;

	}

}

export { OBJLoader };
