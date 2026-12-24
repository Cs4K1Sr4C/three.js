import {
	BufferGeometry,
	FileLoader,
	BufferAttribute,
	Float32BufferAttribute,
	Int8BufferAttribute,
	Int16BufferAttribute,
	Int32BufferAttribute,
	Loader,
	Uint8BufferAttribute,
	Uint16BufferAttribute,
	Uint32BufferAttribute,
	Color,
	SRGBColorSpace
} from 'three';

const _color = new Color();

// the numeric types of the format by index: int8, uint8, int16, uint16, int32, uint32, float32, float64

const _typeSizes = [ 1, 1, 2, 2, 4, 4, 4, 8 ];

// colors that tell whether the color space conversion keeps the channels apart

const _colorProbes = [[ 0, 128, 255 ], [ 255, 3, 77 ], [ 64, 200, 1 ]];

/**
 * A loader for PLY the PLY format (known as the Polygon
 * File Format or the Stanford Triangle Format).
 *
 * Limitations:
 *  - ASCII decoding assumes file is UTF-8.
 *
 * ```js
 * const loader = new PLYLoader();
 * const geometry = await loader.loadAsync( './models/ply/ascii/dolphins.ply' );
 * scene.add( new THREE.Mesh( geometry ) );
 * ```
 *
 * @augments Loader
 * @three_import import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
 */
class PLYLoader extends Loader {

	/**
	 * Constructs a new PLY loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		// internals

		this.propertyNameMapping = {};
		this.customPropertyMapping = {};

	}

	/**
	 * Starts loading from the given URL and passes the loaded PLY asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(BufferGeometry)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader( this.manager );
		loader.setPriority( this.priority );
		loader.setCache( this.cache );
		loader.setPath( this.path );
		loader.setResponseType( 'arraybuffer' );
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
	 * Sets a property name mapping that maps default property names
	 * to custom ones. For example, the following maps the properties
	 * “diffuse_(red|green|blue)” in the file to standard color names.
	 *
	 * ```js
	 * loader.setPropertyNameMapping( {
	 * 	diffuse_red: 'red',
	 * 	diffuse_green: 'green',
	 * 	diffuse_blue: 'blue'
	 * } );
	 * ```
	 *
	 * @param {Object} mapping - The mapping dictionary.
	 */
	setPropertyNameMapping( mapping ) {

		this.propertyNameMapping = mapping;

	}

	/**
	 * Custom properties outside of the defaults for position, uv, normal
	 * and color attributes can be added using the setCustomPropertyNameMapping method.
	 * For example, the following maps the element properties “custom_property_a”
	 * and “custom_property_b” to an attribute “customAttribute” with an item size of 2.
	 * Attribute item sizes are set from the number of element properties in the property array.
	 *
	 * ```js
	 * loader.setCustomPropertyNameMapping( {
	 *	customAttribute: ['custom_property_a', 'custom_property_b'],
	 * } );
	 * ```
	 * @param {Object} mapping - The mapping dictionary.
	 */
	setCustomPropertyNameMapping( mapping ) {

		this.customPropertyMapping = mapping;

	}

