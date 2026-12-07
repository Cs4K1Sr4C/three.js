import { Cache, LoadingManager } from 'three';
import { USDLoader } from '../../../../examples/jsm/loaders/USDLoader.js';
import { USDComposer, SpecType } from '../../../../examples/jsm/loaders/usd/USDComposer.js';
import { USDAParser } from '../../../../examples/jsm/loaders/usd/USDAParser.js';
import { USDCParser } from '../../../../examples/jsm/loaders/usd/USDCParser.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'USDLoader', () => {

			QUnit.test( 'textures inherit CORS, resolve URLs once, and use the loading manager and image cache', async ( assert ) => {

				const url = '/examples/textures/uv_grid_opengl.jpg?usd-loader-settings';
				const manager = new LoadingManager();
				let completed = 0;
				manager.onLoad = () => completed ++;
				manager.setURLModifier( ( requestedURL ) => {

					assert.strictEqual( requestedURL, 'textures/image.png', 'The URL modifier receives the unresolved texture URL once per load.' );
					return url;

				} );
				const enabled = Cache.enabled;
				Cache.enabled = true;

				try {

					const composer = new USDComposer( manager );
					composer.imageLoader.setCrossOrigin( 'use-credentials' );
					const texture = composer._createTextureFromData( 'textures/image.png', null, null );
					await Promise.all( composer.texturePromises );

					assert.ok( texture.image.naturalWidth > 0 );
					assert.strictEqual( texture.image.crossOrigin, 'use-credentials' );
					assert.strictEqual( completed, 1, 'The loading manager observes texture completion.' );
					assert.strictEqual( Cache.get( `image:${ url }` ), texture.image, 'The image participates in the shared cache.' );

					const secondComposer = new USDComposer( manager );
					secondComposer.imageLoader.setCrossOrigin( 'use-credentials' );
					const secondTexture = secondComposer._createTextureFromData( 'textures/image.png', null, null );
					await Promise.all( secondComposer.texturePromises );
					assert.strictEqual( secondTexture.image, texture.image, 'Repeated texture loads reuse the cached image.' );
					assert.strictEqual( completed, 2, 'Cached loads also notify the loading manager.' );

				} finally {

					Cache.remove( `image:${ url }` );
					Cache.enabled = enabled;

				}

			} );

			QUnit.test( 'strips USDA block comments', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._stripBlockComments( '/* x */a/* y */b/**/c' ), 'abc', 'Multiple and empty comments are removed.' );
				assert.strictEqual( parser._stripBlockComments( 'a */ b /*/ c */ d' ), 'a */ b  d', 'A stray closer is kept and the closer search starts after the opener.' );
				assert.strictEqual( parser._stripBlockComments( 'a /* unclosed' ), 'a ', 'An unclosed comment extends to the end.' );
				assert.strictEqual( parser._stripBlockComments( 'a = "x /* y" /* c */b' ), 'a = "x /* y" b', 'A /* inside a string is text.' );
				assert.strictEqual( parser._stripBlockComments( 'a = "x" # y\nb = [1, 2]' ), 'a = "x" # y\nb = [1, 2]', 'A text without comments is kept.' );

			} );

			QUnit.test( 'collapses USDA triple-quoted strings into single lines', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._collapseTripleQuotedStrings( 'b = \'\'\'x\r\ny\'\'\' c = """z"""' ), 'b = \'\'\'x\\ny\'\'\' c = """z"""', 'Both quote types are collapsed, removing \\r and escaping \\n.' );
				assert.strictEqual( parser._collapseTripleQuotedStrings( 'c = """ it\'s \'\'\' inside """' ), 'c = """ it\'s \'\'\' inside """', 'The other quote type does not close the string.' );
				assert.strictEqual( parser._collapseTripleQuotedStrings( 'd = """unclosed\nend' ), 'd = """unclosed\\nend', 'An unclosed string extends to the end.' );

			} );

			QUnit.test( 'strips USDA inline comments', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._stripInlineComment( 'a = 1' ), 'a = 1', 'A line without # is kept.' );
				assert.strictEqual( parser._stripInlineComment( 'a = 1  # c' ), 'a = 1', 'A comment and the space in front of it are removed.' );
				assert.strictEqual( parser._stripInlineComment( 'a = "x # y" # c' ), 'a = "x # y"', 'A # inside a string is text.' );
				assert.strictEqual( parser._stripInlineComment( '  #usda 1.0' ), '  #usda 1.0', 'The header is kept.' );

			} );

			QUnit.test( 'reads the same arrays from one line and from several lines', ( assert ) => {

				const lines = '#usda 1.0\ndef Mesh "M"\n{\n\tint[] counts = [4]\n\tint[] indices = [0, 1, 2, 3]\n\tpoint3f[] points = [(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)] # four corners\n}';

				const several = '#usda 1.0\ndef Mesh "M"\n{\n\tint[] counts = [4]\n\tint[] indices = [\n\t\t0, 1,\n\t\t2, 3 # last\n\t]\n\tpoint3f[] points = [\n\t\t(0, 0, 0), (1, 0, 0), # bottom\n\t\t(1, 1, 0),\n\t\t(0, 1, 0)\n\t]\n}';

				for ( const usda of [ lines, several ] ) {

					const { specsByPath } = new USDAParser().parseData( usda );

					assert.deepEqual( specsByPath[ '/M.counts' ].fields.default, [ 4 ], 'The array of one number is read.' );
					assert.deepEqual( specsByPath[ '/M.indices' ].fields.default, [ 0, 1, 2, 3 ], 'The indices are read.' );
					assert.deepEqual( specsByPath[ '/M.points' ].fields.default, [ 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0 ], 'The points are read, without the comments.' );

				}

			} );

			QUnit.test( 'reads the USDC string table after its count prefix', ( assert ) => {

				const parser = new USDCParser();
				const stringIndices = [ 4, 7, 9 ];
				let readIndex = 0;
				let seekOffset = null;

				parser.sections = { STRINGS: { start: 32, size: 20 } };
				parser.reader = {
					seek( offset ) {

						seekOffset = offset;

					},
					readUint64() {

						return stringIndices.length;

					},
					readUint32() {

						return stringIndices[ readIndex ++ ];

					}
				};

				parser._readStrings();

				assert.strictEqual( seekOffset, 32, 'The string section start is used.' );
				assert.deepEqual( parser.strings, stringIndices, 'Only string indices after the count are read.' );

			} );

			QUnit.test( 'resolves inherited material bindings by strength', ( assert ) => {

				const composer = new USDComposer();
				const parentBinding = {
					specType: SpecType.Relationship,
					fields: {
						bindMaterialAs: 'strongerThanDescendants',
						targetPaths: [ '/Root/Materials/Green' ]
					}
				};

				composer.externalVariantSelections = {};
				composer.specsByPath = {
					'/Root': {
						specType: SpecType.Prim,
						fields: {
							typeName: 'Xform',
							variantSelection: { Material: 'Green' },
							variantSetChildren: [ 'Material' ]
						}
					},
					'/Root/{Material=Green}/Parent.material:binding': parentBinding,
					'/Root/Parent/Mesh.material:binding': {
						specType: SpecType.Relationship,
						fields: {
							bindMaterialAs: 'weakerThanDescendants',
							targetPaths: [ '/Root/Materials/White' ]
						}
					}
				};

				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/Green',
					'A stronger inherited variant binding overrides the descendant binding.'
				);

				parentBinding.fields.bindMaterialAs = 'weakerThanDescendants';
				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/White',
					'A descendant binding overrides a weaker inherited binding.'
				);

			} );

			QUnit.test( 'reads USDA material binding strength metadata', ( assert ) => {

				const usda = `#usda 1.0

def Xform "Root"
{
	def Xform "Parent"
	{
		rel material:binding = </Root/Materials/Green> (
			bindMaterialAs = "strongerThanDescendants"
		)

		def Mesh "Mesh"
		{
			rel material:binding = </Root/Materials/White> (
				bindMaterialAs = "weakerThanDescendants"
			)
		}
	}
}`;

				const parsedData = new USDAParser().parseData( usda );
				const parentBinding = parsedData.specsByPath[ '/Root/Parent.material:binding' ];
				const childBinding = parsedData.specsByPath[ '/Root/Parent/Mesh.material:binding' ];

				assert.strictEqual(
					parentBinding.fields.bindMaterialAs,
					'strongerThanDescendants',
					'The parent relationship preserves stronger binding metadata.'
				);
				assert.strictEqual(
					childBinding.fields.bindMaterialAs,
					'weakerThanDescendants',
					'The child relationship preserves weaker binding metadata.'
				);

				const composer = new USDComposer();
				composer.externalVariantSelections = {};
				composer.specsByPath = parsedData.specsByPath;

				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/Green',
					'A stronger USDA parent binding overrides the descendant binding.'
				);

				parentBinding.fields.bindMaterialAs = 'weakerThanDescendants';
				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/White',
					'A USDA descendant binding overrides a weaker parent binding.'
				);

			} );

			QUnit.test( 'resolves connected asset inputs before fallback values', ( assert ) => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
)

