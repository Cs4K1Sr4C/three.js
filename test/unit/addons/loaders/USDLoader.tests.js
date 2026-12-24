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

			} );

			QUnit.test( 'collapses USDA triple-quoted strings into single lines', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._collapseTripleQuotedStrings( 'b = \'\'\'x\r\ny\'\'\' c = """z"""' ), 'b = \'\'\'x\\ny\'\'\' c = """z"""', 'Both quote types are collapsed, removing \\r and escaping \\n.' );
				assert.strictEqual( parser._collapseTripleQuotedStrings( 'c = """ it\'s \'\'\' inside """' ), 'c = """ it\'s \'\'\' inside """', 'The other quote type does not close the string.' );
				assert.strictEqual( parser._collapseTripleQuotedStrings( 'd = """unclosed\nend' ), 'd = """unclosed\\nend', 'An unclosed string extends to the end.' );

			} );

			QUnit.test( 'keeps USDA text without block comments unchanged', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._stripBlockComments( 'a * / b\n# c' ), 'a * / b\n# c', 'Text without a comment start is returned as is.' );
				assert.strictEqual( parser._stripBlockComments( 'a = "x\nb = \'y' ), 'a = "x\nb = \'y', 'Unclosed strings are kept.' );
				assert.strictEqual( parser._stripBlockComments( 'a = \"\"\"unclosed\n b' ), 'a = \"\"\"unclosed\n b', 'An unclosed triple-quoted string is kept.' );

			} );

			QUnit.test( 'strips USDA inline comments outside of strings', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._stripInlineComment( '  a = 1  ' ), '  a = 1  ', 'A line without a comment is returned as is, whitespace included.' );
				assert.strictEqual( parser._stripInlineComment( 'a = 1  # note' ), 'a = 1', 'The comment and the whitespace before it are removed.' );
				assert.strictEqual( parser._stripInlineComment( 'a = 1 #' ), 'a = 1', 'An empty comment is removed.' );
				assert.strictEqual( parser._stripInlineComment( '# only a comment' ), '', 'A comment line becomes empty.' );
				assert.strictEqual( parser._stripInlineComment( '\t#' ), '', 'So does an indented comment marker alone.' );
				assert.strictEqual( parser._stripInlineComment( '#' ), '', 'And a single comment marker.' );
				assert.strictEqual( parser._stripInlineComment( 'a = "x # y" # c' ), 'a = "x # y"', 'A # inside a double quoted string is text.' );
				assert.strictEqual( parser._stripInlineComment( 'a = \'x # y\' # c' ), 'a = \'x # y\'', 'A # inside a single quoted string is text.' );
				assert.strictEqual( parser._stripInlineComment( 'a = "x \\" # y" # c' ), 'a = "x \\" # y"', 'An escaped quote does not end the string.' );
				assert.strictEqual( parser._stripInlineComment( 'a = "x # y' ), 'a = "x # y', 'A # inside an unclosed string is text.' );
				assert.strictEqual( parser._stripInlineComment( '#usda 1.0' ), '#usda 1.0', 'The header is kept.' );
				assert.strictEqual( parser._stripInlineComment( '  #usda 1.0 # x' ), '  #usda 1.0 # x', 'The whole header line is kept.' );

			} );

			QUnit.test( 'joins multiline USDA array values into one line', ( assert ) => {

				const parser = new USDAParser();

				assert.strictEqual( parser._preprocess( 'a = [1, 2]\nb = 3' ), 'a = [1, 2]\nb = 3', 'A complete array stays on its line.' );
				assert.strictEqual( parser._preprocess( 'a = [[1, 2], [3, 4]]\nb = 3' ), 'a = [[1, 2], [3, 4]]\nb = 3', 'Nested brackets that close on the same line are balanced.' );
				assert.strictEqual( parser._preprocess( 'a = 1]\nb = 2' ), 'a = 1]\nb = 2', 'A closing bracket without an opening one does not start a multiline value.' );
				assert.strictEqual( parser._preprocess( 'a = [\n  1,\n  2\n]\nb = 3' ), 'a = [ 1, 2 ]\nb = 3', 'The lines of a multiline array are joined with single spaces.' );
				assert.strictEqual( parser._preprocess( 'a = [[1, 2],\n[3, 4]]\nb = 3' ), 'a = [[1, 2], [3, 4]]\nb = 3', 'Nested brackets are balanced.' );
				assert.strictEqual( parser._preprocess( 'a = [[1, 2], [3, 4]\n]\nb = 1' ), 'a = [[1, 2], [3, 4] ]\nb = 1', 'Several brackets on the first line are counted.' );
				assert.strictEqual( parser._preprocess( 'p = [\n(1, 2, 3),\n(4, 5, 6)\n]\nq = 1' ), 'p = [ (1, 2, 3), (4, 5, 6) ]\nq = 1', 'Tuples on their own lines are joined.' );
				assert.strictEqual( parser._preprocess( 'a = [\n1, # one\n2\n] # done\nb = 1' ), 'a = [ 1, 2 ]\nb = 1', 'Comments inside a multiline array are removed.' );
				assert.strictEqual( parser._preprocess( 'n = [\n(0, 1, 0)\n] (\n    interpolation = "vertex"\n)\nc = 2' ), 'n = [ (0, 1, 0) ] (\ninterpolation = "vertex"\n)\nc = 2', 'The metadata after the closing bracket does not extend the value.' );
				assert.strictEqual( parser._preprocess( '   x = [ \n 1 ] \n' ), 'x = [ 1 ]\n', 'Lines are trimmed.' );

			} );

			QUnit.test( 'parses USDA values between comments and across lines', ( assert ) => {

				const text = [
					'#usda 1.0',
					'(',
					'    upAxis = "Y" # up',
					')',
					'def Mesh "m"',
					'{',
					'    /* block',
					'       comment */',
					'    int[] faceVertexCounts = [3,',
					'        3] # two triangles',
					'    point3f[] points = [',
					'        (0, 0, 0),',
					'        (1, 0, 0),',
					'        (0, 1, 0)',
					'    ]',
					'    string note = "a # b /* c */"',
					'}',
					''
				].join( '\n' );

				const { specsByPath } = new USDAParser().parseData( text );

				assert.strictEqual( specsByPath[ '/' ].fields.upAxis, 'Y', 'The comment after a metadata value is removed.' );
				assert.deepEqual( specsByPath[ '/m.faceVertexCounts' ].fields.default, [ 3, 3 ], 'An array that continues on the next line is parsed.' );
				assert.deepEqual( specsByPath[ '/m.points' ].fields.default, [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ], 'An array of tuples on several lines is flattened.' );
				assert.strictEqual( specsByPath[ '/m.note' ].fields.default, 'a # b /* c */', 'Comment markers inside a string are text.' );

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

		} );

	} );

} );