	/**
	 * Parses the given PLY data and returns the resulting geometry.
	 *
	 * @param {ArrayBuffer} data - The raw PLY data as an array buffer.
	 * @return {BufferGeometry} The parsed geometry.
	 */
	parse( data ) {

		function parseHeader( data, headerLength = 0 ) {

			const patternHeader = /^ply([\s\S]*)end_header(\r\n|\r|\n)/;
			let headerText = '';
			const result = patternHeader.exec( data );

			if ( result !== null ) {

				headerText = result[ 1 ];

			}

			const header = {
				comments: [],
				elements: [],
				headerLength: headerLength,
				objInfo: ''
			};

			const lines = headerText.split( /\r\n|\r|\n/ );
			let currentElement;

			function make_ply_element_property( propertyValues, propertyNameMapping ) {

				const property = { type: propertyValues[ 0 ] };

				if ( property.type === 'list' ) {

					property.name = propertyValues[ 3 ];
					property.countType = propertyValues[ 1 ];
					property.itemType = propertyValues[ 2 ];

				} else {

					property.name = propertyValues[ 1 ];

				}

				if ( property.name in propertyNameMapping ) {

					property.name = propertyNameMapping[ property.name ];

				}

				return property;

			}

			for ( let i = 0; i < lines.length; i ++ ) {

				let line = lines[ i ];
				line = line.trim();

				if ( line === '' ) continue;

				const lineValues = line.split( /\s+/ );
				const lineType = lineValues.shift();
				line = lineValues.join( ' ' );

				switch ( lineType ) {

					case 'format':

						header.format = lineValues[ 0 ];
						header.version = lineValues[ 1 ];

						break;

					case 'comment':

						header.comments.push( line );

						break;

					case 'element':

						if ( currentElement !== undefined ) {

							header.elements.push( currentElement );

						}

						currentElement = {};
						currentElement.name = lineValues[ 0 ];
						currentElement.count = parseInt( lineValues[ 1 ] );
						currentElement.properties = [];

						break;

					case 'property':

						currentElement.properties.push( make_ply_element_property( lineValues, scope.propertyNameMapping ) );

						break;

					case 'obj_info':

						header.objInfo = line;

						break;


					default:

						console.log( 'unhandled', lineType, lineValues );

				}

			}

			if ( currentElement !== undefined ) {

				header.elements.push( currentElement );

			}

			return header;

		}

		function parseASCIINumber( n, type ) {

			switch ( type ) {

				case 'char': case 'uchar': case 'short': case 'ushort': case 'int': case 'uint':
				case 'int8': case 'uint8': case 'int16': case 'uint16': case 'int32': case 'uint32':

					return parseInt( n );

				case 'float': case 'double': case 'float32': case 'float64':

					return parseFloat( n );

			}

		}

		function parseASCIIElement( properties, tokens ) {

			const element = {};

			for ( let i = 0; i < properties.length; i ++ ) {

				if ( tokens.empty() ) return null;

				if ( properties[ i ].type === 'list' ) {

					const list = [];
					const n = parseASCIINumber( tokens.next(), properties[ i ].countType );

					for ( let j = 0; j < n; j ++ ) {

						if ( tokens.empty() ) return null;

						list.push( parseASCIINumber( tokens.next(), properties[ i ].itemType ) );

					}

					element[ properties[ i ].name ] = list;

				} else {

					element[ properties[ i ].name ] = parseASCIINumber( tokens.next(), properties[ i ].type );

				}

			}

			return element;

		}

		function createBuffer() {

			const buffer = {
			  indices: [],
			  vertices: [],
			  normals: [],
			  uvs: [],
			  faceVertexUvs: [],
			  colors: [],
			  faceVertexColors: [],
			  descriptors: {}
			};

			for ( const customProperty of Object.keys( scope.customPropertyMapping ) ) {

			  buffer[ customProperty ] = [];

			}

			return buffer;

		}


		function getBufferAttributeClass( type ) {

			switch ( type ) {

				case 'int8': case 'char':		return Int8BufferAttribute;
				case 'uint8': case 'uchar':		return Uint8BufferAttribute;
				case 'int16': case 'short':		return Int16BufferAttribute;
				case 'uint16': case 'ushort':	return Uint16BufferAttribute;
				case 'int32': case 'int':		return Int32BufferAttribute;
				case 'uint32': case 'uint':		return Uint32BufferAttribute;
				case 'float32': case 'float':	return Float32BufferAttribute;
				case 'float64': case 'double': 	return Float64BufferAttribute;

			}

		}

		function getColorScale( type ) {

			switch ( type ) {

				case 'uchar': case 'uint8':	return 1 / 255;
				case 'ushort': case 'uint16': return 1 / 65535;
				case 'float': case 'float32':
				case 'double': case 'float64': return 1;
				default: return 1 / 255;

			}

		}

		function isFloatType( type ) {

			return type === 'float' || type === 'float32' || type === 'double' || type === 'float64';

		}

		function getAttributeDescriptor( properties ) {

			function findProperty( names ) {

				for ( const name of names ) {

					const property = properties.find( p => p.name === name );
					if ( property ) return property;

				}

				return null;

			}

			// property lookup

			const x = findProperty( [ 'x', 'px', 'posx' ] );
			const y = findProperty( [ 'y', 'py', 'posy' ] );
			const z = findProperty( [ 'z', 'pz', 'posz' ] );
			const nx = findProperty( [ 'nx', 'normalx' ] );
			const ny = findProperty( [ 'ny', 'normaly' ] );
			const nz = findProperty( [ 'nz', 'normalz' ] );
			const s = findProperty( [ 's', 'u', 'texture_u', 'tx' ] );
			const t = findProperty( [ 't', 'v', 'texture_v', 'ty' ] );
			const r = findProperty( [ 'red', 'diffuse_red', 'r', 'diffuse_r' ] );
			const g = findProperty( [ 'green', 'diffuse_green', 'g', 'diffuse_g' ] );
			const b = findProperty( [ 'blue', 'diffuse_blue', 'b', 'diffuse_b' ] );
			const texcoord = findProperty( [ 'texcoord' ] );

			// custom property lookup

			const custom = {};

			for ( const customAttr of Object.keys( scope.customPropertyMapping ) ) {

				const propNames = scope.customPropertyMapping[ customAttr ];
				const matched = propNames.map( name => properties.find( p => p.name === name ) );
				const types = matched.filter( p => p ).map( p => p.type );
				const uniform = types.length > 0 && types.every( type => type === types[ 0 ] );

				custom[ customAttr ] = {
					type: uniform ? types[ 0 ] : 'float32',
					usage: matched.every( p => p !== undefined ),
				};

			}

			// build descriptor

			return {
				position: {
					names: [ x ? x.name : 'x', y ? y.name : 'y', z ? z.name : 'z' ],
					type: x ? x.type : 'float32',
					usage: !! ( x && y && z ),
				},
				normal: {
					names: [ nx ? nx.name : 'nx', ny ? ny.name : 'ny', nz ? nz.name : 'nz' ],
					type: nx ? nx.type : 'float32',
					usage: !! ( nx && ny && nz ),
				},
				uv: {
					names: [ s ? s.name : 's', t ? t.name : 't' ],
					type: s ? s.type : 'float32',
					usage: !! ( s && t ),
				},
				texcoord: {
					type: texcoord ? texcoord.itemType : 'float32',
					usage: !! texcoord,
				},
				color: {
					names: [ r ? r.name : 'red', g ? g.name : 'green', b ? b.name : 'blue' ],
					type: r ? r.type : 'uchar',
					usage: !! ( r && g && b ),
				},
				custom: custom,
			};

		}

		function parseASCII( data, header ) {

			// PLY ascii format specification, as per http://en.wikipedia.org/wiki/PLY_(file_format)

			const buffer = createBuffer();

			const patternBody = /end_header\s+(\S[\s\S]*\S|\S)\s*$/;
			let body, matches;

			if ( ( matches = patternBody.exec( data ) ) !== null ) {

				body = matches[ 1 ].split( /\s+/ );

			} else {

				body = [ ];

			}

			const tokens = new ArrayStream( body );

			loop: for ( let i = 0; i < header.elements.length; i ++ ) {

				const elementDesc = header.elements[ i ];
				const attributeDescriptor = getAttributeDescriptor( elementDesc.properties );
				buffer.descriptors[ elementDesc.name ] = attributeDescriptor;

				for ( let j = 0; j < elementDesc.count; j ++ ) {

					const element = parseASCIIElement( elementDesc.properties, tokens );

					if ( ! element ) break loop;

					handleElement( buffer, elementDesc.name, element, attributeDescriptor );

				}

			}

			return postProcess( buffer );

		}

		function postProcess( buffer ) {

			let geometry = new BufferGeometry();

			const vertexDescriptor = buffer.descriptors.vertex;

			// mandatory buffer data

			if ( buffer.indices.length > 0 ) {

				geometry.setIndex( buffer.indices );

			}

			const PositionClass = getBufferAttributeClass( vertexDescriptor ? vertexDescriptor.position.type : 'float32' );
			geometry.setAttribute( 'position', new PositionClass( buffer.vertices, 3 ) );

			// optional buffer data

			if ( buffer.normals.length > 0 ) {

				const NormalClass = getBufferAttributeClass( vertexDescriptor.normal.type );
				geometry.setAttribute( 'normal', new NormalClass( buffer.normals, 3 ) );

			}

			if ( buffer.uvs.length > 0 ) {

				const UvClass = getBufferAttributeClass( vertexDescriptor.uv.type );
				geometry.setAttribute( 'uv', new UvClass( buffer.uvs, 2 ) );

			}

			if ( buffer.colors.length > 0 ) {

				const colorType = vertexDescriptor.color.type;
				const normalized = ! isFloatType( colorType );

				const ColorClass = getBufferAttributeClass( colorType );
				geometry.setAttribute( 'color', new ColorClass( buffer.colors, 3, normalized ) );

			}

			// custom buffer data

			for ( const customProperty of Object.keys( scope.customPropertyMapping ) ) {

				if ( buffer[ customProperty ].length > 0 ) {

					const CustomClass = getBufferAttributeClass( vertexDescriptor.custom[ customProperty ].type );
					geometry.setAttribute( customProperty, new CustomClass( buffer[ customProperty ], scope.customPropertyMapping[ customProperty ].length ) );

				}

			}

			if ( buffer.faceVertexUvs.length > 0 || buffer.faceVertexColors.length > 0 ) {

				geometry = geometry.toNonIndexed();

				if ( buffer.faceVertexUvs.length > 0 ) {

					const UvClass = getBufferAttributeClass( buffer.descriptors.face.texcoord.type );
					geometry.setAttribute( 'uv', new UvClass( buffer.faceVertexUvs, 2 ) );

				}

				if ( buffer.faceVertexColors.length > 0 ) {

					const colorType = buffer.descriptors.face.color.type;
					const normalized = ! isFloatType( colorType );

					const ColorClass = getBufferAttributeClass( colorType );
					geometry.setAttribute( 'color', new ColorClass( buffer.faceVertexColors, 3, normalized ) );

				}

			}

			geometry.computeBoundingSphere();

			return geometry;

		}

		function handleElement( buffer, elementName, element, attributeDescriptor ) {

			if ( elementName === 'vertex' ) {

				const { position, normal, uv, color } = attributeDescriptor;

				if ( position.usage ) {

					buffer.vertices.push(
						element[ position.names[ 0 ] ],
						element[ position.names[ 1 ] ],
						element[ position.names[ 2 ] ]
					);

				}

				if ( normal.usage ) {

					buffer.normals.push(
						element[ normal.names[ 0 ] ],
						element[ normal.names[ 1 ] ],
						element[ normal.names[ 2 ] ]
					);

				}

				if ( uv.usage ) {

					buffer.uvs.push(
						element[ uv.names[ 0 ] ],
						element[ uv.names[ 1 ] ]
					);

				}

				if ( color.usage ) {

					const scale = getColorScale( color.type );
					const isFloat = isFloatType( color.type );

					// convert to float for color space conversion

					_color.setRGB(
						element[ color.names[ 0 ] ] * scale,
						element[ color.names[ 1 ] ] * scale,
						element[ color.names[ 2 ] ] * scale,
						SRGBColorSpace
					);

					// convert back to original type

					const invScale = 1 / scale;

					buffer.colors.push(
						isFloat ? _color.r : Math.round( _color.r * invScale ),
						isFloat ? _color.g : Math.round( _color.g * invScale ),
						isFloat ? _color.b : Math.round( _color.b * invScale )
					);

				}

				for ( const customProperty of Object.keys( scope.customPropertyMapping ) ) {

					for ( const elementProperty of scope.customPropertyMapping[ customProperty ] ) {

					  buffer[ customProperty ].push( element[ elementProperty ] );

					}

				}

			} else if ( elementName === 'face' ) {

				const vertex_indices = element.vertex_indices || element.vertex_index; // issue #9338
				const texcoord = element.texcoord;

				if ( vertex_indices.length === 3 ) {

					buffer.indices.push( vertex_indices[ 0 ], vertex_indices[ 1 ], vertex_indices[ 2 ] );

					if ( texcoord && texcoord.length === 6 ) {

						buffer.faceVertexUvs.push( texcoord[ 0 ], texcoord[ 1 ] );
						buffer.faceVertexUvs.push( texcoord[ 2 ], texcoord[ 3 ] );
						buffer.faceVertexUvs.push( texcoord[ 4 ], texcoord[ 5 ] );

					}

				} else if ( vertex_indices.length === 4 ) {

					// according to the spec, quads need to be split along a specific rule
					// 4 0 1 2 3 results in 0,1,2 and 0,2,3

					buffer.indices.push( vertex_indices[ 0 ], vertex_indices[ 1 ], vertex_indices[ 2 ] );
					buffer.indices.push( vertex_indices[ 0 ], vertex_indices[ 2 ], vertex_indices[ 3 ] );

					if ( texcoord && texcoord.length === 8 ) {

						buffer.faceVertexUvs.push( texcoord[ 0 ], texcoord[ 1 ] );
						buffer.faceVertexUvs.push( texcoord[ 2 ], texcoord[ 3 ] );
						buffer.faceVertexUvs.push( texcoord[ 4 ], texcoord[ 5 ] );
						buffer.faceVertexUvs.push( texcoord[ 0 ], texcoord[ 1 ] );
						buffer.faceVertexUvs.push( texcoord[ 4 ], texcoord[ 5 ] );
						buffer.faceVertexUvs.push( texcoord[ 6 ], texcoord[ 7 ] );

					}

				}

				// face colors

				const { color } = attributeDescriptor;

				if ( color.usage ) {

					// convert to float for color space conversion

					const scale = getColorScale( color.type );
					const isFloat = isFloatType( color.type );

					_color.setRGB(
						element[ color.names[ 0 ] ] * scale,
						element[ color.names[ 1 ] ] * scale,
						element[ color.names[ 2 ] ] * scale,
						SRGBColorSpace
					);

					// convert back to original type

					const invScale = 1 / scale;

					const r = isFloat ? _color.r : Math.round( _color.r * invScale );
					const g = isFloat ? _color.g : Math.round( _color.g * invScale );
					const b = isFloat ? _color.b : Math.round( _color.b * invScale );

					buffer.faceVertexColors.push( r, g, b );
					buffer.faceVertexColors.push( r, g, b );
					buffer.faceVertexColors.push( r, g, b );

					if ( vertex_indices.length === 4 ) {

						buffer.faceVertexColors.push( r, g, b );
						buffer.faceVertexColors.push( r, g, b );
						buffer.faceVertexColors.push( r, g, b );

					}

				}

			}

		}

		function binaryReadElement( at, properties ) {

			const element = {};
			let read = 0;

			for ( let i = 0; i < properties.length; i ++ ) {

				const property = properties[ i ];
				const valueReader = property.valueReader;

				if ( property.type === 'list' ) {

					const list = [];

					const n = property.countReader.read( at + read );
					read += property.countReader.size;

					for ( let j = 0; j < n; j ++ ) {

						list.push( valueReader.read( at + read ) );
						read += valueReader.size;

					}

					element[ property.name ] = list;

				} else {

					element[ property.name ] = valueReader.read( at + read );
					read += valueReader.size;

				}

			}

			return [ element, read ];

		}

		function setPropertyBinaryReaders( properties, body, little_endian ) {

			function getBinaryReader( dataview, type, little_endian ) {

				switch ( type ) {

					// correspondences for non-specific length types here match rply:
					case 'int8':	case 'char':	return { read: ( at ) => {

						return dataview.getInt8( at );

					}, size: 1 };
					case 'uint8':	case 'uchar':	return { read: ( at ) => {

						return dataview.getUint8( at );

					}, size: 1 };
					case 'int16':	case 'short':	return { read: ( at ) => {

						return dataview.getInt16( at, little_endian );

					}, size: 2 };
					case 'uint16':	case 'ushort':	return { read: ( at ) => {

						return dataview.getUint16( at, little_endian );

					}, size: 2 };
					case 'int32':	case 'int':		return { read: ( at ) => {

						return dataview.getInt32( at, little_endian );

					}, size: 4 };
					case 'uint32':	case 'uint':	return { read: ( at ) => {

						return dataview.getUint32( at, little_endian );

					}, size: 4 };
					case 'float32': case 'float':	return { read: ( at ) => {

						return dataview.getFloat32( at, little_endian );

					}, size: 4 };
					case 'float64': case 'double':	return { read: ( at ) => {

						return dataview.getFloat64( at, little_endian );

					}, size: 8 };

				}

			}

			for ( let i = 0, l = properties.length; i < l; i ++ ) {

				const property = properties[ i ];

				if ( property.type === 'list' ) {

					property.countReader = getBinaryReader( body, property.countType, little_endian );
					property.valueReader = getBinaryReader( body, property.itemType, little_endian );

				} else {

					property.valueReader = getBinaryReader( body, property.type, little_endian );

				}

			}

		}

		// The common layouts are read straight into typed arrays: vertex properties that are not lists, and a list of vertex
		// indices as the faces. Everything else ( custom properties, face colors and texture coordinates, unknown types,
		// data that is too short ) goes to the generic reader, which also reports the errors.

		function getTypedLayout( header, ascii ) {

			if ( Object.keys( scope.customPropertyMapping ).length > 0 ) return null;

			const elements = header.elements;

			let vertex = null;
			let face = null;

			for ( let i = 0; i < elements.length; i ++ ) {

				const element = elements[ i ];

				if ( element.name === 'vertex' ) {

					if ( vertex !== null ) return null;

					vertex = element;

				} else if ( element.name === 'face' ) {

					if ( face !== null ) return null;

					face = element;

				}

				for ( let j = 0; j < element.properties.length; j ++ ) {

					const property = element.properties[ j ];

					if ( property.type === 'list' ) {

						// the counts of the lists are integers

						const countType = getTypeIndex( property.countType );

						if ( countType < 0 || countType > 5 || getTypeIndex( property.itemType ) < 0 ) return null;

					} else if ( getTypeIndex( property.type ) < 0 ) {

						return null;

					}

				}

			}

			const layout = {
				vertex: vertex, face: face, descriptor: null,
				types: [], offsets: [], stride: 0, attributes: null, classes: null,
				countType: - 1, itemType: - 1
			};

			if ( vertex !== null ) {

				const properties = vertex.properties;
				const names = properties.map( property => property.name );

				for ( let i = 0; i < properties.length; i ++ ) {

					// lists and names that two properties share go to the generic reader

					if ( properties[ i ].type === 'list' || names.indexOf( names[ i ] ) !== i ) return null;

					layout.types.push( getTypeIndex( properties[ i ].type ) );
					layout.offsets.push( layout.stride );
					layout.stride += _typeSizes[ layout.types[ i ] ];

				}

				const descriptor = getAttributeDescriptor( properties );
				const descriptors = [ descriptor.position, descriptor.normal, descriptor.uv, descriptor.color ];
				const itemSizes = [ 3, 3, 2, 3 ];

				layout.descriptor = descriptor;
				layout.attributes = [];
				layout.classes = descriptors.map( descriptor => getBufferAttributeClass( descriptor.type ) );

				for ( let i = 0; i < 4; i ++ ) {

					if ( ! descriptors[ i ].usage ) {

						layout.attributes.push( null );
						continue;

					}

					// [ type, item size, the properties of the items ], the items are of one type

					const attribute = [ layout.types[ names.indexOf( descriptors[ i ].names[ 0 ] ) ], itemSizes[ i ] ];

					for ( let k = 0; k < itemSizes[ i ]; k ++ ) {

						const index = names.indexOf( descriptors[ i ].names[ k ] );

						if ( layout.types[ index ] !== attribute[ 0 ] ) return null;

						attribute.push( index );

					}

					layout.attributes.push( attribute );

				}

				// the colors of a text have to be whole numbers of a byte

				if ( ascii && layout.attributes[ 3 ] !== null && layout.attributes[ 3 ][ 0 ] !== 1 ) return null;

			}

			if ( face !== null && face.count > 0 ) {

				const properties = face.properties;

				if ( properties.length !== 1 || properties[ 0 ].type !== 'list' ) return null;
				if ( properties[ 0 ].name !== 'vertex_indices' && properties[ 0 ].name !== 'vertex_index' ) return null;

				layout.countType = getTypeIndex( properties[ 0 ].countType );
				layout.itemType = getTypeIndex( properties[ 0 ].itemType );

				if ( layout.itemType > 5 ) return null;

			}

			return layout;

		}

		// the attributes of the vertices, of the type of their first property

		function createTypedAttributes( layout, count ) {

			const attributes = [ null, null, null, null ];

			if ( layout.vertex === null || count === 0 ) return attributes;

			for ( let i = 0; i < 4; i ++ ) {

				const attribute = layout.attributes[ i ];

				if ( attribute !== null ) {

					attributes[ i ] = new layout.classes[ i ]( count * attribute[ 1 ], attribute[ 1 ], i === 3 && ! isFloatType( layout.descriptor.color.type ) );

				}

			}

			return attributes;

		}

		// the geometry as the generic reader makes it

		function createTypedGeometry( layout, attributes, index ) {

			const geometry = new BufferGeometry();

			if ( index !== null ) geometry.setIndex( index );

			if ( attributes[ 0 ] !== null ) {

				geometry.setAttribute( 'position', attributes[ 0 ] );

			} else {

				const PositionClass = getBufferAttributeClass( layout.descriptor !== null ? layout.descriptor.position.type : 'float32' );
				geometry.setAttribute( 'position', new PositionClass( [], 3 ) );

			}

			if ( attributes[ 1 ] !== null ) geometry.setAttribute( 'normal', attributes[ 1 ] );
			if ( attributes[ 2 ] !== null ) geometry.setAttribute( 'uv', attributes[ 2 ] );

			if ( attributes[ 3 ] !== null ) {

				const colorType = layout.descriptor.color.type;
				const scale = getColorScale( colorType );
				const colors = attributes[ 3 ].array;

				// the 8 bit colors of a large file go through a table instead of the conversion of every value

				const table = layout.attributes[ 3 ][ 0 ] === 1 && colors.length >= 768 ? createColorTable( scale ) : null;

				if ( table !== null ) {

					for ( let i = 0, l = colors.length; i < l; i ++ ) colors[ i ] = table[ colors[ i ] ];

				} else {

					convertColors( colors, scale, isFloatType( colorType ) );

				}

				geometry.setAttribute( 'color', attributes[ 3 ] );

			}

			geometry.computeBoundingSphere();

			return geometry;

		}

		function parseBinaryTyped( view, header, little ) {

			const layout = getTypedLayout( header, false );

			if ( layout === null ) return null;

			const length = view.byteLength;

			let attributes = [ null, null, null, null ];
			let index = null;
			let at = 0;

			for ( let i = 0; i < header.elements.length; i ++ ) {

				const element = header.elements[ i ];
				const count = element.count > 0 ? element.count : 0;

				if ( element === layout.vertex ) {

					const stride = layout.stride;

					if ( at + count * stride > length ) return null;

					attributes = createTypedAttributes( layout, count );

					// block by block, so that the bytes of the vertices are read from the cache

					for ( let start = 0; start < count; start += 1024 ) {

						const block = Math.min( 1024, count - start );

						for ( let j = 0; j < 4; j ++ ) {

							if ( attributes[ j ] === null ) continue;

							const attribute = layout.attributes[ j ];

							for ( let k = 0; k < attribute[ 1 ]; k ++ ) {

								const offset = layout.offsets[ attribute[ 2 + k ] ];

								readColumn( view, attribute[ 0 ], at + start * stride + offset, stride, block, little, attributes[ j ].array, start * attribute[ 1 ] + k, attribute[ 1 ] );

							}

						}

					}

					at += count * stride;

				} else if ( element === layout.face && count > 0 ) {

					const result = readTriangles( view, at, count, layout.countType, layout.itemType, little );

					at = result.at;
					index = result.index;

				} else {

					at = skipElements( view, at, count, element.properties, little );

				}

				if ( at < 0 ) return null;

			}

			return createTypedGeometry( layout, attributes, index );

		}

		// the same for the text of the file, from its bytes

		function parseASCIITyped( bytes, header ) {

			const layout = getTypedLayout( header, true );

			if ( layout === null ) return null;

			let at = findBody( bytes );

			if ( at < 0 ) return null;

			let attributes = [ null, null, null, null ];
			let index = null;

			try {

				for ( let i = 0; i < header.elements.length; i ++ ) {

					const element = header.elements[ i ];
					const count = element.count > 0 ? element.count : 0;

					if ( element === layout.vertex ) {

						// every number takes a byte at least

						if ( count * element.properties.length > bytes.length - at ) return null;

						attributes = createTypedAttributes( layout, count );

						at = readVerticesASCII( bytes, at, count, layout, attributes );

					} else if ( element === layout.face && count > 0 ) {

						const result = readTrianglesASCII( bytes, at, count );

						at = result.at;
						index = result.index;

					} else {

						at = skipElementsASCII( bytes, at, count, element.properties );

					}

					// the text ends before the elements do: the generic reader keeps what it has got

					if ( at < 0 ) return null;

				}

			} catch ( error ) {

				if ( error === _fallback ) return null;

				throw error;

			}

			return createTypedGeometry( layout, attributes, index );

		}

		function parseBinary( data, header ) {

			const little_endian = ( header.format === 'binary_little_endian' );
			const body = new DataView( data, header.headerLength );

			const typed = parseBinaryTyped( body, header, little_endian );

			if ( typed !== null ) return typed;

			const buffer = createBuffer();
			let result, loc = 0;

			for ( let currentElement = 0; currentElement < header.elements.length; currentElement ++ ) {

				const elementDesc = header.elements[ currentElement ];
				const properties = elementDesc.properties;
				const attributeDescriptor = getAttributeDescriptor( properties );
				buffer.descriptors[ elementDesc.name ] = attributeDescriptor;

				setPropertyBinaryReaders( properties, body, little_endian );

				for ( let currentElementCount = 0; currentElementCount < elementDesc.count; currentElementCount ++ ) {

					result = binaryReadElement( loc, properties );
					loc += result[ 1 ];
					const element = result[ 0 ];

					handleElement( buffer, elementDesc.name, element, attributeDescriptor );

				}

			}

			return postProcess( buffer );

		}

		function extractHeaderText( bytes ) {

			let i = 0;
			let cont = true;

			let line = '';
			const lines = [];

			const startLine = new TextDecoder().decode( bytes.subarray( 0, 5 ) );
			const hasCRNL = /^ply\r\n/.test( startLine );

			do {

				const c = String.fromCharCode( bytes[ i ++ ] );

				if ( c !== '\n' && c !== '\r' ) {

					line += c;

				} else {

					if ( line === 'end_header' ) cont = false;
					if ( line !== '' ) {

						lines.push( line );
						line = '';

					}

				}

			} while ( cont && i < bytes.length );

			// ascii section using \r\n as line endings
			if ( hasCRNL === true ) i ++;

			return { headerText: lines.join( '\r' ) + '\r', headerLength: i };

		}

		//

		let geometry;
		const scope = this;

		if ( data instanceof ArrayBuffer ) {

			const bytes = new Uint8Array( data );
			const { headerText, headerLength } = extractHeaderText( bytes );
			const header = parseHeader( headerText, headerLength );

			if ( header.format === 'ascii' ) {

				geometry = parseASCIITyped( bytes, header );

				if ( geometry === null ) {

					const text = new TextDecoder().decode( bytes );

					geometry = parseASCII( text, header );

				}

			} else {

				geometry = parseBinary( data, header );

			}

		} else {

			geometry = parseASCII( data, parseHeader( data ) );

		}

		return geometry;

	}

}