def Xform "Root"
{
	def Material "PlaneMaterial"
	{
		asset inputs:baseColorTexture = @base-color.png@
		token outputs:surface.connect = </Root/PlaneMaterial/PreviewSurface.outputs:surface>

		def Shader "BaseColor"
		{
			uniform token info:id = "UsdUVTexture"
			asset inputs:file = @fallback-orm.png@
			asset inputs:file.connect = </Root/PlaneMaterial.inputs:baseColorTexture>
			float3 outputs:rgb
		}

		def Shader "PreviewSurface"
		{
			uniform token info:id = "UsdPreviewSurface"
			color3f inputs:diffuseColor.connect = </Root/PlaneMaterial/BaseColor.outputs:rgb>
			token outputs:surface
		}
	}

	def Cube "Plane"
	{
		rel material:binding = </Root/PlaneMaterial>
	}
}`;

				const requestedURLs = [];
				const manager = new LoadingManager();
				manager.setURLModifier( ( url ) => {

					requestedURLs.push( url );
					return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

				} );

				new USDLoader( manager ).parse( usda );

				assert.deepEqual(
					requestedURLs,
					[ 'base-color.png' ],
					'The connected material input overrides the texture node fallback.'
				);

			} );

			QUnit.test( 'interprets USD color3f material inputs as linear', ( assert ) => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
)

def Xform "Root"
{
	def Material "Material"
	{
		token outputs:surface.connect = </Root/Material/PreviewSurface.outputs:surface>

		def Shader "PreviewSurface"
		{
			uniform token info:id = "UsdPreviewSurface"
			color3f inputs:diffuseColor = (0.18, 0.18, 0.18)
			color3f inputs:emissiveColor = (0.18, 0.18, 0.18)
			token outputs:surface
		}
	}

	def Cube "Mesh"
	{
		rel material:binding = </Root/Material>
	}
}`;

				const scene = new USDLoader().parse( usda );
				const mesh = scene.getObjectByName( 'Mesh' );

				assert.closeTo( mesh.material.color.r, 0.18, 0.000001, 'Diffuse color is kept in linear Rec.709.' );
				assert.closeTo( mesh.material.emissive.r, 0.18, 0.000001, 'Emissive color is kept in linear Rec.709.' );

			} );

			QUnit.test( 'reads arrays of tuples like JSON does', ( assert ) => {

				const parser = new USDAParser();

				// The numbers the way exporters write them, with the sign of zero, the exponents and more than 15 digits
				const numbers = [
					'0', '-0', '1', '-1', '10', '0.5', '-0.25', '0.000001', '123456.789012', '1e5', '1E-5', '1.5e+3', '-2.5E-3',
					'3.4028235e38', '1.17549435e-38', '0.033104766565152086', '123456789012345', '1234567890123456789', '9007199254740993',
					'1e22', '1e23', '1e-23', '1e308', '1e309', '5e-324', '0.30000000000000004', '4.656612875245797e-10', '100000000000000000000'
				];

				// and 3000 more, from 1 to 17 digits, with exponents from -30 to 30
				let seed = 1;
				const random = () => ( seed = seed * 16807 % 2147483647 ) / 2147483647;

				for ( let i = 0; i < 3000; i ++ ) {

					numbers.push( ( ( random() - 0.5 ) * Math.pow( 10, Math.floor( random() * 60 ) - 30 ) ).toPrecision( 1 + Math.floor( random() * 17 ) ) );

				}

				const tuples = [];

				for ( let i = 0; i < numbers.length; i += 3 ) {

					tuples.push( '(' + [ numbers[ i ], numbers[ i + 1 ] || '0', numbers[ i + 2 ] || '0' ].join( ', ' ) + ')' );

				}

				for ( const separator of [ ', ', ',', ' , ', ',\n\t' ] ) {

					const text = '[' + tuples.join( separator ) + ']';
					const expected = JSON.parse( text.replace( /\(/g, '[' ).replace( /\)/g, ']' ) ).flat();
					const values = parser._parseAttributeValue( 'point3f[]', text );

					assert.strictEqual( values.length, expected.length, 'One number is read for every number of the tuples.' );
					assert.deepEqual( values.filter( ( value, i ) => ! Object.is( value, expected[ i ] ) ), [], 'Every number is the one JSON gives, -0 included.' );

				}

				assert.deepEqual( parser._parseAttributeValue( 'point3f[]', '[ ( 1 , 2 , 3 ) ]' ), [ 1, 2, 3 ], 'Spaces in a tuple are allowed.' );
				assert.deepEqual( parser._parseAttributeValue( 'point3f[]', '[(1, 2, 3), (4, 5, 6)],' ), [ 1, 2, 3, 4, 5, 6 ], 'A comma behind the array is ignored.' );
				assert.deepEqual( parser._parseAttributeValue( 'point3f[]', '[]' ), [], 'An empty array is read.' );

			} );

			QUnit.test( 'reads quaternions, matrices and time samples of arrays of tuples', ( assert ) => {

				const usda = `#usda 1.0

def Xform "Root"
{
	quatf[] orientations = [(1, 0, 0, 0), (0.5, 0.25, 0.125, 0.0625)]
	matrix4d[] xforms = [( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (5, 6, 7, 1) )]
	point3f[] points.timeSamples = {
		0: [(0, 0, 0), (1, 1, 1)],
		2.5: [(0, 0, 1), (1, 1, 2)],
	}
}`;

				const { specsByPath } = new USDAParser().parseData( usda );

				assert.deepEqual( specsByPath[ '/Root.orientations' ].fields.default, [ 0, 0, 0, 1, 0.25, 0.125, 0.0625, 0.5 ], 'Quaternions are reordered from (w, x, y, z) to (x, y, z, w).' );
				assert.deepEqual( specsByPath[ '/Root.xforms' ].fields.default, [[ 1, 0, 0, 0 ], [ 0, 1, 0, 0 ], [ 0, 0, 1, 0 ], [ 5, 6, 7, 1 ]], 'A matrix is an array of its rows, as before.' );
				assert.deepEqual( specsByPath[ '/Root.points' ].fields.timeSamples.values, [[ 0, 0, 0, 1, 1, 1 ], [ 0, 0, 1, 1, 1, 2 ]], 'Every time sample is a flat array.' );

			} );

			QUnit.test( 'uses timeCodesPerSecond for USDA animation timing', ( assert ) => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
	framesPerSecond = 24
	timeCodesPerSecond = 60
)

