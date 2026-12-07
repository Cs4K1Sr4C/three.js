import { BoxGeometry, BufferAttribute, BufferGeometry, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshStandardMaterial, Scene, SphereGeometry, Uint16BufferAttribute } from 'three';
import { USDZExporter } from '../../../../examples/jsm/exporters/USDZExporter.js';
import { USDLoader } from '../../../../examples/jsm/loaders/USDLoader.js';
import { unzipSync, strFromU8 } from '../../../../examples/jsm/libs/fflate.module.js';

function isValidUSDA( usda ) {

	const header = usda.split( '\n' )[ 0 ];
	if ( header !== '#usda 1.0' ) return false;

	return true;

}

function getFiles( zip ) {

	const files = unzipSync( zip );
	const texts = {};

	for ( const name in files ) texts[ name ] = strFromU8( files[ name ] );

	return texts;

}

// the text between the brackets of every list with the name, in the order of the file

function getLists( usda, name ) {

	const prefix = name + ' = [';
	const lists = [];

	for ( const line of usda.split( '\n' ) ) {

		const start = line.indexOf( prefix );

		if ( start !== - 1 && line.slice( 0, start ).trim() === '' ) {

			lists.push( line.slice( start + prefix.length, line.lastIndexOf( ']' ) ) );

		}

	}

	return lists;

}

function sameText( assert, actual, expected, message ) {

	if ( actual === expected ) {

		assert.ok( true, message );
		return;

	}

	let i = 0;
	while ( actual !== undefined && actual[ i ] === expected[ i ] ) i ++;

	const show = ( text ) => text === undefined ? 'nothing' : JSON.stringify( text.slice( Math.max( 0, i - 20 ), i + 40 ) );
	assert.ok( false, `${message}: the text differs at ${i}, ${show( actual )} instead of ${show( expected )}` );

}

// one space at the start of a line is a tab

function indent( text ) {

	return text.replace( /^ +/gm, ( spaces ) => '\t'.repeat( spaces.length ) );

}

function joinItems( count, getItem ) {

	const items = [];
	for ( let i = 0; i < count; i ++ ) items.push( getItem( i ) );
	return items.join( ', ' );

}

function createGeometry( vertices, indexed ) {

	const position = new Float32Array( vertices * 3 );
	const normal = new Float32Array( vertices * 3 );
	const uv = new Float32Array( vertices * 2 );
	const color = new Float32Array( vertices * 3 );

	for ( let i = 0; i < vertices; i ++ ) {

		position[ i * 3 ] = Math.sin( i * 0.37 ) * 3.3;
		position[ i * 3 + 1 ] = i * 1e-3;
		position[ i * 3 + 2 ] = - i / 7;

		normal[ i * 3 ] = Math.cos( i );
		normal[ i * 3 + 1 ] = Math.sin( i );
		normal[ i * 3 + 2 ] = 0.5;

		uv[ i * 2 ] = ( i % 17 ) / 17;
		uv[ i * 2 + 1 ] = ( i % 13 ) / 13 + 0.123456789;

		color[ i * 3 ] = ( i % 5 ) / 5;
		color[ i * 3 + 1 ] = ( i % 7 ) / 7;
		color[ i * 3 + 2 ] = 1 / ( i + 1 );

	}

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new BufferAttribute( position, 3 ) );
	geometry.setAttribute( 'normal', new BufferAttribute( normal, 3 ) );
	geometry.setAttribute( 'uv', new BufferAttribute( uv, 2 ) );
	geometry.setAttribute( 'color', new BufferAttribute( color, 3 ) );

	if ( indexed ) {

		const index = new Uint32Array( vertices * 3 );
		for ( let i = 0; i < index.length; i ++ ) index[ i ] = ( i * 7 ) % vertices;
		geometry.setIndex( new BufferAttribute( index, 1 ) );

	}

	return geometry;

}

async function exportGeometry( geometry, material = new MeshStandardMaterial() ) {

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ) );

	return getFiles( await new USDZExporter().parseAsync( scene ) );

}