function getTypeIndex( type ) {

	switch ( type ) {

		case 'int8': case 'char': return 0;
		case 'uint8': case 'uchar': return 1;
		case 'int16': case 'short': return 2;
		case 'uint16': case 'ushort': return 3;
		case 'int32': case 'int': return 4;
		case 'uint32': case 'uint': return 5;
		case 'float32': case 'float': return 6;
		case 'float64': case 'double': return 7;

	}

	return - 1;

}

function readValue( view, type, at, little ) {

	switch ( type ) {

		case 0: return view.getInt8( at );
		case 1: return view.getUint8( at );
		case 2: return view.getInt16( at, little );
		case 3: return view.getUint16( at, little );
		case 4: return view.getInt32( at, little );
		case 5: return view.getUint32( at, little );
		case 6: return view.getFloat32( at, little );

	}

	return view.getFloat64( at, little );

}

// reads one property of count elements, that are stride bytes apart, to every step-th value of out from offset

function readColumn( view, type, at, stride, count, little, out, offset, step ) {

	switch ( type ) {

		case 0:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getInt8( at );
			break;

		case 1:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getUint8( at );
			break;

		case 2:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getInt16( at, little );
			break;

		case 3:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getUint16( at, little );
			break;

		case 4:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getInt32( at, little );
			break;

		case 5:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getUint32( at, little );
			break;

		case 6:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getFloat32( at, little );
			break;

		default:

			for ( let i = 0; i < count; i ++, at += stride, offset += step ) out[ offset ] = view.getFloat64( at, little );

	}

}

