// R21: which component types do the WEIGHTS_0 accessors of the glTF files have ( reads the JSON chunk only )
import fs from 'fs';
import path from 'path';

const root = process.argv[ 2 ];
const names = { 5120: 'Int8', 5121: 'Uint8', 5122: 'Int16', 5123: 'Uint16', 5125: 'Uint32', 5126: 'Float32' };
const files = [];
( function walk( d ) {

	for ( const e of fs.readdirSync( d, { withFileTypes: true } ) ) {

		const p = path.join( d, e.name );
		if ( e.isDirectory() ) walk( p ); else if ( /\.(glb|gltf)$/i.test( e.name ) ) files.push( p );

	}

} )( root );

const rows = [];
for ( const f of files ) {

	let json;
	try {

		if ( /\.glb$/i.test( f ) ) {

			const fd = fs.openSync( f, 'r' );
			const head = Buffer.alloc( 20 );
			fs.readSync( fd, head, 0, 20, 0 );
			if ( head.readUInt32LE( 0 ) !== 0x46546C67 ) { fs.closeSync( fd ); continue; }
			const len = head.readUInt32LE( 12 );
			const buf = Buffer.alloc( len );
			fs.readSync( fd, buf, 0, len, 20 );
			fs.closeSync( fd );
			json = JSON.parse( buf.toString( 'utf8' ) );

		} else {

			json = JSON.parse( fs.readFileSync( f, 'utf8' ) );

		}

	} catch ( e ) { continue; }

	const types = {};
	let skins = 0;
	for ( const mesh of json.meshes || [] ) {

		for ( const p of mesh.primitives || [] ) {

			const a = p.attributes && p.attributes.WEIGHTS_0;
			if ( a === undefined ) continue;
			skins ++;
			const acc = json.accessors[ a ];
			const key = names[ acc.componentType ] + ( acc.normalized ? ' normalized' : '' );
			types[ key ] = ( types[ key ] || 0 ) + ( acc.count || 0 );

		}

	}

	if ( skins > 0 ) rows.push( { file: path.relative( root, f ), skins, types, ext: json.extensionsUsed || [] } );

}

for ( const r of rows ) console.log( r.file.padEnd( 60 ), String( r.skins ).padStart( 3 ), JSON.stringify( r.types ), r.ext.filter( e => /meshopt|draco|quantization/i.test( e ) ).join( ',' ) );
console.log( 'files with skin weights:', rows.length, 'of', files.length );