function getGeometryFile( files ) {

	return files[ Object.keys( files ).find( ( name ) => /^geometries\/Geometry_\d+\.usda$/.test( name ) ) ];

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Exporters', () => {

		QUnit.module( 'USDZExporter', () => {

			QUnit.test( 'methods', ( assert ) => {

				const exporter = new USDZExporter();
				assert.ok(
					exporter instanceof USDZExporter,
					'USDZExporter can be instantiated'
				);
				assert.ok(
					typeof exporter.parseAsync === 'function',
					'parseAsync method exists'
				);
				assert.ok( typeof exporter.parse === 'function', 'parse method exists' );
				assert.ok(
					typeof exporter.setTextureUtils === 'function',
					'setTextureUtils method exists'
				);

			} );

			QUnit.test( 'export basic scene', async ( assert ) => {

				const exporter = new USDZExporter();

				const scene = new Scene();
				const geometry = new BoxGeometry( 1, 1, 1 );
				const material = new MeshStandardMaterial( {
					color: 0x00ff00,
					roughness: 0.5,
					metalness: 0.8,
				} );
				const mesh = new Mesh( geometry, material );
				mesh.name = 'box';
				scene.add( mesh );

				const result = await exporter.parseAsync( scene );

				assert.ok(
					result.buffer instanceof ArrayBuffer,
					'Export returns a ArrayBuffer'
				);
				assert.ok(
					result.buffer.byteLength > 0,
					'ArrayBuffer has non-zero length'
				);

				const unzipped = unzipSync( result );
				const fileNames = Object.keys( unzipped );

				const modelFileName = 'model.usda';

				assert.ok( fileNames.length > 0, 'ZIP contains at least one file' );
				assert.equal(
					fileNames[ 0 ],
					modelFileName,
					`First file is ${modelFileName}`
				);
				assert.ok(
					isValidUSDA( strFromU8( unzipped[ modelFileName ] ) ),
					`${modelFileName} has content`
				);

			} );

			QUnit.test( 'export scene with onlyVisible option', async ( assert ) => {

				const exporter = new USDZExporter( );

				const scene = new Scene();

				const geometry = new BoxGeometry( 1, 1, 1 );
				const material1 = new MeshStandardMaterial( { color: 0xff0000 } );
				const material2 = new MeshStandardMaterial( { color: 0x00ff00 } );

				const box1 = new Mesh( geometry, material1 );
				box1.name = 'box1';
				box1.position.set( - 1, 0, 0 );

				const box2 = new Mesh( geometry, material2 );
				box2.name = 'box2';
				box2.position.set( 1, 0, 0 );
				box2.visible = false;

				scene.add( box1 );
				scene.add( box2 );

				// onlyVisible = true

				const options = {
					onlyVisible: true,
				};
				const exportResult = await exporter.parseAsync( scene, options );

				assert.ok(
					exportResult.buffer instanceof ArrayBuffer,
					'Export returns an ArrayBuffer'
				);
				assert.ok(
					exportResult.buffer.byteLength > 0,
					'ArrayBuffer has non-zero length'
				);

				const unzipped = unzipSync( exportResult );
				const fileNames = Object.keys( unzipped );
				const modelFileName = 'model.usda';

				assert.ok( fileNames.includes( modelFileName ), `ZIP contains ${modelFileName}` );

				const usdaContent = strFromU8( unzipped[ modelFileName ] );
				assert.ok( isValidUSDA( usdaContent ), `${modelFileName} is valid USDA` );

				assert.ok( usdaContent.includes( 'box1' ), 'USDA contains box1' );
				assert.ok( ! usdaContent.includes( 'box2' ), 'USDA does not contain box2' );

				// onlyVisible = false

				options.onlyVisible = false;
				const exportResult2 = await exporter.parseAsync( scene, options );

				assert.ok(
					exportResult2.buffer instanceof ArrayBuffer,
					'Export returns an ArrayBuffer'
				);
				assert.ok(
					exportResult2.buffer.byteLength > 0,
					'ArrayBuffer has non-zero length'
				);

				const unzipped2 = unzipSync( exportResult2 );
				const fileNames2 = Object.keys( unzipped2 );

				assert.ok( fileNames2.includes( modelFileName ), `ZIP contains ${modelFileName}` );

				const usdaContent2 = strFromU8( unzipped2[ modelFileName ] );
				assert.ok( isValidUSDA( usdaContent2 ), `${modelFileName} is valid USDA` );

				assert.ok( usdaContent2.includes( 'box1' ), 'USDA contains box1' );
				assert.ok( usdaContent2.includes( 'box2' ), 'USDA contains box2' );

			} );

			QUnit.test( 'export and import', async ( assert ) => {

				const exporter = new USDZExporter();

				const originalScene = new Scene();
				const boxGeometry = new BoxGeometry( 1, 1, 1 );
				const boxMaterial = new MeshStandardMaterial( {
					color: 0x00ff00,
					roughness: 0.5,
					metalness: 0.8,
				} );
				const box = new Mesh( boxGeometry, boxMaterial );
				box.name = 'box1';
				box.position.set( 1, 2, 3 );
				box.scale.set( 0.5, 1.5, 2.0 );
				box.rotation.set( Math.PI / 4, Math.PI / 3, Math.PI / 2 );
				originalScene.add( box );

				const sphereGeometry = new SphereGeometry( 1, 8, 6 );
				const sphereMaterial = new MeshStandardMaterial( {
					color: 0x0000ff,
					roughness: 0.9,
					metalness: 0.1,
				} );
				const sphere = new Mesh( sphereGeometry, sphereMaterial );
				sphere.name = 'sphere1';
				sphere.position.set( 0, 0, 0 );
				originalScene.add( sphere );

				const meshes = [ box, sphere ];

				originalScene.updateMatrixWorld( true );

				const exportResult = await exporter.parseAsync( originalScene );

				assert.ok(
					exportResult.buffer instanceof ArrayBuffer,
					'Export returns an ArrayBuffer'
				);

				const loader = new USDLoader();
				const importedScene = loader.parse( exportResult.buffer );

				assert.ok( importedScene, 'Loader successfully parses exported data' );

				for ( const mesh of meshes ) {

					const name = mesh.name;

					const importedMesh = importedScene.getObjectByName( name );

					assert.ok( importedMesh, 'Found imported mesh in scene' );
					assert.equal( importedMesh.name, name, 'Mesh name preserved' );

					const tolerance = 0.0000001;
					const vectorCloseTo = ( a, b, tolerance ) => {

						assert.closeTo( a.x, b.x, tolerance, 'X matches' );
						assert.closeTo( a.y, b.y, tolerance, 'Y matches' );
						assert.closeTo( a.z, b.z, tolerance, 'Z matches' );

					};

					vectorCloseTo( importedMesh.position, mesh.position, tolerance );
					vectorCloseTo( importedMesh.scale, mesh.scale, tolerance );
					vectorCloseTo( importedMesh.rotation, mesh.rotation, tolerance );

					assert.ok( importedMesh.geometry, 'Geometry exists' );
					assert.ok(
						importedMesh.geometry.attributes.position,
						'Position attribute exists'
					);

					assert.ok( importedMesh.material, 'Material exists' );
					assert.ok( importedMesh.material.isMeshStandardMaterial, 'Material is a MeshStandardMaterial' );
					assert.closeTo( importedMesh.material.color.r, mesh.material.color.r, tolerance, 'Material color r matches' );
					assert.closeTo( importedMesh.material.color.g, mesh.material.color.g, tolerance, 'Material color g matches' );
					assert.closeTo( importedMesh.material.color.b, mesh.material.color.b, tolerance, 'Material color b matches' );
					assert.closeTo( importedMesh.material.roughness, mesh.material.roughness, tolerance, 'Material roughness matches' );
					assert.closeTo( importedMesh.material.metalness, mesh.material.metalness, tolerance, 'Material metalness matches' );

				}

			} );

			QUnit.test( 'writes the lists of large meshes in the order of their items', async ( assert ) => {

				// the lists of the geometry are joined in chunks, the expected text is made from one item at a time

				const cases = [
					[ 0, false ], [ 1, true ], [ 2, true ], [ 3, false ], [ 1023, true ], [ 1023, false ], [ 1024, true ], [ 1025, true ],
					[ 1026, false ], [ 2048, true ], [ 2049, true ], [ 3072, false ], [ 3075, false ], [ 4099, true ]
				];

				for ( const [ vertices, indexed ] of cases ) {

					const geometry = createGeometry( vertices, indexed );
					const files = await exportGeometry( geometry );
					const usda = getGeometryFile( files );
					const label = `${vertices} vertices${indexed ? '' : ' without an index'}`;

					const position = geometry.attributes.position;
					const normal = geometry.attributes.normal;
					const uv = geometry.attributes.uv;
					const color = geometry.attributes.color;
					const vec3 = ( a, i ) => `(${a.getX( i ).toPrecision( 7 )}, ${a.getY( i ).toPrecision( 7 )}, ${a.getZ( i ).toPrecision( 7 )})`;
					const count = indexed ? vertices * 3 : vertices;

					sameText( assert, getLists( usda, 'int[] faceVertexCounts' )[ 0 ], joinItems( count / 3, () => 3 ), `${label}: faceVertexCounts` );
					sameText( assert, getLists( usda, 'int[] faceVertexIndices' )[ 0 ], joinItems( count, ( i ) => indexed ? geometry.index.array[ i ] : i ), `${label}: faceVertexIndices` );
					sameText( assert, getLists( usda, 'point3f[] points' )[ 0 ], joinItems( vertices, ( i ) => vec3( position, i ) ), `${label}: points` );
					sameText( assert, getLists( usda, 'normal3f[] normals' )[ 0 ], joinItems( vertices, ( i ) => vec3( normal, i ) ), `${label}: normals` );
					sameText( assert, getLists( usda, 'color3f[] primvars:displayColor' )[ 0 ], joinItems( vertices, ( i ) => vec3( color, i ) ), `${label}: displayColor` );

					// the v coordinate is flipped, the number is written the way a number is written
					sameText( assert, getLists( usda, 'texCoord2f[] primvars:st' )[ 0 ], joinItems( vertices, ( i ) => `(${uv.getX( i ).toPrecision( 7 )}, ${1 - uv.getY( i ).toPrecision( 7 )})` ), `${label}: uv` );

				}

			} );

			QUnit.test( 'writes the indices of every type of index as the values of its items', async ( assert ) => {

				// the index of an attribute with one item per element is written by the join of its array, the others item by item

				const values = [];
				for ( let i = 0; i < 1500; i ++ ) values.push( ( i * 7 ) % 200 );

				const create = ( index ) => {

					const geometry = createGeometry( 200, false );
					geometry.setIndex( index );
					return geometry;

				};

				const expected = ( index ) => joinItems( index.count, ( i ) => index.getX( i ) );

				const indices = {
					'Uint8Array': new BufferAttribute( new Uint8Array( values ), 1 ),
					'Uint16Array': new BufferAttribute( new Uint16Array( values ), 1 ),
					'Uint32Array': new BufferAttribute( new Uint32Array( values ), 1 ),
					'Float32Array': new BufferAttribute( new Float32Array( values ), 1 ),
					'normalized Uint16Array': new Uint16BufferAttribute( new Uint16Array( values.map( ( v ) => v * 300 ) ), 1, true ),
					'interleaved': new InterleavedBufferAttribute( new InterleavedBuffer( new Uint16Array( values.flatMap( ( v ) => [ 65535, v ] ) ), 2 ), 1, 1 )
				};

				for ( const name in indices ) {

					const index = indices[ name ];
					const usda = getGeometryFile( await exportGeometry( create( index ) ) );

					sameText( assert, getLists( usda, 'int[] faceVertexIndices' )[ 0 ], expected( index ), `${name}: faceVertexIndices` );

				}

				assert.ok( indices[ 'normalized Uint16Array' ].getX( 1 ) !== indices[ 'normalized Uint16Array' ].array[ 1 ], 'the values of a normalized index are not the numbers of its array' );
				assert.strictEqual( indices[ 'interleaved' ].array.length, indices[ 'interleaved' ].count * 2, 'the array of an interleaved index has other items than its elements' );

			} );

			QUnit.test( 'writes the faces of every group of a mesh with several materials as the list of their indices', async ( assert ) => {

				const geometry = new SphereGeometry( 1, 40, 30 );
				const faces = geometry.index.count / 3;

				geometry.clearGroups();
				geometry.addGroup( 0, 3 * 1500, 0 );
				geometry.addGroup( 3 * 1500, 3 * 2000, 1 ); // ends after the last face
				geometry.addGroup( 7, 3 * 1100, 0 ); // does not start at a face
				geometry.addGroup( - 3, 12, 1 ); // starts before the first face
				geometry.addGroup( 3 * faces, 3, 0 ); // is empty
				geometry.addGroup( 0, 30, 5 ); // has no material

				const files = await exportGeometry( geometry, [ new MeshStandardMaterial(), new MeshStandardMaterial() ] );
				const lists = getLists( files[ 'model.usda' ], 'int[] indices' );

				const expected = [];

				for ( const group of geometry.groups ) {

					if ( group.materialIndex > 1 ) continue;

					const start = Math.floor( group.start / 3 );
					const end = Math.min( start + Math.floor( group.count / 3 ), faces );
					const indices = [];

					for ( let j = start; j < end; j ++ ) indices.push( j );

					expected.push( indices.join( ', ' ) );

				}

				assert.strictEqual( lists.length, 5, 'a subset for every group that has a material' );

				for ( let i = 0; i < expected.length; i ++ ) {

					sameText( assert, lists[ i ], expected[ i ], `subset_${i}: indices` );

				}

			} );

			QUnit.test( 'writes the lines of nested nodes with the indentation and the empty lines of the hierarchy', async ( assert ) => {

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new BufferAttribute( new Float32Array( [ 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0 ] ), 3 ) );
				geometry.setAttribute( 'normal', new BufferAttribute( new Float32Array( [ 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1 ] ), 3 ) );
				geometry.setIndex( [ 0, 1, 2, 2, 1, 3 ] );
				geometry.addGroup( 0, 3, 0 );
				geometry.addGroup( 3, 3, 1 );

				const box = new BoxGeometry();
				const m0 = new MeshStandardMaterial();
				const m1 = new MeshStandardMaterial();
				const m2 = new MeshStandardMaterial();

				const outer = new Group();
				outer.name = 'outer';

				const inner = new Group();
				inner.name = 'inner';
				outer.add( inner );

				const mesh = new Mesh( geometry, [ m0, m1 ] );
				mesh.name = 'mesh';
				inner.add( mesh );

				const single = new Mesh( box, m2 );
				single.name = 'single';
				inner.add( single );

				const scene = new Scene();
				scene.add( outer );

				const usda = getFiles( await new USDZExporter().parseAsync( scene ) )[ 'model.usda' ];

				// one space per level of the hierarchy is a tab

				const expected = indent( `#usda 1.0
(
 customLayerData = {
  string creator = "Three.js USDZExporter"
 }
 defaultPrim = "Root"
 metersPerUnit = 1
 upAxis = "Y"
)

def Xform "Root"
{
 def Scope "Scenes" (
  kind = "sceneLibrary"
 )
 {
  def Xform "Scene" (
   customData = {
    bool preliminary_collidesWithEnvironment = 0
    string sceneName = "Scene"
   }
   sceneName = "Scene"
  )
  {
   token preliminary:anchoring:type = "plane"
   token preliminary:planeAnchoring:alignment = "horizontal"

   def Xform "outer"
   {
    matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )
    uniform token[] xformOpOrder = ["xformOp:transform"]

    def Xform "inner"
    {
     matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )
     uniform token[] xformOpOrder = ["xformOp:transform"]

     def Xform "mesh"
     {
      matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )
      uniform token[] xformOpOrder = ["xformOp:transform"]

      def Mesh "Geometry"
      {
       int[] faceVertexCounts = [3, 3]
       int[] faceVertexIndices = [0, 1, 2, 2, 1, 3]
       normal3f[] normals = [(0.000000, 0.000000, 1.000000), (0.000000, 0.000000, 1.000000), (0.000000, 0.000000, 1.000000), (0.000000, 0.000000, 1.000000)] (
        interpolation = "vertex"
       )
       point3f[] points = [(0.000000, 0.000000, 0.000000), (1.000000, 0.000000, 0.000000), (0.000000, 1.000000, 0.000000), (1.000000, 1.000000, 0.000000)]
       uniform token subdivisionScheme = "none"

       def GeomSubset "subset_0" (
        prepend apiSchemas = ["MaterialBindingAPI"]
       )
       {
        uniform token elementType = "face"
        uniform token familyName = "materialBind"
        int[] indices = [0]
        rel material:binding = </Materials/Material_${m0.id}>
       }

       def GeomSubset "subset_1" (
        prepend apiSchemas = ["MaterialBindingAPI"]
       )
       {
        uniform token elementType = "face"
        uniform token familyName = "materialBind"
        int[] indices = [1]
        rel material:binding = </Materials/Material_${m1.id}>
       }
      }
     }

     def Xform "single" (
      prepend references = @./geometries/Geometry_${box.id}.usda@</Geometry>
      prepend apiSchemas = ["MaterialBindingAPI"]
     )
     {
      matrix4d xformOp:transform = ( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1) )
      uniform token[] xformOpOrder = ["xformOp:transform"]
      rel material:binding = </Materials/Material_${m2.id}>
     }
    }
   }
  }
 }
}

def "Materials"
{` );

				sameText( assert, usda.slice( 0, expected.length ), expected, 'the header, the objects and the start of the materials' );

			} );

			QUnit.test( 'writes the materials of a scene without a mesh with an empty line between their braces', async ( assert ) => {

				const usda = getFiles( await new USDZExporter().parseAsync( new Scene() ) )[ 'model.usda' ];

				sameText( assert, usda.slice( usda.indexOf( 'def "Materials"' ) ), 'def "Materials"\n{\n\n}', 'the end of the model file' );

			} );

		} );

	} );

} );