// Reads the vertex indices of count faces from the byte at. Triangles and quads make triangles ( quads along 0, 1, 2 and 0, 2, 3 ),
// other polygons are left out. Returns the byte after the faces, or -1 when the data is too short, and the attribute of the indices.

function readTriangles( view, at, count, countType, itemType, little ) {

	const length = view.byteLength;
	const countSize = _typeSizes[ countType ];
	const itemSize = _typeSizes[ itemType ];

	// the faces take this many bytes at least

	if ( at + count * countSize > length ) return { at: - 1, index: null };

	// 32 bit items are read as they are, the others by their type

	const wide = itemType === 4 || itemType === 5;

	// the attribute of the indices of a mesh that has only triangles

	const attribute = new Uint32BufferAttribute( 3 * count, 1 );

	let indices = attribute.array;
	let w = 0;

	for ( let i = 0; i < count; i ++ ) {

		if ( at + countSize > length ) return { at: - 1, index: null };

		const items = countType === 1 ? view.getUint8( at ) : readValue( view, countType, at, little );

		at += countSize;

		// a negative count is an empty list

		if ( items > 0 ) {

			const end = at + items * itemSize;

			if ( end > length ) return { at: - 1, index: null };

			if ( items === 3 || items === 4 ) {

				if ( w + 3 * ( items - 2 ) > indices.length ) {

					const grown = new Uint32Array( indices.length * 2 + 6 );
					grown.set( indices );
					indices = grown;

				}

				const a = wide ? view.getUint32( at, little ) : readValue( view, itemType, at, little );
				const b = wide ? view.getUint32( at + itemSize, little ) : readValue( view, itemType, at + itemSize, little );
				const c = wide ? view.getUint32( at + 2 * itemSize, little ) : readValue( view, itemType, at + 2 * itemSize, little );

				indices[ w ++ ] = a;
				indices[ w ++ ] = b;
				indices[ w ++ ] = c;

				if ( items === 4 ) {

					const d = wide ? view.getUint32( at + 3 * itemSize, little ) : readValue( view, itemType, at + 3 * itemSize, little );

					indices[ w ++ ] = a;
					indices[ w ++ ] = c;
					indices[ w ++ ] = d;

				}

			}

			at = end;

		}

	}

	// 16 bits are enough for the indices when none is 65535 or more, as arrayNeedsUint32() finds them ( the signed types are signed )

	const signed = itemType === 0 || itemType === 2 || itemType === 4;

	let needs32 = false;

	for ( let i = w - 1; i >= 0; i -- ) {

		if ( ( signed ? indices[ i ] | 0 : indices[ i ] ) >= 65535 ) {

			needs32 = true;
			break;

		}

	}

	return { at: at, index: createIndex( attribute, indices, w, needs32 ) };

}

