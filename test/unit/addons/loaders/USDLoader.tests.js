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

			QUnit.test( 'keeps every triangle of the faces with polygon holes or without area in a mesh with GeomSubsets', ( assert ) => {

				// the triangles of a mesh ( the x and y of their three vertices ) in the order of the geometry, and its groups
				const read = ( counts, points, holes, subsets ) => {

					const usda = `#usda 1.0

def Mesh "Mesh"
{
	int[] faceVertexCounts = [${ counts.join( ', ' ) }]
	int[] faceVertexIndices = [${ points.map( ( _, i ) => i ).join( ', ' ) }]
	point3f[] points = [${ points.map( ( p ) => `(${ p.join( ', ' ) }, 0)` ).join( ', ' ) }]
${ holes ? `\tint[] primvars:arnold:polygon_holes = [${ holes.join( ', ' ) }]\n` : '' }	uniform token subdivisionScheme = "none"
${ subsets.map( ( faces, i ) => `\tdef GeomSubset "S${ i }"\n\t{\n\t\tuniform token elementType = "face"\n\t\tint[] indices = [${ faces.join( ', ' ) }]\n\t}\n` ).join( '' ) }}`;

					const geometry = new USDLoader().parse( usda ).getObjectByName( 'Mesh' ).geometry;
					const position = geometry.getAttribute( 'position' );
					const triangles = [];

					for ( let k = 0; k < position.count; k += 3 ) {

						const corners = [];
						for ( let v = 0; v < 3; v ++ ) corners.push( `${ position.getX( k + v ) },${ position.getY( k + v ) }` );
						triangles.push( corners.join( ' ' ) );

					}

					return { triangles, groups: geometry.groups.map( ( g ) => [ g.start, g.count, g.materialIndex ] ) };

				};

				// the face of a triangle, from where it is: the faces are far from each other
				const facesOf = ( triangles, faceAt ) => triangles.map( ( triangle ) => faceAt( parseFloat( triangle ) ) );

				// a square with a square hole ( the face 1 is the hole of the face 0 ), a triangle and a quad
				let counts = [ 4, 4, 3, 4 ];
				let points = [[ 0, 0 ], [ 4, 0 ], [ 4, 4 ], [ 0, 4 ], [ 1, 1 ], [ 1, 3 ], [ 3, 3 ], [ 3, 1 ], [ 5, 0 ], [ 6, 0 ], [ 5, 1 ], [ 7, 0 ], [ 8, 0 ], [ 8, 1 ], [ 7, 1 ]];
				let faceAt = ( x ) => x < 4.5 ? 0 : ( x < 6.5 ? 2 : 3 );

				let plain = read( counts, points, [ 1, 0 ], [] );
				assert.strictEqual( plain.triangles.length, 11, 'The face with the hole makes 8 triangles, the others 1 and 2.' );

				// the face with the hole is more than ( corners - 2 ) triangles: the triangles of the faces after it are not where a count of the corners puts them
				let mesh = read( counts, points, [ 1, 0 ], [[ 0 ], [ 2 ], [ 3 ]] );
				assert.deepEqual( [ ...mesh.triangles ].sort(), [ ...plain.triangles ].sort(), 'The triangles are those of the mesh without GeomSubsets.' );
				assert.deepEqual( facesOf( mesh.triangles, faceAt ), [ 0, 0, 0, 0, 0, 0, 0, 0, 2, 3, 3 ], 'The triangles of a face are together, in the order of the faces.' );
				assert.deepEqual( mesh.groups, [[ 0, 24, 0 ], [ 24, 3, 1 ], [ 27, 6, 2 ]], 'The group of a subset has all the triangles of its faces.' );

				// the hole is no face of its own: naming it changes nothing, and a face of no subset comes first
				mesh = read( counts, points, [ 1, 0 ], [[ 0, 1 ], [ 3 ]] );
				assert.deepEqual( [ ...mesh.triangles ].sort(), [ ...plain.triangles ].sort(), 'The triangles are those of the mesh without GeomSubsets.' );
				assert.deepEqual( facesOf( mesh.triangles, faceAt ), [ 2, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3 ], 'The face that is in no subset comes first.' );
				assert.deepEqual( mesh.groups, [[ 3, 24, 0 ], [ 27, 6, 1 ]], 'The hole adds no triangle to the group of its face.' );

				// triangles and quads without holes, the usual mesh: a triangle, two quads and a triangle, the faces 2 and 0 are the subset 0 and the face 3 is the subset 1
				counts = [ 3, 4, 4, 3 ];
				points = [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 10, 0 ], [ 11, 0 ], [ 11, 1 ], [ 10, 1 ], [ 20, 0 ], [ 21, 0 ], [ 21, 1 ], [ 20, 1 ], [ 30, 0 ], [ 31, 0 ], [ 30, 1 ]];
				faceAt = ( x ) => Math.round( x / 10 );

				plain = read( counts, points, null, [] );
				assert.strictEqual( plain.triangles.length, 6, 'The triangles make 1, the quads 2 triangles.' );

				mesh = read( counts, points, null, [[ 2, 0 ], [ 3 ]] );
				assert.deepEqual( [ ...mesh.triangles ].sort(), [ ...plain.triangles ].sort(), 'The triangles are those of the mesh without GeomSubsets.' );
				assert.deepEqual( facesOf( mesh.triangles, faceAt ), [ 1, 1, 0, 2, 2, 3 ], 'The face of no subset comes first, then the faces of the first subset in the order of the faces.' );
				assert.deepEqual( mesh.groups, [[ 6, 9, 0 ], [ 15, 3, 1 ]], 'The groups have the triangles of their faces.' );

				// a pentagon with a repeated point, a pentagon on one line ( no area ) and a quad: the triangulation makes 2, 0 and 2 triangles
				counts = [ 5, 5, 4 ];
				points = [[ 0, 0 ], [ 2, 0 ], [ 2, 0 ], [ 2, 2 ], [ 0, 2 ], [ 10, 0 ], [ 11, 0 ], [ 12, 0 ], [ 13, 0 ], [ 14, 0 ], [ 20, 0 ], [ 21, 0 ], [ 21, 1 ], [ 20, 1 ]];
				faceAt = ( x ) => x < 5 ? 0 : ( x < 15 ? 1 : 2 );

				plain = read( counts, points, null, [] );
				assert.strictEqual( plain.triangles.length, 4, 'The pentagons make 2 and 0 triangles, the quad 2.' );

				mesh = read( counts, points, null, [[ 0 ], [ 2 ]] );
				assert.deepEqual( [ ...mesh.triangles ].sort(), [ ...plain.triangles ].sort(), 'The triangles are those of the mesh without GeomSubsets, none has a missing vertex.' );
				assert.deepEqual( facesOf( mesh.triangles, faceAt ), [ 0, 0, 2, 2 ], 'The quad has the triangles that follow those of the first pentagon.' );
				assert.deepEqual( mesh.groups, [[ 0, 6, 0 ], [ 6, 6, 1 ]], 'The groups have the triangles of their faces.' );

			} );

			QUnit.test( 'tells where the triangles of every face start when it triangulates', ( assert ) => {

				// a quad with a quad hole ( the face 1 is the hole of the face 0 ), a triangle, a pentagon and a quad
				const counts = [ 4, 4, 3, 5, 4 ];
				const points = [[ 0, 0 ], [ 4, 0 ], [ 4, 4 ], [ 0, 4 ], [ 1, 1 ], [ 1, 3 ], [ 3, 3 ], [ 3, 1 ], [ 5, 0 ], [ 6, 0 ], [ 5, 1 ]];

				for ( let k = 0; k < 5; k ++ ) points.push( [ 10 + 2 * Math.cos( k * 1.2566370614359172 ), 2 * Math.sin( k * 1.2566370614359172 ) ] );
				for ( const p of [[ 20, 0 ], [ 21, 0 ], [ 21, 1 ], [ 20, 1 ]] ) points.push( p );

				const composer = new USDComposer();
				const indices = points.map( ( _, i ) => i );
				const flat = points.flatMap( ( p ) => [ p[ 0 ], p[ 1 ], 0 ] );
				const holeMap = composer._buildHoleMap( [ 1, 0 ] );

				const offsets = new Int32Array( counts.length + 1 );
				const result = composer._triangulateIndicesWithPattern( indices, counts, flat, holeMap, offsets );

				// the face with the hole makes 8 triangles, the hole none, the triangle 1, the pentagon 3 and the quad 2
				assert.deepEqual( Array.from( offsets ), [ 0, 8, 8, 9, 12, 14 ], 'Every face has the index of its first triangle, the last entry is the number of triangles.' );
				assert.strictEqual( result.indices.length, 14 * 3, 'The triangles are the same with and without the offsets.' );
				assert.deepEqual( composer._triangulateIndicesWithPattern( indices, counts, flat, holeMap ), result, 'The offsets are optional.' );

				// triangles and quads without holes: 1, 2, 2 and 1 triangles
				const simple = new Int32Array( 5 );
				composer._triangulateIndicesWithPattern( [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 ], [ 3, 4, 4, 3 ], new Array( 42 ).fill( 0 ), null, simple );
				assert.deepEqual( Array.from( simple ), [ 0, 1, 3, 5, 6 ], 'The offsets are reported for the mesh without holes as well.' );

			} );

			QUnit.test( 'orders the triangles by subset and keeps the order of the faces within a subset', ( assert ) => {

				// a triangle, a quad, a triangle, a quad and a triangle: 7 triangles
				const counts = [ 3, 4, 3, 4, 3 ];
				const corners = [ 0, 1, 2, 1, 3, 4, 2, 2, 4, 5, 4, 6, 7, 5, 6, 7, 8 ];
				const faceOfCorner = [ 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4 ];
				const points = [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 0, 1, 0 ], [ 2, 0, 0 ], [ 2, 1, 0 ], [ 1, 1, 0 ], [ 3, 0, 0 ], [ 3, 1, 0 ], [ 3, 2, 0 ]];

				const tuples = ( list ) => list.map( ( tuple ) => `(${ tuple.join( ', ' ) })` ).join( ', ' );
				const subset = ( name, faces ) => `\tdef GeomSubset "${ name }"\n\t{\n\t\tuniform token elementType = "face"\n\t\tint[] indices = [${ faces.join( ', ' ) }]\n\t}\n`;

				// the first component of the uv of a corner is the number of the corner
				const uvs = corners.map( ( _, c ) => [ c, 100 + c ] );

				const read = ( subsets ) => {

					const usda = `#usda 1.0

def Mesh "Mesh"
{
	int[] faceVertexCounts = [${ counts.join( ', ' ) }]
	int[] faceVertexIndices = [${ corners.join( ', ' ) }]
	point3f[] points = [${ tuples( points ) }]
	texCoord2f[] primvars:st = [${ tuples( uvs ) }] (
		interpolation = "faceVarying"
	)
	uniform token subdivisionScheme = "none"
${ subsets }}`;

					const geometry = new USDLoader().parse( usda ).getObjectByName( 'Mesh' ).geometry;
					const uv = geometry.getAttribute( 'uv' );
					const position = geometry.getAttribute( 'position' );

					// the face of every triangle, and whether the vertices and the uv of every corner belong together
					const faces = [];
					let together = true;

					for ( let k = 0; k < uv.count; k ++ ) {

						const c = uv.getX( k );
						const p = points[ corners[ c ] ];
						together = together && uv.getY( k ) === 100 + c && position.getX( k ) === p[ 0 ] && position.getY( k ) === p[ 1 ] && position.getZ( k ) === p[ 2 ];

						if ( k % 3 === 0 ) faces.push( faceOfCorner[ c ] );
						else together = together && faces[ faces.length - 1 ] === faceOfCorner[ c ];

					}

					return { faces, together, count: uv.count, groups: geometry.groups.map( ( g ) => [ g.start, g.count, g.materialIndex ] ) };

				};

				// the faces that are in no subset come first; the faces of a subset keep their order, whatever the order in the list of the subset
				let mesh = read( subset( 'A', [ 3, 1 ] ) + subset( 'B', [ 4 ] ) );
				assert.strictEqual( mesh.count, 21, 'All 7 triangles are kept.' );
				assert.ok( mesh.together, 'The positions and the uv of every corner belong to the same corner.' );
				assert.deepEqual( mesh.faces, [ 0, 2, 1, 1, 3, 3, 4 ], 'The faces of no subset, then the faces of A in the order of the faces, then B.' );
				assert.deepEqual( mesh.groups, [[ 6, 12, 0 ], [ 18, 3, 1 ]], 'The faces of no subset have no group, the others one group per subset.' );

				// a face in two subsets belongs to the last one, a face that does not exist is ignored
				mesh = read( subset( 'A', [ 3, 1 ] ) + subset( 'B', [ 4, 1, 99 ] ) );
				assert.ok( mesh.together, 'The positions and the uv of every corner belong to the same corner.' );
				assert.deepEqual( mesh.faces, [ 0, 2, 3, 3, 1, 1, 4 ], 'The face 1 is in B, after the faces of A.' );
				assert.deepEqual( mesh.groups, [[ 6, 6, 0 ], [ 12, 9, 1 ]], 'The face 1 is in the group of B.' );

				// every face is in a subset
				mesh = read( subset( 'A', [ 4, 2, 0 ] ) + subset( 'B', [ 3, 1 ] ) );
				assert.deepEqual( mesh.faces, [ 0, 2, 4, 1, 1, 3, 3 ], 'The faces of A, then the faces of B.' );
				assert.deepEqual( mesh.groups, [[ 0, 9, 0 ], [ 9, 12, 1 ]], 'There is a group for each subset and nothing else.' );

				// the material index of a group is the position of its subset: a subset without faces has no group and keeps its position
				const composer = new USDComposer();
				const fields = { points: points.flat(), faceVertexCounts: counts, faceVertexIndices: corners };
				const geometry = composer._buildGeometryWithSubsets( fields, [ { indices: [ 3 ] }, { indices: [] }, { indices: [ 4 ] } ] );

				assert.deepEqual( geometry.groups.map( ( g ) => [ g.start, g.count, g.materialIndex ] ), [[ 12, 6, 0 ], [ 18, 3, 2 ]], 'The group of the third subset has the material index 2.' );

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

		} );

	} );

} );