def Xform "Root"
{
	def Xform "Animated"
	{
		float3 xformOp:translate = (0, 0, 0)
		float3 xformOp:translate.timeSamples = {
			0: (0, 0, 0),
			60: (1, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}`;

				const loader = new USDLoader();
				const scene = loader.parse( usda );
				const clip = scene.animations[ 0 ];
				const track = clip.tracks[ 0 ];

				assert.strictEqual( scene.animations.length, 1, 'One animation clip is created.' );
				assert.strictEqual( clip.name, 'TransformAnimation', 'Transform animation is created.' );
				assert.closeTo( clip.duration, 1, 0.000001, 'Animation duration uses timeCodesPerSecond.' );
				assert.strictEqual( track.name, 'Animated.position', 'Track targets the animated Xform.' );
				assert.deepEqual(
					Array.from( track.times ),
					[ 0, 1 ],
					'Time samples are converted to seconds.'
				);

			} );

			QUnit.test( 'keeps USDA time samples at negative time codes', ( assert ) => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
	timeCodesPerSecond = 10
	startTimeCode = -10
	endTimeCode = 10
)

def Xform "Root"
{
	def Xform "Animated"
	{
		float3 xformOp:translate.timeSamples = {
			-10: (0, 0, 0),
			-2.5: (1, 0, 0),
			10: (2, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}`;

				const { specsByPath } = new USDAParser().parseData( usda );

				assert.deepEqual(
					specsByPath[ '/Root/Animated.xformOp:translate' ].fields.timeSamples.times,
					[ - 10, - 2.5, 10 ],
					'Negative time codes are kept.'
				);

				const track = new USDLoader().parse( usda ).animations[ 0 ].tracks[ 0 ];

				assert.deepEqual(
					Array.from( track.times ),
					[ - 1, - 0.25, 1 ],
					'Every time sample becomes a keyframe.'
				);

			} );

			QUnit.test( 'applies displayColor and displayOpacity to geometric primitives', ( assert ) => {

				const usda = `#usda 1.0

def Xform "Root"
{
	def Cube "Box"
	{
		double size = 1
		color3f[] primvars:displayColor = [(0.25, 0.5, 0.75)]
		float[] primvars:displayOpacity = [0.5]
	}

	def Cylinder "Can"
	{
		color3f[] primvars:displayColor = [(1, 0, 0)]
	}
}`;

				const group = new USDLoader().parse( usda );
				const box = group.getObjectByName( 'Box' );
				const can = group.getObjectByName( 'Can' );

				assert.deepEqual( box.material.color.toArray(), [ 0.25, 0.5, 0.75 ], 'A Cube takes its displayColor.' );
				assert.strictEqual( box.material.opacity, 0.5, 'A Cube takes its displayOpacity.' );
				assert.ok( box.material.transparent, 'A Cube with displayOpacity below 1 is transparent.' );
				assert.deepEqual( can.material.color.toArray(), [ 1, 0, 0 ], 'A Cylinder takes its displayColor.' );

			} );

			QUnit.test( 'reads normals authored per vertex, per face-vertex, per face and per mesh', ( assert ) => {

				// a triangle (face 0) and a quad (face 1), triangulated to 3 + 6 corners
				const usda = ( normals, interpolation, subsets = '' ) => `#usda 1.0

def Mesh "Mesh"
{
	int[] faceVertexCounts = [3, 4]
	int[] faceVertexIndices = [0, 1, 2, 0, 2, 3, 4]
	point3f[] points = [(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0), (0, 2, 0)]
	normal3f[] normals = [${ normals }] (
		interpolation = "${ interpolation }"
	)
	uniform token subdivisionScheme = "none"
${ subsets }
}`;

				const read = ( text ) => {

					const mesh = new USDLoader().parse( text ).getObjectByName( 'Mesh' );
					return { mesh, normals: Array.from( mesh.geometry.getAttribute( 'normal' ).array ) };

				};

				const repeat = ( n, count ) => Array.from( { length: count }, () => n ).flat();

				const up = [ 0, 0, 1 ];
				const right = [ 1, 0, 0 ];
				const top = [ 0, 1, 0 ];

				// per vertex: 5 normals, indexed by the vertices of the corners
				let result = read( usda( '(0, 0, 1), (0, 1, 0), (1, 0, 0), (0, 0, -1), (0, -1, 0)', 'vertex' ) );
				assert.deepEqual( result.normals, [ 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, - 1, 0, 0, 1, 0, 0, - 1, 0, - 1, 0 ], 'Vertex normals are indexed by the vertices.' );

				// per face-vertex: 7 normals, one for every corner of the polygons
				result = read( usda( '(0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 1, 0), (0, 1, 0), (0, 1, 0), (0, 1, 0)', 'faceVarying' ) );
				assert.deepEqual( result.normals, [ ...repeat( up, 3 ), ...repeat( top, 6 ) ], 'Face-vertex normals follow the triangulation.' );

				// per face: 2 normals, shared by all triangles of a face
				result = read( usda( '(0, 0, 1), (0, 1, 0)', 'uniform' ) );
				assert.deepEqual( result.normals, [ ...repeat( up, 3 ), ...repeat( top, 6 ) ], 'A normal per face is used by all triangles of the face.' );
				assert.notOk( result.mesh.material.flatShading, 'Authored normals are not replaced by flat shading.' );

				// per mesh: 1 normal
				result = read( usda( '(1, 0, 0)', 'constant' ) );
				assert.deepEqual( result.normals, repeat( right, 9 ), 'A constant normal is used by all triangles.' );

				// the triangles are sorted by subset, the normals follow them
				const subsets = `
	def GeomSubset "Quad"
	{
		uniform token elementType = "face"
		int[] indices = [1]
	}

	def GeomSubset "Triangle"
	{
		uniform token elementType = "face"
		int[] indices = [0]
	}`;

				result = read( usda( '(0, 0, 1), (0, 1, 0)', 'uniform', subsets ) );
				assert.deepEqual( result.mesh.geometry.groups.map( ( g ) => [ g.start, g.count, g.materialIndex ] ), [[ 0, 6, 0 ], [ 6, 3, 1 ]], 'The faces are grouped by subset.' );
				assert.deepEqual( result.normals, [ ...repeat( top, 6 ), ...repeat( up, 3 ) ], 'A normal per face is used by the triangles of the face in every subset.' );

				result = read( usda( '(1, 0, 0)', 'constant', subsets ) );
				assert.deepEqual( result.normals, repeat( right, 9 ), 'A constant normal is used in every subset.' );

			} );

			QUnit.test( 'gives the holes of a polygon the normal of the polygon', ( assert ) => {

				// a square with a square hole, the hole is the second face
				const usda = `#usda 1.0

def Mesh "Mesh"
{
	int[] faceVertexCounts = [4, 4]
	int[] faceVertexIndices = [0, 1, 2, 3, 4, 5, 6, 7]
	point3f[] points = [(0, 0, 0), (4, 0, 0), (4, 4, 0), (0, 4, 0), (1, 1, 0), (1, 3, 0), (3, 3, 0), (3, 1, 0)]
	int[] primvars:arnold:polygon_holes = [1, 0]
	normal3f[] normals = [(0, 0, 1), (0, 1, 0)] (
		interpolation = "uniform"
	)
	uniform token subdivisionScheme = "none"
}`;

				const normal = new USDLoader().parse( usda ).getObjectByName( 'Mesh' ).geometry.getAttribute( 'normal' );

				assert.ok( normal.count > 0, 'The polygon is triangulated.' );

				for ( let i = 0; i < normal.count; i ++ ) {

					if ( normal.getX( i ) !== 0 || normal.getY( i ) !== 0 || normal.getZ( i ) !== 1 ) {

						assert.ok( false, `The corner ${ i } does not have the normal of the polygon.` );
						return;

					}

				}

				assert.ok( true, 'Every corner has the normal of the polygon, not the one of its hole.' );

			} );

		} );

	} );

} );