// The attribute of the indices that were read: the one that they were read into when it is full and has 32 bits.

function createIndex( attribute, indices, length, needs32 ) {

	if ( length === 0 ) return null;

	if ( needs32 && indices === attribute.array && length === indices.length ) return attribute;

	const IndexClass = needs32 ? Uint32BufferAttribute : Uint16BufferAttribute;

	return new IndexClass( indices.subarray( 0, length ), 1 );

}

// Returns the byte after count elements that are not used, or -1 when the data is too short.

function skipElements( view, at, count, properties, little ) {

	const length = view.byteLength;
	const n = properties.length;

	if ( n === 0 ) return at;

	const sizes = [];
	const countTypes = [];
	const itemSizes = [];

	for ( let i = 0; i < n; i ++ ) {

		const property = properties[ i ];

		if ( property.type === 'list' ) {

			countTypes.push( getTypeIndex( property.countType ) );
			itemSizes.push( _typeSizes[ getTypeIndex( property.itemType ) ] );
			sizes.push( _typeSizes[ countTypes[ i ] ] );

		} else {

			countTypes.push( - 1 );
			itemSizes.push( 0 );
			sizes.push( _typeSizes[ getTypeIndex( property.type ) ] );

		}

	}

	for ( let i = 0; i < count; i ++ ) {

		for ( let p = 0; p < n; p ++ ) {

			if ( countTypes[ p ] === - 1 ) {

				at += sizes[ p ];

			} else {

				if ( at + sizes[ p ] > length ) return - 1;

				const items = readValue( view, countTypes[ p ], at, little );

				// a negative count is an empty list

				at += sizes[ p ] + ( items > 0 ? items * itemSizes[ p ] : 0 );

			}

			if ( at > length ) return - 1;

		}

	}

	return at;

}

