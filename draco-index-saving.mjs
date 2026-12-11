// How many bytes would 16 bit indices save for Draco primitives ( vertices <= 65536 ) and what does the glTF accessor declare?
import fs from 'node:fs';
import path from 'node:path';

const dir = '/home/user/three.js/examples/models/gltf';
const rows = [];

for ( const name of fs.readdirSync( dir ).filter( n => n.endsWith( '.glb' ) ).sort() ) {

	const buf = fs.readFileSync( path.join( dir, name ) );
	if ( buf.readUInt32LE( 0 ) !== 0x46546C67 ) continue;
	const jsonLen = buf.readUInt32LE( 12 );
	const json = JSON.parse( buf.toString( 'utf8', 20, 20 + jsonLen ) );

	let prims = 0, small = 0, indexBytes32 = 0, saved = 0, vertexBytes = 0, declared16 = 0, declared32 = 0;

	for ( const m of json.meshes || [] ) for ( const p of m.primitives ) {

		if ( ! ( p.extensions && p.extensions.KHR_draco_mesh_compression ) ) continue;
		prims ++;
		const verts = json.accessors[ p.attributes.POSITION ].count;
		const idx = p.indices !== undefined ? json.accessors[ p.indices ] : null;
		if ( idx === null ) continue;
		indexBytes32 += idx.count * 4;
		if ( idx.componentType === 5123 ) declared16 ++; else if ( idx.componentType === 5125 ) declared32 ++;
		for ( const a of Object.values( p.attributes ) ) { const acc = json.accessors[ a ]; const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[ acc.type ]; const size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[ acc.componentType ]; vertexBytes += acc.count * comps * size; }
		if ( verts <= 65536 ) { small ++; saved += idx.count * 2; }

	}

	if ( prims > 0 ) rows.push( { name, prims, small, declared16, declared32, indexMB: +( indexBytes32 / 1048576 ).toFixed( 2 ), savedMB: +( saved / 1048576 ).toFixed( 2 ), vertexMB: +( vertexBytes / 1048576 ).toFixed( 2 ), savedPctOfGeometry: +( 100 * saved / ( indexBytes32 + vertexBytes ) ).toFixed( 1 ) } );

}

console.table( rows );