// The numbers of a text are read from its bytes. The spaces are those that the generic reader splits at, of the ASCII range: a byte
// of 128 or more can be a space of Unicode, and sends the file to the generic reader ( by throwing _fallback ).

const _powers = [ 1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 ];
const _fallback = {};

// the byte after the number that was read last, or -1 when the text has ended

let _next = 0;

function isSpace( c ) {

	return c === 32 || ( c >= 9 && c <= 13 );

}

// the token from the byte at, as the string that the generic reader gets from its split

function readToken( bytes, at, end ) {

	let token = '';

	for ( ; at < end && ! isSpace( bytes[ at ] ); at ++ ) {

		if ( bytes[ at ] > 127 ) throw _fallback;

		token += String.fromCharCode( bytes[ at ] );

	}

	_next = at;

	return token;

}

// Reads the token from the byte at like parseInt(). Whole numbers of up to 15 digits, with a fraction that is cut off, are read
// as they are, everything else by parseInt().

function readInteger( bytes, at, end ) {

	const start = at;

	let negative = false;
	let value = 0;

	if ( bytes[ at ] === 45 || bytes[ at ] === 43 ) {

		negative = bytes[ at ] === 45;
		at ++;

	}

	const first = at;

	for ( ; at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57; at ++ ) value = value * 10 + bytes[ at ] - 48;

	if ( at > first && at - first <= 15 ) {

		if ( at < end && bytes[ at ] === 46 ) {

			at ++;

			while ( at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57 ) at ++;

		}

		if ( at === end || isSpace( bytes[ at ] ) ) {

			_next = at;

			return negative ? - value : value;

		}

	}

	return parseInt( readToken( bytes, start, end ) );

}

// Reads the token from the byte at like parseFloat(). Decimal numbers of up to 15 digits and a power of ten that is exact, are
// one multiplication or division of two exact numbers, which is the number that parseFloat() finds. Everything else is read by it.

function readFloat( bytes, at, end ) {

	const start = at;

	let negative = false;
	let mantissa = 0;
	let digits = 0;
	let exponent = 0;
	let any = false;

	if ( bytes[ at ] === 45 || bytes[ at ] === 43 ) {

		negative = bytes[ at ] === 45;
		at ++;

	}

	for ( ; at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57; at ++ ) {

		mantissa = mantissa * 10 + bytes[ at ] - 48;
		if ( mantissa !== 0 ) digits ++;
		any = true;

	}

	if ( at < end && bytes[ at ] === 46 ) {

		for ( at ++; at < end && bytes[ at ] >= 48 && bytes[ at ] <= 57; at ++ ) {

			mantissa = mantissa * 10 + bytes[ at ] - 48;
			if ( mantissa !== 0 ) digits ++;
			exponent --;
			any = true;

		}

	}

	if ( any && at < end && ( bytes[ at ] === 101 || bytes[ at ] === 69 ) ) {

		let p = at + 1;
		let power = 0;
		let negativePower = false;

		if ( p < end && ( bytes[ p ] === 45 || bytes[ p ] === 43 ) ) {

			negativePower = bytes[ p ] === 45;
			p ++;

		}

		const first = p;

		for ( ; p < end && p - first < 4 && bytes[ p ] >= 48 && bytes[ p ] <= 57; p ++ ) power = power * 10 + bytes[ p ] - 48;

		// without digits it is no exponent

		if ( p > first ) {

			exponent += negativePower ? - power : power;
			at = p;

		}

	}

	if ( any && digits <= 15 && exponent >= - 22 && exponent <= 22 && ( at === end || isSpace( bytes[ at ] ) ) ) {

		_next = at;

		const value = exponent < 0 ? mantissa / _powers[ - exponent ] : mantissa * _powers[ exponent ];

		return negative ? - value : value;

	}

	return parseFloat( readToken( bytes, start, end ) );

}

// the number of the next token, or -1 in _next when the text has ended

function nextInteger( bytes, at, end ) {

	while ( at < end && isSpace( bytes[ at ] ) ) at ++;

	if ( at === end ) {

		_next = - 1;

		return 0;

	}

	return readInteger( bytes, at, end );

}

function nextFloat( bytes, at, end ) {

	while ( at < end && isSpace( bytes[ at ] ) ) at ++;

	if ( at === end ) {

		_next = - 1;

		return 0;

	}

	return readFloat( bytes, at, end );

}

// the byte after the next token, or -1 when the text has ended

function skipToken( bytes, at, end ) {

	while ( at < end && isSpace( bytes[ at ] ) ) at ++;

	if ( at === end ) return - 1;

	for ( ; at < end && ! isSpace( bytes[ at ] ); at ++ ) {

		if ( bytes[ at ] > 127 ) throw _fallback;

	}

	return at;

}

// The first byte of the body: the first one that is no space after the first end_header that a space follows ( the generic reader
// finds the body with a regular expression ), or -1.

function findBody( bytes ) {

	const end = bytes.length;

	for ( let i = 0; i + 10 < end; i ++ ) {

		if ( bytes[ i ] === 101 && bytes[ i + 1 ] === 110 && bytes[ i + 2 ] === 100 && bytes[ i + 3 ] === 95 && bytes[ i + 4 ] === 104 &&
			bytes[ i + 5 ] === 101 && bytes[ i + 6 ] === 97 && bytes[ i + 7 ] === 100 && bytes[ i + 8 ] === 101 && bytes[ i + 9 ] === 114 &&
			isSpace( bytes[ i + 10 ] ) ) {

			let at = i + 10;

			while ( at < end && isSpace( bytes[ at ] ) ) at ++;

			// a byte of 128 or more could be a space of Unicode

			if ( at < end ) return bytes[ at ] > 127 ? - 1 : at;

		}

	}

	return - 1;

}

// Reads count vertices from the bytes into the attributes. Returns the byte after them, or -1 when the text ends first.

function readVerticesASCII( bytes, at, count, layout, attributes ) {

	const end = bytes.length;
	const n = layout.types.length;

	// where the number of every property goes

	const integers = [];
	const targets = [];
	const steps = [];
	const slots = [];
	const colors = [];

	for ( let p = 0; p < n; p ++ ) {

		integers.push( layout.types[ p ] < 6 );
		targets.push( null );
		steps.push( 0 );
		slots.push( 0 );
		colors.push( false );

	}

	for ( let j = 0; j < 4; j ++ ) {

		if ( attributes[ j ] === null ) continue;

		const attribute = layout.attributes[ j ];

		for ( let k = 0; k < attribute[ 1 ]; k ++ ) {

			const p = attribute[ 2 + k ];

			targets[ p ] = attributes[ j ].array;
			steps[ p ] = attribute[ 1 ];
			slots[ p ] = k;
			colors[ p ] = j === 3;

		}

	}

	for ( let i = 0; i < count; i ++ ) {

		for ( let p = 0; p < n; p ++ ) {

			const value = integers[ p ] ? nextInteger( bytes, at, end ) : nextFloat( bytes, at, end );

			at = _next;

			if ( at < 0 ) return - 1;

			if ( targets[ p ] !== null ) {

				// a color that is no byte goes to the generic reader

				if ( colors[ p ] && ! ( value >= 0 && value <= 255 ) ) throw _fallback;

				targets[ p ][ i * steps[ p ] + slots[ p ] ] = value;

			}

		}

	}

	return at;

}

// Reads the vertex indices of count faces from the bytes like readTriangles().

function readTrianglesASCII( bytes, at, count ) {

	const end = bytes.length;

	// every face takes a byte at least

	if ( count > end - at ) return { at: - 1, index: null };

	const attribute = new Uint32BufferAttribute( 3 * count, 1 );

	let indices = attribute.array;
	let w = 0;
	let needs32 = false;

	for ( let i = 0; i < count; i ++ ) {

		const items = nextInteger( bytes, at, end );

		at = _next;

		if ( at < 0 ) return { at: - 1, index: null };

		if ( items === 3 || items === 4 ) {

			const a = nextInteger( bytes, at, end );
			at = _next;
			if ( at < 0 ) return { at: - 1, index: null };

			const b = nextInteger( bytes, at, end );
			at = _next;
			if ( at < 0 ) return { at: - 1, index: null };

			const c = nextInteger( bytes, at, end );
			at = _next;
			if ( at < 0 ) return { at: - 1, index: null };

			if ( w + 3 * ( items - 2 ) > indices.length ) {

				const grown = new Uint32Array( indices.length * 2 + 6 );
				grown.set( indices );
				indices = grown;

			}

			indices[ w ++ ] = a;
			indices[ w ++ ] = b;
			indices[ w ++ ] = c;

			if ( a >= 65535 || b >= 65535 || c >= 65535 ) needs32 = true;

			if ( items === 4 ) {

				const d = nextInteger( bytes, at, end );
				at = _next;
				if ( at < 0 ) return { at: - 1, index: null };

				indices[ w ++ ] = a;
				indices[ w ++ ] = c;
				indices[ w ++ ] = d;

				if ( d >= 65535 ) needs32 = true;

			}

		} else {

			// the indices of the other polygons are left out

			for ( let j = 0; j < items; j ++ ) {

				at = skipToken( bytes, at, end );

				if ( at < 0 ) return { at: - 1, index: null };

			}

		}

	}

	return { at: at, index: createIndex( attribute, indices, w, needs32 ) };

}

// Returns the byte after count elements that are not used, or -1 when the text ends first.

function skipElementsASCII( bytes, at, count, properties ) {

	const end = bytes.length;

	if ( properties.length === 0 ) return at;

	for ( let i = 0; i < count; i ++ ) {

		for ( let p = 0; p < properties.length; p ++ ) {

			if ( properties[ p ].type === 'list' ) {

				const items = nextInteger( bytes, at, end );

				at = _next;

				if ( at < 0 ) return - 1;

				for ( let j = 0; j < items; j ++ ) {

					at = skipToken( bytes, at, end );

					if ( at < 0 ) return - 1;

				}

			} else {

				at = skipToken( bytes, at, end );

				if ( at < 0 ) return - 1;

			}

		}

	}

	return at;

}

// Converts the colors from sRGB to the working color space in place, and back to the type of the file.

function convertColors( colors, scale, isFloat ) {

	const invScale = 1 / scale;

	for ( let i = 0, l = colors.length; i < l; i += 3 ) {

		_color.setRGB( colors[ i ] * scale, colors[ i + 1 ] * scale, colors[ i + 2 ] * scale, SRGBColorSpace );

		colors[ i ] = isFloat ? _color.r : Math.round( _color.r * invScale );
		colors[ i + 1 ] = isFloat ? _color.g : Math.round( _color.g * invScale );
		colors[ i + 2 ] = isFloat ? _color.b : Math.round( _color.b * invScale );

	}

}

// The result of convertColors() for every value of an 8 bit channel, or null when the conversion mixes the channels
// ( a working color space with other primaries ), which a table of one channel cannot describe.

function createColorTable( scale ) {

	const invScale = 1 / scale;
	const values = new Float64Array( 256 );

	for ( let i = 0; i < 256; i ++ ) {

		_color.setRGB( i * scale, i * scale, i * scale, SRGBColorSpace );

		values[ i ] = Math.round( _color.r * invScale );

	}

	for ( let i = 0; i < _colorProbes.length; i ++ ) {

		const [ r, g, b ] = _colorProbes[ i ];

		_color.setRGB( r * scale, g * scale, b * scale, SRGBColorSpace );

		if ( Math.round( _color.r * invScale ) !== values[ r ] ||
			Math.round( _color.g * invScale ) !== values[ g ] ||
			Math.round( _color.b * invScale ) !== values[ b ] ) return null;

	}

	return new Uint8Array( values );

}

class Float64BufferAttribute extends BufferAttribute {

	constructor( array, itemSize, normalized ) {

		super( new Float64Array( array ), itemSize, normalized );

	}

}

class ArrayStream {

	constructor( arr ) {

		this.arr = arr;
		this.i = 0;

	}

	empty() {

		return this.i >= this.arr.length;

	}

	next() {

		return this.arr[ this.i ++ ];

	}

}

export { PLYLoader };
